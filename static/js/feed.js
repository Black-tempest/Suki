let currentUser = null;
let pendingMedia = null;
let activeReactionPicker = null;
let longPressTimer = null;

const REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'];

function verifiedBadgeHtml(verified, size) {
    if (!verified) return '';
    const cls = 'suk-verified-inline' + (size ? ' ' + size : '');
    return '<span class="' + cls + '">' +
        '<svg viewBox="0 0 24 24" fill="white">' +
        '<path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z"/>' +
        '</svg></span>';
}

function reactionsSummaryHtml(post) {
    const reactions = post.reactions || {};
    const keys = Object.keys(reactions);
    if (keys.length === 0) return '';

    const total = keys.reduce(function (sum, k) { return sum + reactions[k]; }, 0);
    if (total === 0) return '';

    const sorted = keys.sort(function (a, b) { return reactions[b] - reactions[a]; });
    const topEmojis = sorted.slice(0, 3).join('');

    return `
        <div class="post-reactions-summary">
            <span class="reactions-emojis">${topEmojis}</span>
            <span class="reactions-count">${total}</span>
        </div>
    `;
}

function postHtml(post) {
    const author = post.author || {};
    const avatar = Sukima.avatarUrl(author);
    const liked = post.liked ? 'liked' : '';
    const myReaction = post.my_reaction || '';
    const mainIcon = myReaction || '👍';

    let mediaHtml = '';
    if (post.media_url) {
        if (post.media_type === 'video') {
            mediaHtml = `<video class="post-media" controls preload="metadata" src="${Sukima.escapeHtml(post.media_url)}"></video>`;
        } else {
            mediaHtml = `<img class="post-media" src="${Sukima.escapeHtml(post.media_url)}" alt="">`;
        }
    } else if (post.image) {
        mediaHtml = `<img class="post-media" src="${Sukima.escapeHtml(post.image)}" alt="">`;
    }

    const contentHtml = post.content
        ? `<div class="post-content">${Sukima.escapeHtml(post.content)}</div>`
        : '';

    const canDelete = currentUser && currentUser.id === author.id;

    return `
        <div class="post-card" data-post-id="${post.id}" id="post-${post.id}">
            <div class="post-header">
                <img class="avatar" src="${avatar}" alt="">
                <div class="post-author">
                    <a href="/profile/${Sukima.escapeHtml(author.username)}" class="post-author-name">
                        ${Sukima.escapeHtml(author.display_name || author.username)}
                        ${verifiedBadgeHtml(author.verified, 'sm')}
                    </a>
                    <span class="post-author-username">@${Sukima.escapeHtml(author.username)} · ${Sukima.timeAgo(post.created_at)}</span>
                </div>
            </div>
            ${contentHtml}
            ${mediaHtml}
            ${reactionsSummaryHtml(post)}
            <div class="post-actions">
                <button class="post-action reaction-btn ${liked}" data-action="react" data-reaction="${myReaction}">
                    <span class="reaction-icon">${mainIcon}</span>
                    <span class="reaction-label">${myReaction ? 'Réagi' : 'Réagir'}</span>
                </button>
                <button class="post-action" data-action="comment">
                    <span>💬</span>
                    <span>Commenter</span>
                </button>
                ${canDelete ? `
                    <button class="post-action post-action-delete" data-action="delete">
                        <span>🗑️</span>
                    </button>
                ` : ''}
            </div>
            <div class="post-comments hidden" data-comments>
                <div class="comments-list"></div>
                <form class="comment-form" data-comment-form>
                    <input type="text" placeholder="Écrire un commentaire..." maxlength="1000">
                    <button type="submit" class="btn btn-primary btn-sm">Envoyer</button>
                </form>
            </div>
        </div>
    `;
}

