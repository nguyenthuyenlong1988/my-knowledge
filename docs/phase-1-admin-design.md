# Tài Liệu Thiết Kế Kỹ Thuật — Giai Đoạn 1: Tối Ưu Cốt Lõi Trang Admin

Tài liệu thiết kế chi tiết cho **Giai đoạn 1** từ kế hoạch [admin-optimization-plan.md](./admin-optimization-plan.md), áp dụng cho kiến trúc tách biệt **PHP REST API + MySQL** và **HTML/CSS/JS/jQuery** của dự án **My Knowledge**.

---

## 1. Mục tiêu & Nguyên tắc thiết kế

- **Tương thích ngược 100%:** Các request cũ không truyền `page` (như trang chủ `index.html`) vẫn nhận đúng mảng bài viết như trước, không làm gãy API hiện tại.
- **Không thay đổi Schema DB:** Tận dụng nguyên trạng 3 bảng `users`, `categories`, `posts` (đã có sẵn `posts.status ENUM('draft','published')`, `posts.excerpt`, `posts.thumbnail`, và khóa ngoại `ON DELETE SET NULL` cho `category_id`).
- **Tuân thủ `PROJECT_RULES.md`:** Toàn bộ kết nối dùng `backend/config/db.php`, mọi truy vấn dùng PDO Prepared Statements, mọi nhánh ghi (`POST`/`PUT`/`DELETE`) gọi `auth_check.php`, đầu ra văn bản thuần dùng `escapeHtml()`, nội dung HTML dùng `DOMPurify`.

---

## 2. Thiết kế Backend REST API

### 2.1. Nâng cấp `GET backend/api/posts.php`

#### Query Parameters hỗ trợ (chế độ danh sách — khi không truyền `id`/`slug`)
| Tham số | Kiểu | Mặc định | Mô tả & Quy tắc kiểm tra |
| :--- | :--- | :--- | :--- |
| `category_id` | `int` | *(rỗng)* | Lọc theo danh mục (`> 0`). Hỗ trợ `category_id=uncategorized` để lọc các bài có `category_id IS NULL`. |
| `q` | `string` | *(rỗng)* | Tìm kiếm `LIKE` trên `p.title` và `p.content`. |
| `status` | `string` | `all` | Whitelist: `all`, `published`, `draft`. Nếu `published` hoặc `draft` thì thêm điều kiện `p.status = :status`. |
| `sort` | `string` | `newest` | Ánh xạ theo whitelist cố định (không nối chuỗi user input):<br>• `newest` → `p.created_at DESC, p.id DESC`<br>• `oldest` → `p.created_at ASC, p.id ASC`<br>• `updated` → `p.updated_at DESC, p.id DESC`<br>• `title_asc` → `p.title ASC, p.id DESC` |
| `page` | `int` | *(không truyền)* | Nếu **có truyền** `page` (≥ 1): bật chế độ phân trang server-side (`LIMIT` / `OFFSET`). |
| `limit` | `int` | `15` | Chỉ áp dụng khi có `page`. Giới hạn trong khoảng `[1, 100]` (mặc định `15`). |

#### Hợp đồng JSON trả về
1. **Khi KHÔNG truyền `page` (tương thích ngược):**
   ```json
   {
     "status": "success",
     "message": "Lấy danh sách bài viết thành công",
     "data": [ /* mảng bài viết như hiện tại */ ]
   }
   ```
2. **Khi CÓ truyền `page` (dùng cho Admin Pagination):**
   ```json
   {
     "status": "success",
     "message": "Lấy danh sách bài viết thành công",
     "data": {
       "items": [ /* danh sách bài viết của trang hiện tại */ ],
       "pagination": {
         "page": 1,
         "limit": 15,
         "total": 105,
         "total_pages": 7
       },
       "summary": {
         "total_posts": 105,
         "published_posts": 102,
         "draft_posts": 3
       }
     }
   }
   ```
   - `pagination.total` là tổng số bài viết khớp với điều kiện lọc hiện tại (`COUNT(*)` với cùng mệnh đề `WHERE`).
   - `summary` là thống kê tổng quan toàn bảng `posts` (`COUNT(*)`, `SUM(status = 'published')`, `SUM(status = 'draft')`) để hiển thị trực tiếp lên **Summary Cards** mà không cần thêm API phụ.

---

### 2.2. Nâng cấp `backend/api/categories.php`

Bổ sung 2 phương thức mới (đều bắt buộc `require_once __DIR__ . '/../middleware/auth_check.php'`):

#### A. `PUT backend/api/categories.php?id={id}` — Cập nhật danh mục
- **Input JSON:**
  ```json
  {
    "name": "Lập trình Web",
    "description": "Ghi chú PHP, HTML, CSS, JS"
  }
  ```
- **Xử lý:**
  1. Kiểm tra `id > 0`, truy vấn bản ghi cũ (`404` nếu không tồn tại).
  2. Kiểm tra `name` không rỗng (`400` nếu rỗng).
  3. Nếu `name` thay đổi, sinh lại `slug` không dấu duy nhất bằng `ensureUniqueCategorySlug($pdo, createSlug($name), $id)` (bỏ qua chính `id` đang sửa).
  4. Thực thi `UPDATE categories SET name = :name, slug = :slug, description = :description WHERE id = :id`.
