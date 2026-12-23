// Phản hồi khi chạm, màn trượt vào ra, chọn ngày, lưới nhóm, thông báo sau khi ghi, tiêu điểm. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-cham.cjs
const { chromium, devices } = require('playwright'), assert = require('assert'), fs = require('fs');
const D = process.env.OUT || '/tmp/so-thu-chi-cham/', BASE = process.env.BASE || 'http://localhost:8174/app/'; fs.mkdirSync(D, { recursive: true });
const iso = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
(async () => {
  const br = await chromium.launch(), errs = [], ext = [], src = (id, name, order) => ({ id, name, kind: 'bank', hidden: false, order }), tx = (id, type, amount, n, x = {}) => ({ id, t: 1e12, type, amount, date: iso(n), src: 'tm', note: '', excl: false, ...x });
  const DATA = { sources: [src('tm', 'Tiền mặt', 1), src('nh', 'Vietcombank', 2)], counts: [{ id: 'c0', date: iso(-40), items: { tm: 9e6, nh: 9e6 } }], txns: [tx('a', 'out', 45000, -2, { cat: 'out-0' }), tx('b', 'in', 7e6, -5, { cat: 'in-0' }), tx('h', 'lend', 1700000, -9, { person: 'Hà' }), tx('n', 'borrow', 300000, -9, { person: 'Nam' })] };
  async function open(data, o = {}) {
    const c = await br.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, defaultBrowserType: undefined, serviceWorkers: 'block', reducedMotion: 'reduce', ...o }), p = await c.newPage(); p.setDefaultTimeout(4000);
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !m.text().includes("'waiting'") && errs.push(m.text())); p.on('dialog', d => d.accept('Thú cưng')); c.on('request', r => { if (!r.url().startsWith(new URL(BASE).origin) && !/^(data|blob):/.test(r.url())) ext.push(r.url()); });
    await p.goto(BASE); await p.waitForSelector('text=Thêm nguồn tiền'); if (data) { await p.evaluate(async d => { const m = await import('./js/db.js'); await m.replaceAll({ cats: m.all('cats'), ...d }); }, data); await p.reload(); await p.waitForSelector('main .hero'); }
    const T = () => p.locator('dialog').last(), x = {
      c, p, T, F: k => T().locator(`[data-f="${k}"]`), act: (a, e = '') => T().locator(`[data-act=${a}]${e}`).first(), go: (a, d = {}) => p.evaluate(async ([a, d]) => { (await import('./js/core.js')).ACT[a](d); }, [a, d]),
      shot: n => p.screenshot({ path: D + n + '.png' }), up: () => p.locator('.kpad.up').count(), n: () => p.locator('dialog').count(), w: (t = 60) => p.waitForTimeout(t), y: s => T().locator(s).first().evaluate(e => e.getBoundingClientRect().top),
      title: () => T().locator('.bar h2').innerText(), toast: () => p.locator('#toast').innerText(), foc: () => p.evaluate(() => { const a = document.activeElement; return a.tagName + (a.dataset.v || ''); }),
      fits: async k => assert(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog')].every(e => e.scrollWidth <= innerWidth)), 'tràn ' + k),
    };
    x.shut = async () => { await x.act('close').tap(); if (await p.locator('.ask').count()) await p.tap('[data-ask=yes]'); };
    x.done = async () => { if (await x.up()) { await p.tap('.kpad .done'); await x.w(); } };
    return x;
  }

  async function cham() { // đè lên nút nào cũng phải đổi hình ngay, và không xê dịch gì
    const { p, c, w, shot, act, F } = await open(DATA);
    const pos = () => p.evaluate(() => JSON.stringify([...([...document.querySelectorAll('dialog')].at(-1) || document).querySelectorAll('button')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })));
    const press = async sel => {
      const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await w(30); const b = await l.boundingBox(), clip = { x: b.x, y: b.y, width: Math.min(b.width, 390 - b.x), height: b.height };
      const a = await p.screenshot({ clip }), pa = await pos(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await w(40); const z = await p.screenshot({ clip }), pz = await pos();
      if (sel === '.row[data-act=srcView]') await shot('cham-dong'); await p.mouse.move(1, 300); await p.mouse.up(); await w(20);
      assert(!a.equals(z), 'chạm mà không đổi gì: ' + sel); assert.equal(pa, pz, 'xê dịch khi chạm: ' + sel);
    };
    for (const s of ['nav .add', 'nav [data-k=book]', '.row[data-act=srcView]', '.row[data-act=tx]', 'main .link']) await press(s);
    await p.tap('nav [data-k=more]'); await press('.tiles button'); await p.tap('nav [data-k=book]'); for (const s of ['.month button', '.caltog', '.srcf .btn']) await press(s); await p.tap('nav [data-k=home]');
    await p.tap('.add'); await F('amount').fill('5'); await p.tap('.kpad .done'); for (const s of ['.seg [data-v=in]', '.seg [data-v=out]', '.chips [data-v=out-0]', '.chips .other', '.dayp button', '.gobar .btn', 'summary', '.bar .link']) await press('dialog ' + s);
    await act('catAll').tap(); await press('dialog .icons button'); await shot('nhom'); await c.close();
  }
  async function truot() { // màn trượt vào ra, không chặn thao tác, không để sót
    const { p, c, T, go, w, n, act, up } = await open(DATA, { reducedMotion: 'no-preference' }), ghost = () => p.locator('.ghost').count(), back = () => T().locator('.bar [data-act=close]').innerText();
    const anim = () => p.evaluate(() => [...document.querySelectorAll('dialog')].at(-1).getAnimations().map(a => [a.animationName, a.effect.getTiming().duration]));
    await go('srcView', { id: 'tm' }); assert.deepEqual(await anim(), [['side', 220]]); assert.equal(await back(), 'Tổng quan'); assert.equal(await T().locator('.goback').getAttribute('aria-label'), 'Quay lại Tổng quan');
    await go('source', { id: 'tm' }); assert.deepEqual(await anim(), [['rise', 240]]); assert.equal(await back(), 'Huỷ');
    await go('cats'); assert.equal(await back(), 'Quay lại', 'tên dài quá thì ghi chung'); await w(300);
    // bấm liền tay qua các tầng: mỗi lần đóng đúng một màn, phần còn trượt không nhận chạm
    const r = await p.evaluate(async () => { const { sheets } = await import('./js/core.js'), out = []; for (let i = 0; i < 3; i++) { [...document.querySelectorAll('dialog')].at(-1).querySelector('[data-act=close]').click(); const g = document.querySelector('.ghost'); out.push([sheets.length, document.querySelectorAll('dialog').length, document.querySelectorAll('.ghost').length, g.inert, getComputedStyle(g).pointerEvents]); } return out; });
    assert.deepEqual(r, [[2, 2, 1, true, 'none'], [1, 1, 1, true, 'none'], [0, 0, 1, true, 'none']]); await w(350); assert.equal(await ghost(), 0);
    // đang trượt ra thì trang dưới vẫn nhận chạm
    await go('srcView', { id: 'tm' }); await w(300); await p.evaluate(() => { document.querySelector('dialog [data-act=close]').click(); const r = document.querySelector('nav [data-k=book]').getBoundingClientRect(); document.elementFromPoint(r.x + 20, r.y + 20).closest('button').click(); }); assert.equal(await p.getAttribute('nav [data-k=book]', 'aria-current'), 'page'); await p.tap('nav [data-k=home]');
    // đổi tab khi đang mở nhiều tầng
    await go('cats'); await go('cat', { k: 'out' }); await go('tab', { k: 'more' }); assert.equal(await n(), 0); assert((await ghost()) <= 1); await w(350); assert.equal(await ghost(), 0);
    // form trượt lên cùng bàn phím tiền: không bị cuộn lệch
    await p.tap('.add'); await w(400); assert.equal(await T().evaluate(d => d.scrollTop), 0); assert.equal(await up(), 1); const k = await p.locator('.kpad').boundingBox(); assert.equal(Math.round(k.y + k.height), 844); await act('close').tap(); await w(320);
    // khoá app lúc màn đang trượt ra: không lộ gì
    await go('srcView', { id: 'tm' }); await p.evaluate(async () => { await (await import('./js/lockstore.js')).setPin('135790'); (await import('./js/core.js')).sheets.at(-1).close(); (await import('./js/lock.js')).lockNow(); }); assert(await p.evaluate(() => { const g = document.querySelector('.ghost'); return !g || getComputedStyle(g).visibility === 'hidden'; }));
    await go('cats'); await w(); assert(await p.evaluate(() => !!document.elementFromPoint(195, 300).closest('#lock')), 'màn khoá phải ở trên cùng');
    await p.evaluate(async () => (await import('./js/core.js')).sheets.at(-1).close()); await w(400); assert.equal(await ghost(), 0); await p.keyboard.type('135790'); await p.waitForFunction(() => !document.querySelector('#lock')); await w(300);
    await p.emulateMedia({ reducedMotion: 'reduce' }); await go('cats'); assert.deepEqual(await anim(), []); await act('close').tap(); assert.equal(await ghost(), 0); await c.close();
  }
  async function ghi() {
    const { p, c, T, F, act, w, y, up, n, title, toast, shot, fits, shut, done, foc, go } = await open(DATA), day = () => T().locator('.dayp b').innerText(), step = k => act('dayStep', `[data-by="${k}"]`).tap();
    // ngày
    await p.tap('.add'); assert.equal(await day(), 'Hôm nay'); await done(); const at = await y('[data-f=note]'), h = await T().locator('.dayp').boundingBox(); await step(-1); assert.equal(await day(), 'Hôm qua'); assert.equal(await F('date').inputValue(), iso(-1)); await step(-1); assert.match(await day(), /^(CN|T[2-7]), \d\d\/\d\d$|^\d\d\/\d\d\/\d\d$/);
    await F('date').fill('2019-02-28'); assert.equal(await day(), '28/02/19'); await F('date').fill(iso(-2)); assert.equal(await y('[data-f=note]'), at, 'đổi ngày không đẩy form'); assert.deepEqual(await T().locator('.dayp').boundingBox(), h); await step(1); await step(1); assert.equal(await day(), 'Hôm nay'); await step(1); assert.notEqual(await day(), 'Hôm nay'); await step(-1);
    assert(await T().locator('.dayp button').evaluateAll(l => l.every(b => b.getBoundingClientRect().width >= 43.5 && b.getBoundingClientRect().height >= 44))); await act('close').tap(); assert.equal(await n(), 0, 'về lại hôm nay thì coi như chưa đổi gì');
    // có ngày cuối cùng được chọn
    await p.evaluate(async d => { const m = await import('./js/core.js'); window.log = []; m.sheet({ title: 'Thử', f: { d }, view: f => m.dayPick('d', f.d, { name: 'Ngày đếm', max: d }), change: (f, k) => window.log.push(k + f[k]) }); }, iso()); assert(await act('dayStep', '[data-by="1"]').isDisabled()); await step(-1); assert(!await act('dayStep', '[data-by="1"]').isDisabled()); assert.deepEqual(await p.evaluate(() => window.log), ['d' + iso(-1)]); await shut();
    // phép tính không đẩy hàng nhóm; lưới nhóm; bấm nhầm loại rồi quay lại
    await p.tap('.add'); const g = await y('.chips'); await F('amount').pressSequentially('45000+20000'); assert.equal(await T().locator('output').innerText(), '= 65.000 đ'); assert.equal(await y('.chips'), g); const o = await T().locator('output').boundingBox(), i = await F('amount').boundingBox(); assert(o.y > i.y && o.y + o.height < i.y + i.height); await shot('tinh');
    await done(); await act('catAll').tap(); assert.equal(await title(), 'Chọn nhóm'); assert.equal(await T().locator('[data-act=pick]').count(), 10); await fits('nhóm'); await act('pick', '[data-id=out-7]').tap(); assert.match(await act('catAll').innerText(), /Gia đình/);
    await T().locator('.seg [data-v=in]').tap(); assert.match(await act('catAll').innerText(), /Nhóm khác/); await T().locator('.seg [data-v=out]').first().tap(); assert.match(await act('catAll').innerText(), /Gia đình/, 'quay lại Chi thì còn nhóm cũ');
    await act('catAll').tap(); await act('fresh').tap(); await w(100); assert.equal(await n(), 1); assert.match(await act('catAll').innerText(), /Thú cưng/);
    // Xong ở ô chữ thì bàn phím lui, đang ghép dấu thì không
    assert.equal(await F('note').getAttribute('enterkeyhint'), 'done'); await F('note').tap(); await F('note').evaluate(i => i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }))); assert.equal(await p.evaluate(() => document.activeElement.dataset.f), 'note'); await p.keyboard.press('Enter'); assert.equal(await foc(), 'BODY'); assert.equal(await n(), 1);
    // ghi cho hôm qua: thông báo hai dòng, Ghi tiếp giữ ngày và nguồn
    await F('src').selectOption('nh'); await step(-1); await act('save').tap(); await w(); assert.match(await toast(), /^Đã ghi 65.000 đ, hôm qua\nThú cưng, Vietcombank\nSửa\nGhi tiếp$/); assert((await p.locator('#toast').boundingBox()).height < 70); await shot('bao');
    await p.tap('#toast >> text=Ghi tiếp'); assert.equal(await F('date').inputValue(), iso(-1)); assert.equal(await F('src').inputValue(), 'nh'); assert.equal(await F('amount').inputValue(), ''); assert.equal(await up(), 1); await act('close').tap(); assert.equal(await n(), 0);
    // ngày trước lần đếm, tên nguồn dài, số lớn: vẫn hai dòng
    await p.evaluate(async d => { const { save } = await import('./js/core.js'); await save([['sources', 'put', { id: 'dai', name: 'Techcombank chi tiêu gia đình', kind: 'bank', order: 3 }], ['counts', 'put', { id: 'c9', date: d, items: { dai: 5e6, tm: 1e6 } }]]); }, iso());
    await p.tap('.add'); await F('amount').fill('125000000'); await done(); await act('set', '[data-v=out-0]').tap(); await F('src').selectOption('dai'); await step(-1); await act('save').tap(); await w(); assert.match(await toast(), /Đã ghi 125.000.000 đ, hôm qua\nSố dư Techcombank… giữ nguyên/); assert((await p.locator('#toast').boundingBox()).height < 70, 'quá hai dòng'); await shot('bao-dai');
    // ghi từ tab Sổ mà khoản không nằm trong phần đang xem: báo rõ, Xem thì tới đúng chỗ
    await p.tap('nav [data-k=book]'); await p.evaluate(async () => { const { U, render } = await import('./js/core.js'); U.find = 'không có'; render(); }); await p.tap('.add'); await F('amount').fill('12000'); await done(); await act('set', '[data-v=out-0]').tap(); await F('src').selectOption('nh'); await act('save').tap(); await w();
    assert.match(await toast(), /^Đã ghi 12.000 đ\nKhông nằm trong phần đang xem\nXem$/); assert((await p.locator('#toast').boundingBox()).height < 70); await shot('bao-so'); await p.tap('#toast button'); await w(); assert(await p.locator('#book .row:has-text("12.000 đ")').isVisible()); assert.equal(await p.inputValue('#find'), '');
    await p.tap('.add'); await F('amount').fill('13000'); await done(); await act('set', '[data-v=out-0]').tap(); await F('src').selectOption('nh'); await F('note').fill('Bún'); await act('save').tap(); await w(); assert.match(await toast(), /Sửa/); assert.match(await p.locator('#book .row:has-text("13.000 đ")').innerText(), /Bún · Vietcombank/, 'ghi chú trước tên nguồn'); await p.tap('nav [data-k=home]');
    // Bản sao; xoá có 10 giây để hoàn tác
    await go('tx', { id: 'a' }); await act('dup').tap(); assert.equal(await title(), 'Bản sao'); assert.match(await T().innerText(), /Khoản cũ giữ nguyên/); assert.equal(await day(), 'Hôm nay'); await shot('ban-sao'); await act('close').tap();
    const later = await p.evaluate(async () => { const m = await import('./js/core.js'), was = window.setTimeout, t = []; window.setTimeout = (f, ms) => { t.push(ms); return 0; }; m.toast('a', 'Hoàn tác', () => {}); m.toast('b', 'Sửa', () => {}); m.toast('c'); window.setTimeout = was; document.querySelector('#toast').remove(); return t; }); assert.deepEqual(later, [10000, 6000, 6000]);
    // thu nợ: người trước, tiền sau, bàn phím không che. Đổi sang trả nợ thì bỏ tên và số app vừa điền
    await p.tap('.add'); await T().locator('.seg [data-v=debt]').tap(); assert.equal(await up(), 1); await T().locator('.seg [data-v=collect]').tap(); assert.equal(await up(), 0); assert(await y('[data-act=who]') < await y('[data-f=amount]')); assert.equal(await F('person').getAttribute('placeholder'), 'Hoặc gõ tên khác');
    await act('who').tap(); assert.equal(await F('amount').inputValue(), '1.700.000'); await shot('thuno'); await T().locator('.seg [data-v=repay]').tap(); assert.equal(await F('person').inputValue(), ''); assert.equal(await F('amount').inputValue(), ''); assert.equal(await T().locator('.err:visible').count(), 0);
    await T().locator('.seg [data-v=collect]').tap(); await act('who').tap(); await F('amount').fill('500000'); await done(); await T().locator('.seg [data-v=lend]').tap(); assert.equal(await F('amount').inputValue(), '500.000', 'số tự gõ thì giữ'); await shut();
    await go('add', { type: 'collect' }); assert.equal(await up(), 0); await act('close').tap(); await c.close();
  }
  async function daiForm() { // form dài: bàn phím tiền, vẽ lại, tiêu điểm, nút Lưu ở đáy
    for (const [width, height, colorScheme] of [[390, 844, 'light'], [390, 664, 'light'], [320, 568, 'dark']]) {
      const { p, c, T, F, act, w, up, go, shot, fits, foc, done, shut } = await open(DATA, { viewport: { width, height }, colorScheme }), k = width + 'x' + height;
      const long = foot => p.evaluate(async foot => { const m = await import('./js/core.js'); m.sheet({ title: 'Form dài', foot, f: { a: null, z: null, end: 'x', d: '' }, save: () => false, view: f => `<div class="stack"><div class="card top amount">${m.moneyIn('a', f.a, { big: true })}</div>${Array.from({ length: 11 }, (_, i) => m.field('Ô ' + i, '<input>')).join('')}<div class="f"><span>Kết thúc</span>${m.seg('end', f.end, [['x', 'Không'], ['y', 'Sau số kỳ']])}</div>${f.end === 'y' ? m.field('Số kỳ', '<input data-f="left">') : ''}<div class="f"><span>Tiền cuối</span>${m.moneyIn('z', f.z)}</div></div>` }); }, foot);
      const top = s => T().evaluate((d, s) => d.querySelector(s)?.getBoundingClientRect().top ?? innerHeight, s), low = s => T().evaluate((d, s) => d.querySelector(s).getBoundingClientRect().bottom, s);
      for (const foot of [true, false]) {
        await long(foot); await w(30); assert.equal(await T().locator('.seg').getAttribute('aria-label'), 'Kết thúc');
        // ô tiền trống đang mở bàn phím, cuộn xuống rồi bấm nút chọn: bàn phím lui, nút vừa bấm và ô mới hiện đều còn thấy
        await F('a').tap(); assert.equal(await up(), 1); await T().evaluate(d => { d.querySelector('.seg').scrollIntoView({ block: 'start' }); d.scrollTop -= 80; }); const y0 = await top('.seg'); await T().locator('.seg [data-v=y]').tap(); await w(); assert.equal(await up(), 0, k);
        const y1 = await top('.seg'); assert(y1 > 50 && await low('[data-f=left]') < await top('.gobar'), `${k} màn nhảy ${y0} ${y1}`); assert.equal(await foc(), 'BUTTONy', 'tiêu điểm ở lại nút vừa bấm');
        // ô tiền cuối form: không bị bàn phím hay thanh Lưu che; Xong thì thanh Lưu hiện lại
        await F('z').tap(); await w(); assert(await low('.bar') <= await top('[data-f=z]') && await low('[data-f=z]') <= await top('.kpad'), k + ' ô tiền bị che'); await fits(k); if (foot) await shot('dai-' + k); await done();
        if (foot) { const b = await T().locator('.gobar .btn').boundingBox(); assert(b.y + b.height <= height && b.height >= 44); } await shut();
      }
      await go('cat', { k: 'out' }); await fits(k); assert(await T().locator('.gobar [data-act=save]').isVisible()); assert.equal(await T().locator('.bar [data-act=save]').count(), 0); assert.equal(await p.evaluate(() => document.activeElement.innerText), 'Thêm nhóm chi', 'mở màn thì tiêu điểm ở tên màn'); await shot('nhom-moi-' + k); await F('name').fill('Quà'); await act('save').tap(); await w();
      await p.tap('.add'); await F('amount').fill('123456789+987654321'); await fits(k); await shot('ghi-' + k); await done(); await act('dayStep').tap(); await act('set', '[data-v=out-0]').tap(); await fits(k); await T().locator('.dayp').scrollIntoViewIfNeeded(); await shot('ngay-' + k); assert(await T().locator('.dayp b').evaluate(b => b.scrollWidth <= b.parentElement.clientWidth));
      await act('save').tap(); await w(); await fits(k); await shot('bao-' + k); await c.close();
    }
  }
  async function tiep() { // phím Tiếp ở màn nhiều ô tiền, chỉ khi màn bật next
    for (const [width, height, colorScheme] of [[390, 844, 'light'], [390, 664, 'light'], [320, 568, 'dark']]) {
      const { p, c, T, F, act, w, up, go, shot, shut } = await open(DATA, { viewport: { width, height }, colorScheme, reducedMotion: 'no-preference' }), k = width + 'x' + height, tap = async (...l) => { for (const n of l) await p.tap(`.kpad [data-n="${n}"]`); }, box = () => p.locator('.kpad').boundingBox(), keys = () => p.locator('.kgrid button').evaluateAll(l => l.map(b => b.dataset.n).filter(n => n === 'next' || n === 'ok'));
      const many = (next, n = 8) => p.evaluate(async ([next, n]) => { const m = await import('./js/core.js'), ids = Array.from({ length: n }, (_, i) => i); m.sheet({ title: 'Nhiều ô', next, foot: true, f: {}, save: () => false, view: f => `<div class="stack">${ids.map(i => `<div class="f" ${i === 3 ? 'hidden style="display:none"' : ''}><span>Nguồn ${i}</span>${m.moneyIn('v' + i, f['v' + i], { signed: true })}</div>`).join('')}</div>` }); }, [next, n]);
      await many(true); await w(300); await F('v0').tap(); await w(260); assert.deepEqual(await keys(), ['next', 'ok']); const b0 = await box(), nb = await p.locator('.kpad .next').boundingBox(), ob = await p.locator('.kpad .done').boundingBox(), k3 = await p.locator('[data-n="3"]').boundingBox(), k0 = await p.locator('[data-n="000"]').boundingBox(); assert.deepEqual([nb.y, nb.height, ob.y, ob.height], [k3.y, k3.height, k0.y, k0.height], 'chia đúng hai hàng'); assert(nb.height >= 44 && Math.abs(nb.x - ob.x) < 1); await shot('tiep-' + k);
      // ghi lại xem bàn phím có đóng hay dời lúc nào không
      await p.evaluate(() => { const e = document.querySelector('.kpad'); window.moves = []; new MutationObserver(() => { if (!e.classList.contains('up')) window.moves.push('đóng'); }).observe(e, { attributes: true }); const h = e.getBoundingClientRect().top; const f = () => { if (Math.abs(e.getBoundingClientRect().top - h) > .5) window.moves.push(e.getBoundingClientRect().top - h); window.raf = requestAnimationFrame(f); }; f(); });
      await tap('5', '000', '+', '2', '000'); await tap('next'); assert.equal(await F('v0').inputValue(), '7.000', 'Tiếp thì chốt phép tính');
      for (const n of [1, 2, 4, 5, 6, 7]) { // ô 3 đang ẩn thì bỏ qua
        await w(80); assert.equal(await p.evaluate(() => document.activeElement.dataset.f), 'v' + n); const r = await F('v' + n).evaluate(i => { const q = i.closest('.f').getBoundingClientRect(); return [document.querySelector('dialog .bar').getBoundingClientRect().bottom, q.top, q.bottom, document.querySelector('.kpad').getBoundingClientRect().top]; }); assert(r[1] >= r[0] && r[2] <= r[3], `${k} ô ${n} bị che ${r}`);
        assert.deepEqual(await keys(), n === 7 ? ['ok'] : ['next', 'ok']); await tap('1', '000'); if (n < 7) await tap('next');
      }
      assert.deepEqual(await p.evaluate(() => { cancelAnimationFrame(window.raf); return window.moves; }), [], 'bàn phím phải đứng yên'); assert.deepEqual(await box(), b0); assert((await p.locator('.kpad .done').boundingBox()).height > k3.height * 2, 'ô cuối: Xong to như cũ'); await shot('tiep-cuoi-' + k); await tap('ok'); await w(250); assert.equal(await up(), 0);
      // phép tính sai thì ở lại; dấu thừa thì bỏ; ô đã có số thì gõ là thay
      await F('v0').tap(); await w(); await tap('÷', '0', 'next'); assert.equal(await p.evaluate(() => document.activeElement.dataset.f), 'v0'); await tap('C', '9', '+', 'next'); assert.equal(await F('v0').inputValue(), '9'); await tap('3'); assert.equal(await F('v1').inputValue(), '3'); await tap('ok'); await w(250); assert.equal(await up(), 0, 'Xong thì đóng'); await shut(); await w(300);
      // không bật, hoặc chỉ một ô: phím Xong như cũ
      await many(false); await F('v0').tap(); assert.deepEqual(await keys(), ['ok']); await shut(); await many(true, 1); await F('v0').tap(); assert.deepEqual(await keys(), ['ok']); await shut(); await p.tap('.add'); assert.deepEqual(await keys(), ['ok']); await act('close').tap(); await go('tx', { id: 'a' }); await F('amount').tap(); assert.deepEqual(await keys(), ['ok']); await c.close();
    }
  }
  async function trong() { // app chưa có gì
    const { p, c, T, act, w, shot, F } = await open(null); await p.evaluate(async () => (await import('./js/db.js')).commit([['sources', 'put', { id: 'x', name: 'Ví', kind: 'cash', order: 1 }]])); await p.reload(); await w(200); await p.tap('.add'); await F('amount').fill('5000'); await p.tap('.kpad .done'); await w();
    await act('save').tap(); assert.match(await T().locator('.bad-in').innerText(), /Chọn nhóm/); assert.equal(await act('catAll').getAttribute('aria-invalid'), 'true'); await shot('trong'); await act('catAll').tap(); await act('pick').tap(); assert.equal(await T().locator('.bad-in').count(), 0); await act('save').tap(); await w(); assert.match(await p.locator('#toast').innerText(), /Đã ghi 5.000 đ\n/); assert.equal(await p.locator('#toast button').count(), 1, 'ghi hôm nay thì chỉ có Sửa'); await c.close();
  }
  await Promise.all(Object.entries({ cham, truot, ghi, daiForm, tiep, trong }).filter(([k]) => !process.env.ONLY || process.env.ONLY === k).map(([k, f]) => f().then(() => console.log('đạt', k), e => { console.error('HỎNG', k, e.message.slice(0, 700), e.stack.match(/e2e-cham.cjs:\d+:\d+/g)); process.exitCode = 1; })));
  console.log('lỗi trang', errs, 'ra ngoài', ext); if (errs.length || ext.length) process.exitCode = 1; await br.close();
})().catch(e => { console.error(e); process.exit(1); });
