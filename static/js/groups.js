alert('1. groups.js chargé');
window.addEventListener('error', function(e) { alert('ERREUR: ' + e.message + ' ligne ' + e.lineno); });

let selectedTheme = 'default';
let selectedAvatarUrl = null;
let selectedJoinMode = 'open';

function initials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

function groupAvatarHtml(group) {
    if (group.avatar) {
        return '<div class="group-avatar theme-' + (group.theme || 'default') + '">' +
            '<img src="' + Sukima.escapeHtml(group.avatar) + '" alt="">' +
            '</div>';
    }
    return '<div class="group-avatar theme-' + (group.theme || 'default') + '">' +
        initials(group.name) +
        '</div>';
}

function roleBadgeHtml(role) {
    if (role === 'owner') return '<span class="role-badge owner">👑 Créateur</span>';
    if (role === 'admin') return '<span class="role-badge admin">⭐ Admin</span>';
    return '';
}

function modeBadgeHtml(mode) {
    if (mode === 'validation') return '<span class="mode-badge">🔒 Validation</span>';
    return '<span class="mode-badge">🟢 Libre</span>';
}

function groupRowHtml(group) {
    return '' +
        '<div class="group-row" data-group-id="' + group.id + '">' +
            groupAvatarHtml(group) +
            '<div class="group-info">' +
                '<div class="group-name">' +
                    Sukima.escapeHtml(group.name) +
                    roleBadgeHtml(group.my_role) +
                    modeBadgeHtml(group.join_mode) +
                '</div>' +
                '<div class="group-desc">' +
                    Sukima.escapeHtml(group.description || 'Aucune description') +
                '</div>' +
                '<div class="group-meta">' +
                    '<span>👤 ' + group.members_count + ' membre' + (group.members_count > 1 ? 's' : '') + '</span>' +
                '</div>' +
            '</div>' +
        '</div>';
}

async function loadGroups() {
    const container = document.getElementById('groups-list');
    if (!container) { alert('Pas de container groups-list'); return; }

    container.innerHTML = '<div class="loader">Chargement...</div>';

    try {
        const data = await Sukima.get('/api/groups');
alert('6. API a répondu: ' + JSON.stringify(data).substring(0, 400));
if (!data.ok) {
            container.innerHTML = '<div class="empty-groups"><div class="empty-groups-icon">❌</div><div class="empty-groups-title">Erreur</div></div>';
            return;
        }
        if (!data.groups || data.groups.length === 0) {
            container.innerHTML = '' +
                '<div class="empty-groups">' +
                    '<div class="empty-groups-icon">👥</div>' +
                    '<div class="empty-groups-title">Aucun groupe</div>' +
                    '<div class="empty-groups-sub">Crée ton premier groupe ou demande à un ami de t\'ajouter au sien.</div>' +
                    '<button class="btn btn-primary" onclick="document.getElementById(\'create-group-btn\').click()">➕ Créer un groupe</button>' +
                '</div>';
            return;
        }

        container.innerHTML = data.groups.map(groupRowHtml).join('');
alert('7. Rendu fait. Container contient maintenant: ' + container.innerHTML.substring(0, 250));

        container.querySelectorAll('.group-row').forEach(function (row) {
            row.addEventListener('click', function () {
                const id = row.getAttribute('data-group-id');
                window.location.href = '/groups/' + id;
            });
        });
    } catch (e) {
        container.innerHTML = '<div class="empty-groups"><div class="empty-groups-icon">❌</div><div class="empty-groups-title">Erreur réseau</div></div>';
    }
}

