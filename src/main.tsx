import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import App from './App';
import { AuthGate } from './features/auth/AuthGate';
import './lib/install';
import './lib/excused';
import { restoreLanguage } from './lib/i18n';
import { requestPersistence } from './lib/localDb';
import { handledViewOnly } from './lib/viewOnly';
import { captureNativeLaunch } from './lib/push';
// The Quran / azkar font ships with the app (Arabic glyphs only), so duas look right offline too.
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import './index.css';

captureNativeLaunch();

// Tapping something while looking at your partner's data: explain instead of failing silently.
const viewOnly = handledViewOnly;
window.addEventListener('error', (ev) => viewOnly(ev.error) && ev.preventDefault());
window.addEventListener('unhandledrejection', (ev) => viewOnly(ev.reason) && ev.preventDefault());
requestPersistence();

// Installed apps keep an offline copy. Check for a new version right when the app is opened or brought
// back to the front. If the new version is ready within the first seconds, while the app is on screen and
// you haven't started typing, switch to it straight away, so opening the app shows the latest version.
// Later than that it waits (a "The app was updated · Refresh" banner shows): the page is never reloaded
// while you're in another app (in the Android app that could show Chrome's own screen when you came back).
if ('serviceWorker' in navigator && !import.meta.env.VITE_EMBEDDED) {
  let reloaded = false;
  const reloadNow = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };
  // A page from the old version that's no longer online: load the new version instead of failing.
  window.addEventListener('vite:preloadError', (ev) => {
    ev.preventDefault();
    try {
      const last = Number(sessionStorage.getItem('fit.reloadedForUpdate') ?? 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem('fit.reloadedForUpdate', String(Date.now()));
    } catch {
      /* ignore */
    }
    reloadNow();
  });
  const check = () => void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => undefined);
  // The few seconds after opening or coming back in which a new version is switched to at once.
  const FRESH_MS = 12_000;
  let freshUntil = Date.now() + FRESH_MS;
  const opened = () => {
    freshUntil = Date.now() + FRESH_MS;
    check();
  };
  const hadController = Boolean(navigator.serviceWorker.controller); // the very first install isn't an update
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && document.visibilityState === 'visible' && Date.now() < freshUntil) reloadNow();
  });
  // Typing something: don't throw it away by switching versions.
  document.addEventListener('input', () => (freshUntil = 0), true);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && opened());
  window.addEventListener('btresume', opened);
  // Opened from an "update ready" notification: switch to the new version as soon as it's downloaded
  // (the app is in front, so reloading now is safe), instead of waiting for the next time it's opened.
  if (new URLSearchParams(window.location.search).has('update')) {
    const url = new URL(window.location.href);
    url.searchParams.delete('update');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('controllerchange', reloadNow);
      window.setTimeout(() => navigator.serviceWorker.removeEventListener('controllerchange', reloadNow), 30_000);
    }
  }
  check();
}
restoreLanguage();

/** Embedded single-file builds (VITE_EMBEDDED=1) can't rely on URL paths, so they route in memory. */
function Router({ children }: { children: ReactNode }) {
  return import.meta.env.VITE_EMBEDDED ? <MemoryRouter>{children}</MemoryRouter> : <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>{children}</BrowserRouter>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthGate>
          <App />
        </AuthGate>
      </Router>
    </QueryClientProvider>
  </StrictMode>,
);
