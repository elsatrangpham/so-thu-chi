import * as L from './logic.js';
import { $, esc, money, txns, sheet, empty, ACT, listSheet } from './core.js';
import { txForm } from './tx.js';

export const debtsView = () => sheet({
  title: 'Vay nợ', live: true,
  view: () => {
    const p = L.debts(txns()), part = (title, k, act, verb) => { const l = p.filter(x => x[k] !== 0).sort((a, b) => b[k] - a[k]); return `<section class="tight"><div class="head"><h2>${title}</h2><b class="n">${money(l.reduce((a, x) => a + x[k], 0))}</b></div><div class="card list">${l.map(x => `<div class="row"><button class="grow" data-act="person" data-name="${esc(x.name)}"><b>${esc(x.name)}</b><span class="n sub">${x[k] < 0 ? 'Trả dư ' : ''}${money(Math.abs(x[k]))}</span></button>${x[k] > 0 ? `<button class="link" data-act="settle" data-type="${act}" data-name="${esc(x.name)}" data-n="${x[k]}">${verb}</button>` : ''}</div>`).join('') || empty('Không có.')}</div></section>`; };
    return `<div class="stack">${part('Người khác nợ mình', 'theyOwe', 'collect', 'Ghi thu nợ')}${part('Mình nợ người khác', 'iOwe', 'repay', 'Ghi trả nợ')}<button class="btn" data-act="add" data-type="lend">Ghi khoản vay nợ</button></div>`;
  },
  acts: { settle: d => txForm({ type: d.type, person: d.name, amount: +d.n }), person: d => listSheet(d.name, () => L.debts(txns()).find(x => x.name.toLowerCase() === d.name.toLowerCase())?.txns.slice() || []) },
});
Object.assign(ACT, {
  debts: debtsView,
});
