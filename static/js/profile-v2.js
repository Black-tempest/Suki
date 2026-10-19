let profileUser = null;
let isOwnProfile = false;
let currentTab = 'posts';
let activeReactionPicker = null;
let longPressTimer = null;
let friendStatus = null;

const REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'];

function getUsernameFromUrl() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'profile') return parts[1];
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
    return '<span class="' + cls + '"><svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#ffb700" d="M12 1 L14 9 L21.5 6.5 L16 12 L21.5 17.5 L14 15 L12 23 L10 15 L2.5 17.5 L8 12 L2.5 6.5 L10 9 Z"/></svg></span>';
}

function getFollowButtonLabel() {
    if (!friendStatus) return 'Ajouter en ami';
    if (friendStatus.is_friend) return 'Retirer des amis';
    if (friendStatus.pending_sent) return 'En attente...';
    if (friendStatus.pending_received) return 'Répondre';
    return 'Ajouter en ami';
}

async function loadFriendStatus() {
    if (!profileUser || profileUser.is_me) return;
    try {
        const data = await Sukima.get('/api/friends/status/' + profileUser.id);
        if (data.ok) friendStatus = data;
    } catch (e) {}
}

function renderProfile(profile) {
    document.title = (profile.display_name || profile.username) + ' — Sukima';
    document.getElementById('profile-avatar').src = Sukima.avatarUrl(profile);
    document.getElementById('profile-display-name').textContent = profile.display_name || profile.username;
    document.getElementById('profile-bio').textContent = profile.bio || '';
    document.getElementById('profile-location').textContent = profile.location || 'Non spécifié';
    document.getElementById('profile-stats-line').innerHTML = formatStatsLine(profile);

    if (profile.verified) document.getElementById('profile-verified').classList.remove('hidden');
    
    if (profile.cover) {
        const cover = document.getElementById('profile-cover');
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
            setTimeout(() => window.location.href = '/feed', 1500);
            return;
        }
        profileUser = data.profile;
        if (!profileUser.is_me) await loadFriendStatus();
        renderProfile(profileUser);
        loadProfileFeed();
    } catch (e) { showToast('Erreur réseau', 'error'); }
}
function reactionsSummaryHtml(post) {
    const reactions = post.reactions || {};
    const keys = Object.keys(reactions);
    if (keys.length === 0) return '';
    const total = keys.reduce((sum, k) => sum + reactions[k], 0);
    if (total === 0) return '';
    const sorted = keys.sort((a, b) => reactions[b] - reactions[a]);
    const topEmojis = sorted.slice(0, 3).join('');
    return `<div class="post-reactions-summary"><span class="reactions-emojis">${topEmojis}</span><span class="reactions-count">${total}</span></div>`;
}

function postHtml(post) {
    const author = post.author || {};
    const liked = post.liked ? 'liked' : '';
    const myReaction = post.my_reaction || '';
    const mainIcon = myReaction || '👍';
    let mediaHtml = '';
    if (post.media_url) {
        if (post.media_type === 'video') mediaHtml = `<video class="post-media" controls preload="metadata" src="${Sukima.escapeHtml(post.media_url)}"></video>`;
        else mediaHtml = `<img class="post-media" src="${Sukima.escapeHtml(post.media_url)}" alt="">`;
    } else if (post.image) {
        mediaHtml = `<img class="post-media" src="${Sukima.escapeHtml(post.image)}" alt="">`;
    }
    return `
        <div class="post-card" data-post-id="${post.id}">
            <div class="post-header">
                <img class="avatar" src="${Sukima.avatarUrl(author)}" alt="">
                <div class="post-author">
                    <a href="/profile/${Sukima.escapeHtml(author.username)}" class="post-author-name">
                        ${Sukima.escapeHtml(author.display_name || author.username)} ${verifiedBadgeHtml(author.verified, 'sm')}
                    </a>
                    <span class="post-author-username">@${Sukima.escapeHtml(author.username)} · ${Sukima.timeAgo(post.created_at)}</span>
                </div>
            </div>
            ${post.content ? `<div class="post-content">${Sukima.escapeHtml(post.content)}</div>` : ''}
            ${mediaHtml}
            ${reactionsSummaryHtml(post)}
            <div class="post-actions">
                <button class="post-action reaction-btn ${liked}" data-action="react" data-reaction="${myReaction}">
                    <span class="reaction-icon">${mainIcon}</span>
                    <span class="reaction-label">${myReaction ? 'Réagi' : 'Réagir'}</span>
                </button>
                <button class="post-action" data-action="comment"><span>💬</span><span>Commenter</span></button>
                ${isOwnProfile ? `<button class="post-action post-action-delete" data-action="delete"><span>🗑️</span></button>` : ''}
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
        container.innerHTML = `<div class="about-card"><h3>Informations</h3><div class="about-row"><span class="about-label">Nom d'utilisateur</span><span class="about-value">@${Sukima.escapeHtml(profileUser.username)}</span></div><div class="about-row"><span class="about-label">Bio</span><span class="about-value">${Sukima.escapeHtml(profileUser.bio || 'Aucune bio')}</span></div></div>`;
        return;
    }
    container.innerHTML = '<div class="loader">Chargement...</div>';
    let url = '/api/posts?author=' + profileUser.id + '&limit=30';
    if (currentTab === 'photos') url += '&media_type=image';
    else if (currentTab === 'videos') url += '&media_type=video';
    try {
        const data = await Sukima.get(url);
        if (!data.ok) { container.innerHTML = 'Erreur'; return; }
        if (data.posts.length === 0) { container.innerHTML = `<div class="empty-state"><div class="empty-title">Aucune publication</div></div>`; return; }
        container.innerHTML = data.posts.map(postHtml).join('');
        attachPostHandlers();
    } catch (e) { container.innerHTML = 'Erreur réseau'; }
}

