import * as L from './logic.js';
import * as C from './csv.js';
import { S, all, uid, load, commit, replaceAll, meta, setMeta, STORES } from './db.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const { money, dmy, today } = L;
const amt = (n, sign) => `<span class="n">${money(n, sign)}</span>`;
// Thu xanh, chi đỏ, không ghi dấu. Chữ ẩn để trình đọc màn hình vẫn phân biệt được.
const tint = (n, dir = n) => `<span class="n ${dir > 0 ? 'plus' : dir < 0 ? 'minus' : ''}">${dir ? `<span class="vh">${dir > 0 ? 'tiền vào ' : 'tiền ra '}</span>` : ''}${money(Math.abs(n))}</span>`;
const dirOf = t => t.type === 'xfer' ? 0 : L.effect({ ...t, src: 'x' }, 'x');
const byName = (a, b) => a.name.localeCompare(b.name, 'vi');
const DEBT = { lend: 'Cho vay', borrow: 'Đi vay', collect: 'Thu nợ', repay: 'Trả nợ' };
const KIND = { cash: 'Tiền mặt', bank: 'Ngân hàng', ewallet: 'Ví điện tử', other: 'Khác' };
const UNIT = { day: 'ngày', week: 'tuần', month: 'tháng', year: 'năm' };
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let tab = 'home', month = L.monthOf(today()), repMonth = month, repType = 'out', find = '', filter = '', calDay = '';
const sheets = [];

// ---------- truy vấn ----------
const txns = () => all('txns');
const counts = () => all('counts');
const srcs = (hidden = false) => all('sources').filter(s => hidden || !s.hidden).sort((a, b) => a.order - b.order);
const srcName = id => id ? S.sources.get(id)?.name ?? 'Nguồn đã xoá' : 'Chưa rõ nguồn';
const catName = id => S.cats.get(id)?.name ?? 'Chưa có nhóm';
const cats = kind => all('cats').filter(c => c.kind === kind).sort(byName);
const newest = (a, b) => a.date === b.date ? b.t - a.t : a.date < b.date ? 1 : -1;
const label = t => t.type === 'xfer' ? 'Chuyển tiền' : DEBT[t.type] ? `${DEBT[t.type]}: ${t.person || 'chưa rõ tên'}` : catName(t.cat);
const lastCount = src => counts().filter(c => Number.isFinite(c.items[src])).sort((a, b) => a.date < b.date ? 1 : -1)[0];

// ---------- khung chung ----------
function toast(msg, action, fn) {
  $('#toast')?.remove();
  const el = document.createElement('div');
  el.id = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) $('button', el).onclick = () => { el.remove(); fn(); };
  (sheets.at(-1)?.el || document.body).append(el);
  if (action !== 'Cập nhật') setTimeout(() => el.remove(), 6000);
}
async function save(ops) {
  try { await commit(ops); }
  catch (e) { console.error(e); toast('Chưa lưu được vào máy: ' + (e?.message || 'lỗi bộ nhớ')); return false; }
  refresh();
  return true;
}
function refresh() { render(); sheets.forEach(s => s.live && s.draw()); }

