#!/usr/bin/env node
/**
 * tools/creatures/generate-seal.js — illustrations des sceaux de maîtrise (#232), UNE image par appel, hors ligne.
 * Autorisation : ticket #232 du propriétaire (29/12/2026, « assets originaux définitifs via API #154 ») et politique #154. Crédits prépayés
 * seulement, aucun nouvel essai automatique, au plus 2 essais par sceau. Clé lue par tools/icons/openai-images.js, jamais affichée.
 *
 * Usage : node tools/creatures/generate-seal.js <sceau> [--dry-run]  → art/creatures/seals/source/<sceau>-<horodatage>.webp
 *         node tools/creatures/generate-seal.js --export             → public/assets/creatures/seals/v1/*.webp (sans appel)
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), ART = path.join(ROOT, 'art/creatures/seals'), SRC = path.join(ART, 'source'), OUT = path.join(ROOT, 'public/assets/creatures/seals/v1');
const LOT = process.env.DIG_SEAL_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'seals-232.jsonl'), MAX_TRIES = 2;

const STYLE = 'A single ancient mastery medallion for a cozy mobile mining game, stylized softly faceted low-poly illustration, one thick round disc seen from the front and slightly from above, ' +
  'with a wide bevelled rim, a small loop of braided leather cord at the top, and ONE bold raised emblem filling its centre, chunky simple shapes that stay readable at 48 pixels, crisp facets, ' +
  'soft warm light from the upper left, rich colours, centred, filling about 85 percent of the frame. True transparent alpha background. ' +
  'No creature, no person, no hand, no text, no letters, no numbers, no runes, no frame, no floor, no cast shadow. An original object, not resembling any existing franchise item. ';
const SEALS = {
  frappe_fissurante: STYLE + 'The disc is grey slate with a dull copper rim. Emblem: a sharp copper wedge driving down into the stone, with three glowing amber cracks spreading from its tip.',
  voile_mineral: STYLE + 'The disc is sandy limestone with a polished green malachite rim. Emblem: a curved half-shell of layered green malachite plates protecting a small cream stone claw.',
  ronce_vive: STYLE + 'The disc is dark brown wood-like stone with a mossy bronze rim. Emblem: a thick spiral of living green bramble with large ivory thorns pointing outwards.',
  second_souffle: STYLE + 'The disc is pale blue-white stone with a silver rim. Emblem: a plump glowing coral-pink heart-shaped ember, wrapped by one swirling breath of turquoise light.',
  elan_cristallin: STYLE + 'The disc is deep violet stone with a bright silver rim. Emblem: one huge faceted magenta and lavender crystal spear rushing diagonally up to the right, with small crystal shards trailing behind.',
  rempart_astral: STYLE + 'The disc is midnight blue stone sprinkled with tiny golden specks, with a radiant gold rim. Emblem: a tall golden crenellated rampart under a domed arc of glowing pale blue starlight.',
};
const latest = id => fs.readdirSync(SRC).filter(f => f.startsWith(`${id}-2`)).sort().pop();

/** Cadrage commun : silhouette recadrée, centrée dans 256 px avec la même marge. */
async function exportAll() {
  fs.mkdirSync(OUT, { recursive: true });
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  for (const id of Object.keys(SEALS)) {
    const f = latest(id); if (!f) { console.warn(`source absente : ${id}`); continue; }
    const cut = await sharp(path.join(SRC, f)).trim({ background: clear, threshold: 40 }).toBuffer();
    await sharp(cut).resize(240, 240, { fit: 'contain', background: clear }).extend({ top: 8, bottom: 8, left: 8, right: 8, background: clear }).webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile(path.join(OUT, `${id}.webp`));
    console.log(`${id}.webp ← ${f}`);
  }
}

async function main() {
  const id = process.argv[2];
  if (id === '--export') return exportAll();
  if (!SEALS[id]) throw new Error(`sceau inconnu : ${id} (${Object.keys(SEALS).join(', ')})`);
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `seal:${id}`, tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), req = oa.buildRequest(cfg, { prompt: SEALS[id] });
  console.log(`[sceau] ${id} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'seals-232', target, model: req.params.model, endpoint: 'images/generations', params: { size: req.params.size, quality: req.params.quality, background: 'transparent' } };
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
  let p = { ticket: 232, authorization: 'ticket #232 du propriétaire (29/12/2026) + politique #154', calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: SEALS[id] }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[sceau] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { SEALS };
