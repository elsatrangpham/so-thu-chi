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
test('tiết kiệm: lãi suất, lãi dự kiến, tiến độ', async () => {
  const V = await import('../js/savings-logic.js');
  assert.deepEqual(['5,5', '5.5', '5', ' 12,25 % ', '0', '-1', 'abc', '5,5,5', ''].map(V.parseRate), [5.5, 5.5, 5, 12.25, null, null, null, null, null]);
  assert.equal(V.interest(100000000, 5.5, '2026-01-01', '2027-01-01'), 5500000);
  assert.equal(V.interest(100000000, 5.5, '2026-01-01', '2026-07-01'), 2727397); assert.equal(V.interest(100, 5, '2026-01-02', '2026-01-01'), 0);
  assert.equal(V.daysBetween('2028-02-01', '2028-03-01'), 29);
  const d = { principal: 1000000, rate: 6, open: '2026-01-01', due: '2026-04-11' };
  assert.deepEqual((({ days, gone, left, matured, pct }) => [days, gone, left, matured, pct])(V.depositInfo(d, '2026-02-20')), [100, 50, 50, false, 50]);
  const e = V.depositInfo(d, '2026-04-21'); assert.equal(e.matured, true); assert.equal(e.left, 0); assert.equal(e.over, 10); assert.equal(V.depositInfo(d, '2026-04-11').matured, true);
  const g = V.goalInfo([T('xfer', 300, '2026-01-02', 'a', { dst: 'g' }), T('xfer', 50, '2026-01-03', 'g', { dst: 'a' }), T('xfer', 9, '2026-01-01', 'a', { dst: 'g' })], [{ date: '2026-01-01', items: { g: 100 } }], 'g', 1000, '2026-01-05');
  assert.deepEqual([g.saved, g.in, g.out, g.left, g.pct], [350, 300, 50, 650, 35]);
  assert.equal(V.goalInfo([], [], 'g', 1000, '2026-01-05').saved, null);
});
test('tiết kiệm: sửa mốc đếm gộp một lần ghi, kiểm tra bản sao lưu', async () => {
  const V = await import('../js/savings-logic.js'); let n = 0;
  const cs = [{ id: 'c1', date: '2026-01-01', items: { a: 10, d: 0 }, kept: { d: 1, a: 2 } }, { id: 'c2', date: '2026-01-02', items: { d: 5 } }], E = V.countEdits(cs, () => 'n' + ++n);
  E.bump('2026-01-01', 'a', -4); E.drop('d'); E.set('2025-12-31', 'x', 7);
  assert.deepEqual(E.ops(), [['counts', 'put', { id: 'c1', date: '2026-01-01', items: { a: 6 }, kept: { a: 2 } }], ['counts', 'del', 'c2'], ['counts', 'put', { id: 'n1', date: '2025-12-31', items: { x: 7 } }]]);
  assert.equal(cs[0].items.a, 10);
  const base = { date: '2026-01-01', amount: 0 };
  assert.equal(V.validSaving({ kind: 'bank' }), true); assert.equal(V.validSaving({ kind: 'goal' }), false); assert.equal(V.validSaving({ kind: 'goal', goal: { target: 5, base } }), true);
  assert.equal(V.validSaving({ kind: 'deposit', deposit: { principal: 5, rate: 5.5, open: '2026-01-01', due: '2026-02-01', base } }), true); assert.equal(V.validSaving({ kind: 'deposit', deposit: { principal: 5, rate: 5.5, open: '2026-01-01', due: '2025-02-01', base } }), false);
});
test('đoán biểu tượng theo tên', async () => {
  const I = await import('../js/icons.js');
  for (const [n, k] of Object.entries({ 'Ăn uống': 'food', 'Cà phê': 'coffee', 'Di chuyển': 'moto', 'Hoá đơn': 'bill', 'Hoá đơn điện thoại': 'call', 'Hoá đơn điện': 'bolt', 'Hoá đơn nước': 'water', 'Hoá đơn gas': 'fire', 'Hoá đơn internet': 'wifi', 'Hoá đơn & Tiện ích': 'bill', 'Mua sắm': 'bag', 'Sức khoẻ': 'health', 'Giải trí': 'game', 'Gia đình': 'family', 'Giáo dục': 'study', 'Chi khác': 'dots', 'Các chi phí khác': 'dots', 'Lương': 'salary', 'Thưởng': 'star', 'Tiền lãi': 'trend', 'Thuê nhà': 'house', 'Nhà hàng': 'food', 'Vật nuôi': 'pet', 'Bảo hiểm': 'shield', 'Sửa & trang trí nhà': 'tool', 'Bảo dưỡng xe': 'tool', 'Quà tặng & Quyên góp': 'heart', 'Đồ gia dụng': 'sofa', 'Food & Beverage': 'food', 'Salary': 'salary', 'Medical Check-up': 'health', 'Đi chợ': 'market' })) assert.equal(I.guessCat(n), k, n);
  assert.equal(I.guessSrc('Momo', 'cash'), 'ewallet'); assert.equal(I.guessSrc('Vietcombank', 'other'), 'bank'); assert.equal(I.guessSrc('Thẻ tín dụng VIB', 'bank'), 'card'); assert.equal(I.guessSrc('abc', 'xyz'), 'other'); assert.equal(I.guessSrc('Du lịch Nhật', 'goal'), 'plane'); assert.equal(I.guessSrc('abc', 'goal'), 'target');
  assert.equal(I.catIcon({ name: 'Lương', icon: 'constructor' }), 'salary'); assert.equal(I.catIcon({ name: 'Lương', icon: 'pet' }), 'pet');
});
