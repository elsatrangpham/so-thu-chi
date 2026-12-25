// Tính toán thuần, không đụng giao diện hay bộ nhớ. Ngày là chuỗi 'YYYY-MM-DD'.
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${String(d.getFullYear()).padStart(4, '0')}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => iso(new Date());
export const dmy = s => s ? s.split('-').reverse().join('/') : '';
/** Ngày viết ngắn cho danh sách: Hôm nay, Hôm qua, 21/12. Khác năm nay thì luôn kèm năm. */
export const shortDay = (s, now) => s === now ? 'Hôm nay' : s === addDays(now, -1) ? 'Hôm qua' : s.slice(0, 4) === now.slice(0, 4) ? dmy(s).slice(0, 5) : dmy(s);
/** Ngày kèm thứ cho đầu mỗi khung: Hôm nay, 23/12 hoặc Thứ Hai, 21/12. */
export function dayHead(s, now) {
  const [y, m, d] = s.split('-').map(Number), near = s === now || s === addDays(now, -1);
  return `${near ? shortDay(s, now) : ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][new Date(y, m - 1, d).getDay()]}, ${y === +now.slice(0, 4) ? dmy(s).slice(0, 5) : dmy(s)}`;
}
export const monthOf = s => s.slice(0, 7);
export const monthName = m => `Tháng ${+m.slice(5, 7)}/${m.slice(0, 4)}`;
export const daysIn = (y, m) => new Date(y, m, 0).getDate(); // m: 1-12
export function addDays(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  return iso(new Date(y, m - 1, d + n));
}
export function addMonths(s, n) { // 31/01 + 1 tháng = 28 hoặc 29/02
  const [y, m, d] = s.split('-').map(Number);
  const k = y * 12 + (m - 1) + n, yy = Math.floor(k / 12), mm = k - yy * 12 + 1;
  return `${yy}-${p2(mm)}-${p2(Math.min(d, daysIn(yy, mm)))}`;
}
export const shiftMonth = (m, n) => addMonths(m + '-01', n).slice(0, 7);

export function money(n, sign = false) {
  const s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+$)/g, '.');
  return (n < 0 ? '−' : sign && n > 0 ? '+' : '') + s + ' đ';
}
export function compact(n) {
  const f = x => String(Math.round(x * 10) / 10).replace('.', ',');
  if (n >= 1e9) return f(n / 1e9) + ' tỷ';
  if (n >= 1e6) return f(n / 1e6) + ' tr';
  if (n >= 1e3) return f(n / 1e3) + 'k';
  return String(n);
}

const PLUS = new Set(['in', 'borrow', 'collect']);
/** Ảnh hưởng của một khoản lên số dư một nguồn. */
export function effect(t, src) {
  if (t.type === 'xfer') return (t.dst === src ? t.amount : 0) - (t.src === src ? t.amount : 0);
  if (t.src !== src) return 0;
  return PLUS.has(t.type) ? t.amount : -t.amount;
}
/** Tổng biến động của nguồn trong (from, to]: khoản đúng ngày `from` đã nằm trong số đếm cuối ngày đó. */
export function flow(txns, src, from, to) {
  const r = { in: 0, out: 0, xfer: 0, debt: 0, net: 0 };
  for (const t of txns) {
    if (t.date <= from || t.date > to) continue;
    const e = effect(t, src);
    if (!e) continue;
    r[t.type === 'in' || t.type === 'out' || t.type === 'xfer' ? t.type : 'debt'] += e;
    r.net += e;
  }
  return r;
}
const countsOf = (counts, src) => counts.filter(c => Number.isFinite(c.items[src])).sort((a, b) => a.date < b.date ? -1 : 1);
/** Số phải có cuối ngày `date`, tính từ mốc đếm gần nhất trước đó. null nếu chưa có mốc. */
export function expectedAt(txns, counts, src, date) {
  const base = countsOf(counts, src).filter(c => c.date < date).pop();
  if (!base) return null;
  const f = flow(txns, src, base.date, date);
  return { base, flow: f, expected: base.items[src] + f.net };
}
/** Số dư hiện tại: mốc gần nhất + biến động sau mốc, không tính khoản ghi cho tương lai. */
export function balance(txns, counts, src, now) {
  const base = countsOf(counts, src).filter(c => c.date <= now).pop();
  if (!base) return null;
  return { base, amount: base.items[src] + flow(txns, src, base.date, now).net };
}
/** Đối soát một nguồn tại một mốc. status: first | ok | diff | kept */
export function reconcile(txns, counts, count, src) {
  const actual = count.items[src];
  const e = expectedAt(txns, counts, src, count.date);
  if (!e) return { status: 'first', actual, diff: 0 };
  const diff = actual - e.expected;
  const status = diff === 0 ? 'ok' : count.kept?.[src] === diff ? 'kept' : 'diff';
  const unknown = txns.filter(t => !t.src && t.date > e.base.date && t.date <= count.date).length;
  return { status, actual, diff, unknown, ...e };
}

