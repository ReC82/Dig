'use strict';
/**
 * bagsTrial.js — essai rapide des deux sacoches (#256, règle #219) : fabriquer un modèle, en choisir deux parmi le catalogue prêté, partir, puis lire ce que chacune a
 * ajouté. Barème et effets de leather.js, tirage de creatureExplore.trialTrip, durées de diglingStats.tripMs : rien n'est recopié. Pour que l'essai montre toujours
 * quelque chose, la sortie est retirée jusqu'à ce que chaque sacoche qui PEUT servir dans ce lieu ait trouvé sa ressource ; l'écran le dit. Tout l'état est dans
 * `preview_sandbox_state` : aucune autre table n'est écrite.
 */
const crypto    = require('crypto');
const Quick     = require('./quickTrial');
const Stats     = require('./diglingStats');
const creatures = require('./creatures');
const explore   = require('./creatureExplore');
const leather   = require('./leather');
const { itemsOf } = require('./activityTrials');
const { VillageError } = require('./village');

const CRAFT = 'sacoche_cueilleur', PETS = ['mousselin', 'sleeto'], TRIES = 400, KEEP = 3;
const must = ok => { if (!ok) throw Quick.stale(); };
const recipe = () => leather.settings().recipes[CRAFT];
const baseMs = () => explore.settings().normal.durationMinutes * 60_000;
/** Durée réelle pour ce Digling prêté, au niveau 1, avec cette charge. */
const tripMs = (pet, load) => Stats.tripMs(baseMs(), Stats.speedAt(creatures.speciesView(pet, false), 1), load);
const places = () => explore.startZones().slice(0, 2);
const sourcesOf = slots => slots.flatMap((id, i) => (id ? leather.sourceOf(id, i + 1) : []));
/** Ressources que ce lieu peut donner à ce Digling (bois, construction, trouvailles, graines). */
const canFind = (pet, zoneId) => { const l = explore.trialLoot(pet, zoneId), f = l?.forage; return new Set([...(l?.rewards ?? []), ...(l?.build?.items ?? []), ...(f ? [...f.items, ...f.seeds] : [])].map(x => x.item)); };

const trial = Quick.create({
  key: 'bags_trial',
  fresh: () => ({ stock: Quick.kit(recipe()), job: null, made: false, pet: PETS[0], slots: [null, null], trips: [] }),
  actions: {
    craft(s, now) { Quick.free(s); must(!s.made); const r = recipe(); Quick.pay(s, { materials: r.materials }); Quick.begin(s, 'craft', r.minutes * 60, now); },
    collect(s, now) { Quick.finish(s, 'craft', now); s.made = true; },
    pet(s, now, body) { Quick.free(s); must(s.made); if (!PETS.includes(body.pet)) throw new VillageError(400, 'Digling inconnu.', 'bad_creature'); s.pet = body.pet; },
    equip(s, now, body) {
      Quick.free(s); must(s.made);
      const id = body.item ?? null, i = Number(body.slot) - 1;
      if ((i !== 0 && i !== 1) || (id !== null && !leather.ITEMS.some(x => x.id === id))) throw new VillageError(400, 'Choix inconnu.', 'bad_item');
      if (id && s.slots.includes(id)) throw new VillageError(409, 'Il porte déjà cette sacoche.', 'gear_same');
      s.slots[i] = id;
    },
    depart(s, now, body) {
      Quick.free(s); must(s.made);
      const place = places().find(p => p.id === body.place);
      if (!place) throw new VillageError(400, 'Lieu inconnu.', 'bad_zone');
      const bags = sourcesOf(s.slots), can = canFind(s.pet, place.id), hope = leather.resolve(bags, Object.fromEntries([...can].map(k => [k, 1])), () => 0).filter(x => x.flat).length;
      const seeds = bags.some(b => b.chance !== undefined), roll = n => crypto.randomInt(n);
      let t = null;
      for (let i = 0; i < TRIES; i++) { t = explore.trialTrip(s.pet, bags, roll, place.id, seeds ? 100 : 0); if (t.bonus.filter(x => x.flat).length >= hope) break; }
      const realMs = tripMs(s.pet, leather.loadOf(bags));
      Quick.begin(s, 'trip', realMs / 1000, now, { loot: t.loot, place: place.id, pet: s.pet, realMs, gear: t.bonus.map(x => ({ item: x.id, bonus: x.flat ?? {} })) });
    },
    claim(s, now) {
      const j = Quick.finish(s, 'trip', now); Quick.add(s, j.loot);
      s.trips = [{ place: j.place, pet: j.pet, realMs: j.realMs, loot: j.loot, gear: j.gear }, ...s.trips].slice(0, KEEP);
    },
  },
});

function view(userId) {
  const s = trial.read(userId), r = recipe(), max = leather.settings().maxLoad, items = leather.ITEMS.map(i => ({ ...leather.itemView(i.id), owned: 1, free: s.slots.includes(i.id) ? 0 : 1 }));
  const byLoad = Array.from({ length: max + 1 }, (_, n) => tripMs(s.pet, n));
  return { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: s.job && { kind: s.job.kind, startedAt: s.job.startedAt, endsAt: s.job.endsAt },
    step: s.job ? s.job.kind : s.made ? 'home' : 'start', craft: CRAFT, pet: s.pet, away: s.job?.kind === 'trip' ? { place: s.job.place, realMs: s.job.realMs } : null,
    pets: PETS.map((id, i) => { const sp = creatures.speciesView(id, false), known = !i || creatures.hasHatched(userId, id); return { id, names: known ? sp.names : null, image: known ? sp.image : creatures.silhouetteUrl(sp.image), diet: sp.diet }; }),   // espèce pas encore éclose : ni nom ni portrait
    bags: { open: true, built: true, maxLoad: max, items }, worn: { slots: s.slots }, byLoad,
    places: places().map(p => { const can = canFind(s.pet, p.id); return { id: p.id, names: p.names, image: p.thumb ?? p.image, useful: leather.ITEMS.filter(i => i.items.some(x => can.has(x))).map(i => i.id) }; }), trips: s.trips,
    steps: { start: Quick.stepView({ materials: r.materials }, r.minutes * 60) },
    items: itemsOf(CRAFT, Object.keys(r.materials), s.trips.flatMap(t => Object.keys(t.loot))) };
}

const OPENING = { id: 'issue256-bags-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#256) : essai isolé accéléré de 1 à 3 minutes (fabrication, deux sacoches, départ), TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/bags', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, CRAFT, PETS, OPENING, applyOpening, register };
