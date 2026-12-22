import * as L from './logic.js';
import { S, all, uid } from './db.js';
import { $, esc, dmy, today, tint, dirOf, UNIT, txns, srcs, srcName, label, toast, save, sheet, field, opts, ACT } from './core.js';
import { txFields, txChange, txCheck, clean } from './tx.js';

export const dueRules = () => all('recurring').filter(r => !r.paused && L.recurDate(r) <= today()).sort((a, b) => L.recurDate(a) < L.recurDate(b) ? -1 : 1);
export const recurView = () => sheet({
  title: 'Khoản định kỳ', live: true,
  view: () => {
    const due = dueRules(), rest = all('recurring').filter(r => !due.includes(r)).sort((a, b) => L.recurDate(a) < L.recurDate(b) ? -1 : 1);
    const info = r => `<b>${esc(label(r))}</b><span class="sub">${tint(r.amount, dirOf(r))} · ${esc(srcName(r.src))} · mỗi ${r.every > 1 ? r.every + ' ' : ''}${UNIT[r.unit]}${r.note ? ' · ' + esc(r.note) : ''}</span>`;
    return `<div class="stack"><p class="sub">Tới hạn thì app hỏi lại, bạn bấm Ghi thì khoản mới vào sổ.</p>${due.map(r => `<div class="card tight"><div class="grow">${info(r)}</div><p>Tới hạn ${dmy(L.recurDate(r))}</p><div class="two"><button class="btn" data-act="post" data-id="${esc(r.id)}">Ghi</button><button class="btn alt" data-act="skip" data-id="${esc(r.id)}">Bỏ qua kỳ này</button></div><button class="link" data-act="rule" data-id="${esc(r.id)}">Sửa</button></div>`).join('')}
      ${rest.length ? `<div class="card list">${rest.map(r => `<button class="row" data-act="rule" data-id="${esc(r.id)}"><span class="grow">${info(r)}</span><span class="sub">${r.paused ? 'Tạm dừng' : dmy(L.recurDate(r))}</span></button>`).join('')}</div>` : ''}<button class="btn ${due.length ? 'alt' : ''}" data-act="rule">Thêm khoản định kỳ</button></div>`;
  },
  acts: {
    post: async d => { const r = S.recurring.get(d.id), date = L.recurDate(r), t = { ...clean(r), src: r.src, id: uid(), t: Date.now(), date, excl: false }; if (await save([['txns', 'put', t], ['recurring', 'put', { ...r, done: r.done + 1 }]])) toast(`Đã ghi ngày ${dmy(date)}`, 'Hoàn tác', () => save([['txns', 'del', t.id], ['recurring', 'put', r]])); },
    skip: async d => { const r = S.recurring.get(d.id); if (await save([['recurring', 'put', { ...r, done: r.done + 1 }]])) toast('Đã bỏ qua kỳ này', 'Hoàn tác', () => save([['recurring', 'put', r]])); },
  },
});
export function ruleForm(id) {
  const old = S.recurring.get(id);
  if (!srcs().length) return toast('Thêm nguồn tiền trước');
  sheet({
    title: old ? 'Sửa khoản định kỳ' : 'Thêm khoản định kỳ', change: txChange,
    f: { type: 'out', amount: null, src: '', dst: '', cat: '', person: '', note: '', every: 1, unit: 'month', paused: false, ...old, ...(old && !old.src ? { src: '?' } : {}), next: old ? L.recurDate(old) : today() },
    view: f => `<div class="stack">${txFields(f)}<div class="two">${field('Lặp lại mỗi', `<input data-f="every" type="number" inputmode="numeric" min="1" max="99" value="${esc(f.every)}">`)}${field('Đơn vị', `<select data-f="unit">${opts(Object.entries(UNIT), f.unit)}</select>`)}</div>${field('Kỳ tới', `<input type="date" data-f="next" value="${esc(f.next)}">`)}${field('Ghi chú', `<input data-f="note" value="${esc(f.note)}">`)}${old ? `<label class="check"><input type="checkbox" data-f="paused" ${f.paused ? 'checked' : ''}>Tạm dừng</label><button class="btn bad" data-act="del">Xoá khoản định kỳ</button>` : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['recurring', 'del', id]])) { me.close(); toast('Đã xoá khoản định kỳ', 'Hoàn tác', () => save([['recurring', 'put', old]])); } } },
    save: f => {
      const err = txCheck(f), every = Math.floor(+f.every);
      if (err) return err;
      if (!f.next) return 'Chọn ngày kỳ tới';
      if (!(every >= 1 && every <= 99)) return 'Số lần lặp phải từ 1 đến 99';
      const same = old && f.next === L.recurDate(old) && every === old.every && f.unit === old.unit; // giữ ngày gốc 31 khi không đổi lịch
      return save([['recurring', 'put', { id: id || uid(), ...clean(f), every, unit: f.unit, paused: !!f.paused, start: same ? old.start : f.next, done: same ? old.done : 0 }]]);
    },
  });
}
Object.assign(ACT, {
  recurring: recurView, rule: d => ruleForm(d.id),
});
