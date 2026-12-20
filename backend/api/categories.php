<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/response.php';

/**
 * Chuyển chuỗi tiếng Việt có dấu thành slug không dấu.
 */
function createSlug(string $text): string
{
    $vietnameseMap = [
        'à' => 'a', 'á' => 'a', 'ạ' => 'a', 'ả' => 'a', 'ã' => 'a',
        'â' => 'a', 'ầ' => 'a', 'ấ' => 'a', 'ậ' => 'a', 'ẩ' => 'a', 'ẫ' => 'a',
        'ă' => 'a', 'ằ' => 'a', 'ắ' => 'a', 'ặ' => 'a', 'ẳ' => 'a', 'ẵ' => 'a',
        'À' => 'a', 'Á' => 'a', 'Ạ' => 'a', 'Ả' => 'a', 'Ã' => 'a',
        'Â' => 'a', 'Ầ' => 'a', 'Ấ' => 'a', 'Ậ' => 'a', 'Ẩ' => 'a', 'Ẫ' => 'a',
        'Ă' => 'a', 'Ằ' => 'a', 'Ắ' => 'a', 'Ặ' => 'a', 'Ẳ' => 'a', 'Ẵ' => 'a',
        'đ' => 'd', 'Đ' => 'd',
        'è' => 'e', 'é' => 'e', 'ẹ' => 'e', 'ẻ' => 'e', 'ẽ' => 'e',
        'ê' => 'e', 'ề' => 'e', 'ế' => 'e', 'ệ' => 'e', 'ể' => 'e', 'ễ' => 'e',
        'È' => 'e', 'É' => 'e', 'Ẹ' => 'e', 'Ẻ' => 'e', 'Ẽ' => 'e',
        'Ê' => 'e', 'Ề' => 'e', 'Ế' => 'e', 'Ệ' => 'e', 'Ể' => 'e', 'Ễ' => 'e',
        'ì' => 'i', 'í' => 'i', 'ị' => 'i', 'ỉ' => 'i', 'ĩ' => 'i',
        'Ì' => 'i', 'Í' => 'i', 'Ị' => 'i', 'Ỉ' => 'i', 'Ĩ' => 'i',
        'ò' => 'o', 'ó' => 'o', 'ọ' => 'o', 'ỏ' => 'o', 'õ' => 'o',
        'ô' => 'o', 'ồ' => 'o', 'ố' => 'o', 'ộ' => 'o', 'ổ' => 'o', 'ỗ' => 'o',
        'ơ' => 'o', 'ờ' => 'o', 'ớ' => 'o', 'ợ' => 'o', 'ở' => 'o', 'ỡ' => 'o',
        'Ò' => 'o', 'Ó' => 'o', 'Ọ' => 'o', 'Ỏ' => 'o', 'Õ' => 'o',
        'Ô' => 'o', 'Ồ' => 'o', 'Ố' => 'o', 'Ộ' => 'o', 'Ổ' => 'o', 'Ỗ' => 'o',
        'Ơ' => 'o', 'Ờ' => 'o', 'Ớ' => 'o', 'Ợ' => 'o', 'Ở' => 'o', 'Ỡ' => 'o',
        'ù' => 'u', 'ú' => 'u', 'ụ' => 'u', 'ủ' => 'u', 'ũ' => 'u',
        'ư' => 'u', 'ừ' => 'u', 'ứ' => 'u', 'ự' => 'u', 'ử' => 'u', 'ữ' => 'u',
        'Ù' => 'u', 'Ú' => 'u', 'Ụ' => 'u', 'Ủ' => 'u', 'Ũ' => 'u',
        'Ư' => 'u', 'Ừ' => 'u', 'Ứ' => 'u', 'Ự' => 'u', 'Ử' => 'u', 'Ữ' => 'u',
        'ỳ' => 'y', 'ý' => 'y', 'ỵ' => 'y', 'ỷ' => 'y', 'ỹ' => 'y',
        'Ỳ' => 'y', 'Ý' => 'y', 'Ỵ' => 'y', 'Ỷ' => 'y', 'Ỹ' => 'y',
    ];

    $slug = strtr($text, $vietnameseMap);
    $slug = strtolower($slug);
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug) ?? '';
    $slug = trim($slug, '-');

    return $slug !== '' ? $slug : 'category-' . time();
}

