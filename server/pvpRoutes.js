'use strict';
/**
 * pvpRoutes.js — Routes HTTP des duels PvP (#126). Montées par index.js.
 *
 * Joueur (session d'un compte inscrit ; 404 `pvp_off` si le drapeau est OFF ou si le compte n'est pas pilote) :
 *   GET  /api/pvp/state                 état du jour, manche à jouer, défis en attente, défis ouverts au même palier, historique
 *   GET  /api/pvp/duels/:id             un duel du joueur (configuration de l'arène si sa manche est à jouer)
 *   POST /api/pvp/challenges            { tier } ou { durationS } : lancer un défi à la durée choisie (réserve ce palier du jour)
 *   POST /api/pvp/duels/:id/accept      relever un défi ouvert (atomique, réserve le quota, même configuration)
 *   POST /api/pvp/duels/:id/submit      { taps:number[], broken, hpLeft } fin de manche, idempotent
 *   POST /api/pvp/intro-seen            { action: 'open'|'close' } popup de lancement fermée (une fois par compte)
 *   POST /api/pvp/collect               { controllerId } verse les fragments gagnés dans la sauvegarde
 * Admin : GET /api/admin/pvp, PUT /api/admin/pvp/settings.
 */

const pvp = require('./pvpDuels');

function send(res, err, label) {
  if (err instanceof pvp.PvpError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error(`[${label}]`, err);
  return res.status(500).json({ error: 'Erreur serveur.' });
}

function register(app, { limit, requireAdmin, runTransaction, getUserSave, upsertUserSave, logUserEvent, playSession, notControllerBody, actorOf }) {
  const player = (label, fn) => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try {
      // Drapeau OFF ou compte non pilote : API inaccessible (404), avant toute lecture du duel
      if (!pvp.accessFor(req.session.userId).allowed) return res.status(404).json({ error: 'Duels indisponibles.', code: 'pvp_off' });
      res.json(fn(req.session.userId, req));
    } catch (err) { send(res, err, label); }
  };
  const view = (userId, d) => pvp.duelFor(userId, d.id);

  app.get('/api/pvp/state', limit.pvp, player('GET /api/pvp/state', uid => pvp.stateFor(uid)));
  app.get('/api/pvp/duels/:id', limit.pvp, player('GET /api/pvp/duels/:id', (uid, req) => pvp.duelFor(uid, String(req.params.id))));
  app.post('/api/pvp/challenges', limit.pvp, player('POST /api/pvp/challenges', (uid, req) => {
    const b = req.body ?? {};
    return view(uid, pvp.createChallenge(uid, { tier: b.tier, durationS: b.durationS }));
  }));
  app.post('/api/pvp/duels/:id/accept', limit.pvp, player('POST accept', (uid, req) => view(uid, pvp.acceptChallenge(uid, String(req.params.id)))));
  app.post('/api/pvp/duels/:id/submit', limit.pvp, player('POST submit', (uid, req) => view(uid, pvp.submit(uid, String(req.params.id), req.body ?? {}))));
  app.post('/api/pvp/intro-seen', limit.pvp, player('POST intro-seen', (uid, req) => pvp.markIntroSeen(uid, req.body?.action)));

  // Versement des fragments gagnés : lecture, crédit, révision et marquage dans UNE transaction (#100/#103/#104)
  app.post('/api/pvp/collect', limit.chest, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
      const userId = req.session.userId;
      const { controllerId } = req.body ?? {};
      if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) {
        return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
      }
      if (!pvp.accessFor(userId).allowed) return res.status(404).json({ error: 'Duels indisponibles.', code: 'pvp_off' });
      const out = runTransaction(() => {
        if (!playSession.mayWrite(userId, controllerId)) return { status: 409, ...notControllerBody(userId) };
        if (!pvp.pendingFragments(userId)) return { delivered: 0 };
        const row = getUserSave(userId);
        if (!row) return { status: 404, error: 'Sauvegarde introuvable : joue quelques blocs puis réessaie.' };
        let data;
        try { data = JSON.parse(row.data); } catch { return { status: 500, error: 'Sauvegarde corrompue.' }; }
        const d = pvp.deliverInto(userId, data);
        const { version } = upsertUserSave(userId, JSON.stringify(data));
        logUserEvent(userId, 'pvp_fragments_delivered', { fragments: d.fragments, duels: d.duels });
        return { delivered: d.fragments, revision: version, newRelicFragments: data.relicFragments };
      });
      if (out.error) return res.status(out.status).json({ error: out.error, ...(out.notController ? { notController: true } : {}), ...(out.adminReset ? { adminReset: true } : {}) });
      res.json({ ok: true, ...out });
    } catch (err) { send(res, err, 'POST /api/pvp/collect'); }
  });

  // Admin
  const admin = (label, fn) => (req, res) => { try { res.setHeader('Cache-Control', 'no-store'); res.json(fn(req)); } catch (err) { send(res, err, label); } };
  app.get('/api/admin/pvp', requireAdmin, admin('GET /api/admin/pvp', () => pvp.adminView()));
  app.put('/api/admin/pvp/settings', requireAdmin, admin('PUT /api/admin/pvp/settings', req => {
    pvp.updateSettings(req.body ?? {}, { actor: actorOf(req) });
    return pvp.adminView();
  }));
}

module.exports = { register };
