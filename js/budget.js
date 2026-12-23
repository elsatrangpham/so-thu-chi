import * as L from './logic.js';
import * as B from './limits.js';
import { S, all, uid } from './db.js';
import { $, esc, money, today, amt, byName, txns, srcs, srcName, catName, cats, toast, save, sheet, moneyIn, field, opts, ACT, at } from './core.js';

const list = () => all('budgets').map(B.normBudget);
const name = b => b.cat === '*' ? 'Tổng chi' : catName(b.cat);
const NOW = { week: 'Tuần này', month: 'Tháng này', quarter: 'Quý này', year: 'Năm nay' };
/** Gọi khi xoá nhóm (toCatId = null) hoặc gộp nhóm: trả ops để ghi chung một lần save() với phần còn lại. */
export const budgetOpsForCat = (fromCatId, toCatId = null) => B.catOps(all('budgets'), fromCatId, toCatId, uid);

/** Các ngân sách có hạn mức ở kỳ của chúng chứa ngày `date`, kèm tình hình chi. */
function active(items, date) {
  const tx = txns(), now = today();
  return items.flatMap(b => {
    const p = B.budgetPeriod(b, date), s = B.stepAt(b, p.from);
    return s && L.inPeriod(date, p) ? [{ b, p, name: name(b), st: B.budgetStatus(b, p, s.amount, tx, now) }] : [];
  }).sort((a, b) => (b.b.cat === '*') - (a.b.cat === '*') || b.st.used / b.st.limit - a.st.used / a.st.limit || byName(a, b)); // Tổng chi, rồi nhóm đã dùng nhiều hạn mức nhất
}
function row({ b, p, name, st }, brief) {
  const tags = [brief && b.unit !== 'month' ? NOW[b.unit] || p.label : '', b.unit === 'custom' && !brief ? p.label : '', b.src ? srcName(b.src) : ''].filter(Boolean).map(esc).join(' · ');
  const warn = st.level === 'over' ? 'over' : st.level === 'near' && st.current ? 'near' : '', gone = passed(p, st);
  return `<button class="row bud" data-act="budget" data-id="${esc(b.id)}" data-p="${p.from}"><span class="grow"><span class="ends"><b>${esc(name)}</b><b class="${warn}">${warn ? '! ' : ''}${st.level === 'over' ? 'Vượt' : 'Còn'} ${amt(Math.abs(st.left))}</b></span>${tags ? `<span class="sub blk">${tags}</span>` : ''}<span class="meter b ${warn}"><i style="width:${Math.min(100, st.used / st.limit * 100)}%"></i>${!brief && gone && !(st.left < 0) ? `<u style="left:min(${gone.at * 100}%,100% - 2px)"></u>` : ''}</span>${brief ? '' : `<span class="ends sub"><span class="n">${money(st.used).slice(0, -2)} / ${money(st.limit)}</span>${st.perDay ? `<span>còn ${amt(st.perDay)}/ngày</span>` : ''}</span>`}</span></button>`;
}
/** Kỳ đang chạy đã qua bao nhiêu ngày, tính cả hôm nay. null nếu không phải kỳ hiện tại. */
const passed = (p, st) => { if (!st.current) return null; const all = L.periodDays(p), n = all - st.daysLeft + 1; return { n, all, at: n / all }; };
/** Phần chi tiết hiện khi mở một ngân sách. */
function detail(st) {
  const l = [`Đã chi ${amt(st.used)} trên ${amt(st.limit)} (${Math.floor(st.used / st.limit * 100)}%), ${st.left < 0 ? 'vượt' : 'còn'} ${amt(Math.abs(st.left))}.`];
  if (st.perDay) l.push(`Còn ${st.daysLeft} ngày, nên chi tối đa khoảng ${amt(st.perDay)} mỗi ngày.`);
  if (st.estimate) l.push(`Ước tính cả kỳ: khoảng ${amt(st.estimate)}${st.estimate > st.limit && st.left >= 0 ? `, vượt ${amt(st.estimate - st.limit)}` : ''}.`);
  return `<div class="card top tight">${l.map(x => `<p>${x}</p>`).join('')}${st.estimate ? '<details><summary>Cách ước tính</summary><p class="sub">Lấy số đã chi chia cho số ngày đã qua rồi nhân cả kỳ. Nếu có khoản lớn chỉ trả một lần, như tiền nhà, thì số thật thường thấp hơn.</p></details>' : ''}</div>`;
}
/** Khối ngắn ở Tổng quan: Tổng chi, hai ngân sách sát mức nhất và mọi ngân sách đã vượt. */
export function budgetRows() {
  return active(list(), today()).filter((x, i) => i < 3 || x.st.level === 'over').map(x => row(x, true)).join('');
}