/**
 * Đảm bảo slug là duy nhất trong bảng categories.
 */
function ensureUniqueCategorySlug(PDO $pdo, string $baseSlug, ?int $excludeId = null): string
{
    $slug = $baseSlug;
    $counter = 2;

    if ($excludeId !== null) {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM categories WHERE slug = :slug AND id != :exclude_id');
    } else {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM categories WHERE slug = :slug');
    }

    while (true) {
        $params = [':slug' => $slug];
        if ($excludeId !== null) {
            $params[':exclude_id'] = $excludeId;
        }
        $stmt->execute($params);
        if ((int) $stmt->fetchColumn() === 0) {
            return $slug;
        }
        $slug = "{$baseSlug}-{$counter}";
        $counter++;
    }
}

/**
 * Chuẩn hóa kiểu dữ liệu bản ghi danh mục.
 */
function formatCategoryRow(array $cat): array
{
    $cat['id'] = (int) $cat['id'];
    $cat['parent_id'] = $cat['parent_id'] !== null ? (int) $cat['parent_id'] : null;
    $cat['post_count'] = (int) ($cat['post_count'] ?? 0);
    return $cat;
}

/**
 * Lấy thông tin 1 danh mục kèm parent_name và post_count.
 */
function fetchCategoryById(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT c.id, c.parent_id, parent.name AS parent_name,
                c.name, c.slug, c.description, c.created_at, c.updated_at,
                COUNT(p.id) AS post_count
         FROM categories c
         LEFT JOIN categories parent ON c.parent_id = parent.id
         LEFT JOIN posts p ON p.category_id = c.id
         WHERE c.id = :id
         GROUP BY c.id
         LIMIT 1'
    );
    $stmt->execute([':id' => $id]);
    $category = $stmt->fetch();

    return $category ? formatCategoryRow($category) : null;
}

/**
 * Kiểm tra hợp lệ ràng buộc phân cấp tối đa 2 tầng (Cha -> Con).
 */
