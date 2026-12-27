#!/usr/bin/env node
/**
 * tools/creatures/build-anim.js — assemble les planches d'animation d'un Digling (#185). Aucun appel IA, rejouable à l'identique.
 *
 * Entrée : art/creatures/<espèce>/creature-<sha>.webp (illustration validée, jamais modifiée) + anim/anim.json + anim/source/*.webp
 * Chaque pose = l'illustration d'origine, où SEULE la zone déclarée (yeux, pattes) est reprise de l'image générée, avec un
 * raccord fondu : hors zone, les pixels sont ceux de l'original → ni scintillement des écailles, ni dérive de l'identité.
 * Sortie : public/assets/creatures/anim/v1/<espèce>-<clip>-<empreinte>.webp (cases 256 × 256 côte à côte, même point au sol)
 *          + l'entrée de l'espèce dans server/content/creature-anims.json (liée à l'empreinte de l'illustration).
 * Contrôles bloquants : coins transparents, aucune case coupée, stabilité hors zone après compression, poids ≤ 90 Ko par planche.
 *
 * Usage : node tools/creatures/build-anim.js <espèce> [--preview <dossier>]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..', '..');
const N = 256, U = N / 512, MAX_BYTES = 90 * 1024, MAX_DRIFT = 3;
const OUT = path.join(ROOT, 'public', 'assets', 'creatures', 'anim', 'v1');
const CATALOG = path.join(ROOT, 'server', 'content', 'creature-anims.json');

const raw = file => sharp(file).resize(N, N, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer();
const smooth = t => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** Part (0–1) de la pose générée au point (x, y), en pixels de la case. */
function maskAt(p, x, y) {
  const f = Math.max(0.5, (p.feather || 6) * U);
  let m = 0;
  for (const [cx, cy, rx, ry] of p.ellipses || []) {
    const d = Math.hypot((x - cx * U) / (rx * U), (y - cy * U) / (ry * U));
    m = Math.max(m, smooth((1 - d) * Math.min(rx, ry) * U / f));
  }
  if (p.line) {
    const X = x / U;
    let i = p.line.findIndex(q => q[0] >= X); if (i < 1) i = 1;
    const [a, b] = [p.line[i - 1], p.line[i]];
    const yl = (a[1] + (b[1] - a[1]) * (X - a[0]) / (b[0] - a[0])) * U;
    m = Math.max(m, smooth((y - yl) / f + 0.5));
  }
  return m;
}

/** Mélange en alpha prémultiplié (pas de liseré), puis décalage vertical vers la ligne de sol. */
function compose(base, pose, p) {
  const out = Buffer.alloc(N * N * 4), mask = new Float32Array(N * N);
  const dy = Math.round((p.dy || 0) * U);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ty = y + dy; if (ty >= N) continue;
    const k = (y * N + x) * 4, t = (ty * N + x) * 4, m = maskAt(p, x, y);
    mask[ty * N + x] = m;
    if (m === 0) { base.copy(out, t, k, k + 4); continue; }
    const a0 = base[k + 3] / 255 * (1 - m), a1 = pose[k + 3] / 255 * m, a = a0 + a1;
    for (let c = 0; c < 3; c++) out[t + c] = a ? Math.round((base[k + c] * a0 + pose[k + c] * a1) / a) : 0;
    out[t + 3] = Math.round(a * 255);
  }
  return { px: out, mask, dy };
}

async function build(id, { preview = null } = {}) {
  const dir = path.join(ROOT, 'art', 'creatures', id);
  const def = JSON.parse(fs.readFileSync(path.join(dir, 'anim', 'anim.json'), 'utf8'));
  const src = JSON.parse(fs.readFileSync(path.join(dir, 'provenance.json'), 'utf8')).assets.creature;
  const base = await raw(path.join(dir, src.file));
  const poses = { base: { px: base, mask: new Float32Array(N * N), dy: 0 } };
  for (const [k, p] of Object.entries(def.poses)) poses[k] = compose(base, await raw(path.join(dir, 'anim', 'source', p.file)), p);
  fs.mkdirSync(OUT, { recursive: true });
  const entry = { image: `/media/icons/${src.sha}.webp`, facing: def.facing, clips: {} };
  const report = {};
  for (const [name, c] of Object.entries(def.clips)) {
    const W = N * c.frames.length, sheet = Buffer.alloc(W * N * 4);
    c.frames.forEach((f, i) => { for (let y = 0; y < N; y++) poses[f].px.copy(sheet, (y * W + i * N) * 4, y * N * 4, (y + 1) * N * 4); });
    const webp = await sharp(sheet, { raw: { width: W, height: N, channels: 4 } }).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toBuffer();
    // Contrôles sur le fichier réellement servi (après compression)
    const dec = await sharp(webp).ensureAlpha().raw().toBuffer();
    const at = (i, x, y) => (y * W + i * N + x) * 4;
    let drift = 0;
    c.frames.forEach((f, i) => {
      const { mask, dy } = poses[f];
      let s = 0, n = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = at(i, x, y);
        if ((x < 2 || y < 2 || x >= N - 2 || y >= N - 2) && dec[k + 3] > 8) throw new Error(`${id}/${name}/${f} : la pose touche le bord de la case`);
        if (y < dy || mask[y * N + x] > 0) continue;
        const o = ((y - dy) * N + x) * 4; if (base[o + 3] < 250) continue;
        n++; s += (Math.abs(dec[k] - base[o]) + Math.abs(dec[k + 1] - base[o + 1]) + Math.abs(dec[k + 2] - base[o + 2])) / 3;
      }
      drift = Math.max(drift, s / Math.max(1, n));
    });
    if (drift > MAX_DRIFT) throw new Error(`${id}/${name} : écart moyen ${drift.toFixed(2)} hors zone animée (max ${MAX_DRIFT})`);
    if (webp.length > MAX_BYTES) throw new Error(`${id}/${name} : ${webp.length} octets (max ${MAX_BYTES})`);
    const file = `${id}-${name}-${crypto.createHash('sha256').update(webp).digest('hex').slice(0, 16)}.webp`;
    for (const old of fs.readdirSync(OUT)) if (old.startsWith(`${id}-${name}-`) && old !== file) fs.rmSync(path.join(OUT, old));
    fs.writeFileSync(path.join(OUT, file), webp);
    entry.clips[name] = { src: `/assets/creatures/anim/v1/${file}`, frames: c.frames.length, sequence: c.sequence, ...(c.breath ? { breath: c.breath } : {}) };
    report[name] = { file, frames: c.frames.length, bytes: webp.length, drift: +drift.toFixed(2) };
    if (preview) await sharp(webp).flatten({ background: '#1f2937' }).resize(W * 2).png().toFile(path.join(preview, `${id}-${name}.png`));
  }
  const cat = fs.existsSync(CATALOG) ? JSON.parse(fs.readFileSync(CATALOG, 'utf8')) : {};
  cat[id] = entry;
  fs.writeFileSync(CATALOG, JSON.stringify(cat, null, 1) + '\n');
  return report;
}

module.exports = { build, compose, maskAt, N, MAX_BYTES };
if (require.main === module) {
  const i = process.argv.indexOf('--preview');
  build(process.argv[2], { preview: i > 0 ? process.argv[i + 1] : null }).then(r => console.log(JSON.stringify(r, null, 1))).catch(e => { console.error(`[build-anim] ÉCHEC : ${e.message}`); process.exit(1); });
}
