import assert from 'node:assert/strict';
import test from 'node:test';
import * as L from '../js/logic.js';
import * as C from '../js/csv.js';
const T = (type, amount, date, src, x = {}) => ({ type, amount, date, src, ...x });

test('tiền và ngày', () => {
  assert.equal(L.money(1234567), '1.234.567 đ'); assert.equal(L.money(-500), '−500 đ'); assert.equal(L.money(0), '0 đ');
  assert.equal(L.addMonths('2027-01-31', 1), '2027-02-28'); assert.equal(L.addMonths('2026-12-31', 2), '2027-02-28');
  assert.equal(L.addMonths('2026-01-15', -1), '2025-12-15'); assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
});
test('đối soát theo cuối ngày', () => {
  const counts = [{ date: '2026-11-30', items: { a: 1000, b: 500 } }, { date: '2026-12-31', items: { a: 700, b: 900 } }];
  const tx = [T('out', 999, '2026-11-30', 'a'), T('out', 200, '2026-12-01', 'a'), T('xfer', 300, '2026-12-05', 'a', { dst: 'b' }),
    T('in', 250, '2026-12-31', 'a'), T('out', 50, '2027-01-01', 'a'), T('lend', 100, '2026-12-10', 'b'), T('out', 5, '2026-12-10', null)];
  const a = L.reconcile(tx, counts, counts[1], 'a');
  assert.equal(a.expected, 750); assert.equal(a.diff, -50); assert.equal(a.status, 'diff'); assert.equal(a.unknown, 1);
  assert.deepEqual(a.flow, { in: 250, out: -200, xfer: -300, debt: 0, net: -250 });
  assert.equal(L.reconcile(tx, counts, counts[1], 'b').diff, 200);
  assert.equal(L.reconcile(tx, counts, counts[0], 'a').status, 'first');
  counts[1].kept = { a: -50 };
  assert.equal(L.reconcile(tx, counts, counts[1], 'a').status, 'kept');
  assert.equal(L.reconcile([...tx, T('out', 50, '2026-12-31', 'a')], counts, counts[1], 'a').status, 'ok');
  assert.equal(L.reconcile([...tx, T('out', 20, '2026-12-31', 'a')], counts, counts[1], 'a').status, 'diff'); // lệch đổi thì mở lại
  assert.equal(L.balance(tx, counts, 'a', '2027-01-01').amount, 650);
  assert.equal(L.balance(tx, counts, 'a', '2026-12-31').amount, 700);
  assert.equal(L.balance(tx, counts, 'z', '2026-12-31'), null);
});
test('hạn đếm và định kỳ', () => {
  assert.equal(L.countDue(31, [], '2027-02-28'), '2027-02-28'); assert.equal(L.countDue(31, [], '2027-02-27'), '2027-01-31');
  assert.equal(L.countDue(5, [{ date: '2026-12-06' }], '2026-12-22'), null); assert.equal(L.countDue(5, [], '2026-12-22', '2026-12-20'), null);
  assert.equal(L.recurDate({ start: '2026-01-31', unit: 'month', every: 1, done: 1 }), '2026-02-28');
  assert.equal(L.recurDate({ start: '2026-01-31', unit: 'month', every: 1, done: 2 }), '2026-03-31');
});
test('báo cáo bỏ chuyển tiền, vay nợ, khoản loại trừ', () => {
  const r = L.monthTotals([T('in', 10, '2026-12-01', 'a', { cat: 'x' }), T('out', 4, '2026-12-01', 'a', { cat: 'y' }), T('out', 4, '2026-12-01', 'a', { excl: true }), T('xfer', 9, '2026-12-01', 'a'), T('lend', 9, '2026-12-01', 'a')], '2026-12');
  assert.equal(r.in, 10); assert.equal(r.out, 4);
});
test('đọc số tiền', () => {
  const m = { '-50,000': -50000, '50.000': 50000, '1.234.567,00 ₫': 1234567, '-1,234,567.00': -1234567, '50000.000': 50000, '50000.5': 50001, '(20,000)': -20000, '+7': 7, '−30.000 đ': -30000, '15000000': 15000000, '': null, 'abc': null, '1.23.4567': null };
  for (const k in m) assert.equal(C.parseAmount(k), m[k], k);
});
test('đọc ngày', () => {
  assert.equal(C.parseDate('25/12/2025', 'dmy'), '2025-12-25'); assert.equal(C.parseDate('12/25/2025', 'mdy'), '2025-12-25');
  assert.equal(C.parseDate('2025-12-25 10:00', 'dmy'), '2025-12-25'); assert.equal(C.parseDate('31/02/2025', 'dmy'), null);
  assert.equal(C.parseDate('Thứ hai, 05/01/2026', 'dmy'), '2026-01-05');
  assert.deepEqual(C.guessDateOrder(['01/02/2025', '12/25/2025']), { order: 'mdy', sure: true });
  assert.deepEqual(C.guessDateOrder(['01/02/2025']), { order: 'dmy', sure: false });
});
test('nhận cột tiếng Việt và tiếng Anh', () => {
  const v = C.guessColumns(['STT', 'Ghi chú', 'Số tiền', 'Nhóm', 'Ví', 'Đơn vị tiền tệ', 'Ngày', 'Sự kiện', 'Không tính vào báo cáo']);
  assert.deepEqual([v.note, v.amount, v.cat, v.wallet, v.currency, v.date, v.excl, v.type], [1, 2, 3, 4, 5, 6, 8, -1]);
  const e = C.guessColumns(['Id', 'Note', 'Amount', 'Category', 'Account', 'Currency', 'Date', 'Event', 'Exclude Report']);
  assert.deepEqual([e.note, e.amount, e.cat, e.wallet, e.currency, e.date, e.excl], [1, 2, 3, 4, 5, 6, 8]);
});
test('nhập trọn file, nhập lại không trùng', () => {
  const { head, rows } = C.parseCSV('\uFEFFId;Note;Amount;Category;Account;Currency;Date;Exclude Report\r\n1;"Phở; ""tái""\nbò";-50,000;Ăn uống;Ví;VND;25/12/2025;\r\n2;;-20.000;Cà phê;Ví;VND;25/12/2025;\r\n3;;-20.000;Cà phê;Ví;VND;25/12/2025;true\r\n4;;5;Khác;Ví;USD;25/12/2025;\r\n5;x;1.000.000;Lương;Ví;₫;32/12/2025;\r\n6;An;-9.000;Cho vay;Ví;VND;01/12/2025;');
  assert.equal(rows.length, 6);
  const o = { map: C.guessColumns(head), order: 'dmy', kinds: { 'Cho vay': 'lend' }, wallets: {} };
  const r = C.build(rows, o);
  assert.equal(r.txns.length, 4); assert.equal(r.errors.length, 2);
  assert.equal(r.txns[0].note, 'Phở; "tái"\nbò'); assert.equal(r.txns[2].excl, true); assert.equal(r.txns[3].type, 'lend'); assert.equal(r.txns[0].src, null);
  const again = C.build(rows, { ...o, seen: new Set(r.txns.map(t => t.key)) });
  assert.equal(again.txns.length, 0); assert.equal(again.dup, 4);
});
test('lịch', () => {
  const d = L.calendarDays('2026-12');
  assert.equal(d.length, 35); assert.equal(d[0], '2026-11-30'); assert.equal(d[34], '2027-01-03');
  assert.equal(L.calendarDays('2027-02').length, 28); assert.equal(L.calendarDays('2026-08').length, 42);
  const n = L.dayNets([T('in', 10, 'a', 1), T('out', 4, 'a', 1), T('out', 9, 'a', 1, { excl: true }), T('lend', 5, 'b', 1)]);
  assert.deepEqual([...n], [['a', 6]]);
  for (const [k, v] of [[699220, '699k'], [12690000, '12,7 tr'], [20330, '20,3k'], [999999, '1 tr'], [500, '500'], [1.5e9, '1,5 tỷ']]) assert.equal(L.short(k), v);
});
test('kỳ thời gian', () => {
  const p = (d, u) => L.periodOf(d, u), ft = x => [x.from, x.to];
  assert.deepEqual(ft(p('2026-12-22', 'week')), ['2026-12-21', '2026-12-27']); assert.deepEqual(ft(p('2027-01-03', 'week')), ['2026-12-28', '2027-01-03']);
  assert.deepEqual(ft(p('2028-02-10', 'month')), ['2028-02-01', '2028-02-29']); assert.deepEqual(ft(p('2026-12-22', 'quarter')), ['2026-10-01', '2026-12-31']);
  assert.deepEqual(ft(L.shiftPeriod(p('2026-12-22', 'quarter'), 1)), ['2027-01-01', '2027-03-31']); assert.equal(L.shiftPeriod(p('2026-03-31', 'month'), -1).key, 'month:2026-02-01');
  assert.deepEqual(ft(L.shiftPeriod(L.customPeriod('2026-12-01', '2026-12-10'), -1)), ['2026-11-21', '2026-11-30']);
  assert.equal(L.periodDays(p('2026-12-22', 'year')), 365);
  assert.equal(L.monthTotals([T('in', 5, '2026-12-31', 'a'), T('in', 7, '2027-01-01', 'a')], p('2026-12-01', 'month')).in, 5);
});

