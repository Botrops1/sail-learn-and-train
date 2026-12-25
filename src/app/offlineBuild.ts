import type { BuildChannel } from './buildChannel';

/**
 * What a build adds so that the app can have its own window and open without internet
 * (PHASE_DESKTOP2_SPEC 11): the web app manifest and the service worker. Pure text; vite.config.ts
 * writes the files. No imports from the rest of src/ except types, as in buildChannel.ts.
 */

/** Every cache of this app starts with this; the site's address follows, then the build. */
const CACHE_PREFIX = 'sail-offline';

/** The name under the window's icon: the test sites must not look like the live app. */
export function appName(channel: BuildChannel): string {
  if (channel === 'release') return 'Sail: learn and train';
  return channel === 'next' ? 'Sail (test version)' : 'Sail (preview)';
}

export function webManifest(channel: BuildChannel): string {
  const icon = (name: string, size: string, more: object = {}) => ({
    src: `icons/${name}.png`,
    sizes: size,
    type: 'image/png',
    ...more,
  });
  return JSON.stringify(
    {
      name: appName(channel),
      short_name: channel === 'release' ? 'Sail' : appName(channel),
      description: 'Learn how a cruising yacht’s ropes, sheets and sails behave.',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#a5d0ea',
      theme_color: '#cfe5f3',
      icons: [
        icon('icon-192', '192x192'),
        icon('icon-512', '512x512'),
        icon('icon-maskable-512', '512x512', { purpose: 'maskable' }),
      ],
    },
    null,
    2,
  );
}

/** Not needed to run the app: the link preview's picture and the worker itself. */
const LEFT_OUT = ['og-image.jpg', 'sw.js', '.nojekyll'];

export function offlineFiles(built: readonly string[]): string[] {
  return built.filter((file) => file !== 'index.html' && !LEFT_OUT.includes(file)).sort();
}

/**
 * The service worker of one build.
 *
 * - `files` are kept when the worker is installed, together with the page. The page must name
 *   `entry`, this build's first script: a page still kept by the web server from the build before
 *   would ask for files this worker does not have. Then nothing is kept and the next visit tries again.
 * - The page comes from the internet first, so a new version shows at once; without an answer in
 *   `PAGE_WAIT_MS` the kept one opens. The files carry their content in their names, so the kept
 *   ones are always right.
 * - Everything else passes: the live site's worker also sees the test sites below its address.
 */
export function offlineWorker(build: { id: string; entry: string; files: string[] }): string {
  return `// Written by the build (src/app/offlineBuild.ts).
const FILES = ${JSON.stringify(build.files)};
const ENTRY = ${JSON.stringify(build.entry)};
const PAGE_WAIT_MS = 4000;
const SCOPE = self.registration.scope;
const OURS = '${CACHE_PREFIX}:' + new URL(SCOPE).pathname + ':';
const CACHE = OURS + '${build.id}';
const KEPT = new Set(FILES.map((file) => new URL(file, SCOPE).pathname));
const PAGES = new Set([new URL(SCOPE).pathname, new URL('index.html', SCOPE).pathname]);

async function keep() {
  const page = await fetch(SCOPE, { cache: 'reload' });
  const text = page.ok ? await page.clone().text() : '';
  if (!text.includes(ENTRY)) throw new Error('The page is from another version.');
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((file) => new URL(file, SCOPE).href));
  await cache.put(SCOPE, page);
}

async function forgetOlder() {
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(OURS) && name !== CACHE).map((name) => caches.delete(name)),
  );
}

async function kept(address) {
  return (await caches.open(CACHE)).match(address);
}

async function openPage(request) {
  const fresh = fetch(request);
  const late = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS));
  try {
    const first = await Promise.race([fresh, late]);
    if (first) return first;
  } catch {
    // No internet: the kept page.
  }
  return (await kept(SCOPE)) ?? fresh;
}

async function openFile(request, address) {
  return (await kept(address)) ?? fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(keep()));
self.addEventListener('activate', (event) => event.waitUntil(forgetOlder()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (PAGES.has(url.pathname)) event.respondWith(openPage(request));
  } else if (KEPT.has(url.pathname)) {
    event.respondWith(openFile(request, url.origin + url.pathname));
  }
});
`;
}
