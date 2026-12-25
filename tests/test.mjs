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
  assert.deepEqual([...n], [['a', 6], ['b', -5]]);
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
  assert.equal(L.calcText('50000+20000'), '50.000 + 20.000'); assert.equal(L.calcText('-50.000 đ'), '50.000'); assert.equal(L.calcText('5+*3/0012'), '5 × 3 ÷ 12'); assert.equal(L.calcText('5+'), '5 +');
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
  assert.deepEqual(x.loans.map(o => [o.t.id, o.due]), [['1', 190], ['2', 0]]); // chưa rõ 60 + trả dư 50 trừ vào khoản cũ
  const nhieu = L.loansOf([T('lend', 100, '2026-02-01', 'a', { id: 'moi', person: 'C' }), T('lend', 100, '2026-01-01', 'a', { id: 'cu', person: 'C' }), T('collect', 130, '2026-03-01', 'a', { id: 'tra', person: 'C' })], 'lend');
  assert.deepEqual(nhieu.loans.map(o => [o.t.id, o.due]), [['moi', 70], ['cu', 0]]);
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
  assert.deepEqual(E.ops(), [['counts', 'put', { id: 'c1', date: '2026-01-01', items: { a: 6 }, kept: { a: 2 }, auto: { a: { v: 6, g: 'n1' } } }], ['counts', 'del', 'c2'], ['counts', 'put', { id: 'n2', date: '2025-12-31', items: { x: 7 } }]]);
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

