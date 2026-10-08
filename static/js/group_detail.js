let groupId = null;
let groupData = null;
let socket = null;
let currentTab = 'chat';

const THEMES = ['default', 'sunset', 'ocean', 'forest', 'rose', 'gold', 'night'];

function getGroupIdFromUrl() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'groups') {
        return parseInt(parts[1]);
    }
    return null;
}

function initials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

function verifiedBadgeHtml(verified, size) {
    if (!verified) return '';
    const cls = 'suk-verified-inline' + (size ? ' ' + size : '');
    return '<span class="' + cls + '">' +
        '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path fill="#ffb700" d="M12 2 L14 8.5 L20.7 7 L16 12 L20.7 17 L14 15.5 L12 22 L10 15.5 L3.3 17 L8 12 L3.3 7 L10 8.5 Z"/>' +
        '</svg></span>';
}

function isAdmin() {
    if (!groupData) return false;
    return groupData.my_role === 'owner' || groupData.my_role === 'admin';
}

function isOwner() {
    return groupData && groupData.my_role === 'owner';
}

/* ============================================ */
/* HEADER                                        */
/* ============================================ */

function renderHeader() {
    const avatarEl = document.getElementById('gd-avatar');
    const nameEl = document.getElementById('gd-name');
    const subEl = document.getElementById('gd-sub');

    if (avatarEl) {
        avatarEl.className = 'gd-avatar theme-' + (groupData.theme || 'default');
        if (groupData.avatar) {
            avatarEl.innerHTML = '<img src="' + Sukima.escapeHtml(groupData.avatar) + '" alt="">';
        } else {
            avatarEl.textContent = initials(groupData.name);
        }
    }

    if (nameEl) nameEl.textContent = groupData.name;
    if (subEl) {
        const count = groupData.members_count || 0;
        const mode = groupData.join_mode === 'validation' ? '🔒 Validation' : '🟢 Libre';
        subEl.textContent = count + ' membre' + (count > 1 ? 's' : '') + ' · ' + mode;
    }

    document.title = groupData.name + ' — Sukima';
}

/* ============================================ */
/* CHAT                                          */
/* ============================================ */

function messageHtml(msg) {
    const isMe = msg.user_id === Sukima.user.id;
    const sender = msg.sender || {};
    const cls = isMe ? 'gd-message me' : 'gd-message';

    let avatarHtml = '';
    let authorHtml = '';

    if (!isMe) {
        avatarHtml = '<img class="gd-msg-avatar" src="' + Sukima.avatarUrl(sender) + '" alt="">';
        authorHtml = '<div class="gd-msg-author">' +
            Sukima.escapeHtml(sender.display_name || sender.username || 'Anonyme') +
            verifiedBadgeHtml(sender.verified, 'sm') +
            '</div>';
    }

    return '' +
        '<div class="' + cls + '" data-msg-id="' + msg.id + '">' +
            avatarHtml +
            '<div class="gd-msg-content">' +
                authorHtml +
                '<div class="gd-msg-bubble">' + Sukima.escapeHtml(msg.content) + '</div>' +
                '<div class="gd-msg-time">' + Sukima.timeAgo(msg.created_at) + '</div>' +
            '</div>' +
        '</div>';
}

async function loadMessages() {
    const container = document.getElementById('gd-messages');
    if (!container) return;

    try {
        const data = await Sukima.get('/api/groups/' + groupId + '/messages?limit=100');
        if (!data.ok) {
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">❌</div><div class="gd-empty-title">Erreur</div></div>';
            return;
        }
        if (!data.messages || data.messages.length === 0) {
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">💬</div><div class="gd-empty-title">Aucun message</div><div style="font-size:12px;color:var(--text-4);margin-top:6px;">Sois le premier à écrire !</div></div>';
            return;
        }

        container.innerHTML = data.messages.map(messageHtml).join('');
        container.scrollTop = container.scrollHeight;
    } catch (e) {
        container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">❌</div><div class="gd-empty-title">Erreur réseau</div></div>';
    }
}

