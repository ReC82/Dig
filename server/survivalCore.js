'use strict';
/**
 * survivalCore.js — Règles de l'Épreuve des profondeurs (#245). Calcul PUR : ni base, ni horloge, ni hasard ; combats de wildCaveCombat.js.
 *
 * Une épreuve = des vagues d'un adversaire, sans attente, jusqu'à la défaite ou l'arrêt choisi. PV, bouclier, recharge et usages du talent passent d'une
 * vague à la suivante. Toutes les `choiceEvery` vagues gagnées : UN choix, soin (% des PV) ou bouclier qui ne dure que la vague suivante.
 * Toutes les `bossEvery` vagues : un gardien. Les forces montent en ligne droite (base + pas × (vague − 1)) : la série finit toujours.
 *
 * État (JSON) : { wave, cleared, phase: fight | next | choice | over, combat, foe, own, end } — `foe` : adversaire de la vague en cours, ou de la prochaine
 * entre deux vagues ; `own` : bouclier du Digling hors bonus. `me`, `rules` et `pool` (espèces des adversaires, apparence seulement) sont figés au départ.
 */
const Combat = require('./wildCaveCombat');

const STATS = ['hp', 'atk', 'def', 'shield', 'speed'];
const PATTERNS = [['strike', 'gather', 'smash'], ['strike', 'strike', 'gather', 'smash'], ['gather', 'smash', 'strike', 'shell'], ['strike', 'shell', 'gather', 'smash']];
const BOSS_PATTERNS = [['strike', 'gather', 'smash', 'shell', 'strike'], ['shell', 'gather', 'smash', 'strike', 'gather', 'smash']];

/** Barème de départ (tools/balance/survival-245-sim.js), réglable au panel, figé au départ de chaque épreuve. */
const RULES = {
  levelPct: 3,          // ancien bonus de niveau, seulement si la progression des statistiques (#254, diglingStats.js) est coupée : jamais les deux
  choiceEvery: 3, healPct: 10, shieldPct: 12, bossEvery: 5,
  maxWaves: 100,        // borne technique : au-delà, l'épreuve s'arrête sur une victoire annoncée
  foe: { hp: [30, 3.5], atk: [6, 0.5], def: [6, 0.4], shield: [0, 0.8], speed: [8, 0.3] },   // [vague 1, par vague]
  boss: { hp: 1.35, atk: 1.1 },
};

/** Règles de combat figées avec l'épreuve ; absentes = commencée avant #254. */
const rulesOf = r => r.combat ?? Combat.LEGACY;