/** Mở một màn hình phủ. view(f) trả HTML, f giữ giá trị ô nhập có data-f. live: tự vẽ lại khi dữ liệu đổi. */
function sheet({ title, f = {}, view, save: onSave, saveLabel = 'Lưu', acts = {}, live = false, change }) {
  const el = document.createElement('dialog');
  el.innerHTML = `<div class="bar"><button class="link" data-act="close">${onSave ? 'Huỷ' : 'Đóng'}</button><h2>${esc(title)}</h2>${onSave ? `<button class="link" data-act="save">${saveLabel}</button>` : '<span></span>'}</div><div class="body"></div>`;
  el.setAttribute('aria-label', title);
  const me = { el, f, live, draw() { const y = el.scrollTop; $('.body', el).innerHTML = view(f); el.scrollTop = y; }, close() { const i = sheets.indexOf(me); if (i >= 0) sheets.splice(i, 1); el.close(); el.remove(); } };
  let busy = false;
  const read = e => {
    const i = e.target, k = i.dataset.f;
    if (!k) return;
    if (i.dataset.money !== undefined) formatMoney(i);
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
function formatMoney(i) {
  const neg = i.value.startsWith('−') || i.value.startsWith('-');
  const after = i.value.slice(i.selectionStart ?? i.value.length).replace(/\D/g, '').length;
  const d = i.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
  i.value = (neg && i.dataset.signed !== undefined ? '−' : '') + d.replace(/\B(?=(\d{3})+$)/g, '.');
  let p = i.value.length, k = after;
  while (p > 0 && k > 0) if (/\d/.test(i.value[--p])) k--;
  if (document.activeElement === i) i.setSelectionRange(p, p);
}
const readMoney = i => { const d = i.value.replace(/\D/g, ''); return d ? (i.value.startsWith('−') ? -1 : 1) * Number(d) : null; };
const moneyVal = n => n == null ? '' : money(n).slice(0, -2);
const moneyIn = (k, v, { big, signed, name = 'Số tiền' } = {}) => {
  const x = `<div class="amt"><input data-f="${esc(k)}" data-money ${signed ? 'data-signed' : ''} class="${big ? 'big' : ''}" inputmode="numeric" autocomplete="off" aria-label="${esc(name)}" placeholder="0" value="${moneyVal(v)}"></div>`;
  return signed ? `<div class="signed"><button type="button" data-act="sign" aria-label="Đổi dấu âm dương">±</button>${x}</div>` : x;
};
const field = (name, html) => `<label class="f"><span>${name}</span>${html}</label>`;
const opts = (list, v) => list.map(([id, n]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
const seg = (k, v, list) => `<div class="seg" role="group">${list.map(([id, n]) => `<button type="button" data-act="set" data-k="${k}" data-v="${id}" aria-pressed="${id === v}">${n}</button>`).join('')}</div>`;
const srcSelect = (k, v, unknown = true) => `<select data-f="${k}">${opts([['', 'Chọn nguồn tiền'], ...srcs(true).filter(s => !s.hidden || s.id === v).map(s => [s.id, s.name]), ...(unknown ? [['?', 'Chưa rõ nguồn']] : [])], v)}</select>`;
const empty = s => `<div class="empty">${s}</div>`;
function monthPick(m, act) {
  const ds = txns().map(t => t.date).sort(), lo = L.monthOf(ds[0] || today());
  let hi = L.shiftMonth(L.monthOf(today()), 1); if (m > hi) hi = m;
  const l = []; for (let x = hi; x >= lo || x >= m; x = L.shiftMonth(x, -1)) l.push([x, L.monthName(x)]);
  return `<div class="month"><button data-act="${act}" data-n="-1" aria-label="Tháng trước">‹</button><select data-ch="${act}" aria-label="Chọn tháng">${opts(l, m)}</select><button data-act="${act}" data-n="1" aria-label="Tháng sau">›</button></div>`;
}
function txRow(t, showDate) {
  const where = t.type === 'xfer' ? `${srcName(t.src)} → ${srcName(t.dst)}` : srcName(t.src);
  return `<button class="row" data-act="tx" data-id="${esc(t.id)}"><span class="grow"><b>${esc(label(t))}</b><span class="sub">${showDate ? dmy(t.date) + ' · ' : ''}${esc(where)}${t.note ? ' · ' + esc(t.note) : ''}${t.excl ? ' · không tính báo cáo' : ''}</span></span>${tint(t.amount, dirOf(t))}</button>`;
}

/** Khung thu chi của một tháng, dùng ở Tổng quan, Sổ và Báo cáo. */
const inOut = r => `<div class="io"><div><p class="sub"><i class="dot"></i>Thu</p><b>${tint(r.in)}</b></div><div><p class="sub"><i class="dot out"></i>Chi</p><b>${tint(-r.out)}</b></div></div>`;

// ---------- các tab ----------
const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', book: '<path d="M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h7M8 13h7"/>',
  count: '<path d="M12 4v16M7 20h10M4 8h16M4 8l-2 6h5zM20 8l-3 6h5z"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  report: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>', budgets: '<path d="M4 16a8 8 0 1 1 16 0M12 16l4-5M4 20h16"/>', debts: '<path d="M4 9h15M15 5l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>', recurring: '<path d="M5 11a7 7 0 0 1 12-4l2 2M19 4v5h-5M19 13a7 7 0 0 1-12 4l-2-2M5 20v-5h5"/>',
  cash: '<path d="M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 12h.01M18 12h.01"/>', bank: '<path d="M4 9l8-5 8 5zM6 12v5M10 12v5M14 12v5M18 12v5M4 20h16"/>', ewallet: '<path d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2"/>', other: '<path d="M4 7h14v12H4zM4 7l10-3v3M14 13h4"/>',
  save: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
};
const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const PAGES = { home, book, count: countPage, more };
function render() {
  $('#page').innerHTML = `<div class="stack">${PAGES[tab]()}</div>`;
  const b = (k, n) => `<button data-act="tab" data-k="${k}" ${tab === k ? 'aria-current="page"' : ''}><i>${ico(k)}</i>${n}</button>`;
  $('#tabs').innerHTML = b('home', 'Tổng quan') + b('book', 'Sổ') + `<button class="add" data-act="add" aria-label="Ghi khoản mới">${ico('plus')}</button>` + b('count', 'Đối soát') + b('more', 'Thêm');
}
const openDiffs = () => counts().flatMap(c => Object.keys(c.items).filter(s => S.sources.has(s)).map(s => ({ c, s, r: L.reconcile(txns(), counts(), c, s) }))).filter(x => x.r.status === 'diff').sort((a, b) => a.c.date < b.c.date ? 1 : -1);
const dueRules = () => all('recurring').filter(r => !r.paused && L.recurDate(r) <= today()).sort((a, b) => L.recurDate(a) < L.recurDate(b) ? -1 : 1);
const dueCount = () => srcs().length ? L.countDue(meta('countDay'), counts(), today(), meta('countSince')) : null;

function home() {
  const now = today(), list = srcs(), b = new Map(list.map(s => [s.id, L.balance(txns(), counts(), s.id, now)]));
  const total = [...b.values()].reduce((a, x) => a + (x?.amount || 0), 0), m = L.monthOf(now), r = L.monthTotals(txns(), m);
  const due = dueCount(), diffs = openDiffs(), rules = dueRules(), bk = meta('backup'), n = S.txns.size;
  const out = [], todo = [];
  const job = (icon, title, sub, act, attrs = '', warn = '') => todo.push(`<button class="row job ${warn}" data-act="${act}" ${attrs}><i class="badge">${warn ? '!' : ico(icon)}</i><span class="grow"><b>${title}</b><span class="sub">${sub}</span></span><span class="chev"></span></button>`);
  if (isIOS && !standalone) out.push(`<div class="note"><b>Thêm vào màn hình chính trước khi nhập dữ liệu.</b><br>Bấm nút Chia sẻ của Safari, chọn "Thêm vào MH chính", rồi mở app từ biểu tượng mới. Safari và app ngoài màn hình chính lưu dữ liệu riêng, không dùng chung.</div>`);
  if (due) job('count', `Tới hạn đếm tiền ngày ${dmy(due)}`, 'Nhập số đã đếm', 'count', `data-date="${due}"`);
  if (diffs.length) job('', `${diffs.length} chỗ lệch chưa xử lý`, diffs.slice(0, 3).map(x => `${esc(srcName(x.s))}, ${dmy(x.c.date)}: ${x.r.diff > 0 ? 'dư' : 'thiếu'} ${amt(Math.abs(x.r.diff))}`).join('<br>'), 'tab', 'data-k="count"', 'warn');
  if (rules.length) job('recurring', `${rules.length} khoản định kỳ tới hạn`, 'Xem và ghi', 'recurring');
  if (list.length && !meta('countDay')) job('count', 'Chưa chọn ngày đếm tiền hằng tháng', 'Chọn ngày đếm', 'settings');
  if (n >= 20 && (!bk || L.addDays(bk, 30) < now)) job('save', bk ? `Lần sao lưu gần nhất: ${dmy(bk)}` : 'Chưa sao lưu lần nào', 'Dữ liệu chỉ nằm trên máy này, xoá app là mất. Bấm để sao lưu.', 'backup');
  const monthBox = `<div class="inner"><div class="head"><h2>${L.monthName(m)}</h2><button class="link" data-act="report">Báo cáo</button></div>${inOut(r)}</div>`, jobs = todo.length ? `<div class="card list">${todo.join('')}</div>` : '';
  if (list.length) out.push(`<section class="card top"><h1 class="sub">Tổng số dư</h1><p class="hero n">${money(total)}</p>${monthBox}</section>`, jobs);
  else out.push(jobs);
  if (!list.length) out.push(`<div><h1>Sổ Thu Chi</h1><p class="sub">Dữ liệu chỉ lưu trên máy này.</p></div><div class="card stack"><div><h2>1. Thêm nguồn tiền</h2><p class="sub">Tiền mặt, ngân hàng, ví điện tử, kèm số dư đang có.</p></div><button class="btn" data-act="source">Thêm nguồn tiền</button><div><h2>2. Chuyển dữ liệu từ Money Lover</h2><p class="sub">Chọn file CSV đã xuất. File được đọc ngay trên máy.</p></div><button class="btn alt" data-act="import">Nhập file CSV</button></div>`);
  else {
    out.push(`<section class="tight"><div class="head"><h2>Nguồn tiền</h2><button class="link" data-act="source">Thêm nguồn</button></div><div class="card list">${list.map(s => { const x = b.get(s.id); return `<button class="row" data-act="srcView" data-id="${esc(s.id)}"><i class="badge">${ico(ICON[s.kind] ? s.kind : 'other')}</i><span class="grow"><b>${esc(s.name)}</b><span class="sub">${x ? 'Mốc đếm ' + dmy(x.base.date) : 'Chưa có mốc đếm'}</span></span><span class="n chev">${x ? money(x.amount) : 'Chưa rõ'}</span></button>`; }).join('')}</div></section>`);
  }
  if (n || list.length) {
    if (!list.length) out.push(`<section class="card top">${monthBox}</section>`);
    const bs = budgetRows(m);
    if (bs) out.push(`<section class="tight"><div class="head"><h2>Ngân sách</h2><button class="link" data-act="budgets">Sửa</button></div><div class="card list">${bs}</div></section>`);
    const recent = txns().sort(newest).slice(0, 5);
    out.push(`<section class="tight"><div class="head"><h2>Vừa ghi</h2><button class="link" data-act="tab" data-k="book">Xem sổ</button></div><div class="card list">${recent.map(t => txRow(t, true)).join('') || empty('Chưa có khoản nào. Bấm dấu + để ghi.')}</div></section>`);
  }
  return out.join('');
}

const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const inFilter = t => !filter || (filter === '?' ? !t.src : t.src === filter || t.dst === filter);
function bookList(wholeMonth) {
  const q = plain(find.trim()), qn = q.replace(/\./g, '');
  return txns().filter(t => (q ? plain(`${label(t)} ${t.note || ''}`).includes(q) || (/^\d+$/.test(qn) && String(t.amount).includes(qn)) : !wholeMonth && calDay ? t.date === calDay : t.date.startsWith(month))
    && inFilter(t)).sort(newest);
}
function calendar() {
  const nets = L.dayNets(bookList(true)), now = today();
  return `<div class="card cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => `<span class="wd">${d}</span>`).join('')}${L.calendarDays(month).map(d => {
    const n = +d.slice(8), v = nets.get(d);
    if (!d.startsWith(month)) return `<span class="off">${n}</span>`;
    return `<button data-act="day" data-date="${d}" class="${d > now ? 'later' : ''} ${v === undefined ? '' : 'has'}" ${d === now ? 'aria-current="date"' : ''} aria-pressed="${d === calDay}" aria-label="${dmy(d)}${v === undefined ? '' : `, ${v > 0 ? 'thu nhiều hơn chi' : v < 0 ? 'chi nhiều hơn thu' : 'thu bằng chi'} ${money(Math.abs(v))}`}"><b>${n}</b>${v === undefined ? '' : `<small class="n ${v > 0 ? 'plus' : v < 0 ? 'minus' : ''}">${L.short(Math.abs(v))}</small>`}</button>`;
  }).join('')}</div>`;
}
function bookBody() {
  const list = bookList(), r = { in: 0, out: 0 }, days = new Map();
  for (const t of bookList(true)) { if (r[t.type] !== undefined && !t.excl) r[t.type] += t.amount; }
  for (const t of list.slice(0, 400)) days.set(t.date, [...(days.get(t.date) || []), t]);
  const off = meta('calHidden', false);
  return `<div class="stack">${find && !list.length ? '' : `<div class="card total">${inOut(r)}${find ? '' : `<button class="caltog" data-act="calToggle" aria-expanded="${!off}">${off ? 'Hiện lịch' : 'Ẩn lịch'}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${off ? 'M2 4l4 4 4-4' : 'M2 8l4-4 4 4'}"/></svg></button>`}</div>`}
  ${find || off ? '' : calendar()}
  ${!find && calDay ? `<div class="head"><b>Đang xem ngày ${dmy(calDay)}</b><button class="link" data-act="day" data-date="${calDay}">Xem cả tháng</button></div>` : ''}
  ${list.length ? '' : empty(find ? 'Không tìm thấy khoản nào.' : calDay ? 'Ngày này chưa có khoản nào. Bấm dấu + để ghi.' : 'Tháng này chưa có khoản nào.')}
  ${filter === '?' && list.length && srcs().length ? `<button class="btn alt" data-act="assign">Gán nguồn cho ${list.length} khoản này</button>` : ''}
  ${[...days].map(([d, l]) => { const net = L.dayNets(l).get(d); return `<section class="card list"><div class="day"><span>${dmy(d)}</span>${list.length <= 400 ? (net === undefined ? '' : amt(net, true)) : ''}</div>${l.map(t => txRow(t)).join('')}</section>`; }).join('')}
  ${list.length > 400 ? `<p class="sub">Đang hiện 400 trên ${list.length} khoản. Tìm cụ thể hơn để thu hẹp.</p>` : ''}</div>`;
}
function book() { return `<h1>Sổ giao dịch</h1><div class="tight"><input id="find" type="search" placeholder="Tìm nhóm, ghi chú, số tiền" aria-label="Tìm trong mọi tháng" value="${esc(find)}">
  <select data-ch="filter" aria-label="Lọc nguồn tiền">${opts([['', 'Mọi nguồn tiền'], ...srcs(true).map(s => [s.id, s.name]), ['?', 'Chưa rõ nguồn']], filter)}</select>${find ? '<p class="sub">Đang tìm trong mọi tháng</p>' : monthPick(month, 'month')}</div><div id="book">${bookBody()}</div>`; }

const TAG = r => r.status === 'first' ? '<span class="tag first">Mốc đầu</span>' : r.status === 'ok' ? '<span class="tag ok">✓ Khớp</span>' : `<span class="tag ${r.status}">${r.status === 'diff' ? '! ' : ''}${r.diff > 0 ? 'Dư' : 'Thiếu'} <span class="n">${money(Math.abs(r.diff))}</span>${r.status === 'kept' ? ' · đã để đó' : ''}</span>`;
function countPage() {
  const cs = counts().sort((a, b) => a.date < b.date ? 1 : -1), due = dueCount();
  if (!srcs(true).length) return `<h1>Đối soát</h1><div class="card stack"><p>Thêm nguồn tiền trước, rồi nhập số đã đếm ở từng mốc ngày.</p><button class="btn" data-act="source">Thêm nguồn tiền</button></div>`;
  return `<h1>Đối soát</h1><div class="card top tight"><p>${meta('countDay') ? `Đếm hằng tháng vào ${meta('countDay') === 31 ? 'ngày cuối tháng' : 'ngày ' + meta('countDay')}.` : 'Chưa chọn ngày đếm hằng tháng.'} Số đếm là số cuối ngày.</p><button class="btn" data-act="count" ${due ? `data-date="${due}"` : ''}>${due ? `Nhập số đếm ngày ${dmy(due)}` : 'Đếm tiền'}</button></div>
  ${cs.map(c => `<section class="card list"><div class="day head"><h2>${dmy(c.date)}</h2><button class="link" data-act="count" data-date="${c.date}">Sửa số đếm</button></div>${Object.keys(c.items).filter(s => S.sources.has(s)).map(s => { const r = L.reconcile(txns(), counts(), c, s); return `<button class="row" data-act="recon" data-id="${esc(c.id)}" data-src="${esc(s)}"><span class="grow"><b>${esc(srcName(s))}</b>${TAG(r)}</span><span class="n chev">${money(r.actual)}</span></button>`; }).join('')}</section>`).join('') || empty('Chưa có mốc đếm nào.')}`;
}
function more() {
  const g = (t, l) => `<section class="tight"><h2>${t}</h2><div class="card list">${l.map(([a, n, d]) => `<button class="row" data-act="${a}"><span class="grow"><b>${n}</b>${d ? `<span class="sub">${d}</span>` : ''}</span><span class="chev"></span></button>`).join('')}</div></section>`;
  const bk = meta('backup');
  return `<h1>Thêm</h1><section class="tight"><h2>Theo dõi</h2><div class="tiles">${[['report', 'Báo cáo'], ['budgets', 'Ngân sách'], ['debts', 'Vay nợ'], ['recurring', 'Khoản định kỳ']].map(([a, t]) => `<button data-act="${a}">${ico(a)}<b>${t}</b></button>`).join('')}</div></section>`
    + g('Thiết lập', [['sources', 'Nguồn tiền'], ['cats', 'Nhóm thu chi'], ['settings', 'Ngày đếm hằng tháng']])
    + g('Dữ liệu', [['import', 'Nhập từ Money Lover', 'File CSV, đọc ngay trên máy'], ['backup', 'Sao lưu', bk ? 'Lần gần nhất ' + dmy(bk) : 'Chưa sao lưu lần nào'], ['restore', 'Khôi phục từ bản sao lưu'], ['csv', 'Xuất giao dịch ra CSV'], ...(meta('imports', []).length ? [['imports', 'Các lần đã nhập', 'Hoàn tác một lần nhập']] : [])]);
}
function budgetRows(m) {
  const r = L.monthTotals(txns(), m);
  return all('budgets').map(b => ({ b, name: b.id === '*' ? 'Tổng chi' : catName(b.id), used: b.id === '*' ? r.out : r.cats.out.get(b.id) || 0 })).sort((a, b) => (b.b.id === '*') - (a.b.id === '*') || byName(a, b)).map(({ b, name, used }) => {
    const left = b.amount - used;
    return `<button class="row" data-act="budget" data-id="${esc(b.id)}"><span class="grow"><b>${esc(name)}</b><span class="sub">${amt(used)} trên ${amt(b.amount)}</span><span class="meter b ${left < 0 ? 'over' : ''}" style="display:block"><i style="width:${Math.min(100, used / b.amount * 100)}%"></i></span></span><span class="right sub ${left < 0 ? 'over' : ''}">${left < 0 ? '! Vượt' : 'Còn'}<br><span class="n">${money(Math.abs(left))}</span></span></button>`;
  }).join('');
}

// ---------- ghi khoản ----------
async function newCat(kind, set) {
  const name = prompt(kind === 'in' ? 'Tên nhóm thu mới' : 'Tên nhóm chi mới')?.trim();
  if (!name) return;
  const old = cats(kind).find(c => c.name.toLowerCase() === name.toLowerCase());
  const c = old || { id: uid(), name, kind };
  if (old || await save([['cats', 'put', c]])) set(c.id);
}
function catPicker(f, kind) {
  const use = new Map(), lim = L.addDays(today(), -90);
  for (const t of txns()) if (t.type === kind && t.date >= lim) use.set(t.cat, (use.get(t.cat) || 0) + 1);
  const top = [...use].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(id => S.cats.has(id)).slice(0, 6);
  return `<div class="f"><span>Nhóm</span>${top.length ? `<div class="chips">${top.map(id => `<button type="button" data-act="set" data-k="cat" data-v="${esc(id)}" aria-pressed="${f.cat === id}">${esc(catName(id))}</button>`).join('')}</div>` : ''}<select data-f="cat" data-re aria-label="Nhóm">${opts([['', 'Chọn nhóm'], ...cats(kind).map(c => [c.id, c.name]), ['+', 'Tạo nhóm mới…']], f.cat)}</select></div>`;
}
const major = t => DEBT[t] ? 'debt' : t;
function txFields(f) {
  const m = major(f.type), dir = dirOf({ ...f, amount: 1 }), names = [...new Set(L.debts(txns()).map(p => p.name))];
  return `${seg('type', m, [['out', 'Chi'], ['in', 'Thu'], ['xfer', 'Chuyển'], ['debt', 'Vay nợ']])}
  ${m === 'debt' ? seg('type', f.type, Object.entries(DEBT)) : ''}
  <div class="card top amount ${dir > 0 ? 'plus' : dir < 0 ? 'minus' : ''}"><p class="sub">Số tiền</p>${moneyIn('amount', f.amount, { big: true })}</div>
  ${m === 'xfer' ? field('Từ nguồn', srcSelect('src', f.src, false)) + field('Đến nguồn', srcSelect('dst', f.dst, false)) : field({ in: 'Nguồn nhận tiền', borrow: 'Nguồn nhận tiền', collect: 'Nguồn nhận tiền' }[f.type] || 'Nguồn bị trừ tiền', srcSelect('src', f.src))}
  ${m === 'in' || m === 'out' ? catPicker(f, m) : ''}
  ${m === 'debt' ? field('Người vay hoặc cho vay', `<input data-f="person" list="people" autocomplete="off" value="${esc(f.person)}">`) + `<datalist id="people">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}`;
}
function txChange(f, k, me, e) {
  if (k === 'type') { if (f.type === 'debt') f.type = 'lend'; if (f.cat && S.cats.get(f.cat)?.kind !== f.type) f.cat = ''; if (f.type === 'xfer' && f.src === '?') f.src = ''; }
  if (k === 'cat' && f.cat === '+' && e.type === 'change') { f.cat = ''; newCat(f.type, id => { f.cat = id; }).then(() => me.draw()); }
}
function txCheck(f) {
  if (!(f.amount > 0)) return 'Nhập số tiền';
  if (!f.src) return 'Chọn nguồn tiền';
  if (f.type === 'xfer') { if (!f.dst) return 'Chọn nguồn đến'; if (f.src === f.dst) return 'Hai nguồn phải khác nhau'; }
  if ((f.type === 'in' || f.type === 'out') && !f.cat) return 'Chọn nhóm';
  if (DEBT[f.type] && !f.person?.trim()) return 'Nhập tên người vay hoặc cho vay';
}
const clean = f => ({ type: f.type, amount: f.amount, src: f.src === '?' ? null : f.src, dst: f.type === 'xfer' ? f.dst : undefined, cat: f.type === 'in' || f.type === 'out' ? f.cat : undefined, person: DEBT[f.type] ? f.person.trim() : undefined, note: (f.note || '').trim() });
function txForm(pre = {}) {
  const old = pre.id && S.txns.get(pre.id);
  if (!srcs().length && !old) return toast('Thêm nguồn tiền trước khi ghi khoản mới', 'Thêm', () => ACT.source({}));
  const last = meta('lastSrc'), def = S.sources.has(last) && !S.sources.get(last).hidden ? last : srcs().length === 1 ? srcs()[0].id : '';
  const f = { type: 'out', date: today(), src: def, dst: '', cat: '', note: '', person: '', excl: false, amount: null, ...pre };
  if (old) f.src = old.src || '?';
  const s = sheet({
    title: old ? 'Sửa khoản' : 'Ghi khoản mới', f, change: txChange,
    view: f => `<div class="stack">${txFields(f)}${field('Ngày', `<input type="date" data-f="date" value="${esc(f.date)}">`)}${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}" autocomplete="off">`)}
      ${f.type === 'in' || f.type === 'out' ? `<label class="check"><input type="checkbox" data-f="excl" ${f.excl ? 'checked' : ''}>Không tính vào báo cáo và ngân sách</label>` : ''}
      ${old ? '<button class="btn bad" data-act="del">Xoá khoản này</button>' : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['txns', 'del', old.id]])) { me.close(); toast('Đã xoá khoản', 'Hoàn tác', () => save([['txns', 'put', old]])); } } },
    save: async f => {
      const err = txCheck(f) || (f.date ? '' : 'Chọn ngày');
      if (err) return err;
      const t = { ...(old || { id: uid(), t: Date.now() }), ...clean(f), date: f.date, excl: (f.type === 'in' || f.type === 'out') && !!f.excl };
      if (!await save([['txns', 'put', t], ...(t.src && !old ? [setMeta('lastSrc', t.src)] : [])])) return false;
      const hit = [t.src, t.dst].filter(Boolean).map(id => [id, lastCount(id)]).find(([, c]) => c && c.date >= t.date);
      setTimeout(() => {
        if (!hit) return toast('Đã lưu');
        const [id, c] = hit;
        const inFirst = counts().filter(x => Number.isFinite(x.items[id])).every(x => x.date >= t.date);
        toast(inFirst ? `Đã lưu. Khoản này không đổi số dư ${srcName(id)}, vì mốc đầu ${dmy(c.date)} đã gồm nó.` : `Đã lưu. Số dư ${srcName(id)} giữ theo số đếm ${dmy(c.date)}, khoản này chỉ tính vào đối soát.`);
      });
    },
  });
  if (!old && !pre.amount) $('.big', s.el)?.focus();
}

