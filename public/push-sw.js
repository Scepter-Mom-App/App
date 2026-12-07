/*
 * Gentle reminders (Milestone 9; morning + evening, 2026-12-07): shows the notification and, when she taps it,
 * opens the exact screen it names (today's prayer, or night prayer).
 * Loaded into the offline helper (service worker) by vite.config.ts (workbox.importScripts).
 */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }
  const scope = self.registration.scope;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Scepter', {
      body: data.body || 'Your prayer for today is ready.',
      icon: scope + 'icons/icon-192.png',
      badge: scope + 'icons/icon-192.png',
      tag: data.tag || 'scepter-morning',
      data: { url: data.url || scope },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  const wanted = (event.notification.data && event.notification.data.url) || scope;
  const url = wanted.indexOf(scope) === 0 ? wanted : scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.indexOf(scope) === 0 && 'focus' in client) {
          return client.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : c));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
