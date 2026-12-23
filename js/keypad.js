// Ô số tiền và bàn phím riêng của app. Ô vẫn là ô nhập thật, nên dán, bàn phím rời và trình đọc màn hình dùng bình thường.
import * as L from './logic.js';
import { $, esc, money } from './core.js';

export const moneyVal = n => n == null ? '' : money(n).slice(0, -2);
const signed = i => i.dataset.signed !== undefined;
const calcLine = (x, neg) => { const r = x && L.calc(x, neg); return !x || r.part ? '' : r.error || '= ' + money(r.value); };
/** Dọn chữ vừa gõ thành số có dấu chấm hàng nghìn hoặc phép tính, giữ con trỏ đúng chỗ. */
export function formatMoney(i) {
  const n = L.calcLen(i.value.slice(i.selectionStart ?? i.value.length)), r = i.value.includes('=') && L.calc(i.value, signed(i));
  i.value = r && !r.error ? moneyVal(r.value) : L.calcText(i.value, signed(i));
  let p = i.value.length, k = n;
  while (p > 0 && k > 0) if (!'. '.includes(i.value[--p])) k--;
  if (document.activeElement === i) i.setSelectionRange(p, p);
  if (p === i.value.length) i.scrollLeft = i.scrollWidth;
}
/** Đang gõ dở dấu cuối thì lấy phần đã đủ, để số xem trước không nhấp nháy. */
export const readMoney = i => {
  if (L.hasOp(i.value)) return L.calc(L.calcTrim(i.value), signed(i)).value ?? null;
  const d = i.value.replace(/\D/g, '');
  return d ? (i.value.startsWith('−') ? -1 : 1) * Number(d) || 0 : null;
};
/** Hiện kết quả dưới ô, trả phép tính đang gõ hoặc ''. */
export function showCalc(i) {
  const x = L.hasOp(i.value) ? i.value : '';
  i.classList.toggle('expr', !!x);
  $('output', i.closest('.calc')).textContent = calcLine(x, signed(i));
  return x;
}
export const calcError = i => L.hasOp(i.value) ? L.calc(i.value, signed(i)).error : '';
export const moneyIn = (k, v, { big, signed, name = 'Số tiền' } = {}) => `<div class="calc"><div class="amt"><input data-f="${esc(k)}" data-money ${signed ? 'data-signed' : ''} class="${big ? 'big' : ''}" inputmode="none" enterkeyhint="done" autocomplete="off" aria-label="${esc(name)}" placeholder="0" value="${moneyVal(v)}"></div><output aria-live="polite"></output></div>`;

