/**
 * PIN và lần nhập sai. Nằm trong localStorage, tách khỏi IndexedDB: không vào file sao lưu, khôi phục không đụng tới,
 * và đọc được ngay lúc mở app nên màn hình được che trước khi vẽ gì. Chỉ lưu mã băm có muối, không lưu PIN.
 * Bản ghi: { v: 1, salt, hash, iter, grace: giây, face: mã passkey | null, fails, until }
 */
export const KEY = 'so-thu-chi-lock', PIN_LEN = 6;
const ITER = 210000, box = () => globalThis.localStorage;
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** null nếu chưa đặt PIN. Bản ghi hỏng tới mức không PIN nào mở được thì coi như chưa đặt, để bạn không bị khoá ngoài. */
export function readLock() {
  try {
    const c = JSON.parse(box().getItem(KEY));
    return c?.v === 1 && unb64(c.salt).length >= 16 && unb64(c.hash).length === 32 && Number.isInteger(c.iter) && c.iter > 0 ? c : null;
  } catch { return null; }
}
export function writeLock(patch) {
  const next = { ...readLock(), ...patch };
  box().setItem(KEY, JSON.stringify(next));
  if (box().getItem(KEY) !== JSON.stringify(next)) throw new Error('Máy không lưu được cài đặt khoá');
}
export const clearLock = () => box().removeItem(KEY);
async function hashPin(pin, salt, iter) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256));
}
/** Đặt hoặc đổi PIN. Tự kiểm tra lại PIN vừa băm trước khi lưu. */
export async function setPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), hash = await hashPin(pin, salt, ITER);
  writeLock({ v: 1, salt: b64(salt), hash: b64(hash), iter: ITER, grace: readLock()?.grace ?? 60, face: readLock()?.face ?? null, fails: 0, until: 0 });
}
/** Giây phải chờ sau n lần sai liên tiếp. Dừng ở 15 phút để không ai bị khoá ngoài quá lâu. */
export const delayFor = n => n < 5 ? 0 : [30, 60, 300][n - 5] ?? 900;
/** Số giây còn phải chờ. Nếu đồng hồ máy bị chỉnh lùi thì không chờ lâu hơn mức của lần sai đó. */
export function waitLeft(now = Date.now()) {
  const c = readLock();
  if (!c?.until || c.until <= now) return 0;
  const max = delayFor(c.fails) * 1000;
  if (c.until - now > max) writeLock({ until: now + max });
  return Math.ceil(Math.min(c.until - now, max) / 1000);
}
/** Trả true, false. Lần thử được ghi trước khi so, nên tải lại trang giữa chừng không né được. */
export async function checkPin(pin) {
  const c = readLock();
  if (!c) return true;
  if (waitLeft()) return false;
  const fails = (c.fails || 0) + 1;
  writeLock({ fails, until: Date.now() + delayFor(fails) * 1000 });
  const h = await hashPin(pin, unb64(c.salt), c.iter), want = unb64(c.hash);
  let diff = 0;
  for (let i = 0; i < 32; i++) diff |= h[i] ^ want[i];
  if (diff) return false;
  passed();
  return true;
}
export const passed = () => { if (readLock()) writeLock({ fails: 0, until: 0 }); };
