'use strict';
/**
 * challenges.js — page « Épreuves » (#159) : registre des mini-jeux réellement jouables par ce compte.
 *
 * Une épreuve = un module { id, open(uid), summary(uid) } inscrit dans MODES. La page, les salles enfouies (#249) et toute autre entrée utilisent le
 * même identifiant côté serveur (`available`) et côté client (`DigChallenges.play(id)`) : une seule progression, un seul moteur, un seul barème.
 * Un mode fermé, inachevé ou inaccessible à ce compte n'apparaît pas.
 *
 * Joueur (401 invité) :
 *   GET  /api/challenges                 { modes: [{ id, …résumé, plays? }], rooms: { doors, rooms, needDigling } | null }
 *   GET  /api/challenges/<jeu>           `filons` (#159) ou `galleries` (#251) : vue complète ; 404 fermé
 *   POST /api/challenges/<jeu>/start     { slot, requestId, quote? }
 *   POST /api/challenges/<jeu>/save      { slot, cells, rev }
 *   POST /api/challenges/<jeu>/hint      { slot, cells }
 *   POST /api/challenges/<jeu>/solve     { slot, cells, requestId }
 * GET  /api/challenges/survival        vue de l'Épreuve des profondeurs (#245) ; 404 fermé
 *   POST /api/challenges/survival/start  { creatureUuid, requestId, quote? }
 *   POST /api/challenges/survival/turn   { runUuid, wave, turn, action: attack | guard | skill }
 *   POST /api/challenges/survival/next   { runUuid, wave, choice?: heal | shield }
 *   POST /api/challenges/survival/end    { runUuid }
 *   GET  /api/challenges/tower           vue de la Tour des mineurs (#246) ; 404 fermé
 *   POST /api/challenges/tower/start     { slot, requestId, quote? } ; /submit { id, taps[], input } ; /quit { id }
 * Droit d'entrée commun (#260, challengePlays.js) : `plays` = prochaine partie { price, quote… } ; un départ payant renvoie aussi { cost, wallet, duplicate? }.
 * Admin : GET/PUT /api/admin/challenges/plays      règles d'entrée ; POST …/plays/reset { username, discipline }
 *         GET/PUT /api/admin/challenges/<jeu>      barème { levels, daily }
 *         GET/PUT /api/admin/challenges/survival   barème { staminaCost, rules, tiers, firsts }
 *         GET/PUT /api/admin/challenges/tower      barème { stages, daily }
 */
const filons   = require('./filons');
const galleries = require('./galleries');
const survival = require('./survival');
const tower    = require('./tower');
const plays    = require('./challengePlays');
const { ExploreError } = require('./creatureExplore');

const MODES = [{ id: 'filons', open: filons.open, summary: filons.summary }, { id: 'galleries', open: galleries.open, summary: galleries.summary }, { id: 'survival', open: survival.open, summary: survival.summary }, { id: 'tower', open: tower.open, summary: tower.summary }];

/** Épreuves ouvertes à ce compte, avec leur résumé. */
function available(userId) {
  const out = [];
  for (const m of MODES) { try { if (m.open(userId)) { const p = plays.view(userId, m.id); out.push({ id: m.id, ...m.summary(userId), ...(p ? { plays: p } : {}) }); } } catch (err) { console.error(`[épreuves] ${m.id}`, err.message); } }
  return out;
}

const rooms = uid => { try { return require('./rooms').view(uid); } catch (err) { console.error('[épreuves] salles', err.message); return null; } };

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label, more = {}) => {
    if (err.code === 'not_controller') return res.status(409).json(notControllerBody(res.req.session.userId));
    if (err instanceof filons.FilonError || err instanceof survival.SurvivalError || err instanceof ExploreError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...more });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(req.session.userId, req.body ?? {})); } catch (err) { return fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  /** Action dont chaque réponse, refus 409 compris, porte la vue à jour. Départ payant (#260) : coût et solde au premier niveau, comme les achats du village. */
  const action = (id, mod, k) => app.post(`/api/challenges/${id}/${k}`, limit.challenges, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId, b = req.body ?? {};
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { const { paid, ...result } = mod[k](uid, b, { mayWrite: () => playSession.mayWrite(uid, b.controllerId) }); return res.json({ ok: true, ...paid, result, view: mod.playerView(uid) }); } catch (err) {
      let view = null; if (err.status === 409) { try { view = mod.playerView(uid); } catch (_) { view = null; } }
      return fail(res, err, `POST /api/challenges/${id}/${k}`, view ? { view } : {});
    }
  });
  player('get', '/api/challenges', limit.profile, uid => ({ modes: available(uid), rooms: rooms(uid) }));   // rooms : portes et salles enfouies (#249), null = fermé
  for (const [id, mod] of [['filons', filons], ['galleries', galleries]]) {   // jeux de réflexion : logicGame.js
    const view = uid => { const v = mod.playerView(uid); if (!v) throw new filons.FilonError(404, 'Fonctionnalité indisponible.', 'preview_off'); return v; };
    player('get', `/api/challenges/${id}`, limit.challenges, view);
    action(id, mod, 'start');
    player('post', `/api/challenges/${id}/save`, limit.challenges, (uid, b) => ({ ok: true, ...mod.save(uid, b) }));
    player('post', `/api/challenges/${id}/hint`, limit.challenges, (uid, b) => ({ ok: true, ...mod.hint(uid, b) }));
    player('post', `/api/challenges/${id}/solve`, limit.challenges, (uid, b) => ({ ok: true, ...mod.solve(uid, b), view: view(uid) }));
  }

  for (const [id, mod, kinds] of [['survival', survival, ['start', 'turn', 'next', 'end']], ['tower', tower, ['start', 'submit', 'quit']]]) {
    const sv = uid => { const v = mod.playerView(uid); if (!v) throw new filons.FilonError(404, 'Fonctionnalité indisponible.', 'preview_off'); return v; };
    player('get', `/api/challenges/${id}`, limit.challenges, sv);
    for (const k of kinds) action(id, mod, k);
  }
  require('./survivalTrial').register(app, { limit });
  require('./towerTrial').register(app, { limit });
  require('./galleryTrial').register(app, { limit });
  require('./playsTrial').register(app, { limit });

  const admin = (method, id, mod, fn) => app[method](`/api/admin/challenges/${id}`, requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...mod.adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/challenges/${id}`); }
  });
  app.post('/api/admin/challenges/plays/reset', requireAdmin, (req, res) => {
    try { res.json({ ...plays.resetToday(req.body ?? {}, { actor: actorOf(req) }), ...plays.adminView() }); } catch (err) { fail(res, err, 'POST /api/admin/challenges/plays/reset'); }
  });
  for (const [id, mod] of [['plays', plays], ['filons', filons], ['galleries', galleries], ['survival', survival], ['tower', tower]]) {
    admin('get', id, mod, () => ({}));
    admin('put', id, mod, req => mod.updateSettings(req.body ?? {}, { actor: actorOf(req) }));
  }
}

module.exports = { MODES, available, register };
