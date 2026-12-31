'use strict';
/**
 * activityTrials.js — essais rapides des activités à longue attente (#219, demande du propriétaire du 28/12/2026) : chacun se joue en moins
 * d'une minute, sur un état isolé (quickTrial.js), avec les règles et barèmes du vrai jeu relus à chaque appel. Aucune table, aucun débit ni
 * gain réels ; la seule différence est la durée (quickTrial.trialMs). Un drapeau par essai, TEST pour tous, jamais réel.
 *   - `satchel_trial` (#213) : fabriquer la sacoche, la mettre, partir en expédition, revenir avec le bois en plus.
 *   - `camp_trial` (#214) : construire le camp, une séance, le niveau qui apporte du bois, puis une expédition qui le montre.
 *   - `crops_trial` (#171/#172) : planter, tirer un seau du puits, arroser, récolter, retrouver sa graine (assurée ici, chance réelle affichée, #227) et replanter.
 *   - `hunt_trial` (#224) : couver l'œuf de Glace, éclosion, puis expéditions en Lisière d'un carnivore généraliste (viande sauvage, cuir).
 *   - `hidden_trial` (#225) : miner des blocs ordinaires jusqu'à l'œuf caché (vrai barème, garantie comprise), l'éclosion, puis la chasse d'un carnivore peu commun.
 *   - `potion_trial` (#228) : préparer puis récupérer les potions de Rage I, II et III, avec leurs vraies recettes.
 *   - `adventure_trial` (#188) : partir à l'aventure, découvrir un lieu, y faire une expédition, puis fabriquer un catalyseur avec ses ressources.
 *   - `farm_trial` (#227) : construire la Ferme, passer au niveau 2, planter, récolter : la chance de graine monte à chaque étape.
 *   - `world_trial` (#229) : un Digling événementiel part en expédition ordinaire (XP, niveau), fait ses sorties du jour dans son monde, puis repart en ordinaire.
 *   - `well_trial` (#236) : améliorer le puits de 1 à 5 et récolter autant de seaux par cycle ; un cycle lancé avant la fin des travaux garde sa quantité.
 *   - `climate_trial` (#279) : remède préparé d'avance, climat défavorable à l'un des deux Diglings prêtés, retour malade (imposé), soin ou guérison seule, jour suivant.
 *   - `compost_trial` (#239) : composter, semer deux champs identiques, poser un à trois engrais sur l'un et comparer jusqu'à la récolte.
 *   - `orchard_trial` (#241) : préparer le terrain, planter la graine prêtée, arroser, puis récolter deux fois la même plante.
 *   - `parcels_trial` (#233) : améliorer la maison de 1 à 3 et aménager autant de parcelles en même temps, chacune au prix de son rang et avec son propre compte à rebours.
 *   - `places_trial` (#253) : deux Diglings prêtés de régimes différents, deux lieux ; on compare les chances affichées et ce qui revient.
 *   - `seeds_trial` (#227) : un Digling prêté par régime, des retours sans graine (malchance préparée), puis la graine garantie. Même tirage, même règle.
 * Moteurs partagés : village.parcelRules (rang, prix, positions des extensions), creatureExplore.trialTrip (tirage d'une sortie), leather.sourceOf, training.preview / sourceOf, crops.yieldOf / watered,
 * villageGrid.cropState / wellState. Digling prêté : Mousselin, jamais une créature du joueur (#224 : le Digling de Glace, en silhouette tant que
 * le vrai n'a pas éclos).
 */
const crypto    = require('crypto');
const Quick     = require('./quickTrial');
const village   = require('./village');
const leather   = require('./leather');
const training  = require('./training');
const crops     = require('./crops');
const farm      = require('./farm');
const well      = require('./well');
const compost   = require('./compost');
const climate   = require('./climate');
const pharmacy  = require('./pharmacy');
const orchard   = require('./orchard');
const forage    = require('./creatureForage');
const hiddenEggs = require('./hiddenEggs225');
const explore   = require('./creatureExplore');
const creatures = require('./creatures');
const alchemy   = require('./alchemy');
const adventures = require('./adventures');
const potions   = require('./ragePotionCraft');
const rage      = require('./rage');
const { byId, UNKNOWN } = require('./adventureData');
const Grid      = require('../public/js/villageGrid');

const { stale, pay, add, kit, begin, free, finish, stepView } = Quick;
const SPECIES = 'mousselin';
const must = ok => { if (!ok) throw stale(); };
const base = (trial, userId, s) => ({ mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: s.job && { kind: s.job.kind, startedAt: s.job.startedAt, endsAt: s.job.endsAt } });   // butin tiré : montré au retour seulement

/** Noms et images des objets qui ne sont pas des blocs (les blocs : catalogue du navigateur). */
function itemsOf(...ids) {
  const own = { [explore.WOOD.id]: { ...explore.WOOD, names: { fr: 'Bois', en: 'Wood', nl: 'Hout', es: 'Madera' } }, [crops.WATER]: crops.WATER_ITEM, ...Object.fromEntries([...leather.ITEMS, ...explore.WORLDS.flatMap(w => w.resources)].map(i => [i.id, i])) };
  const out = {};
  for (const id of ids.flat()) { const r = own[id] ?? forage.resource(id); if (r) out[id] = { names: r.names, image: r.image, icon: r.icon }; }
  return out;
}
const digling = () => { const sp = creatures.speciesView(SPECIES, false); return { names: sp.names, image: sp.image, icon: sp.icon }; };

// ── Expédition commune : tirée au départ par le vrai moteur, montrée au retour ──
const tripSec = () => explore.settings().normal.durationMinutes * 60;
function leave(s, now, sources, extra = {}, speciesId = SPECIES, zoneId = null) {
  const t = explore.trialTrip(speciesId, sources, n => crypto.randomInt(n), zoneId, extra.seedPts);
  begin(s, 'trip', t.durationSec, now, { loot: t.loot, bonus: t.bonus[0]?.flat ?? {}, ...extra });
}
function comeBack(s, now) {
  const j = finish(s, 'trip', now);
  add(s, j.loot); s.trip = { loot: j.loot, bonus: j.bonus };
  return j;
}

// ── Sacoche (#213) ──
const SATCHEL = leather.ITEMS[0].id;
const recipe = () => leather.settings().recipes[SATCHEL];
const satchel = Quick.create({
  key: 'satchel_trial',
  fresh: () => ({ stock: kit(recipe()), job: null, owned: false, worn: false, trip: null }),
  actions: {
    craft(s, now) { free(s); must(!s.owned && !s.worn); const r = recipe(); pay(s, { materials: r.materials }); begin(s, 'craft', r.minutes * 60, now); },
    collect(s, now) { finish(s, 'craft', now); s.owned = true; },
    equip(s) { free(s); must(s.owned && !s.worn); s.worn = true; },
    depart(s, now) { free(s); must(s.worn && !s.trip); leave(s, now, leather.sourceOf(SATCHEL, 0)); },
    claim(s, now) { comeBack(s, now); },
  },
});
function satchelView(userId) {
  const s = satchel.read(userId), r = recipe();
  return { ...base(satchel, userId, s), step: s.job ? s.job.kind : s.trip ? 'done' : s.worn ? 'worn' : s.owned ? 'owned' : 'start',
    item: SATCHEL, bonus: { bois: r.qty }, owned: s.owned, worn: s.worn, trip: s.trip, digling: digling(),
    steps: { start: stepView({ materials: r.materials }, r.minutes * 60), worn: stepView({}, tripSec()) },
    items: itemsOf(SATCHEL, Object.keys(r.materials), Object.keys(s.trip?.loot ?? {})) };
}

