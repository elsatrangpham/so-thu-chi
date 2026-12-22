import * as L from './logic.js';
import { S, all, uid } from './db.js';
import { $, esc, money, dmy, today, KIND, U, txns, counts, srcs, srcName, newest, label, toast, save, sheet, moneyIn, field, opts, empty, txRow, ACT, plain } from './core.js';

export function sourceForm(id) {
  const old = S.sources.get(id);
  sheet({
    title: old ? 'Sửa nguồn tiền' : 'Thêm nguồn tiền', f: { name: '', kind: 'cash', hidden: false, amount: null, date: today(), ...old },
    view: f => `<div class="stack">${field('Tên nguồn', `<input data-f="name" placeholder="Ví dụ: Tiền mặt, Vietcombank, Momo" value="${esc(f.name)}">`)}${field('Loại', `<select data-f="kind">${opts(Object.entries(KIND), f.kind)}</select>`)}
      ${old ? `<label class="check"><input type="checkbox" data-f="hidden" ${f.hidden ? 'checked' : ''}>Ẩn nguồn này (vẫn giữ lịch sử)</label><button class="btn bad" data-act="del">Xoá nguồn</button>`
        : `<div class="f"><span>Số dư đang có</span>${moneyIn('amount', f.amount, { signed: true })}</div>${field('Số này là cuối ngày', `<input type="date" data-f="date" max="${today()}" value="${esc(f.date)}">`)}<div class="note plain">Khoản ghi trong đúng ngày này được coi là đã nằm trong số dư. Nếu hôm nay còn thu chi tiếp, hãy chọn hôm qua và nhập số dư cuối ngày hôm qua.</div>`}</div>`,
    acts: { del: async (_, me) => {
      const used = txns().some(t => t.src === id || t.dst === id) || all('recurring').some(r => r.src === id || r.dst === id);
      if (used) return toast('Nguồn này đang có giao dịch nên không xoá được. Bạn có thể ẩn nó.');
      if (!confirm(`Xoá nguồn ${old.name} và các số đã đếm của nó?`)) return;
      const ops = [['sources', 'del', id]];
      for (const c of counts()) if (id in c.items) { const items = { ...c.items }; delete items[id]; ops.push(Object.keys(items).length ? ['counts', 'put', { ...c, items }] : ['counts', 'del', c.id]); }
      if (await save(ops)) me.close();
    } },
    save: async f => {
      const name = f.name.trim();
      if (!name) return 'Nhập tên nguồn';
      if (all('sources').some(s => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) return 'Đã có nguồn trùng tên';
      const s = { id: id || uid(), name, kind: f.kind, hidden: !!f.hidden, order: old?.order ?? Date.now() }, ops = [['sources', 'put', s]];
      if (!old && f.amount != null) {
        if (!f.date || f.date > today()) return 'Ngày của số dư không hợp lệ';
        const c = counts().find(c => c.date === f.date) || { id: uid(), date: f.date, items: {} };
        ops.push(['counts', 'put', { ...c, items: { ...c.items, [s.id]: f.amount } }]);
      }
      return await save(ops);
    },
  });
}
export const srcView = id => sheet({
  title: srcName(id), live: true,
  view: () => {
    const b = L.balance(txns(), counts(), id, today()), l = txns().filter(t => t.src === id || t.dst === id).sort(newest);
    return `<div class="stack"><div class="card top"><p class="sub">${b ? `Số dư, tính từ mốc ${dmy(b.base.date)}` : 'Chưa có mốc đếm nên chưa tính được số dư'}</p><p class="hero n">${b ? money(b.amount) : 'Chưa rõ'}</p></div><div class="two"><button class="btn alt" data-act="count">Đếm tiền</button><button class="btn alt" data-act="source" data-id="${esc(id)}">Sửa nguồn</button></div><div class="card list">${l.slice(0, 200).map(t => txRow(t, true)).join('') || empty('Chưa có khoản nào.')}</div>${l.length > 200 ? '<p class="sub">Đang hiện 200 khoản mới nhất. Xem đủ ở tab Sổ.</p>' : ''}</div>`;
  },
});
export const sourcesView = () => sheet({ title: 'Nguồn tiền', live: true, view: () => `<div class="stack"><div class="card list">${srcs(true).map(s => `<button class="row" data-act="source" data-id="${esc(s.id)}"><span class="grow"><b>${esc(s.name)}</b><span class="sub">${KIND[s.kind] || ''}${s.hidden ? ' · đang ẩn' : ''}</span></span><span class="chev"></span></button>`).join('') || empty('Chưa có nguồn nào.')}</div><button class="btn" data-act="source">Thêm nguồn tiền</button></div>` });
Object.assign(ACT, {
  source: d => sourceForm(d.id), srcView: d => srcView(d.id), sources: sourcesView,
});
