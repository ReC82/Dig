'use strict';
/**
 * vipRoutes.js — Routes du Pass VIP (#130). Architecture isolée : aucune route de paiement, aucun avantage branché.
 *
 * Joueur (session ; 404 identique pour « fermé » et « compte non listé », via previews.access de #131) :
 *   GET  /api/me/vip                       statut (actif, jusqu'au, jours restants, sans renouvellement), avantages
 *                                          à l'étude (tous inactifs), règles de la récompense VIP du parrainage
 * Admin :
 *   GET  /api/admin/vip                    réglages, catalogue d'étude, totaux, attributions, aperçu rétroactif, journal
 *   PUT  /api/admin/vip/settings           réglages (activer la récompense parrainage : GO + note + avant-première publique)
 *   POST /api/admin/vip/grants             { userId, days, source, note, go, requestId } attribution manuelle
 *   POST /api/admin/vip/grants/:id/revoke  { reason } révocation
 */

const vip = require('./vip');

function send(res, err, label) {
  if (err instanceof vip.VipError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[${label}]`, err);
  return res.status(500).json({ error: 'Erreur serveur.' });
}

function register(app, { limit, requireAdmin, actorOf }) {
  const wrap = (label, fn) => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req, res)); } catch (err) { send(res, err, label); }
  };

  app.get('/api/me/vip', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session?.userId) return res.status(401).json({ error: 'Non connecté.' });
    try {
      const v = vip.playerView(req.session.userId);
      if (!v) return res.status(404).json({ error: 'Introuvable.' });
      return res.json(v);
    } catch (err) { return send(res, err, 'GET /api/me/vip'); }
  });

  app.get('/api/admin/vip', requireAdmin, wrap('GET /api/admin/vip', () => vip.adminView()));
  app.put('/api/admin/vip/settings', requireAdmin, wrap('PUT /api/admin/vip/settings',
    req => ({ settings: vip.updateSettings(req.body ?? {}, { actor: actorOf(req) }) })));
  app.post('/api/admin/vip/grants', requireAdmin, wrap('POST /api/admin/vip/grants', req => {
    const b = req.body ?? {};
    return vip.adminGrant({ userId: b.userId, days: b.days, source: b.source ?? 'admin', note: b.note, go: b.go },
      { actor: actorOf(req), requestId: b.requestId ?? null });
  }));
  app.post('/api/admin/vip/grants/:id/revoke', requireAdmin, wrap('POST /api/admin/vip/grants/:id/revoke',
    req => vip.revokeGrant(req.params.id, { actor: actorOf(req), reason: req.body?.reason })));
}

module.exports = { register };
