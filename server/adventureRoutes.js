'use strict';
/**
 * adventureRoutes.js — Aventures de découverte (#188), essai gratuit isolé.
 *
 * Joueur (401 invité ; 404 identique pour « fermé » et « compte non listé ») ; chaque réponse contient la vue à jour `adventures` :
 *   GET  /api/adventures
 *   POST /api/adventures/depart  { kind: adventure | expedition, diglingId, placeId?, requestId }
 *   POST /api/adventures/claim   { run } butin d'essai d'une expédition rentrée
 *   POST /api/adventures/seen    { placeId } fenêtre de découverte lue
 * Admin :
 *   GET/PUT /api/admin/adventures         durées, énergie, butins, lieux fermés ; comptes et dernières sorties
 *   POST    /api/admin/adventures/finish  { userId } fait rentrer les sorties d'essai d'un compte
 */
const adventures = require('./adventures');

function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label, extra = {}) => {
    if (err instanceof adventures.AdventureError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...extra });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); }
    catch (err) {
      let view = null;
      if (err.status === 409) { try { view = adventures.playerView(uid); } catch (_) { view = null; } }
      return fail(res, err, `${method.toUpperCase()} ${path}`, view ? { adventures: view } : {});
    }
  });
  player('get', '/api/adventures', limit.profile, uid => adventures.playerView(uid));
  for (const k of ['depart', 'claim', 'seen']) player('post', `/api/adventures/${k}`, limit.creatures, (uid, b) => ({ ok: true, ...adventures[k](uid, b), adventures: adventures.playerView(uid) }));

  const admin = (method, path, fn) => app[method](path, requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...adventures.adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  admin('get', '/api/admin/adventures', () => ({}));
  admin('put', '/api/admin/adventures', req => adventures.updateSettings(req.body ?? {}, { actor: actorOf(req) }));
  admin('post', '/api/admin/adventures/finish', req => adventures.finish(req.body?.userId, { actor: actorOf(req) }));
}

module.exports = { register };
