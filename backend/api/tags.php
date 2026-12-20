<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/response.php';

/**
 * Chuyển chuỗi tiếng Việt có dấu thành slug không dấu cho Tag.
 */
function createTagSlug(string $text): string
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

    return $slug !== '' ? $slug : 'tag-' . time();
}

function ensureUniqueTagSlug(PDO $pdo, string $baseSlug, ?int $excludeId = null): string
{
    $slug = $baseSlug;
    $counter = 2;

    if ($excludeId !== null) {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM tags WHERE slug = :slug AND id != :exclude_id');
    } else {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM tags WHERE slug = :slug');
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

function fetchTagById(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT t.id, t.name, t.slug, t.created_at, COUNT(pt.post_id) AS post_count
         FROM tags t
         LEFT JOIN post_tags pt ON pt.tag_id = t.id
         WHERE t.id = :id
         GROUP BY t.id
         LIMIT 1'
    );
    $stmt->execute([':id' => $id]);
    $tag = $stmt->fetch();

    if (!$tag) {
        return null;
    }

    $tag['id'] = (int) $tag['id'];
    $tag['post_count'] = (int) $tag['post_count'];
    return $tag;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $q = trim((string) ($_GET['q'] ?? ''));

    $sql = 'SELECT t.id, t.name, t.slug, t.created_at, COUNT(pt.post_id) AS post_count
            FROM tags t
            LEFT JOIN post_tags pt ON pt.tag_id = t.id';
    $params = [];

    if ($q !== '') {
        $sql .= ' WHERE t.name LIKE :q_name OR t.slug LIKE :q_slug';
        $like = '%' . $q . '%';
        $params[':q_name'] = $like;
        $params[':q_slug'] = $like;
    }

    $sql .= ' GROUP BY t.id ORDER BY post_count DESC, t.name ASC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $tags = $stmt->fetchAll();

    foreach ($tags as &$tag) {
        $tag['id'] = (int) $tag['id'];
        $tag['post_count'] = (int) $tag['post_count'];
    }
    unset($tag);

    sendJson('success', 'Lấy danh sách thẻ thành công', $tags, 200);
}

if ($method === 'POST') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    $name = trim((string) ($input['name'] ?? ''));
    if ($name === '' || mb_strlen($name) > 60) {
        sendJson('error', 'Tên thẻ không được để trống và tối đa 60 ký tự', null, 400);
    }

    $slug = ensureUniqueTagSlug($pdo, createTagSlug($name));

    $stmt = $pdo->prepare('INSERT INTO tags (name, slug) VALUES (:name, :slug)');
    $stmt->execute([
        ':name' => $name,
        ':slug' => $slug,
    ]);

    $newId = (int) $pdo->lastInsertId();
    $tag = fetchTagById($pdo, $newId);

    sendJson('success', 'Tạo thẻ thành công', $tag, 201);
}

if ($method === 'PUT') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        sendJson('error', 'Thiếu hoặc sai ID thẻ', null, 400);
    }

    $existing = fetchTagById($pdo, $id);
    if (!$existing) {
        sendJson('error', 'Không tìm thấy thẻ', null, 404);
    }

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    $name = trim((string) ($input['name'] ?? ''));
    if ($name === '' || mb_strlen($name) > 60) {
        sendJson('error', 'Tên thẻ không được để trống và tối đa 60 ký tự', null, 400);
    }

    $slug = $existing['slug'];
    if ($name !== $existing['name']) {
        $slug = ensureUniqueTagSlug($pdo, createTagSlug($name), $id);
    }

    $stmt = $pdo->prepare('UPDATE tags SET name = :name, slug = :slug WHERE id = :id');
    $stmt->execute([
        ':name' => $name,
        ':slug' => $slug,
        ':id'   => $id,
    ]);

    $updated = fetchTagById($pdo, $id);
    sendJson('success', 'Cập nhật thẻ thành công', $updated, 200);
}

if ($method === 'DELETE') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        sendJson('error', 'Thiếu hoặc sai ID thẻ', null, 400);
    }

    $stmt = $pdo->prepare('DELETE FROM tags WHERE id = :id');
    $stmt->execute([':id' => $id]);

    if ($stmt->rowCount() === 0) {
        sendJson('error', 'Không tìm thấy thẻ', null, 404);
    }

    sendJson('success', 'Xóa thẻ thành công', null, 200);
}

sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
