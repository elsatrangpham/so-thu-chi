import * as L from './logic.js';
import { S, all, uid } from './db.js';
import { $, esc, money, dmy, today, KIND, U, txns, counts, srcs, srcName, newest, toast, save, invert, ask, sheet, seg, moneyIn, field, empty, txRow, badge, ico, isSaving, ACT, at } from './core.js';
import { GLYPH, isIcon, srcIcon, guessSrc } from './icons.js';
import { savingView, savingForm } from './savings.js';

/** Ô chọn biểu tượng. guess(f) cho biết biểu tượng app tự đoán khi người dùng chưa chọn (f.icon trống). */
export const iconField = (f, guess) => `<div class="f"><span>Biểu tượng</span><button type="button" class="pickico" data-act="icon"><i class="badge">${ico(isIcon(f.icon) ? f.icon : guess(f))}</i><span class="grow">${isIcon(f.icon) ? esc(GLYPH[f.icon][0]) : 'Theo tên (app chọn)'}</span><span class="chev"></span></button></div>`;
/** Gọi trong change của form: đổi hình theo tên đang gõ mà không vẽ lại form. */
export const iconLive = (f, me, guess) => { const b = $('.pickico .badge', me.el); if (b && !isIcon(f.icon)) b.innerHTML = ico(guess(f)); };
export const iconSheet = parent => sheet({
  title: 'Chọn biểu tượng',
  view: () => `<div class="stack"><button class="btn alt" data-act="pick" data-k="">Theo tên (app chọn)</button><div class="icons">${Object.entries(GLYPH).map(([k, [n]]) => `<button data-act="pick" data-k="${k}" aria-pressed="${parent.f.icon === k}"><i>${ico(k)}</i>${n}</button>`).join('')}</div></div>`,
  acts: { pick: (d, me) => { parent.f.icon = d.k; me.close(); parent.draw(); } },
});
export const sameSource = (name, id) => all('sources').some(s => s.id !== id && s.name.toLowerCase() === name.toLowerCase());
/** Những gì đang dùng nguồn này, '' nếu không có và xoá được. Ví dụ: 84 khoản, 1 khoản định kỳ */
export const usedBy = id => { const on = t => t.src === id || t.dst === id, n = (l, name) => l.length && `${l.length} ${name}`; return [n(txns().filter(on), 'khoản'), n(all('recurring').filter(on), 'khoản định kỳ'), n(all('budgets').filter(on), 'ngân sách')].filter(Boolean).join(', '); };
const srcGuess = f => guessSrc(f.name, f.kind);
export function sourceForm(id) {
  if (isSaving(S.sources.get(id))) return savingForm(id);
  const old = S.sources.get(id), used = old && usedBy(id), eve = L.addDays(today(), -1);
  const TIP = { yes: 'Các khoản đã ghi hôm nay coi như nằm trong số này rồi.', no: `App coi đây là số cuối hôm qua, ${dmy(eve).slice(0, 5)}. Khoản ghi hôm nay được cộng trừ tiếp.` };
  sheet({
    title: old ? 'Sửa nguồn' : 'Thêm nguồn tiền', foot: true, f: { name: '', kind: 'cash', hidden: false, noTotal: false, icon: '', amount: null, when: 'yes', date: eve, ...old },
    change: (f, k, me) => { if (k === 'name') iconLive(f, me, srcGuess); },
    view: f => `<div class="stack">${field('Tên nguồn', `<input data-f="name" placeholder="Ví dụ: Tiền mặt, Vietcombank, Momo" value="${esc(f.name)}">`)}<div class="f kinds"><span>Loại</span>${seg('kind', f.kind, Object.entries({ ...KIND, ewallet: 'Ví' }))}</div>
      ${old ? '' : `<div class="f"><span>Số dư đang có</span>${moneyIn('amount', f.amount, { signed: true })}</div>
      <div class="f"><span>Số này đã gồm các khoản hôm nay chưa?</span>${seg('when', f.when, [['yes', 'Đã gồm'], ['no', 'Chưa'], ['other', 'Ngày khác']])}${TIP[f.when] ? `<p class="sub">${TIP[f.when]}</p>` : ''}</div>
      ${f.when === 'other' ? field('Số này là cuối ngày', `<input type="date" data-f="date" max="${today()}" value="${esc(f.date)}">`) : ''}`}${iconField(f, srcGuess)}
      <div><label class="check"><input type="checkbox" data-f="noTotal" ${f.noTotal ? 'checked' : ''}>Không tính vào tổng số dư</label>
      ${old ? `<label class="check"><input type="checkbox" data-f="hidden" ${f.hidden ? 'checked' : ''}>Ẩn nguồn này (vẫn giữ lịch sử)</label></div>${used ? `<p class="sub">Có ${used} dùng nguồn này nên không xoá được. Ẩn đi thì lịch sử vẫn còn.</p>` : '<button class="btn bad" data-act="del">Xoá nguồn</button>'}` : '</div>'}</div>`,
    acts: { icon: (_, me) => iconSheet(me), del: async (_, me) => {
      if (usedBy(id)) return;
      const ops = [['sources', 'del', id]];
      for (const c of counts()) if (id in c.items) { const items = { ...c.items }; delete items[id]; ops.push(Object.keys(items).length ? ['counts', 'put', { ...c, items }] : ['counts', 'del', c.id]); }
      if (ops.length > 1 && !await ask(`Xoá nguồn ${old.name} và ${ops.length - 1} lần đếm của nó?`, 'Xoá', 'Giữ lại')) return;
      const back = invert(ops);
      if (await save(ops)) { me.close(); toast(`Đã xoá nguồn ${old.name}`, 'Hoàn tác', () => save(back)); }
    } },
    save: async f => {
      const name = f.name.trim();
      if (!name) return at('name', 'Nhập tên nguồn');
      if (sameSource(name, id)) return at('name', 'Đã có nguồn trùng tên');
      const s = { ...old, id: id || uid(), name, kind: f.kind, icon: f.icon || '', noTotal: !!f.noTotal, hidden: !!f.hidden, order: old?.order ?? Date.now() }, ops = [['sources', 'put', s]];
      if (!old && f.amount != null) {
        // Số dư là số cuối ngày: đã gồm khoản hôm nay thì là cuối hôm nay, chưa thì là cuối hôm qua.
        const date = f.when === 'yes' ? today() : f.when === 'no' ? L.addDays(today(), -1) : f.date;
        if (!date || date > today()) return at('date', 'Ngày của số dư không hợp lệ');
        const c = counts().find(c => c.date === date) || { id: uid(), date, items: {} };
        ops.push(['counts', 'put', { ...c, items: { ...c.items, [s.id]: f.amount } }]);
      }
      return await save(ops);
    },
  });
}
export const srcView = id => isSaving(S.sources.get(id)) ? savingView(id) : sheet({
  title: srcName(id), live: true,
  view: () => {
    const b = L.balance(txns(), counts(), id, today()), l = txns().filter(t => t.src === id || t.dst === id).sort(newest), days = new Map();
    for (const t of l.slice(0, 30)) days.set(t.date, [...(days.get(t.date) || []), t]);
    return `<div class="stack"><div class="card top"><p class="sub">${b ? `Số dư, tính từ lần đếm ${dmy(b.base.date)}` : 'Chưa đếm lần nào nên chưa tính được số dư'}</p><p class="hero n">${b ? money(b.amount) : 'Chưa rõ'}</p></div><div class="two"><button class="btn alt" data-act="count" data-src="${esc(id)}">Nhập số đếm</button><button class="btn alt" data-act="source" data-id="${esc(id)}">Sửa nguồn</button></div><div class="tight">${[...days].map(([d, l]) => `<section class="card list"><div class="day"><span>${L.dayHead(d, today())}</span></div>${l.map(t => txRow(t, false, id)).join('')}</section>`).join('') || `<div class="card">${empty('Chưa có khoản nào.')}</div>`}</div>${l.length > 30 ? `<button class="btn alt" data-act="seeBook" data-id="${esc(id)}">Xem đủ trong Sổ</button>` : ''}</div>`;
  },
});
export const sourcesView = () => sheet({ title: 'Sửa nguồn tiền', live: true, view: () => `<div class="stack"><div class="card list">${srcs(true).filter(s => !isSaving(s)).map(s => `<button class="row" data-act="source" data-id="${esc(s.id)}">${badge(srcIcon(s))}<span class="grow"><b>${esc(s.name)}</b><span class="sub">${KIND[s.kind] || ''}${s.hidden ? ' · đang ẩn' : ''}${s.noTotal ? ' · không tính vào tổng' : ''}</span></span><span class="chev"></span></button>`).join('') || empty('Chưa có nguồn nào.')}</div><button class="btn" data-act="source">Thêm nguồn tiền</button></div>` });
Object.assign(ACT, {
  source: d => sourceForm(d.id), srcView: d => srcView(d.id), sources: sourcesView,
});