- **Response (`200 OK`):** Trả về object danh mục sau cập nhật (kèm `post_count`).

#### B. `DELETE backend/api/categories.php?id={id}` — Xóa danh mục
- **Xử lý:**
  1. Kiểm tra `id > 0`.
  2. Thực thi `DELETE FROM categories WHERE id = :id`. Nếu `rowCount() === 0` trả về `404`.
  3. Nhờ khóa ngoại `fk_posts_category ... ON DELETE SET NULL`, các bài viết thuộc danh mục bị xóa sẽ tự động chuyển `category_id` sang `NULL` (an toàn dữ liệu).
- **Response (`200 OK`):**
  ```json
  {
    "status": "success",
    "message": "Xóa danh mục thành công",
    "data": null
  }
  ```

---

## 3. Thiết kế Giao diện UI/UX (`frontend/admin.html`)

### 3.1. Sơ đồ bố cục tổng thể

```text
+-----------------------------------------------------------------------+
| [🛠️ My Knowledge Admin]          [Xem trang chủ ↗] [🌙] [Đăng xuất]   |
+-----------------------------------------------------------------------+
|  Quản lý nội dung                                                     |
|  Xin chào, Quản trị viên         [+ Thêm danh mục]  [+ Viết bài mới]  |
+-----------------------------------------------------------------------+
|  [ Tổng bài viết ]  [ Đã xuất bản ]  [ Bản nháp ]  [ Tổng danh mục ]  |
|        105                102              3                6         |
+-----------------------------------------------------------------------+
|  [ Bài viết (105) ]   [ Danh mục (6) ]                                |
+-----------------------------------------------------------------------+
|  (Khi ở Tab Bài viết)                                                 |
|  [ 🔍 Tìm kiếm... ] [ Danh mục ▾ ] [ Trạng thái ▾ ] [ Sắp xếp ▾ ] [15▾]|
|  +-----------------------------------------------------------------+  |
|  | ẢNH | TIÊU ĐỀ (+ Xem ↗) | DANH MỤC | TRẠNG THÁI | NGÀY | THAO TÁC| |
|  | ... | ...               | ...      | Công khai  | ...  | Sửa Xóa | |
|  +-----------------------------------------------------------------+  |
|  Đang xem 1–15 / 105 bài          [← Trước] [1] [2] ... [7] [Sau →]   |
+-----------------------------------------------------------------------+
|  (Khi ở Tab Danh mục)                                                 |
|  +-----------------------------------------------------------------+  |
|  | TÊN DANH MỤC | SLUG       | MÔ TẢ            | SỐ BÀI | THAO TÁC | |
|  | Lập trình    | lap-trinh  | Ghi chú về...    |   18   | Sửa Xóa  | |
|  +-----------------------------------------------------------------+  |
+-----------------------------------------------------------------------+
```

### 3.2. Cập nhật Modal `#postModal` (Thêm / Sửa bài viết)
- Giữ nguyên: `#postId` (ẩn), `#postTitle`, `#postCategory`, `#postThumbnailUrl` (+ xem trước), `#postContentEditor` (Summernote Lite).
- **Bổ sung mới:**
  - Dropdown `#postStatus` (`published`: **Đã xuất bản** / `draft`: **Bản nháp**) nằm cùng hàng với `#postCategory`.
  - Ô nhập `#postExcerpt` (`<textarea rows="2">`, tùy chọn) để chủ động viết đoạn tóm tắt ngắn hiển thị trên thẻ bài viết ở trang chủ.

### 3.3. Cập nhật Modal `#categoryModal` (Thêm / Sửa danh mục)
- Bổ sung input ẩn `#categoryId` (`value=""` khi thêm mới, có `id` khi chỉnh sửa).
- Tiêu đề modal đổi động: `"Thêm danh mục mới"` / `"Chỉnh sửa danh mục"`.
- Nút submit đổi động: `"Tạo danh mục"` / `"Lưu thay đổi"`.

---

## 4. Thiết kế Luồng Dữ Liệu & State (`frontend/js/admin.js` & `public.js`)

### 4.1. State tập trung trong `admin.js`
```javascript
const adminState = {
    activeTab: 'posts',       // 'posts' | 'categories'
    categories: [],
    filters: {
        q: '',
        categoryId: '',
        status: 'all',
        sort: 'newest',
        page: 1,
        limit: 15,
    },
    pagination: {
        page: 1,
        limit: 15,
        total: 0,
        total_pages: 1,
    },
};
```

### 4.2. Quy tắc đồng bộ State
1. **Khi đổi bất kỳ bộ lọc nào** (`q`, `categoryId`, `status`, `sort`, `limit`): tự động reset `filters.page = 1` rồi gọi `loadPosts()`.
2. **Khi tìm kiếm (`#adminSearchInput`):** áp dụng debounce `300ms` để tránh gửi request liên tục khi gõ.
3. **Khi chuyển trang (`[← Trước]`, số trang, `[Sau →]`):** cập nhật `filters.page` và gọi `loadPosts()`, cuộn nhẹ lên đầu bảng.
4. **Khi Thêm / Sửa / Xóa bài viết:** gọi lại `Promise.all([loadPosts(), loadCategories()])` để cập nhật đồng bộ cả bảng bài viết, chỉ số Summary Cards và `post_count` bên Tab Danh mục.
   - Nếu xóa bài cuối cùng của trang hiện tại (`items.length === 0 && page > 1`), tự động lùi về `page - 1`.