function openModal() {
    document.getElementById('create-group-modal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeModal() {
    document.getElementById('create-group-modal').classList.add('hidden');
    document.body.style.overflow = '';
    resetForm();
}

function resetForm() {
    document.getElementById('group-name').value = '';
    document.getElementById('group-description').value = '';
    document.getElementById('create-error').classList.add('hidden');

    selectedTheme = 'default';
    selectedAvatarUrl = null;
    selectedJoinMode = 'open';

    const preview = document.getElementById('avatar-preview');
    preview.innerHTML = '👥';

    document.querySelectorAll('.theme-dot').forEach(function (dot) {
        dot.classList.toggle('selected', dot.getAttribute('data-theme') === 'default');
    });

    document.querySelectorAll('.mode-option').forEach(function (opt) {
        opt.classList.toggle('selected', opt.getAttribute('data-mode') === 'open');
    });
}

function initThemePicker() {
    document.querySelectorAll('.theme-dot').forEach(function (dot) {
        dot.addEventListener('click', function () {
            document.querySelectorAll('.theme-dot').forEach(function (d) {
                d.classList.remove('selected');
            });
            dot.classList.add('selected');
            selectedTheme = dot.getAttribute('data-theme');

            const preview = document.getElementById('avatar-preview');
            preview.className = 'avatar-preview theme-' + selectedTheme;
        });
    });
}

function initModePicker() {
    document.querySelectorAll('.mode-option').forEach(function (opt) {
        opt.addEventListener('click', function () {
            document.querySelectorAll('.mode-option').forEach(function (o) {
                o.classList.remove('selected');
            });
            opt.classList.add('selected');
            selectedJoinMode = opt.getAttribute('data-mode');
        });
    });
        }


function initAvatarUpload() {
    const preview = document.getElementById('avatar-preview');
    const input = document.getElementById('avatar-input');
    if (!preview || !input) return;

    preview.addEventListener('click', function () {
        input.click();
    });

    input.addEventListener('change', async function () {
        const file = input.files[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            if (typeof showToast === 'function') showToast('Fichier trop lourd (max 10 MB)', 'error');
            input.value = '';
            return;
        }

        if (typeof showToast === 'function') showToast('Upload...', 'info');

        try {
            const res = await Sukima.upload(file);
            if (!res.ok) {
                if (typeof showToast === 'function') showToast(res.error || 'Erreur upload', 'error');
                return;
            }

            selectedAvatarUrl = res.url;
            preview.innerHTML = '<img src="' + Sukima.escapeHtml(res.url) + '" alt="">';
            if (typeof showToast === 'function') showToast('Photo ajoutée ✅', 'success');
        } catch (e) {
            if (typeof showToast === 'function') showToast('Erreur réseau', 'error');
        }

        input.value = '';
    });
}

function initCreateForm() {
    const form = document.getElementById('submit-create');
    const nameInput = document.getElementById('group-name');
    const descInput = document.getElementById('group-description');
    const err = document.getElementById('create-error');

    if (!form) return;

    form.addEventListener('click', async function () {
        err.classList.add('hidden');

        const name = nameInput.value.trim();
        const description = descInput.value.trim();

        if (!name || name.length < 2) {
            err.textContent = 'Le nom doit faire au moins 2 caractères';
            err.classList.remove('hidden');
            return;
        }

        form.disabled = true;
        form.textContent = 'Création...';

        try {
            const res = await Sukima.post('/api/groups', {
                name: name,
                description: description,
                avatar: selectedAvatarUrl,
                theme: selectedTheme,
                join_mode: selectedJoinMode
            });

            if (res.ok) {
                if (typeof showToast === 'function') showToast('Groupe créé 🎉', 'success');
                closeModal();
                setTimeout(function () {
                    window.location.href = '/groups/' + res.group.id;
                }, 400);
            } else {
                err.textContent = res.error || 'Erreur';
                err.classList.remove('hidden');
            }
        } catch (e) {
            err.textContent = 'Erreur réseau';
            err.classList.remove('hidden');
        }

        form.disabled = false;
        form.textContent = 'Créer le groupe';
    });
}

function initModalOpeners() {
    const openBtn = document.getElementById('create-group-btn');
    const closeBtn = document.getElementById('close-create-modal');
    const cancelBtn = document.getElementById('cancel-create');
    const modal = document.getElementById('create-group-modal');

    if (openBtn) openBtn.addEventListener('click', openModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    if (modal) {
        modal.addEventListener('click', function (e) {
            if (e.target === modal) closeModal();
        });
    }
}

document.addEventListener('DOMContentLoaded', async function () {
    alert('2. DOMContentLoaded');
    if (!Sukima.isLoggedIn()) {
        alert('3. Pas connecté');
        window.location.href = '/login';
        return;
    }
    alert('4. Connecté, je charge les groupes');
    await loadGroups();
    alert('5. Chargé');
    initModalOpeners();
    initThemePicker();
    initModePicker();
    initAvatarUpload();
    initCreateForm();
});
