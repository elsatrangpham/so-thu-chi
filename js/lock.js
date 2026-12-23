// Khoá app: màn PIN phủ lên mọi thứ, Face ID qua passkey của máy, và mục cài đặt trong tab Khác.
// Khoá chỉ che màn hình, không mã hoá dữ liệu.
import { meta, replaceAll } from './db.js';
import { $, esc, dmy, toast, sheet, field, opts, plain, ACT, U, render } from './core.js';
import { wipeOld } from './backup.js';
import { PIN_LEN, readLock, writeLock, clearLock, setPin, checkPin, waitLeft, passed, b64, unb64 } from './lockstore.js';

const root = document.documentElement;
let lockEl = null, hiddenAt = 0, waiting = [], asking = null;
export const lockState = () => { const c = readLock(); return !c ? 'Đang tắt' : c.face ? 'Đang bật PIN và Face ID' : 'Đang bật PIN'; };
/** Xong ngay nếu đang mở, không thì đợi tới lúc mở khoá. */
export const whenOpen = () => lockEl ? new Promise(ok => waiting.push(ok)) : Promise.resolve();

// ---------- Face ID ----------
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const faceReady = async () => { try { return !!navigator.credentials && await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable() === true; } catch { return false; } };
async function faceAdd() {
  const c = await navigator.credentials.create({ publicKey: {
    challenge: rnd(32), rp: { name: 'Sổ Thu Chi' }, user: { id: rnd(16), name: 'Sổ Thu Chi', displayName: 'Sổ Thu Chi' }, attestation: 'none', timeout: 60000,
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
  } });
  if (!c) throw new Error('Không tạo được');
  writeLock({ face: b64(c.rawId) });
}
/** true khi máy xác nhận đúng chủ. Không có máy chủ nên chỉ kiểm tra tại chỗ: đúng passkey, đúng câu hỏi vừa đặt, máy đã xác minh người dùng. */
async function faceCheck() {
  const id = readLock()?.face;
  if (!id) return false;
  asking?.abort();
  const me = asking = new AbortController(), challenge = rnd(32);
  try {
    const r = await navigator.credentials.get({ signal: me.signal, publicKey: { challenge, timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: unb64(id), transports: ['internal'] }] } });
    const said = JSON.parse(new TextDecoder().decode(r.response.clientDataJSON)).challenge.replace(/-/g, '+').replace(/_/g, '/');
    if (b64(r.rawId) !== id || said !== b64(challenge).replace(/=+$/, '') || !(new Uint8Array(r.response.authenticatorData)[32] & 4)) return false;
    passed();
    return true;
  } catch { return false; } finally { if (asking === me) asking = null; }
}

