#!/usr/bin/env node
/**
 * tools/village/process-assets.js — post-traitement DÉTERMINISTE des assets du village (#149), sans appel réseau.
 *
 * Terrain (sources opaques 1024 générées par generate-asset.js) :
 *   1. Herbe de base B rendue répétable sur ses quatre côtés : fondu enchaîné SÉPARABLE avec sa copie décalée d'une
 *      demi-largeur (d'abord en x, puis en y). Le mélange de deux images périodiques en x par un poids qui ne dépend
 *      que de y reste périodique en x : le résultat raccorde exactement sur les quatre côtés.
 *   2. Variantes (fleurs, terre, cailloux) : couleur moyenne ramenée à celle de B, puis fondues dans B par un masque
 *      rond, nul près des bords et dans les coins → toutes les variantes ont EXACTEMENT les mêmes bords que B : n'importe quelle
 *      combinaison de variantes voisines raccorde (« même fond initial commun »).
 *   3. Exports WebP 512 (zoom fort) et 128 (vue d'ensemble) dans public/assets/village/v1/.
 * Bâtiments (maison, forge #136… : chaque `file` de Assets.BUILDINGS) : recadrage sur la boîte alpha, posée en bas-centre d'une toile carrée transparente (l'emprise 4×4 reste celle
 * de la grille), exports WebP 768 et 256 (alpha conservé).
 * Contrôles : mosaïque 5×5 (répartition par coordonnées) et mesure des raccords (écart moyen au bord ÷ écart moyen
 * entre colonnes intérieures voisines ; ≈ 1 = raccord invisible).
 *
 * Usage : node tools/village/process-assets.js [--checks <dossier>] [--buildings | --nature | --crops | --well | --smelt | --keys | --litho [--only id,id]]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const Assets = require('../../public/js/villageAssets');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'art', 'village', 'v1', 'source');
const OUT = path.join(ROOT, 'public', 'assets', 'village', 'v1');
const N = 1024;
const SEAM_BAND = 0.22;     // bande de fondu du raccord de B (fraction du côté)
const VAR_RADIUS = [0.30, 0.45]; // masque rond des variantes : 1 jusqu'à 30 % du côté depuis le centre, 0 au-delà de 45 %
                                // (bords et coins toujours = fond commun ; forme ronde = tache naturelle, pas un carré)

function latest(id) {
  const f = fs.readdirSync(SRC).filter(n => n.startsWith(id + '-') && n.endsWith('.png')).sort().pop();
  if (!f) throw new Error(`source absente : ${id}`);
  return path.join(SRC, f);
}
async function loadRgb(file) {
  const { data, info } = await sharp(file).removeAlpha().resize(N, N, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw new Error('3 canaux attendus');
  return Float32Array.from(data);
}
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** Poids 0 au bord, 1 au-delà de la bande `b` (fraction), lisse. */
const edgeWeight = (i, b) => smooth(Math.min(i + 0.5, N - i - 0.5) / (b * N));

function rollBlend(img, axis) {
  const out = new Float32Array(img.length), h = N / 2;
  const w = new Float32Array(N);
  for (let i = 0; i < N; i++) w[i] = edgeWeight(i, SEAM_BAND);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const sx = axis === 'x' ? (x + h) % N : x, sy = axis === 'y' ? (y + h) % N : y;
    const k = axis === 'x' ? w[x] : w[y];
    const a = (y * N + x) * 3, b = (sy * N + sx) * 3;
    for (let c = 0; c < 3; c++) out[a + c] = img[a + c] * k + img[b + c] * (1 - k);
  }
  return out;
}
function mean(img, mask) {
  const m = [0, 0, 0]; let n = 0;
  for (let p = 0; p < N * N; p++) { if (mask && !mask(p % N, (p / N) | 0)) continue; for (let c = 0; c < 3; c++) m[c] += img[p * 3 + c]; n++; }
  return m.map(v => v / n);
}
function variantOnBase(base, v) {
  // ajuste la teinte globale sur la couronne où le masque monte (là où la variante rejoint le fond)
  const rad = (x, y) => Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / N;
  const ring = (x, y) => { const r = rad(x, y); return r > VAR_RADIUS[0] && r < 0.5; };
  const mb = mean(base, ring), mv = mean(v, ring), gain = mb.map((b, c) => b / Math.max(1, mv[c]));
  const out = new Float32Array(base.length);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = 1 - smooth((rad(x, y) - VAR_RADIUS[0]) / (VAR_RADIUS[1] - VAR_RADIUS[0]));
    const a = (y * N + x) * 3;
    for (let c = 0; c < 3; c++) out[a + c] = base[a + c] * (1 - m) + Math.min(255, v[a + c] * gain[c]) * m;
  }
  return out;
}
const toBuf = img => Buffer.from(Uint8ClampedArray.from(img));
const sharpRaw = img => sharp(toBuf(img), { raw: { width: N, height: N, channels: 3 } });