function appendMessage(msg) {
    const container = document.getElementById('gd-messages');
    if (!container) return;

    if (container.querySelector('[data-msg-id="' + msg.id + '"]')) return;

    const empty = container.querySelector('.gd-empty');
    if (empty) empty.remove();

    container.insertAdjacentHTML('beforeend', messageHtml(msg));
    container.scrollTop = container.scrollHeight;
}

function initSocket() {
    if (!window.io) return;

    socket = io({ auth: { token: Sukima.token } });

    socket.on('connect', function () {
        socket.emit('join_group', { group_id: groupId });
    });

    socket.on('group_message', function (data) {
        if (data.group_id !== groupId) return;
        appendMessage(data.message);
    });
}

function initMessageForm() {
    const form = document.getElementById('gd-form');
    const input = document.getElementById('gd-input');
    if (!form || !input) return;

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        const content = input.value.trim();
        if (!content) return;

        if (socket && socket.connected) {
            socket.emit('group_message', { group_id: groupId, content: content });
            input.value = '';
        } else {
            Sukima.post('/api/groups/' + groupId + '/messages', { content: content })
                .then(function (res) {
                    if (res.ok) {
                        appendMessage(res.message);
                        input.value = '';
                    }
                })
                .catch(function () {
                    showToast('Erreur réseau', 'error');
                });
        }
    });
}

/* ============================================ */
/* MEMBRES                                       */
/* ============================================ */

async function loadMembers() {
    const container = document.getElementById('gd-members-list');
    if (!container) return;

    container.innerHTML = '<div class="loader-small">Chargement...</div>';

    try {
        const data = await Sukima.get('/api/groups/' + groupId + '/members');
        if (!data.ok) {
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">❌</div><div class="gd-empty-title">Erreur</div></div>';
            return;
        }

        container.innerHTML = data.members.map(memberRowHtml).join('');
        attachMemberHandlers();
    } catch (e) {
        container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">❌</div><div class="gd-empty-title">Erreur réseau</div></div>';
    }
}

function memberRowHtml(m) {
    const u = m.user || {};
    const role = m.role || 'member';
    const isMe = u.id === Sukima.user.id;
    const canManage = isAdmin() && !isMe && role !== 'owner';
    const canPromote = isOwner() && !isMe && role === 'member';
    const canDemote = isOwner() && !isMe && role === 'admin';

    let roleBadge = '';
    if (role === 'owner') roleBadge = '<span class="role-badge owner">👑</span>';
    else if (role === 'admin') roleBadge = '<span class="role-badge admin">⭐</span>';

    let actions = '';
    if (canPromote) {
        actions += '<button class="gd-action-btn primary" data-action="promote" data-user="' + u.id + '">⭐</button>';
    }
    if (canDemote) {
        actions += '<button class="gd-action-btn" data-action="demote" data-user="' + u.id + '">↓</button>';
    }
    if (canManage) {
        actions += '<button class="gd-action-btn danger" data-action="remove" data-user="' + u.id + '">✕</button>';
    }

    return '' +
        '<div class="gd-member-row">' +
            '<img class="gd-member-avatar" src="' + Sukima.avatarUrl(u) + '" alt="">' +
            '<div class="gd-member-info">' +
                '<div class="gd-member-name">' +
                    Sukima.escapeHtml(u.display_name || u.username) +
                    verifiedBadgeHtml(u.verified, 'sm') +
                    roleBadge +
                '</div>' +
                '<div class="gd-member-user">@' + Sukima.escapeHtml(u.username) + '</div>' +
            '</div>' +
            '<div class="gd-member-actions">' + actions + '</div>' +
        '</div>';
}

