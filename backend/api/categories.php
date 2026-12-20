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
function ensureUniqueCategorySlug(PDO $pdo, string $baseSlug): string
{
    $slug = $baseSlug;
    $counter = 2;
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM categories WHERE slug = :slug');

    while (true) {
        $stmt->execute([':slug' => $slug]);
        if ((int) $stmt->fetchColumn() === 0) {
            return $slug;
        }
        $slug = "{$baseSlug}-{$counter}";
        $counter++;
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $stmt = $pdo->query(
        'SELECT c.id, c.name, c.slug, c.description, c.created_at, c.updated_at,
                COUNT(p.id) AS post_count
         FROM categories c
         LEFT JOIN posts p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY c.id ASC'
    );

    $categories = $stmt->fetchAll();
    foreach ($categories as &$category) {
        $category['id'] = (int) $category['id'];
        $category['post_count'] = (int) $category['post_count'];
    }
    unset($category);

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

    $description = isset($input['description']) ? trim((string) $input['description']) : null;
    if ($description === '') {
        $description = null;
    }

    $slug = ensureUniqueCategorySlug($pdo, createSlug($name));

    $stmt = $pdo->prepare(
        'INSERT INTO categories (name, slug, description)
         VALUES (:name, :slug, :description)'
    );
    $stmt->execute([
        ':name'        => $name,
        ':slug'        => $slug,
        ':description' => $description,
    ]);

    $id = (int) $pdo->lastInsertId();

    $fetchStmt = $pdo->prepare(
        'SELECT id, name, slug, description, created_at, updated_at
         FROM categories
         WHERE id = :id
         LIMIT 1'
    );
    $fetchStmt->execute([':id' => $id]);
    $category = $fetchStmt->fetch();

    if ($category) {
        $category['id'] = (int) $category['id'];
        $category['post_count'] = 0;
    }

    sendJson('success', 'Tạo danh mục thành công', $category, 201);
}

sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
