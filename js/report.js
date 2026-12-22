import * as L from './logic.js';
import { $, esc, money, today, tint, U, txns, catName, label, sheet, seg, empty, monthPick, inOut, ACT, listSheet } from './core.js';

export const reportView = () => sheet({
  title: 'Báo cáo', live: true,
  view: () => {
    const ms = [5, 4, 3, 2, 1, 0].map(i => L.shiftMonth(U.repMonth, -i)), d = ms.map(m => L.monthTotals(txns(), m)), cur = d[5];
    const max = Math.max(1, ...d.flatMap(x => [x.in, x.out])), p = 10 ** Math.floor(Math.log10(max)), top = [1, 2, 5, 10].map(k => k * p).find(x => x >= max);
    const list = [...cur.cats[U.repType]].sort((a, b) => b[1] - a[1]), tot = cur[U.repType];
    return `<div class="stack">${monthPick(U.repMonth, 'repMonth')}
      <div class="card total">${inOut(cur)}<div class="net"><span class="sub">Thu trừ chi</span><b>${tint(cur.in - cur.out)}</b></div></div>
      <section class="card tight"><h2>Sáu tháng</h2><p class="sub"><i class="dot"></i>Thu &nbsp; <i class="dot out"></i>Chi &nbsp; Bấm cột để xem tháng đó</p>
      <div class="chart"><div class="grid">${[1, .5, 0].map(k => `<i style="top:${(1 - k) * 100}%">${top * k ? L.compact(top * k) : 0}</i>`).join('')}</div>${ms.map((m, i) => `<button data-act="repMonth" data-m="${m}" aria-pressed="${m === U.repMonth}" aria-label="${L.monthName(m)}: thu ${money(d[i].in)}, chi ${money(d[i].out)}" title="Thu ${money(d[i].in)}, chi ${money(d[i].out)}"><u style="height:${d[i].in / top * 100}%"></u><u class="out" style="height:${d[i].out / top * 100}%"></u><small>${+m.slice(5)}/${m.slice(2, 4)}</small></button>`).join('')}</div>
      <details><summary>Xem dạng bảng</summary><table class="data"><tr><th>Tháng</th><th>Thu</th><th>Chi</th></tr>${ms.map((m, i) => `<tr><td>${m.slice(5)}/${m.slice(0, 4)}</td><td>${tint(d[i].in)}</td><td>${tint(-d[i].out)}</td></tr>`).join('')}</table></details></section>
      <section class="tight"><h2>Theo nhóm, ${L.monthName(U.repMonth).toLowerCase()}</h2><div class="seg"><button data-act="repType" data-k="out" aria-pressed="${U.repType === 'out'}">Chi</button><button data-act="repType" data-k="in" aria-pressed="${U.repType === 'in'}">Thu</button></div>
      <div class="card list">${list.map(([c, v]) => `<button class="row" data-act="catTx" data-id="${esc(c)}"><span class="grow"><b>${esc(catName(c))}</b><span class="meter ${U.repType === 'out' ? 'o' : ''}" style="display:block"><i style="width:${v / list[0][1] * 100}%"></i></span></span><span class="right"><span class="n">${money(v)}</span><br><span class="sub">${String(Math.round(v / tot * 1000) / 10).replace('.', ',')}%</span></span></button>`).join('') || empty('Tháng này chưa có khoản nào.')}</div></section>
      <p class="sub">Không gồm chuyển tiền giữa nguồn, vay nợ và các khoản được đánh dấu không tính báo cáo.</p></div>`;
  },
  acts: {
    repMonth: (d, me) => { U.repMonth = d.m || L.shiftMonth(U.repMonth, +d.n); me.draw(); },
    repType: (d, me) => { U.repType = d.k; me.draw(); },
    catTx: d => { const m = U.repMonth, k = U.repType; listSheet(catName(d.id), () => txns().filter(t => t.type === k && t.cat === d.id && !t.excl && t.date.startsWith(m))); },
  },
});
Object.assign(ACT, {
  report: () => { U.repMonth = L.monthOf(today()); reportView(); },
});