// ---------- đếm tiền ----------
function countForm(date) {
  const f = { date: date || today() };
  const loadDate = () => { for (const s of srcs(true)) f['v:' + s.id] = counts().find(c => c.date === f.date)?.items[s.id] ?? null; };
  loadDate();
  const line = s => {
    const v = f['v:' + s.id], e = f.date && L.expectedAt(txns(), counts(), s.id, f.date);
    if (v == null) return 'Để trống nếu không đếm nguồn này';
    if (!e) return 'Sẽ thành mốc đầu của nguồn này';
    const d = v - e.expected;
    return `Theo sổ ${amt(e.expected)} · ${d === 0 ? '<span class="tag ok">✓ khớp</span>' : `<span class="tag diff">! ${d > 0 ? 'dư' : 'thiếu'} ${amt(Math.abs(d))}</span>`}`;
  };
  const list = () => srcs(true).filter(s => !s.hidden || f['v:' + s.id] != null);
  const rows = () => `${list().map(s => `<div class="f"><span>${esc(s.name)}</span>${moneyIn('v:' + s.id, f['v:' + s.id], { signed: true, name: 'Số thực tế của ' + s.name })}<div class="sub" data-line="${esc(s.id)}">${line(s)}</div></div>`).join('')}
      ${counts().some(c => c.date === f.date) ? '<button class="btn bad" data-act="del">Xoá mốc đếm này</button>' : ''}`;
  sheet({
    title: 'Đếm tiền', f,
    change: (f, k, me) => {
      if (k === 'date' && f.date) { loadDate(); $('#counts', me.el).innerHTML = rows(); }
      if (k.startsWith('v:')) { const id = k.slice(2), p = me.el.querySelector(`[data-line="${CSS.escape(id)}"]`); if (p) p.innerHTML = line(S.sources.get(id)); }
    },
    view: f => `<div class="stack">${field('Ngày đếm', `<input type="date" data-f="date" max="${today()}" value="${esc(f.date)}">`)}
      <div class="note plain">Nhập số có vào cuối ngày này. Mọi khoản ghi trong ngày được coi là đã nằm trong số đếm.</div>
      <div id="counts" class="stack">${rows()}</div></div>`,
    acts: { del: async (_, me) => { const c = counts().find(c => c.date === f.date); if (!confirm(`Xoá mốc đếm ${dmy(f.date)}? Số dư sẽ tính lại từ mốc trước đó.`)) return; if (await save([['counts', 'del', c.id]])) { me.close(); toast('Đã xoá mốc đếm', 'Hoàn tác', () => save([['counts', 'put', c]])); } } },
    save: async f => {
      if (!f.date) return 'Chọn ngày đếm';
      if (f.date > today()) return 'Không đếm cho ngày chưa tới';
      const old = counts().find(c => c.date === f.date), items = {};
      for (const s of srcs(true)) if (f['v:' + s.id] != null) items[s.id] = f['v:' + s.id];
      if (!Object.keys(items).length) return 'Nhập số của ít nhất một nguồn';
      if (!await save([['counts', 'put', { ...(old || { id: uid(), date: f.date }), items }]])) return false;
      tab = 'count'; render(); scrollTo(0, 0);
      const n = openDiffs().filter(x => x.c.date === f.date).length;
      setTimeout(() => toast(n ? `Đã lưu mốc ${dmy(f.date)}. ${n} nguồn bị lệch.` : `Đã lưu mốc ${dmy(f.date)}. Không có nguồn nào lệch.`));
    },
  });
}
function reconView({ id, src }) {
  sheet({
    title: srcName(src), live: true,
    view: () => {
      const c = S.counts.get(id);
      if (!c || !Number.isFinite(c.items[src])) return empty('Mốc đếm này đã bị xoá.');
      const r = L.reconcile(txns(), counts(), c, src);
      if (r.status === 'first') return `<div class="stack"><div class="card top"><p class="sub">Mốc đầu, cuối ngày ${dmy(c.date)}</p><p class="hero n">${money(r.actual)}</p></div><p class="sub">Đây là số dư khởi điểm nên chưa có gì để so. Từ mốc sau, app sẽ lấy số này cộng trừ các khoản thu chi rồi so với số bạn đếm.</p></div>`;
      const row = (n, v) => v ? `<tr><td>${n}</td><td>${amt(v, true)}</td></tr>` : '';
      const l = txns().filter(t => (t.src === src || t.dst === src) && t.date > r.base.date && t.date <= c.date).sort(newest);
      return `<div class="stack"><div class="card eq"><table class="sum"><tr><td>Đếm được ${dmy(r.base.date)}</td><td>${amt(r.base.items[src])}</td></tr>${row('Thu', r.flow.in)}${row('Chi', r.flow.out)}${row('Chuyển giữa nguồn', r.flow.xfer)}${row('Vay nợ', r.flow.debt)}
        <tr class="line"><td>Phải có</td><td>${amt(r.expected)}</td></tr><tr><td>Đếm được ${dmy(c.date)}</td><td>${amt(r.actual)}</td></tr><tr class="line res ${r.status}"><td>${r.diff === 0 ? '✓ ' : '! '}${r.diff === 0 ? 'Khớp' : r.diff > 0 ? 'Dư' : 'Thiếu'}</td><td>${amt(Math.abs(r.diff))}</td></tr></table></div>
        ${r.unknown && r.diff ? `<div class="note">Trong kỳ có ${r.unknown} khoản chưa rõ nguồn. Chúng chưa được tính vào đây và có thể là lý do bị lệch.<br><button class="link" data-act="unknown">Xem các khoản đó</button></div>` : ''}
        ${r.status === 'diff' ? `<div class="tight"><button class="btn" data-act="missing">Ghi khoản bị quên</button><button class="btn alt" data-act="adjust">Tạo khoản Chênh lệch ${money(Math.abs(r.diff))}</button><button class="btn alt" data-act="keep">Để đó</button></div>` : ''}
        ${r.status === 'kept' ? '<div class="note plain">Bạn đã chọn để đó. Kỳ sau vẫn tính tiếp từ số đã đếm.<br><button class="link" data-act="unkeep">Mở lại để xử lý</button></div>' : ''}
        <section class="tight"><h2>Các khoản trong kỳ</h2><div class="card list">${l.map(t => txRow(t, true)).join('') || empty('Không có khoản nào.')}</div></section></div>`;
    },
    acts: {
      unknown: () => listSheet('Chưa rõ nguồn', () => { const c = S.counts.get(id), r = L.reconcile(txns(), counts(), c, src); return r.base ? txns().filter(t => !t.src && t.date > r.base.date && t.date <= c.date) : []; }),
      missing: () => { const c = S.counts.get(id), r = L.reconcile(txns(), counts(), c, src); txForm({ type: r.diff > 0 ? 'in' : 'out', amount: Math.abs(r.diff), src, date: c.date }); },
      adjust: async () => {
        const c = S.counts.get(id), r = L.reconcile(txns(), counts(), c, src), type = r.diff > 0 ? 'in' : 'out';
        if (r.status !== 'diff') return;
        const cat = { id: 'adj-' + type, name: 'Chênh lệch', kind: type }, t = { id: uid(), t: Date.now(), type, amount: Math.abs(r.diff), src, cat: cat.id, date: c.date, note: `Điều chỉnh theo số đếm ${dmy(c.date)}`, excl: false };
        if (await save([...(S.cats.has(cat.id) ? [] : [['cats', 'put', cat]]), ['txns', 'put', t]])) toast('Đã tạo khoản Chênh lệch', 'Hoàn tác', () => save([['txns', 'del', t.id]]));
      },
      keep: () => { const c = S.counts.get(id); save([['counts', 'put', { ...c, kept: { ...c.kept, [src]: L.reconcile(txns(), counts(), c, src).diff } }]]); },
      unkeep: () => { const c = S.counts.get(id), kept = { ...c.kept }; delete kept[src]; save([['counts', 'put', { ...c, kept }]]); },
    },
  });
}
const listSheet = (title, get) => sheet({ title, live: true, view: () => { const l = get().sort(newest); return `<div class="card list">${l.slice(0, 400).map(t => txRow(t, true)).join('') || empty('Không có khoản nào.')}</div>${l.length > 400 ? `<p class="sub">Đang hiện 400 trên ${l.length} khoản.</p>` : ''}`; } });