/** Raccord : écart moyen entre la dernière et la première colonne (et ligne) ÷ écart moyen entre voisines intérieures. */
function seamRatio(buf, size, ch = 3) {
  const px = (x, y, c) => buf[(y * size + x) * ch + c];
  let edge = 0, inner = 0;
  for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) {
    edge += Math.abs(px(size - 1, i, c) - px(0, i, c)) + Math.abs(px(i, size - 1, c) - px(i, 0, c));
    inner += Math.abs(px(size / 2, i, c) - px(size / 2 - 1, i, c)) + Math.abs(px(i, size / 2, c) - px(i, size / 2 - 1, c));
  }
  return edge / Math.max(1, inner);
}
/** Écart moyen (0–255) entre les bords de deux tuiles (même bord commun attendu). */
function edgeDiff(a, b, size, ch = 3) {
  let s = 0, n = 0;
  for (let i = 0; i < size; i++) for (const [x, y] of [[0, i], [size - 1, i], [i, 0], [i, size - 1]]) for (let c = 0; c < 3; c++) {
    const k = (y * size + x) * ch + c; s += Math.abs(a[k] - b[k]); n++;
  }
  return s / n;
}

async function processTerrain(checksDir) {
  const ids = Assets.TERRAIN.map(t => t.id);
  const base = rollBlend(rollBlend(await loadRgb(latest('terrain-grass')), 'x'), 'y');
  const tiles = {};
  for (const id of ids) tiles[id] = id === 'grass' ? base : variantOnBase(base, await loadRgb(latest('terrain-' + id)));
  fs.mkdirSync(OUT, { recursive: true });
  const report = { tiles: {} };
  for (const id of ids) {
    for (const size of Assets.TERRAIN_SIZES) {
      const file = path.join(OUT, `terrain-${id}-${size}.webp`);
      await sharpRaw(tiles[id]).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 82, effort: 6, smartSubsample: true }).toFile(file);
    }
    const { data } = await sharp(path.join(OUT, `terrain-${id}-512.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    tiles[id + ':512'] = data;
    report.tiles[id] = { seamRatio512: Number(seamRatio(data, 512).toFixed(3)), bytes512: fs.statSync(path.join(OUT, `terrain-${id}-512.webp`)).size,
      bytes128: fs.statSync(path.join(OUT, `terrain-${id}-128.webp`)).size };
  }
  report.edgeDiffVsGrass = Object.fromEntries(ids.filter(i => i !== 'grass').map(i => [i, Number(edgeDiff(tiles['grass:512'], tiles[i + ':512'], 512).toFixed(2))]));
  if (checksDir) {
    fs.mkdirSync(checksDir, { recursive: true });
    // mosaïque 5×5 : répartition stable par coordonnées (même fonction que le jeu), à 256 px par tuile
    const S = 256, G = 5, comp = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const id = Assets.terrainAt(x + 11, y + 7);
      comp.push({ input: await sharp(path.join(OUT, `terrain-${id}-512.webp`)).resize(S, S).toBuffer(), left: x * S, top: y * S });
    }
    await sharp({ create: { width: S * G, height: S * G, channels: 3, background: '#000' } }).composite(comp).png().toFile(path.join(checksDir, 'mosaic-5x5.png'));
    // pire cas : chaque variante entourée de chaque autre (grille 4×4 « latin »)
    const comp2 = [];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) comp2.push({ input: await sharp(path.join(OUT, `terrain-${ids[(x + y) % 4]}-512.webp`)).resize(S, S).toBuffer(), left: x * S, top: y * S });
    await sharp({ create: { width: S * 4, height: S * 4, channels: 3, background: '#000' } }).composite(comp2).png().toFile(path.join(checksDir, 'mosaic-variants-4x4.png'));
    // même tuile de base 3×3 en taille réelle (raccords de B seuls)
    const comp3 = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) comp3.push({ input: path.join(OUT, 'terrain-grass-512.webp'), left: x * 512, top: y * 512 });
    await sharp({ create: { width: 1536, height: 1536, channels: 3, background: '#000' } }).composite(comp3).png().toFile(path.join(checksDir, 'mosaic-grass-3x3-full.png'));
  }
  return report;
}

/** `mirror` (#263) : image retournée, pour que le symbole gravé ait le sens du Z à tracer. */
async function processBuilding(id, sizes = Assets.BUILDING_SIZES, { mirror = false } = {}) {
  const src = latest(id);
  const { data, info } = await sharp(src).flop(mirror).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let k = 3; k < data.length; k += 4) if (data[k] <= 3) data[k] = 0;   // voile invisible laissé par le modèle (alpha ≤ 3/255)
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1, transparent = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const a = data[(y * info.width + x) * 4 + 3];
    if (a === 0) transparent++;
    if (a > 16) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  const tr = transparent / (info.width * info.height);
  const corners = [[0, 0], [info.width - 1, 0], [0, info.height - 1], [info.width - 1, info.height - 1]].map(([x, y]) => data[(y * info.width + x) * 4 + 3]);
  if (tr < 0.15 || corners.some(a => a !== 0)) throw new Error(`${id} : fond non transparent (transparent ${(tr * 100).toFixed(1)} %, coins ${corners})`);
  // pixels totalement transparents : couleur remise à zéro (évite les franges au redimensionnement)
  for (let p = 0; p < info.width * info.height; p++) if (data[p * 4 + 3] === 0) data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = 0;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, side = Math.max(w, h);
  const crop = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract({ left: x0, top: y0, width: w, height: h }).png().toBuffer();
  // toile carrée, objet centré horizontalement et posé en bas (sa base touche le bas de l'emprise)
  const square = await sharp({ create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: crop, left: Math.round((side - w) / 2), top: side - h }]).png().toBuffer();
  const out = {};
  for (const size of sizes) {
    const file = path.join(OUT, `${id}-${size}.webp`);
    await sharp(square).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 86, alphaQuality: 100, effort: 6 }).toFile(file);
    out[size] = fs.statSync(file).size;
  }
  return { source: path.relative(ROOT, src), bbox: { x0, y0, w, h }, transparentShare: Number(tr.toFixed(3)), bytes: out };
}

/** Culture (#171) : image entière sans recadrage — le carré de terre garde exactement la même place à chaque stade. */
async function processCrop(id) {
  const src = latest(id);
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let k = 3; k < data.length; k += 4) if (data[k] <= 3) data[k] = 0;   // voile invisible laissé par le modèle (alpha ≤ 3/255)
  const alpha = (x, y) => data[(y * info.width + x) * 4 + 3];
  if (info.width !== info.height || [[0, 0], [info.width - 1, 0], [0, info.height - 1], [info.width - 1, info.height - 1]].some(([x, y]) => alpha(x, y) > 0)) throw new Error(`${id} : image carrée à coins transparents attendue`);
  for (let p = 0; p < info.width * info.height; p++) if (data[p * 4 + 3] === 0) data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = 0;
  const out = {};
  for (const size of Assets.BUILDING_SIZES) {
    const file = path.join(OUT, `${id}-${size}.webp`);
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 86, alphaQuality: 100, effort: 6 }).toFile(file);
    out[size] = fs.statSync(file).size;
  }
  return { source: path.relative(ROOT, src), bytes: out };
}

/** Puits (#172) : bâtiment, fond opaque du conduit, seau vide et plein dans le MÊME cadre (aucun recadrage). */
async function processWell() {
  const src = latest('well-shaft'), out = { 'well-1': await processBuilding('well-1') };
  for (const size of Assets.BUILDING_SIZES) await sharp(src).removeAlpha().resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 82, effort: 6 }).toFile(path.join(OUT, `well-shaft-${size}.webp`));
  for (const id of ['well-bucket-empty', 'well-bucket-full']) out[id] = await processCrop(id);
  return out;
}

/** Climats du jour (#279) : une planche 3×3, dans l'ordre de server/climate.js. Voile de fond laissé par le modèle (alpha moyen) retiré, chaque dessin recadré et centré. */
const CLIMATE_IDS = ['fournaise', 'gel', 'cendres', 'secheresse', 'maree', 'brumes', 'calme', 'brouillard', 'fremissement'];
async function processClimates(size = 128) {
  const { data, info } = await sharp(latest('climates')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, cell = Math.floor(W / 3), out = {};
  for (let k = 0; k < data.length; k += 4) { data[k + 3] = Math.round(smooth((data[k + 3] - 176) / 64) * 255); if (!data[k + 3]) data[k] = data[k + 1] = data[k + 2] = 0; }
  for (const [i, id] of CLIMATE_IDS.entries()) {
    const cx = (i % 3) * cell, cy = Math.floor(i / 3) * cell; let x0 = W, y0 = W, x1 = 0, y1 = 0;
    for (let y = cy; y < cy + cell; y++) for (let x = cx; x < cx + cell; x++) if (data[(y * W + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const file = path.join(OUT, `climate-${id}-${size}.webp`);
    await sharp(data, { raw: { width: W, height: info.height, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
      .resize(size - 8, size - 8, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 86, alphaQuality: 100, effort: 6 }).toFile(file);
    out[id] = fs.statSync(file).size;
  }
  return out;
}

async function main() {
  const i = process.argv.indexOf('--checks');
  const checks = i > 0 ? process.argv[i + 1] : null;
  // --buildings : seulement les bâtiments (les textures de sol déjà livrées ne sont pas réencodées)
  // --crops : seulement les cultures (#171) ; --well : seulement le puits et son écran (#172)
  if (process.argv.includes('--nature')) {   // #173 : arbres, buisson
    const o = {}; for (const { file } of Object.values(Assets.NATURE)) o[file] = await processBuilding(file, Assets.NATURE_SIZES);
    console.log(JSON.stringify(o, null, 2)); return;
  }
  if (process.argv.includes('--well')) { console.log(JSON.stringify(await processWell(), null, 2)); return; }
  // --smelt : seulement la fonte (#181) — fourneau éteint et allumé dans le MÊME cadre, lingot recadré
  if (process.argv.includes('--smelt')) {
    const out = { 'ingot-iron': await processBuilding('ingot-iron') };
    for (const id of ['furnace-off', 'furnace-on']) out[id] = await processCrop(id);
    console.log(JSON.stringify(out, null, 2)); return;
  }
  // --mist : nappe de nuages répétable (#284), une seule taille
  if (process.argv.includes('--mist')) {
    const file = path.join(OUT, 'terrain-mist-512.webp');
    await sharpRaw(rollBlend(rollBlend(await loadRgb(latest('terrain-mist')), 'x'), 'y')).resize(512, 512, { kernel: 'lanczos3' }).webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(file);
    const { data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    console.log(JSON.stringify({ seamRatio: Number(seamRatio(data, 512).toFixed(3)), bytes: fs.statSync(file).size })); return;
  }
  // --leather : maroquinerie (#213)
  if (process.argv.includes('--leather')) { console.log(JSON.stringify({ 'leather-1': await processBuilding('leather-1') }, null, 2)); return; }
  // --foundry : Fonderie (#203)
  if (process.argv.includes('--foundry')) { console.log(JSON.stringify({ 'foundry-1': await processBuilding('foundry-1') }, null, 2)); return; }
  // --training : camp d'entraînement (#214)
  if (process.argv.includes('--training')) { console.log(JSON.stringify({ 'training-1': await processBuilding('training-1') }, null, 2)); return; }
  // --farm : Ferme (#227)
  if (process.argv.includes('--farm')) { console.log(JSON.stringify({ 'farm-1': await processBuilding('farm-1') }, null, 2)); return; }
  // --cistern : Citerne (#238)
  if (process.argv.includes('--cistern')) { console.log(JSON.stringify({ 'cistern-1': await processBuilding('cistern-1') }, null, 2)); return; }
  // --compost : composteur et engrais (#239)
  if (process.argv.includes('--compost')) { console.log(JSON.stringify({ 'compost-1': await processBuilding('compost-1'), fertilizer: await processBuilding('fertilizer', [256]) }, null, 2)); return; }
  // --sawmill : Scierie et carriole de récolte (#281)
  if (process.argv.includes('--sawmill')) { console.log(JSON.stringify({ 'sawmill-1': await processBuilding('sawmill-1'), 'harvest-cart': await processBuilding('harvest-cart', [256, 128]) }, null, 2)); return; }
  // --altar : Autel du bois (#295)
  if (process.argv.includes('--altar')) { console.log(JSON.stringify({ 'altar-wood-1': await processBuilding('altar-wood-1') }, null, 2)); return; }
  // --talents : niveau du joueur et premières compétences (#160)
  if (process.argv.includes('--talents')) { const o = {}; for (const id of ['talent-level', 'talent-mining', 'talent-craft', 'talent-magic']) o[id] = await processBuilding(id, [256, 128]); console.log(JSON.stringify(o, null, 2)); return; }
  // --charcoal : four à charbon de la Scierie (#296)
  if (process.argv.includes('--charcoal')) { console.log(JSON.stringify({ 'charcoal-kiln': await processBuilding('charcoal-kiln', [768, 256, 128]) }, null, 2)); return; }
  // --mechanics : lingots d'or, d'argent et de platine, Atelier de mécanique et ses pièces (#287)
  if (process.argv.includes('--mechanics')) {
    const o = { 'mechanics-1': await processBuilding('mechanics-1') };
    for (const id of ['ingot-gold', 'ingot-silver', 'ingot-platinum']) o[id] = await processBuilding(id);
    for (const id of ['part-gear', 'part-spring', 'part-axle']) o[id] = await processBuilding(id, [256, 128]);
    console.log(JSON.stringify(o, null, 2)); return;
  }
  // --pharmacy : Pharmacie, remèdes et climats du jour (#279)
  if (process.argv.includes('--pharmacy')) {
    const o = { 'pharmacy-1': await processBuilding('pharmacy-1'), climates: await processClimates() };
    for (const f of ['remedy-balm', 'remedy-syrup', 'remedy-ointment']) o[f] = await processBuilding(f, [256]);
    console.log(JSON.stringify(o, null, 2)); return;
  }
  // --arcane : atelier des arcanes, mana et fragment de grimoire (#263)
  if (process.argv.includes('--arcane')) { console.log(JSON.stringify({ 'arcane-1': await processBuilding('arcane-1'), mana: await processBuilding('mana', [256]), 'grimoire-fragment': await processBuilding('grimoire-fragment', [256], { mirror: true }) }, null, 2)); return; }
  // --orchard : verger (#241), même cadre pour toutes les étapes
  if (process.argv.includes('--orchard')) { const o = {}; for (const f of Assets.ORCHARD_FILES) o[f] = await processCrop(f); console.log(JSON.stringify(o, null, 2)); return; }
  // --keys : atelier d'artisanat et clés de coffre (#182)
  if (process.argv.includes('--keys')) {
    const out = {};
    for (const id of ['crafting-1', ...Assets.KEY_FILES]) out[id] = await processBuilding(id);
    console.log(JSON.stringify(out, null, 2)); return;
  }
  // --litho : sanctuaire, maître des pierres (deux états, même cadre) et pierres d'affinité (#183)
  if (process.argv.includes('--litho')) {
    const o = process.argv.indexOf('--only'), only = o > 0 ? process.argv[o + 1].split(',') : null, want = id => !only || only.includes(id);
    const out = {};
    for (const id of ['sanctuary-1', ...Assets.AFFINITY_FILES].filter(want)) {
      out[id] = await processBuilding(id);
    }
    for (const id of Assets.RITUAL_FILES.filter(want)) out[id] = await processCrop(id);
    console.log(JSON.stringify(out, null, 2)); return;
  }
  const crops = {};
  const oc = process.argv.indexOf('--only'), onlyCrops = oc > 0 ? process.argv[oc + 1].split(',') : null;   // #188 : ne pas réencoder les cultures déjà livrées
  if (!process.argv.includes('--buildings')) for (const file of Assets.CROP_FILES) if (!onlyCrops || onlyCrops.includes(file)) crops[file] = await processCrop(file);
  if (process.argv.includes('--crops')) { console.log(JSON.stringify({ crops }, null, 2)); return; }
  const terrain = process.argv.includes('--buildings') ? null : await processTerrain(checks);
  const buildings = {};
  for (const set of Object.values(Assets.BUILDINGS)) for (const { file } of Object.values(set)) buildings[file] = await processBuilding(file);
  console.log(JSON.stringify({ terrain, crops, buildings }, null, 2));
}

if (require.main === module) main().catch(err => { console.error(err); process.exit(1); });
module.exports = { seamRatio, edgeDiff };
