# WELL-DRESSED

Web Store tĩnh cho WELL-DRESSED. Khách tìm sản phẩm, xem phân loại và đặt hàng trên Shopee. Danh sách Quan tâm lưu trên trình duyệt.

## Chạy local

Từ thư mục repo, chạy `python -m http.server 8000 --bind 127.0.0.1` rồi mở `http://127.0.0.1:8000/`. Dùng Node.js 22+ để chạy bộ kiểm thử bằng `node --test`. Repo dùng HTML, CSS, JavaScript và các module tích hợp của Node.

GitHub Pages phục vụ từ thư mục gốc của nhánh triển khai. Các đường dẫn nội bộ là đường dẫn tương đối và `.nojekyll` có sẵn.

## Cấu trúc

- `index.html`, `styles.css`, `app.js` và `web-helpers.mjs` tạo giao diện cửa hàng.
- `data/catalog.json` là catalog công khai. `is_sample: true` đánh dấu dữ liệu minh họa và vô hiệu hóa các nút mua theo sản phẩm.
- `scripts/build_catalog.mjs` tạo catalog công khai từ JSON đầu vào.
- `tests/store.test.mjs` kiểm tra catalog, logic cửa hàng và cấu trúc tĩnh.

## Cập nhật catalog

Giữ JSON đầu vào bên ngoài cây file công khai. Chạy lệnh với đường dẫn đến file xuất sản phẩm.

```sh
node scripts/build_catalog.mjs --input <path> --output data/catalog.json
node --test
```

Đầu vào là một mảng sản phẩm hoặc một đối tượng có mảng `products` hay `items`. Mỗi sản phẩm có `item_id`, `name` và ít nhất một trong hai trường `normal_price` hoặc `promo_price`, tính bằng đồng nguyên. Màu, size và ảnh dùng mảng chuỗi. Trình tạo catalog bỏ qua bản ghi thiếu trường bắt buộc, chuẩn hóa URL ảnh, tạo link mua từ ID và tính mức giảm từ giá. `stock` là `null` khi chưa có thông tin. Kiểm tra số lượng sản phẩm đầu ra trước khi commit.
