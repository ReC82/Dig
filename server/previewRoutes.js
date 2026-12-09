'use strict';
/**
 * previewRoutes.js — Routes HTTP des avant-premières privées (#131). Montées par index.js.
 *
 * Joueur (session d'un compte inscrit) :
 *   GET  /api/previews              avant-premières ouvertes à CE compte (liste vide pour tous les autres)
 *   GET  /api/previews/:key         détail (stock et journal du bac à sable) ; 404 identique pour une clé
 *                                   inconnue, une fonctionnalité fermée ou un compte non listé
 * Admin :
 *   GET  /api/admin/previews                                 fonctionnalités, listes, bacs à sable, journal, disque
 *   PUT  /api/admin/previews/:key                            { mode, privateAccounts, pilotAccounts, note, go }
 *   GET  /api/admin/previews/:key/sandbox/:userId            bac à sable d'un compte (0 = état partagé)
 *   POST /api/admin/previews/:key/sandbox/:userId/inject     { item, qty, note } ressources FICTIVES
 *   POST /api/admin/previews/:key/sandbox/:userId/reset      { confirm: <clé> } efface ce bac à sable seulement
 */

const previews = require('./previews');

function send(res, err, label) {
  if (err instanceof previews.PreviewError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[${label}]`, err);
  return res.status(500).json({ error: 'Erreur serveur.' });
}

function register(app, { limit, requireAdmin, actorOf, pvpSettings = () => null }) {
  const player = (label, fn) => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(fn(req.session.userId, req)); } catch (err) { send(res, err, label); }
  };
  app.get('/api/previews', limit.profile, player('GET /api/previews', uid => ({ previews: previews.listFor(uid) })));
  app.get('/api/previews/:key', limit.profile, player('GET /api/previews/:key', (uid, req) => previews.viewFor(String(req.params.key), uid)));

  const admin = (label, fn) => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) { send(res, err, label); }
  };
  const view = () => previews.adminView({ pvpSettings: pvpSettings() });
  app.get('/api/admin/previews', requireAdmin, admin('GET /api/admin/previews', view));
  app.put('/api/admin/previews/:key', requireAdmin, admin('PUT /api/admin/previews/:key', req => {
    previews.updateSettings(String(req.params.key), req.body ?? {}, { actor: actorOf(req) });
    return view();
  }));
  app.get('/api/admin/previews/:key/sandbox/:userId', requireAdmin, admin('GET sandbox', req =>
    previews.adminSandbox(String(req.params.key), Number(req.params.userId))));
  app.post('/api/admin/previews/:key/sandbox/:userId/inject', requireAdmin, admin('POST inject', req => {
    const b = req.body ?? {};
    const r = previews.inject(String(req.params.key), Number(req.params.userId), b.item, Number(b.qty), { actor: actorOf(req), note: b.note });
    return { ...r, sandbox: previews.adminSandbox(String(req.params.key), Number(req.params.userId)) };
  }));
  app.post('/api/admin/previews/:key/sandbox/:userId/reset', requireAdmin, admin('POST reset', req => {
    const r = previews.resetSandbox(String(req.params.key), Number(req.params.userId), { confirm: req.body?.confirm, actor: actorOf(req) });
    return { ...r, sandbox: previews.adminSandbox(String(req.params.key), Number(req.params.userId)) };
  }));
}

module.exports = { register };
