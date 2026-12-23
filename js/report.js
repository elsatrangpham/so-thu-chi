import * as L from './logic.js';
import { S } from './db.js';
import { esc, money, dmy, today, amt, tint, txns, counts, srcs, totalSrcs, whyBalance, srcName, catName, U, field, opts, empty, inOut, toast, PAGES, ACT, render, listSheet } from './core.js';

const UNITS = [['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['quarter', 'Quý'], ['year', 'Năm'], ['all', 'Tất cả'], ['custom', 'Tự chọn']];
const NOUN = { day: 'ngày', week: 'tuần', month: 'tháng', quarter: 'quý', year: 'năm', custom: 'kỳ' };
const TOP = 5;
const dates = p => p.from === p.to ? dmy(p.from) : `${dmy(p.from)} đến ${dmy(p.to)}`;
const dm = s => dmy(s).slice(0, 5), yy = s => s.slice(2, 4);
const pickName = p => p.unit === 'week' ? `${dm(p.from)} - ${dm(p.to)}/${yy(p.to)}` : p.label;
const colName = p => ({ day: dm(p.from), week: dm(p.from), month: `${+p.from.slice(5, 7)}/${yy(p.from)}`, quarter: `Q${Math.ceil(p.from.slice(5, 7) / 3)}/${yy(p.from)}`, year: p.from.slice(0, 4) })[p.unit];
const colFull = p => p.unit === 'week' ? 'Tuần ' + p.label : p.unit === 'day' ? 'Ngày ' + p.label : p.label;
const pct = x => `${Math.round(x * 100) || (x > 0 ? 'dưới 1' : 0)}%`;
/** Số trung bình làm tròn tới nghìn cho dễ đọc. */
const tidy = n => n >= 1000 ? Math.round(n / 1000) * 1000 : Math.round(n);

function span(list) { // ngày của khoản đầu và khoản cuối
  let from = today(), to = from;
  for (const t of list) { if (t.date < from) from = t.date; if (t.date > to) to = t.date; }
  return { from, to };
}
function picker(f, first) {
  const p = f.p;
  if (p.unit === 'all') return '';
  const step = (n, name) => `<button data-act="repStep" data-n="${n}" aria-label="${name}">${n < 0 ? '‹' : '›'}</button>`;
  let mid = `<b class="n">${p.from === p.to ? dmy(p.from) : `${dm(p.from)}/${yy(p.from)} - ${dm(p.to)}/${yy(p.to)}`}</b>`;
  if (p.unit !== 'custom') {
    const l = [], near = p.unit === 'day'; // theo ngày chỉ liệt kê quanh ngày đang xem
    let x = L.shiftPeriod(L.periodOf(today(), p.unit), 1);
    if (p.from > x.from) x = p;
    if (near && L.addDays(p.from, 30) < x.from) x = L.periodOf(L.addDays(p.from, 30), 'day');
    const low = near ? L.addDays(p.from, -60) : first;
    for (; l.length < 2000 && (x.to >= low || x.from >= p.from); x = L.shiftPeriod(x, -1)) l.push([x.from, pickName(x)]);
    mid = `<select data-f="pick" aria-label="Chọn ${NOUN[p.unit]}">${opts(l, p.from)}</select>`;
  }
  return `<div class="month rep-pick">${step(-1, 'Kỳ trước')}${mid}${step(1, 'Kỳ sau')}</div>`;
}
function balances(f) {
  const now = today(), p = f.p, ids = f.src ? srcs(true).filter(s => s.id === f.src).map(s => s.id) : totalSrcs().map(s => s.id);
  if (!ids.length || f.src === '?') return '';
  if (p.from > now) return '<p class="sub why">Kỳ này chưa tới nên chưa có số dư.</p>';
  const all = p.unit === 'all', end = p.to > now ? now : p.to, before = all ? null : L.addDays(p.from, -1);
  const on = L.balancesOn(txns(), counts(), ids, all ? [end] : [before, end]), a = all ? null : on.get(before), b = on.get(end), why = whyBalance(ids, before || end);
  if (a == null && b == null) return `<p class="sub why">${why}</p>`;
  const box = (name, v) => `<div><span class="sub">${name}</span> ${v == null ? 'Chưa rõ' : amt(v)}</div>`;
  f.how.push(`${all ? '' : `Số dư đầu kỳ là số cuối ngày ${dmy(before)}. `}${end < p.to ? 'Số dư hôm nay' : 'Số dư cuối kỳ'} là số cuối ngày ${dmy(end)}.`);
  return `<div class="bal">${all ? '' : box('Số dư đầu kỳ', a)}${box(end < p.to ? 'Số dư hôm nay' : 'Số dư cuối kỳ', b)}</div>
${why ? `<p class="sub why">${why}</p>` : ''}`;
}
function chart(f, list, range) {
  const p = f.p, free = p.unit === 'all' || p.unit === 'custom';
  let cols;
  if (free) {
    cols = L.buckets(range.from, range.to);
    if (cols.length < 2) return '';
  } else cols = [5, 4, 3, 2, 1, 0].map(i => L.shiftPeriod(f.end, -i));
  const cut = c => free ? { ...c, from: c.from < range.from ? range.from : c.from, to: c.to > range.to ? range.to : c.to } : c;
  const d = cols.map(c => L.monthTotals(list, cut(c))), sel = free ? f.col : p.key, noun = NOUN[cols[0].unit], every = Math.ceil(cols.length / 6);
  const max = Math.max(1, ...d.flatMap(x => [x.in, x.out])), k10 = 10 ** Math.floor(Math.log10(max)), top = [1, 2, 5, 10].map(k => k * k10).find(x => x >= max);
  const i = free ? cols.findIndex(c => c.key === sel) : -1, clipped = p.unit === 'custom' && cols.some(c => cut(c).from !== c.from || cut(c).to !== c.to);
  f.how.push(`Bấm một cột trong biểu đồ để xem ${noun} đó.${clipped ? ' Cột ở hai đầu chỉ tính những ngày nằm trong khoảng đang xem.' : ''}${free && cols[0].from > range.from ? ` Biểu đồ chỉ hiện ${cols.length} năm cuối.` : ''}`);
  return `<section class="card tight"><h2>${free ? `Từng ${noun}` : `Sáu ${noun} liền nhau`}</h2><p class="sub"><i class="dot"></i>Thu &nbsp; <i class="dot out"></i>Chi </p>
    <div class="chart" style="grid-template-columns:repeat(${cols.length},1fr)"><div class="grid">${(max > 1 ? [1, .5, 0] : [0]).map(k => `<i style="top:${(1 - k) * 100}%">${top * k ? L.compact(top * k) : 0}</i>`).join('')}</div>${cols.map((c, n) => {
      const say = `${colFull(c)}: thu ${money(d[n].in)}, chi ${money(d[n].out)}`;
      return `<button data-act="repCol" data-d="${c.from}" data-k="${c.key}" aria-pressed="${c.key === sel}" aria-label="${say}" title="${say}"><u style="height:${d[n].in / top * 100}%"></u><u class="out" style="height:${d[n].out / top * 100}%"></u>${(cols.length - 1 - n) % every ? '' : `<small>${colName(c)}</small>`}</button>`;
    }).join('')}</div>
    ${i < 0 ? '' : `<div class="rep-read"><b>${colFull(cols[i])}</b>${inOut(d[i])}<button class="link" data-act="repOpen" data-u="${cols[i].unit}" data-d="${cols[i].from}">Xem riêng ${noun} này</button></div>`}
    <details ${f.table ? 'open' : ''}><summary data-act="repTable">Xem dạng bảng</summary><table class="data"><tr><th>${noun[0].toUpperCase() + noun.slice(1)}</th><th>Thu</th><th>Chi</th></tr>${cols.map((c, n) => `<tr><td>${c.unit === 'week' ? pickName(c) : c.unit === 'month' ? `${c.from.slice(5, 7)}/${c.from.slice(0, 4)}` : c.label}</td><td>${tint(d[n].in)}</td><td>${tint(-d[n].out)}</td></tr>`).join('')}</table></details></section>`;
}
/** Chênh lệch so với mức trung bình, nói bằng chữ thay cho dấu cộng trừ. */
const gap = (v, avg) => { const x = v - avg; return !x ? 'Bằng mức trung bình' : `${x > 0 ? 'Cao hơn' : 'Thấp hơn'} <span class="n">${money(tidy(Math.abs(x)))}</span>${avg ? ` (${pct(Math.abs(x) / avg)})` : ''}`; };
const prev = (p, v) => `${v.n} ${NOUN[p.unit]} trước`;
function pace(f, v, range) {
  const p = f.p, all = p.unit === 'all', now = today();
  if (!v || !range) return '';
  const days = all ? L.periodDays({ from: range.from, to: now }) : v.days, rows = [], how = [], daily = n => tidy(n / days);
  if (days > 1 || v.partial) {
    rows.push(`<div class="row"><b class="grow">Trung bình mỗi ngày</b><span class="right"><span class="sub">Thu</span> ${tint(daily(v.cur.in), 1)}<br><span class="sub">Chi</span> ${tint(daily(v.cur.out), -1)}</span></div>`);
    how.push(`Trung bình mỗi ngày là số thu, chi chia cho ${days} ngày${all ? ', từ khoản đầu tiên đến hôm nay' : v.partial ? ` đã qua, kỳ này có ${L.periodDays(p)} ngày` : ''}, làm tròn tới nghìn.`);
  }
  if (!all && v.n) {
    rows.push(`<div class="row"><span class="grow"><b>Tổng chi so với ${prev(p, v)}</b><span class="sub">${v.avg.out ? gap(v.cur.out, v.avg.out) : `${prev(p, v)} không có khoản chi nào.`}</span></span></div>`);
    how.push(`So sánh với ${v.n > 1 ? 'trung bình ' : ''}${v.partial ? `${v.days} ngày đầu của ` : ''}${prev(p, v)}: chi ${amt(tidy(v.avg.out))}.${v.n < 3 ? ` Mới có dữ liệu của ${prev(p, v)}, chưa đủ 3.` : ''}`);
  } else if (!all) how.push(`Chưa có ${NOUN[p.unit]} trước nào để so sánh.`);
  const later = v.partial && L.monthTotals(L.ofSource(txns(), f.src), { from: L.addDays(now, 1), to: p.to });
  if (later && (later.in || later.out)) how.push('Phần trung bình và so sánh không tính khoản ghi cho ngày sau hôm nay.');
  if (rows.length) f.how.push(...how);
  return rows.length ? `<section class="tight"><h2>Mức chi tiêu</h2><div class="card list">${rows.join('')}</div></section>` : '';
}
function groups(f, cur, v) {
  const k = f.type, tot = cur[k], list = [...cur.cats[k]].sort((a, b) => b[1] - a[1]), word = k === 'out' ? 'chi' : 'thu', cmp = v?.n && f.p.unit !== 'all';
  const gone = cmp ? [...v.avg.cats[k]].filter(([c, a]) => a && !cur.cats[k].has(c)).sort((a, b) => b[1] - a[1]) : [];
  const diff = c => { if (!cmp) return ''; const now = v.cur.cats[k].get(c) || 0, a = v.avg.cats[k].get(c) || 0; return `<span class="sub">${a ? gap(now, a) : now ? `${prev(f.p, v)} không có` : 'Ghi cho ngày sau hôm nay'}</span>`; };
  return `<section class="tight"><div class="head"><h2>${k === 'out' ? 'Chi vào đâu' : 'Thu từ đâu'}</h2><div class="seg"><button data-act="repType" data-k="out" aria-pressed="${k === 'out'}">Chi</button><button data-act="repType" data-k="in" aria-pressed="${k === 'in'}">Thu</button></div></div>
    ${cmp && list.length ? `<p class="sub">So với ${v.n > 1 ? 'trung bình ' : ''}${prev(f.p, v)}</p>` : ''}
    <div class="card list">${list.slice(0, f.more ? undefined : TOP).map(([c, n]) => `<button class="row" data-act="catTx" data-id="${esc(c)}"><span class="grow"><b>${esc(catName(c))}</b>${diff(c)}<span class="meter ${k === 'out' ? 'o' : ''}" style="display:block"><i style="width:${n / list[0][1] * 100}%"></i></span></span><span class="right"><span class="n">${money(n)}</span><br><span class="sub">${pct(n / tot)}</span></span></button>`).join('') || empty(`Kỳ này chưa có khoản ${word} nào.`)}</div>
    ${list.length > TOP ? `<button class="link" data-act="repMore">${f.more ? `Chỉ hiện ${TOP} nhóm đầu` : `Xem cả ${list.length} nhóm`}</button>` : ''}
    ${gone.length ? `<details ${f.gone ? 'open' : ''}><summary data-act="repGone">${gone.length} nhóm trước có ${word}, kỳ này chưa có</summary><table class="data"><tr><th>Nhóm</th><th>Trung bình trước</th></tr>${gone.map(([c, a]) => `<tr><td>${esc(catName(c))}</td><td class="n">${money(tidy(a))}</td></tr>`).join('')}</table></details>` : ''}</section>`;
}
function others(f, list) {
  const r = L.outside(list, f.p, f.src), one = f.src && f.src !== '?', rows = [];
  const row = (act, name, right) => rows.push(`<button class="row" data-act="${act}"><b class="grow">${name}</b><span class="right">${right}</span><span class="chev"></span></button>`);
  if (one && (r.xIn || r.xOut)) row('repXfer', 'Chuyển tiền với nguồn khác', `<span class="sub">Vào</span> ${amt(r.xIn)}<br><span class="sub">Ra</span> ${amt(r.xOut)}`);
  if (r.exIn || r.exOut) row('repEx', 'Không tính báo cáo', `<span class="sub">Thu</span> ${tint(r.exIn, 1)}<br><span class="sub">Chi</span> ${tint(r.exOut, -1)}`);
  f.how.push(`Tổng thu chi không gồm chuyển tiền giữa nguồn, vay nợ và khoản đánh dấu không tính báo cáo.${f.src === '?' ? '' : ' Số dư thì tính cả các khoản đó.'}${!f.src && list.some(t => !t.src && L.inPeriod(t.date, f.p)) ? ' Khoản chưa rõ nguồn có trong tổng thu chi nhưng không có trong số dư.' : ''}${!f.src && srcs(true).some(s => s.hidden) ? ' Số dư không gồm nguồn đang ẩn.' : ''}`);
  return rows.length ? `<section class="tight"><h2>Nằm ngoài tổng thu chi</h2><div class="card list">${rows.join('')}</div></section>` : '';
}

const go = (f, p) => { // giữ nguyên sáu cột nếu kỳ mới vẫn nằm trong đó
  if (p.unit !== 'all' && p.unit !== 'custom' && !(f.end?.unit === p.unit && p.from <= f.end.from && p.from >= L.shiftPeriod(f.end, -5).from)) f.end = p;
  Object.assign(f, { p, unit: p.unit, pick: p.from, col: '' });
  if (p.unit === 'custom') { f.from = p.from; f.to = p.to; }
};
const thisMonth = () => { f.end = null; f.moved = false; go(f, L.periodOf(today(), 'month')); };
/** Kỳ và nguồn đang xem, giữ nguyên khi qua lại giữa các tab. moved: người dùng đã tự chọn kỳ. how: các câu cho mục Cách tính. */
const f = { src: '', type: 'out', col: '', from: '', to: '' };
thisMonth();
const inside = more => { const { p, src } = f; return () => L.ofSource(txns(), src).filter(t => L.inPeriod(t.date, p) && more(t)); };
function change(k) {
  if (k === 'pick') go(f, L.periodOf(f.pick, f.unit));
  if (k === 'src') f.col = ''; else f.moved = true;
  if (k === 'unit') {
    const now = today(), was = f.p, all = span(txns());
    if (f.unit === 'custom') go(f, was.unit === 'all' ? L.customPeriod(all.from, now) : L.customPeriod(was.from, was.to));
    else go(f, L.periodOf(was.unit === 'all' || L.inPeriod(now, was) ? now : was.from, f.unit));
  }
}
for (const type of ['input', 'change']) document.addEventListener(type, e => {
  const k = e.target.dataset?.f;
  if (!k || U.tab !== 'report' || !e.target.closest('#page')) return;
  f[k] = e.target.value;
  if (type === 'change' && ['pick', 'src', 'unit'].includes(k)) { change(k); render(); }
});
PAGES.report = () => {
  if (!f.moved && !L.inPeriod(today(), f.p)) thisMonth(); // app mở qua đêm sang tháng mới
  if (f.src && f.src !== '?' && !S.sources.has(f.src)) f.src = '';
  const every = txns(), list = L.ofSource(every, f.src), p = f.p, now = today(), all = p.unit === 'all', data = span(list), range = all ? data : p, cur = L.monthTotals(list, p), v = L.versus(list, p, now);
  const used = new Set(every.flatMap(t => [t.src, t.dst]));
  const from = [['', 'Mọi nguồn'], ...srcs(true).filter(s => !s.hidden || used.has(s.id) || L.firstCount(counts(), s.id)).map(s => [s.id, s.name + (s.hidden ? ' (đang ẩn)' : '')]), ['?', 'Chưa rõ nguồn']];
  const state = all ? '' : p.from > now ? 'chưa tới' : v.partial ? `đã qua ${v.days} trên ${L.periodDays(p)} ngày` : p.unit === 'custom' ? `${v.days} ngày` : '';
  f.how = [`Kỳ đang xem: ${dates(range)}${state ? ', ' + state : ''}.`];
  const top = `<div class="card total">${inOut(cur)}<div class="net"><span class="sub">Thu trừ chi</span><b>${tint(cur.in - cur.out)}</b></div>${balances(f)}</div>`;
  const rest = groups(f, cur, v) + chart(f, list, range) + pace(f, v, list.length && range) + others(f, list);
  return `<div class="tight"><div class="head rep-head"><h1>Báo cáo</h1><select data-f="src" aria-label="Nguồn tiền">${opts(from, f.src)}</select></div>
    <div class="rep-per"><select data-f="unit" aria-label="Xem theo">${opts(UNITS, f.unit)}</select>${picker(f, data.from)}</div>
    ${p.unit === 'custom' ? `<div class="rep-two">${field('Từ ngày', `<input type="date" data-f="from" value="${esc(f.from)}">`)}${field('Đến ngày', `<input type="date" data-f="to" value="${esc(f.to)}">`)}</div><button class="btn alt" data-act="repRange">Xem khoảng này</button>` : ''}
    ${all ? `<p class="sub rep-when">${dates(range)}</p>` : state ? `<p class="sub rep-when">${state[0].toUpperCase() + state.slice(1)}</p>` : ''}</div>
  ${top}${rest}<details class="card how" ${f.openHow ? 'open' : ''}><summary data-act="repHow">Cách tính</summary><div class="tight">${f.how.map(x => `<p class="sub">${x}</p>`).join('')}</div></details>`;
};
Object.assign(ACT, {
  /** now: bấm từ khung của tháng này ở Tổng quan thì xem đúng tháng này, mọi nguồn. Mở từ tab thì giữ kỳ đang xem. */
  report: d => { if (d?.now) { f.src = ''; thisMonth(); } ACT.tab({ k: 'report' }); },
  repStep: d => { f.moved = true; go(f, L.shiftPeriod(f.p, +d.n)); render(); },
  repRange: () => {
    const { from, to } = f;
    if (!from || !to || from < '1900-01-01' || to > '2999-12-31') return toast('Chọn đủ ngày bắt đầu và ngày kết thúc');
    if (from > to) return toast('Ngày bắt đầu phải trước hoặc trùng ngày kết thúc');
    go(f, L.customPeriod(from, to)); render();
  },
  repCol: d => { if (f.unit === 'all' || f.unit === 'custom') f.col = f.col === d.k ? '' : d.k; else { f.moved = true; go(f, L.periodOf(d.d, f.unit)); } render(); },
  repOpen: d => { f.moved = true; go(f, L.periodOf(d.d, d.u)); render(); scrollTo(0, 0); },
  repTable: () => { f.table = !f.table; }, repGone: () => { f.gone = !f.gone; }, repHow: () => { f.openHow = !f.openHow; },
  repType: d => { f.type = d.k; render(); },
  repMore: () => { f.more = !f.more; render(); },
  catTx: d => { const k = f.type; listSheet(catName(d.id), inside(t => t.type === k && (t.cat ?? '') === d.id && !t.excl)); },
  repEx: () => listSheet('Không tính báo cáo', inside(t => t.excl && (t.type === 'in' || t.type === 'out'))),
  repXfer: () => listSheet('Chuyển tiền: ' + srcName(f.src), inside(t => t.type === 'xfer')),
});
