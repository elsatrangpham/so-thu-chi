// Ngân sách theo kỳ và khoá app. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-viec-ngansach.cjs
// Face ID chỉ thử bằng máy xác thực ảo của Chromium (CDP), không phải iPhone thật.
const { chromium, devices } = require('playwright'), assert = require('assert'), fs = require('fs');
const D = process.env.OUT || '/tmp/so-thu-chi-e2e/', BASE = process.env.BASE || 'http://localhost:8155/app/'; fs.mkdirSync(D, { recursive: true });
const p2 = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const NOW = new Date(2026, 11, 22, 10), at = n => iso(new Date(2026, 11, 22 + n));
const PIN = '246802', NEW = '975310', errs = [];
(async () => {
  const br = await chromium.launch();
  const open = async (opt = {}) => {
    const c = await br.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, acceptDownloads: true, ...opt }), p = await c.newPage();
    p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    p.on('dialog', d => d.accept());
    await p.clock.install({ time: NOW });
    return { c, p, T: () => p.locator('dialog').last(), shot: n => p.screenshot({ path: D + n + '.png' }), toast: () => p.locator('#toast').innerText() };
  };
  const put = (p, data) => p.evaluate(data => new Promise((ok, no) => { const r = indexedDB.open('so-thu-chi', 1); r.onsuccess = () => { const t = r.result.transaction(Object.keys(data), 'readwrite'); for (const s in data) data[s].forEach(o => t.objectStore(s).put(o)); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = () => no(t.error); }; }), data);
  const get = (p, s) => p.evaluate(s => new Promise(ok => { const r = indexedDB.open('so-thu-chi', 1); r.onsuccess = () => { const q = r.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }), s);
  const over = async p => assert(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog')].every(e => e.scrollWidth <= innerWidth)), 'tràn ngang');
  const X = (id, amount, date, cat, src = 'tm') => ({ id, t: 1, type: 'out', amount, date, cat, src, person: '', note: '', excl: false });

  async function budgets() {
    const { c, p, T, shot, toast } = await open();
    const tapSave=async()=>{const k=T().locator('.kpad.up .done');if(await k.count()){await k.click();await p.waitForFunction(()=>!document.querySelector('.kpad.up'))}await T().locator('[data-act=save]').click()}; // bàn phím tiền đang che nút ở đáy thì bấm Xong trước, như người dùng
    await p.goto(BASE); await p.waitForSelector('text=Thêm nguồn tiền');
    await put(p, { sources: [{ id: 'tm', name: 'Tiền mặt', kind: 'cash', hidden: false, order: 1 }, { id: 'vcb', name: 'Vietcombank', kind: 'bank', hidden: false, order: 2 }], counts: [{ id: 'c', date: '2026-01-01', items: { tm: 9e7, vcb: 9e7 } }],
      budgets: [{ id: '*', amount: 5000000 }, { id: 'out-0', amount: 1000000 }], // kiểu cũ
      txns: [X('a', 300000, at(-20), 'out-0'), X('b', 300000, at(-10), 'out-0'), X('c1', 200000, at(-1), 'out-0'), X('d', 900000, '2026-11-10', 'out-0', 'vcb'), X('e', 400000, at(0), 'out-1', 'vcb'), X('x', 100000, at(-3), 'out-1')] });
    await p.reload(); await p.waitForSelector('.hero');
    const home = await p.innerText('main'); assert(/Ăn uống\s+! Còn 200.000 đ/.test(home), home); assert(/Tổng chi\s+Còn 3.700.000 đ/.test(home), home);
    await p.locator('text=Ngân sách').first().scrollIntoViewIfNeeded(); await shot('ns-tongquan');
    await p.click('nav button[data-k=more]'); await p.click('main [data-act=budgets]');
    let t = await T().innerText(); assert(t.includes('Tháng 12/2026') && t.includes('1.300.000 / 5.000.000 đ') && t.includes('Hôm nay, đã qua 22 trên 31 ngày') && t.includes('370.000 đ/ngày') && t.includes('20.000 đ/ngày') && !t.includes('Ước tính'), t); await shot('ns-ds');
    // sửa tháng này, lặp lại: tháng trước giữ nguyên
    await T().locator('.row', { hasText: 'Ăn uống' }).click(); t = await T().innerText(); assert(t.includes('(80%), còn 200.000 đ') && t.includes('Còn 10 ngày, nên chi tối đa khoảng 20.000 đ mỗi ngày') && t.includes('Ước tính cả kỳ: khoảng 1.127.000 đ, vượt 127.000 đ'), t); assert(await T().locator('[data-f=repeat]').isChecked()); await shot('ns-sua');
    await T().locator('[data-f=amount]').fill('2000000'); await tapSave(); await p.waitForFunction(() => document.querySelectorAll('dialog').length === 1);
    const lim = async () => (await T().locator('.row', { hasText: 'Ăn uống' }).innerText()).match(/\/ ([\d.]+) đ/)?.[1];
    const go = n => T().locator(`[data-act=step][data-n="${n}"]`).click();
    assert.equal(await lim(), '2.000.000'); await go(-1); assert.equal(await lim(), '1.000.000'); t = await T().innerText(); assert(t.includes('900.000 / 1.000.000 đ') && t.includes('Kỳ đã qua') && !t.includes('/ngày')); await shot('ns-ky-truoc');
    await go(1); await go(1); assert.equal(await lim(), '2.000.000');
    // tháng 1 chỉ một kỳ
    await T().locator('.row', { hasText: 'Ăn uống' }).click(); await T().locator('[data-f=amount]').fill('3000000'); await T().locator('[data-f=repeat]').click(); assert.equal(await T().locator('[data-f=amount]').inputValue(), '3.000.000'); assert((await T().innerText()).includes('Chỉ áp dụng cho Tháng 1/2027')); await tapSave(); await p.waitForTimeout(80);
    assert.equal(await lim(), '3.000.000'); await go(1); assert.equal(await T().locator('.row', { hasText: 'Ăn uống' }).count(), 0); await go(-1); await go(-1); assert.equal(await lim(), '2.000.000');
    // trùng thì báo
    await T().locator('.btn[data-act=budget]').click(); await T().locator('[data-f=cat]').selectOption('out-0'); await T().locator('[data-f=amount]').fill('5'); await tapSave(); await p.waitForTimeout(50); assert((await T().locator('.bad-in').innerText()).includes('Đã có ngân sách này'));
    // thêm theo tuần, một nguồn
    await T().locator('[data-f=src]').selectOption('vcb'); await T().locator('[data-f=unit]').selectOption('week'); await T().locator('[data-f=cat]').selectOption('*'); await T().locator('[data-f=amount]').fill('300000'); await shot('ns-them'); await over(p); await tapSave(); await p.waitForTimeout(80);
    t = await T().innerText(); assert(t.includes('21/12/2026 đến 27/12/2026') && t.includes('Vietcombank') && t.includes('400.000 / 300.000 đ') && /! Vượt\s+100.000/.test(t), t);
    // tự chọn
    await T().locator('.btn[data-act=budget]').click(); await T().locator('[data-f=cat]').selectOption('out-1'); await T().locator('[data-f=unit]').selectOption('custom'); await T().locator('[data-f=from]').fill('2026-12-30'); await T().locator('[data-f=to]').fill('2026-12-10'); await T().locator('[data-f=amount]').fill('700000'); await tapSave(); await p.waitForTimeout(50); assert((await T().locator('.bad-in').innerText()).includes('Ngày kết thúc'));
    await T().locator('[data-f=from]').fill('2026-12-15'); await T().locator('[data-f=to]').fill('2027-01-05'); await tapSave(); await p.waitForTimeout(80); t = await T().innerText(); assert(t.includes('15/12/2026 đến 05/01/2027') && t.includes('500.000 / 700.000 đ'), t);
    for (const [u, cat] of [['quarter', 'out-2'], ['year', 'out-3']]) { await T().locator('.btn[data-act=budget]').click(); await T().locator('[data-f=cat]').selectOption(cat); await T().locator('[data-f=unit]').selectOption(u); await T().locator('[data-f=amount]').fill('9000000'); await tapSave(); await p.waitForTimeout(80); }
    await p.setViewportSize({ width: 320, height: 568 }); await over(p); await T().locator('[data-u=week]').click(); await p.waitForTimeout(6500 - 6400); await shot('ns-320'); await over(p); await p.setViewportSize({ width: 390, height: 664 });
    await p.emulateMedia({ colorScheme: 'dark' }); await T().locator('[data-u=month]').click(); await p.clock.runFor(7000); await shot('ns-toi'); await p.emulateMedia({ colorScheme: 'light' });
    // xoá từ kỳ này, hoàn tác, xoá hẳn
    const before = JSON.stringify(await get(p, 'budgets'));
    await T().locator('.row', { hasText: 'Ăn uống' }).click(); await T().locator('[data-act=end]').click(); await p.waitForTimeout(80); assert.equal(await T().locator('.row', { hasText: 'Ăn uống' }).count(), 0); await go(-1); assert.equal(await lim(), '1.000.000');
    await p.click('#toast button'); await p.waitForTimeout(80); assert.equal(JSON.stringify(await get(p, 'budgets')), before); await go(1); assert.equal(await lim(), '2.000.000');
    await T().locator('[data-act=close]').click(); await p.click('nav button[data-k=home]'); assert.equal(await p.locator('main [data-act=budget]').count(), 3); assert(/Tuần này · Vietcombank/.test(await p.innerText('main')));
    await p.locator('main [data-act=budgets]').scrollIntoViewIfNeeded(); await shot('ns-tongquan2'); await p.setViewportSize({ width: 320, height: 568 }); await over(p); await p.setViewportSize({ width: 390, height: 664 });
    // sao lưu, khôi phục bản mới và bản cũ
    const pick = async f => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('main [data-act=restore]')]); await fc.setFiles(f); await p.click('[data-act=swap]'); };
    await p.click('nav button[data-k=more]'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('main [data-act=backup]')]); await dl.saveAs(D + 'ns-bk.json'); const bk = JSON.parse(fs.readFileSync(D + 'ns-bk.json'));
    fs.writeFileSync(D + 'ns-cu.json', JSON.stringify({ ...bk, budgets: [{ id: '*', amount: 777000 }] })); await pick(D + 'ns-cu.json'); await p.waitForSelector('text=Đã khôi phục'); assert.deepEqual(await get(p, 'budgets'), [{ id: '*', amount: 777000 }]);
    await p.clock.runFor(11000); await pick(D + 'ns-bk.json'); await p.waitForSelector('text=Đã khôi phục'); assert.deepEqual(await get(p, 'budgets'), bk.budgets.sort((a, b) => a.id < b.id ? -1 : 1));
    // 10.000 khoản, 10 ngân sách
    await put(p, { txns: Array.from({ length: 10000 }, (_, i) => X('z' + i, 1000, at(-(i % 700)), 'out-' + i % 9)) }); await p.reload(); await p.waitForSelector('nav button');
    const ms = await p.evaluate(async () => { const m = await import('./js/budget.js'), t = performance.now(); for (let i = 0; i < 10; i++) m.budgetRows(); return performance.now() - t; }); console.log('ngân sách, 10.000 khoản, 10 lần vẽ (đồng hồ giả):', ms);
    await c.close();
  }

  const type = async (p, pin) => { for (const k of pin) await p.locator('dialog').last().locator(`[data-key="${k}"]`).click(); };
  const isLocked = p => p.locator('#lock').count();
  const free = p => p.waitForFunction(() => !document.querySelector('#lock'));
  const away = async (p, ms) => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#page')).visibility), await p.evaluate(() => localStorage.length) ? 'hidden' : 'visible');
    await p.clock.runFor(ms); await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); };
  const setup = async (p, T) => { await p.click('nav button[data-k=more]'); await p.click('main [data-act=lock]'); await T().locator('[data-act=pinNew]').click(); await type(p, PIN); await T().locator('text=Nhập lại PIN mới').waitFor(); await type(p, PIN); await T().locator('[data-act=pinOff]').waitFor(); };
  const seed = p => put(p, { sources: [{ id: 'tm', name: 'Tiền mặt', kind: 'cash', hidden: false, order: 1 }], counts: [{ id: 'c', date: '2026-01-01', items: { tm: 9e7 } }], txns: [X('a', 300000, at(-2), 'out-0')] });

  async function pinOnly() {
    const { c, p, T, shot, toast } = await open(); await p.goto(BASE); await p.waitForSelector('text=Thêm nguồn tiền'); await seed(p); await p.reload(); await p.waitForSelector('.hero');
    await away(p, 3.6e6); assert.equal(await isLocked(p), 0); // chưa đặt PIN thì không khoá
    await p.click('nav button[data-k=more]'); await p.click('main [data-act=lock]'); await shot('khoa-chua-dat'); await T().locator('[data-act=pinNew]').click(); await type(p, PIN); await T().locator('text=Nhập lại PIN mới').waitFor(); await type(p, '111111'); await T().locator('text=Hai lần nhập chưa giống nhau').waitFor(); await p.clock.runFor(1200); await shot('khoa-dat');
    await type(p, PIN); await T().locator('text=Nhập lại PIN mới').waitFor(); await type(p, PIN); await T().locator('[data-act=pinOff]').waitFor(); await over(p); await p.clock.runFor(7000); await shot('khoa-caidat');
    const raw = await p.evaluate(() => localStorage.getItem('so-thu-chi-lock')); assert(!raw.includes(PIN)); await T().locator('[data-act=close]').click(); assert((await p.innerText('main')).includes('Đang bật PIN'));
    // rời app: ngắn thì không khoá, dài thì khoá, kể cả khi đang mở form, và giữ nguyên thứ đang gõ
    await away(p, 30000); assert.equal(await isLocked(p), 0); assert.equal(await p.evaluate(() => document.documentElement.className), '');
    await p.click('.add'); await T().locator('[data-f=amount]').fill('123456'); await away(p, 61000); assert.equal(await isLocked(p), 1); await shot('khoa-man');
    const vis = await p.evaluate(() => { const l = document.querySelector('#lock'); return { others: [...new Set([...document.querySelectorAll('body *')].filter(e => !l.contains(e) && getComputedStyle(e).visibility !== 'hidden').map(e => e.outerHTML.slice(0, 90)))], top: [[5, 5], [195, 300], [380, 650]].every(([x, y]) => l.contains(document.elementFromPoint(x, y))) }; }); assert.deepEqual(vis, { others: [], top: true });
    for (let i = 0; i < 30; i++) { await p.keyboard.press(i % 7 ? 'Tab' : 'Shift+Tab'); assert(await p.evaluate(() => { const a = document.activeElement; return a === document.body || document.querySelector('#lock').contains(a); })); }
    for (let i = 0; i < 4; i++) await p.keyboard.press('Escape'); await p.waitForTimeout(50); assert(await p.evaluate(() => document.querySelector('#lock').open));
    // màn khác mở ra khi đang khoá thì vẫn nằm dưới
    await p.evaluate(async () => { const m = await import('./js/core.js'); m.sheet({ title: 'chen ngang', view: () => 'x' }); }); assert(await p.evaluate(() => document.querySelector('#lock').contains(document.elementFromPoint(195, 300)))); await p.locator('#lock [data-key="1"]').click(); await p.locator('#lock [data-key=del]').click();
    await p.evaluate(async () => { const m = await import('./js/core.js'); m.sheets.at(-1).close(); });
    await p.locator('#lock h2').focus(); await p.keyboard.type(PIN); await free(p); assert.equal(await T().locator('[data-f=amount]').inputValue(), '123.456'); assert.equal(await p.evaluate(() => document.documentElement.className), ''); await T().locator('[data-act=close]').click(); await p.click('.ask [data-ask=yes]');
    // mở lại app: không lộ gì trước khi mở khoá
    await p.addInitScript(() => { window.seen = []; new MutationObserver(() => { const m = document.querySelector('#page'); if (m && m.innerText.trim()) window.seen.push(m.innerText); }).observe(document, { childList: true, subtree: true }); });
    await p.reload(); await p.waitForSelector('#lock .keys'); await p.waitForTimeout(300); assert.deepEqual(await p.evaluate(() => window.seen), []); assert.equal(await p.evaluate(() => document.querySelector('#page').textContent), '');
    assert(await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => !!r)), 'cập nhật app vẫn chạy khi khoá');
    // sai: chờ lâu dần, tải lại vẫn chờ
    for (let i = 0; i < 5; i++) { await type(p, '000000'); await p.waitForFunction(n => JSON.parse(localStorage.getItem('so-thu-chi-lock')).fails === n, i + 1); await p.waitForTimeout(250); if (i === 0) assert((await p.innerText('#lock')).includes('Còn 4 lần')); }
    await p.locator('#lock >> text=Thử lại sau').waitFor(); await shot('khoa-cho'); assert(await p.locator('#lock [data-key="1"]').isDisabled()); await p.reload(); await p.locator('#lock >> text=Thử lại sau').waitFor(); assert(await p.locator('#lock [data-key="1"]').isDisabled());
    await p.keyboard.type(PIN); await p.waitForTimeout(200); assert.equal(await isLocked(p), 1);
    await p.clock.runFor(31000); await type(p, '000000'); await p.locator('#lock >> text=/Thử lại sau (1 phút|5\\d giây)/').waitFor(); await p.clock.runFor(61000); await type(p, PIN); await free(p); await p.waitForSelector('.hero');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('so-thu-chi-lock')).fails), 0);
    // sao lưu không có khoá, khôi phục không đổi khoá
    const lk = await p.evaluate(() => localStorage.getItem('so-thu-chi-lock')); await p.click('nav button[data-k=more]'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('main [data-act=backup]')]); await dl.saveAs(D + 'khoa-bk.json'); const txt = fs.readFileSync(D + 'khoa-bk.json', 'utf8'); assert(!/salt|hash|lock/.test(txt));
    let fc; [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('main [data-act=restore]')]); await fc.setFiles(D + 'khoa-bk.json'); await p.click('[data-act=swap]'); await p.waitForSelector('text=Đã khôi phục'); assert.equal(await p.evaluate(() => localStorage.getItem('so-thu-chi-lock')), lk); await p.reload(); await p.waitForSelector('#lock .keys'); await type(p, PIN); await free(p);
    // chọn file rồi bị khoá: chỉ xử lý file sau khi mở khoá
    await p.click('nav button[data-k=more]'); [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('main [data-act=restore]')]); await away(p, 61000); await p.evaluate(() => document.querySelector('#toast')?.remove()); await fc.setFiles(D + 'khoa-bk.json'); await p.waitForTimeout(200); assert.equal(await p.locator('[data-act=swap]').count(), 0); await type(p, PIN); await free(p); await p.click('[data-act=swap]'); await p.waitForSelector('text=Đã khôi phục');
    // đổi PIN
    await p.click('main [data-act=lock]'); await T().locator('[data-act=pinChange]').click(); await type(p, '000000'); await T().locator('text=PIN chưa đúng').waitFor(); await type(p, PIN); await T().locator('text=Nhập PIN mới').waitFor(); await type(p, NEW); await T().locator('text=Nhập lại PIN mới').waitFor(); await type(p, NEW); await T().locator('[data-act=pinOff]').waitFor();
    await T().locator('[data-f=grace]').selectOption('0'); await T().locator('[data-act=close]').click(); await away(p, 1000); assert.equal(await isLocked(p), 1); await type(p, PIN); await p.locator('#lock >> text=PIN chưa đúng').waitFor(); await type(p, NEW); await free(p);
    // quên PIN: phải gõ xác nhận
    await put(p, { meta: [{ id: 'backup', value: '2026-12-22' }] });    await p.reload(); await p.waitForSelector('#lock .keys'); await p.click('text=Quên PIN?'); await over(p); await p.screenshot({ path: D + 'khoa-quen.png' }); assert((await p.innerText('#lock')).includes('Lần sao lưu gần nhất: 22/12/2026')); assert(await p.locator('[data-wipe]').isDisabled()); await p.fill('[data-word]', 'xoa'); assert(await p.locator('[data-wipe]').isDisabled()); await p.click('[data-back]'); await p.waitForSelector('#lock .keys'); assert.equal((await get(p, 'txns')).length, 1);
    for (const [w, h] of [[320, 568], [390, 664]]) for (const s of ['dark', 'light']) { await p.setViewportSize({ width: w, height: h }); await p.emulateMedia({ colorScheme: s }); await over(p); if (w === 320) { await shot('khoa-320-' + s); assert(await p.evaluate(() => { const l = document.querySelector('#lock'); return l.scrollHeight <= l.clientHeight; }), 'màn khoá phải vừa 320x568'); } }
    await p.click('text=Quên PIN?'); await p.fill('[data-word]', 'Xoá hết'); await p.click('[data-wipe]'); await p.waitForSelector('text=Thêm nguồn tiền'); assert.equal(await isLocked(p), 0); assert.equal((await get(p, 'txns')).length, 0); assert.equal(await p.evaluate(() => localStorage.length), 0);
    [fc] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await p.click('nav button[data-k=more]'); await p.click('main [data-act=restore]'); })()]); await fc.setFiles(D + 'khoa-bk.json'); await p.click('[data-act=swap]'); await p.waitForSelector('text=Đã khôi phục'); assert.equal((await get(p, 'txns')).length, 1); assert.equal(await isLocked(p), 0);
    // tắt khoá
    await setup(p, T); await T().locator('[data-act=pinOff]').click(); await type(p, PIN); await T().locator('[data-act=pinNew]').waitFor(); await p.reload(); await p.waitForSelector('nav button'); assert.equal(await isLocked(p), 0);
    // bản ghi khoá hỏng thì không khoá ngoài
    await p.evaluate(() => localStorage.setItem('so-thu-chi-lock', '{"v":1,"salt":5}')); await p.reload(); await p.waitForSelector('nav button'); assert.equal(await isLocked(p), 0);
    await c.close();
  }

  async function faceId() {
    const { c, p, T, shot } = await open(), cdp = await c.newCDPSession(p); await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    const face = ok => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: ok }), auto = on => cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: on });
    await p.goto(BASE); await p.waitForSelector('text=Thêm nguồn tiền'); await seed(p); await p.reload(); await p.waitForSelector('.hero'); await setup(p, T);
    await T().locator('[data-act=faceOn]').click(); await T().locator('[data-act=faceOff]').waitFor(); await over(p); await shot('khoa-face-caidat');
    await p.reload(); await free(p); await p.waitForSelector('.hero'); // tự hỏi và mở được
    await face(false); await p.reload(); await p.waitForSelector('#lock .keys'); await p.waitForTimeout(300); assert.equal(await isLocked(p), 1); await p.click('#lock [data-key=face]'); await p.locator('#lock >> text=Chưa nhận được Face ID').waitFor(); await shot('khoa-face'); await type(p, PIN); await free(p); // Face ID hỏng, PIN vẫn mở
    await auto(false); await p.reload(); await p.waitForSelector('#lock .keys'); await type(p, PIN); await free(p); // đang chờ Face ID vẫn nhập được PIN
    await auto(true); await face(true); await p.evaluate(() => { const k = 'so-thu-chi-lock', v = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...v, fails: 9, until: Date.now() + 9e5 })); });
    await p.reload(); await free(p); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('so-thu-chi-lock')).fails), 0); // Face ID mở được cả khi đang phải chờ
    // quên PIN: vào bằng Face ID rồi đổi
    await p.click('nav button[data-k=more]'); await p.click('main [data-act=lock]'); await T().locator('[data-act=pinChange]').click(); await T().locator('[data-key=face]').click(); await T().locator('text=Nhập PIN mới').waitFor(); await type(p, NEW); await T().locator('text=Nhập lại PIN mới').waitFor(); await type(p, NEW); await T().locator('[data-act=faceOff]').waitFor();
    // passkey bị xoá khỏi máy: PIN vẫn mở
    await cdp.send('WebAuthn.clearCredentials', { authenticatorId }); await p.reload(); await p.waitForSelector('#lock .keys'); await p.waitForTimeout(200); assert.equal(await isLocked(p), 1); await type(p, NEW); await free(p);
    await p.click('nav button[data-k=more]'); await p.click('main [data-act=lock]'); await T().locator('[data-act=faceOff]').click(); await T().locator('[data-act=faceOn]').waitFor(); await p.reload(); await p.waitForSelector('#lock .keys'); assert.equal(await p.locator('#lock [data-key=face]').count(), 0);
    await c.close();
  }
  const only = process.env.ONLY, all = { budgets, pinOnly, faceId };
  await Promise.all(Object.entries(all).filter(([k]) => !only || only === k).map(([k, f]) => f().then(() => console.log('đạt', k), e => { console.error('HỎNG', k, e); process.exitCode = 1; })));
  console.log('lỗi trang', errs); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
