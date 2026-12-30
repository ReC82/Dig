'use strict';
/**
 * sealRoutes.js — Sceaux de maîtrise (#232) et leur essai rapide.
 *
 * Joueur (401 invité, 404 fermé) ; chaque réponse contient la vue à jour `seals` :
 *   GET  /api/seals
 *   POST /api/seals/learn  { creatureUuid, sealId, requestId }
 *   POST /api/seals/equip  { creatureUuid, slot?, sealId | null, requestId }   slot : attack | guard | talent (défaut) ; null = action de base ou talent natal
 *   POST /api/seals/sell   { sealId, qty, unitCoins, requestId, controllerId }
 *   POST /api/seals/seen   { sealIds }
 * Admin : GET/PUT /api/admin/seals   barème { intro, drop, prices, seals } ; { dryRun: true } = aperçu chiffré, rien n'est enregistré
 */
const seals = require('./seals');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label, extra = {}) => {
    if (err instanceof seals.SealError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...extra });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId, b = req.body ?? {};
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    try { const r = fn(uid, b), view = seals.playerView(uid); return view ? res.json({ ok: true, ...r, seals: view }) : res.status(404).json({ error: 'Fonctionnalité indisponible.', code: 'preview_off' }); }
    catch (err) {
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(uid));
      return fail(res, err, `${method.toUpperCase()} ${path}`, err.status === 409 ? { seals: seals.playerView(uid) } : {});
    }
  });
  player('get', '/api/seals', limit.profile, () => ({}));
  player('post', '/api/seals/learn', limit.creatures, (uid, b) => seals.learn(uid, b));
  player('post', '/api/seals/equip', limit.creatures, (uid, b) => seals.equip(uid, b));
  player('post', '/api/seals/seen', limit.creatures, (uid, b) => seals.seen(uid, b));
  player('post', '/api/seals/sell', limit.shop, (uid, b) => seals.sell(uid, b, { mayWrite: () => playSession.mayWrite(uid, b.controllerId) }));

  const admin = (method, fn) => app[method]('/api/admin/seals', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...seals.adminView(), ...fn(req) }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/seals`); }
  });
  admin('get', () => ({}));
  admin('put', req => seals.updateSettings(req.body ?? {}, { actor: actorOf(req), dryRun: req.body?.dryRun === true }));

  require('./sealTrial').register(app, { limit });
}

module.exports = { register };