async function loadFeed() {
    const container = document.getElementById('feed-container');
    try {
        const data = await Sukima.get('/api/posts?limit=20');
        if (!data.ok) {
            container.innerHTML = '<div class="empty-state">❌ Erreur de chargement</div>';
            return;
        }
        if (data.posts.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">✨</div>
                    <div class="empty-title">Aucune publication</div>
                    <div class="empty-sub">Sois le premier à publier quelque chose !</div>
                </div>
            `;
            return;
        }
        container.innerHTML = data.posts.map(postHtml).join('');
        attachPostHandlers();
    } catch (e) {
        container.innerHTML = '<div class="empty-state">❌ Erreur réseau</div>';
    }
}

function attachPostHandlers() {
    document.querySelectorAll('.post-card').forEach(function (card) {
        const postId = card.getAttribute('data-post-id');

        const reactBtn = card.querySelector('[data-action="react"]');
        if (reactBtn) {
            initReactionButton(reactBtn, postId, card);
        }

        const commentBtn = card.querySelector('[data-action="comment"]');
        const commentsBox = card.querySelector('[data-comments]');
        if (commentBtn && commentsBox) {
            commentBtn.addEventListener('click', function () {
                commentsBox.classList.toggle('hidden');
                if (!commentsBox.classList.contains('hidden')) {
                    loadComments(postId, commentsBox.querySelector('.comments-list'));
                }
            });
        }

        const deleteBtn = card.querySelector('[data-action="delete"]');
        if (deleteBtn) {
            deleteBtn.addEventListener('click', async function () {
                if (!confirm('Supprimer cette publication ?')) return;
                try {
                    const res = await Sukima.del('/api/posts/' + postId);
                    if (res.ok) {
                        card.style.opacity = '0';
                        card.style.transform = 'scale(0.95)';
                        card.style.transition = '0.3s';
                        setTimeout(function () { card.remove(); }, 300);
                        showToast('Publication supprimée', 'success');
                    }
                } catch (e) {}
            });
        }

        const form = card.querySelector('[data-comment-form]');
        if (form) {
            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                const input = form.querySelector('input');
                const content = input.value.trim();
                if (!content) return;

                try {
                    const res = await Sukima.post('/api/posts/' + postId + '/comments', { content: content });
                    if (res.ok) {
                        input.value = '';
                        loadComments(postId, commentsBox.querySelector('.comments-list'));
                    }
                } catch (e) {}
            });
        }
    });
}

function initReactionButton(btn, postId, card) {
    let longPressTriggered = false;
    let startX, startY, moved = false;

    function startPress(e) {
        longPressTriggered = false;
        moved = false;
        const point = e.touches ? e.touches[0] : e;
        startX = point.clientX;
        startY = point.clientY;

        clearTimeout(longPressTimer);
        longPressTimer = setTimeout(function () {
            if (!moved) {
                longPressTriggered = true;
                showReactionPicker(btn, postId, card);
            }
        }, 450);
    }

    function movePress(e) {
        if (!startX) return;
        const point = e.touches ? e.touches[0] : e;
        const dx = Math.abs(point.clientX - startX);
        const dy = Math.abs(point.clientY - startY);
        if (dx > 10 || dy > 10) {
            moved = true;
            clearTimeout(longPressTimer);
        }
    }

    function endPress(e) {
        clearTimeout(longPressTimer);
        if (!longPressTriggered && !moved) {
            e.preventDefault();
            sendReaction(postId, card, btn.dataset.reaction || '❤️');
        }
        startX = startY = null;
    }

    btn.addEventListener('touchstart', startPress, { passive: true });
    btn.addEventListener('touchmove', movePress, { passive: true });
    btn.addEventListener('touchend', endPress);
    btn.addEventListener('touchcancel', function () {
        clearTimeout(longPressTimer);
    });

    btn.addEventListener('mousedown', startPress);
    btn.addEventListener('mousemove', movePress);
    btn.addEventListener('mouseup', endPress);
    btn.addEventListener('mouseleave', function () {
        clearTimeout(longPressTimer);
    });

    btn.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        showReactionPicker(btn, postId, card);
    });
}

function showReactionPicker(anchorBtn, postId, card) {
    closeReactionPicker();

    const picker = document.createElement('div');
    picker.className = 'reaction-picker';
    picker.innerHTML = REACTIONS.map(function (r) {
        return `<button class="reaction-option" data-emoji="${r}">${r}</button>`;
    }).join('');

    document.body.appendChild(picker);

    const rect = anchorBtn.getBoundingClientRect();
    const pickerRect = picker.getBoundingClientRect();

    let left = rect.left + (rect.width / 2) - (pickerRect.width / 2);
    let top = rect.top - pickerRect.height - 10;

    if (left < 8) left = 8;
    if (left + pickerRect.width > window.innerWidth - 8) {
        left = window.innerWidth - pickerRect.width - 8;
    }
    if (top < 8) {
        top = rect.bottom + 10;
    }

    picker.style.left = left + 'px';
    picker.style.top = top + 'px';

    picker.querySelectorAll('.reaction-option').forEach(function (opt) {
        opt.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            const emoji = opt.getAttribute('data-emoji');
            sendReaction(postId, card, emoji);
            closeReactionPicker();
        });
    });

    setTimeout(function () {
        activeReactionPicker = picker;
        document.addEventListener('click', outsideClick);
        document.addEventListener('touchstart', outsideTouch);
    }, 10);
}

function outsideClick(e) {
    if (activeReactionPicker && !activeReactionPicker.contains(e.target)) {
        closeReactionPicker();
    }
}

function outsideTouch(e) {
    if (activeReactionPicker && !activeReactionPicker.contains(e.target)) {
        closeReactionPicker();
    }
}

function closeReactionPicker() {
    if (activeReactionPicker && activeReactionPicker.parentNode) {
        activeReactionPicker.parentNode.removeChild(activeReactionPicker);
    }
    activeReactionPicker = null;
    document.removeEventListener('click', outsideClick);
    document.removeEventListener('touchstart', outsideTouch);
}

async function sendReaction(postId, card, emoji) {
    try {
        const res = await Sukima.post('/api/posts/' + postId + '/like', { reaction: emoji });
        if (!res.ok) return;

        const btn = card.querySelector('[data-action="react"]');
        const icon = btn.querySelector('.reaction-icon');
        const label = btn.querySelector('.reaction-label');

        if (res.liked) {
            btn.classList.add('liked');
            icon.textContent = res.my_reaction;
            btn.dataset.reaction = res.my_reaction;
            label.textContent = 'Réagi';
        } else {
            btn.classList.remove('liked');
            icon.textContent = '👍';
            btn.dataset.reaction = '';
            label.textContent = 'Réagir';
        }

        let summary = card.querySelector('.post-reactions-summary');
        const reactions = res.reactions || {};
        const keys = Object.keys(reactions);
        const total = keys.reduce(function (sum, k) { return sum + reactions[k]; }, 0);

        if (total === 0) {
            if (summary) summary.remove();
        } else {
            const sorted = keys.sort(function (a, b) { return reactions[b] - reactions[a]; });
            const topEmojis = sorted.slice(0, 3).join('');
            const html = `
                <span class="reactions-emojis">${topEmojis}</span>
                <span class="reactions-count">${total}</span>
            `;
            if (summary) {
                summary.innerHTML = html;
            } else {
                summary = document.createElement('div');
                summary.className = 'post-reactions-summary';
                summary.innerHTML = html;
                card.querySelector('.post-actions').insertAdjacentElement('beforebegin', summary);
            }
        }
    } catch (e) {}
}

async function loadComments(postId, container) {
    container.innerHTML = '<div class="loader-small">Chargement...</div>';
    try {
        const data = await Sukima.get('/api/posts/' + postId + '/comments');
        if (!data.ok || data.comments.length === 0) {
            container.innerHTML = '<div class="loader-small">Aucun commentaire</div>';
            return;
        }
        container.innerHTML = data.comments.map(function (c) {
            const a = c.author || {};
            return `
                <div class="comment">
                    <img class="avatar avatar-sm" src="${Sukima.avatarUrl(a)}" alt="">
                    <div class="comment-body">
                        <div class="comment-author">
                            ${Sukima.escapeHtml(a.display_name || a.username)}
                            ${verifiedBadgeHtml(a.verified, 'sm')}
                        </div>
                        <div class="comment-text">${Sukima.escapeHtml(c.content)}</div>
                    </div>
                </div>
            `;
        }).join('');
    } catch (e) {
        container.innerHTML = '<div class="loader-small">Erreur</div>';
    }
}

function showMediaPreview(media) {
    const preview = document.getElementById('media-preview');
    const img = document.getElementById('media-preview-img');
    const video = document.getElementById('media-preview-video');

    if (!preview) return;

    preview.classList.remove('hidden');
    img.classList.add('hidden');
    video.classList.add('hidden');

    if (media.type === 'video') {
        video.src = media.url;
        video.classList.remove('hidden');
    } else {
        img.src = media.url;
        img.classList.remove('hidden');
    }
}

function hideMediaPreview() {
    const preview = document.getElementById('media-preview');
    const img = document.getElementById('media-preview-img');
    const video = document.getElementById('media-preview-video');

    if (preview) preview.classList.add('hidden');
    if (img) img.src = '';
    if (video) { video.src = ''; video.pause(); }
    pendingMedia = null;
}

function initUpload() {
    const mediaBtn = document.getElementById('media-btn');
    const mediaInput = document.getElementById('media-input');
    const removeBtn = document.getElementById('media-preview-remove');
    const progress = document.getElementById('upload-progress');

    if (mediaBtn && mediaInput) {
        mediaBtn.addEventListener('click', function () {
            mediaInput.click();
        });

        mediaInput.addEventListener('change', async function () {
            const file = mediaInput.files[0];
            if (!file) return;

            if (file.size > 20 * 1024 * 1024) {
                showToast('Fichier trop lourd (max 20 MB)', 'error');
                mediaInput.value = '';
                return;
            }

            if (progress) progress.classList.remove('hidden');

            try {
                const res = await Sukima.upload(file);
                if (res.ok) {
                    pendingMedia = { url: res.url, type: res.type };
                    showMediaPreview(pendingMedia);
                } else {
                    showToast(res.error || 'Erreur upload', 'error');
                }
            } catch (e) {
                showToast('Erreur réseau', 'error');
            } finally {
                if (progress) progress.classList.add('hidden');
                mediaInput.value = '';
            }
        });
    }

    if (removeBtn) {
        removeBtn.addEventListener('click', hideMediaPreview);
    }
}

function initComposer() {
    const textarea = document.getElementById('post-content');
    const count = document.getElementById('composer-count');
    const btn = document.getElementById('post-btn');

    if (!textarea || !btn) return;

    textarea.addEventListener('input', function () {
        count.textContent = textarea.value.length + ' / 5000';
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
    });

    btn.addEventListener('click', async function () {
        const content = textarea.value.trim();

        if (!content && !pendingMedia) {
            showToast('Écris quelque chose ou ajoute un média', 'warning');
            return;
        }

        btn.disabled = true;
        const btnText = btn.querySelector('.btn-text');
        if (btnText) btnText.textContent = 'Publication...';

        try {
            const body = { content: content };
            if (pendingMedia) {
                body.media_url = pendingMedia.url;
                body.media_type = pendingMedia.type;
            }

            const res = await Sukima.post('/api/posts', body);
            if (res.ok) {
                textarea.value = '';
                textarea.style.height = 'auto';
                count.textContent = '0 / 5000';
                hideMediaPreview();
                showToast('Publication créée ✨', 'success');

                const container = document.getElementById('feed-container');
                const emptyState = container.querySelector('.empty-state');
                if (emptyState) emptyState.remove();

                const firstCard = container.querySelector('.post-card');
                const html = postHtml(res.post);
                if (firstCard) {
                    firstCard.insertAdjacentHTML('beforebegin', html);
                } else {
                    container.innerHTML = html;
                }
                attachPostHandlers();
            } else {
                showToast(res.error || 'Erreur', 'error');
            }
        } catch (e) {
            showToast('Erreur réseau', 'error');
        }

        btn.disabled = false;
        if (btnText) btnText.textContent = 'Publier';
    });
}

async function initSidebar() {
    try {
        const data = await Sukima.get('/api/profile/me');
        if (!data.ok) return;
        currentUser = data.profile;

        const avatar = document.getElementById('sidebar-avatar');
        const name = document.getElementById('sidebar-name');
        const username = document.getElementById('sidebar-username');
        const posts = document.getElementById('sidebar-posts');
        const followers = document.getElementById('sidebar-followers');
        const following = document.getElementById('sidebar-following');

        if (avatar) avatar.src = Sukima.avatarUrl(currentUser);
        if (name) name.textContent = currentUser.display_name || currentUser.username;
        if (username) username.textContent = '@' + currentUser.username;
        if (posts) posts.textContent = currentUser.posts_count;
        if (followers) followers.textContent = currentUser.followers_count;
        if (following) following.textContent = currentUser.following_count;

        const composerAvatar = document.getElementById('composer-avatar');
        if (composerAvatar) composerAvatar.src = Sukima.avatarUrl(currentUser);

        const storyAvatar = document.getElementById('story-add-avatar');
        if (storyAvatar) storyAvatar.src = Sukima.avatarUrl(currentUser);
    } catch (e) {}
}

async function loadSuggestions() {
    const container = document.getElementById('suggestions-list');
    if (!container) return;

    try {
        const data = await Sukima.get('/api/search/users?q=a');
        if (!data.ok) return;
        const users = (data.users || []).filter(function (u) {
            return !currentUser || u.id !== currentUser.id;
        }).slice(0, 5);

        if (users.length === 0) {
            container.innerHTML = '<div class="loader-small">Aucune suggestion</div>';
            return;
        }

        container.innerHTML = users.map(function (u) {
            return `
                <a href="/profile/${Sukima.escapeHtml(u.username)}" class="suggestion">
                    <img class="avatar" src="${Sukima.avatarUrl(u)}" alt="">
                    <div class="suggestion-info">
                        <div class="suggestion-name">
                            ${Sukima.escapeHtml(u.display_name || u.username)}
                            ${verifiedBadgeHtml(u.verified, 'sm')}
                        </div>
                        <div class="suggestion-username">@${Sukima.escapeHtml(u.username)}</div>
                    </div>
                    <span class="suggestion-arrow">→</span>
                </a>
            `;
        }).join('');
    } catch (e) {
        container.innerHTML = '<div class="loader-small">Erreur</div>';
    }
}

document.addEventListener('DOMContentLoaded', async function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }
    await initSidebar();
    loadFeed();
    loadSuggestions();
    initComposer();
    initUpload();
});
