const Sukima = {
    token: null,
    user: null
};

Sukima.loadAuth = function () {
    this.token = localStorage.getItem('sukima_token');
    const u = localStorage.getItem('sukima_user');
    if (u) {
        try { this.user = JSON.parse(u); } catch (e) { this.user = null; }
    }
};

Sukima.saveAuth = function (token, user) {
    this.token = token;
    this.user = user;
    localStorage.setItem('sukima_token', token);
    localStorage.setItem('sukima_user', JSON.stringify(user));
};

Sukima.clearAuth = function () {
    this.token = null;
    this.user = null;
    localStorage.removeItem('sukima_token');
    localStorage.removeItem('sukima_user');
};

Sukima.isLoggedIn = function () {
    return !!this.token;
};

Sukima.api = async function (path, options) {
    options = options || {};
    const headers = options.headers || {};
    headers['Content-Type'] = 'application/json';
    if (this.token) {
        headers['Authorization'] = 'Bearer ' + this.token;
    }
    options.headers = headers;

    const res = await fetch(path, options);

    if (res.status === 401) {
        this.clearAuth();
        if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
            window.location.href = '/login';
        }
        throw new Error('Not authenticated');
    }

    const data = await res.json();
    return data;
};

Sukima.get = function (path) {
    return this.api(path, { method: 'GET' });
};

Sukima.post = function (path, body) {
    return this.api(path, {
        method: 'POST',
        body: JSON.stringify(body || {})
    });
};

Sukima.del = function (path) {
    return this.api(path, { method: 'DELETE' });
};

Sukima.upload = async function (file) {
    const formData = new FormData();
    formData.append('file', file);

    const headers = {};
    if (this.token) {
        headers['Authorization'] = 'Bearer ' + this.token;
    }

    const res = await fetch('/api/upload', {
        method: 'POST',
        headers: headers,
        body: formData
    });

    if (res.status === 401) {
        this.clearAuth();
        window.location.href = '/login';
        throw new Error('Not authenticated');
    }

    const data = await res.json();
    return data;
};

Sukima.avatarUrl = function (user) {
    if (!user) return '';
    if (user.avatar) return user.avatar;
    const seed = user.username || user.id || 'x';
    const hue = (String(seed).charCodeAt(0) * 37) % 360;
    const letter = (user.display_name || user.username || '?').charAt(0).toUpperCase();
    return 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="hsl(' + hue + ',70%,55%)"/>' +
        '<stop offset="100%" stop-color="hsl(' + ((hue + 40) % 360) + ',70%,45%)"/>' +
        '</linearGradient></defs>' +
        '<rect fill="url(#g)" width="100" height="100"/>' +
        '<text x="50" y="66" font-size="52" font-weight="700" text-anchor="middle" fill="white" font-family="Arial, sans-serif">' +
        letter +
        '</text></svg>'
    );
};

Sukima.timeAgo = function (ms) {
    if (!ms) return '';
    const s = Math.floor((Date.now() - ms) / 1000);
    if (s < 60) return 'à l\'instant';
    if (s < 3600) return Math.floor(s / 60) + 'min';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    if (s < 604800) return Math.floor(s / 86400) + 'j';
    const d = new Date(ms);
    return d.toLocaleDateString('fr-FR');
};

Sukima.escapeHtml = function (text) {
    if (text == null) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
};

Sukima.formatDate = function (ms) {
    if (!ms) return '';
    const d = new Date(ms);
    return d.toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });
};

Sukima.formatBytes = function (bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
};

Sukima.notifIcon = function (type) {
    if (type === 'like') return '❤️';
    if (type === 'comment') return '💬';
    if (type === 'follow') return '👤';
    if (type === 'message') return '✉️';
    if (type === 'group') return '👥';
    if (type === 'mention') return '📣';
    return '🔔';
};

