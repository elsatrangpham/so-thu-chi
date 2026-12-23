// Tính toán thuần cho Tiết kiệm. Mục tiêu và sổ có lãi là nguồn tiền có kind 'goal' hoặc 'deposit'.
import * as L from './logic.js';

/** '5,5' hoặc '5.5' (phần trăm một năm) thành 5.5. Sai thì null. */
export function parseRate(s) {
  const m = /^\s*(\d{1,2})(?:[.,](\d{1,3}))?\s*%?\s*$/.exec(String(s ?? '')), r = m ? Number(`${m[1]}.${m[2] || 0}`) : 0;
  return r > 0 ? r : null;
}
export const rateText = r => String(r ?? '').replace('.', ',');
export const daysBetween = (a, b) => L.periodDays({ from: a, to: b }) - 1;
export const TERMS = [1, 3, 6, 12, 24];
/** Ngày đáo hạn sau số tháng đã chọn. Gửi ngày 31 mà tháng đáo hạn ngắn hơn thì lấy ngày cuối tháng. */
export const dueAfter = (open, months) => day(open) && +months > 0 ? L.addMonths(open, +months) : '';
/** Kỳ hạn khớp với hai ngày, null nếu không khớp kỳ nào. */
export const termOf = (open, due) => TERMS.find(m => due && dueAfter(open, m) === due) ?? null;
/** Lãi đơn trả cuối kỳ: gốc × lãi suất năm × số ngày thật / 365, làm tròn tới đồng. */
export const interest = (principal, rate, from, to) => Math.round(principal * (Math.round(rate * 1000) * Math.max(0, daysBetween(from, to))) / 36500000);
export function depositInfo(d, now) {
  const days = daysBetween(d.open, d.due), gone = Math.min(days, Math.max(0, daysBetween(d.open, now))), lai = interest(d.principal, d.rate, d.open, d.due);
  return { days, gone, left: days - gone, over: Math.max(0, daysBetween(d.due, now)), matured: now >= d.due, pct: Math.floor(gone / days * 100), interest: lai, total: d.principal + lai };
}
/** Số đã để dành, còn thiếu, tổng bỏ vào và lấy ra từ ngày bắt đầu. saved = null khi mất mốc đầu. */
export function goalInfo(txns, counts, id, target, now) {
  const first = counts.filter(c => Number.isFinite(c.items[id])).map(c => c.date).sort()[0], b = L.balance(txns, counts, id, now), r = { first, saved: b ? b.amount : null, in: 0, out: 0 };
  if (first) for (const t of txns) if (t.date > first && t.date <= now) { const e = L.effect(t, id); if (e > 0) r.in += e; else r.out -= e; }
  r.left = Math.max(0, target - (r.saved || 0));
  r.pct = Math.max(0, Math.floor((r.saved || 0) / target * 100));
  return r;
}
/** Gom mọi thay đổi trên các mốc đếm để mỗi mốc chỉ ghi một lần. Mỗi ngày chỉ có một mốc. */
export function countEdits(counts, uid) {
  const now = new Map(), at = date => now.get(date) || counts.find(c => c.date === date), put = c => now.set(c.date, c);
  return {
    set(date, src, v) { const c = at(date) || { id: uid(), date, items: {} }; put({ ...c, items: { ...c.items, [src]: v } }); },
    bump(date, src, by) { const c = at(date), v = c.items[src] + by; this.set(date, src, v); return v; },
    drop(src) { for (const d of new Set([...counts.map(c => c.date), ...now.keys()])) { const c = at(d); if (!(src in c.items)) continue; const items = { ...c.items }; delete items[src]; const x = { ...c, items }; if (c.kept) { x.kept = { ...c.kept }; delete x.kept[src]; } put(x); } },
    ops: () => [...now.values()].map(c => Object.keys(c.items).length ? ['counts', 'put', c] : ['counts', 'del', c.id]),
  };
}
const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s), whole = n => Number.isSafeInteger(n) && n > 0;
/** Kiểm tra một nguồn trong bản sao lưu. Nguồn thường hoặc bản cũ không có phần tiết kiệm thì luôn hợp lệ. */
export function validSaving(s) {
  const base = b => b && day(b.date) && Number.isSafeInteger(b.amount);
  if (s.kind === 'goal') { const g = s.goal; return !!(g && whole(g.target) && (!g.end || day(g.end)) && base(g.base)); }
  if (s.kind === 'deposit') { const d = s.deposit; return !!(d && whole(d.principal) && Number.isFinite(d.rate) && d.rate > 0 && day(d.open) && day(d.due) && d.due > d.open && base(d.base) && (!d.closed || (day(d.closed.date) && Array.isArray(d.closed.tx)))); }
  return true;
}
