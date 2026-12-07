#!/usr/bin/env node
/**
 * resource-sim.js — étude du ticket #52 (relance du 07/12/2026) : inventaire persistant des
 * matériaux minés. Compare les règles de crédit AVANT toute activation (aucun effet sur le jeu,
 * aucun accès réseau ni base de données).
 *
 * Règles comparées (une « unité » = 1 matériau en stock, ex. 1 pierre) :
 *   - clic      : 1 coup manuel validé sur un bloc de matériau X = 1 X (exemple du propriétaire) ;
 *   - bloc      : 1 bloc détruit et compté MANUEL (règle any_hit #118/#122) = rendement de X (1 par défaut) ;
 *   - bloc_tous : comme « bloc », mais les blocs cassés par l'Auto-Dig seul rapportent aussi ;
 *   - degats    : 1 unité par tranche de DEGATS_UNIT points de dégâts manuels infligés au bloc.
 *
 * Moteur : le simulateur de #49 (tools/balance/economy-sim.js : vrai code du jeu, catalogue publié,
 * probabilités exactes de Blocks.blockOdds, PV tirés à part de la nature du bloc #32) et la pioche à
 * charges #71 telle qu'en production (5 000 charges, +1 toutes les 10 s, reprise à 10 % ; à vide,
 * 1 dégât par coup). Hasard à graine : mêmes options → mêmes chiffres.
 *
 * Deux mesures :
 *   1. hour()  : une heure de jeu à équipement figé, coup par coup (réserve pleine au départ) ;
 *   2. week()  : saison de 7 jours d'un nouveau joueur (profils #49, achats d'améliorations).
 *
 * Lancer : node tools/balance/resource-sim.js             (rapport Markdown)
 *          node tools/balance/resource-sim.js --runs 50   (plus rapide)
 *          node tools/balance/resource-sim.js --json
 */

'use strict';

const path = require('path');
const sim = require(path.join(__dirname, 'economy-sim.js'));

const { G } = sim;
const BREAK_ANIM_S = 0.35;
const CHEST_POPUP_S = 1.5;
const MAX_EFFECTIVE_CPS = 8;            // admin_config.max_effective_cps en production (07/12/2026)
const CHARGES = { capacity: 5000, regenS: 10, threshold: 0.1 };   // #71, décision finale du 05/12
const DEGATS_UNIT = 10;                 // règle « degats » : 1 unité par 10 points de dégâts

/**
 * Matériau stocké pour chaque bloc (proposition, table administrable). Absent = rien :
 * coffres (pas de bois « artificiel » sans décision), gemmes (déjà une monnaie), blocs festifs.
 */
const RESOURCE_OF = {
  terre_meuble: 'argile', argile: 'argile',
  pierre: 'pierre', gres: 'pierre', granite: 'pierre',
  obsidienne: 'obsidienne',
  charbon: 'charbon', minerai_fer: 'fer', minerai_or: 'or', quartz: 'quartz',
  minerai_argent: 'argent', minerai_platine: 'platine', fer_meteorique: 'fer_meteorique',
};
const RESOURCES = ['pierre', 'argile', 'charbon', 'fer', 'or', 'quartz', 'obsidienne', 'argent', 'platine', 'fer_meteorique'];

/** Rendement par matériau pour les règles « bloc » (1 par défaut, modifiable par l'admin). */
const DEFAULT_YIELD = Object.fromEntries(Object.keys(RESOURCE_OF).map(id => [id, 1]));

const RULES = ['clic', 'bloc', 'bloc_tous', 'degats'];
const RULE_LABELS = {
  clic: 'Par clic manuel (1 coup = 1 unité)',
  bloc: 'Par bloc manuel validé (1 bloc = 1 unité)',
  bloc_tous: 'Par bloc, Auto-Dig compris',
  degats: `Par dégâts (1 unité / ${DEGATS_UNIT} PV)`,
};

