function gdInitials(name) {
    if (!name) return '?';
    const p = name.trim().split(/\s+/);
    if (p.length === 1) return p[0].charAt(0).toUpperCase();
    return (p[0].charAt(0) + p[1].charAt(0)).toUpperCase();
}

function gdVBadge(v, size) {
    if (!v) return '';
    return '<span class="suk-verified-inline' + (size ? ' ' + size : '') + '">' +
        '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path fill="#ffb700" d="M12 2 L14 8.5 L20.7 7 L16 12 L20.7 17 L14 15.5 L12 22 L10 15.5 L3.3 17 L8 12 L3.3 7 L10 8.5 Z"/></svg></span>';
}

function gdIsOwnerFallback() {
    if (!gdGroupData) return false;
    if (gdGroupData.my_role === 'owner') return true;
    if (gdGroupData.owner_id && Sukima.user && gdGroupData.owner_id === Sukima.user.id) return true;
    return false;
}

function gdIsAdminFallback() {
    if (!gdGroupData) return false;
    if (gdGroupData.my_role === 'owner' || gdGroupData.my_role === 'admin') return true;
    if (gdGroupData.owner_id && Sukima.user && gdGroupData.owner_id === Sukima.user.id) return true;
    return false;
}

function gdApplyThemeToChat(theme) {
    var container = document.getElementById('gd-messages');
    if (!container) return;
    var classes = container.className.split(' ').filter(function(c) { return c.indexOf('theme-') !== 0; });
    classes.push('theme-' + (theme || 'default'));
    container.className = classes.join(' ');
}

function gdMessageHtml(msg) {
    const isMe = msg.user_id === Sukima.user.id;
    const sender = msg.sender || {};
    const cls = isMe ? 'gd-message me' : 'gd-message';
    let avatarHtml = '';
    let authorHtml = '';
    if (!isMe) {
        avatarHtml = '<img class="gd-msg-avatar" src="' + Sukima.avatarUrl(sender) + '" alt="">';
        authorHtml = '<div class="gd-msg-author">' +
            Sukima.escapeHtml(sender.display_name || sender.username || 'Anonyme') +
            gdVBadge(sender.verified, 'sm') + '</div>';
    }
    return '<div class="' + cls + '" data-msg-id="' + msg.id + '">' +
        avatarHtml + '<div class="gd-msg-content">' + authorHtml +
            '<div class="gd-msg-bubble">' + Sukima.escapeHtml(msg.content) + '</div>' +
            '<div class="gd-msg-time">' + Sukima.timeAgo(msg.created_at) + '</div>' +
        '</div></div>';
}

function gdLoadMessages() {
    const container = document.getElementById('gd-messages');
    if (!container) return;
    Sukima.get('/api/groups/' + gdGroupId + '/messages?limit=100').then(function(data) {
        if (!data.ok) {
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">❌</div><div class="gd-empty-title">Erreur</div></div>';
            return;
        }
        if (!data.messages || data.messages.length === 0) {
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon">💬</div><div class="gd-empty-title">Aucun message</div><div style="font-size:12px;color:var(--text-4);margin-top:6px;">Sois le premier à écrire !</div></div>';
            return;
        }
        container.innerHTML = data.messages.map(gdMessageHtml).join('');
        container.scrollTop = container.scrollHeight;
    });
}

function gdAppendMessage(msg) {
    const container = document.getElementById('gd-messages');
    if (!container) return;
    if (container.querySelector('[data-msg-id="' + msg.id + '"]')) return;
    const empty = container.querySelector('.gd-empty');
    if (empty) empty.remove();
    container.insertAdjacentHTML('beforeend', gdMessageHtml(msg));
    container.scrollTop = container.scrollHeight;
}

function gdInitSocket() {
    if (!window.io) return;
    gdSocket = io({ auth: { token: Sukima.token } });
    gdSocket.on('connect', function() { gdSocket.emit('join_group', { group_id: gdGroupId }); });
    gdSocket.on('group_message', function(data) {
        if (data.group_id !== gdGroupId) return;
        gdAppendMessage(data.message);
    });
    const form = document.getElementById('gd-form');
    const input = document.getElementById('gd-input');
    if (form && input) {
        form.addEventListener('submit', function(e) {
            e.preventDefault();
            const content = input.value.trim();
            if (!content) return;
            if (gdSocket && gdSocket.connected) {
                gdSocket.emit('group_message', { group_id: gdGroupId, content: content });
                input.value = '';
            } else {
                Sukima.post('/api/groups/' + gdGroupId + '/messages', { content: content }).then(function(res) {
                    if (res.ok) { gdAppendMessage(res.message); input.value = ''; }
                });
            }
        });
    }
        }


