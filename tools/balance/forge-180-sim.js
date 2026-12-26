#!/usr/bin/env node
/**
 * forge-180-sim.js — audit chiffré des recettes de spécialisation de la Forge (#180) et des paliers du bâtiment.
 *
 * Aucun accès réseau ni base : catalogue de blocs publié (14 blocs d'origine + 8 minerais de l'étape B, mêmes poids
 * qu'en production), probabilités exactes `blockCatalog.odds`, rendement « 1 bloc manuel validé = 1 unité » (#52/#132),
 * blocs manuels par heure mesurés par le simulateur #52 (tools/balance/resource-sim.js : pioche à charges de production,
 * plafond anti-autoclic, profils #49). Barèmes : server/forgeRecipes.js (v1 actif, v2 proposé, v3 #183 hypothèse).
 *
 * Lancer : node tools/balance/forge-180-sim.js            (rapport Markdown)
 *          node tools/balance/forge-180-sim.js --runs 3   (plus rapide)
 *          node tools/balance/forge-180-sim.js --json
 */
'use strict';

const path = require('path');
const blockCatalog = require(path.join(__dirname, '..', '..', 'server', 'blockCatalog.js'));
const FR = require(path.join(__dirname, '..', '..', 'server', 'forgeRecipes.js'));
const village = require(path.join(__dirname, '..', '..', 'server', 'village.js'));

const args = process.argv.slice(2);
const RUNS = Number(args[args.indexOf('--runs') + 1]) || 5;
const JSON_OUT = args.includes('--json');

const TYPES = [...blockCatalog.originTypes(), ...blockCatalog.STEP_B_TYPES].filter(t => t.active !== false);
const TRACKS = FR.tracksFromCatalog(TYPES);

/** Profils de jeu (#49/#52) : profondeur, Chance et blocs manuels par heure (mesurés, moyenne de RUNS heures). */
function profiles() {
  const rs = require(path.join(__dirname, 'resource-sim.js'));
  return rs.HOUR_PROFILES.filter(p => ['debut', 'capture', 'milieu', 'avance'].includes(p.key)).map(p => {
    const h = rs.hourMean(p, RUNS);
    return { key: p.key, label: p.label, depth: p.depth, luck: p.luck || 0, blocksPerHour: h.manualBlocks };
  });
}

/** Unités par heure de jeu manuel d'un matériau à un profil (probabilité exacte × blocs manuels/h). */
function unitsPerHour(material, prof) {
  const o = blockCatalog.odds(TYPES, prof.depth, prof.luck).find(x => x.id === material);
  return o ? o.p * prof.blocksPerHour : 0;
}
/** Meilleur profil (le plus de matériau/h) pour un matériau : là où un joueur le récolte réellement. */
function bestProfile(material, profs) {
  let best = null;
  for (const p of profs) { const u = unitsPerHour(material, p); if (!best || u > best.u) best = { p, u }; }
  return best;
}
const sumMats = (rows, key) => rows.reduce((s, r) => s + (r.recipe.materials[key] || 0), 0);
const hoursFor = (qty, uph) => (qty <= 0 ? 0 : uph > 0 ? qty / uph : Infinity);
/** Heures de minage manuel pour réunir TOUS les matériaux d'une recette (chacun au meilleur profil ; somme, borne haute). */
function recipeHours(materials, profs) {
  let h = 0;
  for (const [m, q] of Object.entries(materials)) {
    if (m.startsWith('affinite_')) continue;
    const b = bestProfile(m, profs);
    h += hoursFor(q, b ? b.u : 0);
  }
  return h;
}
/** v3 : coût brut d'une pierre d'affinité ×n et durée d'incantation cumulée. */
function v3Raw(tk, level) {
  const st = FR.v3Stone(tk.material, tk.rarity);
  const raw = {};
  for (const [m, q] of Object.entries(st.materials)) raw[m] = q * level;
  return { raw, incantSec: st.durationSec * level };
}

