let profileUser = null;
let isOwnProfile = false;
let currentTab = 'posts';
let activeReactionPicker = null;
let longPressTimer = null;
let friendStatus = null;

const REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'];

function getUsernameFromUrl() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'profile') {
        return parts[1];
    }
    return null;
}

function formatStatsLine(profile) {
    const friendsCount = profile.friends_count || profile.followers_count || 0;
    const postsCount = profile.posts_count || 0;

    let line = '<strong>' + friendsCount + '</strong> ' + (friendsCount === 1 ? 'ami(e)' : 'ami(e)s');
    line += ' · ';
    line += '<strong>' + postsCount + '</strong> ' + (postsCount === 1 ? 'publication' : 'publications');

    return line;
}

function verifiedBadgeHtml(verified, size) {
    if (!verified) return '';
    const cls = 'suk-verified-inline' + (size ? ' ' + size : '');
    return '<span class="' + cls + '">' +
        '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path fill="#ffb700" d="M12 1 L14 9 L21.5 6.5 L16 12 L21.5 17.5 L14 15 L12 23 L10 15 L2.5 17.5 L8 12 L2.5 6.5 L10 9 Z"/>' +
        '</svg></span>';
}

function getFollowButtonLabel() {
    if (!friendStatus) return 'Ajouter en ami';
    if (friendStatus.is_friend) return 'Retirer des amis';
    if (friendStatus.pending_sent) return 'En attente...';
    if (friendStatus.pending_received) return 'Répondre';
    return 'Ajouter en ami';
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

async function loadFriendStatus() {
    if (!profileUser || profileUser.is_me) return;
    try {
        const data = await Sukima.get('/api/friends/status/' + profileUser.id);
        if (data.ok) {
            friendStatus = data;
        }
    } catch (e) {}
}

function renderProfile(profile) {
    document.title = (profile.display_name || profile.username) + ' — Sukima';

    const avatar = document.getElementById('profile-avatar');
    const cover = document.getElementById('profile-cover');
    const name = document.getElementById('profile-display-name');
    const bio = document.getElementById('profile-bio');
    const location = document.getElementById('profile-location');
    const statsLine = document.getElementById('profile-stats-line');
    const verifiedBadge = document.getElementById('profile-verified');

    if (avatar) avatar.src = Sukima.avatarUrl(profile);
    if (name) name.textContent = profile.display_name || profile.username;
    if (bio) bio.textContent = profile.bio || '';
    if (location) location.textContent = profile.location || 'Non spécifié';
    if (statsLine) statsLine.innerHTML = formatStatsLine(profile);

    if (verifiedBadge) {
        if (profile.verified) {
            verifiedBadge.innerHTML =
                '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
                '<path fill="#ffb700" d="M12 1 L14 9 L21.5 6.5 L16 12 L21.5 17.5 L14 15 L12 23 L10 15 L2.5 17.5 L8 12 L2.5 6.5 L10 9 Z"/>' +
                '</svg>';
            verifiedBadge.classList.remove('hidden');
        } else {
            verifiedBadge.classList.add('hidden');
        }
    }

    if (cover && profile.cover) {
        cover.style.backgroundImage = 'url(' + profile.cover + ')';
        cover.style.backgroundSize = 'cover';
        cover.style.backgroundPosition = 'center';
    }

    const coverEditBtn = document.getElementById('cover-edit-btn');
    const avatarEditBtn = document.getElementById('avatar-edit-btn');
    const storyBtn = document.getElementById('story-add-profile-btn');
    const editBtn = document.getElementById('edit-profile-btn');
    const followBtn = document.getElementById('follow-btn');
    const messageBtn = document.getElementById('message-btn');

    if (profile.is_me) {
        isOwnProfile = true;
        if (coverEditBtn) coverEditBtn.classList.remove('hidden');
        if (avatarEditBtn) avatarEditBtn.classList.remove('hidden');
        if (storyBtn) storyBtn.classList.remove('hidden');
        if (editBtn) editBtn.classList.remove('hidden');
        if (followBtn) followBtn.classList.add('hidden');
        if (messageBtn) messageBtn.classList.add('hidden');
    } else {
        isOwnProfile = false;
        if (coverEditBtn) coverEditBtn.classList.add('hidden');
        if (avatarEditBtn) avatarEditBtn.classList.add('hidden');
        if (storyBtn) storyBtn.classList.add('hidden');
        if (editBtn) editBtn.classList.add('hidden');
        if (messageBtn) messageBtn.classList.remove('hidden');
        if (followBtn) {
            followBtn.classList.remove('hidden');
            const span = followBtn.querySelector('span');
            if (span) span.textContent = getFollowButtonLabel();

            if (friendStatus && friendStatus.is_friend) {
                followBtn.classList.remove('suk-btn-primary');
                followBtn.classList.add('suk-btn-ghost');
            } else {
                followBtn.classList.remove('suk-btn-ghost');
                followBtn.classList.add('suk-btn-primary');
            }
        }
    }
}

async function loadProfile() {
    const username = getUsernameFromUrl();
    const url = username ? '/api/profile/' + encodeURIComponent(username) : '/api/profile/me';

    try {
        const data = await Sukima.get(url);
        if (!data.ok) {
            showToast('Profil introuvable', 'error');
            setTimeout(function () { window.location.href = '/feed'; }, 1500);
            return;
        }
        profileUser = data.profile;
        if (!profileUser.is_me) {
            await loadFriendStatus();
        }
        renderProfile(profileUser);
        loadProfileFeed();
    } catch (e) {
        showToast('Erreur réseau', 'error');
    }
}

function postHtml(post) {
    const author = post.author || {};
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

    return `
        <div class="post-card" data-post-id="${post.id}">
            <div class="post-header">
                <img class="avatar" src="${Sukima.avatarUrl(author)}" alt="">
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
                ${isOwnProfile ? `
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

async function loadProfileFeed() {
    const container = document.getElementById('profile-posts');
    if (!container) return;

    if (currentTab === 'about') {
        renderAboutTab(container);
        return;
    }

    container.innerHTML = '<div class="loader">Chargement...</div>';

    let url = '/api/posts?author=' + profileUser.id + '&limit=30';

    if (currentTab === 'photos') {
        url += '&media_type=image';
    } else if (currentTab === 'videos') {
        url += '&media_type=video';
    }

    try {
        const data = await Sukima.get(url);
        if (!data.ok) {
            container.innerHTML = '<div class="empty-state">Erreur</div>';
            return;
        }
        if (data.posts.length === 0) {
            const labels = {
                posts: { icon: '📝', title: 'Aucune publication', sub: isOwnProfile ? 'Publie ton premier post !' : 'Cet utilisateur n\'a rien publié' },
                photos: { icon: '🖼️', title: 'Aucune photo', sub: isOwnProfile ? 'Publie ta première photo !' : 'Cet utilisateur n\'a aucune photo' },
                videos: { icon: '🎬', title: 'Aucune vidéo', sub: isOwnProfile ? 'Publie ta première vidéo !' : 'Cet utilisateur n\'a aucune vidéo' }
            };
            const l = labels[currentTab] || labels.posts;

            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">${l.icon}</div>
                    <div class="empty-title">${l.title}</div>
                    <div class="empty-sub">${l.sub}</div>
                </div>
            `;
            return;
        }

        if (currentTab === 'photos' || currentTab === 'videos') {
            container.innerHTML = `<div class="profile-media-grid">${data.posts.map(postHtml).join('')}</div>`;
        } else {
            container.innerHTML = data.posts.map(postHtml).join('');
        }

        attachPostHandlers();
    } catch (e) {
        container.innerHTML = '<div class="empty-state">Erreur réseau</div>';
    }
}

function renderAboutTab(container) {
    if (!profileUser) return;

    const joined = profileUser.created_at
        ? new Date(profileUser.created_at).toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' })
        : 'Non spécifié';

    container.innerHTML = `
        <div class="about-card">
            <h3>Informations</h3>
            <div class="about-row"><span class="about-label">Nom d'utilisateur</span><span class="about-value">@${Sukima.escapeHtml(profileUser.username)}</span></div>
            <div class="about-row"><span class="about-label">Nom affiché</span><span class="about-value">${Sukima.escapeHtml(profileUser.display_name || profileUser.username)}</span></div>
            <div class="about-row"><span class="about-label">Bio</span><span class="about-value">${Sukima.escapeHtml(profileUser.bio || 'Aucune bio')}</span></div>
            <div class="about-row"><span class="about-label">Localisation</span><span class="about-value">${Sukima.escapeHtml(profileUser.location || 'Non spécifié')}</span></div>
            <div class="about-row"><span class="about-label">Membre depuis</span><span class="about-value">${joined}</span></div>
            <div class="about-row"><span class="about-label">Publications</span><span class="about-value">${profileUser.posts_count || 0}</span></div>
            <div class="about-row"><span class="about-label">Amis</span><span class="about-value">${profileUser.friends_count || 0}</span></div>
            <div class="about-row"><span class="about-label">Abonnements</span><span class="about-value">${profileUser.following_count || 0}</span></div>
        </div>
    `;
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
    btn.addEventListener('touchcancel', function () { clearTimeout(longPressTimer); });

    btn.addEventListener('mousedown', startPress);
    btn.addEventListener('mousemove', movePress);
    btn.addEventListener('mouseup', endPress);
    btn.addEventListener('mouseleave', function () { clearTimeout(longPressTimer); });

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
    if (top < 8) top = rect.bottom + 10;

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

        

function attachPostHandlers() {
    document.querySelectorAll('#profile-posts .post-card').forEach(function (card) {
        const postId = card.getAttribute('data-post-id');

        const reactBtn = card.querySelector('[data-action="react"]');
        if (reactBtn) initReactionButton(reactBtn, postId, card);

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

function initTabs() {
    document.querySelectorAll('.suk-tab').forEach(function (btn) {
        btn.addEventListener('click', function () {
            document.querySelectorAll('.suk-tab').forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            currentTab = btn.getAttribute('data-tab');
            loadProfileFeed();
        });
    });
}

function initFollowButton() {
    const btn = document.getElementById('follow-btn');
    if (!btn) return;

    btn.addEventListener('click', async function () {
        if (!profileUser) return;

        const span = btn.querySelector('span');

        // Cas 1 : Déjà ami → proposer de retirer
        if (friendStatus && friendStatus.is_friend) {
            if (!confirm('Retirer ' + (profileUser.display_name || profileUser.username) + ' de tes amis ?')) return;
            try {
                const res = await Sukima.del('/api/friends/' + profileUser.id);
                if (res.ok) {
                    friendStatus.is_friend = false;
                    if (span) span.textContent = 'Ajouter en ami';
                    btn.classList.remove('suk-btn-ghost');
                    btn.classList.add('suk-btn-primary');
                    showToast('Ami(e) retiré(e)', 'success');
                }
            } catch (e) {}
            return;
        }

        // Cas 2 : Demande déjà envoyée → info
        if (friendStatus && friendStatus.pending_sent) {
            showToast('Demande déjà envoyée, en attente de confirmation', 'info');
            return;
        }

        // Cas 3 : Demande reçue → proposer d'accepter
        if (friendStatus && friendStatus.pending_received) {
            if (!confirm('Accepter la demande d\'ami de ' + (profileUser.display_name || profileUser.username) + ' ?')) return;
            try {
                const res = await Sukima.post('/api/friends/request/' + friendStatus.request_id + '/accept');
                if (res.ok) {
                    friendStatus.is_friend = true;
                    friendStatus.pending_received = false;
                    if (span) span.textContent = 'Retirer des amis';
                    btn.classList.remove('suk-btn-primary');
                    btn.classList.add('suk-btn-ghost');
                    showToast('Vous êtes maintenant ami(e)s', 'success');
                    loadProfile();
                }
            } catch (e) {}
            return;
        }

        // Cas 4 : Rien → envoyer une demande
        btn.disabled = true;
        try {
            const res = await Sukima.post('/api/friends/request/' + profileUser.id);
            if (res.ok) {
                friendStatus = { is_friend: false, pending_sent: true, pending_received: false, request_id: null };
                if (span) span.textContent = 'En attente...';
                btn.classList.remove('suk-btn-primary');
                btn.classList.add('suk-btn-ghost');
                showToast('Demande d\'ami envoyée', 'success');
            } else {
                showToast(res.error || 'Erreur', 'error');
            }
        } catch (e) {
            showToast('Erreur réseau', 'error');
        }
        btn.disabled = false;
    });
}

function initMessageButton() {
    const btn = document.getElementById('message-btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
        if (!profileUser) return;
        window.location.href = '/chat?user=' + profileUser.id;
    });
}

function initStoryButton() {
    const btn = document.getElementById('story-add-profile-btn');
    if (!btn) return;

    btn.addEventListener('click', function () {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*,video/*';

        input.onchange = async function () {
            const file = input.files[0];
            if (!file) return;

            if (file.size > 20 * 1024 * 1024) {
                showToast('Fichier trop lourd (max 20 MB)', 'error');
                return;
            }

            showToast('Upload en cours...', 'info');

            try {
                const res = await Sukima.upload(file);
                if (!res.ok) {
                    showToast(res.error || 'Erreur upload', 'error');
                    return;
                }

                const createRes = await Sukima.post('/api/stories', {
                    media_url: res.url,
                    media_type: res.type,
                    caption: ''
                });

                if (createRes.ok) {
                    showToast('Story publiée', 'success');
                } else {
                    showToast(createRes.error || 'Erreur', 'error');
                }
            } catch (e) {
                showToast('Erreur réseau', 'error');
            }
        };

        input.click();
    });
}

function initCoverUpload() {
    const btn = document.getElementById('cover-edit-btn');
    const input = document.getElementById('cover-input');
    if (!btn || !input) return;

    btn.addEventListener('click', function () { input.click(); });

    input.addEventListener('change', async function () {
        const file = input.files[0];
        if (!file) return;

        if (file.size > 20 * 1024 * 1024) {
            showToast('Fichier trop lourd (max 20 MB)', 'error');
            input.value = '';
            return;
        }

        showToast('Upload de la couverture...', 'info');

        try {
            const res = await Sukima.upload(file);
            if (!res.ok) {
                showToast(res.error || 'Erreur upload', 'error');
                return;
            }

            const updateRes = await Sukima.post('/api/auth/update', { cover: res.url });
            if (updateRes.ok) {
                profileUser.cover = res.url;
                const cover = document.getElementById('profile-cover');
                if (cover) {
                    cover.style.backgroundImage = 'url(' + res.url + ')';
                    cover.style.backgroundSize = 'cover';
                    cover.style.backgroundPosition = 'center';
                }
                showToast('Couverture mise à jour', 'success');
            }
        } catch (e) {
            showToast('Erreur réseau', 'error');
        }

        input.value = '';
    });
}

function initAvatarUpload() {
    const btn = document.getElementById('avatar-edit-btn');
    const input = document.getElementById('avatar-input');
    if (!btn || !input) return;

    btn.addEventListener('click', function () { input.click(); });

    input.addEventListener('change', async function () {
        const file = input.files[0];
        if (!file) return;

        if (file.size > 20 * 1024 * 1024) {
            showToast('Fichier trop lourd (max 20 MB)', 'error');
            input.value = '';
            return;
        }

        showToast('Upload de l\'avatar...', 'info');

        try {
            const res = await Sukima.upload(file);
            if (!res.ok) {
                showToast(res.error || 'Erreur upload', 'error');
                return;
            }

            const updateRes = await Sukima.post('/api/auth/update', { avatar: res.url });
            if (updateRes.ok) {
                profileUser.avatar = res.url;
                const avatar = document.getElementById('profile-avatar');
                if (avatar) avatar.src = res.url;
                Sukima.user.avatar = res.url;
                Sukima.saveAuth(Sukima.token, Sukima.user);
                Sukima.updateNavAvatar();
                showToast('Avatar mis à jour', 'success');
            }
        } catch (e) {
            showToast('Erreur réseau', 'error');
        }

        input.value = '';
    });
}

function initEditModal() {
    const openBtn = document.getElementById('edit-profile-btn');
    const modal = document.getElementById('edit-profile-modal');
    const closeBtn = document.getElementById('close-edit-modal');
    const cancelBtn = document.getElementById('cancel-edit');
    const form = document.getElementById('edit-profile-form');

    if (!openBtn || !modal) return;

    openBtn.addEventListener('click', function () {
        document.getElementById('edit-display-name').value = profileUser.display_name || '';
        document.getElementById('edit-bio').value = profileUser.bio || '';
        document.getElementById('edit-location').value = profileUser.location || '';
        document.getElementById('edit-password').value = '';
        modal.classList.remove('hidden');
    });

    function close() { modal.classList.add('hidden'); }

    if (closeBtn) closeBtn.addEventListener('click', close);
    if (cancelBtn) cancelBtn.addEventListener('click', close);

    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });

    if (form) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            const err = document.getElementById('edit-profile-error');
            const submitBtn = document.getElementById('submit-edit');
            const btnText = submitBtn.querySelector('.btn-text');

            err.classList.add('hidden');

            const body = {
                display_name: document.getElementById('edit-display-name').value.trim(),
                bio: document.getElementById('edit-bio').value.trim(),
                location: document.getElementById('edit-location').value.trim()
            };

            const password = document.getElementById('edit-password').value;
            if (password) body.password = password;

            submitBtn.disabled = true;
            if (btnText) btnText.textContent = 'Enregistrement...';

            try {
                const res = await Sukima.post('/api/auth/update', body);
                if (res.ok) {
                    showToast('Profil mis à jour', 'success');
                    profileUser = Object.assign(profileUser, res.user);
                    renderProfile(profileUser);
                    Sukima.saveAuth(Sukima.token, res.user);
                    Sukima.updateNavAvatar();
                    close();
                } else {
                    err.textContent = res.error || 'Erreur';
                    err.classList.remove('hidden');
                }
            } catch (e) {
                err.textContent = 'Erreur réseau';
                err.classList.remove('hidden');
            }

            submitBtn.disabled = false;
            if (btnText) btnText.textContent = 'Enregistrer';
        });
    }
}

function initFollowersModal() {
    const modal = document.getElementById('followers-modal');
    const closeBtn = document.getElementById('close-followers-modal');
    const title = document.getElementById('followers-modal-title');
    const list = document.getElementById('followers-list');

    if (!modal) return;

    function close() { modal.classList.add('hidden'); }

    if (closeBtn) closeBtn.addEventListener('click', close);

    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });

    async function showList(type) {
        if (!profileUser) return;
        modal.classList.remove('hidden');
        title.textContent = type === 'followers' ? 'Amis' : 'Abonnements';
        list.innerHTML = '<div class="loader-small">Chargement...</div>';

        try {
            let data;
            if (type === 'followers') {
                data = await Sukima.get('/api/friends');
                if (data.ok && data.friends) {
                    data.users = data.friends;
                }
            } else {
                data = await Sukima.get('/api/profile/' + profileUser.id + '/following');
            }

            if (!data.ok || !data.users || data.users.length === 0) {
                list.innerHTML = '<div class="empty-mini"><div class="empty-mini-icon">👤</div><div>Aucun utilisateur</div></div>';
                return;
            }
            list.innerHTML = data.users.map(function (u) {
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
            list.innerHTML = '<div class="loader-small">Erreur</div>';
        }
    }

    const statsLine = document.getElementById('profile-stats-line');
    if (statsLine) {
        statsLine.addEventListener('click', function (e) {
            if (e.target.tagName === 'STRONG') showList('followers');
        });
    }
}

document.addEventListener('DOMContentLoaded', async function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }
    await loadProfile();
    initTabs();
    initFollowButton();
    initMessageButton();
    initStoryButton();
    initCoverUpload();
    initAvatarUpload();
    initEditModal();
    initFollowersModal();
});
