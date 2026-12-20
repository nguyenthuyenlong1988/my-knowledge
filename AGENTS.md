---
description: Quy tắc tự động dành cho AI Agent trong dự án My Knowledge (đồng bộ tài liệu API, ghi nhận bài học kinh nghiệm và tuân thủ chuẩn dự án).
---

# Hướng Dẫn Bắt Buộc Cho AI Agent (`AGENTS.md`)

## 1. Tự động đồng bộ tài liệu API (`docs/api-reference.md`)

Mỗi khi **thêm mới, chỉnh sửa, hoặc xóa** bất kỳ endpoint/file nào trong `backend/api/` (bao gồm thay đổi HTTP method, query params, request body, response JSON, HTTP status code hoặc yêu cầu xác thực):

1. **Bắt buộc cập nhật ngay** tệp `docs/api-reference.md` trong cùng lượt thực hiện, trước khi trả lời hoàn tất cho người dùng.
2. Đảm bảo cập nhật đồng bộ cả 3 phần trong `docs/api-reference.md`:
   - **Bảng tổng hợp nhanh các Endpoints** (Mục 2).
   - **Mô tả chi tiết endpoint** (Mục 3: Method, Path, Yêu cầu Auth, Query Params / Request Body, Quy tắc validation, Response mẫu & các mã lỗi).
   - **Ví dụ sử dụng nhanh** (Mục 4) nếu có tính năng/endpoint mới đáng chú ý.
3. Nếu xóa hoặc ngừng sử dụng một endpoint, phải xóa hoặc ghi chú rõ trạng thái `[Deprecated]` trong `docs/api-reference.md`.
4. Kiểm tra lại cú pháp PHP (`php -l`) cho các file API đã sửa trước khi kết thúc.

## 2. Tuân thủ quy chuẩn kiến trúc & bảo mật (`PROJECT_RULES.md`)

Mọi thay đổi trong dự án phải tuân thủ đầy đủ các nguyên tắc trong `PROJECT_RULES.md`:
- Kết nối MySQL bắt buộc đọc từ `.env` thông qua `backend/config/db.php` (không hardcode, không chạy `CREATE DATABASE` / `CREATE TABLE` lúc runtime).
- Mọi nhánh ghi (`POST`, `PUT`, `DELETE`) trong `backend/api/` phải gọi `require_once __DIR__ . '/../middleware/auth_check.php'`.
- Chỉ dùng PDO Prepared Statements; không dùng `htmlspecialchars()` lên `content` ở Backend; ở Frontend dùng `escapeHtml()` cho văn bản thuần và `DOMPurify.sanitize()` cho nội dung HTML.

## 3. Tự động cập nhật bài học kinh nghiệm (`(not-upload)_LESSONS_LEARNED.md`)

Mỗi khi **phát hiện và giải quyết xong một lỗi thực tế** (bug giao diện, lỗi API, lỗi database, lỗi bảo mật, lỗi deploy hosting/FTP hoặc cấu hình môi trường):

1. **Bắt buộc bổ sung ngay** một mục mới (đánh số tiếp theo, kèm ngày xử lý) vào cuối tệp `(not-upload)_LESSONS_LEARNED.md` trong cùng lượt thực hiện, trước khi trả lời hoàn tất cho người dùng.
2. Mỗi mục ghi nhận ngắn gọn, có cấu trúc thống nhất gồm 3 phần:
   - **Triệu chứng:** Biểu hiện lỗi người dùng gặp phải.
   - **Nguyên nhân gốc rễ:** Lý do kỹ thuật gây ra lỗi.
   - **Cách phòng tránh cho dự án sau:** Checklist hoặc mẫu giải pháp cụ thể để không lặp lại.
3. Không ghi thông tin nhạy cảm (mật khẩu thật, token, thông tin tài khoản) vào tệp này; giữ nguyên tiền tố `(not-upload)_` để `.gitignore` tự động loại trừ khi push Git.
