/**
 * public/sw.js — service worker de DIG! (#21)
 *
 * Servi par le serveur sur /sw.js avec la version de l'application injectée
 * (__APP_VERSION__) et sans cache HTTP : chaque déploiement change ce fichier,
 * le navigateur installe la nouvelle version et les anciens caches sont supprimés.
 *
 * Stratégie volontairement prudente :
 *  - page d'accueil (navigation) : réseau d'abord, copie en cache pour le hors-ligne ;
 *  - fichiers statiques versionnés (?v=…) : cache d'abord (ils ne changent jamais) ;
 *  - notifications du téléphone (#209) : affichées à la réception d'un message du serveur, seulement sur un appareil activé par le
 *    joueur ; le toucher ramène au jeu déjà ouvert, sinon l'ouvre sur le bon écran (liste fermée, public/js/push.js) ;
 *  - tout le reste (API, admin, autres origines, POST…) : non intercepté.
 */
'use strict';

const VERSION = '__APP_VERSION__';
const CACHE   = `dig-${VERSION}`;
const SHELL   = '/';

/** Extrait les fichiers locaux versionnés (?v=) référencés par la page d'accueil. */
function versionedAssets(html) {
  const urls = new Set();
  const re = /(?:href|src)="(?!https?:|\/\/)([^"]+\?v=[^"]+)"/g;
  let m;
  while ((m = re.exec(html))) urls.add(new URL(m[1], self.location.origin).href);
  return [...urls];
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const res = await fetch(SHELL, { cache: 'no-store' });
    if (res.ok) {
      await cache.put(SHELL, res.clone());
      // Préchargement best-effort : un fichier manquant ne bloque pas l'installation.
      await Promise.all(versionedAssets(await res.text()).map(u => cache.add(u).catch(() => {})));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('dig-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;

  if (req.mode === 'navigate') {
    if (url.pathname !== '/' && url.pathname !== '/index.html') return;
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(SHELL, res.clone());
        }
        return res;
      } catch (err) {
        const cached = await caches.match(SHELL);
        if (cached) return cached;
        throw err;
      }
    })());
    return;
  }

  if (url.searchParams.has('v')) {
    event.respondWith((async () => {
      const cache  = await caches.open(CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
  }
});

// ── Notifications du téléphone (#209) ─────────────────────────────────────────

const GO_RE = /^\/\?go=[a-z]+(?:-\d{1,12})?$/;   // seules les pages du jeu prévues, jamais une autre adresse

self.addEventListener('push', (event) => {
  let m = {};
  try { m = event.data?.json() || {}; } catch (_) { /* message illisible : texte neutre, une notification est toujours due */ }
  const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  event.waitUntil(self.registration.showNotification(text(m.t, 120) || 'DIG!', {
    body: text(m.b, 500), tag: text(m.g, 60) || 'dig', icon: '/assets/pwa/digling-192.png', badge: '/assets/pwa/badge-96.png',
    data: { url: GO_RE.test(m.u) ? m.u : '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find(c => new URL(c.url).pathname === '/' && c.visibilityState === 'visible') || wins.find(c => new URL(c.url).pathname === '/');
    if (win) {   // partie déjà ouverte : aucun rechargement
      win.postMessage({ type: 'dig-go', url });
      try { await win.focus(); return; } catch (_) { /* focus refusé : nouvelle fenêtre */ }
    }
    await self.clients.openWindow(url);
  })());
});

// Le navigateur a renouvelé son abonnement : même appareil, même compte (vérifié par le serveur avec la session)
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const old = event.oldSubscription, key = old?.options?.applicationServerKey;
    if (!old) return;
    const sub = event.newSubscription || (key && await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    if (!sub) return;
    const res = await fetch('/api/push/renew', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldEndpoint: old.endpoint, subscription: sub.toJSON() }) });
    if (!res.ok) await sub.unsubscribe();
  })().catch(() => {}));
});