export function budgetsView(unit) {
  const v = { unit: B.UNITS[unit] ? unit : '', at: today() };
  sheet({
    title: 'Ngân sách', live: true,
    view: () => {
      const bs = list(), units = Object.keys(B.UNITS).filter(u => bs.some(b => b.unit === u));
      if (!units.includes(v.unit)) { v.unit = units.includes('month') || !units.length ? 'month' : units[0]; v.at = today(); }
      const custom = v.unit === 'custom', p = custom ? null : L.periodOf(v.at, v.unit), here = !custom && L.inPeriod(today(), p);
      const l = custom ? bs.filter(b => b.unit === 'custom').sort((a, b) => a.from < b.from ? 1 : -1).flatMap(b => active([b], b.from)) : active(bs.filter(b => b.unit === v.unit), p.from), mark = l.find(x => x.st.current && x.st.left >= 0), gone = mark && passed(mark.p, mark.st);
      return `<div class="stack">${units.length > 1 ? `<div class="seg units" role="group" aria-label="Loại kỳ">${units.map(u => `<button data-act="unit" data-u="${u}" aria-pressed="${u === v.unit}">${B.UNITS[u]}</button>`).join('')}</div>` : ''}
        ${custom ? '' : `<div><div class="month per"><button data-act="step" data-n="-1" aria-label="Kỳ trước">‹</button><b>${p.label}</b><button data-act="step" data-n="1" aria-label="Kỳ sau">›</button></div>${here ? '' : `<div class="head"><p class="sub">${p.to < today() ? 'Kỳ đã qua' : 'Kỳ chưa tới'}</p><button class="link" data-act="back">Về ${NOW[v.unit].toLowerCase()}</button></div>`}</div>`}
        ${l.length ? `<div class="tight">${gone ? `<p class="sub today">${custom ? 'Hôm nay' : `Hôm nay, đã qua ${gone.n} trên ${gone.all} ngày`}</p>` : ''}<div class="card list">${l.map(x => row(x)).join('')}</div></div>` : `<div class="card empty">${bs.length ? 'Kỳ này không có ngân sách.' : 'Chưa có ngân sách. Đặt hạn mức chi để app báo khi gần chạm và khi vượt.'}</div>`}
        <button class="btn" data-act="budget">Thêm ngân sách</button></div>`;
    },
    acts: {
      unit: (d, me) => { v.unit = d.u; v.at = today(); me.draw(); },
      step: (d, me) => { v.at = L.shiftPeriod(L.periodOf(v.at, v.unit), +d.n).from; me.draw(); },
      back: (_, me) => { v.at = today(); me.draw(); },
      budget: (d, me) => budgetForm(d.id, d.p || (v.unit === 'custom' ? '' : v.at), v.unit, u => { if (u !== v.unit) { v.unit = u; v.at = today(); } me.draw(); }),
    },
  });
}

