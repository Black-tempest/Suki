let socket = null;
let currentChatUser = null;
let currentChatType = 'private';
let currentGroupId = null;
let typingTimeout = null;

function verifiedBadgeHtml(verified, size) {
    if (!verified) return '';
    const cls = 'suk-verified-inline' + (size ? ' ' + size : '');
    return '<span class="' + cls + '">' +
        '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path fill="#ffb700" d="M12 2 L14 8.5 L20.7 7 L16 12 L20.7 17 L14 15.5 L12 22 L10 15.5 L3.3 17 L8 12 L3.3 7 L10 8.5 Z"/>' +
        '</svg></span>';
}

function messageHtml(msg, isMe) {
    const cls = isMe ? 'message me' : 'message';
    return `
        <div class="${cls}" data-msg-id="${msg.id}">
            <div class="message-bubble">${Sukima.escapeHtml(msg.content)}</div>
            <span class="message-time">${Sukima.timeAgo(msg.created_at)}</span>
        </div>
    `;
}

function conversationHtml(conv) {
    const u = conv.user || {};
    const last = conv.last_message || {};
    const unread = conv.unread || 0;
    const active = currentChatUser && currentChatUser.id === u.id ? 'active' : '';
    const unreadClass = unread > 0 ? 'unread' : '';

    const unreadBadge = unread > 0
        ? '<span class="unread-badge">' + (unread > 99 ? '99+' : unread) + '</span>'
        : '';

    return `
        <div class="conversation ${active} ${unreadClass}" data-user-id="${u.id}">
            <div class="conversation-avatar-wrap">
                <img class="avatar" src="${Sukima.avatarUrl(u)}" alt="">
                <div class="conversation-online-dot"></div>
            </div>
            <div class="conversation-info">
                <div class="conversation-name">
                    ${Sukima.escapeHtml(u.display_name || u.username)}
                    ${verifiedBadgeHtml(u.verified, 'sm')}
                </div>
                <div class="conversation-last">${Sukima.escapeHtml(last.content || 'Nouvelle conversation')}</div>
            </div>
            <div class="conversation-meta">
                <div class="conversation-time">${Sukima.timeAgo(last.created_at)}</div>
                ${unreadBadge}
            </div>
        </div>
    `;
}

function groupChatHtml(group) {
    const active = currentGroupId && currentGroupId === group.id ? 'active' : '';
    return `
        <div class="conversation ${active}" data-group-id="${group.id}">
            <div class="conversation-avatar-group">👥</div>
            <div class="conversation-info">
                <div class="conversation-name">${Sukima.escapeHtml(group.name)}</div>
                <div class="conversation-last">${group.members_count} membres</div>
            </div>
        </div>
    `;
}

async function loadConversations() {
    const container = document.getElementById('conversations-list');
    if (!container) return;

    try {
        const data = await Sukima.get('/api/chat/conversations');
        if (!data.ok || data.conversations.length === 0) {
            container.innerHTML = `
                <div class="empty-mini">
                    <div class="empty-mini-icon">💬</div>
                    <div>Aucune conversation</div>
                </div>
            `;
            return;
        }
        container.innerHTML = data.conversations.map(conversationHtml).join('');

        container.querySelectorAll('.conversation').forEach(function (el) {
            el.addEventListener('click', function () {
                const uid = parseInt(el.getAttribute('data-user-id'));
                openPrivateChat(uid);
            });
        });
    } catch (e) {
        container.innerHTML = '<div class="loader-small">Erreur</div>';
    }
}

async function loadGroupsForChat() {
    const container = document.getElementById('groups-chat-list');
    if (!container) return;

    try {
        const data = await Sukima.get('/api/groups?mine=1');
        if (!data.ok || data.groups.length === 0) {
            container.innerHTML = `
                <div class="empty-mini">
                    <div class="empty-mini-icon">👥</div>
                    <div>Aucun groupe rejoint</div>
                </div>
            `;
            return;
        }
        container.innerHTML = data.groups.map(groupChatHtml).join('');

        container.querySelectorAll('.conversation').forEach(function (el) {
            el.addEventListener('click', function () {
                const gid = parseInt(el.getAttribute('data-group-id'));
                openGroupChat(gid);
            });
        });
    } catch (e) {
        container.innerHTML = '<div class="loader-small">Erreur</div>';
    }
}

