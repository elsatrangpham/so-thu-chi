// Tiết kiệm: mục tiêu (không lãi) và sổ có lãi. Cả hai là nguồn tiền, tiền ra vào là khoản chuyển bình thường.
import * as L from './logic.js';
import * as V from './savings-logic.js';
import { S, uid } from './db.js';
import { $, esc, money, dmy, today, txns, counts, srcs, srcName, cats, newest, plain, toast, save, invert, ask, sheet, moneyIn, field, opts, seg, srcSelect, empty, txRow, badge, ACT, at } from './core.js';
import { srcIcon, guessSrc } from './icons.js';
import { iconField, iconLive, iconSheet, sameSource, usedBy } from './sources.js';

const list = (kind, hidden = false) => srcs(true).filter(s => s.kind === kind && !!s.hidden === hidden);
const balanceOf = id => L.balance(txns(), counts(), id, today())?.amount ?? null;
const goalOf = s => V.goalInfo(txns(), counts(), s.id, s.goal.target, today());
const meter = (pct, done) => `<span class="meter b ${done ? 'done' : ''}"><i style="width:${Math.min(100, pct)}%"></i></span>`;
const noTotalBox = f => `<label class="check"><input type="checkbox" data-f="noTotal" ${f.noTotal ? 'checked' : ''}>Không tính vào tổng số dư</label>`;
const guess = kind => f => guessSrc(f.name, kind);
const row = (a, b, cls = '') => `<tr class="${cls}"><td>${a}</td><td>${b}</td></tr>`;
const daysLeft = n => n > 0 ? `còn ${n} ngày` : n === 0 ? 'hôm nay' : `đã qua ${-n} ngày`;
const doneOps = async (ops, msg) => { const back = invert(ops); if (!await save(ops)) return false; setTimeout(() => toast(msg, 'Hoàn tác', () => save(back))); };

/** Tóm tắt cho Tổng quan. null khi chưa có gì. */
export function savingSummary() {
  const g = list('goal'), d = list('deposit');
  if (!g.length && !d.length) return null;
  return { goals: g.length, deposits: d.length, amount: [...g, ...d].reduce((a, s) => a + (balanceOf(s.id) || 0), 0), out: [...g, ...d].some(s => s.noTotal), lost: [...g, ...d].some(s => balanceOf(s.id) == null), due: d.filter(s => s.deposit.due <= today()) };
}

// ---------- số đếm trong đúng ngày chuyển tiền ----------
/** parts: [{ id, by }] là số tiền ra (âm) hoặc vào (dương) của từng nguồn. Số đếm là số cuối ngày, nên nguồn đã đếm đúng ngày đó thì phải hỏi. */
const sameDay = (date, id, cs = counts()) => cs.find(c => c.date === date && Number.isFinite(c.items[id]));
const later = (date, id) => counts().filter(c => c.date > date && Number.isFinite(c.items[id])).sort((a, b) => a.date < b.date ? 1 : -1)[0];
function countAsk(f, parts, cs) {
  if (!f.date || f.date > today()) return '';
  return parts.filter(p => p.id && S.sources.has(p.id)).map(p => {
    const c = sameDay(f.date, p.id, cs), l = later(f.date, p.id), n = esc(srcName(p.id)), k = 'c:' + p.id, verb = p.by < 0 ? 'trừ' : 'cộng';
    if (!c && !l) return L.balance(txns(), counts(), p.id, today()) ? '' : `<p class="sub">${n} chưa đếm lần nào nên chưa tính được số dư.</p>`;
    return `<div class="note plain tight">${c ? `<p>Số cuối ngày ${dmy(c.date)} của ${n} đang là <b class="n">${money(c.items[p.id])}</b>. Số này đã ${verb} khoản này chưa?</p>${seg(k, f[k], [['yes', `Đã ${verb}`], ['no', `Chưa ${verb}`]])}${f[k] === 'no' && p.by ? `<p>App sẽ sửa số đó thành <b class="n">${money(c.items[p.id] + p.by)}</b>.</p>` : ''}` : ''}${l ? `<p>Số dư ${n} giữ nguyên, vì số đếm ngày ${dmy(l.date)} đã gồm khoản này.</p>` : ''}</div>`;
  }).join('');
}
const countErr = (f, parts) => { const p = parts.find(p => p.id && p.by && sameDay(f.date, p.id) && !['yes', 'no'].includes(f['c:' + p.id])); return p && at('c:' + p.id, 'Chọn xem số cuối ngày đã gồm khoản này chưa'); };
/** Sửa số đếm cho các nguồn trả lời "chưa", trả danh sách để sau này trả lại được. */
const bumpAll = (E, f, parts) => parts.filter(p => p.id && p.by && f['c:' + p.id] === 'no' && sameDay(f.date, p.id)).map(p => E.bump(f.date, p.id, p.by));
/** Trả lại số đếm đã sửa, trừ khi bạn đã đếm lại sau đó. Trả về các chỗ không trả lại được. */
const unbump = V.takeBack;
export const leftover = l => l.length ? ` Số dư ${srcName(l[0].src)} bạn nhập ngày ${dmy(l[0].date)} đã đổi sau đó, bạn kiểm tra lại.` : '';
const askBox = (f, parts, cs) => `<div data-ask class="stack">${countAsk(f, parts, cs)}</div>`;
const liveAsk = (f, me, parts, cs) => { const el = $('[data-ask]', me.el); if (el) { const h = countAsk(f, parts, cs); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } } };
const dateField = (name, k, v, extra = '') => field(name, `<input type="date" data-f="${k}" ${extra} value="${esc(v)}">`);
const past = date => !date ? 'Chọn ngày' : date > today() ? 'Ngày này chưa tới' : '';

