function gdVBadge(v, size) {
    if (!v) return '';
    return '<span class="suk-verified-inline' + (size ? ' ' + size : '') + '">' +
        '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path fill="#ffb700" d="M12 1 L14 9 L21.5 6.5 L16 12 L21.5 17.5 L14 15 L12 23 L10 15 L2.5 17.5 L8 12 L2.5 6.5 L10 9 Z"/></svg></span>';
}

var GD_ICON_CAM = '<svg viewBox="0 0 24 24"><path d="M4 7 H7 L9 5 H15 L17 7 H20 V19 H4 Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
var GD_ICON_LINK = '<svg viewBox="0 0 24 24"><path d="M10 13 a5 5 0 0 0 7 0 l3 -3 a5 5 0 0 0 -7 -7 l-1 1"/><path d="M14 11 a5 5 0 0 0 -7 0 l-3 3 a5 5 0 0 0 7 7 l1 -1"/></svg>';
var GD_ICON_SAVE = '<svg viewBox="0 0 24 24"><path d="M4 4 H17 L20 7 V20 H4 Z"/><path d="M8 4 V10 H16 V4"/><circle cx="12" cy="16" r="2"/></svg>';
var GD_ICON_LEAVE = '<svg viewBox="0 0 24 24"><path d="M9 21 H4 V3 H9"/><path d="M16 17 L21 12 L16 7"/><path d="M21 12 H9"/></svg>';
var GD_ICON_DELETE = '<svg viewBox="0 0 24 24"><path d="M3 6 H21"/><path d="M8 6 V4 H16 V6"/><path d="M6 6 L7 20 H17 L18 6"/><path d="M10 10 V17"/><path d="M14 10 V17"/></svg>';
var GD_ICON_LOCK = '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10 V7 a4 4 0 0 1 8 0 V10"/></svg>';
var GD_ICON_UNLOCK = '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10 V7 a4 4 0 0 1 7 -3.5"/></svg>';
var GD_ICON_COPY = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15 V5 H15"/></svg>';
var GD_ICON_CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12 L10 17 L19 7"/></svg>';
var GD_ICON_X = '<svg viewBox="0 0 24 24"><path d="M6 6 L18 18"/><path d="M18 6 L6 18"/></svg>';
var GD_ICON_CROWN = '<svg viewBox="0 0 24 24" style="width:14px;height:14px;stroke:#ffb700;fill:#ffb700;"><path d="M3 18 L5 8 L9 12 L12 6 L15 12 L19 8 L21 18 Z"/></svg>';
var GD_ICON_STAR = '<svg viewBox="0 0 24 24" style="width:14px;height:14px;stroke:#9d7aff;fill:#9d7aff;"><path d="M12 2 L14.5 9 L22 9.5 L16 14 L18 21 L12 17 L6 21 L8 14 L2 9.5 L9.5 9 Z"/></svg>';
var GD_ICON_DOWN = '<svg viewBox="0 0 24 24"><path d="M12 5 V19"/><path d="M6 13 L12 19 L18 13"/></svg>';
var GD_ICON_MAIL = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7 L12 13 L21 7"/></svg>';
var GD_ICON_USERS = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20 c0 -3.5 3 -6 6.5 -6 s6.5 2.5 6.5 6"/><circle cx="17" cy="8" r="2.5"/><path d="M16 14 c2.5 0 5.5 1.5 5.5 5"/></svg>';