function attachMemberHandlers() {
    document.querySelectorAll('[data-action]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
            const action = btn.getAttribute('data-action');
            const userId = btn.getAttribute('data-user');
            if (!userId) return;

            if (action === 'promote') {
                if (!confirm('Promouvoir ce membre en admin ?')) return;
                const res = await Sukima.post('/api/groups/' + groupId + '/promote/' + userId);
                if (res.ok) { showToast('Promu admin ⭐', 'success'); loadMembers(); }
                else showToast(res.error || 'Erreur', 'error');
            } else if (action === 'demote') {
                if (!confirm('Rétrograder cet admin ?')) return;
                const res = await Sukima.post('/api/groups/' + groupId + '/demote/' + userId);
                if (res.ok) { showToast('Rétrogradé', 'success'); loadMembers(); }
                else showToast(res.error || 'Erreur', 'error');
            } else if (action === 'remove') {
                if (!confirm('Retirer ce membre du groupe ?')) return;
                const res = await Sukima.del('/api/groups/' + groupId + '/members/' + userId);
                if (res.ok) { showToast('Membre retiré', 'success'); loadMembers(); }
                else showToast(res.error || 'Erreur', 'error');
            }
        });
    });
}

/* ============================================ */
/* PARAMÈTRES                                    */
/* ============================================ */

async function loadSettings() {
    const container = document.getElementById('gd-settings-content');
    if (!container) return;

    let requestsHtml = '';

    if (isAdmin() && groupData.join_mode === 'validation') {
        try {
            const reqData = await Sukima.get('/api/groups/' + groupId + '/requests');
            if (reqData.ok && reqData.requests.length > 0) {
                requestsHtml = '' +
                    '<div class="gd-setting">' +
                        '<div class="gd-setting-label">📩 Demandes d\'adhésion (' + reqData.requests.length + ')</div>' +
                        reqData.requests.map(function (r) {
                            return '' +
                                '<div class="gd-request-row">' +
                                    '<img class="gd-member-avatar" src="' + Sukima.avatarUrl(r) + '" alt="">' +
                                    '<div class="gd-member-info">' +
                                        '<div class="gd-member-name">' + Sukima.escapeHtml(r.display_name || r.username) + '</div>' +
                                        '<div class="gd-member-user">@' + Sukima.escapeHtml(r.username) + '</div>' +
                                    '</div>' +
                                    '<div class="gd-member-actions">' +
                                        '<button class="gd-action-btn primary" data-req-accept="' + r.id + '">✓</button>' +
                                        '<button class="gd-action-btn danger" data-req-reject="' + r.id + '">✕</button>' +
                                    '</div>' +
                                '</div>';
                        }).join('') +
                    '</div>';
            }
        } catch (e) {}
    }

    const canEdit = isAdmin();

    const themesHtml = THEMES.map(function (t) {
        const sel = (groupData.theme || 'default') === t ? ' selected' : '';
        return '<div class="gd-theme-dot theme-' + t + sel + '" data-theme="' + t + '"></div>';
    }).join('');

    const inviteLink = window.location.origin + '/groups/join/' + (groupData.invite_code || '');

    container.innerHTML = '' +
        requestsHtml +

        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Nom du groupe</div>' +
            '<input type="text" id="set-name" value="' + Sukima.escapeHtml(groupData.name) + '" maxlength="60" ' + (canEdit ? '' : 'readonly') + '>' +
        '</div>' +

        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Description</div>' +
            '<textarea id="set-description" rows="3" maxlength="500" ' + (canEdit ? '' : 'readonly') + '>' + Sukima.escapeHtml(groupData.description || '') + '</textarea>' +
        '</div>' +

        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Thème</div>' +
            '<div class="gd-themes-row" id="set-themes">' + themesHtml + '</div>' +
        '</div>' +

        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Mode d\'adhésion</div>' +
            '<div class="gd-setting-row">' +
                '<div>' +
                    '<div class="gd-setting-title">' + (groupData.join_mode === 'validation' ? '🔒 Avec validation' : '🟢 Libre') + '</div>' +
                    '<div class="gd-setting-desc">' + (groupData.join_mode === 'validation' ? 'Les admins valident les nouvelles arrivées' : 'Les membres peuvent ajouter qui ils veulent') + '</div>' +
                '</div>' +
                (canEdit ? '<button class="gd-action-btn primary" id="set-toggle-mode">Changer</button>' : '') +
            '</div>' +
        '</div>' +

        '<div class="gd-setting">' +
            '<div class="gd-setting-label">🔗 Lien d\'invitation</div>' +
            '<div class="gd-invite-code">' +
                '<input type="text" id="set-invite" value="' + Sukima.escapeHtml(inviteLink) + '" readonly>' +
                '<button class="gd-action-btn primary" id="set-copy-invite">Copier</button>' +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-4);margin-top:8px;">Partage ce lien. Un utilisateur qui clique dessus sera ajouté (ou demandera à rejoindre selon le mode).</div>' +
        '</div>' +

        (isAdmin() ? '<div class="gd-setting"><button class="gd-action-btn primary" id="set-save" style="width:100%;padding:12px;">💾 Enregistrer les modifications</button></div>' : '') +

        '<div class="gd-danger-zone">' +
            (!isOwner() ? '<button class="gd-danger-btn leave" id="btn-leave">🚪 Quitter le groupe</button>' : '') +
            (isOwner() ? '<button class="gd-danger-btn delete" id="btn-delete">🗑️ Supprimer le groupe</button>' : '') +
        '</div>';

    attachSettingsHandlers();
}

