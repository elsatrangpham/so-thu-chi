import { meta } from './db.js';
import { dmy, day, ico, PAGES } from './core.js';
import { backup, restore } from './backup.js';
import { lockState } from './lock.js';
import { dueCount, openDiffs } from './count.js';

export function more() {
  const g = (t, l) => `<section class="tight"><h2>${t}</h2><div class="card list">${l.map(([a, n, d]) => `<button class="row" data-act="${a}"><span class="grow"><b>${n}</b>${d ? `<span class="sub">${d}</span>` : ''}</span><span class="chev"></span></button>`).join('')}</div></section>`;
  const bk = meta('backup'), due = dueCount(), diffs = openDiffs().length, wait = [due && `tới hạn ${day(due).toLowerCase()}`, diffs && `${diffs} chỗ lệch`].filter(Boolean).join(', ');
  return `<h1>Thêm</h1><section class="tight"><h2>Theo dõi</h2><div class="tiles"><button data-act="counts">${ico('count')}<b class="grow">Đếm tiền</b>${wait ? `<span class="tag diff">${wait}</span>` : ''}</button>${[['budgets', 'Ngân sách'], ['debts', 'Vay nợ'], ['recurring', 'Định kỳ'], ['savings', 'Tiết kiệm']].map(([a, t]) => `<button data-act="${a}">${ico(a === 'savings' ? 'piggy' : a)}<b>${t}</b></button>`).join('')}</div></section>`
    + g('Thiết lập', [['sources', 'Nguồn tiền'], ['cats', 'Nhóm thu chi'], ['settings', 'Ngày đếm hằng tháng'], ['lock', 'Khoá app', lockState()]])
    + g('Dữ liệu', [['import', 'Nhập từ Money Lover'], ['backup', 'Sao lưu', bk ? 'Lần gần nhất ' + dmy(bk) : 'Chưa sao lưu lần nào'], ['restore', 'Khôi phục từ bản sao lưu'], ['csv', 'Xuất giao dịch ra CSV'], ...(meta('imports', []).length ? [['imports', 'Các lần đã nhập']] : [])]);
}
PAGES.more = more;
