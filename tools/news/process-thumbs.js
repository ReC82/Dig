#!/usr/bin/env node
/**
 * tools/news/process-thumbs.js — post-traitement DÉTERMINISTE (sans réseau) des vignettes du fil d'actualités (#121).
 *
 * Pour chaque vignette : dernière source de art/news/v1/source/<id>-*.png (générée par generate-thumb.js), ou un
 * visuel déjà validé réutilisé (REUSE : œuf de Lithor #153), recadrée sur sa boîte alpha, recentrée avec 8 % de
 * marge, exportée en WebP 256 px (alpha conservé) dans public/assets/news/v1/<id>-256.webp.
 * Usage : node tools/news/process-thumbs.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'art', 'news', 'v1', 'source');
const OUT = path.join(ROOT, 'public', 'assets', 'news', 'v1');
const SIZE = 256;
const MARGIN = 0.08;
// Visuels existants réutilisés (consigne du propriétaire : « réutiliser assets village/œuf/forge si disponibles »)
const REUSE = { 'oeuf-lithor': path.join(ROOT, 'art', 'creatures', 'lithor', 'oeuf-b1210bef9741a00b.webp') };

function latest(id) {
  if (!fs.existsSync(SRC)) return null;
  const f = fs.readdirSync(SRC).filter(n => n.startsWith(id + '-') && n.endsWith('.png')).sort().pop();
  return f ? path.join(SRC, f) : null;
}

async function processOne(id, file) {
  const trimmed = await sharp(file).ensureAlpha().trim({ threshold: 8 }).toBuffer({ resolveWithObject: true });
  const inner = Math.round(SIZE * (1 - 2 * MARGIN));
  const fitted = await sharp(trimmed.data).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  const out = path.join(OUT, `${id}-${SIZE}.webp`);
  await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fitted, gravity: 'center' }]).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(out);
  console.log(`${path.relative(ROOT, file)} → ${path.relative(ROOT, out)} (${fs.statSync(out).size} o)`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const ids = new Set();
  if (fs.existsSync(SRC)) for (const n of fs.readdirSync(SRC)) { const m = /^([a-z0-9-]+?)-\d{8}T\d{6}\.png$/.exec(n); if (m) ids.add(m[1]); }
  for (const id of [...ids].sort()) await processOne(id, latest(id));
  for (const [id, file] of Object.entries(REUSE)) if (fs.existsSync(file)) await processOne(id, file);
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
