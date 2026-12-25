import * as L from './logic.js';
import { S, meta, setMeta } from './db.js';
import { $, esc, money, dmy, today, amt, DEBT, U, txns, counts, srcs, totalSrcs, whyBalance, srcName, catName, cats, newest, label, toast, save, invert, sheet, moneyIn, field, opts, srcSelect, empty, txRow, inOut, PAGES, ACT, render, plain, at } from './core.js';
import { giveBack } from './counted.js';

// ---------- khoảng thời gian ----------
// Theo tháng thì dùng U.month. Kỳ khác nằm ở U.per và tự mất hiệu lực khi nơi khác đổi U.month (ví dụ sau khi nhập CSV).
const UNITS = [['day', 'Theo ngày'], ['week', 'Theo tuần'], ['month', 'Theo tháng'], ['quarter', 'Theo quý'], ['year', 'Theo năm'], ['all', 'Tất cả'], ['custom', 'Tự chọn ngày…']];
const MIN = '0000-01-01', MAX = '9999-12-31';
const adv = () => U.adv || {};
export function period() {
  const f = adv();
  if (f.from || f.to) return { unit: 'filter', from: f.from || MIN, to: f.to || MAX };
  return U.per?.month === U.month ? U.per.p : L.periodOf(U.month + '-01', 'month');
}
const num = n => money(n).slice(0, -2);
/** Số từ 1 tỷ thì cỡ chữ thu chi nhỏ lại cho vừa khung. */
export const huge = r => Math.max(r.in, r.out) >= 1e9 ? ' huge' : '';
const setPer = p => { U.calDay = ''; if (p.unit === 'month') { U.month = L.monthOf(p.from); U.per = null; } else U.per = { month: U.month, p }; render(); };
/** v: 'YYYY-MM', 'YYYY-MM-DD' (một ngày trong kỳ cùng loại) hoặc 'u:<loại kỳ>'. */
export function pickPeriod(v) {
  const p = period();
  if (v === 'u:custom') { render(); return customForm(); }
  if (v.startsWith('u:')) return setPer(L.periodOf(U.calDay || (L.inPeriod(today(), p) ? today() : p.from), v.slice(2)));
  if (p.unit === 'custom') return render();
  setPer(L.periodOf(v.length === 7 ? v + '-01' : v, p.unit));
}
function customForm() {
  const p = period(), all = p.unit === 'all';
  sheet({
    title: 'Khoảng ngày', f: { from: all ? '' : p.from, to: all ? today() : p.to }, saveLabel: 'Xem',
    view: f => `<div class="stack">${field('Từ ngày', `<input type="date" data-f="from" value="${esc(f.from)}">`)}${field('Đến ngày', `<input type="date" data-f="to" value="${esc(f.to)}">`)}</div>`,
    foot: true, save: f => { if (!f.from || !f.to) return at(f.from ? 'to' : 'from', 'Chọn đủ hai ngày'); if (f.from > f.to) return at(['from', 'to'], 'Ngày bắt đầu phải trước ngày kết thúc'); setPer(L.customPeriod(f.from, f.to)); },
  });
}
const span = p => { const [a, b] = [p.from, p.to].map(d => d.split('-')); return a[0] === b[0] ? `${a[2]}/${a[1]} – ${dmy(p.to)}` : `${a[2]}/${a[1]}/${a[0].slice(2)} – ${b[2]}/${b[1]}/${b[0].slice(2)}`; };
const perName = p => p.unit === 'week' || p.unit === 'custom' ? span(p) : p.label;
function periodPick(p) {
  const at = q => p.unit === 'month' ? L.monthOf(q.from) : q.from, list = [[at(p), perName(p)]];
  if (p.unit !== 'all' && p.unit !== 'custom') {
    let lo = today(); for (const t of txns()) if (t.date < lo) lo = t.date;
    const near = p.unit === 'day' ? 30 : p.unit === 'week' ? 52 : 600; // ngày và tuần chỉ liệt kê quanh kỳ đang xem
    let hi = L.shiftPeriod(L.periodOf(today(), p.unit), 1), q = p;
    for (let i = 0; i < near && q.from > lo; i++) { q = L.shiftPeriod(q, -1); list.push([at(q), perName(q)]); }
    q = p;
    for (let i = 0; i < near && q.from < hi.from; i++) { q = L.shiftPeriod(q, 1); list.unshift([at(q), perName(q)]); }
  }
  const m = p.unit === 'month', off = p.unit === 'all' ? 'disabled' : '';
  const pick = U.calDay ? `<button class="link" data-act="day" data-date="${U.calDay}">Xem cả tháng</button>` : `<select data-ch="month" aria-label="Chọn khoảng thời gian"><optgroup label="Cách xem">${opts(UNITS.filter(u => u[0] !== p.unit || u[0] === 'custom').map(([k, n]) => ['u:' + k, n]))}</optgroup><optgroup label="Đang xem">${opts(list, at(p))}</optgroup></select>`;
  const open = !meta('calHidden', true), cal = m ? `<button class="btn alt" data-act="calToggle" aria-expanded="${open}" aria-label="${open ? 'Ẩn lịch' : 'Hiện lịch'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 11h16M8 3.5V8M16 3.5V8"/></svg></button>` : '';
  return `<div class="${m ? 'srcf' : ''}"><div class="month ${m ? '' : 'per'}"><button data-act="month" data-n="-1" aria-label="${m ? 'Tháng' : 'Kỳ'} trước" ${off}>‹</button>${pick}<button data-act="month" data-n="1" aria-label="${m ? 'Tháng' : 'Kỳ'} sau" ${off}>›</button></div>${cal}</div>${m && L.inPeriod(today(), p) ? '' : `<div class="back">${m ? '' : '<button class="link" data-act="perMonth">Về xem theo tháng</button>'}${L.inPeriod(today(), p) ? '' : '<button class="link" data-act="nowMonth">Về tháng này</button>'}</div>`}`;
}