/** Forces du Digling à l'entrée : statistiques, bonus de niveau, capacité choisie. */
function fighter({ stats, level = 1, typeId = null, ability = null, loadout = null }, r = RULES) {
  const k = 1 + r.levelPct * (Math.max(1, level) - 1) / 100;
  return { ...stats, hp: Math.round(stats.hp * k), atk: Math.round(stats.atk * k * 10) / 10, typeId, ...(ability ? { ability } : {}), ...loadout };   // #255 : attaque, protection et talent choisis
}
const isBoss = (wave, r = RULES) => wave % r.bossEvery === 0;
/** Adversaire d'une vague. `pool` : identifiants d'espèces ; deux vagues de suite n'ont jamais la même dès qu'il y en a deux. */
function foeOf(wave, r = RULES, pool = []) {
  const boss = isBoss(wave, r), n = Math.floor(wave / r.bossEvery);
  const v = Object.fromEntries(STATS.map(k => [k, r.foe[k][0] + r.foe[k][1] * (wave - 1)]));
  if (boss) { v.hp *= r.boss.hp; v.atk *= r.boss.atk; }
  return { ...Object.fromEntries(STATS.map(k => [k, Math.max(k === 'hp' || k === 'atk' ? 1 : 0, Math.round(v[k]))])),
    pattern: boss ? BOSS_PATTERNS[(n - 1) % BOSS_PATTERNS.length] : PATTERNS[(wave - 1) % PATTERNS.length], boss, ...(pool.length ? { speciesId: pool[(wave - 1) % pool.length] } : {}) };
}
function begin(me, r = RULES, pool = []) {
  const foe = foeOf(1, r, pool);
  return { wave: 1, cleared: 0, phase: 'fight', foe, own: me.shield, combat: Combat.begin(me, foe, rulesOf(r)), end: null };
}
/** Un tour. Rend { run, events, won } ; `won` : vague gagnée à ce tour. */
function act(run, action, me, r = RULES, pool = []) {
  if (run.phase !== 'fight') throw new Error('pas en combat');
  const { state, events } = Combat.play(run.combat, action, me, run.foe, rulesOf(r)), out = { ...run, combat: state };
  if (!state.outcome) return { run: out, events, won: false };
  if (state.outcome === 'lost') return { run: { ...out, phase: 'over', end: 'lost' }, events, won: false };
  out.cleared = run.wave;
  out.own = Math.min(run.own, state.shield); out.combat = { ...state, shield: out.own };   // le bouclier d'un choix s'use en premier et ne dure qu'une vague
  if (run.wave >= r.maxWaves) return { run: { ...out, phase: 'over', end: 'capped' }, events, won: true };
  return { run: { ...out, phase: run.wave % r.choiceEvery === 0 ? 'choice' : 'next', foe: foeOf(run.wave + 1, r, pool) }, events, won: true };
}
const boons = (me, r = RULES) => ({ heal: Math.round(me.hp * r.healPct / 100), shield: Math.round(me.hp * r.shieldPct / 100) });
/** Vague suivante. `choice` : heal | shield, exigé après une vague à choix et refusé sinon. */
function next(run, choice, me, r = RULES) {
  const wanted = run.phase === 'choice';
  if ((!wanted && run.phase !== 'next') || (wanted ? !['heal', 'shield'].includes(choice) : choice != null)) throw new Error('choix invalide');
  return { ...run, wave: run.wave + 1, phase: 'fight', combat: Combat.follow(run.combat, me, run.foe, wanted ? { [choice]: boons(me, r)[choice] } : {}) };
}
const stop = run => (run.phase === 'over' ? run : { ...run, phase: 'over', end: 'left' });

/** Façon de jouer simple et lisible : parer les coups puissants, placer le talent hors carapace. Sert aux prévisions et au calibrage. */
function reads(st, me, foe, r = RULES) {
  const i = Combat.intentOf(foe, st.turn), f = Combat.forecast(st, me, foe, rulesOf(r));
  if (f.attack >= st.foeHp + st.foeShield && f.first === 'me' && i !== 'shell') return 'attack';
  if (Combat.ready(st, me)) {
    if (me.ability?.heal) { if (st.hp <= me.hp * (1 - me.ability.heal / 100)) return 'skill'; } else if (me.ability?.focus && !me.ability.mult) { if (i === 'shell' || i === 'gather') return 'skill'; } else if (me.ability?.ward || me.ability?.thorns) { if (i !== 'shell') return 'skill'; } else if (i !== 'smash' && (i !== 'shell' || me.ability?.pierce)) return 'skill';
  }
  return i === 'smash' ? 'guard' : i === 'shell' && st.cooldown > 1 ? 'guard' : 'attack';
}
/** Difficulté de l'adversaire à venir pour CE Digling, 1 (facile) à 4 (redoutable) : PV qu'un joueur attentif y laisserait. */
function danger(run, me, r = RULES) {
  let st = run.phase === 'fight' ? run.combat : Combat.follow(run.combat, me, run.foe);
  const hp = st.hp;
  while (!st.outcome) st = Combat.play(st, reads(st, me, run.foe, r), me, run.foe, rulesOf(r)).state;
  const lost = st.outcome === 'lost' ? 1 : (hp - st.hp) / hp;
  return lost >= 1 ? 4 : lost > 0.4 ? 3 : lost > 0.18 ? 2 : 1;
}

module.exports = { RULES, rulesOf, PATTERNS, BOSS_PATTERNS, STATS, fighter, isBoss, foeOf, begin, act, boons, next, stop, reads, danger };
