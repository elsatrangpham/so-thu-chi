// Bộ biểu tượng nét mảnh cho nhóm và nguồn tiền: khoá: [tên, nét vẽ trong khung 24x24]. Không import gì để kiểm thử được.
const o = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
export const GLYPH = {
  food: ['Ăn uống', 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2.5 1-4 4-4 8v3h4'],
  coffee: ['Cà phê', 'M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8.5 3v3M12.5 3v3'],
  beer: ['Nhậu', 'M5 9h10v11H5zM15 11h2.5a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H15M5 9a2.6 2.6 0 0 1 1.5-4.5 4 4 0 0 1 7 0A2.6 2.6 0 0 1 15 9M8.5 12.5v4M11.5 12.5v4'],
  market: ['Đi chợ', 'M3 10h18l-2 10H5zM7.5 10l3-6M16.5 10l-3-6M9 13.5v3M12 13.5v3M15 13.5v3'],
  bag: ['Mua sắm', 'M5.5 8h13L20 20H4zM9 11V7a3 3 0 0 1 6 0v4'],
  shirt: ['Quần áo', 'M8 4a4 4 0 0 0 8 0l5 3.5-2.5 4-1.5-1V20H7v-9.5l-1.5 1L3 7.5z'],
  beauty: ['Làm đẹp', o(6.5, 6.5, 2.5) + o(6.5, 17.5, 2.5) + 'M8.5 8.2L20 18M8.5 15.8L20 6'],
  moto: ['Xe máy, đi lại', o(5.5, 16.5, 3) + o(18.5, 16.5, 3) + 'M8.5 16.5h5L16.5 11 14 5.5h-2.5M5 11h5.5l3 5.5M16.5 11l2 5.5'],
  car: ['Ô tô, taxi', 'M4 17v-5l2-5.5h12l2 5.5v5zM4 12h16M6 17v2M18 17v2M7.5 14.5h.01M16.5 14.5h.01'],
  fuel: ['Xăng', 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3.5 20h12M5 10h9M14 12h1.5a1.5 1.5 0 0 1 1.5 1.5V16a1.8 1.8 0 0 0 3.6 0V9.5L17.5 6'],
  plane: ['Du lịch', 'M10 14l-6.5-2.5L5 10l6.5.5 5-5a2 2 0 0 1 2.9 2.9l-5 5 .6 6.6-1.5 1.5zM8.5 15.5L5 19'],
  house: ['Nhà, thuê nhà', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6'],
  sofa: ['Đồ gia dụng', 'M5.5 11V7.5A2.5 2.5 0 0 1 8 5h8a2.5 2.5 0 0 1 2.5 2.5V11M3 13a2 2 0 0 1 4 0v1.5h10V13a2 2 0 0 1 4 0v5H3zM5.5 18v2M18.5 18v2'],
  tool: ['Sửa chữa', 'M19.5 7.5l-3 3-2.4-.6-.6-2.4 3-3A5 5 0 0 0 10 10.3L4 16.3a2.5 2.5 0 0 0 3.6 3.6l6-6a5 5 0 0 0 5.9-6.4z'],
  bill: ['Hoá đơn', 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8.5h6M9 12.5h6'],
  bolt: ['Điện', 'M13.5 3L5 14h6l-1 7 8.5-11h-6z'],
  water: ['Nước', 'M12 3.5s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'],
  fire: ['Gas', 'M12 3c1 4 6 6 6 11.5a6 6 0 0 1-12 0c0-2.5 1.5-4 2.5-5 .3 1.7 1 2.5 2 3C10.5 9 10.5 6 12 3z'],
  wifi: ['Internet', 'M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.3a4.3 4.3 0 0 1 6 0M12 19.5h.01'],
  call: ['Điện thoại', 'M5 4h4l1.5 4.5L8 10.5a12 12 0 0 0 5.5 5.5l2-2.5L20 15v4a1.5 1.5 0 0 1-1.5 1.5A15 15 0 0 1 3.5 5.5 1.5 1.5 0 0 1 5 4z'],
  tv: ['Truyền hình, gói đăng ký', 'M3 5h18v12H3zM10.5 8.5v5l4-2.5zM8 20.5h8'],
  health: ['Sức khoẻ', 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z'],
  pill: ['Thuốc', 'M10.5 19.5a4.2 4.2 0 0 1-6-6l9-9a4.2 4.2 0 0 1 6 6zM9 9l6 6'],
  sport: ['Thể thao', 'M3 12h2M19 12h2M5 8.5v7M8 6v12M16 6v12M19 8.5v7M8 12h8'],
  game: ['Giải trí', 'M7 7.5h10a4 4 0 0 1 4 4.5l-.5 4a2.3 2.3 0 0 1-4.2 1L15 15H9l-1.3 2a2.3 2.3 0 0 1-4.2-1L3 12a4 4 0 0 1 4-4.5zM8 9.8v3M6.5 11.3h3M16 11.3h.01'],
  film: ['Phim, sự kiện', 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.7h4M4 14.3h4M16 9.7h4M16 14.3h4'],
  study: ['Giáo dục', 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.5 8 2.5 11 0v-4.5M21.5 9.5V15'],
  family: ['Gia đình', o(9, 8, 3) + o(17, 9.5, 2.2) + 'M3 19.5a6 6 0 0 1 12 0M16.5 15a4.5 4.5 0 0 1 4.5 4.5'],
  baby: ['Con cái', o(12, 12.5, 7.5) + 'M9 11.5h.01M15 11.5h.01M9.5 15.5a3.5 3.5 0 0 0 5 0M12 5c-1 1.5.3 3 1.5 2.3'],
  pet: ['Thú cưng', o(5.8, 11, 1.5) + o(9.5, 6.8, 1.6) + o(14.5, 6.8, 1.6) + o(18.2, 11, 1.5) + 'M12 11.5c-2.5 0-5 3-5 5.3a2.4 2.4 0 0 0 2.5 2.4c1 0 1.5-.5 2.5-.5s1.5.5 2.5.5a2.4 2.4 0 0 0 2.5-2.4c0-2.3-2.5-5.3-5-5.3z'],
  gift: ['Quà tặng', 'M4 8h16v4H4zM5.5 12v8h13v-8M12 8v12M12 8S10.5 3.5 8 4.3 8.5 8 12 8zM12 8s1.5-4.5 4-3.7S15.5 8 12 8z'],
  envelope: ['Hiếu hỉ, lì xì', 'M3.5 6h17v12.5h-17zM4 6.5l8 6.5 8-6.5'],
  heart: ['Từ thiện', 'M12 20s-8-5-8-11a4.3 4.3 0 0 1 8-2.3A4.3 4.3 0 0 1 20 9c0 6-8 11-8 11z'],
  cake: ['Sinh nhật, tiệc', 'M4 20h16v-6.5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15.5c1.5 1.5 2.5 1.5 4 0 1.5 1.5 2.5 1.5 4 0 1.5 1.5 2.5 1.5 4 0 1.5 1.5 2.5 1.5 4 0M12 11.5V8M12 5V4'],
  shield: ['Bảo hiểm', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-4.5'],
  percent: ['Phí, thuế', 'M6 18L18 6' + o(7.5, 7.5, 2.2) + o(16.5, 16.5, 2.2)],
  salary: ['Lương', 'M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v2'],
  star: ['Thưởng', 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z'],
  trend: ['Lãi, đầu tư', 'M4 17l5-5 4 3 7-8M15 7h5v5'],
  shop: ['Bán hàng', 'M5 12.5V20h14v-7.5M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-4h4v4'],
  refund: ['Hoàn tiền', 'M8.5 4.5L4 9l4.5 4.5M4 9h10a5.3 5.3 0 0 1 0 10.5H9'],
  cash: ['Tiền mặt', 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 12h.01M18 12h.01'],
  bank: ['Ngân hàng', 'M4 9l8-5 8 5zM6 12v5M10 12v5M14 12v5M18 12v5M4 20h16'],
  ewallet: ['Ví điện tử', 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2'],
  card: ['Thẻ', 'M3 6h18v12.5H3zM3 10h18M6.5 14.5h3.5'],
  other: ['Ví', 'M4 7h14v12H4zM4 7l10-3v3M14 13h4'],
  piggy: ['Heo đất', 'M4.5 12a6.5 5.5 0 0 1 6.5-5.5h3L17.5 4v3.8A6 6 0 0 1 19 10h2v4h-2a6 6 0 0 1-2 2.3V19h-3v-1.5h-3.5V19h-3v-3a5.5 5.5 0 0 1-3-4zM4.5 12C3 12 2.5 11 2.5 10M15.5 10.8h.01M9.5 9.3h3'],
  safe: ['Két', 'M4 4h16v14.5H4zM7 18.5v2M17 18.5v2' + o(12, 11.2, 3.3) + 'M12 7.9v1.3M12 13.2v1.3'],
  passbook: ['Sổ tiết kiệm', 'M6 3.5h12v17H6zM9 3.5v17' + o(13.5, 9.5, 2) + 'M12 15h3.5'],
  target: ['Mục tiêu', o(12, 12, 8.5) + o(12, 12, 4.5) + 'M12 12h.01'],
  dots: ['Khác', o(12, 12, 8.5) + 'M8 12h.01M12 12h.01M16 12h.01'],
};
export const isIcon = k => typeof k === 'string' && Object.hasOwn(GLYPH, k);

const norm = s => ' ' + String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
// Từ khoá không dấu, xét lần lượt từ trên xuống nên cụm riêng phải đứng trước từ chung.
const WORDS = [
  ['food', 'nha hang|restaurant'],   ['call', 'dien thoai|nap the|cuoc goi|phone|sim'], ['bolt', 'dien|electricity'], ['fire', 'gas'], ['water', 'tien nuoc|hoa don nuoc|nuoc sinh hoat|water'],
  ['wifi', 'internet|wifi|tien mang|cuoc mang'], ['tv', 'tv|truyen hinh|television|streaming|truc tuyen|dang ky|netflix|spotify|youtube|icloud'],
  ['shield', 'bao hiem|insurances?|bhxh|bhyt'], ['coffee', 'ca phe|cafe|coffee|tra sua'], ['beer', 'nhau|bia|ruou|bar'], ['market', 'di cho|tien cho|sieu thi|groceries|grocery|rau|thuc pham'],
  ['pet', 'thu cung|vat nuoi|pets?|cho meo|meo'], ['baby', 'con cai|em be|tre em|con|be|bim|bim sua|sua bot|babies|children|kids?'], ['fuel', 'xang|xang xe|do xang|fuel|petrol'],
  ['tool', 'sua chua|sua xe|bao duong|sua nha|sua trang tri nha|maintenance|repair'], ['plane', 'du lich|ve may bay|travel|di choi xa|khach san|trip'],
  ['car', 'o to|oto|taxi|grab|car|xe hoi|gui xe|parking'], ['moto', 'di chuyen|di lai|xe|xe may|xe buyt|xe om|transportation|transport|vehicle'],
  ['pill', 'thuoc|medicine|pharmacy'], ['health', 'suc khoe|kham|benh vien|bac si|nha khoa|rang|y te|health|medical|doctor'], ['sport', 'the thao|the duc|gym|yoga|boi|fitness|sports?'],
  ['beauty', 'lam dep|my pham|cat toc|toc|spa|makeup|beauty|do dung ca nhan|personal'], ['shirt', 'quan ao|giay|giay dep|thoi trang|clothing|clothes|shoes'],
  ['sofa', 'gia dung|do dung|noi that|do nha|houseware|furniture'], ['study', 'giao duc|hoc|hoc phi|hoc tap|sach|khoa hoc|education|books?'],
  ['envelope', 'hieu hi|li xi|mung|mung cuoi|dam cuoi|ma chay|phung dieu|cuoi|wedding'], ['cake', 'sinh nhat|tiec|birthday|party'],
  ['heart', 'tu thien|quyen gop|ung ho|charity|donations?'], ['gift', 'qua|qua tang|bieu|gifts?'], ['film', 'phim|xem phim|su kien|movies?|concert'], ['game', 'giai tri|vui choi|vui|game|games|entertainment|fun'],
  ['refund', 'hoan tien|hoan lai|refund|cashback'], ['house', 'thue nha|tien nha|tien tro|nha tro|mua nha|nha|nha cua|rentals?|rent|home'], ['family', 'gia dinh|bo me|ba me|cha me|vo|chong|family'],
  ['salary', 'luong|salary|cong viec|lam them|tang ca|freelance'], ['star', 'thuong|bonus|award'], ['trend', 'lai|tien lai|tra lai|thu lai|dau tu|co phieu|chung khoan|crypto|vang|interest|investment|co tuc'],
  ['shop', 'ban hang|ban do|kinh doanh|selling|business'], ['percent', 'thue|le phi|phi dich vu|phi ngan hang|fees?|tax|charges'], ['piggy', 'tiet kiem|heo dat|savings?|de danh'],
  ['bag', 'mua sam|shopping|shopee|lazada|tiki|do dac'], ['bill', 'hoa don|tien ich|bills?|utilities'], ['food', 'an|an uong|an sang|an trua|an toi|an ngoai|an vat|com|do an|nha hang|food|beverage|restaurant'],
  ['refund', 'tien chuyen den|incoming transfer'], ['card', 'the tin dung|credit'],
].map(([k, w]) => [k, new RegExp(` (?:${w}) `)]);
const SRC_WORDS = [
  ['card', 'tin dung|the|visa|master|mastercard|jcb|credit'], ['ewallet', 'momo|zalopay|zalo pay|vnpay|shopeepay|viettelpay|viettel money|vi dien tu|moca|apple pay'],
  ['piggy', 'tiet kiem|heo|heo dat|quy|de danh'], ['safe', 'ket|ket sat'],
  ['bank', 'ngan hang|bank|vietcombank|vcb|techcombank|tcb|bidv|vietinbank|ctg|agribank|mb|mbbank|acb|vpbank|tpbank|tpb|sacombank|stb|vib|shb|hdbank|ocb|msb|seabank|scb|timo|cake|eximbank'],
  ['cash', 'tien mat|cash'],
].map(([k, w]) => [k, new RegExp(` (?:${w}) `)]);
const memo = new Map();
const find = (list, tag, name) => {
  const key = tag + name;
  if (!memo.has(key)) { if (memo.size > 2000) memo.clear(); const s = norm(name); memo.set(key, list.find(([, r]) => r.test(s))?.[0] || ''); }
  return memo.get(key);
};
/** Đoán biểu tượng nhóm theo tên. Không đoán được thì là "Khác". */
export const guessCat = name => find(WORDS, 'c', name) || 'dots';
/** Đoán biểu tượng nguồn tiền theo tên, rồi theo loại. */
export const guessSrc = (name, kind) => kind === 'goal' ? find(WORDS, 'c', name) || 'target' : kind === 'deposit' ? 'passbook'
  : find(SRC_WORDS, 's', name) || (['cash', 'bank', 'ewallet'].includes(kind) ? kind : 'other');
export const catIcon = c => !c ? 'dots' : isIcon(c.icon) ? c.icon : guessCat(c.name);
export const srcIcon = s => !s ? 'other' : isIcon(s.icon) ? s.icon : guessSrc(s.name, s.kind);