window.showToast = function (message, type) {
    type = type || 'info';
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(function () {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s';
        setTimeout(function () {
            if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 300);
    }, 3000);
};

Sukima.updateNavBadges = async function () {
    if (!this.isLoggedIn()) return;

    try {
        const pm = await this.get('/api/chat/unread');
        const pmBadge = document.getElementById('unread-badge');
        if (pmBadge) {
            if (pm.ok && pm.count > 0) {
                pmBadge.textContent = pm.count > 99 ? '99+' : pm.count;
                pmBadge.classList.remove('hidden');
            } else {
                pmBadge.classList.add('hidden');
            }
        }
    } catch (e) {}

    try {
        const n = await this.get('/api/notifications/unread');
        const nBadge = document.getElementById('notif-badge');
        if (nBadge) {
            if (n.ok && n.count > 0) {
                nBadge.textContent = n.count > 99 ? '99+' : n.count;
                nBadge.classList.remove('hidden');
            } else {
                nBadge.classList.add('hidden');
            }
        }
    } catch (e) {}
};

Sukima.updateNavAvatar = function () {
    const img = document.getElementById('nav-avatar');
    if (img && this.user) {
        img.src = this.avatarUrl(this.user);
    }
};

Sukima.checkAdminAccess = async function () {
    const btn = document.getElementById('admin-nav-btn');
    if (!btn) return;

    try {
        const res = await fetch('/api/admin/whoami', {
            headers: { 'Authorization': 'Bearer ' + this.token }
        });
        const data = await res.json();

        if (data.ok && data.is_owner_account) {
            btn.classList.remove('hidden');
        } else {
            btn.classList.add('hidden');
        }
    } catch (e) {
        btn.classList.add('hidden');
    }
};

Sukima.setActiveNav = function () {
    const path = window.location.pathname;

    document.querySelectorAll('.bottomnav-link').forEach(function (link) {
        const href = link.getAttribute('href');
        if (!href) return;

        let active = false;
        if (href === '/feed' && (path === '/feed' || path === '/')) active = true;
        else if (href === '/profile' && (path === '/profile' || path.indexOf('/profile/') === 0)) active = true;
        else if (path === href) active = true;

        if (active) link.classList.add('active');
    });

    document.querySelectorAll('.sidebar-link').forEach(function (link) {
        const href = link.getAttribute('href');
        if (href && path.indexOf(href) === 0) {
            link.classList.add('active');
        }
    });
};

Sukima.initLogout = function () {
    const btn = document.getElementById('logout-btn');
    if (!btn) return;
    btn.addEventListener('click', async function () {
        try { await Sukima.post('/api/auth/logout'); } catch (e) {}
        Sukima.clearAuth();
        window.location.href = '/';
    });
};

Sukima.initSearch = function () {
    const openBtn = document.getElementById('nav-search-btn');
    const overlay = document.getElementById('nav-search-overlay');
    const closeBtn = document.getElementById('nav-search-close');
    const input = document.getElementById('nav-search-input');
    const results = document.getElementById('nav-search-results');

    if (!openBtn || !overlay) return;

    function open() {
        overlay.classList.remove('hidden');
        setTimeout(function () { input.focus(); }, 100);
    }

    function close() {
        overlay.classList.add('hidden');
        input.value = '';
        results.innerHTML = '';
    }

    openBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !overlay.classList.contains('hidden')) {
            close();
        }
    });

    let t = null;
    input.addEventListener('input', function () {
        clearTimeout(t);
        const q = input.value.trim();
        if (!q) {
            results.innerHTML = '';
            return;
        }

        t = setTimeout(async function () {
            try {
                const data = await Sukima.get('/api/search/users?q=' + encodeURIComponent(q));

                let html = '';

                if (data.ok && data.users.length > 0) {
                    html += '<div class="search-section-title">Utilisateurs</div>';
                    data.users.slice(0, 8).forEach(function (u) {
                        html += `
                            <a href="/profile/${Sukima.escapeHtml(u.username)}" class="search-item">
                                <img class="avatar" src="${Sukima.avatarUrl(u)}" alt="">
                                <div class="search-item-info">
                                    <div class="search-item-name">${Sukima.escapeHtml(u.display_name || u.username)}</div>
                                    <div class="search-item-sub">@${Sukima.escapeHtml(u.username)}</div>
                                </div>
                            </a>
                        `;
                    });
                }

                if (!html) {
                    html = '<div class="search-empty">Aucun résultat</div>';
                }

                results.innerHTML = html;
            } catch (e) {
                results.innerHTML = '<div class="search-empty">Erreur de recherche</div>';
            }
        }, 300);
    });
};

