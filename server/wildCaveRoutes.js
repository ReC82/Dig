'use strict';
/**
 * wildCaveRoutes.js — Grottes sauvages PvE (#184).
 *
 * Joueur (401 invité ; 404 identique pour « fermé » et « compte non listé ») ; chaque réponse contient la vue à jour `caves` :
 *   GET  /api/caves
 *   POST /api/caves/start  { caveId, stageId, creatureUuid, requestId }
 *   POST /api/caves/turn   { battleUuid, turn, action: attack | guard | skill }
 *   POST /api/caves/leave  { battleUuid }
 *   POST /api/caves/claim  { caveId }
 *   POST /api/caves/hatch  { caveId } œuf d'essai seulement (le vrai œuf éclot dans un incubateur)
 * Admin :
 *   GET/PUT /api/admin/caves             barème { waitMinutes: { niveau: minutes }, staminaCost, stages }, comptes, derniers combats
 *   POST    /api/admin/caves/skip-wait   { userId } lève l'attente en cours d'un compte en essai
 */
const caves   = require('./wildCave');
const explore = require('./creatureExplore');

function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label, extra = {}) => {
    if (err instanceof caves.CaveError || err instanceof explore.ExploreError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...extra });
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
      if (err.status === 409 || err.code === 'no_battle') { try { view = caves.playerView(uid); } catch (_) { view = null; } }
      return fail(res, err, `${method.toUpperCase()} ${path}`, view ? { caves: view } : {});
    }
  });
  player('get', '/api/caves', limit.profile, uid => caves.playerView(uid));
  for (const k of ['start', 'turn', 'leave', 'claim', 'hatch']) player('post', `/api/caves/${k}`, limit.creatures, (uid, b) => ({ ok: true, ...caves[k](uid, b), caves: caves.playerView(uid) }));

  const admin = (method, path, fn) => app[method](path, requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...caves.adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  admin('get', '/api/admin/caves', () => ({}));
  admin('put', '/api/admin/caves', req => caves.updateSettings(req.body ?? {}, { actor: actorOf(req) }));
  admin('post', '/api/admin/caves/skip-wait', req => caves.skipWait(req.body?.userId, { actor: actorOf(req) }));
}

module.exports = { register };