// ---------- nguồn tiền ----------
function sourceForm(id) {
  const old = S.sources.get(id);
  sheet({
    title: old ? 'Sửa nguồn tiền' : 'Thêm nguồn tiền', f: { name: '', kind: 'cash', hidden: false, amount: null, date: today(), ...old },
    view: f => `<div class="stack">${field('Tên nguồn', `<input data-f="name" placeholder="Ví dụ: Tiền mặt, Vietcombank, Momo" value="${esc(f.name)}">`)}${field('Loại', `<select data-f="kind">${opts(Object.entries(KIND), f.kind)}</select>`)}
      ${old ? `<label class="check"><input type="checkbox" data-f="hidden" ${f.hidden ? 'checked' : ''}>Ẩn nguồn này (vẫn giữ lịch sử)</label><button class="btn bad" data-act="del">Xoá nguồn</button>`
        : `<div class="f"><span>Số dư đang có</span>${moneyIn('amount', f.amount, { signed: true })}</div>${field('Số này là cuối ngày', `<input type="date" data-f="date" max="${today()}" value="${esc(f.date)}">`)}<div class="note plain">Khoản ghi trong đúng ngày này được coi là đã nằm trong số dư. Nếu hôm nay còn thu chi tiếp, hãy chọn hôm qua và nhập số dư cuối ngày hôm qua.</div>`}</div>`,
    acts: { del: async (_, me) => {
      const used = txns().some(t => t.src === id || t.dst === id) || all('recurring').some(r => r.src === id || r.dst === id);
      if (used) return toast('Nguồn này đang có giao dịch nên không xoá được. Bạn có thể ẩn nó.');
      if (!confirm(`Xoá nguồn ${old.name} và các số đã đếm của nó?`)) return;
      const ops = [['sources', 'del', id]];
      for (const c of counts()) if (id in c.items) { const items = { ...c.items }; delete items[id]; ops.push(Object.keys(items).length ? ['counts', 'put', { ...c, items }] : ['counts', 'del', c.id]); }
      if (await save(ops)) me.close();
    } },
    save: async f => {
      const name = f.name.trim();
      if (!name) return 'Nhập tên nguồn';
      if (all('sources').some(s => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) return 'Đã có nguồn trùng tên';
      const s = { id: id || uid(), name, kind: f.kind, hidden: !!f.hidden, order: old?.order ?? Date.now() }, ops = [['sources', 'put', s]];
      if (!old && f.amount != null) {
        if (!f.date || f.date > today()) return 'Ngày của số dư không hợp lệ';
        const c = counts().find(c => c.date === f.date) || { id: uid(), date: f.date, items: {} };
        ops.push(['counts', 'put', { ...c, items: { ...c.items, [s.id]: f.amount } }]);
      }
      return await save(ops);
    },
  });
}
const srcView = id => sheet({
  title: srcName(id), live: true,
  view: () => {
    const b = L.balance(txns(), counts(), id, today()), l = txns().filter(t => t.src === id || t.dst === id).sort(newest);
    return `<div class="stack"><div class="card top"><p class="sub">${b ? `Số dư, tính từ mốc ${dmy(b.base.date)}` : 'Chưa có mốc đếm nên chưa tính được số dư'}</p><p class="hero n">${b ? money(b.amount) : 'Chưa rõ'}</p></div><div class="two"><button class="btn alt" data-act="count">Đếm tiền</button><button class="btn alt" data-act="source" data-id="${esc(id)}">Sửa nguồn</button></div><div class="card list">${l.slice(0, 200).map(t => txRow(t, true)).join('') || empty('Chưa có khoản nào.')}</div>${l.length > 200 ? '<p class="sub">Đang hiện 200 khoản mới nhất. Xem đủ ở tab Sổ.</p>' : ''}</div>`;
  },
});

// ---------- báo cáo ----------
const reportView = () => sheet({
  title: 'Báo cáo', live: true,
  view: () => {
    const ms = [5, 4, 3, 2, 1, 0].map(i => L.shiftMonth(repMonth, -i)), d = ms.map(m => L.monthTotals(txns(), m)), cur = d[5];
    const max = Math.max(1, ...d.flatMap(x => [x.in, x.out])), p = 10 ** Math.floor(Math.log10(max)), top = [1, 2, 5, 10].map(k => k * p).find(x => x >= max);
    const list = [...cur.cats[repType]].sort((a, b) => b[1] - a[1]), tot = cur[repType];
    return `<div class="stack">${monthPick(repMonth, 'repMonth')}
      <div class="card total">${inOut(cur)}<div class="net"><span class="sub">Thu trừ chi</span><b>${tint(cur.in - cur.out)}</b></div></div>
      <section class="card tight"><h2>Sáu tháng</h2><p class="sub"><i class="dot"></i>Thu &nbsp; <i class="dot out"></i>Chi &nbsp; Bấm cột để xem tháng đó</p>
      <div class="chart"><div class="grid">${[1, .5, 0].map(k => `<i style="top:${(1 - k) * 100}%">${top * k ? L.compact(top * k) : 0}</i>`).join('')}</div>${ms.map((m, i) => `<button data-act="repMonth" data-m="${m}" aria-pressed="${m === repMonth}" aria-label="${L.monthName(m)}: thu ${money(d[i].in)}, chi ${money(d[i].out)}" title="Thu ${money(d[i].in)}, chi ${money(d[i].out)}"><u style="height:${d[i].in / top * 100}%"></u><u class="out" style="height:${d[i].out / top * 100}%"></u><small>${+m.slice(5)}/${m.slice(2, 4)}</small></button>`).join('')}</div>
      <details><summary>Xem dạng bảng</summary><table class="data"><tr><th>Tháng</th><th>Thu</th><th>Chi</th></tr>${ms.map((m, i) => `<tr><td>${m.slice(5)}/${m.slice(0, 4)}</td><td>${tint(d[i].in)}</td><td>${tint(-d[i].out)}</td></tr>`).join('')}</table></details></section>
      <section class="tight"><h2>Theo nhóm, ${L.monthName(repMonth).toLowerCase()}</h2><div class="seg"><button data-act="repType" data-k="out" aria-pressed="${repType === 'out'}">Chi</button><button data-act="repType" data-k="in" aria-pressed="${repType === 'in'}">Thu</button></div>
      <div class="card list">${list.map(([c, v]) => `<button class="row" data-act="catTx" data-id="${esc(c)}"><span class="grow"><b>${esc(catName(c))}</b><span class="meter ${repType === 'out' ? 'o' : ''}" style="display:block"><i style="width:${v / list[0][1] * 100}%"></i></span></span><span class="right"><span class="n">${money(v)}</span><br><span class="sub">${String(Math.round(v / tot * 1000) / 10).replace('.', ',')}%</span></span></button>`).join('') || empty('Tháng này chưa có khoản nào.')}</div></section>
      <p class="sub">Không gồm chuyển tiền giữa nguồn, vay nợ và các khoản được đánh dấu không tính báo cáo.</p></div>`;
  },
  acts: {
    repMonth: (d, me) => { repMonth = d.m || L.shiftMonth(repMonth, +d.n); me.draw(); },
    repType: (d, me) => { repType = d.k; me.draw(); },
    catTx: d => { const m = repMonth, k = repType; listSheet(catName(d.id), () => txns().filter(t => t.type === k && t.cat === d.id && !t.excl && t.date.startsWith(m))); },
  },
});

// ---------- ngân sách, vay nợ, định kỳ ----------
const budgetsView = () => sheet({ title: 'Ngân sách', live: true, view: () => { const r = budgetRows(L.monthOf(today())); return `<div class="stack"><p class="sub">Hạn mức chi, áp dụng cho mỗi tháng. Đang xem ${L.monthName(L.monthOf(today())).toLowerCase()}.</p>${r ? `<div class="card list">${r}</div>` : ''}<button class="btn" data-act="budget">Thêm ngân sách</button></div>`; } });
function budgetForm(id) {
  const old = S.budgets.get(id), free = [['*', 'Tổng chi'], ...cats('out').map(c => [c.id, c.name])].filter(([k]) => k === id || !S.budgets.has(k));
  sheet({
    title: old ? 'Sửa ngân sách' : 'Thêm ngân sách', f: { id: id || '', amount: old?.amount ?? null },
    view: f => `<div class="stack">${old ? `<h2>${esc(id === '*' ? 'Tổng chi' : catName(id))}</h2>` : field('Nhóm chi', `<select data-f="id">${opts([['', 'Chọn nhóm'], ...free], f.id)}</select>`)}<div class="f"><span>Hạn mức mỗi tháng</span>${moneyIn('amount', f.amount, { big: true })}</div>${old ? '<button class="btn bad" data-act="del">Xoá ngân sách</button>' : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['budgets', 'del', id]])) { me.close(); toast('Đã xoá ngân sách', 'Hoàn tác', () => save([['budgets', 'put', old]])); } } },
    save: f => !f.id ? 'Chọn nhóm chi' : !(f.amount > 0) ? 'Nhập hạn mức' : save([['budgets', 'put', { id: f.id, amount: f.amount }]]),
  });
}
const debtsView = () => sheet({
  title: 'Vay nợ', live: true,
  view: () => {
    const p = L.debts(txns()), part = (title, k, act, verb) => { const l = p.filter(x => x[k] !== 0).sort((a, b) => b[k] - a[k]); return `<section class="tight"><div class="head"><h2>${title}</h2><b class="n">${money(l.reduce((a, x) => a + x[k], 0))}</b></div><div class="card list">${l.map(x => `<div class="row"><button class="grow" data-act="person" data-name="${esc(x.name)}"><b>${esc(x.name)}</b><span class="n sub">${x[k] < 0 ? 'Trả dư ' : ''}${money(Math.abs(x[k]))}</span></button>${x[k] > 0 ? `<button class="link" data-act="settle" data-type="${act}" data-name="${esc(x.name)}" data-n="${x[k]}">${verb}</button>` : ''}</div>`).join('') || empty('Không có.')}</div></section>`; };
    return `<div class="stack">${part('Người khác nợ mình', 'theyOwe', 'collect', 'Ghi thu nợ')}${part('Mình nợ người khác', 'iOwe', 'repay', 'Ghi trả nợ')}<button class="btn" data-act="add" data-type="lend">Ghi khoản vay nợ</button></div>`;
  },
  acts: { settle: d => txForm({ type: d.type, person: d.name, amount: +d.n }), person: d => listSheet(d.name, () => L.debts(txns()).find(x => x.name.toLowerCase() === d.name.toLowerCase())?.txns.slice() || []) },
});
const recurView = () => sheet({
  title: 'Khoản định kỳ', live: true,
  view: () => {
    const due = dueRules(), rest = all('recurring').filter(r => !due.includes(r)).sort((a, b) => L.recurDate(a) < L.recurDate(b) ? -1 : 1);
    const info = r => `<b>${esc(label(r))}</b><span class="sub">${tint(r.amount, dirOf(r))} · ${esc(srcName(r.src))} · mỗi ${r.every > 1 ? r.every + ' ' : ''}${UNIT[r.unit]}${r.note ? ' · ' + esc(r.note) : ''}</span>`;
    return `<div class="stack"><p class="sub">Tới hạn thì app hỏi lại, bạn bấm Ghi thì khoản mới vào sổ.</p>${due.map(r => `<div class="card tight"><div class="grow">${info(r)}</div><p>Tới hạn ${dmy(L.recurDate(r))}</p><div class="two"><button class="btn" data-act="post" data-id="${esc(r.id)}">Ghi</button><button class="btn alt" data-act="skip" data-id="${esc(r.id)}">Bỏ qua kỳ này</button></div><button class="link" data-act="rule" data-id="${esc(r.id)}">Sửa</button></div>`).join('')}
      ${rest.length ? `<div class="card list">${rest.map(r => `<button class="row" data-act="rule" data-id="${esc(r.id)}"><span class="grow">${info(r)}</span><span class="sub">${r.paused ? 'Tạm dừng' : dmy(L.recurDate(r))}</span></button>`).join('')}</div>` : ''}<button class="btn ${due.length ? 'alt' : ''}" data-act="rule">Thêm khoản định kỳ</button></div>`;
  },
  acts: {
    post: async d => { const r = S.recurring.get(d.id), date = L.recurDate(r), t = { ...clean(r), src: r.src, id: uid(), t: Date.now(), date, excl: false }; if (await save([['txns', 'put', t], ['recurring', 'put', { ...r, done: r.done + 1 }]])) toast(`Đã ghi ngày ${dmy(date)}`, 'Hoàn tác', () => save([['txns', 'del', t.id], ['recurring', 'put', r]])); },
    skip: async d => { const r = S.recurring.get(d.id); if (await save([['recurring', 'put', { ...r, done: r.done + 1 }]])) toast('Đã bỏ qua kỳ này', 'Hoàn tác', () => save([['recurring', 'put', r]])); },
  },
});
function ruleForm(id) {
  const old = S.recurring.get(id);
  if (!srcs().length) return toast('Thêm nguồn tiền trước');
  sheet({
    title: old ? 'Sửa khoản định kỳ' : 'Thêm khoản định kỳ', change: txChange,
    f: { type: 'out', amount: null, src: '', dst: '', cat: '', person: '', note: '', every: 1, unit: 'month', paused: false, ...old, ...(old && !old.src ? { src: '?' } : {}), next: old ? L.recurDate(old) : today() },
    view: f => `<div class="stack">${txFields(f)}<div class="two">${field('Lặp lại mỗi', `<input data-f="every" type="number" inputmode="numeric" min="1" max="99" value="${esc(f.every)}">`)}${field('Đơn vị', `<select data-f="unit">${opts(Object.entries(UNIT), f.unit)}</select>`)}</div>${field('Kỳ tới', `<input type="date" data-f="next" value="${esc(f.next)}">`)}${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}">`)}${old ? `<label class="check"><input type="checkbox" data-f="paused" ${f.paused ? 'checked' : ''}>Tạm dừng</label><button class="btn bad" data-act="del">Xoá khoản định kỳ</button>` : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['recurring', 'del', id]])) { me.close(); toast('Đã xoá khoản định kỳ', 'Hoàn tác', () => save([['recurring', 'put', old]])); } } },
    save: f => {
      const err = txCheck(f), every = Math.floor(+f.every);
      if (err) return err;
      if (!f.next) return 'Chọn ngày kỳ tới';
      if (!(every >= 1 && every <= 99)) return 'Số lần lặp phải từ 1 đến 99';
      const same = old && f.next === L.recurDate(old) && every === old.every && f.unit === old.unit; // giữ ngày gốc 31 khi không đổi lịch
      return save([['recurring', 'put', { id: id || uid(), ...clean(f), every, unit: f.unit, paused: !!f.paused, start: same ? old.start : f.next, done: same ? old.done : 0 }]]);
    },
  });
}

// ---------- thiết lập ----------
const sourcesView = () => sheet({ title: 'Nguồn tiền', live: true, view: () => `<div class="stack"><div class="card list">${srcs(true).map(s => `<button class="row" data-act="source" data-id="${esc(s.id)}"><span class="grow"><b>${esc(s.name)}</b><span class="sub">${KIND[s.kind] || ''}${s.hidden ? ' · đang ẩn' : ''}</span></span><span class="chev"></span></button>`).join('') || empty('Chưa có nguồn nào.')}</div><button class="btn" data-act="source">Thêm nguồn tiền</button></div>` });
const catsView = () => sheet({ title: 'Nhóm thu chi', live: true, view: () => `<div class="stack">${[['out', 'Nhóm chi'], ['in', 'Nhóm thu']].map(([k, n]) => `<section class="tight"><div class="head"><h2>${n}</h2><button class="link" data-act="newCat" data-k="${k}">Thêm</button></div><div class="card list">${cats(k).map(c => `<button class="row" data-act="cat" data-id="${esc(c.id)}"><span class="grow">${esc(c.name)}</span><span class="chev"></span></button>`).join('') || empty('Chưa có nhóm.')}</div></section>`).join('')}</div>`, acts: { newCat: d => newCat(d.k, () => {}) } });
function catForm(id) {
  const c = S.cats.get(id), sys = id.startsWith('adj-'), n = txns().filter(t => t.cat === id).length;
  sheet({
    title: 'Sửa nhóm', f: { name: c.name, to: '' },
    view: f => `<div class="stack">${field('Tên nhóm', `<input data-f="name" value="${esc(f.name)}">`)}<p class="sub">${n} khoản đang dùng nhóm này.</p>${sys ? '' : `${n || all('recurring').some(r => r.cat === id) ? field('Muốn xoá thì chuyển các khoản sang', `<select data-f="to">${opts([['', 'Chọn nhóm'], ...cats(c.kind).filter(x => x.id !== id).map(x => [x.id, x.name])], f.to)}</select>`) : ''}<button class="btn bad" data-act="del">Xoá nhóm</button>`}</div>`,
    acts: { del: async (_, me) => {
      const ts = txns().filter(t => t.cat === id), rs = all('recurring').filter(r => r.cat === id), to = me.f.to;
      if ((ts.length || rs.length) && !to) return toast('Chọn nhóm để chuyển các khoản sang trước');
      if (!confirm(`Xoá nhóm ${c.name}${ts.length ? ` và chuyển ${ts.length} khoản sang ${catName(to)}` : ''}?`)) return;
      if (await save([['cats', 'del', id], ['budgets', 'del', id], ...ts.map(t => ['txns', 'put', { ...t, cat: to }]), ...rs.map(r => ['recurring', 'put', { ...r, cat: to }])])) me.close();
    } },
    save: f => { const name = f.name.trim(); return !name ? 'Nhập tên nhóm' : cats(c.kind).some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase()) ? 'Đã có nhóm trùng tên' : save([['cats', 'put', { ...c, name }]]); },
  });
}
const settingsForm = () => sheet({
  title: 'Ngày đếm hằng tháng', f: { day: String(meta('countDay') || '') },
  view: f => `<div class="stack">${field('Đếm vào', `<select data-f="day">${opts([['', 'Không nhắc'], ...Array.from({ length: 28 }, (_, i) => [String(i + 1), 'Ngày ' + (i + 1)]), ['31', 'Ngày cuối tháng']], f.day)}</select>`)}<p class="sub">Tới hạn, app hiện nhắc ở màn Tổng quan khi bạn mở lên. App không gửi thông báo đẩy. Bạn vẫn đếm thêm lúc nào cũng được.</p></div>`,
  save: f => save([setMeta('countDay', +f.day || null), setMeta('countSince', today())]),
});

