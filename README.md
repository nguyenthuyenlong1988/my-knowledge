# My Knowledge — Website Lưu Trữ Kiến Thức Cá Nhân

Hệ thống quản lý và lưu trữ kiến thức cá nhân được thiết kế theo kiến trúc **tách biệt hoàn toàn (Decoupled Architecture)** giữa **Frontend** (HTML5 / CSS3 / JavaScript / jQuery) và **Backend** (PHP REST API + MySQL).

---

## 1. Công nghệ sử dụng

- **Backend:** PHP 8.x (thuần, hướng đối tượng / PDO), MySQL (`utf8mb4_unicode_ci`)
- **Frontend:** HTML5, CSS3, JavaScript (ES6+), jQuery (AJAX)
- **Xác thực:** Token-based Authentication (Bearer Token / JWT hoặc Session Token lưu trong `Authorization` header)
- **Môi trường phát triển:** XAMPP (Apache + MySQL + PHP)

---

## 2. Cấu trúc thư mục dự án

```text
my-knowledge/
├── database.sql                 # Script khởi tạo DB, 3 bảng (users, categories, posts) & dữ liệu mẫu
├── README.md                    # Tài liệu kiến trúc & đặc tả REST API (file này)
│
├── backend/                     # PHP REST API (Chỉ xử lý logic & trả về JSON)
│   ├── .htaccess                # Rewrite URL điều hướng toàn bộ request về index.php
│   ├── index.php                # Entry point & Router chính của API
│   ├── config/
│   │   ├── database.php         # Cấu hình kết nối MySQL qua PDO (charset=utf8mb4)
│   │   └── cors.php             # Cấu hình CORS headers & JSON response headers
│   ├── helpers/
│   │   ├── response.php         # Hàm chuẩn hóa JSON response (success / error + HTTP status code)
│   │   ├── auth.php             # Tạo/kiểm tra Bearer Token & middleware xác thực admin
│   │   └── validator.php        # Kiểm tra dữ liệu đầu vào & tạo slug tiếng Việt
│   └── controllers/
│       ├── AuthController.php      # Xử lý đăng nhập, đăng xuất, thông tin user hiện tại
│       ├── CategoryController.php  # CRUD danh mục kiến thức
│       └── PostController.php      # CRUD bài viết, lọc theo danh mục, tìm kiếm
│
└── frontend/                    # Giao diện người dùng (Tĩnh, gọi API qua jQuery AJAX)
    ├── index.html               # Trang chủ: danh sách bài viết, tìm kiếm & lọc theo danh mục
    ├── post.html                # Trang chi tiết bài viết
    ├── login.html               # Trang đăng nhập quản trị
    ├── admin.html               # Trang quản trị: thêm/sửa/xóa bài viết và danh mục
    └── assets/
        ├── css/
        │   └── style.css        # Giao diện responsive, typography & styling
        └── js/
            ├── config.js        # Khai báo API_BASE_URL & helper gọi $.ajax kèm Token
            ├── app.js           # Logic trang chủ & trang chi tiết bài viết
            ├── auth.js          # Logic đăng nhập / lưu token / đăng xuất
            └── admin.js         # Logic CRUD bài viết & danh mục trong trang quản trị
```

---

## 3. Quy ước chung của REST API

- **Base URL:** `http://localhost/my-knowledge/backend/api` (hoặc cấu hình VirtualHost tương ứng)
- **Content-Type:** `application/json; charset=utf-8`
- **Xác thực:** Các endpoint yêu cầu quyền quản trị phải gửi kèm header:
  ```http
  Authorization: Bearer <token>
  ```
- **Cấu trúc JSON trả về chuẩn:**
  - Thành công:
    ```json
    {
      "success": true,
      "message": "Thành công",
      "data": {}
    }
    ```
  - Thất bại:
    ```json
    {
      "success": false,
      "message": "Mô tả lỗi chi tiết",
      "errors": {}
    }
    ```

---

## 4. Danh sách REST API Endpoints

### A. Xác thực (`Auth`)

| Method | Endpoint | Mô tả | Yêu cầu Auth | Request Body / Params |
| :--- | :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | Đăng nhập, trả về token & thông tin user | Không | `{ "username": "...", "password": "..." }` |
| `POST` | `/api/auth/logout` | Đăng xuất / hủy token (nếu lưu server-side) | Có | — |
| `GET` | `/api/auth/me` | Lấy thông tin tài khoản đang đăng nhập | Có | — |

---

### B. Danh mục (`Categories`)

| Method | Endpoint | Mô tả | Yêu cầu Auth | Request Body / Params |
| :--- | :--- | :--- | :---: | :--- |
| `GET` | `/api/categories` | Lấy danh sách tất cả danh mục (kèm số lượng bài viết) | Không | — |
| `GET` | `/api/categories/{id}` | Lấy chi tiết một danh mục theo `id` | Không | Path param: `id` |
| `POST` | `/api/categories` | Tạo danh mục mới | Có (Admin) | `{ "name": "...", "description": "..." }` |
| `PUT` | `/api/categories/{id}` | Cập nhật thông tin danh mục | Có (Admin) | `{ "name": "...", "description": "..." }` |
| `DELETE` | `/api/categories/{id}` | Xóa danh mục (`category_id` của bài viết sẽ thành `NULL`) | Có (Admin) | Path param: `id` |

---

### C. Bài viết (`Posts`)

| Method | Endpoint | Mô tả | Yêu cầu Auth | Request Body / Params |
| :--- | :--- | :--- | :---: | :--- |
| `GET` | `/api/posts` | Lấy danh sách bài viết (hỗ trợ lọc, tìm kiếm, phân trang) | Không | Query: `?category_id=1&search=php&status=published&page=1&limit=10` |
| `GET` | `/api/posts/{id}` | Lấy chi tiết bài viết theo `id` hoặc `slug` | Không | Path param: `id` (hoặc `slug`) |
| `POST` | `/api/posts` | Tạo bài viết mới | Có (Admin) | `{ "category_id": 1, "title": "...", "excerpt": "...", "content": "...", "status": "published" }` |
| `PUT` | `/api/posts/{id}` | Cập nhật bài viết | Có (Admin) | `{ "category_id": 1, "title": "...", "excerpt": "...", "content": "...", "status": "draft" }` |
| `DELETE` | `/api/posts/{id}` | Xóa bài viết | Có (Admin) | Path param: `id` |

---

## 5. Thiết lập cơ sở dữ liệu ban đầu

1. Mở **phpMyAdmin** (hoặc MySQL CLI) trong XAMPP.
2. Import file `database.sql` ở thư mục gốc.
3. Database `my_knowledge` sẽ được tạo cùng 3 bảng (`users`, `categories`, `posts`) và dữ liệu mẫu:
   - **Tài khoản Admin mặc định:**
     - Username: `admin`
     - Password: `admin123`
   - **3 danh mục mẫu:** `Lập trình`, `Đọc sách`, `Kỹ năng`
   - **2 bài viết mẫu:** Có đầy đủ tiếng Việt có dấu và emoji (`utf8mb4_unicode_ci`).
