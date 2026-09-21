if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
        navigator.serviceWorker.register('/static/sw.js', { scope: '/' })
            .then(function (reg) {
                console.log('[PWA] Service Worker registered', reg.scope);
            })
            .catch(function (err) {
                console.warn('[PWA] Service Worker registration failed', err);
            });
    });
}

let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    setTimeout(showInstallBanner, 3000);
});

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

    document.getElementById('pwa-install').addEventListener('click', async function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        console.log('[PWA] Install choice:', choice.outcome);
        deferredPrompt = null;
        banner.remove();
    });

    document.getElementById('pwa-later').addEventListener('click', function () {
        banner.remove();
    });
}

window.addEventListener('appinstalled', function () {
    console.log('[PWA] App installed');
    const banner = document.getElementById('pwa-install-banner');
    if (banner) banner.remove();
});
