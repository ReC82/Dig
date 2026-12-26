'use strict';
/**
 * villageRoutes.js — Routes de « Mon village » (#136).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé », 401 invité) :
 *   GET  /api/village                 état complet (étape, parcelles, bâtiments, catalogue, recettes + manquants)
 *   POST /api/village/land            { requestId, controllerId }                      achat du premier terrain
 *   POST /api/village/parcel          { px, py, requestId, controllerId, expectRev }   extension adjacente
 *   POST /api/village/build           { type, x, y, requestId, controllerId, expectRev } construction
 *   POST /api/village/move            { buildingId, x, y, requestId, expectRev }       déplacement gratuit
 *   POST /api/village/alchemy         { item, qty, version, requestId, controllerId, expectRev } fabrication de catalyseurs (#169)
 *   POST /api/village/upgrade         { buildingId, requestId, controllerId, expectRev } amélioration (travaux)
 * Admin :
 *   GET  /api/admin/village           réglages, catalogue, statistiques, journal
 *   PUT  /api/admin/village           { parcelSize?, gridParcels?, maxParcels?, parcelGrowth?, longPressMs?, landRecipe?, parcelRecipe? }
 *   GET/PUT /api/admin/alchemy        recettes des catalyseurs, stocks, journal (#169)
 *   PUT  /api/admin/village/catalog/:id   ajout / modification d'un type de bâtiment
 *   PUT  /api/admin/village/levels/:id    { mode?, levels? } table des niveaux d'un type (off / pilot / on)
 *   POST /api/admin/village/forge-recipes { set, tracks? } applique un jeu de recettes versionné aux branches (#180)
 */
const village   = require('./village');
const monuments = require('./monuments');
const previews  = require('./previews');
const alchemy   = require('./alchemy');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof village.VillageError) {
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(res.req.session.userId));
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    }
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
  app.get('/api/village', limit.profile, (req, res) => {
    const uid = player(req, res); if (!uid) return;
    try { res.json(village.playerView(uid)); } catch (err) { fail(res, err, 'GET /api/village'); }
  });
  const action = (path, fn) => app.post(path, limit.village || limit.shop, (req, res) => {
    const uid = player(req, res); if (!uid) return;
    const b = req.body ?? {};
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    try {
      const r = fn(uid, b, { mayWrite: () => playSession.mayWrite(uid, b.controllerId) });
      let view = null;
      try { view = village.playerView(uid); } catch (_) { view = null; }
      res.json({ ok: true, ...r, village: view });
    } catch (err) {
      if (err instanceof village.VillageError && ['stale', 'missing', 'recipe_changed', 'recipe_off', 'alchemy_required', 'collision', 'not_owned', 'house_first_parcel', 'out_of_world', 'already_owned', 'house_exists', 'max_count', 'not_adjacent', 'house_required', 'house_level', 'busy', 'works_full', 'max_level', 'levels_off', 'forge_busy', 'forge_required', 'forge_tier'].includes(err.code)) {
        let view = null;
        try { view = village.playerView(uid); } catch (_) { view = null; }
        return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), village: view });
      }
      fail(res, err, `POST ${path}`);
    }
  });
  action('/api/village/land', village.buyLand);
  action('/api/village/parcel', village.buyParcel);
  action('/api/village/build', village.build);
  action('/api/village/move', village.move);
  action('/api/village/upgrade', village.upgrade);
  action('/api/village/forge', village.forgeUpgrade);   // #136 : branche de Forge (améliorations permanentes de pioche)

  action('/api/village/alchemy', alchemy.craft);        // #169 : catalyseurs d'éclosion

  app.get('/api/admin/alchemy', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(alchemy.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/alchemy'); }
  });
  app.put('/api/admin/alchemy', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = alchemy.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...alchemy.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/alchemy'); }
  });
  app.get('/api/admin/village', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(village.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/village'); }
  });
  app.put('/api/admin/village', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = village.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...village.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/village'); }
  });
  app.put('/api/admin/village/levels/:id', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = village.saveLevels(req.params.id, req.body ?? {}, { actor: actorOf(req) }); res.json({ saved: r, ...village.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/village/levels'); }
  });
  app.post('/api/admin/village/forge-recipes', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const b = req.body ?? {};
      const r = village.applyForgeRecipeSet(b.set, { tracks: Array.isArray(b.tracks) ? b.tracks : null, actor: actorOf(req) });
      res.json({ applied: r, ...village.adminView() });
    } catch (err) { fail(res, err, 'POST /api/admin/village/forge-recipes'); }
  });
  app.put('/api/admin/village/catalog/:id', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const item = village.saveCatalogItem(req.params.id, req.body ?? {}, { actor: actorOf(req) }); res.json({ item, ...village.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/village/catalog'); }
  });
}

module.exports = { register };