// ── Camp d'entraînement (#214) ──
const site = () => village.catalog().find(c => c.id === training.TYPE)?.recipe ?? { materials: {} };
/** Première séance ouverte au panel, et Digling prêté juste avant le premier niveau qui rapporte du bois : une séance suffit à le voir. */
function plan() {
  const cfg = training.settings(), id = (training.PROGRAMS.find(p => cfg.programs[p.id].enabled) ?? training.PROGRAMS[0]).id, program = cfg.programs[id];
  const target = training.progress({ level: 1, xp: 0 }, cfg).nextBonus?.level ?? 2, xp = Math.max(0, training.xpFor(target, cfg.curve) - program.xp);
  return { cfg, program, pet: { level: training.levelAt(xp, cfg.curve), xp } };
}
const gain = (pet, xp) => { const { gain: n, after } = training.preview(pet, xp); return { xp: n, from: pet.level, level: after.level, pet: { level: after.level, xp: after.xp } }; };
const camp = Quick.create({
  key: 'camp_trial',
  fresh: () => { const p = plan(); return { stock: kit(site(), { coins: p.program.coins }), job: null, built: false, pet: p.pet, up: null, trip: null }; },
  // Comme en vrai : le chantier se termine seul, la séance et l'expédition se récupèrent à la main
  settle: (s, now) => { if (s.job?.kind === 'site' && now >= s.job.endsAt) { s.built = true; s.job = null; } },
  actions: {
    build(s, now) { free(s); must(!s.built); pay(s, site()); begin(s, 'site', training.buildSec(), now); },
    train(s, now) { free(s); must(s.built && !s.up); const { program } = plan(); pay(s, { coins: program.coins }); begin(s, 'train', program.minutes * 60, now, { xp: program.xp }); },
    collect(s, now) { const g = gain(s.pet, finish(s, 'train', now).xp); s.pet = g.pet; s.up = { xp: g.xp, from: g.from, level: g.level }; },
    depart(s, now) { free(s); must(s.up && !s.trip); leave(s, now, training.sourceOf(s.pet), { seedPts: training.seedAt(s.pet.level), xp: gain(s.pet, training.settings().xp.expedition).xp }); },
    claim(s, now) { const j = comeBack(s, now); s.pet = gain(s.pet, j.xp).pet; s.trip.xp = j.xp; },
  },
});
function campView(userId) {
  const s = camp.read(userId), { cfg, program } = plan(), r = site();
  return { ...base(camp, userId, s), step: s.job ? s.job.kind : s.trip ? 'done' : s.up ? 'up' : s.built ? 'built' : 'start',
    built: s.built, digling: { ...digling(), progress: training.progress(s.pet, cfg) }, up: s.up, trip: s.trip, sessionXp: program.xp,
    steps: { start: stepView(r, training.buildSec()), built: stepView({ coins: program.coins }, program.minutes * 60), up: stepView({}, tripSec()) },
    items: itemsOf(explore.WOOD.id, Object.keys(r.materials), Object.keys(s.trip?.loot ?? {})) };
}

// ── Puits et cultures (#171/#172) ──
const plantOf = id => crops.PLANTS.find(p => p.id === id);
const field = Quick.create({
  key: 'crops_trial',
  fresh: () => {
    const cfg = crops.settings(), p = crops.PLANTS.find(x => cfg.plants[x.id].enabled) ?? crops.PLANTS[0];
    return { stock: kit({ materials: { [p.seed]: 1, [crops.WATER]: 0 } }), job: null, plant: p.id, crop: null, field: false, bucket: null, got: 0, seedQty: 0 };
  },
  actions: {
    plant(s, now) {
      must(!s.crop); s.field = true;   // #235 : la parcelle devient un champ et le reste
      const c = crops.settings().plants[s.plant];
      pay(s, { materials: { [plantOf(s.plant).seed]: 1 } });
      s.got = s.seedQty = 0;   // #227 : replanter la graine retrouvée
      s.crop = { durationMs: Quick.trialMs(c.minutes * 60), waterNeeded: c.water, waterGiven: 0, grownMs: 0, sinceMs: now, qty: crops.yieldOf(c) };
    },
    lower(s, now) { must(thirsty(s, now) && !s.bucket && !water(s)); const w = crops.settings().well; s.bucket = { qty: well.bucketsAt(1), startedMs: now, readyMs: now + Quick.trialMs(w.minutes * 60) }; },
    raise(s, now) {
      must(s.bucket);
      if (Grid.wellState(s.bucket, now).state !== 'ready') throw new village.VillageError(409, 'Le seau se remplit encore.', 'wait');
      add(s, { [crops.WATER]: s.bucket.qty }); s.bucket = null;
    },
    water(s, now) { must(thirsty(s, now)); pay(s, { materials: { [crops.WATER]: 1 } }); Object.assign(s.crop, crops.watered(s.crop, now)); },
    harvest(s, now) {
      must(s.crop);
      if (Grid.cropState(s.crop, now).state !== 'ripe') throw new village.VillageError(409, 'Ce n\'est pas encore mûr.', 'wait');
      s.got = s.crop.qty; add(s, { [forage.resource(plantOf(s.plant).seed).seed.harvest]: s.got }); s.crop = null;
      s.seedQty = 1; add(s, { [plantOf(s.plant).seed]: 1 });   // #227 : aucun hasard à rejouer dans l'essai
    },
    clear(s) { must(s.field && !s.crop); s.field = false; s.got = s.seedQty = 0; },   // #235 : champ vide rendu au terrain libre
  },
});
const water = s => s.stock.materials[crops.WATER] ?? 0;
/** La pousse attend de l'eau : semée ou en pause, jamais pendant qu'elle avance. */
const thirsty = (s, now) => !!s.crop && ['sown', 'thirsty'].includes(Grid.cropState(s.crop, now).state);
function cropsView(userId) {
  const s = field.read(userId), now = field.now(), p = plantOf(s.plant), cfg = crops.settings(), c = cfg.plants[s.plant], harvest = forage.resource(p.seed).seed.harvest;
  const st = s.crop && Grid.cropState(s.crop, now), w = Grid.wellState(s.bucket, now);
  let step = 'start', job = null;
  if (s.got) step = 'done';
  else if (st?.state === 'ripe') step = 'ripe';
  else if (st?.state === 'growing') { step = 'grow'; job = { kind: 'grow', startedAt: now - st.grownMs, endsAt: now + st.nextMs }; }
  else if (st) { step = water(s) ? 'water' : w.state === 'empty' ? 'well' : w.state === 'ready' ? 'bucket' : 'fill'; if (step === 'fill') job = { kind: 'fill', startedAt: s.bucket.startedMs, endsAt: s.bucket.readyMs }; }
  return { ...base(field, userId, s), job, step, field: s.field === true, plant: p.id, seed: p.seed, harvest, water: crops.WATER, qty: s.got, seedQty: s.seedQty ?? 0, chancePct: crops.seedChance(c), stage: st?.stage ?? null,
    waterGiven: s.crop?.waterGiven ?? 0, waterNeeded: s.crop?.waterNeeded ?? c.water,
    steps: { start: stepView({ materials: { [p.seed]: 1 } }, 0), well: stepView({}, cfg.well.minutes * 60), water: stepView({ materials: { [crops.WATER]: 1 } }, c.minutes * 60) },
    items: itemsOf(p.seed, harvest, crops.WATER) };
}

