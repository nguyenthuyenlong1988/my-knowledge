<?php

declare(strict_types=1);

/**
 * Gửi phản hồi JSON chuẩn hóa và kết thúc script.
 *
 * @param string     $status   Trạng thái phản hồi ('success' | 'error')
 * @param string     $message  Thông báo mô tả kết quả
 * @param mixed      $data     Dữ liệu đính kèm (mặc định null)
 * @param int        $httpCode Mã HTTP status code (mặc định 200)
 */
function sendJson(string $status, string $message, $data = null, int $httpCode = 200): void
{
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }

    http_response_code($httpCode);

    echo json_encode([
        'status'  => $status,
        'message' => $message,
        'data'    => $data,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    exit;
}
