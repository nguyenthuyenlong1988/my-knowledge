(function () {
    'use strict';

    // ============================================================
    // 1. Dark Mode
    // ============================================================
    function applyTheme(theme) {
        const normalized = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', normalized);
        const iconEl = document.querySelector('#themeToggle .theme-icon');
        if (iconEl) {
            iconEl.textContent = normalized === 'dark' ? '☀️' : '🌙';
        }
    }

    applyTheme(localStorage.getItem('theme') || 'light');

    function initThemeToggle() {
        $('#themeToggle').on('click', function () {
            const current = document.documentElement.getAttribute('data-theme');
            const next = current === 'dark' ? 'light' : 'dark';
            applyTheme(next);
            localStorage.setItem('theme', next);
        });
    }

    // ============================================================
    // Helpers
    // ============================================================
    function showAlert(message) {
        $('#adminAlert').text(message).removeClass('hidden');
    }

    function hideAlert() {
        $('#adminAlert').addClass('hidden').text('');
    }

    function formatDate(dateString) {
        if (!dateString) return '';
        const normalized = String(dateString).replace(' ', 'T');
        const date = new Date(normalized);
        if (Number.isNaN(date.getTime())) {
            return String(dateString);
        }
        return date.toLocaleDateString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
    }

    function resolveMediaUrl(path) {
        if (!path) return '';
        const trimmed = String(path).trim();
        if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('../')) {
            return trimmed;
        }
        if (trimmed.startsWith('backend/')) {
            return `../${trimmed}`;
        }
        if (trimmed.startsWith('uploads/')) {
            return `../backend/${trimmed}`;
        }
        return trimmed;
    }

    function openModal(modalId) {
        $(`#${modalId}`).removeClass('hidden');
    }

    function closeModal(modalId) {
        $(`#${modalId}`).addClass('hidden');
    }

    function setThumbnailPreview(path) {
        const cleanPath = String(path || '').trim();
        $('#postThumbnailPath').val(cleanPath);

        if (cleanPath) {
            $('#thumbnailPreview').attr('src', resolveMediaUrl(cleanPath));
            $('#thumbnailPreviewBox').removeClass('hidden');
            $('#clearThumbnailBtn').removeClass('hidden');
        } else {
            $('#thumbnailPreview').attr('src', '');
            $('#thumbnailPreviewBox').addClass('hidden');
            $('#clearThumbnailBtn').addClass('hidden');
        }
    }

    // ============================================================
    // 2. Bảo vệ trang & Đăng xuất
    // ============================================================
    async function checkAuth() {
        try {
            const res = await apiRequest('auth.php?action=me');
            const user = res && res.data && res.data.user ? res.data.user : null;
            if (!user) {
                window.location.replace('login.html');
                return false;
            }
            const displayName = user.full_name || user.username;
            $('#adminUserInfo').text(`Xin chào, ${displayName}`);
            return true;
        } catch (err) {
            window.location.replace('login.html');
            return false;
        }
    }

    function initLogout() {
        $('#logoutBtn').on('click', async function () {
            const $btn = $(this);
            $btn.prop('disabled', true);
            try {
                await apiRequest('auth.php?action=logout', 'POST');
            } catch (err) {
                // Vẫn chuyển về login.html kể cả khi session đã hết hạn
            } finally {
                window.location.replace('login.html');
            }
        });
    }

    // ============================================================
    // 3. Khởi tạo Summernote Lite + Upload ảnh
    // ============================================================
    function initSummernote() {
        $('#postContentEditor').summernote({
            height: 300,
            placeholder: 'Nhập nội dung kiến thức tại đây...',
            toolbar: [
                ['style', ['style']],
                ['font', ['bold', 'italic', 'underline', 'clear']],
                ['para', ['ul', 'ol', 'paragraph']],
                ['insert', ['link', 'picture']],
                ['view', ['codeview']],
            ],
            callbacks: {
                onImageUpload: async function (files) {
                    const $editor = $(this);
                    for (let i = 0; i < files.length; i++) {
                        try {
                            const res = await uploadImage(files[i]);
                            const uploadedPath = res && res.data ? (res.data.url || res.data.path) : '';
                            if (uploadedPath) {
                                $editor.summernote('insertImage', resolveMediaUrl(uploadedPath));
                            }
                        } catch (err) {
                            showAlert(err.message || 'Không thể tải ảnh trong trình soạn thảo.');
                        }
                    }
                },
            },
        });
    }

    // ============================================================
    // 4. Tải dữ liệu Danh mục & Bài viết
    // ============================================================
    async function loadCategories(selectedId = '') {
        try {
            const res = await apiRequest('categories.php');
            const categories = Array.isArray(res.data) ? res.data : [];
            const $select = $('#postCategory');

            const options = ['<option value="">-- Chọn danh mục --</option>'];
            categories.forEach((cat) => {
                options.push(`<option value="${Number(cat.id)}">${escapeHtml(cat.name)}</option>`);
            });

            $select.html(options.join(''));
            if (selectedId !== '') {
                $select.val(String(selectedId));
            }
        } catch (err) {
            showAlert(err.message || 'Không thể tải danh sách danh mục.');
        }
    }

    async function loadPosts() {
        const $tbody = $('#adminPostsBody');
        $tbody.html('<tr><td colspan="5" class="table-empty">Đang tải danh sách bài viết...</td></tr>');

        try {
            const res = await apiRequest('posts.php');
            const posts = Array.isArray(res.data) ? res.data : [];

            if (!posts.length) {
                $tbody.html('<tr><td colspan="5" class="table-empty">Chưa có bài viết nào. Hãy bấm "+ Viết bài mới".</td></tr>');
                return;
            }

            const rows = posts.map((post) => {
                const id = Number(post.id);
                const title = escapeHtml(post.title);
                const categoryName = escapeHtml(post.category_name || 'Chưa phân loại');
                const dateText = escapeHtml(formatDate(post.created_at));
                const thumbSrc = resolveMediaUrl(post.thumbnail);

                const thumbHtml = thumbSrc
                    ? `<img class="table-thumb" src="${escapeHtml(thumbSrc)}" alt="${title}">`
                    : `<div class="table-thumb-placeholder" aria-hidden="true">🖼️</div>`;

                return `
                    <tr>
                        <td>${thumbHtml}</td>
                        <td class="table-title-cell">${title}</td>
                        <td><span class="post-badge">${categoryName}</span></td>
                        <td>${dateText}</td>
                        <td class="text-right">
                            <div class="table-actions">
                                <button type="button" class="btn-outline btn-sm btn-edit-post" data-id="${id}">Sửa</button>
                                <button type="button" class="btn-danger btn-sm btn-delete-post" data-id="${id}">Xóa</button>
                            </div>
                        </td>
                    </tr>
                `;
            });

            $tbody.html(rows.join(''));
        } catch (err) {
            $tbody.html('<tr><td colspan="5" class="table-empty">Không thể tải danh sách bài viết.</td></tr>');
            showAlert(err.message || 'Lỗi khi tải bài viết.');
        }
    }

    // ============================================================
    // 5. Xử lý CRUD Bài viết & Danh mục
    // ============================================================
    function resetPostForm() {
        $('#postId').val('');
        $('#postTitle').val('');
        $('#postCategory').val('');
        $('#postThumbnailFile').val('');
        setThumbnailPreview('');
        $('#postContentEditor').summernote('code', '');
    }

    function initModalsAndForms() {
        // Đóng modal khi bấm nút đóng hoặc click nền overlay
        $('[data-close-modal]').on('click', function () {
            closeModal($(this).data('close-modal'));
        });

        $('.modal-overlay').on('click', function (e) {
            if (e.target === this) {
                $(this).addClass('hidden');
            }
        });

        // Mở modal Thêm bài viết mới
        $('#openPostModalBtn').on('click', function () {
            hideAlert();
            resetPostForm();
            $('#postModalTitle').text('Thêm bài viết mới');
            openModal('postModal');
        });

        // Upload ảnh bìa khi chọn file
        $('#postThumbnailFile').on('change', async function () {
            const file = this.files && this.files[0];
            if (!file) return;

            hideAlert();
            const $saveBtn = $('#savePostBtn');
            $saveBtn.prop('disabled', true).text('Đang tải ảnh...');

            try {
                const res = await uploadImage(file);
                const uploadedPath = res && res.data ? (res.data.url || res.data.path) : '';
                setThumbnailPreview(uploadedPath);
            } catch (err) {
                showAlert(err.message || 'Không thể tải ảnh bìa lên.');
                $(this).val('');
            } finally {
                $saveBtn.prop('disabled', false).text('Lưu bài viết');
            }
        });

        // Xóa ảnh bìa
        $('#clearThumbnailBtn').on('click', function () {
            $('#postThumbnailFile').val('');
            setThumbnailPreview('');
        });

        // Lưu bài viết (Thêm mới hoặc Cập nhật)
        $('#postForm').on('submit', async function (e) {
            e.preventDefault();
            hideAlert();

            const postId = String($('#postId').val() || '').trim();
            const title = String($('#postTitle').val() || '').trim();
            const categoryVal = String($('#postCategory').val() || '').trim();
            const thumbnail = String($('#postThumbnailPath').val() || '').trim();
            const content = String($('#postContentEditor').summernote('code') || '').trim();

            const hasMediaOrText = (function (html) {
                const trimmed = String(html || '').trim();
                if (!trimmed) return false;
                const temp = document.createElement('div');
                temp.innerHTML = trimmed;
                const hasText = (temp.textContent || '').replace(/\u00a0/g, ' ').trim().length > 0;
                const hasMedia = temp.querySelector('img, video, iframe, table, pre, hr') !== null;
                return hasText || hasMedia;
            })(content);

            if (!title || !hasMediaOrText) {
                showAlert('Vui lòng nhập đầy đủ tiêu đề và nội dung bài viết.');
                return;
            }

            const payload = {
                title,
                category_id: categoryVal !== '' ? Number(categoryVal) : null,
                content,
                thumbnail: thumbnail !== '' ? thumbnail : null,
            };

            const $saveBtn = $('#savePostBtn');
            $saveBtn.prop('disabled', true).text('Đang lưu...');

            try {
                if (postId === '') {
                    await apiRequest('posts.php', 'POST', payload);
                } else {
                    await apiRequest(`posts.php?id=${encodeURIComponent(postId)}`, 'PUT', payload);
                }

                closeModal('postModal');
                await Promise.all([loadPosts(), loadCategories()]);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể lưu bài viết.');
            } finally {
                $saveBtn.prop('disabled', false).text('Lưu bài viết');
            }
        });

        // Bấm Sửa bài viết
        $('#adminPostsBody').on('click', '.btn-edit-post', async function () {
            const id = $(this).data('id');
            hideAlert();

            try {
                const res = await apiRequest(`posts.php?id=${encodeURIComponent(id)}`);
                const post = res && res.data ? res.data : null;
                if (!post) {
                    showAlert('Không tìm thấy dữ liệu bài viết.');
                    return;
                }

                resetPostForm();
                $('#postModalTitle').text('Chỉnh sửa bài viết');
                $('#postId').val(post.id);
                $('#postTitle').val(post.title || '');
                $('#postCategory').val(post.category_id ? String(post.category_id) : '');
                setThumbnailPreview(post.thumbnail || '');
                $('#postContentEditor').summernote('code', post.content || '');

                openModal('postModal');
            } catch (err) {
                showAlert(err.message || 'Không thể tải thông tin bài viết để sửa.');
            }
        });

        // Bấm Xóa bài viết
        $('#adminPostsBody').on('click', '.btn-delete-post', async function () {
            const id = $(this).data('id');
            if (!window.confirm('Bạn có chắc chắn muốn xóa bài viết này không?')) {
                return;
            }

            hideAlert();
            try {
                await apiRequest(`posts.php?id=${encodeURIComponent(id)}`, 'DELETE');
                await Promise.all([loadPosts(), loadCategories()]);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể xóa bài viết.');
            }
        });

        // Mở modal Thêm danh mục mới
        $('#openCategoryModalBtn').on('click', function () {
            hideAlert();
            $('#newCategoryName').val('');
            $('#newCategoryDesc').val('');
            openModal('categoryModal');
        });

        // Lưu danh mục mới
        $('#categoryForm').on('submit', async function (e) {
            e.preventDefault();
            hideAlert();

            const name = String($('#newCategoryName').val() || '').trim();
            const description = String($('#newCategoryDesc').val() || '').trim();

            if (!name) {
                showAlert('Vui lòng nhập tên danh mục.');
                return;
            }

            const $btn = $('#saveCategoryBtn');
            $btn.prop('disabled', true).text('Đang tạo...');

            try {
                const res = await apiRequest('categories.php', 'POST', { name, description });
                const newCatId = res && res.data && res.data.id ? res.data.id : '';
                closeModal('categoryModal');
                await loadCategories(newCatId);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể tạo danh mục mới.');
            } finally {
                $btn.prop('disabled', false).text('Tạo danh mục');
            }
        });
    }

    // ============================================================
    // Khởi tạo trang Admin
    // ============================================================
    $(async function () {
        initThemeToggle();
        initLogout();

        const isAuthenticated = await checkAuth();
        if (!isAuthenticated) {
            return;
        }

        initSummernote();
        initModalsAndForms();
        await Promise.all([loadCategories(), loadPosts()]);
    });
})();
