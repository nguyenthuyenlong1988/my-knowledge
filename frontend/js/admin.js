(function () {
    'use strict';

    // ============================================================
    // 0. Trạng thái tập trung của trang Admin
    // ============================================================
    const adminState = {
        activeTab: 'posts',
        categories: [],
        tags: [],
        postFormTags: [],
        filters: {
            q: '',
            categoryId: '',
            tag: '',
            status: 'all',
            sort: 'newest',
            page: 1,
            limit: 15,
        },
        pagination: {
            page: 1,
            limit: 15,
            total: 0,
            total_pages: 1,
        },
        selectedPostIds: new Set(),
    };

    let searchTimer = null;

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

    function convertGoogleDriveUrl(url) {
        const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
        if (fileMatch) {
            return `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=w1200`;
        }
        const queryMatch = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*[?&]?id=([a-zA-Z0-9_-]+)/i);
        if (queryMatch) {
            return `https://drive.google.com/thumbnail?id=${queryMatch[1]}&sz=w1200`;
        }
        return url;
    }

    function resolveMediaUrl(path) {
        if (!path) return '';
        const trimmed = String(path).trim();
        if (/^(https?:)?\/\//i.test(trimmed)) {
            return convertGoogleDriveUrl(trimmed);
        }
        if (trimmed.startsWith('data:') || trimmed.startsWith('../')) {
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

    function isValidThumbnailUrl(value) {
        if (!value) return true;
        if (/^https?:\/\/.+/i.test(value)) return true;
        if (/^(backend\/uploads\/|uploads\/)/i.test(value)) return true;
        return false;
    }

    function setThumbnailPreview(path, syncInput = true) {
        const cleanPath = String(path || '').trim();
        if (syncInput) {
            $('#postThumbnailUrl').val(cleanPath);
        }

        if (cleanPath && isValidThumbnailUrl(cleanPath)) {
            $('#thumbnailPreview').attr('src', resolveMediaUrl(cleanPath));
            $('#thumbnailPreviewBox').removeClass('hidden');
            $('#clearThumbnailBtn').removeClass('hidden');
        } else {
            $('#thumbnailPreview').attr('src', '');
            $('#thumbnailPreviewBox').addClass('hidden');
            $('#clearThumbnailBtn').toggleClass('hidden', cleanPath === '');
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
    // 3. Khởi tạo Summernote Lite
    // ============================================================
    function initSummernote() {
        $('#postContentEditor').summernote({
            height: 280,
            placeholder: 'Nhập nội dung kiến thức tại đây...',
            toolbar: [
                ['style', ['style']],
                ['font', ['bold', 'italic', 'underline', 'clear']],
                ['para', ['ul', 'ol', 'paragraph']],
                ['insert', ['link', 'picture']],
                ['view', ['codeview']],
            ],
            callbacks: {
                onImageUpload: function () {
                    showAlert('Chức năng upload ảnh đã được tắt. Vui lòng chèn ảnh bằng đường dẫn (Image URL).');
                },
            },
        });
    }

    // ============================================================
    // 4. Tải & Render Danh mục (Dropdown + Tab Danh mục)
    // ============================================================
    function formatCategoryOptionLabel(cat) {
        return cat.parent_id ? `↳ ${cat.name}` : cat.name;
    }

    function populateParentCategorySelect(excludeId = null, selectedParentId = '') {
        const options = ['<option value="">-- Không có (Danh mục cấp 1) --</option>'];
        adminState.categories.forEach((cat) => {
            if (cat.parent_id !== null) return;
            if (excludeId !== null && Number(cat.id) === Number(excludeId)) return;
            options.push(`<option value="${Number(cat.id)}">${escapeHtml(cat.name)}</option>`);
        });
        const $parentSelect = $('#categoryParent');
        $parentSelect.html(options.join(''));
        $parentSelect.val(selectedParentId ? String(selectedParentId) : '');
    }

    function renderCategoryDropdowns(selectedPostCatId = '') {
        const categories = adminState.categories;

        // Dropdown trong Modal Bài viết
        const postOptions = ['<option value="">-- Chọn danh mục --</option>'];
        categories.forEach((cat) => {
            postOptions.push(`<option value="${Number(cat.id)}">${escapeHtml(formatCategoryOptionLabel(cat))}</option>`);
        });
        const $postSelect = $('#postCategory');
        const prevPostVal = selectedPostCatId !== '' ? String(selectedPostCatId) : String($postSelect.val() || '');
        $postSelect.html(postOptions.join(''));
        if (prevPostVal !== '') {
            $postSelect.val(prevPostVal);
        }

        // Dropdown lọc phía trên bảng Bài viết
        const filterOptions = [
            '<option value="">Tất cả danh mục</option>',
            '<option value="uncategorized">Chưa phân loại</option>',
        ];
        categories.forEach((cat) => {
            filterOptions.push(
                `<option value="${Number(cat.id)}">${escapeHtml(formatCategoryOptionLabel(cat))} (${Number(cat.post_count) || 0})</option>`
            );
        });
        const $filterSelect = $('#adminFilterCategory');
        $filterSelect.html(filterOptions.join(''));
        $filterSelect.val(adminState.filters.categoryId);

        // Dropdown chọn danh mục đích trên thanh Bulk Action Bar
        const bulkOptions = [
            '<option value="">-- Chuyển danh mục --</option>',
            '<option value="uncategorized">Chưa phân loại</option>',
        ];
        categories.forEach((cat) => {
            bulkOptions.push(`<option value="${Number(cat.id)}">${escapeHtml(formatCategoryOptionLabel(cat))}</option>`);
        });
        $('#bulkCategorySelect').html(bulkOptions.join(''));

        populateParentCategorySelect();
    }

    function renderCategoriesTable() {
        const $tbody = $('#adminCategoriesBody');
        const categories = adminState.categories;

        $('#statTotalCategories').text(categories.length);
        $('#tabCategoriesBadge').text(categories.length);

        if (!categories.length) {
            $tbody.html('<tr><td colspan="5" class="table-empty">Chưa có danh mục nào. Hãy bấm "+ Thêm danh mục".</td></tr>');
            return;
        }

        const rows = categories.map((cat) => {
            const id = Number(cat.id);
            const name = escapeHtml(cat.name);
            const slug = escapeHtml(cat.slug);
            const desc = cat.description ? escapeHtml(cat.description) : '<span style="color:var(--text-muted)">—</span>';
            const postCount = Number(cat.post_count) || 0;
            const isChild = cat.parent_id !== null;
            const nameCellHtml = isChild
                ? `<div class="cat-child-indent"><span class="cat-child-prefix">↳</span>${name}</div>`
                : `<span class="table-title-cell">${name}</span>`;

            return `
                <tr>
                    <td>${nameCellHtml}</td>
                    <td><span class="slug-code">${slug}</span></td>
                    <td class="cat-desc-cell">${desc}</td>
                    <td><span class="post-badge">${postCount} bài</span></td>
                    <td class="text-right">
                        <div class="table-actions">
                            <button type="button" class="btn-outline btn-sm btn-edit-category" data-id="${id}">Sửa</button>
                            <button type="button" class="btn-danger btn-sm btn-delete-category" data-id="${id}" data-name="${name}" data-count="${postCount}">Xóa</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        $tbody.html(rows.join(''));
    }

    async function loadCategories(selectedPostCatId = '') {
        try {
            const res = await apiRequest('categories.php');
            adminState.categories = Array.isArray(res.data) ? res.data : [];
            renderCategoryDropdowns(selectedPostCatId);
            renderCategoriesTable();
        } catch (err) {
            showAlert(err.message || 'Không thể tải danh sách danh mục.');
        }
    }

    // ============================================================
    // 4B. Tải & Render Thẻ (Tags) + Chip Input trong Modal Bài viết
    // ============================================================
    function renderTagDropdownAndSuggestions() {
        const tags = adminState.tags;
        const filterOpts = ['<option value="">Tất cả thẻ</option>'];
        const suggestionOpts = [];

        tags.forEach((t) => {
            const name = escapeHtml(t.name);
            const slug = escapeHtml(t.slug);
            filterOpts.push(`<option value="${slug}">#${name} (${Number(t.post_count) || 0})</option>`);
            suggestionOpts.push(`<option value="${name}"></option>`);
        });

        $('#adminFilterTag').html(filterOpts.join('')).val(adminState.filters.tag);
        $('#tagSuggestionsList').html(suggestionOpts.join(''));
    }

    function renderTagsTable() {
        const $tbody = $('#adminTagsBody');
        const tags = adminState.tags;

        $('#tabTagsBadge').text(tags.length);

        if (!tags.length) {
            $tbody.html('<tr><td colspan="4" class="table-empty">Chưa có thẻ nào. Bạn có thể bấm "+ Thêm thẻ" hoặc gắn trực tiếp khi viết bài.</td></tr>');
            return;
        }

        const rows = tags.map((t) => {
            const id = Number(t.id);
            const name = escapeHtml(t.name);
            const slug = escapeHtml(t.slug);
            const count = Number(t.post_count) || 0;

            return `
                <tr>
                    <td class="table-title-cell">#${name}</td>
                    <td><span class="slug-code">${slug}</span></td>
                    <td><span class="post-badge">${count} bài</span></td>
                    <td class="text-right">
                        <div class="table-actions">
                            <button type="button" class="btn-outline btn-sm btn-edit-tag" data-id="${id}">Sửa</button>
                            <button type="button" class="btn-danger btn-sm btn-delete-tag" data-id="${id}" data-name="${name}" data-count="${count}">Xóa</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        $tbody.html(rows.join(''));
    }

    async function loadTags() {
        try {
            const res = await apiRequest('tags.php');
            adminState.tags = Array.isArray(res.data) ? res.data : [];
            renderTagDropdownAndSuggestions();
            renderTagsTable();
        } catch (err) {
            showAlert(err.message || 'Không thể tải danh sách thẻ.');
        }
    }

    function renderPostTagChips() {
        const chipsHtml = adminState.postFormTags.map((tagName, idx) => {
            return `
                <span class="tag-chip">
                    #${escapeHtml(tagName)}
                    <button type="button" class="tag-chip-remove" data-index="${idx}" aria-label="Gỡ thẻ ${escapeHtml(tagName)}">×</button>
                </span>
            `;
        });
        $('#postTagChips').html(chipsHtml.join(''));
    }

    function addPostFormTag(rawName) {
        const clean = String(rawName || '').replace(/^#+/, '').trim();
        if (!clean || clean.length > 60) return;

        const exists = adminState.postFormTags.some((t) => t.toLowerCase() === clean.toLowerCase());
        if (exists) return;

        if (adminState.postFormTags.length >= 10) {
            showAlert('Mỗi bài viết chỉ gắn tối đa 10 thẻ.');
            return;
        }

        adminState.postFormTags.push(clean);
        renderPostTagChips();
    }

    // ============================================================
    // 5. Tải & Render Bài viết + Phân trang Server-side
    // ============================================================
    function buildPostsQuery() {
        const f = adminState.filters;
        const params = new URLSearchParams();
        params.set('page', String(f.page));
        params.set('limit', String(f.limit));
        params.set('sort', f.sort);
        if (f.status && f.status !== 'all') {
            params.set('status', f.status);
        }
        if (f.categoryId !== '') {
            params.set('category_id', f.categoryId);
        }
        if (f.tag !== '') {
            params.set('tag', f.tag);
        }
        if (f.q !== '') {
            params.set('q', f.q);
        }
        return `posts.php?${params.toString()}`;
    }

    function renderPagination() {
        const { page, limit, total, total_pages: totalPages } = adminState.pagination;
        const $bar = $('#adminPaginationBar');
        const $info = $('#adminPaginationInfo');
        const $controls = $('#adminPaginationControls');

        if (total === 0) {
            $bar.addClass('hidden');
            return;
        }

        const start = (page - 1) * limit + 1;
        const end = Math.min(page * limit, total);
        $info.text(`Đang xem ${start}–${end} / ${total} bài viết`);

        const buttons = [];
        buttons.push(
            `<button type="button" class="page-btn" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Trước</button>`
        );

        const pagesToShow = [];
        for (let p = 1; p <= totalPages; p++) {
            if (p === 1 || p === totalPages || (p >= page - 1 && p <= page + 1)) {
                pagesToShow.push(p);
            }
        }

        let prevPage = 0;
        pagesToShow.forEach((p) => {
            if (prevPage && p - prevPage > 1) {
                buttons.push('<span class="page-ellipsis">…</span>');
            }
            buttons.push(
                `<button type="button" class="page-btn ${p === page ? 'active' : ''}" data-page="${p}">${p}</button>`
            );
            prevPage = p;
        });

        buttons.push(
            `<button type="button" class="page-btn" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Sau →</button>`
        );

        $controls.html(buttons.join(''));
        $bar.removeClass('hidden');
    }

    async function loadPosts() {
        clearSelection();
        const $tbody = $('#adminPostsBody');
        $tbody.html('<tr><td colspan="7" class="table-empty">Đang tải danh sách bài viết...</td></tr>');

        try {
            const res = await apiRequest(buildPostsQuery());
            const payload = res && res.data ? res.data : {};
            const posts = Array.isArray(payload.items) ? payload.items : [];
            const pagination = payload.pagination || { page: 1, limit: adminState.filters.limit, total: posts.length, total_pages: 1 };
            const summary = payload.summary || null;

            adminState.pagination = pagination;
            adminState.filters.page = pagination.page;

            if (summary) {
                $('#statTotalPosts').text(summary.total_posts);
                $('#statPublishedPosts').text(summary.published_posts);
                $('#statDraftPosts').text(summary.draft_posts);
                $('#tabPostsBadge').text(summary.total_posts);
            }

            if (!posts.length) {
                const hasFilter = adminState.filters.q !== '' || adminState.filters.categoryId !== '' || adminState.filters.tag !== '' || adminState.filters.status !== 'all';
                const emptyMsg = hasFilter
                    ? 'Không tìm thấy bài viết nào khớp bộ lọc hiện tại.'
                    : 'Chưa có bài viết nào. Hãy bấm "+ Viết bài mới".';
                $tbody.html(`<tr><td colspan="7" class="table-empty">${emptyMsg}</td></tr>`);
                renderPagination();
                return;
            }

            const rows = posts.map((post) => {
                const id = Number(post.id);
                const title = escapeHtml(post.title);
                const categoryName = escapeHtml(post.category_name || 'Chưa phân loại');
                const dateText = escapeHtml(formatDate(post.created_at));
                const thumbSrc = resolveMediaUrl(post.thumbnail);
                const isDraft = post.status === 'draft';
                const statusBadge = isDraft
                    ? '<span class="status-badge is-draft">Bản nháp</span>'
                    : '<span class="status-badge is-published">Đã xuất bản</span>';
                const viewHref = post.slug
                    ? `post.html?slug=${encodeURIComponent(post.slug)}`
                    : `post.html?id=${encodeURIComponent(id)}`;

                const thumbHtml = thumbSrc
                    ? `<img class="table-thumb" src="${escapeHtml(thumbSrc)}" alt="${title}" loading="lazy">`
                    : `<div class="table-thumb-placeholder" aria-hidden="true">🖼️</div>`;

                const tagsHtml = Array.isArray(post.tags) && post.tags.length
                    ? `<div class="admin-inline-tags">${post.tags.map((t) => `<span class="admin-tag-mini">#${escapeHtml(t.name)}</span>`).join('')}</div>`
                    : '';

                return `
                    <tr data-post-row="${id}">
                        <td>
                            <input type="checkbox" class="bulk-checkbox post-row-checkbox" value="${id}" aria-label="Chọn bài viết ${title}">
                        </td>
                        <td>${thumbHtml}</td>
                        <td>
                            <div class="admin-post-title-wrap">
                                <span class="table-title-cell">${title}</span>
                                ${tagsHtml}
                                <a href="${viewHref}" target="_blank" rel="noopener noreferrer" class="admin-view-link">Xem bài ↗</a>
                            </div>
                        </td>
                        <td><span class="post-badge">${categoryName}</span></td>
                        <td>${statusBadge}</td>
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
            renderPagination();
        } catch (err) {
            if (err.status === 401) {
                window.location.replace('login.html');
                return;
            }
            $tbody.html('<tr><td colspan="7" class="table-empty">Không thể tải danh sách bài viết.</td></tr>');
            $('#adminPaginationBar').addClass('hidden');
            showAlert(err.message || 'Lỗi khi tải bài viết.');
        }
    }

    // ============================================================
    // 5B. Thao tác hàng loạt (Bulk Actions)
    // ============================================================
    function syncBulkBarUI() {
        const selectedCount = adminState.selectedPostIds.size;
        const $checkboxes = $('#adminPostsBody .post-row-checkbox');
        const totalVisible = $checkboxes.length;
        const selectAllEl = document.getElementById('selectAllPosts');

        if (selectAllEl) {
            selectAllEl.checked = totalVisible > 0 && selectedCount === totalVisible;
            selectAllEl.indeterminate = selectedCount > 0 && selectedCount < totalVisible;
        }

        if (selectedCount > 0) {
            $('#bulkSelectedCount').text(`Đã chọn ${selectedCount} bài viết`);
            $('#bulkActionBar').removeClass('hidden');
        } else {
            $('#bulkActionBar').addClass('hidden');
        }
    }

    function clearSelection() {
        adminState.selectedPostIds.clear();
        $('#adminPostsBody .post-row-checkbox').prop('checked', false);
        $('#adminPostsBody tr.is-selected').removeClass('is-selected');
        $('#bulkCategorySelect').val('');
        syncBulkBarUI();
    }

    function setBulkControlsDisabled(disabled) {
        $('#bulkActionBar button, #bulkActionBar select').prop('disabled', disabled);
    }

    async function executeBulkAction(payload) {
        hideAlert();
        setBulkControlsDisabled(true);

        try {
            await apiRequest('posts.php?action=bulk', 'POST', payload);
            clearSelection();
            await Promise.all([loadPosts(), loadCategories(), loadTags()]);
        } catch (err) {
            if (err.status === 401) {
                window.location.replace('login.html');
                return;
            }
            showAlert(err.message || 'Không thể thực hiện thao tác hàng loạt.');
        } finally {
            setBulkControlsDisabled(false);
        }
    }

    function initBulkActions() {
        // Chọn / bỏ chọn từng dòng
        $('#adminPostsBody').on('change', '.post-row-checkbox', function () {
            const id = Number($(this).val());
            const isChecked = $(this).is(':checked');
            const $row = $(this).closest('tr');

            if (isChecked) {
                adminState.selectedPostIds.add(id);
                $row.addClass('is-selected');
            } else {
                adminState.selectedPostIds.delete(id);
                $row.removeClass('is-selected');
            }

            syncBulkBarUI();
        });

        // Chọn / bỏ chọn tất cả trên trang hiện tại
        $('#selectAllPosts').on('change', function () {
            const isChecked = $(this).is(':checked');
            $('#adminPostsBody .post-row-checkbox').each(function () {
                const id = Number($(this).val());
                $(this).prop('checked', isChecked);
                $(this).closest('tr').toggleClass('is-selected', isChecked);
                if (isChecked) {
                    adminState.selectedPostIds.add(id);
                } else {
                    adminState.selectedPostIds.delete(id);
                }
            });
            syncBulkBarUI();
        });

        // Bỏ chọn nhanh
        $('#bulkClearBtn').on('click', function () {
            clearSelection();
        });

        // Đổi danh mục hàng loạt
        $('#bulkApplyCategoryBtn').on('click', function () {
            const ids = Array.from(adminState.selectedPostIds);
            if (!ids.length) return;

            const catVal = String($('#bulkCategorySelect').val() || '');
            if (catVal === '') {
                showAlert('Vui lòng chọn danh mục đích trước khi bấm Áp dụng.');
                return;
            }

            const categoryId = catVal === 'uncategorized' ? null : Number(catVal);
            executeBulkAction({
                action_type: 'change_category',
                ids,
                category_id: categoryId,
            });
        });

        // Xuất bản hàng loạt
        $('#bulkPublishBtn').on('click', function () {
            const ids = Array.from(adminState.selectedPostIds);
            if (!ids.length) return;
            executeBulkAction({
                action_type: 'change_status',
                ids,
                status: 'published',
            });
        });

        // Chuyển nháp hàng loạt
        $('#bulkDraftBtn').on('click', function () {
            const ids = Array.from(adminState.selectedPostIds);
            if (!ids.length) return;
            executeBulkAction({
                action_type: 'change_status',
                ids,
                status: 'draft',
            });
        });

        // Xóa hàng loạt
        $('#bulkDeleteBtn').on('click', function () {
            const ids = Array.from(adminState.selectedPostIds);
            if (!ids.length) return;

            if (!window.confirm(`Bạn có chắc chắn muốn xóa vĩnh viễn ${ids.length} bài viết đã chọn không?`)) {
                return;
            }

            executeBulkAction({
                action_type: 'delete',
                ids,
            });
        });
    }

    // ============================================================
    // 6. Tabs, Bộ lọc & Phân trang
    // ============================================================
    function initTabsAndFilters() {
        $('.admin-tab-btn').on('click', function () {
            const tab = $(this).data('tab');
            adminState.activeTab = tab;

            $('.admin-tab-btn').removeClass('active').attr('aria-selected', 'false');
            $(this).addClass('active').attr('aria-selected', 'true');

            if (tab === 'posts') {
                $('#postsTabPanel').removeClass('hidden');
                $('#categoriesTabPanel').addClass('hidden');
                $('#tagsTabPanel').addClass('hidden');
            } else if (tab === 'categories') {
                clearSelection();
                $('#postsTabPanel').addClass('hidden');
                $('#categoriesTabPanel').removeClass('hidden');
                $('#tagsTabPanel').addClass('hidden');
            } else {
                clearSelection();
                $('#postsTabPanel').addClass('hidden');
                $('#categoriesTabPanel').addClass('hidden');
                $('#tagsTabPanel').removeClass('hidden');
            }
        });

        $('#adminSearchInput').on('input', function () {
            const val = String($(this).val() || '').trim();
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                adminState.filters.q = val;
                adminState.filters.page = 1;
                loadPosts();
            }, 300);
        });

        $('#adminFilterCategory').on('change', function () {
            adminState.filters.categoryId = String($(this).val() || '');
            adminState.filters.page = 1;
            loadPosts();
        });

        $('#adminFilterTag').on('change', function () {
            adminState.filters.tag = String($(this).val() || '');
            adminState.filters.page = 1;
            loadPosts();
        });

        $('#adminFilterStatus').on('change', function () {
            adminState.filters.status = String($(this).val() || 'all');
            adminState.filters.page = 1;
            loadPosts();
        });

        $('#adminFilterSort').on('change', function () {
            adminState.filters.sort = String($(this).val() || 'newest');
            adminState.filters.page = 1;
            loadPosts();
        });

        $('#adminFilterLimit').on('change', function () {
            adminState.filters.limit = Number($(this).val()) || 15;
            adminState.filters.page = 1;
            loadPosts();
        });

        $('#adminPaginationControls').on('click', '.page-btn:not(:disabled)', function () {
            const targetPage = Number($(this).data('page'));
            if (targetPage >= 1 && targetPage !== adminState.filters.page) {
                adminState.filters.page = targetPage;
                loadPosts();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        });
    }

    // ============================================================
    // 7. CRUD Bài viết & Danh mục (Modals & Forms)
    // ============================================================
    function resetPostForm() {
        $('#postId').val('');
        $('#postTitle').val('');
        $('#postCategory').val('');
        $('#postStatus').val('published');
        $('#postExcerpt').val('');
        $('#postTagInput').val('');
        adminState.postFormTags = [];
        renderPostTagChips();
        setThumbnailPreview('');
        $('#postContentEditor').summernote('code', '');
    }

    function resetCategoryForm() {
        $('#categoryId').val('');
        $('#newCategoryName').val('');
        $('#newCategoryDesc').val('');
        populateParentCategorySelect();
        $('#categoryModalTitle').text('Thêm danh mục mới');
        $('#saveCategoryBtn').text('Tạo danh mục');
    }

    function resetTagForm() {
        $('#tagId').val('');
        $('#tagNameInput').val('');
        $('#tagModalTitle').text('Thêm thẻ mới');
        $('#saveTagBtn').text('Tạo thẻ');
    }

    function initModalsAndForms() {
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

        // Xem trước ảnh bìa khi dán / nhập URL
        $('#postThumbnailUrl').on('input', function () {
            hideAlert();
            setThumbnailPreview($(this).val(), false);
        });

        // Xóa link ảnh bìa
        $('#clearThumbnailBtn').on('click', function () {
            setThumbnailPreview('');
            $('#postThumbnailUrl').trigger('focus');
        });

        // Tag Chip Input trong Modal bài viết
        $('#postTagInput').on('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                const raw = String($(this).val() || '');
                raw.split(',').forEach((part) => addPostFormTag(part));
                $(this).val('');
            } else if (e.key === 'Backspace' && $(this).val() === '' && adminState.postFormTags.length > 0) {
                adminState.postFormTags.pop();
                renderPostTagChips();
            }
        });

        $('#postTagChips').on('click', '.tag-chip-remove', function () {
            const idx = Number($(this).data('index'));
            if (!Number.isNaN(idx)) {
                adminState.postFormTags.splice(idx, 1);
                renderPostTagChips();
            }
        });

        // Lưu bài viết (Thêm mới hoặc Cập nhật)
        $('#postForm').on('submit', async function (e) {
            e.preventDefault();
            hideAlert();

            // Tự động thêm tag còn đang gõ dở trong ô nhập
            const pendingTag = String($('#postTagInput').val() || '').trim();
            if (pendingTag !== '') {
                pendingTag.split(',').forEach((part) => addPostFormTag(part));
                $('#postTagInput').val('');
            }

            const postId = String($('#postId').val() || '').trim();
            const title = String($('#postTitle').val() || '').trim();
            const categoryVal = String($('#postCategory').val() || '').trim();
            const status = String($('#postStatus').val() || 'published');
            const excerpt = String($('#postExcerpt').val() || '').trim();
            const thumbnail = String($('#postThumbnailUrl').val() || '').trim();
            const content = String($('#postContentEditor').summernote('code') || '').trim();

            if (thumbnail !== '' && !isValidThumbnailUrl(thumbnail)) {
                showAlert('Link ảnh bìa không hợp lệ. Vui lòng nhập URL bắt đầu bằng http:// hoặc https://.');
                return;
            }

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
                status,
                excerpt: excerpt !== '' ? excerpt : null,
                tags: adminState.postFormTags,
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
                await Promise.all([loadPosts(), loadCategories(), loadTags()]);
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
                $('#postStatus').val(post.status === 'draft' ? 'draft' : 'published');
                $('#postExcerpt').val(post.excerpt || '');
                adminState.postFormTags = Array.isArray(post.tags) ? post.tags.map((t) => t.name) : [];
                renderPostTagChips();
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
                await Promise.all([loadPosts(), loadCategories(), loadTags()]);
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
            resetCategoryForm();
            openModal('categoryModal');
        });

        // Bấm Sửa danh mục trong Tab Danh mục
        $('#adminCategoriesBody').on('click', '.btn-edit-category', function () {
            const id = Number($(this).data('id'));
            const cat = adminState.categories.find((c) => Number(c.id) === id);
            if (!cat) return;

            hideAlert();
            $('#categoryId').val(cat.id);
            $('#newCategoryName').val(cat.name || '');
            $('#newCategoryDesc').val(cat.description || '');
            populateParentCategorySelect(cat.id, cat.parent_id || '');
            $('#categoryModalTitle').text('Chỉnh sửa danh mục');
            $('#saveCategoryBtn').text('Lưu thay đổi');
            openModal('categoryModal');
        });

        // Bấm Xóa danh mục trong Tab Danh mục
        $('#adminCategoriesBody').on('click', '.btn-delete-category', async function () {
            const id = Number($(this).data('id'));
            const name = $(this).data('name') || '';
            const count = Number($(this).data('count')) || 0;

            const confirmMsg = count > 0
                ? `Bạn có chắc muốn xóa danh mục "${name}"? (${count} bài viết thuộc danh mục này sẽ tự động chuyển sang "Chưa phân loại" và không bị mất.)`
                : `Bạn có chắc muốn xóa danh mục "${name}" không?`;

            if (!window.confirm(confirmMsg)) {
                return;
            }

            hideAlert();
            try {
                await apiRequest(`categories.php?id=${encodeURIComponent(id)}`, 'DELETE');
                if (adminState.filters.categoryId === String(id)) {
                    adminState.filters.categoryId = '';
                    adminState.filters.page = 1;
                }
                await Promise.all([loadCategories(), loadPosts()]);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể xóa danh mục.');
            }
        });

        // Lưu danh mục (Thêm mới hoặc Cập nhật)
        $('#categoryForm').on('submit', async function (e) {
            e.preventDefault();
            hideAlert();

            const categoryId = String($('#categoryId').val() || '').trim();
            const name = String($('#newCategoryName').val() || '').trim();
            const description = String($('#newCategoryDesc').val() || '').trim();
            const parentVal = String($('#categoryParent').val() || '').trim();
            const parentId = parentVal !== '' ? Number(parentVal) : null;

            if (!name) {
                showAlert('Vui lòng nhập tên danh mục.');
                return;
            }

            const $btn = $('#saveCategoryBtn');
            const isEdit = categoryId !== '';
            $btn.prop('disabled', true).text(isEdit ? 'Đang lưu...' : 'Đang tạo...');

            try {
                if (isEdit) {
                    await apiRequest(`categories.php?id=${encodeURIComponent(categoryId)}`, 'PUT', {
                        name,
                        description,
                        parent_id: parentId,
                    });
                } else {
                    const res = await apiRequest('categories.php', 'POST', {
                        name,
                        description,
                        parent_id: parentId,
                    });
                    const newCatId = res && res.data && res.data.id ? res.data.id : '';
                    await loadCategories(newCatId);
                    closeModal('categoryModal');
                    return;
                }

                closeModal('categoryModal');
                await Promise.all([loadCategories(), loadPosts()]);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể lưu danh mục.');
            } finally {
                $btn.prop('disabled', false).text(isEdit ? 'Lưu thay đổi' : 'Tạo danh mục');
            }
        });

        // Mở modal Thêm thẻ mới
        $('#openTagModalBtn').on('click', function () {
            hideAlert();
            resetTagForm();
            openModal('tagModal');
        });

        // Sửa thẻ trong Tab Thẻ (Tags)
        $('#adminTagsBody').on('click', '.btn-edit-tag', function () {
            const id = Number($(this).data('id'));
            const tag = adminState.tags.find((t) => Number(t.id) === id);
            if (!tag) return;

            hideAlert();
            $('#tagId').val(tag.id);
            $('#tagNameInput').val(tag.name || '');
            $('#tagModalTitle').text('Chỉnh sửa thẻ');
            $('#saveTagBtn').text('Lưu thay đổi');
            openModal('tagModal');
        });

        // Xóa thẻ trong Tab Thẻ (Tags)
        $('#adminTagsBody').on('click', '.btn-delete-tag', async function () {
            const id = Number($(this).data('id'));
            const name = $(this).data('name') || '';
            const count = Number($(this).data('count')) || 0;

            const confirmMsg = count > 0
                ? `Bạn có chắc muốn xóa thẻ "#${name}"? (Thẻ sẽ được gỡ khỏi ${count} bài viết, không làm mất bài viết.)`
                : `Bạn có chắc muốn xóa thẻ "#${name}" không?`;

            if (!window.confirm(confirmMsg)) {
                return;
            }

            hideAlert();
            try {
                await apiRequest(`tags.php?id=${encodeURIComponent(id)}`, 'DELETE');
                const deletedTag = adminState.tags.find((t) => Number(t.id) === id);
                if (deletedTag && adminState.filters.tag === deletedTag.slug) {
                    adminState.filters.tag = '';
                    adminState.filters.page = 1;
                }
                await Promise.all([loadTags(), loadPosts()]);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể xóa thẻ.');
            }
        });

        // Lưu thẻ (Thêm mới hoặc Cập nhật)
        $('#tagForm').on('submit', async function (e) {
            e.preventDefault();
            hideAlert();

            const tagId = String($('#tagId').val() || '').trim();
            const name = String($('#tagNameInput').val() || '').replace(/^#+/, '').trim();

            if (!name) {
                showAlert('Vui lòng nhập tên thẻ.');
                return;
            }

            const $btn = $('#saveTagBtn');
            const isEdit = tagId !== '';
            $btn.prop('disabled', true).text(isEdit ? 'Đang lưu...' : 'Đang tạo...');

            try {
                if (isEdit) {
                    await apiRequest(`tags.php?id=${encodeURIComponent(tagId)}`, 'PUT', { name });
                } else {
                    await apiRequest('tags.php', 'POST', { name });
                }

                closeModal('tagModal');
                await Promise.all([loadTags(), loadPosts()]);
            } catch (err) {
                if (err.status === 401) {
                    window.location.replace('login.html');
                    return;
                }
                showAlert(err.message || 'Không thể lưu thẻ.');
            } finally {
                $btn.prop('disabled', false).text(isEdit ? 'Lưu thay đổi' : 'Tạo thẻ');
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
        initTabsAndFilters();
        initBulkActions();
        initModalsAndForms();
        await Promise.all([loadCategories(), loadTags(), loadPosts()]);
    });
})();