/** Nguồn đang dùng và cần đếm: không ẩn, không phải tiết kiệm. */
export const needsCount = s => !s.hidden && s.kind !== 'goal' && s.kind !== 'deposit' && !s.goal && !s.deposit;
/**
 * Các nguồn còn phải đếm cho hạn `due`: đã có số đếm trước hạn nhưng chưa có số nào từ hạn trở đi.
 * Nguồn có mốc đầu sau hạn không bị nhắc cho hạn đó. Nguồn chưa đếm lần nào chỉ được nhắc khi chưa có mốc đếm nào khác.
 */
export function countLeft(due, counts, srcs) {
  const has = (s, ok) => counts.some(c => ok(c.date) && Number.isFinite(c.items?.[s.id])), use = srcs.filter(needsCount);
  const need = use.filter(s => has(s, d => d < due));
  return need.length ? need.filter(s => !has(s, d => d >= due)) : use.some(s => has(s, () => true)) ? [] : use;
}
/** Ngày đếm gần nhất đã tới hạn mà chưa đếm đủ các nguồn. day = 1..31 (31 = cuối tháng). Không truyền srcs thì chỉ cần một số đếm. */
export function countDue(day, counts, now, since, srcs) {
  if (!day) return null;
  const at = m => { const [y, mm] = m.split('-').map(Number); return `${m}-${p2(Math.min(day, daysIn(y, mm)))}`; };
  let due = at(monthOf(now));
  if (due > now) due = at(shiftMonth(monthOf(now), -1));
  if (since && due < since) return null;
  return (srcs ? !countLeft(due, counts, srcs).length : counts.some(c => c.date >= due)) ? null : due;
}

/** Ngày của kỳ thứ `done` (tính từ 0); mặc định là kỳ tới. */
export function recurDate(r, done = r.done) {
  const n = done * r.every;
  if (r.unit === 'day') return addDays(r.start, n);
  if (r.unit === 'week') return addDays(r.start, n * 7);
  return addMonths(r.start, r.unit === 'year' ? n * 12 : n);
}

/** when: 'YYYY-MM' hoặc một kỳ từ periodOf. */
export function monthTotals(txns, when) {
  const hit = typeof when === 'string' ? d => d.startsWith(when) : d => inPeriod(d, when);
  const r = { in: 0, out: 0, cats: { in: new Map(), out: new Map() } };
  for (const t of txns) {
    if ((t.type !== 'in' && t.type !== 'out') || t.excl || !hit(t.date)) continue;
    r[t.type] += t.amount;
    const c = r.cats[t.type];
    c.set(t.cat, (c.get(t.cat) || 0) + t.amount);
  }
  return r;
}

export function debts(txns) {
  const people = new Map();
  for (const t of txns) {
    if (!['lend', 'collect', 'borrow', 'repay'].includes(t.type)) continue;
    const name = (t.person || '').trim() || 'Chưa rõ tên', k = name.toLowerCase();
    if (!people.has(k)) people.set(k, { name, theyOwe: 0, iOwe: 0, txns: [] });
    const p = people.get(k);
    p.txns.push(t);
    if (t.type === 'lend') p.theyOwe += t.amount;
    if (t.type === 'collect') p.theyOwe -= t.amount;
    if (t.type === 'borrow') p.iOwe += t.amount;
    if (t.type === 'repay') p.iOwe -= t.amount;
  }
  return [...people.values()];
}

