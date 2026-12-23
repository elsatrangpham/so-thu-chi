// Đổi tab Báo cáo / Đếm tiền (tên cũ: Đối soát), các đường tới đó, và các màn gọn. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-man.cjs
const { chromium, devices } = require('playwright'), assert = require('assert'), fs = require('fs');
const D = process.env.OUT || '/tmp/so-thu-chi-man/', BASE = process.env.BASE || 'http://localhost:8172/app/'; fs.mkdirSync(D, { recursive: true });
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(4000);
  const errs = [], ext = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('dialog', d => d.accept());
  c.on('request', r => { if (!r.url().startsWith(new URL(BASE).origin) && !/^(data|blob):/.test(r.url())) ext.push(r.url()); });
  await p.clock.setFixedTime(new Date('2026-12-23T10:00:00')); await p.goto(BASE); await p.waitForSelector('text=Thêm nguồn tiền');
  const T = () => p.locator('dialog').last(), n = () => p.locator('dialog').count(), w = (t = 100) => p.waitForTimeout(t), shot = k => p.screenshot({ path: D + k + '.png' });
  const main = () => p.innerText('main'), close = async () => { while (await n()) await T().locator('[data-act=close],[data-ask=yes]').click(); }, tab = async k => { await close(); await p.click(`nav [data-k=${k}]`); };
  const xong = async () => { await T().locator('.kpad.up .done').click(); await w(250); };
  const title = () => T().locator('.bar h2').innerText(), dot = () => p.locator('nav [data-k=more] u').count();
  const db = () => p.evaluate(async () => { const { all, STORES } = await import('./js/db.js'); return JSON.stringify(STORES.map(all)); });
  const over = async k => assert(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog')].every(e => e.scrollWidth <= innerWidth)), 'tràn ' + k);
  const seed = (x = {}) => p.evaluate(async x => {
    const { replaceAll } = await import('./js/db.js'), { refresh } = await import('./js/core.js');
    let k = 0; const t = (type, amount, date, src, o = {}) => ({ id: 't' + k, t: k++, type, amount, date, src, note: '', excl: false, ...o });
    await replaceAll({ sources: [['tm', 'Tiền mặt', 'cash'], ['nh', 'Vietcombank', 'bank'], ['vi', 'Momo', 'ewallet']].map(([id, name, kind], order) => ({ id, name, kind, order, hidden: false })),
      cats: [{ id: 'an', name: 'Ăn uống', kind: 'out' }, { id: 'cf', name: 'Cà phê', kind: 'out' }, { id: 'luong', name: 'Lương', kind: 'in' }], budgets: [{ id: '*', amount: 2e7 }, ...(x.budgets || [])], recurring: x.recurring || [], meta: [{ id: 'countDay', value: 31 }, { id: 'backup', value: x.backup || '2026-12-20' }],
      counts: [{ id: 'c0', date: '2026-08-31', items: { tm: 1e6, nh: 1e7, vi: 5e5 } }, { id: 'c1', date: '2026-10-31', items: { tm: 1e6, nh: 1e7, vi: 5e5 } }, ...(x.counts || [])],
      txns: [t('in', 2e7, '2026-11-05', 'nh', { cat: 'luong' }), t('out', 1e5, '2026-11-20', 'tm', { cat: 'an' }), t('out', 45000, '2026-12-23', 'vi', { cat: 'cf', note: 'cà phê ' }), t('out', 35000, '2026-12-23', 'tm', { cat: 'an', note: 'Cơm trưa với cả nhóm ở quán gần công ty rất đông người' }), t('out', 30000, '2026-12-22', 'tm', { cat: 'an' }),
        t('out', 50000, '2026-12-10', 'tm', { cat: 'an' }), t('lend', 5e5, '2026-12-10', 'tm', { person: 'An' }), t('xfer', 2e5, '2026-12-10', 'nh', { dst: 'tm' }), t('out', 99000, '2025-12-23', 'tm', { cat: 'an' }), ...(x.txns || [])] });
    refresh();
  }, x);

  // ---- thanh dưới
  await seed(); const d0 = await db();
  assert.deepEqual((await p.locator('nav button').allInnerTexts()).map(s => s.trim().split(/[\n,]/)[0]), ['Tổng quan', 'Sổ', '', 'Báo cáo', 'Khác']);
  await tab('report'); assert.equal(await n(), 0); assert.equal(await p.innerText('main h1'), 'Báo cáo'); assert.equal(await p.getAttribute('nav [data-k=report]', 'aria-current'), 'page');
  const sel = k => p.locator(`main select[data-f=${k}]`), opt = k => sel(k).locator('option:checked').innerText(), y = k => p.locator(k).first().evaluate(e => e.getBoundingClientRect().top + scrollY);
  const at = [await y('.total'), await y('text=Chi vào đâu'), await y('.chart'), await y('text=Trung bình mỗi ngày'), await y('.how')]; assert.deepEqual(at, [...at].sort((a, b) => a - b)); assert(at[1] < 480, 'nhóm chi phải ở màn đầu: ' + at[1]);
  assert(!(await main()).includes('không gồm chuyển tiền')); await p.click('[data-act=repHow]'); assert((await main()).includes('không gồm chuyển tiền')); await shot('baocao-cachtinh'); await p.click('[data-act=repHow]');
  // giữ kỳ, nguồn, chỗ mở khi qua lại; đổi dữ liệu không mất kỳ
  await p.click('[data-act=repStep][data-n="-1"]'); assert.equal(await opt('pick'), 'Tháng 11/2026'); await sel('src').selectOption('nh'); await tab('book'); await tab('report'); assert.equal(await opt('pick'), 'Tháng 11/2026'); assert.equal(await opt('src'), 'Vietcombank');
  await sel('unit').selectOption('quarter'); await tab('more'); await tab('report'); assert.equal(await opt('pick'), 'Quý 4/2026');
  await p.locator('main [data-act=repType][data-k=in]').click(); await p.locator('main [data-act=catTx]').click(); assert.equal(await title(), 'Lương'); await close(); assert.equal(await p.innerText('main h1'), 'Báo cáo');
  // từ khung Tháng 12 ở Tổng quan: đúng tháng này, mọi nguồn
  await tab('home'); await p.click('main [data-act=report]'); assert.equal(await opt('pick'), 'Tháng 12/2026'); assert.equal(await opt('src'), 'Mọi nguồn'); assert.equal(await n(), 0); assert.equal(await p.evaluate(() => scrollY), 0);
  // form đang mở ở tab Báo cáo không bị trang bắt nhầm ô nhập
  await p.click('.add'); await T().locator('[data-f=src]').selectOption('vi'); assert.equal(await opt('src'), 'Mọi nguồn'); await close().catch(() => {}); await w();
  if (await n()) await p.evaluate(async () => { (await import('./js/core.js')).sheets.slice().forEach(s => s.close()); });

  // ---- Tổng quan: thứ tự và đường tới Đếm tiền
  await tab('home'); const h = await main(), pos = ['Tổng số dư', 'Đếm tiền 30/11', 'Nguồn tiền', 'Vừa ghi', 'Ngân sách'].map(s => h.indexOf(s)); assert(pos.every((v, i) => v >= 0 && (!i || v > pos[i - 1])), h);
  assert(!h.includes('Thêm nguồn') && !h.includes('Mốc đếm')); assert.equal(await p.locator('main [data-act=tx]').count(), 3); assert(h.includes('Hôm nay') && h.includes('Hôm qua') && !/\d\d\/\d\d\/2026/.test(h), h);
  assert.equal(await dot(), 1); await tab('more'); assert((await p.innerText('main [data-act=counts]')).includes('tới hạn 30/11')); await shot('them');
  // tới hạn: 1 chạm từ Tổng quan là tới ô nhập, đúng ngày hạn. Không lộ số theo sổ trước khi nhập
  await tab('home'); await p.click('main .job:has-text("Đếm tiền")'); assert.equal(await title(), 'Nhập số đếm'); assert.equal(await T().locator('[data-f=date]').inputValue(), '2026-11-30');
  let t = await T().innerText(); assert(!t.includes('Theo sổ')); assert.equal(t.split('để trống').length, 2); await over('đếm');
  const put = async (id, v) => { await T().locator(`[data-f="v:${id}"]`).fill(String(v)); };
  await put('tm', 9e5); t = await T().innerText(); assert(/Theo sổ: 900.000 đ\s*✓ khớp/.test(t), t); await put('tm', 8e5); assert(/thiếu 100.000 đ/.test(await T().innerText())); await shot('dem'); await put('tm', 9e5); await put('nh', 3e7); await put('vi', 5e5); await xong();
  await T().locator('[data-act=save]').click(); await w(200); assert.equal(await n(), 0); assert.equal(await p.getAttribute('nav [data-k=home]', 'aria-current'), 'page'); assert((await p.innerText('#toast')).includes('Không có nguồn nào lệch')); assert.equal(await dot(), 0); assert(!(await main()).includes('Đếm tiền'));
  // đếm có lệch thì mở Đếm tiền, đóng ra lại đúng tab cũ
  await seed(); await p.click('main .job:has-text("Đếm tiền")'); await put('tm', 8e5); await put('nh', 3e7); await put('vi', 5e5); await xong(); await T().locator('[data-act=save]').click(); await w(200);
  assert.equal(await n(), 1); assert.equal(await title(), 'Đếm tiền'); assert((await T().innerText()).includes('Thiếu 100.000 đ')); await T().locator('[data-act=close]').click(); assert.equal(await p.getAttribute('nav [data-k=home]', 'aria-current'), 'page');
  // một chỗ lệch: 1 chạm mở thẳng; nhiều chỗ lệch: 1 chạm mở Đếm tiền
  assert((await main()).includes('Tiền mặt thiếu 100.000 đ')); await p.click('main .job.warn'); assert.equal(await title(), 'Lệch ngày 30/11'); assert((await T().innerText()).includes('Tiền mặt')); assert.equal(await T().locator('[data-act=adjust]').count(), 1); await close();
  await seed({ counts: [{ id: 'c2', date: '2026-11-30', items: { tm: 1, nh: 2, vi: 5e5 } }] }); await p.click('main .job.warn'); assert.equal(await title(), 'Đếm tiền'); assert.equal(await T().locator('.tag.diff').count(), 2);
  // lần đếm không lệch gấp lại, mở ra vẫn sửa được, và giữ nguyên khi dữ liệu đổi
  assert.equal(await T().locator('details.past').count(), 2); assert.equal(await T().locator('details[open]').count(), 0); assert((await T().innerText()).includes('31/10/2026')); await T().locator('[data-act=past]').first().click(); await T().locator('[open] [data-act=recon]').first().waitFor();
  await T().locator('[data-act=recon]').first().click(); await T().locator('[data-act=keep]').click(); await w(); await T().locator('[data-act=close]').click(); assert.equal(await T().locator('details[open]').count(), 1); await T().locator('[open] [data-act=count]').click(); assert.equal(await T().locator('[data-f=date]').inputValue(), '2026-10-31'); await T().locator('[data-act=save]').click(); await w(200); assert.equal(await title(), 'Đếm tiền'); assert.equal(await n(), 1);
  // từ tab Khác, và đổi ngày đếm ngay trong đó; đếm hôm nay khi hạn là ngày khác
  await seed(); await tab('more'); await p.click('main [data-act=counts]'); await T().locator('.btn.alt[data-act=count]').click(); assert.equal(await T().locator('[data-f=date]').inputValue(), '2026-12-23'); await T().locator('[data-act=close]').click(); await T().locator('[data-act=settings]').click(); assert.equal(await title(), 'Ngày đếm hằng tháng'); await close();
  // nhiều việc: 2 việc đầu và dòng còn lại, bấm thì hiện hết
  await seed({ backup: '2026-10-01', counts: [{ id: 'c2', date: '2026-11-10', items: { tm: 1 } }], recurring: [{ id: 'r', type: 'out', amount: 5, src: 'nh', cat: 'an', start: '2026-12-01', every: 1, unit: 'month', done: 0, note: '' }], txns: Array.from({ length: 20 }, (_, i) => ({ id: 'z' + i, t: 0, type: 'out', amount: 1, date: '2024-01-01', src: 'nh', cat: 'an', note: '', excl: false })), budgets: [{ id: 'an', amount: 1e5 }, { id: 'cf', amount: 1e5 }, { id: 'luong', amount: 1e5 }] });
  await tab('home'); assert.equal(await p.locator('main .job').count(), 3); assert((await main()).includes('Còn 2 việc nữa')); await shot('viec'); await p.click('[data-act=allJobs]'); assert.equal(await p.locator('main .job').count(), 4); assert((await main()).includes('Xoá app là mất dữ liệu') && (await main()).includes('01/10/2026')); assert.equal(await p.locator('main [data-act=budget]').count(), 3); assert(/Ăn uống\s*! Vượt/.test(await main()));

  // ---- Sổ
  await seed(); await tab('book'); t = await main(); assert(t.includes('Hôm nay, 23/12') && t.includes('Hôm qua, 22/12') && t.includes('Thứ Năm, 10/12')); assert.equal(t.split('cà phê').length, 1, 'ghi chú trùng tên nhóm thì ẩn');
  assert(!/Số dư [\d.]+ đ\s*Vay nợ/.test(t) && !t.includes('Vay nợ −'), t); assert.equal(await p.locator('#book .day small').count(), 0); assert.equal(await p.locator('.bal .n').count(), 2); const hs = await p.locator('#book .row').evaluateAll(l => l.map(e => e.getBoundingClientRect().height)); assert(Math.max(...hs) < 66, 'dòng phụ chỉ một hàng ' + hs);
  const src = async v => { await p.click('[data-act=filterForm]'); await p.locator('dialog [data-f=src]').selectOption(v); await p.click('dialog .gobar [data-act=save]'); };
  await src('nh'); assert(/Số dư [\d.]+ đ\s*[^\n]*Chuyển tiền −200.000 đ/.test(await main()), await main()); await p.click('.fil [data-k=src]'); await p.locator('main select[data-ch=month]').selectOption('u:all'); assert((await main()).includes('Thứ Ba, 23/12/2025')); await p.click('text=Về xem theo tháng');
  // lịch ẩn sẵn, app nhớ lựa chọn của người dùng
  assert.equal(await p.locator('.cal').count(), 0); await p.click('[aria-label="Hiện lịch"]'); await p.waitForSelector('.cal'); await p.reload(); await tab('book'); await p.waitForSelector('.cal'); await p.click('[aria-label="Ẩn lịch"]'); await p.waitForFunction(() => !document.querySelector('.cal')); await p.reload(); await tab('book'); assert.equal(await p.locator('.cal').count(), 0); await p.click('[aria-label="Hiện lịch"]'); await p.waitForSelector('.cal');
  for (const [W, H] of [[390, 664], [390, 844], [320, 568]]) for (const day of ['2026-12-10', '2026-12-23', '2026-12-28']) {
    await p.setViewportSize({ width: W, height: H }); await tab('book'); await p.locator(`.cal [data-date="${day}"]`).scrollIntoViewIfNeeded(); await p.click(`.cal [data-date="${day}"]`); await w(60);
    const r = await p.evaluate(d => { const q = s => document.querySelector(s).getBoundingClientRect(), g = document.querySelector('#book .day')?.getBoundingClientRect(), e = document.querySelector('#book .empty')?.getBoundingClientRect(); return { bar: q('#tabs').top, head: (g || e).bottom, first: g ? g.bottom : e.top, cell: q(`.cal [data-date="${d}"]`).top }; }, day);
    assert(r.head <= r.bar && r.cell >= 0, JSON.stringify([W, H, day, r])); if (H > 600) assert(r.first + 60 < r.bar, JSON.stringify([W, H, day, r])); if (day === '2026-12-10') await shot(`lich-${W}-${H}`);
    await p.click('text=Xem cả tháng');
  }
  // chọn nhiều: Xong nằm ở thanh dưới
  for (const W of [320, 390]) { await p.setViewportSize({ width: W, height: 664 }); await tab('book'); await p.click('[data-act=selMode]'); await p.click('[data-act=pickAll]'); assert((await p.innerText('.selbar')).includes('Tính báo cáo')); assert.equal(await p.locator('[data-act=selMode]').count(), 1); assert((await p.locator('[data-act=selMode]').boundingBox()).y > 500);
    assert.deepEqual(await p.locator('.selbar button').evaluateAll(l => l.filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height < 43.5).map(e => e.innerText)), []); await over('chọn'); await shot('chon-' + W); await p.click('[data-act=selMode]'); assert.equal(await p.locator('.selbar').count(), 0); }

  // ---- ngân sách, vay nợ, định kỳ: câu hướng dẫn chỉ hiện khi trống
  await tab('more'); await p.click('main [data-act=budgets]'); assert(!(await T().innerText()).includes('Ước tính')); await T().locator('[data-act=budget]').first().click(); assert(/Đã chi [\d.]+ đ trên/.test(await T().innerText())); await shot('ngansach-ct'); await close();
  await p.click('main [data-act=debts]'); t = await T().innerText(); assert(!t.includes('Bấm vào tên') && !t.includes('Mình nợ')); await close(); await p.click('main [data-act=recurring]'); assert((await T().innerText()).includes('app hỏi lại')); await close();

  // ---- 320px: nhãn lệch không dính số tiền, không tràn, nền tối
  await p.setViewportSize({ width: 320, height: 568 }); await seed({ counts: [{ id: 'c2', date: '2026-11-30', items: { tm: 123456789, nh: 98765432, vi: 5e5 } }] });
  assert(!/đối soát/i.test(await p.evaluate(() => document.body.innerText)));
  for (const scheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme: scheme }); for (const k of ['home', 'book', 'report', 'more']) { await tab(k); await over(k); }
    await p.click('main [data-act=counts]'); await over('đếm tiền'); await shot('320-doisoat-' + scheme);
    assert.deepEqual(await T().locator('.rec').evaluateAll(l => l.filter(e => { const a = e.querySelector('.tag').getBoundingClientRect(), z = e.querySelector('.chev').getBoundingClientRect(); return a.right > z.left - 6 && a.top < z.bottom - 1 && z.top < a.bottom - 1; }).map(e => e.innerText)), []); await close(); }
  // chỉ đi xem thì dữ liệu không đổi
  await seed(); assert.equal(await db(), d0);
  for (const k of ['home', 'book', 'report', 'more']) await tab(k); await p.click('main [data-act=counts]'); await close(); assert.equal(await db(), d0);
  // 10.000 khoản, 24 lần đếm
  await seed({ txns: Array.from({ length: 10000 }, (_, i) => ({ id: 'm' + i, t: i, type: 'out', amount: 1000, date: `2026-${String(i % 12 + 1).padStart(2, '0')}-${String(i % 28 + 1).padStart(2, '0')}`, src: 'tm', cat: 'an', note: '', excl: false })), counts: Array.from({ length: 24 }, (_, i) => ({ id: 'q' + i, date: `202${4 + (i / 12 | 0)}-${String(i % 12 + 1).padStart(2, '0')}-15`, items: { tm: 1, nh: 1, vi: 1 } })) });
  const cdp = await c.newCDPSession(p), script = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value; await cdp.send('Performance.enable');
  for (const k of ['home', 'book', 'report', 'more']) { const s = await script(); await p.evaluate(async k => { (await import('./js/core.js')).ACT.tab({ k }); document.body.offsetHeight; }, k); const ms = Math.round((await script() - s) * 1000); console.log('10.000 khoản, mở', k, ms, 'ms'); assert(ms < 1000, k + ' chậm ' + ms); }
  assert.deepEqual(errs.filter(e => !e.includes("'waiting'")), []); assert.deepEqual(ext, []); console.log('e2e-man đạt'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