async function openPrivateChat(userId) {
    currentChatType = 'private';
    currentGroupId = null;

    try {
        const data = await Sukima.get('/api/chat/with/' + userId);
        if (!data.ok) {
            showToast('Erreur de chargement', 'error');
            return;
        }

        currentChatUser = data.user;

        document.getElementById('chat-empty').classList.add('hidden');
        document.getElementById('chat-window').classList.remove('hidden');

        document.getElementById('chat-header-avatar').src = Sukima.avatarUrl(currentChatUser);

        const nameEl = document.getElementById('chat-header-name');
        nameEl.innerHTML = Sukima.escapeHtml(currentChatUser.display_name || currentChatUser.username) +
            verifiedBadgeHtml(currentChatUser.verified);

        document.getElementById('chat-header-status').textContent = 'Actif récemment';

        const container = document.getElementById('messages-container');
        if (data.messages.length === 0) {
            container.innerHTML = '<div class="loader-small">Aucun message. Dis bonjour !</div>';
        } else {
            container.innerHTML = data.messages.map(function (m) {
                return messageHtml(m, m.from_user === Sukima.user.id);
            }).join('');
        }

        container.scrollTop = container.scrollHeight;

        document.querySelectorAll('.conversation').forEach(function (el) {
            el.classList.remove('active');
            if (parseInt(el.getAttribute('data-user-id')) === userId) {
                el.classList.add('active');
            }
        });

        if (window.innerWidth <= 800) {
            document.getElementById('chat-sidebar').classList.add('mobile-hidden');
            document.getElementById('chat-main').classList.remove('mobile-hidden');
        }

        Sukima.updateNavBadges();
    } catch (e) {
        showToast('Erreur réseau', 'error');
    }
}

async function openGroupChat(groupId) {
    currentChatType = 'group';
    currentGroupId = groupId;
    currentChatUser = null;

    try {
        const gInfo = await Sukima.get('/api/groups/' + groupId);
        if (!gInfo.ok) {
            showToast('Erreur', 'error');
            return;
        }

        const group = gInfo.group;

        document.getElementById('chat-empty').classList.add('hidden');
        document.getElementById('chat-window').classList.remove('hidden');

        const avatarEl = document.getElementById('chat-header-avatar');
        avatarEl.src = 'data:image/svg+xml,' + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
            '<rect fill="#7c5cff" width="100" height="100"/>' +
            '<text x="50" y="66" font-size="50" text-anchor="middle" fill="white" font-family="Arial">👥</text>' +
            '</svg>'
        );

        const nameEl = document.getElementById('chat-header-name');
        nameEl.innerHTML = Sukima.escapeHtml(group.name);

        document.getElementById('chat-header-status').textContent = group.members_count + ' membres';

        if (socket) {
            socket.emit('join_group', { group_id: groupId });
        }

        const data = await Sukima.get('/api/groups/' + groupId + '/messages?limit=100');
        const container = document.getElementById('messages-container');
        if (data.ok && data.messages.length === 0) {
            container.innerHTML = '<div class="loader-small">Aucun message. Sois le premier !</div>';
        } else if (data.ok) {
            container.innerHTML = data.messages.map(function (m) {
                return messageHtml(m, m.user_id === Sukima.user.id);
            }).join('');
        }

        container.scrollTop = container.scrollHeight;

        document.querySelectorAll('.conversation').forEach(function (el) {
            el.classList.remove('active');
            if (parseInt(el.getAttribute('data-group-id')) === groupId) {
                el.classList.add('active');
            }
        });

        if (window.innerWidth <= 800) {
            document.getElementById('chat-sidebar').classList.add('mobile-hidden');
            document.getElementById('chat-main').classList.remove('mobile-hidden');
        }
    } catch (e) {
        showToast('Erreur réseau', 'error');
    }
}

