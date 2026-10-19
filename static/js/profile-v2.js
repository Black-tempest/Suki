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
