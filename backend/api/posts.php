<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/response.php';

/**
 * Chuyển chuỗi tiếng Việt có dấu thành slug không dấu.
 */
function createPostSlug(string $text): string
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

    return $slug !== '' ? $slug : 'post-' . time();
}

/**
 * Đảm bảo slug bài viết là duy nhất trong bảng posts.
 */
function ensureUniquePostSlug(PDO $pdo, string $baseSlug, ?int $excludeId = null): string
{
    $slug = $baseSlug;
    $counter = 2;

    if ($excludeId !== null) {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM posts WHERE slug = :slug AND id != :exclude_id');
    } else {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM posts WHERE slug = :slug');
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
 * Chuẩn hóa kiểu dữ liệu số nguyên cho bản ghi bài viết.
 */
function formatPostRow(array $post): array
{
    $post['id'] = (int) $post['id'];
    $post['user_id'] = $post['user_id'] !== null ? (int) $post['user_id'] : null;
    $post['category_id'] = $post['category_id'] !== null ? (int) $post['category_id'] : null;

    if (isset($post['content']) && is_string($post['content'])) {
        if (strpos($post['content'], '<') === false && strpos($post['content'], '&lt;') !== false) {
            $post['content'] = html_entity_decode($post['content'], ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }
    }

    return $post;
}

/**
 * Lấy chi tiết 1 bài viết theo ID kèm category_name.
 */
function fetchPostById(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT p.*, c.name AS category_name
         FROM posts p
         LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.id = :id
         LIMIT 1'
    );
    $stmt->execute([':id' => $id]);
    $post = $stmt->fetch();

    return $post ? formatPostRow($post) : null;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $idParam = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    $slugParam = trim((string) ($_GET['slug'] ?? ''));

    if ($idParam > 0) {
        $post = fetchPostById($pdo, $idParam);
        if (!$post) {
            sendJson('error', 'Không tìm thấy bài viết', null, 404);
        }
        sendJson('success', 'Lấy chi tiết bài viết thành công', $post, 200);
    }

    if ($slugParam !== '') {
        $stmt = $pdo->prepare(
            'SELECT p.*, c.name AS category_name
             FROM posts p
             LEFT JOIN categories c ON p.category_id = c.id
             WHERE p.slug = :slug
             LIMIT 1'
        );
        $stmt->execute([':slug' => $slugParam]);
        $post = $stmt->fetch();

        if (!$post) {
            sendJson('error', 'Không tìm thấy bài viết', null, 404);
        }
        sendJson('success', 'Lấy chi tiết bài viết thành công', formatPostRow($post), 200);
    }

    $conditions = [];
    $params = [];

    if (isset($_GET['category_id']) && $_GET['category_id'] !== '') {
        $categoryId = (int) $_GET['category_id'];
        if ($categoryId > 0) {
            $conditions[] = 'p.category_id = :category_id';
            $params[':category_id'] = $categoryId;
        }
    }

    if (isset($_GET['q'])) {
        $keyword = trim((string) $_GET['q']);
        if ($keyword !== '') {
            $conditions[] = '(p.title LIKE :q_title OR p.content LIKE :q_content)';
            $likeKeyword = '%' . $keyword . '%';
            $params[':q_title'] = $likeKeyword;
            $params[':q_content'] = $likeKeyword;
        }
    }

    $sql = 'SELECT p.*, c.name AS category_name
            FROM posts p
            LEFT JOIN categories c ON p.category_id = c.id';

    if (!empty($conditions)) {
        $sql .= ' WHERE ' . implode(' AND ', $conditions);
    }

    $sql .= ' ORDER BY p.created_at DESC, p.id DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $posts = array_map('formatPostRow', $stmt->fetchAll());

    sendJson('success', 'Lấy danh sách bài viết thành công', $posts, 200);
}

if ($method === 'POST') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    $title = trim((string) ($input['title'] ?? ''));
    $content = trim((string) ($input['content'] ?? ''));

    if ($title === '' || $content === '') {
        sendJson('error', 'Tiêu đề và nội dung bài viết không được để trống', null, 400);
    }

    $categoryId = isset($input['category_id']) && $input['category_id'] !== '' && $input['category_id'] !== null
        ? (int) $input['category_id']
        : null;

    if ($categoryId !== null) {
        $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = :id LIMIT 1');
        $catStmt->execute([':id' => $categoryId]);
        if (!$catStmt->fetch()) {
            sendJson('error', 'Danh mục không tồn tại', null, 400);
        }
    }

    $thumbnail = isset($input['thumbnail']) ? trim((string) $input['thumbnail']) : null;
    if ($thumbnail === '') {
        $thumbnail = null;
    }

    $excerpt = isset($input['excerpt']) ? trim((string) $input['excerpt']) : null;
    if ($excerpt === '') {
        $excerpt = null;
    }

    $status = isset($input['status']) && in_array($input['status'], ['draft', 'published'], true)
        ? $input['status']
        : 'published';

    $slug = ensureUniquePostSlug($pdo, createPostSlug($title));

    $stmt = $pdo->prepare(
        'INSERT INTO posts (user_id, category_id, title, slug, excerpt, content, thumbnail, status)
         VALUES (:user_id, :category_id, :title, :slug, :excerpt, :content, :thumbnail, :status)'
    );
    $stmt->execute([
        ':user_id'     => (int) $_SESSION['user_id'],
        ':category_id' => $categoryId,
        ':title'       => $title,
        ':slug'        => $slug,
        ':excerpt'     => $excerpt,
        ':content'     => $content,
        ':thumbnail'   => $thumbnail,
        ':status'      => $status,
    ]);

    $newId = (int) $pdo->lastInsertId();
    $post = fetchPostById($pdo, $newId);

    sendJson('success', 'Tạo bài viết thành công', $post, 201);
}

if ($method === 'PUT') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        sendJson('error', 'Thiếu hoặc sai ID bài viết', null, 400);
    }

    $existing = fetchPostById($pdo, $id);
    if (!$existing) {
        sendJson('error', 'Không tìm thấy bài viết', null, 404);
    }

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    $title = array_key_exists('title', $input)
        ? trim((string) $input['title'])
        : $existing['title'];

    $content = array_key_exists('content', $input)
        ? trim((string) $input['content'])
        : $existing['content'];

    if ($title === '' || $content === '') {
        sendJson('error', 'Tiêu đề và nội dung bài viết không được để trống', null, 400);
    }

    $categoryId = $existing['category_id'];
    if (array_key_exists('category_id', $input)) {
        $categoryId = ($input['category_id'] !== '' && $input['category_id'] !== null)
            ? (int) $input['category_id']
            : null;

        if ($categoryId !== null) {
            $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = :id LIMIT 1');
            $catStmt->execute([':id' => $categoryId]);
            if (!$catStmt->fetch()) {
                sendJson('error', 'Danh mục không tồn tại', null, 400);
            }
        }
    }

    $thumbnail = array_key_exists('thumbnail', $input)
        ? (trim((string) $input['thumbnail']) !== '' ? trim((string) $input['thumbnail']) : null)
        : ($existing['thumbnail'] ?? null);

    $excerpt = array_key_exists('excerpt', $input)
        ? (trim((string) $input['excerpt']) !== '' ? trim((string) $input['excerpt']) : null)
        : ($existing['excerpt'] ?? null);

    $status = $existing['status'];
    if (isset($input['status']) && in_array($input['status'], ['draft', 'published'], true)) {
        $status = $input['status'];
    }

    $slug = $existing['slug'];
    if ($title !== $existing['title']) {
        $slug = ensureUniquePostSlug($pdo, createPostSlug($title), $id);
    }

    $stmt = $pdo->prepare(
        'UPDATE posts
         SET category_id = :category_id,
             title       = :title,
             slug        = :slug,
             excerpt     = :excerpt,
             content     = :content,
             thumbnail   = :thumbnail,
             status      = :status
         WHERE id = :id'
    );
    $stmt->execute([
        ':category_id' => $categoryId,
        ':title'       => $title,
        ':slug'        => $slug,
        ':excerpt'     => $excerpt,
        ':content'     => $content,
        ':thumbnail'   => $thumbnail,
        ':status'      => $status,
        ':id'          => $id,
    ]);

    $updatedPost = fetchPostById($pdo, $id);
    sendJson('success', 'Cập nhật bài viết thành công', $updatedPost, 200);
}

if ($method === 'DELETE') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        sendJson('error', 'Thiếu hoặc sai ID bài viết', null, 400);
    }

    $stmt = $pdo->prepare('DELETE FROM posts WHERE id = :id');
    $stmt->execute([':id' => $id]);

    if ($stmt->rowCount() === 0) {
        sendJson('error', 'Không tìm thấy bài viết', null, 404);
    }

    sendJson('success', 'Xóa bài viết thành công', null, 200);
}

sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