// ---------- nhập CSV ----------
const pickFile = (accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'; document.body.append(i); i.onchange = () => { const x = i.files[0]; i.remove(); if (x) fn(x); }; i.click(); };
const readFile = file => file.arrayBuffer();
function importCSV() {
  pickFile('.csv,.txt,text/csv,text/plain,text/comma-separated-values', async file => {
    let data;
    try { data = C.parseCSV(C.decode(await readFile(file))); } catch { return toast('Không đọc được file này'); }
    if (data.head.length < 3 || !data.rows.length) return toast('File này không giống CSV của Money Lover: không thấy các cột dữ liệu');
    importSheet(file.name, data);
  });
}
const FIELDS = { date: 'Ngày', amount: 'Số tiền', cat: 'Nhóm', note: 'Ghi chú', wallet: 'Ví', person: 'Người liên quan', type: 'Loại thu hoặc chi', currency: 'Loại tiền', excl: 'Không tính báo cáo' };
const CKIND = { sign: 'Theo dấu + hoặc −', out: 'Chi', in: 'Thu', lend: 'Cho vay', borrow: 'Đi vay', collect: 'Thu nợ', repay: 'Trả nợ', excl: 'Không tính vào báo cáo' };
function importSheet(name, { head, rows, broken }) {
  const f = { step: 1, map: C.guessColumns(head), kinds: {}, wallets: {} };
  const col = k => f.map[k] < 0 ? [] : rows.map(r => (r[f.map[k]] ?? '').trim());
  const setOrder = () => Object.assign(f, C.guessDateOrder(col('date').filter(Boolean)));
  setOrder();
  const step2 = () => {
    const am = col('amount').map(C.parseAmount), ty = col('type'), cs = col('cat'), st = new Map();
    f.signed = am.some(a => a < 0) || ty.some(Boolean);
    rows.forEach((_, i) => { const c = cs[i] || 'Chưa có nhóm', x = st.get(c) || { n: 0 }; x.n++; st.set(c, x); });
    f.cats = [...st].sort((a, b) => b[1].n - a[1].n);
    f.kinds = Object.fromEntries(f.cats.map(([c]) => [c, f.kinds[c] || C.guessKind(c) || (f.signed ? 'sign' : C.looksIncome(c) ? 'in' : 'out')]));
    f.ws = [...new Set(f.map.wallet < 0 ? [''] : col('wallet'))];
    f.wallets = Object.fromEntries(f.ws.map(w => [w, f.wallets[w] ?? '']));
  };
  const result = () => C.build(rows, { map: f.map, order: f.order, kinds: f.kinds, wallets: f.wallets, seen: new Set(txns().map(t => t.key).filter(Boolean)) });
  const views = {
    1: () => {
      const need = ['date', 'amount', 'cat'].filter(k => f.map[k] < 0);
      const ds = col('date').filter(Boolean).slice(0, 3);
      return `<p><b>${esc(name)}</b><br><span class="sub">${rows.length} dòng. Kiểm tra từng cột đã ghép đúng chưa.</span></p>${broken ? '<div class="note">File có dấu ngoặc kép chưa đóng, có thể bị thiếu dòng. Nên xuất lại file rồi thử lại.</div>' : ''}
      <div class="card stack">${Object.entries(FIELDS).map(([k, n]) => `<div>${field(n + (['date', 'amount', 'cat'].includes(k) ? '' : ' (không bắt buộc)'), `<select data-f="c:${k}">${opts([['-1', 'Không có'], ...head.map((h, i) => [String(i), h || 'Cột ' + (i + 1)])], String(f.map[k]))}</select>`)}${f.map[k] >= 0 ? `<p class="sub">Ví dụ: ${esc(col(k).filter(Boolean).slice(0, 2).join('; ').slice(0, 90)) || 'cột trống'}</p>` : ''}</div>`).join('')}</div>
      ${f.map.date >= 0 ? `<div class="card tight">${field('Kiểu ngày', `<select data-f="order" data-re>${opts([['dmy', 'Ngày/tháng/năm'], ['mdy', 'Tháng/ngày/năm']], f.order)}</select>`)}<p class="sub">${ds.map(d => `${esc(d)} được hiểu là ${dmy(C.parseDate(d, f.order)) || 'không đọc được'}`).join('<br>')}</p>${f.sure ? '' : '<p class="err">Trong file không có ngày nào đủ để phân biệt ngày với tháng. Bạn kiểm tra kỹ chỗ này.</p>'}</div>` : ''}
      ${need.length ? `<p class="err">Còn thiếu cột: ${need.map(k => FIELDS[k]).join(', ')}</p>` : ''}<button class="btn" data-act="next" ${need.length ? 'disabled' : ''}>Tiếp tục</button>`;
    },
    2: () => `<section class="tight"><h2>Nguồn tiền của giao dịch cũ</h2><div class="card stack">${f.ws.map((w, i) => field(w ? 'Ví: ' + esc(w) : 'Tất cả giao dịch', `<select data-f="w:${i}">${opts([['', 'Chưa rõ nguồn'], ...srcs(true).map(s => [s.id, s.name]), ...(f.ws.length > 1 ? [['skip', 'Không nhập ví này']] : [])], f.wallets[w])}</select>`)).join('')}</div><p class="sub">Chưa rõ nguồn: vẫn có trong sổ và báo cáo, không ảnh hưởng số dư từng nguồn.</p></section>
      <section class="tight"><h2>Loại của từng nhóm</h2>${f.signed ? '' : '<div class="note">Số tiền trong file không có dấu trừ, nên app phải đoán nhóm nào là thu, nhóm nào là chi. Bạn kiểm tra kỹ từng dòng.</div>'}<div class="card stack">${f.cats.map(([c, x], i) => field(`${esc(c)} (${x.n} khoản)`, `<select data-f="k:${i}">${opts(Object.entries(CKIND).filter(([k]) => k !== 'sign' || f.signed), f.kinds[c])}</select>`)).join('')}</div></section>
      <button class="btn" data-act="next">Xem trước</button><button class="btn alt" data-act="back">Quay lại</button>`,
    3: () => {
      const r = f.res, sum = k => r.txns.filter(t => t.type === k).reduce((a, t) => a + t.amount, 0), ds = r.txns.map(t => t.date).sort();
      return `<div class="card"><table class="sum"><tr><td>Dòng trong file</td><td class="n">${rows.length}</td></tr><tr><td>Sẽ nhập</td><td class="n">${r.txns.length}</td></tr>${r.dup ? `<tr><td>Đã nhập trước đây, bỏ qua</td><td class="n">${r.dup}</td></tr>` : ''}${r.skipped ? `<tr><td>Thuộc ví không nhập</td><td class="n">${r.skipped}</td></tr>` : ''}<tr><td>Không nhập được</td><td class="n">${r.errors.length}</td></tr>${ds.length ? `<tr><td>Khoảng ngày</td><td>${dmy(ds[0])} đến ${dmy(ds.at(-1))}</td></tr>` : ''}${['in', 'out', ...Object.keys(DEBT)].filter(k => sum(k)).map(k => `<tr><td>${k === 'in' ? 'Tổng thu' : k === 'out' ? 'Tổng chi' : DEBT[k]}</td><td>${amt(sum(k))}</td></tr>`).join('')}</table></div><p class="sub">So tổng thu, tổng chi với Money Lover trước khi nhập.</p>
      ${r.errors.length ? `<details class="card"><summary>${r.errors.length} dòng không nhập được</summary>${r.errors.slice(0, 100).map(e => `<p>Giao dịch thứ ${e.line - 1}: ${esc(e.why)}<br><span class="sub">${esc(e.text)}</span></p>`).join('')}${r.errors.length > 100 ? '<p class="sub">Chỉ hiện 100 dòng đầu.</p>' : ''}</details>` : ''}
      <section class="tight"><h2>Xem thử</h2><div class="card list">${r.txns.slice(0, 5).map(t => `<div class="row"><span class="grow"><b>${esc(t.catName)}</b><span class="sub">${dmy(t.date)} · ${esc(srcName(t.src))}${t.note ? ' · ' + esc(t.note) : ''}</span></span>${tint(t.amount, dirOf(t))}</div>`).join('') || empty('Không có khoản mới để nhập.')}</div></section>
      <button class="btn" data-act="go" ${r.txns.length ? '' : 'disabled'}>Nhập ${r.txns.length} khoản</button><button class="btn alt" data-act="back">Quay lại</button>`;
    },
  };
  let busy = false;
  sheet({
    title: 'Nhập từ Money Lover', f, view: () => `<div class="stack">${views[f.step]()}</div>`,
    change: (f, k, me, e) => {
      if (e.type !== 'change') return;
      const i = +k.slice(2), v = f[k];
      if (k[1] !== ':') return;
      if (k[0] === 'c') { f.map[k.slice(2)] = +v; if (k === 'c:date') setOrder(); me.draw(); }
      if (k[0] === 'w') f.wallets[f.ws[i]] = v;
      if (k[0] === 'k') f.kinds[f.cats[i][0]] = v;
    },
    acts: {
      next: (_, me) => { f.step++; f.step === 2 ? step2() : f.res = result(); me.draw(); me.el.scrollTop = 0; },
      back: (_, me) => { f.step--; me.draw(); me.el.scrollTop = 0; },
      go: async (_, me) => {
        if (busy) return;
        busy = true;
        const batch = uid(), ops = [], ids = new Map(all('cats').map(c => [c.kind + c.name.toLowerCase(), c.id])), T0 = Date.now();
        f.res.txns.forEach(({ catName: cn, person, ...t }, i) => {
          const x = { ...t, id: uid(), t: T0 + i, imp: batch };
          if (t.type === 'in' || t.type === 'out') {
            const k = t.type + cn.toLowerCase();
            if (!ids.has(k)) { const c = { id: uid(), name: cn, kind: t.type }; ids.set(k, c.id); ops.push(['cats', 'put', c]); }
            x.cat = ids.get(k);
          } else { x.person = person || ''; x.excl = false; }
          ops.push(['txns', 'put', x]);
        });
        ops.push(setMeta('imports', [...meta('imports', []), { id: batch, name, date: today(), n: f.res.txns.length }]));
        const n = f.res.txns.length, ok = await save(ops);
        busy = false;
        if (ok) { month = L.monthOf(f.res.txns.map(t => t.date).sort().at(-1)); tab = 'book'; calDay = ''; me.close(); render(); toast(`Đã nhập ${n} khoản`); }
      },
    },
  });
}
const importsView = () => sheet({
  title: 'Các lần đã nhập', live: true,
  view: () => `<div class="card list">${meta('imports', []).map(b => `<div class="row"><span class="grow"><b>${esc(b.name)}</b><span class="sub">${dmy(b.date)} · ${b.n} khoản</span></span><button class="link" data-act="undoImport" data-id="${esc(b.id)}">Hoàn tác</button></div>`).join('') || empty('Chưa nhập file nào.')}</div>`,
  acts: { undoImport: async d => { const l = txns().filter(t => t.imp === d.id); if (confirm(`Xoá ${l.length} khoản của lần nhập này, kể cả những khoản bạn đã sửa sau đó?`)) await save([...l.map(t => ['txns', 'del', t.id]), setMeta('imports', meta('imports', []).filter(b => b.id !== d.id))]); } },
});

// ---------- sao lưu ----------
async function give(name, text, type) {
  const file = new File([text], name, { type });
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function backup() {
  const data = { app: 'so-thu-chi', version: 1, at: new Date().toISOString() };
  for (const s of STORES) data[s] = all(s);
  if (await give(`so-thu-chi-${today()}.json`, JSON.stringify(data), 'application/json') && await save([setMeta('backup', today())])) toast('Đã tạo bản sao lưu. Giữ file này ở nơi an toàn.');
}
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
function validBackup(d) {
  if (d?.app !== 'so-thu-chi' || d.version !== 1) return false;
  const pos = n => Number.isSafeInteger(n) && n > 0, obj = o => o && typeof o === 'object' && !Array.isArray(o);
  return STORES.every(s => Array.isArray(d[s]) && d[s].every(o => obj(o) && typeof o.id === 'string'))
    && d.txns.every(t => ['in', 'out', 'xfer', ...Object.keys(DEBT)].includes(t.type) && pos(t.amount) && isDate(t.date))
    && d.counts.every(c => isDate(c.date) && obj(c.items) && Object.values(c.items).every(Number.isSafeInteger))
    && [...d.sources, ...d.cats].every(x => typeof x.name === 'string') && d.budgets.every(b => pos(b.amount))
    && d.recurring.every(r => isDate(r.start) && UNIT[r.unit] && pos(r.every) && Number.isSafeInteger(r.done) && pos(r.amount));
}
const restore = () => pickFile('.json,application/json,text/plain', async file => {
  let d;
  try { d = JSON.parse(C.decode(await readFile(file))); } catch { return toast('File này không phải bản sao lưu'); }
  if (!validBackup(d)) return toast('File này không phải bản sao lưu của app hoặc đã bị hỏng');
  if (!confirm(`Bản sao lưu có ${d.txns.length} khoản, ${d.sources.length} nguồn tiền. Khôi phục sẽ thay toàn bộ ${S.txns.size} khoản đang có trên máy. Tiếp tục?`)) return;
  try { await replaceAll(d); refresh(); toast('Đã khôi phục'); } catch (e) { toast('Không khôi phục được: ' + (e?.message || 'lỗi bộ nhớ')); }
});
function exportCSV() {
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = txns().sort(newest).map(t => [dmy(t.date), t.type === 'xfer' ? t.amount : L.effect({ ...t, src: 'x' }, 'x'), { in: 'Thu', out: 'Chi', xfer: 'Chuyển tiền', ...DEBT }[t.type], t.cat ? catName(t.cat) : '', srcName(t.src), t.dst ? srcName(t.dst) : '', t.person, t.note].map(q).join(','));
  give(`so-thu-chi-${today()}.csv`, '\uFEFF' + ['Ngày,Số tiền,Loại,Nhóm,Nguồn tiền,Nguồn đến,Người liên quan,Ghi chú', ...rows].join('\r\n'), 'text/csv');
}

function assignForm() {
  const ids = bookList().filter(t => !t.src).map(t => t.id);
  sheet({
    title: 'Gán nguồn tiền', f: { src: '' }, saveLabel: 'Gán',
    view: f => `<div class="stack"><p>${ids.length} khoản đang hiện trong sổ sẽ được gán vào:</p>${srcSelect('src', f.src, false)}<p class="sub">Khoản có ngày sau mốc đếm đầu tiên của nguồn sẽ được tính vào số dư và đối soát.</p></div>`,
    save: async f => { if (!f.src) return 'Chọn nguồn tiền'; const old = ids.map(i => S.txns.get(i)); if (!await save(old.map(t => ['txns', 'put', { ...t, src: f.src }]))) return false; setTimeout(() => toast(`Đã gán ${old.length} khoản`, 'Hoàn tác', () => save(old.map(t => ['txns', 'put', t])))); },
  });
}

const ACT = {
  tab: d => { sheets.slice().forEach(s => s.close()); tab = d.k; calDay = ''; render(); scrollTo(0, 0); },
  add: d => txForm({ ...(d.type && { type: d.type }), ...(tab === 'book' && calDay && !find && !sheets.length && { date: calDay }) }),
  day: d => { calDay = calDay === d.date ? '' : d.date; render(); },
  calToggle: () => save([setMeta('calHidden', !meta('calHidden', false))]), tx: d => txForm(S.txns.get(d.id)), count: d => countForm(d.date), recon: reconView,
  source: d => sourceForm(d.id), srcView: d => srcView(d.id), sources: sourcesView, cats: catsView, cat: d => catForm(d.id), settings: settingsForm,
  report: () => { repMonth = L.monthOf(today()); reportView(); }, budgets: budgetsView, budget: d => budgetForm(d.id), debts: debtsView, recurring: recurView, rule: d => ruleForm(d.id),
  import: importCSV, imports: importsView, backup, restore, csv: exportCSV, assign: assignForm,
  month: d => { month = L.shiftMonth(month, +d.n); calDay = ''; render(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act]?.(b.dataset); });
document.addEventListener('change', e => {
  const k = e.target.dataset.ch, v = e.target.value;
  if (k === 'month') { month = v; calDay = ''; render(); }
  if (k === 'filter') { filter = v; render(); }
  if (k === 'repMonth') { repMonth = v; sheets.at(-1).draw(); }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'find') return;
  const was = !!find; find = e.target.value;
  if (was === !!find) $('#book').innerHTML = bookBody();
  else { render(); const i = $('#find'); i.focus(); i.setSelectionRange(find.length, find.length); }
});
let day = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (day !== today()) { day = today(); refresh(); } navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); } });

const DEFAULT = { out: ['Ăn uống', 'Cà phê', 'Di chuyển', 'Hoá đơn', 'Mua sắm', 'Sức khoẻ', 'Giải trí', 'Gia đình', 'Giáo dục', 'Chi khác'], in: ['Lương', 'Thưởng', 'Tiền lãi', 'Thu khác'] };
try {
  await load();
  if (!S.cats.size) await commit(Object.entries(DEFAULT).flatMap(([kind, l]) => l.map((name, i) => ['cats', 'put', { id: `${kind}-${i}`, name, kind }])));
  navigator.storage?.persist?.().catch(() => {});
  render();
} catch (e) {
  console.error(e);
  $('#page').innerHTML = `<div class="card"><h2>Không mở được dữ liệu trên máy</h2><p>Nếu đang dùng chế độ duyệt web riêng tư, hãy mở lại ở tab thường. Chi tiết: ${esc(e?.message)}</p></div>`;
}
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => {
    const ask = w => toast('Có bản mới của app', 'Cập nhật', () => w.postMessage('update'));
    if (r.waiting && had) ask(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
  }).catch(console.error);
}
