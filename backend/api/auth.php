<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/response.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = trim((string) ($_GET['action'] ?? ''));

switch ($action) {
    case 'login':
        if ($method !== 'POST') {
            sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
        }

        $input = json_decode(file_get_contents('php://input') ?: '', true);
        if (!is_array($input)) {
            sendJson('error', 'Dữ liệu JSON không hợp lệ', null, 400);
        }

        $username = trim((string) ($input['username'] ?? ''));
        $password = (string) ($input['password'] ?? '');

        if ($username === '' || $password === '') {
            sendJson('error', 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu', null, 400);
        }

        $stmt = $pdo->prepare(
            'SELECT id, username, password, full_name, role, created_at
             FROM users
             WHERE username = :username
             LIMIT 1'
        );
        $stmt->execute([':username' => $username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password'])) {
            sendJson('error', 'Tên đăng nhập hoặc mật khẩu không đúng', null, 401);
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['username'] = $user['username'];
        $_SESSION['role'] = $user['role'];

        unset($user['password']);
        $user['id'] = (int) $user['id'];

        sendJson('success', 'Đăng nhập thành công', ['user' => $user], 200);
        break;

    case 'logout':
        if ($method !== 'POST') {
            sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
        }

        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }

        session_destroy();

        sendJson('success', 'Đăng xuất thành công', null, 200);
        break;

    case 'me':
        if ($method !== 'GET') {
            sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
        }

        if (empty($_SESSION['user_id'])) {
            sendJson('error', 'Vui lòng đăng nhập', null, 401);
        }

        $stmt = $pdo->prepare(
            'SELECT id, username, full_name, role, created_at
             FROM users
             WHERE id = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => (int) $_SESSION['user_id']]);
        $user = $stmt->fetch();

        if (!$user) {
            $_SESSION = [];
            sendJson('error', 'Vui lòng đăng nhập', null, 401);
        }

        $user['id'] = (int) $user['id'];

        sendJson('success', 'Lấy thông tin tài khoản thành công', ['user' => $user], 200);
        break;

    default:
        sendJson('error', 'Action không hợp lệ', null, 400);
}
