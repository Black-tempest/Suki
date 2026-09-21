function videoCardHtml(post) {
    const author = post.author || {};
    const avatar = Sukima.avatarUrl(author);
    const liked = post.liked ? 'liked' : '';
    const likeIcon = post.liked ? '❤️' : '🤍';

    return `
        <div class="video-card" data-post-id="${post.id}">
            <div class="video-thumbnail">
                <video
                    class="video-thumbnail-player"
                    src="${Sukima.escapeHtml(post.media_url)}"
                    preload="metadata"
                    muted
                ></video>
                <div class="video-play-overlay">
                    <div class="video-play-btn">▶</div>
                </div>
            </div>
            <div class="video-info">
                <div class="video-author">
                    <img class="avatar avatar-sm" src="${avatar}" alt="">
                    <div class="video-author-info">
                        <div class="video-author-name">${Sukima.escapeHtml(author.display_name || author.username)}</div>
                        <div class="video-author-time">${Sukima.timeAgo(post.created_at)}</div>
                    </div>
                </div>
                ${post.content ? `<div class="video-title">${Sukima.escapeHtml(post.content)}</div>` : ''}
                <div class="video-footer">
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
        </div>
    `;
}

async function loadVideos() {
    const container = document.getElementById('videos-container');
    if (!container) return;

    container.innerHTML = '<div class="loader">Chargement des vidéos...</div>';

    try {
        const data = await Sukima.get('/api/posts?limit=30&media_type=video');
        if (!data.ok) {
            container.innerHTML = '<div class="empty-state">❌ Erreur de chargement</div>';
            return;
        }
        if (data.posts.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1">
                    <div class="empty-icon">🎬</div>
                    <div class="empty-title">Aucune vidéo</div>
                    <div class="empty-sub">Sois le premier à en publier une !</div>
                </div>
            `;
            return;
        }
        container.innerHTML = data.posts.map(videoCardHtml).join('');
        attachVideoHandlers();
    } catch (e) {
        container.innerHTML = '<div class="empty-state">❌ Erreur réseau</div>';
    }
}

function attachVideoHandlers() {
    document.querySelectorAll('.video-card').forEach(function (card) {
        const postId = card.getAttribute('data-post-id');
        const video = card.querySelector('.video-thumbnail-player');
        const overlay = card.querySelector('.video-play-overlay');

        if (overlay && video) {
            overlay.addEventListener('click', function (e) {
                e.stopPropagation();
                openVideoModal(video.src);
            });
        }

        if (video) {
            video.addEventListener('click', function (e) {
                e.stopPropagation();
                openVideoModal(video.src);
            });
        }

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

function openVideoModal(src) {
    const existing = document.getElementById('video-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'video-modal';
    modal.className = 'video-modal-overlay';
    modal.innerHTML = `
        <div class="video-modal-content">
            <button class="video-modal-close" id="video-modal-close">✕</button>
            <video src="${src}" controls autoplay class="video-modal-player"></video>
        </div>
    `;

    document.body.appendChild(modal);

    const close = function () {
        modal.remove();
        document.removeEventListener('keydown', onKey);
    };

    const onKey = function (e) {
        if (e.key === 'Escape') close();
    };

    modal.querySelector('#video-modal-close').addEventListener('click', close);
    modal.addEventListener('click', function (e) {
        if (e.target === modal) close();
    });
    document.addEventListener('keydown', onKey);
}

document.addEventListener('DOMContentLoaded', function () {
    if (!Sukima.isLoggedIn()) {
        window.location.href = '/login';
        return;
    }
    loadVideos();
});
