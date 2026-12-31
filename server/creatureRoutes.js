'use strict';
/**
 * creatureRoutes.js — Œufs fossilisés, incubation et créatures (#135).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé », 401 invité) :
 *   GET  /api/creatures                 œufs (objets spéciaux), incubations calculées à l'instant, créatures, règles
 *   GET  /api/creatures/:uuid/xp        ?before=&source=  historique d'XP d'un Digling du joueur (#222 ; 404 si pas à lui)
 *   POST /api/creatures/incubate        { eggUuid, incubatorId?, requestId }
 *   POST /api/creatures/fuel            { eggUuid, qty, requestId }        charbon de l'inventaire → réserve
 *   POST /api/creatures/care            { eggUuid, requestId }             caresse (soin horodaté)
 *   POST /api/creatures/catalyst        { eggUuid, item, minutes, acceptLoss?, requestId } catalyseur d'éclosion (#169)
 *   POST /api/creatures/hatch           { eggUuid, requestId }             éclosion idempotente
 *   POST /api/creatures/seen            { eggUuid } ou { eggUuids }        fenêtre de découverte d'un ou plusieurs œufs réels vue
 *   POST /api/creatures/explore         { creatureUuid, zoneId, requestId } départ en exploration (#158)
 *   POST /api/creatures/explore/claim   { creatureUuid, requestId }        butin d'une exploration rentrée (#158)
 *   POST /api/creatures/explore/claim-all { requestId }                   toutes les expéditions rentrées (#252 ; aventures à part)
 *   `?compact=1` (GET et POST) : espèces, éditions et lieux communs envoyés une seule fois (viewCache.pack, #252)
 *   POST /api/creatures/gear            { creatureUuid, item, requestId }  sacoche d'un Digling (#213 ; item null = retirer)
 * Admin :
 *   GET  /api/admin/creatures           réglages, éditions + canaux, espèces, statistiques, journal
 *   PUT  /api/admin/creatures/settings  { incubation?, drop?, go?, note? }  (drop réel : « GO » + note)
 *   PUT  /api/admin/creatures/editions/:id   { speciesId?, cap?, status?, names?, channels? }
 *   PUT  /api/admin/creatures/species/:id    pool validé de l'espèce, consignes visuelles, type et bestiaire (#163)
 *   PUT  /api/admin/creatures/types/:id      type d'espèce (#163, descriptif) { names, icon, color, sort, status }
 *   GET  /media/creatures/silhouette/:key.webp  silhouette mystère du bestiaire (#163, public)
 *   POST /api/admin/creatures/species/:id/name-check  { names }  avis sur le nom, aucune écriture (#243)
 *   POST /api/admin/creatures/species/:id/publish  { go: 'GO', note, provisionalVisuals? }  publication explicite de la fiche
 *   POST /api/admin/creatures/test-egg  { user, editionId?, fuel? }        œuf SYNTHÉTIQUE (bac à sable seulement)
 *   POST /api/admin/creatures/owner-test/grant  { username, confirm, attempt? }  œuf EXPÉRIMENTAL réel du compte de recette (#157)
 *   POST /api/admin/creatures/owner-test/reset  { confirm: 'RESET' }              remise à zéro ciblée du cycle de recette (#157)
 *   PUT  /api/admin/creatures/explore   { test?, normal?, zones?, go?, note? }  réglages d'exploration (#158 ; recette : GO + note)
 *   POST /api/admin/creatures/explore/reset  { confirm: 'RESET' }            remise à zéro ciblée de l'exploration de recette
 *   POST /api/admin/creatures/referral-scan                                        réexamen des parrainages (œuf #157)
 */
const creatures = require('./creatures');
const monuments = require('./monuments');
const previews  = require('./previews');
const explore   = require('./creatureExplore');
const viewCache = require('./viewCache');

