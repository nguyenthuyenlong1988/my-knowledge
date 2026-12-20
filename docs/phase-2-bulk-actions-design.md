# Tài Liệu Thiết Kế Kỹ Thuật — Giai Đoạn 2: Thao Tác Hàng Loạt (Bulk Actions)

Tài liệu thiết kế chi tiết cho **Giai đoạn 2** từ kế hoạch [admin-optimization-plan.md](./admin-optimization-plan.md), tiếp nối nền tảng phân trang và bộ lọc của [phase-1-admin-design.md](./phase-1-admin-design.md).

---

## 1. Mục tiêu & Nguyên tắc thiết kế

- **Xử lý nhanh nhiều bài viết cùng lúc:** Cho phép chọn nhiều bài viết trên bảng quản trị để **Đổi danh mục**, **Đổi trạng thái (Xuất bản / Bản nháp)** hoặc **Xóa hàng loạt** chỉ trong một thao tác.
- **An toàn dữ liệu (Atomicity):** Toàn bộ thao tác ghi hàng loạt chạy bên trong **PDO Transaction** (`beginTransaction()` / `commit()` / `rollBack()`).
- **Tránh thao tác nhầm:** Reset danh sách đang chọn khi người dùng chuyển trang hoặc thay đổi bộ lọc, đồng thời hiển thị hộp thoại xác nhận nêu rõ số lượng bài viết trước khi xóa.
- **Tương thích ngược 100% & không đổi Schema DB:** Mở rộng trên `backend/api/posts.php` bằng tham số `?action=bulk`, không ảnh hưởng tới `POST posts.php` tạo bài viết thông thường.

---

## 2. Thiết kế Backend REST API

### 2.1. Endpoint: `POST backend/api/posts.php?action=bulk`

- **Phân quyền:** Bắt buộc `require_once __DIR__ . '/../middleware/auth_check.php'` (trả `401` nếu chưa đăng nhập).
- **Định tuyến trong `posts.php`:**
  - Trong nhánh `if ($method === 'POST')`, kiểm tra `($_GET['action'] ?? '') === 'bulk'` ngay đầu nhánh (sau `auth_check.php`). Nếu khớp thì xử lý Bulk Actions rồi gọi `sendJson()` kết thúc; ngược lại chạy luồng tạo bài viết mới như hiện tại.

### 2.2. Cấu trúc Request Body & 3 Hành động được phép (`action_type`)

#### A. Đổi danh mục hàng loạt (`change_category`)
```json
{
  "action_type": "change_category",
  "ids": [12, 15, 18],
  "category_id": 4
}
```
*(Truyền `"category_id": null` hoặc `""` nếu muốn chuyển các bài đã chọn sang **Chưa phân loại**.)*

#### B. Đổi trạng thái hàng loạt (`change_status`)
```json
{
  "action_type": "change_status",
  "ids": [12, 15, 18],
  "status": "draft"
}
```
*(Chỉ chấp nhận `status` thuộc whitelist `['published', 'draft']`.)*

#### C. Xóa bài viết hàng loạt (`delete`)
```json
{
  "action_type": "delete",
  "ids": [12, 15, 18]
}
```

### 2.3. Quy tắc kiểm tra dữ liệu (Validation)
1. `ids` phải là mảng, lọc thành các số nguyên dương duy nhất (`array_values(array_unique(array_filter(array_map('intval', $ids), fn($id) => $id > 0)))`).
2. Số lượng `ids` phải từ `1` đến tối đa `100` phần tử mỗi request (trả `400` nếu rỗng hoặc vượt quá `100`).
3. `action_type` phải thuộc whitelist `['change_category', 'change_status', 'delete']` (trả `400` nếu không hợp lệ).
4. Với `change_category`: nếu `category_id !== null`, phải kiểm tra tồn tại trong bảng `categories` (trả `400` nếu không tồn tại).
5. Với `change_status`: `status` phải là `'published'` hoặc `'draft'` (trả `400` nếu sai).

### 2.4. Truy vấn PDO Prepared Statements an toàn
Tạo chuỗi placeholder vị trí động từ độ dài mảng `$ids`:
```php
$placeholders = implode(', ', array_fill(0, count($ids), '?'));
```
- **Đổi danh mục:**
  ```sql
  UPDATE posts SET category_id = ? WHERE id IN (?, ?, ...)
  ```
