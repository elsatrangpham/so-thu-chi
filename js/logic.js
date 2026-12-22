// Tính toán thuần, không đụng giao diện hay bộ nhớ. Ngày là chuỗi 'YYYY-MM-DD'.
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${String(d.getFullYear()).padStart(4, '0')}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => iso(new Date());
export const dmy = s => s ? s.split('-').reverse().join('/') : '';
export const monthOf = s => s.slice(0, 7);
export const monthName = m => `Tháng ${+m.slice(5)}/${m.slice(0, 4)}`;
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

/** Ngày đếm gần nhất đã tới hạn mà chưa đếm. day = 1..31 (31 = cuối tháng). */
export function countDue(day, counts, now, since) {
  if (!day) return null;
  const at = m => { const [y, mm] = m.split('-').map(Number); return `${m}-${p2(Math.min(day, daysIn(y, mm)))}`; };
  let due = at(monthOf(now));
  if (due > now) due = at(shiftMonth(monthOf(now), -1));
  if (since && due < since) return null;
  return counts.some(c => c.date >= due) ? null : due;
}

export function recurDate(r) {
  const n = r.done * r.every;
  if (r.unit === 'day') return addDays(r.start, n);
  if (r.unit === 'week') return addDays(r.start, n * 7);
  return addMonths(r.start, r.unit === 'year' ? n * 12 : n);
}

export function monthTotals(txns, m) {
  const r = { in: 0, out: 0, cats: { in: new Map(), out: new Map() } };
  for (const t of txns) {
    if ((t.type !== 'in' && t.type !== 'out') || t.excl || !t.date.startsWith(m)) continue;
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
