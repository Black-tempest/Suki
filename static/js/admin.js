let adminKey = sessionStorage.getItem('sukima_admin_key') || '';

function showLock() {
    document.getElementById('admin-lock').classList.remove('hidden');
    document.getElementById('admin-panel').classList.add('hidden');
}

function showPanel() {
    document.getElementById('admin-lock').classList.add('hidden');
    document.getElementById('admin-panel').classList.remove('hidden');
}

function showLockError(msg) {
    const err = document.getElementById('admin-lock-error');
    err.textContent = msg;
    err.classList.remove('hidden');
}

function hideLockError() {
    document.getElementById('admin-lock-error').classList.add('hidden');
}

async function tryUnlock() {
    const input = document.getElementById('admin-key-input');
    const btn = document.getElementById('admin-unlock-btn');
    const btnText = btn.querySelector('.btn-text');
    const key = input.value.trim();

    if (!key) {
        showLockError('Entre ta clé secrète.');
        return;
    }

    hideLockError();
    btn.disabled = true;
    if (btnText) btnText.textContent = 'Vérification...';

    try {
        const res = await fetch('/api/admin/auth', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + Sukima.token
            },
            body: JSON.stringify({ key: key })
        });

        const data = await res.json();

        if (data.ok) {
            adminKey = key;
            sessionStorage.setItem('sukima_admin_key', key);
            input.value = '';
            showPanel();
            loadStats();
            loadUsers();
        } else {
            showLockError(data.error || 'Clé incorrecte');
        }
    } catch (e) {
        showLockError('Erreur réseau');
    }

    btn.disabled = false;
    if (btnText) btnText.textContent = 'Déverrouiller';
}

async function checkWhoAmI() {
    try {
        const res = await fetch('/api/admin/whoami', {
            headers: { 'Authorization': 'Bearer ' + Sukima.token }
        });
        const data = await res.json();

        if (!data.ok || !data.is_owner_account) {
            document.querySelector('.admin-page').innerHTML =
                '<div class="admin-empty" style="padding:80px 20px;font-size:16px">Accès refusé. Tu n\'es pas le propriétaire.</div>';
            return false;
        }

        return true;
    } catch (e) {
        return false;
    }
}

async function adminFetch(path, options) {
    options = options || {};
    const headers = options.headers || {};
    headers['Authorization'] = 'Bearer ' + Sukima.token;
    headers['X-Owner-Key'] = adminKey;
    if (options.body && typeof options.body === 'object') {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(options.body);
    }
    options.headers = headers;

    const res = await fetch(path, options);
    const data = await res.json();
    return data;
}

async function loadStats() {
    try {
        const data = await adminFetch('/api/admin/stats');
        if (!data.ok) return;
        const s = data.stats;
        document.getElementById('stat-users').textContent = s.users;
        document.getElementById('stat-verified').textContent = s.verified;
        document.getElementById('stat-posts').textContent = s.posts;
        document.getElementById('stat-groups').textContent = s.groups;
        document.getElementById('stat-messages').textContent = s.messages;
        document.getElementById('stat-stories').textContent = s.stories;
    } catch (e) {}
}

async function loadUsers(search) {
    const container = document.getElementById('admin-users');
    container.innerHTML = '<div class="admin-empty">Chargement...</div>';

    try {
        let url = '/api/admin/users';
        if (search) url += '?search=' + encodeURIComponent(search);

        const data = await adminFetch(url);
        if (!data.ok) {
            container.innerHTML = '<div class="admin-empty">Erreur : ' + (data.error || 'inconnue') + '</div>';
            return;
        }

        if (data.users.length === 0) {
            container.innerHTML = '<div class="admin-empty">Aucun utilisateur</div>';
            return;
        }

        container.innerHTML = data.users.map(userRowHtml).join('');
        attachUserHandlers();
    } catch (e) {
        container.innerHTML = '<div class="admin-empty">Erreur réseau</div>';
    }
}

