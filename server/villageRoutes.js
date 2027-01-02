'use strict';
/**
 * villageRoutes.js — Routes de « Mon village » (#136).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé », 401 invité) :
 *   GET  /api/village                 état complet (étape, parcelles, bâtiments, catalogue, recettes + manquants)
 *   POST /api/village/land            { requestId, controllerId }                      achat du premier terrain
 *   POST /api/village/parcel          { px, py, version, requestId, controllerId, expectRev } extension adjacente (travaux #199)
 *   POST /api/village/build           { type, x, y, requestId, controllerId, expectRev } construction
 *   POST /api/village/move            { buildingId, x, y, requestId, expectRev }       déplacement gratuit
 *   POST /api/village/retire          { requestId, controllerId, expectRev }           anciennes décorations retirées et remboursées (#218)
 *   POST /api/village/monument/place  { monumentId, x, y, requestId, expectRev } · /remove { buildingId, … } monument personnel (#210)
 *   POST /api/village/yield           { material, level, version, requestId, controllerId, expectRev } Rendement de la Forge (#204)
 *   POST /api/village/alchemy         { item, qty, version, requestId, controllerId, expectRev } fabrication de catalyseurs (#169)
 *   POST /api/village/upgrade         { buildingId, requestId, controllerId, expectRev } amélioration (travaux)
 *   POST /api/village/crop/plant      { px, py, plant, version, requestId, controllerId, expectRev } cultures (#171, recette)
 *   POST /api/village/crop/clear      { px, py, requestId, controllerId, expectRev } champ vide rendu au terrain libre (#235)
 *   POST /api/village/crop/{water,harvest,uproot}  { cropId, requestId, controllerId, expectRev }
 *   POST /api/village/smelt/start     { recipe, qty, version, requestId, controllerId, expectRev } fonte de la Forge (#181)
 *   POST /api/village/smelt/collect   { smeltId, requestId, controllerId, expectRev }
 *   POST /api/village/keys/start      { item, qty, version, requestId, controllerId, expectRev } clés de coffre (#182, voir chestKeyRoutes.js)
 *   POST /api/village/keys/collect    { craftId, requestId, controllerId, expectRev }
 *   POST /api/village/incant/start    { item, qty, version, requestId, controllerId, expectRev } pierres d'affinité (#183)
 *   POST /api/village/incant/collect  { incantId, requestId, controllerId, expectRev }
 *   POST /api/village/forge-trial/start    { track, level, requestId, controllerId, expectRev } Forge v3 de recette (#180, 404 sinon)
 *   POST /api/village/forge-trial/{collect,upgrade,refill}  { requestId, controllerId, expectRev }
 *   POST /api/village/well/{lower,raise}  { buildingId, requestId, controllerId, expectRev } puits manuel (#172, recette)
 * Admin :
 *   GET/PUT /api/admin/crops, POST /api/admin/crops/kit { userId }   réglages et kit de recette des cultures (#171) et du puits (#172)
 *   GET/PUT /api/admin/yield                                                coûts et durées du Rendement (#204)
 *   GET/PUT /api/admin/training                                             niveaux, XP et camp d'entraînement (#214)
 *   POST /api/village/magic/{learn,start,collect}   Atelier des arcanes (#263)
 *   POST /api/village/charcoal/{start,collect}   four à charbon de la Scierie (#296)
 *   POST /api/village/sawmill/{start,collect}    planches et carriole de la Scierie (#281) ; attelage : POST /api/creatures/cart
 *   POST /api/village/mechanics/{start,collect}   pièces de l'Atelier de mécanique (#287)
 *   POST /api/village/altar/boost                 raccourcir en pièces le lot en cours d'un atelier (#295)
 *   POST /api/village/pharmacy/{start,collect}   remèdes de la Pharmacie (#279) ; soin : POST /api/creatures/heal
 *   POST /api/village/compost/{start,collect}, /api/village/crop/fertilize   composteur et engrais (#239)
 *   POST /api/village/orchard/{prepare,plant,water,fertilize,harvest,remove}, /api/orchard/seen ; GET/PUT /api/admin/orchard   verger (#241)
 *   GET/PUT /api/admin/compost        recettes, effet et limite de l'engrais (#239)
 *   POST /api/village/potions/{start,collect}                               potions de Rage à l'Atelier d'alchimie (#228)
 *   GET/PUT /api/admin/potions                                              leurs recettes et limites (#228)
 *   GET/PUT /api/admin/leather                                              réglages de la maroquinerie (#213)
 *   GET/PUT /api/admin/smelting, POST /api/admin/smelting/kit { userId }   réglages et kit de recette de la fonte (#181)
 *   GET/PUT /api/admin/lithomancy, POST /api/admin/lithomancy/kit { userId }   réglages et kit de recette du sanctuaire (#183)
 *   GET  /api/admin/village           réglages, catalogue, statistiques, journal
 *   PUT  /api/admin/village           { parcelSize?, gridParcels?, maxParcels?, parcelGrowth?, longPressMs?, landRecipe?, parcelRecipe?, parcelRanks? }
 *   GET/PUT /api/admin/alchemy        recettes des catalyseurs, stocks, journal (#169)
 *   PUT  /api/admin/village/catalog/:id   ajout / modification d'un type de bâtiment
 *   PUT  /api/admin/village/levels/:id    { mode?, levels? } table des niveaux d'un type (off / pilot / on)
 *   POST /api/admin/village/forge-recipes { set, tracks? } applique un jeu de recettes versionné aux branches (#180)
 */