// ---------- lọc ----------
const TYPES = [['', 'Mọi loại'], ['out', 'Chi'], ['in', 'Thu'], ['xfer', 'Chuyển tiền'], ['debt', 'Vay nợ (tất cả)'], ...Object.entries(DEBT)];
const NONE = { type: '', cat: '', min: null, max: null, from: '', to: '', person: '', note: '', excl: false };
/** Điều kiện lọc ngoài nguồn tiền và khoảng ngày, tức là danh sách không còn đủ để giải thích số dư. */
const narrow = f => !!(f.type || f.cat || f.min != null || f.max != null || f.person || f.note || f.excl);
const advOn = () => narrow(adv()) || !!(adv().from || adv().to);
export const inFilter = t => !U.filter || (U.filter === '?' ? !t.src || (t.type === 'xfer' && !t.dst) : t.src === U.filter || t.dst === U.filter);
export function bookList(whole) {
  const q = plain(U.find.trim()), qn = q.replace(/\./g, ''), p = period(), f = adv(), ok = narrow(f) ? L.txMatch(f, plain) : () => true;
  const byDate = q && p.unit !== 'filter' ? () => true : !q && !whole && U.calDay ? t => t.date === U.calDay : t => L.inPeriod(t.date, p);
  return txns().filter(t => byDate(t) && inFilter(t) && ok(t)
    && (!q || L.findText(plain(`${label(t)} ${t.person || ''} ${t.note || ''}`), q) || (/^\d+$/.test(qn) && String(t.amount).includes(qn)))).sort(newest);
}
/** Về tháng này, bỏ tìm và mọi bộ lọc. Không tự vẽ lại. */
export function bookNow() { U.month = L.monthOf(today()); U.per = U.adv = U.sel = null; U.find = U.filter = U.calDay = ''; }
/** Khoản này có nằm trong phần đang xem ở Sổ không. Dùng sau khi lưu từ tab Sổ. */
export const inBook = id => bookList().some(t => t.id === id);
/** Mở Sổ đúng chỗ của khoản này: tháng của nó, bỏ tìm và lọc, cuộn tới dòng đó. */
export function showInBook(id) {
  const t = S.txns.get(id);
  if (!t) return;
  bookNow(); U.month = L.monthOf(t.date); ACT.tab({ k: 'book', top: 1 });
  $(`#book [data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' });
}
function chips() {
  const f = adv(), l = [];
  if (U.filter) l.push(['src', U.filter === '?' ? 'Chưa rõ nguồn' : srcName(U.filter)]);
  if (f.type) l.push(['type', TYPES.find(x => x[0] === f.type)[1]]);
  if (f.cat) l.push(['cat', catName(f.cat)]);
  if (f.min != null || f.max != null) l.push(['amount', f.max == null ? `Từ ${money(f.min)}` : f.min == null ? `Tới ${money(f.max)}` : f.min === f.max ? `Đúng ${money(f.min)}` : `${money(f.min)} – ${money(f.max)}`]);
  if (f.from || f.to) l.push(['date', !f.to ? `Từ ${dmy(f.from)}` : !f.from ? `Tới ${dmy(f.to)}` : `${dmy(f.from)} – ${dmy(f.to)}`]);
  if (f.person) l.push(['person', `Người: ${f.person}`]);
  if (f.note) l.push(['note', `Ghi chú: ${f.note}`]);
  if (f.excl) l.push(['excl', 'Không tính báo cáo']);
  return !l.length ? '' : `<div class="chips fil">${l.map(([k, n]) => `<button data-act="unfilter" data-k="${k}" aria-label="Bỏ lọc ${esc(n)}"><span>${esc(n)}</span><i aria-hidden="true">×</i></button>`).join('')}${l.length > 1 ? '<button class="all" data-act="unfilter">Bỏ hết lọc</button>' : ''}</div>`;
}
function filterForm() {
  const people = new Map(); for (const t of txns()) { const n = (t.person || '').trim(); if (n && !people.has(n.toLowerCase())) people.set(n.toLowerCase(), n); }
  const names = [...people.values()].sort((a, b) => a.localeCompare(b, 'vi'));
  const group = (k, n, f) => f.type && f.type !== k ? '' : `<optgroup label="${n}">${opts(cats(k).map(c => [c.id, c.name]), f.cat)}</optgroup>`;
  sheet({
    title: 'Lọc khoản', f: { ...NONE, ...adv(), src: U.filter }, saveLabel: 'Lọc', foot: true,
    change: (f, k) => { if (k === 'type' && f.cat && f.type && S.cats.get(f.cat)?.kind !== f.type) f.cat = ''; },
    view: f => `<div class="stack">${field('Nguồn tiền', `<select data-f="src">${srcOpts(f.src)}</select>`)}
      ${field('Loại', `<select data-f="type" data-re>${opts(TYPES, f.type)}</select>`)}
      ${!f.type || f.type === 'in' || f.type === 'out' ? field('Nhóm', `<select data-f="cat"><option value="">Mọi nhóm</option>${group('out', 'Nhóm chi', f)}${group('in', 'Nhóm thu', f)}</select>`) : ''}
      <div class="two"><div class="f"><span>Số tiền từ</span>${moneyIn('min', f.min, { name: 'Số tiền từ' })}</div><div class="f"><span>Đến</span>${moneyIn('max', f.max, { name: 'Số tiền đến' })}</div></div>
      <div class="two">${field('Từ ngày', `<input type="date" data-f="from" value="${esc(f.from)}">`)}${field('Đến ngày', `<input type="date" data-f="to" value="${esc(f.to)}">`)}</div>
      <p class="sub">Để trống ngày thì lọc trong khoảng đang xem ở Sổ.</p>
      ${names.length ? field('Người liên quan', `<select data-f="person">${opts([['', 'Mọi người'], ...names.map(n => [n, n])], names.find(n => n.toLowerCase() === f.person.toLowerCase()) || '')}</select>`) : ''}
      ${field('Ghi chú có chữ', `<input data-f="note" autocomplete="off" value="${esc(f.note)}">`)}
      <label class="check"><input type="checkbox" data-f="excl" ${f.excl ? 'checked' : ''}>Chỉ các khoản không tính báo cáo</label></div>`,
    save: f => {
      if (f.min != null && f.max != null && f.min > f.max) return at(['min', 'max'], 'Số tiền "từ" phải nhỏ hơn số tiền "đến"');
      if (f.from && f.to && f.from > f.to) return at(['from', 'to'], 'Ngày bắt đầu phải trước ngày kết thúc');
      const { src, ...x } = f; x.note = x.note.trim(); if (x.type && x.type !== 'in' && x.type !== 'out') x.cat = '';
      U.adv = x; U.filter = src; if (x.from || x.to) U.calDay = '';
      render();
    },
  });
}
const srcOpts = v => opts([['', 'Mọi nguồn tiền'], ...srcs(true).map(s => [s.id, s.name]), ['?', 'Chưa rõ nguồn']], v);

// ---------- số dư ----------
/** Nguồn đang xem số dư: nguồn được lọc, hoặc mọi nguồn tính vào Tổng số dư. */
const balSrcs = () => U.filter ? (U.filter === '?' ? [] : [U.filter]) : totalSrcs().map(s => s.id);
const oneSrc = () => !!U.filter && U.filter !== '?';
/** days: các ngày cần số dư cuối ngày. */
function balances(p, days) {
  const ids = balSrcs(), now = today();
  if (!ids.length || U.find || narrow(adv())) return { on: new Map(), html: '', why: () => '' };
  const open = p.from <= '1000' ? '' : L.addDays(p.from, -1), live = L.inPeriod(now, p), end = live ? now : p.to;
  const on = L.balancesOn(txns(), counts(), ids, [...days, end, ...(open ? [open] : [])]);
  const why = whyBalance(ids, open || p.from);
  const a = open ? on.get(open) : null, z = on.get(end), show = v => v == null ? 'chưa có' : amt(v);
  const set = new Set(ids);
  /** Phần làm số dư trong ngày khác với thu trừ chi: vay nợ, chuyển ra ngoài các nguồn đang xem, khoản không tính báo cáo, khoản từ nguồn không nằm trong số dư. */
  const whyDay = l => {
    const r = { 'Vay nợ': 0, 'Chuyển tiền': 0, 'Không tính báo cáo': 0 };
    let lost = 0, other = 0;
    for (const t of l) {
      const e = [t.src, t.type === 'xfer' && t.dst !== t.src && t.dst].reduce((a, id) => a + (id && set.has(id) ? L.effect(t, id) : 0), 0);
      if (t.type === 'xfer') r['Chuyển tiền'] += e; else if (DEBT[t.type]) r['Vay nợ'] += e; else if (t.excl) r['Không tính báo cáo'] += e; else if (!t.src) lost++; else if (!set.has(t.src)) other++;
    }
    return [...Object.entries(r).filter(x => x[1]).map(([k, v]) => `${k} ${money(v, true)}`), lost && `${lost} khoản chưa rõ nguồn`, other && `${other} khoản từ nguồn không tính vào tổng`].filter(Boolean).join(', ');
  };
  return { on, why: whyDay, html: `${z == null && a == null ? '' : `<div class="bal"><span class="sub">Số dư</span><p>${open ? `<span class="sub"><span class="vh">đầu kỳ </span>${show(a)} <i aria-hidden="true">→</i></span>` : ''}<b><span class="vh">${live ? 'hôm nay' : 'cuối kỳ'} </span>${show(z)}</b></p></div>`}${why ? `<p class="sub why">${why}</p>` : ''}` };
}

// ---------- trang ----------
export function calendar(list) {
  const nets = L.dayNets(list), now = today();
  return `<div class="card cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => `<span class="wd">${d}</span>`).join('')}${L.calendarDays(U.month).map(d => {
    const n = +d.slice(8), v = nets.get(d);
    if (!d.startsWith(U.month)) return `<span class="off">${n}</span>`;
    return `<button data-act="day" data-date="${d}" class="${d > now ? 'later' : ''} ${v === undefined ? '' : 'has'}" ${d === now ? 'aria-current="date"' : ''} aria-pressed="${d === U.calDay}" aria-label="${dmy(d)}${v === undefined ? '' : `, ${v > 0 ? 'thu nhiều hơn chi' : v < 0 ? 'chi nhiều hơn thu' : 'thu bằng chi'} ${money(Math.abs(v))}`}"><b>${n}</b>${v === undefined ? '' : `<small class="n ${v > 0 ? 'plus' : v < 0 ? 'minus' : ''}">${L.short(Math.abs(v))}</small>`}</button>`;
  }).join('')}</div>`;
}
const STEP = 400;
let limit = STEP, seen = ''; // số dòng đang hiện, về 400 khi đổi kỳ, lọc hoặc tìm
let shown = []; // id mọi khoản khớp, kể cả phần quá 400 dòng
export function bookBody() {
  const p = period(), whole = bookList(true), list = U.calDay && !U.find ? bookList() : whole, r = { in: 0, out: 0 }, days = new Map(), key = JSON.stringify([p.unit, p.from, p.to, U.find, U.filter, U.adv, U.calDay]);
  if (key !== seen) { seen = key; limit = STEP; }
  for (const t of whole) if (r[t.type] !== undefined && !t.excl) r[t.type] += t.amount;
  for (const t of list.slice(0, limit)) { const l = days.get(t.date); l ? l.push(t) : days.set(t.date, [t]); }
  const cal = !U.find && p.unit === 'month' && !meta('calHidden', true), nets = L.dayNets(list), bal = balances(p, days.keys()), filtered = U.filter || advOn();
  shown = list.map(t => t.id);
  if (U.sel) { const ok = new Set(shown); for (const id of U.sel) if (!ok.has(id)) U.sel.delete(id); }
  const row = t => U.sel ? txRow(t).replace('data-act="tx"', `data-act="pick" aria-pressed="${U.sel.has(t.id)}"`) : txRow(t);
  const where = p.unit === 'filter' ? 'khoảng ngày của bộ lọc' : 'mọi tháng', only = U.filter || narrow(adv()) ? ', chỉ trong phần đang lọc' : '';
  const none = U.find ? `Không tìm thấy khoản nào trong ${where}${only}.` : U.calDay ? `Ngày ${dmy(U.calDay)} chưa có khoản nào. Bấm dấu + để ghi.` : filtered ? 'Không có khoản nào khớp bộ lọc trong khoảng này.' : p.unit === 'month' ? 'Tháng này chưa có khoản nào.' : 'Khoảng này chưa có khoản nào.';
  return `<div class="stack ${U.find ? 'found' : ''}">${U.find && !list.length ? '' : `${U.find ? `<p class="sub" role="status">Tìm thấy ${num(list.length)} khoản trong ${where}${only}</p>` : ''}<div class="card total${huge(r)}">${inOut(r)}${bal.html}</div>`}
  ${cal ? calendar(whole) : ''}
  ${list.length ? '' : empty(none)}
  ${!U.sel && U.filter === '?' && list.length && srcs().length ? `<button class="btn alt" data-act="assign">Gán nguồn cho ${list.length} khoản này</button>` : ''}
  ${[...days].map(([d, l]) => { const net = nets.get(d), b = bal.on.get(d), why = b == null ? '' : bal.why(l); return `<section class="card list"><div class="day"><span>${L.dayHead(d, today())}${b == null ? '' : `<small>Số dư ${money(b)}</small>${why ? `<small>${why}</small>` : ''}`}</span>${net === undefined ? '' : amt(net, true)}</div>${l.map(row).join('')}</section>`; }).join('')}
  ${list.length > limit ? `<div class="more"><p class="sub">Đang hiện ${num(limit)} trên ${num(list.length)} khoản.${U.sel ? ' Nút "Chọn hết" gồm cả các khoản chưa hiện.' : ''}</p><button class="btn alt" data-act="moreRows">Xem thêm ${num(Math.min(STEP, list.length - limit))} khoản</button></div>` : ''}</div>${U.sel ? `<div class="selbar" role="toolbar" aria-label="Sửa các khoản đã chọn">${selBar()}</div>` : ''}`;
}
export function book() {
  const p = period(), n = chips();
  return `<div class="head bookh"><h1>Sổ</h1>${S.txns.size && !U.sel ? '<button class="link" data-act="selMode">Chọn</button>' : ''}</div><div class="tight"><div class="srcf"><input id="find" type="search" placeholder="Tìm khoản" aria-label="Tìm trong mọi tháng" value="${esc(U.find)}"><button class="btn alt" data-act="filterForm" aria-pressed="${!!n}">Lọc</button></div>${n}
  ${U.find ? '' : p.unit === 'filter' ? '<p class="sub">Đang xem khoảng ngày của bộ lọc</p>' : periodPick(p)}</div><div id="book">${bookBody()}</div>`;
}

// ---------- chọn nhiều khoản ----------
function selBar() {
  const n = U.sel.size, all = n > 0 && n === shown.length, dis = n ? '' : 'disabled';
  return `<div class="selh"><b role="status">Đã chọn ${num(n)} khoản</b><button class="link" data-act="pickAll" ${shown.length ? '' : 'disabled'}>${all ? 'Bỏ chọn' : `Chọn hết ${num(shown.length)}`}</button><button class="link" data-act="selMode">Xong</button></div>
  <div class="sela"><button data-act="bulkSrc" ${dis}>Đổi nguồn</button><button data-act="bulkCat" ${dis}>Đổi nhóm</button><button data-act="bulkExcl" ${dis}>Tính báo cáo</button><button class="del" data-act="bulkDel" ${dis}>Xoá</button></div>`;
}
function drawSel() {
  document.querySelectorAll('#book [data-act=pick]').forEach(b => b.setAttribute('aria-pressed', U.sel.has(b.dataset.id)));
  $('.selbar').innerHTML = selBar();
}
const picked = ids => ids.map(i => S.txns.get(i)).filter(Boolean);
/** Ghi một lượt các khoản đã sửa, kèm hoàn tác. */
async function apply(k, r, msg) {
  if (!r.put.length) return at(k, r.same ? 'Các khoản này vốn đã như vậy, không có gì để đổi' : 'Không có khoản nào đổi được');
  const old = r.put.map(t => S.txns.get(t.id)), sel = U.sel, stay = new Map(r.put.map(t => [t.id, t])), on = (b, t) => [stay.get(t.id).src, stay.get(t.id).dst].includes(b.src);
  // Đổi nguồn thì số đếm của nguồn cũ được trả lại, số đếm của nguồn mới coi như đã gồm khoản đó.
  const g = giveBack(old, on), back = invert(g.ops);
  if (U.sel) U.sel = new Set();
  if (!await save([...r.put.map(t => ['txns', 'put', t.counted ? { ...t, counted: t.counted.filter(b => on(b, t)) } : t]), ...g.ops])) { U.sel = sel; return false; }
  setTimeout(() => toast(`${msg(num(r.put.length))}${r.skip ? `, bỏ qua ${num(r.skip)}` : ''}${g.note && '.' + g.note}`, 'Hoàn tác', () => save([...old.map(t => ['txns', 'put', t]), ...back])));
}
const sum = (r, why) => `<div class="note plain">Sẽ đổi <b>${num(r.put.length)}</b> khoản.${r.same ? ` ${num(r.same)} khoản vốn đã đúng.` : ''}${r.skip ? ` Bỏ qua ${num(r.skip)} khoản: ${why}` : ''}</div>`;
export function sourceSheet(ids, title = 'Đổi nguồn tiền') {
  const get = f => L.bulkSource(picked(ids), f.src === '?' ? null : f.src), assign = title !== 'Đổi nguồn tiền';
  sheet({
    title, f: { src: '' }, saveLabel: assign ? 'Gán' : 'Đổi', foot: true,
    view: f => `<div class="stack"><p>${num(ids.length)} khoản ${assign ? 'đang hiện trong sổ sẽ được gán vào' : 'đã chọn sẽ chuyển sang nguồn'}:</p><label class="f"><span class="vh">Nguồn tiền</span>${srcSelect('src', f.src, !assign).replace('data-f', 'data-re data-f')}</label>
      ${f.src ? sum(get(f), 'khoản chuyển tiền có hai nguồn khác nhau nên phải mở từng khoản để sửa.') : ''}<p class="sub">Khoản có ngày sau lần đếm đầu tiên của nguồn sẽ được tính vào số dư và khi đếm tiền.</p></div>`,
    save: f => f.src ? apply('src', get(f), n => assign ? `Đã gán ${n} khoản` : `Đã đổi nguồn ${n} khoản`) : at('src', 'Chọn nguồn tiền'),
  });
}
function catSheet(ids) {
  const kinds = new Set(picked(ids).map(t => t.type)), get = f => L.bulkCat(picked(ids), S.cats.get(f.cat));
  if (!kinds.has('in') && !kinds.has('out')) return toast('Chuyển tiền và vay nợ không có nhóm nên không đổi được');
  const group = (k, n, f) => kinds.has(k) ? `<optgroup label="${n}">${opts(cats(k).map(c => [c.id, c.name]), f.cat)}</optgroup>` : '';
  const why = f => { const k = S.cats.get(f.cat).kind; return `nhóm này chỉ dùng cho khoản ${k === 'in' ? 'thu' : 'chi'}, còn đây là khoản ${[kinds.has(k === 'in' ? 'out' : 'in') && (k === 'in' ? 'chi' : 'thu'), [...kinds].some(x => x !== 'in' && x !== 'out') && 'chuyển tiền, vay nợ'].filter(Boolean).join(', ')}.`; };
  sheet({
    title: 'Đổi nhóm', f: { cat: '' }, saveLabel: 'Đổi', foot: true,
    view: f => `<div class="stack"><p>${num(ids.length)} khoản đã chọn sẽ chuyển sang nhóm:</p><label class="f"><span class="vh">Nhóm</span><select data-re data-f="cat"><option value="">Chọn nhóm</option>${group('out', 'Nhóm chi', f)}${group('in', 'Nhóm thu', f)}</select></label>${f.cat ? sum(get(f), why(f)) : ''}</div>`,
    save: f => f.cat ? apply('cat', get(f), n => `Đã đổi nhóm ${n} khoản`) : at('cat', 'Chọn nhóm'),
  });
}
function exclSheet(ids) {
  const l = picked(ids), get = f => L.bulkExcl(picked(ids), f.excl === 'y');
  if (!l.some(t => t.type === 'in' || t.type === 'out')) return toast('Chuyển tiền và vay nợ vốn không tính vào báo cáo');
  sheet({
    title: 'Tính vào báo cáo', f: { excl: l.some(t => (t.type === 'in' || t.type === 'out') && !t.excl) ? 'y' : 'n' }, saveLabel: 'Đổi', foot: true,
    view: f => `<div class="stack"><label class="f"><span>${num(ids.length)} khoản đã chọn</span><select data-re data-f="excl">${opts([['y', 'Không tính vào báo cáo, ngân sách'], ['n', 'Có tính vào báo cáo, ngân sách']], f.excl)}</select></label>${sum(get(f), 'chuyển tiền và vay nợ vốn không tính vào báo cáo.')}</div>`,
    save: f => apply('excl', get(f), n => f.excl === 'y' ? `Đã bỏ ${n} khoản khỏi báo cáo` : `Đã tính lại ${n} khoản vào báo cáo`),
  });
}
async function bulkDel() {
  const r = L.bulkDelete(txns(), U.sel), sel = U.sel, link = r.linked ? ` ${num(r.linked)} khoản trả nợ hoặc thu nợ đang gắn với các khoản này` : '';
  if (!r.n || !confirm(`Xoá ${num(r.n)} khoản đã chọn?${link ? link + ' vẫn được giữ, chỉ bỏ phần gắn.' : ''}`)) return;
  const g = giveBack(picked([...sel])), back = invert(g.ops);
  U.sel = new Set();
  if (!await save([...r.ops, ...g.ops])) { U.sel = sel; return; }
  toast(`Đã xoá ${num(r.n)} khoản${r.linked ? `, bỏ gắn ${num(r.linked)} khoản trả nợ` : ''}${g.note && '.' + g.note}`, 'Hoàn tác', () => save([...r.undo, ...back]));
}
PAGES.book = book;
Object.assign(ACT, {
  assign: () => sourceSheet(bookList().map(t => t.id), 'Gán nguồn tiền'),
  day: d => {
    U.calDay = U.calDay === d.date ? '' : d.date; render();
    // Danh sách nằm dưới lịch: cuộn vừa đủ thấy đầu ngày và khoản đầu tiên, giữ ô ngày vừa bấm trong màn.
    const at = $('.cal ~ .list, .cal ~ .empty'), cell = $(`.cal [data-date="${d.date}"]`), bar = $('.selbar') || $('#tabs');
    if (!at || !cell) return;
    const box = at.getBoundingClientRect(), low = Math.min(box.bottom, box.top + 170) + 8;
    const by = Math.min(low - bar.getBoundingClientRect().top, cell.getBoundingClientRect().top - 60);
    if (by > 0) scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },
  calToggle: () => save([setMeta('calHidden', !meta('calHidden', true))]),
  month: d => setPer(L.shiftPeriod(period(), +d.n)),
  nowMonth: () => setPer(L.periodOf(today(), 'month')),
  moreRows: () => { limit += STEP; $('#book').innerHTML = bookBody(); },
  /** Mở Sổ tháng này, bỏ tìm và lọc. id: chỉ xem một nguồn. */
  // Mọi khoản của một người, ở mọi thời gian
  seePerson: d => { bookNow(); U.adv = { ...NONE, person: d.name }; U.per = { month: U.month, p: L.periodOf(today(), 'all') }; ACT.tab({ k: 'book', top: 1 }); },
  seeBook: d => { bookNow(); U.filter = d.id || ''; ACT.tab({ k: 'book', top: 1 }); },
  perMonth: () => pickPeriod('u:month'),
  filterForm,
  unfilter: ({ k }) => {
    if (!k) { U.adv = null; U.filter = ''; }
    else if (k === 'src') U.filter = '';
    else { U.adv = { ...U.adv }; for (const x of { amount: ['min', 'max'], date: ['from', 'to'] }[k] || [k]) U.adv[x] = NONE[x]; }
    render();
  },
  selMode: () => { U.sel = U.sel ? null : new Set(); render(); },
  pick: ({ id }) => { U.sel.has(id) ? U.sel.delete(id) : U.sel.add(id); drawSel(); },
  pickAll: () => { U.sel = U.sel.size === shown.length ? new Set() : new Set(shown); drawSel(); },
  bulkSrc: () => sourceSheet([...U.sel]), bulkCat: () => catSheet([...U.sel]), bulkExcl: () => exclSheet([...U.sel]), bulkDel,
});
