# Tài Liệu Đặc Tả REST API — My Knowledge

Tài liệu liệt kê và mô tả chi tiết toàn bộ các endpoint PHP REST API hiện có trong thư mục `backend/api/` của dự án **My Knowledge**.

---

## 1. Quy ước chung

- **Base URL (Local XAMPP):** `http://localhost/my-knowledge/backend/api`
- **Base URL (Frontend JS):** `../backend/api` (khai báo trong `frontend/js/api.js`)
- **Định dạng dữ liệu:** JSON (`Content-Type: application/json; charset=utf-8`), ngoại trừ `upload.php` dùng `multipart/form-data`.
- **Cơ chế xác thực:** PHP Session Cookie (`PHPSESSID`).
  - Ở Frontend: sử dụng `xhrFields: { withCredentials: true }`.
  - Ở CLI (`curl`): lưu cookie khi đăng nhập bằng `-c cookie.txt` và gửi kèm ở các request sau bằng `-b cookie.txt`.
- **Cấu trúc JSON phản hồi chuẩn (`backend/helpers/response.php`):**
  ```json
  {
    "status": "success | error",
    "message": "Thông báo mô tả kết quả",
    "data": {}
  }
  ```

### Bảng mã HTTP Status Code
| Mã HTTP | Ý nghĩa |
| :-: | :--- |
| `200` | Thành công (GET, PUT, DELETE, login/logout, bulk) |
| `201` | Tạo mới tài nguyên thành công (POST tạo danh mục, bài viết, upload ảnh) |
| `400` | Dữ liệu đầu vào không hợp lệ hoặc thiếu trường bắt buộc |
| `401` | Chưa đăng nhập hoặc sai thông tin đăng nhập |
| `404` | Không tìm thấy tài nguyên theo `id` hoặc `slug` |
| `405` | Phương thức HTTP không được hỗ trợ |
| `500` | Lỗi máy chủ hoặc lỗi cấu hình/kết nối cơ sở dữ liệu (Fail-Fast) |

---

## 2. Bảng tổng hợp nhanh các Endpoints

| Nhóm | Method | Endpoint | Yêu cầu Auth | Mô tả ngắn |
| :--- | :---: | :--- | :---: | :--- |
| **Auth** | `POST` | `/auth.php?action=login` | Không | Đăng nhập và tạo PHP Session |
| **Auth** | `POST` | `/auth.php?action=logout` | Không* | Hủy PHP Session và đăng xuất |
| **Auth** | `GET` | `/auth.php?action=me` | Có | Lấy thông tin tài khoản đang đăng nhập |
| **Categories** | `GET` | `/categories.php` | Không | Lấy danh sách danh mục kèm `parent_id`, `parent_name`, `post_count` (hỗ trợ `?format=tree`) |
| **Categories** | `POST` | `/categories.php` | Có | Tạo danh mục mới (hỗ trợ `parent_id` tối đa 2 cấp, tự sinh `slug`) |
| **Categories** | `PUT` | `/categories.php?id={id}` | Có | Cập nhật tên/mô tả/`parent_id` danh mục (tự cập nhật `slug`) |
| **Categories** | `DELETE` | `/categories.php?id={id}` | Có | Xóa danh mục (bài viết cũ thành `category_id = NULL`) |
| **Tags** | `GET` | `/tags.php` | Không | Lấy danh sách thẻ kèm `post_count` (hỗ trợ `?q=` tìm nhanh) |
| **Tags** | `POST` | `/tags.php` | Có | Tạo thẻ mới (tự sinh `slug` không dấu) |
| **Tags** | `PUT` | `/tags.php?id={id}` | Có | Đổi tên thẻ và cập nhật `slug` |
| **Tags** | `DELETE` | `/tags.php?id={id}` | Có | Xóa thẻ (`post_tags` tự dọn sạch nhờ `ON DELETE CASCADE`) |
| **Posts** | `GET` | `/posts.php` | Không | Lấy danh sách bài viết (lọc danh mục/cha-con/tag/trạng thái, tìm FULLTEXT/LIKE, sắp xếp, phân trang) |
| **Posts** | `GET` | `/posts.php?id={id}` | Không | Lấy chi tiết 1 bài viết theo `id` |
| **Posts** | `GET` | `/posts.php?slug={slug}` | Không | Lấy chi tiết 1 bài viết theo `slug` |
| **Posts** | `POST` | `/posts.php` | Có | Tạo bài viết mới (tự sinh `slug` duy nhất) |
| **Posts** | `POST` | `/posts.php?action=bulk` | Có | Thao tác hàng loạt: đổi danh mục, đổi trạng thái, xóa |
| **Posts** | `PUT` | `/posts.php?id={id}` | Có | Cập nhật thông tin bài viết |
| **Posts** | `DELETE` | `/posts.php?id={id}` | Có | Xóa 1 bài viết |
| **Upload** | `POST` | `/upload.php` | Có | Tải ảnh lên `backend/uploads/` *(hiện UI Admin đang dùng URL)* |

