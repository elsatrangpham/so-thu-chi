// Khung chung: trạng thái, truy vấn, màn phủ, ô nhập, vẽ trang.
import * as L from './logic.js';
import { S, all, commit } from './db.js';
import { GLYPH, catIcon } from './icons.js';

export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const { money, dmy, today } = L;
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
export function toast(msg, action, fn) {
  $('#toast')?.remove();
  const el = document.createElement('div');
  el.id = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) $('button', el).onclick = () => { el.remove(); fn(); };
  (sheets.at(-1)?.el || document.body).append(el);
  if (action !== 'Cập nhật') setTimeout(() => el.remove(), 6000);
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

/** Mở một màn hình phủ. view(f) trả HTML, f giữ giá trị ô nhập có data-f. live: tự vẽ lại khi dữ liệu đổi. */
export function sheet({ title, f = {}, view, save: onSave, saveLabel = 'Lưu', acts = {}, live = false, change }) {
  const el = document.createElement('dialog');
  el.innerHTML = `<div class="bar"><button class="link" data-act="close">${onSave ? 'Huỷ' : 'Đóng'}</button><h2>${esc(title)}</h2>${onSave ? `<button class="link" data-act="save">${saveLabel}</button>` : '<span></span>'}</div><div class="body"></div>`;
  el.setAttribute('aria-label', title);
  const me = { el, f, live, draw() { const y = el.scrollTop; $('.body', el).innerHTML = view(f); el.scrollTop = y; }, close() { const i = sheets.indexOf(me); if (i >= 0) sheets.splice(i, 1); el.close(); el.remove(); } };
  let busy = false;
  const read = e => {
    const i = e.target, k = i.dataset.f;
    if (!k) return;
    if (i.dataset.money !== undefined) formatMoney(i);
    if (i.dataset.calc !== undefined) f[k + 'Expr'] = showCalc(i);
    f[k] = i.type === 'checkbox' ? i.checked : i.dataset.money !== undefined ? readMoney(i) : i.value;
    change?.(f, k, me, e);
    if (i.dataset.re !== undefined && e.type === 'change') me.draw();
  };
  el.addEventListener('input', read); el.addEventListener('change', read);
  el.addEventListener('cancel', e => { e.preventDefault(); me.close(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.stopPropagation();
    const a = b.dataset.act;
    if (a === 'close') return me.close();
    if (a === 'set') { f[b.dataset.k] = b.dataset.v; change?.(f, b.dataset.k, me, e); return me.draw(); }
    if (a === 'sign') { const i = b.parentElement.querySelector('input'); i.value = i.value.startsWith('−') ? i.value.slice(1) : '−' + i.value; return i.dispatchEvent(new Event('input', { bubbles: true })); }
    if (a === 'save') {
      if (busy) return;
      busy = true;
      try { const err = await onSave(f, me); if (typeof err === 'string') toast(err); else if (err !== false) me.close(); }
      finally { busy = false; }
      return;
    }
    (acts[a] || ACT[a])?.(b.dataset, me);
  });
  document.body.append(el); sheets.push(me); me.draw(); el.showModal(); el.scrollTop = 0; document.activeElement?.blur?.();
  return me;
}
export function formatMoney(i) {
  if (i.dataset.calc !== undefined) {
    const eq = i.value.includes('='), n = L.calcLen(i.value.slice(i.selectionStart ?? i.value.length)), r = eq && L.calc(L.calcText(i.value));
    i.value = r?.value ? moneyVal(r.value) : L.calcText(i.value);
    let p = i.value.length, k = n;
    while (p > 0 && k > 0) if (i.value[--p] !== '.') k--;
    if (document.activeElement === i) i.setSelectionRange(p, p);
    return;
  }
  const neg = i.value.startsWith('−') || i.value.startsWith('-');
  const after = i.value.slice(i.selectionStart ?? i.value.length).replace(/\D/g, '').length;
  const d = i.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
  i.value = (neg && i.dataset.signed !== undefined ? '−' : '') + d.replace(/\B(?=(\d{3})+$)/g, '.');
  let p = i.value.length, k = after;
  while (p > 0 && k > 0) if (/\d/.test(i.value[--p])) k--;
  if (document.activeElement === i) i.setSelectionRange(p, p);
}
export const readMoney = i => { if (i.dataset.calc !== undefined && L.hasOp(i.value)) return L.calc(i.value).value ?? null; const d = i.value.replace(/\D/g, ''); return d ? (i.value.startsWith('−') ? -1 : 1) * Number(d) : null; };
export const moneyVal = n => n == null ? '' : money(n).slice(0, -2);
const calcLine = x => { const r = x && L.calc(x); return !x || r.part ? '' : r.error || '= ' + money(r.value); };
function showCalc(i) {
  const x = L.hasOp(i.value) ? i.value : '';
  i.classList.toggle('expr', !!x);
  $('output', i.closest('.calc')).textContent = calcLine(x);
  return x;
}
/** Bấm + − × ÷ = cạnh ô số tiền: chèn dấu tại con trỏ, giữ bàn phím số đang mở. */
export function calcKey({ k, op }, me) {
  const i = $(`[data-calc][data-f="${k}"]`, me.el), on = document.activeElement === i;
  if (op === '=') {
    if (!L.hasOp(i.value)) return;
    const r = L.calc(i.value);
    if (r.error) return toast(r.error);
    i.value = moneyVal(r.value);
  } else {
    const a = on ? i.selectionStart : i.value.length, z = on ? i.selectionEnd : a;
    if (!on) i.focus();
    i.value = i.value.slice(0, a) + op + i.value.slice(z); i.setSelectionRange(a + 1, a + 1);
  }
  i.dispatchEvent(new Event('input', { bubbles: true }));
}
document.addEventListener('mousedown', e => { if (e.target.closest?.('.ops')) e.preventDefault(); });
/** calc: chuỗi biểu thức đang gõ (hoặc '') thì ô có thêm máy tính; biểu thức nằm ở f[k + 'Expr']. */
export const moneyIn = (k, v, { big, signed, name = 'Số tiền', calc } = {}) => {
  if (calc !== undefined) return `<div class="calc"><div class="amt"><input data-f="${esc(k)}" data-money data-calc class="${big ? 'big' : ''} ${calc ? 'expr' : ''}" inputmode="numeric" autocomplete="off" aria-label="${esc(name)}" placeholder="0" value="${esc(calc || moneyVal(v))}"></div><div class="ops" role="group" aria-label="Máy tính">${[['+', 'Cộng'], ['−', 'Trừ'], ['×', 'Nhân'], ['÷', 'Chia'], ['=', 'Tính kết quả']].map(([o, n]) => `<button type="button" data-act="calc" data-k="${esc(k)}" data-op="${o}" aria-label="${n}">${o}</button>`).join('')}</div><output aria-live="polite">${calcLine(calc)}</output></div>`;
  const x = `<div class="amt"><input data-f="${esc(k)}" data-money ${signed ? 'data-signed' : ''} class="${big ? 'big' : ''}" inputmode="numeric" autocomplete="off" aria-label="${esc(name)}" placeholder="0" value="${moneyVal(v)}"></div>`;
  return signed ? `<div class="signed"><button type="button" data-act="sign" aria-label="Đổi dấu âm dương">±</button>${x}</div>` : x;
};
export const field = (name, html) => `<label class="f"><span>${name}</span>${html}</label>`;
export const opts = (list, v) => list.map(([id, n]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
export const seg = (k, v, list) => `<div class="seg" role="group">${list.map(([id, n]) => `<button type="button" data-act="set" data-k="${k}" data-v="${id}" aria-pressed="${id === v}">${n}</button>`).join('')}</div>`;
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
  const sub = [showDate && day(t.date), t.type === 'xfer' ? `${srcName(t.src)} → ${srcName(t.dst)}` : t.src !== at && srcName(t.src), t.excl && 'không tính báo cáo', t.person && (t.type === 'in' || t.type === 'out') && 'với ' + t.person, !same && note].filter(Boolean);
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
  $('#page').innerHTML = `<div class="stack">${PAGES[U.tab]()}</div>`;
  const b = (k, n, dot = MARK[k]?.()) => `<button data-act="tab" data-k="${k}" ${U.tab === k ? 'aria-current="page"' : ''}><i>${ico(k)}${dot ? '<u></u>' : ''}</i>${n}${dot ? '<span class="vh">, có việc chờ</span>' : ''}</button>`;
  $('#tabs').innerHTML = b('home', 'Tổng quan') + b('book', 'Sổ') + `<button class="add" data-act="add" aria-label="Ghi khoản mới">${ico('plus')}</button>` + b('report', 'Báo cáo') + b('more', 'Thêm');
}
export const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
export const listSheet = (title, get) => sheet({ title, live: true, view: () => { const l = get().sort(newest); return `<div class="card list">${l.slice(0, 400).map(t => txRow(t, true)).join('') || empty('Không có khoản nào.')}</div>${l.length > 400 ? `<p class="sub">Đang hiện 400 trên ${l.length} khoản.</p>` : ''}`; } });
