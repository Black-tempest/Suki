function attachPostHandlers() {
    document.querySelectorAll('#profile-posts .post-card').forEach(function (card) {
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
            document.querySelectorAll('.suk-tab').forEach(function (b) {
                b.classList.remove('active');
            });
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

        btn.disabled = true;
        try {
            const res = await Sukima.post('/api/profile/' + profileUser.id + '/follow');
            if (res.ok) {
                profileUser.is_following = res.following;
                profileUser.followers_count = res.followers_count;
                const statsLine = document.getElementById('profile-stats-line');
                if (statsLine) statsLine.innerHTML = formatStatsLine(profileUser);

                const span = btn.querySelector('span:last-child');
                const icon = btn.querySelector('span:first-child');
                const mode = profileUser.follow_mode || 'friends';

                if (res.following) {
                    if (mode === 'followers') {
                        if (span) span.textContent = 'Suivi';
                        if (icon) icon.textContent = '✓';
                    } else {
                        if (span) span.textContent = 'Ami(e)';
                        if (icon) icon.textContent = '✓';
                    }
                } else {
                    if (mode === 'followers') {
                        if (span) span.textContent = 'Suivre';
                        if (icon) icon.textContent = '➕';
                    } else {
                        if (span) span.textContent = 'Ajouter en ami';
                        if (icon) icon.textContent = '👤';
                    }
                }
            }
        } catch (e) {}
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
                    showToast('Story publiée ✨', 'success');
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

    btn.addEventListener('click', function () {
        input.click();
    });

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
                showToast('Couverture mise à jour ✨', 'success');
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

    btn.addEventListener('click', function () {
        input.click();
    });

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
                showToast('Avatar mis à jour ✨', 'success');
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

    function close() {
        modal.classList.add('hidden');
    }

    if (closeBtn) closeBtn.addEventListener('click', close);
    if (cancelBtn) cancelBtn.addEventListener('click', close);

    modal.addEventListener('click', function (e) {
        if (e.target === modal) close();
    });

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
                    showToast('Profil mis à jour ✨', 'success');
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

    function close() {
        modal.classList.add('hidden');
    }

    if (closeBtn) closeBtn.addEventListener('click', close);

    modal.addEventListener('click', function (e) {
        if (e.target === modal) close();
    });

    async function showList(type) {
        if (!profileUser) return;
        modal.classList.remove('hidden');
        title.textContent = type === 'followers' ? '👥 Amis / Abonnés' : '➡️ Abonnements';
        list.innerHTML = '<div class="loader-small">Chargement...</div>';

        try {
            const url = '/api/profile/' + profileUser.id + '/' + type;
            const data = await Sukima.get(url);
            if (!data.ok || data.users.length === 0) {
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
            if (e.target.tagName === 'STRONG') {
                showList('followers');
            }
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