---

## 3. Chi tiết từng nhóm API

### A. Xác thực (`backend/api/auth.php`)

#### 1. Đăng nhập — `POST /auth.php?action=login`
- **Request Body (JSON):**
  ```json
  {
    "username": "admin",
    "password": "your_password"
  }
  ```
- **Xử lý:** Kiểm tra mật khẩu bằng `password_verify()`, gọi `session_regenerate_id(true)` và lưu `user_id`, `username`, `role` vào `$_SESSION`.
- **Response (`200 OK`):**
  ```json
  {
    "status": "success",
    "message": "Đăng nhập thành công",
    "data": {
      "user": {
        "id": 1,
        "username": "admin",
        "full_name": "Quản trị viên",
        "role": "admin",
        "created_at": "2026-12-05 11:14:23"
      }
    }
  }
  ```
- **Lỗi thường gặp:** `400` (thiếu username/password), `401` (sai tài khoản hoặc mật khẩu).

#### 2. Đăng xuất — `POST /auth.php?action=logout`
- **Request Body:** Không cần.
- **Xử lý:** Xóa `$_SESSION`, hủy cookie `PHPSESSID` và gọi `session_destroy()`.
- **Response (`200 OK`):** `data: null`.

#### 3. Kiểm tra phiên đăng nhập — `GET /auth.php?action=me`
- **Yêu cầu Auth:** Có (kiểm tra `$_SESSION['user_id']`).
- **Response (`200 OK`):** Trả về `{ "user": { "id", "username", "full_name", "role", "created_at" } }`.
- **Lỗi:** `401` nếu chưa đăng nhập hoặc user không tồn tại.

---

### B. Danh mục (`backend/api/categories.php`)

#### 1. Lấy danh sách danh mục — `GET /categories.php`
- **Yêu cầu Auth:** Không.
- **Query Params (tùy chọn):** `?format=tree` trả về cây 2 tầng (`children[]` và `total_post_count`).
- **Response (`200 OK`):** Mảng các object danh mục sắp xếp theo phân cấp cha → con, kèm `parent_id`, `parent_name`, `post_count`:
  ```json
  {
    "status": "success",
    "message": "Lấy danh sách danh mục thành công",
    "data": [
      {
        "id": 1,
        "parent_id": null,
        "parent_name": null,
        "name": "Lập trình",
        "slug": "lap-trinh",
        "description": "Ghi chú về PHP, JavaScript, MySQL...",
        "created_at": "2026-12-05 11:14:23",
        "updated_at": "2026-12-05 11:14:23",
        "post_count": 18
      }
    ]
  }
  ```

#### 2. Tạo danh mục mới — `POST /categories.php`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Request Body (JSON):**
  ```json
  {
    "name": "PHP",
    "parent_id": 1,
    "description": "Mô tả tùy chọn"
  }
  ```