// ---------- màn chính ----------
export const savingsView = () => sheet({
  title: 'Tiết kiệm', live: true,
  view: () => {
    const g = list('goal'), d = list('deposit'), sum = savingSummary(), old = [...list('deposit', true), ...list('goal', true)];
    return `<div class="stack">${sum ? `<div class="card top"><p class="sub">Đang tiết kiệm</p><p class="hero n">${money(sum.amount)}</p>${sum.lost ? '<p class="sub">Có khoản mất số dư lúc bắt đầu nên chưa tính vào đây. Mở khoản đó để đặt lại.</p>' : ''}</div>` : ''}
      <section class="tight"><div class="head"><h2>Mục tiêu</h2><button class="link" data-act="goalNew">Thêm mục tiêu</button></div><div class="card list">${g.map(goalRow).join('') || empty('Đặt số cần đạt rồi bỏ tiền vào dần.')}</div></section>
      <section class="tight"><div class="head"><h2>Sổ có lãi</h2><button class="link" data-act="depNew">Thêm sổ tiết kiệm</button></div><div class="card list">${d.sort((a, b) => a.deposit.due < b.deposit.due ? -1 : 1).map(depRow).join('') || empty('Tiền gửi có lãi suất và ngày đáo hạn.')}</div></section>
      ${old.length ? `<details class="card"><summary>Đã xong (${old.length})</summary><div class="tight">${old.map(s => `<button class="row" data-act="srcView" data-id="${esc(s.id)}">${badge(srcIcon(s))}<span class="grow"><b>${esc(s.name)}</b><span class="sub">${s.deposit?.closed ? `Tất toán ${dmy(s.deposit.closed.date)}, lãi ${money(s.deposit.closed.interest)}` : 'Mục tiêu đã ẩn'}</span></span><span class="chev"></span></button>`).join('')}</div></details>` : ''}</div>`;
  },
});
const offTotal = s => s.noTotal ? ' · không tính vào tổng' : '';
function goalRow(s) {
  const i = goalOf(s), done = i.saved >= s.goal.target;
  return `<button class="row" data-act="srcView" data-id="${esc(s.id)}">${badge(srcIcon(s))}<span class="grow"><b>${esc(s.name)}</b><span class="sub"><span class="n">${i.saved == null ? 'Chưa rõ' : money(i.saved)}</span> trên <span class="n">${money(s.goal.target)}</span>${offTotal(s)}</span>${meter(i.pct, done)}</span><span class="right sub">${done ? 'Đã đủ' : i.pct + '%'}</span></button>`;
}
function depRow(s) {
  const i = V.depositInfo(s.deposit, today());
  return `<button class="row" data-act="srcView" data-id="${esc(s.id)}">${badge(srcIcon(s))}<span class="grow"><b>${esc(s.name)}</b><span class="sub"><span class="n">${money(s.deposit.principal)}</span> · ${V.rateText(s.deposit.rate)}%/năm${offTotal(s)}</span>${meter(i.pct, i.matured)}<span class="sub">Đáo hạn ${dmy(s.deposit.due)}</span></span><span class="right sub ${i.matured ? 'over' : ''}">${i.matured ? 'Đã<br>đáo hạn' : `Còn<br><span class="n">${i.left} ngày</span>`}</span></button>`;
}
export const savingView = id => S.sources.get(id)?.kind === 'goal' ? goalView(id) : depView(id);
export const savingForm = id => S.sources.get(id)?.kind === 'goal' ? goalForm(id) : depForm(id);

