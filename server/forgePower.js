'use strict';
/**
 * forgePower.js — essai rapide de la Puissance de la Forge (#180, demande du propriétaire du 28/12/2026) : de la pierre d'affinité au
 * +1 dégât sur la Pierre en moins d'une minute, sans attendre le vrai chantier de 4 h.
 *
 * MÊMES RÈGLES que le vrai jeu, relues à chaque appel : recette de la pierre (lithomancy.settings), coût / durée / bonus du niveau 1 de la
 * branche (tables `forge.pierre` du panel, village.trackLevel), contrôle des coûts (villageGrid.compare), bonus produit par village.trackBonus
 * — la fonction qui sert aux vrais bonus — et dégâts par MicroBonus.clickDamage, comme un coup de pioche réel. Seuls changent la durée
 * (quickTrial.trialMs) et le support : un état isolé, jamais `village_tracks`, `inventory_stock` ni la sauvegarde.
 */
const village    = require('./village');
const lithomancy = require('./lithomancy');
const FR         = require('./forgeRecipes');
const Quick      = require('./quickTrial');
const Grid       = require('../public/js/villageGrid');
const { VillageError } = village;

const KEY = 'forge_power';
const TRACK = 'pierre';
const STONE = FR.affinityId(TRACK);
/** Pioche et bloc d'essai : 6 coups avant l'amélioration, 4 après. 12 PV : pierre des duels (server/pvpDuels.js). */
const PICKAXE = 2, BLOCK_HP = 12;

const carveRecipe = () => { const r = lithomancy.settings().recipes[TRACK]; return { materials: r.materials, durationSec: r.minutes * 60 }; };
const nextLevel = level => village.trackLevel(TRACK, level + 1);

/** Dotation : exactement de quoi fabriquer une pierre d'affinité puis forger le niveau 1 aux vrais coûts. */
function _fresh() {
  const { recipe: r } = nextLevel(0), stock = { coins: r.coins, gems: r.gems, fragments: r.fragments, materials: { ...carveRecipe().materials } };
  for (const [k, q] of Object.entries(r.materials)) if (k !== STONE) stock.materials[k] = (stock.materials[k] ?? 0) + q;
  return { stock, level: 0, job: null };
}
function _pay(s, recipe) {
  const cost = { coins: 0, gems: 0, fragments: 0, ...recipe }, cmp = Grid.compare(cost, s.stock);
  if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing');
  for (const k of ['coins', 'gems', 'fragments']) s.stock[k] -= cost[k];
  for (const [k, q] of Object.entries(cost.materials)) s.stock.materials[k] -= q;
}
const _start = (s, kind, sec, now) => { s.job = { kind, startedAt: now, endsAt: now + Quick.trialMs(sec) }; };
const _free = s => { if (s.job) throw new VillageError(409, 'Un travail est déjà en cours.', 'busy'); };

const trial = Quick.create({
  key: KEY,
  fresh: _fresh,
  // Comme en vrai : le niveau s'applique seul à l'échéance, la pierre d'affinité se récupère à la main
  settle: (s, now) => { if (s.job?.kind === 'forge' && now >= s.job.endsAt) { s.level += 1; s.job = null; } },
  actions: {
    incant(s, now) {
      _free(s);
      if (s.level > 0 || s.stock.materials[STONE] > 0) throw new VillageError(409, 'Étape déjà faite : vue actualisée.', 'stale');
      const r = carveRecipe();
      _pay(s, { materials: r.materials }); _start(s, 'incant', r.durationSec, now);
    },
    collect(s, now) {
      if (s.job?.kind !== 'incant') throw new VillageError(409, 'Pierre déjà récupérée : vue actualisée.', 'stale');
      if (now < s.job.endsAt) throw new VillageError(409, 'L\'incantation n\'est pas terminée.', 'wait');
      s.stock.materials[STONE] = (s.stock.materials[STONE] ?? 0) + 1; s.job = null;
    },
    forge(s, now) {
      _free(s);
      if (s.level > 0) throw new VillageError(409, 'Niveau déjà forgé : vue actualisée.', 'stale');
      const nx = nextLevel(s.level);
      _pay(s, nx.recipe); _start(s, 'forge', nx.durationSec, now);
    },
  },
});

function playerView(userId) {
  const s = trial.read(userId), c = carveRecipe(), nx = nextLevel(0), bonus = village.trackBonus(TRACK, s.level);
  const step = s.job ? s.job.kind : s.level > 0 ? 'done' : s.stock.materials[STONE] > 0 ? 'ready' : 'start';
  return { mode: trial.mode(userId), now: trial.now(), material: TRACK, stone: STONE, step, level: s.level, stock: s.stock, job: s.job,
    pickaxe: PICKAXE, blockHp: BLOCK_HP, bonuses: bonus ? [bonus] : [], gain: nx.effects.damage,
    carve: { recipe: { coins: 0, gems: 0, fragments: 0, materials: c.materials }, durationSec: c.durationSec, trialMs: Quick.trialMs(c.durationSec) },
    forge: { recipe: nx.recipe, durationSec: nx.durationSec, trialMs: Quick.trialMs(nx.durationSec) } };
}
/** Entrée dans l'écran du village ; null = fermé, ou branche Pierre retirée du barème. */
const summary = userId => { const nx = trial.allowed(userId) && nextLevel(0); return nx ? { test: true, material: TRACK, gain: nx.effects.damage } : null; };

const TRIAL_OPENING = { id: 'issue180-forge-power-free-test-2026-12-28',
  note: 'Demande écrite du propriétaire du 28/12/2026 (#180, issuecomment-8153145740 ; #219, premier lot) : essai court isolé du +1 dégât Pierre, ouvert à tous les inscrits en TEST gratuit' };
const applyTrialOpening = (d = TRIAL_OPENING) => trial.applyOpening(d);
const register = (app, { limit }) => Quick.register(app, '/api/forge-power', trial, playerView, { read: limit.profile, write: limit.yieldTest });

module.exports = { KEY, TRACK, STONE, PICKAXE, BLOCK_HP, TRIAL_OPENING, trial, run: trial.run, playerView, summary, applyTrialOpening, register, _setNow: trial._setNow };