- **Xử lý:** Hỗ trợ phân cấp tối đa 2 tầng (`parent_id` phải là danh mục cấp 1 đang tồn tại hoặc `null`). Tự động chuyển `name` có dấu tiếng Việt thành `slug` không dấu duy nhất.
- **Response (`201 Created`):** Trả về object danh mục vừa tạo (`post_count: 0`).

#### 3. Cập nhật danh mục — `PUT /categories.php?id={id}`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Query Param:** `id` (bắt buộc, số nguyên dương).
- **Request Body (JSON):**
  ```json
  {
    "name": "Lập trình Web",
    "parent_id": null,
    "description": "Ghi chú cập nhật"
  }
  ```
- **Xử lý:** Chặn tự tham chiếu (`parent_id === id`), chặn tạo cấp 3 (không chọn danh mục con làm cha, không chuyển danh mục đang có con thành cấp 2). Nếu `name` thay đổi, tự sinh lại `slug` duy nhất.
- **Response (`200 OK`):** Trả về object danh mục sau cập nhật (kèm `post_count`).
- **Lỗi:** `400`, `401`, `404`.

#### 4. Xóa danh mục — `DELETE /categories.php?id={id}`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Query Param:** `id` (bắt buộc).
- **Xử lý:** Xóa bản ghi trong bảng `categories`. Nhờ khóa ngoại `ON DELETE SET NULL`, các bài viết cũ thuộc danh mục này vẫn được giữ nguyên với `category_id = NULL` (và các danh mục con nếu có chuyển về `parent_id = NULL`).
- **Response (`200 OK`):** `data: null`.

---

### B2. Thẻ gắn — Tags (`backend/api/tags.php`)

#### 1. Lấy danh sách thẻ — `GET /tags.php`
- **Yêu cầu Auth:** Không.
- **Query Params (tùy chọn):** `?q={keyword}` tìm thẻ theo `name` hoặc `slug`.
- **Response (`200 OK`):** Mảng các object thẻ sắp xếp theo `post_count DESC, name ASC`:
  ```json
  {
    "status": "success",
    "message": "Lấy danh sách thẻ thành công",
    "data": [
      {
        "id": 1,
        "name": "MySQL",
        "slug": "mysql",
        "created_at": "2026-12-20 14:40:00",
        "post_count": 5
      }
    ]
  }
  ```

#### 2. Tạo thẻ mới — `POST /tags.php`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Request Body (JSON):** `{ "name": "MySQL" }` (tối đa 60 ký tự).
- **Response (`201 Created`):** Trả về object thẻ vừa tạo.

#### 3. Cập nhật thẻ — `PUT /tags.php?id={id}`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Request Body (JSON):** `{ "name": "MySQL 8" }`. Tự cập nhật `slug` duy nhất nếu đổi tên.
- **Response (`200 OK`):** Trả về object thẻ sau cập nhật.

#### 4. Xóa thẻ — `DELETE /tags.php?id={id}`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Xử lý:** Xóa thẻ trong `tags` (các liên kết trong `post_tags` tự xóa theo `ON DELETE CASCADE`, không làm mất bài viết).
- **Response (`200 OK`):** `data: null`.

---

### C. Bài viết (`backend/api/posts.php`)

#### 1. Lấy chi tiết 1 bài viết — `GET /posts.php?id={id}` hoặc `GET /posts.php?slug={slug}`
- **Yêu cầu Auth:** Không.
- **Xử lý:** Nếu truyền `id` thì ưu tiên tìm theo `id`, ngược lại tìm theo `slug`. Trả kèm `category_name`. Nội dung `content` trả về nguyên bản (nếu dữ liệu cũ từng bị encode thành `&lt;...` thì tự giải mã qua `html_entity_decode`).
- **Response (`200 OK`):**
  ```json
  {
    "status": "success",
    "message": "Lấy chi tiết bài viết thành công",
    "data": {
      "id": 7,
      "user_id": 1,
      "category_id": 5,
      "title": "Làm Chủ Closure Trong JavaScript (Dành Cho Tester)",
      "slug": "lam-chu-closure-trong-javascript-danh-cho-tester",
      "excerpt": null,
      "content": "...",
      "thumbnail": "https://example.com/cover.jpg",
      "status": "published",
      "created_at": "2026-12-09 20:35:20",
      "updated_at": "2026-12-09 20:35:20",
      "category_name": "Javascript"
    }
  }
  ```
