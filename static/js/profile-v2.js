let profileUser = null;
let friendStatus = null;

function verifiedBadgeHtml(verified, size) {
    if (!verified) return '';
    const cls = 'suk-verified-inline' + (size ? ' ' + size : '');
    return '<span class="' + cls + '"><svg viewBox="0 0 24 24"><path fill="#ffb700" d="M12 1 L14 9 L21.5 6.5 L16 12 L21.5 17.5 L14 15 L12 23 L10 15 L2.5 17.5 L8 12 L2.5 6.5 L10 9 Z"/></svg></span>';
}

async function loadProfile() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    let url = '/api/profile/me';
    if (parts.length >= 2 && parts[0] === 'profile') {
        url = '/api/profile/' + encodeURIComponent(parts[1]);
    }

    try {
        const data = await Sukima.get(url);
        if (!data.ok) {
            showToast('Profil introuvable', 'error');
            setTimeout(function () { window.location.href = '/feed'; }, 1500);
            return;
        }
        
        profileUser = data.profile;
        
        // Afficher les infos de base
        document.getElementById('profile-avatar').src = Sukima.avatarUrl(profileUser);
        document.getElementById('profile-display-name').textContent = profileUser.display_name || profileUser.username;
        document.getElementById('profile-bio').textContent = profileUser.bio || '';
        document.getElementById('profile-location').textContent = profileUser.location || 'Non spécifié';
        
        const stats = `<strong>${profileUser.friends_count || 0}</strong> amis · <strong>${profileUser.posts_count || 0}</strong> publications`;
        document.getElementById('profile-stats-line').innerHTML = stats;

        if (profileUser.verified) {
            document.getElementById('profile-verified').classList.remove('hidden');
        }

        if (profileUser.cover) {
            const cover = document.getElementById('profile-cover');
            cover.style.backgroundImage = 'url(' + profileUser.cover + ')';
            cover.style.backgroundSize = 'cover';
            cover.style.backgroundPosition = 'center';
        }

        // Gérer le bouton (Ami ou non)
        const followBtn = document.getElementById('follow-btn');
        const editBtn = document.getElementById('edit-profile-btn');
        
        if (profileUser.is_me) {
            if (editBtn) editBtn.classList.remove('hidden');
            if (followBtn) followBtn.classList.add('hidden');
                        } else {
            if (editBtn) editBtn.classList.add('hidden');
            if (followBtn) {
                followBtn.classList.remove('hidden');
                await loadFriendStatus();
            }
        }
        
        loadProfileFeed(); // <-- AJOUTE CETTE LIGNE ICI
        
    } catch (e) {
        showToast('Erreur réseau', 'error');
    }
}
async function loadFriendStatus() {
    try {
        const data = await Sukima.get('/api/friends/status/' + profileUser.id);
        const btn = document.getElementById('follow-btn');
        const span = btn.querySelector('span');

        if (data.ok) {
            friendStatus = data;
            if (data.is_friend) {
                if (span) span.textContent = 'Retirer des amis';
                btn.classList.remove('suk-btn-primary');
                btn.classList.add('suk-btn-ghost');
            } else if (data.pending_sent) {
                if (span) span.textContent = 'En attente...';
                btn.classList.remove('suk-btn-primary');
                btn.classList.add('suk-btn-ghost');
            } else if (data.pending_received) {
                if (span) span.textContent = 'Répondre';
            } else {
                if (span) span.textContent = 'Ajouter en ami';
            }
        }
    } catch (e) {}
}

