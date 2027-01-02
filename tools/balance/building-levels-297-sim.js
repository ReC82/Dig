/**
 * building-levels-297-sim.js — Coûts, cadences et limites du Camp, de la Fonderie et de la Scierie par niveau (#297). Lecture du barème livré, aucune base.
 *   node tools/balance/building-levels-297-sim.js
 */
'use strict';
const V = require('../../server/village'), { DEFAULTS } = require('../../server/smelting'), Q = require('../../server/smeltQueue');
const L = V.DEFAULT_LEVELS, MIN = 60_000, fmt = n => n.toLocaleString('fr-FR').replace(/\s/g, ' '), dur = s => (s < 3600 ? `${s / 60} min` : `${s / 3600} h`), mats = m => Object.entries(m).map(([k, q]) => `${q} ${k}`).join(', ') || '—';
/** Lingots sortis en `h` heures, lots de 10 relancés et stock vidé toutes les `every` minutes. */
function ingots(e, h, every) {
  const unit = Math.max(12, 15 - e.savedMin) * MIN, steps = [{ at: -Infinity, cap: e.stock, unitMs: unit }]; let lines = [], out = 0, got = 0;
  for (let t = 0; t <= h * 60; t += every) {
    const r = Q.advanceAll(lines, out, t * MIN, () => steps); lines = r.lines.filter(x => x.doneAt == null).map(x => x.job); got += r.out; out = 0;
    while (lines.length < e.slots) lines.push({ qty: 10, made: 0, unitStart: null, unitMs: unit, pausedAt: t * MIN, legacy: false });
    lines = Q.advanceAll(lines, 0, t * MIN, () => steps).lines.map(x => x.job);   // stock vidé : les lignes repartent maintenant, comme après une récupération
  }
  return got;
}
for (const [t, name] of [['camp_entrainement', 'Camp'], ['fonderie', 'Fonderie'], ['scierie', 'Scierie']]) {
  console.log(`\n${name}\n| Niveau | Places | Pièces | Matériaux | Travaux | Par jour : 3 visites / toutes les 30 min | Cumul pièces |\n|--:|--:|--:|---|---|---|--:|`); let sum = 0;
  for (const r of L[t]) {
    sum += r.recipe.coins; const s = r.effects.slots;
    const day = t === 'fonderie' ? `${ingots(r.effects, 24, 480)} / ${ingots(r.effects, 24, 30)} lingots (stock ${r.effects.stock})` : t === 'scierie' ? `${3 * 5 * s} / ${24 * 5 * s} planches (${24 * 10 * s} bois au plus)` : `${3 * s} séances longues au plus`;
    console.log(`| ${r.level} | ${s} | ${fmt(r.recipe.coins)} | ${mats(r.recipe.materials)} | ${r.durationSec ? dur(r.durationSec) : '—'} | ${day} | ${fmt(sum)} |`);
  }
}
console.log(`\nRecettes inchangées — fer : ${DEFAULTS.recipes.lingot_fer.minutes} min et ${mats(DEFAULTS.recipes.lingot_fer.materials)} par lingot ; planche : 10 min et 2 bois.`);
