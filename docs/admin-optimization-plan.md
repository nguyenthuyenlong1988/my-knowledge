# Kế Hoạch Tối Ưu Hóa Trang Quản Trị (`admin.html`)

Tài liệu này mô tả lộ trình nâng cấp trang quản trị **My Knowledge** để vận hành mượt mà, dễ tìm kiếm và dễ tổ chức khi số lượng bài viết và danh mục tăng lên hàng trăm/hàng nghìn bản ghi theo thời gian.

---

## 1. Mục tiêu
- Tìm đúng bài viết cần chỉnh sửa trong vài giây dù có 1.000+ bài viết.
- Giảm tải truy vấn & tốc độ render trình duyệt bằng phân trang phía server (Server-side Pagination).
- Quản lý trọn vòng đời (CRUD) cho cả **Bài viết** lẫn **Danh mục** ngay trên cùng giao diện Admin.
- Tận dụng triệt để cột `status` (`draft` / `published`) có sẵn trong bảng `posts`.
- Tuân thủ đầy đủ `PROJECT_RULES.md` (PDO Prepared Statements, `auth_check.php`, `escapeHtml()`, `DOMPurify`, chuẩn JSON response).

---

## 2. Lộ trình thực hiện theo giai đoạn

### Giai đoạn 1 — Tối ưu cốt lõi (Ưu tiên cao)

#### 1.1. Nâng cấp Backend API
- **`backend/api/posts.php` (`GET` danh sách):**
  - Hỗ trợ thêm các query params tùy chọn (giữ tương thích ngược 100% với trang chủ khi không truyền `page`):
    - `?page=1&limit=15`: Phân trang `LIMIT` / `OFFSET`, trả kèm thông tin phân trang (`items`, `pagination: { page, limit, total, total_pages }`) khi có tham số `page`.
    - `?status=published|draft`: Lọc theo trạng thái bài viết (mặc định trang chủ `index.html` có thể truyền `status=published`, còn Admin truyền `all` hoặc lọc theo chọn).
    - `?sort=newest|oldest|updated|title_asc`: Sắp xếp theo danh sách whitelist cố định (tuyệt đối không nối chuỗi input trực tiếp vào `ORDER BY`).
- **`backend/api/categories.php` (Bổ sung `PUT` và `DELETE`):**
  - `PUT ?id=...` (yêu cầu `auth_check.php`): Cập nhật `name`, `description` và tự động cập nhật `slug` duy nhất khi đổi tên.
  - `DELETE ?id=...` (yêu cầu `auth_check.php`): Xóa danh mục (nhờ khóa ngoại `ON DELETE SET NULL`, các bài viết cũ thuộc danh mục này vẫn được giữ nguyên với `category_id = NULL`).

#### 1.2. Nâng cấp Giao diện & Nghiệp vụ Admin (`frontend/admin.html`, `frontend/js/admin.js`, `frontend/css/style.css`)
- **Thanh thống kê nhanh (Summary Cards):**
  - Hiển thị 4 chỉ số gọn nhẹ: Tổng bài viết, Đã xuất bản, Bản nháp, Tổng danh mục.
- **Chuyển đổi 2 Tab quản lý:**
  - **Tab Bài viết:**
    - Thanh lọc phía trên bảng: Ô tìm kiếm (debounce `300ms`), Dropdown Danh mục, Dropdown Trạng thái (`Tất cả`, `Đã xuất bản`, `Bản nháp`), Dropdown Sắp xếp, Chọn số dòng/trang (`15`, `30`, `50`).
    - Cột bảng cập nhật: Ảnh bìa | Tiêu đề (kèm link `Xem ↗` mở `post.html?slug=...`) | Danh mục | Trạng thái (badge xanh/vàng) | Ngày tạo | Thao tác (Sửa / Xóa).
    - Thanh phân trang cuối bảng: `← Trước`, số trang, `Sau →`, hiển thị `Đang xem 1–15 / 105 bài`.
  - **Tab Danh mục:**
    - Bảng danh mục: Tên danh mục | Slug | Mô tả | Số bài viết (`post_count`) | Thao tác (Sửa / Xóa).
    - Nâng cấp Modal `#categoryModal` hỗ trợ cả **Thêm mới** lẫn **Chỉnh sửa** (thêm input ẩn `#categoryId`).
