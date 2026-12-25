/**
 * The app in its own window, and without internet (PHASE_DESKTOP2_SPEC 11): what the browser says
 * about both, for the field in Settings. Started by main.ts before the app loads, because the
 * browser's offer to install comes early and only once.
 */

/** `none`: this browser cannot, or it did not work; the app then needs the internet as before. */
export type OfflineState = 'none' | 'saving' | 'ready';

/** Chromium's offer to install the app; not in TypeScript's own types. */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

/** After the start, so that keeping the files does not slow it down, ms. */
const REGISTER_AFTER_MS = 4000;

let offline: OfflineState = 'none';
let offer: InstallOffer | null = null;
let installed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const offlineState = (): OfflineState => offline;
export const canInstall = (): boolean => offer !== null;
/** This is the app's own window, or it was just made from this tab. */
export const hasOwnWindow = (): boolean =>
  installed || window.matchMedia('(display-mode: standalone)').matches;

export function onOwnWindowChange(listener: () => void): void {
  listeners.add(listener);
}

/** Opens the browser's own question; the answer is the learner's. An offer can be used once. */
export async function install(): Promise<void> {
  const now = offer;
  offer = null;
  await now?.prompt();
  tell();
}

function setOffline(state: OfflineState): void {
  offline = state;
  tell();
}

async function keepOffline(address: string): Promise<void> {
  const registration = await navigator.serviceWorker.register(address);
  if (registration.active) {
    setOffline('ready');
    return;
  }
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return;
  setOffline('saving');
  worker.addEventListener('statechange', () => {
    if (worker.state === 'activated') setOffline('ready');
    if (worker.state === 'redundant') setOffline('none');
  });
}

/** `worker`: the address of the service worker; null in `npm run dev`, which has none. */
export function startOwnWindow(worker: string | null): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallOffer;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    installed = true;
    tell();
  });
  if (worker === null || !('serviceWorker' in navigator)) return;
  window.setTimeout(() => {
    // Refused in some private windows: the app works, only not without internet.
    keepOffline(worker).catch(() => setOffline('none'));
  }, REGISTER_AFTER_MS);
}
