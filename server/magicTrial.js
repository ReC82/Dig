'use strict';
/**
 * magicTrial.js — essai rapide de la magie du mineur (#263, règle #219) : ramasser le fragment, apprendre, fabriquer un lot de mana, lancer deux sorts.
 * Recette, dégâts et symbole lus dans le vrai moteur (magic.js, spellGesture.js) ; préparation accélérée. Deux sorts de suite sur le même bloc, sans recharge (#300). Tout l'état est dans
 * `preview_sandbox_state` : aucun mana, bloc, matériau ni gain réels.
 */
const Quick   = require('./quickTrial');
const magic   = require('./magic');
const Gesture = require('../public/js/spellGesture');
const { VillageError } = require('./village');

/** Bloc prêté, et sorts à lancer dessus ; puissance du niveau 1. */
const BLOCK = { id: 'granite', hp: 6000 }, CASTS = 2;
const recipe = () => { const s = magic.settings(); return { cost: { coins: s.coins, materials: s.materials }, sec: s.minutes * 60 }; };
const must = ok => { if (!ok) throw Quick.stale(); };
const hpOf = s => s.casts.at(-1)?.hpAfter ?? BLOCK.hp;
const damage = (c, hp) => Gesture.damage({ pct: Gesture.share(c), maxHp: BLOCK.hp, hp });

const trial = Quick.create({
  key: 'magic_trial',
  // De quoi lancer un sort est prêté avec le savoir : on fabrique le second
  fresh: () => ({ stock: Quick.kit(recipe().cost), job: null, found: false, learned: false, brewed: false, mana: 0, casts: [] }),
  actions: {
    found(s) { must(!s.found); s.found = true; },
    learn(s) { must(s.found && !s.learned); s.learned = true; s.mana = magic.settings().mana; },
    brew(s, now) { Quick.free(s); must(s.learned && !s.brewed); const r = recipe(); Quick.pay(s, r.cost); Quick.begin(s, 'brew', r.sec, now); },
    collect(s, now) { Quick.finish(s, 'brew', now); s.brewed = true; s.mana += magic.settings().mana; },
    cast(s, now, body) {
      must(s.brewed && s.casts.length < CASTS);
      const c = magic.settings(), g = Gesture.accept(body.gesture), hp = hpOf(s);
      if (!g.ok) throw new VillageError(409, 'Symbole non reconnu : aucun mana dépensé.', 'bad_gesture');
      if (s.mana < c.mana) throw new VillageError(409, 'Pas assez de mana.', 'no_mana');
      const d = damage(c, hp), hpAfter = Math.round((hp - d) * 100) / 100;
      s.mana -= c.mana; s.casts.push({ block: BLOCK.id, damage: d, hpAfter });
      return { damage: d, hpAfter };
    },
  },
});

function view(userId) {
  const s = trial.read(userId), r = recipe(), now = trial.now(), c = magic.settings(), next = s.casts.length < CASTS, hp = hpOf(s);
  const step = !s.found ? 'found' : !s.learned ? 'learn' : !s.brewed ? 'brew' : next ? 'cast' : 'done';
  return { mode: trial.mode(userId), now, step, stock: s.stock, job: s.job, mana: s.mana, capacity: c.capacity, casts: s.casts, images: magic.IMAGES,
    spell: { mana: c.mana, level: 1, pct: Gesture.share(c), maxPct: c.maxPct }, block: next ? { id: BLOCK.id, hp, maxHp: BLOCK.hp, damage: damage(c, hp) } : null, brew: Quick.stepView(r.cost, r.sec), lot: c.mana };
}

const OPENING = { id: 'issue263-magic-free-test-2026-12-31', note: 'GO du propriétaire du 29/12/2026 (#263) : « essai rapide isolé public conformément à #219 », sans crédit ni modification réelle' };
const applyOpening = (d = OPENING) => trial.applyOpening(d);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/magic', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, run: trial.run, view, BLOCK, CASTS, OPENING, applyOpening, register, _setNow: trial._setNow };