function gdLoadMembers() {
    const container = document.getElementById('gd-members-list');
    if (!container) return;
    container.innerHTML = '<div class="loader-small">Chargement...</div>';
    Sukima.get('/api/groups/' + gdGroupId + '/members').then(function(data) {
        if (!data.ok) { container.innerHTML = '<div class="gd-empty"><div class="gd-empty-title">Erreur</div></div>'; return; }
        container.innerHTML = data.members.map(gdMemberRowHtml).join('');
        gdAttachMemberHandlers();
    });
}

function gdMemberRowHtml(m) {
    const u = m.user || {};
    const role = m.role || 'member';
    const isMe = u.id === Sukima.user.id;
    const canManage = gdIsAdminFallback() && !isMe && role !== 'owner';
    const canPromote = gdIsOwnerFallback() && !isMe && role === 'member';
    const canDemote = gdIsOwnerFallback() && !isMe && role === 'admin';
    let roleBadge = '';
    if (role === 'owner') roleBadge = '<span class="role-badge owner">👑</span>';
    else if (role === 'admin') roleBadge = '<span class="role-badge admin">⭐</span>';
    let actions = '';
    if (canPromote) actions += '<button class="gd-action-btn primary" data-action="promote" data-user="' + u.id + '">⭐</button>';
    if (canDemote) actions += '<button class="gd-action-btn" data-action="demote" data-user="' + u.id + '">↓</button>';
    if (canManage) actions += '<button class="gd-action-btn danger" data-action="remove" data-user="' + u.id + '">✕</button>';
    return '<div class="gd-member-row">' +
        '<img class="gd-member-avatar" src="' + Sukima.avatarUrl(u) + '" alt="">' +
        '<div class="gd-member-info">' +
            '<div class="gd-member-name">' + Sukima.escapeHtml(u.display_name || u.username) + gdVBadge(u.verified, 'sm') + roleBadge + '</div>' +
            '<div class="gd-member-user">@' + Sukima.escapeHtml(u.username) + '</div>' +
        '</div>' +
        '<div class="gd-member-actions">' + actions + '</div>' +
    '</div>';
}

function gdAttachMemberHandlers() {
    document.querySelectorAll('#gd-members-list [data-action]').forEach(function(btn) {
        btn.addEventListener('click', async function() {
            const action = btn.getAttribute('data-action');
            const userId = btn.getAttribute('data-user');
            if (!userId) return;
            if (action === 'promote') {
                if (!confirm('Promouvoir ce membre en admin ?')) return;
                const res = await Sukima.post('/api/groups/' + gdGroupId + '/promote/' + userId);
                if (res.ok) { showToast('Promu ⭐', 'success'); gdLoadMembers(); } else showToast(res.error || 'Erreur', 'error');
            } else if (action === 'demote') {
                if (!confirm('Rétrograder cet admin ?')) return;
                const res = await Sukima.post('/api/groups/' + gdGroupId + '/demote/' + userId);
                if (res.ok) { showToast('Rétrogradé', 'success'); gdLoadMembers(); } else showToast(res.error || 'Erreur', 'error');
            } else if (action === 'remove') {
                if (!confirm('Retirer ce membre ?')) return;
                const res = await Sukima.del('/api/groups/' + gdGroupId + '/members/' + userId);
                if (res.ok) { showToast('Retiré', 'success'); gdLoadMembers(); } else showToast(res.error || 'Erreur', 'error');
            }
        });
    });
}

