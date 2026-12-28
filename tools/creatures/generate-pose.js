#!/usr/bin/env node
/**
 * tools/creatures/generate-pose.js — génération HORS LIGNE d'UNE pose d'animation d'un Digling (#185), une image par commande.
 *
 * Autorisation : ticket #185 (« assets originaux via API #154 pour les nouvelles poses si nécessaires, une image par appel »).
 * L'illustration validée de la créature (art/creatures/<espèce>/creature-<sha>.webp) est envoyée comme image à MODIFIER :
 * l'API ne redessine jamais l'espèce, et build-anim.js ne reprend de sa sortie que la zone utile (yeux, pattes).
 * Au plus 2 essais par pose (contrôle humain entre deux), jamais d'essai automatique ; journal du lot + journal commun.
 *
 * Usage : node tools/creatures/generate-pose.js <espèce> <blink|walk-a|walk-b|ball|ball-plates> [--dry-run]
 *   Sortie : art/creatures/<espèce>/anim/source/<pose>-<horodatage>.webp + anim/generation.json
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');

const ROOT = path.resolve(__dirname, '..', '..');
const LOT_LEDGER = process.env.DIG_ANIM_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'anim-185.jsonl');
const MAX_TRIES = 2;

const KEEP = 'This is a strict edit of the provided image, for a sprite animation frame: the result must overlay the original '
  + 'exactly. Same creature, same position, same size, same framing, same camera angle, same head, same face shape, same body '
  + 'outline, same scales or fur, same tail, same colours, same lighting and same rendering style. True transparent alpha '
  + 'background, no floor, no shadow, no text, nothing added. ';
const POSES = {
  blink: KEEP + 'The ONLY change: both eyes are gently closed in a calm blink, with soft curved eyelids in the same colour as '
    + 'the face and a thin darker eyelash line where the lids meet. Everything else is unchanged.',
  'walk-a': KEEP + 'The ONLY change is the legs, in the first contact pose of a slow four-legged walk seen from the side: the '
    + 'near front leg reaches forward (towards the head side) and the near back leg pushes backward (towards the tail side); '
    + 'the far front leg is back and the far back leg is forward. Feet stay on the same ground line. Body, head and tail are unchanged.',
  'walk-b': KEEP + 'The ONLY change is the legs, in the opposite contact pose of a slow four-legged walk seen from the side: '
    + 'the near front leg is moved backward (under the belly) and the near back leg is moved forward (under the belly), so the '
    + 'two near legs come close together; the far front leg reaches forward and the far back leg pushes backward. Feet stay on '
    + 'the same ground line. Body, head and tail are unchanged.',
  // #198 : pose complète (remplace l'illustration le temps du geste), donc sans contrainte de superposition
  ball: 'The same creature as in the provided image, now curled up into a tight defensive ball like a hedgehog: head, snout, ears and legs '
    + 'tucked in and hidden, only a small hint of the beige face with one closed eye may peek out on the lower left side. The outside is a round shell of the '
    + 'same back spikes, same colours, same coloured spike tips, same glowing moss patches, same materials, same faceted low-poly painterly rendering, '
    + 'same lighting and same camera angle as the original. The ball rests on the ground on its lowest point, centred, slightly smaller than the '
    + 'standing creature. True transparent alpha background, no floor, no shadow, no text, nothing added.',
  // #184 : cloporte de basalte
  'ball-plates': 'The same creature as in the provided image, now rolled up into a tight defensive ball like a roly-poly: face, antennae and legs tucked in and hidden, only a small hint of the '
    + 'cream-tan face with one closed eye may peek out on the lower left side. The outside is a round shell of the same dark hexagonal plates with the same glowing amber seams, same colours, same materials, '
    + 'same rendering style, same lighting and same camera angle as the original. The ball rests on the ground on its lowest point, centred, slightly smaller than the standing creature. True transparent alpha '
    + 'background, no floor, no shadow, no text, nothing added.',
};

async function main() {
  const [id, pose] = process.argv.slice(2);
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(id || '') || !POSES[pose]) { console.error(`usage : generate-pose.js <espèce> <${Object.keys(POSES).join('|')}> [--dry-run]`); process.exit(2); }
  const spDir = path.join(ROOT, 'art', 'creatures', id);
  const srcName = JSON.parse(fs.readFileSync(path.join(spDir, 'provenance.json'), 'utf8')).assets.creature.file;
  const target = `creature:${id}/anim/${pose}`;
  const cfg = oa.loadConfig();
  const lot = oa.readLedger(LOT_LEDGER);
  const tries = lot.filter(e => e.target === target && e.ok).length;
  if (tries >= MAX_TRIES) { console.error(`[anim-185] ${target} : ${MAX_TRIES} essais déjà faits (politique #154)`); process.exit(2); }
  const budget = oa.checkBudget(cfg, 1, lot);
  const outDir = path.join(spDir, 'anim', 'source');
  fs.mkdirSync(outDir, { recursive: true });
  const ref = path.join(os.tmpdir(), `anim-ref-${process.pid}.png`);
  await sharp(path.join(spDir, srcName)).resize(1024, 1024, { kernel: 'lanczos3' }).png().toFile(ref);
  try {
    const req = oa.buildRequest(cfg, { prompt: POSES[pose], reference: ref });
    console.log(`[anim-185] ${target} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES}, lot ${budget.spent.toFixed(4)} / ${cfg.budgetUsd} USD`);
    if (process.argv.includes('--dry-run')) return;
    const started = Date.now();
    const base = { at: new Date().toISOString(), source: 'anim-185', target, model: req.params.model, endpoint: 'images/edits',
      params: { size: req.params.size, quality: req.params.quality, background: 'transparent', reference: srcName } };
    let out;
    try { out = await oa.callImages(cfg, req); }
    catch (err) {
      const e = { ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - started };
      oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
      console.error(`[anim-185] ÉCHEC : ${err.message}`); process.exitCode = 1; return;
    }
    const cost = oa.costFromUsage(cfg, out.usage);
    const e = { ...base, ok: true, usage: out.usage, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - started };
    oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
    const file = `${pose}-${base.at.replace(/[-:]/g, '').replace(/\..*/, '')}.webp`;
    await sharp(out.png).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(path.join(outDir, file));   // source versionnée légère (1024)
    const gen = path.join(spDir, 'anim', 'generation.json');
    let g = { ticket: 185, calls: [] };
    try { g = JSON.parse(fs.readFileSync(gen, 'utf8')); } catch (_) { /* premier appel */ }
    g.calls.push({ at: base.at, target, file, reference: srcName, prompt: POSES[pose], model: base.model, params: base.params, usage: out.usage, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: e.duration_ms });
    fs.writeFileSync(gen, JSON.stringify(g, null, 1) + '\n');
    console.log(`[anim-185] OK ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
  } finally { fs.rmSync(ref, { force: true }); }
}
main().catch(err => { console.error(err.message); process.exit(1); });
