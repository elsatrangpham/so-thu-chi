import * as L from './logic.js';
import * as C from './csv.js';
import { validBudget } from './limits.js';
import { whenOpen } from './lock.js';
import { daysBetween, validSaving, validCounted, validAuto } from './savings-logic.js';
import { S, all, uid, load, replaceAll, meta, setMeta, STORES } from './db.js';
import { $, esc, dmy, day, today, DEBT, UNIT, isIOS, U, sheets, txns, srcs, srcName, cats, catName, newest, toast, save, refresh, sheet, ask, field, opts, ACT } from './core.js';

export const pickFile = (accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'; document.body.append(i); i.onchange = () => { const x = i.files[0]; i.remove(); if (x) whenOpen().then(() => fn(x)); }; i.click(); };
export const readFile = file => file.arrayBuffer();
export async function give(name, text, type) {
  const file = new File([text], name, { type });
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
export async function backup() {
  const data = { app: 'so-thu-chi', version: 1, at: new Date().toISOString() };
  for (const s of STORES) data[s] = all(s);
  data.meta = data.meta.filter(m => m.id !== 'restored'); // chỉ có nghĩa trên máy này
  if (!await give(`so-thu-chi-${today()}.json`, JSON.stringify(data), 'application/json') || !await save([setMeta('backup', today())])) return false;
  toast(['Đã tạo bản sao lưu', 'Giữ file này ở nơi an toàn']);
  return true;
}
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export function validBackup(d) {
  if (d?.app !== 'so-thu-chi' || d.version !== 1) return false;
  const pos = n => Number.isSafeInteger(n) && n > 0, obj = o => o && typeof o === 'object' && !Array.isArray(o);
  const str = x => x == null || typeof x === 'string', maybe = (v, ok) => v == null || ok(v); // trường mới, bản sao lưu cũ không có
  return STORES.every(s => Array.isArray(d[s]) && d[s].every(o => obj(o) && typeof o.id === 'string'))
    && d.txns.every(t => ['in', 'out', 'xfer', ...Object.keys(DEBT)].includes(t.type) && pos(t.amount) && isDate(t.date) && str(t.person) && str(t.loan) && validCounted(t.counted))
    && d.counts.every(c => isDate(c.date) && obj(c.items) && Object.values(c.items).every(Number.isSafeInteger) && validAuto(c.auto))
    && d.sources.every(s => maybe(s.noTotal, x => typeof x === 'boolean') && maybe(s.goal, obj) && maybe(s.deposit, obj) && validSaving(s))
    && [...d.sources, ...d.cats].every(x => typeof x.name === 'string' && str(x.icon)) && d.budgets.every(validBudget)
    && d.recurring.every(r => isDate(r.start) && UNIT[r.unit] && pos(r.every) && Number.isSafeInteger(r.done) && pos(r.amount) && maybe(r.until, isDate) && maybe(r.times, pos));
}
// ---------- khôi phục và hoàn tác khôi phục ----------
// Trước khi thay, dữ liệu đang có được chép vào một kho riêng. Dữ liệu mới mang dấu meta 'restored' trỏ tới bản chép đó, ghi trong cùng
// một lần với cả bộ. Nên dù app bị đóng ở bước nào, trên máy cũng chỉ có trọn bộ cũ hoặc trọn bộ mới, và còn dấu là còn hoàn tác được.
// Khôi phục nhiều lần thì mỗi lần một bản chép, hoàn tác lùi từng lần. Tên bản chép bắt đầu bằng ngày hết hạn.
const OLD = 'so-thu-chi-cu', KEEP = 7;
const oldBox = (mode, fn) => new Promise((ok, no) => {
  const r = indexedDB.open(OLD, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('old', { keyPath: 'id' });
  r.onerror = () => no(r.error);
  r.onsuccess = () => {
    const d = r.result, end = (f, x) => { d.close(); f(x); };
    d.onversionchange = () => d.close();
    try {
      const t = d.transaction('old', mode), q = fn(t.objectStore('old'));
      t.oncomplete = () => end(ok, q.result); t.onabort = () => end(no, t.error || new Error('Bộ nhớ từ chối ghi'));
    } catch (e) { end(no, e); }
  };
});
const dropOld = id => oldBox('readwrite', o => o.delete(id)).catch(console.warn);
const tidyOld = () => oldBox('readwrite', o => o.delete(IDBKeyRange.upperBound(today())));
/** Xoá hẳn mọi bản chép, dùng khi xoá toàn bộ dữ liệu app. */
export const wipeOld = () => new Promise((ok, no) => { const r = indexedDB.deleteDatabase(OLD); r.onsuccess = r.onblocked = () => ok(); r.onerror = () => no(r.error); });
setTimeout(() => tidyOld().catch(() => {}), 5000);
/** Dấu vân của cả bộ dữ liệu, để biết sau khi khôi phục có ghi hay sửa gì thêm không. */
const mark = d => {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  const s = JSON.stringify(STORES.map(k => d[k].filter(x => k !== 'meta' || !['restored', 'backup', 'lastSrc'].includes(x.id)).sort((x, y) => x.id < y.id ? -1 : 1)));
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${s.length}.${a >>> 0}.${b >>> 0}`;
};
const now = () => Object.fromEntries(STORES.map(s => [s, all(s)]));
/** Lần khôi phục còn hoàn tác được: { id, until, n }. */
export const canUndo = () => { const m = meta('restored'); return m?.until >= today() ? m : null; };
/** Thay cả bộ. Báo lỗi nhưng thật ra đã ghi xong thì vẫn tính là xong: done() xem dữ liệu trên máy là bộ nào. */
async function swapAll(data, done) {
  try { await replaceAll(data); } catch (e) {
    try { await load(); } catch { location.reload(); return new Promise(() => {}); } // không đọc lại được thì mở lại app, đừng giữ bản trong bộ nhớ
    if (!done()) throw e;
  }
  sheets.slice().forEach(s => s.close()); // form đang mở còn giữ dữ liệu của bộ trước
  Object.assign(U, { find: '', filter: '', adv: null, per: null, sel: null, calDay: '' });
  refresh();
}
const why = e => e?.name === 'QuotaExceededError' ? 'máy hết chỗ trống' : e?.message || 'lỗi bộ nhớ';
let busy = false;
const alone = fn => async (...a) => { if (busy) return; busy = true; try { return await fn(...a); } finally { busy = false; } };
/** Có gì đáng giữ không, bỏ qua nhóm và cài đặt có sẵn của app mới cài. */
const filled = () => STORES.some(s => s !== 'cats' && s !== 'meta' && S[s].size);
const putBack = alone(async (d, keep = true) => {
  await load(); // chép đúng cái đang nằm trên máy
  keep &&= filled();
  const old = now(), until = L.addDays(today(), KEEP), id = `${until}:${uid()}`;
  try {
    if (keep) { await tidyOld().catch(() => {}); await oldBox('readwrite', o => o.put({ id, data: old })); }
    const m = { id, n: old.txns.length, until: keep ? until : '', mark: mark(d) };
    await swapAll({ ...d, meta: [...d.meta.filter(x => x.id !== 'restored'), { id: 'restored', value: m }] }, () => meta('restored')?.id === id);
    toast('Đã khôi phục', keep && 'Hoàn tác', () => undoRestore({ id }));
  } catch (e) {
    console.warn(e);
    if (!keep) return toast([`Chưa khôi phục được: ${why(e)}`, 'Dữ liệu đang có vẫn nguyên']);
    await dropOld(id); // trả lại chỗ trống
    busy = false;
    if (await ask(`Chưa khôi phục được: ${why(e)}. Dữ liệu đang có vẫn nguyên. Thử lại mà không giữ bản cũ thì sẽ không hoàn tác được, nên hãy sao lưu trước.`, 'Thử lại', 'Dừng lại')) await putBack(d, false);
  }
});
/** d.id: bấm từ thông báo vừa hiện. Không có thì là từ màn Khác, luôn hỏi lại. */
const undoRestore = alone(async ({ id }) => {
  const m = canUndo();
  if (!m || (id && m.id !== id)) return toast('Không còn gì để hoàn tác');
  let o;
  try { o = await oldBox('readonly', s => s.get(m.id)); } catch (e) { return toast(`Chưa đọc được dữ liệu cũ: ${why(e)}`); }
  if (!o || !STORES.every(s => Array.isArray(o.data[s]))) return toast('Dữ liệu cũ không còn trên máy');
  const touched = mark(now()) !== m.mark;
  if ((!id || touched) && !await ask(`Trả lại ${m.n ? m.n + ' khoản' : 'dữ liệu'} như trước khi khôi phục?${touched ? ' Những gì bạn ghi hoặc sửa sau khi khôi phục sẽ mất.' : ''}`, 'Trả lại', 'Thôi')) return;
  try { await swapAll(o.data, () => meta('restored')?.id !== m.id); } catch (e) { console.warn(e); return toast([`Chưa hoàn tác được: ${why(e)}`, 'Dữ liệu đang có vẫn nguyên']); }
  await dropOld(m.id);
  toast('Đã trả lại dữ liệu trước khi khôi phục');
});
const last = l => l.reduce((a, t) => t.date > a ? t.date : a, '');
export const restore = () => pickFile('.json,application/json,text/plain', async file => {
  let d;
  try { d = JSON.parse(C.decode(await readFile(file))); } catch { return toast('File này không phải bản sao lưu'); }
  if (!validBackup(d)) return toast('File này không phải bản sao lưu của app hoặc đã bị hỏng');
  const has = new Set(d.txns.map(t => t.id)), at = Date.parse(d.at), a = last(txns()), b = last(d.txns);
  const lost = txns().filter(t => !has.has(t.id)).length, none = !filled();
  const row = (n, x, y) => `<tr><th scope="row">${n}</th><td>${x}</td><td>${y}</td></tr>`, when = s => s ? day(s) : 'Không có';
  let saved = false;
  sheet({
    title: 'Khôi phục', live: true,
    view: () => `<div class="stack"><p>Bản sao lưu sẽ thay toàn bộ dữ liệu đang có trên máy.</p>
      <div class="card"><table class="cmp"><thead><tr><td></td><th scope="col">Đang có</th><th scope="col">Bản sao lưu</th></tr></thead>${row('Lưu lúc', 'Hôm nay', at ? day(L.iso(new Date(at))) : 'Không rõ')}${row('Số khoản', S.txns.size, d.txns.length)}${row('Khoản mới nhất', when(a), when(b))}${row('Nguồn tiền', S.sources.size, d.sources.length)}</table></div>
      ${lost || b < a ? `<div class="note">${[b && b < a && `Khoản mới nhất của bản này cũ hơn ${daysBetween(b, a)} ngày.`, lost && `${lost} khoản đang có trên máy không nằm trong bản này.`].filter(Boolean).join(' ')}</div>` : ''}
      <div class="tight">${none ? '' : saved ? '<p role="status"><span class="tag ok">✓ Đã sao lưu dữ liệu đang có</span></p>' : '<button class="btn" data-act="first">Sao lưu dữ liệu đang có trước</button>'}<button class="btn ${none ? '' : 'alt warnt'}" data-act="swap">${none ? 'Khôi phục' : 'Thay bằng bản sao lưu'}</button></div>
      ${none ? '' : `<p class="sub">Đổi ý thì vào Khác, bấm Hoàn tác khôi phục trong vòng ${KEEP} ngày.</p>`}</div>`,
    acts: { first: async (_, me) => { if (await backup()) { saved = true; if (sheets.includes(me)) me.draw(); } }, swap: () => putBack(d) },
  });
});
const UNITS = [['all', 'Tất cả'], ['month', 'Theo tháng'], ['quarter', 'Theo quý'], ['year', 'Theo năm'], ['custom', 'Tự chọn ngày']];
/** Các khoản khớp bộ lọc. src: '' tất cả | '?' chưa rõ | id. cat: '' tất cả | 'xfer' | 'debt' | '?' nhóm đã xoá | 'c:' + id. */
export const pickTxns = (list, { period, src, cat }) => list.filter(t => L.inPeriod(t.date, period)
  && (!src || (src === '?' ? !t.src : t.src === src || t.dst === src))
  && (!cat || (cat === 'debt' ? !!DEBT[t.type] : cat === 'xfer' ? t.type === 'xfer' : (t.type === 'in' || t.type === 'out') && (cat === '?' ? !S.cats.has(t.cat) : 'c:' + t.cat === cat))));
export function exportCSV() {
  const f = { unit: 'all', at: today(), from: L.monthOf(today()) + '-01', to: today(), src: '', cat: '' };
  const period = () => f.unit === 'custom' ? L.customPeriod(f.from, f.to) : L.periodOf(f.at, f.unit);
  const wrong = () => f.unit === 'custom' && (!f.from || !f.to ? 'Chọn đủ ngày đầu và ngày cuối' : f.from > f.to ? 'Ngày đầu phải trước ngày cuối' : '');
  const list = () => wrong() ? [] : pickTxns(txns(), { period: period(), src: f.src, cat: f.cat });
  const foot = () => { const l = list(), x = wrong(); return `<p class="${x ? 'err' : ''}" role="status">${x || (l.length ? `Sẽ xuất <b>${l.length} dòng</b>.` : 'Không có khoản nào khớp.')}</p><button class="btn" data-act="doExport" ${l.length ? '' : 'disabled'}>Xuất CSV</button>`; };
  const group = (n, l) => l.length ? `<optgroup label="${n}">${opts(l, f.cat)}</optgroup>` : '';
  sheet({
    title: 'Xuất các khoản ra CSV', f,
    view: () => `<div class="stack">${field('Thời gian', `<select data-f="unit" data-re>${opts(UNITS, f.unit)}</select>`)}
      ${['month', 'quarter', 'year'].includes(f.unit) ? `<div class="month step"><button data-act="expStep" data-n="-1" aria-label="Kỳ trước">‹</button><b>${period().label}</b><button data-act="expStep" data-n="1" aria-label="Kỳ sau">›</button></div>` : ''}
      ${f.unit === 'custom' ? `<div class="two">${field('Từ ngày', `<input type="date" data-f="from" value="${esc(f.from)}">`)}${field('Đến ngày', `<input type="date" data-f="to" value="${esc(f.to)}">`)}</div>` : ''}
      ${field('Nguồn tiền', `<select data-f="src">${opts([['', 'Tất cả nguồn'], ...srcs(true).map(s => [s.id, s.name]), ['?', 'Chưa rõ nguồn']], f.src)}</select>`)}
      ${field('Nhóm', `<select data-f="cat">${opts([['', 'Tất cả nhóm']], f.cat)}${group('Chi', cats('out').map(c => ['c:' + c.id, c.name]))}${group('Thu', cats('in').map(c => ['c:' + c.id, c.name]))}${group('Khác', [['debt', 'Vay nợ'], ['xfer', 'Chuyển tiền'], ['?', 'Chưa có nhóm']])}</select>`)}
      <div id="expFoot" class="tight">${foot()}</div><p class="sub">File này không thay được bản sao lưu.</p></div>`,
    change: (f, k, me) => { const x = $('#expFoot', me.el); if (x) x.innerHTML = foot(); },
    acts: {
      expStep: (d, me) => { f.at = L.shiftPeriod(period(), +d.n).from; me.draw(); },
      doExport: async (_, me) => { const l = list(); if (l.length && await give(`so-thu-chi-${today()}.csv`, C.toCSV(l.sort(newest), { src: srcName, cat: catName }), 'text/csv')) { me.close(); toast(`Đã xuất ${l.length} dòng`); } },
    },
  });
}
Object.assign(ACT, {
  backup, restore, csv: exportCSV, undoRestore: () => undoRestore({}),
});
