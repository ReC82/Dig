'use strict';
/**
 * challenges.js — page « Épreuves » (#159) : registre des mini-jeux réellement jouables par ce compte.
 *
 * Une épreuve = un module { id, open(uid), summary(uid) } inscrit dans MODES. La page, les salles enfouies (#249) et toute autre entrée utilisent le
 * même identifiant côté serveur (`available`) et côté client (`DigChallenges.play(id)`) : une seule progression, un seul moteur, un seul barème.
 * Un mode fermé, inachevé ou inaccessible à ce compte n'apparaît pas.
 *
 * Joueur (401 invité) :
 *   GET  /api/challenges                 { modes: [{ id, …résumé }] }
 *   GET  /api/challenges/filons          vue complète ; 404 fermé
 *   POST /api/challenges/filons/save     { slot, cells, rev }
 *   POST /api/challenges/filons/hint     { slot, cells }
 *   POST /api/challenges/filons/solve    { slot, cells, requestId }
 * Admin : GET/PUT /api/admin/challenges/filons   barème { levels, daily }
 */
const filons = require('./filons');

const MODES = [{ id: 'filons', open: filons.open, summary: filons.summary }];

/** Épreuves ouvertes à ce compte, avec leur résumé. */
function available(userId) {
  const out = [];
  for (const m of MODES) { try { if (m.open(userId)) out.push({ id: m.id, ...m.summary(userId) }); } catch (err) { console.error(`[épreuves] ${m.id}`, err.message); } }
  return out;
}

function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label) => {
    if (err instanceof filons.FilonError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(req.session.userId, req.body ?? {})); } catch (err) { return fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  const view = uid => { const v = filons.playerView(uid); if (!v) throw new filons.FilonError(404, 'Fonctionnalité indisponible.', 'preview_off'); return v; };
  player('get', '/api/challenges', limit.profile, uid => ({ modes: available(uid) }));
  player('get', '/api/challenges/filons', limit.challenges, view);
  player('post', '/api/challenges/filons/save', limit.challenges, (uid, b) => ({ ok: true, ...filons.save(uid, b) }));
  player('post', '/api/challenges/filons/hint', limit.challenges, (uid, b) => ({ ok: true, ...filons.hint(uid, b) }));
  player('post', '/api/challenges/filons/solve', limit.challenges, (uid, b) => ({ ok: true, ...filons.solve(uid, b), view: view(uid) }));

  const admin = (method, fn) => app[method]('/api/admin/challenges/filons', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...filons.adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/challenges/filons`); }
  });
  admin('get', () => ({}));
  admin('put', req => filons.updateSettings(req.body ?? {}, { actor: actorOf(req) }));
}

module.exports = { MODES, available, register };