/** Équipements de référence (#49) + joueur lent sur mobile + autoclicker au plafond accepté. */
const HOUR_PROFILES = [
  { key: 'lent', label: 'Mobile lent — 30 m, pioche 3, 2 clics/s', depth: 30, pick: 3, luck: 1, bag: 2, auto: 1, cps: 2 },
  { key: 'debut', ...sim.FIXED[0] },
  { key: 'capture', ...sim.FIXED[1] },
  { key: 'milieu', ...sim.FIXED[2] },
  { key: 'avance', ...sim.FIXED[3] },
  { ...sim.FIXED[1], key: 'bot', label: 'Autoclicker au plafond accepté — 122 m (équipement capture), 8 clics/s', cps: MAX_EFFECTIVE_CPS },
  { key: 'onglet', ...sim.FIXED[4] },
];

function relic(e, id) {
  const lvl = e.relics?.[id] || 0;
  if (!lvl) return 0;
  return G.Relics.DEFS.find(d => d.id === id).bonus.values[lvl - 1];
}

function emptyCredits() {
  return Object.fromEntries(RULES.map(r => [r, Object.fromEntries(RESOURCES.map(x => [x, 0]))]));
}

/**
 * Une heure à équipement figé, coup par coup. Retourne blocs, coups, mètres et crédits par règle.
 * `yields` : rendement par id de bloc (règles « bloc »).
 */
function hour(e, { seconds = 3600, seed = 52, charges = CHARGES, yields = DEFAULT_YIELD } = {}) {
  const random = sim.rng(seed);
  const luckPct = relic(e, 'cracked_lens');
  const hpRed = Math.min(0.9, relic(e, 'obsidian_claw'));
  const damage = e.pick + relic(e, 'eye_of_miner');
  const auto = e.auto + relic(e, 'ancient_engine');
  const cps = e.idle ? 0 : e.cps;
  const ch = charges && cps > 0 ? { ...charges, charges: charges.capacity, at: 0, depleted: false } : null;
  const out = { blocks: 0, manualBlocks: 0, autoBlocks: 0, hits: 0, fullHits: 0, meters: 0, depletedAtS: null, credits: emptyCredits() };
  let depth = e.depth, t = 0;
  while (t < seconds) {
    const odds = sim.oddsAt(depth, e.luck, luckPct);
    const type = sample(odds.type, random());
    const hpType = sample(odds.hp, random());
    const hp = Math.ceil(hpType.hpBase * (1 + (depth - 1) * 0.12) * (1 - hpRed));
    let hits = 0, manualDmg = 0, dt;
    if (cps > 0) {
      const step = 1 / cps;
      let rem = hp, tt = 0;
      while (rem > 0) {
        let dmg = damage;
        if (ch) {
          const now = t + tt;
          if (now > ch.at) { ch.charges = Math.min(ch.capacity, ch.charges + (now - ch.at) / ch.regenS); ch.at = now; }
          if (ch.depleted && ch.charges >= Math.max(1, ch.threshold * ch.capacity)) ch.depleted = false;
          if (!ch.depleted && ch.charges >= 1) {
            ch.charges -= 1;
            if (ch.charges < 1) { ch.depleted = true; if (out.depletedAtS === null) out.depletedAtS = now; }
            out.fullHits++;
          } else dmg = 1;
        } else out.fullHits++;
        hits++;
        const done = Math.min(rem, dmg);
        manualDmg += done;
        rem -= dmg + auto * step;
        tt += step;
      }
      dt = Math.max(step, tt);
    } else {
      if (auto <= 0) break;
      dt = Math.ceil(hp / auto);
    }
    t += dt + BREAK_ANIM_S;
    if (t > seconds) break;
    if (type.isChest) t += e.idle ? random() * (e.idleCheckMin ?? 10) * 60 : CHEST_POPUP_S;
    depth++;
    out.blocks++; out.meters++;
    out.hits += hits;
    const manual = hits > 0;                 // règle any_hit (#118/#122) : un coup manuel suffit
    if (manual) out.manualBlocks++; else out.autoBlocks++;
    const res = RESOURCE_OF[G.Blocks.idOf(type)];
    if (!res) continue;
    const y = yields[G.Blocks.idOf(type)] ?? 0;
    out.credits.clic[res] += hits;
    if (manual) out.credits.bloc[res] += y;
    out.credits.bloc_tous[res] += y;
    out.credits.degats[res] += manualDmg / DEGATS_UNIT;
  }
  out.totals = Object.fromEntries(RULES.map(r => [r, Object.values(out.credits[r]).reduce((a, b) => a + b, 0)]));
  return out;
}

