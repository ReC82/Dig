/**
 * #139 (décision du propriétaire du 26/12/2026) — deux modes joueur : BÊTA (réel) et TEST (gratuit, isolé), jamais réservés à `lody` :
 * mode TEST refusé sans isolation déclarée, même accès pour le propriétaire et un inscrit, stocks de test séparés et conservés d'un mode à
 * l'autre, table existante complétée sans être recréée, retour arrière du code sans ouverture réelle, mention d'essai (#211), audit et règle permanente.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-modes-139-'), 'unit.sqlite');

const db       = require('../server/db');
const previews = require('../server/previews');
const audit    = require('../scripts/beta-flags-audit');
const Badge    = require('../public/js/modeBadge');
const ROOT = path.join(__dirname, '..');
const c = () => db.getDb();
const code = (fn, x) => assert.throws(fn, e => e.code === x, x);
const KEY = 'crops', NOTE = 'test #139';
const row = () => c().prepare('SELECT * FROM preview_features WHERE feature_key = ?').get(KEY);
let lody, player, item;

test.before(() => {
  db.initDb();
  // Table de production d'avant #139, avec une ligne : elle doit être complétée, pas recréée
  c().exec(`CREATE TABLE preview_features (feature_key TEXT PRIMARY KEY, mode TEXT NOT NULL DEFAULT 'off' CHECK (mode IN ('off', 'private', 'pilot', 'public')),
    private_ids TEXT NOT NULL DEFAULT '[]', pilot_ids TEXT NOT NULL DEFAULT '[]', note TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT);
    INSERT INTO preview_features (feature_key, mode, private_ids, note) VALUES ('crops', 'private', '[1]', 'avant');`);
  previews.init(); previews.init();
  const add = n => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(n, 'x').lastInsertRowid);
  lody = add('lody'); player = add('inscrit');
  item = previews.FEATURES[KEY].itemIds()[0];
});
test.afterEach(() => { delete previews.FEATURES[KEY].testReady; });

test('migration : ligne existante conservée, mode inchangé', () => {
  assert.deepStrictEqual([row().mode, row().private_ids, row().note, row().test_open], ['private', '[1]', 'avant', 0]);
  assert.strictEqual(previews.settings(KEY).mode, 'private');
});

test('TEST refusé sans isolation déclarée, puis sans note ; rien ne change', () => {
  code(() => previews.updateSettings(KEY, { mode: 'test', note: NOTE }), 'test_not_isolated');
  previews.FEATURES[KEY].testReady = 'essai';
  code(() => previews.updateSettings(KEY, { mode: 'test' }), 'note_required');
  assert.strictEqual(row().mode, 'private');
});

test('TEST : même accès pour lody et un inscrit, jamais un invité, bacs à sable séparés', () => {
  previews.adjustStock(KEY, lody, item, 9);   // stock de recette d'avant l'ouverture
  previews.FEATURES[KEY].testReady = 'essai';
  previews.updateSettings(KEY, { mode: 'test', note: NOTE });
  assert.deepStrictEqual(previews.access(KEY, lody), previews.access(KEY, player));
  assert.deepStrictEqual(previews.access(KEY, player), { allowed: true, reason: 'test', sandbox: true });
  for (const guest of [null, undefined, 0, 'x']) assert.strictEqual(previews.access(KEY, guest).allowed, false);
  assert.deepStrictEqual(previews.stock(KEY, player), [], 'le stock de recette ne fuit pas');
  previews.adjustStock(KEY, player, item, 2, { idem: 'a' });
  assert.strictEqual(previews.adjustStock(KEY, player, item, 2, { idem: 'a' }).duplicate, true, 'relance sans double crédit');
  assert.deepStrictEqual([lody, player].map(u => previews.stock(KEY, u)[0].qty), [9, 2]);
  assert.strictEqual(previews.playerMode(KEY, lody), 'test');
  assert.strictEqual(previews.playerMode(KEY, player), 'test');
  code(() => previews.inject(KEY, 9999, item, 1), 'not_listed');
});

test('retour arrière du code : la ligne se lit « pilote » limitée aux comptes listés, jamais publique', () => {
  assert.deepStrictEqual([row().mode, row().test_open, row().private_ids], ['pilot', 1, '[1]']);
});

test('changements de mode : données de test conservées, jamais servies ni écrites en réel', () => {
  previews.updateSettings(KEY, { mode: 'off' });
  assert.strictEqual(row().test_open, 0);
  assert.strictEqual(previews.access(KEY, lody).allowed, false, 'OFF ferme aussi pour le propriétaire');
  previews.FEATURES[KEY].testReady = 'essai';
  previews.updateSettings(KEY, { mode: 'test', note: NOTE });
  assert.strictEqual(previews.stock(KEY, player)[0].qty, 2, 'retrouvées à la réouverture');
  code(() => previews.updateSettings(KEY, { mode: 'public', note: NOTE }), 'go_required');
  previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: NOTE });
  assert.strictEqual(previews.access(KEY, player).sandbox, false);
  code(() => previews.adjustStock(KEY, player, item, 1), 'not_sandbox');
  assert.strictEqual(previews.stock(KEY, player)[0].qty, 2, 'ni effacées ni converties');
  assert.deepStrictEqual([lody, player].map(u => previews.playerMode(KEY, u)), ['beta', 'beta']);
});

test('mention d\'essai : rien pour une fonctionnalité stable, fermée ou en mise au point', () => {
  assert.strictEqual(previews.playerMode('inventory', player), null, 'fermée');
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: NOTE });
  assert.strictEqual(previews.playerMode('inventory', player), null, 'stable');
  previews.updateSettings('smelting', { mode: 'private', privateAccounts: ['lody'], note: NOTE });
  assert.deepStrictEqual([lody, player].map(u => previews.playerMode('smelting', u)), [null, null]);
  assert.strictEqual(previews.playerMode('inconnue', player), null);
  assert.deepStrictEqual(Badge.LANGS, ['fr', 'en', 'nl', 'es']);
  for (const l of Badge.LANGS) {
    const t = Badge.text('test', l);
    assert.ok(t.short.length <= 8 && t.note.length > 20 && t.note.length < 110 && !/TEST/.test(t.short + t.note), l);
    assert.strictEqual(Badge.text('beta', l), null, '#211 : la bêta est dite par le seul bandeau global');
  }
  assert.strictEqual(Badge.text('test', 'fr').note, 'Essai gratuit : aucune ressource réelle utilisée, aucun gain réel.');
  assert.strictEqual(Badge.text(null, 'fr'), null);
});

test('panel : liste des bacs à sable bornée quand tous les inscrits essaient', () => {
  previews.FEATURES[KEY].testReady = 'essai';
  previews.updateSettings(KEY, { mode: 'test', note: NOTE });
  for (let u = 100; u < 170; u++) previews.adjustStock(KEY, u, item, 1);
  const f = previews.adminView().features.find(x => x.key === KEY);
  assert.ok(f.testReady && f.sandboxOpen && f.sandboxes.length <= 52, String(f.sandboxes.length));
  assert.strictEqual(f.sandboxesHidden, 22);
});

test('audit : statuts des rapports, TEST distinct, ouvertures décidées suivies par un ticket', () => {
  const by = Object.fromEntries(audit.inventory(c()).map(r => [r.id, r]));
  assert.strictEqual(by['preview:crops'].status, 'EN LIGNE — TEST GRATUIT (tous)');
  assert.strictEqual(by['preview:inventory'].status, 'EN LIGNE — BÊTA RÉELLE (tous)');
  // Aucune ouverture en attente depuis #184 : le mécanisme est vérifié avec une entrée d'essai
  previews.updateSettings('smelting', { mode: 'private', privateAccounts: ['lody'], note: NOTE });
  audit.FOLLOWUPS['preview:smelting'] = { target: 'test', ticket: 181, why: 'essai' };
  const s = Object.fromEntries(audit.inventory(c()).map(r => [r.id, r]))['preview:smelting'];
  delete audit.FOLLOWUPS['preview:smelting'];
  assert.deepStrictEqual([s.status, s.review, s.followup.target, s.followup.ticket], ['NON EN LIGNE / en développement', false, 'test', 181]);
  assert.match(audit.format([s]), /TEST GRATUIT par #181/);
  for (const [id, f] of Object.entries(audit.FOLLOWUPS)) {
    assert.ok(previews.FEATURES[id.replace('preview:', '')], id);
    assert.ok(['beta', 'test'].includes(f.target) && Number.isInteger(f.ticket) && f.why, id);
    assert.ok(!audit.EXCEPTIONS[id], `${id} : ouverture décidée ou exception, pas les deux`);
  }
});

test('règle permanente et chargement de la mention d\'essai', () => {
  const md = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8').replace(/\s+/g, ' ');
  for (const t of [...new Set(Object.values(audit.LABELS))].filter(x => x !== 'NON EN LIGNE')) assert.ok(md.includes(t), t);
  assert.match(md, /jamais de recette de gameplay réservée à `lody`/);
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/modeBadge.js') > 0 && html.indexOf('js/modeBadge.js') < html.indexOf('js/village.js'));
});
