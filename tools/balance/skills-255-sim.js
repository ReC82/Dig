#!/usr/bin/env node
/**
 * skills-255-sim.js — calibrage des emplacements de combat (#255) : grottes (meilleure suite d'actions, PV restants), Épreuve des profondeurs (vagues gagnées par un
 * joueur attentif) et trouvailles. Aucun hasard dans les combats. Usage : node tools/balance/skills-255-sim.js [--drops]
 */
'use strict';
const C = require('../../server/wildCaveCombat'), Core = require('../../server/survivalCore'), D = require('../../server/wildCaveData'), { SEALS, DEFAULTS, RARITIES } = require('../../server/sealData');
const FIELD = { attack: 'strike', guard: 'cover', support: 'ability' }, by = id => SEALS.find(s => s.id === id);
/** Digling moyen (valeurs médianes du catalogue) à un niveau, profil équilibré. */
const digling = level => { const n = level - 1; return { hp: Math.round(108 * (1 + 0.04 * n)), atk: +(12.5 * (1 + 0.03 * n)).toFixed(1), def: +(12.5 * (1 + 0.02 * n)).toFixed(1), shield: 6, speed: 12 + n }; };
/** `ids` : sceaux dans leur emplacement ; `talent:<id>` force un sceau de #232 comme talent. */
const build = ids => Object.fromEntries(ids.map(x => { const t = x.startsWith('talent:'), s = by(t ? x.slice(7) : x); return [t ? 'ability' : FIELD[s.kind], { id: s.id, ...s.effect }]; }));

function best(me, foe) {
  const memo = new Map(), better = (a, b) => a.hp > b.hp || (a.hp === b.hp && a.turns < b.turns);
  const go = st => {
    if (st.outcome) return { hp: st.outcome === 'won' ? st.hp : -1, turns: 0 };
    const k = JSON.stringify([(st.turn - 1) % (foe.pattern.length * 2), st.hp, st.shield, st.foeHp, st.foeShield, st.cooldown, st.cds, st.used, st.usedBy, st.wards, st.thornsLeft, st.swiftLeft, st.focus]);
    if (memo.has(k)) return memo.get(k);
    let b = { hp: -1, turns: 0 }; memo.set(k, b);
    if (st.turn < 14) for (const a of C.ACTIONS) { if (a === 'skill' && !C.ready(st, me)) continue; const r = go(C.play(st, a, me, foe).state), x = { hp: r.hp, turns: r.turns + 1 }; if (better(x, b)) b = x; }
    memo.set(k, b); return b;
  };
  return go(C.begin(me, foe));
}
function waves(stats, load) {
  const rules = { ...Core.RULES, combat: C.RULES }, me = Core.fighter({ stats, level: 1, loadout: load }, rules);
  let run = Core.begin(me, rules);
  while (run.phase !== 'over') run = run.phase === 'fight' ? Core.act(run, Core.reads(run.combat, me, run.foe, rules), me, rules).run : Core.next(run, run.phase === 'choice' ? (run.combat.hp < me.hp * 0.9 ? 'heal' : 'shield') : null, me, rules);
  return run.cleared;
}
module.exports = { digling, build, best, waves };

if (require.main === module) {
  if (process.argv.includes('--drops')) {
    let seed = 255; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, { roll } = require('../../server/seals');
    for (const [blocks, depth] of [[100, 150], [200, 300], [400, 700]]) for (const [label, boost] of [['sans priorité', 1], [`priorité ×${DEFAULTS.drop.fitBoost}`, DEFAULTS.drop.fitBoost]]) {
      const n = Object.fromEntries(RARITIES.map(r => [r, 0])), W = 2000; let all = 0, useful = 0;   // un seul Digling Nature, qui ne connaît rien
      const fit = s => !s.types || s.types.includes('nature');
      for (let w = 0; w < W; w++) for (let i = 0; i < blocks; i++) { const id = roll(DEFAULTS.drop, SEALS, Math.round(depth * (i + 1) / blocks), rnd, s => s.weight * (fit(s) ? boost : 1)); if (id) { n[by(id).rarity]++; all++; if (fit(by(id))) useful++; } }
      console.log(`${blocks} blocs/semaine jusqu'à ${depth} m, ${label} : ${(all / W).toFixed(2)} sceaux, ${Math.round(100 * useful / all)} % utilisables ·`, RARITIES.map(r => `${r} ${(n[r] / W).toFixed(2)}`).join(' · '), `· revente totale ${Math.round(RARITIES.reduce((a, r) => a + n[r] / W * DEFAULTS.prices[r], 0))} pièces`);
    }
  } else {
    const only = SEALS.map(s => [s.id, [s.id]]), mixes = [['base', []], ['communs', ['heurt_argile', 'garde_profonde']], ['#232 seul (rempart)', ['talent:rempart_astral']], ['frappe + profonde + concentration', ['frappe_fissurante', 'garde_profonde', 'concentration']], ['arc + écran + écho', ['arc_profondeurs', 'ecran_conducteur', 'elan_echo']], ['rayon + rempart + souffle', ['rayon_prismatique', 'rempart_astral', 'second_souffle']], ['aiguille + voûte + rempart talent', ['aiguille_polaire', 'voute_glaise', 'talent:rempart_astral']], ['élan + givre + rempart talent', ['elan_cristallin', 'carapace_givre', 'talent:rempart_astral']]];
    const stages = D.CAVES.map(c => c.stages[c.stages.length - 1]);
    console.log('Vagues de l\'Épreuve aux niveaux 1 / 5 / 10 · gardiens des grottes au niveau 1 (PV restants %, tours ; — = perdu)');
    for (const [name, ids] of [...mixes, ...only]) {
      const load = build(ids), w = [1, 5, 10].map(l => waves(digling(l), load)).join(' / ');
      const c = mixes.some(m => m[0] === name) || process.argv.includes('--all') ? stages.map(s => { const me = { ...digling(1), ...load }, b = best(me, s); return b.hp > 0 ? `${Math.round(100 * b.hp / me.hp)} % ${b.turns}t` : '—'; }).join(' · ') : '';
      const s = ids.length === 1 && by(ids[0]); console.log(name.padEnd(34), (s ? `${s.kind}, ${s.rarity}` : '').padEnd(22), w.padEnd(14), c);
    }
  }
}
