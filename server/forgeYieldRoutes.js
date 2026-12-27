'use strict';
/**
 * forgeYieldRoutes.js — Essai gratuit du Rendement de la Forge (#204). Joueur : 401 invité, 404 si fermé ; chaque réponse contient la vue à jour `yield`.
 *   GET  /api/forge-yield
 *   POST /api/forge-yield/mine    { material, block, count, by, touched, requestId }   un bloc de la mini-mine (ou dix)
 *   POST /api/forge-yield/carve   { material, requestId }                              pierre d'affinité d'essai
 *   POST /api/forge-yield/upgrade { material, level, version, requestId }
 *   POST /api/forge-yield/reset   { requestId }
 * Mode et bac à sable : 🧪 Avant-premières. Compteur de requêtes à part : l'essai n'entame pas le quota du vrai village.
 */
const trial = require('./forgeYield');
const { VillageError } = require('./village');

function register(app, { limit }) {
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); } catch (err) {
      if (!(err instanceof VillageError)) { console.error(`[${method.toUpperCase()} ${path}]`, err); return res.status(500).json({ error: 'Erreur serveur.' }); }
      let view = null;
      if (err.status === 409) { try { view = trial.playerView(uid); } catch (_) { view = null; } }
      return res.status(err.status).json({ error: err.message, code: err.code, ...(view ? { yield: view } : {}) });
    }
  });
  player('get', '/api/forge-yield', limit.profile, uid => trial.playerView(uid));
  for (const k of ['mine', 'carve', 'upgrade', 'reset']) player('post', `/api/forge-yield/${k}`, limit.yieldTest, (uid, b) => ({ ok: true, ...trial[k](uid, b), yield: trial.playerView(uid) }));
}

module.exports = { register };
