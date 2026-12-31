#!/usr/bin/env node
/** Étude #265 : décors de l'écran de minage (concept, non servis). Une image par appel, 2 essais max (#154).
 *  node art/concepts/265/generate.js <camp|grotte> [--dry-run] */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const oa = require('../../../tools/icons/openai-images');
const LOT = path.join(os.homedir(), '.local/state/dig-icons/concept-265.jsonl'), PROV = path.join(__dirname, 'provenance.json');
const COMMON = 'Vertical background for a mobile mining adventure game, hand-painted stylised fantasy, chunky faceted rock shapes, soft edges, no outlines on the far background. ' +
  'The whole central column (middle 60 percent of the width, from 15 to 85 percent of the height) must stay calm, smooth, low contrast and empty: game panels are drawn on top of it. ' +
  'All detail sits on the far left and right edges and in the top tenth. No characters, no creatures, no text, no letters, no logo, no user interface, no frame, no ore block in the middle. Adventurous and welcoming, not childish, not horror. ';
const PROMPTS = {
  camp: COMMON + 'Scene: a cosy miners gallery underground. Thick old timber supports on both sides and one beam across the top, a brass oil lantern hanging from the beam at the upper left and another at the right edge, warm amber light pooling on brown sandstone walls in the centre, a few small turquoise crystals low on the edges, a coil of rope. Deep warm browns, amber and gold with small turquoise accents; medium-dark overall, never black.',
  grotte: COMMON + 'Scene: a large open cavern lit by daylight falling from an opening at the top. Pale sandstone and soft teal rock walls, hanging ferns and moss at the top edges, clusters of turquoise and pale gold crystals at the lower edges, a hint of still turquoise water at the bottom, gentle light haze in the centre. Clearly bright and airy: light sand, soft teal, muted green, gold; mid to light values overall, not white.',
};
(async () => {
  const kind = process.argv[2]; if (!PROMPTS[kind]) throw new Error('camp ou grotte');
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `concept-265:${kind}`;
  if (lot.filter(e => e.target === target).length >= 2) throw new Error('2 essais déjà faits');
  oa.checkBudget(cfg, 1, lot);
  const req = oa.buildRequest(cfg, { prompt: PROMPTS[kind], size: '1024x1536' });
  req.params.background = 'opaque'; req.body = JSON.stringify(req.params);
  console.log(kind, req.params.model, req.params.quality); if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'concept-265', target, model: req.params.model, endpoint: 'images/generations', params: { size: req.params.size, quality: req.params.quality } };
  const log = e => { oa.appendLedger(e, LOT); oa.appendLedger(e); };
  let out; try { out = await oa.callImages(cfg, req); } catch (err) { log({ ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - t0 }); throw err; }
  const cost = oa.costFromUsage(cfg, out.usage), n = lot.filter(e => e.target === target).length + 1, file = `${kind}-${n}.webp`;
  await require('sharp')(out.png).webp({ quality: 88 }).toFile(path.join(__dirname, file));
  const e = { ...base, ok: true, file, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - t0, usage: out.usage }; log(e);
  let p = { ticket: 265, authorization: 'ticket #265 + politique #154', calls: [] }; try { p = JSON.parse(fs.readFileSync(PROV, 'utf8')); } catch (_) {}
  p.calls.push({ ...e, prompt: PROMPTS[kind] }); fs.writeFileSync(PROV, JSON.stringify(p, null, 1) + '\n');
  console.log(`OK ${file} ${cost.cost_usd} USD ${e.duration_ms} ms`);
})().catch(e => { console.error(e.message); process.exit(1); });
