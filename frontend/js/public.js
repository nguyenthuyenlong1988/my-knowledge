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

    // Áp dụng ngay khi script chạy để tránh nhấp nháy giao diện
    const initialTheme = localStorage.getItem('theme') || 'light';
    applyTheme(initialTheme);

    function initThemeToggle() {
        $('#themeToggle').on('click', function () {
            const current = document.documentElement.getAttribute('data-theme');
            const next = current === 'dark' ? 'light' : 'dark';
            applyTheme(next);
            localStorage.setItem('theme', next);
        });
    }

    // ============================================================
    // Helpers dùng chung
    // ============================================================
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

    function stripMarkdown(text) {
        if (!text) return '';
        return String(text)
            .replace(/<[^>]+>/g, ' ')
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/!\[.*?\]\(.*?\)/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/^#{1,6}\s+/gm, '')
            .replace(/[*_~>-]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function formatInlineMarkdown(escapedText) {
        return escapedText
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>');
    }

    function sanitizeHtml(html) {
        if (typeof DOMPurify !== 'undefined') {
            return DOMPurify.sanitize(html);
        }
        return escapeHtml(html);
    }

    function isMarkdownTableSeparator(text) {
        const trimmed = String(text || '').trim();
        return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(trimmed);
    }

    function isMarkdownTableRow(text) {
        const trimmed = String(text || '').trim();
        return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length >= 3;
    }

    function splitMarkdownCells(rowStr) {
        let s = String(rowStr || '').trim();
        if (s.startsWith('|')) s = s.slice(1);
        if (s.endsWith('|')) s = s.slice(0, -1);
        return s.split('|').map((cell) => cell.trim());
    }

    function buildTableElement(headerCells, bodyRows, isHtmlCells) {
        const wrapper = document.createElement('div');
        wrapper.className = 'table-responsive';

        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const headTr = document.createElement('tr');

        headerCells.forEach((cell) => {
            const th = document.createElement('th');
            th.innerHTML = isHtmlCells ? cell : formatInlineMarkdown(escapeHtml(cell));
            headTr.appendChild(th);
        });
        thead.appendChild(headTr);
        table.appendChild(thead);

        if (bodyRows.length > 0) {
            const tbody = document.createElement('tbody');
            bodyRows.forEach((rowCells) => {
                const tr = document.createElement('tr');
                headerCells.forEach((_, idx) => {
                    const td = document.createElement('td');
                    const cellVal = rowCells[idx] !== undefined ? rowCells[idx] : '';
                    td.innerHTML = isHtmlCells ? cellVal : formatInlineMarkdown(escapeHtml(cellVal));
                    tr.appendChild(td);
                });
                tbody.appendChild(tr);
            });
            table.appendChild(tbody);
        }

        wrapper.appendChild(table);
        return wrapper;
    }

    function decodeTextNodeEntities(text) {
        if (!/&(amp|lt|gt|quot|#0?39|#x27);/i.test(text)) {
            return text;
        }
        return text
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#0?39;|&#x27;/gi, "'");
    }

    function normalizeRichHtml(html) {
        // Khắc phục trường hợp entity bị encode nhiều lần (vd: &amp;amp; hoặc &amp;amp;gt;)
        let unescapedDouble = String(html);
        for (let pass = 0; pass < 4; pass++) {
            const next = unescapedDouble.replace(/&amp;(amp|lt|gt|quot|#0?39|#x27);/gi, '&$1;');
            if (next === unescapedDouble) break;
            unescapedDouble = next;
        }

        const container = document.createElement('div');
        container.innerHTML = unescapedDouble;

        // Giải mã các entity còn sót trong text node (trừ bên trong pre/code)
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
        let textNode;
        while ((textNode = walker.nextNode())) {
            const parentTag = textNode.parentElement ? textNode.parentElement.tagName : '';
            if (parentTag !== 'CODE' && parentTag !== 'PRE') {
                textNode.nodeValue = decodeTextNodeEntities(textNode.nodeValue);
            }
        }

        const children = Array.from(container.children);
        let i = 0;

        while (i < children.length) {
            const el = children[i];
            const tag = el.tagName;
            const text = (el.textContent || '').trim();

            // 1. Chuyển dòng phân cách Markdown (---, ***, ___) thành <hr>
            if ((tag === 'P' || tag === 'DIV') && /^([-*_])\1{2,}$/.test(text)) {
                const hr = document.createElement('hr');
                container.insertBefore(hr, el);
                el.remove();
                i++;
                continue;
            }

            // 2. Chuyển các đoạn bắt đầu bằng > (&gt;) thành <blockquote>
            if ((tag === 'P' || tag === 'DIV') && /^>\s*/.test(text)) {
                const quoteGroup = [];
                let j = i;
                while (j < children.length) {
                    const cur = children[j];
                    const curText = (cur.textContent || '').trim();
                    if ((cur.tagName === 'P' || cur.tagName === 'DIV') && /^>\s*/.test(curText)) {
                        quoteGroup.push(cur);
                        j++;
                    } else {
                        break;
                    }
                }

                const blockquote = document.createElement('blockquote');
                quoteGroup.forEach((qEl) => {
                    const p = document.createElement('p');
                    p.innerHTML = qEl.innerHTML.replace(/^(\s*(?:<[^>]+>\s*)*)(?:&gt;|>)\s*/, '$1');
                    blockquote.appendChild(p);
                });

                container.insertBefore(blockquote, quoteGroup[0]);
                quoteGroup.forEach((qEl) => qEl.remove());
                i = j;
                continue;
            }

            // 3. Chuyển bảng Markdown (| ... |) thành <table>
            if ((tag === 'P' || tag === 'DIV') && isMarkdownTableRow(el.textContent)) {
                const group = [];
                let j = i;
                while (j < children.length) {
                    const cur = children[j];
                    if ((cur.tagName === 'P' || cur.tagName === 'DIV') && isMarkdownTableRow(cur.textContent)) {
                        group.push(cur);
                        j++;
                    } else {
                        break;
                    }
                }

                if (group.length >= 2 && isMarkdownTableSeparator(group[1].textContent)) {
                    const headerCells = splitMarkdownCells(group[0].innerHTML);
                    const bodyRows = group.slice(2).map((rowEl) => splitMarkdownCells(rowEl.innerHTML));
                    const tableWrapper = buildTableElement(headerCells, bodyRows, true);

                    container.insertBefore(tableWrapper, group[0]);
                    group.forEach((rowEl) => rowEl.remove());
                    i = j;
                    continue;
                }
            }
            i++;
        }

        return container.innerHTML;
    }

    function renderPostContent(rawContent) {
        if (!rawContent) return '';
        const contentStr = String(rawContent);

        // Nếu nội dung là HTML (từ trình soạn thảo Summernote), làm sạch bằng DOMPurify và chuẩn hóa các cú pháp Markdown còn sót
        if (/<\/?[a-z][\s\S]*>/i.test(contentStr)) {
            const safeHtml = sanitizeHtml(contentStr);
            return sanitizeHtml(normalizeRichHtml(safeHtml));
        }

        // Giải mã entity còn sót (vd: &gt;, &amp;) trong Markdown thuần trước khi escapeHtml & parse
        const normalizedMarkdown = decodeTextNodeEntities(contentStr);
        const lines = normalizedMarkdown.replace(/\r\n/g, '\n').split('\n');
        const htmlParts = [];
        let inCodeBlock = false;
        let codeLines = [];
        let listType = null;
        let tableLines = [];
        let quoteLines = [];

        function closeList() {
            if (listType) {
                htmlParts.push(`</${listType}>`);
                listType = null;
            }
        }

        function flushQuote() {
            if (quoteLines.length === 0) return;
            const inner = quoteLines
                .map((q) => `<p>${formatInlineMarkdown(escapeHtml(q))}</p>`)
                .join('');
            htmlParts.push(`<blockquote>${inner}</blockquote>`);
            quoteLines = [];
        }

        function flushTable() {
            if (tableLines.length === 0) return;
            if (tableLines.length >= 2 && isMarkdownTableSeparator(tableLines[1])) {
                const headerCells = splitMarkdownCells(tableLines[0]);
                const bodyRows = tableLines.slice(2).map((line) => splitMarkdownCells(line));
                htmlParts.push(buildTableElement(headerCells, bodyRows, false).outerHTML);
            } else {
                tableLines.forEach((line) => {
                    htmlParts.push(`<p>${formatInlineMarkdown(escapeHtml(line))}</p>`);
                });
            }
            tableLines = [];
        }

        lines.forEach((line) => {
            if (line.trim().startsWith('```')) {
                flushQuote();
                flushTable();
                closeList();
                if (!inCodeBlock) {
                    inCodeBlock = true;
                    codeLines = [];
                } else {
                    htmlParts.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
                    inCodeBlock = false;
                    codeLines = [];
                }
                return;
            }

            if (inCodeBlock) {
                codeLines.push(line);
                return;
            }

            const trimmed = line.trim();
            if (trimmed === '') {
                flushQuote();
                flushTable();
                closeList();
                return;
            }

            if (isMarkdownTableRow(trimmed)) {
                flushQuote();
                closeList();
                tableLines.push(trimmed);
                return;
            }

            flushTable();

            if (/^>\s*/.test(trimmed)) {
                closeList();
                quoteLines.push(trimmed.replace(/^>\s*/, ''));
                return;
            }

            flushQuote();

            if (/^([-*_])\1{2,}$/.test(trimmed)) {
                closeList();
                htmlParts.push('<hr>');
                return;
            }

            const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
            if (headingMatch) {
                closeList();
                const level = headingMatch[1].length;
                htmlParts.push(`<h${level}>${formatInlineMarkdown(escapeHtml(headingMatch[2]))}</h${level}>`);
                return;
            }

            const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
            if (ulMatch) {
                if (listType !== 'ul') {
                    closeList();
                    listType = 'ul';
                    htmlParts.push('<ul>');
                }
                htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
                return;
            }

            const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
            if (olMatch) {
                if (listType !== 'ol') {
                    closeList();
                    listType = 'ol';
                    htmlParts.push('<ol>');
                }
                htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
                return;
            }

            if (trimmed.startsWith('> ')) {
                closeList();
                htmlParts.push(`<blockquote>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</blockquote>`);
                return;
            }

            closeList();
            htmlParts.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
        });

        flushQuote();
        flushTable();
        closeList();
        if (inCodeBlock && codeLines.length > 0) {
            htmlParts.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        }

        return htmlParts.join('\n');
    }

    // ============================================================
    // 2. Trang chủ (index.html)
    // ============================================================
    function initHomePage() {
        const state = {
            categoryId: '',
            categoryName: 'Tất cả kiến thức',
            searchQuery: '',
        };

        let searchTimer = null;

        function buildPostsEndpoint() {
            const params = new URLSearchParams();
            if (state.categoryId !== '') {
                params.set('category_id', state.categoryId);
            }
            if (state.searchQuery !== '') {
                params.set('q', state.searchQuery);
            }
            const qs = params.toString();
            return qs ? `posts.php?${qs}` : 'posts.php';
        }

        function renderCategories(categories) {
            const $list = $('#categoryList');
            const totalCount = categories.reduce((sum, cat) => sum + (Number(cat.post_count) || 0), 0);

            const itemsHtml = [
                `<li>
                    <button type="button" class="category-item active" data-category-id="" data-category-name="Tất cả kiến thức">
                        <span>Tất cả bài viết</span>
                        <span class="category-count">${totalCount}</span>
                    </button>
                </li>`,
            ];

            categories.forEach((cat) => {
                const name = escapeHtml(cat.name);
                const count = Number(cat.post_count) || 0;
                itemsHtml.push(
                    `<li>
                        <button type="button" class="category-item" data-category-id="${Number(cat.id)}" data-category-name="${name}">
                            <span>${name}</span>
                            <span class="category-count">${count}</span>
                        </button>
                    </li>`
                );
            });

            $list.html(itemsHtml.join(''));
        }

        function renderPosts(posts) {
            const $grid = $('#postsGrid');
            const $empty = $('#emptyState');
            const $meta = $('#postResultMeta');

            $('#currentSectionTitle').text(state.categoryName);
            $meta.text(`${posts.length} bài viết`);

            if (!posts.length) {
                $grid.addClass('hidden').empty();
                $empty.removeClass('hidden');
                return;
            }

            $empty.addClass('hidden');

            const cardsHtml = posts.map((post) => {
                const postUrl = post.slug
                    ? `post.html?slug=${encodeURIComponent(post.slug)}`
                    : `post.html?id=${encodeURIComponent(post.id)}`;
                const title = escapeHtml(post.title);
                const categoryName = escapeHtml(post.category_name || 'Chưa phân loại');
                const previewRaw = post.excerpt || stripMarkdown(post.content);
                const preview = escapeHtml(previewRaw);
                const dateText = escapeHtml(formatDate(post.created_at));
                const thumbSrc = resolveMediaUrl(post.thumbnail);

                const thumbHtml = thumbSrc
                    ? `<img class="post-thumb" src="${escapeHtml(thumbSrc)}" alt="${title}" loading="lazy">`
                    : '';

                return `
                    <a href="${postUrl}" class="post-card">
                        ${thumbHtml}
                        <div class="post-card-body">
                            <span class="post-badge">${categoryName}</span>
                            <h2 class="post-title">${title}</h2>
                            <p class="post-excerpt">${preview}</p>
                            <div class="post-footer">
                                <span>${dateText}</span>
                                <span class="post-read-more">Đọc tiếp →</span>
                            </div>
                        </div>
                    </a>
                `;
            });

            $grid.html(cardsHtml.join('')).removeClass('hidden');
        }

        async function loadPosts() {
            const $loading = $('#loadingState');
            const $grid = $('#postsGrid');
            const $empty = $('#emptyState');

            $loading.removeClass('hidden');
            $grid.addClass('hidden');
            $empty.addClass('hidden');

            try {
                const res = await apiRequest(buildPostsEndpoint());
                const posts = Array.isArray(res.data) ? res.data : [];
                renderPosts(posts);
            } catch (err) {
                $grid.addClass('hidden');
                $empty.removeClass('hidden');
                $('#postResultMeta').text('');
            } finally {
                $loading.addClass('hidden');
            }
        }

        async function loadInitialData() {
            const categoriesPromise = apiRequest('categories.php')
                .then((res) => {
                    const categories = Array.isArray(res.data) ? res.data : [];
                    renderCategories(categories);
                })
                .catch(() => {
                    // Giữ item mặc định nếu tải danh mục thất bại
                });

            await Promise.all([categoriesPromise, loadPosts()]);
        }

        // Bấm chọn danh mục
        $('#categoryList').on('click', '.category-item', function () {
            const $btn = $(this);
            $('#categoryList .category-item').removeClass('active');
            $btn.addClass('active');

            state.categoryId = String($btn.data('category-id') ?? '');
            state.categoryName = String($btn.data('category-name') || 'Tất cả kiến thức');
            loadPosts();
        });

        // Tìm kiếm với debounce 300ms
        $('#searchInput').on('input', function () {
            const value = String($(this).val() || '').trim();
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                state.searchQuery = value;
                loadPosts();
            }, 300);
        });

        loadInitialData();
    }

    // ============================================================
    // 3. Trang chi tiết bài viết (post.html)
    // ============================================================
    async function initPostPage() {
        const $loading = $('#loadingState');
        const $notFound = $('#notFoundState');
        const $detail = $('#postDetail');

        const params = new URLSearchParams(window.location.search);
        const slug = (params.get('slug') || '').trim();
        const id = (params.get('id') || '').trim();

        if (!slug && !id) {
            $loading.addClass('hidden');
            $notFound.removeClass('hidden');
            return;
        }

        const endpoint = slug
            ? `posts.php?slug=${encodeURIComponent(slug)}`
            : `posts.php?id=${encodeURIComponent(id)}`;

        try {
            const res = await apiRequest(endpoint);
            const post = res && res.data ? res.data : null;

            if (!post) {
                $notFound.removeClass('hidden');
                return;
            }

            document.title = `${post.title} — My Knowledge`;
            $('#postCategory').text(post.category_name || 'Chưa phân loại');
            $('#postTitle').text(post.title);
            $('#postDate').text(formatDate(post.created_at));

            const thumbSrc = resolveMediaUrl(post.thumbnail);
            if (thumbSrc) {
                $('#postCover').attr('src', thumbSrc).attr('alt', post.title);
                $('#postCoverWrapper').removeClass('hidden');
            } else {
                $('#postCoverWrapper').addClass('hidden');
            }

            const renderedHtml = renderPostContent(post.content);
            $('#postContent').html(sanitizeHtml(renderedHtml));
            $detail.removeClass('hidden');
        } catch (err) {
            $notFound.removeClass('hidden');
        } finally {
            $loading.addClass('hidden');
        }
    }

    // ============================================================
    // Khởi tạo theo trang hiện tại
    // ============================================================
    $(function () {
        initThemeToggle();

        if ($('#postsGrid').length > 0) {
            initHomePage();
        }

        if ($('#postDetail').length > 0) {
            initPostPage();
        }
    });
})();