/** Tổng tiền vào trừ tiền ra từng ngày: thu chi và vay nợ. Chuyển giữa các nguồn không tính, khoản không tính báo cáo cũng vậy. */
export function dayNets(txns) {
  const m = new Map();
  for (const t of txns) if (t.type !== 'xfer' && !t.excl) m.set(t.date, (m.get(t.date) || 0) + (PLUS.has(t.type) ? t.amount : -t.amount));
  return m;
}
/** Các ngày trên lịch tháng, bắt đầu từ thứ hai, đủ tuần. */
export function calendarDays(month) {
  const [y, m] = month.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = Math.ceil((lead + daysIn(y, m)) / 7) * 7;
  return Array.from({ length: n }, (_, i) => addDays(month + '-01', i - lead));
}
/** Số thật gọn cho ô lịch: 699k, 12,7 tr. */
export function short(n) {
  for (const [u, s] of [[1e9, ' tỷ'], [1e6, ' tr'], [1e3, 'k']]) if (n >= u * .9995) {
    const x = n / u;
    return (x >= 99.95 ? String(Math.round(x)) : String(Math.round(x * 10) / 10).replace('.', ',')) + s;
  }
  return String(n);
}

/**
 * Kỳ thời gian dùng chung cho báo cáo, sổ và ngân sách. unit: day | week | month | quarter | year | all.
 * Tuần bắt đầu thứ hai. Trả { unit, from, to, key, label }; kỳ 'all' có key 'all'. Kỳ tự chọn: customPeriod(from, to).
 */
export function periodOf(date, unit) {
  const [y, m, d] = date.split('-').map(Number), mk = (from, to, label) => ({ unit, from, to, key: `${unit}:${from}`, label });
  if (unit === 'day') return mk(date, date, dmy(date));
  if (unit === 'week') { const from = addDays(date, -((new Date(y, m - 1, d).getDay() + 6) % 7)), to = addDays(from, 6); return mk(from, to, `${dmy(from)} đến ${dmy(to)}`); }
  if (unit === 'month') return mk(`${date.slice(0, 7)}-01`, `${date.slice(0, 7)}-${p2(daysIn(y, m))}`, monthName(date.slice(0, 7)));
  if (unit === 'quarter') { const q = Math.ceil(m / 3), a = `${y}-${p2(q * 3 - 2)}-01`; return mk(a, addDays(addMonths(a, 3), -1), `Quý ${q}/${y}`); }
  if (unit === 'year') return mk(`${y}-01-01`, `${y}-12-31`, `Năm ${y}`);
  return { unit: 'all', from: '0000-01-01', to: '9999-12-31', key: 'all', label: 'Tất cả' };
}
export const customPeriod = (from, to) => ({ unit: 'custom', from, to, key: `custom:${from}:${to}`, label: `${dmy(from)} đến ${dmy(to)}` });
/** Kỳ liền trước (n = -1) hoặc liền sau. Kỳ tự chọn dời theo đúng số ngày của nó. */
export function shiftPeriod(p, n) {
  if (p.unit === 'all') return p;
  if (p.unit === 'custom') { const len = periodDays(p); return customPeriod(addDays(p.from, n * len), addDays(p.to, n * len)); }
  const by = { day: 1, week: 7 }[p.unit];
  return periodOf(by ? addDays(p.from, n * by) : addMonths(p.from, n * { month: 1, quarter: 3, year: 12 }[p.unit]), p.unit);
}
export const inPeriod = (date, p) => date >= p.from && date <= p.to;
export function periodDays(p) {
  const t = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(p.to) - t(p.from)) / 864e5) + 1;
}

