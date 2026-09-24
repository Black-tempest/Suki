(function () {
  'use strict';

  async function demanderPermissionsNotifs() {
    if (!window.Capacitor || !window.Capacitor.Plugins) return;

    const LocalNotifications = window.Capacitor.Plugins.LocalNotifications;
    const PushNotifications = window.Capacitor.Plugins.PushNotifications;

    try {
      if (LocalNotifications) {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          const res = await LocalNotifications.requestPermissions();
          console.log('[SUKIMA] Local notif permission:', res.display);
        }
      }
    } catch (e) {
      console.warn('[SUKIMA] Local notif error:', e);
    }

    try {
      if (PushNotifications) {
        let perm = await PushNotifications.checkPermissions();
        if (perm.receive !== 'granted') {
          perm = await PushNotifications.requestPermissions();
        }

        if (perm.receive === 'granted') {
          await PushNotifications.register();

          PushNotifications.addListener('registration', async (token) => {
            console.log('[SUKIMA] Push token:', token.value);
            try {
              await fetch('/api/push/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ token: token.value, platform: 'android' })
              });
            } catch (err) {
              console.warn('[SUKIMA] Push register failed:', err);
            }
          });

          PushNotifications.addListener('pushNotificationReceived', (notif) => {
            console.log('[SUKIMA] Push reçue:', notif);
            if (typeof showToast === 'function') {
              showToast(notif.title || 'Nouvelle notification', 'info');
            }
          });

          PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
            const data = action.notification.data || {};
            if (data.url) {
              window.location.href = data.url;
            }
          });
        }
      }
    } catch (e) {
      console.warn('[SUKIMA] Push notif error:', e);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(demanderPermissionsNotifs, 800);
  });

  window.SukimaPermissions = {
    demander: demanderPermissionsNotifs
  };
})();
