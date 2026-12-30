'use strict';
/**
 * playsTrial.js — essai gratuit du droit d'entrée des Épreuves (#260, règle #219) : une journée de parties en moins d'une minute, avec des gemmes d'essai. La
 * première est gratuite, les suivantes suivent les vrais prix (challengePlays.js, réglages en ligne) jusqu'à manquer de gemmes, puis minuit remet tout à zéro.
 * Une partie se finit d'un geste : seule la règle d'entrée est à voir. Tout l'état est dans `preview_sandbox_state`, aucune vraie gemme n'est lue.
 */
const Quick = require('./quickTrial');
const plays = require('./challengePlays');
const { itemsView } = require('./logicGame');
const { DEFAULTS } = require('./tower');
const { VillageError } = require('./village');

const REWARD = DEFAULTS.rewards[0], PAID = 3;
const rules = () => plays.settings('tower');
/** De quoi payer trois parties, jamais la quatrième. */
const purse = s => { let sum = 0; for (let n = s.free + 1; n <= Math.min(s.max, s.free + PAID); n++) sum += plays.priceOf(n, s); return sum; };
const offerOf = (s, now) => ({ ...plays.offer(s.count, rules(), `essai-${s.day}`, now) });

const trial = Quick.create({
  key: 'plays_trial',
  fresh: () => ({ stock: { ...Quick.kit(), gems: purse(rules()) }, job: null, day: 1, count: 0, run: null, won: false, last: null }),
  actions: {
    start(s, now, body) {
      if (s.run) throw new VillageError(409, 'Une partie est déjà en cours.', 'busy');
      const o = offerOf(s, now);
      if (o.price === null) throw new VillageError(409, 'Limite du jour atteinte : reviens après minuit.', 'day_full');
      if (o.price && body.quote !== o.quote) throw new VillageError(409, 'Le prix a changé : vérifie avant de lancer.', 'price_changed');
      if (s.stock.gems < o.price) throw new VillageError(409, 'Pas assez de gemmes.', 'no_gems');
      s.stock.gems -= o.price; s.count += 1; s.run = { n: s.count, price: o.price }; s.last = null;
    },
    finish(s, now, body) {
      if (!s.run) throw Quick.stale();
      const won = body.won === true, first = won && !s.won;
      if (won) s.won = true;
      s.last = { won, first, reward: first ? REWARD : {} }; s.run = null;
    },
    midnight(s) { if (s.run) throw Quick.stale(); s.day += 1; s.count = 0; s.last = null; },
  },
});

function view(userId) {
  const s = trial.read(userId), now = trial.now();
  return { trial: true, mode: trial.mode(userId), now, stock: s.stock, job: null, day: s.day, run: s.run, last: s.last, won: s.won, reward: REWARD, plays: offerOf(s, now), items: itemsView([REWARD]) };
}

const OPENING = { id: 'issue260-plays-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#260) : mode démonstration isolé de 1 à 3 minutes avec gemmes simulées, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/plays', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, purse, OPENING, applyOpening, register };