function register(app, { limit, requireAdmin, actorOf }) {
  const fail = (res, err, label) => {
    if (err instanceof creatures.CreatureError || err instanceof explore.ExploreError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    if (err instanceof monuments.MonumentError || err instanceof previews.PreviewError) {
      return res.status(err.status).json({ error: err.message, code: err.code === 'insufficient_stock' || err.code === 'insufficient' ? 'missing' : err.code });
    }
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  const player = (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) { res.status(401).json({ error: 'Non connecté.', code: 'no_session' }); return null; }
    return req.session.userId;
  };
  const shape = (req, v) => (req.query.compact === '1' ? viewCache.pack(v) : v);
  const view = (req, uid) => { try { return shape(req, creatures.playerView(uid)); } catch (_) { return null; } };
  // #206 — prochain œuf garanti (écran de minage) ; invité : le premier palier, compte nécessaire pour le recevoir
  app.get('/api/egg-goal', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ goal: creatures.progressGoal(req.session.userId || null) }); } catch (err) { fail(res, err, 'GET /api/egg-goal'); }
  });
  app.get('/api/creatures', limit.profile, (req, res) => {
    const uid = player(req, res); if (!uid) return;
    try { creatures.processHoliday(uid, { trigger: 'view' }); } catch (err) { console.error('[holiday168] view', err.message); }   // #168
    try { creatures.processProgress(uid, { trigger: 'view' }); } catch (err) { console.error('[progress206] view', err.message); }   // #206 : rattrapage
    try { res.json(shape(req, creatures.playerView(uid))); } catch (err) { fail(res, err, 'GET /api/creatures'); }
  });
  app.get('/api/creatures/:uuid/xp', limit.profile, (req, res) => {   // #222 : lecture seule, propriétaire de la créature uniquement
    const uid = player(req, res); if (!uid) return;
    try {
      const h = creatures.viewAccess(uid) ? require('./training').history(uid, req.params.uuid, { before: req.query.before, source: req.query.source }) : null;
      if (!h) return res.status(404).json({ error: 'Digling introuvable.', code: 'not_found' });
      res.json(h);
    } catch (err) { fail(res, err, 'GET /api/creatures/:uuid/xp'); }
  });
  const action = (path, fn) => app.post(path, limit.creatures || limit.shop, (req, res) => {
    const uid = player(req, res); if (!uid) return;
    try { const r = fn(uid, req.body ?? {}); res.json({ ok: true, ...r, creatures: view(req, uid) }); }
    catch (err) {
      if ((err instanceof creatures.CreatureError || err instanceof explore.ExploreError) && err.status === 409) {
        return res.status(409).json({ error: err.message, code: err.code, ...(err.extra ?? {}), creatures: view(req, uid) });
      }
      fail(res, err, `POST ${path}`);
    }
  });
  action('/api/creatures/incubate', creatures.incubate);
  action('/api/creatures/fuel', creatures.fuel);
  action('/api/creatures/care', creatures.care);
  action('/api/creatures/catalyst', (uid, b) => creatures.catalyst(uid, b));   // #169
  action('/api/creatures/hatch', (uid, b) => creatures.hatch(uid, b));
  // #158 — exploration (recette d'abord) : départ et récupération du butin, idempotents (clé de requête)
  action('/api/creatures/explore', (uid, b) => explore.depart(uid, b));
  action('/api/creatures/explore/claim', (uid, b) => explore.claim(uid, b));
  action('/api/creatures/explore/claim-all', (uid, b) => explore.claimAll(uid, b));   // #252
  action('/api/creatures/gear', (uid, b) => require('./leather').equip(uid, b));   // #213 : sacoche mise (`item`) ou retirée (`item: null`)
  action('/api/creatures/cart', (uid, b) => require('./sawmill').equip(uid, b));   // #281 : carriole attelée (`item`) ou rangée (`item: null`)
  action('/api/creatures/heal', (uid, b) => require('./pharmacy').heal(uid, b));   // #279 : remède donné à un Digling malade
  app.post('/api/creatures/seen', limit.profile, (req, res) => {
    const uid = player(req, res); if (!uid) return;
    try { res.json({ ok: true, ...creatures.markSeen(uid, req.body ?? {}) }); } catch (err) { fail(res, err, 'POST /api/creatures/seen'); }
  });

  // #163 — silhouette mystère du bestiaire (clé opaque ; image noircie générée par le serveur, jamais l'originale)
  app.get('/media/creatures/silhouette/:file', async (req, res) => {
    const m = /^([0-9a-f]{16})\.webp$/.exec(String(req.params.file));
    try {
      const bytes = m ? await creatures.silhouette(m[1]) : null;
      if (!bytes) return res.status(404).end();
      res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      res.send(bytes);
    } catch (err) { console.error('[GET silhouette]', err.message); res.status(404).end(); }
  });

  const admin = (method, path, fn) => app[method](path, requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) { fail(res, err, `${method.toUpperCase()} ${path}`); }
  });
  admin('get', '/api/admin/creatures', () => creatures.adminView());
  admin('put', '/api/admin/creatures/settings', req => ({ ...creatures.updateSettings(req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('put', '/api/admin/creatures/editions/:id', req => ({ item: creatures.saveEdition(req.params.id, req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('put', '/api/admin/creatures/types/:id', req => ({ item: creatures.saveType(req.params.id, req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  // #243 : avis sur un nom d'espèce avant enregistrement (déjà pris, trop proche, forme, finale dominante) — lecture seule
  admin('post', '/api/admin/creatures/species/:id/name-check', req => creatures.nameReview(req.params.id, req.body?.names));
  admin('put', '/api/admin/creatures/species/:id', req => ({ item: creatures.saveSpecies(req.params.id, req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('post', '/api/admin/creatures/species/:id/publish', req => ({ item: creatures.publishSpecies(req.params.id, req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('post', '/api/admin/creatures/owner-test/grant', req => ({ ...creatures.grantOwnerTestEgg(req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('post', '/api/admin/creatures/owner-test/reset', req => ({ reset: creatures.resetOwnerTest(req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('post', '/api/admin/creatures/referral-scan', () => ({ scan: require('./referralEgg').scanAll(), ...creatures.adminView() }));
  admin('put', '/api/admin/creatures/explore', req => ({ ...explore.updateSettings(req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('post', '/api/admin/creatures/explore/reset', req => ({ reset: explore.resetTest(req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
  admin('post', '/api/admin/creatures/test-egg', req => ({ ...creatures.grantTestEgg(req.body ?? {}, { actor: actorOf(req) }), ...creatures.adminView() }));
}

module.exports = { register };
