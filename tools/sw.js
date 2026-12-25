/* Keeps the site in the browser, so that the editor goes on without a network. It never asks for anything that is not
   in its list, and leaves the rest to the browser. `finish-build.js` fills in the list. */
const FILES = [/* FILES */];
const PREFIX = `wingpainter ${self.registration.scope} `;
const CACHE = `${PREFIX}/* VERSION */`;
const addresses = new Set(FILES.map((file) => new URL(file, self.registration.scope).href));
const page = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([...addresses].map((address) => new Request(address, { cache: 'no-cache' })))));
});

/* A new version waits until no page uses the old one: then nobody misses its files. */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

const kept = async (address) => (await caches.open(CACHE)).match(address);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const address = request.url.split(/[?#]/)[0];
  if (request.mode === 'navigate') {
    if (address !== self.registration.scope && address !== page) return;
    /* The network goes first, so a new version is seen at once. */
    event.respondWith(fetch(request).catch(async () => (await kept(page)) ?? Response.error()));
  } else if (addresses.has(address)) event.respondWith(kept(address).then((response) => response ?? fetch(request)));
});
