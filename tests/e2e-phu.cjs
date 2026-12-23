// Khôi phục và hoàn tác, đếm tiền, nguồn, định kỳ, nhập CSV. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-phu.cjs
const { chromium, devices } = require('playwright'), assert = require('assert'), fs = require('fs');
const D = process.env.OUT || '/tmp/so-thu-chi-phu/', BASE = process.env.BASE || 'http://localhost:8213/app/'; fs.mkdirSync(D, { recursive: true });
const NOW = '2026-12-23', errs = [], ext = [];
const X = (id, type, amount, date, o = {}) => ({ id, t: +id.slice(1), type, amount, date, src: 'tm', note: '', excl: false, ...o });
const DATA = { // đủ mọi kho, kể cả các trường ít gặp
  txns: [X('t1', 'in', 2e7, '2026-11-05', { src: 'nh', cat: 'luong' }), X('t2', 'out', 1e5, '2026-11-20', { cat: 'an', person: 'Lan', excl: true }), X('t3', 'lend', 5e5, '2026-12-01', { person: 'An' }), X('t4', 'collect', 2e5, '2026-12-10', { person: 'An', loan: 't3' }), X('t5', 'xfer', 3e5, '2026-12-11', { src: 'nh', dst: 'g' }), X('t6', 'out', 5e4, '2026-12-22', { cat: 'an', counted: [{ date: '2026-12-22', src: 'tm', by: 0 }] })],
  sources: [{ id: 'tm', name: 'Tiền mặt', kind: 'cash', order: 0, hidden: false }, { id: 'nh', name: 'Vietcombank', kind: 'bank', order: 1, hidden: false, noTotal: true, icon: 'card' }, { id: 'vi', name: 'Momo', kind: 'ewallet', order: 2, hidden: false }, { id: 'g', name: 'Du lịch', kind: 'goal', order: 3, hidden: false, icon: '', goal: { target: 1e7, end: '2027-06-01', base: { date: '2026-12-01', amount: 0 } } }],
  cats: [{ id: 'an', name: 'Ăn uống', kind: 'out', icon: 'food' }, { id: 'luong', name: 'Lương', kind: 'in' }], counts: [{ id: 'c1', date: '2026-10-31', items: { tm: 1e6, nh: 1e7 } }, { id: 'c2', date: '2026-12-01', items: { g: 0 } }, { id: 'c3', date: '2026-12-22', items: { tm: 5e5, vi: 7e4 }, kept: { tm: 5e4 } }],
  budgets: [{ id: 'b1', cat: 'an', src: '', unit: 'month', steps: [{ from: '2026-12-01', amount: 2e6, repeat: true }] }], recurring: [{ id: 'r1', type: 'out', amount: 4e6, src: 'nh', cat: 'an', start: '2026-12-20', every: 2, unit: 'week', done: 0, times: 9, note: 'nhà', person: 'Chủ' }],
  meta: [{ id: 'countDay', value: 31 }, { id: 'calHidden', value: false }, { id: 'backup', value: '2026-12-20' }, { id: 'imports', value: [{ id: 'z', name: 'x.csv', date: '2026-01-01', n: 0 }] }] };
const OTHER = { txns: [X('t1', 'out', 777, '2026-09-01', { src: 'k', cat: 'q' })], sources: [{ id: 'k', name: 'Ví cũ', kind: 'cash', order: 0, hidden: false }], cats: [{ id: 'q', name: 'Khác', kind: 'out' }], counts: [], budgets: [], recurring: [], meta: [{ id: 'countDay', value: 5 }] };
const file = (n, d) => { fs.writeFileSync(D + n, JSON.stringify({ app: 'so-thu-chi', version: 1, at: '2026-09-02T03:00:00.000Z', ...d })); return D + n; }, CU = file('cu.json', OTHER), BA = file('ba.json', { ...OTHER, sources: [{ ...OTHER.sources[0], name: 'Ví thứ ba' }] });

