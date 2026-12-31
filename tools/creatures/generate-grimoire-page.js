#!/usr/bin/env node
/**
 * tools/creatures/generate-grimoire-page.js — page du Grimoire des voiles (#292) : UNE image payée, puis ses cinq morceaux DÉCOUPÉS sans appel.
 * Autorisation : ticket #292 du propriétaire (31/12/2026) et politique #154. Crédits prépayés seulement, au plus 2 essais, aucun nouvel essai automatique.
 *
 * Usage : node tools/creatures/generate-grimoire-page.js voiles [--dry-run]  → art/grimoire/voiles/source-<horodatage>.webp
 *         node tools/creatures/generate-grimoire-page.js voiles --export     → public/assets/grimoire/voiles/v1/{page,p1…p5,t1…t5}.webp (sans appel)
 * p1…p5 gardent le cadre entier de la page (superposés, ils la recomposent) ; t1…t5 sont les mêmes morceaux recadrés pour leur fenêtre.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..');
const LOT = path.join(os.homedir(), '.local', 'state', 'dig-icons', 'grimoire-292.jsonl'), MAX_TRIES = 2;
const PAGES = { voiles: {
  prompt: 'A single loose page torn long ago from an old magical grimoire, for a cozy mobile mining game, stylized softly faceted low-poly illustration, seen perfectly flat from the front, portrait format, filling about 94 percent of the frame. ' +
    'Thick warm cream parchment with slightly irregular worn edges, faint stains and a thin ornamental border of dark violet ink vines. In the middle, a large hand-painted illumination: flowing translucent lilac and pale teal veils swirling in a wide ring around an open glowing empty circle of soft light. ' +
    'Small painted crescent moons and little stars in the four corners, a painted ink feather at the bottom, a painted candle at the top. Rich readable shapes, soft warm light, gentle mysterious mood, not scary. ' +
    'True transparent alpha background around the page. No text, no letters, no writing, no numbers, no runes, no creature, no person, no hand, no egg, no floor, no cast shadow, page not torn into pieces. An original object, not resembling any existing franchise item.',
  size: '1024x1536', w: 480, h: 720,
  // Centres des cinq morceaux (part de la largeur / hauteur) : bords déchirés communs, aucun trou ni recouvrement
  seeds: [[0.22, 0.17], [0.80, 0.24], [0.50, 0.52], [0.20, 0.82], [0.79, 0.80]] } };
const dirs = id => ({ art: path.join(ROOT, 'art/grimoire', id), out: path.join(ROOT, 'public/assets/grimoire', id, 'v1') });

/** Bruit déterministe et lisse : même découpe à chaque export. */
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5; };
function noise(x, y, s) {
  const gx = Math.floor(x / s), gy = Math.floor(y / s), fx = x / s - gx, fy = y / s - gy, m = (a, b, t) => a + (b - a) * t;
  return m(m(hash(gx, gy), hash(gx + 1, gy), fx), m(hash(gx, gy + 1), hash(gx + 1, gy + 1), fx), fy);
}
async function exportPage(id) {
  const P = PAGES[id], d = dirs(id), src = fs.readdirSync(d.art).filter(f => f.startsWith('source-')).sort().pop();
  if (!src) throw new Error('source absente');
  fs.mkdirSync(d.out, { recursive: true });
  const clear = { r: 0, g: 0, b: 0, alpha: 0 }, webp = { quality: 84, alphaQuality: 92, effort: 6 };
  const cut = await sharp(path.join(d.art, src)).trim({ background: clear, threshold: 40 }).toBuffer();
  const { data } = await sharp(cut).resize(P.w, P.h, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  await sharp(data, { raw: { width: P.w, height: P.h, channels: 4 } }).webp(webp).toFile(path.join(d.out, 'page.webp'));
  const bufs = P.seeds.map(() => Buffer.alloc(data.length));
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
    const nx = x + noise(x, y, 46) * 60 + noise(x, y, 9) * 14, ny = y + noise(x + 999, y, 46) * 60 + noise(x, y + 999, 9) * 14;
    const o = P.seeds.map(([sx, sy], i) => [Math.hypot(nx - sx * P.w, ny - sy * P.h), i]).sort((a, b) => a[0] - b[0]), i = (y * P.w + x) * 4, edge = o[1][0] - o[0][0], b = bufs[o[0][1]];
    const k = edge < 7 ? 0.6 : 0;   // fibre claire du papier déchiré
    for (let c = 0; c < 3; c++) b[i + c] = Math.round(data[i + c] * (1 - k) + [250, 240, 218][c] * k);
    b[i + 3] = data[i + 3];
  }
  for (const [i, b] of bufs.entries()) {
    const img = () => sharp(b, { raw: { width: P.w, height: P.h, channels: 4 } });
    await img().webp(webp).toFile(path.join(d.out, `p${i + 1}.webp`));
    const t = await img().png().toBuffer();
    await sharp(await sharp(t).trim({ background: clear, threshold: 10 }).toBuffer()).resize(300, 300, { fit: 'inside' }).webp(webp).toFile(path.join(d.out, `t${i + 1}.webp`));
  }
  console.log(`${d.out} ← ${src}`);
}

async function main() {
  const id = process.argv[2], P = PAGES[id];
  if (!P) throw new Error(`page inconnue : ${id}`);
  if (process.argv.includes('--export')) return exportPage(id);
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `grimoire:${id}`, tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), req = oa.buildRequest(cfg, { prompt: P.prompt, size: P.size });
  console.log(`[grimoire] ${id} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'grimoire-292', target, model: req.params.model, endpoint: 'images/generations', params: { size: req.params.size, quality: req.params.quality, background: 'transparent' } };
  const log = e => { oa.appendLedger(e, LOT); oa.appendLedger(e); };
  let out;
  try { out = await oa.callImages(cfg, req); }
  catch (err) { log({ ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - t0 }); throw err; }
  const cost = oa.costFromUsage(cfg, out.usage), file = `source-${base.at.replace(/[-:]/g, '').replace(/\..*/, '')}.webp`, d = dirs(id);
  fs.mkdirSync(d.art, { recursive: true });
  await sharp(out.png).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toFile(path.join(d.art, file));
  const e = { ...base, ok: true, file, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - t0, usage: out.usage };
  log(e);
  const prov = path.join(d.art, 'provenance.json');
  let p = { ticket: 292, authorization: 'ticket #292 du propriétaire (31/12/2026) + politique #154', calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: P.prompt }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[grimoire] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { PAGES };
