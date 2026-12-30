'use strict';
/**
 * chestTrial.js — essai rapide des coffres de la mine (#274, règle #219) : trois sortes de coffres, ouverts à la main ou avec une clé prêtée.
 * Mêmes tables et mêmes tirages que le jeu (treasure.rollRow, mineLots.rollLot) ; le mode d'ouverture ne change ni le contenu ni la quantité.
 * Tout l'état est dans `preview_sandbox_state` : aucune pièce, clé, bombe, rune, matériau, statistique ni ligne d'inventaire réels.
 */
const Quick    = require('./quickTrial');
const treasure = require('./treasure');
const mineLots = require('./mineLots');
const rewards  = require('./rewardTables');
const { fallbackCoinsRow, describeChests } = require('./chestShop');
const { VillageError } = require('./village');

const HOWS = ['hand', 'key'], KEYS = 5, MAX_OPENED = 30;
const seedOf = () => 1 + Math.floor(Math.random() * 0xfffffffe);

const trial = Quick.create({
  key: 'chests_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, seed: seedOf(), seq: 0, keys: Object.fromEntries(rewards.MINED_IDS.map(id => [id, KEYS])), last: null, opened: 0 }),
  actions: {
    open(s, now, body) {
      const rarity = String(body.rarity ?? ''), how = String(body.how ?? '');
      if (!rewards.MINED_IDS.includes(rarity) || !HOWS.includes(how)) throw new VillageError(400, 'Choix inconnu.', 'bad_choice');
      if (s.opened >= MAX_OPENED) throw Quick.stale();
      if (how === 'key') { if (!(s.keys[rarity] > 0)) throw new VillageError(409, 'Plus de clé d\'essai pour ce coffre.', 'missing'); s.keys[rarity] -= 1; }
      s.seq += 1; s.opened += 1;
      const table = rewards.publicMined()[rarity], { row, coins } = treasure.rollRow(table, s.seed, s.seq, fallbackCoinsRow(table)), lot = mineLots.rollLot(rewards.publicMaterials()[rarity], s.seed, s.seq);
      const { weight: _w, min: _a, max: _b, ...what } = row;
      s.last = { n: s.opened, rarity, how, reward: row.type === 'coins' ? { type: 'coins', amount: coins } : what, lot };
      if (row.type === 'coins') s.stock.coins += coins;
      if (row.type === 'relics') s.stock.fragments += row.amount;
      Quick.add(s, Object.fromEntries(lot.map(i => [i.item, i.qty])));
    },
  },
});

function view(userId) {
  const s = trial.read(userId), names = describeChests({}).mined;
  const reward = s.last && { ...s.last.reward, ...(s.last.reward.type === 'bomb' ? (({ icon, names: n }) => ({ icon, names: n }))(names[s.last.rarity].find(r => r.item === s.last.reward.item) ?? {}) : {}) };
  return { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, chests: rewards.MINED_IDS, keys: s.keys, opened: s.opened, max: MAX_OPENED, last: s.last && { ...s.last, reward } };
}

const OPENING = { id: 'issue274-chests-free-test-2026-12-30', note: 'GO écrit du propriétaire du 30/12/2026 (#274) : essai isolé des coffres de la mine, à la main ou à la clé, mêmes tables que le jeu, sans gain' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/chests', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, KEYS, MAX_OPENED, OPENING, applyOpening, register };
