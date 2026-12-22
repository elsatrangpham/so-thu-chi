import { S, all, uid } from './db.js';
import { $, esc, txns, catName, cats, toast, save, invert, sheet, field, opts, empty, badge, ACT } from './core.js';
import { catIcon, guessCat } from './icons.js';
import { iconField, iconLive, iconSheet } from './sources.js';

export const catsView = () => sheet({ title: 'Nhóm thu chi', live: true, view: () => `<div class="stack">${[['out', 'Nhóm chi'], ['in', 'Nhóm thu']].map(([k, n]) => `<section class="tight"><div class="head"><h2>${n}</h2><button class="link" data-act="cat" data-k="${k}">Thêm</button></div><div class="card list">${cats(k).map(c => `<button class="row" data-act="cat" data-id="${esc(c.id)}">${badge(catIcon(c))}<span class="grow">${esc(c.name)}</span><span class="chev"></span></button>`).join('') || empty('Chưa có nhóm.')}</div></section>`).join('')}</div>` });
const guess = f => guessCat(f.name);
export function catForm(id, kind) {
  const c = S.cats.get(id) || { id: uid(), name: '', kind }, old = S.cats.get(id), sys = c.id.startsWith('adj-'), used = () => uses(c.id);
  sheet({
    title: old ? 'Sửa nhóm' : kind === 'in' ? 'Thêm nhóm thu' : 'Thêm nhóm chi', f: { name: c.name, icon: c.icon || '' }, live: false,
    change: (f, k, me) => { if (k === 'name') iconLive(f, me, guess); },
    view: f => { const u = used(), n = u.txns.length + u.rules.length; return `<div class="stack">${field('Tên nhóm', `<input data-f="name" autocomplete="off" value="${esc(f.name)}">`)}${iconField(f, guess)}${!old ? '' : `<p class="sub">${useText(u)} đang dùng nhóm này.</p>${sys ? '' : `<button class="btn alt" data-act="merge">Gộp nhóm</button>${n ? '<p class="sub">Nhóm đang được dùng nên không xoá thẳng được. Gộp vào nhóm khác thì nhóm này mất, các khoản vẫn còn.</p>' : '<button class="btn bad" data-act="del">Xoá nhóm</button>'}`}`}</div>`; },
    acts: {
      icon: (_, me) => iconSheet(me),
      merge: (_, me) => cats(c.kind).length > 1 ? mergeForm(c.id, me) : toast('Chưa có nhóm nào khác cùng loại để gộp vào'),
      del: async (_, me) => {
        if (uses(c.id).txns.length || uses(c.id).rules.length) return me.draw();
        const ops = [['cats', 'del', c.id], ...budgetOps(c.id, null)], back = invert(ops);
        if (ops.length > 1 && !confirm(`Xoá nhóm ${c.name} và ngân sách của nhóm?`)) return;
        if (await save(ops)) { me.close(); toast(`Đã xoá nhóm ${c.name}`, 'Hoàn tác', () => save(back)); }
      },
    },
    save: f => { const name = f.name.trim(); return !name ? 'Nhập tên nhóm' : cats(c.kind).some(x => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase()) ? 'Đã có nhóm trùng tên' : save([['cats', 'put', { ...c, name, icon: f.icon }]]); },
  });
}
const uses = id => ({ txns: txns().filter(t => t.cat === id), rules: all('recurring').filter(r => r.cat === id) });
const useText = u => `${u.txns.length} khoản${u.rules.length ? ` và ${u.rules.length} khoản định kỳ` : ''}`;
/** CHỖ GHÉP: khi budget.js có budgetOpsForCat(from, to) thì thay thân hàm này bằng lời gọi đó. Hiện giữ cách cũ: xoá ngân sách của nhóm mất đi. */
const budgetOps = (from, to) => S.budgets.has(from) ? [['budgets', 'del', from]] : [];
/** Gộp nhóm `id` vào nhóm khác cùng loại: mọi khoản và khoản định kỳ chuyển sang, nhóm cũ mất. */
export function mergeForm(id, parent) {
  const c = S.cats.get(id), u = uses(id), hasBudget = budgetOps(id, '').length;
  sheet({
    title: 'Gộp nhóm', f: { to: '' }, saveLabel: 'Gộp',
    view: f => `<div class="stack"><div class="card list"><div class="row">${badge(catIcon(c))}<span class="grow"><b>${esc(c.name)}</b><span class="sub">${useText(u)}</span></span></div></div>
      ${field('Gộp vào nhóm', `<select data-f="to" data-re>${opts([['', 'Chọn nhóm'], ...cats(c.kind).filter(x => x.id !== id).map(x => [x.id, x.name])], f.to)}</select>`)}
      ${f.to ? `<div class="note plain">${useText(u)} sẽ chuyển sang <b>${esc(catName(f.to))}</b>. Nhóm ${esc(c.name)} sẽ mất khỏi danh sách.${hasBudget ? ' Ngân sách của nhóm này cũng bị xoá.' : ''}</div>` : ''}</div>`,
    save: async f => {
      const to = S.cats.get(f.to);
      if (!to || to.kind !== c.kind) return 'Chọn nhóm để gộp vào';
      const now = uses(id);
      if (!confirm(`Gộp ${c.name} vào ${to.name}, chuyển ${useText(now)}?`)) return false;
      const ops = [['cats', 'del', id], ...now.txns.map(t => ['txns', 'put', { ...t, cat: to.id }]), ...now.rules.map(r => ['recurring', 'put', { ...r, cat: to.id }]), ...budgetOps(id, to.id)], back = invert(ops);
      if (!await save(ops)) return false;
      parent?.close();
      setTimeout(() => toast(`Đã gộp ${c.name} vào ${to.name}`, 'Hoàn tác', () => save(back)));
    },
  });
}
Object.assign(ACT, {
  cats: catsView, cat: d => catForm(d.id, d.k),
});