function initReactionButton(btn, postId, card) {
    let longPressTriggered = false;
    let startX, startY, moved = false;
    function startPress(e) {
        longPressTriggered = false; moved = false;
        const point = e.touches ? e.touches[0] : e;
        startX = point.clientX; startY = point.clientY;
        clearTimeout(longPressTimer);
        longPressTimer = setTimeout(() => {
            if (!moved) { longPressTriggered = true; showReactionPicker(btn, postId, card); }
        }, 450);
    }
    function movePress(e) {
        if (!startX) return;
        const point = e.touches ? e.touches[0] : e;
        if (Math.abs(point.clientX - startX) > 10 || Math.abs(point.clientY - startY) > 10) { moved = true; clearTimeout(longPressTimer); }
    }
    function endPress(e) {
        clearTimeout(longPressTimer);
        if (!longPressTriggered && !moved) { e.preventDefault(); sendReaction(postId, card, btn.dataset.reaction || '❤️'); }
        startX = startY = null;
    }
    btn.addEventListener('touchstart', startPress, { passive: true });
    btn.addEventListener('touchmove', movePress, { passive: true });
    btn.addEventListener('touchend', endPress);
    btn.addEventListener('mousedown', startPress);
    btn.addEventListener('mouseup', endPress);
    btn.addEventListener('contextmenu', (e) => { e.preventDefault(); showReactionPicker(btn, postId, card); });
}

function showReactionPicker(anchorBtn, postId, card) {
    closeReactionPicker();
    const picker = document.createElement('div');
    picker.className = 'reaction-picker';
    picker.innerHTML = REACTIONS.map(r => `<button class="reaction-option" data-emoji="${r}">${r}</button>`).join('');
    document.body.appendChild(picker);
    const rect = anchorBtn.getBoundingClientRect();
    picker.style.left = Math.max(8, rect.left - 40) + 'px';
    picker.style.top = (rect.top - 50) + 'px';
    picker.querySelectorAll('.reaction-option').forEach(opt => {
        opt.onclick = (e) => {
            e.preventDefault(); e.stopPropagation();
            sendReaction(postId, card, opt.getAttribute('data-emoji'));
            closeReactionPicker();
        };
    });
    activeReactionPicker = picker;
}

function closeReactionPicker() {
    if (activeReactionPicker) activeReactionPicker.remove();
    activeReactionPicker = null;
}

async function sendReaction(postId, card, emoji) {
    const res = await Sukima.post('/api/posts/' + postId + '/like', { reaction: emoji });
    if (!res.ok) return;
    const btn = card.querySelector('[data-action="react"]');
    if (res.liked) {
        btn.classList.add('liked');
        btn.querySelector('.reaction-icon').textContent = res.my_reaction;
        btn.dataset.reaction = res.my_reaction;
        btn.querySelector('.reaction-label').textContent = 'Réagi';
    } else {
        btn.classList.remove('liked');
        btn.querySelector('.reaction-icon').textContent = '👍';
        btn.dataset.reaction = '';
        btn.querySelector('.reaction-label').textContent = 'Réagir';
    }
}

