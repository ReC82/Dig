'use strict';
/**
 * Village animé (#290) : un effet dit la vérité (travail en cours seulement, un seul par bâtiment, fin à l'échéance), ancré sur les vraies images, sans flash ;
 * brume qui dérive dans un masque fixe, boucle sans saut ; réglage du panel indépendant des lanternes. Lancer : npm test
 */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const Life = require('../public/js/villageLife'), Mist = require('../public/js/villageMist'), Assets = require('../public/js/villageAssets'), look = require('../server/gameLook');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = Date.parse('2026-12-31T23:59:30Z'), job = ms => ({ id: 1, startedAt: NOW - 1000, endsAt: NOW + ms });
/** Vue du serveur où chaque atelier porte le lot `j`. */
const town = (j, kinds) => ({ buildings: kinds.map((kind, i) => ({ id: i + 1, kind, type: kind })), smelting: { job: j, out: { total: 0 } }, alchemy: { potions: { job: j } }, magic: { job: j }, pharmacy: { job: j }, compost: { job: j }, chestKeys: { job: j },
  sawmill: { job: j }, mechanics: { job: j }, leather: { job: j }, lithomancy: { job: j }, training: { job: j, site: null } });
const SHOPS = ['foundry', 'alchemy', 'arcane', 'pharmacy', 'compost', 'crafting', 'sawmill', 'mechanics', 'leather', 'sanctuary', 'training'];

test('activité : seulement un lot en cours, jusqu\'à la milliseconde de son échéance (minuit compris)', () => {
  const d = town(job(60_000), SHOPS);
  for (const b of d.buildings) {
    assert.strictEqual(Life.active(d, b, NOW, null), 'job', b.kind);
    assert.strictEqual(Life.active(d, b, NOW + 59_999, null), 'job', `${b.kind} : 1 ms avant`);
    assert.strictEqual(Life.active(d, b, NOW + 60_000, null), null, `${b.kind} : prêt = aucun effet`);
  }
  for (const j of [null, undefined, { ...job(60_000), paused: true }, { ...job(60_000), endsAt: null }]) for (const b of d.buildings) assert.strictEqual(Life.active(town(j, SHOPS), b, NOW, null), null, b.kind);
  for (const b of d.buildings) assert.strictEqual(Life.active({ buildings: d.buildings }, b, NOW, null), null, `${b.kind} : fonction fermée`);
});

test('activité : fonte à la Fonderie seulement si elle existe, puits, incubateur, chantiers, bâtiments sans fonction', () => {
  const both = town(job(9000), ['forge', 'foundry']), alone = town(job(9000), ['forge']);
  assert.deepStrictEqual(both.buildings.map(b => Life.active(both, b, NOW)), [null, 'job']); assert.strictEqual(Life.active(alone, alone.buildings[0], NOW), 'job');
  const well = { id: 7, kind: 'well' }, w = ms => ({ buildings: [well], crops: { well: { buckets: [{ buildingId: 8, readyMs: NOW + 9e6 }, { buildingId: 7, readyMs: NOW + ms }] } } });
  assert.strictEqual(Life.active(w(1), well, NOW), 'job'); assert.strictEqual(Life.active(w(0), well, NOW), null);
  const inc = { id: 1, kind: 'incubator' }; for (const [state, want] of [['run', 'job'], ['wait', null], ['ready', null], ['empty', null]]) assert.strictEqual(Life.active({}, inc, NOW, { state }), want, state);
  for (const kind of ['house', 'cistern', 'decoration', 'farm', 'storage']) { assert.strictEqual(Life.active(town(job(9e6), [kind]), { id: 1, kind }, NOW), null, kind); assert.strictEqual(Life.active({}, { id: 1, kind, work: job(1) }, NOW), 'works'); assert.strictEqual(Life.active({}, { id: 1, kind, work: job(0) }, NOW), null); }
  assert.strictEqual(Life.active({ training: { job: null, site: job(5) } }, { id: 1, kind: 'training' }, NOW), 'works');
  // #296 : deux files à la Scierie, chacune avec son effet et sa fin
  const saw = { id: 1, kind: 'sawmill' }, two = (a, o) => ({ buildings: [saw], sawmill: { job: a }, charcoal: { job: o } });
  assert.deepStrictEqual([two(null, job(9)), two(job(9), job(9)), two(job(9), null), two(null, job(0))].map(d => Life.active(d, saw, NOW)), ['job:oven', 'job:both', 'job', null]);
  assert.deepStrictEqual(['job:oven', 'job:both', 'job'].map(m => Object.keys(Life.fxOf(m, 'sawmill-1')).sort()), [['glow', 'smoke'], ['chips', 'glow', 'smoke'], ['chips']]);
  assert.strictEqual(Life.active({ ...town(job(9), ['sawmill']) }, { id: 1, kind: 'sawmill', work: job(9) }, NOW), 'job', 'un seul effet : la production prime');
});

test('effets : chaque atelier a son ancrage sur une image existante ; fumée seulement là où une cheminée est dessinée', () => {
  for (const kind of [...SHOPS, 'forge', 'well', 'incubator']) assert.ok(Life.FX[Assets.buildingAsset({ kind, type: kind, level: 1 }).file], kind);
  assert.ok(Life.FX[Assets.buildingAsset({ kind: 'incubator', type: 'incubateur_evenement', level: 1 }).file]);
  for (const f of Object.keys(Life.FX)) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', Assets.BASE, `${f}-768.webp`)), f);
  assert.deepStrictEqual(Object.keys(Life.FX).filter(f => Life.FX[f].smoke), ['forge-1', 'foundry-1', 'alchemy-1', 'pharmacy-1']);
  assert.strictEqual(Life.fxOf('job', 'image-inconnue'), null); assert.strictEqual(Life.fxOf(null, 'forge-1'), null); assert.ok(Life.fxOf('works', 'house-1').dust);
});

