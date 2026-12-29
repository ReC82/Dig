'use strict';
/** #198 — Arène de combat : pattes trouvées dans l'image, points de sol sur les dalles du décor, poses liées à l'illustration, gestes connus. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const Arena = require('../public/js/combatArena.js');
const Cave = require('../public/js/wildCave.js');
const D = require('../server/wildCaveData');
const C = require('../server/wildCaveCombat');

const read = (f, n) => sharp(f).resize(n, n, { fit: 'fill' }).ensureAlpha().raw().toBuffer();

test('contact au sol : toutes les illustrations et la pose en boule', async () => {
  const files = fs.readdirSync(path.join(ROOT, 'art/creatures')).flatMap(s => fs.readdirSync(path.join(ROOT, 'art/creatures', s)).filter(f => /^creature-.*\.webp$/.test(f)).map(f => path.join(ROOT, 'art/creatures', s, f)));
  assert.ok(files.length >= 14);
  for (const f of [...files, path.join(PUB, D.posesOf(D.VISUALS.creature).shell)]) {
    const m = Arena.contact(await read(f, 96), 96);
    assert.ok(m.foot > 0.75 && m.foot <= 0.92 && m.top < 0.3 && m.cx > 0.25 && m.cx < 0.75 && m.width >= 0.3 && m.width < 0.8, `${f} ${JSON.stringify(m)}`);
  }
  const px = new Uint8ClampedArray(10 * 10 * 4); for (const x of [4, 5]) for (let y = 2; y < 8; y++) px[(y * 10 + x) * 4 + 3] = 255;
  assert.deepStrictEqual(Arena.contact(px, 10), { foot: 0.8, cx: 0.5, width: 0.3, top: 0.2 });
  assert.ok(Arena.contact(new Uint8ClampedArray(400), 10).foot > 0.8, 'image vide : cadrage habituel');
});

test('décor : 3:2, les deux points de sol sont sur une dalle plus claire que le sol voisin', async () => {
  for (const cave of D.CAVES) {
    const f = path.join(PUB, cave.images.arena), { width, height } = await sharp(f).metadata(), g = Cave._ground[cave.id];
    assert.strictEqual(width / height, 1.5, cave.id);
    const { data, info } = await sharp(f).greyscale().raw().toBuffer({ resolveWithObject: true });
    const lum = (x, y) => { let s = 0; for (let i = -12; i <= 12; i++) s += data[(Math.round(y / 100 * height) * width + Math.round(x / 100 * width) + i) * info.channels]; return s / 25; };
    for (const k of ['me', 'foe']) assert.ok(lum(...g[k]) > lum(g[k][0], g[k][1] + 9) + 20, `${cave.id} ${k}`);
    assert.ok(g.me[0] < 50 && g.foe[0] > 50);
  }
});

test('poses et gestes : pose absente si l\'illustration change, chaque geste du moteur a son rendu', () => {
  assert.ok(fs.existsSync(path.join(PUB, D.posesOf('/media/icons/b686e74ab6f91349.webp').shell)));
  for (const i of [null, '', '/media/icons/0000000000000000.webp', '/x/constructor.webp']) assert.strictEqual(D.posesOf(i), null);
  for (const k of [...C.ACTIONS, ...C.INTENTS]) assert.ok(Arena.GESTURES[k], k);
  for (const g of Object.values(Arena.GESTURES)) { const ms = g.ms ?? g.pre + g.go + (g.hold || 0) + g.back; assert.ok(ms >= 200 && ms <= 800, JSON.stringify(g)); }
  const known = new Set([...fs.readFileSync(path.join(ROOT, 'server/creatures.js'), 'utf8').matchAll(/active: \[\{ id: '(\w+)'/g), ...fs.readFileSync(path.join(ROOT, 'server/fossilCollection177.js'), 'utf8').matchAll(/active: \[\{ id: '(\w+)'/g), ...fs.readFileSync(path.join(ROOT, 'server/wildCaveData.js'), 'utf8').matchAll(/active: \[\{ id: '(\w+)'/g)].map(m => m[1]));
  for (const x of require('../server/sealData').SEALS) known.add(x.id);   // #232 : compétences apprises
  for (const [id, g] of Object.entries(Arena.MELEE)) assert.ok(known.has(id) && Arena.GESTURES[g], id);
  for (const id of Object.keys(Arena.ORBS)) assert.ok(known.has(id), id);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/combatArena.js') > html.indexOf('js/diglingAnim.js') && html.indexOf('js/combatArena.js') < html.indexOf('js/wildCave.js'));
});

test('interface : une illustration par action, annonces au nom de l\'adversaire, recharge en toutes lettres', async () => {
  for (const a of C.ACTIONS) {
    const f = path.join(PUB, `assets/creatures/combat/v1/${a}.webp`), m = await sharp(f).metadata();
    assert.ok(m.hasAlpha && m.width === 192 && m.height === 192 && fs.statSync(f).size < 30000, a);
  }
  assert.ok(fs.existsSync(path.join(PUB, 'assets/creatures/combat/v1/sol.svg')));
  for (const l of ['fr', 'en', 'nl', 'es']) {
    const t = Cave._txt[l];
    for (const i of C.INTENTS) assert.match(t[`i_${i}`], /^\{n\} \S/, `${l} ${i}`);
    assert.match(t.wait, /\{n\} \p{L}{4,}/u, l); assert.match(t.wait1, /1 \p{L}{4,}/u, l);
    assert.ok(t.pause && t.yes && t.no && t.pause !== t.yes, l);
  }
});
