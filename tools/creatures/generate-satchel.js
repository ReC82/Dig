#!/usr/bin/env node
/**
 * tools/creatures/generate-satchel.js — illustrations des sacoches des Diglings (#256), UNE image par appel, hors ligne.
 * Autorisation : ticket #256 du propriétaire (29/12/2026, « illustration originale pour chaque modèle ») et politique #154. Crédits prépayés seulement,
 * aucun nouvel essai automatique, au plus 2 essais par modèle. Clé lue par tools/icons/openai-images.js, jamais affichée.
 *
 * Usage : node tools/creatures/generate-satchel.js <modèle> [--dry-run]  → art/creatures/satchels/source/<modèle>-<horodatage>.webp
 *         node tools/creatures/generate-satchel.js --export              → public/assets/creatures/resources/v1/<modèle>-{256,128}.webp (sans appel)
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), ART = path.join(ROOT, 'art/creatures/satchels'), SRC = path.join(ART, 'source'), OUT = path.join(ROOT, 'public/assets/creatures/resources/v1');
const LOT = process.env.DIG_SATCHEL_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'satchels-256.jsonl'), MAX_TRIES = 2;

const STYLE = 'A single handmade carrying bag for a small creature, premium stylized 3D low-poly game item icon for a cozy mobile mining game, chunky simple shapes that stay readable at 48 pixels, crisp facets, ' +
  'soft warm golden light from the upper left, gentle ambient occlusion, slight three-quarter view, centred, filling about 80 percent of the frame. True transparent alpha background. ' +
  'No creature, no person, no hand, no text, no letters, no border, no floor, no cast shadow, not photorealistic. An original object. ';
const BAGS = {
  filet_insectes: STYLE + 'Clean cut-out with sharp edges: no glow, no halo, no haze, no backdrop behind the object. A light, small round pouch made of fine pale green mesh netting on a thin wooden hoop with a short woven reed strap; one shiny teal beetle is visible inside the mesh.',
  poche_graines: STYLE + 'A tiny plump drawstring pouch of cream wild silk cloth with a purple cord, open at the top, a few big round brown and golden seeds peeking out.',
  sacoche_cueilleur: STYLE + 'A small open basket-like shoulder bag woven of golden reeds with a moss green rim, filled with leafy green herbs and three red berries.',
  sac_trappeur: STYLE + 'A small sturdy dark brown leather bag with thick visible cream stitching, a rolled piece of tan hide strapped on top and one ivory fang-shaped toggle.',
  sacoche_peche: STYLE + 'A small oval wicker fishing creel basket with a hinged lid and a blue woven strap, the silver-blue tail of one fish sticking out of the lid.',
  sacoche_tisserand: STYLE + 'A small soft lilac fabric satchel with a woven diamond pattern on the flap, two thick spools of pale silvery silk thread sticking out of the top.',
  sacoche_carrier: STYLE + 'A small boxy grey-brown leather satchel reinforced with wooden corner pieces and a wide belt, three angular grey stone blocks visible in its open top.',
  grande_besace: STYLE + 'A BIG tall backpack-like carrier with a strong wooden frame and two russet leather straps, loaded with a large bundle of thick firewood logs that rise high above the bag.',
  grand_trappeur: STYLE + 'A BIG bulky dark brown leather backpack with two large side pockets, thick cream stitching, a large rolled fur hide strapped across the top with two belts.',
  grand_recolte: STYLE + 'A BIG tall woven reed backpack basket with green leather straps, overflowing with leafy herbs, red berries, golden reed stalks and one blue fish tail.',
  grand_carrier: STYLE + 'A BIG heavy square stone-hauling backpack of thick grey leather with riveted dark iron bands and iron corners, overloaded with large grey, sandy and reddish stone blocks.',
};
const latest = id => fs.readdirSync(SRC).filter(f => f.startsWith(`${id}-2`)).sort().pop();

/** Cadrage commun : silhouette recadrée, centrée avec la même marge, en 256 et 128 px. */
async function exportAll() {
  fs.mkdirSync(OUT, { recursive: true });
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  for (const id of Object.keys(BAGS)) {
    const f = latest(id); if (!f) { console.warn(`source absente : ${id}`); continue; }
    const cut = await sharp(path.join(SRC, f)).trim({ background: clear, threshold: 40 }).toBuffer();
    const full = await sharp(cut).resize(240, 240, { fit: 'contain', background: clear }).extend({ top: 8, bottom: 8, left: 8, right: 8, background: clear }).png().toBuffer();
    for (const px of [256, 128]) await sharp(full).resize(px, px).webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile(path.join(OUT, `${id}-${px}.webp`));
    console.log(`${id} ← ${f}`);
  }
}

async function main() {
  const id = process.argv[2];
  if (id === '--export') return exportAll();
  if (!BAGS[id]) throw new Error(`modèle inconnu : ${id} (${Object.keys(BAGS).join(', ')})`);
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `satchel:${id}`, tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), req = oa.buildRequest(cfg, { prompt: BAGS[id] });
  console.log(`[sacoche] ${id} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'satchels-256', target, model: req.params.model, endpoint: 'images/generations', params: { size: req.params.size, quality: req.params.quality, background: 'transparent' } };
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
  let p = { ticket: 256, authorization: 'ticket #256 du propriétaire (29/12/2026) + politique #154', calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: BAGS[id] }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[sacoche] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { BAGS };