function userRowHtml(u) {
    const verified = u.verified == 1;

    const verifiedBadge = verified
        ? '<span class="admin-badge-verified">' +
            '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
            '<path fill="#ffb700" d="M12 1 L14 9 L21.5 6.5 L16 12 L21.5 17.5 L14 15 L12 23 L10 15 L2.5 17.5 L8 12 L2.5 6.5 L10 9 Z"/>' +
            '</svg></span>'
        : '';

    const verifyBtn = verified
        ? '<button class="admin-btn admin-btn-unverify" data-action="unverify" data-id="' + u.id + '">Retirer</button>'
        : '<button class="admin-btn admin-btn-verify" data-action="verify" data-id="' + u.id + '">Vérifier</button>';

    const revokeBtnSvg = '<svg viewBox="0 0 24 24"><path d="M9 21 H4 V3 H9"/><path d="M16 17 L21 12 L16 7"/><path d="M21 12 H9"/></svg>';

    return `
        <div class="admin-user" data-user-id="${u.id}">
            <div class="admin-user-info">
                <div class="admin-user-name">
                    ${Sukima.escapeHtml(u.display_name || u.username)}
                    ${verifiedBadge}
                </div>
                <div class="admin-user-sub">@${Sukima.escapeHtml(u.username)} · ${Sukima.escapeHtml(u.email)}</div>
            </div>
            <div class="admin-user-actions">
                ${verifyBtn}
                <button class="admin-btn admin-btn-revoke" data-action="revoke" data-id="${u.id}" title="Déconnecter les sessions">${revokeBtnSvg}</button>
            </div>
        </div>
    `;
}

function attachUserHandlers() {
    document.querySelectorAll('#admin-users .admin-btn').forEach(function (btn) {
        btn.addEventListener('click', async function () {
            const action = btn.getAttribute('data-action');
            const userId = btn.getAttribute('data-id');

            if (action === 'verify' || action === 'unverify') {
                const verify = action === 'verify';
                btn.disabled = true;
                const oldText = btn.textContent;
                btn.textContent = '...';

                try {
                    const res = await adminFetch('/api/admin/verify/' + userId, {
                        method: 'POST',
                        body: { verified: verify }
                    });

                    if (res.ok) {
                        showToast(verify ? 'Utilisateur vérifié' : 'Vérification retirée', 'success');
                        loadUsers(document.getElementById('admin-search').value.trim());
                        loadStats();
                    } else {
                        showToast(res.error || 'Erreur', 'error');
                        btn.disabled = false;
                        btn.textContent = oldText;
                    }
                } catch (e) {
                    showToast('Erreur réseau', 'error');
                    btn.disabled = false;
                    btn.textContent = oldText;
                }
            }

            if (action === 'revoke') {
                if (!confirm('Déconnecter toutes les sessions de cet utilisateur ?')) return;
                try {
                    const res = await adminFetch('/api/admin/user/' + userId + '/revoke', { method: 'POST' });
                    if (res.ok) {
                        showToast('Sessions révoquées', 'success');
                    } else {
                        showToast(res.error || 'Erreur', 'error');
                    }
                } catch (e) {
                    showToast('Erreur réseau', 'error');
                }
            }
        });
    });
}

function initSearch() {
    const input = document.getElementById('admin-search');
    if (!input) return;

    let t = null;
    input.addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () {
            loadUsers(input.value.trim());
        }, 400);
    });
}

function initLock() {
    const btn = document.getElementById('admin-unlock-btn');
    const input = document.getElementById('admin-key-input');
    const lockAgain = document.getElementById('admin-lock-again');

    if (btn) btn.addEventListener('click', tryUnlock);
    if (input) {
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') tryUnlock();
        });
    }

    if (lockAgain) {
        lockAgain.addEventListener('click', function () {
            adminKey = '';
            sessionStorage.removeItem('sukima_admin_key');
            showLock();
        });
    }
}

document.addEventListener('DOMContentLoaded', async function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }

    const ok = await checkWhoAmI();
    if (!ok) return;

    initLock();

    if (adminKey) {
        try {
            const res = await adminFetch('/api/admin/stats');
            if (res.ok) {
                showPanel();
                loadStats();
                loadUsers();
                initSearch();
                return;
            }
        } catch (e) {}
        adminKey = '';
        sessionStorage.removeItem('sukima_admin_key');
    }

    showLock();
    initSearch();
});