Sukima.initNotifications = function () {
    const btn = document.getElementById('notif-btn');
    const overlay = document.getElementById('notif-overlay');
    const closeBtn = document.getElementById('notif-close');
    const listEl = document.getElementById('notif-list');
    const markAllBtn = document.getElementById('notif-mark-all');

    if (!btn || !overlay || !listEl) return;

    async function loadNotifications() {
        listEl.innerHTML = '<div style="padding:40px 20px;text-align:center;color:#888;">Chargement...</div>';
        try {
            const data = await Sukima.get('/api/notifications');
            const list = (data && data.notifications) ? data.notifications : [];

            if (!list.length) {
                listEl.innerHTML = '<div style="padding:60px 20px;text-align:center;color:#888;">Aucune notification</div>';
                return;
            }

            listEl.innerHTML = list.map(function (n) {
                const unread = !n.is_read ? 'background:rgba(124,92,255,0.10);' : '';
                const icon = Sukima.notifIcon(n.type);
                const text = Sukima.escapeHtml(n.text || 'Nouvelle notification');
                const when = Sukima.timeAgo(n.created_at);

                let actionsHtml = '';
                if (n.type === 'friend_request' && n.ref_id) {
                    actionsHtml =
                        '<div style="display:flex;gap:8px;margin-top:10px;">' +
                            '<button class="notif-accept-btn" data-notif-id="' + n.id + '" data-from="' + n.ref_id + '" ' +
                            'style="flex:1;padding:8px;border-radius:8px;border:none;background:linear-gradient(135deg,#7c5cff,#00d9ff);color:#fff;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;">Accepter</button>' +
                            '<button class="notif-reject-btn" data-notif-id="' + n.id + '" data-from="' + n.ref_id + '" ' +
                            'style="flex:1;padding:8px;border-radius:8px;border:1px solid rgba(255,77,109,0.3);background:rgba(255,77,109,0.1);color:#ff8095;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;">Refuser</button>' +
                        '</div>';
                }

                return '' +
                    '<div class="notif-item" data-id="' + n.id + '" data-type="' + (n.type || '') + '" data-ref="' + (n.ref_id || '') + '" ' +
                    'style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.06);display:flex;gap:12px;align-items:flex-start;' + unread + '">' +
                        '<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--primary-2);">' + icon + '</div>' +
                        '<div style="flex:1;min-width:0;">' +
                            '<div style="font-size:14px;line-height:1.4;color:var(--text);">' + text + '</div>' +
                            '<div style="font-size:12px;color:var(--text-3);margin-top:4px;">' + when + '</div>' +
                            actionsHtml +
                        '</div>' +
                    '</div>';
            }).join('');

            // Handlers pour accepter/refuser
            listEl.querySelectorAll('.notif-accept-btn').forEach(function (btnA) {
                btnA.addEventListener('click', async function (e) {
                    e.stopPropagation();
                    const notifId = btnA.getAttribute('data-notif-id');
                    const fromUser = btnA.getAttribute('data-from');
                    btnA.disabled = true;
                    btnA.textContent = '...';

                    try {
                        // Trouver le request_id via /api/friends/status
                        const st = await Sukima.get('/api/friends/status/' + fromUser);
                        if (!st.ok || !st.request_id) {
                            showToast('Demande introuvable', 'error');
                            return;
                        }
                        const res = await Sukima.post('/api/friends/request/' + st.request_id + '/accept');
                        if (res.ok) {
                            showToast('Ami(e) ajouté(e)', 'success');
                            loadNotifications();
                            Sukima.updateNavBadges();
                        } else {
                            showToast(res.error || 'Erreur', 'error');
                        }
                    } catch (e) {
                        showToast('Erreur réseau', 'error');
                    }
                });
            });

            listEl.querySelectorAll('.notif-reject-btn').forEach(function (btnR) {
                btnR.addEventListener('click', async function (e) {
                    e.stopPropagation();
                    const fromUser = btnR.getAttribute('data-from');
                    btnR.disabled = true;
                    btnR.textContent = '...';

                    try {
                        const st = await Sukima.get('/api/friends/status/' + fromUser);
                        if (!st.ok || !st.request_id) {
                            showToast('Demande introuvable', 'error');
                            return;
                        }
                        const res = await Sukima.post('/api/friends/request/' + st.request_id + '/reject');
                        if (res.ok) {
                            showToast('Demande refusée', 'success');
                            loadNotifications();
                            Sukima.updateNavBadges();
                        } else {
                            showToast(res.error || 'Erreur', 'error');
                        }
                    } catch (e) {
                        showToast('Erreur réseau', 'error');
                    }
                });
            });

            // Clic sur une notif (sauf boutons)
            listEl.querySelectorAll('.notif-item').forEach(function (item) {
                item.addEventListener('click', function (e) {
                    if (e.target.classList.contains('notif-accept-btn') || e.target.classList.contains('notif-reject-btn')) return;
                    const type = item.getAttribute('data-type');
                    const ref = item.getAttribute('data-ref');
                    if ((type === 'follow' || type === 'friend_request' || type === 'friend_accepted') && ref) {
                        window.location.href = '/profile/' + ref;
                    } else if ((type === 'like' || type === 'comment' || type === 'mention') && ref) {
                        window.location.href = '/posts#' + ref;
                    } else if (type === 'message') {
                        window.location.href = '/chat';
                    } else if (type === 'group' && ref) {
                        window.location.href = '/groups/' + ref;
                    }
                });
            });

            // Auto-mark notifs lues après 2s
            setTimeout(async function () {
                try {
                    await Sukima.post('/api/notifications/read', {});
                    Sukima.updateNavBadges();
                } catch (e) {}
            }, 2000);

        } catch (e) {
            listEl.innerHTML = '<div style="padding:40px 20px;text-align:center;color:#f66;">Erreur de chargement</div>';
        }
    }

    function open() {
        overlay.style.display = 'flex';
        loadNotifications();
    }

    function close() {
        overlay.style.display = 'none';
    }

    btn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && overlay.style.display === 'flex') close();
    });

    if (markAllBtn) {
        markAllBtn.addEventListener('click', async function () {
            try {
                await Sukima.post('/api/notifications/read', {});
                Sukima.updateNavBadges();
                loadNotifications();
            } catch (e) {}
        });
    }
};

            listEl.innerHTML = list.map(function (n) {
                const unread = !n.is_read ? 'background:rgba(124,92,255,0.10);' : '';
                const icon = Sukima.notifIcon(n.type);
                const text = Sukima.escapeHtml(n.text || 'Nouvelle notification');
                const when = Sukima.timeAgo(n.created_at);
                return '' +
                    '<div class="notif-item" data-id="' + n.id + '" data-type="' + (n.type || '') + '" data-ref="' + (n.ref_id || '') + '" ' +
                    'style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.06);display:flex;gap:12px;align-items:flex-start;' + unread + 'cursor:pointer;">' +
                        '<div style="font-size:22px;line-height:1;flex-shrink:0;">' + icon + '</div>' +
                        '<div style="flex:1;min-width:0;">' +
                            '<div style="font-size:14px;line-height:1.4;color:#eaeaf2;">' + text + '</div>' +
                            '<div style="font-size:12px;color:#888;margin-top:4px;">' + when + '</div>' +
                        '</div>' +
                    '</div>';
            }).join('');

            listEl.querySelectorAll('.notif-item').forEach(function (item) {
                item.addEventListener('click', function () {
                    const type = item.getAttribute('data-type');
                    const ref = item.getAttribute('data-ref');
                    if (type === 'follow' && ref) {
                        window.location.href = '/profile/' + ref;
                    } else if ((type === 'like' || type === 'comment' || type === 'mention') && ref) {
                        window.location.href = '/posts#' + ref;
                    } else if (type === 'message') {
                        window.location.href = '/chat';
                    } else if (type === 'group' && ref) {
                        window.location.href = '/groups/' + ref;
                    }
                });
            });
        } catch (e) {
            listEl.innerHTML = '<div style="padding:40px 20px;text-align:center;color:#f66;">Erreur de chargement</div>';
        }
    }

    function open() {
        overlay.style.display = 'flex';
        loadNotifications();
    }

    function close() {
        overlay.style.display = 'none';
    }

    btn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && overlay.style.display === 'flex') close();
    });

    if (markAllBtn) {
        markAllBtn.addEventListener('click', async function () {
            try {
                await Sukima.post('/api/notifications/read', {});
                Sukima.updateNavBadges();
                loadNotifications();
            } catch (e) {}
        });
    }
};

Sukima.init = function () {
    this.loadAuth();
    this.setActiveNav();
    this.initLogout();
    this.initSearch();
    this.initNotifications();

    const topbar = document.getElementById('main-navbar');
    const bottomnav = document.getElementById('bottom-nav');
    const content = document.getElementById('main-content');

    if (this.isLoggedIn()) {
        if (topbar) topbar.classList.remove('hidden');
        if (bottomnav) bottomnav.classList.remove('hidden');
        if (content) {
            content.style.paddingTop = '64px';
            content.style.paddingBottom = '64px';
        }
        this.updateNavAvatar();
        this.updateNavBadges();
        this.checkAdminAccess();
        setInterval(function () { Sukima.updateNavBadges(); }, 30000);
    } else {
        if (content) {
            content.style.paddingTop = '0';
            content.style.paddingBottom = '0';
        }
    }
};

window.Nexa = Sukima;
window.Sukima = Sukima;

document.addEventListener('DOMContentLoaded', function () {
    Sukima.init();
});
