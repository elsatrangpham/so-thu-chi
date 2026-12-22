import * as L from './logic.js';
import { S, all } from './db.js';
import { $, esc, money, today, amt, byName, txns, catName, cats, toast, save, sheet, moneyIn, field, opts, ACT } from './core.js';

export function budgetRows(m) {
  const r = L.monthTotals(txns(), m);
  return all('budgets').map(b => ({ b, name: b.id === '*' ? 'Tổng chi' : catName(b.id), used: b.id === '*' ? r.out : r.cats.out.get(b.id) || 0 })).sort((a, b) => (b.b.id === '*') - (a.b.id === '*') || byName(a, b)).map(({ b, name, used }) => {
    const left = b.amount - used;
    return `<button class="row" data-act="budget" data-id="${esc(b.id)}"><span class="grow"><b>${esc(name)}</b><span class="sub">${amt(used)} trên ${amt(b.amount)}</span><span class="meter b ${left < 0 ? 'over' : ''}" style="display:block"><i style="width:${Math.min(100, used / b.amount * 100)}%"></i></span></span><span class="right sub ${left < 0 ? 'over' : ''}">${left < 0 ? '! Vượt' : 'Còn'}<br><span class="n">${money(Math.abs(left))}</span></span></button>`;
  }).join('');
}
export const budgetsView = () => sheet({ title: 'Ngân sách', live: true, view: () => { const r = budgetRows(L.monthOf(today())); return `<div class="stack"><p class="sub">Hạn mức chi, áp dụng cho mỗi tháng. Đang xem ${L.monthName(L.monthOf(today())).toLowerCase()}.</p>${r ? `<div class="card list">${r}</div>` : ''}<button class="btn" data-act="budget">Thêm ngân sách</button></div>`; } });
export function budgetForm(id) {
  const old = S.budgets.get(id), free = [['*', 'Tổng chi'], ...cats('out').map(c => [c.id, c.name])].filter(([k]) => k === id || !S.budgets.has(k));
  sheet({
    title: old ? 'Sửa ngân sách' : 'Thêm ngân sách', f: { id: id || '', amount: old?.amount ?? null },
    view: f => `<div class="stack">${old ? `<h2>${esc(id === '*' ? 'Tổng chi' : catName(id))}</h2>` : field('Nhóm chi', `<select data-f="id">${opts([['', 'Chọn nhóm'], ...free], f.id)}</select>`)}<div class="f"><span>Hạn mức mỗi tháng</span>${moneyIn('amount', f.amount, { big: true })}</div>${old ? '<button class="btn bad" data-act="del">Xoá ngân sách</button>' : ''}</div>`,
    acts: { del: async (_, me) => { if (await save([['budgets', 'del', id]])) { me.close(); toast('Đã xoá ngân sách', 'Hoàn tác', () => save([['budgets', 'put', old]])); } } },
    save: f => !f.id ? 'Chọn nhóm chi' : !(f.amount > 0) ? 'Nhập hạn mức' : save([['budgets', 'put', { id: f.id, amount: f.amount }]]),
  });
}
Object.assign(ACT, {
  budgets: budgetsView, budget: d => budgetForm(d.id),
});
