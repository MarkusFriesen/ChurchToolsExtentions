// Installed-app plumbing (as in ClickTrack): service worker registration and updates, persistent storage and the
// install offer. The worker itself is scripts/sw.src.js (built into public/sw.js by `npm run build`).
//
// Update path: a new version downloads completely in the background and then waits. It takes over
//   - at the next launch, when the app starts on a screen where nobody is reading a song (not the song view);
//   - or when the person taps "Jetzt aktualisieren" in the Live event list.
// It never reloads the page by itself while a song is open.

import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaState {
  /** A new version is downloaded and waits. */
  updateReady: boolean;
  /** The browser offers installing (Chrome, Edge, Samsung Internet). */
  canInstall: boolean;
}

/** The app looks for a new version at most this often. */
const UPDATE_CHECK_INTERVAL_MS = 10 * 60_000;
/** Fallback reload after "update now" if the new version did not take over by itself. */
const UPDATE_RELOAD_DELAY_MS = 4000;

let state: PwaState = { updateReady: false, canInstall: false };
const SERVER_STATE: PwaState = { updateReady: false, canInstall: false };
const listeners = new Set<() => void>();
const setState = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => state,
    () => SERVER_STATE,
  );
}

const swEnabled = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && process.env.NODE_ENV === "production";

/** Screens where an update may reload the page: everything but an open song. */
const calmScreen = () => !(window.location.pathname.startsWith("/live") && /[?&]event=/.test(window.location.search));

let registration: ServiceWorkerRegistration | null = null;
let installPrompt: InstallPromptEvent | null = null;
let started = false;
let applying = false;
let lastCheck = 0;

/** Starts once per page: install offer, service worker, update checks. */
export function startPwa(): void {
  if (started || typeof window === "undefined") return;
  started = true;

  const early = (window as Window & { __songsInstall?: InstallPromptEvent }).__songsInstall;
  if (early) { installPrompt = early; setState({ canInstall: true }); }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e as InstallPromptEvent;
    setState({ canInstall: true });
  });
  window.addEventListener("appinstalled", () => { installPrompt = null; setState({ canInstall: false }); });

  if (!swEnabled()) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener("controllerchange", () => { if (applying && calmScreen()) window.location.reload(); });
  sw.register("/sw.js", { updateViaCache: "none" }).then((reg) => {
    registration = reg;
    const watch = (worker: ServiceWorker | null) => {
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed" && sw.controller) setState({ updateReady: true });
      });
    };
    if (reg.waiting && sw.controller) {
      // an update finished while the app was away: this is the next launch, so take it now if no song is open
      if (calmScreen() && document.visibilityState === "visible") applyUpdate();
      else setState({ updateReady: true });
    }
    watch(reg.installing);
    reg.addEventListener("updatefound", () => watch(reg.installing));
    // an installed app can stay open for days: look for a new version when it comes back to the front
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  }).catch(() => undefined);
  void keepDataOnDevice();
}

/** Asks the server for a new worker (in the background; a dead network only delays it). */
export function checkForUpdate(): void {
  if (!registration || Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return;
  lastCheck = Date.now();
  registration.update().catch(() => undefined);
}

/** Lets the waiting version take over and reloads the page into it. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting || applying) return;
  applying = true;
  waiting.postMessage({ type: "skip-waiting" });
  // if the switch does not happen (the worker was replaced meanwhile), a reload still lands on a working version
  setTimeout(() => { if (calmScreen()) window.location.reload(); }, UPDATE_RELOAD_DELAY_MS);
}

/** Asks the browser not to clear this site's storage (saved setlists, key choices) when space runs low. */
async function keepDataOnDevice(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* not supported or refused: the data is still stored, just not protected from eviction */ }
}

/** Shows the browser's install dialog (only when `canInstall`). */
export async function promptInstall(): Promise<void> {
  const e = installPrompt;
  if (!e) return;
  installPrompt = null;
  setState({ canInstall: false });
  try { await e.prompt(); await e.userChoice; } catch { /* dismissed or no longer allowed */ }
}

/** Running as an installed app (home screen), not in a browser tab. */
export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Which kind of browser on iPhone or iPad, where no page can start an install: it is always Share -> Add to Home
 * Screen. 'safari': Safari's Share button. 'other': Chrome, Edge, Firefox … (iOS 16.4+). 'inapp': a browser inside
 * another app (Instagram, WhatsApp …), which cannot add to the home screen at all. null: not iOS.
 */
export type IosBrowser = "safari" | "other" | "inapp" | null;
export function iosBrowser(): IosBrowser {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios) return null;
  if (/FBAN|FBAV|Instagram|LinkedInApp|Line\/|Snapchat|TikTok|musical_ly|Twitter|GSA\/|WhatsApp/.test(ua)) return "inapp";
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave/.test(ua)) return "other";
  return /Safari\//.test(ua) ? "safari" : "inapp";
}
