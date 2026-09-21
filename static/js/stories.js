let storiesData = [];
let currentUserIndex = 0;
let currentStoryIndex = 0;
let storyTimer = null;
let storyProgressInterval = null;
let storyPaused = false;

const STORY_DURATION = 5000;

function storyRingHtml(group, index) {
    const u = group.user || {};
    const avatar = Sukima.avatarUrl(u);
    const ringClass = group.viewed ? 'story-ring viewed' : 'story-ring';
    const isMine = Sukima.user && u.id === Sukima.user.id;
    const label = isMine ? 'Ma story' : (u.display_name || u.username);

    return `
        <div class="story-item" data-user-index="${index}">
            <div class="${ringClass}">
                <div class="story-thumb">
                    <img src="${avatar}" alt="">
                </div>
            </div>
            <div class="story-name">${Sukima.escapeHtml(label)}</div>
        </div>
    `;
}

async function loadStories() {
    const bar = document.getElementById('stories-bar');
    if (!bar) return;

    try {
        const data = await Sukima.get('/api/stories');
        if (!data.ok) return;

        storiesData = data.stories || [];

        const addBtn = document.getElementById('story-add-btn');
        bar.querySelectorAll('.story-item:not(.story-add)').forEach(function (el) {
            el.remove();
        });

        storiesData.forEach(function (group, index) {
            bar.insertAdjacentHTML('beforeend', storyRingHtml(group, index));
        });

        const avatar = document.getElementById('story-add-avatar');
        if (avatar && Sukima.user) {
            avatar.src = Sukima.avatarUrl(Sukima.user);
        }

        bar.querySelectorAll('.story-item:not(.story-add)').forEach(function (el) {
            el.addEventListener('click', function () {
                const index = parseInt(el.getAttribute('data-user-index'));
                openStoryViewer(index);
            });
        });
    } catch (e) {
        console.error('Load stories error:', e);
    }
}

function openStoryViewer(userIndex) {
    if (userIndex < 0 || userIndex >= storiesData.length) return;

    currentUserIndex = userIndex;
    currentStoryIndex = 0;

    const viewer = document.getElementById('story-viewer');
    if (!viewer) return;

    viewer.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    showStory();
}

function showStory() {
    const group = storiesData[currentUserIndex];
    if (!group) return closeStoryViewer();

    const story = group.stories[currentStoryIndex];
    if (!story) {
        return nextUser();
    }

    const avatar = document.getElementById('story-viewer-avatar');
    const name = document.getElementById('story-viewer-name');
    const time = document.getElementById('story-viewer-time');
    const media = document.getElementById('story-viewer-media');
    const caption = document.getElementById('story-viewer-caption');

    if (avatar) avatar.src = Sukima.avatarUrl(group.user);
    if (name) name.textContent = group.user.display_name || group.user.username;
    if (time) time.textContent = Sukima.timeAgo(story.created_at);

    if (media) {
        media.innerHTML = '';
        if (story.media_type === 'video') {
            const video = document.createElement('video');
            video.src = story.media_url;
            video.autoplay = true;
            video.playsInline = true;
            video.controls = false;
            video.className = 'story-viewer-video';
            video.onended = function () { nextStory(); };
            media.appendChild(video);
        } else {
            const img = document.createElement('img');
            img.src = story.media_url;
            img.className = 'story-viewer-img';
            img.alt = '';
            media.appendChild(img);
        }
    }

    if (caption) {
        if (story.caption) {
            caption.textContent = story.caption;
            caption.classList.remove('hidden');
        } else {
            caption.classList.add('hidden');
        }
    }

    markStoryViewed(story.id);

    resetProgressBar();
    startStoryTimer(story.media_type === 'video' ? 15000 : STORY_DURATION);
}

function markStoryViewed(storyId) {
    Sukima.post('/api/stories/' + storyId + '/view').catch(function () {});

    const group = storiesData[currentUserIndex];
    if (group) {
        const story = group.stories.find(function (s) { return s.id === storyId; });
        if (story) story.viewed = true;
    }
}

function resetProgressBar() {
    const fill = document.getElementById('story-progress-fill');
    if (!fill) return;
    fill.style.transition = 'none';
    fill.style.width = '0%';

    setTimeout(function () {
        fill.style.transition = 'width ' + (STORY_DURATION / 1000) + 's linear';
    }, 20);
}

function startStoryTimer(duration) {
    clearTimeout(storyTimer);
    clearInterval(storyProgressInterval);

    const fill = document.getElementById('story-progress-fill');
    if (!fill) return;

    fill.style.transition = 'none';
    fill.style.width = '0%';
    void fill.offsetWidth;
    fill.style.transition = 'width ' + (duration / 1000) + 's linear';
    fill.style.width = '100%';

    storyTimer = setTimeout(function () {
        nextStory();
    }, duration);
}

