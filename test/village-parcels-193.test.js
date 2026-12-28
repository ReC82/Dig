/**
 * Mon village — raisons affichées sur les parcelles verrouillées, fiche Maison et bulles de la carte (#193).
 * Le message du client est comparé à la réponse RÉELLE du serveur à un achat, pour chaque parcelle de la grille :
 * maison niveau 1, travaux en cours, niveau 2 (maximum), niveaux fermés, terrain sans maison.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-village-parcels-193-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
global.VillageGrid = require('../public/js/villageGrid.js');
const client = require('../public/js/village.js')._test;

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');

let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`v193_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const saveOf = uid => JSON.parse(db.getUserSave(uid).data);
const stock = uid => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
const RICH = { pierre: 50000, gres: 50000, charbon: 50000, granite: 50000, minerai_fer: 50000, minerai_or: 5000, quartz: 5000, obsidienne: 5000 };
function player({ coins = 20_000_000, gems = 100, frags = 100 } = {}) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins, coinsCents: coins * 100, coinSub: 0, walletV: 2, gems, relicFragments: frags }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Terrain + maison (au centre) : stage « developing ». */
function settled(u) {
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  return u;
}
const extend = (u, px, py) => village.buyParcel(u, { px, py, requestId: rid() });
const house = u => village.playerView(u).buildings.find(b => b.kind === 'house');
let clock = Date.parse('2026-12-18T12:00:00Z');
const tick = sec => { clock += sec * 1000; };

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init();
  for (const k of ['inventory', 'village']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #193' });
  village._setNow(() => clock);
});
test.after(() => village._setNow(null));


/** Toutes les parcelles non possédées et non achetables : raison du client ↔ refus du serveur (achat réel tenté). */
function compare(u) {
  const v = JSON.parse(JSON.stringify(village.playerView(u))), seen = {};
  const has = (l, x, y) => l.some(p => p.px === x && p.py === y);
  for (let py = 0; py < v.config.gridParcels; py++) for (let px = 0; px < v.config.gridParcels; px++) {
    if (has(v.parcels, px, py) || has(v.buyable, px, py)) continue;
    const l = client.lock(v, px, py);
    seen[l.why] = (seen[l.why] || 0) + 1;
    let e = null; try { extend(u, px, py); } catch (x) { e = x; }
    assert.ok(e, `le serveur refuse bien ${px},${py}`);
    if (e.code === 'house_level') {
      assert.strictEqual(l.level ?? null, e.extra?.needLevel ?? null, `niveau exact ${px},${py}`);
      assert.ok(!l.near);
      assert.strictEqual(l.why === 'parcel_future', l.level === undefined);
    } else if (e.code === 'not_adjacent') assert.ok(l.near || l.why === 'parcel_far' || l.why === 'parcel_future', l.why);
    else assert.strictEqual(e.code, { parcel_house: 'house_required', parcel_max: 'max_parcels', parcel_future: 'max_parcels' }[l.why]);
  }
  return seen;
}

test('parcelles verrouillées : la raison affichée suit le serveur, aucun niveau inexistant promis', () => {
  const u = player();
  village.buyLand(u, { requestId: rid() });
  assert.deepStrictEqual(Object.keys(compare(u)), ['parcel_house'], 'sans maison');
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  assert.deepStrictEqual(Object.keys(compare(u)), ['parcel_far'], 'niveaux fermés : seule une voisine manque');

  village.saveLevels('maison', { levels: village.levels('maison'), mode: 'on' }, { actor: 'test' });
  village.updateSettings({ maxParcels: 13 }, { actor: 'test' });
  extend(u, 4, 3);
  let v = village.playerView(u);
  assert.deepStrictEqual(client.lock(v, 4, 4), { why: 'parcel_need_lvl', level: 2, near: false });
  assert.deepStrictEqual(client.lock(v, 2, 4), { why: 'parcel_need_lvl', level: 2, near: true }, 'niveau ET voisine manquants : les deux sont dits');
  assert.deepStrictEqual(client.lock(v, 0, 0), { why: 'parcel_future' });
  assert.deepStrictEqual(compare(u), { parcel_need_lvl: 8, parcel_future: 36 });

  village.upgrade(u, { buildingId: house(u).id, requestId: rid() });
  assert.strictEqual(client.lock(village.playerView(u), 4, 4).why, 'parcel_need_work');
  tick(3 * 3600);
  v = village.playerView(u);
  assert.strictEqual(house(u).level, 2);
  assert.strictEqual(house(u).next, null, 'niveau maximal : pas d\'amélioration proposée');
  assert.ok(v.buyable.some(p => p.px === 4 && p.py === 4), 'la parcelle annoncée est bien devenue achetable');
});

