// Agenda Financeira — service worker
// Objetivo: permitir a instalação (PWA) e abrir offline, SEM prender versão antiga.
// Páginas (index/instalar/manifest) são sempre buscadas na rede primeiro;
// o cache só entra se estiver sem internet. Dados financeiros ficam no
// localStorage do aparelho e nunca passam por aqui.
const CACHE = 'agenda-financeira-2026-12-13a';
const CORE = [
  './',
  './index.html',
  './instalar.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(CORE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Só cuida do próprio site; contador e APIs externas passam direto.
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate' ||
    /\.(html|webmanifest)$/.test(url.pathname) ||
    url.pathname.endsWith('/');

  if (isPage) {
    // Rede primeiro (sempre a versão nova); cache só como reserva offline.
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Ícones e demais arquivos do site: cache primeiro, rede como reserva.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

// Toque na notificação de pendências: abre o aplicativo (ou traz a janela
// já aberta para a frente).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow('./');
    })
  );
});
