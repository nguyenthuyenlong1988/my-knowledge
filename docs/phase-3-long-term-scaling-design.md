# Tài Liệu Thiết Kế Kỹ Thuật — Giai Đoạn 3: Mở Rộng Dài Hạn (> 500 Bài Viết)

Tài liệu thiết kế chi tiết cho **Giai đoạn 3** từ kế hoạch [admin-optimization-plan.md](./admin-optimization-plan.md), hướng tới việc mở rộng khả năng phân loại chéo, tổ chức danh mục gọn gàng và tối ưu tốc độ truy vấn MySQL khi kho kiến thức vượt mốc 500–5.000+ bài viết.

---

## 1. Mục tiêu & Nguyên tắc triển khai

- **Phân loại đa chiều (Tags):** Giải quyết giới hạn "một bài chỉ thuộc 1 danh mục" bằng hệ thống thẻ gắn (`tags`) để gom nhóm kiến thức chéo (ví dụ: `#mysql`, `#closure`, `#security`, `#debug`).
- **Tổ chức cây danh mục 2 tầng (`parent_id`):** Tránh Sidebar quá dài khi có trên 10–15 chủ đề (ví dụ: `Lập trình` → `PHP`, `JavaScript`, `MySQL`).
- **Tăng tốc truy vấn & tìm kiếm:** Loại bỏ quét toàn bảng (`Full Table Scan`) bằng Composite Index và `FULLTEXT INDEX` trên MySQL InnoDB.
- **Tuân thủ nguyên tắc Fail-Fast (`PROJECT_RULES.md`):** Tuyệt đối **không** chạy `CREATE TABLE` hay `ALTER TABLE` trong PHP runtime. Mọi thay đổi schema được đóng gói trong file SQL migration chạy thủ công một lần và đồng bộ vào `database.sql`.
- **Tương thích ngược 100%:** Bài viết cũ không có tag và danh mục cũ (`parent_id = NULL`) vẫn hoạt động bình thường không cần chỉnh sửa dữ liệu cũ.

---

## 2. Thiết kế Cơ sở dữ liệu (SQL Migration)

Tạo file `migrations/001_phase3_tags_hierarchy_indexes.sql` (chạy thủ công trên MySQL/phpMyAdmin với `utf8mb4_unicode_ci`):

### 2.1. Bảng `tags` & `post_tags` (Quan hệ Nhiều–Nhiều)
```sql
CREATE TABLE `tags` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(60) NOT NULL,
  `slug` VARCHAR(80) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tags_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `post_tags` (
  `post_id` INT UNSIGNED NOT NULL,
  `tag_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`post_id`, `tag_id`),
  KEY `idx_post_tags_tag_id` (`tag_id`),
  CONSTRAINT `fk_post_tags_post`
    FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_post_tags_tag`
    FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 2.2. Danh mục phân cấp 2 tầng (`categories.parent_id`)
```sql
ALTER TABLE `categories`
  ADD COLUMN `parent_id` INT UNSIGNED NULL AFTER `id`,
  ADD KEY `idx_categories_parent_id` (`parent_id`),
  ADD CONSTRAINT `fk_categories_parent`
    FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
```

### 2.3. Chỉ mục tối ưu hiệu năng (`posts`)
```sql
-- Tối ưu trang chủ (status = 'published' ORDER BY created_at DESC)
ALTER TABLE `posts`
  ADD KEY `idx_posts_status_created` (`status`, `created_at`);

-- Tối ưu lọc theo danh mục + trạng thái + sắp xếp mới nhất
ALTER TABLE `posts`
  ADD KEY `idx_posts_cat_status_created` (`category_id`, `status`, `created_at`);

-- Tối ưu tìm kiếm toàn văn trên tiêu đề và nội dung
ALTER TABLE `posts`
  ADD FULLTEXT KEY `ft_posts_title_content` (`title`, `content`);