/** Mốc đầu có thể bị xoá cùng một lần đếm. Không có nó thì không tính được số dư, nên cho đặt lại. */
const lostBase = '<div class="note">Số dư lúc bắt đầu của khoản này đã bị xoá nên chưa tính được số dư.<br><button class="link" data-act="rebase">Đặt lại</button></div>';
const rebase = async () => { // một mốc có thể giữ mốc đầu của nhiều khoản, nên đặt lại hết cùng lúc
  const E = V.countEdits(counts(), uid);
  for (const s of [...list('goal'), ...list('deposit')]) if (balanceOf(s.id) == null) { const b = (s.goal || s.deposit).base; E.set(b.date, s.id, b.amount); }
  if (await save(E.ops())) toast('Đã đặt lại số dư lúc bắt đầu');
};
const history = id => { const l = txns().filter(t => t.src === id || t.dst === id).sort(newest); return `<section class="tight"><h2>Các lần chuyển</h2><div class="card list">${l.slice(0, 200).map(t => txRow(t, true)).join('') || empty('Chưa có khoản nào.')}</div>${l.length > 200 ? '<p class="sub">Đang hiện 200 khoản mới nhất.</p>' : ''}</section>`; };
/** Xoá nguồn tiết kiệm cùng mốc đầu của nó. */
const wipe = (E, id) => { E.drop(id); return [['sources', 'del', id]]; };