// ---------- bàn phím số ----------
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'face', '0', 'del'];
/** onPin(pin) trả câu báo lỗi hoặc không trả gì. guard: đang nhập PIN hiện tại nên phải theo thời gian chờ. */
function pinPad(el, { title, sub = '', guard, face, onFace, onPin }) {
  let pin = '', busy = false, msg = '';
  const mine = el.pad = {}, live = () => el.isConnected && el.pad === mine && !!$('.dots', el);
  el.innerHTML = `<div class="pad"><h2 tabindex="-1">${esc(title)}</h2><p class="sub">${esc(sub)}</p><p class="dots" role="status"></p><p class="msg" role="alert"></p><div class="keys">${KEYS.map(k => k === 'face' ? (face ? '<button type="button" class="word" data-key="face">Face ID</button>' : '<span></span>') : k === 'del' ? '<button type="button" class="word" data-key="del">Xoá</button>' : `<button type="button" data-key="${k}">${k}</button>`).join('')}</div></div>`;
  const dots = () => { $('.dots', el).innerHTML = `<span class="vh">Đã nhập ${pin.length} trên ${PIN_LEN} số</span>${Array.from({ length: PIN_LEN }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}`; };
  const say = s => { const m = $('.msg', el); if (m && m.textContent !== s) m.textContent = s; };
  let timer;
  const tick = () => {
    if (!live()) return clearInterval(timer);
    const w = guard ? waitLeft() : 0;
    el.querySelectorAll('[data-key]').forEach(b => { if (b.dataset.key !== 'face') b.disabled = w > 0; });
    say(w ? `Sai nhiều lần. Thử lại sau ${w >= 60 ? `${Math.floor(w / 60)} phút ` : ''}${w % 60 ? `${w % 60} giây` : ''}`.trim() + '.' : msg);
  };
  const press = async k => {
    if (busy) return;
    if (k === 'face') { busy = true; const ok = await onFace(); busy = false; if (!ok && live()) { msg = 'Chưa nhận được Face ID. Bạn thử lại hoặc nhập PIN.'; tick(); } return; }
    if (guard && waitLeft()) return;
    if (k === 'del') { pin = pin.slice(0, -1); return dots(); }
    pin += k; msg = ''; dots(); tick();
    if (pin.length < PIN_LEN) return;
    busy = true;
    try { msg = await onPin(pin) || ''; } catch (e) { console.error(e); msg = 'Có lỗi: ' + (e?.message || 'không kiểm tra được PIN'); }
    pin = ''; busy = false;
    if (live()) { dots(); tick(); }
  };
  el.onclick = e => { const b = e.target.closest('[data-key]'); if (b) press(b.dataset.key); };
  el.closest('dialog').onkeydown = e => { if (!live() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); press('del'); } };
  dots(); tick(); timer = setInterval(tick, 500);
  $('h2', el).focus({ preventScroll: true });
}
const tryPin = async (pin, ok) => {
  if (await checkPin(pin)) return ok();
  const left = 5 - (readLock()?.fails || 0);
  return left > 0 ? `PIN chưa đúng. Còn ${left} lần trước khi phải chờ.` : 'PIN chưa đúng.';
};

// ---------- màn khoá ----------
function onTop() { if (lockEl.open) lockEl.close(); lockEl.showModal(); }
// Có màn khác mở ra sau khi đã khoá (ví dụ vừa đọc xong file) thì đưa màn khoá lên lại trên cùng, trước khi kịp hiện.
const watch = new MutationObserver(l => { if (lockEl && l.some(m => [...m.addedNodes].some(n => n.nodeName === 'DIALOG' && n !== lockEl))) onTop(); });
export function lockNow() {
  if (lockEl || !readLock()) return;
  root.classList.add('locked');
  const el = lockEl = document.createElement('dialog');
  el.id = 'lock'; el.setAttribute('aria-label', 'App đang khoá');
  el.addEventListener('cancel', e => e.preventDefault());
  el.addEventListener('keydown', e => { if (e.key === 'Escape') e.preventDefault(); });
  el.addEventListener('close', () => { if (lockEl === el && !el.open) el.showModal(); });
  document.body.append(el); el.showModal(); watch.observe(document.body, { childList: true });
  drawLock(true);
}
function unlock() {
  const el = lockEl;
  if (!el) return;
  asking?.abort(); watch.disconnect(); lockEl = null;
  waiting.splice(0).forEach(f => f());
  // Đợi các việc đang chờ (vẽ lần đầu) xong rồi mới bỏ màn che.
  Promise.resolve().then(() => { root.classList.remove('locked', 'cover'); el.close(); el.remove(); document.activeElement?.blur?.(); });
}
function drawLock(auto) {
  const c = readLock();
  if (!c) return unlock(); // khoá vừa được tắt ở một cửa sổ khác
  const el = lockEl, face = async () => { const ok = await faceCheck(); if (ok && lockEl === el) unlock(); return ok; };
  el.innerHTML = '<div class="lockbox"><p class="sub">Sổ Thu Chi</p><div class="slot"></div><button class="link" data-forgot>Quên PIN?</button></div>';
  pinPad($('.slot', el), { title: 'Nhập PIN', guard: true, face: !!c.face, onFace: face, onPin: pin => tryPin(pin, unlock) });
  $('[data-forgot]', el).onclick = drawForgot;
  // Tự hỏi Face ID một lần. iPhone có thể đòi bấm nút trước, khi đó im lặng và nút vẫn còn đó.
  if (auto && c.face && !document.hidden) face();
}
function drawForgot() {
  asking?.abort();
  const el = lockEl, bk = meta('backup'), face = !!readLock()?.face;
  el.innerHTML = `<div class="lockbox left stack"><h2 tabindex="-1">Quên PIN</h2>
    ${face ? '<div class="note plain"><b>Mở bằng Face ID</b><br>Quay lại, bấm Face ID để mở app, rồi vào Khác, Khoá app, Đổi PIN.</div>' : ''}
    <p>App không giữ PIN nên không xem lại hay lấy lại được. Nếu còn đoán được, bạn cứ thử tiếp: mỗi lần sai phải chờ lâu nhất 15 phút.</p>
    <p>${face ? 'Nếu Face ID cũng không dùng được, cách' : 'Cách'} còn lại là <b>xoá toàn bộ dữ liệu của app trên máy này</b>, rồi khôi phục từ file sao lưu trong tab Khác.</p>
    <div class="note"><b>${bk ? `Lần sao lưu gần nhất: ${dmy(esc(bk))}.` : 'App chưa ghi nhận lần sao lưu nào.'}</b><br>${bk ? 'Mọi thứ ghi sau lần đó sẽ mất. Kiểm tra bạn còn giữ file sao lưu trước khi xoá.' : 'Nếu bạn không giữ file sao lưu nào thì xoá là mất hết, không lấy lại được.'}</div>
    <button class="btn" data-back>Quay lại nhập PIN</button>
    <label class="f"><span>Muốn xoá thì gõ chữ XOÁ HẾT</span><input autocomplete="off" autocapitalize="characters" data-word></label>
    <button class="btn bad" data-wipe disabled>Xoá dữ liệu và bỏ khoá</button><p class="msg" role="alert"></p></div>`;
  const ok = () => plain($('[data-word]', el).value.trim()).replace(/\s+/g, ' ') === 'xoa het';
  $('[data-back]', el).onclick = () => drawLock();
  $('[data-word]', el).oninput = () => { $('[data-wipe]', el).disabled = !ok(); };
  $('[data-wipe]', el).onclick = async () => {
    if (!ok() || !confirm('Xoá toàn bộ khoản thu chi, nguồn tiền và cài đặt trên máy này? Không hoàn tác được.')) return;
    try { await wipeOld(); await replaceAll({}); clearLock(); location.reload(); } catch (e) { console.error(e); $('.msg', el).textContent = 'Chưa xoá được: ' + (e?.message || 'lỗi bộ nhớ'); }
  };
  $('h2', el).focus();
}