// ── Puits évolutif (#236) : vraie table des niveaux ; collecte et travaux avancent en même temps, comme au village ──
const wellRows = () => village.levels(well.TYPE), wellUp = s => wellRows().find(r => r.level === s.level + 1) ?? null;
const shaft = Quick.create({
  key: 'well_trial',
  fresh: () => ({ stock: kit({ materials: { [crops.WATER]: 0 } }, ...wellRows().slice(1).map(r => r.recipe)), job: null, level: 1, bucket: null, got: 0, best: 0 }),
  settle: (s, now) => { if (s.job?.kind === 'works' && now >= s.job.endsAt) { s.level++; s.job = null; } },
  actions: {
    upgrade(s, now) { free(s); const up = wellUp(s); must(up); pay(s, up.recipe); begin(s, 'works', up.durationSec, now); },
    lower(s, now) { must(!s.bucket); s.got = 0; s.bucket = { qty: well.bucketsAt(s.level), startedMs: now, readyMs: now + Quick.trialMs(crops.settings().well.minutes * 60) }; },
    raise(s, now) {
      must(s.bucket);
      if (Grid.wellState(s.bucket, now).state !== 'ready') throw new village.VillageError(409, 'Le seau se remplit encore.', 'wait');
      s.got = s.bucket.qty; s.best = Math.max(s.best, s.got); add(s, { [crops.WATER]: s.got }); s.bucket = null;
    },
  },
});
function wellView(userId) {
  const s = shaft.read(userId), now = shaft.now(), up = wellUp(s), qty = well.bucketsAt(s.level), full = !up && s.best >= qty;
  return { ...base(shaft, userId, s), step: full ? 'done' : 'start', level: s.level, max: wellRows().at(-1)?.level ?? 1, qty, next: up && well.bucketsAt(s.level + 1), got: s.got, water: water(s),
    bucket: s.bucket && { qty: s.bucket.qty, state: Grid.wellState(s.bucket, now).state, startedAt: s.bucket.startedMs, endsAt: s.bucket.readyMs },
    steps: { start: stepView({}, crops.settings().well.minutes * 60), ...(up ? { up: stepView(up.recipe, up.durationSec) } : {}) },
    items: { ...itemsOf(crops.WATER), ...refinedOf(up?.recipe) } };
}

// ── Ferme (#227) ──
const FARM_TARGET = 2;   // un chantier suffit à voir la chance monter
/** Coûts et durées du vrai catalogue et de la vraie table ; la plante est celle de l'essai des cultures. */
function farmPlan() {
  const cfg = crops.settings(), p = crops.PLANTS.find(x => cfg.plants[x.id].enabled) ?? crops.PLANTS[0], up = village.levels(farm.TYPE).find(r => r.level === FARM_TARGET);
  return { cfg: cfg.plants[p.id], plant: p, site: village.catalog().find(c => c.id === farm.TYPE)?.recipe ?? { materials: {} }, up };
}
const sowing = p => ({ materials: { [p.plant.seed]: 1, [crops.WATER]: p.cfg.water } });
const farming = Quick.create({
  key: 'farm_trial',
  fresh: () => { const p = farmPlan(); return { stock: kit(p.site, p.up?.recipe ?? {}, sowing(p)), job: null, level: 0, crop: null, got: 0, seedQty: 0, pct: null }; },
  // Comme en vrai : le chantier et la pousse se terminent seuls, la récolte se fait à la main
  settle: (s, now) => { if (s.job?.kind === 'works' && now >= s.job.endsAt) { s.level = FARM_TARGET; s.job = null; } },
  actions: {
    build(s) { free(s); must(!s.level); pay(s, farmPlan().site); s.level = 1; },
    upgrade(s, now) { free(s); const { up } = farmPlan(); must(s.level === 1 && up); pay(s, up.recipe); begin(s, 'works', up.durationSec, now); },
    plant(s, now) {
      free(s); must(s.level === FARM_TARGET && !s.crop);
      const p = farmPlan(); if (!s.stock.materials[crops.WATER]) add(s, { [crops.WATER]: p.cfg.water });   // replanter : l'eau n'est pas le sujet de cet essai
      pay(s, sowing(p)); s.got = s.seedQty = 0; s.pct = crops.seedChance(p.cfg, farm.bonusAt(s.level));
      s.crop = { plant: p.plant.id, qty: crops.yieldOf(p.cfg) }; begin(s, 'grow', p.cfg.minutes * 60, now);
    },
    harvest(s, now) {
      must(s.crop); finish(s, 'grow', now);
      const { seed } = plantOf(s.crop.plant); s.got = s.crop.qty; s.seedQty = 1; s.crop = null;
      add(s, { [forage.resource(seed).seed.harvest]: s.got, [seed]: 1 });
    },
  },
});
function farmView(userId) {
  const s = farming.read(userId), p = farmPlan(), { seed } = p.plant, harvest = forage.resource(seed).seed.harvest, ripe = s.job?.kind === 'grow' && farming.now() >= s.job.endsAt;
  return { ...base(farming, userId, s), ...(ripe ? { job: null } : {}), step: s.got ? 'done' : ripe ? 'ripe' : s.job ? s.job.kind : s.level === FARM_TARGET ? 'up' : s.level ? 'built' : 'start',
    level: s.level, plant: p.plant.id, seed, harvest, qty: s.got, seedQty: s.seedQty, basePct: crops.seedChance(p.cfg), chancePct: crops.seedChance(p.cfg, farm.bonusAt(s.level)), frozenPct: s.pct,
    steps: { start: stepView(p.site, 0), built: stepView(p.up?.recipe ?? { materials: {} }, p.up?.durationSec ?? 0), up: stepView(sowing(p), p.cfg.minutes * 60) },
    items: itemsOf(seed, harvest, crops.WATER, Object.keys(p.site.materials), Object.keys(p.up?.recipe.materials ?? {})) };
}