function attachSettingsHandlers() {
    document.querySelectorAll('[data-theme]').forEach(function (dot) {
        dot.addEventListener('click', function () {
            if (!isAdmin()) return;
            document.querySelectorAll('[data-theme]').forEach(function (d) {
                d.classList.remove('selected');
            });
            dot.classList.add('selected');
        });
    });

    const toggleMode = document.getElementById('set-toggle-mode');
    if (toggleMode) {
        toggleMode.addEventListener('click', async function () {
            const newMode = groupData.join_mode === 'validation' ? 'open' : 'validation';
            const res = await Sukima.api('/api/groups/' + groupId, {
                method: 'PUT',
                body: JSON.stringify({ join_mode: newMode })
            });
            if (res.ok) {
                groupData.join_mode = newMode;
                showToast('Mode modifié', 'success');
                renderHeader();
                loadSettings();
            }
        });
    }

    const copyBtn = document.getElementById('set-copy-invite');
    if (copyBtn) {
        copyBtn.addEventListener('click', function () {
            const inp = document.getElementById('set-invite');
            if (!inp) return;
            inp.select();
            try {
                document.execCommand('copy');
                showToast('Lien copié 📋', 'success');
            } catch (e) {
                showToast('Copie impossible', 'warning');
            }
        });
    }

    const saveBtn = document.getElementById('set-save');
    if (saveBtn) {
        saveBtn.addEventListener('click', async function () {
            const name = document.getElementById('set-name').value.trim();
            const desc = document.getElementById('set-description').value.trim();
            const selectedDot = document.querySelector('[data-theme].selected');
            const theme = selectedDot ? selectedDot.getAttribute('data-theme') : 'default';

            if (!name || name.length < 2) {
                showToast('Nom trop court', 'warning');
                return;
            }

            saveBtn.disabled = true;
            saveBtn.textContent = 'Enregistrement...';

            try {
                const res = await Sukima.api('/api/groups/' + groupId, {
                    method: 'PUT',
                    body: JSON.stringify({ name: name, description: desc, theme: theme })
                });
                if (res.ok) {
                    groupData = Object.assign(groupData, res.group);
                    renderHeader();
                    showToast('Enregistré ✅', 'success');
                } else {
                    showToast(res.error || 'Erreur', 'error');
                }
            } catch (e) {
                showToast('Erreur réseau', 'error');
            }

            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Enregistrer les modifications';
        });
    }

    document.querySelectorAll('[data-req-accept]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
            const id = btn.getAttribute('data-req-accept');
            const res = await Sukima.post('/api/groups/' + groupId + '/requests/' + id + '/accept');
            if (res.ok) { showToast('Accepté ✅', 'success'); loadSettings(); loadMembers(); }
            else showToast(res.error || 'Erreur', 'error');
        });
    });

    document.querySelectorAll('[data-req-reject]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
            const id = btn.getAttribute('data-req-reject');
            const res = await Sukima.post('/api/groups/' + groupId + '/requests/' + id + '/reject');
            if (res.ok) { showToast('Refusé', 'success'); loadSettings(); }
            else showToast(res.error || 'Erreur', 'error');
        });
    });

    const leaveBtn = document.getElementById('btn-leave');
    if (leaveBtn) {
        leaveBtn.addEventListener('click', async function () {
            if (!confirm('Quitter ce groupe ?')) return;
            const res = await Sukima.post('/api/groups/' + groupId + '/leave');
            if (res.ok) {
                showToast('Tu as quitté le groupe', 'success');
                setTimeout(function () { window.location.href = '/groups'; }, 500);
            } else {
                showToast(res.error || 'Erreur', 'error');
            }
        });
    }

    const deleteBtn = document.getElementById('btn-delete');
    if (deleteBtn) {
        deleteBtn.addEventListener('click', async function () {
            if (!confirm('⚠️ Supprimer DÉFINITIVEMENT ce groupe ? Tous les messages seront perdus.')) return;
            if (!confirm('Es-tu vraiment sûr ? Cette action est irréversible.')) return;
            const res = await Sukima.del('/api/groups/' + groupId);
            if (res.ok) {
                showToast('Groupe supprimé', 'success');
                setTimeout(function () { window.location.href = '/groups'; }, 500);
            } else {
                showToast(res.error || 'Erreur', 'error');
            }
        });
    }
}

