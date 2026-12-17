'use strict';
/**
 * bombRoutes.js — Routes des bombes spécialisées (#146).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé ») :
 *   GET  /api/bombs            barème, compatibilités, mes bombes, utilisation en attente de reprise, mes derniers achats
 *   POST /api/bombs/buy        { item, qty, unitCents, requestId, controllerId } achat atomique et idempotent
 *   POST /api/bombs/use        { item, seq, depth, requestId, controllerId } utilisation atomique et idempotente
 *   PUT  /api/bombs/prefs      { confirm: bool } confirmation avant explosion (préférence du compte)
 * Admin :
 *   GET  /api/admin/bombs      barème, compatibilités, matériaux, surveillance, journal
 *   PUT  /api/admin/bombs      { items: { [bombe]: { priceCents?, enabled?, compat? } } }
 */
const bombs    = require('./bombs');
const previews = require('./previews');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof bombs.BombError) {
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
  app.get('/api/bombs', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(bombs.playerView(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/bombs'); }
  });
  player('/api/bombs/buy', bombs.buy, 'POST /api/bombs/buy');
  player('/api/bombs/use', bombs.use, 'POST /api/bombs/use');
  app.put('/api/bombs/prefs', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json({ ok: true, prefs: bombs.setPrefs(req.session.userId, { confirm: (req.body ?? {}).confirm }) }); } catch (err) { fail(res, err, 'PUT /api/bombs/prefs'); }
  });
  app.get('/api/admin/bombs', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(bombs.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/bombs'); }
  });
  app.put('/api/admin/bombs', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const r = bombs.updateSettings({ items: (req.body ?? {}).items }, { actor: actorOf(req) });
      res.json({ ...r, ...bombs.adminView() });
    } catch (err) { fail(res, err, 'PUT /api/admin/bombs'); }
  });
}

module.exports = { register };
