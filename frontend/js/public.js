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
    // 2. Trang chủ (index.html — Giao diện Magazine / Sforum)
    // ============================================================
    function initHomePage() {
        const state = {
            categories: [],
            allPosts: [],
            filteredPosts: [],
            categoryId: '',
            categoryName: 'Trang chủ',
            tagSlug: '',
            searchQuery: '',
            latestShown: 7,
            filteredShown: 10,
        };

        const LATEST_STEP = 7;
        const FILTERED_STEP = 10;
        let searchTimer = null;

        function getCategoryIcon(slugOrName) {
            const key = String(slugOrName || '').toLowerCase();
            if (key.includes('lap-trinh') || key.includes('lập trình')) return '💻';
            if (key.includes('doc-sach') || key.includes('đọc sách')) return '📚';
            if (key.includes('ky-nang') || key.includes('kỹ năng')) return '🎯';
            if (key.includes('ai') || key.includes('cong-nghe')) return '🤖';
            if (key.includes('javascript') || key.includes('js')) return '⚡';
            if (key.includes('mang') || key.includes('mạng')) return '🌐';
            return '📌';
        }

        function getPostUrl(post) {
            return post.slug
                ? `post.html?slug=${encodeURIComponent(post.slug)}`
                : `post.html?id=${encodeURIComponent(post.id)}`;
        }

        function getPostThumb(post) {
            const resolved = resolveMediaUrl(post.thumbnail);
            if (resolved) return resolved;
            return `https://picsum.photos/seed/knowledge-post-${Number(post.id) || 1}/800/450`;
        }

        function getPostExcerpt(post) {
            return post.excerpt || stripMarkdown(post.content);
        }

        function getPostsByCategory(catId) {
            const childIds = state.categories
                .filter((c) => Number(c.parent_id) === Number(catId))
                .map((c) => Number(c.id));
            return state.allPosts.filter((p) => {
                const pid = Number(p.category_id);
                return pid === Number(catId) || childIds.includes(pid);
            });
        }

        function renderSidebarAndFooter(categories) {
            const $list = $('#categoryList');
            const $footerCats = $('#footerCategories');

            const navHtml = [
                `<li>
                    <button type="button" class="sf-nav-item active" data-category-id="" data-category-name="Trang chủ">
                        <span class="sf-nav-left">
                            <span class="sf-nav-icon" aria-hidden="true">🏠</span>
                            <span class="sf-nav-label">Trang chủ</span>
                        </span>
                        <span class="sf-nav-chevron" aria-hidden="true">›</span>
                    </button>
                </li>`,
            ];

            const footerHtml = [];
            const roots = categories.filter((c) => c.parent_id === null);
            const childrenByParent = {};
            categories.forEach((c) => {
                if (c.parent_id !== null) {
                    const pid = Number(c.parent_id);
                    if (!childrenByParent[pid]) childrenByParent[pid] = [];
                    childrenByParent[pid].push(c);
                }
            });

            roots.forEach((cat) => {
                const id = Number(cat.id);
                const name = escapeHtml(cat.name);
                const icon = getCategoryIcon(cat.slug || cat.name);
                const children = childrenByParent[id] || [];

                const childrenHtml = children.length
                    ? `<ul class="sf-nav-children">${children
                          .map((ch) => {
                              const chId = Number(ch.id);
                              const chName = escapeHtml(ch.name);
                              return `<li><button type="button" class="sf-nav-child-item sf-cat-trigger" data-category-id="${chId}" data-category-name="${chName}"><span>${chName}</span></button></li>`;
                          })
                          .join('')}</ul>`
                    : '';

                navHtml.push(
                    `<li>
                        <button type="button" class="sf-nav-item" data-category-id="${id}" data-category-name="${name}">
                            <span class="sf-nav-left">
                                <span class="sf-nav-icon" aria-hidden="true">${icon}</span>
                                <span class="sf-nav-label">${name}</span>
                            </span>
                            <span class="sf-nav-chevron" aria-hidden="true">›</span>
                        </button>
                        ${childrenHtml}
                    </li>`
                );

                footerHtml.push(
                    `<li><button type="button" class="sf-cat-trigger" data-category-id="${id}" data-category-name="${name}">${name} (${Number(cat.post_count) || 0})</button></li>`
                );
            });

            $list.html(navHtml.join(''));
            $footerCats.html(footerHtml.join(''));
        }

        function renderHotTopics() {
            const $strip = $('#hotTopicsStrip');
            const html = state.categories.slice(0, 6).map((cat) => {
                const catPosts = getPostsByCategory(cat.id);
                const cover = catPosts.length
                    ? getPostThumb(catPosts[0])
                    : `https://picsum.photos/seed/topic-${escapeHtml(cat.slug || cat.id)}/400/500`;
                const name = escapeHtml(cat.name);
                const count = Number(cat.post_count) || catPosts.length;

                return `
                    <button type="button" class="sf-topic-card sf-cat-trigger" data-category-id="${Number(cat.id)}" data-category-name="${name}">
                        <img src="${escapeHtml(cover)}" alt="${name}" loading="lazy">
                        <div class="sf-topic-overlay">
                            <span class="sf-topic-tag">#${name}</span>
                            <span class="sf-topic-count">${count} bài viết</span>
                        </div>
                    </button>
                `;
            });
            $strip.html(html.join(''));
        }

        function renderFeatured() {
            const $grid = $('#featuredGrid');
            const featured = state.allPosts.slice(0, 4);
            if (!featured.length) {
                $grid.empty();
                return;
            }

            const hero = featured[0];
            const heroUrl = getPostUrl(hero);
            const heroTitle = escapeHtml(hero.title);
            const heroCat = escapeHtml(hero.category_name || 'Kiến thức');
            const heroExcerpt = escapeHtml(getPostExcerpt(hero));
            const heroDate = escapeHtml(formatDate(hero.created_at));
            const heroThumb = escapeHtml(getPostThumb(hero));

            const sideItems = featured.slice(1).map((post) => {
                const url = getPostUrl(post);
                const title = escapeHtml(post.title);
                const cat = escapeHtml(post.category_name || 'Kiến thức');
                const date = escapeHtml(formatDate(post.created_at));
                const thumb = escapeHtml(getPostThumb(post));

                return `
                    <a href="${url}" class="sf-mini-row">
                        <img class="sf-mini-thumb" src="${thumb}" alt="${title}" loading="lazy">
                        <div>
                            <h3 class="sf-mini-title">${title}</h3>
                            <div class="sf-meta">
                                <span>${cat}</span>
                                <span>• ${date}</span>
                            </div>
                        </div>
                    </a>
                `;
            });

            $grid.html(`
                <a href="${heroUrl}" class="sf-hero-card">
                    <img src="${heroThumb}" alt="${heroTitle}">
                    <div class="sf-hero-overlay">
                        <span class="sf-badge-red">${heroCat}</span>
                        <h2 class="sf-hero-title">${heroTitle}</h2>
                        <p class="sf-hero-excerpt">${heroExcerpt}</p>
                        <div class="sf-meta">
                            <span>Quản trị viên</span>
                            <span>• ${heroDate}</span>
                        </div>
                    </div>
                </a>
                <div class="sf-featured-stack">
                    ${sideItems.join('')}
                </div>
            `);
        }

        function renderFourCards($container, posts) {
            const html = posts.map((post) => {
                const url = getPostUrl(post);
                const title = escapeHtml(post.title);
                const cat = escapeHtml(post.category_name || 'Kiến thức');
                const date = escapeHtml(formatDate(post.created_at));
                const thumb = escapeHtml(getPostThumb(post));

                return `
                    <a href="${url}" class="sf-v-card">
                        <div class="sf-v-thumb-wrap">
                            <img class="sf-v-thumb" src="${thumb}" alt="${title}" loading="lazy">
                        </div>
                        <h3 class="sf-v-title">${title}</h3>
                        <div class="sf-meta">
                            <span>${cat}</span>
                            <span>• ${date}</span>
                        </div>
                    </a>
                `;
            });
            $container.html(html.join(''));
        }

        function buildFeedRowHtml(post) {
            const url = getPostUrl(post);
            const title = escapeHtml(post.title);
            const cat = escapeHtml(post.category_name || 'Chưa phân loại');
            const excerpt = escapeHtml(getPostExcerpt(post));
            const date = escapeHtml(formatDate(post.created_at));
            const thumb = escapeHtml(getPostThumb(post));

            return `
                <a href="${url}" class="sf-feed-item">
                    <div class="sf-feed-thumb-wrap">
                        <img class="sf-feed-thumb" src="${thumb}" alt="${title}" loading="lazy">
                    </div>
                    <div>
                        <h3 class="sf-feed-title">${title}</h3>
                        <p class="sf-feed-excerpt">${excerpt}</p>
                        <div class="sf-meta">
                            <span>${cat}</span>
                            <span>• ${date}</span>
                        </div>
                    </div>
                </a>
            `;
        }

        function renderLatestFeed() {
            const latestPool = state.allPosts.slice(8);
            const pool = latestPool.length ? latestPool : state.allPosts;
            const visible = pool.slice(0, state.latestShown);

            $('#latestFeed').html(visible.map(buildFeedRowHtml).join(''));

            const remaining = pool.length - visible.length;
            const $btn = $('#loadMoreLatestBtn');
            if (remaining > 0) {
                $btn.text(`Xem thêm (${remaining} bài) ⌄`).removeClass('hidden');
            } else {
                $btn.addClass('hidden');
            }
        }

        function renderSidebarWidgets() {
            const $wrap = $('#sidebarWidgets');
            const preferred = state.categories.filter((c) => {
                const s = String(c.slug || '').toLowerCase();
                return s.includes('ai') || s.includes('javascript');
            });
            const widgetCats = preferred.length >= 2 ? preferred.slice(0, 2) : state.categories.slice(0, 2);

            const html = widgetCats.map((cat) => {
                const catPosts = getPostsByCategory(cat.id).slice(0, 4);
                if (!catPosts.length) return '';

                const lead = catPosts[0];
                const rest = catPosts.slice(1);
                const catName = escapeHtml(cat.name);

                const rowsHtml = rest.map((p) => {
                    return `
                        <a href="${getPostUrl(p)}" class="sf-widget-row">
                            <span class="sf-widget-row-title">${escapeHtml(p.title)}</span>
                            <img src="${escapeHtml(getPostThumb(p))}" alt="${escapeHtml(p.title)}" loading="lazy">
                        </a>
                    `;
                });

                return `
                    <div class="sf-widget">
                        <h3 class="sf-widget-title">${catName}</h3>
                        <a href="${getPostUrl(lead)}" class="sf-widget-hero">
                            <img src="${escapeHtml(getPostThumb(lead))}" alt="${escapeHtml(lead.title)}" loading="lazy">
                            <div class="sf-widget-hero-overlay">${escapeHtml(lead.title)}</div>
                        </a>
                        <div class="sf-widget-list">
                            ${rowsHtml.join('')}
                        </div>
                        <div class="sf-widget-foot">
                            <button type="button" class="sf-more-link sf-cat-trigger" data-category-id="${Number(cat.id)}" data-category-name="${catName}">
                                Xem thêm ›
                            </button>
                        </div>
                    </div>
                `;
            });

            $wrap.html(html.join(''));
        }

        function renderHighlightBand() {
            const bandCat =
                state.categories.find((c) => String(c.slug || '').includes('lap-trinh')) ||
                state.categories[0];
            if (!bandCat) return;

            const catPosts = getPostsByCategory(bandCat.id).slice(0, 4);
            if (!catPosts.length) return;

            const catName = escapeHtml(bandCat.name);
            $('#highlightBandTitle').text(bandCat.name.toUpperCase());
            $('#highlightBandMore')
                .addClass('sf-cat-trigger')
                .attr('data-category-id', Number(bandCat.id))
                .attr('data-category-name', bandCat.name);

            const cards = catPosts.map((p) => {
                const title = escapeHtml(p.title);
                return `
                    <a href="${getPostUrl(p)}" class="sf-poster-card">
                        <img src="${escapeHtml(getPostThumb(p))}" alt="${title}" loading="lazy">
                        <div class="sf-poster-overlay">${title}</div>
                    </a>
                `;
            });

            $('#highlightBandGrid').html(cards.join(''));
            $('#highlightBandSection').removeClass('hidden');
        }

        function renderCategoryDigestColumns() {
            const preferredSlugs = ['doc-sach', 'ky-nang', 'mang'];
            const digestCats = preferredSlugs
                .map((s) => state.categories.find((c) => String(c.slug || '').includes(s)))
                .filter(Boolean);

            const selected = digestCats.length >= 3 ? digestCats.slice(0, 3) : state.categories.slice(0, 3);
            if (!selected.length) return;

            const colsHtml = selected.map((cat) => {
                const catPosts = getPostsByCategory(cat.id).slice(0, 4);
                if (!catPosts.length) return '';

                const lead = catPosts[0];
                const rest = catPosts.slice(1);
                const catName = escapeHtml(cat.name);

                const listItems = rest.map(
                    (p) => `<li><a href="${getPostUrl(p)}">${escapeHtml(p.title)}</a></li>`
                );

                return `
                    <div class="sf-digest-col">
                        <a href="${getPostUrl(lead)}" class="sf-digest-thumb-wrap">
                            <img src="${escapeHtml(getPostThumb(lead))}" alt="${escapeHtml(lead.title)}" loading="lazy">
                            <span class="sf-digest-badge">${catName}</span>
                        </a>
                        <a href="${getPostUrl(lead)}" class="sf-digest-lead">${escapeHtml(lead.title)}</a>
                        <ul class="sf-digest-list">
                            ${listItems.join('')}
                        </ul>
                        <div class="sf-digest-foot">
                            <button type="button" class="sf-more-link sf-cat-trigger" data-category-id="${Number(cat.id)}" data-category-name="${catName}">
                                Xem thêm ›
                            </button>
                        </div>
                    </div>
                `;
            });

            $('#categoryColumnsGrid').html(colsHtml.join(''));
            $('#categoryColumnsSection').removeClass('hidden');
        }

        function renderTipsSection() {
            const tipsCat =
                state.categories.find((c) => String(c.slug || '').includes('javascript')) ||
                state.categories[state.categories.length - 1];
            if (!tipsCat) return;

            const catPosts = getPostsByCategory(tipsCat.id).slice(0, 4);
            if (!catPosts.length) return;

            $('#tipsSectionTitle').text(`THỦ THUẬT & GHI CHÚ — ${tipsCat.name.toUpperCase()}`);
            $('#tipsSectionMore')
                .addClass('sf-cat-trigger')
                .attr('data-category-id', Number(tipsCat.id))
                .attr('data-category-name', tipsCat.name);

            renderFourCards($('#tipsGrid'), catPosts);
            $('#tipsSection').removeClass('hidden');
        }

        function renderFullHomeView() {
            $('#filteredView').addClass('hidden');
            $('#emptyState').addClass('hidden');

            if (!state.allPosts.length) {
                $('#portalHomeView').addClass('hidden');
                $('#emptyState').removeClass('hidden');
                return;
            }

            state.latestShown = LATEST_STEP;
            renderHotTopics();
            renderFeatured();
            renderFourCards($('#trendingRow'), state.allPosts.slice(4, 8));
            renderLatestFeed();
            renderSidebarWidgets();
            renderHighlightBand();
            renderCategoryDigestColumns();
            renderTipsSection();

            $('#portalHomeView').removeClass('hidden');
        }

        function renderFilteredList() {
            const posts = state.filteredPosts;
            const visible = posts.slice(0, state.filteredShown);

            $('#portalHomeView').addClass('hidden');

            if (!posts.length) {
                $('#filteredView').addClass('hidden');
                $('#emptyState').removeClass('hidden');
                return;
            }

            $('#emptyState').addClass('hidden');

            let heading = state.categoryName;
            if (state.tagSlug) {
                heading = `Thẻ: #${state.tagSlug}`;
            } else if (state.searchQuery) {
                heading = `Kết quả tìm kiếm: "${state.searchQuery}"`;
            }
            $('#filteredTitle').text(heading);
            $('#filteredCount').text(`Tìm thấy ${posts.length} bài viết`);
            $('#filteredList').html(visible.map(buildFeedRowHtml).join(''));

            const remaining = posts.length - visible.length;
            const $btn = $('#loadMoreFilteredBtn');
            if (remaining > 0) {
                $btn.text(`Xem thêm (${remaining} bài) ⌄`).removeClass('hidden');
            } else {
                $btn.addClass('hidden');
            }

            $('#filteredView').removeClass('hidden');
        }

        function setActiveNav(catId) {
            $('#categoryList .sf-nav-item, #categoryList .sf-nav-child-item').removeClass('active');
            $(`#categoryList [data-category-id="${catId}"]`).addClass('active');
        }

        async function loadFilteredPosts() {
            const $loading = $('#loadingState');
            $loading.removeClass('hidden');
            $('#portalHomeView').addClass('hidden');
            $('#filteredView').addClass('hidden');
            $('#emptyState').addClass('hidden');

            const params = new URLSearchParams();
            params.set('status', 'published');
            if (state.categoryId !== '') {
                params.set('category_id', state.categoryId);
                params.set('include_children', '1');
            }
            if (state.tagSlug !== '') {
                params.set('tag', state.tagSlug);
            }
            if (state.searchQuery !== '') {
                params.set('q', state.searchQuery);
            }

            try {
                const res = await apiRequest(`posts.php?${params.toString()}`);
                state.filteredPosts = Array.isArray(res.data) ? res.data : [];
                state.filteredShown = FILTERED_STEP;
                renderFilteredList();
            } catch (err) {
                state.filteredPosts = [];
                renderFilteredList();
            } finally {
                $loading.addClass('hidden');
            }
        }

        function selectCategory(catId, catName) {
            state.categoryId = String(catId ?? '');
            state.categoryName = String(catName || 'Trang chủ');
            state.tagSlug = '';
            setActiveNav(state.categoryId);

            if (state.categoryId === '' && state.searchQuery === '' && state.tagSlug === '') {
                renderFullHomeView();
            } else {
                loadFilteredPosts();
            }

            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        async function loadInitialData() {
            const $loading = $('#loadingState');
            $loading.removeClass('hidden');

            try {
                const [catRes, postRes] = await Promise.all([
                    apiRequest('categories.php'),
                    apiRequest('posts.php?status=published'),
                ]);

                state.categories = Array.isArray(catRes.data) ? catRes.data : [];
                state.allPosts = Array.isArray(postRes.data) ? postRes.data : [];

                renderSidebarAndFooter(state.categories);

                const urlParams = new URLSearchParams(window.location.search);
                const initialTag = (urlParams.get('tag') || '').trim();
                if (initialTag) {
                    state.tagSlug = initialTag;
                    setActiveNav('');
                    await loadFilteredPosts();
                } else {
                    renderFullHomeView();
                }
            } catch (err) {
                $('#emptyState').removeClass('hidden');
            } finally {
                $loading.addClass('hidden');
            }
        }

        // Sự kiện chọn danh mục từ sidebar hoặc bất kỳ nút Xem thêm / Chủ đề hot / Footer
        $(document).on('click', '.sf-nav-item, .sf-cat-trigger', function () {
            const catId = $(this).attr('data-category-id') ?? '';
            const catName = $(this).attr('data-category-name') || 'Trang chủ';
            selectCategory(catId, catName);
        });

        // Quay về trang chủ
        $('#backToHomeBtn, #emptyResetBtn').on('click', function () {
            state.searchQuery = '';
            $('#searchInput').val('');
            $('#clearSearchBtn').addClass('hidden');
            selectCategory('', 'Trang chủ');
        });

        // Phân trang nút Xem thêm
        $('#loadMoreLatestBtn').on('click', function () {
            state.latestShown += LATEST_STEP;
            renderLatestFeed();
        });

        $('#loadMoreFilteredBtn').on('click', function () {
            state.filteredShown += FILTERED_STEP;
            renderFilteredList();
        });

        // Tìm kiếm với debounce 300ms
        $('#searchInput').on('input', function () {
            const value = String($(this).val() || '').trim();
            $('#clearSearchBtn').toggleClass('hidden', value === '');
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                state.searchQuery = value;
                if (state.categoryId === '' && state.searchQuery === '') {
                    renderFullHomeView();
                } else {
                    loadFilteredPosts();
                }
            }, 300);
        });

        $('#clearSearchBtn').on('click', function () {
            $('#searchInput').val('').trigger('focus');
            $(this).addClass('hidden');
            state.searchQuery = '';
            if (state.categoryId === '') {
                renderFullHomeView();
            } else {
                loadFilteredPosts();
            }
        });

        // Nút cuộn lên đầu trang
        $(window).on('scroll', function () {
            $('#backToTopBtn').toggleClass('hidden', $(this).scrollTop() < 400);
        });

        $('#backToTopBtn').on('click', function () {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        loadInitialData();
    }

    function isMermaidCode(text) {
        const trimmed = String(text || '').trim();
        return /^(flowchart|graph)\s+(TD|TB|BT|RL|LR)\b|^(sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram|gantt|pie|mindmap|timeline)\b/i.test(trimmed);
    }

    function renderMermaidDiagrams($container) {
        if (typeof mermaid === 'undefined' || !$container || !$container.length) {
            return;
        }

        const mermaidNodes = [];
        $container.find('pre').each(function () {
            const $pre = $(this);
            const $code = $pre.find('code');
            const rawText = ($code.length ? $code.text() : $pre.text()).trim();
            const hasMermaidClass = $code.hasClass('language-mermaid') || $pre.hasClass('mermaid');

            if (hasMermaidClass || isMermaidCode(rawText)) {
                const div = document.createElement('div');
                div.className = 'mermaid';
                div.textContent = rawText;
                $pre.replaceWith(div);
                mermaidNodes.push(div);
            }
        });

        if (!mermaidNodes.length) {
            return;
        }

        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        mermaid.initialize({
            startOnLoad: false,
            theme: isDark ? 'dark' : 'default',
            securityLevel: 'strict',
        });

        mermaid.run({ nodes: mermaidNodes }).catch(() => {
            // Giữ nguyên khối text nếu cú pháp Mermaid không hợp lệ
        });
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
            const $postContent = $('#postContent');
            $postContent.html(sanitizeHtml(renderedHtml));
            renderMermaidDiagrams($postContent);

            const $tagsSec = $('#postTagsSection');
            if ($tagsSec.length && Array.isArray(post.tags) && post.tags.length > 0) {
                const chipsHtml = post.tags
                    .map((t) => `<a href="index.html?tag=${encodeURIComponent(t.slug)}" class="post-tag-chip">#${escapeHtml(t.name)}</a>`)
                    .join('');
                $tagsSec.html(`<span class="post-tags-label">Thẻ:</span>${chipsHtml}`).removeClass('hidden');
            } else {
                $tagsSec.addClass('hidden').empty();
            }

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

        if ($('#portalHomeView').length > 0) {
            initHomePage();
        }

        if ($('#postDetail').length > 0) {
            initPostPage();
        }
    });
})();
