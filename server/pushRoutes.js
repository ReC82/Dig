'use strict';
/**
 * pushRoutes.js — routes des notifications du téléphone (#209). Compte connecté obligatoire ; toute écriture vient du jeu lui-même
 * (origine contrôlée, en plus du cookie SameSite) ; l'adresse d'abonnement n'est jamais renvoyée ni journalisée.
 */
const push = require('./push');

/** Requête émise par une page de CE site ? (navigateurs : Sec-Fetch-Site ou Origin toujours présents sur une écriture) */
function sameOrigin(req) {
  const site = req.get('Sec-Fetch-Site'), origin = req.get('Origin');
  if (site && site !== 'same-origin') return false;
  if (!origin) return true;
  try { return new URL(origin).host === req.get('Host'); } catch (_) { return false; }
}

function registerPushRoutes(app, { limit, requireUser, requireAdmin }) {
  const route = fn => async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      if (req.method !== 'GET' && !sameOrigin(req)) return res.status(403).json({ error: 'Requête refusée.' });
      res.json(await fn(req, req.session.userId));
    } catch (err) {
      if (err instanceof push.PushError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error(`[push] ${req.method} ${req.path}`, err.message);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  const ctx = req => ({ sid: req.sessionID, ua: req.get('User-Agent'), site: req.hostname });
  const body = req => (req.body && typeof req.body === 'object' ? req.body : {});

  app.post('/api/push/state',       limit.push, requireUser, route((req, uid) => push.view(uid, { endpoint: body(req).endpoint, sid: req.sessionID })));   // POST : l'adresse reste hors des journaux d'accès
  app.post('/api/push/check',       limit.push, requireUser, route((req, uid) => push.check(uid, body(req), ctx(req))));
  app.post('/api/push/subscribe',   limit.push, requireUser, route((req, uid) => push.subscribe(uid, body(req), ctx(req))));
  app.post('/api/push/renew',       limit.push, requireUser, route((req, uid) => push.renew(uid, body(req), ctx(req))));
  app.post('/api/push/unsubscribe', limit.push, requireUser, route((req, uid) => push.unsubscribe(uid, body(req))));
  app.put('/api/push/prefs',        limit.push, requireUser, route((req, uid) => push.setPrefs(uid, body(req))));
  app.post('/api/push/test',        limit.pushTest, requireUser, route((req, uid) => push.sendTest(uid, body(req))));

  app.get('/api/admin/push', requireAdmin, route(() => push.adminView()));
  app.put('/api/admin/push', requireAdmin, route(req => {
    const settings = push.updateSettings(body(req));
    try { require('./news')._internal._log(null, 'push_settings', settings); } catch (_) { /* journal facultatif */ }
    return push.adminView();
  }));
}

module.exports = { registerPushRoutes, sameOrigin };
