'use strict';
/**
 * companyRoutes.js — Routes HTTP des Compagnies (pilote duos, #82). Montées par index.js.
 *
 * Joueur (session d'un compte inscrit ; 404 `companies_off` si le drapeau est OFF) :
 *   GET  /api/companies/state                     ma compagnie, invitations reçues, classement de la saison, règles
 *   POST /api/companies                           { name, acceptRules } créer (règles acceptées)
 *   GET  /api/companies/invitees?q=…              suggestions de pseudos (fondateur avec une place libre ; pseudo seul)
 *   POST /api/companies/invite                    { username } invitation nominative (fondateur)
 *   POST /api/companies/invite-link               nouveau lien d'invitation (annule le précédent)
 *   POST /api/companies/invites/:id/cancel        annuler une invitation envoyée (fondateur)
 *   POST /api/companies/invites/:id/decline       refuser une invitation reçue
 *   GET  /api/companies/invites/preview?token=…|id=…  aperçu avant acceptation
 *   POST /api/companies/join                      { token | inviteId, acceptRules } rejoindre
 *   POST /api/companies/leave                     { confirm: true } partir (à tout moment)
 *   POST /api/companies/exclude                   { memberId } exclure le partenaire (fondateur, après 48 h)
 * Admin : GET /api/admin/companies, PUT /api/admin/companies/settings, POST /api/admin/companies/:id/rename,
 *         POST /api/admin/companies/:id/remove.
 */

const companies = require('./companies');

function send(res, err, label) {
  if (err instanceof companies.CompanyError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[${label}]`, err);
  return res.status(500).json({ error: 'Erreur serveur.' });
}

function register(app, { limit, requireAdmin, actorOf }) {
  const player = (label, fn) => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try {
      if (!companies.accessFor(req.session.userId).allowed) return res.status(404).json({ error: 'Compagnies indisponibles.', code: 'companies_off' });
      res.json(fn(req.session.userId, req.body ?? {}, req));
    } catch (err) { send(res, err, label); }
  };
  const state = uid => companies.stateFor(uid);

  app.get('/api/companies/state', limit.companies, player('GET /api/companies/state', uid => state(uid)));
  app.post('/api/companies', limit.companies, player('POST /api/companies', (uid, b, req) => {
    companies.create(uid, { name: b.name, acceptRules: b.acceptRules, ip: req.ip });
    return state(uid);
  }));
  app.get('/api/companies/invitees', limit.companySearch, player('GET invitees', (uid, b, req) => companies.searchInvitees(uid, typeof req.query.q === 'string' ? req.query.q : '')));
  app.post('/api/companies/invite', limit.companies, player('POST invite', (uid, b) => ({ ...companies.inviteUser(uid, { username: b.username }), state: state(uid) })));
  app.post('/api/companies/invite-link', limit.companies, player('POST invite-link', uid => ({ ...companies.inviteLink(uid), state: state(uid) })));
  app.post('/api/companies/invites/:id/cancel', limit.companies, player('POST cancel', (uid, b, req) => { companies.cancelInvite(uid, req.params.id); return state(uid); }));
  app.post('/api/companies/invites/:id/decline', limit.companies, player('POST decline', (uid, b, req) => { companies.declineInvite(uid, req.params.id); return state(uid); }));
  app.get('/api/companies/invites/preview', limit.companies, player('GET preview', (uid, b, req) =>
    companies.previewInvite(uid, { token: req.query.token != null ? String(req.query.token) : undefined, inviteId: req.query.id })));
  app.post('/api/companies/join', limit.companies, player('POST join', (uid, b, req) => {
    companies.join(uid, { token: b.token, inviteId: b.inviteId, acceptRules: b.acceptRules, ip: req.ip });
    return state(uid);
  }));
  app.post('/api/companies/leave', limit.companies, player('POST leave', (uid, b, req) => ({ ...companies.leave(uid, { confirm: b.confirm, ip: req.ip }), state: state(uid) })));
  app.post('/api/companies/exclude', limit.companies, player('POST exclude', (uid, b) => ({ ...companies.exclude(uid, { memberId: b.memberId }), state: state(uid) })));

  // Admin
  const admin = (label, fn) => (req, res) => { try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); } catch (err) { send(res, err, label); } };
  app.get('/api/admin/companies', requireAdmin, admin('GET /api/admin/companies', () => { companies.freezeClosed(); return companies.adminView(); }));
  app.put('/api/admin/companies/settings', requireAdmin, admin('PUT /api/admin/companies/settings', req => {
    companies.updateSettings(req.body ?? {}, { actor: actorOf(req) });
    return companies.adminView();
  }));
  app.post('/api/admin/companies/:id/rename', requireAdmin, admin('POST rename', req => {
    companies.adminRename(req.params.id, req.body?.name, { actor: actorOf(req) });
    return companies.adminView();
  }));
  app.post('/api/admin/companies/:id/remove', requireAdmin, admin('POST remove', req => {
    companies.adminRemove(req.params.id, req.body?.userId, { actor: actorOf(req) });
    return companies.adminView();
  }));
}

module.exports = { register };