// ── Composteur (#239) : deux champs identiques, jusqu'à trois engrais sur le premier (un composté, deux d'avance) ──
const SPARE = 2;
function compostPlan() {
  const cfg = crops.settings(), p = crops.PLANTS.find(x => cfg.plants[x.id].enabled) ?? crops.PLANTS[0], s = compost.settings(), id = (compost.RECIPES.find(r => s.recipes[r.id].enabled) ?? compost.RECIPES[0]).id;
  return { plant: p, cfg: cfg.plants[p.id], pct: s.boostPct, r: s.recipes[id], sow: { materials: { [p.seed]: 2, [crops.WATER]: 2 * cfg.plants[p.id].water } } };
}
const rot = Quick.create({
  key: 'compost_trial',
  fresh: () => { const p = compostPlan(); return { stock: kit({ materials: { [compost.FERTILIZER.id]: SPARE } }, { materials: p.r.materials }, p.sow), job: null, made: false, fields: null, got: [0, 0] }; },
  actions: {
    compost(s, now) { free(s); must(!s.made); const { r } = compostPlan(); pay(s, { materials: r.materials }); begin(s, 'compost', r.minutes * 60, now, { qty: r.output }); },
    collect(s, now) { add(s, { [compost.FERTILIZER.id]: finish(s, 'compost', now).qty }); s.made = true; },
    sow(s, now) {
      must(s.made && !s.fields); const p = compostPlan(); pay(s, p.sow);
      const qty = crops.yieldOf(p.cfg), one = () => ({ durationMs: Quick.trialMs(p.cfg.minutes * 60), waterNeeded: p.cfg.water, waterGiven: p.cfg.water, grownMs: 0, sinceMs: now, qty });   // déjà arrosés : la suite ne montre que l'engrais
      s.fields = [one(), one()];
    },
    fertilize(s, now) {
      const f = s.fields?.[0], r = f && Grid.fertilized(f, compostPlan().pct, now); must(r?.useful && s.stock.materials[compost.FERTILIZER.id] > 0);
      pay(s, { materials: { [compost.FERTILIZER.id]: 1 } }); Object.assign(f, r.next);
    },
    harvest(s, now, body) {
      const i = Number(body.field ?? s.got.indexOf(0)), f = s.fields?.[i]; must(f && !s.got[i]);
      if (Grid.cropState(f, now).state !== 'ripe') throw new village.VillageError(409, 'Ce n\'est pas encore mûr.', 'wait');
      s.got[i] = f.qty; add(s, { [forage.resource(compostPlan().plant.seed).seed.harvest]: f.qty });
    },
  },
});
function compostView(userId) {
  const s = rot.read(userId), now = rot.now(), p = compostPlan(), harvest = forage.resource(p.plant.seed).seed.harvest, item = compost.FERTILIZER;
  const fields = s.fields && s.fields.map((f, i) => { const st = Grid.cropState(f, now), D = f.durationMs; return { boostPct: f.boostPct ?? 0, boostCount: f.boostCount ?? (f.boostPct ? 1 : 0), got: s.got[i], state: s.got[i] ? 'done' : st.state, stage: st.stage, leftMs: st.leftMs, startedAt: now + st.leftMs - Math.max(1, st.leftMs / Math.max(1e-6, 1 - st.grownMs / D)), endsAt: now + st.leftMs }; });
  const ready = s.job && now >= s.job.endsAt, f0 = fields && fields[0];
  return { ...base(rot, userId, s), ...(ready ? { job: null } : {}), step: fields ? s.got.every(Boolean) ? 'done' : !s.got[0] && s.stock.materials[item.id] > 0 && Grid.fertilized(s.fields[0], p.pct, now).useful ? 'apply' : 'grow' : s.made ? 'sow' : ready ? 'ready' : s.job ? 'compost' : 'start',
    plant: p.plant.id, harvest, item: item.id, pct: p.pct, fields, realMs: p.cfg.minutes * 60_000, output: p.r.output,
    steps: { start: stepView({ materials: p.r.materials }, p.r.minutes * 60), sow: stepView(p.sow, p.cfg.minutes * 60) },
    items: { ...itemsOf(p.plant.seed, harvest, crops.WATER, Object.keys(p.r.materials)), [item.id]: { names: item.names, image: item.image, icon: item.icon } } };
}

// ── Climats et Pharmacie (#279) : le Digling fragile rentre malade (imposé), l'autre non ──
function climatePlan() {
  const s = climate.settings(), day = climate.dayOf(Date.now()).n, of = id => creatures.speciesView(id, false), sp = of(SPECIES), c = climate.CLIMATES.find(x => s.affinity[x.id] === sp.typeId), left = Array.from({ length: 9 }, (_, i) => climate.climateOn(day + i, s)).find(x => x.id !== c.id);
  const r = pharmacy.REMEDIES.find(x => x.treats.includes(c.id)), who = (x, fragile) => { const resist = climate.resistance({ uuid: null, level: 1, sp: x }, s).value; return { names: x.names, image: x.image, icon: x.icon, type: x.typeId, resist, pct: fragile ? climate.chanceBp(resist, s) / 100 : 0 }; };
  return { s, c, next: left, r, recipe: pharmacy.settings().recipes[r.id], pair: [who(sp, true), who(of(HUNTER), false)] };
}
const sky = Quick.create({
  key: 'climate_trial',
  fresh: () => ({ stock: kit({ materials: climatePlan().recipe.materials }), job: null, made: false, trip: null, sick: null, healed: null, night: false }),
  settle(s, now) { if (s.sick && !s.healed && now >= s.sick.endsAt) s.healed = 'self'; },
  actions: {
    brew(s, now) { free(s); must(!s.made); const { recipe } = climatePlan(); pay(s, { materials: recipe.materials }); begin(s, 'brew', recipe.minutes * 60, now); },
    collect(s, now) { finish(s, 'brew', now); s.made = true; add(s, { [climatePlan().r.id]: 1 }); },
    depart(s, now) { free(s); must(s.made && !s.trip); leave(s, now, []); },
    claim(s, now) { comeBack(s, now); s.sick = { startedAt: now, endsAt: now + Quick.trialMs(climatePlan().s.healMinutes * 60) }; },
    heal(s) { must(s.sick && !s.healed); pay(s, { materials: { [climatePlan().r.id]: 1 } }); s.healed = 'remedy'; },
    midnight(s) { must(s.healed && !s.night); s.night = true; },
  },
});
function climateView(userId) {
  const s = sky.read(userId), p = climatePlan(), today = s.night ? p.next : p.c, item = p.r;
  return { ...base(sky, userId, s), step: s.night ? 'done' : s.healed ? 'healed' : s.sick ? 'sick' : s.job ? s.job.kind : s.made ? 'ready' : 'start', climate: climate.publicOf(today.id, p.s), ill: p.c.ill, pair: p.pair.map(x => (s.night ? { ...x, pct: p.s.affinity[today.id] === x.type ? climate.chanceBp(x.resist, p.s) / 100 : 0 } : x)),
    sick: s.sick && !s.healed ? s.sick : null, healed: s.healed, trip: s.trip, remedy: { id: item.id, names: item.names, image: item.image }, healMs: p.s.healMinutes * 60_000, basePct: p.s.basePct,
    steps: { start: stepView({ materials: p.recipe.materials }, p.recipe.minutes * 60), ready: stepView({}, tripSec()) },
    items: { ...itemsOf(Object.keys(p.recipe.materials), Object.keys(s.trip?.loot ?? {})), [item.id]: { names: item.names, image: item.image, icon: item.icon } } };
}