function sample(table, r) {
  const x = r * table.cum[table.cum.length - 1];
  for (let i = 0; i < table.cum.length; i++) if (x <= table.cum[i]) return table.types[i];
  return table.types[table.types.length - 1];
}

/** Moyenne de `runs` heures (graines différentes). */
function hourMean(e, runs = 20, opts = {}) {
  const acc = { blocks: 0, manualBlocks: 0, autoBlocks: 0, hits: 0, fullHits: 0, meters: 0, credits: emptyCredits(), totals: Object.fromEntries(RULES.map(r => [r, 0])) };
  const dep = [];
  for (let k = 0; k < runs; k++) {
    const h = hour(e, { ...opts, seed: (opts.seed ?? 52) * 1009 + k });
    for (const f of ['blocks', 'manualBlocks', 'autoBlocks', 'hits', 'fullHits', 'meters']) acc[f] += h[f] / runs;
    for (const r of RULES) {
      acc.totals[r] += h.totals[r] / runs;
      for (const x of RESOURCES) acc.credits[r][x] += h.credits[r][x] / runs;
    }
    if (h.depletedAtS !== null) dep.push(h.depletedAtS);
  }
  acc.depletedAtMin = dep.length === runs ? dep.reduce((a, b) => a + b, 0) / runs / 60 : null;
  return acc;
}

/** Profils de saison (#49) + joueur lent. */
const WEEK_PROFILES = {
  lent: { label: 'Occasionnel lent (20 min/j à 2 clics/s, 4 j/7)', activeMin: 20, cps: 2, idleMin: 0, idleCheckMin: 10, sessions: 1, days: [0, 2, 4, 5], ad: false, chests: 'none' },
  ...sim.PROFILES,
};

/**
 * Saison de 7 jours d'un nouveau joueur, pioche à charges de production. Le partage par matériau
 * vient des blocs effectivement tirés (nature indépendante des PV, #32 : les coups et dégâts d'un
 * matériau suivent sa part des blocs).
 */
function week(profile, { runs = 100, seed = 52, yields = DEFAULT_YIELD } = {}) {
  const rules = sim.currentRules();
  const rows = [];
  for (let r = 0; r < runs; r++) {
    const types = {};
    const options = { charges: { capacity: CHARGES.capacity, regenS: CHARGES.regenS, threshold: CHARGES.threshold },
      onBlock: type => { const id = G.Blocks.idOf(type); types[id] = (types[id] ?? 0) + 1; } };
    const [[m]] = sim.simulatePlayers({ profile, rules, runs: 1, seed: seed * 7919 + r, options });
    const total = Object.values(types).reduce((a, b) => a + b, 0) || 1;
    const share = res => Object.entries(types).filter(([id]) => RESOURCE_OF[id] === res).reduce((a, [, n]) => a + n, 0) / total;
    const yShare = res => Object.entries(types).filter(([id]) => RESOURCE_OF[id] === res).reduce((a, [id, n]) => a + n * (yields[id] ?? 0), 0) / total;
    const credits = {};
    for (const x of RESOURCES) {
      credits[x] = {
        clic: (m.hits ?? 0) * share(x),
        bloc: m.manualBlocks * yShare(x),
        bloc_tous: total * yShare(x),
      };
    }
    rows.push({ maxDepth: m.maxDepth, blocks: total, manualBlocks: m.manualBlocks, hits: m.hits ?? 0, playedH: m.playedH, credits });
  }
  const med = f => sim.describe(rows.map(f)).p50;
  return {
    runs, maxDepth: med(r => r.maxDepth), blocks: med(r => r.blocks), manualBlocks: med(r => r.manualBlocks),
    hits: med(r => r.hits), playedH: med(r => r.playedH),
    credits: Object.fromEntries(RESOURCES.map(x => [x, Object.fromEntries(['clic', 'bloc', 'bloc_tous'].map(k => [k, med(r => r.credits[x][k])]))])),
  };
}

