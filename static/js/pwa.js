// ⚠️ VERSION TEMPORAIRE — désinscrit le Service Worker pour purger le cache

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (reg) {
            reg.unregister();
            console.log('[PWA] SW unregistered');
        });
    });
}

if ('caches' in window) {
    caches.keys().then(function (keys) {
        keys.forEach(function (key) {
            caches.delete(key);
            console.log('[PWA] Cache deleted:', key);
        });
    });
}

let deferredPrompt = null;

function showNavInstallButton() {
    const btn = document.getElementById('nav-install-btn');
    if (btn) btn.classList.remove('hidden');
}

function hideNavInstallButton() {
    const btn = document.getElementById('nav-install-btn');
    if (btn) btn.classList.add('hidden');
}

window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    console.log('[PWA] beforeinstallprompt captured');

    showNavInstallButton();
    setTimeout(showInstallBanner, 2000);
});

window.addEventListener('appinstalled', function () {
    console.log('[PWA] App installed');
    deferredPrompt = null;
    hideNavInstallButton();

    const banner = document.getElementById('pwa-install-banner');
    if (banner) banner.remove();
});

async function triggerInstall() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        console.log('[PWA] Install choice:', choice.outcome);
        if (choice.outcome === 'accepted') {
            hideNavInstallButton();
            const banner = document.getElementById('pwa-install-banner');
            if (banner) banner.remove();
        }
        deferredPrompt = null;
        return true;
    }

    showInstallInstructions();
    return false;
}

function showInstallInstructions() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);

    let msg = '';

    if (isIOS) {
        msg = '📲 Pour installer Sukima :\n\n1. Clique sur le bouton Partager (carré avec flèche ↑)\n2. Choisis "Sur l\'écran d\'accueil"\n3. Clique sur "Ajouter"';
    } else if (isAndroid) {
        msg = '📲 Pour installer Sukima :\n\n1. Ouvre le menu du navigateur (⋮ en haut à droite)\n2. Choisis "Installer l\'application" ou "Ajouter à l\'écran d\'accueil"\n3. Confirme';
    } else {
        msg = '📲 Pour installer Sukima :\n\nCherche l\'icône d\'installation dans la barre d\'adresse, ou le menu du navigateur → "Installer"';
    }

    alert(msg);
}

function showInstallBanner() {
    if (document.getElementById('pwa-install-banner')) return;
    if (!deferredPrompt) return;

    const banner = document.createElement('div');
    banner.id = 'pwa-install-banner';
    banner.className = 'pwa-install-banner';
    banner.innerHTML =
        '<div class="pwa-install-content">' +
            '<div class="pwa-install-icon">📲</div>' +
            '<div class="pwa-install-text">' +
                '<strong>Installer Sukima</strong>' +
                '<span>Accès rapide depuis l\'écran d\'accueil</span>' +
            '</div>' +
        '</div>' +
        '<div class="pwa-install-actions">' +
            '<button class="btn btn-ghost btn-sm" id="pwa-later">Plus tard</button>' +
            '<button class="btn btn-primary btn-sm" id="pwa-install">Installer</button>' +
        '</div>';

    document.body.appendChild(banner);

    document.getElementById('pwa-install').addEventListener('click', function () {
        triggerInstall();
    });

    document.getElementById('pwa-later').addEventListener('click', function () {
        banner.remove();
    });
}

document.addEventListener('DOMContentLoaded', function () {
    const navBtn = document.getElementById('nav-install-btn');
    if (navBtn) {
        navBtn.addEventListener('click', function () {
            triggerInstall();
        });
    }

    if (window.matchMedia('(display-mode: standalone)').matches) {
        hideNavInstallButton();
    }
});
