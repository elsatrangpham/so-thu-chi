import * as L from './logic.js';
import { S, all, uid, meta, setMeta } from './db.js';
import { $, esc, money, dmy, today, dirOf, DEBT, U, sheets, txns, counts, srcs, dailySrcs, srcName, catName, cats, label, lastCount, toast, save, invert, sheet, moneyIn, field, opts, seg, srcSelect, dayPick, day, ico, ACT, at, ask } from './core.js';
import { hide } from './keypad.js';
import { catIcon } from './icons.js';
import { inBook, showInBook } from './book.js';
import { countBox, giveBack, said, onDay } from './counted.js';

export async function newCat(kind, set) {
  const name = prompt(kind === 'in' ? 'Tên nhóm thu mới' : 'Tên nhóm chi mới')?.trim();
  if (!name) return;
  const old = cats(kind).find(c => c.name.toLowerCase() === name.toLowerCase());
  const c = old || { id: uid(), name, kind };
  if (old || await save([['cats', 'put', c]])) set(c.id);
}
/** Giá trị gặp nhiều nhất trong 90 ngày gần đây, nhiều trước. */
function most(get) {
  const use = new Map(), lim = L.addDays(today(), -90);
  for (const t of txns()) { const k = t.date >= lim && get(t); if (k) use.set(k, (use.get(k) || 0) + 1); }
  return [...use].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
export function catPicker(f, kind) {
  const top = most(t => t.type === kind && t.cat).filter(id => S.cats.has(id)).slice(0, 6);
  if (!top.length) return `<div class="f"><span>Nhóm</span><button type="button" class="pickico" data-act="catAll" data-k="cat"><i class="badge">${ico(f.cat ? catIcon(S.cats.get(f.cat)) : 'dots')}</i><span class="grow">${esc(f.cat ? catName(f.cat) : 'Chọn nhóm')}</span><span class="chev"></span></button></div>`;
  const other = f.cat && !top.includes(f.cat) ? catName(f.cat) : '';
  return `<div class="f"><div class="chips" role="group" aria-label="Nhóm">${top.map(id => `<button type="button" data-act="set" data-k="cat" data-v="${esc(id)}" aria-pressed="${f.cat === id}">${esc(catName(id))}</button>`).join('')}<button type="button" class="other" data-act="catAll" data-k="cat" aria-pressed="${!!other}"><span>${esc(other || 'Nhóm khác')}</span></button></div></div>`;
}
/** Lưới mọi nhóm của loại đang ghi, chạm là chọn và về lại form. */
function catGrid(form) {
  const f = form.f, typing = form.el.classList.contains('kp') && f.amount == null;
  const pick = (id, me) => { f.cat = id; form.ok('cat'); me.close(); form.draw(); if (typing) $('[data-f=amount]', form.el)?.focus(); };
  sheet({
    title: 'Chọn nhóm', view: () => `<div class="icons">${cats(f.type).map(c => `<button data-act="pick" data-id="${esc(c.id)}" aria-pressed="${f.cat === c.id}"><i>${ico(catIcon(c))}</i>${esc(c.name)}</button>`).join('')}<button data-act="fresh"><i>${ico('plus')}</i>Tạo nhóm mới</button></div>`,
    acts: { pick: (d, me) => pick(d.id, me), fresh: (_, me) => newCat(f.type, id => pick(id, me)) },
  });
}
export const major = t => DEBT[t] ? 'debt' : t;
const personIn = (f, name = 'Với ai', hint = '') => `<input data-f="person" aria-label="${name}" ${hint ? `placeholder="${hint}"` : ''} list="people" autocomplete="off" value="${esc(f.person)}"><datalist id="people">${L.people(txns()).map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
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
/** Vì sao từng khoản cộng lại nhiều hơn số còn nợ: có lần trả chưa rõ cho khoản nào. */
function looseWhy(f) {
  const { loans, looseSum } = L.loansOf(txns().filter(t => t.id !== f.id && L.personKey(t) === L.personKey(f)), f.type === 'collect' ? 'lend' : 'borrow'), who = esc(f.person.trim());
  return looseSum && loans.some(x => x.left > 0) ? `<p class="sub">${f.type === 'collect' ? `${who} đã trả` : `Bạn đã trả ${who}`} ${money(looseSum)} chưa rõ cho khoản nào. Số này đã trừ vào tổng nợ, chưa trừ vào từng khoản.</p>` : '';
}
const loanField = f => { const l = loanOpts(f); return l.length ? field(f.type === 'collect' ? 'Thu cho khoản đã cho vay' : 'Trả cho khoản đã vay', `<select data-f="loan">${opts([['', 'Chưa rõ trả cho khoản nào'], ...l], f.loan || '')}</select>`) + looseWhy(f) : ''; };
const WHO = { lend: 'Cho ai vay', borrow: 'Vay của ai', collect: 'Ai trả', repay: 'Trả cho ai' };
const pays = f => f.type === 'collect' || f.type === 'repay';
const owes = (type, name, left) => type === 'collect' ? `${name} còn nợ ${money(left)}` : `Bạn còn nợ ${name} ${money(left)}`;
const NONE = { collect: 'Người này không còn nợ khoản nào', repay: 'Bạn không còn nợ người này' };
/** Lỗi khi thu hoặc trả nhiều hơn số còn nợ, undefined nếu không vượt. */
function owedErr(f) {
  const o = L.overOwed(txns(), f, S.txns.get(f.id));
  return !o ? undefined : !o.left ? at('person', NONE[f.type]) : at('amount', f.type === 'collect' ? `${o.name} chỉ còn nợ ${money(o.left)}` : `Bạn chỉ còn nợ ${o.name} ${money(o.left)}`);
}
/** Câu lỗi hiện ngay dưới ô số tiền khi đang gõ. */
const overLine = f => { const e = owedErr(f); return e?.k[0] === 'amount' ? e.msg : ''; };
/** Câu cho biết người đang nhập còn nợ bao nhiêu, chỉ ở Thu nợ và Trả nợ. typing: đang gõ dở tên thì chưa báo lỗi. */
function owedLine(f, typing) {
  if (!pays(f) || !f.person?.trim()) return '';
  const p = L.owedBy(txns(), f.type, f.id).find(p => L.personKey({ person: p.name }) === L.personKey(f));
  return p ? owes(f.type, esc(p.name), p.left) : !typing && owedErr(f) ? `<span class="err">${NONE[f.type]}</span>` : NONE[f.type];
}
/** Nút tên những người đang nợ, bấm là điền luôn tên và số tiền. */
const owedChips = f => { const l = pays(f) ? L.owedBy(txns(), f.type, f.id).slice(0, 6) : []; return l.length ? `<div class="chips">${l.map(p => `<button type="button" data-act="who" data-name="${esc(p.name)}" aria-pressed="${L.personKey({ person: p.name }) === L.personKey(f)}">${esc(p.name)} <span class="n">${money(p.left)}</span></button>`).join('')}</div>` : ''; };
/** date: ô ngày của form ghi khoản. Khoản định kỳ không có. */
export function txFields(f, date = '') {
  const m = major(f.type), dir = dirOf({ ...f, amount: 1 }), pair = (a, b) => b ? `<div class="two">${a}${b}</div>` : a;
  const src = field('Nguồn tiền', srcSelect('src', f.src));
  const chips = date ? owedChips(f) : '', who = m === 'debt' ? `<div class="f"><span>${WHO[f.type]}</span>${chips}${personIn(f, WHO[f.type], chips && 'Hoặc gõ tên khác')}<div class="sub" data-owed>${owedLine(f)}</div></div>` : '';
  // Thu nợ, trả nợ: chọn người trước, vì bấm tên là có luôn số tiền.
  return `${seg('type', m, [['out', 'Chi'], ['in', 'Thu'], ['xfer', 'Chuyển'], ['debt', 'Vay nợ']], 'Loại khoản')}
  ${m === 'debt' ? seg('type', f.type, Object.entries(DEBT), 'Loại vay nợ') : ''}
  ${pays(f) ? who : ''}
  <div class="card top amount ${dir > 0 ? 'plus' : dir < 0 ? 'minus' : ''}">${moneyIn('amount', f.amount, { big: true })}${date && pays(f) ? `<p class="err over" data-over aria-live="polite">${esc(overLine(f))}</p>` : ''}</div>
  ${m === 'in' || m === 'out' ? catPicker(f, m) : ''}
  ${m === 'xfer' ? pair(field('Từ nguồn', srcSelect('src', f.src, false)), field('Đến nguồn', srcSelect('dst', f.dst, false))) + date : ''}
  ${m === 'debt' ? `${pays(f) ? '' : who}<div data-loan>${loanField(f)}</div>` : ''}
  ${m === 'xfer' ? '' : pair(src, date)}`;
}
export function txChange(f, k, me, e) {
  if (k === 'type') {
    if (f.type === 'debt') f.type = 'lend';
    if (pays(f)) hide(); // bàn phím sẽ che tên người cần bấm
    // Nhớ nhóm đã chọn của từng loại, bấm nhầm rồi quay lại thì còn nguyên.
    const kind = S.cats.get(f.cat)?.kind, mem = me.catOf ||= {};
    if (kind) mem[kind] = f.cat;
    if (kind !== f.type) f.cat = mem[f.type] || '';
    if (f.type === 'xfer' && f.src === '?') f.src = '';
  }
  if (k === 'person') { const x = $('[data-loan]', me.el); if (x) x.innerHTML = loanField(f); }
  if (k === 'person' || k === 'amount') { const x = $('[data-owed]', me.el), o = $('[data-over]', me.el); if (x) x.innerHTML = owedLine(f, k === 'person' && e.type === 'input'); if (o) o.textContent = overLine(f); }
}
export function txCheck(f) {
  if (!(f.amount > 0)) return at('amount', 'Nhập số tiền');
  if ((f.type === 'in' || f.type === 'out') && !f.cat) return at('cat', 'Chọn nhóm');
  if (DEBT[f.type] && !f.person?.trim()) return at('person', 'Nhập tên người vay hoặc cho vay');
  if (!f.src) return at('src', 'Chọn nguồn tiền');
  if (f.type === 'xfer') { if (!f.dst) return at('dst', 'Chọn nguồn đến'); if (f.src === f.dst) return at(['dst', 'src'], 'Hai nguồn phải khác nhau'); }
}
/** Vượt phần còn lại của đúng khoản vay đã chọn: câu hỏi lại, '' nếu không vượt. Khoản cũ không tăng số, không đổi loại, người và khoản vay thì không hỏi nữa. */
function tooMuch(t, old) {
  if (!pays(t) || (old && old.type === t.type && old.amount >= t.amount && old.loan === t.loan && L.personKey(old) === L.personKey(t))) return '';
  const loan = t.loan && L.loansOf(txns().filter(x => x.id !== t.id), t.type === 'collect' ? 'lend' : 'borrow').loans.find(x => x.t.id === t.loan);
  return loan && t.amount > loan.left ? `Khoản vay này chỉ còn ${money(Math.max(0, loan.left))}. Số tiền đang ghi nhiều hơn ${money(t.amount - Math.max(0, loan.left))}. Vẫn lưu?` : '';
}
export const clean = f => ({ type: f.type, amount: f.amount, src: f.src === '?' ? null : f.src, dst: f.type === 'xfer' ? f.dst : undefined, cat: f.type === 'in' || f.type === 'out' ? f.cat : undefined, person: f.type === 'xfer' ? undefined : f.person?.trim() || undefined, loan: L.linkOk(f, S.txns.get(f.loan)) ? f.loan : undefined, note: (f.note || '').trim() });
/** Câu báo khi khoản nằm trước mốc đếm nên không đổi số dư, '' nếu không có gì cần báo. */
export function countNote(t) {
  const fixed = id => t.counted?.find(b => b.src === id && b.date === t.date && b.by), ids = [t.src, t.dst].filter(Boolean);
  const [id, c] = ids.map(id => [id, lastCount(id)]).find(([id, c]) => c && c.date >= t.date && !(c.date === t.date && fixed(id))) || [];
  const own = ids.filter(fixed);
  if (!c && own.length) return own.map(id => `${said(srcName(id), t.date)} thành ${money(lastCount(id).items[id])}.`).join(' ');
  if (!c) return t.date > today() ? `Ngày ${dmy(t.date)} mới tính vào số dư.` : '';
  return `Số dư ${srcName(id)} không đổi, vì số dư bạn nhập ${onDay(c.date)} đã gồm khoản này.`;
}
/** Câu trên viết gọn cho thông báo sau khi ghi khoản. */
function shortNote(t) {
  if (!countNote(t)) return '';
  const own = [t.src, t.dst].filter(id => id && t.counted?.some(b => b.src === id && b.date === t.date && b.by)), late = id => { const c = id && lastCount(id); return c && c.date >= t.date && !own.includes(id); };
  const name = id => { const n = srcName(id); return n.length > 14 ? n.slice(0, 14).replace(/\s+\S*$/, '') + '…' : n; };
  return own.length > 1 ? 'Số dư bạn nhập của hai nguồn đã đổi theo' : own.length ? `Số dư ${name(own[0])} thành ${money(lastCount(own[0]).items[own[0]])}` : t.date > today() ? 'Đến hôm đó mới tính vào số dư' : `Số dư ${name([t.src, t.dst].find(late))} giữ nguyên`;
}
/** Những lần trả và khoản định kỳ đang gắn vào khoản gốc o. */
const linkedTo = o => [['txns', txns()], ['recurring', all('recurring')]].flatMap(([s, l]) => l.filter(x => x.loan === o.id && L.linkOk(x, o)).map(x => [s, x]));
/** Khoản gốc đổi loại hoặc đổi người thì các lần trả đã gắn phải theo. Trả về các thao tác, hoặc null nếu người dùng không đồng ý. */
function relink(old, t) {
  if (!old || (t.type === old.type && L.personKey(t) === L.personKey(old))) return [];
  const l = linkedTo(old);
  if (!l.length) return [];
  if (t.type === old.type) return confirm(`Có ${l.length} lần trả hoặc khoản định kỳ đang trả cho khoản này. Đổi tên ở những chỗ đó thành ${t.person} luôn?`) ? l.map(([s, x]) => [s, 'put', { ...x, person: t.person }]) : null;
  return confirm(`Có ${l.length} lần trả hoặc khoản định kỳ đang trả cho khoản này. Đổi loại thì chúng sẽ thành chưa rõ trả cho khoản nào. Tiếp tục?`) ? l.map(([s, x]) => [s, 'put', { ...x, loan: undefined }]) : null;
}
/** rule: đang ghi một kỳ của khoản định kỳ này, lưu thì chuyển luôn sang kỳ sau. */
export function txForm(pre = {}, rule) {
  const old = pre.id && S.txns.get(pre.id);
  if (!srcs().length && !old) return toast('Thêm nguồn tiền trước khi ghi khoản mới', 'Thêm', () => ACT.source({}));
  const last = meta('lastSrc'), use = dailySrcs(), def = use.some(s => s.id === last) ? last : use.length === 1 ? use[0].id : most(t => use.some(s => s.id === t.src) && t.src)[0] || '';
  const { has, copy, ...from } = pre, mute = has && { src: pre.src, date: pre.date }; // has: số đếm ngày đó chắc chắn đã gồm khoản này
  let auto = null, own = !!(old || from.src); // nguồn do người dùng chọn hoặc có sẵn thì không tự đổi
  const f = { type: 'out', date: today(), src: pays(from) ? '' : def, dst: '', cat: '', note: '', person: '', excl: false, amount: null, ...from };
  if (old) f.src = old.src || '?';
  const calm = old ? [] : own ? ['type'] : ['type', 'src'];
  const box = countBox(f, old, mute), was = JSON.stringify(f), dated = f => dayPick('date', f.date);
  const s = sheet({
    title: rule ? 'Ghi khoản định kỳ' : old ? 'Sửa khoản' : copy ? 'Bản sao' : 'Ghi khoản mới', f, calm, change: (f, k, me, e) => {
      txChange(f, k, me, e);
      // Đổi loại thì bỏ tên và số do bấm nút tên điền vào. Tự gõ thì giữ.
      if (k === 'type' && auto) { if (f.person === auto.name) f.person = f.loan = ''; if (f.amount === auto.amount) { f.amount = null; me.calc('amount'); } auto = null; }
      if (k === 'src' && !own) { own = true; calm.splice(1); }
      if (k === 'type' && !own) f.src = pays(f) ? '' : def; // thu nợ, trả nợ: để trống cho người dùng chọn
      box.live(me);
    }, foot: true,
    view: f => `<div class="stack">${rule ? `<p class="sub">Chỉ đổi cho kỳ ${dmy(L.recurDate(rule))}. Khoản định kỳ đã đặt vẫn giữ nguyên.</p>` : copy ? '<p class="sub">Đây là khoản mới. Khoản cũ giữ nguyên.</p>' : ''}${txFields(f, dated(f))}${box.html()}${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}" autocomplete="off">`)}
      ${f.type === 'in' || f.type === 'out' ? `<details id="more" ${f.person?.trim() || f.excl ? 'open' : ''}><summary>Thêm chi tiết</summary><div class="stack">${withField(f)}<label class="check"><input type="checkbox" data-f="excl" ${f.excl ? 'checked' : ''}>Không tính vào báo cáo và ngân sách</label></div></details>` : ''}
      ${old ? '<div class="two"><button class="btn bad" data-act="del">Xoá</button><button class="btn alt" data-act="dup">Nhân bản</button></div>' : ''}</div>`,
    acts: {
      who: (d, me) => {
        const l = L.owedBy(txns(), f.type, f.id), p = l.find(p => p.name === d.name);
        // Số đang có là do bấm tên khác điền vào thì đổi theo, còn số tự gõ thì giữ.
        const fill = f.amount == null || l.some(x => x.left === f.amount);
        if (fill) { f.amount = p.left; me.calc('amount'); }
        auto = { name: p.name, amount: fill ? p.left : NaN };
        const open = L.loansOf(p.txns, f.type === 'collect' ? 'lend' : 'borrow').loans.filter(x => x.left > 0);
        f.person = p.name; f.loan = open.length === 1 ? open[0].t.id : ''; me.ok('person', 'amount'); me.draw();
      },
      // Chưa sửa gì thì đóng form cũ; đang sửa dở thì để form cũ nằm dưới cho khỏi mất.
      dup: (_, me) => { const { id, t, imp, key, counted, ...x } = me.f; for (const k in x) if (k.startsWith('c:')) delete x[k]; if (JSON.stringify(me.f) === was) me.close(); txForm({ ...x, date: today(), copy: true }); },
      del: async (_, me) => {
        const l = linkedTo(old), g = giveBack([S.txns.get(old.id) || old]), back = invert(g.ops);
        if (!await save([['txns', 'del', old.id], ...l.map(([s, x]) => [s, 'put', { ...x, loan: undefined }]), ...g.ops])) return;
        me.close();
        toast((l.length ? `Đã xoá khoản. ${l.length} lần trả của nó thành chưa rõ trả cho khoản nào.` : g.note ? 'Đã xoá khoản.' : 'Đã xoá khoản') + g.note, 'Hoàn tác', () => save([['txns', 'put', old], ...back, ...l.map(([s, x]) => [s, S[s].get(x.id)]).filter(([, x]) => x).map(([s, x]) => [s, 'put', { ...x, loan: old.id }])]));
      },
    },
    save: async (f, me) => {
      const err = owedErr(f) || txCheck(f) || (f.date ? '' : at('date', 'Chọn ngày')) || box.check(me);
      if (err) return err;
      const t = { ...(old || { id: uid(), t: Date.now() }), ...clean(f), date: f.date, excl: (f.type === 'in' || f.type === 'out') && !!f.excl };
      const r = rule && S.recurring.get(rule.id);
      if (rule && r?.done !== rule.done) return 'Kỳ này đã được xử lý rồi';
      const q = tooMuch(t, old);
      if (q && !await ask(q, 'Vẫn lưu', 'Sửa lại')) return false;
      const more = relink(old, t);
      if (!more) return false;
      const n = box.apply(t), back = invert(n.ops);
      if (!await save([['txns', 'put', t], ...more, ...n.ops, ...(r ? [['recurring', 'put', { ...r, done: r.done + 1 }]] : t.src && !old ? [setMeta('lastSrc', t.src)] : [])])) return false;
      const note = `${countNote(t)}${n.note}`.trim(), brief = shortNote(t), title = `Đã ghi ${money(t.amount)}${t.date === today() ? '' : `, ${day(t.date).toLowerCase()}`}`;
      // Ghi bù cho ngày khác thì hay ghi liền mấy khoản: Ghi tiếp giữ ngày và nguồn. Chật quá thì nhường chỗ của nút Sửa.
      const again = t.date === today() ? undefined : ['Ghi tiếp', () => txForm({ date: t.date, src: t.src || '?' })], edit = !again || title.length * 8.2 < innerWidth - 170;
      setTimeout(() => r ? toast(`Đã ghi ngày ${dmy(t.date)}. ${note}`.trim(), 'Hoàn tác', () => save([['txns', 'del', t.id], ['recurring', 'put', r], ...back]))
        : old ? toast(n.note ? `Đã lưu thay đổi. ${note}` : ['Đã lưu thay đổi', brief])
          : U.tab === 'book' && !sheets.length && !inBook(t.id) ? toast([title, 'Không nằm trong phần đang xem'], 'Xem', () => showInBook(t.id))
          : toast([title, brief || `${label(t)}, ${srcName(t.src)}${t.dst ? ` → ${srcName(t.dst)}` : ''}`], edit && 'Sửa', () => S.txns.has(t.id) && txForm(S.txns.get(t.id)), again));
    },
  });
  if (!old && !pre.amount && !pays(f)) $('.big', s.el)?.focus();
}
Object.assign(ACT, {
  catAll: (_, me) => catGrid(me),
  add: d => txForm({ ...(d.type && { type: d.type }), ...(U.tab === 'book' && U.calDay && !U.find && !sheets.length && { date: U.calDay }) }), tx: d => txForm(S.txns.get(d.id)),
});
