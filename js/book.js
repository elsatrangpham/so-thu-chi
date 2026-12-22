import * as L from './logic.js';
import { S, meta, setMeta } from './db.js';
import { $, esc, money, dmy, today, amt, U, txns, srcs, newest, label, toast, save, sheet, opts, srcSelect, empty, monthPick, txRow, inOut, PAGES, ACT, render, plain } from './core.js';

export const inFilter = t => !U.filter || (U.filter === '?' ? !t.src : t.src === U.filter || t.dst === U.filter);
export function bookList(wholeMonth) {
  const q = plain(U.find.trim()), qn = q.replace(/\./g, '');
  return txns().filter(t => (q ? plain(`${label(t)} ${t.person || ''} ${t.note || ''}`).includes(q) || (/^\d+$/.test(qn) && String(t.amount).includes(qn)) : !wholeMonth && U.calDay ? t.date === U.calDay : t.date.startsWith(U.month))
    && inFilter(t)).sort(newest);
}
export function calendar() {
  const nets = L.dayNets(bookList(true)), now = today();
  return `<div class="card cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => `<span class="wd">${d}</span>`).join('')}${L.calendarDays(U.month).map(d => {
    const n = +d.slice(8), v = nets.get(d);
    if (!d.startsWith(U.month)) return `<span class="off">${n}</span>`;
    return `<button data-act="day" data-date="${d}" class="${d > now ? 'later' : ''} ${v === undefined ? '' : 'has'}" ${d === now ? 'aria-current="date"' : ''} aria-pressed="${d === U.calDay}" aria-label="${dmy(d)}${v === undefined ? '' : `, ${v > 0 ? 'thu nhiều hơn chi' : v < 0 ? 'chi nhiều hơn thu' : 'thu bằng chi'} ${money(Math.abs(v))}`}"><b>${n}</b>${v === undefined ? '' : `<small class="n ${v > 0 ? 'plus' : v < 0 ? 'minus' : ''}">${L.short(Math.abs(v))}</small>`}</button>`;
  }).join('')}</div>`;
}
export function bookBody() {
  const list = bookList(), r = { in: 0, out: 0 }, days = new Map();
  for (const t of bookList(true)) { if (r[t.type] !== undefined && !t.excl) r[t.type] += t.amount; }
  for (const t of list.slice(0, 400)) days.set(t.date, [...(days.get(t.date) || []), t]);
  const off = meta('calHidden', false);
  return `<div class="stack">${U.find && !list.length ? '' : `<div class="card total">${inOut(r)}${U.find ? '' : `<button class="caltog" data-act="calToggle" aria-expanded="${!off}">${off ? 'Hiện lịch' : 'Ẩn lịch'}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${off ? 'M2 4l4 4 4-4' : 'M2 8l4-4 4 4'}"/></svg></button>`}</div>`}
  ${U.find || off ? '' : calendar()}
  ${!U.find && U.calDay ? `<div class="head"><b>Đang xem ngày ${dmy(U.calDay)}</b><button class="link" data-act="day" data-date="${U.calDay}">Xem cả tháng</button></div>` : ''}
  ${list.length ? '' : empty(U.find ? 'Không tìm thấy khoản nào.' : U.calDay ? 'Ngày này chưa có khoản nào. Bấm dấu + để ghi.' : 'Tháng này chưa có khoản nào.')}
  ${U.filter === '?' && list.length && srcs().length ? `<button class="btn alt" data-act="assign">Gán nguồn cho ${list.length} khoản này</button>` : ''}
  ${[...days].map(([d, l]) => { const net = L.dayNets(l).get(d); return `<section class="card list"><div class="day"><span>${dmy(d)}</span>${list.length <= 400 ? (net === undefined ? '' : amt(net, true)) : ''}</div>${l.map(t => txRow(t)).join('')}</section>`; }).join('')}
  ${list.length > 400 ? `<p class="sub">Đang hiện 400 trên ${list.length} khoản. Tìm cụ thể hơn để thu hẹp.</p>` : ''}</div>`;
}
export function book() { return `<h1>Sổ giao dịch</h1><div class="tight"><input id="find" type="search" placeholder="Tìm nhóm, ghi chú, số tiền" aria-label="Tìm trong mọi tháng" value="${esc(U.find)}">
  <select data-ch="filter" aria-label="Lọc nguồn tiền">${opts([['', 'Mọi nguồn tiền'], ...srcs(true).map(s => [s.id, s.name]), ['?', 'Chưa rõ nguồn']], U.filter)}</select>${U.find ? '<p class="sub">Đang tìm trong mọi tháng</p>' : monthPick(U.month, 'month')}</div><div id="book">${bookBody()}</div>`; }
export function assignForm() {
  const ids = bookList().filter(t => !t.src).map(t => t.id);
  sheet({
    title: 'Gán nguồn tiền', f: { src: '' }, saveLabel: 'Gán',
    view: f => `<div class="stack"><p>${ids.length} khoản đang hiện trong sổ sẽ được gán vào:</p>${srcSelect('src', f.src, false)}<p class="sub">Khoản có ngày sau mốc đếm đầu tiên của nguồn sẽ được tính vào số dư và đối soát.</p></div>`,
    save: async f => { if (!f.src) return 'Chọn nguồn tiền'; const old = ids.map(i => S.txns.get(i)); if (!await save(old.map(t => ['txns', 'put', { ...t, src: f.src }]))) return false; setTimeout(() => toast(`Đã gán ${old.length} khoản`, 'Hoàn tác', () => save(old.map(t => ['txns', 'put', t])))); },
  });
}
PAGES.book = book;
Object.assign(ACT, {
  assign: assignForm,
  day: d => { U.calDay = U.calDay === d.date ? '' : d.date; render(); },
  calToggle: () => save([setMeta('calHidden', !meta('calHidden', false))]),
  month: d => { U.month = L.shiftMonth(U.month, +d.n); U.calDay = ''; render(); },
});