// ---------- báo cáo ----------
/** Số dư cuối ngày `date`: số đếm gần nhất không sau ngày đó, cộng biến động sau mốc đến hết ngày. null nếu chưa có mốc. */
export const balanceAt = (txns, counts, src, date) => balance(txns, counts, src, date)?.amount ?? null;
/** Ngày đếm đầu tiên của nguồn, tức ngày sớm nhất balanceAt trả ra số. */
export const firstCount = (counts, src) => countsOf(counts, src)[0]?.date ?? null;
/** Các khoản đụng tới một nguồn. '' = mọi nguồn, '?' = chưa rõ nguồn. */
export const ofSource = (txns, src) => !src ? txns : src === '?' ? txns.filter(t => !t.src) : txns.filter(t => t.src === src || t.dst === src);
/** Phần không nằm trong tổng thu chi: tiền chuyển vào, ra khỏi `src` và các khoản thu, chi đánh dấu không tính báo cáo. */
export function outside(txns, p, src) {
  const r = { xIn: 0, xOut: 0, exIn: 0, exOut: 0 };
  for (const t of txns) {
    if (!inPeriod(t.date, p)) continue;
    if (t.type === 'xfer') { if (t.dst === src) r.xIn += t.amount; if (t.src === src) r.xOut += t.amount; }
    else if (t.excl && (t.type === 'in' || t.type === 'out')) r[t.type === 'in' ? 'exIn' : 'exOut'] += t.amount;
  }
  return r;
}
/** Phần đã qua của kỳ, tính cả hôm nay. null nếu kỳ chưa bắt đầu. */
export const elapsed = (p, now) => p.from > now ? null : p.to > now ? { ...p, to: now } : p;
/**
 * So phần đã qua của kỳ với trung bình `n` kỳ liền trước. Kỳ đang dở chỉ so với đúng số ngày đầu của các kỳ trước.
 * Kỳ trước khi có dữ liệu không được tính, nên `n` trả ra có thể nhỏ hơn. null nếu kỳ chưa bắt đầu.
 */
export function versus(txns, p, now, n = 3) {
  const part = elapsed(p, now);
  if (!part) return null;
  const days = periodDays(part), partial = part.to < p.to, cur = monthTotals(txns, part), sum = { in: 0, out: 0, cats: { in: new Map(), out: new Map() } };
  const first = txns.reduce((a, t) => t.date < a ? t.date : a, '9999-12-31');
  let used = 0;
  for (let i = 1, q = p; i <= n && p.unit !== 'all'; i++) {
    q = shiftPeriod(q, -1);
    const cut = addDays(q.from, days - 1), to = partial && cut < q.to ? cut : q.to;
    if (to < first) break;
    const r = monthTotals(txns, { ...q, to });
    used++;
    for (const k of ['in', 'out']) { sum[k] += r[k]; for (const [c, v] of r.cats[k]) sum.cats[k].set(c, (sum.cats[k].get(c) || 0) + v); }
  }
  const avg = v => used ? Math.round(v / used) : 0, m = x => new Map([...x].map(([c, v]) => [c, avg(v)]));
  return { cur, days, partial, n: used, avg: { in: avg(sum.in), out: avg(sum.out), cats: { in: m(sum.cats.in), out: m(sum.cats.out) } } };
}
/** Chia một khoảng ngày thành nhiều nhất `max` cột, chọn đơn vị nhỏ nhất vừa đủ. Quá nhiều năm thì giữ các năm cuối. */
export function buckets(from, to, max = 12) {
  for (const unit of ['day', 'week', 'month', 'quarter', 'year']) {
    const l = [];
    for (let p = periodOf(to, unit); p.to >= from && l.length <= max; p = shiftPeriod(p, -1)) l.unshift(p);
    if (l.length <= max || unit === 'year') return l.slice(-max);
  }
}

/** Số dư gộp cuối mỗi ngày cho nhiều nguồn, quét sổ một lần. Chỉ cộng nguồn đã có mốc đếm tới ngày đó. Trả Map ngày -> số | null. */
export function balancesOn(txns, counts, srcs, dates) {
  const days = [...new Set(dates)].sort(), out = new Map(days.map(d => [d, null])), moves = new Map(srcs.map(s => [s, new Map()]));
  const add = (t, id) => { const m = moves.get(id); if (m) m.set(t.date, (m.get(t.date) || 0) + effect(t, id)); };
  for (const t of txns) { add(t, t.src); if (t.type === 'xfer' && t.dst !== t.src) add(t, t.dst); }
  for (const [s, m] of moves) {
    const cs = countsOf(counts, s), ds = [...m.keys()].sort();
    let i = 0, j = 0, bal = null;
    for (const day of days) {
      while (i < cs.length && cs[i].date <= day) bal = { at: cs[i].date, n: cs[i++].items[s] };
      if (!bal) continue;
      for (; j < ds.length && ds[j] <= day; j++) if (ds[j] > bal.at) bal.n += m.get(ds[j]);
      out.set(day, (out.get(day) || 0) + bal.n);
    }
  }
  return out;
}