function appendMessage(msg) {
    const container = document.getElementById('messages-container');
    if (!container) return;

    let isMe, isCurrent;

    if (currentChatType === 'private') {
        isMe = msg.from_user === Sukima.user.id;
        isCurrent = currentChatUser && (
            (isMe && msg.to_user === currentChatUser.id) ||
            (!isMe && msg.from_user === currentChatUser.id)
        );
    } else {
        isMe = msg.user_id === Sukima.user.id;
        isCurrent = currentGroupId && msg.group_id === currentGroupId;
    }

    if (!isCurrent) return;
    if (container.querySelector('[data-msg-id="' + msg.id + '"]')) return;

    const emptyLoader = container.querySelector('.loader-small');
    if (emptyLoader) emptyLoader.remove();

    container.insertAdjacentHTML('beforeend', messageHtml(msg, isMe));
    container.scrollTop = container.scrollHeight;
}

function initSocket() {
    if (!window.io) {
        console.warn('SocketIO not loaded');
        return;
    }

    socket = io({
        auth: { token: Sukima.token }
    });

    socket.on('connect', function () {
        console.log('[Socket] connected');
    });

    socket.on('private_message', function (data) {
        appendMessage(data.message);
        loadConversations();
        Sukima.updateNavBadges();
    });

    socket.on('private_message_sent', function (data) {
        appendMessage(data.message);
        loadConversations();
    });

    socket.on('group_message', function (data) {
        appendMessage(data.message);
    });

    socket.on('typing', function (data) {
        const indicator = document.getElementById('typing-indicator');
        if (!indicator) return;

        let show = false;

        if (data.type === 'private' && currentChatType === 'private' && currentChatUser) {
            if (data.from_user === currentChatUser.id) show = true;
        } else if (data.type === 'group' && currentChatType === 'group') {
            if (data.group_id === currentGroupId && data.from_user !== Sukima.user.id) show = true;
        }

        if (show) {
            indicator.classList.remove('hidden');
            clearTimeout(typingTimeout);
            typingTimeout = setTimeout(function () {
                indicator.classList.add('hidden');
            }, 2000);
        }
    });

    socket.on('disconnect', function () {
        console.log('[Socket] disconnected');
    });
}

function initMessageForm() {
    const form = document.getElementById('message-form');
    const input = document.getElementById('message-input');
    if (!form || !input) return;

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!socket) return;

        const content = input.value.trim();
        if (!content) return;

        if (currentChatType === 'private' && currentChatUser) {
            socket.emit('private_message', {
                to_user: currentChatUser.id,
                content: content
            });
        } else if (currentChatType === 'group' && currentGroupId) {
            socket.emit('group_message', {
                group_id: currentGroupId,
                content: content
            });
        }

        input.value = '';
    });

    input.addEventListener('input', function () {
        if (!socket) return;

        if (currentChatType === 'private' && currentChatUser) {
            socket.emit('typing', {
                type: 'private',
                to_user: currentChatUser.id
            });
        } else if (currentChatType === 'group' && currentGroupId) {
            socket.emit('typing', {
                type: 'group',
                group_id: currentGroupId
            });
        }
    });
}