- **Lỗi:** `404` nếu không tìm thấy.

#### 2. Lấy danh sách bài viết — `GET /posts.php`
- **Yêu cầu Auth:** Không.
- **Query Parameters hỗ trợ:**
  | Tham số | Giá trị hợp lệ | Mô tả |
  | :--- | :--- | :--- |
  | `category_id` | Số nguyên dương hoặc `uncategorized` | Lọc theo danh mục (`uncategorized` lọc bài có `category_id IS NULL`) |
  | `include_children` | `1` | Khi truyền kèm `category_id`, gộp cả bài viết của các danh mục con |
  | `tag` / `tag_id` | Chuỗi `slug` / số nguyên dương | Lọc bài viết theo thẻ gắn (`post_tags` + `tags`) |
  | `status` | `published` \| `draft` \| `all` | Lọc theo trạng thái bài viết (mặc định không lọc / `all`) |
  | `q` | Chuỗi từ khóa | Tìm kiếm `FULLTEXT` (`MATCH ... AGAINST` cho từ ≥ 3 ký tự), tự fallback `LIKE` cho từ ngắn 1–2 ký tự |
  | `sort` | `newest` \| `oldest` \| `updated` \| `title_asc` | Sắp xếp theo whitelist cố định (mặc định `newest`) |
  | `page` | Số nguyên `>= 1` | Khi có truyền `page`, bật chế độ phân trang server-side |
  | `limit` | Số nguyên `1..100` (mặc định `15`) | Số bài viết mỗi trang (chỉ dùng khi có `page`) |
- **Response (`200 OK`):**
  - **Không truyền `page` (Trang chủ `index.html`):** `data` là mảng các object bài viết.
  - **Có truyền `page` (Trang quản trị `admin.html`):**
    ```json
    {
      "status": "success",
      "message": "Lấy danh sách bài viết thành công",
      "data": {
        "items": [ /* danh sách bài viết trang hiện tại */ ],
        "pagination": {
          "page": 1,
          "limit": 15,
          "total": 105,
          "total_pages": 7
        },
        "summary": {
          "total_posts": 105,
          "published_posts": 105,
          "draft_posts": 0
        }
      }
    }
    ```

#### 3. Tạo bài viết mới — `POST /posts.php`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Request Body (JSON):**
  ```json
  {
    "title": "Tiêu đề bài viết",
    "category_id": 1,
    "excerpt": "Tóm tắt ngắn (tùy chọn)",
    "tags": ["PHP", "MySQL", "PDO"],
    "content": "<p>Nội dung HTML hoặc Markdown</p>",
    "thumbnail": "https://example.com/cover.jpg",
    "status": "published"
  }
  ```
- **Quy tắc:** `title` và `content` bắt buộc. `category_id`, `excerpt`, `thumbnail` có thể `null`. `tags` tối đa `10` thẻ (tự tạo thẻ mới nếu chưa có trong bảng `tags`, đồng bộ trong PDO Transaction). `status` mặc định `'published'` (chỉ nhận `'draft'` hoặc `'published'`). Tự sinh `slug` duy nhất từ `title`.
- **Response (`201 Created`):** Trả về object bài viết vừa tạo (kèm `category_name` và mảng `tags`).