// ── Rapport ──────────────────────────────────────────────────────────────────

const f0 = x => (x === null || x === undefined || !Number.isFinite(x) ? '—' : Math.round(x).toLocaleString('fr-FR'));
const f1 = x => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toLocaleString('fr-FR', { maximumFractionDigits: 1 }));

function report({ runs = 100 } = {}) {
  const lines = [];
  lines.push(`# Inventaire des matériaux (#52) — simulation des règles de crédit`, '');
  lines.push(`Pioche à charges de production (${CHARGES.capacity} charges, +1 / ${CHARGES.regenS} s, à vide 1 dégât), plafond anti-autoclic ${MAX_EFFECTIVE_CPS} clics/s, règle any_hit.`, '');
  lines.push('## 1. Une heure à équipement figé (réserve pleine au départ, moyenne de 20 heures)', '');
  lines.push('| Profil | Mètres | Blocs manuels | Coups manuels | Coups / bloc | Panne de charges après | Clic | Bloc manuel | Bloc + Auto-Dig | Dégâts |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  const hours = {};
  for (const e of HOUR_PROFILES) {
    const h = hourMean(e, 20);
    hours[e.key] = h;
    lines.push(`| ${e.label} | ${f0(h.meters)} | ${f0(h.manualBlocks)} | ${f0(h.hits)} | ${h.manualBlocks ? f1(h.hits / h.manualBlocks) : '—'} | ${h.depletedAtMin === null ? 'jamais' : `${f0(h.depletedAtMin)} min`} | ${f0(h.totals.clic)} | ${f0(h.totals.bloc)} | ${f0(h.totals.bloc_tous)} | ${f0(h.totals.degats)} |`);
  }
  lines.push('', 'Écart avec le joueur « Début — 30 m » (×) :', '');
  lines.push('| Profil | Clic | Bloc manuel | Bloc + Auto-Dig | Dégâts |', '|---|---|---|---|---|');
  const ref = hours.debut;
  for (const e of HOUR_PROFILES) {
    const h = hours[e.key];
    lines.push(`| ${e.label} | ${RULES.map(r => (ref.totals[r] ? `×${f1(h.totals[r] / ref.totals[r])}` : '—')).join(' | ')} |`);
  }
  lines.push('', '## 2. Saison de 7 jours d\'un nouveau joueur (médianes)', '');
  lines.push('| Profil | Heures jouées | Profondeur max | Blocs manuels | Coups manuels | Pierre (bloc) | Charbon (bloc) | Fer (bloc) | Or (bloc) | Pierre (clic) | Pierre (bloc + Auto-Dig) |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
  const weeks = {};
  for (const [key, p] of Object.entries(WEEK_PROFILES)) {
    const w = week(p, { runs });
    weeks[key] = w;
    const c = w.credits;
    lines.push(`| ${p.label} | ${f1(w.playedH)} | ${f0(w.maxDepth)} | ${f0(w.manualBlocks)} | ${f0(w.hits)} | ${f0(c.pierre.bloc)} | ${f0(c.charbon.bloc)} | ${f0(c.fer.bloc)} | ${f0(c.or.bloc)} | ${f0(c.pierre.clic)} | ${f0(c.pierre.bloc_tous)} |`);
  }
  return { markdown: lines.join('\n'), hours, weeks };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--runs');
  const runs = i >= 0 ? Math.max(1, parseInt(args[i + 1], 10) || 100) : 100;
  const r = report({ runs });
  if (args.includes('--json')) console.log(JSON.stringify({ hours: r.hours, weeks: r.weeks }, null, 2));
  else console.log(r.markdown);
}

module.exports = { RESOURCE_OF, RESOURCES, DEFAULT_YIELD, RULES, RULE_LABELS, HOUR_PROFILES, WEEK_PROFILES, CHARGES, MAX_EFFECTIVE_CPS, DEGATS_UNIT, hour, hourMean, week, report };
