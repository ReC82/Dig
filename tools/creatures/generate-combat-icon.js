#!/usr/bin/env node
/**
 * tools/creatures/generate-combat-icon.js — pictogrammes illustrés des trois actions de combat (#198), UNE image par commande, hors ligne.
 * Autorisation : commentaire du propriétaire du 27/12/2026 sur #198 (« 1–3 pictos via #154 ») et politique #154. Crédits prépayés
 * seulement, aucun nouvel essai automatique, au plus 2 essais par action. Clé lue par tools/icons/openai-images.js, jamais affichée.
 *
 * Usage : node tools/creatures/generate-combat-icon.js <attack|guard|skill> [--dry-run]  → art/creatures/combat/source/<action>-<horodatage>.webp
 *         node tools/creatures/generate-combat-icon.js --export                          → public/assets/creatures/combat/v1/*.webp (sans appel)
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), ART = path.join(ROOT, 'art/creatures/combat'), SRC = path.join(ART, 'source'), OUT = path.join(ROOT, 'public/assets/creatures/combat/v1');
const LOT = process.env.DIG_COMBAT_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'combat-198.jsonl'), MAX_TRIES = 2;

const STYLE = 'A single game action emblem for a cozy mobile mining game, stylized softly faceted low-poly illustration, chunky simple silhouette that stays readable at 48 pixels, ' +
  'crisp facets, soft warm light from the upper left, rich colours, centred, filling about 85 percent of the frame. True transparent alpha background. ' +
  'No creature, no person, no hand, no text, no letters, no numbers, no frame, no button, no floor, no cast shadow. Subject: ';
const ICONS = {
  attack: STYLE + 'three thick curved claws carved from glowing amber crystal, side by side, sweeping diagonally down to the left, with a few small amber and cream rock chips flying off their tips.',
  guard: STYLE + 'a sturdy rounded shield carved from cream limestone, with a large faceted sapphire blue crystal set in its centre and a thick bevelled blue crystal rim.',
  skill: STYLE + 'a luminous faceted opal orb with pearly white, pink, mint, lavender and pale gold reflections, wrapped by one swirling ribbon of opalescent light, with three tiny opal shards around it.',
};
const latest = id => fs.readdirSync(SRC).filter(f => f.startsWith(`${id}-2`)).sort().pop();

/** Sol sous l'arène : facettes tirées au sort une fois (graine fixe), du sable du décor vers la nuit de la grotte. */
function ground() {
  let seed = 198; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const C = 5, R = 9, W = 400, H = 900, stops = [[0, [140, 118, 92]], [0.44, [122, 103, 82]], [0.66, [70, 63, 63]], [1, [24, 28, 42]]];
  const pt = Array.from({ length: R + 1 }, (_, y) => Array.from({ length: C + 1 }, (_, x) => [x === 0 || x === C ? x * W / C : (x + rnd() * 0.7 - 0.35) * W / C, y === 0 || y === R ? y * H / R : (y + rnd() * 0.7 - 0.35) * H / R].map(Math.round)));
  const shade = k => { const i = stops.findIndex(s => s[0] >= k), b = stops[Math.max(1, i)], a = stops[Math.max(1, i) - 1], t = (k - a[0]) / (b[0] - a[0]), l = 0.9 + rnd() * 0.2; return `#${a[1].map((v, n) => Math.min(255, Math.round((v + (b[1][n] - v) * t) * l)).toString(16).padStart(2, '0')).join('')}`; };
  let out = '';
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) for (const t of rnd() < 0.5 ? [[[x, y], [x + 1, y], [x, y + 1]], [[x + 1, y], [x + 1, y + 1], [x, y + 1]]] : [[[x, y], [x + 1, y], [x + 1, y + 1]], [[x, y], [x + 1, y + 1], [x, y + 1]]]) {
    const c = shade((t[0][1] + t[1][1] + t[2][1]) / 3 / R); out += `<path d="M${t.map(([a, b]) => pt[b][a].join(' ')).join('L')}z" fill="${c}" stroke="${c}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${out}</svg>\n`;
}

/** Cadrage commun : silhouette recadrée, centrée dans 192 px avec la même marge. */
async function exportAll() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'sol.svg'), ground());
  for (const id of Object.keys(ICONS)) {
    const f = latest(id); if (!f) { console.warn(`source absente : ${id}`); continue; }
    const cut = await sharp(path.join(SRC, f)).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 40 }).toBuffer();
    await sharp(cut).resize(180, 180, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).extend({ top: 6, bottom: 6, left: 6, right: 6, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile(path.join(OUT, `${id}.webp`));
    console.log(`${id}.webp ← ${f}`);
  }
}

async function main() {
  const id = process.argv[2];
  if (id === '--export') return exportAll();
  if (!ICONS[id]) throw new Error(`action inconnue : ${id} (${Object.keys(ICONS).join(', ')})`);
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `combat:${id}`, tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), req = oa.buildRequest(cfg, { prompt: ICONS[id] });
  console.log(`[combat] ${id} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'combat-198', target, model: req.params.model, endpoint: 'images/generations', params: { size: req.params.size, quality: req.params.quality, background: 'transparent' } };
  const log = e => { oa.appendLedger(e, LOT); oa.appendLedger(e); };
  let out;
  try { out = await oa.callImages(cfg, req); }
  catch (err) { log({ ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - t0 }); throw err; }
  const cost = oa.costFromUsage(cfg, out.usage), file = `${id}-${base.at.replace(/[-:]/g, '').replace(/\..*/, '')}.webp`;
  fs.mkdirSync(SRC, { recursive: true });
  await sharp(out.png).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(path.join(SRC, file));
  const e = { ...base, ok: true, file, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - t0, usage: out.usage };
  log(e);
  const prov = path.join(ART, 'provenance.json');
  let p = { ticket: 198, authorization: 'commentaire du propriétaire du 27/12/2026 (#198) + politique #154', calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: ICONS[id] }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[combat] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { ICONS };