// ── Verger (#241) : une plante, deux récoltes ; même calcul d'état que le vrai verger ──
const GROVE_ROUNDS = 2;
function grovePlan() { const s = orchard.settings(), p = orchard.PLANTS.find(x => s.plants[x.id].enabled) ?? orchard.PLANTS[0]; return { s, p, c: s.plants[p.id] }; }
const grove = Quick.create({
  key: 'orchard_trial',
  fresh: () => { const { s, p, c } = grovePlan(); return { stock: kit(s.recipe, { materials: { [p.seed]: 1, [crops.WATER]: c.water } }), job: null, o: null, got: 0, last: 0 }; },
  actions: {
    prepare(s, now) { must(!s.o); const x = grovePlan().s; pay(s, x.recipe); s.o = { prepMs: now, readyMs: now + Quick.trialMs(x.prepMinutes * 60), plant: null, cycleMs: null, cycles: 0, boostPct: 0 }; },
    plant(s, now) {
      must(s.o && !s.o.plant); _ripe(s, now, 'ready');
      const { p, c } = grovePlan(); pay(s, { materials: { [p.seed]: 1 } });
      Object.assign(s.o, { plant: p.id, growMs: Quick.trialMs(c.growMinutes * 60), fruitMs: Quick.trialMs(c.fruitMinutes * 60), waterNeeded: c.water, waterGiven: 0, grownMs: 0, sinceMs: now });
    },
    water(s, now) {   // tous les seaux d'un coup : l'attente entre deux seaux n'est pas le sujet de cet essai
      must(s.o?.plant && !s.o.waterGiven); pay(s, { materials: { [crops.WATER]: s.o.waterNeeded } }); Object.assign(s.o, { waterGiven: s.o.waterNeeded, sinceMs: now });
    },
    harvest(s, now) {
      must(s.o?.plant && s.o.waterGiven && s.o.cycles < GROVE_ROUNDS); _ripe(s, now, 'ripe');
      const { p, c } = grovePlan(); s.last = orchard.yieldOf(c); s.got += s.last; add(s, { [p.fruit]: s.last }); s.o.cycleMs = now; s.o.cycles++;
    },
  },
});
function _ripe(s, now, state) { if (Grid.orchardState(s.o, now).state !== state) throw new village.VillageError(409, 'Pas encore prêt.', 'wait'); }
function groveView(userId) {
  const s = grove.read(userId), now = grove.now(), { s: cfg, p, c } = grovePlan(), st = s.o && Grid.orchardState(s.o, now), done = s.o?.cycles >= GROVE_ROUNDS;
  const step = !s.o ? 'start' : done ? 'done' : { preparing: 'prep', sown: 'water', growing: 'grow' }[st.state] ?? st.state;
  return { ...base(grove, userId, s), step, job: st && !done && st.nextMs ? { kind: step, startedAt: now - Math.round(st.leftMs * st.progress / Math.max(1e-6, 1 - st.progress)), endsAt: now + st.nextMs } : null,
    plant: p.id, names: p.names, stage: st?.stage ?? null, seed: p.seed, fruit: p.fruit, got: s.got, last: s.last, cycles: s.o?.cycles ?? 0, rounds: GROVE_ROUNDS, drop: cfg.drop.enabled ? { pct: cfg.drop.chancePerMillion / 10_000, depth: cfg.drop.minDepth } : null,
    steps: { start: stepView(cfg.recipe, cfg.prepMinutes * 60), ready: stepView({ materials: { [p.seed]: 1 } }, 0), water: stepView({ materials: { [crops.WATER]: c.water } }, c.growMinutes * 60), fruiting: stepView({}, c.fruitMinutes * 60) },
    items: { ...itemsOf(crops.WATER), ...Object.fromEntries([p.seed, p.fruit].map(id => { const r = orchard.resource(id); return [id, { names: r.names, image: r.image, icon: r.icon }]; })) } };
}

// ── Carnivore généraliste (#224) : l'œuf de Glace, puis la chasse en Lisière ──
const HUNTER = 'sleeto', HUNT_ZONE = 'lisiere';
/** Incubation réelle de l'espèce : durée et charbon de la fiche. */
function brood(id = HUNTER) {
  const p = creatures.speciesIncubation(id), item = creatures.settings().incubation.fuelItem;
  return { sec: p.durationHours * 3600, recipe: { materials: { [item]: Math.ceil(p.durationHours * p.fuelPerHour) } } };
}
/** Œuf → éclosion → chasse, pour l'espèce `id`. `found` : l'essai commence avant l'œuf (#225). */
const nest = (key, id, { found = true, actions = {} } = {}) => Quick.create({
  key,
  fresh: () => ({ stock: kit(brood(id).recipe), job: null, ...(found ? {} : { found: false, blocks: 0, pity: {} }), hatched: false, trip: null, trips: 0, bag: {} }),
  actions: {
    ...actions,
    incubate(s, now) { free(s); must(!s.hatched && s.found !== false); const b = brood(id); pay(s, b.recipe); begin(s, 'egg', b.sec, now); },
    hatch(s, now) { finish(s, 'egg', now); s.hatched = true; },
    // Vrai tirage à chaque sortie, jamais forcé : on repart autant de fois qu'on veut
    depart(s, now) { free(s); must(s.hatched); leave(s, now, [], {}, id, HUNT_ZONE); },
    claim(s, now) { const j = comeBack(s, now); s.trips++; for (const [k, q] of Object.entries(j.loot)) s.bag[k] = (s.bag[k] ?? 0) + q; },
  },
});
function nestView(trial, id, userId) {
  const s = trial.read(userId), b = brood(id), sp = creatures.speciesView(id, false), prey = explore.trialFinds(id, HUNT_ZONE), type = creatures.types().find(t => t.id === sp.typeId);
  return { ...base(trial, userId, s), step: s.job ? s.job.kind : s.trip ? 'done' : s.hatched ? 'hatched' : s.found === false ? 'mine' : 'start',
    hatched: s.hatched, trip: s.trip, trips: s.trips, bag: s.bag, prey, eggImage: sp.eggImage, silhouette: creatures.silhouetteUrl(sp.image), type: type && { icon: type.icon, names: type.names }, diet: sp.diet,
    steps: { start: stepView(b.recipe, b.sec), hatched: stepView({}, tripSec()) },
    items: itemsOf(explore.WOOD.id, prey, Object.keys(s.bag)) };
}
const hunt = nest('hunt_trial', HUNTER);
const huntView = userId => nestView(hunt, HUNTER, userId);

// ── Œufs cachés (#225) : miner par lots de blocs, avec la vraie chance et la vraie garantie ──
const SEEKER = 'delvo', DIG = 50;
const hiddenCfg = () => creatures.settings().hidden, seekTier = () => creatures.speciesView(SEEKER, false).rarity;
const seek = nest('hidden_trial', SEEKER, { found: false, actions: {
  search(s) {
    free(s); must(!s.found);
    const r = hiddenEggs.roll(hiddenCfg(), { [seekTier()]: [SEEKER] }, s.pity, DIG);
    s.pity = r.pity; s.blocks += r.at ?? DIG; s.found = !!r.edition;
  },
} });
const hiddenView = userId => { const s = seek.read(userId), c = hiddenCfg()[seekTier()]; return { ...nestView(seek, SEEKER, userId), found: s.found, blocks: s.blocks, dig: DIG, chancePct: c.chancePerMillion / 10_000, guarantee: c.guaranteeBlocks }; };

