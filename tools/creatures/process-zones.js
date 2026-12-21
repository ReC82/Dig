#!/usr/bin/env node
/**
 * tools/creatures/process-zones.js — post-traitement DÉTERMINISTE des illustrations de zones d'exploration (#158), sans
 * appel réseau : dernière source de chaque zone (art/creatures/zones/source/<zone>-*.png, 1536×1024) → WebP 640 et 320 de
 * large (3:2) dans public/assets/creatures/zones/v1/.
 * Usage : node tools/creatures/process-zones.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { PROMPTS } = require('./generate-zone');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'art', 'creatures', 'zones', 'source');
const OUT = path.join(ROOT, 'public', 'assets', 'creatures', 'zones', 'v1');

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const id of Object.keys(PROMPTS)) {
    const f = fs.readdirSync(SRC).filter(n => n.startsWith(id + '-') && n.endsWith('.png')).sort().pop();
    if (!f) { console.warn(`source absente : ${id}`); continue; }
    for (const w of [640, 320]) {
      const out = path.join(OUT, `${id}-${w}.webp`);
      await sharp(path.join(SRC, f)).resize(w, Math.round(w * 2 / 3), { fit: 'cover' }).webp({ quality: 78, effort: 6 }).toFile(out);
      console.log(`${path.relative(ROOT, out)} ← ${f} (${fs.statSync(out).size} o)`);
    }
  }
}
main().catch(err => { console.error(err.message); process.exit(1); });
