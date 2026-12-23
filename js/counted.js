// Ghi khoản vào đúng ngày đã đếm tiền: hỏi số dư người dùng nhập đã gồm khoản đó chưa. Chưa thì sửa số đếm theo, và nhớ trên khoản (counted) để sau này trả lại.
import * as L from './logic.js';
import * as V from './savings-logic.js';
import { S, uid } from './db.js';
import { $, esc, money, dmy, today, txns, counts, isSaving, srcName, seg, at } from './core.js';
import { leftover } from './savings.js';

/** hôm nay, hoặc ngày 30/11. Khác năm nay thì kèm năm. */
export const onDay = d => d === today() ? 'hôm nay' : 'ngày ' + (d.slice(0, 4) === today().slice(0, 4) ? dmy(d).slice(0, 5) : dmy(d));
/** Cách gọi chung cho số đếm và số dư lúc bắt đầu. name đã esc nếu đưa vào HTML. */
export const said = (name, d) => `Số dư ${name} bạn nhập ${onDay(d)}`;
const key = (date, p) => `c:${date}:${p.id}:${p.dir}`;
/** Các nguồn của khoản đã đếm đúng ngày đó. Tiết kiệm do app tự ghi mốc nên không hỏi. mute: nguồn và ngày đã biết là gồm rồi. */
function parts(f, cs, mute) {
  if (!f.date) return [];
  const dir = f.type === 'xfer' ? -1 : L.effect({ ...f, src: 'x', amount: 1 }, 'x'), l = [{ id: f.src, dir }, ...(f.type === 'xfer' && f.dst !== f.src ? [{ id: f.dst, dir: 1 }] : [])];
  return l.flatMap(p => {
    const c = S.sources.has(p.id) && !isSaving(S.sources.get(p.id)) && !(mute && mute.src === p.id && mute.date === f.date) && cs.find(c => c.date === f.date && Number.isFinite(c.items[p.id]));
    return c ? [{ ...p, c, by: p.dir * (f.amount || 0) }] : [];
  });
}
/** Có phải hỏi trước khi ghi khoản này không. */
export const mustAsk = t => parts(t, counts()).length > 0;
/** Gộp các thay đổi số đếm của nhiều khoản. */
export const edits = () => V.countEdits(counts(), uid);
/** Trả lại số đếm mà các khoản này đã sửa. keep(b, t): phần nào vẫn giữ. */
export function giveBack(list, keep = () => false) {
  const E = edits(), miss = list.flatMap(t => V.takeBack(E, (t.counted || []).filter(b => !keep(b, t))));
  return { ops: E.ops(), note: leftover(miss) };
}
/** Phần hỏi trong một form ghi khoản. old: khoản đang sửa. */
export function countBox(f, old, mute) {
  const after = () => { if (!old?.counted) return counts(); const E = edits(); V.takeBack(E, old.counted); const m = new Map(E.ops().map(([, , c]) => [c.id, c])); return counts().map(c => m.get(c.id) || c); };
  // Khoản cũ chưa từng hỏi là khoản có trước lúc đếm, hoặc đã đếm lại sau khi ghi: số đếm đã gồm nó.
  if (old) for (const p of parts(old, counts())) { const b = old.counted?.find(b => b.src === p.id && b.date === old.date && b.by); f[key(old.date, p)] = b && V.bumpHolds(p.c, b) ? 'no' : 'yes'; }
  const start = old && JSON.stringify(parts(old, counts()).map(p => f[key(old.date, p)]));
  // Khoản mới: chọn sẵn câu vừa trả lời cho cùng nguồn, cùng ngày đếm. Không ghi vào f, để biết người dùng chưa tự chọn.
  const pick = p => f[key(f.date, p)] || (old ? '' : V.lastAnswer(txns(), p.c, p.id, today(), at => L.iso(new Date(at))));
  const init = { ...f }, shown = new Set();
  const html = () => parts(f, after(), mute).map(p => {
    const verb = p.dir < 0 ? 'trừ' : 'cộng', k = key(f.date, p), n = p.c.items[p.id], a = pick(p);
    return `<div class="note plain tight"><p>${said(`<b>${esc(srcName(p.id))}</b>`, f.date)} đã ${verb} khoản này chưa?</p>${seg(esc(k), a, [['yes', `Đã ${verb}`], ['no', `Chưa ${verb}`]], `Số dư ${srcName(p.id)} đã ${verb} khoản này chưa`)}${a ? `<p class="sub">${f[k] ? '' : 'Đã chọn như lần trước. '}${a === 'yes' ? `Số dư bạn nhập vẫn là <span class="n">${money(n)}</span>.` : p.by ? `Số dư bạn nhập sẽ thành <span class="n">${money(n + p.by)}</span>.` : ''}</p>` : ''}</div>`;
  }).join('');
  return {
    html: () => `<div data-cnt class="tight">${html()}</div>`,
    live(me) { const el = $('[data-cnt]', me.el), h = html(); if (el && el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } },
    check(me) {
      const l = parts(f, counts(), mute), p = l.find(p => !pick(p)), verb = p => p.dir < 0 ? 'trừ' : 'cộng';
      if (p) return at(key(f.date, p), `Chọn Đã ${verb(p)} hoặc Chưa ${verb(p)} cho số dư ${srcName(p.id)} bạn nhập`);
      // Câu chọn sẵn đang nằm khuất thì đưa tới cho xem một lần, để không lưu nhầm mà không thấy.
      const top = $('.bar', me.el).getBoundingClientRect().bottom, end = $('.gobar', me.el).getBoundingClientRect().top;
      const hid = l.find(p => { const k = key(f.date, p), r = !f[k] && !shown.has(k) && $(`[data-k="${CSS.escape(k)}"]`, me.el)?.closest('.note').getBoundingClientRect(); return r && (r.top < top - 1 || r.bottom > end + 1); });
      if (hid) { shown.add(key(f.date, hid)); return at(key(f.date, hid), 'Xem lại câu đã chọn sẵn này rồi bấm Lưu'); }
    },
    /** Gắn câu trả lời vào khoản t. Trả các thao tác trên mốc đếm và câu báo nếu có chỗ đã đếm lại. */
    apply(t) {
      const l = parts(t, counts(), mute).map(p => ({ ...p, a: pick(p) })), same = old && ['type', 'amount', 'date'].every(k => t[k] === old[k]) && (t.src || null) === (old.src || null) && (t.dst || null) === (old.dst || null) && JSON.stringify(l.map(p => p.a)) === start;
      if (same) return { ops: [], note: '' };
      const E = edits(), miss = V.takeBack(E, old?.counted);
      // at: lúc trả lời. Sửa khoản cũ mà không đổi câu trả lời thì giữ lúc cũ, vì đó không phải câu vừa trả lời.
      const time = p => init[key(t.date, p)] === p.a ? old.counted?.find(b => b.src === p.id && b.date === t.date)?.at : Date.now();
      const got = l.map(p => ({ ...(p.a === 'no' ? E.bump(t.date, p.id, p.by) : { date: t.date, src: p.id, by: 0 }), at: time(p) }));
      t.counted = got.length ? got : undefined;
      return { ops: E.ops(), note: leftover(miss) };
    },
  };
}
