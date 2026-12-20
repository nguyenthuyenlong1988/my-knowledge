<?php

declare(strict_types=1);

require_once __DIR__ . '/../helpers/response.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (empty($_SESSION['user_id'])) {
    sendJson('error', 'Vui lòng đăng nhập', null, 401);
}