const village   = require('./village');
const monuments = require('./monuments');
const previews  = require('./previews');
const alchemy   = require('./alchemy');
const crops     = require('./crops');
const compost   = require('./compost');
const pharmacy  = require('./pharmacy');
const sawmill   = require('./sawmill');
const charcoal  = require('./charcoal');
const mechanics = require('./mechanics');
const altars    = require('./altars');
const magic     = require('./magic');
const orchard   = require('./orchard');
const well      = require('./well');
const smelting  = require('./smelting');
const chestKeys = require('./chestKeys');
const potions   = require('./ragePotionCraft');
const leather   = require('./leather');
const training  = require('./training');
const lithomancy = require('./lithomancy');
const forgeTrial = require('./forgeTrial');
const monumentParts = require('./monumentParts');
const harvestYield = require('./harvestYield');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof village.VillageError || err instanceof chestKeys.KeyError) {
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
      if (err instanceof village.VillageError && ['stale', 'climate_changed', 'missing', 'arcane_required', 'magic_known', 'mana_busy', 'mana_full', 'mana_empty', 'mana_wait', 'orchard', 'orchard_gone', 'orchard_here', 'orchard_wait', 'orchard_changed', 'orchard_fed', 'orchard_grown', 'not_owned', 'parcel_busy', 'max_parcels', 'crop', 'field', 'field_gone', 'crop_gone', 'crop_soon', 'crop_dry', 'no_fertilizer', 'pharmacy_busy', 'pharmacy_empty', 'pharmacy_wait', 'pharmacy_full', 'pharmacy_required', 'sawmill_busy', 'sawmill_empty', 'sawmill_wait', 'sawmill_required', 'charcoal_busy', 'charcoal_empty', 'charcoal_wait', 'plank_moved', 'mechanics_busy', 'mechanics_empty', 'mechanics_wait', 'mechanics_required', 'altar_required', 'altar_done', 'altar_item', 'altar_changed', 'altar_short', 'building_required', 'smelt_level', 'train_sick', 'compost_changed', 'compost_busy', 'compost_empty', 'compost_wait', 'compost_full', 'compost_required', 'crop_here', 'crop_changed', 'crop_paused', 'crop_full', 'crop_ripe', 'not_ripe', 'no_seed', 'no_water', 'parcel_built', 'well_gone', 'well_busy', 'well_paused', 'well_empty', 'well_wait', 'smelt_busy', 'smelt_empty', 'smelt_wait', 'key_busy', 'key_empty', 'key_wait', 'key_full', 'leather_busy', 'leather_empty', 'leather_wait', 'leather_required', 'train_required', 'train_site', 'train_busy', 'train_max', 'train_away', 'train_empty', 'train_wait', 'train_ready', 'craft_required', 'incant_busy', 'incant_empty', 'incant_wait', 'stone_locked', 'sanctuary_required', 'recipe_changed', 'recipe_off', 'alchemy_required', 'collision', 'not_owned', 'house_first_parcel', 'out_of_world', 'already_owned', 'house_exists', 'max_count', 'unavailable', 'not_adjacent', 'house_required', 'house_level', 'busy', 'works_full', 'max_level', 'levels_off', 'forge_busy', 'forge_required', 'forge_tier', 'trial_empty', 'trial_wait', 'potion_busy', 'potion_empty', 'potion_wait', 'potion_full', 'potion_daily'].includes(err.code)) {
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
  action('/api/village/retire', village.retireOld);     // #218 : ancienne décoration retirée et remboursée
  action('/api/village/upgrade', village.upgrade);
  action('/api/village/monument/place', monumentParts.place);     // #210 : monument mérité, posé gratuitement
  action('/api/village/monument/remove', monumentParts.remove);
  action('/api/village/forge', village.forgeUpgrade);   // #136 : branche de Forge (améliorations permanentes de pioche)

  action('/api/village/yield', harvestYield.upgrade);   // #204 : Rendement d'un matériau (404 si fermé pour ce compte)
  action('/api/village/alchemy', alchemy.craft);        // #169 : catalyseurs d'éclosion

  action('/api/village/crop/plant', crops.plant);       // #171 : cultures (recette seulement, 404 sinon)
  action('/api/village/crop/water', crops.water);
  action('/api/village/crop/harvest', crops.harvest);
  action('/api/village/crop/uproot', crops.uproot);
  action('/api/village/crop/fertilize', crops.fertilize);   // #239 : engrais (404 si fermé pour ce compte)
  for (const k of ['prepare', 'plant', 'water', 'fertilize', 'harvest', 'remove']) action(`/api/village/orchard/${k}`, orchard[k]);   // #241 : verger (404 si fermé pour ce compte)
  app.post('/api/orchard/seen', limit.profile, (req, res) => {   // fenêtre de découverte fermée
    const uid = player(req, res); if (!uid) return;
    try { res.json({ ok: true, ...orchard.seen(uid, req.body ?? {}) }); } catch (err) { fail(res, err, 'POST /api/orchard/seen'); }
  });
  action('/api/village/magic/learn', magic.learn);   // #263
  action('/api/village/magic/start', magic.brew);
  action('/api/village/magic/collect', magic.collect);
  action('/api/village/pharmacy/start', pharmacy.start);   // #279
  action('/api/village/pharmacy/collect', pharmacy.collect);
  action('/api/village/sawmill/start', sawmill.start);   // #281
  action('/api/village/sawmill/collect', sawmill.collect);
  action('/api/village/charcoal/start', charcoal.start);   // #296
  action('/api/village/charcoal/collect', charcoal.collect);
  action('/api/village/mechanics/start', mechanics.start);   // #287
  action('/api/village/mechanics/collect', mechanics.collect);
  action('/api/village/altar/boost', altars.boost);   // #295
  action('/api/village/compost/start', compost.start);
  action('/api/village/compost/collect', compost.collect);
  action('/api/village/crop/clear', crops.clear);       // #235 : champ vide rendu au terrain libre
  action('/api/village/well/lower', well.lower);        // #172 : puits (même recette que les cultures)
  action('/api/village/well/raise', well.raise);
  action('/api/village/smelt/start', smelting.start);   // #181, #203 : fonte (404 si fermée pour ce compte)
  action('/api/village/smelt/collect', smelting.collect);
  action('/api/village/keys/start', chestKeys.start);   // #182 : clés de coffre (404 si fermées pour ce compte)
  action('/api/village/keys/collect', chestKeys.collect);
  action('/api/village/potions/start', potions.start);   // #228 : potions de Rage (404 si fermées pour ce compte)
  action('/api/village/potions/collect', potions.collect);
  action('/api/village/leather/start', leather.start);   // #213 : sacoches (404 si fermées pour ce compte)
  action('/api/village/leather/collect', leather.collect);
  action('/api/village/training/start', training.start);   // #214 : séances du camp (404 si fermé pour ce compte)
  action('/api/village/training/collect', training.collect);
  action('/api/village/training/stop', training.stop);
  action('/api/village/incant/start', lithomancy.start);   // #183 : pierres d'affinité (404 si fermé pour ce compte)
  action('/api/village/incant/collect', lithomancy.collect);
  action('/api/village/forge-trial/start', forgeTrial.start);   // #180 : Forge v3 de recette (404 si fermée pour ce compte)
  action('/api/village/forge-trial/collect', forgeTrial.collect);
  action('/api/village/forge-trial/upgrade', forgeTrial.upgrade);
  action('/api/village/forge-trial/refill', forgeTrial.refill);

  app.get('/api/admin/crops', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(crops.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/crops'); }
  });
  app.put('/api/admin/crops', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = crops.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...crops.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/crops'); }
  });
  app.get('/api/admin/orchard', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(orchard.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/orchard'); }
  });
  app.put('/api/admin/orchard', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = orchard.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...orchard.adminView() }); } catch (err) { fail(res, err, 'PUT /api/admin/orchard'); }
  });
  app.get('/api/admin/compost', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(compost.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/compost'); }
  });
  app.put('/api/admin/compost', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = compost.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...compost.adminView() }); } catch (err) { fail(res, err, 'PUT /api/admin/compost'); }
  });
  app.post('/api/admin/crops/kit', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = crops.giveKit(req.body?.userId, { actor: actorOf(req) }); res.json({ given: r, ...crops.adminView() }); }
    catch (err) { fail(res, err, 'POST /api/admin/crops/kit'); }
  });
  // #214 : niveaux des Diglings et camp d'entraînement
  app.get('/api/admin/training', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(training.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/training'); }
  });
  app.put('/api/admin/training', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = training.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...training.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/training'); }
  });
  app.get('/api/admin/yield', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(harvestYield.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/yield'); }
  });
  app.put('/api/admin/yield', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = harvestYield.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...harvestYield.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/yield'); }
  });
  // #213 : maroquinerie
  app.get('/api/admin/potions', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(potions.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/potions'); }
  });
  app.put('/api/admin/potions', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = potions.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...potions.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/potions'); }
  });
  app.get('/api/admin/leather', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(leather.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/leather'); }
  });
  app.put('/api/admin/leather', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = leather.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...leather.adminView(), ...r }); /* `r` en dernier : l'aperçu demandé prime */ }
    catch (err) { fail(res, err, 'PUT /api/admin/leather'); }
  });
  app.get('/api/admin/smelting', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(smelting.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/smelting'); }
  });
  app.put('/api/admin/smelting', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = smelting.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...smelting.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/smelting'); }
  });
  app.post('/api/admin/smelting/kit', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = smelting.giveKit(req.body?.userId, { actor: actorOf(req) }); res.json({ given: r, ...smelting.adminView() }); }
    catch (err) { fail(res, err, 'POST /api/admin/smelting/kit'); }
  });
  app.get('/api/admin/lithomancy', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(lithomancy.adminView()); } catch (err) { fail(res, err, 'GET /api/admin/lithomancy'); }
  });
  app.put('/api/admin/lithomancy', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = lithomancy.updateSettings(req.body ?? {}, { actor: actorOf(req) }); res.json({ ...r, ...lithomancy.adminView() }); }
    catch (err) { fail(res, err, 'PUT /api/admin/lithomancy'); }
  });
  app.post('/api/admin/lithomancy/kit', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { const r = lithomancy.giveKit(req.body?.userId, { actor: actorOf(req) }); res.json({ given: r, ...lithomancy.adminView() }); }
    catch (err) { fail(res, err, 'POST /api/admin/lithomancy/kit'); }
  });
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
