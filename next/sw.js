// Written by the build (src/app/offlineBuild.ts).
const FILES = ["apple-touch-icon.png","assets/app-T2yCGzTP.js","assets/index-DmK5nsv6.css","assets/index-LoPMrhT8.js","assets/three-BdoDoZJU.js","assets/trogir-CnbghIu9.js","assets/trogir-harbour-7TXPjKZ3.js","assets/trogir-land-DgwNLDuy.js","icon.svg","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","manifest.webmanifest"];
const ENTRY = "assets/index-LoPMrhT8.js";
const PAGE_WAIT_MS = 4000;
const SCOPE = self.registration.scope;
const OURS = 'sail-offline:' + new URL(SCOPE).pathname + ':';
const CACHE = OURS + '2bb5bf487e42';
const KEPT = new Set(FILES.map((file) => new URL(file, SCOPE).pathname));
const ASSETS = new URL('assets/', SCOPE).pathname;
const PAGES = new Set([new URL(SCOPE).pathname, new URL('index.html', SCOPE).pathname]);

async function keep() {
  const page = await fetch(SCOPE, { cache: 'reload' });
  const text = page.ok ? await page.clone().text() : '';
  if (!text.includes(ENTRY)) throw new Error('The page is from another version.');
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((file) => new URL(file, SCOPE).href));
  await cache.put(SCOPE, page);
}

/** The older versions of this site, the oldest first. */
async function older() {
  return (await caches.keys()).filter((name) => name.startsWith(OURS) && name !== CACHE);
}

async function forgetOlder() {
  await Promise.all((await older()).slice(0, -1).map((name) => caches.delete(name)));
}

async function kept(address) {
  return (await caches.open(CACHE)).match(address);
}

async function openPage(request) {
  const fresh = fetch(request, { cache: 'no-cache' });
  const late = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS));
  try {
    const first = await Promise.race([fresh, late]);
    // A server in trouble (500 and up) counts as no answer.
    if (first && first.status < 500) return first;
  } catch {
    // No internet: the kept page.
  }
  return (await kept(SCOPE)) ?? fresh;
}

async function openFile(request, address) {
  const now = await kept(address);
  if (now) return now;
  for (const name of await older()) {
    const before = await (await caches.open(name)).match(address);
    if (before) return before;
  }
  return fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(keep()));
self.addEventListener('activate', (event) => event.waitUntil(forgetOlder()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (PAGES.has(url.pathname)) event.respondWith(openPage(request));
  } else if (KEPT.has(url.pathname) || url.pathname.startsWith(ASSETS)) {
    event.respondWith(openFile(request, url.origin + url.pathname));
  }
});
