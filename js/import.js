import * as L from './logic.js';
import * as C from './csv.js';
import { S, all, uid, meta, setMeta } from './db.js';
import { $, esc, dmy, today, amt, tint, dirOf, DEBT, KIND, U, sheets, txns, srcs, srcName as srcName0, toast, save, invert, sheet, field, opts, empty, label, ACT, render, ask } from './core.js';
import { giveBack } from './counted.js';
import { book } from './book.js';
import { pickFile, readFile } from './backup.js';
import { sameSource } from './sources.js';
import { guessSrc } from './icons.js';

export function importCSV() {
  pickFile('.csv,.txt,text/csv,text/plain,text/comma-separated-values', async file => {
    let text, data;
    try { text = C.decode(await readFile(file)); data = C.parseCSV(text); } catch { return toast('Không đọc được file này'); }
    if (data.head.length < 3 || !data.rows.length) return toast('File này không giống CSV của Money Lover: không thấy các cột dữ liệu');
    importSheet(file.name, text, data);
  });
}
export const FIELDS = { date: 'Ngày', amount: 'Số tiền', cat: 'Nhóm', note: 'Ghi chú', wallet: 'Ví', dst: 'Nguồn đến', person: 'Với ai', type: 'Loại thu hoặc chi', currency: 'Loại tiền', excl: 'Không tính báo cáo', id: 'Mã giao dịch' };
export const CKIND = { sign: 'Số âm là chi, còn lại là thu', out: 'Chi', in: 'Thu', lend: 'Cho vay', borrow: 'Đi vay', collect: 'Thu nợ', repay: 'Trả nợ', excl: 'Không tính vào báo cáo' };
const ORDER = [['dmy', 'Ngày/tháng/năm'], ['mdy', 'Tháng/ngày/năm']], PAGE = 30;
export function importSheet(name, text, data = C.parseCSV(text)) {
  const own = C.isOwn(data.head);
  const f = { step: 1, map: C.guessColumns(data.head), kinds: {}, wallets: {}, drop: new Set(), skip: new Set(), dupSeen: new Set(), dupMode: '', adj: new Map(), names: new Map(), split: new Set(), bulk: '', apart: new Set(), show: {}, open: new Set(), edit: false, fresh: new Map() };
  const col = k => f.map[k] < 0 ? [] : data.rows.map(r => (r[f.map[k]] ?? '').trim());
  const setOrder = () => { const g = C.guessDateOrder(col('date').filter(Boolean)); f.sure = own || g.sure; f.mixed = !!g.mixed; f.order = own ? 'dmy' : g.sure ? g.order : ''; };
  const tidy = () => !f.edit && f.sure && f.map.date >= 0 && C.columnsSure(data.head, data.rows, f.map, f.order);
  setOrder();
  // Cột có dữ liệu mà app không có chỗ riêng
  const extras = () => data.head.map((h, i) => ({ i, name: h || 'Cột ' + (i + 1) })).filter(c => !Object.values(f.map).includes(c.i)).map(c => ({ ...c, ex: data.rows.map(r => (r[c.i] ?? '').trim()).filter(Boolean) })).filter(c => c.ex.length);
  const dropText = () => { const l = extras().filter(c => f.drop.has(c.i)); return l.length ? `Sẽ không nhập cột: ${l.map(c => esc(c.name)).join(', ')}.` : ''; };
  const step2 = () => {
    const ty = col('type'), cs = col('cat'), st = new Map(), to = col('dst'), am = col('amount').map(C.parseAmount);
    f.signed = am.some(a => a < 0) || ty.some(Boolean);
    data.rows.forEach((_, i) => { if (C.noCatNeeded(cs[i], ty[i])) return; const c = cs[i] || 'Chưa có nhóm', x = st.get(c) || { n: 0, plus: 0, minus: 0 }; x.n++; am[i] < 0 ? x.minus++ : x.plus++; st.set(c, x); });
    f.cats = [...st].sort((a, b) => b[1].n - a[1].n);
    f.kinds = Object.fromEntries(f.cats.map(([c]) => [c, f.kinds[c] || (own ? 'sign' : C.guessKind(c)) || (f.signed ? 'sign' : C.looksIncome(c) ? 'in' : 'out')]));
    // Nhóm app không chắc hoặc vay nợ thì luôn hiện, phần còn lại dài quá thì gấp
    f.look = new Set(f.cats.filter(([c, x]) => !f.signed || (!own && C.kindToCheck(c, x))).map(([c]) => c));
    if (f.cats.length - f.look.size < 4) f.look = new Set(f.cats.map(([c]) => c));
    f.ws = [...new Set([...(f.map.wallet < 0 ? [''] : col('wallet')), ...to.filter(Boolean)])];
    const same = w => w && srcs(true).find(s => s.kind !== 'deposit' && s.name.trim().toLowerCase() === w.toLowerCase())?.id;
    f.autoSrc = f.ws.some(w => f.wallets[w] === undefined && same(w)) || f.autoSrc;
    f.wallets = Object.fromEntries(f.ws.map(w => [w, f.wallets[w] ?? (same(w) || '')]));
  };
  // Nguồn mới chỉ ghi vào máy khi bấm Nhập hoặc Gán nguồn
  const isNew = w => f.fresh.has(w) && f.wallets[w] === f.fresh.get(w).id;
  const newSrc = w => { const g = guessSrc(w, ''); if (!f.fresh.has(w)) f.fresh.set(w, { id: uid(), name: w, kind: KIND[g] ? g : g === 'card' ? 'bank' : 'other' }); f.wallets[w] = f.fresh.get(w).id; };
  const newOnes = () => [...new Set(f.ws.filter(isNew).map(w => f.fresh.get(w)))].filter(s => !S.sources.has(s.id));
  /** Hai ví điền cùng một tên mới thì vào chung một nguồn. */
  const walletIds = () => { const l = newOnes(); return Object.fromEntries(Object.entries(f.wallets).map(([w, v]) => { const s = l.find(s => s.id === v); return [w, s ? l.find(x => x.name.trim().toLowerCase() === s.name.trim().toLowerCase()).id : v]; })); };
  const srcErr = () => { for (const s of newOnes()) { const n = s.name.trim(); if (!n) return 'Nhập tên cho nguồn mới'; if (sameSource(n)) return `Đã có nguồn tên ${n}. Chọn nguồn đó trong danh sách, hoặc đổi tên.`; } };
  const srcOps = ids => newOnes().filter(s => ids.has(s.id)).map((s, i) => ['sources', 'put', { ...s, name: s.name.trim(), icon: '', noTotal: false, hidden: false, order: Date.now() + i }]);
  const srcName = id => newOnes().find(s => s.id === id)?.name.trim() ?? srcName0(id);
  const debtRow = t => DEBT[t.type] && !t.person;
  const result = () => {
    const old = txns(), ids = new Map();
    for (const t of old) for (const x of [t.ext, t.ext2]) if (x) ids.set(x, t);
    const r = f.res = C.build(data.rows, { map: f.map, order: f.order, kinds: f.kinds, wallets: walletIds(), seen: new Set(old.flatMap(t => [t.key, t.key2]).filter(Boolean)), seenIds: ids, lines: data.lines, bad: data.bad, extra: extras().filter(c => !f.drop.has(c.i)) });
    f.fix = C.missingSources(r.again, old);
    f.odd = [...data.issues.map(x => ({ line: data.lines[x.i], why: x.why, text: data.rows[x.i].join(' | ').slice(0, 140) })), ...r.issues].sort((a, b) => a.line - b.line);
    f.dups = C.suspects(r.txns, old, r);
    // Có dòng nghi trùng mới thì phải hỏi lại
    if (f.dups.some(d => !f.dupSeen.has(r.txns[d.i].key))) f.dupMode = '';
    f.dupSeen = new Set(f.dups.map(d => r.txns[d.i].key));
    f.skip = new Set([...f.skip].filter(k => f.dupSeen.has(k)));
    f.adjs = r.txns.map((t, i) => ({ i, hint: C.adjustHint(t) })).filter(x => x.hint).sort((a, b) => (a.hint === 'sure' ? 0 : 1) - (b.hint === 'sure' ? 0 : 1));
    for (const x of f.adjs) if (!f.adj.has(r.txns[x.i].key)) f.adj.set(r.txns[x.i].key, x.hint === 'sure');
    f.pair = C.pairTransfers(r.txns, t => t.excl && (C.looksTransfer(t.catName)));
    groupNames();
  };
  const groupNames = () => {
    // File có ghi chú tự động của Money Lover thì chỉ tin mẫu đó. Ghi chú tự gõ ("Mua gạo") không phải tên người.
    const auto = t => C.autoName(t.note, t.type), sure = f.res.txns.some(t => debtRow(t) && auto(t));
    const m = new Map();
    f.res.txns.forEach((t, i) => {
      if (!debtRow(t)) return;
      const n = t.note.trim().toLowerCase(), k = !n || f.split.has(n) ? t.key : 'n:' + t.type + n, g = m.get(k) || { k, n, l: [] };
      g.l.push(i); m.set(k, g);
    });
    f.groups = [...m.values()].sort((a, b) => b.l.length - a.l.length);
    for (const g of f.groups) if (!f.names.has(g.k)) f.names.set(g.k, f.names.get('n:' + f.res.txns[g.l[0]].type + g.n) ?? auto(f.res.txns[g.l[0]]) ?? (sure ? '' : C.nameFromNote(f.res.txns[g.l[0]].note)));
  };
  const blank = () => f.groups.filter(g => !(f.names.get(g.k) || '').trim());
  const final = () => C.assemble(f.res.txns, {
    skip: f.skip, excl: new Set(f.adjs.map(x => f.res.txns[x.i].key).filter(k => f.adj.get(k))),
    names: new Map(f.groups.flatMap(g => g.l.map(i => [f.res.txns[i].key, f.names.get(g.k)]))),
    pairs: f.pair.pairs.filter(([a]) => !f.apart.has(f.res.txns[a].key)),
  });
  const pageOf = (k, l) => l.slice(0, f.show[k] || PAGE), moreBtn = (k, l) => l.length > (f.show[k] || PAGE) ? `<button class="btn alt" data-act="showMore" data-k="${k}">Hiện thêm (còn ${l.length - (f.show[k] || PAGE)})</button>` : '';
  const line = (l, r, val) => `<tr><td>${l}${r ? `<br><span class="sub">${r}</span>` : ''}</td><td>${val}</td></tr>`;
  const fold = (k, title, html, folded = true) => folded ? `<details class="card" data-d="${k}" ${f.open.has(k) ? 'open' : ''}><summary>${title}</summary>${html}</details>` : html;
  const summary = () => {
    const r = f.res, l = f.list, tot = L.monthTotals(l, L.periodOf(today(), 'all')), ds = l.map(t => t.date).sort(), n = v => `<span class="n">${v}</span>`;
    const part = (title, fn) => { const x = l.filter(fn); return x.length ? line(title, `${x.length} khoản`, amt(x.reduce((a, t) => a + t.amount, 0))) : ''; };
    const no = l.filter(t => DEBT[t.type] && !t.person).length, off = l.filter(t => t.excl || (t.type !== 'in' && t.type !== 'out')).length, two = l.filter(t => t.key2).length;
    const facts = [r.dup && line('Đã nhập trước đây, bỏ qua', '', n(r.dup)), f.skip.size && line('Nghi trùng, bạn chọn bỏ qua', '', n(f.skip.size)), r.skipped && line('Thuộc ví không nhập', '', n(r.skipped)), r.errors.length && line('Không nhập được', '', n(r.errors.length))].filter(Boolean).join('');
    const jump = (k, title, sub) => `<button class="row" data-act="jump" data-k="${k}"><span class="grow"><b>${title}</b><span class="sub">${sub}</span></span><span class="chev"></span></button>`;
    const look = [f.dups.length && !f.dupMode && jump('dups', `${f.dups.length} khoản nghi trùng`, 'Phải chọn bỏ qua hay vẫn nhập'), no && jump('names', `${no} khoản vay nợ chưa có tên`, 'Không điền thì gộp chung vào "Chưa rõ tên"'),
      f.adjs.length && jump('adj', `${f.adjs.length} khoản giống điều chỉnh số dư`, `${f.adjs.filter(x => f.adj.get(r.txns[x.i].key)).length} khoản đang không tính vào báo cáo`), r.errors.length && jump('errors', `${r.errors.length} dòng không nhập được`, 'Xem lý do từng dòng'), f.odd.length && jump('odd', `${f.odd.length} dòng app chưa đọc chắc`, 'Xem app đã hiểu thế nào')].filter(Boolean).join('');
    return `<div class="card top"><p class="sub">Sẽ nhập</p><p class="hero n">${l.length} khoản</p><p class="sub">${ds.length ? `${dmy(ds[0])} đến ${dmy(ds.at(-1))}. ` : ''}File có ${data.rows.length} dòng${two ? `, ${two} khoản chuyển tiền ghép từ hai dòng` : ''}.</p>
      <div class="inner"><h2>Tổng trong báo cáo</h2><div class="io"><div><p class="sub"><i class="dot"></i>Tổng thu</p><b>${tint(tot.in)}</b></div><div><p class="sub"><i class="dot out"></i>Tổng chi</p><b>${tint(-tot.out)}</b></div></div></div></div>
    <p class="sub">So hai số này với báo cáo của Money Lover, cùng khoảng ngày.</p>
    ${facts ? `<div class="card"><table class="sum">${facts}</table></div>` : ''}
    ${look ? `<section class="tight"><h2>Nên xem trước khi nhập</h2><div class="card list">${look}</div></section>` : ''}
    ${off ? fold('off', `Không tính vào báo cáo: ${off} khoản`, `<table class="sum">${part('Tiền vào', t => t.excl && t.type === 'in')}${part('Tiền ra', t => t.excl && t.type === 'out')}${part('Chuyển giữa nguồn', t => t.type === 'xfer')}${Object.entries(DEBT).map(([k, d]) => part(d, t => t.type === k)).join('')}</table>`) : ''}
    ${dropText() ? `<p class="sub">${dropText()}</p>` : ''}`;
  };
  /** Còn nợ bao nhiêu theo những khoản sắp nhập, để thấy ngay tên điền có hợp lý không. */
  const debtEnd = l => {
    const ds = L.debts(l).filter(d => d.theyOwe || d.iOwe).sort((a, b) => Math.abs(b.theyOwe) + Math.abs(b.iOwe) - Math.abs(a.theyOwe) - Math.abs(a.iOwe));
    if (!ds.length) return '';
    const say = (v, a, b) => v ? `${v > 0 ? a : b} ${amt(Math.abs(v))}` : '';
    const tb = `<table class="sum">${ds.slice(0, 20).map(d => line(esc(d.name), '', [say(d.theyOwe, 'còn nợ bạn', 'trả dư'), say(d.iOwe, 'bạn còn nợ', 'bạn trả dư')].filter(Boolean).join('<br>'))).join('')}</table>${ds.length > 20 ? `<p class="sub">Và ${ds.length - 20} người khác.</p>` : ''}`;
    return ds.length > 3 ? fold('debt', `Vay nợ còn lại theo file: ${ds.length} người`, tb) : `<div class="card"><h2>Vay nợ còn lại theo file</h2>${tb}</div>`;
  };
  const bar = (next, back = true, err = '') => `${err ? `<p class="err">${err}</p>` : ''}<div class="${back ? 'pair' : ''}">${back ? '<button class="btn alt" data-act="back">Quay lại</button>' : ''}${next}</div>`;
  const goBtn = () => { const wait = f.dups.length && !f.dupMode; return bar(`<button class="btn" data-act="go" ${wait || !f.list.length ? 'disabled' : ''}>Nhập ${f.list.length} khoản</button>`, true, wait ? `Còn ${f.dups.length} khoản nghi trùng chưa chọn. <button class="link" data-act="jump" data-k="dups">Xem</button>` : ''); };
  const retotal = me => { f.list = final(); $('#impSum', me.el).innerHTML = summary(); $('#impDebt', me.el).innerHTML = debtEnd(f.list); $('#impGo', me.el).innerHTML = goBtn(); };
  /** Đề nghị gán nguồn cho khoản cũ còn chưa rõ nguồn. Chỉ làm khi bạn bấm. */
  const fixBox = () => {
    if (!f.fix.length) return '';
    const m = new Map();
    for (const x of f.fix) m.set(x.src, (m.get(x.src) || 0) + 1);
    return `<section class="card stack"><div><h2>${f.fix.length} khoản đã nhập đang chưa rõ nguồn</h2><p class="sub">Lần này bạn đã chọn nguồn cho ví của chúng. Gán luôn nhé? Chỉ đổi nguồn tiền, số dư sẽ tính lại.</p></div><table class="sum">${[...m].map(([s, c]) => line(esc(srcName(s)), '', `${c} khoản`)).join('')}</table><button class="btn" data-act="fillSrc">Gán nguồn cho ${f.fix.length} khoản</button></section>`;
  };
  const about = t => `${dmy(t.date)}${t.wallet ? ' · ' + esc(t.wallet) : ''}${t.note ? ' · ' + esc(t.note) : ''}`;
  const pick = (k, on, title, sub, t) => `<label class="row pick"><input type="checkbox" data-f="${k}" ${on ? 'checked' : ''}><span class="grow"><b>${title}</b><span class="sub">${sub}</span></span>${tint(t.amount, t.type === 'xfer' ? 0 : dirOf(t))}</label>`;
  const all2 = (act, a, b, on) => `<div class="two">${[[a, '1'], [b, '']].map(([n, v]) => `<button class="btn alt" data-act="${act}" data-v="${v}" ${on === v ? 'aria-pressed="true"' : ''}>${n}</button>`).join('')}</div>`;
  const what = t => t.type === 'xfer' ? 'Chuyển tiền' : DEBT[t.type] || esc(t.catName);
  const review = {
    dups: () => f.dups.length ? `<section class="tight" data-sec="dups"><h2>Nghi trùng: ${f.dups.length} khoản</h2><p class="sub">Trong sổ đã có khoản cùng ngày, cùng số tiền và cùng chiều. Đánh dấu là bỏ qua, không nhập khoản đó.</p>${all2('dupAll', 'Bỏ qua hết', 'Vẫn nhập hết', f.dupMode === 'own' ? '-' : f.dupMode === 'skip' ? '1' : f.dupMode === 'add' ? '' : '-')}${fold('dupList', `Xem từng khoản`, `<div class="${f.dups.length > 3 ? '' : 'card '}list">${pageOf('dups', f.dups).map((d, i) => { const t = f.res.txns[d.i]; return pick('s:' + i, f.skip.has(t.key), what(t), `${about(t)}<br>${d.byId ? 'Cùng mã giao dịch, nội dung đã đổi. ' : ''}Trong sổ: ${esc(label(d.old))}, ${dmy(d.old.date)}, ${amt(d.old.amount)}${d.old.note ? ' · ' + esc(d.old.note) : ''}`, t); }).join('')}</div>${moreBtn('dups', f.dups)}`, f.dups.length > 3)}</section>` : '',
    adj: () => f.adjs.length ? `<section class="tight" data-sec="adj"><h2>Giống điều chỉnh số dư: ${f.adjs.length} khoản</h2><p class="sub">Đánh dấu là không tính vào báo cáo. App đã đánh dấu sẵn ${f.adjs.filter(x => x.hint === 'sure').length} khoản ghi rõ là điều chỉnh số dư.</p>${all2('adjAll', 'Đánh dấu hết', 'Bỏ hết', '-')}${fold('adjList', 'Xem từng khoản', `<div class="${f.adjs.length > 3 ? '' : 'card '}list">${pageOf('adj', f.adjs).map((x, i) => { const t = f.res.txns[x.i]; return pick('a:' + i, f.adj.get(t.key), what(t), about(t), t); }).join('')}</div>${moreBtn('adj', f.adjs)}`, f.adjs.length > 3)}</section>` : '',
    names: () => f.groups.length ? `<section class="tight" data-sec="names"><h2>Tên người vay nợ</h2><p class="sub">File không có tên cho ${f.groups.reduce((a, g) => a + g.l.length, 0)} khoản. Tên điền sẵn là app lấy từ ghi chú, bạn sửa lại nếu sai.</p>${f.groups.length > 1 ? `<div class="card tight">${field('Điền một tên cho nhiều khoản', `<input data-f="bulk" value="${esc(f.bulk)}" placeholder="Nhập tên" autocomplete="off">`)}<button class="btn alt" data-act="nameAll" data-v="1">Điền cho tất cả ${f.groups.reduce((a, g) => a + g.l.length, 0)} khoản</button><button class="btn alt" data-act="nameAll" data-v="">Chỉ điền cho khoản chưa có tên</button><button class="link" data-act="nameReset">Lấy lại tên từ ghi chú</button></div>` : ''}<div id="impDebt">${debtEnd(f.list)}</div>${fold('nameList', `Sửa tên theo từng ghi chú (${f.groups.length})`, `<div class="${f.groups.length > 3 ? '' : 'card '}stack">${pageOf('names', f.groups).map((g, i) => { const l = g.l.map(j => f.res.txns[j]), t = l[0], total = l.reduce((a, x) => a + x.amount, 0); return `<div class="tight">${field(`${t.note ? `"${esc(t.note)}"` : 'Không có ghi chú'}`, `<input data-f="n:${i}" value="${esc(f.names.get(g.k))}" placeholder="Nhập tên" autocomplete="off">`)}<p class="sub">${[...new Set(l.map(x => DEBT[x.type]))].join(', ')} · ${l.length > 1 ? l.length + ' khoản, ' : dmy(t.date) + ' · '}${amt(total)}</p>${l.length > 1 ? `<div><button class="link" data-act="split" data-i="${i}">Tách riêng từng khoản</button></div>` : ''}</div>`; }).join('')}</div>${moreBtn('names', f.groups)}`, f.groups.length > 3)}</section>` : `<div id="impDebt">${debtEnd(f.list)}</div>`,
    pairs: () => {
      const p = f.pair, T = f.res.txns, lost = [p.noSource.length ? `${p.noSource.length} cặp chưa ghép được vì ví chưa chọn nguồn tiền ở bước trước.` : '', p.unsure.length ? `${p.unsure.length} dòng có nhiều cách ghép nên app không tự ghép.` : '', p.single.length ? `${p.single.length} dòng chuyển tiền không có dòng khớp ở ví kia.` : ''].filter(Boolean);
      if (!p.pairs.length && !lost.length) return '';
      const left = [...p.noSource.flat(), ...p.unsure, ...p.single];
      return `<section class="tight"><h2>Chuyển tiền giữa các ví</h2>${p.pairs.length ? `<p class="sub">${p.pairs.length} cặp dòng chuyển ra và chuyển vào sẽ thành một khoản Chuyển. Bỏ đánh dấu cặp nào không đúng.</p>${all2('pairAll', 'Ghép hết', 'Không ghép', '-')}${fold('pairList', 'Xem từng cặp', `<div class="${p.pairs.length > 3 ? '' : 'card '}list">${pageOf('pairs', p.pairs).map(([a, b], i) => pick('p:' + i, !f.apart.has(T[a].key), `${esc(srcName(T[a].src))} → ${esc(srcName(T[b].src))}`, `${dmy(T[a].date)}${[...new Set([T[a].note, T[b].note])].filter(Boolean).map(x => ' · ' + esc(x)).join('')}`, { type: 'xfer', amount: T[a].amount })).join('')}</div>${moreBtn('pairs', p.pairs)}`, p.pairs.length > 3)}` : ''}
      ${lost.length ? `<div class="note plain">${lost.join('<br>')} Các dòng này giữ thành khoản riêng, không tính vào báo cáo.</div><details class="card" data-d="left" ${f.open.has('left') ? 'open' : ''}><summary>Xem ${left.length} dòng chưa ghép</summary>${left.slice(0, 100).map(i => `<p>${what(T[i])} ${tint(T[i].amount, dirOf(T[i]))}<br><span class="sub">${about(T[i])}</span></p>`).join('')}${left.length > 100 ? '<p class="sub">Chỉ hiện 100 dòng đầu.</p>' : ''}</details>` : ''}</section>`;
    },
  };
  const listOf = (k, title, l) => l.length ? `<details class="card" data-d="${k}" data-sec="${k}" ${f.open.has(k) ? 'open' : ''}><summary>${l.length} ${title}</summary>${l.slice(0, 100).map(e => `<p>Dòng ${e.line} trong file: ${esc(e.why)}<br><span class="sub">${esc(e.text)}</span></p>`).join('')}${l.length > 100 ? '<p class="sub">Chỉ hiện 100 dòng đầu.</p>' : ''}</details>` : '';
  const views = {
    1: () => {
      const neat = tidy(), need = ['date', 'amount', 'cat'].filter(k => f.map[k] < 0), ds = col('date').filter(Boolean), ex = extras();
      const say = d => d ? `ngày ${+d.slice(8)} tháng ${+d.slice(5, 7)}` : 'không đọc được';
      const read = o => { const l = ds.map(d => C.parseDate(d, o)).filter(Boolean).sort(); return l.length ? `${esc(ds[0])} là ${say(C.parseDate(ds[0], o))}. Cả file: ${dmy(l[0])} đến ${dmy(l.at(-1))}${l.length < ds.length ? `, ${ds.length - l.length} dòng không đọc được` : ''}` : 'Không đọc được ngày nào'; };
      return `<p><b>${esc(name)}</b><br><span class="sub">${data.rows.length} dòng. ${neat ? 'App đã nhận ra các cột. Xem qua ví dụ rồi tiếp tục.' : 'Xem từng mục đã lấy đúng cột chưa.'}</span></p>${data.issues.length || data.bad.size ? `<div class="note">${data.issues.length + data.bad.size} dòng viết lệch khuôn, ví dụ ghi chú xuống dòng. Bước cuối có danh sách để bạn kiểm tra.</div>` : ''}
      ${neat ? `<div class="card tight"><table class="sum cols">${Object.entries(FIELDS).filter(([k]) => f.map[k] >= 0).map(([k, n]) => line(n, '', `<span class="sub">${esc(col(k).find(Boolean)?.slice(0, 60) || 'cột trống')}</span>`)).join('')}</table>${f.map.wallet < 0 ? '<p class="sub">File không có cột ví.</p>' : ''}<p class="sub">${read(f.order)}</p></div><button class="btn alt" data-act="editCols">Sửa cột</button>` : ''}
      ${neat ? '' : `<div class="card stack">${Object.entries(FIELDS).filter(([k]) => k !== 'dst' || own).map(([k, n]) => `<div>${field(n + (['date', 'amount', 'cat'].includes(k) ? '' : ' (không bắt buộc)'), `<select data-f="c:${k}">${opts([['-1', 'Không có'], ...data.head.map((h, i) => [String(i), h || 'Cột ' + (i + 1)])], String(f.map[k]))}</select>`)}${f.map[k] >= 0 ? `<p class="sub">Ví dụ: ${esc(col(k).filter(Boolean).slice(0, 2).join('; ').slice(0, 90)) || 'cột trống'}</p>` : ''}</div>`).join('')}</div>`}
      ${ex.length ? `<section class="tight"><h2>Cột khác trong file</h2><p class="sub">App không có ô riêng cho các cột này. Đánh dấu thì app chép vào ghi chú.</p><div class="card list">${ex.map(c => `<label class="row pick"><input type="checkbox" data-f="x:${c.i}" ${f.drop.has(c.i) ? '' : 'checked'}><span class="grow"><b>${esc(c.name)}</b><span class="sub">${c.ex.length} dòng có dữ liệu. Ví dụ: ${esc(c.ex[0].slice(0, 60))}</span></span></label>`).join('')}</div><p class="err" id="impDrop">${dropText()}</p></section>` : ''}
      ${f.map.date < 0 || neat ? '' : f.sure ? `<div class="card tight">${field('Kiểu ngày', `<select data-f="order" data-re>${opts(ORDER, f.order)}</select>`)}<p class="sub">${read(f.order)}</p></div>` : `<section class="tight"><h2>Chọn kiểu ngày</h2><div class="note">${f.mixed ? 'File lẫn cả hai kiểu ngày. Chọn sai thì một phần giao dịch bị đảo ngày với tháng.' : 'Trong file không có ngày nào đủ để phân biệt ngày với tháng, nên app không tự đoán.'}</div>${ORDER.map(([v, n]) => `<button class="btn alt choice" data-act="set" data-k="order" data-v="${v}" aria-pressed="${f.order === v}"><b>${n}</b><span class="sub">${read(v)}</span></button>`).join('')}</section>`}`;
    },
    2: () => {
      const own2 = srcs(true).filter(s => s.kind !== 'deposit').map(s => [s.id, s.name]), many = f.ws.length > 1, left = f.ws.filter(w => w && !f.wallets[w]);
      const kind = ([c, x], i) => field(`${esc(c)} (${x.n} khoản)`, `<select data-f="k:${i}">${opts(Object.entries(CKIND).filter(([k]) => k !== 'sign' || f.signed), f.kinds[c])}</select>`), rows = f.cats.map((x, i) => [x[0], kind(x, i)]), show = rows.filter(([c]) => f.look.has(c)), rest = rows.filter(([c]) => !f.look.has(c));
      return `<section class="tight"><h2>Tiền này thuộc nguồn nào?</h2>${f.autoSrc ? '<p class="sub">Ví trùng tên với nguồn tiền trong app đã được chọn sẵn.</p>' : ''}${left.length ? `<button class="btn alt" data-act="newSrcAll">${left.length > 1 ? `Tạo nguồn mới cho ${left.length} ví` : `Tạo nguồn mới: ${esc(left[0])}`}</button>` : ''}
      <div class="card stack">${f.ws.map((w, i) => `<div class="tight">${field(w ? 'Ví: ' + esc(w) : many ? 'Giao dịch không ghi ví' : 'Tất cả giao dịch', `<select data-f="w:${i}">${opts([['', 'Chưa rõ nguồn'], ['new', w ? `Tạo nguồn mới: ${w}` : 'Tạo nguồn mới'], ...own2, ...(many ? [['skip', 'Không nhập ví này']] : [])], isNew(w) && !S.sources.has(f.wallets[w]) ? 'new' : f.wallets[w])}</select>`)}${isNew(w) && !S.sources.has(f.wallets[w]) ? `<div class="two">${field('Tên nguồn mới', `<input data-f="N:${i}" autocomplete="off" placeholder="Ví dụ: Tiền mặt" value="${esc(f.fresh.get(w).name)}">`)}${field('Loại', `<select data-f="K:${i}">${opts(Object.entries(KIND), f.fresh.get(w).kind)}</select>`)}</div>` : ''}</div>`).join('')}</div>
      ${newOnes().length ? '<div class="note plain">Nguồn mới sẽ hiện số dư "Chưa rõ" cho tới khi bạn đếm tiền lần đầu.</div>' : ''}${f.ws.some(w => !f.wallets[w]) ? '<p class="sub">Để "Chưa rõ nguồn" thì khoản vẫn có trong sổ và báo cáo, chỉ không tính vào số dư. Sau này nhập lại file để gán nguồn cũng được.</p>' : ''}</section>
      <section class="tight"><h2>Loại của từng nhóm</h2>${f.signed ? rest.length ? `<p class="sub">${show.length ? 'Bạn xem lại các nhóm dưới đây. ' : ''}${show.length ? 'Nhóm còn lại' : 'Các nhóm'} app xếp theo số tiền: số âm là chi, còn lại là thu.</p>` : '' : '<div class="note">Số tiền trong file không có dấu trừ, nên app phải đoán nhóm nào là thu, nhóm nào là chi. Bạn kiểm tra kỹ từng dòng.</div>'}${show.length ? `<div class="card stack">${show.map(x => x[1]).join('')}</div>` : ''}${rest.length ? fold('cats', `Xem ${rest.length} nhóm ${show.length ? 'còn lại' : ''}`, `<div class="stack">${rest.map(x => x[1]).join('')}</div>`) : ''}</section>`;
    },
    3: () => {
      f.list = final();
      return `${fixBox()}<div id="impSum" class="stack">${summary()}</div>
      ${review.dups()}${review.names()}${review.adj()}${review.pairs()}${listOf('errors', 'dòng không nhập được', f.res.errors)}${listOf('odd', 'dòng app chưa đọc chắc', f.odd)}
      ${f.list.length ? `<section class="tight"><h2>Xem thử ba khoản đầu</h2><div class="card list">${f.list.slice(0, 3).map(t => `<div class="row"><span class="grow"><b>${what(t)}</b><span class="sub">${dmy(t.date)} · ${esc(srcName(t.src))}${t.person ? ' · ' + esc(t.person) : ''}${t.note ? ' · ' + esc(t.note) : ''}</span></span>${tint(t.amount, t.type === 'xfer' ? 0 : dirOf(t))}</div>`).join('')}</div></section>` : ''}`;
    },
  };
  const bars = {
    1: () => { const need = ['date', 'amount', 'cat'].filter(k => f.map[k] < 0); return bar(`<button class="btn" data-act="next" ${need.length || !f.order ? 'disabled' : ''}>Tiếp tục</button>`, false, need.length ? `Còn thiếu cột: ${need.map(k => FIELDS[k]).join(', ')}` : f.order ? '' : 'Chọn kiểu ngày để tiếp tục.'); },
    2: () => bar('<button class="btn" data-act="next">Xem trước</button>'), 3: goBtn,
  };
  let busy = false;
  const box = sheet({
    title: own ? 'Nhập từ file CSV' : 'Nhập từ Money Lover', f, view: () => `<div class="stack">${views[f.step]()}</div><div id="impGo" class="gobar">${bars[f.step]()}</div>`,
    change: (f, k, me, e) => {
      const i = +k.slice(2), v = f[k], T = f.res?.txns;
      if (k[1] !== ':') return;
      if (k[0] === 'n') { f.names.set(f.groups[i].k, v); if (e.type === 'change') retotal(me); return; }
      if (k[0] === 'N') { f.fresh.get(f.ws[i]).name = v; return; }
      if (e.type !== 'change') return;
      if (k[0] === 'K') f.fresh.get(f.ws[i]).kind = v;
      const put = (set, key, on) => on ? set.add(key) : set.delete(key);
      if (k[0] === 'c') { f.map[k.slice(2)] = +v; data = C.parseCSV(text, f.map); if (k === 'c:date') setOrder(); me.draw(); }
      if (k[0] === 'x') { put(f.drop, i, !v); $('#impDrop', me.el).innerHTML = dropText(); }
      if (k[0] === 'w') { v === 'new' ? newSrc(f.ws[i]) : f.wallets[f.ws[i]] = v; me.draw(); }
      if (k[0] === 'k') f.kinds[f.cats[i][0]] = v;
      if (k[0] === 's') { put(f.skip, T[f.dups[i].i].key, v); f.dupMode = 'own'; me.el.querySelectorAll('[data-act=dupAll]').forEach(b => b.removeAttribute('aria-pressed')); retotal(me); }
      if (k[0] === 'a') { f.adj.set(T[f.adjs[i].i].key, v); retotal(me); }
      if (k[0] === 'p') { put(f.apart, T[f.pair.pairs[i][0]].key, !v); retotal(me); }
    },
    acts: {
      editCols: (_, me) => { f.edit = true; me.draw(); me.el.scrollTop = 0; },
      newSrcAll: (_, me) => { f.ws.filter(w => w && !f.wallets[w]).forEach(newSrc); me.draw(); },
      jump: ({ k }, me) => {
        const to = me.el.querySelector(`[data-sec="${k}"]`);
        if (to?.tagName === 'DETAILS') to.open = true;
        to?.scrollIntoView({ block: 'start' });
      },
      fillSrc: async (_, me) => {
        if (busy) return;
        busy = true;
        const n = f.fix.length, ops = [...srcOps(new Set(f.fix.map(x => x.src))), ...f.fix.map(x => ['txns', 'put', { ...x.t, src: x.src }])], back = invert(ops), ids = walletIds(), again = () => { if (sheets.includes(me) && f.step === 3) { result(); me.draw(); } };
        const ok = await save(ops);
        busy = false;
        if (!ok) return;
        for (const w of f.ws) if (isNew(w) && ids[w] !== f.wallets[w]) { f.fresh.set(w, [...f.fresh.values()].find(s => s.id === ids[w])); f.wallets[w] = ids[w]; }
        again();
        toast(`Đã gán nguồn cho ${n} khoản`, 'Hoàn tác', async () => { if (!busy && await save(back)) again(); });
      },
      next: (_, me) => { const err = f.step === 2 && srcErr(); if (err) return toast(err); $('#toast')?.remove(); f.step++; f.step === 2 ? step2() : result(); me.draw(); me.el.scrollTop = 0; where(); },
      back: (_, me) => { f.step--; me.draw(); me.el.scrollTop = 0; where(); },
      showMore: (d, me) => { f.show[d.k] = (f.show[d.k] || PAGE) + 100; me.draw(); },
      dupAll: (d, me) => { f.dupMode = d.v ? 'skip' : 'add'; f.skip = new Set(d.v ? f.dupSeen : []); me.draw(); },
      adjAll: (d, me) => { for (const x of f.adjs) f.adj.set(f.res.txns[x.i].key, !!d.v); me.draw(); },
      pairAll: (d, me) => { f.apart = new Set(d.v ? [] : f.pair.pairs.map(([a]) => f.res.txns[a].key)); me.draw(); },
      nameAll: (d, me) => {
        const n = f.bulk.trim(), l = d.v ? f.groups : blank();
        if (!n) return toast('Nhập tên trước đã');
        if (!l.length) return toast('Khoản nào cũng có tên rồi');
        for (const g of l) f.names.set(g.k, n);
        me.draw(); toast(`Đã điền ${n} cho ${l.reduce((a, g) => a + g.l.length, 0)} khoản`);
      },
      nameReset: (_, me) => { f.names.clear(); groupNames(); me.draw(); toast('Đã lấy lại tên từ ghi chú'); },
      split: (d, me) => { f.split.add(f.groups[+d.i].n); groupNames(); me.draw(); },
      go: async (_, me) => {
        if (busy || (f.dups.length && !f.dupMode)) return;
        busy = true;
        const list = final(), made = srcOps(new Set(list.flatMap(t => [t.src, t.dst]))), batch = uid(), ops = [...made], ids = new Map(all('cats').map(c => [c.kind + c.name.toLowerCase(), c.id])), T0 = Date.now();
        list.forEach(({ catName: cn, person, ...t }, i) => {
          const x = { ...t, id: uid(), t: T0 + i, imp: batch };
          if (person) x.person = person;
          if (t.type === 'in' || t.type === 'out') {
            const k = t.type + cn.toLowerCase();
            if (!ids.has(k)) { const c = { id: uid(), name: cn, kind: t.type }; ids.set(k, c.id); ops.push(['cats', 'put', c]); }
            x.cat = ids.get(k);
          } else { x.person = person || ''; x.excl = false; }
          ops.push(['txns', 'put', x]);
        });
        ops.push(setMeta('imports', [...meta('imports', []), { id: batch, name, date: today(), n: list.length, ...(made.length && { srcs: made.map(x => x[2].id) }) }]));
        const n = list.length, ok = await save(ops);
        busy = false;
        if (ok) { U.month = L.monthOf(list.map(t => t.date).sort().at(-1)); U.per = null; U.tab = 'book'; U.calDay = ''; me.close(); render(); toast(made.length ? [`Đã nhập ${n} khoản, tạo ${made.length} nguồn tiền`, 'Đếm tiền để có số dư'] : `Đã nhập ${n} khoản`); }
      },
    },
  });
  const where = () => { let x = $('.bar h2 small', box.el); if (!x) { x = document.createElement('small'); $('.bar h2', box.el).append(x); } x.textContent = `Bước ${f.step} trên 3`; };
  where();
  // Từ bước 2 thì hỏi trước khi đóng. Bắt ở pha đi xuống vì sheet đóng luôn các màn không có nút Lưu.
  const stop = async e => { if (f.step < 2 || (e.type === 'click' && !e.target.closest('[data-act=close]'))) return; e.preventDefault(); e.stopImmediatePropagation(); if (!busy && await ask('Dừng nhập? Các lựa chọn vừa rồi sẽ mất.', 'Dừng', 'Nhập tiếp')) box.close(); };
  box.el.addEventListener('click', stop, true); box.el.addEventListener('cancel', stop, true);
  box.el.addEventListener('toggle', e => { const k = e.target.dataset?.d; if (k) e.target.open ? f.open.add(k) : f.open.delete(k); }, true);
}
export const importsView = () => sheet({
  title: 'Các lần đã nhập', live: true,
  view: () => `<div class="card list">${meta('imports', []).map(b => `<div class="row"><span class="grow"><b>${esc(b.name)}</b><span class="sub">${dmy(b.date)} · ${b.n} khoản</span></span><button class="link" data-act="undoImport" data-id="${esc(b.id)}">Hoàn tác</button></div>`).join('') || empty('Chưa nhập file nào.')}</div>`,
  acts: { undoImport: async d => {
    const l = txns().filter(t => t.imp === d.id), rest = txns().filter(t => t.imp !== d.id), uses = id => [...rest, ...all('recurring')].some(t => t.src === id || t.dst === id) || all('counts').some(c => id in c.items) || all('budgets').some(b => b.src === id);
    // Nguồn tạo lúc nhập mà chưa dùng vào việc gì khác thì bỏ theo
    const gone = (meta('imports', []).find(b => b.id === d.id)?.srcs || []).filter(id => S.sources.has(id) && !uses(id));
    if (confirm(`Xoá ${l.length} khoản của lần nhập này, kể cả những khoản bạn đã sửa sau đó?${gone.length ? ` Nguồn tiền tạo lúc nhập cũng bị xoá: ${gone.map(srcName0).join(', ')}.` : ''}`)) await save([...l.map(t => ['txns', 'del', t.id]), ...giveBack(l).ops, ...gone.map(id => ['sources', 'del', id]), setMeta('imports', meta('imports', []).filter(b => b.id !== d.id))]);
  } },
});
Object.assign(ACT, {
  import: importCSV, imports: importsView,
});
