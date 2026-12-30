/**
 * #185 — Diglings animés (prototype) : planches, catalogue, portée (démonstration / tous / off) et repli sur l'image fixe.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const sharp  = require('sharp');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-anim-185-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const ROOT = path.join(__dirname, '..');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const creatures    = require('../server/creatures');
const anim         = require('../server/diglingAnim');
const { compose, N, MAX_BYTES } = require('../tools/creatures/build-anim');

const { facingOf } = require('../server/creatureFacing');

const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/creature-anims.json'), 'utf8'));
let uid = 0;
function hatch(species, isTest) {
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'f', 'rare', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(crypto.randomUUID(), crypto.randomUUID(), species, uid, uid, isTest ? 1 : 0);
}
test.before(() => {
  db.initDb(); blockCatalog.init(); previews.init(); monuments.init(); creatures.init();
  uid = Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run('anim185', 'x', '2026-01-01 00:00:00').lastInsertRowid);
});

test('planches : cases 256, alpha réel, poids borné, liées à l\'illustration validée', async () => {
  for (const [id, a] of Object.entries(CAT)) {
    const sha = JSON.parse(fs.readFileSync(path.join(ROOT, 'art/creatures', id, 'provenance.json'), 'utf8')).assets.creature.sha;
    assert.strictEqual(a.image, `/media/icons/${sha}.webp`);
    assert.strictEqual(a.facing, facingOf(a.image), 'même orientation que les expéditions (#186)');
    for (const c of Object.values(a.clips)) {
      const file = path.join(ROOT, 'public', c.src), m = await sharp(file).metadata();
      assert.deepStrictEqual([m.width, m.height, m.hasAlpha], [N * c.frames, N, true]);
      assert.ok(fs.statSync(file).size <= MAX_BYTES, c.src);
      assert.ok(c.src.endsWith(`${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16)}.webp`), 'nom = empreinte (cache immuable)');
    }
  }
});

test('assemblage : hors de la zone déclarée, les pixels de l\'original sont intacts', () => {
  const base = Buffer.alloc(N * N * 4, 200), pose = Buffer.alloc(N * N * 4, 40);
  const { px, mask } = compose(base, pose, { ellipses: [[256, 256, 40, 40]], feather: 4 });
  let kept = 0, taken = 0;
  for (let i = 0; i < N * N; i++) if (mask[i] === 0) { kept++; assert.strictEqual(px[i * 4], 200); } else if (mask[i] === 1) { taken++; assert.strictEqual(px[i * 4], 40); }
  assert.ok(kept > N * N * 0.9 && taken > 100);
});

test('catalogue : autre illustration, planche absente ou métadonnées invalides = image fixe', () => {
  const sp = { id: 'opalisse', image: CAT.opalisse.image };
  assert.ok(anim.forCreature(sp, { mode: 'public' }));
  assert.strictEqual(anim.forCreature({ ...sp, image: '/media/icons/0000000000000000.webp' }, { mode: 'public' }), null);
  assert.strictEqual(anim.forCreature({ ...sp, image: null }, { mode: 'public' }), null);
  assert.strictEqual(anim.forCreature(sp, { mode: 'test', test: false }), null);
  assert.strictEqual(anim.load(undefined, dir).size, 0, 'planches absentes du disque');
  const f = path.join(dir, 'c.json');
  fs.writeFileSync(f, JSON.stringify({ x: { ...CAT.opalisse, clips: { idle: { ...CAT.opalisse.clips.idle, sequence: [[9, 100]] } } } }));
  assert.strictEqual(anim.load(f).size, 0);
  fs.writeFileSync(f, '{'); assert.strictEqual(anim.load(f).size, 0);
});

test('portée : démonstration = aucun autre Digling animé ; tous = GO + note ; off = retour arrière immédiat', () => {
  const sp = creatures.species().find(s => s.id === 'opalisse') || creatures.species()[0];
  db.getDb().prepare("UPDATE creature_species SET image = ? WHERE id = ?").run(CAT.opalisse.image, sp.id);
  const cur = creatures.species().find(s => s.id === sp.id);
  db.getDb().prepare("UPDATE creature_species SET catalog_status = 'published', published = ? WHERE id = ?").run(JSON.stringify({ names: cur.names, rarity: cur.rarity, icon: cur.icon, color: cur.color, image: CAT.opalisse.image }), sp.id);
  assert.strictEqual(sp.id, 'opalisse');
  // Opalisse (espèce de recette) est masquée du bestiaire : forcée visible ici pour vérifier aussi cette vue
  const def = JSON.parse(db.getDb().prepare('SELECT def FROM creature_species WHERE id = ?').get(sp.id).def);
  db.getDb().prepare('UPDATE creature_species SET def = ? WHERE id = ?').run(JSON.stringify({ ...def, bestiary: 'shown' }), sp.id);
  hatch('opalisse', true); hatch('opalisse', false);
  const seen = () => { const v = creatures.playerView(uid); return { test: !!v.creatures.find(c => c.test).species.anim, normal: !!v.creatures.find(c => !c.test).species.anim,
    best: !!(v.bestiary.species.find(s => s.id === 'opalisse') || {}).anim }; };
  assert.strictEqual(creatures.settings().anim.mode, 'test');
  assert.deepStrictEqual(seen(), { test: true, normal: false, best: false });
  assert.throws(() => creatures.updateSettings({ anim: { mode: 'public' } }), e => e.code === 'go_required');
  assert.throws(() => creatures.updateSettings({ anim: { mode: 'public' }, go: 'GO' }), e => e.code === 'note_required');
  assert.throws(() => creatures.updateSettings({ anim: { mode: 'x' } }), e => e.code === 'bad_setting');
  const before = creatures.settings();
  creatures.updateSettings({ anim: { mode: 'public' }, go: 'GO', note: 'test #185' });
  assert.deepStrictEqual(seen(), { test: true, normal: true, best: true });
  creatures.updateSettings({ anim: { mode: 'off' } });
  assert.deepStrictEqual(seen(), { test: false, normal: false, best: false });
  creatures.updateSettings({ anim: { mode: 'test' } });
  const { updatedAt: _a, updatedBy: _b, ...x } = before, { updatedAt: _c, updatedBy: _d, ...y } = creatures.settings();
  assert.deepStrictEqual(y, x, 'aucun autre réglage touché');
});

/** Base entière, table par table : la démonstration ne doit rien écrire. */
function dump() {
  const c = db.getDb();
  return Object.fromEntries(c.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()
    .map(({ name }) => [name, JSON.stringify(c.prepare(`SELECT * FROM "${name}"`).all())]));
}
test('démonstration : même essai pour lody et un inscrit sans Digling, rien de possédé ni écrit, retirée par « off »', () => {
  const add = db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)');
  const std = Number(add.run('standard185', 'x', '2026-01-01 00:00:00').lastInsertRowid);
  const lody = uid;   // premier compte de la base = compte du propriétaire (id 1), qui possède une Opalisse de recette
  assert.strictEqual(lody, 1);
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #185' });   // comme en ligne
  creatures.playerView(std); creatures.playerView(lody);
  const before = dump();
  const a = creatures.playerView(std), hub = require('../server/trialHub'), demo = hub.view(std).anim;
  assert.deepStrictEqual(dump(), before, 'aucune écriture');
  assert.ok(demo.species.anim.clips.idle && demo.species.anim.clips.walk);
  assert.deepStrictEqual(demo, hub.view(lody).anim); assert.ok(hub.view(std).open.includes('anim'));
  assert.strictEqual(a.creatures.length, 0);
  assert.ok(!('uuid' in demo.species) && !('id' in demo.species), 'aucune créature désignée');
  assert.ok(fs.existsSync(path.join(ROOT, 'public', demo.zone.image)));
  creatures.updateSettings({ anim: { mode: 'off' } });
  assert.strictEqual(creatures.animDemo(), null); assert.deepStrictEqual([hub.view(std).anim, hub.view(std).open.includes('anim')], [null, false]);
  creatures.updateSettings({ anim: { mode: 'test' } });
  const row = require('../scripts/beta-flags-audit').inventory(db.getDb()).find(r => r.id === 'creatures:anim');
  assert.deepStrictEqual([row.state, row.review], ['test', false]);
});

test('client : poses par paliers, image fixe conservée, sans métadonnées rien ne change', () => {
  const D = require('../public/js/diglingAnim.js');
  const { kf, total } = D.keyframes(CAT.opalisse.clips.walk);
  assert.strictEqual(total, 720);
  assert.strictEqual(kf[0].offset, 0); assert.strictEqual(kf[kf.length - 1].offset, 1);
  assert.ok(kf.slice(0, -1).every(k => k.easing === 'steps(1, end)'));
  assert.ok(CAT.opalisse.clips.idle.sequence.reduce((a, s) => a + s[1], 0) > 5000, 'repos lent');
  const img = {}; assert.strictEqual(D.wrap(img, null), img); assert.strictEqual(D.wrap(img, { clips: {} }), img);
  const C = require('../public/js/creatures.js');
  for (const l of ['fr', 'en', 'nl', 'es']) for (const k of ['an_title', 'an_note', 'an_before', 'an_idle', 'an_walk', 'an_toggle', 'an_reduced']) assert.ok(C._txt[l][k], `${l}.${k}`);
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.indexOf('js/diglingAnim.js') > 0 && html.indexOf('js/diglingAnim.js') < html.indexOf('js/creatures.js'));
});
