// Đọc CSV của Money Lover ngay trên máy.
export function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  // UTF-16 không có BOM: chữ thường có một byte 0 đi kèm, luôn nằm cùng một phía
  const n = Math.min(b.length, 8192), zero = [0, 0];
  for (let i = 0; i < n; i++) if (!b[i]) zero[i % 2]++;
  if (zero[1] > n * .15 && zero[1] > zero[0] * 4) return new TextDecoder('utf-16le').decode(b);
  if (zero[0] > n * .15 && zero[0] > zero[1] * 4) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return new TextDecoder('windows-1258').decode(b); }
}
const dateLike = s => s?.length < 40 && /\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}/.test(s);
const numLike = s => s?.length < 40 && /\d/.test(s);
/**
 * Đọc CSV, chịu được ghi chú xuống dòng hoặc thừa dấu ngoặc kép. Không bao giờ để một ô nuốt mất dòng giao dịch phía sau.
 * lines[i]: số dòng trong file. issues: dòng đã phải ghép hoặc đoán. bad: dòng không chắc cách chia cột, không được nhập.
 */
export function parseCSV(text, map) {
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
  const N = text.length, isNL = c => c === '\n' || c === '\r';
  let head = null, H = 0;
  const isRecord = c => map.date >= 0 && map.amount >= 0 ? dateLike(c[map.date]) && numLike(c[map.amount]) : c.length === H && c.some(dateLike);
  const recordAt = p => { let e = p; while (e < N && !isNL(text[e])) e++; return isRecord(text.slice(p, e).split(delim)); };
  const raw = [];
  let i = 0, ln = hint ? 2 : 1;
  while (i < N) {
    const cells = [], at = ln;
    let odd = false;
    for (;;) {
      let j = i, cell = null;
      while (text[j] === ' ') j++;
      if (text[j] === '"') {
        let k = j + 1, buf = '', nl = 0;
        for (; k < N; k++) {
          const c = text[k];
          if (c === '"') {
            if (text[k + 1] === '"') { buf += '"'; k++; continue; }
            let e = k + 1;
            while (text[e] === ' ') e++;
            if (e >= N || text[e] === delim || isNL(text[e])) { cell = buf; i = e; ln += nl; }
            break; // dấu ngoặc nằm giữa ô: coi là chữ thường
          }
          if (c === '\n' || (c === '\r' && text[k + 1] !== '\n')) { nl++; if (head && recordAt(k + 1)) break; }
          buf += c;
        }
      }
      if (cell === null) {
        const from = i;
        while (i < N && text[i] !== delim && !isNL(text[i])) i++;
        cell = text.slice(from, i);
        if (/^ *"/.test(cell) && cell.split('"').length % 2 === 0) odd = true;
      }
      cells.push(cell);
      if (text[i] === delim && i < N) { i++; continue; }
      break;
    }
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
    i++; ln++;
    if (!cells.some(x => x.trim())) continue;
    if (head) raw.push({ cells, at, why: odd ? ['Dấu ngoặc kép mở mà không đóng'] : [] });
    else { head = cells.map(x => x.trim()); while (head.length > 1 && !head.at(-1)) head.pop(); H = head.length; map ||= guessColumns(head); }
  }
  const recs = [];
  for (const r of raw) {
    const p = recs.at(-1);
    if (p && !isRecord(r.cells)) {
      // Phần sau của một ghi chú xuống dòng mà file không bọc ngoặc kép
      if ((p.cells.length < H && p.cells.length + r.cells.length - 1 <= H) || (p.cells.length === H && r.cells.length === 1 && map.note === H - 1)) {
        p.cells.push(p.cells.pop() + '\n' + r.cells[0], ...r.cells.slice(1));
        if (!p.joined) p.why.push('Ghi chú xuống dòng, app đã ghép lại');
        p.joined = true; p.why.push(...r.why);
        continue;
      }
    }
    recs.push(r);
  }
  const bad = new Map(), issues = [], full = recs.filter(r => r.cells.length === H).length > recs.length / 2;
  // Mọi dòng đều thừa cùng số cột trống ở cuối thì bỏ. Chỉ vài dòng thừa thì không, vì đó là dấu hiệu lệch cột
  const pad = recs.reduce((a, r) => Math.min(a, r.cells.length - H), Infinity);
  if (pad > 0 && recs.every(r => r.cells.slice(-pad).every(x => !x.trim()))) for (const r of recs) r.cells.length -= pad;
  recs.forEach((r, n) => {
    const c = r.cells;
    const more = c.length - H;
    if (more > 0) {
      const cutAmount = numLike(c[map.amount]) && /^\s*\d{1,3}(\.\d+)?\s*$/.test(c[map.amount + 1] ?? '');
      if (map.note >= 0) c.splice(map.note, more + 1, c.slice(map.note, map.note + more + 1).join(delim));
      if (map.note < 0 || cutAmount || !isRecord(c)) return bad.set(n, 'Dòng thừa cột, không chắc số nào là số tiền');
      r.why.push('Dòng thừa cột, app đã gộp phần thừa vào ghi chú');
    }
    if (more < 0 && full) r.why.push('Dòng thiếu cột');
    if (r.why.length) issues.push({ i: n, why: r.why.join('. ') });
  });
  return { head: head || [], rows: recs.map(r => r.cells), lines: recs.map(r => r.at), issues, bad, broken: issues.length + bad.size > 0 };
}

const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
const NAMES = {
  id: ['id', 'stt', 'so thu tu', 'serial no', 'no', 'no.', 'ma', 'ma giao dich', 'transaction id'],
  date: ['ngay', 'date', 'thoi gian', 'transaction date'],
  amount: ['so tien', 'amount', 'gia tri'],
  cat: ['nhom', 'category', 'danh muc', 'hang muc', 'ten nhom', 'category name'],
  note: ['ghi chu', 'note', 'mo ta', 'description', 'notes'],
  wallet: ['vi', 'wallet', 'account', 'tai khoan', 'ten vi', 'nguon tien'],
  dst: ['nguon den'],
  currency: ['don vi tien te', 'loai tien', 'loai tien te', 'tien te', 'currency'],
  type: ['loai', 'type', 'loai giao dich', 'thu/chi'],
  person: ['voi', 'with', 'nguoi', 'nguoi lien quan'],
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

/** Mọi cột đã ghép đều trùng hẳn tên quen thuộc, không có hai cột giành nhau, và gần hết các dòng đọc được ngày với số tiền. */
export function columnsSure(head, rows, map, order) {
  const h = head.map(plain);
  if (!order || !rows.length || ['date', 'amount', 'cat'].some(f => !(map[f] >= 0))) return false;
  if (Object.keys(NAMES).some(f => map[f] >= 0 && (!NAMES[f].includes(h[map[f]]) || h.filter(x => NAMES[f].includes(x)).length > 1))) return false;
  const ok = fn => rows.filter(fn).length >= rows.length * .95;
  return ok(r => parseDate(r[map.date], order)) && ok(r => parseAmount(r[map.amount]) !== null);
}

const SCI = /^\d+([.,]\d+)?e[+-]?\d+$/;
export function parseAmount(raw) {
  let s = String(raw ?? '').normalize('NFC').toLowerCase().replace(/vn[dđ]|₫|đồng|dong|[đd]/g, '').trim();
  const neg = /^\(.*\)$/.test(s) || /^[^\d]*[-−–]/.test(s) || /\d\s*[-−]$/.test(s);
  const sci = SCI.exec(s.replace(/[()\s]/g, '').replace(/^[-−–+]/, ''));
  if (sci) { const n = Math.round(Number(sci[0].replace(',', '.'))); return Number.isSafeInteger(n) ? (neg ? -n : n) : null; }
  if (/[^\d.,\s+\-−–()'’]/.test(s)) return null; // còn chữ hoặc ký hiệu tiền khác: báo lỗi thay vì đoán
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
/** sure=false khi mọi ngày đều đọc được theo cả hai kiểu, hoặc file lẫn cả hai kiểu. */
export function guessDateOrder(values) {
  const bad = { dmy: 0, mdy: 0 }, only = { dmy: 0, mdy: 0 };
  let differ = false;
  for (const v of values) {
    const a = parseDate(v, 'dmy'), b = parseDate(v, 'mdy');
    if (!a) bad.dmy++; if (!b) bad.mdy++;
    if (a && !b) only.dmy++; if (b && !a) only.mdy++;
    if (a !== b) differ = true;
  }
  const mixed = only.dmy > 0 && only.mdy > 0;
  return { order: bad.mdy < bad.dmy ? 'mdy' : 'dmy', sure: !mixed && (bad.dmy !== bad.mdy || !differ), ...(mixed && { mixed }) };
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
/** Nhóm cần bạn nhìn lại: vay nợ, chuyển tiền, tên dễ nhầm, hoặc có cả tiền vào lẫn tiền ra. */
export const kindToCheck = (name, { plus = 0, minus = 0 } = {}) => !!guessKind(name) || (plus > 0 && minus > 0) || /(^|[^a-z])(vay|no|muon|loan|debt|lend|lent|borrow|repay\w*|chuyen|transfer|tra gop|so du|dieu chinh|balance|tiet kiem|saving\w*|rut tien|nap tien|withdraw\w*|chua co nhom)([^a-z]|$)/.test(plain(name));
/** Nhóm chuyển tiền giữa các ví. */
export const looksTransfer = name => /chuyen (tien|khoan)|tien chuyen|transfer/.test(plain(name));
export const isVND = s => /^(|vnd|vnđ|đ|d|₫|dong|đồng|viet ?nam(ese)? dong)$/.test(String(s ?? '').normalize('NFC').trim().toLowerCase());
const YES = /^(true|1|yes|y|x|co|excluded?|exclude report|khong tinh|khong tinh vao bao cao)$/, NO = /^(|false|0|no|n|khong|-)$/;
const WORD = { 'cho vay': 'lend', 'di vay': 'borrow', 'thu no': 'collect', 'tra no': 'repay', 'chuyen tien': 'xfer' };
/** Cột loại: in | out | lend | borrow | collect | repay | xfer | null. */
export const typeWord = s => { const w = plain(s ?? ''); return WORD[w] || (/^(chi|expense|khoan chi)/.test(w) ? 'out' : /^(thu|income|khoan thu)/.test(w) ? 'in' : null); };
const special = w => w && w !== 'in' && w !== 'out';
/** Dòng của file do app này xuất: vay nợ và chuyển tiền không có nhóm, loại nằm ở cột Loại. */
export const noCatNeeded = (cat, type) => !cat && special(typeWord(type));
/** File do chính app này xuất. */
export const isOwn = head => { const h = head.map(plain); return h.includes('nguon tien') && h.includes('nguon den'); };
const PLUS = new Set(['in', 'borrow', 'collect']);
export const dirOf = t => PLUS.has(t.type) ? 1 : -1;
/** Mã giao dịch chỉ đáng tin khi có đủ, không trùng, đủ dài và không phải số thứ tự 1, 2, 3. */
export function goodIds(ids) {
  if (!ids.length || ids.some(x => x.length < 6) || new Set(ids).size !== ids.length) return false;
  if (!ids.every(x => /^\d+$/.test(x))) return true;
  const n = ids.map(Number);
  return n.length === 1 || n.reduce((a, b) => Math.max(a, b)) - n.reduce((a, b) => Math.min(a, b)) + 1 !== n.length;
}

/**
 * Biến các dòng CSV thành khoản thu chi.
 * kinds: { tên nhóm: sign|in|out|lend|borrow|repay|collect|excl }, wallets: { tên ví: id nguồn | '' | 'skip' }
 * extra: [{ i, name }] các cột chép thêm vào ghi chú. seenIds: Map mã giao dịch -> khoản đã có.
 */
export function build(rows, { map, order, kinds, wallets, seen = new Set(), seenIds = new Map(), lines = [], bad = new Map(), extra = [] }) {
  const out = [], errors = [], issues = [], occ = new Map(), dupKeys = new Set(), dupIds = new Set(), again = [];
  let dup = 0, skipped = 0;
  const get = (r, f) => map[f] >= 0 ? (r[map[f]] ?? '').trim() : '';
  const useId = map.id >= 0 && goodIds(rows.map(r => get(r, 'id')));
  const signed = rows.some(r => parseAmount(get(r, 'amount')) < 0);
  rows.forEach((r, i) => {
    const line = lines[i] ?? i + 2, warn = why => issues.push({ line, why, text: r.join(' | ').slice(0, 140) });
    const fail = why => errors.push({ line, why, text: r.join(' | ').slice(0, 140) });
    if (bad.has(i)) return fail(bad.get(i));
    const wallet = get(r, 'wallet'), to = get(r, 'dst');
    if (wallets[wallet] === 'skip' && (!to || wallets[to] === 'skip')) { skipped++; return; }
    if (!isVND(get(r, 'currency'))) return fail(`Loại tiền "${get(r, 'currency')}", app chỉ nhận đồng`);
    const date = parseDate(get(r, 'date'), order), amt = parseAmount(get(r, 'amount'));
    if (!date) return fail('Không đọc được ngày');
    if (amt === null) return fail('Không đọc được số tiền');
    if (amt === 0) return fail('Số tiền bằng 0');
    const cat = get(r, 'cat') || 'Chưa có nhóm', k = kinds[cat] || 'sign';
    const word = typeWord(get(r, 'type')), byWord = word === 'in' || word === 'out' ? word : null;
    const bySign = byWord || (signed ? (amt < 0 ? 'out' : 'in') : k === 'sign' || looksIncome(cat) ? 'in' : 'out');
    const type = special(word) && (k === 'sign' || !get(r, 'cat')) ? word : k === 'sign' || k === 'excl' ? bySign : k;
    if (signed && type !== 'xfer' && dirOf({ type }) !== Math.sign(amt)) warn(`Dấu của số tiền ngược với loại (${dirOf({ type }) > 0 ? 'tiền vào' : 'tiền ra'}), app đang theo loại`);
    if (/\de/i.test(get(r, 'amount'))) warn(`Số tiền ghi tắt "${get(r, 'amount')}", được hiểu là ${Math.abs(amt).toLocaleString('de-DE')} đ. Có thể đã bị làm tròn`);
    const x = plain(get(r, 'excl'));
    if (!YES.test(x) && !NO.test(x)) warn(`Không hiểu "${get(r, 'excl')}" ở cột không tính báo cáo, app vẫn tính khoản này`);
    const raw = get(r, 'note');
    const base = JSON.stringify([date, amt, cat, raw, wallet, ...(to ? [to] : [])]);
    const n = (occ.get(base) || 0) + 1; // hai dòng giống hệt nhau trong file vẫn giữ đủ hai
    occ.set(base, n);
    const key = base + '#' + n, ext = useId ? get(r, 'id') : '', amount = Math.abs(amt);
    const before = x => again.push({ ...x, src: wallets[wallet], dst: wallets[to] });
    if (seen.has(key)) { dup++; dupKeys.add(key); before({ key }); return; }
    const same = ext && seenIds.get(ext);
    if (same && same.date === date && same.amount === amount && (same.type === 'xfer' || dirOf(same) === dirOf({ type }))) { dup++; dupIds.add(ext); before({ ext }); return; }
    const note = [raw, ...extra.map(c => [c.name, (r[c.i] ?? '').trim()]).filter(c => c[1]).map(c => c.join(': '))].filter(Boolean).join(' · ');
    const t = { type, amount, date, catName: cat, note, person: get(r, 'person'), src: wallets[wallet] || null, excl: k === 'excl' || YES.test(x), key, ...(ext && { ext }), line, wallet };
    if (type !== 'xfer') return out.push(t);
    const a = wallets[wallet] || null, b = wallets[to] || null;
    if (a && b && a !== b && a !== 'skip' && b !== 'skip') return out.push({ ...t, dst: b, excl: false });
    // Thiếu một đầu nguồn thì không thành khoản Chuyển được, giữ thành khoản ra và khoản vào
    const half = { ...t, catName: 'Chuyển tiền', excl: true };
    if (a !== 'skip') out.push({ ...half, type: 'out' });
    if (b !== 'skip') out.push({ ...half, type: 'in', src: b, wallet: to, key: key + '>' });
  });
  return { txns: out, errors, issues, dup, dupKeys, dupIds, skipped, again };
}
/** Khoản đã nhập từ trước còn chưa rõ nguồn mà lần này ví của nó đã chọn nguồn. again: lấy từ build. Trả [{ t, src }]. */
export function missingSources(again, existing) {
  const keys = new Map(), ids = new Map(), res = [];
  for (const t of existing) if (!t.src && t.type !== 'xfer') { if (t.key) keys.set(t.key, t); if (t.ext) ids.set(t.ext, t); }
  const add = (t, src) => { if (t && src && src !== 'skip') res.push({ t, src }); };
  for (const r of again) { if (r.key) { add(keys.get(r.key), r.src); add(keys.get(r.key + '>'), r.dst); } else add(ids.get(r.ext), r.src); }
  return res;
}

/** Khoản giống điều chỉnh số dư: 'sure' (ghi chú gần như chỉ nói việc đó) | 'maybe' | null. */
export function adjustHint(t) {
  if ((t.type !== 'in' && t.type !== 'out') || t.excl) return null;
  const SURE = /(dieu chinh|can bang|can doi|cap nhat|chinh( lai)?)( lai)? so du|so du (ban dau|dau ky)|adjust(ed|ment|ing)?( of| the)?( wallet)? balance|balance adjust(ment|ed)?|(initial|opening|starting) balance/;
  let maybe = false;
  for (const s of [plain(t.note || ''), plain(t.catName || '')]) {
    if (SURE.test(s) && s.replace(SURE, '').replace(/[^a-z]/g, '').length <= 12) return 'sure';
    if (/dieu chinh|so du\b|chenh lech|\badjust|\bbalance\b/.test(s)) maybe = true;
  }
  return maybe ? 'maybe' : null;
}

const KIN = /^(anh|chị|em|mẹ|má|ba|bố|cha|cô|chú|bác|dì|cậu|mợ|thím|ông|bà|bạn|sếp|vợ|chồng|con)$/i;
const STOP = new Set('trước truoc cho vay mượn muon nợ no trả tra tiền tien lại của từ đòi đi lấy góp hết xong nốt ứng loan lend lent borrow borrowed debt repay repayment back to from paid pay money for collect collection'.split(' '));
const noEmoji = s => (s || '').normalize('NFC').replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
/** Tên trong ghi chú do chính Money Lover tự ghi: "Cô Bình 💐 trả nợ" ở khoản thu nợ, "Trả cho Mèo Mun" ở khoản trả nợ. null nếu không phải mẫu đó, '' nếu là "Ai đó". */
export function autoName(note, type) {
  const s = noEmoji(note), m = type === 'collect' ? /^(.{1,40}?) trả nợ(?=$|[\s(,.])/i.exec(s) : type === 'repay' ? /^trả cho (.{1,40})$/i.exec(s) : null, n = m?.[1].trim();
  if (!n || n.split(' ').every(w => STOP.has(w.toLowerCase()))) return null;
  return /^(ai đó|someone)$/i.test(n) ? '' : n;
}
/** Tên người đoán từ ghi chú vay nợ: "Minh mượn", "trả nợ anh Tuấn". '' nếu không đoán được. */
export function nameFromNote(note) {
  const s = (note || '').replace(/[\uFE0F\u200D]/g, '').normalize('NFC').split(/[·\n]/)[0].replace(/thu (nợ|no|lại|tiền|tien)(?=\s|$)/gi, ' ')
    .replace(/(tháng|lần|đợt|kỳ)\s*\d+/gi, ' ').replace(/\d[\d.,/]*\s*(triệu|nghìn|ngàn|tỷ|tr|k|đ|vnd|củ)?(?![\p{L}])/giu, ' ');
  const w = s.split(/[^\p{L}\p{M}]+/u).filter(x => x && !STOP.has(x.toLowerCase()));
  if (!w.length || w.length > 3) return '';
  return w.some(x => x !== x.toLowerCase()) || KIN.test(w[0]) || w.length === 1 ? w.join(' ') : '';
}

/**
 * Ghép dòng chuyển ra và chuyển vào: cùng ngày, cùng số tiền, khác nguồn.
 * pairs: [[i, j]] chắc chắn. unsure: nhiều cách ghép. noSource: đủ cặp nhưng có ví chưa rõ nguồn. single: không thấy vế còn lại.
 */
export function pairTransfers(txns, isTransfer = t => t.excl && looksTransfer(t.catName)) {
  const m = new Map(), r = { pairs: [], unsure: [], noSource: [], single: [] };
  txns.forEach((t, i) => {
    if ((t.type !== 'in' && t.type !== 'out') || !isTransfer(t)) return;
    const k = t.date + '|' + t.amount, g = m.get(k) || { out: [], in: [] };
    g[t.type].push(i); m.set(k, g);
  });
  for (const { out, in: inn } of m.values()) {
    const w = l => new Set(l.map(i => JSON.stringify([txns[i].wallet, txns[i].src])));
    if (!out.length || !inn.length) { r.single.push(...out, ...inn); continue; }
    const one = out.length === inn.length && w(out).size === 1 && w(inn).size === 1, a = txns[out[0]], b = txns[inn[0]];
    if (!one) { r.unsure.push(...out, ...inn); continue; }
    if (a.wallet === b.wallet) { r.single.push(...out, ...inn); continue; }
    const ok = a.src && b.src && a.src !== b.src;
    out.forEach((i, n) => r[ok ? 'pairs' : 'noSource'].push([i, inn[n]]));
  }
  return r;
}

/**
 * Khoản trong file giống khoản đã có trong app: cùng ngày, số tiền, chiều tiền; hoặc cùng mã giao dịch nhưng nội dung đã đổi.
 * Mỗi khoản đã có chỉ khớp với một dòng. Trả [{ i, old, byId }].
 */
export function suspects(txns, existing, { dupKeys = new Set(), dupIds = new Set() } = {}) {
  const m = new Map(), ids = new Map(), res = [], hit = new Set();
  const put = (k, e) => { const l = m.get(k); l ? l.push(e) : m.set(k, [e]); };
  for (const t of existing) {
    const used = { 1: dupKeys.has(t.type === 'xfer' ? t.key2 : t.key) || dupIds.has(t.type === 'xfer' ? t.ext2 : t.ext), '-1': dupKeys.has(t.key) || dupIds.has(t.ext) };
    const e = { t, used }, k = t.date + '|' + t.amount + '|';
    for (const d of t.type === 'xfer' ? [1, -1] : [dirOf(t)]) if (!used[d]) put(k + d, e);
    for (const x of [t.ext, t.ext2]) if (x) ids.set(x, t);
  }
  const g = new Map();
  txns.forEach((t, i) => {
    const o = t.ext && ids.get(t.ext);
    if (o) { res.push({ i, old: o, byId: true }); hit.add(o.id); return; }
    const k = t.date + '|' + t.amount + '|' + dirOf(t);
    if (m.has(k)) { const l = g.get(k); l ? l.push(i) : g.set(k, [i]); }
  });
  for (const [k, l] of g) {
    const d = k.split('|')[2], c = [];
    for (const i of l) for (const e of m.get(k)) if (!hit.has(e.t.id)) {
      const t = txns[i];
      c.push([(t.type === e.t.type) * 4 + (plain(t.note) === plain(e.t.note || '')) * 2 + (t.src === e.t.src), i, e]);
    }
    const done = new Set();
    for (const [, i, e] of c.sort((a, b) => b[0] - a[0])) if (!done.has(i) && !e.used[d]) { done.add(i); e.used[d] = true; if (txns[i].type === 'xfer') e.used[1] = e.used[-1] = true; res.push({ i, old: e.t, byId: false }); }
  }
  return res.sort((a, b) => a.i - b.i);
}

/** Áp lựa chọn ở màn xem trước. skip, excl: Set key. names: Map key -> tên. pairs: [[i, j]] đã đồng ý ghép. */
export function assemble(txns, { skip = new Set(), excl = new Set(), names = new Map(), pairs = [] } = {}) {
  const second = new Map(), gone = new Set();
  for (const [a, b] of pairs) if (!skip.has(txns[a].key) && !skip.has(txns[b].key)) { second.set(a, txns[b]); gone.add(b); }
  const res = [];
  txns.forEach((t, i) => {
    if (skip.has(t.key) || gone.has(i)) return;
    const { line, wallet, ...x } = t, b = second.get(i);
    x.note = x.note.replace(/\s*[\r\n]+\s*/g, ' '); // ô ghi chú của app chỉ có một dòng
    if (b) return res.push({ ...x, type: 'xfer', dst: b.src, excl: false, note: [...new Set([x.note, b.note.replace(/\s*[\r\n]+\s*/g, ' ')])].filter(Boolean).join(' · '), person: x.person || b.person, key2: b.key, ...(b.ext && { ext2: b.ext }) });
    if (excl.has(t.key)) x.excl = true;
    if (!x.person && names.get(t.key)) x.person = names.get(t.key).trim();
    res.push(x);
  });
  return res;
}

/** File CSV của app. name: { src, cat } đổi id thành tên. */
export function toCSV(txns, name) {
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`, LABEL = { in: 'Thu', out: 'Chi', xfer: 'Chuyển tiền', lend: 'Cho vay', borrow: 'Đi vay', collect: 'Thu nợ', repay: 'Trả nợ' };
  const rows = txns.map(t => [t.date.split('-').reverse().join('/'), t.type === 'xfer' ? t.amount : dirOf(t) * t.amount, LABEL[t.type], t.cat ? name.cat(t.cat) : '', name.src(t.src), t.dst ? name.src(t.dst) : '', t.person, t.note, t.excl ? 'Có' : ''].map(q).join(','));
  return '\uFEFF' + ['Ngày,Số tiền,Loại,Nhóm,Nguồn tiền,Nguồn đến,Người liên quan,Ghi chú,Không tính vào báo cáo', ...rows].join('\r\n');
}
