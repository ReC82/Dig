'use strict';
/**
 * foundryRoutes.js — Essai gratuit de la Fonderie (#203). Joueur : 401 invité, 404 si fermé ; chaque réponse contient la vue à jour `foundry`.
 *   GET  /api/foundry
 *   POST /api/foundry/place   { x, y, requestId }                     pose ou déplacement sur la copie du terrain
 *   POST /api/foundry/start   { recipe, qty, version, requestId }     fonte de minerais d'essai
 *   POST /api/foundry/collect { requestId }                           stock prêt → inventaire d'essai
 *   POST /api/foundry/reset   { requestId }                           recommencer l'essai
 * Aucun outil admin propre : mode et bac à sable dans 🧪 Avant-premières, recette dans les réglages de la fonte.
 */
const foundry = require('./foundry');
const { VillageError } = require('./village');

function register(app, { limit }) {
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); } catch (err) {
      if (!(err instanceof VillageError)) { console.error(`[${method.toUpperCase()} ${path}]`, err); return res.status(500).json({ error: 'Erreur serveur.' }); }
      let view = null;
      if (err.status === 409) { try { view = foundry.playerView(uid); } catch (_) { view = null; } }
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...(view ? { foundry: view } : {}) });
    }
  });
  player('get', '/api/foundry', limit.profile, uid => foundry.playerView(uid));
  for (const k of ['place', 'start', 'collect', 'reset']) player('post', `/api/foundry/${k}`, limit.village, (uid, b) => ({ ok: true, ...foundry[k](uid, b), foundry: foundry.playerView(uid) }));
}

module.exports = { register };