function analyse() {
  const profs = profiles();
  const rows = TRACKS.map(tk => {
    const t = TYPES.find(x => x.id === tk.material) || {};
    const per = Object.fromEntries(profs.map(p => [p.key, unitsPerHour(tk.material, p)]));
    const best = bestProfile(tk.material, profs);
    const v1 = FR.v1Table(tk.material), v2 = FR.v2Table(tk.material, tk.rarity), v3 = FR.v3Table(tk.material);
    const v3raw5 = [1, 2, 3, 4, 5].reduce((acc, n) => { const r = v3Raw(tk, n); for (const [m, q] of Object.entries(r.raw)) acc[m] = (acc[m] || 0) + q; return acc; }, {});
    const v3incant5 = [1, 2, 3, 4, 5].reduce((s, n) => s + v3Raw(tk, n).incantSec, 0);
    return {
      id: tk.id, rarity: tk.rarity, tier: tk.tier, legacy: tk.legacy, minDepth: t.minDepth ?? 0, category: t.category, hpBase: t.hpBase,
      perHour: per, best: best ? { profile: best.p.key, depth: best.p.depth, u: best.u } : null,
      target: {
        v1: { l1: v1[0].recipe.materials[tk.material], cum5: sumMats(v1, tk.material) },
        v2: { l1: v2[0].recipe.materials[tk.material], cum5: sumMats(v2, tk.material), merged: FR.v2Merged(tk.material) },
        v3: { l1: v3Raw(tk, 1).raw[tk.material] || 0, cum5: v3raw5[tk.material] || 0, stones5: 15 },
      },
      hours: {
        v1: { l1: hoursFor(v1[0].recipe.materials[tk.material], best?.u), cum5: hoursFor(sumMats(v1, tk.material), best?.u),
          all1: recipeHours(v1[0].recipe.materials, profs), all5: v1.reduce((s, r) => s + recipeHours(r.recipe.materials, profs), 0) },
        v2: { l1: hoursFor(v2[0].recipe.materials[tk.material], best?.u), cum5: hoursFor(sumMats(v2, tk.material), best?.u),
          all1: recipeHours(v2[0].recipe.materials, profs), all5: v2.reduce((s, r) => s + recipeHours(r.recipe.materials, profs), 0) },
        v3: { l1: hoursFor(v3Raw(tk, 1).raw[tk.material] || 0, best?.u), cum5: hoursFor(v3raw5[tk.material] || 0, best?.u),
          all5: v3.reduce((s, r) => s + recipeHours(r.recipe.materials, profs), 0) + recipeHours(v3raw5, profs) },
      },
      waitSec: { v1: v1.reduce((s, r) => s + r.durationSec, 0), v2: v2.reduce((s, r) => s + r.durationSec, 0), v3: v3.reduce((s, r) => s + r.durationSec, 0) + v3incant5 },
      coins5: { v1: v1.reduce((s, r) => s + r.recipe.coins, 0), v2: v2.reduce((s, r) => s + r.recipe.coins, 0), v3: v3.reduce((s, r) => s + r.recipe.coins, 0) },
      frags5: { v1: v1.reduce((s, r) => s + r.recipe.fragments, 0), v2: v2.reduce((s, r) => s + r.recipe.fragments, 0), v3: v3.reduce((s, r) => s + r.recipe.fragments, 0) },
    };
  });
  const building = FR.BUILDING_TIERS.map(r => ({ level: r.level, tier: r.effects.tier, recipe: r.recipe, durationSec: r.durationSec,
    hours: recipeHours(r.recipe.materials, profs), opens: TRACKS.filter(t => !t.legacy && t.tier === r.effects.tier).map(t => t.id) }));
  // Usages concurrents : recettes du village (catalogue initial, maison niv. 2) qui consomment chaque matériau
  const uses = {};
  const note = (m, where, q) => { (uses[m] = uses[m] || []).push(`${where} ${q}`); };
  for (const c of village.DEFAULT_CATALOG) for (const [m, q] of Object.entries(c.recipe.materials || {})) note(m, c.id, q);
  for (const r of village.DEFAULT_LEVELS.maison) for (const [m, q] of Object.entries(r.recipe.materials || {})) note(m, `maison niv. ${r.level}`, q);
  for (const [m, q] of Object.entries(village.DEFAULT_SETTINGS.landRecipe.materials)) note(m, 'terrain', q);
  for (const [m, q] of Object.entries(village.DEFAULT_SETTINGS.parcelRecipe.materials)) note(m, 'extension (×1,5/rang)', q);
  // Effet : gain relatif d'un +L additif selon les dégâts de base par coup
  const effect = [3, 8, 15, 30].map(d => ({ base: d, gains: [1, 2, 3, 4, 5].map(l => (d + l) / d - 1) }));
  return { runs: RUNS, profiles: profs, tracks: rows, building, uses, effect };
}

