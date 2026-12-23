import { meta, setMeta } from './db.js';
import { $, today, save, sheet, field, opts, ACT } from './core.js';

export const settingsForm = () => sheet({
  title: 'Ngày đếm hằng tháng', foot: true, f: { day: String(meta('countDay') || '') },
  view: f => `<div class="stack">${field('Đếm vào', `<select data-f="day">${opts([['', 'Không nhắc'], ...Array.from({ length: 28 }, (_, i) => [String(i + 1), 'Ngày ' + (i + 1)]), ['31', 'Ngày cuối tháng']], f.day)}</select>`)}<p class="sub">Tới hạn, app nhắc ở Tổng quan khi bạn mở lên, không gửi thông báo.</p></div>`,
  save: f => save([setMeta('countDay', +f.day || null), setMeta('countSince', today())]),
});
Object.assign(ACT, {
  settings: settingsForm,
});
