# Quy Tắc Dự Án (PROJECT_RULES.md)

Tài liệu này quy định các nguyên tắc kiến trúc và bảo mật bắt buộc cho toàn bộ dự án **My Knowledge**. Mọi thay đổi ở Backend và Frontend phải tuân thủ các quy tắc dưới đây.

---

## 1. Quản lý cấu hình & Kết nối Cơ sở dữ liệu
- **Đọc từ `.env`:** Toàn bộ thông tin kết nối MySQL (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `DB_CHARSET`) và cấu hình môi trường (`APP_ENV`, `APP_DEBUG`) **bắt buộc** phải đọc từ file `.env` ở thư mục gốc thông qua `backend/config/db.php`.
- **Cấm hardcode:** Không được phép hardcode thông tin kết nối DB, mật khẩu hoặc tên database ở bất kỳ file PHP nào.
- **Một điểm kết nối duy nhất:** Mọi endpoint API trong `backend/api/` đều phải dùng chung `$pdo` từ `backend/config/db.php`, không tự khởi tạo `new PDO()` hay `mysqli` riêng.

## 2. Nguyên tắc Fail-Fast (Báo lỗi sớm)
- **Không tự tạo DB/Bảng lúc runtime:** Cấm tuyệt đối sử dụng `CREATE DATABASE IF NOT EXISTS` hoặc `CREATE TABLE` trong code PHP runtime. Việc khởi tạo schema chỉ thực hiện thông qua file `database.sql`.
- **Báo lỗi JSON 500 ngay lập tức:** Nếu thiếu file `.env`, thiếu biến cấu hình bắt buộc (`DB_NAME`, `DB_HOST`, `DB_USER`), hoặc kết nối MySQL thất bại (ví dụ sai `DB_NAME`), hệ thống phải dừng ngay và trả về phản hồi JSON HTTP `500` theo chuẩn `sendJson('error', ..., null, 500)`.

## 3. Bảo mật nội dung bài viết (HTML / WYSIWYG) & Chống XSS / SQLi
- **Backend:** Không dùng `htmlspecialchars()` hay `htmlentities()` lên trường nội dung bài viết (`content`) khi lưu vào MySQL hoặc khi trả về JSON. Chỉ sử dụng **PDO Prepared Statements** với tham số ràng buộc để chống SQL Injection.
- **Frontend:** Khi render nội dung bài viết (`post.content`) lên DOM bằng `.html()`, bắt buộc phải làm sạch qua `DOMPurify.sanitize(post.content)` trước khi hiển thị để vừa giữ nguyên định dạng HTML/WYSIWYG vừa chống XSS. Với các trường văn bản thuần (tiêu đề, tên danh mục), sử dụng `escapeHtml()`.

## 4. Bảo vệ file nhạy cảm & Chuẩn API
- **Chặn truy cập công khai:** File `.htaccess` ở thư mục gốc phải chặn truy cập trực tiếp từ trình duyệt vào `.env` và `PROJECT_RULES.md` (`Require all denied`).
- **Git:** File `.env` phải được khai báo trong `.gitignore` và tuyệt đối không commit lên Git.
- **Định dạng JSON:** Mọi API luôn trả về cấu trúc thống nhất `{ "status": "success|error", "message": "...", "data": ... }` với `Content-Type: application/json; charset=utf-8`.