5. **Khi Thêm / Sửa / Xóa danh mục:** gọi lại `Promise.all([loadCategories(), loadPosts()])` để đồng bộ dropdown lọc, dropdown trong `#postModal`, bảng danh mục và tên danh mục trên bảng bài viết.
6. **Liên kết `Xem ↗` trên từng dòng bài viết:** mở `post.html?slug=${encodeURIComponent(post.slug)}` ở tab mới (`target="_blank" rel="noopener noreferrer"`).

### 4.3. Cập nhật tương thích ở `frontend/js/public.js`
- Khi tải bài viết ở trang chủ (`index.html`), truyền thêm `status=published` vào `posts.php?status=published` (kết hợp cùng `category_id` và `q` nếu có) để các bài viết đang ở trạng thái **Bản nháp (`draft`)** không bị hiển thị ra ngoài trang công khai.

---

## 5. Thiết kế CSS Components (`frontend/css/style.css`)

Bổ sung các nhóm class tương thích cả `:root` (Light Mode) và `[data-theme="dark"]` (Dark Mode):
- **Summary Cards (`.admin-stats-grid`, `.admin-stat-card`):** Lưới 4 cột trên desktop, 2 cột trên mobile (`< 768px`).
- **Tabs (`.admin-tabs`, `.admin-tab-btn.active`):** Thanh tab gọn có gạch chân màu `--accent-color`.
- **Filter Bar (`.admin-filter-bar`):** Flex wrap gồm ô tìm kiếm (`flex: 1 1 240px`) và các dropdown chọn bộ lọc (`min-width: 140px`).
- **Status Badges (`.status-badge.is-published`, `.status-badge.is-draft`):**
  - `published`: nền xanh lá nhạt, chữ xanh đậm.
  - `draft`: nền vàng hổ phách nhạt, chữ cam/nâu đậm.
- **Pagination Bar (`.admin-pagination`, `.page-btn.active`):** Căn 2 đầu (thông tin số bài bên trái, cụm nút số trang bên phải; thu gọn trên mobile).

---

## 6. Ràng buộc Bảo mật & Hiệu năng

| Hạng mục | Biện pháp kỹ thuật |
| :--- | :--- |
| **Chống SQL Injection** | Dùng `PDO::prepare()` cho mọi tham số `q`, `category_id`, `status`, `LIMIT`, `OFFSET`; ánh xạ `sort` qua mảng `match` / whitelist cứng. |
| **Phân quyền** | Mọi nhánh `POST`, `PUT`, `DELETE` trong `posts.php` và `categories.php` phải `require_once __DIR__ . '/../middleware/auth_check.php'`. |
| **Chống XSS** | Toàn bộ dữ liệu hiển thị trong bảng Bài viết & bảng Danh mục (`title`, `name`, `slug`, `description`) phải qua `escapeHtml()`. |
| **An toàn xóa danh mục** | Hiển thị `confirm()` nêu rõ *"Các bài viết thuộc danh mục này sẽ chuyển sang Chưa phân loại"* trước khi gọi `DELETE categories.php?id=...`. |
| **Hiệu năng** | Giới hạn `limit` tối đa `100` ở Backend để tránh query kéo toàn bộ bảng quá lớn. |

---

## 7. Danh sách Kịch bản Kiểm thử (Acceptance Criteria)

1. **Phân trang API:** Gọi `GET posts.php?page=1&limit=15` trả đúng 15 bài, `pagination.total = 105`, `total_pages = 7`; gọi `GET posts.php` (không có `page`) vẫn trả mảng phẳng như cũ.
2. **Lọc kết hợp:** Chọn Danh mục `Lập trình` + Từ khóa `MySQL` + Trạng thái `Đã xuất bản` + Sắp xếp `Tiêu đề A-Z` → trả đúng tập kết quả và reset về trang `1`.
3. **Trạng thái Nháp (`draft`):** Tạo/chuyển 1 bài sang `draft` → thấy badge **Bản nháp** trong Admin, số `Bản nháp` trên Summary Card tăng lên 1, và bài đó **không xuất hiện** trên `index.html`.
4. **CRUD Danh mục:** Chuyển sang Tab **Danh mục** → tạo mới → sửa tên (kiểm tra `slug` cập nhật tự động) → xóa danh mục có bài viết → xác nhận bài viết cũ vẫn tồn tại với nhãn `Chưa phân loại`.
5. **Bảo mật:** Gọi `PUT` / `DELETE` tới `categories.php` khi chưa đăng nhập phải trả về HTTP `401`.
6. **Giao diện:** Kiểm tra hiển thị chuẩn ở cả Light Mode, Dark Mode và màn hình mobile (`< 768px`).
