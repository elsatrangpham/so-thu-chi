// Khung chung: trạng thái, truy vấn, màn phủ, ô nhập, vẽ trang.
import * as L from './logic.js';
import { S, all, commit } from './db.js';
import { GLYPH, catIcon } from './icons.js';
import { moneyIn, formatMoney, readMoney, showCalc, calcError, hide, redraw } from './keypad.js';

export { moneyIn };

export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const { money, dmy, today } = L;
/** Số chính ở đầu màn. Từ 1 tỷ thì cỡ chữ nhỏ lại để không chạm mép khung. */
export const hero = v => `<p class="hero n${v.length > 14 ? ' long' : ''}">${v}</p>`;
export const amt = (n, sign) => `<span class="n">${money(n, sign)}</span>`;
// Thu xanh, chi đỏ, không ghi dấu. Chữ ẩn để trình đọc màn hình vẫn phân biệt được.
export const tint = (n, dir = n) => `<span class="n ${dir > 0 ? 'plus' : dir < 0 ? 'minus' : ''}">${dir ? `<span class="vh">${dir > 0 ? 'tiền vào ' : 'tiền ra '}</span>` : ''}${money(Math.abs(n))}</span>`;
export const dirOf = t => t.type === 'xfer' ? 0 : L.effect({ ...t, src: 'x' }, 'x');
export const byName = (a, b) => a.name.localeCompare(b.name, 'vi');
export const DEBT = { lend: 'Cho vay', borrow: 'Đi vay', collect: 'Thu nợ', repay: 'Trả nợ' };
export const KIND = { cash: 'Tiền mặt', bank: 'Ngân hàng', ewallet: 'Ví điện tử', other: 'Khác' };
export const UNIT = { day: 'ngày', week: 'tuần', month: 'tháng', year: 'năm' };
export const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const U = { tab: 'home', month: L.monthOf(today()), repMonth: L.monthOf(today()), repType: 'out', find: '', filter: '', calDay: '' };
export const sheets = [];

// ---------- truy vấn ----------
export const txns = () => all('txns');
export const counts = () => all('counts');
export const srcs = (hidden = false) => all('sources').filter(s => hidden || !s.hidden).sort((a, b) => a.order - b.order);
/** Nguồn dùng để thu chi hằng ngày, không gồm tiết kiệm. */
export const isSaving = s => s?.kind === 'goal' || s?.kind === 'deposit';
/** Các nguồn cộng vào Tổng số dư, dùng chung cho Tổng quan, Sổ và Báo cáo. Tiết kiệm đã xong vẫn tính, để số dư những ngày trước khi xong không bị hụt. */
export const totalSrcs = () => srcs(true).filter(s => !s.noTotal && (!s.hidden || isSaving(s)));
/** Ngày bắt đầu có số dư của từng nguồn, '' nếu chưa đếm. Bỏ khoản tiết kiệm bắt đầu từ 0 đ vì chúng không làm số dư nhảy. */
export const startsOf = ids => ids.flatMap(id => { const c = counts().filter(c => Number.isFinite(c.items[id])).sort((a, b) => a.date < b.date ? -1 : 1)[0]; return c && !c.items[id] && isSaving(S.sources.get(id)) ? [] : [[id, c?.date || '']]; });
/** Câu giải thích số dư gộp thiếu nguồn nào, từ ngày nào. open: ngày bắt đầu cần có số. */
export function whyBalance(ids, open) {
  const first = startsOf(ids), has = first.filter(x => x[1]).sort((a, b) => a[1] < b[1] ? -1 : 1), never = first.filter(x => !x[1]), late = has.filter(x => x[1] > open);
  const names = (l, f) => l.slice(0, 2).map(f).join(', ') + (l.length > 2 ? ` và ${l.length - 2} nguồn khác` : ''), name = x => esc(srcName(x[0]));
  return !has.length ? 'Chưa có số dư vì chưa đếm tiền lần nào.'
    : [late.length && (ids.length === 1 || (late.length === has.length && late.every(x => x[1] === late[0][1])) ? `Số dư chỉ có từ ${dmy(late[0][1])}, ngày đếm đầu tiên.` : `Mỗi nguồn được cộng vào số dư từ ngày đếm đầu tiên: ${names(late, x => `${name(x)} ${dmy(x[1])}`)}.`),
      never.length && `Chưa gồm ${names(never, name)} vì chưa đếm lần nào.`].filter(Boolean).join(' ');
}
export const dailySrcs = () => srcs().filter(s => !isSaving(s));
export const srcName = id => id ? S.sources.get(id)?.name ?? 'Nguồn đã xoá' : 'Chưa rõ nguồn';
export const catName = id => S.cats.get(id)?.name ?? 'Chưa có nhóm';
export const cats = kind => all('cats').filter(c => c.kind === kind).sort(byName);
export const newest = (a, b) => a.date === b.date ? b.t - a.t : a.date < b.date ? 1 : -1;
export const label = t => t.type === 'xfer' ? 'Chuyển tiền' : DEBT[t.type] ? `${DEBT[t.type]}: ${t.person || 'chưa rõ tên'}` : catName(t.cat);
export const lastCount = src => counts().filter(c => Number.isFinite(c.items[src])).sort((a, b) => a.date < b.date ? 1 : -1)[0];

