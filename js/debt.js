import * as L from './logic.js';
import { S } from './db.js';
import { $, esc, money, dmy, day, DEBT, txns, srcName, newest, toast, save, sheet, field, opts, empty, ACT, at } from './core.js';
import { txForm, loanOpts } from './tx.js';

const SIDES = [['theyOwe', 'lend', 'collect', 'Ghi thu nợ'], ['iOwe', 'borrow', 'repay', 'Ghi trả nợ']];
const LIMIT = 200;
/** Mở form thu hoặc trả nợ. Bấm từ người mà chỉ có đúng một khoản chưa trả hết thì chọn sẵn khoản đó, bạn vẫn đổi được. */
function settle(d) {
  const p = L.owedBy(txns(), d.type).find(x => L.personKey({ person: x.name }) === L.personKey({ person: d.name }));
  let loan = d.loan;
  if (!loan) {
    const open = L.loansOf(p?.txns || [], d.type === 'collect' ? 'lend' : 'borrow').loans.filter(x => x.left > 0);
    if (open.length === 1) loan = open[0].t.id;
  }
  txForm({ type: d.type, person: d.name, amount: Math.min(+d.n, p?.left ?? +d.n), loan });
}
/** Dòng phụ của một người: nợ từ ngày nào, kèm ghi chú nếu chỉ có một khoản. Có lần trả chưa rõ cho khoản nào thì không đoán ngày. */
function since(x, type) {
  const { loans, loose } = L.loansOf(x.txns, type), open = loans.filter(l => l.left > 0).sort((a, b) => newest(b.t, a.t));
  if (!open.length || loose.length) return '';
  return `${open.length > 1 ? `${open.length} khoản, từ` : 'Từ'} ${day(open[0].t.date).toLowerCase()}${open.length === 1 && open[0].t.note?.trim() ? ' · ' + esc(open[0].t.note) : ''}`;
}
export const debtsView = () => sheet({
  title: 'Vay nợ', live: true,
  view: () => {
    const p = L.debts(txns()), done = p.filter(x => !x.theyOwe && !x.iOwe);
    const part = (title, [k, type, act, verb]) => { const l = p.filter(x => x[k] !== 0).sort((a, b) => b[k] - a[k]); return !l.length ? '' : `<section class="tight"><div class="head"><h2>${title}</h2><b class="n">${money(l.reduce((a, x) => a + x[k], 0))}</b></div><div class="card list">${l.map(x => `<div class="row owe"><button class="grow" data-act="person" data-name="${esc(x.name)}"><span class="ends"><b class="go">${esc(x.name)}</b><b class="n">${x[k] < 0 ? 'Trả dư ' : ''}${money(Math.abs(x[k]))}</b></span><span class="sub">${since(x, type)}</span></button>${x[k] > 0 ? `<button class="link" data-act="settle" data-type="${act}" data-name="${esc(x.name)}" data-n="${x[k]}">${verb}</button>` : ''}</div>`).join('')}</div></section>`; };
    return `<div class="stack">${done.length === p.length ? empty(p.length ? 'Không còn ai nợ ai.' : 'Ghi khoản cho vay hoặc đi vay, app tính ai còn nợ bao nhiêu.') : ''}${part('Người khác nợ mình', SIDES[0])}${part('Mình nợ người khác', SIDES[1])}<button class="btn" data-act="add" data-type="lend">Ghi khoản vay nợ</button>
      ${done.length ? `<details><summary>Đã trả hết (${done.length} người)</summary><div class="card list">${done.sort((a, b) => a.name.localeCompare(b.name, 'vi')).map(x => `<button class="row" data-act="person" data-name="${esc(x.name)}"><b class="grow">${esc(x.name)}</b><span class="chev"></span></button>`).join('')}</div></details>` : ''}</div>`;
  },
  acts: { settle, person: d => personView(d.name) },
});
const payRow = (t, btn = '') => `<div class="row"><button class="grow" data-act="tx" data-id="${esc(t.id)}"><b>${DEBT[t.type]} <span class="n">${money(t.amount)}</span></b><span class="sub">${day(t.date)} · ${esc(srcName(t.src))}${t.note ? ' · ' + esc(t.note) : ''}</span></button>${btn}</div>`;
/** Từng khoản gốc của một người, đã trả bao nhiêu, còn bao nhiêu. */
export const personView = name => sheet({
  title: name, live: true,
  view: () => {
    const p = L.debts(txns()).find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!p) return empty('Không còn khoản nào của người này.');
    return `<div class="stack">${SIDES.map(([k, type, act, verb]) => {
      const { loans, loose, looseSum } = L.loansOf(p.txns, type);
      if (!loans.length && !loose.length) return '';
      const n = p[k], open = loans.filter(x => x.left > 0).length;
      loans.sort((a, b) => (b.left > 0) - (a.left > 0) || newest(a.t, b.t)); loose.sort(newest);
      return `<section class="stack"><div class="card top"><p class="sub">${n < 0 ? (type === 'lend' ? 'Người này trả dư' : 'Mình trả dư') : type === 'lend' ? 'Người này còn nợ mình' : 'Mình còn nợ người này'}</p><p class="hero n">${money(Math.abs(n))}</p>${loose.length ? `<p class="sub">Đã trừ ${money(looseSum)} từ ${loose.length} lần trả chưa rõ trả cho khoản nào.${open ? ' Từng khoản bên dưới chưa trừ số này.' : ''}</p>` : ''}</div>
      ${loans.slice(0, LIMIT).map(({ t, paid, left, pays }) => `<div class="card list loan"><div class="row"><button class="grow" data-act="tx" data-id="${esc(t.id)}"><b>${DEBT[type]} <span class="n">${money(t.amount)}</span></b><span class="sub">${day(t.date)} · ${esc(srcName(t.src))}${t.note ? ' · ' + esc(t.note) : ''}</span></button>${left > 0 ? n <= 0 ? '' : `<button class="link" data-act="settle" data-type="${act}" data-name="${esc(p.name)}" data-n="${left}" data-loan="${esc(t.id)}">${verb}</button>` : `<span class="tag ${left ? 'diff' : 'ok'}">${left ? 'Trả dư' : 'Đã trả đủ'}</span>`}</div>
        <div class="io"><div><p class="sub">Đã trả</p><b class="n">${money(paid)}</b></div><div><p class="sub">${left < 0 ? 'Trả dư' : 'Còn lại'}</p><b class="n">${money(Math.abs(left))}</b></div></div>
        ${pays.sort(newest).slice(0, LIMIT).map(x => payRow(x)).join('')}${pays.length > LIMIT ? `<p class="sub">Đang hiện ${LIMIT} trên ${pays.length} lần trả.</p>` : ''}</div>`).join('')}
      ${loans.length > LIMIT ? `<p class="sub">Đang hiện ${LIMIT} trên ${loans.length} khoản, khoản chưa trả hết đứng trước.</p>` : ''}
      ${loose.length ? `<section class="tight"><h2>Chưa rõ trả cho khoản nào</h2><p class="sub">${loans.length ? `Những lần trả này đã trừ vào tổng. Bấm Chọn để cho biết trả cho khoản nào.${open ? '' : ' Các khoản đều đã trả đủ.'}` : 'Chưa có khoản vay nào để chọn.'}</p><div class="card list">${loose.slice(0, LIMIT).map(t => payRow(t, loans.length ? `<button class="link" data-act="attach" data-id="${esc(t.id)}">Chọn</button>` : '')).join('')}</div>${loose.length > LIMIT ? `<p class="sub">Đang hiện ${LIMIT} trên ${loose.length} lần trả.</p>` : ''}</section>` : ''}</section>`;
    }).join('')}</div>`;
  },
  acts: { settle, attach: d => attachForm(d.id) },
});
function attachForm(id) {
  const t = S.txns.get(id), l = loanOpts(t);
  sheet({
    title: 'Trả cho khoản nào', f: { loan: '' }, saveLabel: 'Chọn', foot: true,
    view: f => `<div class="stack"><p>${DEBT[t.type]} <b class="n">${money(t.amount)}</b> ngày ${dmy(t.date)}</p>${field('Trả cho khoản', `<select data-f="loan">${opts([['', 'Chọn khoản'], ...l], f.loan)}</select>`)}<p class="sub">Tổng còn nợ của ${esc(t.person || 'người này')} không đổi.</p></div>`,
    save: async f => {
      if (!f.loan) return at('loan', 'Chọn khoản');
      if (!await save([['txns', 'put', { ...t, loan: f.loan }]])) return false;
      setTimeout(() => toast('Đã chọn khoản', 'Hoàn tác', () => save([['txns', 'put', t]])));
    },
  });
}
Object.assign(ACT, {
  debts: debtsView,
});
