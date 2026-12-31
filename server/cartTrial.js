'use strict';
/**
 * cartTrial.js — essai rapide de la Scierie (#281, règle #219) : fabriquer une carriole, puis envoyer un Digling prêté en récolte normale ou longue et comparer.
 * Recette et règles de sawmill.js, tirage de creatureExplore.trialTrip, durées de diglingStats.tripMs : rien n'est recopié. Tout l'état est dans
 * `preview_sandbox_state` : aucune autre table n'est écrite.
 */
const crypto    = require('crypto');
const Quick     = require('./quickTrial');
const Stats     = require('./diglingStats');
const creatures = require('./creatures');
const explore   = require('./creatureExplore');
const sawmill   = require('./sawmill');
const { itemsOf } = require('./activityTrials');
const { VillageError } = require('./village');

const CART = sawmill.CARTS[0], PET = 'mousselin', KEEP = 2;
const must = ok => { if (!ok) throw Quick.stale(); };
const recipe = () => { const r = sawmill.recipeOf(CART.id); return { coins: r.coins, materials: r.materials, minutes: r.minutes }; };
const places = () => explore.startZones().slice(0, 2);
/** Règles des deux départs : { ms, cost, rounds }, durée réelle pour ce Digling prêté au niveau 1. */
function modes() {
  const n = explore.settings().normal, l = sawmill.longOf(CART.id), speed = Stats.speedAt(creatures.speciesView(PET, false), 1), ms = m => Stats.tripMs(m * 60_000, speed, 0);
  return { normal: { ms: ms(n.durationMinutes), cost: n.staminaCost, rounds: 1 }, long: { ms: ms(l.durationMinutes), cost: l.staminaCost, rounds: l.rounds } };
}

const trial = Quick.create({
  key: 'cart_trial',
  fresh: () => ({ stock: Quick.kit({ materials: recipe().materials }, { coins: recipe().coins }), job: null, made: false, trips: [] }),
  actions: {
    craft(s, now) { Quick.free(s); must(!s.made); const r = recipe(); Quick.pay(s, { coins: r.coins, materials: r.materials }); Quick.begin(s, 'craft', r.minutes * 60, now); },
    collect(s, now) { Quick.finish(s, 'craft', now); s.made = true; },
    depart(s, now, body) {
      Quick.free(s); must(s.made);
      const place = places().find(p => p.id === body.place), long = body.long === true, m = modes()[long ? 'long' : 'normal'];
      if (!place) throw new VillageError(400, 'Lieu inconnu.', 'bad_zone');
      const t = explore.trialTrip(PET, [], n => crypto.randomInt(n), place.id, 0, m.rounds);
      Quick.begin(s, 'trip', m.ms / 1000, now, { loot: t.loot, extra: t.extra, long, place: place.id });
    },
    claim(s, now) { const j = Quick.finish(s, 'trip', now); Quick.add(s, j.loot); s.trips = [{ long: j.long, place: j.place, loot: j.loot, extra: j.extra }, ...s.trips].slice(0, KEEP); },
  },
});

function view(userId) {
  const s = trial.read(userId), r = recipe(), sp = creatures.speciesView(PET, false);
  return { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: s.job && { kind: s.job.kind, startedAt: s.job.startedAt, endsAt: s.job.endsAt }, step: s.job ? s.job.kind : s.made ? 'home' : 'start',
    away: s.job?.kind === 'trip' ? { place: s.job.place, long: s.job.long } : null, cart: { id: CART.id, names: CART.names, image: CART.image }, digling: { names: sp.names, image: sp.image, icon: sp.icon }, modes: modes(),
    places: places().map(p => ({ id: p.id, names: p.names, image: p.thumb ?? p.image })), trips: s.trips, steps: { start: Quick.stepView({ coins: r.coins, materials: r.materials }, r.minutes * 60) },
    items: { ...itemsOf(Object.keys(r.materials), s.trips.flatMap(t => Object.keys(t.loot))), ...Object.fromEntries(Object.entries(sawmill.villageItems()).filter(([k]) => r.materials[k])) } };
}

const OPENING = { id: 'issue281-cart-free-test-2026-12-31', note: 'GO écrit du propriétaire du 31/12/2026 (#281) : essai isolé accéléré d\'environ une minute (carriole, récolte normale et récolte longue), TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/cart', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, OPENING, applyOpening, register };
