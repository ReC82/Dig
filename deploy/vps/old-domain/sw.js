// Ancienne adresse de DIG! (#140) : retire l'ancien service worker et ses copies, pour que la page « a déménagé » s'affiche toujours.
// localStorage (partie d'un invité) n'est pas touché.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('dig-')) await caches.delete(k);
  await self.clients.claim();
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
