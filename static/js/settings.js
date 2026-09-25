(function () {
  'use strict';

  const STORAGE_KEY = 'sukima_settings';

  const DEFAULTS = {
    push: true,
    sound: true,
    vibrate: true,
    private: false,
    show_activity: true,
    darkmode: true
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      return Object.assign({}, DEFAULTS, JSON.parse(raw));
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch (e) {}
  }

  function applyTheme(settings) {
    const sub = document.getElementById('theme-sub');
    if (settings.darkmode) {
      document.documentElement.classList.remove('light-mode');
      if (sub) sub.textContent = 'Activé';
    } else {
      document.documentElement.classList.add('light-mode');
      if (sub) sub.textContent = 'Désactivé';
    }
  }

  function refreshSwitches(settings) {
    Object.keys(DEFAULTS).forEach(function (key) {
      const el = document.getElementById('switch-' + key);
      if (!el) return;
      if (settings[key]) el.classList.add('on');
      else el.classList.remove('on');
    });
  }

  function bindToggle(key, el, settings) {
    el.addEventListener('click', async function () {
      settings[key] = !settings[key];
      saveSettings(settings);
      refreshSwitches(settings);

      if (key === 'darkmode') {
        applyTheme(settings);
      }

      if (key === 'push' && settings.push && window.Capacitor) {
        try {
          const { LocalNotifications, PushNotifications } = window.Capacitor.Plugins;
          if (LocalNotifications) await LocalNotifications.requestPermissions();
          if (PushNotifications) await PushNotifications.requestPermissions();
        } catch (e) {}
      }

      if (typeof window.showToast === 'function') {
        window.showToast('Paramètre enregistré', 'success');
      }
    });
  }

  function computeCacheSize() {
    const el = document.getElementById('cache-size');
    if (!el) return;

    try {
      let total = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || '';
        total += k.length + v.length;
      }
      if (total < 1024) el.textContent = total + ' octets';
      else if (total < 1024 * 1024) el.textContent = (total / 1024).toFixed(1) + ' Ko';
      else el.textContent = (total / 1024 / 1024).toFixed(1) + ' Mo';
    } catch (e) {
      el.textContent = '—';
    }
  }

  function bindClearCache(settings) {
    const btn = document.getElementById('clear-cache-btn');
    if (!btn) return;

    btn.addEventListener('click', function () {
      if (!confirm('Vider le cache local ? Tu resteras connecté.')) return;

      const token = localStorage.getItem('sukima_token');
      const user = localStorage.getItem('sukima_user');
      localStorage.clear();
      if (token) localStorage.setItem('sukima_token', token);
      if (user) localStorage.setItem('sukima_user', user);
      saveSettings(settings);

      computeCacheSize();
      if (typeof window.showToast === 'function') {
        window.showToast('Cache vidé', 'success');
      }
    });
  }

  function bindLogout() {
    const btn = document.getElementById('settings-logout-btn');
    if (!btn) return;

    btn.addEventListener('click', async function () {
      if (!confirm('Se déconnecter de Sukima ?')) return;
      try { await Sukima.post('/api/auth/logout'); } catch (e) {}
      Sukima.clearAuth();
      window.location.href = '/';
    });
  }

  function bindDelete() {
    const btn = document.getElementById('settings-delete-btn');
    if (!btn) return;

    btn.addEventListener('click', function () {
      const c = prompt('Tape "SUPPRIMER" en majuscules pour confirmer la suppression définitive de ton compte.');
      if (c !== 'SUPPRIMER') return;
      if (typeof window.showToast === 'function') {
        window.showToast('Fonction bientôt disponible', 'warning');
      }
    });
  }

  async function checkAdminSection() {
    const section = document.getElementById('admin-section');
    if (!section) return;

    if (!Sukima.token) {
      section.classList.add('hidden');
      return;
    }

    try {
      const res = await fetch('/api/admin/whoami', {
        headers: { 'Authorization': 'Bearer ' + Sukima.token }
      });
      const data = await res.json();

      if (data.ok && data.is_owner_account) {
        section.classList.remove('hidden');
      } else {
        section.classList.add('hidden');
      }
    } catch (e) {
      section.classList.add('hidden');
    }
  }

  function init() {
    const settings = loadSettings();
    applyTheme(settings);
    refreshSwitches(settings);

    document.querySelectorAll('[data-toggle]').forEach(function (item) {
      const key = item.getAttribute('data-toggle');
      const sw = item.querySelector('.settings-switch');
      if (!sw || !(key in DEFAULTS)) return;
      bindToggle(key, sw, settings);
    });

    computeCacheSize();
    bindClearCache(settings);
    bindLogout();
    bindDelete();
    checkAdminSection();
  }

  document.addEventListener('DOMContentLoaded', init);

  window.SukimaSettings = { applyTheme: applyTheme, loadSettings: loadSettings };
})();
