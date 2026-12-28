#!/usr/bin/env node
/**
 * wild-cave-184-sim.js — calibrage des combats de grotte (#184). Aucun hasard dans le combat : pour chaque espèce éclosable (stats de base,
 * −10 % et +10 % à la naissance), on cherche la meilleure suite d'actions, puis on joue deux façons simples de jouer :
 *   « lire » : garde quand un coup puissant arrive, compétence dès qu'elle est prête (sauf sur carapace), sinon attaque ;
 *   « marteler » : attaque à chaque tour, sans regarder.
 * Usage : node tools/balance/wild-cave-184-sim.js
 */
'use strict';
const C = require('../../server/wildCaveCombat');
const D = require('../../server/wildCaveData');

const scaled = (s, k) => Object.fromEntries(Object.entries(s).map(([a, v]) => [a, Math.round(v * k)]));
const POLICIES = {
  lire: (st, me, foe) => { const i = C.intentOf(foe, st.turn); return i === 'smash' ? 'guard' : st.cooldown === 0 && i !== 'shell' ? 'skill' : i === 'shell' ? 'guard' : 'attack'; },
  marteler: () => 'attack',
};
function run(me, foe, policy) {
  let st = C.begin(me, foe);
  while (!st.outcome) st = C.play(st, policy(st, me, foe), me, foe).state;
  return { won: st.outcome === 'won', turns: st.turn, hpPct: Math.round(100 * st.hp / me.hp) };
}
/** Meilleur résultat possible : PV restants au moment de la victoire (recherche exhaustive mémorisée), ou -1 si aucune victoire. */
function best(me, foe) {
  const memo = new Map();
  const go = st => {
    if (st.outcome) return st.outcome === 'won' ? st.hp : -1;
    const k = `${(st.turn - 1) % foe.pattern.length}|${st.hp}|${st.shield}|${st.foeHp}|${st.foeShield}|${st.cooldown}`;
    if (memo.has(k)) return memo.get(k);
    memo.set(k, -1);
    let b = -1;
    for (const a of C.ACTIONS) { if (a === 'skill' && st.cooldown > 0) continue; b = Math.max(b, go(C.play(st, a, me, foe).state)); }
    memo.set(k, b);
    return b;
  };
  return go(C.begin(me, foe));
}
function table(species, stages = D.CAVES[0].stages) {
  return species.flatMap(sp => [0.9, 1, 1.1].map(k => {
    const me = scaled(sp.stats, k);
    return { id: sp.id, k, stages: stages.map(f => ({ id: f.id, best: best(me, f), ...Object.fromEntries(Object.entries(POLICIES).map(([n, p]) => [n, run(me, f, p)])) })) };
  }));
}
module.exports = { POLICIES, run, best, table };

if (require.main === module) {
  const { DEFAULT_SPECIES } = require('../../server/creatures');
  const list = DEFAULT_SPECIES.filter(s => s.id !== 'ambrelin');
  const cell = r => (r.won ? `${r.turns}t ${r.hpPct}%` : `✗ ${r.turns}t`).padEnd(9);
  for (const c of D.CAVES) for (const r of table(list, c.stages)) console.log(`N${c.level} `,`${r.id.padEnd(11)} ×${r.k}`.padEnd(17), r.stages.map(s => `${s.best < 0 ? 'IMPOSSIBLE ' : ''}${cell(s.lire)}/ ${cell(s.marteler)}`).join(' | '));
}
