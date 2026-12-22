import * as L from './logic.js';
import { S, uid, meta, setMeta } from './db.js';
import { $, esc, dmy, today, dirOf, DEBT, U, sheets, txns, counts, srcs, dailySrcs, srcName, catName, cats, label, lastCount, toast, save, sheet, moneyIn, field, opts, seg, srcSelect, ACT } from './core.js';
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
export function txFields(f) {
  const m = major(f.type), dir = dirOf({ ...f, amount: 1 }), names = [...new Set(L.debts(txns()).map(p => p.name))];
  return `${seg('type', m, [['out', 'Chi'], ['in', 'Thu'], ['xfer', 'Chuyển'], ['debt', 'Vay nợ']])}
  ${m === 'debt' ? seg('type', f.type, Object.entries(DEBT)) : ''}
  <div class="card top amount ${dir > 0 ? 'plus' : dir < 0 ? 'minus' : ''}"><p class="sub">Số tiền</p>${moneyIn('amount', f.amount, { big: true })}</div>
  ${m === 'xfer' ? field('Từ nguồn', srcSelect('src', f.src, false)) + field('Đến nguồn', srcSelect('dst', f.dst, false)) : field({ in: 'Nguồn nhận tiền', borrow: 'Nguồn nhận tiền', collect: 'Nguồn nhận tiền' }[f.type] || 'Nguồn bị trừ tiền', srcSelect('src', f.src))}
  ${m === 'in' || m === 'out' ? catPicker(f, m) : ''}
  ${m === 'debt' ? field('Người vay hoặc cho vay', `<input data-f="person" list="people" autocomplete="off" value="${esc(f.person)}">`) + `<datalist id="people">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}`;
}
export function txChange(f, k, me, e) {
  if (k === 'type') { if (f.type === 'debt') f.type = 'lend'; if (f.cat && S.cats.get(f.cat)?.kind !== f.type) f.cat = ''; if (f.type === 'xfer' && f.src === '?') f.src = ''; }
  if (k === 'cat' && f.cat === '+' && e.type === 'change') { f.cat = ''; newCat(f.type, id => { f.cat = id; }).then(() => me.draw()); }
}
export function txCheck(f) {
  if (!(f.amount > 0)) return 'Nhập số tiền';
  if (!f.src) return 'Chọn nguồn tiền';
  if (f.type === 'xfer') { if (!f.dst) return 'Chọn nguồn đến'; if (f.src === f.dst) return 'Hai nguồn phải khác nhau'; }
  if ((f.type === 'in' || f.type === 'out') && !f.cat) return 'Chọn nhóm';
  if (DEBT[f.type] && !f.person?.trim()) return 'Nhập tên người vay hoặc cho vay';
}
export const clean = f => ({ type: f.type, amount: f.amount, src: f.src === '?' ? null : f.src, dst: f.type === 'xfer' ? f.dst : undefined, cat: f.type === 'in' || f.type === 'out' ? f.cat : undefined, person: DEBT[f.type] ? f.person.trim() : undefined, note: (f.note || '').trim() });
export function txForm(pre = {}) {
  const old = pre.id && S.txns.get(pre.id);
  if (!srcs().length && !old) return toast('Thêm nguồn tiền trước khi ghi khoản mới', 'Thêm', () => ACT.source({}));
  const last = meta('lastSrc'), use = dailySrcs(), def = use.some(s => s.id === last) ? last : use.length === 1 ? use[0].id : '';
  const f = { type: 'out', date: today(), src: def, dst: '', cat: '', note: '', person: '', excl: false, amount: null, ...pre };
  if (old) f.src = old.src || '?';
  const s = sheet({
    title: old ? 'Sửa khoản' : 'Ghi khoản mới', f, change: txChange,
    view: f => `<div class="stack">${txFields(f)}${field('Ngày', `<input type="date" data-f="date" value="${esc(f.date)}">`)}${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}" autocomplete="off">`)}
      ${f.type === 'in' || f.type === 'out' ? `<label class="check"><input type="checkbox" data-f="excl" ${f.excl ? 'checked' : ''}>Không tính vào báo cáo và ngân sách</label>` : ''}
      ${old ? '<button class="btn bad" data-act="del">Xoá khoản này</button>' : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['txns', 'del', old.id]])) { me.close(); toast('Đã xoá khoản', 'Hoàn tác', () => save([['txns', 'put', old]])); } } },
    save: async f => {
      const err = txCheck(f) || (f.date ? '' : 'Chọn ngày');
      if (err) return err;
      const t = { ...(old || { id: uid(), t: Date.now() }), ...clean(f), date: f.date, excl: (f.type === 'in' || f.type === 'out') && !!f.excl };
      if (!await save([['txns', 'put', t], ...(t.src && !old ? [setMeta('lastSrc', t.src)] : [])])) return false;
      const hit = [t.src, t.dst].filter(Boolean).map(id => [id, lastCount(id)]).find(([, c]) => c && c.date >= t.date);
      setTimeout(() => {
        if (!hit) return toast('Đã lưu');
        const [id, c] = hit;
        const inFirst = counts().filter(x => Number.isFinite(x.items[id])).every(x => x.date >= t.date);
        toast(inFirst ? `Đã lưu. Khoản này không đổi số dư ${srcName(id)}, vì mốc đầu ${dmy(c.date)} đã gồm nó.` : `Đã lưu. Số dư ${srcName(id)} giữ theo số đếm ${dmy(c.date)}, khoản này chỉ tính vào đối soát.`);
      });
    },
  });
  if (!old && !pre.amount) $('.big', s.el)?.focus();
}
Object.assign(ACT, {
  add: d => txForm({ ...(d.type && { type: d.type }), ...(U.tab === 'book' && U.calDay && !U.find && !sheets.length && { date: U.calDay }) }), tx: d => txForm(S.txns.get(d.id)),
});
