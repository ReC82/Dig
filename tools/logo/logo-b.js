#!/usr/bin/env node
/**
 * tools/logo/logo-b.js — logo B « Digling de feu » (#264, choix du propriétaire du 29/12/2026), hors ligne.
 * Référence : art/logo/b-feu/reference-b.png (proposition B seule, recadrée de la planche présentée au propriétaire).
 *
 * Usage : node tools/logo/logo-b.js --generate [large|carre] [--dry-run]  → art/logo/b-feu/source/<large|carre>-<horodatage>.png
 *         (UNE image par appel, au plus 2 essais, politique #154 ; clé lue par tools/icons/openai-images.js, jamais affichée)
 *         `carre` part du logo large retenu : même tête, même mot, empilés pour les icônes et l'écran de démarrage (#272).
 *       node tools/logo/logo-b.js --export               → public/assets/logo/digling-feu-*.webp (sans appel)
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), ART = path.join(ROOT, 'art/logo/b-feu'), SRC = path.join(ART, 'source'), REF = path.join(ART, 'reference-b.png');
const LOT = process.env.DIG_LOGO_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'logo-264.jsonl'), MAX_TRIES = 2;
const LARGE = path.join(SRC, 'large-20261230T032849.png');   // source retenue
const PROMPTS = {
 large: 'Reproduce this exact game logo as a clean, sharp, high resolution asset on a true transparent alpha background. ' +
  'This is a faithful restoration, not a redesign: keep the same composition, proportions, spacing, colours and drawing. ' +
  'On the left, the same orange fire creature head turned three quarters to the right, with the same maroon and orange faceted rock crest, the same large brown eyes, the same open smile with small fangs, slightly overlapping the letter D. ' +
  'Then the same thick faceted golden yellow capital letters D, I, G and an exclamation mark whose dot is one small turquoise diamond gem. ' +
  'Keep the same thick dark brown outline around everything. Do not make the creature cuter, rounder or fluffier. ' +
  'The whole logo fits inside the frame on one horizontal line, with an empty margin on every side. No other text, no background, no glow, no cast shadow, no frame.',
 carre: 'Rearrange this exact game logo into a compact stacked square emblem on a true transparent alpha background. ' +
  'Same drawing, same colours, same facets, same thick dark brown outline: only the layout changes. ' +
  'Top: the same orange fire creature head turned three quarters to the right, large and centred, with the same maroon and orange faceted rock crest, the same large brown eyes and the same open smile with small fangs. ' +
  'Bottom: the same thick faceted golden yellow letters D, I, G and the exclamation mark whose dot is one small turquoise diamond gem, on one horizontal line, as wide as possible; the chin of the head slightly overlaps the top of the letters. ' +
  'Head and word form one single compact silhouette, roughly as wide as tall, fully inside the frame with an empty margin on every side. ' +
  'Do not make the creature cuter, rounder or fluffier. No body, no other text, no background, no glow, no cast shadow, no frame.',
};

async function generate(kind, dry) {
  if (!PROMPTS[kind]) throw new Error('déclinaison attendue : large ou carre');
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `logo:b-feu:${kind}`, reference = kind === 'carre' ? LARGE : REF, size = kind === 'carre' ? '1024x1024' : '1536x1024', tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), req = oa.buildRequest(cfg, { prompt: PROMPTS[kind], reference, size });
  console.log(`[logo] ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (dry) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: 'logo-264', target, model: req.params.model, endpoint: 'images/edits', params: { size: req.params.size, quality: req.params.quality, background: 'transparent', reference: path.basename(reference) } };
  const log = e => { oa.appendLedger(e, LOT); oa.appendLedger(e); };
  let out;
  try { out = await oa.callImages(cfg, req); }
  catch (err) { log({ ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - t0 }); throw err; }
  const cost = oa.costFromUsage(cfg, out.usage), file = `${kind}-${base.at.replace(/[-:]/g, '').replace(/\..*/, '')}.png`;
  fs.mkdirSync(SRC, { recursive: true });
  fs.writeFileSync(path.join(SRC, file), out.png);
  const e = { ...base, ok: true, file, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - t0, usage: out.usage };
  log(e);
  const prov = path.join(ART, 'provenance.json');
  let p = { ticket: 264, authorization: 'ticket #264 du propriétaire (29/12/2026, choix du logo B) + politique #154', calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: PROMPTS[kind] }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[logo] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
/** Déclinaisons servies : silhouette recadrée, même marge fine ; `entete` = 3 fois la hauteur affichée (40 px). */
async function exportAll() {
  const sharp = require('sharp'), clear = { r: 0, g: 0, b: 0, alpha: 0 }, OUT = path.join(ROOT, 'public/assets/logo');
  const last = kind => path.join(SRC, fs.readdirSync(SRC).filter(f => f.startsWith(`${kind}-2`)).sort().pop());
  const cut = f => sharp(f).trim({ background: clear, threshold: 20 }).toBuffer();
  const large = await cut(LARGE), carre = await cut(last('carre'));
  const out = async (name, buf, size, quality) => {
    const i = await sharp(buf).resize({ ...size, background: clear }).webp({ quality, alphaQuality: 95, effort: 6 }).toFile(path.join(OUT, name));
    console.log(`${name} ${i.width}×${i.height} ${(i.size / 1024).toFixed(1)} Ko`);
  };
  await out('digling-feu-entete.webp', large, { height: 120 }, 88);
  await out('digling-feu-large.webp', large, { width: 960 }, 86);
  await out('digling-feu-carre.webp', carre, { width: 512, height: 512, fit: 'contain' }, 86);
  await out('digling-feu-demarrage.webp', carre, { width: 720, height: 720, fit: 'contain' }, 80);   // écran de chargement (#272), net jusqu'à 3 pixels par point
}

const arg = process.argv.indexOf('--generate');
if (require.main === module) (process.argv.includes('--export') ? exportAll() : arg > 0 ? generate(process.argv[arg + 1], process.argv.includes('--dry-run')) : Promise.reject(new Error('--generate <large|carre> ou --export')))
  .catch(err => { console.error(err.message); process.exit(1); });