/** on: một ngày trong kỳ đang xem. */
export function budgetForm(id, on, unit = 'month', done) {
  const raw = S.budgets.get(id), old = raw && B.normBudget(raw), day = on || today();
  const p0 = old && B.budgetPeriod(old, day), cur = old && B.stepAt(old, p0.from), m = L.periodOf(today(), 'month');
  const f = old ? { cat: old.cat, src: old.src, unit: old.unit, from: old.from, to: old.to, amount: cur?.amount ?? null, repeat: cur?.repeat ?? true }
    : { cat: '', src: '', unit, from: today(), to: m.to, amount: null, repeat: true };
  const period = f => f.unit === 'custom' ? L.customPeriod(f.from, f.to) : L.periodOf(f.unit === unit || old ? day : today(), f.unit);
  const target = f => old || list().find(b => B.sameScope(b, f));
  const effect = f => {
    const p = period(f), later = (target(f)?.steps || []).filter(s => s.from > p.from && s.amount > 0);
    if (f.repeat) return `Áp dụng từ ${p.label} về sau. Kỳ sau tự lấy lại hạn mức này. Các kỳ trước giữ nguyên.${later.some(s => s.amount !== cur?.amount) ? ' Hạn mức đã đặt khác cho các kỳ sau cũng đổi theo.' : ''}`;
    return `Chỉ áp dụng cho ${p.label}. ${later.length ? 'Kỳ sau nào đã đặt riêng thì giữ nguyên, còn lại không có ngân sách.' : 'Các kỳ sau không có ngân sách, cho tới khi bạn đặt.'}`;
  };
  const remove = async (next, me) => { if (await save([next ? ['budgets', 'put', next] : ['budgets', 'del', id]])) { me.close(); toast(next ? 'Đã xoá ngân sách từ kỳ này' : 'Đã xoá ngân sách', 'Hoàn tác', () => save([['budgets', 'put', raw]])); } };
  sheet({
    title: old ? 'Sửa ngân sách' : 'Thêm ngân sách', f, foot: true, hints: () => [...new Set(list().flatMap(b => b.steps.map(s => s.amount)).filter(n => n > 0).reverse())].slice(0, 8),
    view: f => `<div class="stack">${old ? `<div><h2>${esc(name(old))}</h2><p class="sub">${esc(p0.label)} · ${old.src ? esc(srcName(old.src)) : 'Mọi nguồn tiền'}</p></div>${cur ? detail(B.budgetStatus(old, p0, cur.amount, txns(), today())) : ''}`
      : field('Khoản chi cần theo dõi', `<select data-f="cat" data-re>${opts([['', 'Chọn nhóm'], ['*', 'Tổng chi'], ...cats('out').map(c => [c.id, c.name])], f.cat)}</select>`)
      + field('Nguồn tiền', `<select data-f="src" data-re>${opts([['', 'Mọi nguồn tiền'], ...srcs().map(s => [s.id, s.name])], f.src)}</select>`)
      + (f.src ? '<p class="sub">Chỉ tính khoản chi từ nguồn này. Khoản chưa rõ nguồn không được tính.</p>' : '')
      + field('Kỳ', `<select data-f="unit" data-re>${opts(Object.entries(B.UNITS), f.unit)}</select>`)}
      ${f.unit === 'custom' ? `<div class="two">${field('Từ ngày', `<input type="date" data-f="from" value="${esc(f.from)}">`)}${field('Đến ngày', `<input type="date" data-f="to" value="${esc(f.to)}">`)}</div>` : ''}
      <div class="f"><span>Hạn mức cho cả kỳ</span>${moneyIn('amount', f.amount, { big: true, name: 'Hạn mức' })}</div>
      ${f.unit === 'custom' ? '<p class="sub">Khoảng ngày tự chọn chỉ dùng một lần, không lặp lại.</p>' : `<div><label class="check"><input type="checkbox" data-f="repeat" data-re ${f.repeat ? 'checked' : ''}><span>Lặp lại cho các kỳ sau</span></label><p class="sub">${effect(f)}</p></div>`}
      ${!old ? '' : old.unit !== 'custom' && B.hasEarlier(old, p0.from) ? '<div><button class="btn bad" data-act="end">Xoá từ kỳ này trở đi</button><button class="btn bad" data-act="del">Xoá hẳn, cả các kỳ trước</button></div>' : '<button class="btn bad" data-act="del">Xoá ngân sách</button>'}</div>`,
    acts: { end: (_, me) => remove(B.endFrom(old, p0.from), me), del: (_, me) => remove(null, me) },
    save: async f => {
      if (!f.cat) return at('cat', 'Chọn nhóm chi hoặc Tổng chi');
      if (!(f.amount > 0)) return at('amount', 'Nhập hạn mức');
      const custom = f.unit === 'custom';
      if (custom && (!f.from || !f.to)) return at(['from', 'to'], 'Chọn ngày bắt đầu và ngày kết thúc');
      if (custom && f.from > f.to) return at(['to', 'from'], 'Ngày kết thúc phải từ ngày bắt đầu trở đi');
      if (old && !custom && cur && f.amount === cur.amount && !!f.repeat === cur.repeat) return true;
      const p = period(f), base = old || { id: uid(), cat: f.cat, src: f.src, unit: f.unit, steps: [] };
      const want = custom ? { ...base, from: f.from, to: f.to, steps: [] } : base, twin = list().find(b => b.id !== id && B.sameScope(b, want));
      if (twin && (old || B.stepAt(twin, p.from))) return `Đã có ngân sách này cho ${p.label}. Bấm vào nó trong danh sách để sửa.`;
      // Từng có ngân sách này ở kỳ khác thì nối tiếp vào đó, để lịch sử nằm một chỗ.
      const ok = await save([['budgets', 'put', B.setLimit(twin || want, p.from, f.amount, !custom && !!f.repeat)]]);
      if (ok && !old) done?.(f.unit);
      return ok;
    },
  });
}
Object.assign(ACT, {
  budgets: () => budgetsView(), budget: d => budgetForm(d.id, d.p),
});
