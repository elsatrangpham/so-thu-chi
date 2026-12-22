// Đọc CSV của Money Lover ngay trên máy.
export function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return new TextDecoder('windows-1258').decode(b); }
}
export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const hint = /^sep=(.)\r?\n/i.exec(text);
  if (hint) text = text.slice(hint[0].length);
  let delim = hint?.[1];
  if (!delim) {
    const n = { ',': 0, ';': 0, '\t': 0 };
    let q = false;
    for (const c of text) {
      if (c === '"') q = !q;
      else if (!q && c === '\n') break;
      else if (!q && c in n) n[c]++;
    }
    delim = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  }
  const rows = [];
  let row = [], cell = '', q = false;
  const endRow = () => { row.push(cell); cell = ''; if (row.some(x => x.trim())) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n') endRow();
    else if (c === '\r') { if (text[i + 1] !== '\n') endRow(); }
    else cell += c;
  }
  endRow();
  return { head: (rows.shift() || []).map(s => s.trim()), rows, broken: q };
}

const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
const NAMES = {
  date: ['ngay', 'date', 'thoi gian', 'transaction date'],
  amount: ['so tien', 'amount', 'gia tri'],
  cat: ['nhom', 'category', 'danh muc', 'hang muc', 'ten nhom', 'category name'],
  note: ['ghi chu', 'note', 'mo ta', 'description', 'notes'],
  wallet: ['vi', 'wallet', 'account', 'tai khoan', 'ten vi'],
  currency: ['don vi tien te', 'loai tien', 'loai tien te', 'tien te', 'currency'],
  type: ['loai', 'type', 'loai giao dich', 'thu/chi'],
  person: ['voi', 'with', 'nguoi'],
  excl: ['khong tinh vao bao cao', 'exclude report', 'excluded from report', 'exclude from report'],
};
export function guessColumns(head) {
  const h = head.map(plain), map = {}, used = new Set();
  for (const exact of [true, false]) for (const [f, names] of Object.entries(NAMES)) {
    if (map[f] !== undefined) continue;
    // Khớp một phần chỉ dùng cho tên đủ dài, tránh "vi" trúng "don vi tien te"
    const i = h.findIndex((x, i) => !used.has(i) && names.some(n => exact ? x === n : n.length > 3 && x.includes(n)));
    if (i >= 0) { map[f] = i; used.add(i); }
  }
  for (const f in NAMES) map[f] ??= -1;
  return map;
}

export function parseAmount(raw) {
  let s = String(raw ?? '').trim();
  const neg = /^\(.*\)$/.test(s) || /^[^\d]*[-−–]/.test(s) || /\d\s*[-−]$/.test(s);
  s = s.replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, '');
  if (!/\d/.test(s)) return null;
  const d = s.lastIndexOf('.'), c = s.lastIndexOf(',');
  if (d >= 0 && c >= 0) { // có cả hai: dấu đứng sau là dấu thập phân
    const dec = d > c ? '.' : ',';
    s = s.split(dec === '.' ? ',' : '.').join('').replace(dec, '.');
  } else if (d >= 0 || c >= 0) {
    const sep = d >= 0 ? '.' : ',', parts = s.split(sep);
    const thousands = parts[0].length <= 3 && parts[0] !== '0' && parts.slice(1).every(x => x.length === 3);
    if (!thousands && parts.length > 2) return null;
    s = thousands ? parts.join('') : parts.join('.');
  }
  const n = Math.round(Number(s));
  return Number.isSafeInteger(n) ? (neg ? -n : n) : null;
}