function initSearch() {
    const input = document.getElementById('chat-search-input');
    const results = document.getElementById('chat-search-results');
    if (!input || !results) return;

    let searchTimeout = null;

    input.addEventListener('input', function () {
        clearTimeout(searchTimeout);
        const q = input.value.trim();

        if (!q) {
            results.classList.add('hidden');
            return;
        }

        searchTimeout = setTimeout(async function () {
            try {
                const data = await Sukima.get('/api/search/users?q=' + encodeURIComponent(q));
                if (!data.ok || data.users.length === 0) {
                    results.innerHTML = '<div class="loader-small">Aucun résultat</div>';
                    results.classList.remove('hidden');
                    return;
                }

                results.innerHTML = data.users.map(function (u) {
                    return `
                        <div class="search-result" data-user-id="${u.id}">
                            <img class="avatar" src="${Sukima.avatarUrl(u)}" alt="">
                            <div class="suggestion-info">
                                <div class="suggestion-name">
                                    ${Sukima.escapeHtml(u.display_name || u.username)}
                                    ${verifiedBadgeHtml(u.verified, 'sm')}
                                </div>
                                <div class="suggestion-username">@${Sukima.escapeHtml(u.username)}</div>
                            </div>
                        </div>
                    `;
                }).join('');

                results.classList.remove('hidden');

                results.querySelectorAll('.search-result').forEach(function (el) {
                    el.addEventListener('click', function () {
                        const uid = parseInt(el.getAttribute('data-user-id'));
                        results.classList.add('hidden');
                        input.value = '';
                        openPrivateChat(uid);
                    });
                });
            } catch (e) {}
        }, 300);
    });

    document.addEventListener('click', function (e) {
        if (!input.contains(e.target) && !results.contains(e.target)) {
            results.classList.add('hidden');
        }
    });
}

function initTabs() {
    document.querySelectorAll('.chat-tab').forEach(function (btn) {
        btn.addEventListener('click', function () {
            document.querySelectorAll('.chat-tab').forEach(function (b) {
                b.classList.remove('active');
            });
            btn.classList.add('active');

            const tab = btn.getAttribute('data-tab');
            const convList = document.getElementById('conversations-list');
            const groupList = document.getElementById('groups-chat-list');

            if (tab === 'conversations') {
                convList.classList.remove('hidden');
                groupList.classList.add('hidden');
                loadConversations();
            } else {
                convList.classList.add('hidden');
                groupList.classList.remove('hidden');
                loadGroupsForChat();
            }
        });
    });
}

function initBackButton() {
    const btn = document.getElementById('chat-back-btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
        document.getElementById('chat-window').classList.add('hidden');
        document.getElementById('chat-empty').classList.remove('hidden');
        document.getElementById('chat-sidebar').classList.remove('mobile-hidden');
        document.getElementById('chat-main').classList.add('mobile-hidden');
        currentChatUser = null;
        currentGroupId = null;
    });
}

function initViewProfile() {
    const btn = document.getElementById('chat-view-profile');
    if (!btn) return;
    btn.addEventListener('click', function () {
        if (currentChatUser) {
            window.location.href = '/profile/' + currentChatUser.username;
        } else if (currentGroupId) {
            window.location.href = '/groups/' + currentGroupId;
        }
    });
}

async function loadChatStories() {
    const container = document.getElementById('chat-stories');
    if (!container) return;

    try {
        const data = await Sukima.get('/api/stories');
        if (!data.ok) return;

        container.querySelectorAll('.chat-story-item:not(#chat-story-add)').forEach(function (el) {
            el.remove();
        });

        const stories = (data.stories || []).slice(0, 15);

        stories.forEach(function (group) {
            const u = group.user || {};
            const name = u.display_name || u.username;
            const ringStyle = group.viewed ? 'style="background:var(--border-light)"' : '';

            const div = document.createElement('div');
            div.className = 'chat-story-item';
            div.innerHTML = `
                <div class="chat-story-ring" ${ringStyle}>
                    <div class="chat-story-thumb">
                        <img src="${Sukima.avatarUrl(u)}" alt="">
                    </div>
                </div>
                <div class="chat-story-name">${Sukima.escapeHtml(name)}</div>
            `;
            container.appendChild(div);
        });

        const avatar = document.getElementById('chat-story-add-avatar');
        if (avatar && Sukima.user) {
            avatar.src = Sukima.avatarUrl(Sukima.user);
        }
    } catch (e) {}
}

document.addEventListener('DOMContentLoaded', function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }

    loadConversations();
    loadChatStories();
    initSocket();
    initMessageForm();
    initSearch();
    initTabs();
    initBackButton();
    initViewProfile();

    if (window.innerWidth <= 800) {
        document.getElementById('chat-main').classList.add('mobile-hidden');
    }

    const params = new URLSearchParams(window.location.search);
    const userId = params.get('user');
    if (userId) {
        openPrivateChat(parseInt(userId));
    }
});