/** Bộ lọc kỹ của sổ. f: { type, cat, min, max, person, note, excl }, ô trống là không lọc. fold: hàm bỏ dấu. */
export function txMatch(f, fold = s => s.toLowerCase()) {
  const debt = ['lend', 'borrow', 'collect', 'repay'], who = f.person && f.person.trim().toLowerCase(), note = f.note && fold(f.note.trim());
  return t => (!f.type || (f.type === 'debt' ? debt.includes(t.type) : t.type === f.type)) && (!f.cat || t.cat === f.cat)
    && (f.min == null || t.amount >= f.min) && (f.max == null || t.amount <= f.max)
    && (!who || (t.person || '').trim().toLowerCase() === who) && (!note || fold(t.note || '').includes(note)) && (!f.excl || !!t.excl);
}

// Sửa nhiều khoản. Mỗi hàm trả { put: khoản đã sửa, same: số khoản vốn đã đúng, skip: số khoản không áp dụng được }.
const bulk = (list, fn) => { const r = { put: [], same: 0, skip: 0 }; for (const t of list) { const x = fn(t); x === t ? r.same++ : x ? r.put.push(x) : r.skip++; } return r; };
/** Khoản chuyển tiền đủ hai nguồn thì bỏ qua; thiếu một đầu thì điền đầu còn thiếu nếu hai đầu khác nhau. */
export const bulkSource = (list, src) => bulk(list, t => {
  if (t.type !== 'xfer') return (t.src || null) === src ? t : { ...t, src };
  if (!src || (t.src && t.dst)) return null;
  const k = t.src ? 'dst' : 'src';
  return t.src === src || t.dst === src ? null : { ...t, [k]: src };
});
export const bulkCat = (list, cat) => bulk(list, t => t.type !== cat.kind ? null : t.cat === cat.id ? t : { ...t, cat: cat.id });
export const bulkExcl = (list, excl) => bulk(list, t => t.type !== 'in' && t.type !== 'out' ? null : !!t.excl === excl ? t : { ...t, excl });
/** Xoá nhiều khoản và gỡ liên kết `loan` ở các khoản trả nợ còn lại. undo trả mọi thứ về như cũ. */
export function bulkDelete(txns, ids) {
  const gone = txns.filter(t => ids.has(t.id)), linked = txns.filter(t => t.loan && ids.has(t.loan) && !ids.has(t.id));
  return {
    n: gone.length, linked: linked.length,
    ops: [...gone.map(t => ['txns', 'del', t.id]), ...linked.map(({ loan, ...t }) => ['txns', 'put', t])],
    undo: [...gone, ...linked].map(t => ['txns', 'put', t]),
  };
}

// ---------- định kỳ: kết thúc và xem trước ----------
/** until: ngày cuối còn được tính. times: tổng số kỳ kể từ start, kỳ bỏ qua cũng tính là một kỳ. */
export const recurEnded = (r, done = r.done) => !!(r.times && done >= r.times) || !!(r.until && recurDate(r, done) > r.until);
/** Tối đa n ngày sắp tới, tính cả kỳ quá hạn chưa xử lý. */
export function recurNext(r, n) {
  const l = [];
  for (let d = r.done; l.length < n && !recurEnded(r, d); d++) l.push(recurDate(r, d));
  return l;
}
/** Số kỳ đã tới hạn mà chưa ghi hay bỏ qua, đếm tối đa `max`. */
export function recurOverdue(r, now, max = 100) {
  let n = 0;
  while (n < max && !recurEnded(r, r.done + n) && recurDate(r, r.done + n) <= now) n++;
  return n;
}

// ---------- vay nợ theo từng khoản ----------
export const personKey = t => ((t.person || '').trim() || 'Chưa rõ tên').toLowerCase();
const ORIGIN = { collect: 'lend', repay: 'borrow' };
/** Lần trả t có gắn được vào khoản gốc o không: đúng chiều và cùng người. */
export const linkOk = (t, o) => !!o && ORIGIN[t.type] === o.type && personKey(t) === personKey(o);
/**
 * Các khoản gốc của một người theo một chiều. list: các khoản của người đó, type: 'lend' | 'borrow'.
 * loans: [{ t, paid, left, pays }] (left âm là trả dư); loose: lần trả chưa gắn, hoặc khoản gốc không còn.
 * Tổng left trừ looseSum luôn bằng số còn nợ mà debts() tính.
 * due: còn nợ của từng khoản để hiển thị. Tiền chưa rõ trả cho khoản nào (cả phần trả dư) trừ vào khoản cũ nhất trước.
 */
