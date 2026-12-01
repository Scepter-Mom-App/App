import { registerSW } from 'virtual:pwa-register';

/**
 * Keeps the installed app up to date.
 *
 * When a new version is published, the offline helper downloads it in the background.
 * "autoUpdate" then reloads the page once the new version is ready, so she never keeps
 * running an old copy. We also check for updates every hour and whenever she comes
 * back to the app (home-screen apps can stay open for days).
 */
export function startUpdates() {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {});
      };
      setInterval(check, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}