- **Đổi trạng thái:**
  ```sql
  UPDATE posts SET status = ? WHERE id IN (?, ?, ...)
  ```
- **Xóa hàng loạt:**
  ```sql
  DELETE FROM posts WHERE id IN (?, ?, ...)
  ```
Toàn bộ bọc trong `$pdo->beginTransaction()` ... `$pdo->commit()` (nếu có `Throwable` thì `$pdo->rollBack()` và trả JSON `500`).

### 2.5. Hợp đồng JSON Response (`200 OK`)
```json
{
  "status": "success",
  "message": "Đã cập nhật trạng thái cho 3 bài viết",
  "data": {
    "action_type": "change_status",
    "requested_count": 3,
    "affected_rows": 3
  }
}
```

---

## 3. Thiết kế Giao diện UI/UX (`frontend/admin.html`)

### 3.1. Sơ đồ bố cục khu vực Tab Bài viết

```text
+-------------------------------------------------------------------------+
| [🔍 Tìm kiếm...] [Danh mục ▾] [Trạng thái ▾] [Sắp xếp ▾] [15 / trang ▾] |
+-------------------------------------------------------------------------+
| [ Bulk Action Bar — chỉ hiện khi có >= 1 bài được chọn ]                |
| Đã chọn 3 bài viết (Bỏ chọn)                                            |
| [Chuyển danh mục ▾] [Áp dụng] | [Xuất bản] [Chuyển nháp] | [Xóa đã chọn]|
+-------------------------------------------------------------------------+
| [☐] | ẢNH | TIÊU ĐỀ (+ Xem ↗) | DANH MỤC | TRẠNG THÁI | NGÀY | THAO TÁC |
| [☑] | ... | ...               | ...      | Công khai  | ...  | Sửa Xóa  |
| [☑] | ... | ...               | ...      | Bản nháp   | ...  | Sửa Xóa  |
+-------------------------------------------------------------------------+
```

### 3.2. Chi tiết các phần tử HTML mới trong `frontend/admin.html`
- **Thanh Bulk Action Bar (`#bulkActionBar.admin-bulk-bar.hidden`):**
  - Nhãn đếm: `<span id="bulkSelectedCount">Đã chọn 0 bài viết</span>` + nút `<button id="bulkClearBtn">Bỏ chọn</button>`.
  - Nhóm đổi danh mục: `<select id="bulkCategorySelect">` (gồm `-- Chuyển danh mục --`, `Chưa phân loại`, và danh sách danh mục động) + nút `<button id="bulkApplyCategoryBtn">Áp dụng</button>`.
  - Nhóm đổi trạng thái: `<button id="bulkPublishBtn">Xuất bản</button>` và `<button id="bulkDraftBtn">Chuyển nháp</button>`.
  - Nút xóa: `<button id="bulkDeleteBtn" class="btn-danger btn-sm">Xóa đã chọn</button>`.
- **Cột Checkbox trên `#adminPostsTable`:**
  - Ở `<thead>`: `<th style="width: 42px;"><input type="checkbox" id="selectAllPosts" class="bulk-checkbox" aria-label="Chọn tất cả trang này"></th>`.
  - Ở `<tbody>`: mỗi dòng có `<td><input type="checkbox" class="bulk-checkbox post-row-checkbox" value="{id}"></td>`, các dòng trống/loading cập nhật `colspan="7"`.

---

## 4. Thiết kế Quản lý Trạng thái (`frontend/js/admin.js`)

### 4.1. Mở rộng `adminState`
```javascript
selectedPostIds: new Set(),
```

### 4.2. Quy tắc tương tác Checkbox & Bulk Bar
1. **Chọn/bỏ chọn từng dòng (`.post-row-checkbox`):**
   - Thêm/xóa `id` trong `adminState.selectedPostIds`, thêm class `.is-selected` lên thẻ `<tr>` để người dùng dễ nhìn dòng đang chọn.
   - Đồng bộ trạng thái `#selectAllPosts`:
     - `checked = true` nếu chọn toàn bộ dòng trên trang hiện tại.
     - `indeterminate = true` nếu chọn một phần (`0 < selected < totalVisible`).