// ---------- khung chung ----------
/** msg: câu chữ, hoặc [dòng đậm, dòng phụ] để luôn gọn hai dòng. more: nút thứ hai [chữ, việc]. */
export function toast(msg, action, fn, more) {
  $('#toast')?.remove();
  const el = document.createElement('div');
  el.id = 'toast'; el.setAttribute('role', 'status');
  const acts = [action && [action, fn], more].filter(Boolean);
  el.innerHTML = `${Array.isArray(msg) ? `<span class="brief"><b>${esc(msg[0])}</b>${msg[1] ? `<small>${esc(msg[1])}</small>` : ''}</span>` : `<span>${esc(msg)}</span>`}${acts.map(([n]) => `<button>${esc(n)}</button>`).join('')}`;
  el.querySelectorAll('button').forEach((b, i) => { b.onclick = () => { el.remove(); acts[i][1](); }; });
  (sheets.at(-1)?.el || document.body).append(el);
  if (action !== 'Cập nhật') setTimeout(() => el.remove(), action === 'Hoàn tác' ? 10000 : 6000);
}
export async function save(ops) {
  try { await commit(ops); }
  catch (e) { console.error(e); toast('Chưa lưu được vào máy: ' + (e?.message || 'lỗi bộ nhớ')); return false; }
  refresh();
  return true;
}
/** Các thao tác đưa dữ liệu về như trước khi chạy `ops`. Phải gọi trước khi lưu. */
export const invert = ops => ops.map(([s, op, v]) => { const id = op === 'put' ? v.id : v, was = S[s].get(id); return was ? [s, 'put', was] : [s, 'del', id]; });
export function refresh() { render(); sheets.forEach(s => s.live && s.draw()); }

/** Vẽ lại thì nút đang có tiêu điểm bị thay bằng nút mới: gọi trước, trả hàm gọi sau khi vẽ để đưa tiêu điểm về đúng nút đó. Chỉ làm với nút, vì đặt tiêu điểm vào ô chọn có thể làm iPhone bật bảng chọn. */
function sameSpot() {
  const a = document.activeElement, root = a?.closest('#page,#tabs,dialog');
  if (!root || !a.matches('button[data-act]')) return () => {};
  const s = 'button' + ['act', 'k', 'v', 'id', 'n'].filter(k => a.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join(''), focusVisible = a.matches(':focus-visible');
  return () => { if (document.activeElement === document.body) $(s, root)?.focus({ preventScroll: true, focusVisible }); };
}
const TABS = { home: 'Tổng quan', book: 'Sổ', report: 'Báo cáo', more: 'Khác' };
/** Cho màn vừa đóng trượt ra. Đây chỉ là phần hình còn lại, không nhận chạm nên màn bên dưới dùng được ngay. y: chỗ đang cuộn. far: các dòng nằm dưới mép màn hình, bỏ đi cho nhẹ. */
function slideOut(el, y, far) {
  const g = document.createElement('div'), end = () => g.remove();
  if (!g.showPopover || matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden || /locked|cover/.test(document.documentElement.className)) return;
  $('.ghost')?.remove(); $('#toast', el)?.remove(); far.forEach(r => r.remove());
  g.className = 'ghost ' + el.className; g.inert = true; g.popover = 'manual'; g.setAttribute('aria-hidden', 'true');
  g.append(...el.childNodes); document.body.append(g); g.showPopover(); g.scrollTop = y;
  g.addEventListener('animationend', end); setTimeout(end, 300);
}

/** Hỏi một câu hai lựa chọn, trả true khi chọn yes. */
export const ask = (msg, yes, no) => new Promise(ok => {
  const el = document.createElement('dialog'), end = v => { el.close(); el.remove(); ok(v); };
  el.className = 'ask'; el.setAttribute('aria-label', msg);
  el.innerHTML = `<p>${esc(msg)}</p><div class="two"><button class="btn alt" data-ask="yes">${esc(yes)}</button><button class="btn" data-ask="no">${esc(no)}</button></div>`;
  el.addEventListener('cancel', e => { e.preventDefault(); end(false); });
  el.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-ask]'); if (b) end(b.dataset.ask === 'yes'); });
  document.body.append(el); el.showModal(); $('[data-ask=no]', el).focus({ preventScroll: true });
});
/** Lỗi ở ô k (hoặc nhiều ô, hiện ở ô đầu). Trả từ save() của sheet. */
export const at = (k, msg) => ({ k: [k].flat(), msg });

