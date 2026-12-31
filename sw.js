const CACHE_NAME = 'spotter-v29';
const CACHE_PREFIX = 'spotter-';

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './fundo-login.jpg',
  './privacidade.html',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-1024.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './icon-maskable-1024.png',
  './apple-touch-icon.png'
];

const RUNTIME_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(PRECACHE.map(url =>
        cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
      ))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data.type === 'CHECK') event.waitUntil(refreshAll());
});

self.addEventListener('periodicsync', event => {
  if (event.tag === 'spotter-update') event.waitUntil(refreshAll());
});

let refreshing = null;
function refreshAll() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      let changed = false;
      for (const url of PRECACHE) {
        if (url === './') continue;
        try {
          const fresh = await fetch(new Request(url, { cache: 'no-store' }));
          if (!fresh.ok) continue;
          const old = await cache.match(url);
          const freshText = await fresh.clone().text();
          const oldText = old ? await old.text() : null;
          if (freshText !== oldText) {
            await cache.put(url, fresh.clone());
            if (url === './index.html') await cache.put('./', fresh.clone());
            if (url === './index.html' || url === './manifest.json') changed = true;
          }
        } catch (e) {}
      }
      if (changed) {
        const list = await self.clients.matchAll({ type: 'window' });
        list.forEach(c => c.postMessage({ type: 'UPDATED' }));
      }
      try { await self.registration.update(); } catch (e) {}
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

function cacheable(request, response) {
  if (!response) return false;
  if (response.type === 'opaque') return RUNTIME_HOSTS.includes(new URL(request.url).hostname);
  return response.ok;
}

async function putInCache(request, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response);
  } catch (e) {}
}

/* Ao abrir, busca a versão mais nova. Sem internet, ou se demorar, usa a cópia guardada. */
async function fromNetwork(request, ms) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const response = await fetch(request.url, { cache: 'no-cache', signal: stop.signal });
    if (!response.ok || response.redirected || !(response.headers.get('content-type') || '').includes('text/html')) return null;
    const text = await response.clone().text();
    if (!text.includes('id="splash"')) return null;
    await putInCache('./index.html', response.clone());
    await putInCache('./', response.clone());
    return response;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function handleNavigation(request) {
  const cached = await caches.match(request, { ignoreSearch: true }) || await caches.match('./index.html') || await caches.match('./');
  if (cached) {
    const fresh = await fromNetwork(request, 2500);
    refreshAll();
    return fresh || cached;
  }
  try {
    const response = await fetch(request);
    if (response.ok) putInCache('./index.html', response.clone());
    return response;
  } catch (e) {
    return new Response('<!DOCTYPE html><meta charset="utf-8"><title>Spotter</title><body style="font-family:system-ui;background:#121212;color:#F2F2F2;display:grid;place-items:center;height:100vh;margin:0"><p>Sem internet. Abra o Spotter uma vez com conexão para ele funcionar offline.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function handleAsset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (cacheable(request, response)) putInCache(request, response.clone());
    return response;
  } catch (e) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !RUNTIME_HOSTS.includes(url.hostname)) return;
  if (sameOrigin && url.pathname.endsWith('/sw.js')) return;
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});