#### 4. Thao tác hàng loạt — `POST /posts.php?action=bulk`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Giới hạn:** `ids` là mảng gồm từ `1` đến tối đa `100` ID nguyên dương; thực thi trong **PDO Transaction**.
- **Request Body (JSON) theo 3 loại `action_type`:**
  - **Đổi danh mục (`change_category`):**
    ```json
    { "action_type": "change_category", "ids": [1, 2, 3], "category_id": 4 }
    ```
    *(Truyền `"category_id": null` để chuyển sang **Chưa phân loại**.)*
  - **Đổi trạng thái (`change_status`):**
    ```json
    { "action_type": "change_status", "ids": [1, 2, 3], "status": "draft" }
    ```
  - **Xóa hàng loạt (`delete`):**
    ```json
    { "action_type": "delete", "ids": [1, 2, 3] }
    ```
- **Response (`200 OK`):**
  ```json
  {
    "status": "success",
    "message": "Đã chuyển 3 bài viết sang trạng thái Bản nháp",
    "data": {
      "action_type": "change_status",
      "requested_count": 3,
      "affected_rows": 3
    }
  }
  ```

#### 5. Cập nhật bài viết — `PUT /posts.php?id={id}`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Query Param:** `id` (bắt buộc).
- **Request Body (JSON):** Truyền các trường cần cập nhật (`title`, `category_id`, `excerpt`, `content`, `thumbnail`, `status`). Nếu đổi `title`, tự sinh lại `slug` duy nhất.
- **Response (`200 OK`):** Trả về object bài viết sau cập nhật.

#### 6. Xóa bài viết — `DELETE /posts.php?id={id}`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Query Param:** `id` (bắt buộc).
- **Response (`200 OK`):** `data: null`.

---

### D. Tải ảnh lên máy chủ (`backend/api/upload.php`)

> [!NOTE]
> Hiện tại giao diện quản trị (`frontend/admin.html`) đã chuyển sang dùng **URL ảnh bìa** để tiết kiệm dung lượng hosting. Endpoint `upload.php` vẫn tồn tại sẵn ở Backend và được bảo vệ bởi `auth_check.php` cùng `backend/uploads/.htaccess` (chặn thực thi PHP).

- **Endpoint:** `POST /upload.php`
- **Yêu cầu Auth:** Có (`auth_check.php`).
- **Request:** `multipart/form-data` với tên trường file là `image`.
- **Kiểm tra bảo mật:**
  - Phần mở rộng cho phép: `jpg`, `jpeg`, `png`, `webp`.
  - MIME type thực tế (qua `finfo_file`): `image/jpeg`, `image/png`, `image/webp`.
  - Dung lượng tối đa: `5MB`.
  - Tên file được đổi ngẫu nhiên bằng `bin2hex(random_bytes(16))` lưu tại `backend/uploads/`.
- **Response (`201 Created`):**
  ```json
  {
    "status": "success",
    "message": "Tải ảnh lên thành công",
    "data": {
      "filename": "a1b2c3...jpg",
      "path": "uploads/a1b2c3...jpg",
      "url": "backend/uploads/a1b2c3...jpg"
    }
  }
  ```

---

## 4. Ví dụ sử dụng nhanh

### Gọi từ Frontend (`frontend/js/api.js`)
```javascript
// Lấy danh sách bài viết trang 1 (15 bài/trang), lọc theo danh mục & sắp xếp
const res = await apiRequest('posts.php?page=1&limit=15&category_id=1&status=published&sort=newest');

// Chuyển hàng loạt bài viết sang bản nháp
await apiRequest('posts.php?action=bulk', 'POST', {
    action_type: 'change_status',
    ids: [10, 11],
    status: 'draft',
});
```

### Kiểm thử nhanh bằng `curl`
```bash
# 1. Đăng nhập và lưu session cookie
curl -c cookie.txt -X POST -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' \
  "http://localhost/my-knowledge/backend/api/auth.php?action=login"

# 2. Lấy danh sách bài viết có phân trang
curl "http://localhost/my-knowledge/backend/api/posts.php?page=1&limit=15"

# 3. Đổi tên danh mục
curl -b cookie.txt -X PUT -H "Content-Type: application/json" \
  -d '{"name":"Lập trình Web","description":"PHP, JS, MySQL"}' \
  "http://localhost/my-knowledge/backend/api/categories.php?id=1"
```
