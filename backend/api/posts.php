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
 * Lấy danh sách tag cho một bài viết.
 */
function fetchTagsForPost(PDO $pdo, int $postId): array
{
    $stmt = $pdo->prepare(
        'SELECT t.id, t.name, t.slug
         FROM tags t
         INNER JOIN post_tags pt ON pt.tag_id = t.id
         WHERE pt.post_id = :post_id
         ORDER BY t.name ASC'
    );
    $stmt->execute([':post_id' => $postId]);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id'] = (int) $row['id'];
    }
    unset($row);

    return $rows;
}

/**
 * Gắn mảng tags cho danh sách nhiều bài viết bằng 1 truy vấn batch (tránh N+1).
 */
function attachTagsToPosts(PDO $pdo, array $posts): array
{
    if (empty($posts)) {
        return $posts;
    }

    $postIds = array_map(static fn(array $p): int => (int) $p['id'], $posts);
    $placeholders = implode(', ', array_fill(0, count($postIds), '?'));

    $stmt = $pdo->prepare(
        "SELECT pt.post_id, t.id, t.name, t.slug
         FROM post_tags pt
         INNER JOIN tags t ON t.id = pt.tag_id
         WHERE pt.post_id IN ({$placeholders})
         ORDER BY t.name ASC"
    );
    $stmt->execute($postIds);

    $tagsByPost = [];
    foreach ($stmt->fetchAll() as $row) {
        $pid = (int) $row['post_id'];
        $tagsByPost[$pid][] = [
            'id'   => (int) $row['id'],
            'name' => $row['name'],
            'slug' => $row['slug'],
        ];
    }

    foreach ($posts as &$post) {
        $post['tags'] = $tagsByPost[(int) $post['id']] ?? [];
    }
    unset($post);

    return $posts;
}

/**
 * Đồng bộ danh sách tag (tối đa 10 tag) cho bài viết trong bảng tags & post_tags.
 */
function syncPostTags(PDO $pdo, int $postId, array $rawTags): void
{
    $cleanNames = [];
    foreach ($rawTags as $item) {
        $name = '';
        if (is_array($item) && isset($item['name'])) {
            $name = trim((string) $item['name']);
        } elseif (is_string($item) || is_int($item)) {
            $name = trim((string) $item);
        }
        $name = ltrim($name, '#');
        $name = trim($name);
        if ($name !== '' && mb_strlen($name) <= 60) {
            $cleanNames[] = $name;
        }
    }

    $cleanNames = array_slice(array_values(array_unique($cleanNames)), 0, 10);

    $deleteStmt = $pdo->prepare('DELETE FROM post_tags WHERE post_id = :post_id');
    $deleteStmt->execute([':post_id' => $postId]);

    if (empty($cleanNames)) {
        return;
    }

    $findTagStmt = $pdo->prepare('SELECT id FROM tags WHERE slug = :slug LIMIT 1');
    $insertTagStmt = $pdo->prepare('INSERT INTO tags (name, slug) VALUES (:name, :slug)');
    $linkStmt = $pdo->prepare('INSERT IGNORE INTO post_tags (post_id, tag_id) VALUES (:post_id, :tag_id)');

    foreach ($cleanNames as $tagName) {
        $slug = createPostSlug($tagName);
        $findTagStmt->execute([':slug' => $slug]);
        $tagId = $findTagStmt->fetchColumn();

        if ($tagId === false) {
            $insertTagStmt->execute([
                ':name' => $tagName,
                ':slug' => $slug,
            ]);
            $tagId = (int) $pdo->lastInsertId();
        } else {
            $tagId = (int) $tagId;
        }

        $linkStmt->execute([
            ':post_id' => $postId,
            ':tag_id'  => $tagId,
        ]);
    }
}

/**
 * Chuẩn hóa chuỗi tìm kiếm sang cú pháp MySQL FULLTEXT BOOLEAN MODE.
 * Trả về chuỗi rỗng nếu từ khóa quá ngắn (< 3 ký tự) để tự động fallback về LIKE.
 */
function buildFullTextQuery(string $keyword): string
{
    $cleaned = preg_replace('/[+\-><()~*"@]+/', ' ', $keyword) ?? '';
    $tokens = preg_split('/\s+/u', trim($cleaned)) ?: [];
    $validTokens = [];

    foreach ($tokens as $token) {
        if (mb_strlen($token) >= 3) {
            $validTokens[] = '+' . $token . '*';
        }
    }

    return implode(' ', $validTokens);
}