test('fumée : départ sur un point opaque de la cheminée, au bord du vide', async () => {
  const sharp = require('sharp');
  for (const f of Object.keys(Life.FX)) for (const [k, v] of Object.entries(Life.FX[f])) {
    const { data, info } = await sharp(path.join(__dirname, '..', 'public', Assets.BASE, `${f}-256.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const al = (x, y) => data[(Math.min(info.height - 1, Math.round(y * info.height)) * info.width + Math.round(x * info.width)) * 4 + 3];
    assert.ok(al(v[0], v[1] + (k === 'smoke' ? 0.03 : 0)) > 200, `${f} ${k} : sur le bâtiment`);
    if (k === 'smoke') assert.ok(v[1] < 0.07, `${f} : haut de la cheminée`);
  }
});

test('grains : peu nombreux, bornés, continus, sans flash ; la fumée ne sort pas de son bâtiment quand le nord est occupé', () => {
  for (const [f, fx] of [...Object.entries(Life.FX), ['chantier', Life.fxOf('works', '')]]) for (const up of [0, 0.6]) {
    let prev = null, peaks = 0, trend = 0; const dt = 1 / Life.FPS;
    for (let i = 0; i < Life.FPS * 20; i++) {
      const p = Life.parts(fx, i * dt, 48, up); assert.ok(p.length > 0 && p.length <= 16, `${f} : ${p.length} grains`);
      for (const q of p) { assert.ok(q.a >= 0 && q.a <= 1 && q.r > 0 && q.r < 0.5, f); if (q.k === 'puff' && !up && q.a > 0.05) assert.ok(q.y > 0 && q.x > 0 && q.x < 1, `${f} : ${q.x} ${q.y}`); }
      if (prev) p.forEach((q, n) => { if (q.k === 'glow') assert.ok(Math.abs(q.a - prev[n].a) < 0.12, `${f} : pas de saut de lumière`); });
      const g = p.find(q => q.k === 'glow'), h = prev && prev.find(q => q.k === 'glow'); if (g && h) { const s = Math.sign(g.a - h.a); if (trend > 0 && s < 0) peaks++; if (s) trend = s; }
      prev = p;
    }
    assert.ok(peaks / 20 < 1, `${f} : ${peaks} sommets en 20 s`);   // très en dessous du seuil de 3 par seconde (WCAG 2.3.1)
  }
  assert.deepStrictEqual(Life.parts(Life.FX['forge-1'], 3, 5), Life.parts(Life.FX['forge-1'], 3, 5));
});

test('brume : le temps ne touche que les nuages ; dérive très lente, tour complet avant de reboucler', () => {
  assert.strictEqual(Mist.mask.length, 2, 'masque sans notion de temps');
  assert.ok(Mist.DRIFT > 0.03 && Mist.DRIFT < 0.1 && Mist.SWELL > 10);
  assert.match(read('public/js/villageMist.js'), /\(t \* DRIFT\) % SPAN, \(t \* DRIFT \* 0\.25\) % SPAN/);
});

test('calques sans clic, sous les commandes ; une horloge ; mouvement réduit, batterie faible, onglet caché et panel respectés', () => {
  assert.match(read('public/css/village.css'), /\.vil-life \{[^}]*pointer-events: none/);
  const js = read('public/js/village.js'), i = js.indexOf('// ── Vie du village (#290)'), part = js.slice(i, js.indexOf('/** Bâtiment : image du catalogue', i));
  assert.ok(i > 0); assert.strictEqual(part.split('setTimeout(').length - 1, 1); assert.ok(!/setInterval|fetch|hooks\.api|_load\(/.test(part), 'aucune requête');
  for (const s of ['prefers-reduced-motion', 'low-power', 'village-still', 'document.hidden', 'is-catalog', '_screen == null']) assert.ok(part.includes(s), s);
  assert.match(js.slice(js.indexOf('function close()'), js.indexOf('function close()') + 700), /_lifeStop\(\)/);
  const html = read('public/index.html'); assert.ok(html.indexOf('js/villageLife.js') > 0 && html.indexOf('js/villageLife.js') < html.indexOf('js/village.js'));
});

test('panel : « off » pose une classe, séparée des lanternes et de l\'habillage ; page intacte par défaut', () => {
  const html = read('public/index.html'), cls = c => (look.page(html, c).match(/<html[^>]*class="([^"]*)"/) || [])[1];
  assert.strictEqual(look.page(html, { village_fx: 'on' }), html); assert.strictEqual(cls({ village_fx: 'off' }), 'village-still');
  assert.strictEqual(cls({ village_fx: 'off', game_look_lanterns: 'off' }), 'lanterns-still village-still'); assert.strictEqual(cls({ village_fx: 'off', game_look: 'classique', game_look_lanterns: 'off' }), 'village-still');
  assert.strictEqual(look.validateConfigValue('village_fx', 'off').value, 'off'); assert.ok(look.validateConfigValue('village_fx', 'oui').error);
  assert.match(read('server/db.js'), /'village_fx', 'on'/); assert.match(read('public/admin/admin.js'), /village_fx: .*options: \['on', 'off'\]/);
});