// ---------- ngân sách theo kỳ ----------
const B = await import('../js/limits.js');
const mFrom = m => m + '-01', lim = (b, m) => B.stepAt(b, mFrom(m))?.amount ?? null;
test('ngân sách kiểu cũ: hằng tháng, mọi nguồn, áp dụng cho mọi tháng', () => {
  const b = B.normBudget({ id: 'out-1', amount: 500 });
  assert.deepEqual([b.id, b.cat, b.src, b.unit], ['out-1', 'out-1', '', 'month']);
  for (const m of ['2020-01', '2026-12', '2031-05']) assert.equal(lim(b, m), 500);
  const e = B.setLimit(b, '2026-12-01', 800, true);
  assert.deepEqual(['2026-11', '2026-12', '2027-01'].map(m => lim(e, m)), [500, 800, 800]);
  assert.equal(B.normBudget(e), e);
});
test('ngân sách: lặp lại, chỉ một kỳ, bỏ từ một kỳ', () => {
  let b = { id: 'x', cat: '*', src: '', unit: 'month', steps: [] };
  b = B.setLimit(b, '2026-10-01', 100, true); b = B.setLimit(b, '2026-12-01', 300, true);
  assert.deepEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-06'].map(m => lim(b, m)), [null, 100, 100, 300, 300]);
  const all = B.setLimit(b, '2026-11-01', 200, true);
  assert.deepEqual(['2026-10', '2026-11', '2026-12'].map(m => lim(all, m)), [100, 200, 200]);
  const once = B.setLimit(b, '2026-11-01', 200, false);
  assert.deepEqual(['2026-10', '2026-11', '2026-12'].map(m => lim(once, m)), [100, 200, 300]);
  const last = B.setLimit(b, '2027-02-01', 900, false);
  assert.deepEqual(['2027-01', '2027-02', '2027-03'].map(m => lim(last, m)), [300, 900, null]);
  const end = B.endFrom(b, '2027-01-01');
  assert.deepEqual(['2026-12', '2027-01', '2027-02'].map(m => lim(end, m)), [300, null, null]);
  assert.equal(lim(B.setLimit(end, '2027-03-01', 5, true), '2027-04'), 5);
  assert.equal(B.endFrom(b, '2026-10-01'), null);
});
test('ngân sách: phạm vi, mức cảnh báo, chi mỗi ngày, ước tính', () => {
  const p = L.periodOf('2026-12-10', 'month'), b = { cat: 'a', src: 's', unit: 'month' };
  const tx = [T('out', 10000, '2026-12-01', 's', { cat: 'a' }), T('out', 10000, '2026-12-02', 's', { cat: 'a' }), T('out', 10000, '2026-12-31', 's', { cat: 'a' }),
    T('out', 7, '2026-12-05', 'z', { cat: 'a' }), T('out', 7, '2026-12-05', 's', { cat: 'b' }), T('out', 7, '2026-12-05', 's', { cat: 'a', excl: true }), T('in', 7, '2026-12-05', 's', { cat: 'a' }), T('out', 7, '2026-11-30', 's', { cat: 'a' })];
  let r = B.budgetStatus(b, p, 100000, tx, '2026-12-10');
  assert.deepEqual([r.used, r.left, r.daysLeft, r.perDay, r.level, r.estimate], [30000, 70000, 22, 3000, 'ok', null]); // mới 2 khoản đã qua
  tx.push(T('out', 45000, '2026-12-10', 's', { cat: 'a' }));
  r = B.budgetStatus(b, p, 100000, tx, '2026-12-10'); assert.equal(r.level, 'near'); assert.equal(r.estimate, 202000);
  assert.equal(B.budgetStatus(b, p, 100000, tx, '2026-12-06').estimate, null);
  assert.equal(B.budgetStatus(b, p, 74999, tx, '2026-12-10').level, 'over'); assert.equal(B.budgetStatus(b, p, 75000, tx, '2026-12-10').perDay, 0);
  r = B.budgetStatus(b, p, 100000, tx, '2027-01-01'); assert.deepEqual([r.past, r.current, r.perDay, r.estimate], [true, false, 0, null]);
  r = B.budgetStatus(b, p, 100000, tx, '2026-12-31'); assert.deepEqual([r.daysLeft, r.perDay, r.estimate], [1, 25000, null]);
  assert.equal(B.budgetStatus({ cat: '*', src: '' }, p, 1e6, tx, '2026-12-10').used, 75014);
});
test('ngân sách khi xoá hoặc gộp nhóm', () => {
  const wk = { id: 'w', cat: 'a', src: '', unit: 'week', steps: [{ from: '2026-12-21', amount: 5, repeat: true }] }, l = [{ id: 'a', amount: 1 }, { id: 'b', amount: 2 }, wk, { id: '*', amount: 9 }];
  assert.deepEqual(B.catOps(l, 'a', null), [['budgets', 'del', 'a'], ['budgets', 'del', 'w']]);
  assert.deepEqual(B.catOps(l, 'a', 'b', () => 'n'), [['budgets', 'del', 'a'], ['budgets', 'del', 'w'], ['budgets', 'put', { ...wk, id: 'n', cat: 'b' }]]);
  assert.deepEqual(B.catOps(l, 'z', 'b', () => 'n'), []);
});
test('kiểm tra ngân sách trong bản sao lưu', () => {
  const ok = { id: 'x', cat: '*', src: '', unit: 'week', steps: [{ from: '2026-12-21', amount: 5, repeat: true }] };
  for (const b of [{ id: '*', amount: 5 }, ok, { ...ok, unit: 'custom', from: '2026-12-01', to: '2026-12-09' }, B.setLimit(B.normBudget({ id: 'a', amount: 3 }), '2026-12-01', 4, false)]) assert.equal(B.validBudget(b), true);
  for (const b of [{ id: '*' }, { id: '*', amount: 0 }, { ...ok, steps: [] }, { ...ok, steps: {} }, { ...ok, unit: 'toString' }, { ...ok, cat: 3 }, { ...ok, unit: 'custom' }, { ...ok, steps: [{ from: '2026-02-31', amount: 5, repeat: true }] }, { ...ok, steps: [{ from: '2026-12-01', amount: 1.5, repeat: true }] }, { ...ok, steps: [null] }]) assert.equal(B.validBudget(b), false, JSON.stringify(b));
});