```

---

## 3. Thiết kế Backend REST API

### 3.1. Endpoint mới: `backend/api/tags.php`
| Method | Endpoint | Yêu cầu Auth | Mô tả |
| :---: | :--- | :---: | :--- |
| `GET` | `/tags.php` | Không | Lấy danh sách toàn bộ tag kèm `post_count` (sắp xếp theo `post_count DESC, name ASC`). Hỗ trợ `?q=` để gợi ý autocomplete. |
| `POST` | `/tags.php` | Có | Tạo tag mới (`{ "name": "..." }`), tự sinh `slug` không dấu duy nhất. |
| `PUT` | `/tags.php?id={id}` | Có | Đổi tên tag và cập nhật `slug`. |
| `DELETE` | `/tags.php?id={id}` | Có | Xóa tag (bảng `post_tags` tự dọn sạch nhờ `ON DELETE CASCADE`). |

### 3.2. Mở rộng `backend/api/categories.php` (Phân cấp 2 tầng)
- **`GET /categories.php`:**
  - Trả thêm `parent_id` (`int|null`) và `parent_name` (`string|null`) trong mỗi object danh mục.
  - Hỗ trợ tùy chọn `?format=tree`: gom thành mảng danh mục gốc (`parent_id === null`), mỗi mục có thêm mảng `children: [...]` và `total_post_count` (tổng số bài của cha + toàn bộ con).
- **`POST` / `PUT /categories.php`:**
  - Nhận thêm trường tùy chọn `parent_id` (`int|null`).
  - **Ràng buộc chỉ cho phép tối đa 2 tầng:**
    1. Không cho phép `parent_id === id` (tự tham chiếu).
    2. Nếu `parent_id !== null`, danh mục cha được chọn phải tồn tại **và** có `parent_id IS NULL` (không cho chọn danh mục con làm cha).
    3. Khi `PUT` một danh mục đang có danh mục con, không cho gán `parent_id` khác `NULL` (tránh biến cây thành 3 tầng).

### 3.3. Mở rộng `backend/api/posts.php` (Tags, Cây danh mục & Full-Text Search)
1. **Lọc theo Tag (`GET /posts.php?tag={slug}`):**
   - Join với `post_tags` + `tags` khi truyền `?tag=mysql` (hoặc `tag_id`).
2. **Lọc gộp danh mục Cha + Con (`GET /posts.php?category_id={id}&include_children=1`):**
   - Khi `include_children=1`, điều kiện lọc mở rộng thành:
     ```sql
     (p.category_id = :category_id OR p.category_id IN (SELECT id FROM categories WHERE parent_id = :parent_id))
     ```
3. **Chi tiết bài viết (`GET /posts.php?id=` hoặc `?slug=`):**
   - Trả thêm mảng `tags: [{ "id": 1, "name": "MySQL", "slug": "mysql" }]`.
4. **Gắn Tag khi `POST` / `PUT /posts.php`:**
   - Nhận trường tùy chọn `tags` (mảng tên tag hoặc ID, tối đa `10` tag/bài viết).
   - Thực thi trong **PDO Transaction**: tự tìm hoặc tạo mới các tag chưa có theo `slug`, xóa liên kết cũ trong `post_tags` (khi `PUT`) và chèn lại liên kết mới.
5. **Tìm kiếm thông minh với `FULLTEXT INDEX` (`GET /posts.php?q=...`):**
   - Nếu `mb_strlen($keyword) >= 3`: sử dụng `MATCH(p.title, p.content) AGAINST (:ft_query IN BOOLEAN MODE)` để tận dụng `ft_posts_title_content` (nhanh hơn nhiều so với `LIKE '%...%'` khi > 500 bài).
   - Nếu từ khóa ngắn (`1–2` ký tự, ví dụ `"AI"`, `"JS"`, `"IP"`): tự động fallback về `LIKE` vì `innodb_ft_min_token_size` mặc định của MySQL là `3`.

---

## 4. Thiết kế Giao diện UI/UX

### 4.1. Trang quản trị (`frontend/admin.html` & `frontend/js/admin.js`)
- **Thêm Tab thứ 3: `Thẻ (Tags)`** bên cạnh `Bài viết` và `Danh mục`:
  - Hiển thị bảng Tag (Tên tag | Slug | Số bài viết | Sửa / Xóa) giúp dọn dẹp các tag trùng lặp hoặc không còn bài viết nào (`post_count = 0`).
- **Cập nhật Tab `Danh mục` & `#categoryModal`:**
  - Thêm dropdown **Danh mục cha (tùy chọn)** trong `#categoryModal` (chỉ liệt kê các danh mục cấp 1).
  - Bảng danh mục hiển thị phân cấp rõ ràng (`Lập trình` ở cấp 1, `↳ PHP`, `↳ MySQL` thụt lề ở cấp 2).
- **Cập nhật `#postModal`:**
  - Thêm ô nhập Tag kiểu **Tag Chip Input** (gõ tên tag rồi bấm `Enter` hoặc dấu `,` để tạo chip, gợi ý từ danh sách tag hiện có, bấm `×` để gỡ tag).
- **Cập nhật thanh lọc Tab `Bài viết`:**
  - Dropdown Danh mục hiển thị theo nhóm `<optgroup>` hoặc phân cấp `Cha › Con`.
  - Bổ sung dropdown lọc nhanh theo **Tag**.