// ── Aventure, lieu découvert, alchimie (#188) ──
/** Un seul lieu mystère est montré par l'essai : celui dont la récolte suffit à la première recette naturelle. */
const TRIAL_PLACE = 'verger_oublie', BREW = 'catalyst_1';
const brew = () => { const r = alchemy.settings().recipes[BREW]; return { minutes: r.minutes, recipe: r.natural ?? r.recipe }; };
const adventure = Quick.create({
  key: 'adventure_trial',
  fresh: () => ({ stock: kit(brew().recipe), job: null, place: null, trip: null, brewed: false }),
  actions: {
    explore(s, now) { free(s); must(!s.place); begin(s, 'adventure', adventures.settings().adventureMinutes * 60, now); },
    discover(s, now) { finish(s, 'adventure', now); s.place = TRIAL_PLACE; },
    depart(s, now) { free(s); must(s.place && !s.trip); leave(s, now, [], {}, SPECIES, s.place); },
    claim(s, now) { comeBack(s, now); },
    craft(s) { free(s); must(s.trip && !s.brewed); pay(s, brew().recipe); s.brewed = true; },
  },
});
function adventureView(userId) {
  const s = adventure.read(userId), b = brew(), p = s.place && byId(s.place), item = alchemy.ITEMS.find(i => i.id === BREW);
  return { ...base(adventure, userId, s), step: s.job ? s.job.kind : s.brewed ? 'done' : s.trip ? 'back' : s.place ? 'found' : 'start', digling: digling(), unknown: UNKNOWN.image,
    place: p && { names: p.names, image: p.image }, trip: s.trip, brew: BREW, minutes: b.minutes,
    steps: { start: stepView({}, adventures.settings().adventureMinutes * 60), found: stepView({}, tripSec()), back: stepView(b.recipe, 0) },
    items: { ...itemsOf(explore.WOOD.id, Object.keys(b.recipe.materials), Object.keys(s.trip?.loot ?? {})), [BREW]: { names: item.names, image: item.image, icon: item.icon } } };
}

// ── Potions de Rage (#228) : les trois recettes, l'une après l'autre ──
const potionRecipe = id => { const r = potions.settings().recipes[id]; return { minutes: r.minutes, recipe: { materials: r.materials } }; };
const potion = Quick.create({
  key: 'potion_trial',
  fresh: () => ({ stock: kit(...rage.POTIONS.map(p => potionRecipe(p.id).recipe)), job: null, made: 0 }),
  actions: {
    brew(s, now) { free(s); const p = rage.POTIONS[s.made]; must(p); const r = potionRecipe(p.id); pay(s, r.recipe); begin(s, 'brew', r.minutes * 60, now); },
    collect(s, now) { finish(s, 'brew', now); s.made++; },
  },
});
function potionView(userId) {
  const s = potion.read(userId), p = rage.POTIONS[s.made], r = p && potionRecipe(p.id), secs = rage.settings(), last = rage.POTIONS[s.made - 1];
  return { ...base(potion, userId, s), step: s.job ? s.job.kind : p ? 'start' : 'done', made: s.made, potion: p?.id ?? null, last: last?.id ?? null, secs: Object.fromEntries(rage.POTIONS.map(x => [x.id, secs[`potion${x.tier}Secs`]])),
    steps: p ? { start: stepView(r.recipe, r.minutes * 60) } : {},
    items: { ...itemsOf(rage.POTIONS.flatMap(x => Object.keys(potionRecipe(x.id).recipe.materials))), ...Object.fromEntries(rage.POTIONS.map(x => [x.id, { names: x.names, image: `/assets/rage/${x.id}-128.webp`, icon: x.icon }])) } };
}

// ── Digling événementiel (#229) : ordinaire comme les autres, plus son monde et sa limite du jour ──
const WORLD = explore.WORLDS[0], worldCfg = () => explore.settings()[WORLD.id];
const event = Quick.create({
  key: 'world_trial',
  // Prêté juste avant le niveau 2 : la première expédition ordinaire suffit à le faire monter
  fresh: () => { const cfg = training.settings(), xp = Math.max(0, training.xpFor(2, cfg.curve) - cfg.xp.expedition); return { stock: kit(), job: null, pet: { level: training.levelAt(xp, cfg.curve), xp }, used: 0, after: false, trip: null }; },
  actions: {
    depart(s, now) { free(s); leave(s, now, training.sourceOf(s.pet), { seedPts: training.seedAt(s.pet.level), xp: gain(s.pet, training.settings().xp.expedition).xp }, WORLD.speciesId); },
    special(s, now) {
      free(s);
      if (s.used >= worldCfg().dailyMax) throw new village.VillageError(409, 'Plus de sortie spéciale aujourd\'hui.', 'daily_limit');
      const zone = WORLD.zones[s.used % WORLD.zones.length], t = explore.trialWorldTrip(WORLD.id, zone.id, n => crypto.randomInt(n));   // un lieu, puis l'autre
      begin(s, 'special', t.durationSec, now, { loot: t.loot, bonus: {}, xp: gain(s.pet, training.settings().xp[WORLD.xpKey]).xp }); s.used++;
    },
    claim(s, now) {
      const kind = s.job?.kind ?? 'trip', j = finish(s, kind, now), g = gain(s.pet, j.xp);
      add(s, j.loot); s.trip = { kind, loot: j.loot, bonus: j.bonus, xp: g.xp, from: g.from, level: g.level }; s.pet = g.pet;
      if (kind === 'trip' && s.used >= worldCfg().dailyMax) s.after = true;
    },
  },
});
function eventView(userId) {
  const s = event.read(userId), cfg = worldCfg(), sp = creatures.speciesView(WORLD.speciesId, false), known = creatures.hasHatched(userId, WORLD.speciesId);
  return { ...base(event, userId, s), step: s.job ? s.job.kind : s.after ? 'done' : 'start',
    digling: { names: known ? sp.names : null, image: known ? sp.image : creatures.silhouetteUrl(sp.image), progress: training.progress(s.pet) }, trip: s.trip, used: s.used, max: cfg.dailyMax,
    place: WORLD.zones[(s.job?.kind === 'special' ? s.used - 1 : s.used) % WORLD.zones.length].names,
    steps: { start: stepView({}, tripSec()), special: stepView({}, cfg.durationMinutes * 60) }, items: itemsOf(Object.keys(s.trip?.loot ?? {})) };
}

