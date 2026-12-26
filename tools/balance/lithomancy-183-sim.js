#!/usr/bin/env node
/**
 * lithomancy-183-sim.js — barème chiffré du Sanctuaire de lithomancie et de la chaîne « pierres d'affinité → Forge v3 » (#183).
 * Mêmes profils et probabilités exactes que forge-180-sim.js (catalogue publié, blocs manuels/h mesurés). Lecture seule, sans base.
 *   node tools/balance/lithomancy-183-sim.js [--runs 5]
 */
'use strict';
const F = require('./forge-180-sim');
const FR = require('../../server/forgeRecipes');
const village = require('../../server/village');

const a = F.analyse(), profs = a.profiles;
const fmt = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const fh = h => (!Number.isFinite(h) ? 'impossible' : h < 1 ? `${Math.round(h * 60)} min` : `${fmt(h)} h`);
const fd = s => (s < 86400 ? `${fmt(s / 3600)} h` : `${fmt(s / 86400)} j`);
const uph = (m, p) => F.unitsPerHour(m, p);
const hours = (mats, p = null) => Object.entries(mats).filter(([m]) => !m.startsWith('affinite_'))
  .reduce((s, [m, q]) => { const u = p ? uph(m, p) : Math.max(...profs.map(x => uph(m, x))); return s + (u > 0 ? q / u : Infinity); }, 0);
const txt = mats => Object.entries(mats).map(([m, q]) => `${q} ${m}`).join(' + ');
const say = s => console.log(s);

say('### Pierres d\'affinité : recette et coût d\'UNE pierre\n');
say('| Pierre | Rareté → niveau | Recette | Incantation | Minage (meilleur profil) | ' + profs.map(p => `${p.depth} m`).join(' | ') + ' |');
say('|---|---|---|---|---|' + '---|'.repeat(profs.length));
for (const t of a.tracks) {
  const s = FR.v3Stone(t.id, t.rarity);
  say(`| ${t.id} | ${t.rarity} → ${t.legacy ? 1 : t.tier} | ${txt(s.materials)} | ${fd(s.durationSec)} | ${fh(hours(s.materials))} | ${profs.map(p => { const h = hours(s.materials, p); return Number.isFinite(h) ? fh(h) : '—'; }).join(' | ')} |`);
}

say('\n### Chaîne complète par branche : pierres (1+2+3+4+5 = 15) + Forge v3\n');
say('| Branche | Matériaux des 15 pierres | Incantations | Minage niv. 1 (pierre + forge) | Minage cumul +5 | v2 cumul +5 | v1 cumul +5 | Attente forge + incantations v3 | Attente v1 = v2 |');
say('|---|---|---|---|---|---|---|---|---|');
for (const t of a.tracks) {
  const s = FR.v3Stone(t.id, t.rarity), m15 = Object.fromEntries(Object.entries(s.materials).map(([m, q]) => [m, q * 15]));
  say(`| ${t.id} | ${txt(m15)} | ${fd(s.durationSec * 15)} | ${fh(hours(s.materials) + hours(FR.v3Table(t.id)[0].recipe.materials))} | ${fh(t.hours.v3.all5)} | ${fh(t.hours.v2.all5)} | ${fh(t.hours.v1.all5)} | ${fd(t.waitSec.v3)} | ${fd(t.waitSec.v1)} |`);
}

say('\n### Branche Pierre, niveau par niveau (v3)\n');
say('| Niveau | Pierres | Matériaux des pierres | Forge | Pièces | Fragments | Incantation + forge |');
say('|---|---|---|---|---|---|---|');
for (const r of FR.v3Table('pierre')) {
  const s = FR.v3Stone('pierre', 'commun'), n = r.level;
  const side = Object.fromEntries(Object.entries(r.recipe.materials).filter(([m]) => !m.startsWith('affinite_')));
  say(`| +${n} | ${n} | ${txt(Object.fromEntries(Object.entries(s.materials).map(([m, q]) => [m, q * n])))} | ${txt(side)} | ${fmt(r.recipe.coins)} | ${r.recipe.fragments} | ${fd(s.durationSec * n)} + ${fd(r.durationSec)} |`);
}

say('\n### Bâtiment\n');
say('| Niveau | Ouvre | Recette | Durée | Minage | Forge équivalente (#180) |');
say('|---|---|---|---|---|---|');
const build = village.DEFAULT_CATALOG.find(c => c.id === 'sanctuaire').recipe;
for (const l of village.DEFAULT_LEVELS.sanctuaire) {
  const r = l.level === 1 ? build : l.recipe, f = FR.BUILDING_TIERS[l.level - 1];
  const opens = a.tracks.filter(t => (t.legacy ? 1 : t.tier) === l.level).map(t => t.id).join(', ');
  say(`| ${l.level} | ${opens} | ${fmt(r.coins)} 🪙${r.fragments ? `, ${r.fragments} 🔮` : ''}, ${txt(r.materials)} | ${l.durationSec ? fd(l.durationSec) : 'immédiat'} | ${fh(hours(r.materials))} | ${l.level === 1 ? '—' : `${fmt(f.recipe.coins)} 🪙, ${f.recipe.fragments} 🔮, ${fd(f.durationSec)}`} |`);
}
say('\nHeures = minage manuel nécessaire à CHAQUE matériau, additionnées (borne haute : plusieurs matériaux tombent pendant la même heure).');
