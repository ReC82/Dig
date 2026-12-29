'use strict';
/**
 * adventureRoutes.js — Aventures de découverte (#188), avec les vrais Diglings.
 *
 * Joueur (401 invité ; 404 si fermé) ; chaque réponse contient la vue à jour `adventures` :
 *   GET  /api/adventures
 *   POST /api/adventures/depart      { creatureUuid, requestId } vers un lieu inconnu
 *   POST /api/adventures/expedition  { creatureUuid, zoneId, requestId } expédition ordinaire (même moteur que la fiche)
 *   POST /api/adventures/claim       { creatureUuid, requestId } sortie rentrée : lieu découvert, ou butin crédité
 *   POST /api/adventures/send        { creatureUuids, zoneId, requestId } plusieurs Diglings vers un lieu connu (#253) : résultat de chacun
 *   POST /api/adventures/claim-all   { zoneId?, requestId } expéditions rentrées, d'un lieu ou de tous (#253 ; aventures à part)
 *   POST /api/adventures/seen        { placeId } fenêtre de découverte lue
 * Admin : GET/PUT /api/admin/adventures  durée, stamina, lieux fermés ; dernières aventures
 */
const adventures = require('./adventures');
const explore    = require('./creatureExplore');

function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label, extra = {}) => {
    if (err instanceof explore.ExploreError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...extra });
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); }
    catch (err) {
      let view = null;
      if (err.status === 409) { try { view = adventures.playerView(uid); } catch (_) { view = null; } }
      return fail(res, err, `${method.toUpperCase()} ${path}`, view ? { adventures: view } : {});
    }
  });
  player('get', '/api/adventures', limit.profile, uid => adventures.playerView(uid));
  const gate = uid => { if (!adventures.allowed(uid)) throw new explore.ExploreError(404, 'Fonctionnalité indisponible.', 'preview_off'); };
  const ACTIONS = { depart: adventures.depart, seen: adventures.seen, expedition: (uid, b) => { gate(uid); return explore.depart(uid, b); }, claim: (uid, b) => { gate(uid); return explore.claim(uid, b); },
    send: (uid, b) => { gate(uid); return explore.departMany(uid, b); }, 'claim-all': (uid, b) => { gate(uid); return explore.claimAll(uid, b); } };
  for (const [k, fn] of Object.entries(ACTIONS)) player('post', `/api/adventures/${k}`, limit.creatures, (uid, b) => ({ ok: true, ...fn(uid, b), adventures: adventures.playerView(uid) }));

  const admin = (method, fn) => app[method]('/api/admin/adventures', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...fn(req), ...adventures.adminView() }); } catch (err) { fail(res, err, `${method.toUpperCase()} /api/admin/adventures`); }
  });
  admin('get', () => ({}));
  admin('put', req => adventures.updateSettings(req.body ?? {}, { actor: actorOf(req) }));
}

module.exports = { register };
