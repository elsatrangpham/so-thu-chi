// Tính toán thuần, không đụng giao diện hay bộ nhớ. Ngày là chuỗi 'YYYY-MM-DD'.
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${String(d.getFullYear()).padStart(4, '0')}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => iso(new Date());
export const dmy = s => s ? s.split('-').reverse().join('/') : '';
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

export function recurDate(r) {
  const n = r.done * r.every;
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

/** Thu trừ chi từng ngày, cùng cách tính với báo cáo. Ngày không có thu chi thì không có trong Map. */
export function dayNets(txns) {
  const m = new Map();
  for (const t of txns) if ((t.type === 'in' || t.type === 'out') && !t.excl) m.set(t.date, (m.get(t.date) || 0) + (t.type === 'in' ? t.amount : -t.amount));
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
  if (unit === 'month') return mk(`${date.slice(0, 7)}-01`, `${date.slice(0, 7)}-${p2(daysIn(y, m))}`, monthName(date));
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
