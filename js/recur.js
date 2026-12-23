import * as L from './logic.js';
import { S, all, uid } from './db.js';
import { $, esc, dmy, day, today, tint, dirOf, UNIT, txns, srcs, srcName, label, toast, save, sheet, field, opts, seg, empty, ACT, at } from './core.js';
import { mustAsk } from './counted.js';
import { txFields, txChange, txCheck, txForm, withField, countNote, clean } from './tx.js';

const soon = (a, b) => L.recurDate(a) < L.recurDate(b) ? -1 : 1;
export const dueRules = () => all('recurring').filter(r => !r.paused && !L.recurEnded(r) && L.recurDate(r) <= today()).sort(soon);
const endText = r => r.times ? `còn ${Math.max(0, r.times - r.done)} kỳ` : r.until ? `đến ${dmy(r.until)}` : '';
// Xử lý xong thì kỳ sau hiện đúng chỗ cũ, nên bỏ qua cú chạm liền sau đó để không ghi nhầm hai kỳ.
let quiet = 0;
const once = fn => async d => { if (Date.now() < quiet) return; quiet = Infinity; try { await fn(S.recurring.get(d.id)); } finally { quiet = Date.now() + 500; } };
const change = r => txForm({ type: r.type, amount: r.amount, src: r.src || '?', dst: r.dst || '', cat: r.cat || '', person: r.person || '', note: r.note || '', loan: r.loan, date: L.recurDate(r) }, r);
export const recurView = () => sheet({
  title: 'Khoản định kỳ', live: true,
  view: () => {
    const now = today(), due = dueRules(), ended = all('recurring').filter(r => L.recurEnded(r)).sort(soon), rest = all('recurring').filter(r => !due.includes(r) && !ended.includes(r)).sort(soon);
    const info = r => `<b>${esc(label(r))}</b><span class="sub">${tint(r.amount, dirOf(r))} · ${esc(srcName(r.src))} · mỗi ${r.every > 1 ? r.every + ' ' : ''}${UNIT[r.unit]}${endText(r) ? ' · ' + endText(r) : ''}${r.person && (r.type === 'in' || r.type === 'out') ? ' · với ' + esc(r.person) : ''}${r.note ? ' · ' + esc(r.note) : ''}</span>`;
    const row = (r, side) => `<button class="row" data-act="rule" data-id="${esc(r.id)}"><span class="grow">${info(r)}</span><span class="sub">${side}</span></button>`;
    return `<div class="stack">${due.length + rest.length + ended.length ? '' : empty('Tiền nhà, tiền mạng, trả góp. Tới hạn thì app hỏi lại trước khi ghi.')}${due.map(r => { const id = `data-id="${esc(r.id)}"`, n = L.recurOverdue(r, now); return `<div class="card tight"><div class="head due"><div class="grow">${info(r)}</div><button class="link" data-act="rule" ${id}>Sửa</button></div><p><b>Kỳ ${dmy(L.recurDate(r))}</b>${n > 1 ? `<span class="sub"> · sau kỳ này còn ${n > 99 ? 'hơn 98' : n - 1} kỳ tới hạn</span>` : ''}</p><div class="three"><button class="btn" data-act="post" ${id}>Ghi</button><button class="btn alt" data-act="edit" ${id}>Thay đổi</button><button class="btn alt" data-act="skip" ${id}>Bỏ qua</button></div></div>`; }).join('')}
      ${rest.length ? `<div class="card list">${rest.map(r => row(r, r.paused ? 'Tạm dừng' : day(L.recurDate(r)))).join('')}</div>` : ''}<button class="btn ${due.length ? 'alt' : ''}" data-act="rule">Thêm khoản định kỳ</button>
      ${ended.length ? `<section class="tight"><h2>Đã kết thúc</h2><div class="card list">${ended.map(r => row(r, r.done ? day(L.recurDate(r, r.done - 1)) : '')).join('')}</div></section>` : ''}</div>`;
  },
  acts: {
    post: once(async r => { const date = L.recurDate(r), t = { ...clean(r), src: r.src, id: uid(), t: Date.now(), date, excl: false }; if (mustAsk(t) || L.overOwed(txns(), t)) return change(r); // kỳ rơi đúng ngày đã đếm, hoặc quá số còn nợ: mở form để xem lại
      if (await save([['txns', 'put', t], ['recurring', 'put', { ...r, done: r.done + 1 }]])) toast(`Đã ghi ngày ${dmy(date)}. ${countNote(t)}`.trim(), 'Hoàn tác', () => save([['txns', 'del', t.id], ['recurring', 'put', r]])); }),
    edit: d => { if (Date.now() >= quiet) change(S.recurring.get(d.id)); },
    skip: once(async r => { if (await save([['recurring', 'put', { ...r, done: r.done + 1 }]])) toast(`Đã bỏ qua kỳ ${dmy(L.recurDate(r))}`, 'Hoàn tác', () => save([['recurring', 'put', r]])); }),
  },
});
export function ruleForm(id) {
  const old = S.recurring.get(id);
  if (!srcs().length) return toast('Thêm nguồn tiền trước');
  /** Phần lịch của khoản định kỳ theo form. Giữ ngày gốc (ví dụ 31) khi không đổi lịch. */
  const plan = f => {
    const every = Math.floor(+f.every), same = old && f.next === L.recurDate(old) && every === old.every && f.unit === old.unit, done = same ? old.done : 0;
    return { every, unit: f.unit, start: same ? old.start : f.next, done, until: f.end === 'until' && f.until || undefined, times: f.end === 'times' ? done + Math.floor(+f.left) : undefined };
  };
  const bad = f => {
    const every = Math.floor(+f.every), left = Math.floor(+f.left);
    if (!f.next) return at('next', 'Chọn ngày kỳ tới');
    if (!(every >= 1 && every <= 99)) return at('every', 'Số lần lặp phải từ 1 đến 99');
    if (old && L.recurEnded(old) && every === old.every && f.unit === old.unit && f.end === f.was.end && f.until === f.was.until && String(f.left) === String(f.was.left) && f.next === f.was.next) return; // sửa ghi chú của khoản đã kết thúc
    if (f.end === 'until' && !f.until) return at('until', 'Chọn ngày kết thúc');
    if (f.end === 'until' && f.until < f.next) return at(['until', 'next'], 'Ngày kết thúc phải từ ngày kỳ tới trở đi');
    if (f.end === 'times' && !(left >= 1 && left <= 999)) return at('left', 'Số kỳ phải từ 1 đến 999');
  };
  const ahead = f => {
    const err = bad(f);
    if (err) return `<p class="sub">${err.msg}</p>`;
    const l = L.recurNext(plan(f), 7);
    return l.length ? `<ol>${l.slice(0, 6).map(d => `<li class="n">${dmy(d)}</li>`).join('')}</ol>${l.length > 6 ? '<p class="sub">và các kỳ sau đó</p>' : '<p class="sub">Hết các kỳ này thì kết thúc.</p>'}` : '<p class="sub">Không còn kỳ nào.</p>';
  };
  const start = { end: old?.times ? 'times' : old?.until ? 'until' : 'never', until: old?.until || '', left: old?.times ? Math.max(0, old.times - old.done) : '', next: old ? L.recurDate(old) : today() };
  sheet({
    title: old ? 'Sửa khoản định kỳ' : 'Thêm khoản định kỳ',
    change: (f, k, me, e) => { txChange(f, k, me, e); if (['every', 'unit', 'next', 'until', 'left'].includes(k)) $('[data-ahead]', me.el).innerHTML = ahead(f); },
    f: { type: 'out', amount: null, src: '', dst: '', cat: '', person: '', note: '', every: 1, unit: 'month', paused: false, ...old, id: undefined, ...(old && !old.src ? { src: '?' } : {}), ...start, was: start },
    view: f => `<div class="stack">${txFields(f)}<div class="two">${field('Lặp lại mỗi', `<input data-f="every" type="number" inputmode="numeric" min="1" max="99" value="${esc(f.every)}">`)}${field('Đơn vị', `<select data-f="unit">${opts(Object.entries(UNIT), f.unit)}</select>`)}</div>${field('Kỳ tới', `<input type="date" data-f="next" value="${esc(f.next)}">`)}
      <div class="f"><span>Kết thúc</span>${seg('end', f.end, [['never', 'Không'], ['until', 'Đến ngày'], ['times', 'Sau số kỳ']])}</div>
      ${f.end === 'until' ? field('Ngày kết thúc', `<input type="date" data-f="until" value="${esc(f.until)}">`) : f.end === 'times' ? field('Số kỳ, tính từ kỳ tới', `<input data-f="left" type="number" inputmode="numeric" min="1" max="999" value="${esc(f.left)}">`) + '<p class="sub">Kỳ bấm Bỏ qua cũng tính là một kỳ.</p>' : ''}
      <div class="f"><span>Các kỳ sắp tới</span><div class="card ahead" data-ahead>${ahead(f)}</div></div>
      ${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}">`)}${withField(f)}${old ? `<label class="check"><input type="checkbox" data-f="paused" ${f.paused ? 'checked' : ''}>Tạm dừng</label><button class="btn bad" data-act="del">Xoá khoản định kỳ</button>` : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['recurring', 'del', id]])) { me.close(); toast('Đã xoá khoản định kỳ', 'Hoàn tác', () => save([['recurring', 'put', old]])); } } },
    save: f => txCheck(f) || bad(f) || save([['recurring', 'put', { id: id || uid(), ...clean(f), ...plan(f), paused: !!f.paused }]]),
  });
}
Object.assign(ACT, {
  recurring: recurView, rule: d => ruleForm(d.id),
});
