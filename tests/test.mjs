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
