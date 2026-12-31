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
 *   POST /api/rage/force         { requestId, controllerId } boire une Potion de Force (#242)
 *   POST /api/rage/dexterity    { requestId, controllerId } boire une Potion de Dextérité (#275)
 *   POST /api/rage/seen          {} notifications de paliers vues
 * Essai gratuit des potions (#139, mode `test` de `rage_potions` ; mine d'essai isolée, ragePotionTest.js) :
 *   GET  /api/rage/test ; POST /api/rage/test/{drink,refill,hold,hold-cancel,break,mine}
 * Admin :
 *   GET  /api/admin/rage         réglages, surveillance, journal
 *   PUT  /api/admin/rage         { settings: { threshold?, naturalSecs?, … } }
 *   POST /api/admin/rage/grant   { username, item?, qty?, fillGauge? } outil de recette (journalisé)
 */
const rage     = require('./rage');
const previews = require('./previews');
const trial    = require('./ragePotionTest');
const force    = require('./forcePotion');
const dexterity = require('./dexterityPotion');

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
  const player = (path, fn, label, lim = limit.rage) => app.post(path, lim, (req, res) => {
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
  app.get('/api/rage', limit.rage, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(rage.playerView(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/rage'); }
  });
  player('/api/rage/activate', rage.activate, 'POST /api/rage/activate');
  player('/api/rage/force', force.drink, 'POST /api/rage/force');   // #242
  player('/api/rage/dexterity', dexterity.drink, 'POST /api/rage/dexterity');   // #275
  player('/api/rage/hold', rage.holdStart, 'POST /api/rage/hold');
  player('/api/rage/hold-cancel', uid => rage.holdCancel(uid), 'POST /api/rage/hold-cancel');
  player('/api/rage/break', rage.breakBlock, 'POST /api/rage/break');
  player('/api/rage/seen', uid => rage.markSeen(uid), 'POST /api/rage/seen');
  // Essai des potions : aucun rapport avec l'appareil qui tient la vraie partie, compteur de requêtes à part
  app.get('/api/rage/test', limit.rageTest, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(trial.view(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/rage/test'); }
  });
  for (const [path, fn] of Object.entries({ drink: trial.drink, refill: trial.refill, hold: trial.hold, 'hold-cancel': trial.holdCancel, break: trial.breakBlock, mine: trial.mine })) {
    player(`/api/rage/test/${path}`, (uid, b) => fn(uid, b), `POST /api/rage/test/${path}`, limit.rageTest);
  }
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