export function startLock() {
  lockNow();
  // Rời app thì che ngay, để lúc quay lại không thoáng thấy nội dung. Quay lại sớm thì bỏ che, lâu hơn mức đã chọn thì khoá.
  const back = () => {
    if (document.hidden || !hiddenAt) return;
    const away = Date.now() - hiddenAt, c = readLock();
    hiddenAt = 0;
    if (c && !lockEl && (away < 0 || away >= (c.grace ?? 60) * 1000)) lockNow();
    else if (lockEl && $('.pad', lockEl)) drawLock(true);
    root.classList.remove('cover');
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return back();
    if (readLock()) { hiddenAt ||= Date.now(); root.classList.add('cover'); }
  });
  // Phòng khi iOS không báo visibilitychange lúc quay lại: không để kẹt ở màn trắng.
  for (const e of ['pageshow', 'focus', 'pointerdown', 'touchstart']) window.addEventListener(e, back);
}

// ---------- cài đặt trong tab Khác ----------
const padSheet = (title, pad) => { const me = sheet({ title, view: () => '<div class="slot"></div>' }); pinPad($('.slot', me.el), pad(me)); return me; };
const changed = () => { if (U.tab === 'more') render(); };
/** Đặt PIN mới, nhập hai lần. */
function newPin(done) {
  let first = '';
  const me = sheet({ title: 'Đặt PIN', view: () => '<div class="slot"></div>' }), at = $('.slot', me.el);
  const one = (sub = 'Nhớ kỹ PIN này. App không có cách lấy lại PIN.') => pinPad(at, { title: `Nhập PIN mới, ${PIN_LEN} số`, sub, onPin: pin => { first = pin; two(); } });
  const two = () => pinPad(at, { title: 'Nhập lại PIN mới', sub: 'Để chắc là bạn không bấm nhầm.', onPin: async pin => {
    if (pin !== first) return one('Hai lần nhập chưa giống nhau. Bạn đặt lại từ đầu.');
    try { await setPin(pin); } catch (e) { console.error(e); return one('Chưa đặt được PIN: ' + (e?.message || 'máy không cho lưu')); }
    me.close(); changed(); done();
  } });
  one();
}
/** Hỏi PIN hiện tại, hoặc Face ID, trước khi đổi hay tắt. */
const prove = (title, ok) => padSheet(title, me => {
  const pass = () => { me.close(); ok(); };
  return { title: 'Nhập PIN đang dùng', guard: true, face: !!readLock()?.face, onFace: async () => { const y = await faceCheck(); if (y) pass(); return y; }, onPin: pin => tryPin(pin, pass) };
});
const GRACE = [['0', 'Ngay lập tức'], ['60', 'Sau 1 phút'], ['300', 'Sau 5 phút'], ['900', 'Sau 15 phút']];
async function lockSettings() {
  const face = await faceReady(), redraw = () => { me.f.grace = String(readLock()?.grace ?? 60); me.draw(); };
  const me = sheet({
    title: 'Khoá app', f: { grace: String(readLock()?.grace ?? 60) },
    view: f => {
      const c = readLock(), info = '<div class="note plain">Khoá chỉ che màn hình để người cầm máy của bạn không mở xem được. Dữ liệu trên máy và file sao lưu không được mã hoá.</div>';
      if (!c) return `<div class="stack"><p>Đặt PIN ${PIN_LEN} số để mở app.${face ? ' Đặt xong, bạn có thể bật thêm Face ID.' : ''}</p>${info}<p class="sub">Quên PIN thì phải xoá dữ liệu app rồi khôi phục từ bản sao lưu, nên hãy sao lưu trước.</p><button class="btn" data-act="pinNew">Đặt PIN</button></div>`;
      return `<div class="stack">${field('Khoá lại khi rời app', `<select data-f="grace">${opts(GRACE, f.grace)}</select>`)}<p class="sub">Tắt hẳn app rồi mở lại thì luôn phải mở khoá.</p>
        ${c.face ? `<div class="card tight"><h2>Face ID đang bật</h2><p class="sub">Nếu không nhận ra khuôn mặt, iPhone có thể cho dùng mật mã của máy. Ai biết mật mã đó cũng mở được app.</p><button class="btn alt" data-act="faceOff">Tắt Face ID</button></div>`
          : face ? '<div class="card tight"><h2>Face ID</h2><p class="sub">Mở nhanh hơn, và là cách vào lại khi quên PIN. iPhone sẽ hỏi lưu một passkey tên Sổ Thu Chi. PIN vẫn dùng được.</p><button class="btn alt" data-act="faceOn">Bật Face ID</button></div>'
            : '<p class="sub">Máy hoặc trình duyệt này không dùng được Face ID trong app, nên chỉ mở bằng PIN.</p>'}
        ${info}<button class="btn alt" data-act="pinChange">Đổi PIN</button><button class="btn bad" data-act="pinOff">Tắt khoá app</button></div>`;
    },
    change: (f, k) => { if (k === 'grace' && readLock()) try { writeLock({ grace: +f.grace }); } catch (e) { toast(e.message); } },
    acts: {
      pinNew: () => newPin(() => { redraw(); toast('Đã bật khoá app'); }),
      pinChange: () => prove('Đổi PIN', () => newPin(() => { redraw(); toast('Đã đổi PIN'); })),
      pinOff: () => prove('Tắt khoá app', () => { clearLock(); redraw(); changed(); toast('Đã tắt khoá app'); }),
      faceOn: async () => { try { await faceAdd(); toast('Đã bật Face ID'); } catch (e) { console.warn(e); toast('Chưa bật được Face ID. App vẫn mở bằng PIN.'); } redraw(); changed(); },
      faceOff: () => { writeLock({ face: null }); redraw(); changed(); toast('Đã tắt Face ID. Passkey cũ xoá trong app Mật khẩu của iPhone.'); },
    },
  });
}
Object.assign(ACT, { lock: lockSettings });
