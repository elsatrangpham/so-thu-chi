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
test('báo cáo: số dư tại một ngày', () => {
  const c = [{ date: '2026-12-31', items: { a: 700 } }, { date: '2026-11-30', items: { a: 1000, b: 5 } }];
  const tx = [T('out', 1, '2026-11-30', 'a'), T('out', 200, '2026-12-01', 'a'), T('xfer', 300, '2026-12-05', 'a', { dst: 'b' }), T('in', 50, '2027-01-01', 'a', { excl: true })];
  const at = (s, d) => L.balanceAt(tx, c, s, d);
  assert.equal(at('a', '2026-11-29'), null); assert.equal(at('a', '2026-11-30'), 1000); assert.equal(at('a', '2026-12-01'), 800);
  assert.equal(at('a', '2026-12-30'), 500); assert.equal(at('a', '2026-12-31'), 700); assert.equal(at('a', '2027-01-01'), 750);
  assert.equal(at('b', '2026-12-05'), 305); assert.equal(at('x', '2026-12-05'), null); assert.equal(L.balanceAt([], [{ date: '2026-01-01', items: { a: 0 } }], 'a', '2026-01-02'), 0);
  assert.equal(L.firstCount(c, 'a'), '2026-11-30'); assert.equal(L.firstCount(c, 'x'), null);
});
test('báo cáo: lọc nguồn và phần nằm ngoài tổng', () => {
  const p = L.periodOf('2026-12-22', 'month'), tx = [T('in', 10, '2026-12-01', 'a'), T('xfer', 4, '2026-12-02', 'a', { dst: 'b' }), T('xfer', 3, '2026-12-31', 'b', { dst: 'a' }), T('xfer', 9, '2027-01-01', 'a', { dst: 'b' }),
    T('out', 7, '2026-12-03', 'a', { excl: true }), T('in', 2, '2026-12-03', null, { excl: true }), T('lend', 8, '2026-12-03', 'a')];
  assert.deepEqual(L.outside(L.ofSource(tx, 'a'), p, 'a'), { xIn: 3, xOut: 4, exIn: 0, exOut: 7 });
  assert.deepEqual(L.outside(L.ofSource(tx, ''), p, ''), { xIn: 0, xOut: 0, exIn: 2, exOut: 7 });
  assert.equal(L.ofSource(tx, '?').length, 1); assert.equal(L.monthTotals(L.ofSource(tx, 'b'), p).in, 0);
});
test('báo cáo: so với các kỳ trước', () => {
  const m = d => L.periodOf(d, 'month'), tx = [T('out', 300, '2026-09-10', 'a', { cat: 'x' }), T('out', 999, '2026-10-31', 'a', { cat: 'x' }), T('out', 60, '2026-11-01', 'a', { cat: 'y' }), T('out', 200, '2026-12-05', 'a', { cat: 'x' }), T('out', 50, '2026-12-30', 'a', { cat: 'x' })];
  let v = L.versus(tx, m('2026-12-22'), '2026-12-22');
  assert.equal(v.partial, true); assert.equal(v.days, 22); assert.equal(v.n, 3); assert.equal(v.cur.out, 200); assert.equal(v.avg.out, 120); assert.equal(v.avg.cats.out.get('x'), 100);
  v = L.versus(tx, m('2026-12-22'), '2027-01-05'); assert.equal(v.partial, false); assert.equal(v.days, 31); assert.equal(v.cur.out, 250); assert.equal(v.avg.out, 453);
  assert.equal(L.versus(tx, m('2026-10-01'), '2027-01-05').n, 1); assert.equal(L.versus(tx, m('2026-09-01'), '2027-01-05').n, 0);
  assert.equal(L.versus(tx, m('2027-02-01'), '2027-01-05'), null); assert.equal(L.versus([], m('2026-12-01'), '2026-12-22').n, 0); assert.equal(L.versus(tx, L.periodOf('', 'all'), '2026-12-22').n, 0);
  // tháng 3 đã qua 30 ngày: tháng 2 ngắn hơn thì lấy trọn, không lấn sang tháng 3
  v = L.versus([T('out', 7, '2027-02-28', 'a'), T('out', 100, '2027-03-01', 'a')], m('2027-03-30'), '2027-03-30'); assert.equal(v.n, 1); assert.equal(v.avg.out, 7);
  v = L.versus([T('out', 7, '2028-02-29', 'a'), T('out', 9, '2028-03-31', 'a')], m('2028-03-31'), '2028-03-31'); assert.equal(v.partial, false); assert.equal(v.avg.out, 7); assert.equal(v.cur.out, 9);
});
test('báo cáo: chia cột', () => {
  const b = (f, t) => { const l = L.buckets(f, t); return [l[0].unit, l.length, l[0].from, l.at(-1).to]; };
  assert.deepEqual(b('2026-12-01', '2026-12-10'), ['day', 10, '2026-12-01', '2026-12-10']);
  assert.deepEqual(b('2026-12-20', '2027-01-20'), ['week', 6, '2026-12-14', '2027-01-24']);
  assert.deepEqual(b('2026-01-01', '2026-12-31'), ['month', 12, '2026-01-01', '2026-12-31']);
  assert.deepEqual(b('2024-07-01', '2026-12-31').slice(0, 2), ['quarter', 10]);
  assert.deepEqual(b('1990-01-01', '2026-12-31'), ['year', 12, '2015-01-01', '2026-12-31']);
  assert.equal(L.buckets('2026-12-22', '2026-12-22').length, 1);
});
test('báo cáo: tên kỳ tháng', () => { assert.equal(L.monthName('2026-12'), 'Tháng 12/2026'); assert.equal(L.periodOf('2026-07-09', 'month').label, 'Tháng 7/2026'); });
test('số dư theo ngày cho sổ', () => {
  const counts = [{ date: '2026-12-10', items: { a: 1000 } }, { date: '2026-12-15', items: { a: 500, b: 200 } }, { date: '2026-12-20', items: { a: 90 } }];
  const tx = [T('out', 7, '2026-12-10', 'a'), T('out', 100, '2026-12-11', 'a'), T('xfer', 50, '2026-12-16', 'a', { dst: 'b' }), T('in', 30, '2026-12-16', null),
    T('borrow', 5, '2026-12-20', 'a'), T('in', 11, '2026-12-21', 'a'), T('out', 1, '2026-12-01', 'b')];
  assert.equal(L.balanceAt(tx, counts, 'a', '2026-12-09'), null); assert.equal(L.balanceAt(tx, counts, 'a', '2026-12-10'), 1000);
  assert.equal(L.balanceAt(tx, counts, 'a', '2026-12-14'), 900); assert.equal(L.balanceAt(tx, counts, 'a', '2026-12-20'), 90); assert.equal(L.balanceAt(tx, counts, 'a', '2026-12-31'), 101);
  const days = Array.from({ length: 31 }, (_, i) => L.addDays('2026-12-01', i)), on = L.balancesOn(tx, counts, ['a', 'b'], days.toReversed());
  for (const d of days) { const v = ['a', 'b'].map(s => L.balanceAt(tx, counts, s, d)).filter(x => x !== null); assert.equal(on.get(d), v.length ? v.reduce((x, y) => x + y) : null, d); }
  assert.equal(on.get('2026-12-16'), 700); assert.equal(on.get('2026-12-09'), null);
  assert.equal(L.balancesOn(tx, counts, ['a'], ['2026-12-31']).get('2026-12-31'), 101);
});
test('bộ lọc kỹ', () => {
  const l = [T('out', 10, 'd', 'a', { cat: 'x', note: 'Phở', person: 'An' }), T('in', 20, 'd', 'a', { cat: 'y', excl: true }), T('lend', 30, 'd', 'a', { person: ' an ' }), T('xfer', 40, 'd', 'a')];
  const n = f => l.filter(L.txMatch(f)).map(t => t.amount);
  assert.deepEqual(n({}), [10, 20, 30, 40]); assert.deepEqual(n({ type: 'debt' }), [30]); assert.deepEqual(n({ min: 20, max: 30 }), [20, 30]); assert.deepEqual(n({ person: 'AN' }), [10, 30]);
  assert.deepEqual(n({ cat: 'x', note: 'phở' }), [10]); assert.deepEqual(n({ excl: true }), [20]); assert.deepEqual(n({ max: 0 }), []);
});
test('sửa nhiều khoản', () => {
  const l = [T('out', 1, 'd', null, { id: '1', cat: 'x' }), T('in', 1, 'd', 'a', { id: '2', cat: 'y' }), T('xfer', 1, 'd', 'a', { id: '3', dst: 'b' }), T('xfer', 1, 'd', null, { id: '4', dst: 'b' }), T('lend', 1, 'd', 'b', { id: '5' }), T('collect', 1, 'd', 'b', { id: '6', loan: '5' })];
  let r = L.bulkSource(l, 'a'); assert.deepEqual([r.put.map(t => t.id), r.same, r.skip], [['1', '4', '5', '6'], 1, 1]); assert.equal(r.put[1].src, 'a'); assert.equal(r.put[1].dst, 'b'); assert.equal(r.put[3].loan, '5');
  r = L.bulkSource(l, 'b'); assert.equal(r.skip, 2); assert(r.put.every(t => t.type !== 'xfer')); // không tạo khoản chuyển từ b sang b
  r = L.bulkSource(l, null); assert.deepEqual([r.put.map(t => t.id), r.same, r.skip], [['2', '5', '6'], 1, 2]);
  r = L.bulkCat(l, { id: 'z', kind: 'out' }); assert.deepEqual([r.put.map(t => t.cat), r.skip], [['z'], 5]);
  r = L.bulkExcl(l, true); assert.deepEqual([r.put.length, r.skip], [2, 4]); assert.equal(L.bulkExcl(l, false).same, 2);
  r = L.bulkDelete(l, new Set(['5', '1'])); assert.deepEqual([r.n, r.linked], [2, 1]);
  const m = new Map(l.map(t => [t.id, t])), run = ops => { for (const [, op, v] of ops) op === 'put' ? m.set(v.id, v) : m.delete(v); };
  run(r.ops); assert.equal(m.size, 4); assert(!('loan' in m.get('6'))); run(r.undo); assert.equal(m.size, 6); assert.equal(m.get('6').loan, '5');
  assert.equal(L.bulkDelete(l, new Set(['5', '6'])).linked, 0);
});
test('tên tháng', () => { assert.equal(L.monthName('2026-12'), 'Tháng 12/2026'); assert.equal(L.periodOf('2026-02-15', 'month').label, 'Tháng 2/2026'); });
test('máy tính trong ô số tiền', () => {
  assert.equal(L.calcText('50000+20000'), '50.000+20.000'); assert.equal(L.calcText('-50.000 đ'), '50.000'); assert.equal(L.calcText('5+*3/0012'), '5×3÷12');
  for (const [s, v] of [['50.000+20.000×3', 110000], ['100.000÷3', 33333], ['100.000÷3×3', 100000], ['5÷2', 3], ['10−4−3', 3], ['100−10÷4+1', 99], ['7', 7], ['1.000.000÷7×7', 1000000]]) assert.equal(L.calc(s).value, v, s);
  for (const s of ['', '5+', '5+3×']) assert.equal(L.calc(s).part, true, s);
  assert.match(L.calc('5÷0').error, /chia/); assert.match(L.calc('5÷0×2').error, /chia/); assert.match(L.calc('5−5').error, /lớn hơn 0/); assert.match(L.calc('5−8').error, /lớn hơn 0/);
  assert.match(L.calc('9.999.999.999.999×9.999.999.999.999').error, /quá lớn/);
});
test('định kỳ kết thúc và xem trước', () => {
  const r = { start: '2026-10-31', every: 1, unit: 'month', done: 0 };
  assert.equal(L.recurEnded(r), false); assert.deepEqual(L.recurNext(r, 5), ['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28']);
  assert.deepEqual(L.recurNext({ ...r, times: 3, done: 1 }, 5), ['2026-11-30', '2026-12-31']); assert.equal(L.recurEnded({ ...r, times: 3, done: 3 }), true);
  assert.deepEqual(L.recurNext({ ...r, until: '2026-12-31' }, 5).length, 3); assert.deepEqual(L.recurNext({ ...r, until: '2026-12-30' }, 5).length, 2);
  assert.equal(L.recurOverdue(r, '2026-12-22'), 2); assert.equal(L.recurOverdue({ ...r, times: 1 }, '2026-12-22'), 1); assert.equal(L.recurOverdue({ ...r, unit: 'day', start: '2020-01-01' }, '2026-12-22'), 100);
});
test('vay nợ từng khoản, tổng theo người không đổi', () => {
  const l = [T('lend', 500, '2026-01-01', 'a', { id: '1', person: 'An' }), T('lend', 300, '2026-02-01', 'a', { id: '2', person: 'an ' }), T('collect', 200, '2026-03-01', 'a', { id: '3', person: 'An', loan: '1' }),
    T('collect', 350, '2026-03-02', 'a', { id: '4', person: 'An', loan: '2' }), T('collect', 50, '2026-03-03', 'a', { id: '5', person: 'An' }), T('collect', 10, '2026-03-04', 'a', { id: '6', person: 'An', loan: 'mất' }),
    T('repay', 7, '2026-03-05', 'a', { id: '7', person: 'An', loan: '1' }), T('out', 9, '2026-03-06', 'a', { id: '8', person: 'Bình' })];
  const ds = L.debts(l); assert.equal(ds.length, 1);
  const p = ds[0], x = L.loansOf(p.txns, 'lend'), y = L.loansOf(p.txns, 'borrow');
  assert.deepEqual(x.loans.map(o => [o.t.id, o.paid, o.left]), [['1', 200, 300], ['2', 350, -50]]); assert.deepEqual(x.loose.map(t => t.id), ['5', '6']);
  assert.equal(x.loans.reduce((a, o) => a + o.left, 0) - x.looseSum, p.theyOwe); assert.equal(y.loose.length, 1); assert.equal(-y.looseSum, p.iOwe);
  assert.equal(L.linkOk({ type: 'collect', person: 'Bình' }, l[0]), false); assert.deepEqual(L.people(l), ['Bình', 'An']);

// ---------- ngân sách theo kỳ ----------
});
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
