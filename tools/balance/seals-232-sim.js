#!/usr/bin/env node
/**
 * seals-232-sim.js — calibrage des sceaux de maîtrise (#232) : chaque compétence contre toutes les étapes des grottes niveaux 1 et 2, avec les
 * espèces publiées, comparée au talent naturel. Combat sans hasard : on cherche la meilleure suite d'actions (PV restants), et la durée.
 * Usage : node tools/balance/seals-232-sim.js [--drops]   (--drops : sceaux trouvés par semaine selon les blocs minés, tirage à graine fixe)
 */
'use strict';
const C = require('../../server/wildCaveCombat'), D = require('../../server/wildCaveData'), { SEALS, DEFAULTS, RARITIES } = require('../../server/sealData');

/** Meilleure issue par recherche exhaustive : { hp (−1 = aucune victoire), turns } ; à PV égaux, la plus courte. */
function best(me, foe) {
  const memo = new Map(), better = (a, b) => a.hp > b.hp || (a.hp === b.hp && a.turns < b.turns);
  const go = st => {
    if (st.outcome) return { hp: st.outcome === 'won' ? st.hp : -1, turns: 0 };
    const k = [(st.turn - 1) % foe.pattern.length, st.hp, st.shield, st.foeHp, st.foeShield, st.cooldown, st.used ?? 0, st.wardLeft ?? 0, st.thornsLeft ?? 0].join('|');
    if (memo.has(k)) return memo.get(k);
    memo.set(k, { hp: -1, turns: 0 });
    let b = { hp: -1, turns: 0 };
    if (st.turn < 25) for (const a of C.ACTIONS) { if (a === 'skill' && !C.ready(st, me)) continue; const r = go(C.play(st, a, me, foe).state), x = { hp: r.hp, turns: r.turns + 1 }; if (better(x, b)) b = x; }
    memo.set(k, b);
    return b;
  };
  return go(C.begin(me, foe));
}
const fighter = (sp, seal) => ({ ...sp.stats, typeId: sp.typeId, ...(seal ? { ability: { id: seal.id, ...seal.effect } } : {}) });
const fits = (sp, seal) => !seal.types || seal.types.includes(sp.typeId);
const STAGES = D.CAVES.flatMap(c => c.stages.map(s => ({ ...s, cave: c.id, caveLevel: c.level })));
/** Moyenne sur les étapes d'un niveau : victoires possibles, PV restants (%), tours. */
function score(sp, seal, level) {
  const list = STAGES.filter(s => s.caveLevel === level), me = fighter(sp, seal), r = list.map(s => best(me, s));
  return { wins: r.filter(x => x.hp > 0).length, total: r.length, hpPct: Math.round(r.reduce((a, x) => a + Math.max(0, x.hp), 0) / r.length / me.hp * 100), turns: +(r.reduce((a, x) => a + x.turns, 0) / r.length).toFixed(1) };
}
module.exports = { best, fighter, fits, score, STAGES };

if (require.main === module) {
  if (process.argv.includes('--drops')) {
    let seed = 232; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, { roll } = require('../../server/seals');
    for (const [blocks, depth] of [[100, 150], [200, 300], [300, 500], [400, 700]]) {
      const n = Object.fromEntries(RARITIES.map(r => [r, 0])), W = 2000;
      for (let w = 0; w < W; w++) for (let i = 0; i < blocks; i++) { const id = roll(DEFAULTS.drop, SEALS, Math.round(depth * (i + 1) / blocks), rnd); if (id) n[SEALS.find(s => s.id === id).rarity]++; }
      console.log(`${blocks} blocs/semaine jusqu'à ${depth} m :`, RARITIES.map(r => `${r} ${(n[r] / W).toFixed(2)}`).join(' · '), `· revente si tout est vendu : ${Math.round(RARITIES.reduce((a, r) => a + n[r] / W * DEFAULTS.prices[r], 0))} pièces`);
    }
  } else {
    const { DEFAULT_SPECIES } = require('../../server/creatures'), pick = DEFAULT_SPECIES.filter(s => ['pebbo', 'tuftik', 'embrik', 'ripplo', 'clayto', 'glinto', 'mousselin'].includes(s.id));
    const show = r => `${r.wins}/${r.total} ${String(r.hpPct).padStart(3)} % ${r.turns}t`.padEnd(17);
    for (const lvl of [1, 2]) { console.log(`— Grotte niveau ${lvl}`); for (const sp of pick) console.log(sp.id.padEnd(10), 'natal'.slice(0, 6), show(score(sp, null, lvl)), ...SEALS.filter(s => fits(sp, s)).map(s => `${s.id.split('_')[0]} ${show(score(sp, s, lvl))}`)); }
  }
}