export function parseDate(raw, order) { // order: dmy | mdy | ymd
  const s = String(raw ?? '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s), y, mo, d;
  if (m) [, y, mo, d] = m;
  else {
    m = /(?:^|\D)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(s);
    if (!m || order === 'ymd') return null;
    [, d, mo, y] = m;
    if (order === 'mdy') [d, mo] = [mo, d];
    if (y.length === 2) y = '20' + y;
  }
  y = +y; mo = +mo; d = +d;
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate() || y < 1970) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
/** sure=false khi mọi ngày đều đọc được theo cả hai kiểu. */
export function guessDateOrder(values) {
  const bad = { dmy: 0, mdy: 0 };
  for (const v of values) for (const k in bad) if (!parseDate(v, k)) bad[k]++;
  return { order: bad.mdy < bad.dmy ? 'mdy' : 'dmy', sure: bad.dmy !== bad.mdy || values.every(v => /^\s*\d{4}\D/.test(v)) };
}

export function guessKind(name) {
  const n = plain(name);
  if (/^(cho vay|loan)$/.test(n)) return 'lend';
  if (/^(di vay|debt|vay)$/.test(n)) return 'borrow';
  if (/^(tra no|repayment)$/.test(n)) return 'repay';
  if (/^(thu no|debt collection)$/.test(n)) return 'collect';
  if (/^(chuyen tien.*|tien chuyen (di|den)|(incoming|outgoing) transfer|chuyen khoan)$/.test(n)) return 'excl';
  return null;
}
export const looksIncome = name => /^(luong|thuong|thu nhap|thu lai|tien lai|salary|bonus|income|award|interest|interest money|gifts? received|duoc tang|ban do|selling|other income|tien chuyen den|incoming transfer)/.test(plain(name));
export const isVND = s => /^(|vnd|vnđ|đ|d|₫|dong|đồng|viet ?nam(ese)? dong)$/.test(String(s ?? '').trim().toLowerCase());
const YES = /^(true|1|yes|y|x|co|excluded?|exclude report|khong tinh vao bao cao)$/;

/**
 * Biến các dòng CSV thành khoản thu chi.
 * kinds: { tên nhóm: sign|in|out|lend|borrow|repay|collect|excl }, wallets: { tên ví: id nguồn | '' | 'skip' }
 */
export function build(rows, { map, order, kinds, wallets, seen = new Set() }) {
  const out = [], errors = [], occ = new Map();
  let dup = 0, skipped = 0;
  const get = (r, f) => map[f] >= 0 ? (r[map[f]] ?? '').trim() : '';
  rows.forEach((r, i) => {
    const fail = why => errors.push({ line: i + 2, why, text: r.join(' | ').slice(0, 140) });
    const wallet = get(r, 'wallet');
    if (wallets[wallet] === 'skip') { skipped++; return; }
    if (!isVND(get(r, 'currency'))) return fail(`Loại tiền "${get(r, 'currency')}", app chỉ nhận đồng`);
    const date = parseDate(get(r, 'date'), order), amt = parseAmount(get(r, 'amount'));
    if (!date) return fail('Không đọc được ngày');
    if (amt === null) return fail('Không đọc được số tiền');
    if (amt === 0) return fail('Số tiền bằng 0');
    const cat = get(r, 'cat') || 'Chưa có nhóm', k = kinds[cat] || 'sign';
    const word = plain(get(r, 'type'));
    const byWord = /^(chi|expense|khoan chi)/.test(word) ? 'out' : /^(thu|income|khoan thu)/.test(word) ? 'in' : null;
    const bySign = byWord || (amt < 0 ? 'out' : 'in');
    const type = k === 'sign' ? bySign : k === 'excl' ? (amt < 0 ? 'out' : byWord || (looksIncome(cat) ? 'in' : 'out')) : k;
    const note = get(r, 'note');
    const base = JSON.stringify([date, amt, cat, note, wallet]);
    const n = (occ.get(base) || 0) + 1; // hai dòng giống hệt nhau trong file vẫn giữ đủ hai
    occ.set(base, n);
    const key = base + '#' + n;
    if (seen.has(key)) { dup++; return; }
    out.push({ type, amount: Math.abs(amt), date, catName: cat, note, person: get(r, 'person'), src: wallets[wallet] || null, excl: k === 'excl' || YES.test(plain(get(r, 'excl'))), key });
  });
  return { txns: out, errors, dup, skipped };
}
