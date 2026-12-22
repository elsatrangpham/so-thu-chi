import * as L from './logic.js';
import * as C from './csv.js';
import { all, uid, meta, setMeta } from './db.js';
import { $, esc, dmy, today, amt, tint, dirOf, DEBT, U, txns, srcs, srcName, catName, cats, toast, save, sheet, field, opts, empty, ACT, render, plain } from './core.js';
import { book } from './book.js';
import { pickFile, readFile } from './backup.js';

export function importCSV() {
  pickFile('.csv,.txt,text/csv,text/plain,text/comma-separated-values', async file => {
    let data;
    try { data = C.parseCSV(C.decode(await readFile(file))); } catch { return toast('Không đọc được file này'); }
    if (data.head.length < 3 || !data.rows.length) return toast('File này không giống CSV của Money Lover: không thấy các cột dữ liệu');
    importSheet(file.name, data);
  });
}
export const FIELDS = { date: 'Ngày', amount: 'Số tiền', cat: 'Nhóm', note: 'Ghi chú', wallet: 'Ví', person: 'Người liên quan', type: 'Loại thu hoặc chi', currency: 'Loại tiền', excl: 'Không tính báo cáo' };
export const CKIND = { sign: 'Theo dấu + hoặc −', out: 'Chi', in: 'Thu', lend: 'Cho vay', borrow: 'Đi vay', collect: 'Thu nợ', repay: 'Trả nợ', excl: 'Không tính vào báo cáo' };
export function importSheet(name, { head, rows, broken }) {
  const f = { step: 1, map: C.guessColumns(head), kinds: {}, wallets: {} };
  const col = k => f.map[k] < 0 ? [] : rows.map(r => (r[f.map[k]] ?? '').trim());
  const setOrder = () => Object.assign(f, C.guessDateOrder(col('date').filter(Boolean)));
  setOrder();
  const step2 = () => {
    const am = col('amount').map(C.parseAmount), ty = col('type'), cs = col('cat'), st = new Map();
    f.signed = am.some(a => a < 0) || ty.some(Boolean);
    rows.forEach((_, i) => { const c = cs[i] || 'Chưa có nhóm', x = st.get(c) || { n: 0 }; x.n++; st.set(c, x); });
    f.cats = [...st].sort((a, b) => b[1].n - a[1].n);
    f.kinds = Object.fromEntries(f.cats.map(([c]) => [c, f.kinds[c] || C.guessKind(c) || (f.signed ? 'sign' : C.looksIncome(c) ? 'in' : 'out')]));
    f.ws = [...new Set(f.map.wallet < 0 ? [''] : col('wallet'))];
    f.wallets = Object.fromEntries(f.ws.map(w => [w, f.wallets[w] ?? '']));
  };
  const result = () => C.build(rows, { map: f.map, order: f.order, kinds: f.kinds, wallets: f.wallets, seen: new Set(txns().map(t => t.key).filter(Boolean)) });
  const views = {
    1: () => {
      const need = ['date', 'amount', 'cat'].filter(k => f.map[k] < 0);
      const ds = col('date').filter(Boolean).slice(0, 3);
      return `<p><b>${esc(name)}</b><br><span class="sub">${rows.length} dòng. Kiểm tra từng cột đã ghép đúng chưa.</span></p>${broken ? '<div class="note">File có dấu ngoặc kép chưa đóng, có thể bị thiếu dòng. Nên xuất lại file rồi thử lại.</div>' : ''}
      <div class="card stack">${Object.entries(FIELDS).map(([k, n]) => `<div>${field(n + (['date', 'amount', 'cat'].includes(k) ? '' : ' (không bắt buộc)'), `<select data-f="c:${k}">${opts([['-1', 'Không có'], ...head.map((h, i) => [String(i), h || 'Cột ' + (i + 1)])], String(f.map[k]))}</select>`)}${f.map[k] >= 0 ? `<p class="sub">Ví dụ: ${esc(col(k).filter(Boolean).slice(0, 2).join('; ').slice(0, 90)) || 'cột trống'}</p>` : ''}</div>`).join('')}</div>
      ${f.map.date >= 0 ? `<div class="card tight">${field('Kiểu ngày', `<select data-f="order" data-re>${opts([['dmy', 'Ngày/tháng/năm'], ['mdy', 'Tháng/ngày/năm']], f.order)}</select>`)}<p class="sub">${ds.map(d => `${esc(d)} được hiểu là ${dmy(C.parseDate(d, f.order)) || 'không đọc được'}`).join('<br>')}</p>${f.sure ? '' : '<p class="err">Trong file không có ngày nào đủ để phân biệt ngày với tháng. Bạn kiểm tra kỹ chỗ này.</p>'}</div>` : ''}
      ${need.length ? `<p class="err">Còn thiếu cột: ${need.map(k => FIELDS[k]).join(', ')}</p>` : ''}<button class="btn" data-act="next" ${need.length ? 'disabled' : ''}>Tiếp tục</button>`;
    },
    2: () => `<section class="tight"><h2>Nguồn tiền của giao dịch cũ</h2><div class="card stack">${f.ws.map((w, i) => field(w ? 'Ví: ' + esc(w) : 'Tất cả giao dịch', `<select data-f="w:${i}">${opts([['', 'Chưa rõ nguồn'], ...srcs(true).map(s => [s.id, s.name]), ...(f.ws.length > 1 ? [['skip', 'Không nhập ví này']] : [])], f.wallets[w])}</select>`)).join('')}</div><p class="sub">Chưa rõ nguồn: vẫn có trong sổ và báo cáo, không ảnh hưởng số dư từng nguồn.</p></section>
      <section class="tight"><h2>Loại của từng nhóm</h2>${f.signed ? '' : '<div class="note">Số tiền trong file không có dấu trừ, nên app phải đoán nhóm nào là thu, nhóm nào là chi. Bạn kiểm tra kỹ từng dòng.</div>'}<div class="card stack">${f.cats.map(([c, x], i) => field(`${esc(c)} (${x.n} khoản)`, `<select data-f="k:${i}">${opts(Object.entries(CKIND).filter(([k]) => k !== 'sign' || f.signed), f.kinds[c])}</select>`)).join('')}</div></section>
      <button class="btn" data-act="next">Xem trước</button><button class="btn alt" data-act="back">Quay lại</button>`,
    3: () => {
      const r = f.res, sum = k => r.txns.filter(t => t.type === k).reduce((a, t) => a + t.amount, 0), ds = r.txns.map(t => t.date).sort();
      return `<div class="card"><table class="sum"><tr><td>Dòng trong file</td><td class="n">${rows.length}</td></tr><tr><td>Sẽ nhập</td><td class="n">${r.txns.length}</td></tr>${r.dup ? `<tr><td>Đã nhập trước đây, bỏ qua</td><td class="n">${r.dup}</td></tr>` : ''}${r.skipped ? `<tr><td>Thuộc ví không nhập</td><td class="n">${r.skipped}</td></tr>` : ''}<tr><td>Không nhập được</td><td class="n">${r.errors.length}</td></tr>${ds.length ? `<tr><td>Khoảng ngày</td><td>${dmy(ds[0])} đến ${dmy(ds.at(-1))}</td></tr>` : ''}${['in', 'out', ...Object.keys(DEBT)].filter(k => sum(k)).map(k => `<tr><td>${k === 'in' ? 'Tổng thu' : k === 'out' ? 'Tổng chi' : DEBT[k]}</td><td>${amt(sum(k))}</td></tr>`).join('')}</table></div><p class="sub">So tổng thu, tổng chi với Money Lover trước khi nhập.</p>
      ${r.errors.length ? `<details class="card"><summary>${r.errors.length} dòng không nhập được</summary>${r.errors.slice(0, 100).map(e => `<p>Giao dịch thứ ${e.line - 1}: ${esc(e.why)}<br><span class="sub">${esc(e.text)}</span></p>`).join('')}${r.errors.length > 100 ? '<p class="sub">Chỉ hiện 100 dòng đầu.</p>' : ''}</details>` : ''}
      <section class="tight"><h2>Xem thử</h2><div class="card list">${r.txns.slice(0, 5).map(t => `<div class="row"><span class="grow"><b>${esc(t.catName)}</b><span class="sub">${dmy(t.date)} · ${esc(srcName(t.src))}${t.note ? ' · ' + esc(t.note) : ''}</span></span>${tint(t.amount, dirOf(t))}</div>`).join('') || empty('Không có khoản mới để nhập.')}</div></section>
      <button class="btn" data-act="go" ${r.txns.length ? '' : 'disabled'}>Nhập ${r.txns.length} khoản</button><button class="btn alt" data-act="back">Quay lại</button>`;
    },
  };
  let busy = false;
  sheet({
    title: 'Nhập từ Money Lover', f, view: () => `<div class="stack">${views[f.step]()}</div>`,
    change: (f, k, me, e) => {
      if (e.type !== 'change') return;
      const i = +k.slice(2), v = f[k];
      if (k[1] !== ':') return;
      if (k[0] === 'c') { f.map[k.slice(2)] = +v; if (k === 'c:date') setOrder(); me.draw(); }
      if (k[0] === 'w') f.wallets[f.ws[i]] = v;
      if (k[0] === 'k') f.kinds[f.cats[i][0]] = v;
    },
    acts: {
      next: (_, me) => { f.step++; f.step === 2 ? step2() : f.res = result(); me.draw(); me.el.scrollTop = 0; },
      back: (_, me) => { f.step--; me.draw(); me.el.scrollTop = 0; },
      go: async (_, me) => {
        if (busy) return;
        busy = true;
        const batch = uid(), ops = [], ids = new Map(all('cats').map(c => [c.kind + c.name.toLowerCase(), c.id])), T0 = Date.now();
        f.res.txns.forEach(({ catName: cn, person, ...t }, i) => {
          const x = { ...t, id: uid(), t: T0 + i, imp: batch };
          if (t.type === 'in' || t.type === 'out') {
            const k = t.type + cn.toLowerCase();
            if (!ids.has(k)) { const c = { id: uid(), name: cn, kind: t.type }; ids.set(k, c.id); ops.push(['cats', 'put', c]); }
            x.cat = ids.get(k);
          } else { x.person = person || ''; x.excl = false; }
          ops.push(['txns', 'put', x]);
        });
        ops.push(setMeta('imports', [...meta('imports', []), { id: batch, name, date: today(), n: f.res.txns.length }]));
        const n = f.res.txns.length, ok = await save(ops);
        busy = false;
        if (ok) { U.month = L.monthOf(f.res.txns.map(t => t.date).sort().at(-1)); U.tab = 'book'; U.calDay = ''; me.close(); render(); toast(`Đã nhập ${n} khoản`); }
      },
    },
  });
}
export const importsView = () => sheet({
  title: 'Các lần đã nhập', live: true,
  view: () => `<div class="card list">${meta('imports', []).map(b => `<div class="row"><span class="grow"><b>${esc(b.name)}</b><span class="sub">${dmy(b.date)} · ${b.n} khoản</span></span><button class="link" data-act="undoImport" data-id="${esc(b.id)}">Hoàn tác</button></div>`).join('') || empty('Chưa nhập file nào.')}</div>`,
  acts: { undoImport: async d => { const l = txns().filter(t => t.imp === d.id); if (confirm(`Xoá ${l.length} khoản của lần nhập này, kể cả những khoản bạn đã sửa sau đó?`)) await save([...l.map(t => ['txns', 'del', t.id]), setMeta('imports', meta('imports', []).filter(b => b.id !== d.id))]); } },
});
Object.assign(ACT, {
  import: importCSV, imports: importsView,
});
