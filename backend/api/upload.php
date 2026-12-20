<?php

declare(strict_types=1);

require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../middleware/auth_check.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'POST') {
    sendJson('error', 'Phương thức không được hỗ trợ', null, 405);
}

if (!isset($_FILES['image'])) {
    sendJson('error', 'Vui lòng chọn file ảnh để tải lên', null, 400);
}

$file = $_FILES['image'];

if ($file['error'] !== UPLOAD_ERR_OK) {
    $errorMessage = match ($file['error']) {
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Dung lượng ảnh vượt quá giới hạn cho phép',
        UPLOAD_ERR_NO_FILE => 'Không có file nào được tải lên',
        default => 'Lỗi khi tải file lên máy chủ',
    };
    sendJson('error', $errorMessage, null, 400);
}

$maxSizeBytes = 5 * 1024 * 1024; // 5MB
if ($file['size'] > $maxSizeBytes) {
    sendJson('error', 'Dung lượng ảnh vượt quá giới hạn tối đa 5MB', null, 400);
}

$allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];
$extension = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));

if (!in_array($extension, $allowedExtensions, true)) {
    sendJson('error', 'Định dạng ảnh không hợp lệ. Chỉ chấp nhận jpg, jpeg, png, webp', null, 400);
}

$allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
];
$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mimeType = $finfo ? finfo_file($finfo, $file['tmp_name']) : false;
if ($finfo) {
    finfo_close($finfo);
}

if ($mimeType === false || !in_array($mimeType, $allowedMimeTypes, true)) {
    sendJson('error', 'Nội dung file không phải là ảnh hợp lệ', null, 400);
}

$uploadDir = __DIR__ . '/../uploads';
if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
    sendJson('error', 'Không thể tạo thư mục lưu trữ ảnh', null, 500);
}

$randomName = bin2hex(random_bytes(16)) . '.' . $extension;
$destination = $uploadDir . DIRECTORY_SEPARATOR . $randomName;

if (!move_uploaded_file($file['tmp_name'], $destination)) {
    sendJson('error', 'Không thể lưu file ảnh lên máy chủ', null, 500);
}

sendJson('success', 'Tải ảnh lên thành công', [
    'filename' => $randomName,
    'path'     => 'uploads/' . $randomName,
    'url'      => 'backend/uploads/' . $randomName,
], 201);
