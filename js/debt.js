import * as L from './logic.js';
import { $, esc, hero, money, day, txns, srcName, newest, sheet, empty, toast, save, ask, ACT } from './core.js';
import { S } from './db.js';
import { backup } from './backup.js';
import { txForm } from './tx.js';

const SIDES = [['theyOwe', 'lend', 'collect', 'Ghi thu nợ'], ['iOwe', 'borrow', 'repay', 'Ghi trả nợ']];
const LIMIT = 200;
/** Mở form thu hoặc trả nợ. Bấm từ người mà chỉ có đúng một khoản chưa trả hết thì chọn sẵn khoản đó, bạn vẫn đổi được. */
function settle(d) {
  const p = L.owedBy(txns(), d.type).find(x => L.personKey({ person: x.name }) === L.personKey({ person: d.name }));
  let loan = d.loan;
  if (!loan) {
    const open = L.loansOf(p?.txns || [], d.type === 'collect' ? 'lend' : 'borrow').loans.filter(x => x.due > 0);
    if (open.length === 1) loan = open[0].t.id;
  }
  txForm({ type: d.type, person: d.name, amount: Math.min(+d.n, p?.left ?? +d.n), loan });
}
/** Dòng phụ của một người: các khoản còn nợ tính từ ngày nào, kèm ghi chú nếu chỉ còn một khoản. */
function since(x, type) {
  const open = L.loansOf(x.txns, type).loans.filter(l => l.due > 0).sort((a, b) => newest(b.t, a.t));
  if (!open.length) return '';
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
/** Chỉ các khoản còn nợ, mỗi khoản một số còn lại. Lịch sử trả nằm trong Sổ. */
export const personView = name => sheet({
  title: name, live: true,
  view: () => {
    const p = L.debts(txns()).find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!p) return empty('Không còn khoản nào của người này.');
    const parts = SIDES.map(([k, type, act, verb]) => {
      const n = p[k];
      if (!n) return '';
      const open = L.loansOf(p.txns, type).loans.filter(x => x.due > 0).sort((a, b) => newest(a.t, b.t));
      return `<section class="stack"><div class="card top"><p class="sub">${n < 0 ? (type === 'lend' ? 'Người này trả dư' : 'Mình trả dư') : type === 'lend' ? 'Người này còn nợ mình' : 'Mình còn nợ người này'}</p>${hero(money(Math.abs(n)))}</div>
      ${open.length ? `<div class="card list">${open.slice(0, LIMIT).map(({ t, due }) => `<div class="row owe"><button class="grow" data-act="tx" data-id="${esc(t.id)}"><span class="ends"><b>${day(t.date)}</b><b class="n">${money(due)}</b></span><span class="sub">${esc(srcName(t.src))}${t.note ? ' · ' + esc(t.note) : ''}</span></button><button class="link" data-act="settle" data-type="${act}" data-name="${esc(p.name)}" data-n="${due}" data-loan="${esc(t.id)}">${verb}</button></div>`).join('')}</div>` : ''}
      ${open.length > LIMIT ? `<p class="sub">Đang hiện ${LIMIT} trên ${open.length} khoản.</p>` : ''}</section>`;
    }).join('');
    return `<div class="stack">${parts || empty('Đã trả hết.')}${p.name === 'Chưa rõ tên' ? '' : `<button class="btn alt" data-act="seePerson" data-name="${esc(p.name)}">Xem lịch sử trong Sổ</button>`}${p.name !== 'Chưa rõ tên' && others(p.name).length ? `<button class="btn alt" data-act="merge" data-name="${esc(p.name)}">Gộp tên khác vào ${esc(p.name)}</button>` : ''}${p.theyOwe > 0 && p.name !== 'Chưa rõ tên' ? `<button class="btn bad" data-act="trim" data-name="${esc(p.name)}">Xoá khoản đã trả (nút tạm)</button>` : ''}</div>`;
  },
  acts: { settle, merge: d => mergeForm(d.name), trim: d => trimForm(d.name) },
});
const LENT = ['lend', 'collect'];
/** Những tên khác đang có khoản cho vay hoặc thu nợ. */
const others = name => { const k = L.personKey({ person: name }); return L.debts(txns().filter(t => LENT.includes(t.type) && L.personKey(t) !== k)); };
/** Coi nhiều tên là một người (chỉ phần người khác nợ mình): đổi tên trên các khoản, không xoá khoản nào. */
function mergeForm(name) {
  const list = others(name).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  sheet({
    title: `Gộp vào ${name}`, f: Object.fromEntries(list.map((_, i) => [`n${i}`, true])), saveLabel: 'Gộp', foot: true,
    view: f => `<div class="stack"><p class="sub">Các tên được đánh dấu là cùng một người với ${esc(name)}. Không khoản nào bị xoá. Khoản đã trả đủ tự ẩn khỏi Vay nợ.</p><div class="card list">${list.map((x, i) => `<label class="check"><input type="checkbox" data-f="n${i}" ${f[`n${i}`] ? 'checked' : ''}><span class="grow">${esc(x.name)}</span><span class="n">${x.theyOwe < 0 ? 'Trả dư ' : ''}${money(Math.abs(x.theyOwe))}</span></label>`).join('')}</div></div>`,
    save: async f => {
      const keys = new Set(list.filter((_, i) => f[`n${i}`]).map(x => L.personKey({ person: x.name })));
      if (!keys.size) { toast('Chưa đánh dấu tên nào'); return false; }
      const hit = t => LENT.includes(t.type) && keys.has(L.personKey(t));
      const old = [...txns().filter(hit).map(t => ['txns', t]), ...[...S.recurring.values()].filter(hit).map(r => ['recurring', r])];
      if (!await save(old.map(([s, x]) => [s, 'put', { ...x, person: name }]))) return false;
      setTimeout(() => toast(`Đã gộp ${keys.size} tên vào ${name}`, 'Hoàn tác', () => save(old.map(([s, x]) => [s, 'put', x]))));
    },
  });
}
// ---------- nút tạm: chỉ giữ khoản còn nợ ----------
/**
 * Việc cần làm khi chỉ giữ khoản còn nợ của người name. same: khoá các tên cũng là người đó.
 * Người đó: xoá các lần thu nợ và khoản vay đã trả hết, khoản trả một phần sửa còn đúng số nợ.
 * Người khác không còn nợ: xoá hết cho vay và thu nợ. Người khác còn nợ: giữ nguyên.
 */
