'use strict';
/**
 * rageRoutes.js — Routes du mode Rage et des potions (#166).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé ») :
 *   GET  /api/rage               jauge, Rage active, potions, paliers de profondeur (attribution rétroactive idempotente)
 *   POST /api/rage/activate      { source: 'gauge'|'potion', item?, requestId, controllerId }
 *   POST /api/rage/hold          { seq, depth, controllerId } début du maintien (horodatage serveur)
 *   POST /api/rage/hold-cancel   {} maintien relâché
 *   POST /api/rage/break         { seq, depth, requestId, controllerId } fin du maintien → destruction enregistrée
 *   POST /api/rage/seen          {} notifications de paliers vues
 * Admin :
 *   GET  /api/admin/rage         réglages, surveillance, journal
 *   PUT  /api/admin/rage         { settings: { threshold?, naturalSecs?, … } }
 *   POST /api/admin/rage/grant   { username, item?, qty?, fillGauge? } outil de recette (journalisé)
 */
const rage     = require('./rage');
const previews = require('./previews');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof rage.RageError) {
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(res.req.session.userId));
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    }
    if (err instanceof previews.PreviewError) return res.status(err.status).json({ error: err.message, code: err.code });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (path, fn, label, lim = limit.shop) => app.post(path, lim, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const userId = req.session.userId;
    if (!userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    const b = req.body ?? {};
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    try { res.json({ ok: true, serverNow: Date.now(), ...fn(userId, b, { mayWrite: () => playSession.mayWrite(userId, b.controllerId) }) }); }
    catch (err) { fail(res, err, label); }
  });
  app.get('/api/rage', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(rage.playerView(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/rage'); }
  });
  player('/api/rage/activate', rage.activate, 'POST /api/rage/activate');
  player('/api/rage/hold', rage.holdStart, 'POST /api/rage/hold', limit.profile);
  player('/api/rage/hold-cancel', uid => rage.holdCancel(uid), 'POST /api/rage/hold-cancel', limit.profile);
  player('/api/rage/break', rage.breakBlock, 'POST /api/rage/break', limit.profile);
  player('/api/rage/seen', uid => rage.markSeen(uid), 'POST /api/rage/seen', limit.profile);
  app.get('/api/admin/rage', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(rage.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/rage'); }
  });
  app.post('/api/admin/rage/grant', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(rage.adminGrant(req.body ?? {}, { actor: actorOf(req) })); } catch (err) { fail(res, err, 'POST /api/admin/rage/grant'); }
  });
  app.put('/api/admin/rage', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const r = rage.updateSettings((req.body ?? {}).settings, { actor: actorOf(req) });
      res.json({ ...r, ...rage.adminView() });
    } catch (err) { fail(res, err, 'PUT /api/admin/rage'); }
  });
}

module.exports = { register };