/**
 * Lấy chi tiết 1 bài viết theo ID kèm category_name và tags.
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

    if (!$post) {
        return null;
    }

    $formatted = formatPostRow($post);
    $formatted['tags'] = fetchTagsForPost($pdo, (int) $formatted['id']);
    return $formatted;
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
        $formatted = formatPostRow($post);
        $formatted['tags'] = fetchTagsForPost($pdo, (int) $formatted['id']);
        sendJson('success', 'Lấy chi tiết bài viết thành công', $formatted, 200);
    }

    $conditions = [];
    $params = [];

    if (isset($_GET['category_id']) && $_GET['category_id'] !== '') {
        $rawCategory = trim((string) $_GET['category_id']);
        if ($rawCategory === 'uncategorized') {
            $conditions[] = 'p.category_id IS NULL';
        } else {
            $categoryId = (int) $rawCategory;
            if ($categoryId > 0) {
                $includeChildren = trim((string) ($_GET['include_children'] ?? '')) === '1';
                if ($includeChildren) {
                    $conditions[] = '(p.category_id = :category_id OR p.category_id IN (SELECT id FROM categories WHERE parent_id = :parent_cat_id))';
                    $params[':category_id'] = $categoryId;
                    $params[':parent_cat_id'] = $categoryId;
                } else {
                    $conditions[] = 'p.category_id = :category_id';
                    $params[':category_id'] = $categoryId;
                }
            }
        }
    }

    if (isset($_GET['tag']) && trim((string) $_GET['tag']) !== '') {
        $tagSlug = trim((string) $_GET['tag']);
        $conditions[] = 'EXISTS (SELECT 1 FROM post_tags pt INNER JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = p.id AND t.slug = :tag_slug)';
        $params[':tag_slug'] = $tagSlug;
    } elseif (isset($_GET['tag_id']) && (int) $_GET['tag_id'] > 0) {
        $conditions[] = 'EXISTS (SELECT 1 FROM post_tags pt WHERE pt.post_id = p.id AND pt.tag_id = :tag_id)';
        $params[':tag_id'] = (int) $_GET['tag_id'];
    }

    if (isset($_GET['status'])) {
        $statusFilter = trim((string) $_GET['status']);
        if (in_array($statusFilter, ['published', 'draft'], true)) {
            $conditions[] = 'p.status = :status';
            $params[':status'] = $statusFilter;
        }
    }

    if (isset($_GET['q'])) {
        $keyword = trim((string) $_GET['q']);
        if ($keyword !== '') {
            $ftQuery = buildFullTextQuery($keyword);
            if ($ftQuery !== '') {
                $conditions[] = 'MATCH(p.title, p.content) AGAINST (:ft_query IN BOOLEAN MODE)';
                $params[':ft_query'] = $ftQuery;
            } else {
                $conditions[] = '(p.title LIKE :q_title OR p.content LIKE :q_content)';
                $likeKeyword = '%' . $keyword . '%';
                $params[':q_title'] = $likeKeyword;
                $params[':q_content'] = $likeKeyword;
            }
        }
    }

    $sortKey = trim((string) ($_GET['sort'] ?? 'newest'));
    $orderBy = match ($sortKey) {
        'oldest'    => 'p.created_at ASC, p.id ASC',
        'updated'   => 'p.updated_at DESC, p.id DESC',
        'title_asc' => 'p.title ASC, p.id DESC',
        default     => 'p.created_at DESC, p.id DESC',
    };

    $whereClause = !empty($conditions) ? (' WHERE ' . implode(' AND ', $conditions)) : '';

    // Chế độ phân trang server-side (khi truyền tham số ?page=)
    if (isset($_GET['page']) && $_GET['page'] !== '') {
        $page = max(1, (int) $_GET['page']);
        $limit = isset($_GET['limit']) ? (int) $_GET['limit'] : 15;
        $limit = max(1, min(100, $limit));
        $offset = ($page - 1) * $limit;

        $countStmt = $pdo->prepare('SELECT COUNT(*) FROM posts p' . $whereClause);
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();
        $totalPages = max(1, (int) ceil($total / $limit));

        if ($page > $totalPages) {
            $page = $totalPages;
            $offset = ($page - 1) * $limit;
        }

        $sql = 'SELECT p.*, c.name AS category_name
                FROM posts p
                LEFT JOIN categories c ON p.category_id = c.id'
                . $whereClause
                . ' ORDER BY ' . $orderBy
                . ' LIMIT :limit OFFSET :offset';

        $stmt = $pdo->prepare($sql);
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $items = attachTagsToPosts($pdo, array_map('formatPostRow', $stmt->fetchAll()));

        $summaryRow = $pdo->query(
            "SELECT
                COUNT(*) AS total_posts,
                COALESCE(SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END), 0) AS published_posts,
                COALESCE(SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END), 0) AS draft_posts
             FROM posts"
        )->fetch();

        sendJson('success', 'Lấy danh sách bài viết thành công', [
            'items'      => $items,
            'pagination' => [
                'page'        => $page,
                'limit'       => $limit,
                'total'       => $total,
                'total_pages' => $totalPages,
            ],
            'summary'    => [
                'total_posts'     => (int) ($summaryRow['total_posts'] ?? 0),
                'published_posts' => (int) ($summaryRow['published_posts'] ?? 0),
                'draft_posts'     => (int) ($summaryRow['draft_posts'] ?? 0),
            ],
        ], 200);
    }

    // Chế độ tương thích ngược (không truyền page)
    $sql = 'SELECT p.*, c.name AS category_name
            FROM posts p
            LEFT JOIN categories c ON p.category_id = c.id'
            . $whereClause
            . ' ORDER BY ' . $orderBy;

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $posts = attachTagsToPosts($pdo, array_map('formatPostRow', $stmt->fetchAll()));

    sendJson('success', 'Lấy danh sách bài viết thành công', $posts, 200);
}

if ($method === 'POST') {
    require_once __DIR__ . '/../middleware/auth_check.php';

    $input = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($input)) {
        sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
    }

    // Nhánh xử lý thao tác hàng loạt (?action=bulk)
    if (trim((string) ($_GET['action'] ?? '')) === 'bulk') {
        $actionType = trim((string) ($input['action_type'] ?? ''));
        $rawIds = $input['ids'] ?? null;

        if (!in_array($actionType, ['change_category', 'change_status', 'delete'], true)) {
            sendJson('error', 'Loại thao tác hàng loạt không hợp lệ', null, 400);
        }

        if (!is_array($rawIds)) {
            sendJson('error', 'Danh sách ID bài viết không hợp lệ', null, 400);
        }

        $ids = array_values(array_unique(array_filter(
            array_map('intval', $rawIds),
            static fn(int $id): bool => $id > 0
        )));

        if (empty($ids)) {
            sendJson('error', 'Vui lòng chọn ít nhất 1 bài viết', null, 400);
        }

        if (count($ids) > 100) {
            sendJson('error', 'Chỉ được phép thao tác tối đa 100 bài viết mỗi lần', null, 400);
        }

        $placeholders = implode(', ', array_fill(0, count($ids), '?'));

        try {
            $pdo->beginTransaction();
            $affectedRows = 0;
            $message = 'Thao tác hàng loạt thành công';

            if ($actionType === 'change_category') {
                $hasCat = array_key_exists('category_id', $input)
                    && $input['category_id'] !== ''
                    && $input['category_id'] !== null;
                $targetCatId = $hasCat ? (int) $input['category_id'] : null;

                if ($targetCatId !== null) {
                    $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = :id LIMIT 1');
                    $catStmt->execute([':id' => $targetCatId]);
                    if (!$catStmt->fetch()) {
                        $pdo->rollBack();
                        sendJson('error', 'Danh mục không tồn tại', null, 400);
                    }
                }

                $bulkStmt = $pdo->prepare("UPDATE posts SET category_id = ? WHERE id IN ({$placeholders})");
                $bulkStmt->execute(array_merge([$targetCatId], $ids));
                $affectedRows = $bulkStmt->rowCount();
                $message = 'Đã chuyển danh mục cho ' . count($ids) . ' bài viết';
            } elseif ($actionType === 'change_status') {
                $targetStatus = trim((string) ($input['status'] ?? ''));
                if (!in_array($targetStatus, ['published', 'draft'], true)) {
                    $pdo->rollBack();
                    sendJson('error', 'Trạng thái không hợp lệ', null, 400);
                }

                $bulkStmt = $pdo->prepare("UPDATE posts SET status = ? WHERE id IN ({$placeholders})");
                $bulkStmt->execute(array_merge([$targetStatus], $ids));
                $affectedRows = $bulkStmt->rowCount();
                $statusLabel = $targetStatus === 'draft' ? 'Bản nháp' : 'Đã xuất bản';
                $message = "Đã chuyển " . count($ids) . " bài viết sang trạng thái {$statusLabel}";
            } else {
                $bulkStmt = $pdo->prepare("DELETE FROM posts WHERE id IN ({$placeholders})");
                $bulkStmt->execute($ids);
                $affectedRows = $bulkStmt->rowCount();
                $message = "Đã xóa {$affectedRows} bài viết";
            }

            $pdo->commit();

            sendJson('success', $message, [
                'action_type'     => $actionType,
                'requested_count' => count($ids),
                'affected_rows'   => $affectedRows,
            ], 200);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            sendJson('error', 'Không thể thực hiện thao tác hàng loạt', null, 500);
        }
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
    $rawTags = isset($input['tags']) && is_array($input['tags']) ? $input['tags'] : [];

    try {
        $pdo->beginTransaction();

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
        if (!empty($rawTags)) {
            syncPostTags($pdo, $newId, $rawTags);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendJson('error', 'Không thể tạo bài viết', null, 500);
    }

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

    try {
        $pdo->beginTransaction();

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

        if (array_key_exists('tags', $input) && is_array($input['tags'])) {
            syncPostTags($pdo, $id, $input['tags']);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendJson('error', 'Không thể cập nhật bài viết', null, 500);
    }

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
