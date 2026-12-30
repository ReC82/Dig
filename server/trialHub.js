/**
 * trialHub.js — liste des essais rapides ouverts à un compte, pour Paramètres → Bêta → « Essais rapides » (#269). Lecture seule.
 * Un essai = un drapeau `publicLocked` + `testReady` de previews.js (jamais réel, isolation testée), en mode TEST. `anim` : démonstration
 * visuelle des Diglings animés (#185). Aucune donnée du compte n'est lue ni écrite.
 */
'use strict';
const previews = require('./previews');

const KEYS = Object.keys(previews.FEATURES).filter(k => previews.FEATURES[k].publicLocked && previews.FEATURES[k].testReady);

function view(userId) {
  const open = KEYS.filter(k => { const a = previews.access(k, userId); return a.allowed && a.sandbox; });
  let demo = null;
  try { demo = require('./creatures').animDemo(); } catch (err) { console.error('[essais] démonstration', err); }
  return { open: demo ? [...open, 'anim'] : open, anim: demo && { ...demo, mode: 'test' } };
}

function register(app, { limit }) {
  app.get('/api/quick-trials', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(view(req.session.userId)); } catch (err) { console.error('[GET /api/quick-trials]', err); return res.status(500).json({ error: 'Erreur serveur.' }); }
  });
}
module.exports = { KEYS, view, register };
