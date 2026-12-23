import * as L from './logic.js';
import { S, uid, meta } from './db.js';
import { $, esc, money, dmy, today, amt, txns, counts, srcs, isSaving, srcName, newest, toast, save, sheet, moneyIn, field, empty, txRow, sheets, MARK, ACT, listSheet } from './core.js';
import { txForm } from './tx.js';

export const openDiffs = () => counts().flatMap(c => Object.keys(c.items).filter(s => S.sources.has(s)).map(s => ({ c, s, r: L.reconcile(txns(), counts(), c, s) }))).filter(x => x.r.status === 'diff').sort((a, b) => a.c.date < b.c.date ? 1 : -1);
export const dueCount = () => srcs().length ? L.countDue(meta('countDay'), counts(), today(), meta('countSince'), srcs()) : null;
/** Tên các nguồn còn phải đếm cho hạn đó, ví dụ: Tiền mặt, Momo. */
export const dueNames = due => { const l = L.countLeft(due, counts(), srcs()).map(s => s.name); return l.length > 4 ? `${l.slice(0, 3).join(', ')} và ${l.length - 3} nguồn khác` : l.join(', '); };
export const TAG = r => r.status === 'first' ? '<span class="tag first">Số dư lúc bắt đầu</span>' : r.status === 'ok' ? '<span class="tag ok">✓ Khớp</span>' : `<span class="tag ${r.status}">${r.status === 'diff' ? '! ' : ''}${r.diff > 0 ? 'Dư' : 'Thiếu'} <span class="n">${money(Math.abs(r.diff))}</span>${r.status === 'kept' ? ' · đã để đó' : ''}</span>`;
/** Mốc đầu của mục tiêu và sổ tiết kiệm do app tự ghi, không phải số bạn đếm: không hiện ở đây và không mất khi sửa hay xoá mốc. */
const saved = c => Object.entries(c?.items || {}).filter(([s]) => isSaving(S.sources.get(s) || {}));
const shownIn = c => Object.keys(c.items).filter(s => S.sources.has(s) && !isSaving(S.sources.get(s)));
const opened = new Set(); // các lần đếm không lệch đang được mở ra xem
function countPage() {
  const cs = counts().filter(c => shownIn(c).length).sort((a, b) => a.date < b.date ? 1 : -1), due = dueCount(), on = meta('countDay');
  if (!srcs(true).length) return `<div class="card stack"><p>Thêm nguồn tiền trước, rồi nhập số đã đếm.</p><button class="btn" data-act="source">Thêm nguồn tiền</button></div>`;
  const one = c => {
    const l = shownIn(c).map(s => ({ s, r: L.reconcile(txns(), counts(), c, s) })), kept = l.filter(x => x.r.status === 'kept').length;
    const edit = `<button class="link" data-act="count" data-date="${c.date}">Sửa số đếm</button>`;
    const rows = l.map(({ s, r }) => `<button class="row rec" data-act="recon" data-id="${esc(c.id)}" data-src="${esc(s)}"><span class="grow"><b>${esc(srcName(s))}</b>${TAG(r)}</span><span class="n chev">${money(r.actual)}</span></button>`).join('');
    if (l.some(x => x.r.status === 'diff')) return `<section class="card list"><div class="day head"><h2>${dmy(c.date)}</h2>${edit}</div>${rows}</section>`;
    const say = l.every(x => x.r.status === 'first') ? 'số dư lúc bắt đầu' : kept ? `${kept} chỗ đã để đó` : 'không lệch';
    return `<details class="card list past" ${opened.has(c.id) ? 'open' : ''}><summary data-act="past" data-id="${esc(c.id)}"><span class="grow"><b>${dmy(c.date)}</b><span class="sub">${l.length} nguồn, ${say}</span></span></summary>${rows}<div class="row">${edit}</div></details>`;
  };
  return `<div class="stack"><div class="card top tight"><div class="head"><p>${on ? `Đếm vào <b>${on === 31 ? 'ngày cuối tháng</b>' : `ngày ${on}</b> hằng tháng`}` : 'Chưa chọn ngày đếm hằng tháng'}</p><button class="link" data-act="settings">${on ? 'Đổi' : 'Chọn'}</button></div>${due ? `<p>Còn phải đếm: <b>${esc(dueNames(due))}</b></p>` : ''}<button class="btn" data-act="count" ${due ? `data-date="${due}"` : ''}>${due ? `Nhập số đếm ngày ${dmy(due)}` : 'Nhập số đếm'}</button>${due && due !== today() ? '<button class="btn alt" data-act="count">Đếm hôm nay</button>' : ''}</div>
  ${cs.map(one).join('') || empty('Chưa đếm lần nào.')}</div>`;
}
let view;
export function countView() {
  if (sheets.includes(view)) return;
  view = sheet({ title: 'Đếm tiền', live: true, view: countPage, acts: { past: ({ id }) => { opened.has(id) ? opened.delete(id) : opened.add(id); } } });
}
export function countForm(date) {
  const f = { date: date || today() };
  const loadDate = () => { for (const s of srcs(true).filter(s => !isSaving(s))) f['v:' + s.id] = counts().find(c => c.date === f.date)?.items[s.id] ?? null; };
  loadDate();
  const line = s => {
    const v = f['v:' + s.id], e = f.date && L.expectedAt(txns(), counts(), s.id, f.date);
    if (v == null) return ''; // không hiện số theo sổ trước khi nhập, để người dùng đếm thật thay vì chép lại
    if (!e) return 'Lần đếm đầu tiên, số này là số dư lúc bắt đầu';
    const d = v - e.expected;
    return `<span>Theo sổ: ${amt(e.expected)}</span>${d === 0 ? '<span class="tag ok">✓ khớp</span>' : `<span class="tag diff">! ${d > 0 ? 'dư' : 'thiếu'} ${amt(Math.abs(d))}</span>`}`;
  };
  const list = () => srcs(true).filter(s => !isSaving(s) && (!s.hidden || f['v:' + s.id] != null));
  const rows = () => `${list().map(s => `<div class="f"><span>${esc(s.name)}</span>${moneyIn('v:' + s.id, f['v:' + s.id], { signed: true, name: 'Số thực tế của ' + s.name })}<div class="sub said" aria-live="polite" data-line="${esc(s.id)}">${line(s)}</div></div>`).join('')}
      ${counts().some(c => c.date === f.date && shownIn(c).length) ? '<button class="btn bad" data-act="del">Xoá lần đếm này</button>' : ''}`;
  sheet({
    title: 'Nhập số đếm', f,
    change: (f, k, me) => {
      if (k === 'date' && f.date) { loadDate(); $('#counts', me.el).innerHTML = rows(); }
      if (k.startsWith('v:')) { const id = k.slice(2), p = me.el.querySelector(`[data-line="${CSS.escape(id)}"]`); if (p) p.innerHTML = line(S.sources.get(id)); }
    },
    view: f => `<div class="stack">${field('Ngày đếm', `<input type="date" data-f="date" max="${today()}" value="${esc(f.date)}">`)}
      <p class="sub">Nhập số cuối ngày. Nguồn nào không đếm thì để trống.</p>
      <div id="counts" class="stack">${rows()}</div></div>`,
    acts: { del: async (_, me) => { const c = counts().find(c => c.date === f.date); if (!confirm(`Xoá số đếm ngày ${dmy(f.date)}? Số dư sẽ tính lại từ lần đếm trước đó.`)) return; const own = saved(c); if (await save([own.length ? ['counts', 'put', { id: c.id, date: c.date, items: Object.fromEntries(own) }] : ['counts', 'del', c.id]])) { me.close(); toast('Đã xoá lần đếm', 'Hoàn tác', () => save([['counts', 'put', c]])); } } },
    save: async f => {
      if (!f.date) return 'Chọn ngày đếm';
      if (f.date > today()) return 'Không đếm cho ngày chưa tới';
      const old = counts().find(c => c.date === f.date), items = {};
      for (const s of srcs(true)) if (f['v:' + s.id] != null) items[s.id] = f['v:' + s.id];
      if (!Object.keys(items).length) return 'Nhập số của ít nhất một nguồn';
      Object.assign(items, Object.fromEntries(saved(old)));
      if (!await save([['counts', 'put', { ...(old || { id: uid(), date: f.date }), items, at: Date.now() }]])) return false;
      const n = openDiffs().filter(x => x.c.date === f.date).length;
      const due = dueCount(), rest = due ? ` Còn phải đếm: ${dueNames(due)}.` : '';
      // Có chỗ lệch thì mở màn Đếm tiền để xử lý ngay, không thì về đúng màn vừa đứng.
      setTimeout(() => { if (n) countView(); toast(`Đã lưu số đếm ngày ${dmy(f.date)}. ${n ? `${n} nguồn bị lệch.` : 'Không có nguồn nào lệch.'}${rest}`); });
    },
  });
}
export function reconView({ id, src }) {
  sheet({
    title: srcName(src), live: true,
    view: () => {
      const c = S.counts.get(id);
      if (!c || !Number.isFinite(c.items[src])) return empty('Lần đếm này đã bị xoá.');
      const r = L.reconcile(txns(), counts(), c, src);
      if (r.status === 'first') return `<div class="stack"><div class="card top"><p class="sub">Số dư lúc bắt đầu, cuối ngày ${dmy(c.date)}</p><p class="hero n">${money(r.actual)}</p></div><p class="sub">Chưa có gì để so. Lần đếm sau, app lấy số này cộng trừ các khoản đã ghi rồi so với số bạn đếm.</p></div>`;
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
MARK.more = () => !!dueCount() || openDiffs().length > 0;
Object.assign(ACT, {
  count: d => countForm(d.date), counts: countView, recon: reconView,
});
