# Sổ Thu Chi

PWA ghi thu chi bằng tiếng Việt, chạy offline. Dữ liệu nằm trong IndexedDB trên máy, app không có máy chủ và chặn mọi kết nối ra ngoài bằng Content-Security-Policy.

## Đưa lên GitHub Pages
Settings → Pages → Source: Deploy from a branch → `main`, `/ (root)` → Save.

## Cách đếm tiền và so lệch
- Số đếm là số **cuối ngày**. Phải có = mốc đếm trước + các khoản sau ngày đó, tới hết ngày đếm.
- Lệch = đếm được − phải có. Kỳ sau luôn tính tiếp từ số đã đếm.
- Khoản chưa rõ nguồn không ảnh hưởng số dư nguồn nào.

## Khoá app
PIN và Face ID chỉ che màn hình, không mã hoá dữ liệu hay file sao lưu.

## Phát triển
- `npm test` chạy kiểm thử phần tính toán và đọc CSV. `tests/e2e*.cjs` thử thao tác trên trình duyệt (cần Playwright, đặt `BASE` và `OUT`). App không có bước build.
- Mỗi lần sửa app, tăng `VERSION` trong `sw.js`. Thêm file trong `js/` thì thêm vào `FILES`.
- **Không** đưa file CSV hay bản sao lưu cá nhân lên repo.