/** Mở một màn hình phủ. view(f) trả HTML, f giữ giá trị ô nhập có data-f. live: tự vẽ lại khi dữ liệu đổi.
    save trả câu lỗi, hoặc at(ô, câu lỗi). hints(k): số gợi ý cho bàn phím. calm: các ô đổi mà không cần hỏi khi huỷ. next: màn có nhiều ô tiền liền nhau, bàn phím tiền có thêm phím Tiếp. */
export function sheet({ title, f = {}, view, save: onSave, saveLabel = 'Lưu', acts = {}, live = false, change, hints, calm = [], foot, next }) { // foot: nút Lưu ghim ở đáy thay cho góc trên
  const el = document.createElement('dialog'), from = sheets.at(-1)?.title || TABS[U.tab];
  el.innerHTML = `<div class="bar">${onSave ? '<button class="link" data-act="close">Huỷ</button>' : `<button class="link goback" data-act="close" aria-label="Quay lại ${esc(from)}">${esc(from.length > 12 ? 'Quay lại' : from)}</button>`}<h2 tabindex="-1">${esc(title)}</h2>${onSave && !foot ? `<button class="link" data-act="save">${saveLabel}</button>` : '<span></span>'}</div><div class="body"></div>${foot ? `<div class="gobar"><button class="btn" data-act="save">${saveLabel}</button></div>` : ''}`;
  el.className = (onSave ? 'rise' : 'side') + (foot ? ' foot' : ''); // form trượt từ dưới lên, màn xem trượt ngang
  if (next) el.dataset.next = '';
  el.setAttribute('aria-label', title);
  let busy = false, err = null;
  const ex = {}; // phép tính đang gõ ở từng ô số tiền
  const find = k => el.querySelector(`[data-f="${CSS.escape(k)}"],[data-k="${CSS.escape(k)}"]`);
  const me = {
    el, f, live, title,
    /** keep: đang mở bàn phím tiền thì giữ nguyên. Không thì chỉ giữ khi ô còn trống. */
    draw(keep) {
      const y = el.scrollTop, back = sameSpot(), v = { ...f }, had = { ...ex }, after = redraw(el, k => keep === true || f[k] == null), open = new Map([...el.querySelectorAll('details[id]')].map(d => [d.id, d.open]));
      Object.assign(f, v); for (const k in ex) if (!had[k]) delete ex[k]; // đóng bàn phím không được ghi đè số app vừa điền
      $('.body', el).innerHTML = view(f);
      for (const [id, o] of open) { const d = $('#' + id, el); if (d) d.open = o; }
      el.querySelectorAll('[data-money]').forEach(i => { if (ex[i.dataset.f]) { i.value = ex[i.dataset.f]; showCalc(i); } });
      el.querySelectorAll('.f>[role=group]:not([aria-label])').forEach(g => { const n = $('span', g.parentElement); if (n) g.setAttribute('aria-label', n.textContent); });
      el.querySelectorAll('input:not([enterkeyhint])').forEach(i => { i.enterKeyHint = 'done'; });
      el.scrollTop = y; mark(); after(); back();
    },
    close() { const i = sheets.indexOf(me), top = i >= 0 && i === sheets.length - 1, y = el.scrollTop, rows = top ? [...el.querySelectorAll('.list>.row')] : [], far = rows.length > 60 ? rows.filter(r => r.getBoundingClientRect().top > innerHeight) : []; if (i >= 0) sheets.splice(i, 1); hide(); el.close(); el.remove(); if (top) slideOut(el, y, far); },
  };
  el.hints = (k, neg) => hints ? hints(f, k) : f.type === undefined || neg ? [] : L.amountHints(txns(), f, today());
  // Trống, 0 lần chọn và chưa có là như nhau: gõ rồi xoá đi thì không tính là đã đổi.
  const snap = () => JSON.stringify(Object.entries(f).filter(([k, v]) => v != null && v !== '' && v !== false && !calm.includes(k)).sort(([a], [b]) => a < b ? -1 : 1)), was = snap();
  // Màn chỉ để chọn (Lọc, Đổi, Gán...) thì đóng luôn.
  const leave = async () => { if (busy) return; if (!onSave || !['Lưu', 'Tất toán'].includes(saveLabel) || snap() === was) return me.close(); busy = true; try { if (await ask('Bỏ những gì vừa nhập?', 'Bỏ', 'Nhập tiếp')) me.close(); } finally { busy = false; } };
  const spot = i => i.closest('.f,.amount,.note') || i.closest('label') || i.parentElement;
  function mark() {
    el.querySelectorAll('.bad-in').forEach(x => x.remove());
    el.querySelectorAll('[aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
    if (!err) return;
    const i = err.k.map(find).find(Boolean), p = document.createElement('p');
    p.className = 'err bad-in'; p.id = 'bad-in'; p.setAttribute('role', 'alert'); p.textContent = err.msg;
    if (!i) return void $('.bar h2', el).after(p);
    i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', 'bad-in');
    const d = i.closest('details'); if (d) d.open = true;
    spot(i).append(p);
    return i;
  }
  /** Form tự đổi giá trị ô k: bỏ lỗi và phép tính cũ của ô đó. */
  me.ok = (...l) => l.forEach(k => ok(k)); me.calc = k => { delete ex[k]; };
  function fail(e) {
    hide(); $('#toast')?.remove();
    err = typeof e === 'string' ? { k: [], msg: e } : e;
    const i = mark();
    if (!i) return;
    spot(i).scrollIntoView({ block: 'center' });
    // Ô chọn và ô ngày chỉ tô viền, vì đặt con trỏ vào có thể làm iPhone bật bảng chọn lên.
    if (i.matches('textarea,input:not([type=date]):not([type=checkbox])')) i.focus({ preventScroll: true });
  }
  const ok = k => { if (err && (!err.k.length || err.k.includes(k))) { err = null; mark(); } };
  const read = e => {
    const i = e.target, k = i.dataset.f;
    if (!k) return;
    const cash = i.dataset.money !== undefined;
    if (cash) { formatMoney(i); ex[k] = showCalc(i); }
    f[k] = i.type === 'checkbox' ? i.checked : cash ? readMoney(i) : i.value;
    ok(k);
    if (i.closest('.dayp')) dayShow(i);
    change?.(f, k, me, e);
    if (i.dataset.re !== undefined && e.type === 'change') me.draw();
  };
  el.addEventListener('input', read); el.addEventListener('change', read);
  // Ô chữ một dòng: nhấn Xong trên bàn phím thì bàn phím lui, lộ nút Lưu. Đang ghép dấu tiếng Việt thì bỏ qua.
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input:not([data-money])')) { e.preventDefault(); e.target.blur(); } });
  el.addEventListener('cancel', e => { e.preventDefault(); if (el.classList.contains('kp')) hide(); else leave(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.stopPropagation();
    const a = b.dataset.act;
    if (a === 'close') return leave();
    if (a === 'set') { f[b.dataset.k] = b.dataset.v; ok(b.dataset.k); change?.(f, b.dataset.k, me, e); return me.draw(b.dataset.k === 'type'); }
    if (a === 'dayStep') {
      const i = $(`[data-f="${CSS.escape(b.dataset.day)}"]`, el), v = L.addDays(i.value || today(), +b.dataset.by);
      if ((i.max && v > i.max) || (i.min && v < i.min)) return;
      i.value = v;
      return void i.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (a === 'save') {
      if (busy) return;
      busy = true;
      try {
        const i = [...el.querySelectorAll('[data-money]')].find(calcError), r = i ? at(i.dataset.f, calcError(i)) : await onSave(f, me);
        if (typeof r === 'string' || r?.msg) fail(r); else if (r !== false) me.close();
      } finally { busy = false; }
      return;
    }
    (acts[a] || ACT[a])?.(b.dataset, me);
  });
  document.body.append(el); sheets.push(me); me.draw(); el.showModal(); el.scrollTop = 0; $('.bar h2', el).focus({ preventScroll: true });
  return me;
}
export const field = (name, html) => `<label class="f"><span>${name}</span>${html}</label>`;
export const opts = (list, v) => list.map(([id, n]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
/** Chữ trên nút chọn ngày: Hôm nay, Hôm qua, T2, 21/12. Khác năm thì 21/12/25. */
export const dayLabel = (s, now = today()) => {
  if (!s) return 'Chọn ngày';
  const [y, m, d] = s.split('-').map(Number);
  return s === now || s === L.addDays(now, -1) ? L.shortDay(s, now) : y === +now.slice(0, 4) ? `${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(y, m - 1, d).getDay()]}, ${L.shortDay(s, now)}` : dmy(s).slice(0, 6) + String(y).slice(-2);
};
/** Ô chọn ngày ‹ Hôm nay ›, dùng trong màn mở bằng sheet(). Hai mũi tên đổi một ngày, chạm chữ giữa thì mở lịch của máy. Đổi ngày thì change(f, k) chạy như ô nhập thường, form không vẽ lại. */
export const dayPick = (k, v, { name = 'Ngày', max, min } = {}) => {
  const b = (n, t, off) => `<button type="button" data-act="dayStep" data-day="${esc(k)}" data-by="${n}" aria-label="${t}" ${off ? 'disabled' : ''}>${n < 0 ? '‹' : '›'}</button>`;
  return `<div class="f"><span>${name}</span><div class="dayp ${v === today() ? '' : 'other-day'}">${b(-1, 'Lùi một ngày', min && v <= min)}<label><b aria-live="polite">${dayLabel(v)}</b><input type="date" data-f="${esc(k)}" aria-label="${name}" value="${esc(v)}" ${max ? `max="${max}"` : ''} ${min ? `min="${min}"` : ''}></label>${b(1, 'Tới một ngày', max && v >= max)}</div></div>`;
};
function dayShow(i) {
  const p = i.closest('.dayp'), [a, z] = p.querySelectorAll('button');
  $('b', p).textContent = dayLabel(i.value); p.classList.toggle('other-day', i.value !== today());
  a.disabled = !!i.min && !!i.value && i.value <= i.min; z.disabled = !!i.max && !!i.value && i.value >= i.max;
}
/** name: tên nhóm nút cho trình đọc màn hình. Nằm trong ô .f có nhãn thì tự lấy nhãn đó. */
export const seg = (k, v, list, name = '') => `<div class="seg" role="group" ${name ? `aria-label="${esc(name)}"` : ''}>${list.map(([id, n]) => `<button type="button" data-act="set" data-k="${k}" data-v="${id}" aria-pressed="${id === v}">${n}</button>`).join('')}</div>`;
// Mục tiêu tiết kiệm chỉ chọn được khi chuyển tiền; sổ có lãi chỉ ra vào qua màn Tiết kiệm.
export const srcSelect = (k, v, unknown = true) => `<select data-f="${k}">${opts([['', 'Chọn nguồn tiền'], ...srcs(true).filter(s => s.id === v || !s.hidden && s.kind !== 'deposit' && (s.kind !== 'goal' || !unknown)).map(s => [s.id, s.name]), ...(unknown ? [['?', 'Chưa rõ nguồn']] : [])], v)}</select>`;
export const empty = s => `<div class="empty">${s}</div>`;
export function monthPick(m, act) {
  const ds = txns().map(t => t.date).sort(), lo = L.monthOf(ds[0] || today());
  let hi = L.shiftMonth(L.monthOf(today()), 1); if (m > hi) hi = m;
  const l = []; for (let x = hi; x >= lo || x >= m; x = L.shiftMonth(x, -1)) l.push([x, L.monthName(x)]);
  return `<div class="month"><button data-act="${act}" data-n="-1" aria-label="Tháng trước">‹</button><select data-ch="${act}" aria-label="Chọn tháng">${opts(l, m)}</select><button data-act="${act}" data-n="1" aria-label="Tháng sau">›</button></div>`;
}
/** Ngày viết ngắn trong danh sách. Chỗ cần đủ ngày tháng năm thì dùng dmy. */
export const day = s => L.shortDay(s, today());
/** at: đang ở trong màn của nguồn này nên không nhắc lại tên nó. */
export function txRow(t, showDate, at) {
  const name = label(t), note = (t.note || '').trim(), same = note.toLowerCase() === name.toLowerCase();
  const sub = [showDate && day(t.date), t.type === 'xfer' ? `${srcName(t.src)} → ${srcName(t.dst)}` : !same && note, t.type !== 'xfer' && t.src !== at && srcName(t.src), t.excl && 'không tính báo cáo', t.person && (t.type === 'in' || t.type === 'out') && 'với ' + t.person, t.type === 'xfer' && !same && note].filter(Boolean);
  return `<button class="row" data-act="tx" data-id="${esc(t.id)}">${badge(t.type === 'xfer' ? 'xfer' : DEBT[t.type] ? 'debts' : catIcon(S.cats.get(t.cat)))}<span class="grow"><b>${esc(name)}</b><span class="sub line${t.type === 'xfer' ? ' both' : ''}">${sub.map(esc).join(' · ')}</span></span>${tint(t.amount, dirOf(t))}</button>`;
}

/** Khung thu chi của một tháng, dùng ở Tổng quan, Sổ và Báo cáo. */
export const inOut = r => `<div class="io"><div><p class="sub"><i class="dot"></i>Thu</p><b>${tint(r.in)}</b></div><div><p class="sub"><i class="dot out"></i>Chi</p><b>${tint(-r.out)}</b></div></div>`;

export const ICON = {
  ...Object.fromEntries(Object.entries(GLYPH).map(([k, [, d]]) => [k, `<path d="${d}"/>`])),
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', book: '<path d="M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h7M8 13h7"/>',
  count: '<path d="M12 4v16M7 20h10M4 8h16M4 8l-2 6h5zM20 8l-3 6h5z"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  report: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>', budgets: '<path d="M4 16a8 8 0 1 1 16 0M12 16l4-5M4 20h16"/>', xfer: '<path d="M4 8.5h15M15 4.5l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>', debts: '<path d="M3 13h3.5l3-1.5h3a1.8 1.8 0 0 1 0 3.6H10M14 14.2l4-1.9a1.7 1.7 0 0 1 1.6 3L13 19.5l-6.5-1H3M15.5 3.5a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4"/>', recurring: '<path d="M5 11a7 7 0 0 1 12-4l2 2M19 4v5h-5M19 13a7 7 0 0 1-12 4l-2-2M5 20v-5h5"/>',
  save: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
};
export const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.dots}</svg>`;
export const badge = k => `<i class="badge gl">${ico(k)}</i>`;
/** Mỗi file màn hình tự đăng ký: PAGES[tab] = hàm vẽ, ACT[tên] = xử lý data-act. */
export const PAGES = {}, ACT = {};
/** MARK[tab] trả true thì tab đó có chấm báo còn việc chờ. */
export const MARK = {};
export function render() {
  const back = sameSpot();
  $('#page').innerHTML = `<div class="stack">${PAGES[U.tab]()}</div>`;
  const b = (k, n, dot = MARK[k]?.()) => `<button data-act="tab" data-k="${k}" ${U.tab === k ? 'aria-current="page"' : ''}><i>${ico(k)}${dot ? '<u></u>' : ''}</i>${n}${dot ? '<span class="vh">, có việc chờ</span>' : ''}</button>`;
  $('#tabs').innerHTML = b('home', TABS.home) + b('book', TABS.book) + `<button class="add" data-act="add" aria-label="Ghi khoản mới">${ico('plus')}</button>` + b('report', TABS.report) + b('more', TABS.more);
  back();
}
export const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
export const listSheet = (title, get) => sheet({ title, live: true, view: () => { const l = get().sort(newest); return `<div class="card list">${l.slice(0, 400).map(t => txRow(t, true)).join('') || empty('Không có khoản nào.')}</div>${l.length > 400 ? `<p class="sub">Đang hiện 400 trên ${l.length} khoản.</p>` : ''}`; } });
