/**
 * Refonte des monuments (#132, GO du propriétaire du 19/12/2026) : stades illustrés décidés par le serveur.
 *
 * - Bibliothèque d'illustrations livrées (public/assets/monuments/v1) : 3 Pères Noël × 0/25/50/75/100, 640 + 320 px.
 * - Stade atteint = plus haut seuil atteint par la progression ; 100 UNIQUEMENT si le monument est achevé.
 * - Décision appliquée une fois au démarrage : stades posés seulement si le monument n'en a aucun ; ni recette ni
 *   contribution touchées ; jamais rejouée ; un choix du panel l'emporte.
 * - Validation admin (seuils, doublons, image inconnue) ; repli (stade sans image → null).
 * - Interface : galerie compacte (aucune liste de matériaux sur les tuiles), fiche détail, bouton Donner réellement
 *   stylé (désactivé seulement si stock vide), textes FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-monument-stages-132-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');

const SLUGS = ['noel-2026-pere-noel-pierre', 'noel-2026-pere-noel-fer', 'noel-2026-pere-noel-or'];
const DECISION = 'issue132-monument-stages-2026-12-19';
const T0 = Date.UTC(2026, 11, 20, 12, 0, 0);
const rid = () => crypto.randomBytes(8).toString('hex');
let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`stage_user_${++seq}`, 'x').lastInsertRowid;
const bySlug = slug => monuments.allMonuments().find(m => m.slug === slug);

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init();
});

test('illustrations livrées : 15 stades (640 + 320 px) découverts par le serveur, URL avec empreinte', () => {
  const assets = monuments.stageAssets();
  for (const slug of SLUGS) for (const at of [0, 25, 50, 75, 100]) {
    const name = `${slug}-${at}`;
    assert.ok(assets.has(name), name);
    for (const size of [640, 320]) assert.ok(fs.statSync(path.join(ROOT, 'public/assets/monuments/v1', `${name}-${size}.webp`)).size > 2000, `${name}-${size}`);
    const u = monuments.stageImage(`asset:${name}`);
    assert.match(u.big, new RegExp(`^/assets/monuments/v1/${name}-640\\.webp\\?v=[a-f0-9]{10}$`));
    assert.match(u.thumb, /-320\.webp\?v=/);
  }
  assert.strictEqual(monuments.stageImage('asset:inconnu'), null, 'illustration absente → repli');
  assert.strictEqual(monuments.stageImage('n-importe-quoi'), null);
});

test('stade atteint : plus haut seuil atteint ; 100 seulement achevé ; prochain seuil', () => {
  const m = { stages: [0, 25, 50, 75, 100].map(at => ({ at, image: `asset:noel-2026-pere-noel-pierre-${at}` })) };
  const prog = (done, need = 200) => ({ done, need, complete: done >= need });
  const at = (done, need) => monuments.stageOf(m, prog(done, need)).stage?.at;
  assert.strictEqual(at(0), 0);
  assert.strictEqual(at(49), 0);
  assert.strictEqual(at(50), 25, '25 % pile');
  assert.strictEqual(at(100), 50);
  assert.strictEqual(at(150), 75);
  assert.strictEqual(at(199), 75, '99,5 % : jamais le stade final');
  assert.strictEqual(at(1999, 2000), 75, '99,95 % : jamais le stade final');
  assert.strictEqual(at(200), 100, 'achevé');
  assert.strictEqual(monuments.stageOf(m, prog(60)).nextAt, 50);
  assert.strictEqual(monuments.stageOf(m, prog(200)).nextAt, null);
  // Seuil 100 seul : un monument non achevé n'a aucun stade (repli image unique / pictogramme)
  assert.strictEqual(monuments.stageOf({ stages: [{ at: 100, image: 'asset:noel-2026-pere-noel-or-100' }] }, prog(199)).stage, null);
  assert.strictEqual(monuments.stageOf({ stages: [] }, prog(10)).stage, null);
  // Image disparue → pas d'image (repli côté client)
  assert.strictEqual(monuments.stageOf({ stages: [{ at: 0, image: 'asset:disparu' }] }, prog(10)).stage, null);
});

test('décision du 19/12 : stades posés une fois, recettes et dons inchangés, jamais rejouée, choix du panel conservé', () => {
  const c = db.getDb();
  const pierre = bySlug(SLUGS[0]);
  // un don réel existant avant la décision (production : des dons existent déjà)
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test' });
  previews.updateSettings('monuments', { mode: 'public', go: 'GO', note: 'test' });
  monuments.saveMonument(pierre.id, { visibility: 'public', go: 'GO' }, { actor: 'test' });
  const u = newUser();
  monuments.adjustStock('real', u, 'pierre', 30, { kind: 'admin_test' });
  monuments.contribute(u, pierre.id, { item: 'pierre', qty: 30, requestId: rid() }, { nowMs: T0 });
  // le fer a déjà des stades choisis dans le panel
  const fer = bySlug(SLUGS[1]);
  monuments.saveMonument(fer.id, { stages: [{ at: 0, image: 'asset:noel-2026-pere-noel-or-0' }] }, { actor: 'panel' });
  const recipes = monuments.allMonuments().map(m => JSON.stringify(m.recipe));
  const contribs = c.prepare('SELECT COUNT(*) n, SUM(qty) q FROM monument_contributions').get();
  const d = monuments.OWNER_DECISIONS.find(x => x.id === DECISION);
  assert.ok(d, 'décision déclarée');
  const out = monuments.applyOwnerDecisions([d]);
  assert.strictEqual(out.length, 1);
  assert.deepStrictEqual(bySlug(SLUGS[0]).stages.map(s => s.at), [0, 25, 50, 75, 100]);
  assert.deepStrictEqual(bySlug(SLUGS[2]).stages.map(s => s.image), [0, 25, 50, 75, 100].map(at => `asset:${SLUGS[2]}-${at}`));
  assert.deepStrictEqual(bySlug(SLUGS[1]).stages, [{ at: 0, image: 'asset:noel-2026-pere-noel-or-0' }], 'choix du panel conservé');
  assert.deepStrictEqual(monuments.allMonuments().map(m => JSON.stringify(m.recipe)), recipes, 'recettes inchangées');
  assert.deepStrictEqual(c.prepare('SELECT COUNT(*) n, SUM(qty) q FROM monument_contributions').get(), contribs, 'dons inchangés');
  // jamais rejouée, même après un retrait des stades dans le panel
  monuments.saveMonument(bySlug(SLUGS[2]).id, { stages: [] }, { actor: 'panel' });
  assert.deepStrictEqual(monuments.applyOwnerDecisions([d]), []);
  assert.deepStrictEqual(bySlug(SLUGS[2]).stages, []);
  // vue joueur : stade calculé par le serveur (30/290 ≈ 10 % → stade 0), prochain seuil 25
  const v = monuments.playerView(u, { nowMs: T0 }).monuments.find(m => m.slug === SLUGS[0]);
  assert.strictEqual(v.stage.at, 0);
  assert.match(v.stage.big, /noel-2026-pere-noel-pierre-0-640\.webp/);
  assert.strictEqual(v.nextStageAt, 25);
});

test('panel : validation des stades (seuil, doublon, image inconnue, sha absent), journalisée', () => {
  const m = bySlug(SLUGS[2]);
  const err = (stages, code) => assert.throws(() => monuments.saveMonument(m.id, { stages }), e => e.code === code, JSON.stringify(stages));
  err([{ at: 101, image: 'asset:noel-2026-pere-noel-or-0' }], 'bad_stages');
  err([{ at: 2.5, image: 'asset:noel-2026-pere-noel-or-0' }], 'bad_stages');
  err([{ at: 0, image: 'asset:noel-2026-pere-noel-or-0' }, { at: 0, image: 'asset:noel-2026-pere-noel-or-25' }], 'bad_stages');
  err([{ at: 0, image: 'asset:../../etc/passwd' }], 'bad_stage_image');
  err([{ at: 0, image: 'asset:inexistant' }], 'bad_stage_image');
  err([{ at: 0, image: 'sha:0123456789abcdef' }], 'bad_stage_image');
  err([{ at: 0, image: 'https://exemple.test/x.png' }], 'bad_stage_image');
  err(Array.from({ length: 11 }, (_, i) => ({ at: i, image: 'asset:noel-2026-pere-noel-or-0' })), 'bad_stages');
  const saved = monuments.saveMonument(m.id, { stages: [{ at: 50, image: 'asset:noel-2026-pere-noel-or-50' }, { at: 0, image: 'asset:noel-2026-pere-noel-or-0' }] }, { actor: 'panel' });
  assert.deepStrictEqual(saved.stages.map(s => s.at), [0, 50], 'trié par seuil');
  const a = db.getDb().prepare("SELECT details FROM monument_audit WHERE monument_id = ? AND action = 'update' ORDER BY id DESC LIMIT 1").get(m.id);
  assert.match(a.details, /stages/);
  const av = monuments.adminView();
  assert.ok(av.stageAssets.length >= 15);
  assert.deepStrictEqual(av.monuments.find(x => x.id === m.id).stagesResolved.map(s => !!s.url), [true, true]);
});

test('interface : galerie compacte → détail, Donner réellement stylé, textes FR/EN/NL/ES', () => {
  const M = require('../public/js/monuments.js');
  const keys = Object.keys(M._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(M._txt[l]).sort(), keys.slice().sort(), l);
  for (const k of ['back', 'stage', 'next_stage', 'give_off', 'rules', 'left_days']) assert.ok(keys.includes(k), k);
  const src = fs.readFileSync(path.join(ROOT, 'public/js/monuments.js'), 'utf8');
  const tiles = src.slice(src.indexOf('function _tiles('), src.indexOf('// Fiche détail'));
  assert.ok(tiles.length > 200);
  assert.ok(!/progress\.items|_line\(|descriptions/.test(tiles), 'aucune liste de matériaux ni long texte sur les tuiles');
  assert.match(src, /b\.disabled = have <= 0;/, 'désactivé seulement si stock vide');
  const css = fs.readFileSync(path.join(ROOT, 'public/css/monuments.css'), 'utf8');
  assert.match(css, /\.mon-give \{[^}]*background:/, 'Donner a son propre style (plus de bouton gris du navigateur)');
  assert.match(css, /\.mon-give:disabled \{[^}]*not-allowed/, 'état désactivé visuellement distinct');
  assert.match(css, /@media \(max-width: 379px\)/, 'mise en page 320 px');
});
