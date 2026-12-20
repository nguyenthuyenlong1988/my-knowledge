<?php

declare(strict_types=1);

/**
 * Trả về lỗi JSON HTTP 500 theo chuẩn API và dừng thực thi ngay (Fail-Fast).
 */
function failFastDbError(string $message): void
{
    if (function_exists('sendJson')) {
        sendJson('error', $message, null, 500);
    }

    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    http_response_code(500);

    echo json_encode([
        'status'  => 'error',
        'message' => $message,
        'data'    => null,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    exit;
}

/**
 * Đọc và nạp các biến môi trường từ file .env ở thư mục gốc dự án (PHP thuần).
 */
function loadEnvFile(string $envPath): void
{
    if (!is_file($envPath) || !is_readable($envPath)) {
        failFastDbError('Thiếu file cấu hình .env ở thư mục gốc dự án');
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        failFastDbError('Không thể đọc file cấu hình .env');
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || strpos($trimmed, '#') === 0) {
            continue;
        }

        $separatorPos = strpos($trimmed, '=');
        if ($separatorPos === false) {
            continue;
        }

        $key = trim(substr($trimmed, 0, $separatorPos));
        $value = trim(substr($trimmed, $separatorPos + 1));

        if ($key === '') {
            continue;
        }

        // Bỏ dấu nháy đơn hoặc nháy kép bọc quanh giá trị nếu có
        $len = strlen($value);
        if ($len >= 2 && (($value[0] === '"' && $value[$len - 1] === '"') || ($value[0] === "'" && $value[$len - 1] === "'"))) {
            $value = substr($value, 1, -1);
        }

        $_ENV[$key] = $value;
        $_SERVER[$key] = $value;
    }
}

$rootEnvPath = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . '.env';
loadEnvFile($rootEnvPath);

$isDebug = strtolower(trim((string) ($_ENV['APP_DEBUG'] ?? 'false'))) === 'true';
if (!$isDebug) {
    ini_set('display_errors', '0');
    ini_set('display_startup_errors', '0');
    error_reporting(0);
}

$host = trim((string) ($_ENV['DB_HOST'] ?? ''));
$port = trim((string) ($_ENV['DB_PORT'] ?? '3306'));
$dbname = trim((string) ($_ENV['DB_NAME'] ?? ''));
$username = trim((string) ($_ENV['DB_USER'] ?? ''));
$password = (string) ($_ENV['DB_PASS'] ?? '');
$charset = trim((string) ($_ENV['DB_CHARSET'] ?? 'utf8mb4'));

if ($host === '' || $dbname === '' || $username === '') {
    failFastDbError('Thiếu thông tin cấu hình cơ sở dữ liệu trong .env (DB_HOST, DB_NAME, DB_USER)');
}

$dsn = "mysql:host={$host};port={$port};dbname={$dbname};charset={$charset}";

$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $username, $password, $options);
} catch (PDOException $e) {
    $message = $isDebug
        ? 'Không thể kết nối cơ sở dữ liệu: ' . $e->getMessage()
        : 'Không thể kết nối cơ sở dữ liệu';
    failFastDbError($message);
}
