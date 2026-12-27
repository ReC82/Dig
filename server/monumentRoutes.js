'use strict';
/**
 * monumentRoutes.js — Routes de l'inventaire permanent et des monuments communautaires (#132).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé », previews.access de #131) :
 *   GET  /api/monuments/access              { inventory, monuments, sandbox } pour CE compte (affichage de l'onglet)
 *   GET  /api/monuments                     stock, matériaux, monuments visibles (progression, contributeurs, galerie)
 *   GET  /api/monuments/history?monument=ID journal de mes dons (+ derniers dons de tous sur ce monument)
 *   POST /api/monuments/:id/contribute      { item, qty, requestId } don volontaire, transaction atomique et idempotente
 *
 *   POST /api/monuments/:id/participate     { requestId, rank, version } participation d'un monument V2 (#210)
 *
 * Admin :
 *   POST   /api/admin/monuments/sizing                { active?, days?, ratePct?, dailyMax?, strict? } simulateur V2 (#210)
 *   POST   /api/admin/monuments/:id/open              { go: 'GO', acceptBudget? } ouvre un chantier V2, règles figées
 *   POST   /api/admin/monuments/harvest               { on } bonus de récolte (interrupteur d'urgence)
 *   GET    /api/admin/monuments                       monuments (progression test/réelle), matériaux, journal, état IA
 *   POST   /api/admin/monuments                       ajouter
 *   PUT    /api/admin/monuments/:id                   modifier (dates, recette, visibilité, état, récompense…)
 *   DELETE /api/admin/monuments/:id                   supprimer (seulement sans don réel)
 *   POST   /api/admin/monuments/:id/image             générer UNE image IA low poly (une à la fois ; plafond facultatif, #154)
 *   POST   /api/admin/monuments/:id/image/:action     validate | discard | remove
 */

const monuments  = require('./monuments');
const parts      = require('./monumentParts');
const harvest    = require('./harvest');
const previews   = require('./previews');
const blockAi    = require('./blockAi');
const aiSpendCap = require('./aiSpendCap');

const MATERIAL_WORDS = { pierre: 'grey stone', minerai_fer: 'dark iron', minerai_or: 'polished gold', gres: 'sandstone', granite: 'granite',
  charbon: 'coal', rubis: 'ruby', argile: 'clay', minerai_argent: 'silver', obsidienne: 'obsidian', quartz: 'quartz' };

/** Générations en cours dans CE processus (id → promesse) ; un « pending » sans job = interrompu par un redémarrage. */
const _jobs = new Map();

