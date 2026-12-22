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
  return { loans: [...loans.values()], loose, looseSum };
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
const calcChars = s => s.replace(/[*xX]/g, '×').replace(/[/:]/g, '÷').replace(/[-–]/g, '−').replace(/[^\d+−×÷]/g, '');
export const calcLen = s => calcChars(s).length;
export const hasOp = s => /[+−×÷]/.test(s);
/** Dọn chữ gõ vào thành biểu thức có dấu chấm hàng nghìn. Hai dấu liền nhau thì giữ dấu sau. */
export const calcText = s => calcChars(s).replace(/^[+−×÷]+/, '').replace(/[+−×÷]+(?=[+−×÷])/g, '')
  .replace(/\d+/g, d => d.replace(/^0+(?=\d)/, '').slice(0, 13).replace(/\B(?=(\d{3})+$)/g, '.'));
/** Tính biểu thức, nhân chia trước, làm tròn tới đồng. Trả { value } hoặc { error, part } (part: đang gõ dở). */
export function calc(s) {
  const k = s.replace(/\./g, '').match(/\d+|[+−×÷]/g) || [];
  if (!k.length || k.length % 2 === 0) return { error: 'Phép tính còn dở', part: true };
  let sum = 0, cur = +k[0], sign = 1;
  for (let i = 1; i < k.length; i += 2) {
    const op = k[i], n = +k[i + 1];
    if (op === '×') cur *= n;
    else if (op === '÷') { if (!n) return { error: 'Không chia được cho 0' }; cur /= n; }
    else { sum += sign * cur; sign = op === '+' ? 1 : -1; cur = n; }
  }
  const x = sum + sign * cur, value = Math.round(+x.toPrecision(15));
  if (!(value > 0)) return { error: 'Kết quả phải lớn hơn 0' };
  return value < 1e13 ? { value } : { error: 'Kết quả quá lớn' };
}
