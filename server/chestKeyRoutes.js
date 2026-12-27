'use strict';
/**
 * chestKeyRoutes.js — Routes des clés de coffre (#182). La fabrication est dans villageRoutes.js (/api/village/keys/*).
 *
 * Joueur (404 identique pour « fonctionnalité fermée » et « compte non listé », 401 invité) :
 *   GET  /api/chest-keys        mes clés, ouverture payée en attente de reprise
 *   POST /api/chest-keys/use    { item, seq, depth, requestId, controllerId } ouverture atomique et idempotente du coffre courant
 * Admin :
 *   GET/PUT /api/admin/chest-keys, POST /api/admin/chest-keys/kit { userId }   réglages et kit de recette
 */
const keys     = require('./chestKeys');
const previews = require('./previews');
const { VillageError } = require('./village');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof keys.KeyError || err instanceof VillageError || err instanceof previews.PreviewError) {
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(res.req.session.userId));
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    }
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const route = (method, path, guards, fn) => app[method](path, ...guards, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) { fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  const player = (req, res, next) => (req.session.userId ? next() : res.status(401).json({ error: 'Non connecté.', code: 'no_session' }));

  route('get', '/api/chest-keys', [limit.profile, player], req => keys.playerView(req.session.userId));
  route('post', '/api/chest-keys/use', [limit.shop, player], req => {
    const b = req.body ?? {};
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) throw new keys.KeyError(400, 'Champ "controllerId" invalide.', 'bad_controller');
    return { ok: true, ...keys.use(req.session.userId, b, { mayWrite: () => playSession.mayWrite(req.session.userId, b.controllerId) }) };
  });
  route('get', '/api/admin/chest-keys', [requireAdmin], () => keys.adminView());
  route('put', '/api/admin/chest-keys', [requireAdmin], req => ({ ...keys.updateSettings(req.body ?? {}, { actor: actorOf(req) }), ...keys.adminView() }));
  route('post', '/api/admin/chest-keys/kit', [requireAdmin], req => ({ given: keys.giveKit(req.body?.userId, { actor: actorOf(req) }), ...keys.adminView() }));
}

module.exports = { register };