function initFollowButton() {
    const btn = document.getElementById('follow-btn');
    if (!btn) return;

    btn.addEventListener('click', async function () {
        if (!profileUser || profileUser.is_me) return;
        const span = btn.querySelector('span');

        if (friendStatus && friendStatus.is_friend) {
            if (!confirm('Retirer de tes amis ?')) return;
            const res = await Sukima.del('/api/friends/' + profileUser.id);
            if (res.ok) { showToast('Retiré', 'success'); loadProfile(); }
            return;
        }

        if (friendStatus && friendStatus.pending_sent) {
            showToast('Déjà en attente', 'info');
            return;
        }

        if (friendStatus && friendStatus.pending_received) {
            const res = await Sukima.post('/api/friends/request/' + friendStatus.request_id + '/accept');
            if (res.ok) { showToast('Ami ajouté', 'success'); loadProfile(); }
            return;
        }

        btn.disabled = true;
        const res = await Sukima.post('/api/friends/request/' + profileUser.id);
        if (res.ok) {
            showToast('Demande envoyée', 'success');
            if (span) span.textContent = 'En attente...';
            btn.classList.remove('suk-btn-primary');
            btn.classList.add('suk-btn-ghost');
        } else {
            showToast(res.error || 'Erreur', 'error');
        }
        btn.disabled = false;
    });
}

document.addEventListener('DOMContentLoaded', function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }
    loadProfile();
    initFollowButton();
});

let currentTab = 'posts';

function postHtml(post) {
    const author = post.author || {};
    const liked = post.liked ? 'liked' : '';
    const myReaction = post.my_reaction || '';
    const mainIcon = myReaction || '👍';
    let mediaHtml = '';
    if (post.media_url) {
        if (post.media_type === 'video') mediaHtml = `<video class="post-media" controls preload="metadata" src="${Sukima.escapeHtml(post.media_url)}"></video>`;
        else mediaHtml = `<img class="post-media" src="${Sukima.escapeHtml(post.media_url)}" alt="">`;
    } else if (post.image) mediaHtml = `<img class="post-media" src="${Sukima.escapeHtml(post.image)}" alt="">`;
    const contentHtml = post.content ? `<div class="post-content">${Sukima.escapeHtml(post.content)}</div>` : '';
    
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
        renderAboutTab(container); 
        return; 
    }
    
    container.innerHTML = '<div class="loader">Chargement...</div>';
    let url = '/api/posts?author=' + profileUser.id + '&limit=30';
    if (currentTab === 'photos') url += '&media_type=image';
    else if (currentTab === 'videos') url += '&media_type=video';
    
    try {
        const data = await Sukima.get(url);
        if (!data.ok) { container.innerHTML = '<div class="empty-state">Erreur</div>'; return; }
        if (data.posts.length === 0) {
            container.innerHTML = `<div class="empty-state"><div class="empty-title">Aucune publication</div></div>`;
            return;
        }
        container.innerHTML = data.posts.map(postHtml).join('');
        attachPostHandlers();
    } catch (e) { 
        container.innerHTML = '<div class="empty-state">Erreur réseau</div>'; 
    }
}

function renderAboutTab(container) {
    container.innerHTML = `
        <div class="about-card">
            <h3>Informations</h3>
            <div class="about-row"><span class="about-label">Nom d'utilisateur</span><span class="about-value">@${Sukima.escapeHtml(profileUser.username)}</span></div>
            <div class="about-row"><span class="about-label">Bio</span><span class="about-value">${Sukima.escapeHtml(profileUser.bio || 'Aucune bio')}</span></div>
        </div>
    `;
}

function attachPostHandlers() {
    document.querySelectorAll('#profile-posts .post-card').forEach(function (card) {
        const postId = card.getAttribute('data-post-id');
        const deleteBtn = card.querySelector('[data-action="delete"]');
        
        if (deleteBtn) {
            deleteBtn.addEventListener('click', async function () {
                if (!confirm('Supprimer cette publication ?')) return;
                const res = await Sukima.del('/api/posts/' + postId);
                if (res.ok) { card.remove(); showToast('Supprimé', 'success'); }
            });
        }
        
        const commentBtn = card.querySelector('[data-action="comment"]');
        const commentsBox = card.querySelector('[data-comments]');
        if (commentBtn && commentsBox) {
            commentBtn.addEventListener('click', function () {
                commentsBox.classList.toggle('hidden');
            });
        }
    });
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

document.addEventListener('DOMContentLoaded', function() {
    const tabs = document.querySelectorAll('.suk-tab');
    if (tabs.length > 0) initTabs();
});
