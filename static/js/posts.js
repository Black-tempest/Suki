let currentFilter = 'all';

function postCardHtml(post) {
    const author = post.author || {};
    const avatar = Sukima.avatarUrl(author);
    const liked = post.liked ? 'liked' : '';
    const likeIcon = post.liked ? '❤️' : '🤍';

    let mediaHtml = '';
    if (post.media_url) {
        if (post.media_type === 'video') {
            mediaHtml = `<video class="post-card-media" controls preload="metadata" src="${Sukima.escapeHtml(post.media_url)}"></video>`;
        } else {
            mediaHtml = `<img class="post-card-media" src="${Sukima.escapeHtml(post.media_url)}" alt="">`;
        }
    } else if (post.image) {
        mediaHtml = `<img class="post-card-media" src="${Sukima.escapeHtml(post.image)}" alt="">`;
    }

    const content = post.content
        ? `<div class="post-card-content">${Sukima.escapeHtml(post.content)}</div>`
        : '';

    return `
        <div class="post-card" data-post-id="${post.id}">
            <div class="post-card-header">
                <a href="/profile/${Sukima.escapeHtml(author.username)}" class="post-card-author">
                    <img class="avatar avatar-sm" src="${avatar}" alt="">
                    <div class="post-card-author-info">
                        <div class="post-card-author-name">${Sukima.escapeHtml(author.display_name || author.username)}</div>
                        <div class="post-card-author-time">${Sukima.timeAgo(post.created_at)}</div>
                    </div>
                </a>
            </div>
            ${mediaHtml}
            ${content}
            <div class="post-card-footer">
                <button class="post-action ${liked}" data-action="like">
                    <span>${likeIcon}</span>
                    <span class="like-count">${post.likes_count || 0}</span>
                </button>
                <button class="post-action" data-action="comment">
                    <span>💬</span>
                    <span>${post.comments_count || 0}</span>
                </button>
            </div>
        </div>
    `;
}

async function loadPosts() {
    const container = document.getElementById('posts-container');
    if (!container) return;

    container.innerHTML = '<div class="loader">Chargement...</div>';

    let url = '/api/posts?limit=30';
    if (currentFilter === 'image') url += '&media_type=image';
    else if (currentFilter === 'video') url += '&media_type=video';

    try {
        const data = await Sukima.get(url);
        if (!data.ok) {
            container.innerHTML = '<div class="empty-state">❌ Erreur de chargement</div>';
            return;
        }
        if (data.posts.length === 0) {
            const label = currentFilter === 'all' ? 'publications' : (currentFilter === 'image' ? 'photos' : 'vidéos');
            container.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1">
                    <div class="empty-icon">📭</div>
                    <div class="empty-title">Aucune ${label}</div>
                    <div class="empty-sub">Sois le premier à en publier !</div>
                </div>
            `;
            return;
        }
        container.innerHTML = data.posts.map(postCardHtml).join('');
        attachPostHandlers();
    } catch (e) {
        container.innerHTML = '<div class="empty-state">❌ Erreur réseau</div>';
    }
}

function attachPostHandlers() {
    document.querySelectorAll('.post-card').forEach(function (card) {
        const postId = card.getAttribute('data-post-id');

        const likeBtn = card.querySelector('[data-action="like"]');
        if (likeBtn) {
            likeBtn.addEventListener('click', async function (e) {
                e.preventDefault();
                e.stopPropagation();
                try {
                    const res = await Sukima.post('/api/posts/' + postId + '/like');
                    if (res.ok) {
                        if (res.liked) {
                            likeBtn.classList.add('liked');
                            likeBtn.querySelector('span:first-child').textContent = '❤️';
                        } else {
                            likeBtn.classList.remove('liked');
                            likeBtn.querySelector('span:first-child').textContent = '🤍';
                        }
                        likeBtn.querySelector('.like-count').textContent = res.count;
                    }
                } catch (e) {}
            });
        }

        const commentBtn = card.querySelector('[data-action="comment"]');
        if (commentBtn) {
            commentBtn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                window.location.href = '/feed#post-' + postId;
            });
        }
    });
}

function initTabs() {
    document.querySelectorAll('.posts-tabs .tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            document.querySelectorAll('.posts-tabs .tab-btn').forEach(function (b) {
                b.classList.remove('active');
            });
            btn.classList.add('active');
            currentFilter = btn.getAttribute('data-filter');
            loadPosts();
        });
    });
}

document.addEventListener('DOMContentLoaded', function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }
    initTabs();
    loadPosts();
});
