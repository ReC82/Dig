'use strict';
/**
 * magicTrial.js — essai rapide de la magie du mineur (#263, règle #219) : ramasser le fragment, apprendre, fabriquer un lot de mana, lancer deux sorts.
 * Recette, dégâts, plafond et symbole lus dans le vrai moteur (magic.js, spellGesture.js) ; préparation et recharge accélérées. Tout l'état est dans
 * `preview_sandbox_state` : aucun mana, bloc, matériau ni gain réels.
 */
const Quick   = require('./quickTrial');
const magic   = require('./magic');
const Gesture = require('../public/js/spellGesture');
const { VillageError } = require('./village');

/** Pioche prêtée ; un gros bloc (dégâts entiers), puis un petit (plafond visible). */
const PICKAXE = 23, BLOCKS = [{ id: 'granite', hp: 6000 }, { id: 'pierre', hp: 1200 }];
const recipe = () => { const s = magic.settings(); return { cost: { coins: s.coins, materials: s.materials }, sec: s.minutes * 60 }; };
const must = ok => { if (!ok) throw Quick.stale(); };
const damage = (s, b) => Gesture.damage({ hitDamage: PICKAXE, hits: s.hits, capPct: s.capPct, maxHp: b.hp, hp: b.hp });
const waiting = (s, now) => (s.ready && now < s.ready.endsAt ? s.ready : null);

const trial = Quick.create({
  key: 'magic_trial',
  // De quoi lancer un sort est prêté avec le savoir : on fabrique le second
  fresh: () => ({ stock: Quick.kit(recipe().cost), job: null, found: false, learned: false, brewed: false, mana: 0, casts: [], ready: null }),
  actions: {
    found(s) { must(!s.found); s.found = true; },
    learn(s) { must(s.found && !s.learned); s.learned = true; s.mana = magic.settings().mana; },
    brew(s, now) { Quick.free(s); must(s.learned && !s.brewed); const r = recipe(); Quick.pay(s, r.cost); Quick.begin(s, 'brew', r.sec, now); },
    collect(s, now) { Quick.finish(s, 'brew', now); s.brewed = true; s.mana += magic.settings().mana; },
    cast(s, now, body) {
      must(s.brewed && s.casts.length < BLOCKS.length);
      const c = magic.settings(), g = Gesture.accept(body.gesture), b = BLOCKS[s.casts.length];
      if (!g.ok) throw new VillageError(409, 'Symbole non reconnu : aucun mana dépensé.', 'bad_gesture');
      if (waiting(s, now)) throw new VillageError(409, 'Le sort se recharge encore.', 'cooldown');
      if (s.mana < c.mana) throw new VillageError(409, 'Pas assez de mana.', 'no_mana');
      const d = damage(c, b);
      s.mana -= c.mana; s.casts.push({ block: b.id, damage: d, hpAfter: b.hp - d }); s.ready = { startedAt: now, endsAt: now + Quick.trialMs(c.cooldownSec) };
      return { damage: d, hpAfter: b.hp - d };
    },
  },
});

function view(userId) {
  const s = trial.read(userId), r = recipe(), now = trial.now(), c = magic.settings(), next = BLOCKS[s.casts.length] ?? null;
  const step = !s.found ? 'found' : !s.learned ? 'learn' : !s.brewed ? 'brew' : next ? 'cast' : 'done';
  return { mode: trial.mode(userId), now, step, stock: s.stock, job: s.job, mana: s.mana, capacity: c.capacity, casts: s.casts, cooldown: waiting(s, now), images: magic.IMAGES,
    spell: { mana: c.mana, hits: c.hits, capPct: c.capPct, cooldownSec: c.cooldownSec, hitDamage: PICKAXE }, block: next && { ...next, damage: damage(c, next) }, brew: Quick.stepView(r.cost, r.sec), lot: c.mana };
}

const OPENING = { id: 'issue263-magic-free-test-2026-12-31', note: 'GO du propriétaire du 29/12/2026 (#263) : « essai rapide isolé public conformément à #219 », sans crédit ni modification réelle' };
const applyOpening = (d = OPENING) => trial.applyOpening(d);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/magic', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, run: trial.run, view, PICKAXE, BLOCKS, OPENING, applyOpening, register, _setNow: trial._setNow };