(async () => {
  const b = await chromium.launch(), t0 = Date.now();
  const open = async (data = DATA) => {
    const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, reducedMotion: 'reduce', acceptDownloads: true }), p = await c.newPage(); p.setDefaultTimeout(4000);
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('dialog', d => { errs.push('hộp hệ thống: ' + d.message()); d.accept(); });
    c.on('request', r => { if (!r.url().startsWith(new URL(BASE).origin) && !/^(data|blob):/.test(r.url())) ext.push(r.url()); });
    await p.clock.setFixedTime(new Date(NOW + 'T10:00:00')); await p.goto(BASE); await p.waitForSelector('nav button');
    const seed = d => p.evaluate(async d => { const { replaceAll } = await import('./js/db.js'), { refresh } = await import('./js/core.js'); await replaceAll(d); refresh(); }, d); if (data) await seed(data);
    const T = () => p.locator('dialog').last(), w = (n = 120) => p.waitForTimeout(n), A = n => T().locator(`[data-act=${n}]`), F = k => T().locator(`[data-f="${k}"]`), n = () => p.locator('dialog').count();
    // đọc thẳng từ đĩa, không qua bộ nhớ của app
    const db = () => p.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('so-thu-chi', 1); r.onerror = () => no(r.error); r.onsuccess = () => { const N = [...r.result.objectStoreNames], t = r.result.transaction(N), q = N.map(s => [s, t.objectStore(s).getAll()]); t.oncomplete = () => { r.result.close(); ok(Object.fromEntries(q.map(([s, x]) => [s, x.result]))); }; }; }));
    const mem = () => p.evaluate(async () => { const { all, STORES } = await import('./js/db.js'); return Object.fromEntries(STORES.map(s => [s, all(s).sort((a, b) => a.id < b.id ? -1 : 1)])); });
    const olds = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('so-thu-chi-cu', 1); r.onupgradeneeded = () => r.result.createObjectStore('old', { keyPath: 'id' }); r.onsuccess = () => { const q = r.result.transaction('old').objectStore('old').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));
    const tab = k => p.click(`nav [data-k=${k}]`), pick = async f => { await tab('more'); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('main [data-act=restore]')]); await fc.setFiles(f); await A('swap').waitFor(); }, act = (n, d = {}) => p.evaluate(async ([n, d]) => { (await import('./js/core.js')).ACT[n](d); }, [n, d]);
    const same = async (want, why) => { for (const [k, v] of Object.entries(await db())) assert.deepEqual(v, want[k], `${why}: kho ${k}`); assert.deepEqual(await mem(), await db(), why + ': bộ nhớ khác đĩa'); };
    const yes = async () => { await p.click('.ask [data-ask=yes]'); await w(); }, toast = () => p.innerText('#toast'), tap = async s => { await p.click(s); await w(); }, shot = k => p.screenshot({ path: D + k + '.png' }), save = async () => { await w(60); const k = T().locator('.kpad.up .done'); if (await k.count()) { await k.click(); await w(250); } await A('save').click(); await w(); };
    return { c, p, T, A, F, w, n, db, olds, tab, pick, act, same, yes, toast, tap, shot, save };
  };
  const bare = d => ({ ...d, meta: d.meta.filter(m => m.id !== 'restored') });

  async function restore() {
    const { c, p, T, A, w, n, db, olds, tab, pick, act, same, yes, toast, tap, shot } = await open(), d0 = await db();
    // bảng so, không đổi gì khi mới xem
    await pick(CU); let t = await T().innerText(); assert(/Lưu lúc\s+Hôm nay\s+02\/09/.test(t) && /Số khoản\s+6\s+1\n/.test(t) && /Khoản mới nhất\s+Hôm qua\s+01\/09/.test(t) && /Nguồn tiền\s+4\s+1/.test(t), t); assert(t.includes('cũ hơn 112 ngày') && t.includes('5 khoản đang có trên máy không nằm'), t); await shot('khoiphuc'); await same(d0, 'mới xem');
    const [dl] = await Promise.all([p.waitForEvent('download'), A('first').click()]); await w(); await dl.saveAs(D + 'truoc.json'); assert((await T().innerText()).includes('Đã sao lưu dữ liệu đang có')); assert.equal(await A('first').count(), 0); const d1 = await db(); assert.deepEqual(d1.txns, d0.txns); assert.deepEqual(JSON.parse(fs.readFileSync(D + 'truoc.json')).txns, d0.txns);
    // thay, rồi hoàn tác ngay ở thông báo: đúng từng kho
    await A('swap').click(); await w(200); assert.equal(await n(), 0); const m = await db(); assert.deepEqual(m.txns, OTHER.txns); assert.deepEqual(bare(m).meta, OTHER.meta); assert.equal(await olds(), 1); await tap('#toast button'); await same(d1, 'hoàn tác ngay'); assert.equal(await olds(), 0); assert.equal(await p.locator('main [data-act=undoRestore]').count(), 0);
    // đóng app, mở lại, đã ghi thêm: hỏi rồi mới trả lại
    await pick(CU); await A('swap').click(); await w(200); await p.reload(); await tab('more'); await p.click('main [data-act=undoRestore]'); t = await p.innerText('.ask'); assert(t.includes('Trả lại 6 khoản') && !t.includes('sẽ mất')); await p.click('.ask [data-ask=no]');
    await p.evaluate(async () => { const { save } = await import('./js/core.js'); await save([['txns', 'put', { id: 'moi', t: 9, type: 'out', amount: 1, date: '2026-12-23', src: 'k', cat: 'q', note: '', excl: false }]]); });
    await p.click('main [data-act=undoRestore]'); assert((await p.innerText('.ask')).includes('sau khi khôi phục sẽ mất')); await yes(); await same(d1, 'hoàn tác sau khi mở lại');
    // khôi phục hai lần liền thì lùi được từng lần, về tận bộ gốc
    await pick(CU); await A('swap').click(); await w(200); const d2 = await db(); await pick(BA); await A('swap').click(); await w(200); assert.equal((await db()).sources[0].name, 'Ví thứ ba'); assert.equal(await olds(), 2); await tap('main [data-act=undoRestore]'); await yes(); await same(d2, 'lùi lần một'); await tap('main [data-act=undoRestore]'); await yes(); await same(d1, 'lùi lần hai');
    // form đang mở của bộ trước bị đóng theo, để không lưu lẫn vào bộ khác
    await pick(CU); await A('swap').click(); await w(200); await act('tx', { id: 't1' }); assert.equal(await n(), 1); await p.evaluate(() => document.body.append(document.querySelector('dialog #toast') || document.querySelector('#toast'))); await p.evaluate(() => document.querySelector('#toast button').click()); await w(200); assert.equal(await n(), 0); await same(d1, 'hoàn tác khi đang mở form');
    // quá hạn: mất nút, bản chép được dọn, dữ liệu đang dùng không đổi
    await pick(CU); await A('swap').click(); await w(200); const d3 = await db(); await p.clock.setFixedTime(new Date('2026-12-30T23:00:00')); await p.reload(); await tab('more'); assert.equal(await p.locator('main [data-act=undoRestore]').count(), 1); await p.clock.setFixedTime(new Date('2026-12-31T01:00:00')); await p.reload(); await tab('more'); assert.equal(await p.locator('main [data-act=undoRestore]').count(), 0); await w(5200); assert.equal(await olds(), 0); await same(d3, 'quá hạn');
    // xoá hết dữ liệu app thì bản chép cũng không còn
    await pick(BA); await A('swap').click(); await w(200); assert.equal(await olds(), 1); await p.evaluate(async () => (await import('./js/backup.js')).wipeOld()); assert.equal(await olds(), 0); await tap('main [data-act=undoRestore]'); assert((await toast()).includes('không còn trên máy')); await c.close();
  }

  async function broken() {
    const { c, p, A, T, w, db, olds, tab, pick, same, yes, toast } = await open(), d0 = await db();
    // hết chỗ khi chép bộ cũ, rồi hết chỗ khi ghi bộ mới giữa chừng
    const full = (store, on) => p.evaluate(([store, on]) => { const P = IDBObjectStore.prototype; P.put0 ||= P.put; P.put = function (v) { if (on && this.name === store && !window.OFF) throw new DOMException('đầy', 'QuotaExceededError'); return this.put0(v); }; }, [store, on]);
    for (const s of ['old', 'sources']) { await full(s, true); await pick(CU); await A('swap').click(); await w(200); const t = await p.innerText('.ask'); assert(t.includes('máy hết chỗ trống') && t.includes('vẫn nguyên') && t.includes('sao lưu trước'), t); await p.click('.ask [data-ask=no]'); await full(s, false); await same(d0, 'hết chỗ ở ' + s); assert.equal(await olds(), 0); await A('close').click(); }
    await full('old', true); await pick(CU); await A('swap').click(); await w(200); await yes(); await w(100); assert.deepEqual((await db()).txns, OTHER.txns); assert.equal(await p.locator('#toast button').count(), 0); assert.equal(await p.locator('main [data-act=undoRestore]').count(), 0); await full('old', false);
    // hoàn tác mà ghi không được thì vẫn giữ bộ đang có và còn hoàn tác lại được
    await pick(D + 'day.json'); await A('swap').click(); await w(200); const d1 = await db(); await full('txns', true); await p.click('main [data-act=undoRestore]'); await yes(); assert((await toast()).includes('Chưa hoàn tác được')); await full('txns', false); await same(d1, 'hoàn tác lỗi'); await p.click('main [data-act=undoRestore]'); await yes(); assert.deepEqual((await db()).txns, OTHER.txns);
    // đóng app ở nhiều thời điểm: luôn là trọn bộ cũ hoặc trọn bộ mới
    const seen = {}; await p.evaluate(async d => (await import('./js/db.js')).replaceAll(d), DATA); await p.reload();
    for (const ms of [0, 2, 5, 9, 14, 20, 30, 45, 70]) {
      await pick(CU); await p.evaluate(ms => { document.querySelector('[data-act=swap]').click(); return new Promise(ok => setTimeout(ok, ms)); }, ms); await p.reload(); await p.waitForSelector('nav button'); await w(60);
      const d = await db(), neu = d.txns.length === 1; seen[neu ? 'mới' : 'cũ'] = (seen[neu ? 'mới' : 'cũ'] || 0) + 1; await tab('more');
      if (neu) { for (const k in OTHER) assert.deepEqual(bare(d)[k], OTHER[k], 'trộn ở ' + k); await p.click('main [data-act=undoRestore]'); await yes(); }
      await same(d0, `đóng sau ${ms} ms`);
    }
    console.log('đóng app giữa chừng:', JSON.stringify(seen)); await c.close();
    // máy mới, chưa có gì: nút chính là Khôi phục, không nhắc hoàn tác
    const q = await open(null); await q.pick(CU); assert.equal(await q.A('first').count(), 0); assert.equal(await q.A('swap').innerText(), 'Khôi phục'); await q.A('swap').click(); await q.w(200); assert.equal(await q.p.locator('main [data-act=undoRestore]').count(), 0); assert.equal((await q.db()).txns.length, 1); await q.c.close();
  }

  async function forms() {
    const { c, p, T, A, F, w, n, db, tab, act, yes, toast, tap, shot, save } = await open(), title = () => T().locator('.bar h2').innerText(), bal = id => p.evaluate(async id => { const L = await import('./js/logic.js'), { all } = await import('./js/db.js'); return L.balance(all('txns'), all('counts'), id, '2026-12-23')?.amount; }, id);
    // Thêm: nhãn tới hạn và chấm báo
    await tab('more'); assert(/Định kỳ\s+1 tới hạn/.test(await p.innerText('main'))); assert.equal(await p.locator('nav [data-k=more] u').count(), 1);
    // đếm một nguồn: nguồn khác giữ nguyên, lệch thì mở thẳng, xử lý nối tiếp
    await act('srcView', { id: 'vi' }); await A('count').click(); assert.equal(await T().locator('[data-money]').count(), 1); assert.equal(await F('v:vi').getAttribute('placeholder'), 'Chưa đếm'); assert(!(await T().innerText()).includes('Theo sổ')); await save(); assert((await T().locator('.bad-in').innerText()).includes('Nhập số đã đếm'));
    await F('date').fill('2026-12-22'); assert.equal(await F('v:vi').inputValue(), '70.000'); await F('v:vi').fill('60000'); await save(); assert.equal(await title(), 'Momo'); let x = await db(); assert.deepEqual(x.counts.find(c => c.id === 'c3').items, { tm: 5e5, vi: 6e4 });
    await A('close').click(); await act('count', { date: '2026-12-23' }); await F('v:tm').fill('100000'); await F('v:vi').fill('50000'); await w(); assert.equal(await A('save').innerText(), 'Lưu 2 trên 3 nguồn'); await save(); assert.equal(await title(), 'Đếm tiền'); await A('recon').first().click(); assert.equal(await title(), 'Lệch hôm nay'); assert.equal(await A('next').count(), 0);
    await A('adjust').click(); await w(); assert.equal(await title(), 'Lần đếm hôm nay'); await shot('lech'); await A('next').click(); await w(); assert((await T().innerText()).includes('Momo')); await A('keep').click(); await w(); assert(/Đã xử lý hết chỗ lệch|Xem tiếp/.test(await T().innerText())); await A('close').click(); await A('close').click();
    // nguồn mới: mốc đếm đúng ngày theo câu trả lời, và số dư sau khi đã có khoản hôm nay
    const mk = async (name, v, d) => { await act('source'); await F('name').fill(name); await F('amount').fill('1000000'); await T().locator(`[data-k=when][data-v=${v}]`).click(); if (d) await F('date').fill(d); await save(); assert.equal(await n(), 0); const y = await db(), s = y.sources.find(s => s.name === name); return [s.id, y.counts.filter(c => s.id in c.items).map(c => c.date).join()]; };
    const [a, da] = await mk('A gồm rồi', 'yes'), [b2, db2] = await mk('B chưa', 'no'), [, dc] = await mk('C ngày khác', 'other', '2026-12-05'); assert.deepEqual([da, db2, dc], ['2026-12-23', '2026-12-22', '2026-12-05']); assert.equal((await db()).counts.length, new Set((await db()).counts.map(c => c.date)).size, 'mỗi ngày một mốc');
    await p.evaluate(async l => { const { save } = await import('./js/core.js'); await save(l.map((src, i) => ['txns', 'put', { id: 'n' + i, t: i, type: 'out', amount: 2e5, date: '2026-12-23', src, cat: 'an', note: '', excl: false }])); }, [a, b2]); assert.deepEqual([await bal(a), await bal(b2)], [1e6, 8e5]);
    // đang dùng thì nói trước, không có nút xoá; chưa dùng thì xoá và hoàn tác đúng như cũ
    await act('source', { id: 'nh' }); assert((await T().innerText()).includes('Có 2 khoản, 1 khoản định kỳ dùng nguồn này')); assert.equal(await A('del').count(), 0); await A('close').click();
    const c0 = await db(), cid = c0.sources.find(s => s.name === 'C ngày khác').id; await act('source', { id: cid }); await A('del').click(); assert((await p.innerText('.ask')).includes('1 lần đếm')); await yes(); assert(!(await db()).sources.some(s => s.id === cid)); await tap('#toast button'); assert.deepEqual(await db(), c0);
    // định kỳ: hai tuần một lần, số kỳ, sửa lại vẫn đúng; đổi Tháng rồi Lưu
    await act('rule'); assert.equal(await T().locator('[data-k=rep][data-v=month]').getAttribute('aria-pressed'), 'true'); await F('amount').fill('300000'); await F('src').selectOption('vi'); await T().locator('[data-k=cat]').first().click(); await F('next').fill('2027-01-08'); await T().locator('[data-k=rep][data-v=other]').click(); await F('every').fill('2'); await F('unit').selectOption('week');
    assert.equal(await T().locator('[data-ahead]').innerText(), 'Các kỳ tới: 08/01, 22/01, 05/02 và tiếp tục.'); await T().locator('#ruleEnd summary').click(); await T().locator('[data-v=times]').click(); await save(); assert((await T().locator('.bad-in').innerText()).includes('Số kỳ')); await F('left').fill('5'); assert((await T().locator('[data-ahead]').innerText()).includes('tới 05/03/2027')); await shot('dinhky'); await save();
    let r = (await db()).recurring.find(r => r.src === 'vi'); assert.deepEqual([r.every, r.unit, r.start, r.times, r.done], [2, 'week', '2027-01-08', 5, 0]); assert(!('rep' in r)); await act('rule', { id: r.id }); assert.equal(await F('every').inputValue(), '2'); assert.equal(await T().locator('#ruleEnd[open]').count(), 1); await T().locator('[data-k=rep][data-v=month]').click(); await save(); r = (await db()).recurring.find(r => r.src === 'vi'); assert.deepEqual([r.every, r.unit], [1, 'month']);
    for (const type of ['xfer', 'debt']) { await act('rule'); await T().locator(`[data-k=type][data-v=${type}]`).click(); if (type === 'debt') await T().locator('[data-k=type][data-v=collect]').click(); assert.equal(await F('next').count(), 1); await A('close').click(); if (await p.locator('.ask').count()) await yes(); }
    // khổ hẹp, nền tối: không tràn, nút đủ lớn
    await p.setViewportSize({ width: 320, height: 568 }); await p.emulateMedia({ colorScheme: 'dark' });
    for (const [k, d] of [['recurring'], ['rule', { id: 'r1' }], ['count'], ['source'], ['depNew'], ['goalNew'], ['settings'], ['srcView', { id: 'tm' }]]) { await act(k, d); await w(60); const o = await p.evaluate(() => { const e = [...document.querySelectorAll('dialog')].at(-1); return [e.scrollWidth - innerWidth, [...e.querySelectorAll('.btn,.link,.seg button,.chips button,.row')].filter(b => b.offsetHeight && (b.offsetHeight < 43.5 || b.scrollWidth > b.clientWidth + 1)).map(b => b.innerText)]; }); assert.deepEqual(o, [0, []], k + JSON.stringify(o)); await shot('320-' + k); await p.evaluate(async () => (await import('./js/core.js')).sheets.slice().forEach(s => s.close())); }
    // nhập CSV: từ bước 2 thì hỏi trước khi đóng
    fs.writeFileSync(D + 'n.csv', 'Ngày,Nhóm,Số tiền,Ví,Ghi chú\n15/12/2026,Ăn uống,-1000,Ví A,x\n16/12/2026,Lương,5000,Ví B,y\n'); const imp = async () => { await tab('more'); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('main [data-act=import]')]); await fc.setFiles(D + 'n.csv'); await A('next').waitFor(); };
    await imp(); assert((await title()).includes('Bước 1 trên 3')); await A('close').click(); assert.equal(await n(), 0); await imp(); await A('next').click(); assert((await title()).includes('Bước 2 trên 3')); await F('w:0').selectOption('vi'); await A('close').click(); await p.click('.ask [data-ask=no]'); assert.equal(await F('w:0').inputValue(), 'vi'); await p.keyboard.press('Escape'); await yes(); assert.equal(await n(), 0); await c.close();
    // chưa có nguồn: thông báo kèm nút thêm
    const q = await open(null); await q.act('count'); assert.equal(await q.n(), 0); await q.act('rule'); assert.equal(await q.n(), 0); await q.tap('#toast button'); assert.equal(await q.T().locator('.bar h2').innerText(), 'Thêm nguồn tiền'); await q.c.close();
  }
  // đếm liền 8 nguồn bằng phím Tiếp: luôn thấy tên và số của ô đang gõ, đang gõ dở mà bấm Huỷ thì hỏi
  async function keys() {
    for (const [width, height] of [[390, 844], [320, 568]]) {
      const names = ['Tiền mặt', 'Vietcombank', 'Techcombank tài khoản chung hai vợ chồng', 'Momo', 'ZaloPay', 'Thẻ tín dụng', 'Tài khoản chứng khoán', 'Két ở nhà'], { c, p, T, A, F, w, db, act, shot } = await open({ ...DATA, txns: [], counts: [{ id: 'k0', date: '2026-12-01', items: Object.fromEntries(names.map((_, i) => ['s' + i, 1e6])) }], sources: names.map((name, i) => ({ id: 's' + i, name, kind: 'cash', order: i, hidden: false })), recurring: [], budgets: [] });
      await p.setViewportSize({ width, height }); await act('count'); await F('v:s0').click(); await w(250);
      for (let i = 0; i < 8; i++) {
        for (const k of [i + 1, '000', '000']) await T().locator(`.kpad [data-n="${k}"]`).click();
        await w(60); const o = await p.evaluate(i => { const d = document.querySelector('dialog'), x = d.querySelector(`[data-f="v:s${i}"]`), top = d.querySelector('.bar').getBoundingClientRect().bottom, end = d.querySelector('.kpad').getBoundingClientRect().top, y = e => { const r = e.getBoundingClientRect(); return r.top >= top - 1 && r.bottom <= end + 1; }; return [document.activeElement === x, y(x), y(x.closest('.f').querySelector('span')), d.scrollWidth <= innerWidth, d.querySelectorAll('.kpad').length]; }, i);
        assert.deepEqual(o, [true, true, true, true, 1], `${width}: ô ${i + 1} ${o}`); if (i === 2 || i === 7) await shot(`tiep-${width}-${i}`); const n = await T().locator('.kpad .next').count(); assert.equal(n, i < 7 ? 1 : 0); if (n) { await T().locator('.kpad .next').click(); await w(60); }
      }
      await T().locator('.kpad .done').click(); await w(300); assert.equal(await A('save').innerText(), 'Lưu 8 trên 8 nguồn'); await A('close').click(); assert((await p.innerText('.ask')).includes('Bỏ những gì vừa nhập')); await p.click('.ask [data-ask=no]'); await shot('tiep-' + width);
      await T().locator('[data-day=date][data-by="-1"]').click(); await w(); assert.equal(await F('v:s3').inputValue(), ''); assert(await T().locator('[data-day=date][data-by="1"]').isEnabled()); await T().locator('[data-day=date][data-by="1"]').click(); assert(await T().locator('[data-day=date][data-by="1"]').isDisabled()); await F('v:s7').fill('5'); await w(60); if (await T().locator('.kpad.up').count()) await T().locator('.kpad .done').click(); await w(300); await A('save').click(); await w(200); assert.deepEqual((await db()).counts.find(c => c.date === NOW).items, { s7: 5 }); assert((await p.innerText('#toast')).includes('Đã lưu số đếm hôm nay')); await c.close();
    }
  }
  file('day.json', DATA);
  const bad = []; await Promise.all([restore, broken, forms, keys].map(f => f().then(() => console.log('đạt', f.name)).catch(e => { console.error('HỎNG', f.name, e); bad.push(f.name); })));
  assert.deepEqual(bad, []); assert.deepEqual(errs, []); assert.deepEqual(ext, []); console.log('e2e-phu đạt,', Math.round((Date.now() - t0) / 1000), 'giây'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