/* ============================================ */
/* TABS                                          */
/* ============================================ */

function initTabs() {
    document.querySelectorAll('.gd-tab').forEach(function (btn) {
        btn.addEventListener('click', function () {
            document.querySelectorAll('.gd-tab').forEach(function (b) {
                b.classList.remove('active');
            });
            btn.classList.add('active');
            currentTab = btn.getAttribute('data-tab');

            document.querySelectorAll('.gd-panel').forEach(function (p) {
                p.classList.add('hidden');
            });
            const target = document.getElementById('panel-' + currentTab);
            if (target) target.classList.remove('hidden');

            if (currentTab === 'members') loadMembers();
            if (currentTab === 'settings') loadSettings();
        });
    });
}

/* ============================================ */
/* INIT                                          */
/* ============================================ */

document.addEventListener('DOMContentLoaded', async function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }

    groupId = getGroupIdFromUrl();
    if (!groupId) {
        showToast('Groupe introuvable', 'error');
        setTimeout(function () { window.location.href = '/groups'; }, 1500);
        return;
    }

    try {
        const data = await Sukima.get('/api/groups/' + groupId);
        if (!data.ok) {
            showToast(data.error || 'Accès refusé', 'error');
            setTimeout(function () { window.location.href = '/groups'; }, 1500);
            return;
        }
        groupData = data.group;
    } catch (e) {
        showToast('Erreur réseau', 'error');
        return;
    }

    renderHeader();
    initTabs();
    initMessageForm();
    initSocket();
    await loadMessages();

    const backBtn = document.getElementById('gd-back');
    if (backBtn) backBtn.addEventListener('click', function () {
        window.location.href = '/groups';
    });

    const menuBtn = document.getElementById('gd-menu-btn');
    if (menuBtn) {
        menuBtn.addEventListener('click', function () {
            document.querySelectorAll('.gd-tab').forEach(function (b) {
                b.classList.remove('active');
                if (b.getAttribute('data-tab') === 'settings') b.classList.add('active');
            });
            document.querySelectorAll('.gd-panel').forEach(function (p) {
                p.classList.add('hidden');
            });
            document.getElementById('panel-settings').classList.remove('hidden');
            loadSettings();
        });
    }
});