function gdLoadSettings() {
    const container = document.getElementById('gd-settings-content');
    if (!container || !gdGroupData) return;

    const data = gdGroupData;
    const canEdit = gdIsAdminFallback();
    const isOwner = gdIsOwnerFallback();

    const themesHtml = ['default','sunset','ocean','forest','rose','gold','night'].map(function(t) {
        const sel = (data.theme || 'default') === t ? ' selected' : '';
        return '<div class="gd-theme-dot theme-' + t + sel + '" data-theme="' + t + '" onclick="gdSelectTheme(\'' + t + '\')"></div>';
    }).join('');

    const inviteLink = window.location.origin + '/groups/join/' + (data.invite_code || '');

    const photoPreview = data.avatar
        ? '<img src="' + Sukima.escapeHtml(data.avatar) + '" style="width:100%;height:100%;object-fit:cover;">'
        : gdInitials(data.name);

    container.innerHTML =
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">📷 Photo du groupe</div>' +
            '<div style="display:flex;gap:12px;align-items:center;margin-top:10px;">' +
                '<div style="width:64px;height:64px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,#7c5cff,#00d9ff);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;color:#fff;flex-shrink:0;">' + photoPreview + '</div>' +
                '<div style="display:flex;flex-direction:column;gap:6px;flex:1;">' +
                    (canEdit ? '<label class="gd-action-btn primary" style="cursor:pointer;text-align:center;display:block;">' + (data.avatar ? 'Changer la photo' : 'Ajouter une photo') + '<input type="file" accept="image/*" style="display:none;" onchange="gdHandleAvatarFile(this)"></label>' : '') +
                    (canEdit && data.avatar ? '<button class="gd-action-btn danger" onclick="gdRemoveAvatar()">Retirer</button>' : '') +
                '</div>' +
            '</div>' +
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Nom du groupe</div>' +
            '<input type="text" id="set-name" value="' + Sukima.escapeHtml(data.name) + '" maxlength="60" ' + (canEdit ? '' : 'readonly') + '>' +
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Description</div>' +
            '<textarea id="set-description" rows="3" maxlength="500" ' + (canEdit ? '' : 'readonly') + '>' + Sukima.escapeHtml(data.description || '') + '</textarea>' +
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Thème de la discussion</div>' +
            '<div class="gd-themes-row">' + themesHtml + '</div>' +
            '<div style="font-size:11.5px;color:var(--text-4);margin-top:8px;">Le thème s\'applique au fond de la discussion et à tes bulles.</div>' +
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Mode d\'adhésion</div>' +
            '<div class="gd-setting-row">' +
                '<div>' +
                    '<div class="gd-setting-title">' + (data.join_mode === 'validation' ? '🔒 Avec validation' : '🟢 Libre') + '</div>' +
                    '<div class="gd-setting-desc">' + (data.join_mode === 'validation' ? 'Les admins valident' : 'Les membres peuvent ajouter') + '</div>' +
                '</div>' +
                (canEdit ? '<button class="gd-action-btn primary" onclick="gdToggleMode()">Changer</button>' : '') +
            '</div>' +
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">🔗 Lien d\'invitation</div>' +
            '<div class="gd-invite-code">' +
                '<input type="text" id="set-invite" value="' + Sukima.escapeHtml(inviteLink) + '" readonly>' +
                '<button class="gd-action-btn primary" onclick="gdCopyInvite()">Copier</button>' +
            '</div>' +
        '</div>' +
        (canEdit ? '<div class="gd-setting"><button class="gd-action-btn primary" onclick="gdSaveSettings()" style="width:100%;padding:12px;">💾 Enregistrer les modifications</button></div>' : '') +
        '<div class="gd-danger-zone">' +
            '<button class="gd-danger-btn leave" onclick="gdLeave()">🚪 Quitter le groupe</button>' +
            (isOwner ? '<button class="gd-danger-btn delete" onclick="gdDelete()">🗑️ Supprimer le groupe</button>' : '') +
        '</div>';

    gdSelectedTheme = data.theme || 'default';
    gdApplyThemeToChat(gdSelectedTheme);
}

function gdSelectTheme(t) {
    gdSelectedTheme = t;
    document.querySelectorAll('#gd-settings-content [data-theme]').forEach(function(d) {
        d.classList.toggle('selected', d.getAttribute('data-theme') === t);
    });
    gdApplyThemeToChat(t);
    var a = document.getElementById('gd-avatar');
    if (a && gdGroupData) {
        a.className = 'gd-avatar theme-' + t;
        if (gdGroupData.avatar) {
            a.innerHTML = '<img src="' + Sukima.escapeHtml(gdGroupData.avatar) + '" alt="">';
            if (gdIsAdminFallback()) a.innerHTML += '<div class="gd-avatar-cam">📷</div>';
        } else {
            var inner = gdInitials(gdGroupData.name);
            if (gdIsAdminFallback()) inner += '<div class="gd-avatar-cam">📷</div>';
            a.innerHTML = inner;
        }
    }
}

function gdCopyInvite() {
    var inp = document.getElementById('set-invite');
    if (!inp) return;
    inp.select();
    try { document.execCommand('copy'); showToast('Lien copié 📋', 'success'); }
    catch(e) { showToast('Copie impossible', 'warning'); }
}

async function gdToggleMode() {
    var newMode = gdGroupData.join_mode === 'validation' ? 'open' : 'validation';
    var res = await Sukima.api('/api/groups/' + gdGroupId, {
        method: 'PUT',
        body: JSON.stringify({ join_mode: newMode })
    });
    if (res.ok) {
        gdGroupData.join_mode = newMode;
        showToast('Mode modifié', 'success');
        gdRenderHeader();
        gdLoadSettings();
    } else showToast(res.error || 'Erreur', 'error');
}

