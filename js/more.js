import { meta } from './db.js';
import { $, dmy, cats, ico, PAGES } from './core.js';
import { backup, restore } from './backup.js';
import { lockState } from './lock.js';

export function more() {
  const g = (t, l) => `<section class="tight"><h2>${t}</h2><div class="card list">${l.map(([a, n, d]) => `<button class="row" data-act="${a}"><span class="grow"><b>${n}</b>${d ? `<span class="sub">${d}</span>` : ''}</span><span class="chev"></span></button>`).join('')}</div></section>`;
  const bk = meta('backup');
  return `<h1>Thêm</h1><section class="tight"><h2>Theo dõi</h2><div class="tiles">${[['report', 'Báo cáo'], ['budgets', 'Ngân sách'], ['debts', 'Vay nợ'], ['recurring', 'Khoản định kỳ'], ['savings', 'Tiết kiệm']].map(([a, t]) => `<button data-act="${a}">${ico(a === 'savings' ? 'piggy' : a)}<b>${t}</b></button>`).join('')}</div></section>`
    + g('Thiết lập', [['sources', 'Nguồn tiền'], ['cats', 'Nhóm thu chi'], ['settings', 'Ngày đếm hằng tháng'], ['lock', 'Khoá app', lockState()]])
    + g('Dữ liệu', [['import', 'Nhập từ Money Lover', 'File CSV, đọc ngay trên máy'], ['backup', 'Sao lưu', bk ? 'Lần gần nhất ' + dmy(bk) : 'Chưa sao lưu lần nào'], ['restore', 'Khôi phục từ bản sao lưu'], ['csv', 'Xuất giao dịch ra CSV', 'Lọc theo thời gian, nguồn tiền, nhóm'], ...(meta('imports', []).length ? [['imports', 'Các lần đã nhập', 'Hoàn tác một lần nhập']] : [])]);
}
PAGES.more = more;