// ---------- nhập, xuất CSV và nhắc đếm ----------
const HEAD = 'Id,Date,Category,Amount,Currency,Wallet,Note,With,Event,Exclude from report,Members\n';
const TAB = 'Id\tDate\tCategory\tAmount\tCurrency\tNote\tWallet\r\n';
const run = (text, o = {}) => {
  const d = C.parseCSV(text), map = C.guessColumns(d.head), cats = [...new Set(d.rows.map(r => r[map.cat]))];
  const g = C.guessDateOrder(d.rows.map(r => r[map.date]));
  return { d, map, ...C.build(d.rows, { map, order: g.order, kinds: Object.fromEntries(cats.map(c => [c, C.guessKind(c) || 'sign'])), wallets: {}, lines: d.lines, bad: d.bad, ...o }) };
};
const net = l => l.map(t => [t.type, t.amount]);
test('L1 tổng xem trước bằng tổng báo cáo, L2 điều chỉnh số dư', () => {
  const r = run(HEAD + '1,12/15/2026,Food,-50000,VND,A,,,,,\n2,12/03/2026,Salary,15000000,VND,A,,,,,\n3,12/01/2026,Other Income,785852,VND,A,Điều chỉnh số dư,,,,\n4,12/05/2026,Outgoing Transfer,-1000000,VND,A,,,,true,\n5,12/05/2026,Incoming Transfer,1000000,VND,B,,,,true,\n');
  const adj = r.txns.filter(t => C.adjustHint(t) === 'sure');
  assert.deepEqual(adj.map(t => t.amount), [785852]);
  const all = L.periodOf('2026-12-01', 'all'), l = C.assemble(r.txns, { excl: new Set(adj.map(t => t.key)) }), t = L.monthTotals(l, all);
  assert.equal(t.in, 15000000); assert.equal(t.out, 50000);
  assert.equal(L.monthTotals(C.assemble(r.txns), all).in, 15785852);
  const h = (note, catName = 'Khác') => C.adjustHint({ type: 'out', note, catName });
  for (const s of ['Adjust Balance', 'adjustment balance', 'Điều chỉnh số dư ví', 'Initial balance', 'Số dư ban đầu', 'cân bằng số dư']) assert.equal(h(s), 'sure', s);
  for (const s of ['giày New Balance', 'tiền chênh lệch', 'phí dịch vụ của ngân hàng khi điều chỉnh số dư tối thiểu']) assert.equal(h(s), 'maybe', s);
  assert.equal(h('Phở sáng'), null); assert.equal(h('', 'Điều chỉnh số dư'), 'sure');
});
test('L3 giữ With, chép Event và Members vào ghi chú, khoá không đổi', () => {
  const t = HEAD + '1,12/15/2026,Food,-50000,VND,A,Phở,Lan,Đà Lạt,,Hoa\n';
  const a = run(t).txns[0], b = run(t, { extra: [{ i: 8, name: 'Event' }, { i: 10, name: 'Members' }] }).txns[0];
  assert.equal(a.person, 'Lan'); assert.equal(a.note, 'Phở'); assert.equal(b.note, 'Phở · Event: Đà Lạt · Members: Hoa'); assert.equal(a.key, b.key);
  assert.equal(a.key, '["2026-12-15",-50000,"Food","Phở","A"]#1'); // đúng khoá của bản cũ
});
test('L4 đoán tên từ ghi chú', () => {
  for (const [k, v] of Object.entries({ 'Minh mượn': 'Minh', 'lan mượn': 'lan', 'Cho Minh vay 2tr': 'Minh', 'trả nợ anh Tuấn': 'anh Tuấn', 'thu nợ chị Hoa tháng 12': 'chị Hoa', 'cho mượn': '', '': '', 'Thu trả tiền': 'Thu', 'vay đóng học phí cho con gái': '', 'Trả tiền Hương 500k': 'Hương' })) assert.equal(C.nameFromNote(k), v, k);
});
test('L5 nhóm không tính báo cáo vẫn theo dấu', () => {
  const r = run(HEAD + '1,12/16/2026,Chuyển tiền,700000,VND,A,,,,,\n2,12/17/2026,Uncategorized,300000,VND,A,,,,,\n3,12/18/2026,Uncategorized,-20000,VND,A,,,,,\n', { kinds: { 'Chuyển tiền': 'excl', Uncategorized: 'excl' } });
  assert.deepEqual(net(r.txns), [['in', 700000], ['in', 300000], ['out', 20000]]); assert(r.txns.every(t => t.excl));
  assert.equal(run(HEAD + '1,12/16/2026,Cho vay,700000,VND,A,,,,,\n2,12/16/2026,Food,-1,VND,A,,,,,\n').issues.length, 1); // dấu ngược với loại
});
test('L6 UTF-16 không có BOM', () => {
  const s = TAB + '1\t15/12/2026\tĂn uống\t-50000\tVND\tPhở Đặc Biệt\tVí chính\r\n', le = Buffer.from(s, 'utf16le'), be = Buffer.from(le).swap16();
  assert.equal(C.decode(new Uint8Array(le)), s); assert.equal(C.decode(new Uint8Array(be)), s); assert.equal(C.decode(new TextEncoder().encode(s)), s);
});
test('L7 kiểu ngày không chắc', () => {
  assert.equal(C.guessDateOrder(['12/03/2026', '12/05/2026']).sure, false);
  assert.equal(C.guessDateOrder(['05/05/2026']).sure, true); // hai cách đọc ra cùng một ngày
  const m = C.guessDateOrder(['15/12/2026', '12/16/2026', '01/02/2026']); assert.equal(m.sure, false); assert.equal(m.mixed, true);
});
test('L8 ghép chuyển tiền', () => {
  const T8 = l => run(HEAD + l.map(([d, a, w], i) => `${i},${d},${a < 0 ? 'Outgoing' : 'Incoming'} Transfer,${a},VND,${w},n${w},,,,`).join('\n'), { wallets: { A: 'a', B: 'b', C: 'c', D: '' }, order: 'mdy' }).txns;
  const p = l => { const t = T8(l), r = C.pairTransfers(t); return [r.pairs.length, r.unsure.length, r.noSource.length, r.single.length]; };
  assert.deepEqual(p([['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'B']]), [1, 0, 0, 0]);
  assert.deepEqual(p([['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'B'], ['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'B']]), [2, 0, 0, 0]);
  assert.deepEqual(p([['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'B'], ['12/15/2026', 10, 'C']]), [0, 3, 0, 0]);
  assert.deepEqual(p([['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'D']]), [0, 0, 1, 0]);
  assert.deepEqual(p([['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'A'], ['12/16/2026', -9, 'A']]), [0, 0, 0, 3]);
  const t = T8([['12/15/2026', -10, 'A'], ['12/15/2026', 10, 'B']]), pairs = C.pairTransfers(t).pairs, [x, ...rest] = C.assemble(t, { pairs });
  assert.equal(rest.length, 0); assert.deepEqual([x.type, x.src, x.dst, x.amount, x.excl, x.note], ['xfer', 'a', 'b', 10, false, 'nA · nB']);
  assert(!('line' in x) && !('wallet' in x));
  const again = C.build(...[C.parseCSV(HEAD + '1,12/15/2026,Outgoing Transfer,-10,VND,A,nA,,,,\n2,12/15/2026,Incoming Transfer,10,VND,B,nB,,,,')].flatMap(d => [d.rows, { map: C.guessColumns(d.head), order: 'mdy', kinds: {}, wallets: {}, seen: new Set([x.key, x.key2]) }]));
  assert.equal(again.dup, 2); assert.equal(again.txns.length, 0);
  assert.equal(C.assemble(t, { pairs, skip: new Set([t[0].key]) })[0].type, 'in'); // bỏ một vế thì không ghép
});
test('L9 nghi trùng và mã giao dịch', () => {
  const file = (id, cat, note, amt = -50000) => TAB + `${id}\t15/12/2026\t${cat}\t${amt}\tVND\t${note}\tW\r\n`;
  const first = C.assemble(run(file('70000001', 'Food', 'pho')).txns).map((t, i) => ({ ...t, id: 'x' + i }));
  assert.equal(first[0].ext, '70000001');
  const ids = new Map([[first[0].ext, first[0]]]), seen = new Set(first.map(t => t.key));
  assert.equal(run(file('70000001', 'Ăn uống', 'phở sửa'), { seen, seenIds: ids }).dup, 1);
  const r = run(file('70000001', 'Food', 'pho', -60000), { seen, seenIds: ids }); assert.equal(C.suspects(r.txns, first, r)[0].byId, true);
  assert.equal(run(file('1', 'Food', 'pho')).txns[0].ext, undefined); // số thứ tự không phải mã
  const two = run(TAB + '1\t15/12/2026\tFood\t-50000\tVND\tpho sua\tW\r\n2\t15/12/2026\tCafe\t-50000\tVND\tsữa\tW\r\n3\t15/12/2026\tLương\t50000\tVND\t\tW\r\n', { seen });
  const s = C.suspects(two.txns, first, two); assert.deepEqual(s.map(x => [x.i, x.old.id]).length, 1); // một khoản cũ chỉ khớp một dòng, thu không khớp chi
  // dòng giống hệt đã được bỏ qua thì không làm dòng khác bị nghi oan
  const three = run(TAB + '1\t15/12/2026\tFood\t-50000\tVND\tpho\tW\r\n2\t15/12/2026\tCafe\t-50000\tVND\tsữa\tW\r\n', { seen });
  assert.equal(three.dup, 1); assert.equal(C.suspects(three.txns, first, three).length, 0);
  assert(!C.goodIds(['100001', '100002', '100003'])); assert(C.goodIds(['100001', '100007', '100003'])); assert(!C.goodIds(['abcdef', 'abcdef']));
});
test('L10 ghi chú xuống dòng và ngoặc kép lệch', () => {
  const r = run(TAB + '1\t15/12/2026\tĂn\t-50000\tVND\tDòng một\nDòng hai\tVí\r\n2\t16/12/2026\tĂn\t-60000\tVND\t"Quán ngon" cô Ba\tVí\r\n3\t17/12/2026\tĂn\t-70000\tVND\tmàn 24" cũ\tVí\r\n4\t18/12/2026\tĂn\t-80000\tVND\t"chưa đóng\tVí\r\n5\t19/12/2026\tĂn\t-90000\tVND\t"Quán"\tVí\r\n6\t20/12/2026\tĂn\t-1000\tVND\t"a ""b""\nc"\tVí\r\n7\t21/12/2026\tĂn\t-2000\tVND\t"mở nữa\tVí');
  assert.deepEqual(r.txns.map(t => t.amount), [50000, 60000, 70000, 80000, 90000, 1000, 2000]);
  assert.deepEqual(r.txns.map(t => t.note), ['Dòng một\nDòng hai', '"Quán ngon" cô Ba', 'màn 24" cũ', '"chưa đóng', 'Quán', 'a "b"\nc', '"mở nữa']);
  assert(r.txns.every(t => t.wallet === 'Ví')); assert.deepEqual(r.d.issues.map(x => r.d.lines[x.i]), [2, 6, 10]);
  const c = run(HEAD + '1,12/15/2026,Food,-50000,VND,Ví,phở, bún,Lan,,,\n2,12/16/2026,Food,-50,000,VND,Ví,phở,,,,\n3,12/17/2026,Food,-7000,VND,Ví,ok,,,,\n');
  assert.deepEqual(c.txns.map(t => [t.amount, t.note, t.person]), [[50000, 'phở, bún', 'Lan'], [7000, 'ok', '']]); assert.equal(c.errors[0].line, 3); assert.equal(c.d.issues.length, 1);
  const last = run('Id,Date,Category,Amount,Wallet,Note\n1,12/15/2026,Food,-5000,W,một\nhai\n2,12/16/2026,Food,-6000,W,x\n');
  assert.deepEqual(last.txns.map(t => t.note), ['một\nhai', 'x']);
});
test('L11 số viết tắt và số lạ', () => {
  for (const [k, v] of [['1.5E7', 15000000], ['-1.2E+7', -12000000], ['1,25e+08', 125000000], ['1.5M', null], ['5k', null], ['$5', null], ['5 USD', null], ['50.000 VNĐ', 50000], ['50 000 đồng', 50000]]) assert.equal(C.parseAmount(k), v, k);
  assert.equal(run(HEAD + '1,12/15/2026,Food,-1.23E+08,VND,W,,,,,').issues.length, 1);
});
test('L12 nhắc đếm từng nguồn', () => {
  const S = (id, x = {}) => ({ id, name: id, kind: 'cash', ...x }), c = (date, items) => ({ date, items }), due = (cs, ss) => L.countDue(5, cs, '2026-12-22', null, ss), left = (cs, ss) => L.countLeft('2026-12-05', cs, ss).map(s => s.id);
  const nov = c('2026-11-05', { a: 1, b: 1 });
  assert.equal(due([nov, c('2026-12-20', { m: 9 })], [S('a'), S('b'), S('m')]), '2026-12-05'); // thêm Momo không tắt nhắc
  assert.deepEqual(left([nov, c('2026-12-06', { a: 1 })], [S('a'), S('b'), S('m')]), ['b']);
  assert.equal(due([nov, c('2026-12-06', { a: 1 }), c('2026-12-07', { b: 1 })], [S('a'), S('b')]), null);
  assert.equal(due([nov, c('2026-12-06', { a: 1 })], [S('a'), S('b', { hidden: true })]), null);
  assert.equal(due([nov, c('2026-12-06', { a: 1 })], [S('a'), S('b', { kind: 'goal' })]), null); assert.equal(due([nov, c('2026-12-06', { a: 1 })], [S('a'), S('b', { kind: 'deposit' })]), null);
  assert.equal(due([c('2026-12-20', { a: 1 })], [S('a')]), null); // nguồn đầu tiên thêm sau hạn
  assert.equal(due([], [S('a')]), '2026-12-05'); // chưa đếm lần nào
});
test('L13, T7 file của app xuất ra nhập lại được', () => {
  const l = [T('in', 10, '2026-12-01', 'a', { cat: 'l', note: 'x "y", z\nw', person: 'An' }), T('out', 20, '2026-12-02', 'a', { cat: 'v', excl: true }), T('xfer', 30, '2026-12-03', 'a', { dst: 'b' }), T('xfer', 35, '2026-12-03', 'a', { dst: 'zz' }),
    ...['lend', 'borrow', 'collect', 'repay'].map((k, i) => T(k, 40 + i, '2026-12-04', 'b', { person: 'Thu' }))];
  const text = C.toCSV(l, { src: id => ({ a: 'Tiền mặt', b: 'Bank', zz: 'Nguồn đã xoá' })[id], cat: id => ({ l: 'Lương', v: 'Cho vay' })[id] }), d = C.parseCSV(text);
  assert.equal(d.head.at(-1), 'Không tính vào báo cáo'); assert(C.isOwn(d.head)); assert.equal(d.rows[1].at(-1), 'Có');
  const r = C.build(d.rows, { map: C.guessColumns(d.head), order: 'dmy', kinds: { Lương: 'sign', 'Cho vay': 'sign' }, wallets: { 'Tiền mặt': 'a', Bank: 'b', 'Nguồn đã xoá': '' } });
  assert.deepEqual(r.txns.map(t => [t.type, t.amount, t.src, t.dst ?? null, t.excl]), [['in', 10, 'a', null, false], ['out', 20, 'a', null, true], ['xfer', 30, 'a', 'b', false], ['out', 35, 'a', null, true], ['in', 35, null, null, true], ['lend', 40, 'b', null, false], ['borrow', 41, 'b', null, false], ['collect', 42, 'b', null, false], ['repay', 43, 'b', null, false]]);
  assert.equal(r.txns[0].note, 'x "y", z\nw'); assert.equal(r.txns[0].person, 'An'); assert.equal(r.errors.length + r.issues.length, 0);
  assert.equal(C.suspects(r.txns, l.map((t, i) => ({ ...t, id: 'o' + i }))).length, 9); // khoản chuyển tách đôi khớp cả hai vế
});
test('file 10.000 dòng', () => {
  let s = HEAD; for (let i = 0; i < 10000; i++) s += `${i},${i % 12 + 1}/${i % 28 + 1}/2025,Nhóm ${i % 9},${i % 7 ? '-' : ''}${1000 + i % 50}000,VND,W,"ghi, ${i}",,,,\n`;
  const t0 = Date.now(), r = run(s), old = C.assemble(r.txns).map((t, i) => ({ ...t, id: 'o' + i, key: 'k' + i }));
  assert.equal(r.txns.length, 10000); assert.equal(C.suspects(r.txns, old).length, 10000); assert(Date.now() - t0 < 3000, 'chậm ' + (Date.now() - t0));
});
test('tên kỳ tháng', () => assert.equal(L.periodOf('2026-12-22', 'month').label, 'Tháng 12/2026'));
test('tên trong ghi chú tự động của Money Lover', () => {
  for (const [n, t, v] of [['Cô Bình 💐 trả nợ', 'collect', 'Cô Bình'], ['Anh Hai ❤️ trả nợ', 'collect', 'Anh Hai'], ['Hoa Lớp Trưởng (Tổ 2) 🥟 trả nợ', 'collect', 'Hoa Lớp Trưởng (Tổ 2)'], ['Lan ❤️ trả nợ tiền vở', 'collect', 'Lan'], ['Trả cho Mèo Mun 🐱', 'repay', 'Mèo Mun'],
    ['Ai đó trả nợ', 'collect', ''], ['Trả cho ai đó', 'repay', ''], ['Mua gạo', 'lend', null], ['Tiền trả nợ', 'collect', null], ['trả nợ', 'collect', null], ['Lan trả nợ', 'lend', null]]) assert.equal(C.autoName(n, t), v, n);
});
test('máy tính: số âm, số dán có phần lẻ', () => {
  assert.equal(L.calcText('-50000+20000', true), '−50.000 + 20.000'); assert.equal(L.calc('−50.000 + 20.000', true).value, -30000); assert.equal(L.calc('5−5', true).value, 0); assert.equal(L.calcText('-', true), '−');
  assert.equal(L.calcText('1,5*100000'), '15 × 100.000'); assert.equal(L.calcText(','), ''); // ô tiền không có phím dấu phẩy
  for (const [a, b] of [['1250000,5', '1250001'], ['1250000,00', '1250000'], ['100.000 × 1,5', '150000'], ['10 ÷ 2,5', '4'], ['1,5 +', '2+'], ['0,4', '0'], ['45.000', '45.000']]) assert.equal(L.noFraction(a), b, a);
  assert.equal(L.noFraction('-20000,5', true), '-20001'); assert.equal(L.calc('10.000 ÷ 3').value, 3333);
  assert.equal(L.hasOp('−5'), false); assert.equal(L.hasOp('−5 + 1'), true); assert.equal(L.calcTrim('45.000 +'), '45.000'); assert.equal(L.calcTrim('−'), '−');
  for (const [a, b] of [['1,250,000.00', '1250000,00'], ['1.250.000,5 đ', '1250000,5'], ['1.250.000', '1250000'], ['45,000', '45000'], ['1.5', '1,5'], ['-20.000', '-20000'], ['45.000 + 30.000', '45000+30000'], ['45.000.', '45000']]) assert.equal(L.pasteText(a), b, a);
});
test('số gợi ý: đúng nhóm trước, cùng loại sau, gần đây nặng điểm hơn', () => {
  const now = '2026-12-23', X = (amount, cat, date, type = 'out') => ({ type, amount, cat, date });
  const l = [X(35, 'an', '2026-12-20'), X(35, 'an', '2026-12-19'), X(50, 'an', '2026-12-18'), X(99, 'xe', '2026-12-18'), X(99, 'xe', '2026-12-18'), X(99, 'xe', '2026-12-18'), X(7, 'an', '2020-01-01'), X(7, 'an', '2020-01-01'), X(1000, 'l', '2026-12-18', 'in'), X(13, 'adj-out', now)];
  assert.deepEqual(L.amountHints(l, { type: 'out' }, now), [99, 35, 50, 7]); assert.deepEqual(L.amountHints(l, { type: 'out', cat: 'an' }, now), [35, 50, 7, 99]); assert.deepEqual(L.amountHints(l, { type: 'xfer' }, now), []); assert.equal(L.amountHints(l, { type: 'out' }, now, 2).length, 2);
});
test('ai đang nợ bao nhiêu, không tính khoản đang sửa', () => {
  const X = (id, type, amount, person) => ({ id, type, amount, person, date: '2026-12-01' }), l = [X('1', 'lend', 100, 'An'), X('2', 'collect', 40, 'an'), X('3', 'lend', 90, 'Bình'), X('4', 'borrow', 70, 'An')];
  assert.deepEqual(L.owedBy(l, 'collect').map(p => [p.name, p.left]), [['Bình', 90], ['An', 60]]); assert.deepEqual(L.owedBy(l, 'collect', '2').map(p => p.left), [100, 90]); assert.deepEqual(L.owedBy(l, 'repay').map(p => p.left), [70]);
});
test('sửa số đếm theo khoản: trả lại đúng dù bỏ theo thứ tự nào, không đụng số đã đếm lại', async () => {
  const V = await import('../js/savings-logic.js'), D = '2026-12-23'; let n = 0, cs = [{ id: 'c', date: D, items: { a: 100, b: 9 } }];
  const go = fn => { const E = V.countEdits(cs, () => 'g' + ++n), r = fn(E); for (const [, , c] of E.ops()) cs = cs.map(x => x.id === c.id ? c : x); return r; }, v = () => cs[0].items.a;
  const x = go(E => E.bump(D, 'a', -10)), y = go(E => E.bump(D, 'a', -5)); assert.equal(v(), 85); assert.equal(x.g, y.g);
  assert.deepEqual(go(E => V.takeBack(E, [x])), []); assert.equal(v(), 95); // bỏ khoản ghi trước vẫn trả đúng
  cs = [{ ...cs[0], items: { ...cs[0].items, a: 50 } }]; // đếm lại
  assert.equal(V.bumpHolds(cs[0], y), false); assert.deepEqual(go(E => V.takeBack(E, [y])), [y]); assert.equal(v(), 50);
  const z = go(E => E.bump(D, 'a', 7)); assert.notEqual(z.g, y.g); assert.deepEqual(go(E => V.takeBack(E, [y, z])), [y]); assert.equal(v(), 50); assert.equal(cs[0].items.b, 9);
  assert.deepEqual(go(E => V.takeBack(E, [{ date: D, src: 'a', by: 0 }, { date: '2020-01-01', src: 'a', by: 5, g: 'g1' }])), []); assert.equal(v(), 50);
  assert.deepEqual(go(E => V.takeBack(E, [{ date: D, src: 'b', by: 4, now: 9 }])), []); assert.equal(cs[0].items.b, 5); // bản ghi cũ của sổ tiết kiệm
  assert.equal(V.validCounted(undefined), true); assert.equal(V.validCounted([x, { date: D, src: 'a', by: 0 }]), true); assert.equal(V.validCounted([{ src: 'a' }]), false); assert.equal(V.validCounted({}), false);
  assert.equal(V.validAuto(undefined), true); assert.equal(V.validAuto(cs[0].auto), true); assert.equal(V.validAuto({ a: 5 }), false);

});
test('kỳ hạn tiết kiệm: cuối tháng, năm nhuận, đoán lại kỳ hạn', async () => {
  const V = await import('../js/savings-logic.js');
  assert.deepEqual(V.TERMS.map(m => V.dueAfter('2027-08-31', m)), ['2027-09-30', '2027-11-30', '2028-02-29', '2028-08-31', '2029-08-31']);
  assert.equal(V.dueAfter('2028-02-29', 12), '2029-02-28'); assert.equal(V.dueAfter('2026-12-23', '6'), '2027-06-23');
  assert.equal(V.dueAfter('', 6), ''); assert.equal(V.dueAfter('2026-12-23', ''), '');
  for (const m of V.TERMS) assert.equal(V.termOf('2026-01-31', V.dueAfter('2026-01-31', m)), m);
  assert.equal(V.termOf('2026-01-31', '2026-03-01'), null); assert.equal(V.termOf('2026-01-31', ''), null); assert.equal(V.termOf('', ''), null);
});
test('nhập CSV: khi nào cột được coi là chắc chắn', () => {
  const H = ['Id', 'Ngày', 'Nhóm', 'Số tiền', 'Đơn vị tiền tệ', 'Ghi chú', 'Ví'], R = [['1', '15/12/2026', 'Ăn', '-1000', 'VND', '', 'A']], ok = (h, r = R, o = 'dmy') => C.columnsSure(h, r, C.guessColumns(h), o);
  assert(ok(H)); assert(!ok(H, R, '')); assert(!ok(H, [])); assert(!ok(H, [['1', 'abc', 'Ăn', '-1000', 'VND', '', 'A']])); assert(!ok(H, [['1', '15/12/2026', 'Ăn', 'x', 'VND', '', 'A']]));
  assert(!ok(H.with(3, 'Số tiền gốc'))); assert(!ok(H.with(5, 'Date'))); assert(!ok(H.with(2, 'Na tinh')));
});
test('nhập CSV: nhóm nào phải hỏi lại', () => {
  for (const n of ['Cho vay', 'Trả nợ', 'Vay mẹ', 'Nợ quán', 'Tiền chuyển đi', 'Rút tiền ATM', 'Chưa có nhóm', 'Loan']) assert(C.kindToCheck(n), n);
  for (const n of ['Ăn uống', 'Lương', 'Nơ cài tóc'.replace('Nơ', 'Kẹp'), 'Note', 'Du lịch']) assert(!C.kindToCheck(n, { plus: 0, minus: 9 }), n);
  assert(C.kindToCheck('Ăn uống', { plus: 1, minus: 9 }));
});
test('nhập lại file: tìm khoản cũ còn thiếu nguồn', () => {
  const H = ['Ngày', 'Nhóm', 'Số tiền', 'Ví'], map = C.guessColumns(H), rows = [['15/12/2026', 'Ăn', '-1000', 'A'], ['15/12/2026', 'Ăn', '-1000', 'A'], ['16/12/2026', 'Ăn', '-2000', 'B'], ['17/12/2026', 'Ăn', '-3000', 'C']];
  const run = (wallets, old) => C.build(rows, { map, order: 'dmy', kinds: {}, wallets, seen: new Set(old.map(t => t.key)) });
  const old = run({}, []).txns.map((t, i) => ({ ...t, id: 'o' + i })); assert(old.every(t => t.src === null));
  const got = (w, l = old) => C.missingSources(run(w, l).again, l).map(x => [x.t.id, x.src]);
  assert.deepEqual(got({ A: 'a', B: '', C: 'skip' }), [['o0', 'a'], ['o1', 'a']]); assert.deepEqual(got({}), []);
  assert.deepEqual(got({ A: 'a', B: 'b' }, old.map((t, i) => i ? t : { ...t, src: 'x' })), [['o1', 'a'], ['o2', 'b']]);
});
test('ngày viết ngắn không nhầm năm', () => {
  const now = '2027-01-01', d = s => [L.shortDay(s, now), L.dayHead(s, now)];
  assert.deepEqual(d(now), ['Hôm nay', 'Hôm nay, 01/01']);
  assert.deepEqual(d('2026-12-31'), ['Hôm qua', 'Hôm qua, 31/12/2026']);
  assert.deepEqual(d('2026-12-30'), ['30/12/2026', 'Thứ Tư, 30/12/2026']);
  assert.deepEqual(d('2027-01-03'), ['03/01', 'Chủ Nhật, 03/01']);
  assert.deepEqual(d('2028-01-01'), ['01/01/2028', 'Thứ Bảy, 01/01/2028']);
});
test('ghi chú "Trả trước" không phải tên người', () => {
  assert.equal(C.nameFromNote('Trả trước'), '');
  assert.equal(C.nameFromNote('Minh trả trước'), 'Minh');
});
test('thu nợ, trả nợ không được vượt số còn nợ', () => {
  const X = (id, type, amount, person) => ({ id, type, amount, person, date: '2026-12-01' }), l = [X('1', 'lend', 100, 'An'), X('2', 'collect', 40, 'an'), X('3', 'borrow', 70, 'An'), X('4', 'lend', 10, 'Vân'), X('5', 'collect', 50, 'Vân')];
  const o = (type, amount, person, old) => L.overOwed(l, { ...old, type, amount, person }, old);
  assert.equal(o('collect', 60, ' AN '), null); assert.deepEqual(o('collect', 61, 'an'), { name: 'An', left: 60 }); assert.deepEqual(o('repay', 71, 'An'), { name: 'An', left: 70 }); assert.equal(o('repay', 70, 'An'), null);
  assert.deepEqual(o('collect', 1, 'Lạ'), { name: 'Lạ', left: 0 }); assert.deepEqual(o('collect', 1, 'Vân'), { name: 'Vân', left: 0 }); assert.equal(o('lend', 999, 'An'), null); assert.equal(o('collect', null, 'An'), null); assert.equal(o('collect', 9, ''), null);
  assert.equal(o('collect', 100, 'An', l[1]), null); assert.deepEqual(o('collect', 101, 'An', l[1]), { name: 'An', left: 100 }); // khoản đang sửa không tính chính nó
  assert.equal(o('collect', 50, 'Vân', l[4]), null); assert.equal(o('collect', 45, 'Vân', l[4]), null); assert.deepEqual(o('collect', 51, 'Vân', l[4]), { name: 'Vân', left: 10 }); assert.deepEqual(o('repay', 50, 'Vân', l[4]), { name: 'Vân', left: 0 }); assert.deepEqual(o('collect', 65, 'An', l[4]), { name: 'An', left: 60 });
});
test('nhớ câu trả lời gần nhất trong ngày cho số đếm', async () => {
  const V = await import('../js/savings-logic.js'), D = '2026-12-23', B = (at, by, src = 'a', date = D) => ({ counted: [{ date, src, by, at }] }), day = at => at < 100 ? '2026-12-22' : D, go = (l, c = {}, src = 'a') => V.lastAnswer(l, { date: D, ...c }, src, D, day);
  assert.equal(go([]), ''); assert.equal(go([{}, B(110, -5), B(120, 0)]), 'yes'); assert.equal(go([B(120, -5), B(110, 0)]), 'no');
  assert.equal(go([B(110, -5)], { at: 115 }), ''); assert.equal(go([B(110, -5)], { at: 105 }), 'no'); // nhập lại số đếm thì thôi
  assert.equal(go([B(90, -5)]), ''); assert.equal(go([B(110, -5, 'b')]), ''); assert.equal(go([B(110, -5, 'b')], {}, 'b'), 'no'); assert.equal(go([B(110, -5, 'a', '2026-12-20')]), ''); assert.equal(go([B(undefined, -5)]), '');
});
test('phím 00 và 000: không tạo số vô nghĩa', () => {
  for (const [a, b] of [['00', '0'], ['000', '0'], ['0005', '5'], ['45.000 + 00', '45.000 + 0'], ['45.000 + 0007', '45.000 + 7'], ['1200', '1.200'], ['5000', '5.000']]) assert.equal(L.calcText(a), b, a);
  assert.match(L.calc('45.000 ÷ 0').error, /chia được cho 0/);
});
test('chữ so sánh khớp đúng số ngày đem so', () => {
  const T = (amount, date) => ({ type: 'out', amount, date }), old = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'].map(d => T(100, d));
  const say = (txns, date, unit, now, noun) => { const p = L.periodOf(date, unit); return L.against(L.versus(txns, p, now), noun); };
  assert.equal(say(old, '2026-12-05', 'month', '2026-12-22', 'tháng'), '22 ngày đầu của 3 tháng trước');
  assert.equal(say(old, '2026-12-05', 'month', '2026-12-31', 'tháng'), '3 tháng trước'); assert.equal(say(old, '2026-12-05', 'month', '2027-03-01', 'tháng'), '3 tháng trước');
  assert.equal(say(old, '2026-12-05', 'month', '2026-12-01', 'tháng'), 'ngày đầu của 3 tháng trước');
  assert.equal(say(old, '2026-10-05', 'month', '2026-10-10', 'tháng'), '10 ngày đầu của tháng trước');
  assert.equal(say(old, '2026-12-22', 'week', '2026-12-22', 'tuần'), '2 ngày đầu của 3 tuần trước');
  const all = [T(1, '2026-10-01')], p = L.periodOf('2027-03-01', 'month');
  assert.equal(L.cutShort(p, L.versus(all, p, '2027-03-30')), true); assert.equal(L.cutShort(p, L.versus(all, p, '2027-03-28')), false); assert.equal(L.cutShort(p, L.versus(all, p, '2027-04-02')), false);
});
test('tìm cafe ra cà phê, chữ khác giữ nguyên', () => {
  for (const [s, q, ok] of [['ca phe', 'cafe', true], ['ca phe', 'cf', true], ['ca phe', 'caphe', true], ['cafe sang', 'ca phe', true], ['cafe sang', 'caf', true], ['ca phe sua', 'ca phe', true], ['an uong', 'cafe', false], ['cho', 'cf', false], ['com', 'co', true]]) assert.equal(L.findText(s, q), ok, s + ' / ' + q);
});
