'use strict';
/**
 * challenges.js — page « Épreuves » (#159) : registre des mini-jeux réellement jouables par ce compte.
 *
 * Une épreuve = un module { id, open(uid), summary(uid) } inscrit dans MODES. La page, les salles enfouies (#249) et toute autre entrée utilisent le
 * même identifiant côté serveur (`available`) et côté client (`DigChallenges.play(id)`) : une seule progression, un seul moteur, un seul barème.
 * Un mode fermé, inachevé ou inaccessible à ce compte n'apparaît pas.
 *
 * Joueur (401 invité) :
 *   GET  /api/challenges                 { modes: [{ id, …résumé }], rooms: { doors, rooms, needDigling } | null }
 *   GET  /api/challenges/<jeu>           `filons` (#159) ou `galleries` (#251) : vue complète ; 404 fermé
 *   POST /api/challenges/<jeu>/save      { slot, cells, rev }
 *   POST /api/challenges/<jeu>/hint      { slot, cells }
 *   POST /api/challenges/<jeu>/solve     { slot, cells, requestId }
 * GET  /api/challenges/survival        vue de l'Épreuve des profondeurs (#245) ; 404 fermé
 *   POST /api/challenges/survival/start  { creatureUuid, requestId }
 *   POST /api/challenges/survival/turn   { runUuid, wave, turn, action: attack | guard | skill }
 *   POST /api/challenges/survival/next   { runUuid, wave, choice?: heal | shield }
 *   POST /api/challenges/survival/end    { runUuid }
 *   GET  /api/challenges/tower           vue de la Tour des mineurs (#246) ; 404 fermé
 *   POST /api/challenges/tower/start     { slot, requestId } ; /submit { id, taps[], input } ; /quit { id }
 * Admin : GET/PUT /api/admin/challenges/<jeu>      barème { levels, daily }
 *         GET/PUT /api/admin/challenges/survival   barème { staminaCost, rules, tiers, firsts }
 *         GET/PUT /api/admin/challenges/tower      barème { stages, daily }
 */
const filons   = require('./filons');
const galleries = require('./galleries');
const survival = require('./survival');
const tower    = require('./tower');
const { ExploreError } = require('./creatureExplore');

const MODES = [{ id: 'filons', open: filons.open, summary: filons.summary }, { id: 'galleries', open: galleries.open, summary: galleries.summary }, { id: 'survival', open: survival.open, summary: survival.summary }, { id: 'tower', open: tower.open, summary: tower.summary }];

/** Épreuves ouvertes à ce compte, avec leur résumé. */
function available(userId) {
  const out = [];
  for (const m of MODES) { try { if (m.open(userId)) out.push({ id: m.id, ...m.summary(userId) }); } catch (err) { console.error(`[épreuves] ${m.id}`, err.message); } }
  return out;
}

const rooms = uid => { try { return require('./rooms').view(uid); } catch (err) { console.error('[épreuves] salles', err.message); return null; } };

function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label, more = {}) => {
    if (err instanceof filons.FilonError || err instanceof survival.SurvivalError || err instanceof ExploreError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...more });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(req.session.userId, req.body ?? {})); } catch (err) { return fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  player('get', '/api/challenges', limit.profile, uid => ({ modes: available(uid), rooms: rooms(uid) }));   // rooms : portes et salles enfouies (#249), null = fermé
  for (const [id, mod] of [['filons', filons], ['galleries', galleries]]) {   // jeux de réflexion : logicGame.js
    const view = uid => { const v = mod.playerView(uid); if (!v) throw new filons.FilonError(404, 'Fonctionnalité indisponible.', 'preview_off'); return v; };
    player('get', `/api/challenges/${id}`, limit.challenges, view);
    player('post', `/api/challenges/${id}/save`, limit.challenges, (uid, b) => ({ ok: true, ...mod.save(uid, b) }));
    player('post', `/api/challenges/${id}/hint`, limit.challenges, (uid, b) => ({ ok: true, ...mod.hint(uid, b) }));
    player('post', `/api/challenges/${id}/solve`, limit.challenges, (uid, b) => ({ ok: true, ...mod.solve(uid, b), view: view(uid) }));
  }

  // #245, #246 : chaque réponse, refus 409 compris, porte la vue à jour
  for (const [id, mod, kinds] of [['survival', survival, ['start', 'turn', 'next', 'end']], ['tower', tower, ['start', 'submit', 'quit']]]) {
    const sv = uid => { const v = mod.playerView(uid); if (!v) throw new filons.FilonError(404, 'Fonctionnalité indisponible.', 'preview_off'); return v; };
    player('get', `/api/challenges/${id}`, limit.challenges, sv);
    for (const k of kinds) app.post(`/api/challenges/${id}/${k}`, limit.challenges, (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const uid = req.session.userId;
      if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
      try { const result = mod[k](uid, req.body ?? {}); return res.json({ ok: true, result, view: sv(uid) }); } catch (err) {
        let view = null; if (err.status === 409) { try { view = mod.playerView(uid); } catch (_) { view = null; } }
        return fail(res, err, `POST /api/challenges/${id}/${k}`, view ? { view } : {});
      }
    });
  }
  require('./survivalTrial').register(app, { limit });
  require('./towerTrial').register(app, { limit });
  require('./galleryTrial').register(app, { limit });

  const admin = (method, id, mod, fn) => app[method](`/api/admin/challenges/${id}`, requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...mod.adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/challenges/${id}`); }
  });
  for (const [id, mod] of [['filons', filons], ['galleries', galleries], ['survival', survival], ['tower', tower]]) {
    admin('get', id, mod, () => ({}));
    admin('put', id, mod, req => mod.updateSettings(req.body ?? {}, { actor: actorOf(req) }));
  }
}

module.exports = { MODES, available, register };
