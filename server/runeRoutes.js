'use strict';
/**
 * runeRoutes.js — Routes des runes de transmutation (#144).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé ») :
 *   GET  /api/runes            barème des runes, matériaux découverts, mes runes, effet actif, mes derniers achats
 *   POST /api/runes/buy        { item, qty, unitCents, requestId, controllerId } achat atomique et idempotent
 *   POST /api/runes/activate   { item, requestId, skipCurrent, controllerId } activation atomique et idempotente
 * Admin :
 *   GET  /api/admin/runes      barème, réglages, surveillance, effets actifs, journal
 *   PUT  /api/admin/runes      { pct?, minCoins?, blocksPerRune?, rarityMult?, prices? }
 */
const runes    = require('./runes');
const previews = require('./previews');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof runes.RuneError) {
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(res.req.session.userId));
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    }
    if (err instanceof previews.PreviewError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (path, fn, label) => app.post(path, limit.shop, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const userId = req.session.userId;
    if (!userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    const b = req.body ?? {};
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    try {
      const r = fn(userId, b, { mayWrite: () => playSession.mayWrite(userId, b.controllerId) });
      res.json({ ok: true, ...r, ...(r.coinsCents != null ? { newCoinsCents: r.coinsCents, newCoins: r.coinsCents / 100 } : {}) });
    } catch (err) { fail(res, err, label); }
  });
  app.get('/api/runes', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(runes.playerView(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/runes'); }
  });
  player('/api/runes/buy', runes.buy, 'POST /api/runes/buy');
  player('/api/runes/activate', runes.activate, 'POST /api/runes/activate');
  app.get('/api/admin/runes', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(runes.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/runes'); }
  });
  app.put('/api/admin/runes', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const b = req.body ?? {};
      const r = runes.updateSettings({ pct: b.pct, minCoins: b.minCoins, blocksPerRune: b.blocksPerRune, rarityMult: b.rarityMult, coef: b.coef, exponent: b.exponent, prices: b.prices }, { actor: actorOf(req) });
      res.json({ ...r, ...runes.adminView() });
    } catch (err) { fail(res, err, 'PUT /api/admin/runes'); }
  });
}

module.exports = { register };
