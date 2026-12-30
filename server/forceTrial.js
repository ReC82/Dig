'use strict';
/**
 * forceTrial.js — essai rapide de la Potion de Force (#242, règle #219) : préparer, boire, puis comparer le même bloc avant, pendant et après.
 * Recette, dégâts, durée et refus lus dans le vrai jeu (ragePotionCraft.settings, forcePotion.refusal). Seule la préparation est accélérée : l'effet
 * dure son vrai temps. Tout l'état est dans `preview_sandbox_state` : aucune potion, aucun bloc ni gain réels.
 */
const Quick   = require('./quickTrial');
const forage  = require('./creatureForage');
const potions = require('./ragePotionCraft');
const force   = require('./forcePotion');
const { VillageError } = require('./village');

/** Pioche et bloc prêtés : 7 coups sans potion, 5 avec +5. */
const PICKAXE = 23, BLOCK_HP = 140, BLOCK = 'pierre', MAX_MS = 60_000;
const recipe = () => { const r = potions.settings().recipes[force.POTION.id]; return { cost: { materials: r.materials }, sec: r.minutes * 60 }; };
const must = ok => { if (!ok) throw Quick.stale(); };
const running = (s, now) => (s.effect && now < s.effect.endsAt ? s.effect : null);
const refuse = no => { if (no) throw new VillageError(409, no.message, no.code); };

const trial = Quick.create({
  key: 'force_trial',
  // Une seconde potion est prêtée : on voit qu'un refus n'en consomme aucune
  fresh: () => ({ stock: Quick.kit(recipe().cost), job: null, brewed: false, potions: 1, effect: null }),
  actions: {
    brew(s, now) { Quick.free(s); must(!s.brewed); const r = recipe(); Quick.pay(s, r.cost); Quick.begin(s, 'brew', r.sec, now); },
    collect(s, now) { Quick.finish(s, 'brew', now); s.brewed = true; s.potions += 1; },
    drink(s, now) {
      must(s.brewed); refuse(force.refusal({ force: running(s, now), rage: null })); must(!s.effect && s.potions > 0);
      const { damage, secs } = potions.settings().force;
      s.potions -= 1; s.effect = { damage, startedAt: now, endsAt: now + Math.min(MAX_MS, secs * 1000) };
    },
    /** Lancer une Rage pendant la Force : refusé comme en vrai (rage.activate). */
    rage(s, now) { refuse(force.refusal({ force: running(s, now), rage: null })); throw Quick.stale(); },
  },
});

function view(userId) {
  const s = trial.read(userId), r = recipe(), now = trial.now(), cfg = potions.settings().force;
  const step = s.job ? 'brew' : !s.brewed ? 'start' : !s.effect ? 'ready' : running(s, now) ? 'active' : 'done';
  return { mode: trial.mode(userId), now, step, stock: s.stock, job: s.job, potions: s.potions, effect: s.effect, pickaxe: PICKAXE, block: BLOCK, blockHp: BLOCK_HP, damage: s.effect?.damage ?? cfg.damage, secs: cfg.secs,
    brew: Quick.stepView(r.cost, r.sec), potion: force.POTION.id,
    items: { ...Object.fromEntries(Object.keys(r.cost.materials).map(k => { const x = forage.resource(k); return [k, { names: x.names, image: x.image }]; })), [force.POTION.id]: { names: force.POTION.names, image: force.IMAGE } } };
}

const OPENING = { id: 'issue242-force-free-test-2026-12-31', note: 'GO écrit du propriétaire du 29/12/2026 (#242) : essai public isolé de 1 à 3 minutes de la Potion de Force, TEST gratuit pour tous les inscrits' };
const applyOpening = (d = OPENING) => trial.applyOpening(d);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/force', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, run: trial.run, view, PICKAXE, BLOCK_HP, OPENING, applyOpening, register, _setNow: trial._setNow };