// ── Extensions simultanées (#233) : maison niveau 1 → 3, autant de chantiers à la fois que son niveau ──
const LAND = [[0, 0], [1, 0], [-1, 0]], SITES = 6, HOUSE_MAX = 3, MAP = 2;   // MAP : le petit plan montre deux parcelles autour de la maison
const REFINED = [require('./smelting').INGOT, require('./chestKeys').PLANK];   // hors catalogue des blocs : noms et images fournis ici
const refinedOf = recipe => Object.fromEntries(REFINED.filter(i => recipe?.materials?.[i.id]).map(i => [i.id, { names: i.names, image: i.image, icon: i.icon }]));
const landHome = st => Grid.firstParcel(st.gridParcels);
const landStart = st => { const o = landHome(st); return LAND.map(([x, y], i) => ({ px: o.px + x, py: o.py + y, ordinal: i })); };
const landNext = (s, st) => village.parcelRules.next(s, st, village.parcelRules.house(s, st), {});   // recette telle quelle : lingots et planches sont fournis par l'essai
const landMs = sec => Math.max(12_000, Quick.trialMs(sec));   // assez long pour voir un refus et améliorer la maison pendant un chantier court
const landStep = (recipe, sec) => ({ ...stepView(recipe, sec), trialMs: landMs(sec) });
/** Niveau suivant de la maison, au vrai barème ; au-delà des niveaux ouverts, celui du dernier niveau sert de modèle (essai seulement). */
function houseStep(s, st) {
  if (s.houseLevel >= HOUSE_MAX) return null;
  const rows = village.levels(village.parcelRules.house(s, st).type), r = rows.find(x => x.level === s.houseLevel + 1) ?? rows.at(-1);
  return { recipe: r?.recipe ?? {}, durationSec: r?.durationSec ?? 0 };
}
function landFresh() {
  const st = village.settings(), s = { parcels: landStart(st), parcelWorks: [], houseLevel: 1 }, costs = [];
  for (let i = 0; i < SITES; i++) { const n = landNext(s, st); if (!n) break; costs.push(n.recipe); s.parcelWorks.push({ px: -1 - i, py: -1 }); }   // rangs successifs, sans position
  const goal = costs.length;
  for (; s.houseLevel < HOUSE_MAX; s.houseLevel++) costs.push(houseStep(s, st).recipe);
  return { stock: kit(...costs), job: null, parcels: s.parcels, parcelWorks: [], houseLevel: 1, houseWork: null, goal };
}
const parcels = Quick.create({
  key: 'parcels_trial',
  fresh: landFresh,
  // Comme en vrai : chaque chantier se termine seul, à son heure ; sa parcelle, ou le niveau de la maison, ne compte qu'à ce moment-là
  settle: (s, now) => {
    if (!s.houseLevel) Object.assign(s, landFresh());   // essai commencé avant la règle du 29/12 : il repart du début
    const due = s.parcelWorks.filter(w => w.endsAt <= now).sort((a, b) => a.endsAt - b.endsAt || a.index - b.index);
    for (const w of due) s.parcels.push({ px: w.px, py: w.py, ordinal: s.parcels.length });
    s.parcelWorks = s.parcelWorks.filter(w => w.endsAt > now);
    if (s.houseWork && s.houseWork.endsAt <= now) { s.houseLevel = s.houseWork.target; s.houseWork = null; }
  },
  actions: {
    prepare(s, now, body) {
      const st = village.settings(), house = village.parcelRules.house(s, st), next = landNext(s, st), px = Number(body.px), py = Number(body.py);
      village.parcelRules.check(s, st, house, next, px, py);
      pay(s, next.recipe);
      s.parcelWorks.push({ px, py, index: next.index, startedAt: now, endsAt: now + landMs(next.durationSec) });
    },
    house(s, now) {
      if (s.houseWork) throw new village.VillageError(409, 'Des travaux sont déjà en cours sur ce bâtiment.', 'busy');
      const up = houseStep(s, village.settings()); if (!up) throw new village.VillageError(409, 'Niveau maximum atteint.', 'max_level');
      pay(s, up.recipe);
      s.houseWork = { target: s.houseLevel + 1, startedAt: now, endsAt: now + landMs(up.durationSec) };
    },
  },
});
function parcelsView(userId) {
  const s = parcels.read(userId), st = village.settings(), house = village.parcelRules.house(s, st), next = landNext(s, st), o = landHome(st), more = s.parcels.length - LAND.length, up = houseStep(s, st);
  const open = next && house.level >= next.houseLevel ? house.open.filter(p => Math.abs(p.px - o.px) <= MAP && Math.abs(p.py - o.py) <= MAP) : [];
  const steps = { ...(next ? { start: landStep(next.recipe, next.durationSec) } : {}), ...(up ? { house: landStep(up.recipe, up.durationSec) } : {}) };
  return { ...base(parcels, userId, s), step: s.parcelWorks.length ? 'works' : more >= s.goal ? 'done' : 'start', home: o, more, max: s.goal,
    house: { level: s.houseLevel, slots: house.works.max, full: house.works.full, work: s.houseWork },
    parcels: s.parcels.map(p => ({ px: p.px, py: p.py })), works: s.parcelWorks, open: open.map(p => ({ px: p.px, py: p.py })),
    steps, items: Object.fromEntries(REFINED.filter(i => Object.values(steps).some(v => v.recipe.materials[i.id])).map(i => [i.id, { names: i.names, image: i.image, icon: i.icon }])) };
}

// ── Expéditions par destination (#253) : deux régimes, deux lieux, le même tirage qu'en vrai ──
const PAIR = [SPECIES, HUNTER], pairPlaces = () => explore.startZones().slice(0, 2);
const where = Quick.create({
  key: 'places_trial',
  fresh: () => ({ stock: kit(), job: null, trips: [] }),
  actions: {
    depart(s, now, body) {
      free(s); const who = Number(body.who), place = pairPlaces().find(p => p.id === body.place);
      if (!PAIR[who] || !place) throw new village.VillageError(400, 'Choix inconnu.', 'bad_zone');
      leave(s, now, [], { who, place: place.id }, PAIR[who], place.id);
    },
    claim(s, now) { const j = comeBack(s, now); s.trips = [{ who: j.who, place: j.place, loot: j.loot }, ...s.trips].slice(0, 6); },
  },
});
function placesView(userId) {
  const s = where.read(userId), types = creatures.types();
  const who = PAIR.map((id, i) => { const sp = creatures.speciesView(id, false), t = types.find(x => x.id === sp.typeId), known = !i || creatures.hasHatched(userId, id); return { names: known ? sp.names : null, type: t && { icon: t.icon, names: t.names }, image: known ? sp.image : creatures.silhouetteUrl(sp.image), diet: sp.diet }; });
  const places = pairPlaces().map(p => ({ id: p.id, names: p.names, image: p.thumb ?? p.image, loot: PAIR.map(id => { const l = explore.trialLoot(id, p.id), f = l.forage; return [...(f ? [...f.items, ...f.seeds] : [])].map(e => ({ item: e.item, min: e.min, max: e.max, pct: e.pct })); }) }));
  return { ...base(where, userId, s), step: s.job ? 'trip' : s.trips.length ? 'done' : 'start', away: s.job && { who: s.job.who, place: s.job.place }, who, places, trips: s.trips,
    steps: { start: stepView({}, tripSec()) }, items: itemsOf(explore.WOOD.id, places.flatMap(p => p.loot.flat().map(e => e.item)), s.trips.flatMap(t => Object.keys(t.loot))) };
}

