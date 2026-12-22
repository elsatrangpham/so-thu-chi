import { S, all } from './db.js';
import { $, esc, txns, catName, cats, toast, save, sheet, field, opts, empty, ACT } from './core.js';
import { newCat } from './tx.js';

export const catsView = () => sheet({ title: 'Nhóm thu chi', live: true, view: () => `<div class="stack">${[['out', 'Nhóm chi'], ['in', 'Nhóm thu']].map(([k, n]) => `<section class="tight"><div class="head"><h2>${n}</h2><button class="link" data-act="newCat" data-k="${k}">Thêm</button></div><div class="card list">${cats(k).map(c => `<button class="row" data-act="cat" data-id="${esc(c.id)}"><span class="grow">${esc(c.name)}</span><span class="chev"></span></button>`).join('') || empty('Chưa có nhóm.')}</div></section>`).join('')}</div>`, acts: { newCat: d => newCat(d.k, () => {}) } });
export function catForm(id) {
  const c = S.cats.get(id), sys = id.startsWith('adj-'), n = txns().filter(t => t.cat === id).length;
  sheet({
    title: 'Sửa nhóm', f: { name: c.name, to: '' },
    view: f => `<div class="stack">${field('Tên nhóm', `<input data-f="name" value="${esc(f.name)}">`)}<p class="sub">${n} khoản đang dùng nhóm này.</p>${sys ? '' : `${n || all('recurring').some(r => r.cat === id) ? field('Muốn xoá thì chuyển các khoản sang', `<select data-f="to">${opts([['', 'Chọn nhóm'], ...cats(c.kind).filter(x => x.id !== id).map(x => [x.id, x.name])], f.to)}</select>`) : ''}<button class="btn bad" data-act="del">Xoá nhóm</button>`}</div>`,
    acts: { del: async (_, me) => {
      const ts = txns().filter(t => t.cat === id), rs = all('recurring').filter(r => r.cat === id), to = me.f.to;
      if ((ts.length || rs.length) && !to) return toast('Chọn nhóm để chuyển các khoản sang trước');
      if (!confirm(`Xoá nhóm ${c.name}${ts.length ? ` và chuyển ${ts.length} khoản sang ${catName(to)}` : ''}?`)) return;
      if (await save([['cats', 'del', id], ['budgets', 'del', id], ...ts.map(t => ['txns', 'put', { ...t, cat: to }]), ...rs.map(r => ['recurring', 'put', { ...r, cat: to }])])) me.close();
    } },
    save: f => { const name = f.name.trim(); return !name ? 'Nhập tên nhóm' : cats(c.kind).some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase()) ? 'Đã có nhóm trùng tên' : save([['cats', 'put', { ...c, name }]]); },
  });
}
Object.assign(ACT, {
  cats: catsView, cat: d => catForm(d.id),
});