function attachPostHandlers() {
    document.querySelectorAll('#profile-posts .post-card').forEach(card => {
        const postId = card.getAttribute('data-post-id');
        const reactBtn = card.querySelector('[data-action="react"]');
        if (reactBtn) initReactionButton(reactBtn, postId, card);
        const commBtn = card.querySelector('[data-action="comment"]');
        const commBox = card.querySelector('[data-comments]');
        if (commBtn && commBox) {
            commBtn.addEventListener('click', () => {
                commBox.classList.toggle('hidden');
                if (!commBox.classList.contains('hidden')) loadComments(postId, commBox.querySelector('.comments-list'));
            });
        }
        const delBtn = card.querySelector('[data-action="delete"]');
        if (delBtn) delBtn.addEventListener('click', async () => {
            if (!confirm('Supprimer ?')) return;
            const res = await Sukima.del('/api/posts/' + postId);
            if (res.ok) { card.remove(); showToast('Supprimé', 'success'); }
        });
        const form = card.querySelector('[data-comment-form]');
        if (form) form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = form.querySelector('input');
            if (!input.value.trim()) return;
            const res = await Sukima.post('/api/posts/' + postId + '/comments', { content: input.value });
            if (res.ok) { input.value = ''; loadComments(postId, commBox.querySelector('.comments-list')); }
        });
    });
}

async function loadComments(postId, container) {
    container.innerHTML = '<div class="loader-small">Chargement...</div>';
    const data = await Sukima.get('/api/posts/' + postId + '/comments');
    if (!data.ok || data.comments.length === 0) { container.innerHTML = '<div class="loader-small">Aucun commentaire</div>'; return; }
    container.innerHTML = data.comments.map(c => `<div class="comment"><img class="avatar avatar-sm" src="${Sukima.avatarUrl(c.author)}"><div class="comment-body"><div class="comment-author">${Sukima.escapeHtml(c.author.display_name || c.author.username)}</div><div class="comment-text">${Sukima.escapeHtml(c.content)}</div></div></div>`).join('');
}

function initTabs() {
    document.querySelectorAll('.suk-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.suk-tab').forEach(b => b.classList.remove('active'));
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

        if (friendStatus && friendStatus.is_friend) {
            if (!confirm('Retirer de tes amis ?')) return;
            const res = await Sukima.del('/api/friends/' + profileUser.id);
            if (res.ok) { showToast('Ami(e) retiré(e)', 'success'); loadProfile(); }
            return;
        }

        if (friendStatus && friendStatus.pending_sent) {
            showToast('Déjà en attente', 'info');
            return;
        }

        if (friendStatus && friendStatus.pending_received) {
            if (!confirm('Accepter la demande ?')) return;
            const res = await Sukima.post('/api/friends/request/' + friendStatus.request_id + '/accept');
            if (res.ok) { showToast('Ami(e) ajouté(e)', 'success'); loadProfile(); }
            return;
        }

        btn.disabled = true;
        const res = await Sukima.post('/api/friends/request/' + profileUser.id);
        if (res.ok) {
            showToast('Demande envoyée', 'success');
            friendStatus = { is_friend: false, pending_sent: true, pending_received: false, request_id: null };
            if (span) span.textContent = 'En attente...';
            btn.classList.remove('suk-btn-primary');
            btn.classList.add('suk-btn-ghost');
        } else {
            showToast(res.error || 'Erreur', 'error');
        }
        btn.disabled = false;
    });
}

function initMessageButton() {
    const btn = document.getElementById('message-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
        if (profileUser) window.location.href = '/chat?user=' + profileUser.id;
    });
}

function initCoverUpload() {
    const btn = document.getElementById('cover-edit-btn');
    const input = document.getElementById('cover-input');
    if (!btn || !input) return;

    let isUploading = false;

    btn.onclick = () => { if (!isUploading) input.click(); };
    input.onchange = async () => {
        if (!input.files[0] || isUploading) return;
        isUploading = true;
        showToast('Upload de la couverture...', 'info');
        
        try {
            const res = await Sukima.upload(input.files[0]);
            if (!res.ok) { showToast(res.error || 'Erreur upload', 'error'); return; }
            
            const updateRes = await Sukima.post('/api/auth/update', { cover: res.url });
            if (updateRes.ok) {
                profileUser.cover = res.url;
                const cover = document.getElementById('profile-cover');
                // Le ?t= permet de forcer le rechargement de l'image (anti-cache)
                cover.style.backgroundImage = 'url(' + res.url + '?t=' + Date.now() + ')';
                cover.style.backgroundSize = 'cover';
                cover.style.backgroundPosition = 'center';
                showToast('Couverture mise à jour', 'success');
            }
        } catch (e) {
            showToast('Erreur réseau', 'error');
        } finally {
            isUploading = false;
            input.value = '';
        }
    };
}

