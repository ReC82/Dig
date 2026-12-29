#!/usr/bin/env node
/**
 * survival-245-sim.js — calibrage de l'Épreuve des profondeurs (#245). Aucun hasard : une façon de jouer donne toujours la même série.
 *   « lire »     : pare les coups puissants, place le talent hors carapace, choisit le soin s'il est utile, sinon le bouclier ;
 *   « expert »   : cherche la meilleure suite de gestes de chaque vague (haut du panier) ;
 *   « marteler » : attaque à chaque tour, sans regarder, et prend toujours le soin.
 * Usage : node tools/balance/survival-245-sim.js [--species]
 */
'use strict';
const S = require('../../server/survivalCore'), C = require('../../server/wildCaveCombat'), { SEALS } = require('../../server/sealData');

const POLICIES = { lire: S.reads, marteler: () => 'attack' };
/** Joue une épreuve entière : vagues gagnées, tours, PV perdus. */
function play(sp, { level = 1, seal = null, policy = 'lire', rules = S.RULES } = {}) {
  const me = S.fighter({ stats: sp.stats, level, typeId: sp.typeId, ability: seal && { id: seal.id, ...seal.effect } }, rules), boon = S.boons(me, rules);
  let run = S.begin(me, rules), turns = 0;
  while (run.phase !== 'over') {
    if (run.phase === 'fight') { run = S.act(run, POLICIES[policy](run.combat, me, run.foe), me, rules).run; turns++; continue; }
    run = S.next(run, run.phase === 'next' ? null : policy === 'marteler' || me.hp - run.combat.hp >= boon.heal ? 'heal' : 'shield', me, rules);
  }
  return { waves: run.cleared, turns, end: run.end };
}
/** Joueur qui calcule chaque vague (meilleurs PV restants, puis talent prêt) : haut du panier, vague par vague. */
function expert(sp, { level = 1, seal = null, rules = S.RULES } = {}) {
  const me = S.fighter({ stats: sp.stats, level, typeId: sp.typeId, ability: seal && { id: seal.id, ...seal.effect } }, rules), boon = S.boons(me, rules);
  let run = S.begin(me, rules);
  const val = c => c.hp + Math.min(c.shield, run.own) - c.cooldown * me.atk * 0.4 + (me.ability?.uses && !c.used ? me.hp * me.ability.heal / 100 : 0);
  while (run.phase !== 'over') {
    if (run.phase !== 'fight') { run = S.next(run, run.phase === 'next' ? null : me.hp - run.combat.hp >= boon.heal ? 'heal' : 'shield', me, rules); continue; }
    let front = new Map([['', run.combat]]), best = null;   // largeur d'abord, états dominants gardés
    for (let t = 0; t < 14 && front.size; t++) {
      const nxt = new Map();
      for (const st of front.values()) for (const a of C.ACTIONS) {
        if (a === 'skill' && !C.ready(st, me)) continue;
        const x = C.play(st, a, me, run.foe).state;
        if (x.outcome === 'won') { if (!best || val(x) > val(best)) best = x; } else if (!x.outcome) {
          const k = [x.foeHp + x.foeShield, x.cooldown, x.used ?? 0, x.wardLeft ?? 0, x.thornsLeft ?? 0].join('|'), y = nxt.get(k); if (!y || x.hp + x.shield > y.hp + y.shield) nxt.set(k, x);
        }
      }
      front = nxt;
    }
    if (!best) { run = S.stop(run); break; }
    const own = Math.min(run.own, best.shield), last = run.wave; run = last >= rules.maxWaves ? { ...run, cleared: last, phase: 'over' } : { ...run, cleared: last, own, combat: { ...best, shield: own }, foe: S.foeOf(last + 1, rules), phase: last % rules.choiceEvery === 0 ? 'choice' : 'next' };
  }
  return { waves: run.cleared };
}
const fits = (sp, seal) => !seal.types || seal.types.includes(sp.typeId);
const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
module.exports = { play, expert, fits, med };

if (require.main === module) {
  const { DEFAULT_SPECIES } = require('../../server/creatures'), R = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'], show = a => `${Math.min(...a)}–${med(a)}–${Math.max(...a)}`.padEnd(10);
  console.log('Vagues gagnées, minimum–médiane–maximum par rareté');
  for (const level of [1, 3, 5, 10]) for (const r of R) {
    const list = DEFAULT_SPECIES.filter(s => s.rarity === r), best = sp => Math.max(...SEALS.filter(x => fits(sp, x) && level >= x.minLevel).map(seal => play(sp, { level, seal }).waves));
    const read = list.map(s => play(s, { level }));
    console.log(`niveau ${String(level).padEnd(2)} ${r.padEnd(10)} (${list.length})  marteler ${show(list.map(s => play(s, { level, policy: 'marteler' }).waves))} lire ${show(read.map(x => x.waves))} lire + meilleur sceau ${show(list.map(best))} expert ${show(list.map(s => expert(s, { level }).waves))} expert + sceau ${show(list.map(sp => Math.max(...SEALS.filter(x => fits(sp, x) && level >= x.minLevel).map(seal => expert(sp, { level, seal }).waves))))} tours (lire) ${show(read.map(x => x.turns))}`);
  }
  console.log('\nSceaux, communs de niveau 5 (lire) :', SEALS.map(x => { const l = DEFAULT_SPECIES.filter(s => s.rarity === 'commun' && fits(s, x)); return `${x.id} ${l.length ? show(l.map(s => play(s, { level: 5, seal: x }).waves)) : '—'}`; }).join('· '));
  if (process.argv.includes('--species')) for (const s of DEFAULT_SPECIES) console.log(s.id.padEnd(12), s.rarity.padEnd(11), [1, 5, 10].map(l => `n${l} ${play(s, { level: l, policy: 'marteler' }).waves}/${play(s, { level: l }).waves}`).join('  '));
}
