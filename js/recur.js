import * as L from './logic.js';
import { S, all, uid } from './db.js';
import { $, esc, dmy, day, today, tint, dirOf, DEBT, UNIT, txns, srcs, srcName, label, toast, save, sheet, field, opts, seg, empty, badge, ACT, at, dayPick } from './core.js';
import { catIcon } from './icons.js';
import { mustAsk } from './counted.js';
import { txFields, txChange, txCheck, txForm, withField, countNote, clean } from './tx.js';

const soon = (a, b) => L.recurDate(a) < L.recurDate(b) ? -1 : 1;
export const dueRules = () => all('recurring').filter(r => !r.paused && !L.recurEnded(r) && L.recurDate(r) <= today()).sort(soon);
const endText = r => r.times && r.done >= r.times ? `đủ ${r.times} kỳ` : r.times ? `còn ${Math.max(0, r.times - r.done)} kỳ` : r.until ? `đến ${dmy(r.until)}` : '';
// Xử lý xong thì kỳ sau hiện đúng chỗ cũ, nên bỏ qua cú chạm liền sau đó để không ghi nhầm hai kỳ.
let quiet = 0;
const once = fn => async d => { if (Date.now() < quiet) return; quiet = Infinity; try { await fn(S.recurring.get(d.id)); } finally { quiet = Date.now() + 500; } };
const change = r => txForm({ type: r.type, amount: r.amount, src: r.src || '?', dst: r.dst || '', cat: r.cat || '', person: r.person || '', note: r.note || '', loan: r.loan, date: L.recurDate(r) }, r);
export const recurView = () => sheet({
  title: 'Định kỳ', live: true,
  view: () => {
    const now = today(), due = dueRules(), ended = all('recurring').filter(r => L.recurEnded(r)).sort(soon), rest = all('recurring').filter(r => !due.includes(r) && !ended.includes(r)).sort(soon);
    const pic = r => badge(r.type === 'xfer' ? 'xfer' : DEBT[r.type] ? 'debts' : catIcon(S.cats.get(r.cat))), join = l => l.filter(Boolean).map(esc).join(' · ');
    const from = (r, end) => [r.type === 'xfer' ? `${srcName(r.src)} → ${srcName(r.dst)}` : srcName(r.src), end, r.person && (r.type === 'in' || r.type === 'out') && 'với ' + r.person, r.note];
    const plan = r => [`mỗi ${r.every > 1 ? r.every + ' ' : ''}${UNIT[r.unit]}`, endText(r)];
    const row = (r, when) => `<button class="row" data-act="rule" data-id="${esc(r.id)}">${pic(r)}<span class="grow"><b>${esc(label(r))}</b><span class="sub">${join([when, ...plan(r)])}</span><span class="sub line">${join(from(r))}</span></span><span class="chev">${tint(r.amount, dirOf(r))}</span></button>`;
    const card = r => {
      const id = `data-id="${esc(r.id)}"`, n = L.recurOverdue(r, now);
      return `<div class="card tight"><button class="row duer" data-act="rule" ${id} aria-label="Sửa ${esc(label(r))}">${pic(r)}<span class="grow"><b class="go">${esc(label(r))}</b><span class="sub">Kỳ ${dmy(L.recurDate(r)).slice(0, L.recurDate(r).slice(0, 4) === now.slice(0, 4) ? 5 : 10)}${n > 1 ? `, còn ${n > 99 ? 'hơn 98' : n - 1} kỳ tới hạn nữa` : ''}</span><span class="sub line">${join(from(r, endText(r)))}</span></span>${tint(r.amount, dirOf(r))}</button><div class="three"><button class="btn" data-act="post" ${id}>Ghi</button><button class="btn alt" data-act="edit" ${id}>Thay đổi</button><button class="btn alt" data-act="skip" ${id}>Bỏ qua</button></div></div>`;
    };
    const part = (name, html) => html ? `<section class="tight"><h2>${name}</h2>${html}</section>` : '', list = (l, f) => l.length ? `<div class="card list">${l.map(f).join('')}</div>` : '';
    return `<div class="stack">${due.length + rest.length + ended.length ? '' : empty('Tiền nhà, tiền mạng, trả góp. Tới hạn thì app hỏi lại trước khi ghi.')}${part('Tới hạn', due.map(card).join(''))}
      ${part('Sắp tới', list(rest, r => row(r, r.paused ? 'Tạm dừng' : day(L.recurDate(r)))))}<button class="btn ${due.length ? 'alt' : ''}" data-act="rule">Thêm khoản định kỳ</button>
      ${part('Đã kết thúc', list(ended, r => row(r, r.done ? 'Kỳ cuối ' + day(L.recurDate(r, r.done - 1)) : '')))}</div>`;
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
  if (!srcs().length) return toast('Thêm nguồn tiền trước đã', 'Thêm', () => ACT.source({}));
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
  /** Một dòng xem trước: ba kỳ đầu, và kỳ cuối nếu có ngày dừng. */
  const ahead = f => {
    const g = (f.end === 'until' && !f.until) || (f.end === 'times' && !String(f.left)) ? { ...f, end: 'never' } : f, err = bad(g); // chưa điền ngày dừng thì cứ xem như chưa có
    if (err) return err.msg;
    const r = plan(g), l = L.recurNext(r, r.times || r.until ? 1000 : 4), far = l.length > 2 && l[2] > L.addDays(l[0], 300), say = d => far ? dmy(d) : dmy(d).slice(0, 5);
    return !l.length ? 'Không còn kỳ nào.' : `Các kỳ tới: ${l.slice(0, 3).map(say).join(', ')}${l.length <= 3 ? ', rồi kết thúc.' : r.times || r.until ? `, … tới ${dmy(l.at(-1))}${l.length > 999 ? ' và sau đó' : ''}.` : ' và tiếp tục.'}`;
  };
  const start = { end: old?.times ? 'times' : old?.until ? 'until' : 'never', until: old?.until || '', left: old?.times ? Math.max(0, old.times - old.done) : '', next: old ? L.recurDate(old) : today(), rep: !old || (old.every === 1 && old.unit !== 'day') ? old?.unit || 'month' : 'other' };
  sheet({
    title: old ? 'Sửa khoản định kỳ' : 'Thêm khoản định kỳ', foot: true,
    change: (f, k, me, e) => { txChange(f, k, me, e); if (k === 'rep' && f.rep !== 'other') { f.every = 1; f.unit = f.rep; } if (['every', 'unit', 'next', 'until', 'left'].includes(k)) $('[data-ahead]', me.el).textContent = ahead(f); },
    f: { type: 'out', amount: null, src: '', dst: '', cat: '', person: '', note: '', every: 1, unit: 'month', paused: false, ...old, id: undefined, ...(old && !old.src ? { src: '?' } : {}), ...start, was: start },
    view: f => {
      const next = dayPick('next', f.next, { name: old ? 'Kỳ tới' : 'Kỳ đầu tiên' }), pays = f.type === 'collect' || f.type === 'repay', who = withField(f);
      // Thu nợ, trả nợ mà đưa ngày vào txFields thì hiện cả số đang nợ, chỉ hợp với khoản ghi một lần.
      return `<div class="stack">${txFields(f, pays ? '' : next)}${pays ? next : ''}
      <div class="f"><span>Lặp lại mỗi</span>${seg('rep', f.rep, [['week', 'Tuần'], ['month', 'Tháng'], ['year', 'Năm'], ['other', 'Khác']])}${f.rep === 'other' ? `<div class="two pair2">${field('Cứ mỗi', `<input data-f="every" type="number" inputmode="numeric" min="1" max="99" value="${esc(f.every)}">`)}${field('Đơn vị', `<select data-f="unit">${opts(Object.entries(UNIT), f.unit)}</select>`)}</div>` : ''}<p class="sub" data-ahead aria-live="polite">${ahead(f)}</p></div>
      ${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}" autocomplete="off">`)}
      <details id="ruleEnd" ${f.end !== 'never' || (who && f.person?.trim()) ? 'open' : ''}><summary>${who ? 'Ngày kết thúc, với ai' : 'Ngày kết thúc'}</summary><div class="stack"><div class="f"><span>Kết thúc</span>${seg('end', f.end, [['never', 'Không'], ['until', 'Đến ngày'], ['times', 'Sau số kỳ']])}</div>
      ${f.end === 'until' ? field('Ngày kết thúc', `<input type="date" data-f="until" value="${esc(f.until)}">`) : f.end === 'times' ? field(`Số kỳ, tính từ ${old ? 'kỳ tới' : 'kỳ đầu tiên'}`, `<input data-f="left" type="number" inputmode="numeric" min="1" max="999" value="${esc(f.left)}">`) + '<p class="sub">Kỳ bấm Bỏ qua cũng tính là một kỳ.</p>' : ''}${who}</div></details>
      ${old ? `<label class="check"><input type="checkbox" data-f="paused" ${f.paused ? 'checked' : ''}>Tạm dừng</label><button class="btn bad" data-act="del">Xoá khoản định kỳ</button>` : ''}</div>`;
    },
    acts: { del: async (_, me) => { if (await save([['recurring', 'del', id]])) { me.close(); toast('Đã xoá khoản định kỳ', 'Hoàn tác', () => save([['recurring', 'put', old]])); } } },
    save: f => txCheck(f) || bad(f) || save([['recurring', 'put', { id: id || uid(), ...clean(f), ...plan(f), paused: !!f.paused }]]),
  });
}
Object.assign(ACT, {
  recurring: recurView, rule: d => ruleForm(d.id),
});
