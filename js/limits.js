/**
 * Ngân sách theo kỳ, tính toán thuần.
 * Bản ghi: { id, cat: mã nhóm | '*', src: mã nguồn | '' (mọi nguồn), unit: week|month|quarter|year|custom, steps, from?, to? }
 * steps: [{ from: ngày đầu của kỳ, amount, repeat }]. Hạn mức của một kỳ lấy từ bước gần nhất không sau kỳ đó:
 *   đúng kỳ thì dùng; bước cũ hơn thì chỉ dùng khi repeat. amount 0 = từ đây không có ngân sách.
 * Vì vậy kỳ sau tự có hạn mức mà không cần việc chạy nền, và sửa kỳ này không đụng tới kỳ trước.
 * Bản ghi kiểu cũ { id: mã nhóm | '*', amount } = hằng tháng, mọi nguồn, lặp lại, áp dụng cho mọi tháng kể cả tháng đã qua
 * (đúng nghĩa cũ của nó). normBudget đọc được cả hai; chỉ khi bạn sửa thì bản ghi mới được ghi lại theo kiểu mới.
 */
import { addDays, customPeriod, inPeriod, periodDays, periodOf } from './logic.js';

export const UNITS = { week: 'Tuần', month: 'Tháng', quarter: 'Quý', year: 'Năm', custom: 'Tự chọn' };
export const FIRST = '0000-01-01';
export const normBudget = b => b.steps ? b : { id: b.id, cat: b.id, src: '', unit: 'month', steps: [{ from: FIRST, amount: b.amount, repeat: true }] };
export const budgetPeriod = (b, date) => b.unit === 'custom' ? customPeriod(b.from, b.to) : periodOf(date, b.unit);

/** Bước đang có hiệu lực ở kỳ bắt đầu ngày `from`, null nếu kỳ đó không có ngân sách. */
export function stepAt(b, from) {
  let s = null;
  for (const x of b.steps) if (x.from <= from && (!s || x.from > s.from)) s = x;
  return s && s.amount > 0 && (s.from === from || s.repeat) ? s : null;
}
/** Đặt hạn mức từ một kỳ. Lặp lại: thay cho mọi kỳ sau. Không lặp: chỉ kỳ này, kỳ sau nào đặt riêng thì giữ. */
export function setLimit(b, from, amount, repeat) {
  return { ...b, steps: [...b.steps.filter(s => s.from < from || (!repeat && s.from > from)), { from, amount, repeat }].sort((x, y) => x.from < y.from ? -1 : 1) };
}
/** Bỏ ngân sách từ một kỳ trở đi, giữ các kỳ trước. null nếu không còn kỳ nào. */
export function endFrom(b, from) {
  const steps = b.steps.filter(s => s.from < from);
  if (!steps.some(s => s.amount > 0)) return null;
  return { ...b, steps: steps.at(-1).repeat ? [...steps, { from, amount: 0, repeat: false }] : steps };
}
export const hasEarlier = (b, from) => b.steps.some(s => s.from < from && s.amount > 0);
export const sameScope = (a, b) => a.cat === b.cat && a.src === b.src && a.unit === b.unit && (a.unit !== 'custom' || (a.from === b.from && a.to === b.to));

/** Tình hình một ngân sách trong kỳ p, tính tới ngày `now`. Cùng quy tắc với báo cáo: chỉ khoản chi, bỏ khoản không tính báo cáo. */
export function budgetStatus(b, p, limit, txns, now) {
  let used = 0, sofar = 0, n = 0;
  for (const t of txns) {
    if (t.type !== 'out' || t.excl || !inPeriod(t.date, p) || (b.cat !== '*' && t.cat !== b.cat) || (b.src && t.src !== b.src)) continue;
    used += t.amount;
    if (t.date <= now) { sofar += t.amount; n++; }
  }
  const days = periodDays(p), current = inPeriod(now, p), left = limit - used, r = { used, limit, left, current, past: p.to < now, daysLeft: 0, perDay: 0, estimate: null };
  r.level = left < 0 ? 'over' : used >= limit * .75 ? 'near' : 'ok';
  if (!current) return r;
  const elapsed = periodDays({ from: p.from, to: now });
  r.daysLeft = days - elapsed + 1; // tính cả hôm nay
  const tidy = x => x >= 1000 ? Math.floor(x / 1000) * 1000 : Math.floor(x);
  if (left > 0) r.perDay = tidy(left / r.daysLeft);
  // Ít dữ liệu thì không đoán: phải qua 1/5 kỳ (ít nhất 3, nhiều nhất 30 ngày) và có từ 3 khoản chi.
  if (n >= 3 && elapsed < days && elapsed >= Math.min(30, Math.max(3, Math.ceil(days / 5)))) r.estimate = Math.max(used, Math.round(sofar / elapsed * days / 1000) * 1000);
  return r;
}

/**
 * Ngân sách khi nhóm `from` bị xoá (to = null) hoặc gộp vào nhóm `to`. Trả ops cho save().
 * Gộp: nhóm nhận chưa có ngân sách cùng kỳ, cùng nguồn thì nhận luôn; đã có thì giữ hạn mức của nhóm nhận.
 */
export function catOps(budgets, from, to, newId) {
  const list = budgets.map(normBudget), ops = [];
  for (const b of list.filter(b => b.cat === from)) {
    ops.push(['budgets', 'del', b.id]);
    if (!to) continue;
    const moved = { ...b, id: newId(), cat: to };
    if (!list.some(x => sameScope(x, moved))) ops.push(['budgets', 'put', moved]);
  }
  return ops;
}

const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && (s === FIRST || addDays(s, 0) === s);
export function validBudget(b) {
  if (b.steps === undefined) return Number.isSafeInteger(b.amount) && b.amount > 0;
  return typeof b.cat === 'string' && !!b.cat && typeof b.src === 'string' && Object.hasOwn(UNITS, b.unit)
    && Array.isArray(b.steps) && b.steps.length > 0 && b.steps.every(s => s && date(s.from) && Number.isSafeInteger(s.amount) && s.amount >= 0 && typeof s.repeat === 'boolean')
    && (b.unit !== 'custom' || (date(b.from) && date(b.to) && b.from <= b.to));
}
