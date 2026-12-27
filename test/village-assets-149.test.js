/**
 * Visuels du village (#149) : catalogue d'assets, répartition stable du sol, raccords des textures, maison transparente.
 * Aucune base, aucun serveur : contrôle des fichiers livrés dans public/assets/village/v1/.
 * Lancer : npm test
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const A = require('../public/js/villageAssets');
const { seamRatio, edgeDiff } = require('../tools/village/process-assets');

const ROOT = path.join(__dirname, '..');
const file = url => path.join(ROOT, 'public', url.split('?')[0]);

test('répartition du sol : stable par coordonnées, toutes les variantes, proportions proches des poids', () => {
  const ids = A.TERRAIN.map(t => t.id);
  assert.deepStrictEqual(ids, ['grass', 'flowers', 'pebbles', 'dirt'], 'la première variante est le fond commun');
  const count = Object.fromEntries(ids.map(i => [i, 0]));
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) {
    const v = A.terrainAt(x, y);
    assert.strictEqual(v, A.terrainAt(x, y), 'même résultat à chaque appel');
    count[v]++;
  }
  const total = A.TERRAIN.reduce((s, t) => s + t.weight, 0);
  for (const t of A.TERRAIN) {
    const share = count[t.id] / 10000, want = t.weight / total;
    assert.ok(Math.abs(share - want) < 0.03, `${t.id} : ${share} vs ${want}`);
  }
  // valeurs figées : changer le hachage redistribuerait le sol de tous les villages (« pas de reroll »)
  const snap = [];
  for (let i = 0; i < 12; i++) snap.push(A.terrainAt(i, i * 3 + 1));
  assert.strictEqual(snap.join(','), 'grass,grass,pebbles,dirt,grass,pebbles,grass,grass,pebbles,dirt,grass,grass');
});

test('visuels de bâtiments : maison niveau 1 et niveaux supérieurs, autres types → dessin vectoriel', () => {
  assert.strictEqual(A.buildingAsset({ type: 'maison', kind: 'house', level: 1 }).file, 'house-1');
  assert.strictEqual(A.buildingAsset({ type: 'maison', kind: 'house', level: 4 }).file, 'house-1', 'niveau sans image propre : celle du niveau 1');
  assert.strictEqual(A.buildingAsset({ type: 'maison', kind: 'house' }).level, 1);
  assert.strictEqual(A.buildingAsset({ type: 'entrepot', kind: 'storage', level: 1 }), null);
  // #136 : forge niveau 1 (emprise 3×3), mêmes règles que la maison
  assert.deepStrictEqual(A.buildingAsset({ kind: 'forge', level: 1 }), { file: 'forge-1', fit: 'bottom', level: 1 });
  assert.strictEqual(A.buildingAsset(null), null);
  assert.strictEqual(A.pickSize([512, 128], 100), 128);
  assert.strictEqual(A.pickSize([512, 128], 300), 512);
  assert.strictEqual(A.pickSize([512, 128], 2000), 512);
  assert.strictEqual(A.image('x'), null, 'sous Node : aucun chargement');
});

test('textures : présentes, carrées, légères, raccords invisibles sur les quatre côtés et entre variantes', async () => {
  const px = {};
  for (const t of A.TERRAIN) {
    for (const size of A.TERRAIN_SIZES) {
      const f = file(A.terrainUrl(t.id, size));
      assert.ok(fs.existsSync(f), f);
      const meta = await sharp(f).metadata();
      assert.deepStrictEqual([meta.format, meta.width, meta.height], ['webp', size, size]);
      assert.ok(fs.statSync(f).size < (size === 512 ? 60000 : 8000), `${f} trop lourd`);
    }
    const { data } = await sharp(file(A.terrainUrl(t.id, 512))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    px[t.id] = data;
    const r = seamRatio(data, 512);
    assert.ok(r < 1.6, `${t.id} : raccord ${r.toFixed(2)} (≈ 1 attendu)`);
  }
  for (const t of A.TERRAIN.slice(1)) {
    const d = edgeDiff(px.grass, px[t.id], 512);
    assert.ok(d < 4, `${t.id} : bords différents du fond commun (${d.toFixed(2)} / 255)`);
  }
});

test('bâtiments niveau 1 (maison, forge #136) : WebP à vrai canal alpha (coins transparents), carrés, posés en bas', async () => {
  for (const id of ['house-1', 'forge-1']) for (const size of A.BUILDING_SIZES) {
    const f = file(A.buildingUrl(id, size));
    assert.ok(fs.existsSync(f), f);
    const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepStrictEqual([info.width, info.height], [size, size]);
    const a = (x, y) => data[(y * size + x) * 4 + 3];
    assert.deepStrictEqual([a(0, 0), a(size - 1, 0)], [0, 0], 'coins du haut transparents');
    let bottom = 0;
    const yb = Math.floor(size * 0.985);   // socle (bord inférieur légèrement arrondi par l'anticrénelage)
    for (let x = 0; x < size; x++) if (a(x, yb) > 200) bottom++;
    assert.ok(bottom > size * 0.4, 'la base de la maison touche le bas de l\'emprise');
    let transparent = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] === 0) transparent++;
    assert.ok(transparent / (size * size) > 0.15, 'fond réellement transparent');
  }
});

test('page du jeu : le catalogue de visuels est chargé avant le village (et reste facultatif)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const a = html.indexOf('js/villageAssets.js'), v = html.indexOf('js/village.js');
  assert.ok(a > 0 && a < v);
  const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'village.js'), 'utf8');
  assert.match(js, /typeof VillageAssets !== 'undefined' \? VillageAssets : null/);
  assert.match(js, /if \(!im\) \{ _building\(/, 'image absente → dessin vectoriel');
});

test('#173 bois des parcelles indisponibles : fixe par coordonnées, jamais hors de sa parcelle', () => {
  const seen = new Set();
  for (let py = 0; py < 7; py++) for (let px = 0; px < 7; px++) {
    const wood = A.woodAt(px, py, 4);
    assert.deepStrictEqual(wood, A.woodAt(px, py, 4), 'même bois à chaque affichage');
    assert.ok(wood.length >= 6 && wood.length <= 16, `densité raisonnable : ${wood.length}`);
    for (const t of wood) {
      seen.add(t.kind);
      assert.ok(t.x - t.w / 2 >= -1e-9 && t.x + t.w / 2 <= 4 + 1e-9 && t.y - t.w >= -1e-9 && t.y <= 4 + 1e-9, 'une parcelle voisine n\'est jamais masquée');
    }
    for (let i = 1; i < wood.length; i++) assert.ok(wood[i].y >= wood[i - 1].y, 'du fond vers l\'avant');
  }
  assert.deepStrictEqual([...seen].sort(), ['bush', 'pine', 'tree'], 'les trois essences apparaissent');
  assert.ok(A.woodAt(0, 0, 1).length >= 1 && A.woodAt(2, 2, 8).length <= 64, 'autres tailles de parcelle du panel');
});

test('#173 éléments naturels : WebP carrés, légers, fond transparent', async () => {
  for (const n of Object.values(A.NATURE)) for (const size of A.NATURE_SIZES) {
    const f = file(A.buildingUrl(n.file, size));
    assert.ok(fs.existsSync(f), f);
    assert.ok(fs.statSync(f).size < (size === 256 ? 26000 : 7000), `${f} trop lourd`);
    const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepStrictEqual([info.width, info.height], [size, size]);
    assert.strictEqual(data[3], 0, 'coin transparent');
  }
});