function pauseStory() {
    if (storyPaused) return;
    storyPaused = true;

    const fill = document.getElementById('story-progress-fill');
    if (fill) {
        const computed = getComputedStyle(fill).width;
        const parent = fill.parentElement;
        const parentWidth = parent ? parent.offsetWidth : 1;
        const percent = (parseFloat(computed) / parentWidth) * 100;
        fill.style.transition = 'none';
        fill.style.width = percent + '%';
    }

    clearTimeout(storyTimer);
}

function resumeStory() {
    if (!storyPaused) return;
    storyPaused = false;

    const group = storiesData[currentUserIndex];
    if (!group) return;
    const story = group.stories[currentStoryIndex];
    if (!story) return;

    const fill = document.getElementById('story-progress-fill');
    if (!fill) return;

    const computed = getComputedStyle(fill).width;
    const parent = fill.parentElement;
    const parentWidth = parent ? parent.offsetWidth : 1;
    const percent = (parseFloat(computed) / parentWidth) * 100;
    const remaining = (100 - percent) / 100;
    const duration = (story.media_type === 'video' ? 15000 : STORY_DURATION) * remaining;

    fill.style.transition = 'width ' + (duration / 1000) + 's linear';
    fill.style.width = '100%';

    clearTimeout(storyTimer);
    storyTimer = setTimeout(function () {
        nextStory();
    }, duration);
}

function nextStory() {
    const group = storiesData[currentUserIndex];
    if (!group) return closeStoryViewer();

    currentStoryIndex++;

    if (currentStoryIndex >= group.stories.length) {
        return nextUser();
    }

    showStory();
}

function prevStory() {
    if (currentStoryIndex > 0) {
        currentStoryIndex--;
        showStory();
    } else if (currentUserIndex > 0) {
        currentUserIndex--;
        currentStoryIndex = 0;
        showStory();
    }
}

function nextUser() {
    currentUserIndex++;
    currentStoryIndex = 0;

    if (currentUserIndex >= storiesData.length) {
        return closeStoryViewer();
    }

    showStory();
}

function closeStoryViewer() {
    const viewer = document.getElementById('story-viewer');
    if (viewer) viewer.classList.add('hidden');
    document.body.style.overflow = '';

    clearTimeout(storyTimer);
    clearInterval(storyProgressInterval);

    const media = document.getElementById('story-viewer-media');
    if (media) media.innerHTML = '';

    loadStories();
}

function initStoryViewerEvents() {
    const viewer = document.getElementById('story-viewer');
    const closeBtn = document.getElementById('story-viewer-close');
    const prevBtn = document.getElementById('story-prev');
    const nextBtn = document.getElementById('story-next');

    if (closeBtn) closeBtn.addEventListener('click', closeStoryViewer);
    if (prevBtn) prevBtn.addEventListener('click', prevStory);
    if (nextBtn) nextBtn.addEventListener('click', nextStory);

    if (viewer) {
        viewer.addEventListener('click', function (e) {
            if (e.target === viewer) closeStoryViewer();
        });

        viewer.addEventListener('mousedown', function (e) {
            if (e.target.closest('.story-nav') || e.target.closest('.story-viewer-close')) return;
            pauseStory();
        });

        viewer.addEventListener('mouseup', function () {
            resumeStory();
        });

        viewer.addEventListener('mouseleave', function () {
            resumeStory();
        });
    }

    document.addEventListener('keydown', function (e) {
        if (viewer && viewer.classList.contains('hidden')) return;
        if (e.key === 'Escape') closeStoryViewer();
        if (e.key === 'ArrowRight') nextStory();
        if (e.key === 'ArrowLeft') prevStory();
    });
}

function initStoryAdd() {
    const btn = document.getElementById('story-add-btn');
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

            const toast = document.createElement('div');
            toast.className = 'toast';
            toast.textContent = '📤 Upload de la story...';
            toast.id = 'story-upload-toast';
            const container = document.getElementById('toast-container');
            if (container) container.appendChild(toast);

            try {
                const res = await Sukima.upload(file);
                if (!res.ok) {
                    showToast(res.error || 'Erreur upload', 'error');
                    if (toast.parentNode) toast.remove();
                    return;
                }

                const createRes = await Sukima.post('/api/stories', {
                    media_url: res.url,
                    media_type: res.type,
                    caption: ''
                });

                if (createRes.ok) {
                    showToast('Story publiée ✨', 'success');
                    loadStories();
                } else {
                    showToast(createRes.error || 'Erreur', 'error');
                }
            } catch (e) {
                showToast('Erreur réseau', 'error');
            } finally {
                if (toast.parentNode) toast.remove();
            }
        };

        input.click();
    });
}

document.addEventListener('DOMContentLoaded', function () {
    if (!Sukima.isLoggedIn()) return;
    loadStories();
    initStoryViewerEvents();
    initStoryAdd();

    setInterval(function () {
        if (!document.getElementById('story-viewer') ||
            document.getElementById('story-viewer').classList.contains('hidden')) {
            loadStories();
        }
    }, 120000);
});
