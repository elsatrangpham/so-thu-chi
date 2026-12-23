import * as L from './logic.js';
import { S, meta } from './db.js';
import { $, esc, hero, money, dmy, today, amt, label, standalone, isIOS, U, sheets, txns, counts, srcs, totalSrcs, srcName, newest, save, empty, txRow, inOut, ico, badge, day, dailySrcs, PAGES, ACT, render } from './core.js';
import { huge } from './book.js';
import { openDiffs, dueCount, dueNames } from './count.js';
import { srcIcon } from './icons.js';
import { srcView } from './sources.js';
import { savingSummary } from './savings.js';
import { budgetRows } from './budget.js';
import { dueRules } from './recur.js';
import { backup } from './backup.js';

export function home() {
  const now = today(), list = srcs(), b = new Map(list.map(s => [s.id, L.balance(txns(), counts(), s.id, now)]));
  const total = totalSrcs().reduce((a, s) => a + ((b.get(s.id) || L.balance(txns(), counts(), s.id, now))?.amount || 0), 0), m = L.monthOf(now), r = L.monthTotals(txns(), m);
  const unknown = totalSrcs().length > 0 && totalSrcs().every(s => !(b.get(s.id) || L.balance(txns(), counts(), s.id, now)));
  const due = dueCount(), diffs = openDiffs(), rules = dueRules(), bk = meta('backup'), n = S.txns.size;
  const out = [], todo = [];
  const job = (icon, title, sub, act, attrs = '', warn = '') => todo.push(`<button class="row job ${warn}" data-act="${act}" ${attrs}><i class="badge">${warn ? '!' : ico(icon)}</i><span class="grow"><b>${title}</b>${sub ? `<span class="sub line">${sub}</span>` : ''}</span><span class="chev"></span></button>`), some = (l, x = 'khoản') => esc(l.slice(0, 2).join(', ') + (l.length > 2 ? ` và ${l.length - 2} ${x} khác` : ''));
  if (isIOS && !standalone) out.push(`<div class="note"><b>Thêm vào màn hình chính trước khi nhập dữ liệu.</b><br>Bấm nút Chia sẻ của Safari, chọn "Thêm vào MH chính", rồi mở app từ biểu tượng mới. Safari và app ngoài màn hình chính lưu dữ liệu riêng, không dùng chung.</div>`);
  if (due) job('count', `Đếm tiền ${day(due).toLowerCase()}`, `Chưa đếm: ${esc(dueNames(due))}`, 'count', `data-date="${due}"`);
  if (diffs.length === 1) { const { c, s, r } = diffs[0]; job('', `${esc(srcName(s))} ${r.diff > 0 ? 'dư' : 'thiếu'} ${amt(Math.abs(r.diff))}`, `Số đếm ${day(c.date).toLowerCase()} ${r.diff > 0 ? 'nhiều' : 'ít'} hơn sổ`, 'recon', `data-id="${esc(c.id)}" data-src="${esc(s)}"`, 'warn'); }
  else if (diffs.length) job('', `${diffs.length} chỗ lệch chưa xử lý`, some(diffs.map(({ c, s }) => `${srcName(s)} ${day(c.date).toLowerCase()}`), 'chỗ'), 'counts', '', 'warn');
  const sv = savingSummary();
  if (sv?.due.length === 1) job('passbook', `${esc(sv.due[0].name)} đã đáo hạn`, `Ngày ${dmy(sv.due[0].deposit.due)}`, 'srcView', `data-id="${esc(sv.due[0].id)}"`);
  else if (sv?.due.length) job('passbook', `${sv.due.length} sổ tiết kiệm đã đáo hạn`, some(sv.due.map(s => s.name), 'sổ'), 'savings');
  if (rules.length === 1) { const r = rules[0]; job('recurring', `${esc(label(r))} tới hạn`, `${day(L.recurDate(r))} · ${amt(r.amount)}${r.note?.trim() ? ' · ' + esc(r.note) : ''}`, 'recurring'); }
  else if (rules.length) job('recurring', `${rules.length} khoản định kỳ tới hạn`, some(rules.map(label)), 'recurring');
  if (n && list.length && !meta('countDay')) job('count', 'Chọn ngày đếm hằng tháng', '', 'settings');
  const save = n >= 20 && (!bk || L.addDays(bk, 30) < now); // nhắc sao lưu không bao giờ bị gấp
  if (save) job('save', bk ? `Sao lưu lần cuối ${dmy(bk)}` : 'Chưa sao lưu lần nào', 'Xoá app là mất dữ liệu', 'backup');
  const last = save ? todo.pop() : '', rest = todo.length + !!last > 3 && !U.allJobs ? todo.splice(last ? 1 : 2).length : 0;
  if (rest) todo.push(`<button class="row job" data-act="allJobs"><span class="grow">Còn ${rest} việc nữa</span><span class="chev"></span></button>`);
  if (last) todo.push(last);
  const monthBox = `<div class="inner${huge(r)}"><div class="head"><h2>${L.monthName(m)}</h2><button class="link" data-act="report" data-now="1">Báo cáo</button></div>${inOut(r)}</div>`, jobs = todo.length ? `<div class="card list">${todo.join('')}</div>` : '';
  if (list.length) out.push(`<section class="card top"><h1 class="sub">Tổng số dư</h1>${hero(unknown ? 'Chưa rõ' : money(total))}${unknown ? n ? '<p class="sub">Đếm tiền lần đầu để biết số dư.</p>' : '<button class="btn alt" data-act="count">Nhập số dư</button>' : ''}${monthBox}</section>`, jobs);
  else out.push(jobs);
  if (!list.length) out.push(`<div><h1>Sổ Thu Chi</h1><p class="sub">Dữ liệu chỉ lưu trên máy này.</p></div><div class="card stack"><div><h2>1. Thêm nguồn tiền</h2><p class="sub">Tiền mặt, ngân hàng, ví điện tử, kèm số dư đang có.</p></div><button class="btn" data-act="source">Thêm nguồn tiền</button><div><h2>2. Chuyển dữ liệu từ Money Lover</h2><p class="sub">Chọn file CSV đã xuất. File được đọc ngay trên máy.</p></div><button class="btn alt" data-act="import">Nhập file CSV</button></div>`);
  else if (!n) out.push(empty('Chưa có khoản nào. Bấm dấu + để ghi.'));
  if (n && !list.length) out.push(`<section class="card top">${monthBox}</section>`);
  if (list.length) {
    const row = (attrs, icon, name, sub, v) => `<button class="row" ${attrs}>${badge(icon)}<span class="grow"><b>${name}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</span><span class="n chev">${v}</span></button>`;
    out.push(`<section class="tight"><h2>Nguồn tiền</h2><div class="card list">${dailySrcs().map(s => { const x = b.get(s.id); return row(`data-act="srcView" data-id="${esc(s.id)}"`, srcIcon(s), esc(s.name), [!x && 'chưa đếm lần nào', s.noTotal && 'không tính vào tổng'].filter(Boolean).join(' · '), x ? money(x.amount) : 'Chưa rõ'); }).join('')}${sv ? row('data-act="savings"', 'piggy', 'Tiết kiệm', [sv.out && 'có khoản không tính vào tổng', sv.lost && 'có khoản mất số dư ban đầu'].filter(Boolean).join(' · '), money(sv.amount)) : ''}${!n && list.length < 3 ? '<button class="row" data-act="source"><span class="grow"><b>Thêm nguồn khác</b></span><span class="chev"></span></button>' : ''}</div></section>`);
  }
  if (n) out.push(`<section class="tight"><div class="head"><h2>Vừa ghi</h2><button class="link" data-act="seeBook">Xem sổ</button></div><div class="card list">${txns().sort(newest).slice(0, 3).map(t => txRow(t, true)).join('')}</div></section>`);
  const bs = budgetRows();
  if (bs) out.push(`<section class="tight"><div class="head"><h2>Ngân sách</h2><button class="link" data-act="budgets">Xem hết</button></div><div class="card list">${bs}</div></section>`);
  return out.join('');
}
PAGES.home = home;
const spot = {}; // chỗ đang cuộn tới của từng tab
Object.assign(ACT, {
  allJobs: () => { U.allJobs = true; render(); },
  /** Đổi tab thì nhớ chỗ đang cuộn, bấm lại tab đang đứng thì về đầu trang. top: luôn mở ở đầu trang. */
  tab: d => {
    const same = U.tab === d.k && !d.top;
    sheets.slice().forEach(s => s.close());
    if (!same) spot[U.tab] = U.calDay ? 0 : scrollY; // đang xem một ngày thì lúc quay lại danh sách đã khác
    U.tab = d.k; U.calDay = ''; render();
    if (same && !matchMedia('(prefers-reduced-motion: reduce)').matches) scrollTo({ top: 0, behavior: 'smooth' }); else scrollTo(0, same || d.top ? 0 : spot[d.k] || 0);
  },
});
