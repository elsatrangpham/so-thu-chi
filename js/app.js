// Khởi động app và các sự kiện chung.
import { S, load, commit } from './db.js';
import { $, esc, today, U, sheets, cats, toast, refresh, ACT, render } from './core.js';
import { bookBody, pickPeriod } from './book.js';
import './home.js';
import './count.js';
import './more.js';
import './tx.js';
import './sources.js';
import './savings.js';
import './cats.js';
import './report.js';
import './budget.js';
import './debt.js';
import './recur.js';
import './settings.js';
import './import.js';
import './backup.js';
import { startLock, whenOpen } from './lock.js';

document.addEventListener('touchstart', () => {}, { passive: true }); // Safari cần dòng này thì nút mới đổi màu lúc đang chạm
startLock(); // trước mọi thứ khác: nếu có PIN thì che màn hình rồi mới đọc và vẽ dữ liệu

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act]?.(b.dataset); });
document.addEventListener('change', e => {
  const k = e.target.dataset.ch, v = e.target.value;
  if (k === 'month') pickPeriod(v);
  if (k === 'filter') { U.filter = v; render(); }
  if (k === 'repMonth') { U.repMonth = v; sheets.at(-1).draw(); }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'find') return;
  const was = !!U.find; U.find = e.target.value;
  if (was === !!U.find) $('#book').innerHTML = bookBody();
  else { render(); const i = $('#find'); i.focus(); i.setSelectionRange(U.find.length, U.find.length); }
});
let day = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (day !== today()) { day = today(); refresh(); } navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); } });

const DEFAULT = { out: ['Ăn uống', 'Cà phê', 'Di chuyển', 'Hoá đơn', 'Mua sắm', 'Sức khoẻ', 'Giải trí', 'Gia đình', 'Giáo dục', 'Chi khác'], in: ['Lương', 'Thưởng', 'Tiền lãi', 'Thu khác'] };
try {
  await load();
  if (!S.cats.size) await commit(Object.entries(DEFAULT).flatMap(([kind, l]) => l.map((name, i) => ['cats', 'put', { id: `${kind}-${i}`, name, kind }])));
  navigator.storage?.persist?.().catch(() => {});
  // Không await ở đây: phần cập nhật app bên dưới phải chạy cả khi đang khoá.
  whenOpen().then(render);
} catch (e) {
  console.error(e);
  $('#page').innerHTML = `<div class="card"><h2>Không mở được dữ liệu trên máy</h2><p>Nếu đang dùng chế độ duyệt web riêng tư, hãy mở lại ở tab thường. Chi tiết: ${esc(e?.message)}</p></div>`;
}
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => {
    const ask = w => toast('Có bản mới của app', 'Cập nhật', () => w.postMessage('update'));
    if (r.waiting && had) ask(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
  }).catch(console.error);
}