const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 }) : '∞');
const fh = h => (!Number.isFinite(h) ? '∞' : h < 1 ? `${fmt(h * 60)} min` : `${fmt(h, 1)} h`);
const fd = s => (s >= 86400 ? `${fmt(s / 86400, 1)} j` : `${fmt(s / 3600, 1)} h`);

function report(a) {
  const L = [];
  const say = s => L.push(s);
  say('# Forge #180 — audit chiffré des recettes de spécialisation et des paliers du bâtiment');
  say('');
  say(`Catalogue publié (${TYPES.length} blocs actifs), probabilités exactes, 1 bloc manuel validé = 1 unité, blocs manuels/h mesurés (${a.runs} h simulées par profil, pioche à charges de production).`);
  say('');
  say('## 1. Profils de jeu');
  say('');
  say('| Profil | Profondeur | Blocs manuels / h |');
  say('|---|---|---|');
  for (const p of a.profiles) say(`| ${p.label} | ${p.depth} m | ${fmt(p.blocksPerHour)} |`);
  say('');
  say('## 2. Branches, rareté et fréquence réelle d\'obtention (unités / heure de minage manuel)');
  say('');
  say(`| Branche | Rareté → palier | Dès | ${a.profiles.map(p => `${p.depth} m`).join(' | ')} | Meilleur profil |`);
  say(`|---|---|---|${a.profiles.map(() => '---').join('|')}|---|`);
  for (const t of a.tracks) {
    say(`| ${t.id}${t.legacy ? ' (historique)' : ''} | ${t.rarity} → ${t.legacy ? '1 (historique)' : t.tier} | ${t.minDepth} m | ${a.profiles.map(p => fmt(t.perHour[p.key], 1)).join(' | ')} | ${t.best ? `${t.best.depth} m (${fmt(t.best.u, 1)}/h)` : '—'} |`);
  }
  say('');
  say('## 3. Matériau CIBLE par branche — niveau 1 et cumul +5 (heures de minage manuel au meilleur profil)');
  say('');
  say('v1 = barème actif (#136, appliqué aujourd\'hui aux seules branches Pierre/Charbon) ; v2 = proposition directe (#180) ; v3 = pierres d\'affinité (#183, hypothèse : brut cible contenu dans les 15 pierres).');
  say('');
  say('| Branche | v1 niv. 1 | v1 cumul +5 | v2 niv. 1 | v2 cumul +5 | v3 brut niv. 1 | v3 brut cumul +5 | Fusion v2 |');
  say('|---|---|---|---|---|---|---|---|');
  for (const t of a.tracks) {
    const x = t.target, h = t.hours;
    say(`| ${t.id} | ${fmt(x.v1.l1)} (${fh(h.v1.l1)}) | ${fmt(x.v1.cum5)} (${fh(h.v1.cum5)}) | ${fmt(x.v2.l1)} (${fh(h.v2.l1)}) | ${fmt(x.v2.cum5)} (${fh(h.v2.cum5)}) | ${fmt(x.v3.l1)} (${fh(h.v3.l1)}) | ${fmt(x.v3.cum5)} (${fh(h.v3.cum5)}) | ${x.v2.merged.length ? `cible = ${x.v2.merged.join(', ')}` : '—'} |`);
  }
  say('');
  say('## 4. Recette complète cumulée +5 (tous matériaux, pièces, fragments, attente)');
  say('');
  say('Heures = somme des heures de minage manuel nécessaires pour CHAQUE matériau de la recette, au meilleur profil de ce matériau (borne haute : en pratique plusieurs matériaux tombent pendant la même heure). Attente = travaux de forge (+ incantations en v3, une à la fois).');
  say('');
  say('| Branche | v1 matériaux | v2 matériaux | v3 matériaux | Pièces v1 = v2 | Pièces v3 | Fragments v1/v2/v3 | Attente v1 = v2 | Attente v3 |');
  say('|---|---|---|---|---|---|---|---|---|');
  for (const t of a.tracks) {
    say(`| ${t.id} | ${fh(t.hours.v1.all5)} | ${fh(t.hours.v2.all5)} | ${fh(t.hours.v3.all5)} | ${fmt(t.coins5.v1)} | ${fmt(t.coins5.v3)} | ${t.frags5.v1}/${t.frags5.v2}/${t.frags5.v3} | ${fd(t.waitSec.v1)} | ${fd(t.waitSec.v3)} |`);
  }
  say('');
  say('## 5. Détail par niveau — branche Pierre');
  say('');
  const recTxt = r => [r.coins ? `${fmt(r.coins)} 🪙` : null, r.fragments ? `${r.fragments} 🔮` : null, ...Object.entries(r.materials).map(([k, q]) => `${q} ${k}`)].filter(Boolean).join(', ');
  say('| Niveau | Effet | v1 (actif) | v2 (proposé) | v3 (#183) | Durée v1 = v2 | Durée v3 (+ incantations) |');
  say('|---|---|---|---|---|---|---|');
  const pv1 = FR.v1Table('pierre'), pv2 = FR.v2Table('pierre', 'commun'), pv3 = FR.v3Table('pierre');
  const st = FR.v3Stone('pierre', 'commun');
  for (let i = 0; i < 5; i++) {
    say(`| ${i + 1} | +${i + 1} | ${recTxt(pv1[i].recipe)} | ${recTxt(pv2[i].recipe)} | ${recTxt(pv3[i].recipe)} | ${fd(pv1[i].durationSec)} | ${fd(pv3[i].durationSec)} + ${fd(st.durationSec * (i + 1))} |`);
  }
  say('');
  say(`Pierre d'affinité rocheuse (hypothèse #183) : ${Object.entries(st.materials).map(([k, q]) => `${q} ${k}`).join(' + ')}, ${fd(st.durationSec)} ; 15 pierres pour +5.`);
  say('');
  say('## 6. Paliers du bâtiment Forge (proposition)');
  say('');
  say('| Niveau | Ouvre | Recette | Durée | Minage des matériaux |');
  say('|---|---|---|---|---|');
  for (const b of a.building) {
    say(`| ${b.level} | ${FR.RARITIES[b.tier - 1]}${b.level === 1 ? ' + Pierre/Charbon (historiques)' : ''} : ${b.opens.join(', ') || '—'} | ${b.level === 1 ? 'construction (catalogue)' : recTxt(b.recipe)} | ${b.level === 1 ? '—' : fd(b.durationSec)} | ${b.level === 1 ? '—' : fh(b.hours)} |`);
  }
  say('');
  say('## 7. Usages concurrents des matériaux (village)');
  say('');
  say('| Matériau | Recettes du village |');
  say('|---|---|');
  for (const [m, list] of Object.entries(a.uses).sort()) say(`| ${m} | ${list.join(' · ')} |`);
  say('');
  say('Autres usages : monuments communautaires (#132, contributions volontaires), revente (#134, plafond 50 000 🪙/jour), incubateur (charbon, #157/#168).');
  say('');
  say('## 8. Effet d\'un bonus additif +L sur le matériau de la branche');
  say('');
  say('| Dégâts de base par coup | +1 | +2 | +3 | +4 | +5 |');
  say('|---|---|---|---|---|---|');
  for (const e of a.effect) say(`| ${e.base} | ${e.gains.map(g => `+${fmt(g * 100)} %`).join(' | ')} |`);
  say('');
  say('Le bonus est manuel seulement, jamais sur l\'Auto-Dig ni sur un coup émoussé (règle #136 inchangée) : il aide surtout les petites pioches.');
  return L.join('\n');
}

if (require.main === module) {
  const a = analyse();
  process.stdout.write(JSON_OUT ? `${JSON.stringify(a, null, 2)}\n` : `${report(a)}\n`);
}

module.exports = { analyse, report, TRACKS, profiles, unitsPerHour };