function send(res, err, label) {
  if (err instanceof monuments.MonumentError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
  if (err instanceof previews.PreviewError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err instanceof blockAi.AiError) return res.status(err.status).json({ error: err.message, code: err.code ?? null });
  console.error(`[${label}]`, err);
  return res.status(500).json({ error: 'Erreur serveur.' });
}

function imagePrompt(m) {
  const main = m.parts ? m.parts.item : m.recipe[0]?.item;
  const mat = MATERIAL_WORDS[main] || String(main || 'stone').replace(/_/g, ' ');
  return {
    subject: `a small low-poly statue of Santa Claus sculpted in ${mat}`,
    details: `static pose, faceted low-poly sculpture on a simple square pedestal, the whole statue made of ${mat}, no text, no background scene`,
    palette: '',
  };
}

function aiState(m) {
  const st = m.imageState;
  if (st?.status === 'pending' && !_jobs.has(m.id)) return { ...st, status: 'error', error: 'Génération interrompue (serveur redémarré pendant l\'appel) : relance-la.' };
  return st;
}

function register(app, { limit, requireAdmin, actorOf }) {
  const player = (label, fn) => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(fn(req.session.userId, req)); } catch (err) { send(res, err, label); }
  };
  // Onglets « 🎒 Inventaire » et « 🦎 Diglings » : affichés seulement si le serveur ouvre l'inventaire à ce compte (invité : rien)
  app.get('/api/monuments/access', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.json({ inventory: false, monuments: false, sandbox: false, creatures: false });
    try {
      // #192 : onglet « 🦎 Diglings » de Collection (indépendant de l'inventaire) et son nom collectif (#163)
      const creatures = require('./creatures');
      const cre = !!creatures.access(req.session.userId);
      res.json({ ...monuments.accessInfo(req.session.userId), creatures: cre, ...(cre ? { naming: creatures.settings().naming } : {}) });
    } catch (err) { send(res, err, 'GET /api/monuments/access'); }
  });
  app.get('/api/monuments', limit.profile, player('GET /api/monuments', uid => monuments.playerView(uid)));
  app.get('/api/monuments/history', limit.profile, player('GET /api/monuments/history', (uid, req) =>
    monuments.history(uid, { monumentId: req.query.monument == null ? null : Number(req.query.monument), limit: req.query.limit })));
  app.post('/api/monuments/:id/contribute', limit.shop, player('POST /api/monuments/:id/contribute', (uid, req) =>
    monuments.contribute(uid, Number(req.params.id), req.body ?? {})));

  // #210 : une participation entière (recette du rang), renvoi sans second débit
  app.post('/api/monuments/:id/participate', limit.village || limit.shop, player('POST /api/monuments/:id/participate', (uid, req) =>
    parts.participate(uid, Number(req.params.id), req.body ?? {})));

  const admin = (label, fn) => async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(await fn(req)); } catch (err) { send(res, err, label); }
  };
  const view = () => {
    const v = monuments.adminView();
    v.monuments = v.monuments.map(m => ({ ...m, imageState: aiState(m) }));
    const cap = aiSpendCap.policy();
    v.ai = { ...blockAi.status(), capEnabled: cap.enabled, capUsd: cap.capUsd };
    return v;
  };
  app.get('/api/admin/monuments', requireAdmin, admin('GET /api/admin/monuments', view));
  app.post('/api/admin/monuments', requireAdmin, admin('POST /api/admin/monuments', req => {
    const m = monuments.saveMonument(null, req.body ?? {}, { actor: actorOf(req) });
    return { monument: m, ...view() };
  }));
  app.put('/api/admin/monuments/:id', requireAdmin, admin('PUT /api/admin/monuments/:id', req => {
    const m = monuments.saveMonument(Number(req.params.id), req.body ?? {}, { actor: actorOf(req) });
    return { monument: m, ...view() };
  }));
  app.delete('/api/admin/monuments/:id', requireAdmin, admin('DELETE /api/admin/monuments/:id', req => {
    monuments.deleteMonument(Number(req.params.id), { actor: actorOf(req) });
    return view();
  }));
  // #210 : simulateur (aucune écriture), ouverture en un geste, interrupteur des bonus de récolte
  app.post('/api/admin/monuments/sizing', requireAdmin, admin('POST sizing', req => parts.proposal(req.body ?? {})));
  app.post('/api/admin/monuments/harvest', requireAdmin, admin('POST harvest', req => { harvest.setEnabled(req.body?.on === true, actorOf(req)); return view(); }));
  app.post('/api/admin/monuments/:id/open', requireAdmin, admin('POST open', req => {
    const m = parts.open(Number(req.params.id), req.body ?? {}, { actor: actorOf(req) });
    return { monument: m, ...view() };
  }));
  app.post('/api/admin/monuments/:id/image', requireAdmin, admin('POST image', req => {
    const m = monuments.getMonument(Number(req.params.id));
    if (!m) throw new monuments.MonumentError(404, 'Monument introuvable.', 'not_found');
    // #154 (propriétaire, 24/12/2026) : plus de plafond OBLIGATOIRE pour UNE image (ancien refus « plafond exigé » de
    // #132 retiré). Restent : une image par appel, une à la fois (ci-dessous), quota 24 h, plafond ⚙ Config → Budget IA
    // s'il est explicitement activé, arrêt sur crédits épuisés, coût/modèle journalisés (blockAi._precheck/_guarded).
    if (_jobs.size) throw new monuments.MonumentError(429, 'Une image de monument est déjà en cours : une à la fois.', 'busy');
    blockAi.precheckImage();
    const p = imagePrompt(m);
    const at = new Date().toISOString();
    monuments.setImageState(m.id, { state: { status: 'pending', at }, prompt: `${p.subject} — ${p.details}` });
    const job = blockAi.generateStandaloneImage({ ...p, source: 'admin-monuments' })
      .then(r => monuments.setImageState(m.id, { state: { status: 'ok', at: new Date().toISOString(), costUsd: r.costUsd }, candidateSha: r.sha }))
      .catch(err => monuments.setImageState(m.id, { state: { status: 'error', at: new Date().toISOString(), code: err.code ?? null, error: String(err.message || err).slice(0, 300) } }))
      .finally(() => _jobs.delete(m.id));
    _jobs.set(m.id, job);
    return { started: true, ...view() };
  }));
  app.post('/api/admin/monuments/:id/image/:action', requireAdmin, admin('POST image action', req => {
    monuments.validateImage(Number(req.params.id), { action: String(req.params.action), actor: actorOf(req) });
    return view();
  }));
}

/** Tests : attend la génération en cours d'un monument. */
const waitImage = id => _jobs.get(Number(id)) ?? Promise.resolve();

module.exports = { register, waitImage, imagePrompt };