// ---------- bàn phím ----------
const KEYS = [['C', 'Xoá hết', 'op'], ['÷', 'Chia', 'op'], ['×', 'Nhân', 'op'], ['del', 'Xoá một số', 'op'], ['7'], ['8'], ['9'], ['−', 'Trừ', 'op'], ['4'], ['5'], ['6'], ['+', 'Cộng', 'op'], ['1'], ['2'], ['3'], ['ok', 'Xong', 'done'], ['0'], ['00', 'Hai số không'], ['000', 'Ba số không']];
const FACE = { del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7zM11.5 9.5l5 5M16.5 9.5l-5 5"/></svg>', ok: 'Xong' };
let box, cur = null, turn = 0, first = '', down = false, hot = false, hotT, rep, late = false, scroll = null, old = false, born = 0;
const home = () => cur?.closest('dialog') || document.body;
const fire = (i, type = 'input') => i.dispatchEvent(new Event(type, { bubbles: true }));
/** Số có sẵn trong ô: chữ số gõ đầu tiên sẽ thay nó, nên tô nền như đang được chọn. */
function setOld(v) {
  const a = cur?.closest('.amt');
  old = v;
  if (!a) return;
  if (v) { const c = getComputedStyle(cur); a.dataset.old = cur.value; a.style.setProperty('--of', `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`); } else delete a.dataset.old;
  $('[role=status]', box).textContent = v ? `Gõ số mới để thay ${cur.value}` : '';
}
function build() {
  box = document.createElement('div');
  box.className = 'kpad'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Bàn phím số tiền');
  box.innerHTML = `<div class="hints" role="group" aria-label="Số tiền hay dùng"></div><div class="kgrid">${KEYS.map(([k, n, c = '']) => `<button type="button" tabindex="-1" class="${c}" data-n="${k}" ${n ? `aria-label="${n}"` : ''}>${FACE[k] || k}</button>`).join('')}</div><p class="vh" role="status"></p>`;
  const key = e => e.target.closest('[data-n]')?.dataset.n, stop = () => clearTimeout(rep);
  // Ăn phím ngay khi chạm xuống. click chỉ còn dùng cho trình đọc màn hình.
  box.addEventListener('pointerdown', e => {
    const k = key(e);
    if (!k || e.button) return;
    clearTimeout(hotT); hot = true;
    if (k === 'ok' || k === 'next') { hot = false; return; } // Xong đợi nhấc tay, để cú chạm không lọt xuống nút nằm dưới bàn phím
    press(k);
    stop();
    if (k === 'del') { const again = () => { press('del'); rep = setTimeout(again, 80); }; rep = setTimeout(again, 450); }
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(t, () => { stop(); clearTimeout(hotT); hotT = setTimeout(() => { hot = false; }, 400); });
  box.addEventListener('mousedown', e => e.preventDefault()); // giữ con trỏ ở ô số tiền
  box.addEventListener('contextmenu', e => e.preventDefault());
  box.addEventListener('click', e => {
    e.stopPropagation();
    const h = e.target.closest('[data-v]'), k = key(e);
    if (h) put(moneyVal(+h.dataset.v), true);
    else if (k && !hot) press(k);
  });
}
/** Chèn chữ tại con trỏ. fill: điền trọn một số, chỉ nối vào khi ngay trước con trỏ là dấu tính. */
function put(s, fill) {
  const i = cur;
  if (!i?.isConnected || !s) return;
  if (document.activeElement !== i) i.focus({ preventScroll: true });
  let a = i.selectionStart ?? i.value.length, z = i.selectionEnd ?? a;
  if (old) { z = i.value.length; a = /\d/.test(s) ? 0 : z; } // chữ số thì thay số cũ, dấu tính thì tính tiếp
  else if (fill && !(z === i.value.length && /[+−×÷]\s*$/.test(i.value.slice(0, a)))) { a = 0; z = i.value.length; }
  const end = i.value.slice(z), v = L.noFraction(i.value.slice(0, a) + s + end, signed(i)), p = v.endsWith(end) ? v.length - end.length : v.length;
  i.value = v; i.setSelectionRange(p, p);
  sent(i);
}
function sent(i) { fire(i); reveal(i, home()); $('[role=status]', box).textContent = i.value; }
function erase() {
  const i = cur;
  if (old) i.setSelectionRange(i.value.length, i.value.length);
  let a = i.selectionStart, z = i.selectionEnd;
  if (a === z) { while (a > 0 && '. '.includes(i.value[a - 1])) a--; z = a; a = Math.max(0, a - 1); }
  i.value = i.value.slice(0, a) + i.value.slice(z); i.setSelectionRange(a, a);
  sent(i);
}
function press(k) {
  if (!cur?.isConnected) return hide();
  if (document.activeElement !== cur) cur.focus({ preventScroll: true });
  if (k === 'ok') return done();
  if (k === 'next') return next();
  if (k === 'C') { cur.value = ''; return sent(cur); }
  if (k === 'del') return erase();
  put(k);
}
/** Bỏ dấu tính thừa ở cuối. false khi phép tính sai: ở lại ô, câu lỗi đang hiện dưới ô. */
function ready() {
  const t = L.calcTrim(cur.value);
  if (t !== cur.value) { cur.value = t; fire(cur); }
  return !calcError(cur);
}
/** Xong: tính ra kết quả rồi đóng. */
const done = () => { if (ready()) hide(); };
/** Ô tiền kế trong màn có bật next, bỏ qua ô đang ẩn. */
const after = () => { const d = home(), l = d.dataset?.next === undefined ? [] : [...d.querySelectorAll('[data-money]')].filter(i => i === cur || i.offsetParent && !i.disabled); return l[l.indexOf(cur) + 1]; };
/** Tiếp: chốt phép tính, sang ô kế, bàn phím đứng yên. */
function next() {
  const i = after();
  if (!i || !ready()) return;
  i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length);
}
/** Còn ô tiền phía sau thì phím Xong nhường nửa trên cho phím Tiếp. */
function nextKey() {
  const b = $('.next', box), on = !!after();
  box.classList.toggle('multi', on);
  if (on && !b) $('.done', box).insertAdjacentHTML('beforebegin', '<button type="button" tabindex="-1" class="next" data-n="next" aria-label="Tiếp, sang ô sau">Tiếp</button>');
  if (!on) b?.remove();
}
/** Đóng bàn phím. Phép tính đã đủ thì thay bằng kết quả. */
export function hide() {
  const i = cur, d = home();
  if (!i) return;
  setOld(false); cur = null; late = false;
  clearTimeout(rep);
  if (i.isConnected) {
    const r = L.hasOp(i.value) && L.calc(i.value, signed(i));
    if (r && !r.error) { i.value = moneyVal(r.value); fire(i); }
    if (i.value !== first) fire(i, 'change');
  }
  i.closest('.calc')?.classList.remove('on');
  if (document.activeElement === i) i.blur();
  box.classList.remove('up'); d.classList.remove('kp');
}
/** Hàng gợi ý do màn đang mở cung cấp qua hints(tên ô). */
function hintRow() {
  const l = home().hints?.(cur.dataset.f, signed(cur)) || [], h = $('.hints', box);
  h.innerHTML = l.map(n => `<button type="button" tabindex="-1" data-v="${n}" aria-label="Điền ${moneyVal(n)} đồng">${moneyVal(n)}</button>`).join('');
  h.hidden = !l.length; h.scrollLeft = 0;
}
function show(i) {
  if (!box) build();
  if (cur === i) return;
  if (cur) { const o = cur; setOld(false); cur = null; settle(o); }
  const d = i.closest('dialog') || document.body, up = box.classList.contains('up') && box.parentElement === d;
  cur = i; first = i.value; turn++; born = Date.now();
  if (!up) { box.classList.remove('up'); d.append(box); }
  hintRow(); nextKey();
  i.closest('.calc').classList.add('on');
  setOld(/\d/.test(i.value) && !L.hasOp(i.value));
  d.style.setProperty('--kph', box.offsetHeight + 'px'); d.classList.add('kp');
  if (!up) { box.offsetHeight; box.classList.add('up'); }
  scroll = () => { if (cur === i) reveal(i, d); };
  if (!down) setTimeout(moved);
}
// Cuộn sau khi cú chạm đã xong, nếu không thì nhấc tay trúng chỗ khác.
const moved = () => { const go = scroll; scroll = null; go?.(); };
/** Rời ô này sang ô tiền khác: chốt phép tính, không đóng bàn phím. */
function settle(i) {
  i.closest('.calc')?.classList.remove('on');
  if (!i.isConnected) return;
  const r = L.hasOp(i.value) && L.calc(i.value, signed(i));
  if (r && !r.error) { i.value = moneyVal(r.value); fire(i); }
  fire(i, 'change');
}
/** Kéo màn để khung của ô, và hàng nút chọn nhóm hay chọn người ngay dưới nếu có, nằm giữa thanh tiêu đề và bàn phím. */
function reveal(i, d) {
  const b = i.closest('.amount,.f') || i.closest('.calc'), chip = b.matches('.amount') && $('.chips button', b.nextElementSibling || b), low = (chip || b).getBoundingClientRect().bottom, at = i.getBoundingClientRect(), top = ($('.bar', d)?.getBoundingClientRect().bottom || 0) + 8, end = innerHeight - box.offsetHeight - 4 + (d === document.body ? 0 : d.getBoundingClientRect().top); // màn đang trượt vào thì tính theo màn
  const head = d.dataset?.next === undefined ? at.top : b.getBoundingClientRect().top; // nhiều ô liền nhau thì phải thấy cả tên của ô
  if (low > end) d.scrollTop += Math.min(low - end, head - top);
  else if (head < top) d.scrollTop -= top - head + 20;
}
/** Ô đang gõ còn nằm trong vùng nhìn thấy, giữa thanh tiêu đề và bàn phím. */
const seen = d => { const r = cur.getBoundingClientRect(); return r.bottom > ($('.bar', d)?.getBoundingClientRect().bottom || 0) && r.top < innerHeight - box.offsetHeight; };
/** Vẽ lại form: gọi trước, trả hàm gọi sau khi vẽ. stay(tên ô): còn giữ bàn phím không. Ô đã khuất thì đóng, vì giữ lại là màn nhảy về ô đó. */
export function redraw(d, stay) {
  if (!cur || home() !== d) return () => {};
  const k = cur.dataset.f, y = stay(k) && seen(d), was = first, v = cur.value, o = old;
  if (!y) { hide(); return () => {}; }
  return () => {
    const i = $(`[data-money][data-f="${CSS.escape(k)}"]`, d);
    cur = null;
    if (!i) { box.classList.remove('up'); return d.classList.remove('kp'); }
    i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); show(i); first = was;
    if (!o && i.value === v) setOld(false); // đang gõ dở thì gõ tiếp, số do app vừa điền thì thay được
  };
}
const isMoney = t => t?.dataset?.money !== undefined;
document.addEventListener('focusin', e => { if (isMoney(e.target)) { show(e.target); late = true; setTimeout(() => { late = false; }, 500); } });
// Đang nhấn giữ thì đợi nhấc tay mới đóng, để nút sắp bấm không bị xê dịch dưới ngón tay.
const check = () => { if (cur && !down && document.activeElement !== cur && !isMoney(document.activeElement) && !box.contains(document.activeElement)) hide(); };
document.addEventListener('focusout', e => { if (e.target === cur) setTimeout(check); });
// Điện thoại gửi mousedown, mouseup sau pointerup, nên phải đợi cả hai.
let upT;
for (const t of ['pointerdown', 'mousedown']) document.addEventListener(t, () => { clearTimeout(upT); down = true; }, true);
for (const t of ['pointerup', 'mouseup', 'pointercancel']) document.addEventListener(t, () => { clearTimeout(upT); upT = setTimeout(() => { down = false; check(); moved(); }, 40); }, true);
document.addEventListener('click', e => {
  if (!cur) return;
  // Chạm lần đầu vào ô đã có số: để con trỏ ở cuối. Lần sau thì đặt đâu tuỳ ý.
  if (e.target === cur) { if (late) { late = false; cur.setSelectionRange(cur.value.length, cur.value.length); } else setOld(false); return; }
  const i = cur, n = turn;
  if (i.closest('.calc').contains(e.target)) return i.focus({ preventScroll: true }); // chạm vào chữ đ hay dòng kết quả
  if (!box.contains(e.target)) setTimeout(() => { if (turn === n) hide(); }); // iPhone không tự rời ô khi chạm vào khoảng trống
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && isMoney(e.target)) { e.preventDefault(); if (cur) done(); } });
document.addEventListener('beforeinput', e => {
  if (!cur || e.target !== cur || !e.cancelable) return;
  if (e.inputType === 'deleteContentBackward') { if (old || cur.selectionStart === cur.selectionEnd) { e.preventDefault(); erase(); } }
  else if (e.data?.length > 1) { e.preventDefault(); put(L.pasteText(e.data)); } // đọc chính tả, tự điền: hiểu như số dán
  else if (old && e.data) { e.preventDefault(); if (/[\d+−×÷*/:xX\-–]/.test(e.data)) put(e.data); }
});
document.addEventListener('input', e => { if (old && e.target === cur) setOld(false); }, true);
// Dời con trỏ hay bôi chọn trong số cũ thì gõ chèn bình thường. Lúc vừa chạm vào, máy tự đặt con trỏ nên bỏ qua.
document.addEventListener('selectionchange', () => { if (old && Date.now() - born > 600 && document.activeElement === cur && cur.selectionStart !== cur.value.length) setOld(false); });
document.addEventListener('paste', e => {
  if (e.target !== cur) return;
  e.preventDefault();
  put(L.pasteText(e.clipboardData?.getData('text') || ''));
}, true);