### 4.2. Trang công khai (`frontend/index.html`, `frontend/post.html`, `frontend/js/public.js`)
- **Sidebar trang chủ (`index.html`):**
  - Hiển thị danh mục cấp 1; các danh mục có con hiển thị menu con thu gọn/mở rộng khi bấm.
  - Khi bấm danh mục Cha, gọi `posts.php?status=published&category_id={id}&include_children=1` để hiển thị toàn bộ bài trong nhóm.
  - Hỗ trợ đọc `?tag={slug}` từ URL để lọc tất cả bài viết gắn tag đó.
- **Trang chi tiết (`post.html`):**
  - Hiển thị danh sách chip `#tag` ở cuối bài viết; bấm vào bất kỳ chip nào sẽ chuyển về `index.html?tag={slug}`.

---

## 5. Phạm vi file dự kiến tạo mới / thay đổi

| File | Loại | Nội dung chính |
| :--- | :---: | :--- |
| `migrations/001_phase3_tags_hierarchy_indexes.sql` | Tạo mới | Script SQL tạo `tags`, `post_tags`, cột `categories.parent_id` và 3 Index tối ưu. |
| `database.sql` | Cập nhật | Đồng bộ schema mới cho các bản cài đặt sạch sau này. |
| `backend/api/tags.php` | Tạo mới | API CRUD danh sách thẻ (Tags). |
| `backend/api/categories.php` | Cập nhật | Hỗ trợ `parent_id`, `?format=tree`, ràng buộc tối đa 2 tầng. |
| `backend/api/posts.php` | Cập nhật | Hỗ trợ `tags`, `include_children=1`, và tìm kiếm `FULLTEXT` có fallback `LIKE`. |
| `frontend/admin.html` / `admin.js` / `style.css` | Cập nhật | Tab Tags, Tag Chip Input trong `#postModal`, dropdown Danh mục cha trong `#categoryModal`. |
| `frontend/index.html` / `post.html` / `public.js` | Cập nhật | Sidebar cây 2 tầng, lọc theo `?tag=`, hiển thị chip `#tag` cuối bài viết. |

---

## 6. Ràng buộc Bảo mật & Kiểm chứng Hiệu năng

- **Bảo mật:**
  - Mọi nhánh `POST`/`PUT`/`DELETE` của `tags.php` bắt buộc gọi `auth_check.php`.
  - Xử lý chuỗi tìm kiếm `BOOLEAN MODE` (loại bỏ các ký tự điều khiển đặc biệt `+ - > < ( ) ~ * "` trước khi truyền vào `AGAINST`) để tránh lỗi cú pháp MySQL Full-Text.
  - Giới hạn tối đa `10` tag cho mỗi bài viết để tránh spam bản ghi trong `post_tags`.
- **Kiểm chứng hiệu năng SQL (`EXPLAIN`):**
  - Chạy `EXPLAIN SELECT ... FROM posts WHERE status = 'published' ORDER BY created_at DESC LIMIT 15;` → xác nhận sử dụng `idx_posts_status_created` (không còn `Using filesort` trên toàn bảng).
  - Chạy `EXPLAIN SELECT ... FROM posts WHERE MATCH(title, content) AGAINST ('closure' IN BOOLEAN MODE);` → xác nhận `type = fulltext` với `key = ft_posts_title_content`.

---

## 7. Kịch bản Kiểm thử Chấp nhận (Acceptance Criteria)

1. **Migration an toàn:** Chạy `001_phase3_tags_hierarchy_indexes.sql` trên database đang có 105+ bài viết không làm mất dữ liệu cũ; các bài cũ vẫn mở và sửa bình thường.
2. **CRUD Tags & Gắn thẻ:** Tạo bài viết gắn 3 tag (`#php`, `#mysql`, `#pdo`) → hiển thị đúng 3 chip ở `post.html` → bấm `#mysql` lọc đúng các bài có tag đó → xóa tag trong Tab **Thẻ (Tags)** không làm ảnh hưởng bài viết.
3. **Danh mục 2 tầng:** Tạo danh mục con `PHP` thuộc `Lập trình` → thử tạo danh mục cháu thuộc `PHP` phải bị từ chối (`400`) → chọn `Lập trình` trên trang chủ hiển thị cả bài của `Lập trình` và `PHP`.
4. **Tìm kiếm nhanh:** Tìm từ khóa dài (`"closure"`, `"prepared statements"`) dùng `FULLTEXT`; tìm từ khóa ngắn 2 ký tự (`"AI"`, `"JS"`) fallback về `LIKE` vẫn trả đủ kết quả.
5. **Bảo mật:** Gọi `POST`/`PUT`/`DELETE` vào `tags.php` khi chưa đăng nhập trả HTTP `401`.
