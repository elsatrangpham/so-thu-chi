import * as L from './logic.js';
import { S, all, uid, meta, setMeta } from './db.js';
import { $, esc, money, dmy, today, dirOf, DEBT, U, sheets, txns, counts, srcs, dailySrcs, srcName, catName, cats, label, lastCount, toast, save, sheet, moneyIn, calcKey, field, opts, seg, srcSelect, ACT } from './core.js';
import { book } from './book.js';

export async function newCat(kind, set) {
  const name = prompt(kind === 'in' ? 'Tên nhóm thu mới' : 'Tên nhóm chi mới')?.trim();
  if (!name) return;
  const old = cats(kind).find(c => c.name.toLowerCase() === name.toLowerCase());
  const c = old || { id: uid(), name, kind };
  if (old || await save([['cats', 'put', c]])) set(c.id);
}
export function catPicker(f, kind) {
  const use = new Map(), lim = L.addDays(today(), -90);
  for (const t of txns()) if (t.type === kind && t.date >= lim) use.set(t.cat, (use.get(t.cat) || 0) + 1);
  const top = [...use].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(id => S.cats.has(id)).slice(0, 6);
  return `<div class="f"><span>Nhóm</span>${top.length ? `<div class="chips">${top.map(id => `<button type="button" data-act="set" data-k="cat" data-v="${esc(id)}" aria-pressed="${f.cat === id}">${esc(catName(id))}</button>`).join('')}</div>` : ''}<select data-f="cat" data-re aria-label="Nhóm">${opts([['', 'Chọn nhóm'], ...cats(kind).map(c => [c.id, c.name]), ['+', 'Tạo nhóm mới…']], f.cat)}</select></div>`;
}
export const major = t => DEBT[t] ? 'debt' : t;
const personIn = f => `<input data-f="person" list="people" autocomplete="off" value="${esc(f.person)}"><datalist id="people">${L.people(txns()).map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
/** Ô "Với ai" của khoản thu chi, không bắt buộc. */
export const withField = f => f.type === 'in' || f.type === 'out' ? field('Với ai (không bắt buộc)', personIn(f)) : '';
/** Chọn khoản gốc cho lần thu nợ hoặc trả nợ. Chỉ hiện khoản của đúng người đang nhập. */
export function loanOpts(f) {
  const type = { collect: 'lend', repay: 'borrow' }[f.type];
  if (!type || !f.person?.trim()) return [];
  const key = L.personKey(f);
  return L.loansOf(txns().filter(t => t.id !== f.id && L.personKey(t) === key), type).loans
    .sort((a, b) => (b.left > 0) - (a.left > 0) || (a.t.date < b.t.date ? 1 : -1))
    .map(({ t, left }) => [t.id, `${dmy(t.date)}: ${money(t.amount)}, ${left > 0 ? `còn ${money(left)}` : 'đã trả đủ'}${t.note ? ` (${t.note.slice(0, 30)})` : ''}`]);
}
const loanField = f => { const l = loanOpts(f); return l.length ? field(f.type === 'collect' ? 'Thu cho khoản đã cho vay' : 'Trả cho khoản đã vay', `<select data-f="loan">${opts([['', 'Chưa gắn khoản nào'], ...l], f.loan || '')}</select>`) : ''; };
export function txFields(f) {
  const m = major(f.type), dir = dirOf({ ...f, amount: 1 });
  return `${seg('type', m, [['out', 'Chi'], ['in', 'Thu'], ['xfer', 'Chuyển'], ['debt', 'Vay nợ']])}
  ${m === 'debt' ? seg('type', f.type, Object.entries(DEBT)) : ''}
  <div class="card top amount ${dir > 0 ? 'plus' : dir < 0 ? 'minus' : ''}"><p class="sub">Số tiền</p>${moneyIn('amount', f.amount, { big: true, calc: f.amountExpr || '' })}</div>
  ${m === 'xfer' ? field('Từ nguồn', srcSelect('src', f.src, false)) + field('Đến nguồn', srcSelect('dst', f.dst, false)) : field({ in: 'Nguồn nhận tiền', borrow: 'Nguồn nhận tiền', collect: 'Nguồn nhận tiền' }[f.type] || 'Nguồn bị trừ tiền', srcSelect('src', f.src))}
  ${m === 'in' || m === 'out' ? catPicker(f, m) : ''}
  ${m === 'debt' ? field('Người vay hoặc cho vay', personIn(f)) + `<div data-loan>${loanField(f)}</div>` : ''}`;
}
export function txChange(f, k, me, e) {
  if (k === 'type') { if (f.type === 'debt') f.type = 'lend'; if (f.cat && S.cats.get(f.cat)?.kind !== f.type) f.cat = ''; if (f.type === 'xfer' && f.src === '?') f.src = ''; }
  if (k === 'person') { const x = $('[data-loan]', me.el); if (x) x.innerHTML = loanField(f); }
  if (k === 'cat' && f.cat === '+' && e.type === 'change') { f.cat = ''; newCat(f.type, id => { f.cat = id; }).then(() => me.draw()); }
}
export function txCheck(f) {
  if (!(f.amount > 0)) return f.amountExpr && L.calc(f.amountExpr).error || 'Nhập số tiền';
  if (!f.src) return 'Chọn nguồn tiền';
  if (f.type === 'xfer') { if (!f.dst) return 'Chọn nguồn đến'; if (f.src === f.dst) return 'Hai nguồn phải khác nhau'; }
  if ((f.type === 'in' || f.type === 'out') && !f.cat) return 'Chọn nhóm';
  if (DEBT[f.type] && !f.person?.trim()) return 'Nhập tên người vay hoặc cho vay';
}
export const clean = f => ({ type: f.type, amount: f.amount, src: f.src === '?' ? null : f.src, dst: f.type === 'xfer' ? f.dst : undefined, cat: f.type === 'in' || f.type === 'out' ? f.cat : undefined, person: f.type === 'xfer' ? undefined : f.person?.trim() || undefined, loan: L.linkOk(f, S.txns.get(f.loan)) ? f.loan : undefined, note: (f.note || '').trim() });
/** Câu báo khi khoản nằm trước mốc đếm nên không đổi số dư, '' nếu không có gì cần báo. */
export function countNote(t) {
  const [id, c] = [t.src, t.dst].filter(Boolean).map(id => [id, lastCount(id)]).find(([, c]) => c && c.date >= t.date) || [];
  if (!c) return '';
  return counts().filter(x => Number.isFinite(x.items[id])).every(x => x.date >= t.date)
    ? `Khoản này không đổi số dư ${srcName(id)}, vì mốc đầu ${dmy(c.date)} đã gồm nó.` : `Số dư ${srcName(id)} giữ theo số đếm ${dmy(c.date)}, khoản này chỉ tính vào đối soát.`;
}
/** Những lần trả và khoản định kỳ đang gắn vào khoản gốc o. */
const linkedTo = o => [['txns', txns()], ['recurring', all('recurring')]].flatMap(([s, l]) => l.filter(x => x.loan === o.id && L.linkOk(x, o)).map(x => [s, x]));
/** Khoản gốc đổi loại hoặc đổi người thì các lần trả đã gắn phải theo. Trả về các thao tác, hoặc null nếu người dùng không đồng ý. */
function relink(old, t) {
  if (!old || (t.type === old.type && L.personKey(t) === L.personKey(old))) return [];
  const l = linkedTo(old);
  if (!l.length) return [];
  if (t.type === old.type) return confirm(`Có ${l.length} lần trả hoặc khoản định kỳ đang gắn với khoản này. Đổi tên ở những chỗ đó thành ${t.person} luôn?`) ? l.map(([s, x]) => [s, 'put', { ...x, person: t.person }]) : null;
  return confirm(`Có ${l.length} lần trả hoặc khoản định kỳ đang gắn với khoản này. Đổi loại thì chúng sẽ thành chưa gắn khoản nào. Tiếp tục?`) ? l.map(([s, x]) => [s, 'put', { ...x, loan: undefined }]) : null;
}
/** rule: đang ghi một kỳ của khoản định kỳ này, lưu thì chuyển luôn sang kỳ sau. */
export function txForm(pre = {}, rule) {
  const old = pre.id && S.txns.get(pre.id);
  if (!srcs().length && !old) return toast('Thêm nguồn tiền trước khi ghi khoản mới', 'Thêm', () => ACT.source({}));
  const last = meta('lastSrc'), use = dailySrcs(), def = use.some(s => s.id === last) ? last : use.length === 1 ? use[0].id : '';
  const f = { type: 'out', date: today(), src: def, dst: '', cat: '', note: '', person: '', excl: false, amount: null, ...pre };
  if (old) f.src = old.src || '?';
  const was = JSON.stringify(f);
  const s = sheet({
    title: rule ? 'Ghi khoản định kỳ' : old ? 'Sửa khoản' : 'Ghi khoản mới', f, change: txChange,
    view: f => `<div class="stack">${rule ? `<p class="sub">Chỉ đổi cho kỳ ${dmy(L.recurDate(rule))}. Khoản định kỳ đã đặt vẫn giữ nguyên.</p>` : ''}${txFields(f)}${field('Ngày', `<input type="date" data-f="date" value="${esc(f.date)}">`)}${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}" autocomplete="off">`)}${withField(f)}
      ${f.type === 'in' || f.type === 'out' ? `<label class="check"><input type="checkbox" data-f="excl" ${f.excl ? 'checked' : ''}>Không tính vào báo cáo và ngân sách</label>` : ''}
      ${old ? '<button class="btn alt" data-act="dup">Nhân bản khoản này</button><button class="btn bad" data-act="del">Xoá khoản này</button>' : ''}</div>`,
    acts: {
      // Chưa sửa gì thì đóng form cũ; đang sửa dở thì để form cũ nằm dưới cho khỏi mất.
      dup: (_, me) => { const { id, t, imp, key, ...x } = me.f; if (JSON.stringify(me.f) === was) me.close(); txForm({ ...x, date: today() }); },
      del: async (_, me) => {
        const l = linkedTo(old);
        if (!await save([['txns', 'del', old.id], ...l.map(([s, x]) => [s, 'put', { ...x, loan: undefined }])])) return;
        me.close();
        toast(l.length ? `Đã xoá khoản. ${l.length} chỗ gắn với nó thành chưa gắn khoản nào.` : 'Đã xoá khoản', 'Hoàn tác', () => save([['txns', 'put', old], ...l.map(([s, x]) => [s, S[s].get(x.id)]).filter(([, x]) => x).map(([s, x]) => [s, 'put', { ...x, loan: old.id }])]));
      },
    },
    save: async f => {
      const err = txCheck(f) || (f.date ? '' : 'Chọn ngày');
      if (err) return err;
      const t = { ...(old || { id: uid(), t: Date.now() }), ...clean(f), date: f.date, excl: (f.type === 'in' || f.type === 'out') && !!f.excl };
      const r = rule && S.recurring.get(rule.id);
      if (rule && r?.done !== rule.done) return 'Kỳ này đã được xử lý rồi';
      const more = relink(old, t);
      if (!more) return false;
      if (!await save([['txns', 'put', t], ...more, ...(r ? [['recurring', 'put', { ...r, done: r.done + 1 }]] : t.src && !old ? [setMeta('lastSrc', t.src)] : [])])) return false;
      const note = countNote(t);
      setTimeout(() => r ? toast(`Đã ghi ngày ${dmy(t.date)}. ${note}`.trim(), 'Hoàn tác', () => save([['txns', 'del', t.id], ['recurring', 'put', r]])) : toast(note ? `Đã lưu. ${note}` : 'Đã lưu'));
    },
  });
  if (!old && !pre.amount) $('.big', s.el)?.focus();
}
Object.assign(ACT, {
  calc: calcKey,
  add: d => txForm({ ...(d.type && { type: d.type }), ...(U.tab === 'book' && U.calDay && !U.find && !sheets.length && { date: U.calDay }) }), tx: d => txForm(S.txns.get(d.id)),
});
