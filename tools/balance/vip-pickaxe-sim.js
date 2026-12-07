#!/usr/bin/env node
/**
 * vip-pickaxe-sim.js — étude économique #123 (07/12/2026) : effet d'un abonnement VIP facultatif
 * (pioche plus grande / recharge plus rapide, bonus de pièces sans publicité) et d'arbres de pioche moins
 * généreux sur le CLASSEMENT (blocs détruits au clic, #73), avant toute décision. Lecture seule : rien n'est
 * appliqué au jeu.
 *
 * Réutilise le simulateur de saisons de #49 (economy-sim.js, option `charges`, profil `ad`/`adMult`).
 * Médianes sur `runs` saisons de 7 jours, nouveau joueur, mêmes graines pour chaque réglage.
 *
 * Lancer : node tools/balance/vip-pickaxe-sim.js [--runs 40]
 */

'use strict';

process.env.DB_FILE = process.env.DB_FILE || `/tmp/dig-vip-pickaxe-sim-${process.pid}.sqlite`;

const path = require('path');
const sim = require(path.join(__dirname, 'economy-sim.js'));

const ALL = [0, 1, 2, 3, 4, 5, 6];
const BASE = { capacity: 5000, regenS: 10, threshold: 0.1 };   // production depuis le 05/12 (#71)

// Profils : ceux de #49/#71. `ad` = le joueur regarde le bonus (×2 / 2 min toutes les 5 min).
const PROFILES = {
  debutant: { ...sim.PROFILES.debutant },
  regulier_sans_pub: { ...sim.PROFILES.regulier, label: 'Régulier (1 h/j) SANS bonus pub', ad: false },
  regulier: { ...sim.PROFILES.regulier },
  assidu: { ...sim.PROFILES.assidu },
  bot: { label: 'Bot nocturne (8 clics/s, 8 h, 7 nuits/7)', activeMin: 480, cps: 8, idleMin: 0, idleCheckMin: 10, sessions: 1, days: ALL, ad: false, chests: 'none' },
};

// Réglages comparés. `prof` modifie le profil (bonus de pièces VIP sans visionnage).
const SETTINGS = {
  'Gratuit actuel 5 000 / 10 s': { charges: BASE },
  'Arbre capacité niv. 1 (7 500)': { charges: { ...BASE, capacity: 7500 } },
  'Arbre capacité niv. 2 (11 250)': { charges: { ...BASE, capacity: 11250 } },
  'Arbre moins généreux niv. 2 (7 000)': { charges: { ...BASE, capacity: 7000 } },
  'VIP A : capacité +25 % (6 250)': { charges: { ...BASE, capacity: 6250 } },
  'VIP B : capacité +50 % (7 500), recharge 8 s': { charges: { ...BASE, capacity: 7500, regenS: 8 } },
  'VIP C : capacité ×2 (10 000), recharge 5 s': { charges: { ...BASE, capacity: 10000, regenS: 5 } },
  'VIP bonus ×2 sans pub (pioche gratuite)': { charges: BASE, prof: { ad: true, adMult: 2 } },
  'VIP bonus ×3 sans pub (pioche gratuite)': { charges: BASE, prof: { ad: true, adMult: 3 } },
  'VIP B + bonus ×2 sans pub': { charges: { ...BASE, capacity: 7500, regenS: 8 }, prof: { ad: true, adMult: 2 } },
};

function median(v) {
  const s = v.filter(x => x !== null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const i = (s.length - 1) / 2;
  return (s[Math.floor(i)] + s[Math.ceil(i)]) / 2;
}

function run({ runs = 40, profiles = PROFILES, settings = SETTINGS } = {}) {
  const rules = sim.currentRules();
  const out = {};
  for (const [pid, base] of Object.entries(profiles)) {
    out[pid] = { label: base.label, rows: {} };
    for (const [sid, st] of Object.entries(settings)) {
      if (pid === 'bot' && st.prof) continue;   // un bot n'achète pas d'abonnement dans ce modèle
      const profile = { ...base, ...(st.prof || {}) };
      const res = sim.simulatePlayers({ profile, rules, runs, options: { charges: st.charges } }).map(l => l[0]);
      const med = f => median(res.map(f));
      out[pid].rows[sid] = {
        maxDepth: med(m => m.maxDepth),
        manualBlocks: med(m => m.manualBlocks),
        coinsEarned: med(m => m.coinsEarned),
        fullShare: med(m => (m.hits ? (m.fullHits ?? 0) / m.hits : 1)),
      };
    }
  }
  return out;
}

const f0 = v => (v === null || v === undefined || Number.isNaN(v) ? '—' : Math.round(v).toLocaleString('fr-FR'));
const sgn = v => (v === null ? '—' : `${v >= 0 ? '+' : ''}${Math.round(v * 1000) / 10} %`.replace('.', ','));

function report(opts) {
  const res = run(opts);
  const lines = [];
  for (const p of Object.values(res)) {
    lines.push(`#### ${p.label}`, '');
    lines.push('| Réglage | Profondeur (m) | Blocs au clic (#73) | Écart classement vs gratuit | Pièces gagnées | Coups à pleine puissance |');
    lines.push('|---|---|---|---|---|---|');
    const ref = p.rows['Gratuit actuel 5 000 / 10 s'];
    for (const [sid, r] of Object.entries(p.rows)) {
      const d = ref.manualBlocks ? (r.manualBlocks - ref.manualBlocks) / ref.manualBlocks : null;
      lines.push(`| ${sid} | ${f0(r.maxDepth)} | ${f0(r.manualBlocks)} | ${sgn(d)} | ${f0(r.coinsEarned)} | ${Math.round((r.fullShare ?? 1) * 100)} % |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

module.exports = { PROFILES, SETTINGS, run, report };

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--runs');
  console.log(report({ runs: i >= 0 ? Number(args[i + 1]) : 40 }));
  try { require('fs').rmSync(process.env.DB_FILE, { force: true }); } catch { /* base temporaire */ }
}
