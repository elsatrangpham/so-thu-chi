import * as L from './logic.js';
import * as C from './csv.js';
import { validBudget } from './limits.js';
import { whenOpen } from './lock.js';
import { validSaving, validCounted, validAuto } from './savings-logic.js';
import { S, all, replaceAll, setMeta, STORES } from './db.js';
import { $, esc, today, DEBT, UNIT, isIOS, txns, srcs, srcName, cats, catName, newest, toast, save, refresh, sheet, field, opts, ACT } from './core.js';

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
  if (await give(`so-thu-chi-${today()}.json`, JSON.stringify(data), 'application/json') && await save([setMeta('backup', today())])) toast('Đã tạo bản sao lưu. Giữ file này ở nơi an toàn.');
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
export const restore = () => pickFile('.json,application/json,text/plain', async file => {
  let d;
  try { d = JSON.parse(C.decode(await readFile(file))); } catch { return toast('File này không phải bản sao lưu'); }
  if (!validBackup(d)) return toast('File này không phải bản sao lưu của app hoặc đã bị hỏng');
  if (!confirm(`Bản sao lưu có ${d.txns.length} khoản, ${d.sources.length} nguồn tiền. Khôi phục sẽ thay toàn bộ ${S.txns.size} khoản đang có trên máy. Tiếp tục?`)) return;
  try { await replaceAll(d); refresh(); toast('Đã khôi phục'); } catch (e) { toast('Không khôi phục được: ' + (e?.message || 'lỗi bộ nhớ')); }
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
    title: 'Xuất giao dịch ra CSV', f,
    view: () => `<div class="stack">${field('Thời gian', `<select data-f="unit" data-re>${opts(UNITS, f.unit)}</select>`)}
      ${['month', 'quarter', 'year'].includes(f.unit) ? `<div class="month step"><button data-act="expStep" data-n="-1" aria-label="Kỳ trước">‹</button><b>${period().label}</b><button data-act="expStep" data-n="1" aria-label="Kỳ sau">›</button></div>` : ''}
      ${f.unit === 'custom' ? `<div class="two">${field('Từ ngày', `<input type="date" data-f="from" value="${esc(f.from)}">`)}${field('Đến ngày', `<input type="date" data-f="to" value="${esc(f.to)}">`)}</div>` : ''}
      ${field('Nguồn tiền', `<select data-f="src">${opts([['', 'Tất cả nguồn'], ...srcs(true).map(s => [s.id, s.name]), ['?', 'Chưa rõ nguồn']], f.src)}</select>`)}
      ${field('Nhóm', `<select data-f="cat">${opts([['', 'Tất cả nhóm']], f.cat)}${group('Chi', cats('out').map(c => ['c:' + c.id, c.name]))}${group('Thu', cats('in').map(c => ['c:' + c.id, c.name]))}${group('Khác', [['debt', 'Vay nợ'], ['xfer', 'Chuyển tiền'], ['?', 'Chưa có nhóm']])}</select>`)}
      <div id="expFoot" class="tight">${foot()}</div><p class="sub">File mở được bằng Excel hoặc Numbers. File này không thay được bản sao lưu, vì không có số đã đếm, ngân sách và khoản định kỳ.</p></div>`,
    change: (f, k, me) => { const x = $('#expFoot', me.el); if (x) x.innerHTML = foot(); },
    acts: {
      expStep: (d, me) => { f.at = L.shiftPeriod(period(), +d.n).from; me.draw(); },
      doExport: async (_, me) => { const l = list(); if (l.length && await give(`so-thu-chi-${today()}.csv`, C.toCSV(l.sort(newest), { src: srcName, cat: catName }), 'text/csv')) { me.close(); toast(`Đã xuất ${l.length} dòng`); } },
    },
  });
}
Object.assign(ACT, {
  backup, restore, csv: exportCSV,
});