// ---------- không lãi ----------
const goalView = id => sheet({
  title: srcName(id), live: true,
  view: () => {
    const s = S.sources.get(id);
    if (!s) return empty('Mục tiêu này đã bị xoá.');
    const i = goalOf(s), g = s.goal, end = g.end && V.daysBetween(today(), g.end);
    return `<div class="stack">${i.saved == null ? lostBase : ''}<div class="card top"><p class="sub">Đã để dành${offTotal(s)}</p><p class="hero n">${i.saved == null ? 'Chưa rõ' : money(i.saved)}</p>${meter(i.pct, i.saved >= g.target)}<p class="sub">${i.saved >= g.target ? 'Đã đủ mục tiêu' : `${i.pct}% mục tiêu`}</p></div>
      <div class="two"><button class="btn" data-act="move" data-dir="1">Bỏ tiền vào</button><button class="btn alt" data-act="move" data-dir="-1">Lấy tiền ra</button></div>
      <div class="card"><table class="sum">${row('Mục tiêu', `<span class="n">${money(g.target)}</span>`)}${row('Còn thiếu', `<span class="n">${money(i.left)}</span>`)}${g.end ? row('Ngày kết thúc', `${dmy(g.end)}<br><span class="sub">${daysLeft(end)}</span>`) : ''}${g.base.amount ? row('Có sẵn lúc đầu', `<span class="n">${money(g.base.amount)}</span>`) : ''}${row('Đã bỏ vào', `<span class="n ${i.in ? 'plus' : ''}">${money(i.in)}</span>`)}${row('Đã lấy ra', `<span class="n ${i.out ? 'minus' : ''}">${money(i.out)}</span>`)}</table></div>
      ${history(id)}<button class="btn alt" data-act="edit">Sửa mục tiêu</button></div>`;
  },
  acts: { move: d => S.sources.has(id) && moveForm(id, +d.dir), edit: () => goalForm(id), rebase },
});
export function goalForm(id) {
  const old = S.sources.get(id), g0 = guess('goal'), used = old && usedBy(id);
  sheet({
    title: old ? 'Sửa mục tiêu' : 'Thêm mục tiêu', foot: true, f: { name: old?.name || '', icon: old?.icon || '', noTotal: !!old?.noTotal, hidden: !!old?.hidden, target: old?.goal.target ?? null, end: old?.goal.end || '', start: null },
    change: (f, k, me) => { if (k === 'name') iconLive(f, me, g0); },
    view: f => `<div class="stack">${field('Tên mục tiêu', `<input data-f="name" autocomplete="off" placeholder="Ví dụ: Du lịch, Mua xe" value="${esc(f.name)}">`)}${iconField(f, g0)}
      <div class="f"><span>Số tiền cần đạt</span>${moneyIn('target', f.target)}</div>
      ${old ? '' : `<div class="f"><span>Đã có sẵn (không bắt buộc)</span>${moneyIn('start', f.start, { name: 'Đã có sẵn' })}</div><div class="note plain">Số có sẵn được cộng thêm vào số dư. Nếu tiền đó đang nằm trong một nguồn khác của app thì để trống, tạo xong bấm Bỏ tiền vào.</div>`}
      ${dateField('Ngày kết thúc (không bắt buộc)', 'end', f.end)}${noTotalBox(f)}
      ${old ? `<label class="check"><input type="checkbox" data-f="hidden" ${f.hidden ? 'checked' : ''}>Đã xong, ẩn mục tiêu này</label>${used ? `<p class="sub">Có ${used} dùng mục tiêu này nên không xoá được. Lấy hết tiền ra rồi ẩn đi thì lịch sử vẫn còn.</p>` : '<button class="btn bad" data-act="del">Xoá mục tiêu</button>'}` : ''}</div>`,
    acts: {
      icon: (_, me) => iconSheet(me),
      del: async (_, me) => {
        if (usedBy(id)) return;
        if (balanceOf(id) && !await ask(`Xoá mục tiêu ${old.name}? Số có sẵn ${money(balanceOf(id))} cũng mất khỏi số dư.`, 'Xoá', 'Giữ lại')) return;
        const E = V.countEdits(counts(), uid), ops = [...wipe(E, id), ...E.ops()];
        if (await doneOps(ops, 'Đã xoá mục tiêu') !== false) me.close();
      },
    },
    save: async f => {
      const name = f.name.trim();
      if (!name) return at('name', 'Nhập tên mục tiêu');
      if (sameSource(name, id)) return at('name', 'Đã có nguồn tiền hoặc mục tiêu trùng tên');
      if (!(f.target > 0)) return at('target', 'Nhập số tiền cần đạt');
      if (f.end && !old && f.end <= today()) return at('end', 'Ngày kết thúc phải sau hôm nay');
      if (f.hidden && !old?.hidden && balanceOf(id)) return at('hidden', `Mục tiêu còn ${money(balanceOf(id))}. Lấy hết tiền ra trước khi ẩn.`);
      // Mốc đầu ghi vào cuối ngày hôm qua, để tiền bỏ vào ngay hôm nay được tính đúng một lần.
      const base = old?.goal.base || { date: L.addDays(today(), -1), amount: f.start || 0 }, s = { ...old, id: id || uid(), name, kind: 'goal', icon: f.icon, noTotal: !!f.noTotal, hidden: !!f.hidden, order: old?.order ?? Date.now(), goal: { ...old?.goal, target: f.target, end: f.end || '', base } }, E = V.countEdits(counts(), uid);
      if (!old) E.set(base.date, s.id, base.amount);
      return await save([['sources', 'put', s], ...E.ops()]);
    },
  });
}
function moveForm(id, dir) {
  const s = S.sources.get(id), others = srcs().filter(x => x.id !== id && x.kind !== 'deposit');
  if (balanceOf(id) == null) return toast('Bấm Đặt lại ở trên trước đã');
  if (!others.length) return toast('Thêm nguồn tiền trước đã', 'Thêm', () => ACT.source({}));
  const parts = f => [{ id: f.other, by: -dir * (f.amount || 0) }, { id, by: dir * (f.amount || 0) }];
  const box = sheet({
    title: dir > 0 ? 'Bỏ tiền vào' : 'Lấy tiền ra', foot: true, f: { amount: null, other: others.length === 1 ? others[0].id : '', date: today(), note: '' }, hints: () => L.amountHints(txns(), { type: 'xfer' }, today()),
    change: (f, k, me) => { if (['amount', 'other', 'date'].includes(k)) liveAsk(f, me, parts(f)); },
    view: f => `<div class="stack"><div class="card top amount"><p class="sub">${esc(s.name)}, đang có <span class="n">${money(balanceOf(id))}</span></p>${moneyIn('amount', f.amount, { big: true })}</div>${field(dir > 0 ? 'Lấy từ nguồn' : 'Chuyển về nguồn', `<select data-f="other">${opts([['', 'Chọn nguồn tiền'], ...others.map(x => [x.id, x.name])], f.other)}</select>`)}${dateField('Ngày', 'date', f.date, `max="${today()}"`)}${askBox(f, parts(f))}${field('Ghi chú', `<input data-f="note" autocomplete="off" value="${esc(f.note)}">`)}</div>`,
    save: async f => {
      if (!(f.amount > 0)) return at('amount', 'Nhập số tiền');
      if (!f.other) return at('other', 'Chọn nguồn tiền');
      const first = V.goalInfo(txns(), counts(), id, 1, today()).first, have = balanceOf(id), p = parts(f), err = past(f.date);
      if (err) return at('date', err);
      if (first == null || f.date <= first) return at('date', `Mục tiêu bắt đầu theo dõi từ ${dmy(L.addDays(first || today(), 1))}. Chọn ngày từ đó trở đi.`);
      if (dir < 0 && f.amount > have) return at('amount', `Mục tiêu chỉ còn ${money(have)}`);
      if (countErr(f, p)) return countErr(f, p);
      const E = V.countEdits(counts(), uid), t = { id: uid(), t: Date.now(), type: 'xfer', amount: f.amount, src: dir > 0 ? f.other : id, dst: dir > 0 ? id : f.other, date: f.date, note: f.note.trim(), excl: false };
      t.counted = bumpAll(E, f, p); // để sau này sửa hay xoá khoản ở Sổ thì số đếm được trả lại
      return await doneOps([['txns', 'put', t], ...E.ops()], dir > 0 ? `Đã bỏ ${money(f.amount)} vào ${s.name}` : `Đã lấy ${money(f.amount)} từ ${s.name}`);
    },
  });
  $('.big', box.el)?.focus();
}