2. **Chọn/bỏ chọn tất cả (`#selectAllPosts`):**
   - Tích hoặc bỏ tích toàn bộ `.post-row-checkbox` trên trang hiện tại và cập nhật `selectedPostIds`.
3. **Hiển thị `#bulkActionBar`:**
   - Hiện thanh công cụ khi `selectedPostIds.size > 0`, cập nhật chữ `"Đã chọn N bài viết"`, ẩn khi `size === 0`.
4. **Reset lựa chọn an toàn:**
   - Tự động gọi `clearSelection()` mỗi khi: chuyển trang, đổi bộ lọc/tìm kiếm, chuyển tab, hoặc hoàn tất một hành động Bulk.
5. **Xử lý sau khi gọi `POST posts.php?action=bulk`:**
   - Khóa tạm các nút trong `#bulkActionBar` khi đang gửi request để chống click đúp.
   - Khi thành công: gọi `clearSelection()`, sau đó chạy `Promise.all([loadPosts(), loadCategories()])` để cập nhật đồng bộ bảng, phân trang, Summary Cards và `post_count` bên Tab Danh mục.
   - Nếu gặp `401`: chuyển hướng ngay về `login.html`.

---

## 5. Thiết kế CSS (`frontend/css/style.css`)

- **`.admin-bulk-bar`:** Nền nhấn nhẹ `--accent-soft`, viền `--accent-color`, bo góc `--radius-md`, flex wrap gọn gàng (trái là bộ đếm + nút bỏ chọn, phải là nhóm hành động).
- **`.bulk-checkbox`:** Kích thước `16px x 16px`, `accent-color: var(--accent-color)`, dễ bấm trên cả desktop và mobile.
- **`.admin-table tbody tr.is-selected`:** Highlight nhẹ nền hàng đang được tích chọn (`background-color: var(--accent-soft)`).
- **Responsive (`< 768px`):** Các nhóm nút trong `.admin-bulk-bar` tự xuống dòng gọn gàng, không bị tràn ngang.

---

## 6. Ràng buộc Bảo mật & Hiệu năng

| Hạng mục | Biện pháp kỹ thuật |
| :--- | :--- |
| **Chống SQL Injection** | Mọi ID được ép kiểu `(int)` và ràng buộc qua placeholder `?` trong PDO Prepared Statement. |
| **Phân quyền** | Nhánh `action=bulk` chạy sau `require_once __DIR__ . '/../middleware/auth_check.php'`. |
| **Giới hạn tải** | Chặn tối đa `100` ID mỗi request bulk. |
| **Chống xóa nhầm** | Bắt buộc xác nhận `window.confirm()` nêu rõ số bài sẽ bị xóa vĩnh viễn; tự reset chọn khi đổi trang/lọc. |
| **Toàn vẹn dữ liệu** | Bọc trong PDO Transaction; tự `rollBack()` nếu có lỗi phát sinh. |

---

## 7. Kịch bản Kiểm thử Chấp nhận (Acceptance Criteria)

1. **Bảo mật `401`:** Gọi `POST backend/api/posts.php?action=bulk` khi chưa đăng nhập → trả HTTP `401`.
2. **Đổi danh mục hàng loạt:** Chọn 3 bài viết → chọn danh mục mới → bấm **Áp dụng** → cả 3 bài đổi sang danh mục mới, `post_count` bên Tab Danh mục cập nhật đúng.
3. **Đổi trạng thái hàng loạt:** Chọn 2 bài `published` → bấm **Chuyển nháp** → badge đổi sang **Bản nháp**, Summary Card `Bản nháp` tăng thêm 2, và 2 bài đó ẩn khỏi `index.html`; sau đó chọn lại và bấm **Xuất bản** để khôi phục.
4. **Xóa hàng loạt:** Tạo 2 bài test → tích chọn cả 2 → bấm **Xóa đã chọn** → xác nhận `confirm()` → cả 2 bài bị xóa, tổng bài viết giảm đúng 2, thanh Bulk Bar tự ẩn.
5. **Tương tác UX:** Kiểm tra checkbox `#selectAllPosts` có trạng thái `indeterminate` khi chọn 1 phần, reset chọn khi chuyển trang/lọc, và hiển thị tốt trên Dark Mode & mobile (`< 768px`).
