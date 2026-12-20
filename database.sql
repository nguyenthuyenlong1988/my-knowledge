-- ============================================================
-- Cơ sở dữ liệu: Website Lưu trữ Kiến thức Cá nhân (My Knowledge)
-- Chuẩn mã hóa: utf8mb4 / utf8mb4_unicode_ci (Hỗ trợ tiếng Việt & Emoji)
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `my_knowledge`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `my_knowledge`;

-- ------------------------------------------------------------
-- 1. Bảng `users`: Quản lý tài khoản người dùng / quản trị viên
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `post_tags`;
DROP TABLE IF EXISTS `tags`;
DROP TABLE IF EXISTS `posts`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL,
  `password` VARCHAR(255) NOT NULL COMMENT 'Mật khẩu hash theo chuẩn bcrypt của PHP (password_hash)',
  `full_name` VARCHAR(100) NOT NULL DEFAULT '',
  `role` ENUM('admin', 'user') NOT NULL DEFAULT 'admin',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 2. Bảng `categories`: Danh mục kiến thức
-- ------------------------------------------------------------
CREATE TABLE `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `parent_id` INT UNSIGNED NULL,
  `name` VARCHAR(100) NOT NULL,
  `slug` VARCHAR(120) NOT NULL,
  `description` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_slug` (`slug`),
  KEY `idx_categories_parent_id` (`parent_id`),
  CONSTRAINT `fk_categories_parent`
    FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 3. Bảng `posts`: Bài viết / Ghi chú kiến thức cá nhân
-- ------------------------------------------------------------
CREATE TABLE `posts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL,
  `category_id` INT UNSIGNED NULL,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `excerpt` TEXT NULL COMMENT 'Tóm tắt ngắn bài viết',
  `content` LONGTEXT NOT NULL COMMENT 'Nội dung chi tiết (Markdown hoặc HTML)',
  `thumbnail` VARCHAR(255) NULL COMMENT 'Đường dẫn hoặc URL ảnh bìa',
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'published',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_posts_slug` (`slug`),
  KEY `idx_posts_user_id` (`user_id`),
  KEY `idx_posts_category_id` (`category_id`),
  KEY `idx_posts_status` (`status`),
  KEY `idx_posts_status_created` (`status`, `created_at`),
  KEY `idx_posts_cat_status_created` (`category_id`, `status`, `created_at`),
  FULLTEXT KEY `ft_posts_title_content` (`title`, `content`),
  CONSTRAINT `fk_posts_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `fk_posts_category`
    FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 4. Bảng `tags` và `post_tags`: Hệ thống thẻ gắn (Nhiều - Nhiều)
-- ------------------------------------------------------------
CREATE TABLE `tags` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(60) NOT NULL,
  `slug` VARCHAR(80) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tags_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `post_tags` (
  `post_id` INT UNSIGNED NOT NULL,
  `tag_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`post_id`, `tag_id`),
  KEY `idx_post_tags_tag_id` (`tag_id`),
  CONSTRAINT `fk_post_tags_post`
    FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_post_tags_tag`
    FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- DỮ LIỆU MẪU (SEED DATA)
-- ============================================================

-- 1. Tài khoản admin (username: admin | password: admin123)
INSERT INTO `users` (`id`, `username`, `password`, `full_name`, `role`) VALUES
(1, 'admin', '$2y$12$UuYiblqSrmcFAkZ.0Dh6NOAiQgBnubrAvTfolE/cLbRAvdKxCLknW', 'Quản trị viên', 'admin');

-- 2. 3 danh mục mẫu
INSERT INTO `categories` (`id`, `name`, `slug`, `description`) VALUES
(1, 'Lập trình', 'lap-trinh', 'Ghi chú về PHP, JavaScript, MySQL, kiến trúc phần mềm và các mẹo debug.'),
(2, 'Đọc sách', 'doc-sach', 'Tóm tắt sách, trích dẫn hay và bài học rút ra sau mỗi cuốn sách.'),
(3, 'Kỹ năng', 'ky-nang', 'Kỹ năng quản lý thời gian, ghi chép hiệu quả và phát triển bản thân.');

-- 3. 2 bài viết mẫu (tiếng Việt + emoji)
INSERT INTO `posts` (`id`, `user_id`, `category_id`, `title`, `slug`, `excerpt`, `content`, `status`) VALUES
(
  1,
  1,
  1,
  '🚀 Xây dựng REST API với PHP thuần và MySQL chuẩn utf8mb4',
  'xay-dung-rest-api-voi-php-thuan-va-mysql-chuan-utf8mb4',
  'Hướng dẫn nhanh cách cấu hình PDO kết nối MySQL hỗ trợ đầy đủ tiếng Việt và emoji, tách biệt hoàn toàn Backend và Frontend.',
  '## Tại sao nên tách biệt Frontend và Backend? 🤔\n\nKhi tách biệt **Frontend (HTML/CSS/JS/jQuery)** và **Backend (PHP REST API)**, bạn sẽ dễ dàng bảo trì, mở rộng và tái sử dụng API cho nhiều nền tảng khác nhau.\n\n### Những điểm cần lưu ý:\n- ✅ Luôn sử dụng `utf8mb4` trong cả MySQL và chuỗi kết nối PDO (`charset=utf8mb4`).\n- ✅ Trả về header `Content-Type: application/json; charset=utf-8`.\n- ✅ Sử dụng Prepared Statements để chống SQL Injection.\n- ✅ Hash mật khẩu bằng `password_hash()` và xác thực bằng `password_verify()`.',
  'published'
),
(
  2,
  1,
  2,
  '📚 Ghi chú sách Atomic Habits: Sức mạnh của thói quen 1% mỗi ngày',
  'ghi-chu-sach-atomic-habits-suc-manh-cua-thoi-quen-1-phan-tram-moi-ngay',
  'Tóm tắt 4 quy luật thay đổi hành vi trong cuốn Atomic Habits của James Clear và cách áp dụng vào việc học tập hàng ngày.',
  '## 4 Quy luật cốt lõi 💡\n\n1. **Làm cho nó rõ ràng (Make it obvious):** Thiết kế môi trường học tập gọn gàng, đặt sách hoặc tài liệu ngay trước mắt.\n2. **Làm cho nó hấp dẫn (Make it attractive):** Kết hợp việc ghi chép kiến thức với sở thích cá nhân.\n3. **Làm cho nó dễ dàng (Make it easy):** Áp dụng quy tắc 2 phút để bắt đầu viết mỗi ngày ✍️.\n4. **Làm cho nó thỏa mãn (Make it satisfying):** Theo dõi chuỗi ngày duy trì thói quen và tự thưởng nhỏ cho bản thân 🎯.',
  'published'
);
