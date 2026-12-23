import * as L from './logic.js';
import { S, uid, meta } from './db.js';
import { $, esc, money, dmy, today, amt, U, txns, counts, srcs, isSaving, srcName, cats, newest, toast, save, sheet, moneyIn, field, empty, txRow, PAGES, ACT, render, plain, listSheet } from './core.js';
import { txForm } from './tx.js';

export const openDiffs = () => counts().flatMap(c => Object.keys(c.items).filter(s => S.sources.has(s)).map(s => ({ c, s, r: L.reconcile(txns(), counts(), c, s) }))).filter(x => x.r.status === 'diff').sort((a, b) => a.c.date < b.c.date ? 1 : -1);
export const dueCount = () => srcs().length ? L.countDue(meta('countDay'), counts(), today(), meta('countSince'), srcs()) : null;
/** Tên các nguồn còn phải đếm cho hạn đó, ví dụ: Tiền mặt, Momo. */
export const dueNames = due => { const l = L.countLeft(due, counts(), srcs()).map(s => s.name); return l.length > 4 ? `${l.slice(0, 3).join(', ')} và ${l.length - 3} nguồn khác` : l.join(', '); };
export const TAG = r => r.status === 'first' ? '<span class="tag first">Mốc đầu</span>' : r.status === 'ok' ? '<span class="tag ok">✓ Khớp</span>' : `<span class="tag ${r.status}">${r.status === 'diff' ? '! ' : ''}${r.diff > 0 ? 'Dư' : 'Thiếu'} <span class="n">${money(Math.abs(r.diff))}</span>${r.status === 'kept' ? ' · đã để đó' : ''}</span>`;
/** Mốc đầu của mục tiêu và sổ tiết kiệm do app tự ghi, không phải số bạn đếm: không hiện ở đây và không mất khi sửa hay xoá mốc. */
const saved = c => Object.entries(c?.items || {}).filter(([s]) => isSaving(S.sources.get(s) || {}));
const shownIn = c => Object.keys(c.items).filter(s => S.sources.has(s) && !isSaving(S.sources.get(s)));
export function countPage() {
  const cs = counts().filter(c => shownIn(c).length).sort((a, b) => a.date < b.date ? 1 : -1), due = dueCount();
  if (!srcs(true).length) return `<h1>Đối soát</h1><div class="card stack"><p>Thêm nguồn tiền trước, rồi nhập số đã đếm ở từng mốc ngày.</p><button class="btn" data-act="source">Thêm nguồn tiền</button></div>`;
  return `<h1>Đối soát</h1><div class="card top tight"><p>${meta('countDay') ? `Đếm hằng tháng vào ${meta('countDay') === 31 ? 'ngày cuối tháng' : 'ngày ' + meta('countDay')}.` : 'Chưa chọn ngày đếm hằng tháng.'} Số đếm là số cuối ngày.</p>${due ? `<p>Còn phải đếm: <b>${esc(dueNames(due))}</b></p>` : ''}<button class="btn" data-act="count" ${due ? `data-date="${due}"` : ''}>${due ? `Nhập số đếm ngày ${dmy(due)}` : 'Đếm tiền'}</button></div>
  ${cs.map(c => `<section class="card list"><div class="day head"><h2>${dmy(c.date)}</h2><button class="link" data-act="count" data-date="${c.date}">Sửa số đếm</button></div>${shownIn(c).map(s => { const r = L.reconcile(txns(), counts(), c, s); return `<button class="row" data-act="recon" data-id="${esc(c.id)}" data-src="${esc(s)}"><span class="grow"><b>${esc(srcName(s))}</b>${TAG(r)}</span><span class="n chev">${money(r.actual)}</span></button>`; }).join('')}</section>`).join('') || empty('Chưa có mốc đếm nào.')}`;
}
export function countForm(date) {
  const f = { date: date || today() };
  const loadDate = () => { for (const s of srcs(true).filter(s => !isSaving(s))) f['v:' + s.id] = counts().find(c => c.date === f.date)?.items[s.id] ?? null; };
  loadDate();
  const line = s => {
    const v = f['v:' + s.id], e = f.date && L.expectedAt(txns(), counts(), s.id, f.date);
    if (v == null) return 'Để trống nếu không đếm nguồn này';
    if (!e) return 'Sẽ thành mốc đầu của nguồn này';
    const d = v - e.expected;
    return `Theo sổ ${amt(e.expected)} · ${d === 0 ? '<span class="tag ok">✓ khớp</span>' : `<span class="tag diff">! ${d > 0 ? 'dư' : 'thiếu'} ${amt(Math.abs(d))}</span>`}`;
  };
  const list = () => srcs(true).filter(s => !isSaving(s) && (!s.hidden || f['v:' + s.id] != null));
  const rows = () => `${list().map(s => `<div class="f"><span>${esc(s.name)}</span>${moneyIn('v:' + s.id, f['v:' + s.id], { signed: true, name: 'Số thực tế của ' + s.name })}<div class="sub" data-line="${esc(s.id)}">${line(s)}</div></div>`).join('')}
      ${counts().some(c => c.date === f.date && shownIn(c).length) ? '<button class="btn bad" data-act="del">Xoá mốc đếm này</button>' : ''}`;
  sheet({
    title: 'Đếm tiền', f,
    change: (f, k, me) => {
      if (k === 'date' && f.date) { loadDate(); $('#counts', me.el).innerHTML = rows(); }
      if (k.startsWith('v:')) { const id = k.slice(2), p = me.el.querySelector(`[data-line="${CSS.escape(id)}"]`); if (p) p.innerHTML = line(S.sources.get(id)); }
    },
    view: f => `<div class="stack">${field('Ngày đếm', `<input type="date" data-f="date" max="${today()}" value="${esc(f.date)}">`)}
      <div class="note plain">Nhập số có vào cuối ngày này. Mọi khoản ghi trong ngày được coi là đã nằm trong số đếm.</div>
      <div id="counts" class="stack">${rows()}</div></div>`,
    acts: { del: async (_, me) => { const c = counts().find(c => c.date === f.date); if (!confirm(`Xoá mốc đếm ${dmy(f.date)}? Số dư sẽ tính lại từ mốc trước đó.`)) return; const own = saved(c); if (await save([own.length ? ['counts', 'put', { id: c.id, date: c.date, items: Object.fromEntries(own) }] : ['counts', 'del', c.id]])) { me.close(); toast('Đã xoá mốc đếm', 'Hoàn tác', () => save([['counts', 'put', c]])); } } },
    save: async f => {
      if (!f.date) return 'Chọn ngày đếm';
      if (f.date > today()) return 'Không đếm cho ngày chưa tới';
      const old = counts().find(c => c.date === f.date), items = {};
      for (const s of srcs(true)) if (f['v:' + s.id] != null) items[s.id] = f['v:' + s.id];
      if (!Object.keys(items).length) return 'Nhập số của ít nhất một nguồn';
      Object.assign(items, Object.fromEntries(saved(old)));
      if (!await save([['counts', 'put', { ...(old || { id: uid(), date: f.date }), items }]])) return false;
      U.tab = 'count'; render(); scrollTo(0, 0);
      const n = openDiffs().filter(x => x.c.date === f.date).length;
      const due = dueCount(), rest = due ? ` Còn phải đếm: ${dueNames(due)}.` : '';
      setTimeout(() => toast((n ? `Đã lưu mốc ${dmy(f.date)}. ${n} nguồn bị lệch.` : `Đã lưu mốc ${dmy(f.date)}. Không có nguồn nào lệch.`) + rest));
    },
  });
}
export function reconView({ id, src }) {
  sheet({
    title: srcName(src), live: true,
    view: () => {
      const c = S.counts.get(id);
      if (!c || !Number.isFinite(c.items[src])) return empty('Mốc đếm này đã bị xoá.');
      const r = L.reconcile(txns(), counts(), c, src);
      if (r.status === 'first') return `<div class="stack"><div class="card top"><p class="sub">Mốc đầu, cuối ngày ${dmy(c.date)}</p><p class="hero n">${money(r.actual)}</p></div><p class="sub">Đây là số dư khởi điểm nên chưa có gì để so. Từ mốc sau, app sẽ lấy số này cộng trừ các khoản thu chi rồi so với số bạn đếm.</p></div>`;
      const row = (n, v) => v ? `<tr><td>${n}</td><td>${amt(v, true)}</td></tr>` : '';
      const l = txns().filter(t => (t.src === src || t.dst === src) && t.date > r.base.date && t.date <= c.date).sort(newest);
      return `<div class="stack"><div class="card eq"><table class="sum"><tr><td>Đếm được ${dmy(r.base.date)}</td><td>${amt(r.base.items[src])}</td></tr>${row('Thu', r.flow.in)}${row('Chi', r.flow.out)}${row('Chuyển giữa nguồn', r.flow.xfer)}${row('Vay nợ', r.flow.debt)}
        <tr class="line"><td>Phải có</td><td>${amt(r.expected)}</td></tr><tr><td>Đếm được ${dmy(c.date)}</td><td>${amt(r.actual)}</td></tr><tr class="line res ${r.status}"><td>${r.diff === 0 ? '✓ ' : '! '}${r.diff === 0 ? 'Khớp' : r.diff > 0 ? 'Dư' : 'Thiếu'}</td><td>${amt(Math.abs(r.diff))}</td></tr></table></div>
        ${r.unknown && r.diff ? `<div class="note">Trong kỳ có ${r.unknown} khoản chưa rõ nguồn. Chúng chưa được tính vào đây và có thể là lý do bị lệch.<br><button class="link" data-act="unknown">Xem các khoản đó</button></div>` : ''}
        ${r.status === 'diff' ? `<div class="tight"><button class="btn" data-act="missing">Ghi khoản bị quên</button><button class="btn alt" data-act="adjust">Tạo khoản Chênh lệch ${money(Math.abs(r.diff))}</button><button class="btn alt" data-act="keep">Để đó</button></div>` : ''}
        ${r.status === 'kept' ? '<div class="note plain">Bạn đã chọn để đó. Kỳ sau vẫn tính tiếp từ số đã đếm.<br><button class="link" data-act="unkeep">Mở lại để xử lý</button></div>' : ''}
        <section class="tight"><h2>Các khoản trong kỳ</h2><div class="card list">${l.map(t => txRow(t, true)).join('') || empty('Không có khoản nào.')}</div></section></div>`;
    },
    acts: {
      unknown: () => listSheet('Chưa rõ nguồn', () => { const c = S.counts.get(id), r = L.reconcile(txns(), counts(), c, src); return r.base ? txns().filter(t => !t.src && t.date > r.base.date && t.date <= c.date) : []; }),
      missing: () => { const c = S.counts.get(id), r = L.reconcile(txns(), counts(), c, src); txForm({ type: r.diff > 0 ? 'in' : 'out', amount: Math.abs(r.diff), src, date: c.date, has: true }); },
      adjust: async () => {
        const c = S.counts.get(id), r = L.reconcile(txns(), counts(), c, src), type = r.diff > 0 ? 'in' : 'out';
        if (r.status !== 'diff') return;
        const cat = { id: 'adj-' + type, name: 'Chênh lệch', kind: type }, t = { id: uid(), t: Date.now(), type, amount: Math.abs(r.diff), src, cat: cat.id, date: c.date, note: `Điều chỉnh theo số đếm ${dmy(c.date)}`, excl: false };
        if (await save([...(S.cats.has(cat.id) ? [] : [['cats', 'put', cat]]), ['txns', 'put', t]])) toast('Đã tạo khoản Chênh lệch', 'Hoàn tác', () => save([['txns', 'del', t.id]]));
      },
      keep: () => { const c = S.counts.get(id); save([['counts', 'put', { ...c, kept: { ...c.kept, [src]: L.reconcile(txns(), counts(), c, src).diff } }]]); },
      unkeep: () => { const c = S.counts.get(id), kept = { ...c.kept }; delete kept[src]; save([['counts', 'put', { ...c, kept }]]); },
    },
  });
}
PAGES.count = countPage;
Object.assign(ACT, {
  count: d => countForm(d.date), recon: reconView,
});