function gdApplyThemeToChat(theme) {
    var container = document.getElementById('gd-messages');
    if (!container) return;
    var classes = container.className.split(' ').filter(function(c) { return c.indexOf('gd-thm-') !== 0; });
    classes.push('gd-thm-' + (theme || 'default'));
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
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8 V13"/><circle cx="12" cy="16" r="0.5" fill="currentColor"/></svg></div><div class="gd-empty-title">Erreur</div></div>';
            return;
        }
        if (!data.messages || data.messages.length === 0) {
            container.innerHTML = '<div class="gd-empty"><div class="gd-empty-icon"><svg viewBox="0 0 24 24"><path d="M21 12 a8 8 0 0 1 -8 8 H7 l-4 3 V12 a8 8 0 0 1 8 -8 h2 a8 8 0 0 1 8 8 Z"/></svg></div><div class="gd-empty-title">Aucun message</div><div style="font-size:12px;color:var(--text-4);margin-top:6px;">Sois le premier à écrire !</div></div>';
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
    if (role === 'owner') roleBadge = '<span title="Créateur">' + GD_ICON_CROWN + '</span>';
    else if (role === 'admin') roleBadge = '<span title="Admin">' + GD_ICON_STAR + '</span>';
    let actions = '';
    if (canPromote) actions += '<button class="gd-action-btn primary" data-action="promote" data-user="' + u.id + '">' + GD_ICON_STAR + '</button>';
    if (canDemote) actions += '<button class="gd-action-btn" data-action="demote" data-user="' + u.id + '">' + GD_ICON_DOWN + '</button>';
    if (canManage) actions += '<button class="gd-action-btn danger" data-action="remove" data-user="' + u.id + '">' + GD_ICON_X + '</button>';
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
                if (res.ok) { showToast('Promu', 'success'); gdLoadMembers(); } else showToast(res.error || 'Erreur', 'error');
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
        return '<div class="gd-theme-dot thm-' + t + sel + '" data-theme="' + t + '" onclick="gdSelectTheme(\'' + t + '\')"></div>';
    }).join('');

    const inviteLink = window.location.origin + '/groups/join/' + (data.invite_code || '');

    const photoPreview = data.avatar
        ? '<img src="' + Sukima.escapeHtml(data.avatar) + '" alt="">'
        : gdInitials(data.name);

    container.innerHTML =
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">' + GD_ICON_CAM + '<span>Photo du groupe</span></div>' +
            '<div class="gd-photo-wrap">' +
                '<div class="gd-photo-preview thm-' + (data.theme || 'default') + '">' + photoPreview + '</div>' +
                '<div class="gd-photo-actions">' +
                    (canEdit ? '<label class="gd-action-btn primary gd-label-upload">' + (data.avatar ? 'Changer la photo' : 'Ajouter une photo') + '<input type="file" accept="image/*" style="display:none;" onchange="gdHandleAvatarFile(this)"></label>' : '') +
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
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">Mode d\'adhésion</div>' +
            '<div class="gd-setting-row">' +
                '<div>' +
                    '<div class="gd-setting-title">' + (data.join_mode === 'validation' ? GD_ICON_LOCK + '<span>Avec validation</span>' : GD_ICON_UNLOCK + '<span>Libre</span>') + '</div>' +
                    '<div class="gd-setting-desc">' + (data.join_mode === 'validation' ? 'Les admins valident' : 'Les membres peuvent ajouter') + '</div>' +
                '</div>' +
                (canEdit ? '<button class="gd-action-btn primary" onclick="gdToggleMode()">Changer</button>' : '') +
            '</div>' +
        '</div>' +
        '<div class="gd-setting">' +
            '<div class="gd-setting-label">' + GD_ICON_LINK + '<span>Lien d\'invitation</span></div>' +
            '<div class="gd-invite-code">' +
                '<input type="text" id="set-invite" value="' + Sukima.escapeHtml(inviteLink) + '" readonly>' +
                '<button class="gd-action-btn primary" onclick="gdCopyInvite()">' + GD_ICON_COPY + '</button>' +
            '</div>' +
        '</div>' +
        (canEdit ? '<div class="gd-setting"><button class="gd-action-btn primary" onclick="gdSaveSettings()" style="width:100%;padding:12px;">' + GD_ICON_SAVE + '<span style="margin-left:8px;">Enregistrer</span></button></div>' : '') +
        '<div class="gd-danger-zone">' +
            '<button class="gd-danger-btn leave" onclick="gdLeave()">' + GD_ICON_LEAVE + '<span>Quitter le groupe</span></button>' +
            (isOwner ? '<button class="gd-danger-btn delete" onclick="gdDelete()">' + GD_ICON_DELETE + '<span>Supprimer le groupe</span></button>' : '') +
        '</div>';

    gdSelectedTheme = data.theme || 'default';
}

function gdSelectTheme(t) {
    gdSelectedTheme = t;
    document.querySelectorAll('#gd-settings-content [data-theme]').forEach(function(d) {
        d.classList.toggle('selected', d.getAttribute('data-theme') === t);
    });
    gdApplyThemeToChat(t);
    var a = document.getElementById('gd-avatar');
    if (a && gdGroupData) {
        a.className = 'gd-avatar thm-' + t;
        if (gdGroupData.avatar) {
            a.innerHTML = '<img src="' + Sukima.escapeHtml(gdGroupData.avatar) + '" alt="">';
            if (gdIsAdminFallback()) a.innerHTML += '<div class="gd-avatar-cam">' + GD_ICON_CAM + '</div>';
        } else {
            var inner = gdInitials(gdGroupData.name);
            if (gdIsAdminFallback()) inner += '<div class="gd-avatar-cam">' + GD_ICON_CAM + '</div>';
            a.innerHTML = inner;
        }
    }
}

function gdCopyInvite() {
    var inp = document.getElementById('set-invite');
    if (!inp) return;
    inp.select();
    try { document.execCommand('copy'); showToast('Lien copié', 'success'); }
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
            showToast('Enregistré', 'success');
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
        if (res.group_deleted) showToast('Tu étais seul, groupe supprimé', 'success');
        else showToast('Tu as quitté le groupe', 'success');
        setTimeout(function(){ window.location.href='/groups'; }, 800);
    } else showToast(res.error || 'Erreur', 'error');
}

async function gdDelete() {
    if (!confirm('Supprimer ce groupe ?')) return;
    if (!confirm('Vraiment sûr ? Action irréversible.')) return;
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
            showToast('Photo mise à jour', 'success');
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
            showToast('Photo mise à jour', 'success');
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