test('niveau maximal : plus loin = future amélioration ; jamais de bouton ni de niveau 3', () => {
  const u = settled(player());
  village.upgrade(u, { buildingId: house(u).id, requestId: rid() }); tick(3 * 3600);
  assert.strictEqual(house(u).level, 2);
  const s = compare(u);
  assert.deepStrictEqual(Object.keys(s).sort(), ['parcel_far', 'parcel_future']);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(!/\d|\{n\}/.test(client.TXT[l].parcel_future), l);
});

test('textes joueur : ni couronne, ni diagonales, ni « En bref », dans les quatre langues', () => {
  for (const l of ['fr', 'en', 'nl', 'es']) {
    const all = Object.entries(client.TXT[l]);
    for (const [k, t] of all) assert.ok(!/couronne|diagonal|\bkroon\b|\bring \{|corona/i.test(t), `${l}.${k} : ${t}`);
    for (const k of ['scr_sec_info', 'h_ring', 'h_parcels', 'h_open']) assert.ok(!(k in client.TXT[l]), `${l}.${k}`);
    assert.ok(client.TXT[l].parcel_need_lvl.includes('{n}'));
  }
});

test('carte : deux bulles nommées sans texte, zone tactile ≥ 44 px, marge de sécurité du bas', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public/js/village.js'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '..', 'public/css/village.css'), 'utf8');
  assert.match(js, /bubble\('creuser', '⛏', tr\('go_mine'\)/);
  assert.match(js, /bubble\('construire', '🔨', tr\('catalog_title'\)/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public/js/main.js'), 'utf8'), /mine: \(\) => switchView\('dig'\)/);
  const bub = css.slice(css.indexOf('.vil-bub {')).split('}')[0];
  assert.ok(Number(/width: (\d+)px/.exec(bub)[1]) >= 44 && Number(/height: (\d+)px/.exec(bub)[1]) >= 44);
  assert.match(css.slice(css.indexOf('.vil-sheet.is-dock {')).split('}')[0], /safe-area-inset-bottom/);
});

test('raccourcis Diglings et Inventaire : ordre, écrans existants réutilisés, accès du serveur, cinq bulles à 320 px', () => {
  const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const js = read('public/js/village.js'), css = read('public/css/village.css'), main = read('public/js/main.js');
  assert.match(js, /_midBubbles = \(\) => \[_pgBubble\('diglings'\), _monBubble\(\), _pgBubble\('stock'\)\]/);
  assert.match(js, /DigMonuments\.render\(host, hooks\.api, \{ tab: 'inv' \}\)/);
  assert.match(js, /DigCreatures\.mountMine\(host,/);
  assert.match(main, /access: \(\) => _invAccess/);
  assert.match(main, /DigVillage\.onAccess\(\)/);
  const icon = /DIGLING_ICON = '([^']+)'/.exec(js)[1];
  assert.ok(fs.existsSync(path.join(root, 'public', icon)), icon);
  assert.ok(require('../server/uiIcons').UI_TARGETS.some(u => u.id === 'upgrade_bag' && u.deployable));
  const w = Number(/max-width: 359px\) \{ \.vil-bub \{ width: (\d+)px/.exec(css)[1]), gap = Number(/\.vil-dock \{ gap: (\d+)px/.exec(css)[1]);
  assert.ok(w >= 44 && 5 * w + 4 * gap <= 320 - 24, `${w} px`);
  assert.ok(5 * 56 + 4 * gap <= 360 - 24, 'taille normale dès 360 px');
});