export function trimPlan(list, name, same) {
  const keys = new Set([L.personKey({ person: name }), ...same]), lent = list.filter(t => LENT.includes(t.type));
  const mine = lent.filter(t => keys.has(L.personKey(t))).map(t => ({ ...t, person: name }));
  const due = new Map(L.loansOf(mine, 'lend').loans.map(l => [l.t.id, l.due]));
  const keep = [], del = [];
  let total = 0;
  for (const t of lent.filter(t => keys.has(L.personKey(t)))) {
    const left = due.get(t.id);
    if (t.type === 'lend' && left > 0) { total += left; keep.push({ ...t, person: name, amount: left }); } else del.push(t);
  }
  const rest = lent.filter(t => !keys.has(L.personKey(t))), owing = L.debts(rest).filter(p => p.theyOwe > 0), still = new Set(owing.map(p => L.personKey({ person: p.name })));
  del.push(...rest.filter(t => !still.has(L.personKey(t))));
  return { keep, del, total, owing };
}
function trimForm(name) {
  const list = others(name).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const picked = f => list.filter((_, i) => f[`n${i}`]).map(x => L.personKey({ person: x.name }));
  sheet({
    title: 'Chỉ giữ khoản còn nợ', f: Object.fromEntries(list.map((_, i) => [`n${i}`, false])), saveLabel: 'Xoá', foot: true,
    view: f => {
      const p = trimPlan(txns(), name, picked(f)), withSrc = p.del.filter(t => t.src).length;
      return `<div class="stack"><div class="card top"><p class="sub">${esc(name)} sẽ còn nợ</p>${hero(money(p.total))}<p class="sub">Giữ ${p.keep.length} khoản cho vay. Xoá ${p.del.length} khoản cho vay và thu nợ đã xong.${p.owing.length ? ` Giữ nguyên ${p.owing.length} người khác còn nợ.` : ''}</p>${withSrc ? `<p class="err">${withSrc} khoản sắp xoá có nguồn tiền, số dư nguồn có thể đổi.</p>` : ''}</div>
      <button class="btn alt" data-act="backupNow">Sao lưu trước</button>
      ${list.length ? `<section class="tight"><h2>Tên nào cũng là ${esc(name)}?</h2><p class="sub">Đánh dấu nếu tiền thu dưới tên đó là ${esc(name)} trả.</p><div class="card list">${list.map((x, i) => `<label class="check"><input type="checkbox" data-re data-f="n${i}" ${f[`n${i}`] ? 'checked' : ''}><span class="grow">${esc(x.name)}</span><span class="n">${x.theyOwe < 0 ? 'Trả dư ' : ''}${money(Math.abs(x.theyOwe))}</span></label>`).join('')}</div></section>` : ''}</div>`;
    },
    acts: { backupNow: () => backup() },
    save: async f => {
      const p = trimPlan(txns(), name, picked(f));
      if (!p.del.length) { toast('Không có khoản nào để xoá'); return false; }
      if (!await ask(`Xoá ${p.del.length} khoản đã trả? ${name} còn nợ ${money(p.total)}. Lịch sử các khoản này sẽ mất.`, 'Xoá', 'Giữ lại')) return false;
      const old = [...p.del, ...p.keep.map(t => S.txns.get(t.id))];
      if (!await save([...p.del.map(t => ['txns', 'del', t.id]), ...p.keep.map(t => ['txns', 'put', t])])) return false;
      setTimeout(() => toast(`Đã xoá ${p.del.length} khoản`, 'Hoàn tác', () => save(old.map(t => ['txns', 'put', t]))));
    },
  });
}
Object.assign(ACT, {
  debts: debtsView,
});
