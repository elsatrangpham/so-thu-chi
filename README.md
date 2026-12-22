# Sổ Thu Chi

PWA ghi thu chi bằng tiếng Việt, chạy offline. Dữ liệu nằm trong IndexedDB trên máy, app không có máy chủ và chặn mọi kết nối ra ngoài bằng Content-Security-Policy.

## Đưa lên GitHub Pages
Settings → Pages → Source: Deploy from a branch → `main`, `/ (root)` → Save.

## Cách đối soát
- Số đếm là số **cuối ngày**. Phải có = mốc đếm trước + các khoản sau ngày đó, tới hết ngày đếm.
- Lệch = đếm được − phải có. Kỳ sau luôn tính tiếp từ số đã đếm.
- Khoản chưa rõ nguồn không ảnh hưởng số dư nguồn nào.

## Phát triển
- `npm test` chạy kiểm thử phần tính toán và đọc CSV. App không có bước build.
- Mỗi lần sửa app, tăng `VERSION` trong `sw.js`.
- **Không** đưa file CSV hay bản sao lưu cá nhân lên repo.