function initAvatarUpload() {
    const btn = document.getElementById('avatar-edit-btn');
    const input = document.getElementById('avatar-input');
    if (!btn || !input) return;

    let isUploading = false;

    btn.onclick = () => { if (!isUploading) input.click(); };
    input.onchange = async () => {
        if (!input.files[0] || isUploading) return;
        isUploading = true;
        showToast('Upload de l\'avatar...', 'info');
        
        try {
            const res = await Sukima.upload(input.files[0]);
            if (!res.ok) { showToast(res.error || 'Erreur upload', 'error'); return; }
            
            const updateRes = await Sukima.post('/api/auth/update', { avatar: res.url });
            if (updateRes.ok) {
                profileUser.avatar = res.url;
                // Anti-cache ici aussi
                document.getElementById('profile-avatar').src = res.url + '?t=' + Date.now();
                
                Sukima.user.avatar = res.url;
                Sukima.saveAuth(Sukima.token, Sukima.user);
                Sukima.updateNavAvatar();
                showToast('Avatar mis à jour', 'success');
            }
        } catch (e) {
            showToast('Erreur réseau', 'error');
        } finally {
            isUploading = false;
            input.value = '';
        }
    };
        }

function initStoryButton() {
    const btn = document.getElementById('story-add-profile-btn');
    if (!btn) return;
    btn.onclick = () => {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = 'image/*';
        input.onchange = async () => {
            if (!input.files[0]) return;
            showToast('Upload...', 'info');
            const res = await Sukima.upload(input.files[0]);
            if (res.ok) {
                await Sukima.post('/api/stories', { media_url: res.url, media_type: res.type });
                showToast('Story publiée', 'success');
            }
        };
        input.click();
    };
}

function initEditModal() {
    const openBtn = document.getElementById('edit-profile-btn');
    const modal = document.getElementById('edit-profile-modal');
    const form = document.getElementById('edit-profile-form');
    if (!openBtn || !modal) return;
    openBtn.onclick = () => {
        document.getElementById('edit-display-name').value = profileUser.display_name || '';
        document.getElementById('edit-bio').value = profileUser.bio || '';
        document.getElementById('edit-location').value = profileUser.location || '';
        modal.classList.remove('hidden');
    };
    document.getElementById('close-edit-modal').onclick = () => modal.classList.add('hidden');
    document.getElementById('cancel-edit').onclick = () => modal.classList.add('hidden');
    form.onsubmit = async (e) => {
        e.preventDefault();
        const body = {
            display_name: document.getElementById('edit-display-name').value,
            bio: document.getElementById('edit-bio').value,
            location: document.getElementById('edit-location').value
        };
        const pwd = document.getElementById('edit-password').value;
        if (pwd) body.password = pwd;
        const res = await Sukima.post('/api/auth/update', body);
        if (res.ok) {
            showToast('Profil mis à jour', 'success');
            Object.assign(profileUser, res.user);
            renderProfile(profileUser);
            Sukima.saveAuth(Sukima.token, res.user);
            modal.classList.add('hidden');
        } else {
            document.getElementById('edit-profile-error').textContent = res.error || 'Erreur';
        }
    };
}

function initFollowersModal() {
    const modal = document.getElementById('followers-modal');
    const list = document.getElementById('followers-list');
    if (!modal) return;
    document.getElementById('close-followers-modal').onclick = () => modal.classList.add('hidden');
    document.getElementById('profile-stats-line').onclick = async (e) => {
        if (e.target.tagName !== 'STRONG') return;
        modal.classList.remove('hidden');
        list.innerHTML = 'Chargement...';
        const data = await Sukima.get('/api/friends');
        if (data.ok && data.friends) {
            if (!data.friends.length) { list.innerHTML = 'Aucun ami'; return; }
            list.innerHTML = data.friends.map(u => `<a href="/profile/${u.username}" class="suggestion"><img class="avatar" src="${Sukima.avatarUrl(u)}"><div class="suggestion-info"><div class="suggestion-name">${u.display_name || u.username}</div></div></a>`).join('');
        }
    };
}

document.addEventListener('DOMContentLoaded', () => {
    if (!Sukima.isLoggedIn()) return window.location.href = '/login';
    loadProfile();
    initFollowButton();
    initMessageButton();
    initTabs();
    initCoverUpload();
    initAvatarUpload();
    initStoryButton();
    initEditModal();
    initFollowersModal();
});
