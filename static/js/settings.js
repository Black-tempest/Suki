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

      if (key === 'darkmode') applyTheme(settings);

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
    } catch (e) { el.textContent = '—'; }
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
      if (typeof window.showToast === 'function') window.showToast('Cache vidé', 'success');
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
      if (typeof window.showToast === 'function') window.showToast('Fonction bientôt disponible', 'warning');
    });
  }

  async function checkAdminSection() {
    const section = document.getElementById('admin-section');
    if (!section) return;
    if (!Sukima.token) { section.classList.add('hidden'); return; }
    try {
      const res = await fetch('/api/admin/whoami', {
        headers: { 'Authorization': 'Bearer ' + Sukima.token }
      });
      const data = await res.json();
      if (data.ok && data.is_owner_account) section.classList.remove('hidden');
      else section.classList.add('hidden');
    } catch (e) { section.classList.add('hidden'); }
  }

  // ============================
  // PANNEAUX INTERNES
  // ============================

  function openPanel(name) {
    const panel = document.getElementById('panel-' + name);
    if (!panel) return;
    panel.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    if (name === 'account') loadAccountPanel();
    if (name === 'sessions') loadSessionsPanel();
  }

  function closePanel() {
    document.querySelectorAll('.settings-panel').forEach(function (p) {
      p.classList.add('hidden');
    });
    document.body.style.overflow = '';
  }

  async function loadAccountPanel() {
    try {
      const data = await Sukima.get('/api/profile/me');
      if (!data.ok) return;
      const p = data.profile;
      document.getElementById('acc-username').value = p.username || '';
      document.getElementById('acc-display').value = p.display_name || '';
      document.getElementById('acc-email').value = p.email || '';
    } catch (e) {}
  }

  async function loadSessionsPanel() {
    const list = document.getElementById('sessions-list');
    if (!list) return;
    list.innerHTML = 'Chargement…';
    try {
      const data = await Sukima.get('/api/settings/sessions');
      const sessions = (data && data.sessions) ? data.sessions : [];
      if (!sessions.length) {
        list.innerHTML = '<p style="color:#888;text-align:center;padding:20px;">Aucune session active</p>';
        return;
      }
      list.innerHTML = sessions.map(function (s) {
        const current = s.is_current ? '<span class="session-current">ACTUELLE</span>' : '';
        const revoke = s.is_current ? '' : '<button class="session-revoke-btn" data-token="' + s.token + '">Révoquer</button>';
        return '<div class="session-item">' +
          '<div class="session-info">' +
            '<div class="session-info-title">' + (s.device || 'Appareil inconnu') + current + '</div>' +
            '<div class="session-info-sub">' + (s.ip || '—') + ' · ' + Sukima.timeAgo(s.last_seen || s.created_at) + '</div>' +
          '</div>' + revoke +
        '</div>';
      }).join('');

      list.querySelectorAll('.session-revoke-btn').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          const token = btn.getAttribute('data-token');
          if (!confirm('Révoquer cette session ?')) return;
          try {
            await Sukima.del('/api/settings/sessions/' + token);
            if (typeof window.showToast === 'function') window.showToast('Session révoquée', 'success');
            loadSessionsPanel();
          } catch (e) {}
        });
      });
    } catch (e) {
      list.innerHTML = '<p style="color:#f66;text-align:center;padding:20px;">Erreur de chargement</p>';
    }
  }

  function bindPanelButtons() {
    document.querySelectorAll('[data-panel]').forEach(function (el) {
      el.addEventListener('click', function () {
        openPanel(el.getAttribute('data-panel'));
      });
    });

    document.querySelectorAll('[data-close-panel]').forEach(function (el) {
      el.addEventListener('click', closePanel);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closePanel();
    });
  }

  function bindAccountSave() {
    const btn = document.getElementById('acc-save');
    if (!btn) return;
    btn.addEventListener('click', async function () {
      const display = document.getElementById('acc-display').value.trim();
      const email = document.getElementById('acc-email').value.trim();

      btn.disabled = true;
      btn.textContent = 'Enregistrement…';

      try {
        const res = await Sukima.post('/api/settings/account', {
          display_name: display,
          email: email
        });
        if (res.ok) {
          if (typeof window.showToast === 'function') window.showToast('Enregistré', 'success');
          if (Sukima.user) {
            Sukima.user.display_name = display;
            Sukima.user.email = email;
            localStorage.setItem('sukima_user', JSON.stringify(Sukima.user));
            Sukima.updateNavAvatar();
          }
        } else {
          if (typeof window.showToast === 'function') window.showToast(res.error || 'Erreur', 'error');
        }
      } catch (e) {
        if (typeof window.showToast === 'function') window.showToast('Erreur réseau', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Enregistrer';
      }
    });
  }

  function bindPasswordSave() {
    const btn = document.getElementById('pwd-save');
    if (!btn) return;
    btn.addEventListener('click', async function () {
      const current = document.getElementById('pwd-current').value;
      const newPwd = document.getElementById('pwd-new').value;
      const confirm = document.getElementById('pwd-confirm').value;

      if (!current || !newPwd || !confirm) {
        if (typeof window.showToast === 'function') window.showToast('Remplis tous les champs', 'warning');
        return;
      }
      if (newPwd !== confirm) {
        if (typeof window.showToast === 'function') window.showToast('Les mots de passe ne correspondent pas', 'error');
        return;
      }
      if (newPwd.length < 6) {
        if (typeof window.showToast === 'function') window.showToast('6 caractères minimum', 'warning');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Changement…';

      try {
        const res = await Sukima.post('/api/settings/password', {
          current_password: current,
          new_password: newPwd
        });
        if (res.ok) {
          if (typeof window.showToast === 'function') window.showToast('Mot de passe changé', 'success');
          document.getElementById('pwd-current').value = '';
          document.getElementById('pwd-new').value = '';
          document.getElementById('pwd-confirm').value = '';
          closePanel();
        } else {
          if (typeof window.showToast === 'function') window.showToast(res.error || 'Erreur', 'error');
        }
      } catch (e) {
        if (typeof window.showToast === 'function') window.showToast('Erreur réseau', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Changer le mot de passe';
      }
    });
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
    bindPanelButtons();
    bindAccountSave();
    bindPasswordSave();
  }

  document.addEventListener('DOMContentLoaded', init);

  window.SukimaSettings = { applyTheme: applyTheme, loadSettings: loadSettings };
})();