export function loansOf(list, type) {
  const loans = new Map(), loose = [];
  let looseSum = 0;
  for (const t of list) if (t.type === type) loans.set(t.id, { t, paid: 0, left: t.amount, pays: [] });
  for (const t of list) {
    if (ORIGIN[t.type] !== type) continue;
    const o = loans.get(t.loan);
    if (o && linkOk(t, o.t)) { o.pays.push(t); o.paid += t.amount; o.left -= t.amount; } else { loose.push(t); looseSum += t.amount; }
  }
  const all = [...loans.values()];
  let pool = all.reduce((a, l) => a + Math.max(0, -l.left), looseSum);
  for (const l of [...all].sort((a, b) => a.t.date.localeCompare(b.t.date) || (a.t.t || 0) - (b.t.t || 0))) {
    const open = Math.max(0, l.left), used = Math.min(open, pool);
    l.due = open - used; pool -= used;
  }
  return { loans: all, loose, looseSum };
}
/** Tên người đã ghi, người gần đây nhất đứng trước. */
export function people(txns) {
  const m = new Map();
  for (const t of txns) {
    const name = (t.person || '').trim(), k = name.toLowerCase(), o = m.get(k);
    if (name && (!o || t.date > o.date)) m.set(k, { name, date: t.date });
  }
  return [...m.values()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).map(x => x.name);
}

// ---------- máy tính trong ô số tiền ----------
const signs = s => s.replace(/[*xX]/g, '×').replace(/[/:]/g, '÷').replace(/[-–]/g, '−'), calcChars = s => signs(s).replace(/[^\d+−×÷]/g, '');
export const calcLen = s => calcChars(s).length;
/** Có phép tính không. Dấu trừ đứng đầu là số âm, không phải phép tính. */
export const hasOp = s => /.[+−×÷]/.test(s);
/** Dọn chữ gõ vào thành biểu thức có dấu chấm hàng nghìn. Hai dấu liền nhau thì giữ dấu sau. neg: cho số âm ở đầu. */
export const calcText = (s, neg) => {
  const c = calcChars(s), t = c.replace(/^[+−×÷]+/, '').replace(/[+−×÷]+(?=[+−×÷])/g, '')
    .replace(/\d+/g, d => d.replace(/^0+(?=\d)/, '').slice(0, 13).replace(/\B(?=(\d{3})+$)/g, '.'));
  return (neg && c[0] === '−' ? '−' : '') + t.replace(/[+−×÷](?=.)/g, ' $& ').replace(/[+−×÷]$/, ' $&');
};
/** Bỏ dấu tính còn thừa ở cuối. */
export const calcTrim = s => s.replace(/(\S)\s*[+−×÷]\s*$/, '$1');
/** Tính biểu thức, nhân chia trước, làm tròn tới đồng. Trả { value } hoặc { error, part } (part: đang gõ dở). */
export function calc(s, neg) {
  const x0 = s.replace(/[.\s]/g, ''), k = x0.replace(/^−/, '').match(/\d+(?:,\d*)?|[+−×÷]/g) || [], num = t => +t.replace(',', '.');
  if (!k.length || k.length % 2 === 0) return { error: 'Phép tính còn dở', part: true };
  let sum = 0, cur = num(k[0]), sign = x0[0] === '−' ? -1 : 1;
  for (let i = 1; i < k.length; i += 2) {
    const op = k[i], n = num(k[i + 1]);
    if (op === '×') cur *= n;
    else if (op === '÷') { if (!n) return { error: 'Không chia được cho 0' }; cur /= n; }
    else { sum += sign * cur; sign = op === '+' ? 1 : -1; cur = n; }
  }
  const x = +(sum + sign * cur).toPrecision(15), value = Math.sign(x) * Math.round(Math.abs(x)) || 0;
  if (!neg && !(value > 0)) return { error: 'Kết quả phải lớn hơn 0' };
  return Math.abs(value) < 1e13 ? { value } : { error: 'Kết quả quá lớn' };
}
/** Số dán từ nơi khác: 1,250,000.00 hay 1.250.000,00 đều đọc được. */
export const pasteText = s => s.replace(/\d[\d.,]*/g, d => {
  const p = d.replace(/[.,]+$/, '').split(/[.,]/), l = p.at(-1);
  return p.length === 1 || l.length === 3 ? p.join('') : p.slice(0, -1).join('') + ',' + l;
}).replace(/[^\d+−×÷*/:xX,\-–]/g, '');
/** Ô tiền không giữ số lẻ. Số dán có phần lẻ thì tính luôn cả phép tính, chưa tính được thì làm tròn từng số. */
export const noFraction = (s, neg) => {
  if (!s.includes(',')) return s;
  const x = signs(s);
  return String(calc(x, neg).value ?? x.replace(/[.\s]/g, '').replace(/\d+,\d*/g, d => Math.round(+d.replace(',', '.'))));
};
/** Số tiền hay ghi: gần đây nặng điểm hơn, đúng nhóm đứng trước, thiếu thì lấy thêm cùng loại. */
export function amountHints(txns, { type, cat }, now, max = 8) {
  const lim = [30, 90, 365].map(n => addDays(now, -n)), near = new Map(), same = new Map();
  for (const t of txns) {
    if ((type && t.type !== type) || !(t.amount > 0) || t.cat?.startsWith('adj-')) continue;
    const w = t.date >= lim[0] ? 8 : t.date >= lim[1] ? 4 : t.date >= lim[2] ? 2 : 1, m = cat && t.cat === cat ? near : same;
    m.set(t.amount, (m.get(t.amount) || 0) + w);
  }
  const top = m => [...m].sort((a, b) => b[1] - a[1] || b[0] - a[0]).slice(0, max).map(x => x[0]);
  return [...new Set([...top(near), ...top(same)])].slice(0, max);
}
/** Người đó còn nợ bao nhiêu theo chiều thu (collect) hoặc trả (repay). skip: khoản đang sửa. */
export function owedBy(txns, type, skip) {
  const k = type === 'collect' ? 'theyOwe' : 'iOwe';
  return debts(txns.filter(t => t.id !== skip)).filter(p => p[k] > 0).map(p => ({ name: p.name, left: p[k], txns: p.txns })).sort((a, b) => b.left - a.left);
}
/** Thu hoặc trả nợ nhiều hơn số còn nợ: trả { name, left }, left = 0 là không còn nợ. null nếu được phép.
 * old: khoản đang sửa. Khoản cũ đã lỡ vượt thì vẫn sửa được chỗ khác và giảm được số tiền. */