// ── Graine garantie (#227) : une série sans graine, tous les régimes, puis la vraie règle du retour ──
const seedCfg = () => { const c = forage.publicCfg(explore.settings().forage); return { ...c, seedGuarantee: c.seedGuarantee || 10 }; };   // garantie coupée au panel : l'essai garde la règle d'origine
const oneByDiet = () => { const all = creatures.species().filter(sp => sp.catalogStatus === 'published'); return forage.DIET_KEYS.map(key => ({ key, id: all.find(sp => forage.dietKey(sp) === key)?.id })).filter(x => x.id); };
const draw = n => crypto.randomInt(n);
/** Vraie sortie, retirée tant qu'elle rapporte une graine : seule la malchance est préparée. */
function unlucky(speciesId, zoneId) {
  let t; for (let i = 0; i < 200; i++) { t = explore.trialTrip(speciesId, [], draw, zoneId); if (!Object.keys(t.loot).some(forage.isSeed)) break; }
  return { loot: Object.fromEntries(Object.entries(t.loot).filter(([id]) => !forage.isSeed(id))), forage: { seedChancePct: t.forage.seedChancePct, seeds: t.forage.seeds, pity: forage.pityOf(seedCfg(), zoneId, draw) } };
}
const spell = Quick.create({
  key: 'seeds_trial',
  fresh: () => ({ stock: kit(), job: null, streak: 0, back: [], given: null }),
  actions: {
    send(s, now) { free(s); must(!s.given); const at = explore.startZones()[0].id; begin(s, 'trip', tripSec(), now, { trips: oneByDiet().map(d => ({ diet: d.key, ...unlucky(d.id, at) })) }); },
    claim(s, now) {
      for (const t of finish(s, 'trip', now).trips) {
        const r = forage.pityStep(s.streak, t.forage, t.loot), loot = r.gift ? { ...t.loot, [r.gift]: 1 } : t.loot;
        s.streak = r.streak; add(s, loot); s.back.push({ n: s.back.length + 1, diet: t.diet, loot, sure: r.gift });
        if (r.gift) { s.given = r.gift; break; }   // série finie : l'essai s'arrête là
      }
    },
  },
});
function seedsView(userId) {
  const s = spell.read(userId), at = explore.startZones()[0], cfg = seedCfg();
  return { ...base(spell, userId, s), step: s.job ? 'trip' : s.given ? 'done' : s.back.length ? 'more' : 'start', place: { names: at.names, image: at.thumb ?? at.image }, chancePct: forage.seedPct(cfg, at.id), streak: s.given ? cfg.seedGuarantee : s.streak, max: cfg.seedGuarantee, given: s.given,
    diets: oneByDiet().map(d => { const x = forage.diet(d.key); return { key: d.key, icon: x.icon, names: x.names }; }), back: s.back.slice(-10), steps: { start: stepView({}, tripSec()) }, items: itemsOf(s.back.flatMap(b => Object.keys(b.loot))) };
}

// ── Accès, ouverture, routes ──
const TRIALS = { climate: { trial: sky, view: climateView, opening: {
  id: 'issue279-climate-free-test-2026-12-31', note: 'GO écrit du propriétaire du 30/12/2026 (#279) : essai isolé de 1 à 3 minutes des climats, d\'une maladie, de la Pharmacie et des deux guérisons, TEST gratuit pour tous les inscrits' } }, orchard: { trial: grove, view: groveView, opening: {
  id: 'issue241-orchard-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#241) : essai public isolé de 1 à 3 minutes du verger (préparation, plantation, deux récoltes), TEST gratuit pour tous les inscrits' } }, compost: { trial: rot, view: compostView, opening: {
  id: 'issue239-compost-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#239) : essai public isolé de 1 à 3 minutes du composteur et de l\'engrais, TEST gratuit pour tous les inscrits' } }, well: { trial: shaft, view: wellView, opening: {
  id: 'issue236-well-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#236) : essai public isolé de 1 à 3 minutes du puits amélioré du niveau 1 au niveau 5, TEST gratuit pour tous les inscrits' } }, satchel: { trial: satchel, view: satchelView }, camp: { trial: camp, view: campView }, crops: { trial: field, view: cropsView }, farm: { trial: farming, view: farmView, opening: {
  id: 'issue227-farm-free-test-2026-12-29', note: 'GO écrit du propriétaire du 28/12/2026 (#227) : essai public isolé de 1 à 3 minutes de la Ferme, TEST gratuit pour tous les inscrits' } }, hunt: { trial: hunt, view: huntView, opening: {
  id: 'issue224-hunt-free-test-2026-12-28', note: 'GO écrit du propriétaire du 28/12/2026 (#224) : recette accélérée publique isolée du carnivore de Glace (incubation, éclosion, chasse en Lisière), TEST gratuit pour tous les inscrits' } }, hidden: { trial: seek, view: hiddenView, opening: {
  id: 'issue225-hidden-free-test-2026-12-28', note: 'Ticket #225 du propriétaire (28/12/2026) : acquisition, incubation et chasse testables en 1 à 3 minutes dans le bac à sable public isolé, TEST gratuit pour tous les inscrits' } }, adventure: { trial: adventure, view: adventureView, opening: {
  id: 'issue188-adventure-quick-trial-2026-12-28', note: 'Règle permanente du propriétaire du 28/12/2026 (#219) et GO du 27/12/2026 (#188) : essai rapide isolé des aventures, TEST gratuit pour tous les inscrits' } }, potion: { trial: potion, view: potionView, opening: {
  id: 'issue228-potion-free-test-2026-12-29', note: 'GO écrit du propriétaire du 28/12/2026 (#228) : essai public isolé de 1 à 3 minutes de la fabrication des potions de Rage, TEST gratuit pour tous les inscrits' } }, world: { trial: event, view: eventView, opening: {
  id: 'issue229-world-free-test-2026-12-29', note: 'GO écrit du propriétaire du 28/12/2026 (#229) : essais publics isolés de 1 à 3 minutes du Digling événementiel (expédition ordinaire, monde exclusif, limite du jour), TEST gratuit pour tous les inscrits' } }, parcels: { trial: parcels, view: parcelsView, opening: {
  id: 'issue233-parcels-free-test-2026-12-29', note: 'GO écrit du propriétaire du 28/12/2026 (#233) : essai public isolé de 1 à 3 minutes de plusieurs extensions de parcelles en même temps, TEST gratuit pour tous les inscrits' } }, places: { trial: where, view: placesView, opening: {
  id: 'issue253-places-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#253) : essai public isolé de 1 à 3 minutes des expéditions par destination (deux régimes, deux lieux), TEST gratuit pour tous les inscrits' } }, seeds: { trial: spell, view: seedsView, opening: {
  id: 'issue227-seeds-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#227) : essai public isolé de 1 à 3 minutes de la graine garantie au dixième retour, TEST gratuit pour tous les inscrits' } } };
const NOTE = 'Demande écrite du propriétaire du 28/12/2026 (#219, issuecomment-8153144589 et description) : essais courts isolés des activités à longue attente, ouverts à tous les inscrits en TEST gratuit';
const openingOf = k => TRIALS[k].opening ?? ({ id: `issue219-${k}-free-test-2026-12-28`, note: NOTE });
const applyTrialOpenings = () => Object.entries(TRIALS).map(([k, t]) => t.trial.applyOpening(openingOf(k))).filter(Boolean);
function register(app, { limit }) {
  for (const [k, t] of Object.entries(TRIALS)) Quick.register(app, `/api/quick-trial/${k}`, t.trial, t.view, { read: limit.profile, write: limit.yieldTest });
}
const _setNow = fn => { for (const t of Object.values(TRIALS)) t.trial._setNow(fn); };

module.exports = { itemsOf,  TRIALS, SPECIES, openingOf, applyTrialOpenings, register, _setNow };