// ---------- khoá app ----------
test('PIN: chỉ lưu mã băm, chờ lâu dần, không khoá ngoài', async () => {
  const m = new Map(); globalThis.localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  const K = await import('../js/lockstore.js');
  assert.equal(K.readLock(), null); assert.equal(await K.checkPin('000000'), true);
  await K.setPin('135790'); assert(!m.get(K.KEY).includes('135790'));
  const h1 = K.readLock().hash; assert.equal(await K.checkPin('135790'), true);
  K.writeLock({ grace: 300, face: 'AAAA' }); await K.setPin('135790');
  assert.notEqual(K.readLock().hash, h1); assert.equal(K.readLock().grace, 300); assert.equal(K.readLock().face, 'AAAA');
  for (let i = 1; i <= 4; i++) { assert.equal(await K.checkPin('111111'), false); assert.equal(K.waitLeft(), 0); }
  assert.equal(await K.checkPin('111111'), false); assert(K.waitLeft() > 28 && K.waitLeft() <= 30);
  assert.equal(await K.checkPin('135790'), false); assert.equal(K.readLock().fails, 5); // đang chờ thì không tính là lần sai
  K.writeLock({ until: Date.now() + 1e9 }); assert(K.waitLeft() <= 30); assert(K.waitLeft(Date.now() - 1e9) <= 30); // đồng hồ bị chỉnh
  K.writeLock({ until: 0 }); assert.equal(await K.checkPin('135790'), true); assert.equal(K.readLock().fails, 0);
  assert.deepEqual([4, 5, 6, 7, 8, 99].map(K.delayFor), [0, 30, 60, 300, 900, 900]);
  m.set(K.KEY, '{hỏng'); assert.equal(K.readLock(), null); m.set(K.KEY, '{"v":1}'); assert.equal(K.readLock(), null);
});