export function overOwed(txns, t, old) {
  if (!ORIGIN[t.type] || !(t.amount > 0) || !t.person?.trim()) return null;
  if (old && old.type === t.type && personKey(old) === personKey(t) && t.amount <= old.amount) return null;
  const p = owedBy(txns, t.type, old?.id ?? t.id).find(p => personKey({ person: p.name }) === personKey(t));
  return !p ? { name: t.person.trim(), left: 0 } : t.amount > p.left ? { name: p.name, left: p.left } : null;
}

// ---------- chữ so sánh và tìm kiếm ----------
/** Kỳ đang xem được so với gì, nói đúng số ngày thật sự đem so. v là kết quả của versus() có n > 0. noun: tháng, tuần... */
export const against = (v, noun) => `${v.partial ? (v.days === 1 ? 'ngày đầu của ' : `${v.days} ngày đầu của `) : ''}${v.n > 1 ? v.n + ' ' : ''}${noun} trước`;
/** Có kỳ trước nào ngắn hơn số ngày đem so không, ví dụ so 30 ngày đầu mà tháng 2 chỉ có 28 ngày. */
export function cutShort(p, v) {
  for (let i = 0, q = p; v.partial && i < v.n; i++) if (periodDays(q = shiftPeriod(q, -1)) < v.days) return true;
  return false;
}
/** Tìm chữ trong khoản. s và q đã bỏ dấu. "cafe", "cf", "caphe" cũng là "ca phe". */
const coffee = s => s.replace(/\b(cafe|cf|caphe|coffee)\b/g, 'ca phe');
export const findText = (s, q) => s.includes(q) || coffee(s).includes(coffee(q));
