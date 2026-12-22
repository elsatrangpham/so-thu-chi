import * as L from './logic.js';
import * as C from './csv.js';
import { validBudget } from './limits.js';
import { whenOpen } from './lock.js';
import { validSaving } from './savings-logic.js';
import { S, all, replaceAll, setMeta, STORES } from './db.js';
import { $, dmy, today, DEBT, UNIT, isIOS, txns, srcName, catName, newest, toast, save, refresh, ACT, plain } from './core.js';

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
  return STORES.every(s => Array.isArray(d[s]) && d[s].every(o => obj(o) && typeof o.id === 'string'))
    && d.txns.every(t => ['in', 'out', 'xfer', ...Object.keys(DEBT)].includes(t.type) && pos(t.amount) && isDate(t.date))
    && d.counts.every(c => isDate(c.date) && obj(c.items) && Object.values(c.items).every(Number.isSafeInteger))
    && [...d.sources, ...d.cats].every(x => typeof x.name === 'string') && d.sources.every(validSaving) && d.budgets.every(validBudget)
    && d.recurring.every(r => isDate(r.start) && UNIT[r.unit] && pos(r.every) && Number.isSafeInteger(r.done) && pos(r.amount) && (r.until == null || isDate(r.until)) && (r.times == null || pos(r.times)));
}
export const restore = () => pickFile('.json,application/json,text/plain', async file => {
  let d;
  try { d = JSON.parse(C.decode(await readFile(file))); } catch { return toast('File này không phải bản sao lưu'); }
  if (!validBackup(d)) return toast('File này không phải bản sao lưu của app hoặc đã bị hỏng');
  if (!confirm(`Bản sao lưu có ${d.txns.length} khoản, ${d.sources.length} nguồn tiền. Khôi phục sẽ thay toàn bộ ${S.txns.size} khoản đang có trên máy. Tiếp tục?`)) return;
  try { await replaceAll(d); refresh(); toast('Đã khôi phục'); } catch (e) { toast('Không khôi phục được: ' + (e?.message || 'lỗi bộ nhớ')); }
});
export function exportCSV() {
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = txns().sort(newest).map(t => [dmy(t.date), t.type === 'xfer' ? t.amount : L.effect({ ...t, src: 'x' }, 'x'), { in: 'Thu', out: 'Chi', xfer: 'Chuyển tiền', ...DEBT }[t.type], t.cat ? catName(t.cat) : '', srcName(t.src), t.dst ? srcName(t.dst) : '', t.person, t.note].map(q).join(','));
  give(`so-thu-chi-${today()}.csv`, '\uFEFF' + ['Ngày,Số tiền,Loại,Nhóm,Nguồn tiền,Nguồn đến,Người liên quan,Ghi chú', ...rows].join('\r\n'), 'text/csv');
}
Object.assign(ACT, {
  backup, restore, csv: exportCSV,
});