// ---------- có lãi ----------
const depView = id => sheet({
  title: srcName(id), live: true,
  view: () => {
    const s = S.sources.get(id);
    if (!s) return empty('Sổ này đã bị xoá.');
    const d = s.deposit, i = V.depositInfo(d, today()), b = balanceOf(id), n = x => `<span class="n">${money(x)}</span>`;
    const facts = `${row('Lãi suất', V.rateText(d.rate) + '%/năm')}${row('Ngày gửi', dmy(d.open))}${row('Ngày đáo hạn', dmy(d.due))}${row('Lấy tiền từ', d.from ? esc(srcName(d.from)) : 'Đã gửi từ trước')}`;
    if (d.closed) return `<div class="stack"><div class="card top"><p class="sub">Đã tất toán ${dmy(d.closed.date)}</p><p class="hero n">${money(d.closed.back + d.closed.interest)}</p><p class="sub">Đã về ${esc(srcName(d.closed.to))}</p></div>${b ? `<div class="note">Sổ đã tất toán nhưng theo các khoản đã ghi vẫn còn ${n(b)}. Có thể khoản chuyển lúc tất toán đã bị sửa hoặc xoá.</div>` : ''}<div class="card"><table class="sum">${row('Tiền gốc', n(d.closed.back))}${row('Lãi thật nhận', n(d.closed.interest))}${facts}</table></div>${history(id)}<button class="btn alt" data-act="reopen">Mở lại sổ</button></div>`;
    return `<div class="stack">${b == null ? lostBase : b !== d.principal ? `<div class="note">Theo các khoản đã ghi, sổ này có ${n(b)}, khác số tiền gửi ${n(d.principal)}. Có thể khoản chuyển vào sổ đã bị sửa hoặc xoá.</div>` : ''}
      <div class="card top"><p class="sub">Tiền gửi${offTotal(s)}</p><p class="hero n">${money(d.principal)}</p>${meter(i.pct, i.matured)}<p class="sub">${i.matured ? `Đã đáo hạn ${dmy(d.due)}` : `Đã qua ${i.gone} trên ${i.days} ngày, còn ${i.left} ngày`}</p></div>
      <button class="btn ${i.matured ? '' : 'alt'}" data-act="closeDep">${i.matured ? 'Tất toán' : 'Tất toán trước hạn'}</button>
      <div class="card"><table class="sum">${facts}${row('Tiền lãi dự kiến', n(i.interest))}${row('Nhận khi đáo hạn', n(i.total), 'line')}</table></div>
      <p class="sub">Ước tính: tiền gửi × lãi suất × số ngày gửi ÷ 365, lãi trả một lần khi đáo hạn. Số ngân hàng trả có thể khác chút ít.</p>
      ${history(id)}<button class="btn alt" data-act="edit">Sửa sổ</button></div>`;
  },
  acts: {
    edit: () => depForm(id), rebase, closeDep: () => closeForm(id),
    reopen: async () => {
      const s = S.sources.get(id), c = s?.deposit.closed;
      if (!c || !await ask(`Mở lại sổ ${s.name}? Khoản chuyển tiền gốc và khoản lãi lúc tất toán sẽ bị xoá.`, 'Mở lại', 'Thôi')) return;
      const E = V.countEdits(counts(), uid), miss = unbump(E, c.bumps), { closed, ...d } = s.deposit;
      await doneOps([['sources', 'put', { ...s, hidden: false, deposit: d }], ...c.tx.filter(x => S.txns.has(x)).map(x => ['txns', 'del', x]), ...E.ops()], 'Đã mở lại sổ.' + leftover(miss));
    },
  },
});
export function depForm(id) {
  const old = S.sources.get(id), d0 = old?.deposit, shut = !!d0?.closed, g0 = guess('deposit'), from = srcs(true).filter(s => s.kind !== 'deposit' && (!s.hidden || s.id === d0?.from));
  const more = () => txns().filter(t => (t.src === id || t.dst === id) && t.id !== d0.tx).length;
  // Sửa sổ thì hỏi trên số đếm như lúc chưa có sổ, tức là đã trả lại phần app từng sửa vì sổ này.
  let cs = counts(), ans = '';
  if (old && !shut) {
    const E = V.countEdits(counts(), uid), miss = unbump(E, d0.bumps), put = new Map(E.ops().map(([, , c]) => [c.id, c]));
    cs = counts().map(c => put.get(c.id) || c);
    if (d0.from && sameDay(d0.open, d0.from)) ans = (d0.bumps || []).length > miss.length ? 'no' : 'yes';
  }
  const est = f => {
    const r = V.parseRate(f.rate), p = f.principal, o = f.open;
    if (!r || !(p > 0) || !o || !f.due || f.due <= o) return '<p class="sub">Nhập đủ số tiền, lãi suất và ngày để xem lãi dự kiến.</p>';
    const i = V.depositInfo({ principal: p, rate: r, open: o, due: f.due }, today());
    return `<table class="sum">${row(`Tiền lãi dự kiến, ${i.days} ngày`, `<b class="n">${money(i.interest)}</b>`)}${row('Nhận khi đáo hạn', `<b class="n">${money(i.total)}</b>`)}</table><p class="sub">Ước tính, lãi trả một lần khi đáo hạn.</p>`;
  };
  const parts = f => f.from && f.from !== '-' ? [{ id: f.from, by: -(f.principal || 0) }] : [], asOf = f => ({ ...f, date: f.open });
  sheet({
    title: old ? 'Sửa sổ có lãi' : 'Thêm sổ có lãi', foot: true, f: { name: old?.name || '', icon: old?.icon || '', noTotal: !!old?.noTotal, principal: d0?.principal ?? null, rate: V.rateText(d0?.rate), open: d0?.open || today(), due: d0?.due || '', from: d0 ? d0.from || '-' : '', ...(ans && { ['c:' + d0.from]: ans }) },
    change: (f, k, me) => {
      if (k === 'name') return iconLive(f, me, g0);
      if (k === 'term') f.due = V.dueAfter(f.open, f.term) || f.due;
      if (k === 'due') f.term = '';
      if (k === 'open' && f.term && f.open) { f.due = V.dueAfter(f.open, f.term); $('[data-f=due]', me.el).value = f.due; }
      if (k === 'open' || k === 'due') { const t = String(V.termOf(f.open, f.due) || ''); me.el.querySelectorAll('[data-k=term]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t)); }
      if (['principal', 'rate', 'open', 'due'].includes(k)) $('[data-est]', me.el).innerHTML = est(f);
      if (k === 'open' || k === 'from') for (const x of from) delete f['c:' + x.id]; // ngày khác hoặc nguồn khác là số đếm khác, phải trả lời lại
      if (['principal', 'open', 'from'].includes(k)) liveAsk(asOf(f), me, parts(f), cs);
    },
    view: f => `<div class="stack">${field('Tên sổ', `<input data-f="name" autocomplete="off" placeholder="Ví dụ: Sổ 6 tháng Vietcombank" value="${esc(f.name)}">`)}
      ${shut ? `<p class="sub">Gửi <span class="n">${money(d0.principal)}</span> ngày ${dmy(d0.open)}, ${d0.from ? 'từ ' + esc(srcName(d0.from)) : 'đã gửi từ trước'}. Muốn sửa ba mục này thì mở lại sổ trước.</p>` : `<div class="f"><span>Số tiền gửi</span>${moneyIn('principal', f.principal, { name: 'Số tiền gửi' })}</div>
      ${field('Lấy tiền từ', `<select data-f="from">${opts([['', 'Chọn nguồn tiền'], ...from.map(s => [s.id, s.name]), ['-', 'Đã gửi từ trước, không trừ nguồn nào']], f.from)}</select>`)}${dateField('Ngày gửi', 'open', f.open, `max="${today()}"`)}${askBox(asOf(f), parts(f), cs)}`}
      <div class="f"><span>Kỳ hạn</span><div class="chips terms" role="group" aria-label="Kỳ hạn">${V.TERMS.map(m => `<button type="button" data-act="set" data-k="term" data-v="${m}" aria-label="${m} tháng" aria-pressed="${V.termOf(f.open, f.due) === m}">${m} th</button>`).join('')}</div></div>${dateField('Ngày đáo hạn', 'due', f.due)}${field('Lãi suất, % một năm', `<input data-f="rate" inputmode="decimal" autocomplete="off" placeholder="Ví dụ: 5,5" value="${esc(f.rate)}">`)}<div class="card" data-est>${est(f)}</div>
      ${iconField(f, g0)}${noTotalBox(f)}${!old || shut ? '' : more() ? `<p class="sub">Sổ này có ${more()} khoản chuyển ngoài lần gửi đầu nên không xoá được. Xoá các khoản đó trước.</p>` : '<button class="btn bad" data-act="del">Xoá sổ</button>'}</div>`,
    acts: {
      icon: (_, me) => iconSheet(me),
      del: async (_, me) => {
        const l = txns().filter(t => t.src === id || t.dst === id);
        if (more()) return;
        if (!await ask(l.length ? `Xoá sổ ${old.name} và khoản chuyển ${money(l[0].amount)} từ ${srcName(d0.from)}?` : `Xoá sổ ${old.name}? Số tiền trong sổ sẽ mất khỏi số dư.`, 'Xoá', 'Giữ lại')) return;
        const E = V.countEdits(counts(), uid), miss = unbump(E, d0.bumps), ops = [...wipe(E, id), ...l.map(t => ['txns', 'del', t.id]), ...E.ops()];
        if (await doneOps(ops, 'Đã xoá sổ.' + leftover(miss)) !== false) me.close();
      },
    },
    save: async f => {
      const name = f.name.trim(), rate = V.parseRate(f.rate), open = f.open;
      if (!name) return at('name', 'Nhập tên sổ');
      if (sameSource(name, id)) return at('name', 'Đã có nguồn tiền hoặc sổ trùng tên');
      if (!(f.principal > 0)) return at('principal', 'Nhập số tiền gửi');
      if (!f.from) return at('from', 'Chọn nguồn tiền');
      if (!shut && past(open)) return at('open', past(open));
      if (!f.due) return at('due', 'Chọn ngày đáo hạn');
      if (f.due <= open) return at(['due', 'open'], 'Ngày đáo hạn phải sau ngày gửi');
      if (!rate) return at('rate', 'Lãi suất phải lớn hơn 0 và dưới 100, ví dụ 5,5');
      const s = { ...old, id: id || uid(), name, kind: 'deposit', icon: f.icon, noTotal: !!f.noTotal, hidden: !!old?.hidden, order: old?.order ?? Date.now() };
      const p = parts(f), q = asOf(f), src = p[0]?.id || null;
      if (old && (shut || (f.principal === d0.principal && open === d0.open && src === (d0.from || null) && (!ans || f['c:' + src] === ans)))) return await save([['sources', 'put', { ...s, deposit: { ...d0, rate, due: f.due } }]]);
      const err = countErr(q, p);
      if (err) return err;
      // Có khoản chuyển thì mốc đầu là 0 đ cuối ngày hôm trước; gửi từ trước thì mốc đầu là đủ tiền gửi cuối ngày gửi.
      const E = V.countEdits(counts(), uid), base = src ? { date: L.addDays(open, -1), amount: 0 } : { date: open, amount: f.principal };
      const was = old && S.txns.get(d0.tx), early = txns().filter(t => t !== was && (t.src === s.id || t.dst === s.id) && t.date <= base.date)[0];
      if (early) return `Sổ này có khoản chuyển khác ngày ${dmy(early.date)}. Chọn ngày gửi sớm hơn hoặc xoá khoản đó trước.`;
      const miss = old ? unbump(E, d0.bumps) : [];
      if (old) E.drop(s.id);
      E.set(base.date, s.id, base.amount);
      const bumps = bumpAll(E, q, p), t = src && { id: uid(), t: Date.now(), note: 'Gửi tiết kiệm', ...was, type: 'xfer', amount: f.principal, src, dst: s.id, date: open, excl: false };
      s.deposit = { principal: f.principal, rate, open, due: f.due, from: src, base, tx: t?.id || null, bumps };
      return await doneOps([['sources', 'put', s], ...(t ? [['txns', 'put', t]] : was ? [['txns', 'del', was.id]] : []), ...E.ops()], old ? 'Đã sửa sổ, số dư các nguồn đã tính lại.' + leftover(miss) : `Đã thêm ${name}`);
    },
  });
}
/** Tất toán: chuyển gốc về nguồn nhận, ghi lãi thành khoản thu, đóng sổ. Cùng một lần ghi. */
export function closeForm(id) {
  const s = S.sources.get(id), d = s.deposit, i = V.depositInfo(d, today());
  if (balanceOf(id) == null) return toast('Bấm Đặt lại ở trên trước đã');
  const bank = d.from && S.sources.get(d.from), laiCat = cats('in').find(c => / (lai|interest) /.test(` ${plain(c.name)} `));
  const back = f => L.balance(txns(), counts(), id, f.date || today())?.amount ?? 0, parts = f => [{ id: f.to, by: back(f) + (f.interest || 0) }];
  const sum = f => row('Tiền gốc trả về', `<span class="n">${money(back(f))}</span>`) + row('Tiền lãi', `<span class="n">${money(f.interest || 0)}</span>`) + row('Tổng nhận', `<span class="n">${money(back(f) + (f.interest || 0))}</span>`, 'line');
  sheet({
    title: i.matured ? 'Tất toán' : 'Tất toán trước hạn', foot: true, saveLabel: 'Tất toán', f: { to: bank && !bank.hidden ? bank.id : '', date: i.matured ? d.due : today(), interest: i.matured ? i.interest : null, cat: laiCat?.id || '+' },
    change: (f, k, me) => { if (['interest', 'date', 'to'].includes(k)) { liveAsk(f, me, parts(f)); $('[data-sum]', me.el).innerHTML = sum(f); } },
    view: f => `<div class="stack"><h2>${esc(s.name)}</h2><div class="f"><span>Tiền lãi thật nhận</span>${moneyIn('interest', f.interest, { name: 'Tiền lãi thật nhận' })}</div><p class="sub">${i.matured ? 'Đang điền sẵn số ước tính, bạn sửa theo số ngân hàng trả.' : `Rút trước hạn thường được ít lãi hơn nhiều. Đợi tới ${dmy(d.due)} thì lãi dự kiến là ${money(i.interest)}. Không có lãi thì nhập 0.`}</p>
      ${field('Tiền về nguồn', srcSelect('to', f.to, false))}${dateField('Ngày tất toán', 'date', f.date, `min="${d.open}" max="${today()}"`)}${askBox(f, parts(f))}${field('Nhóm thu của tiền lãi', `<select data-f="cat">${opts([...(laiCat ? [] : [['+', 'Tiền lãi (tạo nhóm mới)']]), ...cats('in').map(c => [c.id, c.name])], f.cat)}</select>`)}<div class="card"><table class="sum" data-sum>${sum(f)}</table></div></div>`,
    save: async f => {
      if (f.interest == null) return at('interest', 'Nhập tiền lãi thật nhận, không có thì nhập 0');
      if (!f.to) return at('to', 'Chọn nguồn nhận tiền');
      if (past(f.date)) return at('date', past(f.date));
      if (f.date < d.open) return at('date', `Ngày tất toán không được trước ngày gửi ${dmy(d.open)}`);
      const l = later(f.date, id), amount = back(f), p = parts(f);
      if (l) return `Sổ này có số đếm ngày ${dmy(l.date)}. Chọn ngày tất toán từ đó trở đi.`;
      if (txns().some(t => (t.src === id || t.dst === id) && t.date > f.date)) return at('date', 'Sổ này còn khoản chuyển sau ngày tất toán. Chọn ngày muộn hơn.');
      if (amount < 0) return 'Sổ đang âm tiền. Kiểm tra lại các khoản chuyển của sổ.';
      const err = countErr(f, p);
      if (err) return err;
      const E = V.countEdits(counts(), uid), bumps = bumpAll(E, f, p), T = Date.now(), ops = [];
      if (sameDay(f.date, id)) bumps.push(E.bump(f.date, id, -amount));
      const x = amount && { id: uid(), t: T, type: 'xfer', amount, src: id, dst: f.to, date: f.date, note: 'Tất toán', excl: false };
      let cat = f.cat;
      if (f.interest && cat === '+') { cat = uid(); ops.push(['cats', 'put', { id: cat, name: 'Tiền lãi', kind: 'in' }]); }
      const y = f.interest && { id: uid(), t: T + 1, type: 'in', amount: f.interest, src: f.to, cat, date: f.date, note: `Lãi ${s.name}`, excl: false };
      for (const t of [x, y]) if (t) ops.push(['txns', 'put', t]);
      ops.push(['sources', 'put', { ...s, hidden: true, deposit: { ...d, closed: { date: f.date, to: f.to, back: amount, interest: f.interest, tx: [x, y].filter(Boolean).map(t => t.id), bumps } } }], ...E.ops());
      return await doneOps(ops, `Đã tất toán. ${money(amount + f.interest)} về ${srcName(f.to)}`);
    },
  });
}
Object.assign(ACT, {
  savings: savingsView, goalNew: () => goalForm(), depNew: () => depForm(), closeDep: d => closeForm(d.id),
});