- **Trạng thái bài viết trong Modal `#postModal`:**
  - Thêm dropdown chọn **Trạng thái** (`published` — Công khai / `draft` — Bản nháp) và ô nhập **Tóm tắt ngắn (`excerpt`)** tùy chọn.

---

### Giai đoạn 2 — Thao tác hàng loạt (Bulk Actions)

#### 2.1. Backend API
- Bổ sung endpoint xử lý hàng loạt (hoặc nhánh trong `backend/api/posts.php`, yêu cầu `auth_check.php`):
  - Chuyển `category_id` cho danh sách `ids[]`.
  - Đổi `status` (`published` / `draft`) cho danh sách `ids[]`.
  - Xóa nhiều bài viết theo `ids[]` trong cùng 1 transaction PDO.

#### 2.2. Frontend Admin
- Thêm cột checkbox ở đầu mỗi dòng + checkbox "Chọn tất cả trang hiện tại" ở tiêu đề bảng.
- Khi chọn ≥ 1 bài viết, hiển thị thanh **Bulk Action Bar** nổi gọn gàng với các nút:
  - `Đổi danh mục`
  - `Chuyển sang Nháp` / `Xuất bản`
  - `Xóa đã chọn` (có hộp thoại xác nhận nêu rõ số lượng bài sẽ xóa).

---

### Giai đoạn 3 — Mở rộng dài hạn (Khi kho kiến thức > 500 bài)

1. **Hệ thống Thẻ (Tags):**
   - Tạo 2 bảng `tags` và `post_tags` (quan hệ nhiều-nhiều) trong `database.sql` (chạy migration thủ công, tuân thủ nguyên tắc Fail-Fast).
   - Cho phép gắn nhiều tag vào một bài viết và lọc chéo theo tag ở cả trang chủ lẫn Admin.
2. **Danh mục phân cấp 2 tầng (`parent_id`):**
   - Thêm cột `parent_id INT UNSIGNED NULL` vào bảng `categories` (ví dụ: `Lập trình` → `PHP`, `JavaScript`, `MySQL`).
3. **Tối ưu chỉ mục MySQL (Indexing):**
   - Bổ sung `FULLTEXT INDEX (title, content)` trên bảng `posts` để tăng tốc tìm kiếm khi dữ liệu lớn.
   - Bổ sung composite index `(category_id, status, created_at)` để tối ưu truy vấn lọc + phân trang.

---

## 3. Phạm vi file dự kiến thay đổi (Giai đoạn 1)

| File | Nội dung thay đổi |
| :--- | :--- |
| `backend/api/posts.php` | Bổ sung `page`, `limit`, `status`, `sort` (whitelist) vào nhánh `GET`. |
| `backend/api/categories.php` | Bổ sung nhánh `PUT` và `DELETE` có `auth_check.php`. |
| `frontend/admin.html` | Thêm thanh thống kê, 2 Tab (Bài viết / Danh mục), thanh lọc, phân trang, trường `status` trong modal bài viết, modal sửa danh mục. |
| `frontend/js/admin.js` | Quản lý state lọc/phân trang, render 2 tab, gọi API phân trang & CRUD danh mục. |
| `frontend/css/style.css` | Style cho summary cards, tabs, filter bar, pagination, status badges (hỗ trợ Light/Dark Mode & Responsive). |
| `frontend/js/public.js` | Truyền `status=published` khi tải bài ở trang chủ để không lộ bài nháp. |

---

## 4. Checklist kiểm thử & bảo mật
- [ ] Mọi nhánh `POST`, `PUT`, `DELETE` mới đều gọi `require_once __DIR__ . '/../middleware/auth_check.php'`.
- [ ] Tham số `sort`, `status`, `page`, `limit` đều được kiểm tra bằng whitelist / ép kiểu `(int)` an toàn.
- [ ] Tất cả truy vấn dùng PDO Prepared Statements; không hardcode kết nối DB.
- [ ] Xóa danh mục không làm mất bài viết liên quan (`category_id` tự về `NULL`).
- [ ] Kiểm thử trên 105+ bài viết hiện có: lọc theo danh mục + tìm kiếm + đổi trang + chuyển trạng thái Nháp/Công khai hoạt động chính xác.
- [ ] Kiểm tra hiển thị Dark Mode và màn hình nhỏ (`< 768px`).