async function gdSaveSettings() {
    var nameEl = document.getElementById('set-name');
    var descEl = document.getElementById('set-description');
    if (!nameEl || !descEl) return;
    var name = nameEl.value.trim();
    var desc = descEl.value.trim();
    if (!name || name.length < 2) { showToast('Nom trop court', 'warning'); return; }
    try {
        var res = await Sukima.api('/api/groups/' + gdGroupId, {
            method: 'PUT',
            body: JSON.stringify({ name: name, description: desc, theme: gdSelectedTheme })
        });
        if (res.ok) {
            gdGroupData = Object.assign(gdGroupData, res.group);
            gdRenderHeader();
            gdApplyThemeToChat(gdSelectedTheme);
            showToast('Enregistré ✅', 'success');
        } else showToast(res.error || 'Erreur', 'error');
    } catch(e) { showToast('Erreur réseau', 'error'); }
}

async function gdRemoveAvatar() {
    if (!confirm('Retirer la photo du groupe ?')) return;
    var res = await Sukima.api('/api/groups/' + gdGroupId, {
        method: 'PUT',
        body: JSON.stringify({ avatar: '' })
    });
    if (res.ok) {
        gdGroupData.avatar = null;
        gdRenderHeader();
        showToast('Photo retirée', 'success');
        gdLoadSettings();
    } else showToast(res.error || 'Erreur', 'error');
}

async function gdLeave() {
    if (!confirm('Quitter ce groupe ?')) return;
    var res = await Sukima.post('/api/groups/' + gdGroupId + '/leave');
    if (res.ok) {
        if (res.group_deleted) showToast('Tu étais seul, le groupe a été supprimé', 'success');
        else showToast('Tu as quitté le groupe', 'success');
        setTimeout(function(){ window.location.href='/groups'; }, 800);
    } else showToast(res.error || 'Erreur', 'error');
}

async function gdDelete() {
    if (!confirm('⚠️ Supprimer DÉFINITIVEMENT ce groupe ?')) return;
    if (!confirm('Es-tu vraiment sûr ? Action irréversible.')) return;
    var res = await Sukima.del('/api/groups/' + gdGroupId);
    if (res.ok) {
        showToast('Groupe supprimé', 'success');
        setTimeout(function(){ window.location.href='/groups'; }, 500);
    } else showToast(res.error || 'Erreur', 'error');
}

function gdPickAvatar() {
    if (!gdIsAdminFallback()) { showToast('Seuls les admins peuvent changer la photo', 'warning'); return; }
    var input = document.getElementById('gd-avatar-input');
    if (input) input.click();
}

async function gdHandleAvatarFile(inputEl) {
    var file = inputEl.files && inputEl.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { showToast('Fichier trop lourd (max 10 MB)', 'error'); inputEl.value=''; return; }
    showToast('Upload en cours...', 'info');
    try {
        var up = await Sukima.upload(file);
        if (!up.ok) { showToast(up.error || 'Erreur upload', 'error'); return; }
        var res = await Sukima.api('/api/groups/' + gdGroupId, {
            method: 'PUT',
            body: JSON.stringify({ avatar: up.url })
        });
        if (res.ok) {
            gdGroupData.avatar = up.url;
            gdRenderHeader();
            showToast('Photo mise à jour ✅', 'success');
            gdLoadSettings();
        } else showToast(res.error || 'Erreur', 'error');
    } catch(e) { showToast('Erreur réseau', 'error'); }
    inputEl.value = '';
}

async function gdUploadAvatar(file) {
    if (file.size > 10 * 1024 * 1024) { showToast('Fichier trop lourd (max 10 MB)', 'error'); return; }
    showToast('Upload en cours...', 'info');
    try {
        var up = await Sukima.upload(file);
        if (!up.ok) { showToast(up.error || 'Erreur upload', 'error'); return; }
        var res = await Sukima.api('/api/groups/' + gdGroupId, {
            method: 'PUT',
            body: JSON.stringify({ avatar: up.url })
        });
        if (res.ok) {
            gdGroupData.avatar = up.url;
            gdRenderHeader();
            showToast('Photo mise à jour ✅', 'success');
            gdLoadSettings();
        } else showToast(res.error || 'Erreur', 'error');
    } catch(e) { showToast('Erreur réseau', 'error'); }
}

document.addEventListener('DOMContentLoaded', function() {
    var input = document.getElementById('gd-avatar-input');
    if (input) {
        input.addEventListener('change', function() {
            var file = input.files[0];
            if (file) gdUploadAvatar(file);
            input.value = '';
        });
    }
    if (typeof gdInit === 'function') gdInit();
});
