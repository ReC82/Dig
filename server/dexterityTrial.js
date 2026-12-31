'use strict';
/**
 * dexterityTrial.js — essai rapide de la Potion de Dextérité (#275, règle #219) : préparer, boire, puis comparer la réserve de pioche avant, pendant et après.
 * Recette, durée, recharge et refus lus dans le vrai jeu (ragePotionCraft.settings, pickaxeCharges.getSettings, dexterityPotion.refusal). Seule la
 * préparation est accélérée : l'effet dure son vrai temps. Tout l'état est dans `preview_sandbox_state` : aucune potion, réserve ni gain réels.
 */
const Quick   = require('./quickTrial');
const forage  = require('./creatureForage');
const potions = require('./ragePotionCraft');
const dex     = require('./dexterityPotion');
const pickaxe = require('./pickaxeCharges');
const { VillageError } = require('./village');

/** Pioche, réserve et bloc prêtés : une petite réserve, pour voir chaque frappe la faire baisser et pouvoir la vider. */
const PICKAXE = 23, RESERVE = 20, BLOCK_HP = 230, BLOCK = 'pierre', MAX_MS = 60_000;
const recipe = () => { const r = potions.settings().recipes[dex.POTION.id]; return { cost: { materials: r.materials }, sec: r.minutes * 60 }; };
const must = ok => { if (!ok) throw Quick.stale(); };
const running = (s, now) => (s.effect && now < s.effect.endsAt ? s.effect : null);
const refuse = no => { if (no) throw new VillageError(409, no.message, no.code); };

const trial = Quick.create({
  key: 'dexterity_trial',
  // Une seconde potion est prêtée : on voit qu'un refus n'en consomme aucune
  fresh: () => ({ stock: Quick.kit(recipe().cost), job: null, brewed: false, potions: 1, effect: null }),
  actions: {
    brew(s, now) { Quick.free(s); must(!s.brewed); const r = recipe(); Quick.pay(s, r.cost); Quick.begin(s, 'brew', r.sec, now); },
    collect(s, now) { Quick.finish(s, 'brew', now); s.brewed = true; s.potions += 1; },
    /** `reserve` : frappes restantes de la pioche prêtée, affichées par l'écran ; vide = refus, comme en vrai. */
    drink(s, now, body) {
      must(s.brewed); refuse(dex.refusal({ dexterity: running(s, now), empty: !(Number(body.reserve) >= 1) })); must(!s.effect && s.potions > 0);
      s.potions -= 1; s.effect = { startedAt: now, endsAt: now + Math.min(MAX_MS, potions.settings().dexterity.secs * 1000) };
    },
    /** Lancer une Rage pendant l'effet : refusé comme en vrai (rage.activate). */
    rage(s, now) { refuse(dex.refusal({ dexterity: running(s, now) })); throw Quick.stale(); },
  },
});

function view(userId) {
  const s = trial.read(userId), r = recipe(), now = trial.now();
  const step = s.job ? 'brew' : !s.brewed ? 'start' : !s.effect ? 'ready' : running(s, now) ? 'active' : 'done';
  return { mode: trial.mode(userId), now, step, stock: s.stock, job: s.job, potions: s.potions, effect: s.effect, pickaxe: PICKAXE, reserve: RESERVE, regenSec: pickaxe.getSettings().regenSeconds, block: BLOCK, blockHp: BLOCK_HP,
    secs: potions.settings().dexterity.secs, brew: Quick.stepView(r.cost, r.sec), potion: dex.POTION.id,
    items: { ...Object.fromEntries(Object.keys(r.cost.materials).map(k => { const x = forage.resource(k); return [k, { names: x.names, image: x.image }]; })), [dex.POTION.id]: { names: dex.POTION.names, image: dex.IMAGE } } };
}

const OPENING = { id: 'issue275-dexterity-free-test-2026-12-31', note: 'GO écrit du propriétaire du 30/12/2026 (#275) : essai public isolé de 1 à 3 minutes de la Potion de Dextérité, TEST gratuit pour tous les inscrits' };
const applyOpening = (d = OPENING) => trial.applyOpening(d);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/dexterity', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, run: trial.run, view, PICKAXE, RESERVE, BLOCK_HP, OPENING, applyOpening, register, _setNow: trial._setNow };