function validateParentCategory(PDO $pdo, ?int $parentId, ?int $currentId = null): void
{
    if ($parentId === null) {
        return;
    }

    if ($currentId !== null && $parentId === $currentId) {
        sendJson('error', 'Không thể chọn chính danh mục này làm danh mục cha', null, 400);
    }

    $parentStmt = $pdo->prepare('SELECT id, parent_id FROM categories WHERE id = :id LIMIT 1');
    $parentStmt->execute([':id' => $parentId]);
    $parentRow = $parentStmt->fetch();

    if (!$parentRow) {
        sendJson('error', 'Danh mục cha không tồn tại', null, 400);
    }

    if ($parentRow['parent_id'] !== null) {
        sendJson('error', 'Chỉ hỗ trợ tối đa 2 cấp danh mục (không thể chọn danh mục con làm cha)', null, 400);
    }

    if ($currentId !== null) {
        $childStmt = $pdo->prepare('SELECT COUNT(*) FROM categories WHERE parent_id = :id');
        $childStmt->execute([':id' => $currentId]);
        if ((int) $childStmt->fetchColumn() > 0) {
            sendJson('error', 'Danh mục này đang có danh mục con nên không thể chuyển thành cấp 2', null, 400);
        }
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $stmt = $pdo->query(
        'SELECT c.id, c.parent_id, parent.name AS parent_name,
                c.name, c.slug, c.description, c.created_at, c.updated_at,
                COUNT(p.id) AS post_count
         FROM categories c
         LEFT JOIN categories parent ON c.parent_id = parent.id
         LEFT JOIN posts p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY COALESCE(c.parent_id, c.id) ASC, c.parent_id IS NOT NULL ASC, c.id ASC'
    );

    $categories = array_map('formatCategoryRow', $stmt->fetchAll());

    if (trim((string) ($_GET['format'] ?? '')) === 'tree') {
        $byId = [];
        foreach ($categories as $cat) {
            $cat['children'] = [];
            $cat['total_post_count'] = $cat['post_count'];
            $byId[$cat['id']] = $cat;
        }

        $tree = [];
        foreach ($byId as $id => &$cat) {
            if ($cat['parent_id'] !== null && isset($byId[$cat['parent_id']])) {
                $byId[$cat['parent_id']]['children'][] = &$cat;
                $byId[$cat['parent_id']]['total_post_count'] += $cat['post_count'];
            } else {
                $tree[] = &$cat;
            }
        }
        unset($cat);

        sendJson('success', 'Lấy cây danh mục thành công', $tree, 200);
    }

    sendJson('success', 'Lấy danh sách danh mục thành công', $categories, 200);
}

if ($method === 'POST') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    $name = trim((string) ($input['name'] ?? ''));
    if ($name === '') {
        sendJson('error', 'Tên danh mục không được để trống', null, 400);
    }

    $parentId = (isset($input['parent_id']) && $input['parent_id'] !== '' && $input['parent_id'] !== null)
        ? (int) $input['parent_id']
        : null;
    if ($parentId !== null && $parentId <= 0) {
        $parentId = null;
    }

    validateParentCategory($pdo, $parentId);

    $description = isset($input['description']) ? trim((string) $input['description']) : null;
    if ($description === '') {
        $description = null;
    }

    $slug = ensureUniqueCategorySlug($pdo, createSlug($name));

    $stmt = $pdo->prepare(
        'INSERT INTO categories (parent_id, name, slug, description)
         VALUES (:parent_id, :name, :slug, :description)'
    );
    $stmt->execute([
        ':parent_id'   => $parentId,
        ':name'        => $name,
        ':slug'        => $slug,
        ':description' => $description,
    ]);

    $id = (int) $pdo->lastInsertId();
    $category = fetchCategoryById($pdo, $id);

    sendJson('success', 'Tạo danh mục thành công', $category, 201);
}

if ($method === 'PUT') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        sendJson('error', 'Thiếu hoặc sai ID danh mục', null, 400);
    }

    $existing = fetchCategoryById($pdo, $id);
    if (!$existing) {
        sendJson('error', 'Không tìm thấy danh mục', null, 404);
    }

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    $name = trim((string) ($input['name'] ?? ''));
    if ($name === '') {
        sendJson('error', 'Tên danh mục không được để trống', null, 400);
    }

    $parentId = $existing['parent_id'];
    if (array_key_exists('parent_id', $input)) {
        $parentId = ($input['parent_id'] !== '' && $input['parent_id'] !== null)
            ? (int) $input['parent_id']
            : null;
        if ($parentId !== null && $parentId <= 0) {
            $parentId = null;
        }
    }

    validateParentCategory($pdo, $parentId, $id);

    $description = array_key_exists('description', $input)
        ? (trim((string) $input['description']) !== '' ? trim((string) $input['description']) : null)
        : $existing['description'];

    $slug = $existing['slug'];
    if ($name !== $existing['name']) {
        $slug = ensureUniqueCategorySlug($pdo, createSlug($name), $id);
    }

    $stmt = $pdo->prepare(
        'UPDATE categories
         SET parent_id = :parent_id, name = :name, slug = :slug, description = :description
         WHERE id = :id'
    );
    $stmt->execute([
        ':parent_id'   => $parentId,
        ':name'        => $name,
        ':slug'        => $slug,
        ':description' => $description,
        ':id'          => $id,
    ]);

    $updated = fetchCategoryById($pdo, $id);
    sendJson('success', 'Cập nhật danh mục thành công', $updated, 200);
}

if ($method === 'DELETE') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        sendJson('error', 'Thiếu hoặc sai ID danh mục', null, 400);
    }

    $stmt = $pdo->prepare('DELETE FROM categories WHERE id = :id');
    $stmt->execute([':id' => $id]);

    if ($stmt->rowCount() === 0) {
        sendJson('error', 'Không tìm thấy danh mục', null, 404);
    }

    sendJson('success', 'Xóa danh mục thành công', null, 200);
}

sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
