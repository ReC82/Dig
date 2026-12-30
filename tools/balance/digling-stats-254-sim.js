#!/usr/bin/env node
/**
 * digling-stats-254-sim.js — calibrage des statistiques par espèce et niveau (#254), avant / après. Aucun hasard, aucune base : catalogue par défaut du code.
 *   Grottes : étapes gagnées sur 10 en lisant l'adversaire. Survie : vagues gagnées (« avant » : +3 % PV et attaque par niveau). Récoltes : durée et débit.
 * Usage : node tools/balance/digling-stats-254-sim.js [--species]   (--species : une ligne par espèce, sortie PRIVÉE, le dépôt est public)
 */
'use strict';
const os = require('os'), path = require('path'), fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dig-sim-254-')), 'sim.sqlite');
const S = require('../../server/survivalCore'), C = require('../../server/wildCaveCombat'), G = require('../../server/diglingStats'), { CAVES } = require('../../server/wildCaveData');
const { DEFAULT_SPECIES } = require('../../server/creatures');

const CFG = { ...G.DEFAULTS, version: 0 }, RAR = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'], LEVELS = [1, 5, 10];
const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], show = a => `${Math.min(...a)}–${med(a)}–${Math.max(...a)}`.padEnd(10);
const grown = (sp, level) => G.at(sp.stats, level, G.profileOf(sp.stats), CFG);
function caves(me, rules) {
  let won = 0;
  for (const c of CAVES) for (const foe of c.stages) { let st = C.begin(me, foe, rules); while (!st.outcome) st = C.play(st, S.reads(st, me, foe, { combat: rules }), me, foe, rules).state; if (st.outcome === 'won') won++; }
  return won;
}
function waves(me, rules, policy = S.reads) {
  const boon = S.boons(me, rules); let run = S.begin(me, rules);
  while (run.phase !== 'over') run = run.phase === 'fight' ? S.act(run, policy(run.combat, me, run.foe, rules), me, rules).run : S.next(run, run.phase === 'next' ? null : me.hp - run.combat.hp >= boon.heal ? 'heal' : 'shield', me, rules);
  return run.cleared;
}
const before = (sp, level) => ({ cave: caves({ ...sp.stats }, C.LEGACY), survival: waves(S.fighter({ stats: sp.stats, level }), S.RULES) });
const after = (sp, level) => { const me = grown(sp, level); return { cave: caves(me, C.RULES), survival: waves(me, { ...S.RULES, combat: C.RULES }) }; };
module.exports = { before, after, grown, waves, caves };

if (require.main === module) {
  const n = {}; for (const s of DEFAULT_SPECIES) { const p = G.profileOf(s.stats); n[p] = (n[p] || 0) + 1; } console.log('Profils :', n);
  console.log('Minimum–médiane–maximum par rareté : étapes de grotte gagnées sur 10, puis vagues de Survie');
  for (const level of LEVELS) for (const r of RAR) {
    const l = DEFAULT_SPECIES.filter(s => s.rarity === r), b = l.map(s => before(s, level)), a = l.map(s => after(s, level));
    console.log(`niveau ${String(level).padEnd(2)} ${r.padEnd(10)} grottes ${show(b.map(x => x.cave))} → ${show(a.map(x => x.cave))} | Survie ${show(b.map(x => x.survival))} → ${show(a.map(x => x.survival))}`);
  }
  console.log('\nRécolte ordinaire de 30 min, ⚡10, repos 20/h : durée, puis sorties par jour et par Digling (énergie : 48 au plus ; enchaînées sans repos : départ immédiat)');
  for (const [name, base] of [['type le plus lent', 0.5], ['type médian', 2.5], ['type le plus rapide', 5]]) for (const level of LEVELS) {
    const v = Math.min(CFG.trip.max, base + CFG.trip.perLevel * (level - 1)), ms = G.tripMs(1_800_000, v), cyc = ms / 60_000 + 30;   // 30 min de repos rendent les ⚡10
    console.log(`  ${name.padEnd(20)} niveau ${String(level).padEnd(2)} +${v} % : ${Math.floor(ms / 60_000)} min ${String(ms / 1000 % 60).padStart(2, '0')} s · ${(1440 / cyc).toFixed(1)} sorties/jour en régime continu (avant : 24,0) · ${[1, 5, 20, 200].map(k => `${k} Digling(s) ${Math.round(k * 1440 / cyc)}`).join(', ')}`);
  }
  if (process.argv.includes('--species')) for (const s of DEFAULT_SPECIES) console.log(s.id.padEnd(12), s.rarity.padEnd(11), G.profileOf(s.stats).padEnd(10), LEVELS.map(l => { const v = grown(s, l), a = after(s, l); return `n${l} ${v.hp}/${v.atk}/${v.def}/💨${v.speed} g${a.cave} s${a.survival}`; }).join(' | '));
}
