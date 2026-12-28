#!/usr/bin/env node
/**
 * tools/creatures/generate-resonance.js — cristaux des trois Résonances (#215), UNE image par commande, hors ligne. Autorisation : politique #154.
 * La même image sert au badge, au pied du Digling et à l'annonce : trois images en tout, aucune par espèce. Au plus 2 essais par niveau.
 *
 * Usage : node tools/creatures/generate-resonance.js <rare|epique|legendaire> [--dry-run]  → art/creatures/resonance/source/
 *         node tools/creatures/generate-resonance.js --export                              → public/assets/creatures/resonance/v1/*.webp (sans appel)
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), ART = path.join(ROOT, 'art/creatures/resonance'), SRC = path.join(ART, 'source'), OUT = path.join(ROOT, 'public/assets/creatures/resonance/v1');
const LOT = process.env.DIG_RESONANCE_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'resonance-215.jsonl'), MAX_TRIES = 2;

const STYLE = 'A single small mineral crystal cluster for a cozy mobile mining game, stylized softly faceted low-poly illustration, chunky simple silhouette that stays readable at 32 pixels, ' +
  'crisp facets, soft warm light from the upper left, rich colours, centred, growing upwards from a tiny base of dark rock, filling about 85 percent of the frame. True transparent alpha background. ' +
  'No creature, no person, no text, no letters, no numbers, no star shape, no frame, no button, no floor, no cast shadow, no glow haze around it. Subject: ';
const LEVELS = {
  rare: STYLE + 'one short thick turquoise crystal with a much smaller one leaning beside it, calm teal and aqua facets.',
  epique: STYLE + 'three thick magenta and raspberry pink crystals of different heights fanning outwards, bright rose edges.',
  legendaire: STYLE + 'a proud crown-like fan of five radiant crystals, ivory white cores with warm golden tips and thin prismatic rainbow edges, the tallest in the middle.',
};
const latest = id => fs.readdirSync(SRC).filter(f => f.startsWith(`${id}-2`)).sort().pop();

async function exportAll() {
  fs.mkdirSync(OUT, { recursive: true });
  const none = { r: 0, g: 0, b: 0, alpha: 0 };
  for (const id of Object.keys(LEVELS)) {
    const cut = await sharp(path.join(SRC, latest(id))).trim({ background: none, threshold: 40 }).toBuffer();
    await sharp(cut).resize(184, 184, { fit: 'contain', position: 'bottom', background: none }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: none })
      .webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile(path.join(OUT, `${id}.webp`));
    console.log(`${id}.webp ← ${latest(id)}`);
  }
}

async function main() {
  const id = process.argv[2];
  if (id === '--export') return exportAll();
  if (!Object.hasOwn(LEVELS, id ?? '')) throw new Error(`niveau inconnu : ${id} (${Object.keys(LEVELS).join(', ')})`);
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `resonance:${id}`, tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), req = oa.buildRequest(cfg, { prompt: LEVELS[id] });
  console.log(`[resonance] ${id} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'resonance-215', target, model: req.params.model, endpoint: 'images/generations', params: { size: req.params.size, quality: req.params.quality, background: 'transparent' } };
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
  let p = { ticket: 215, authorization: 'politique #154 (autorisation générale du 21/12/2026)', calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: LEVELS[id] }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[resonance] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { LEVELS };
