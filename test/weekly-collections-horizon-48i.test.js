/**
 * #48-I (instruction du propriétaire du 25/12/2026, issuecomment-8067443497) — saisons hebdomadaires futures en
 * autonomie complète : horizon glissant d'au moins 4 semaines prêtes, packs 2027 conformes, illustrations IA
 * publiées automatiquement (préparées hors ligne ou déjà appliquées au brouillon), jamais de semaine bloquée
 * faute d'image, un retour à l'emoji jamais annulé.
 *
 * Base temporaire, horloge explicite, aucun appel IA ni réseau.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

// Scénario daté (#234) : `Date` part de ce jour-là pour tout le fichier, quel que soit le jour réel de l'exécution.
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T12:00:00Z') });
const dir = makeTmpDir('dig-48i-test-');
const REAL = path.join(__dirname, '..', 'server', 'content');
const WEEKLY_REAL = path.join(REAL, 'weekly-collections');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_SEASON_PACKS = path.join(dir, 'no-themes');
const ART = path.join(dir, 'art');
process.env.DIG_WEEKLY_ART_DIR = ART;
const WEEKLY = path.join(dir, 'weekly');
fs.mkdirSync(WEEKLY);
process.env.DIG_WEEKLY_PACKS_DIR = WEEKLY;

const db      = require('../server/db');
const catalog = require('../server/collectionCatalog');
const studio  = require('../server/iconStudio');
const themes  = require('../server/seasonThemes');
const blockAi = require('../server/blockAi');
const auto    = require('../server/weeklyCollectionsAuto');

const conn = () => db.getDb();
const at = iso => new Date(iso);
function quiet(fn) {
  const log = console.log, warn = console.warn;
  console.log = () => {}; console.warn = () => {};
  try { return fn(); } finally { console.log = log; console.warn = warn; }
}
let aiCalls = 0;
blockAi.guardedJson = async () => { aiCalls++; throw new Error('appel IA interdit dans ce test'); };

const REAL_PACKS = auto.listPacks(WEEKLY_REAL);
const p2027 = REAL_PACKS.filter(p => /^2027-/.test(p.file));
const copy = f => fs.copyFileSync(path.join(WEEKLY_REAL, f), path.join(WEEKLY, f));

/** Image préparée factice (empreinte réelle) dans art/<semaine>/provenance.json. */
function prepare(week, itemId, seed = itemId) {
  const sub = path.join(ART, week.toLowerCase());
  fs.mkdirSync(sub, { recursive: true });
  const bytes = Buffer.from(`RIFF-test-${seed}`);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const file = `${itemId}-${sha}.webp`;
  fs.writeFileSync(path.join(sub, file), bytes);
  const pf = path.join(sub, 'provenance.json');
  const prov = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')) : { ticket: 48, week, assets: {}, calls: [] };
  prov.assets[itemId] = { target: `item:${itemId}`, sha, file, meta: { kind: 'item' } };
  prov.calls.push({ target: `item:${itemId}`, sha, model: 'test-model', cost_usd: 0.08, cost_basis: 'test' });
  fs.writeFileSync(pf, JSON.stringify(prov));
  return { sha, url: `/media/icons/${sha}.webp` };
}

test('packs 2027 livrés : au moins 8 semaines consécutives (W01 → W08), conformes, thèmes inédits, sans doublon', () => {
  db.initDb();
  studio.init(); catalog.init(); themes.init(); blockAi.init();
  const weeks = p2027.map(p => p.pack.week);
  for (let k = 1; k <= 8; k++) assert.ok(weeks.includes(`2027-W${String(k).padStart(2, '0')}`), `2027-W0${k}`);
  for (const p of p2027) assert.deepStrictEqual(auto.checkPack(p.pack, { file: p.file, others: REAL_PACKS }), [], p.file);
  const ids = REAL_PACKS.flatMap(p => p.pack.items.map(i => i.id));
  assert.strictEqual(new Set(ids).size, ids.length, 'aucun objet répété entre semaines');
  const urls = p2027.flatMap(p => p.pack.items.map(i => i.sourceUrl));
  assert.strictEqual(new Set(urls).size, urls.length, 'aucune source répétée entre semaines 2027');
  const older = new Set(REAL_PACKS.filter(p => !p2027.includes(p)).flatMap(p => p.pack.items.map(i => i.sourceUrl)));
  assert.ok(urls.every(u => !older.has(u)), 'aucune source déjà utilisée en 2026');
  // Thème de saison par semaine, nom unique (clé de nom de #48)
  const seasonFiles = fs.readdirSync(path.join(REAL, 'seasons')).map(f => JSON.parse(fs.readFileSync(path.join(REAL, 'seasons', f), 'utf8')));
  const keys = seasonFiles.map(s => themes.nameKey(s.names.fr));
  assert.strictEqual(new Set(keys).size, keys.length, 'noms de thème uniques');
  for (const w of weeks) assert.strictEqual(seasonFiles.filter(s => s.preferredWeek === w).length, 1, `thème ${w}`);
  // Souvenirs mensuels de janvier (#165) : jamais la même source le même jour ; Cérès (S53) ≠ euro (1/1)
  const jan = JSON.parse(fs.readFileSync(path.join(REAL, 'events', 'janvier-histoire-2027.json'), 'utf8')).items;
  for (const p of REAL_PACKS) for (const i of p.pack.items) {
    const twin = jan.find(e => `2027-${e.refDate}` === i.refDate);
    if (twin?.sourceUrl) assert.notStrictEqual(twin.sourceUrl, i.sourceUrl, i.id);
  }
  const ceres = REAL_PACKS.find(p => p.pack.week === '2026-W53').pack.items.find(i => i.refDate === '2027-01-01');
  assert.match(ceres.context.fr, /Cérès/);
  assert.doesNotMatch(ceres.context.fr, /euro/i);
  assert.match(jan.find(e => e.refDate === '01-01').inspiration.fr ?? jan.find(e => e.refDate === '01-01').inspiration, /euro/);
});

test('outil hors ligne : contrôle conforme et horizon ≥ 4 au 25/12/2026 ; relance quand l\'horizon baisse', () => {
  const tool = path.join(__dirname, '..', 'tools', 'collections', 'check-weekly-packs.js');
  const run = now => {
    try { return { code: 0, out: JSON.parse(execFileSync(process.execPath, [tool, '--json', '--horizon', '--now', now], { encoding: 'utf8' })) }; }
    catch (err) { return { code: err.status, out: JSON.parse(err.stdout) }; }
  };
  const a = run('2026-12-25T12:00:00Z');
  assert.deepStrictEqual(a.out.problems, {});
  assert.ok(a.out.horizon.ready >= 6, `horizon ${a.out.horizon.ready}`);
  assert.strictEqual(a.code, 0);
  // Plus tard (packs non renouvelés) : sous le seuil de relance → code 3 (ticket de préparation automatique)
  const b = run('2027-02-08T12:00:00Z');
  assert.strictEqual(b.code, 3);
  assert.ok(b.out.horizon.ready < 6);
  assert.ok(b.out.horizon.missing.includes('2027-W09'));
});

test('horizon : semaines suivantes couvertes (pack conforme, série publiée, semaine retirée) ; trou = alerte', () => {
  const now = at('2026-12-25T12:00:00Z');
  let h = auto.horizon(now, { dir: WEEKLY });
  assert.strictEqual(h.ready, 0);
  assert.strictEqual(h.ok, false);
  assert.strictEqual(h.weeks[0].week, '2026-W53');
  for (const f of ['2026-w53-passage.json', ...p2027.slice(0, 2).map(p => p.file), p2027[3].file]) copy(f);
  h = auto.horizon(now, { dir: WEEKLY });
  assert.strictEqual(h.ready, 3, 'S53, W01, W02 ; W03 manquante');
  assert.deepStrictEqual(h.missing.slice(0, 1), ['2027-W03']);
  // Semaine retirée par le propriétaire : décision acquise, comptée couverte (jamais republiée)
  copy(p2027[2].file);
  conn().prepare("INSERT INTO admin_config_decisions (id, config_key, new_value, outcome) VALUES (?, 'collection_catalog', '{}', 'applied')").run(auto.decisionId('2027-W03'));
  h = auto.horizon(now, { dir: WEEKLY });
  assert.strictEqual(h.weeks.find(w => w.week === '2027-W03').state, 'withdrawn');
  assert.strictEqual(h.ready, 5);
  assert.strictEqual(h.ok, true);
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(auto.decisionId('2027-W03'));
  fs.rmSync(path.join(WEEKLY, p2027[2].file));
  // Vue admin : horizon inclus, calendrier inchangé
  const v = quiet(() => themes.adminView(now));
  assert.ok(v.horizon && typeof v.horizon.ready === 'number');
});

test('illustrations : image préparée publiée AVEC la série ; sans image, l\'emoji ; rangée une fois dans l\'atelier', () => {
  const w01 = p2027.find(p => p.pack.week === '2027-W01');
  const [i0, i1] = w01.pack.items;
  const img = prepare('2027-W01', i0.id);
  const now = at('2026-12-25T12:00:00Z');   // W01 : J-21 dépassé → publication à cette passe
  const r = quiet(() => auto.run(now, { dir: WEEKLY }));
  const applied = r.results.find(x => x.week === '2027-W01');
  assert.strictEqual(applied.outcome, 'applied');
  assert.strictEqual(applied.images, 1);
  const pub = catalog.getPublished();
  assert.strictEqual(pub.items.find(i => i.id === i0.id).image, img.url);
  assert.strictEqual(pub.items.find(i => i.id === i1.id).image, null, 'emoji : jamais bloquant');
  assert.ok(studio.getImage(img.sha), 'servie par /media/icons');
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM icon_studio_calls WHERE target = ?').get(`item:${i0.id}`).n, 1, 'coût journalisé');
  assert.ok(conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(auto.imageDecisionId(i0.id, img.sha)));
  // Passe suivante : rien de nouveau
  const v = pub.version;
  quiet(() => auto.run(now, { dir: WEEKLY }));
  assert.strictEqual(catalog.getPublished().version, v);
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM icon_studio_calls WHERE target = ?').get(`item:${i0.id}`).n, 1);
});

test('série déjà publiée : images du brouillon (panel) ou préparées publiées seules, une fois ; brouillon modifié ou retour à l\'emoji respectés', () => {
  const now = at('2026-12-25T12:00:00Z');
  const s53 = REAL_PACKS.find(p => p.pack.week === '2026-W53').pack;
  assert.ok(catalog.getPublished().series.some(s => s.id === s53.series.id), 'S53 publiée par la passe précédente');
  const [a, b, c, d] = s53.items;
  // a : image appliquée au brouillon dans le panel (cas réel de la S53 le 17/12) ; b : préparée hors ligne
  const bytes = Buffer.from('panel-image-a');
  const shaA = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  conn().prepare("INSERT INTO icon_studio_assets (sha, target, source, mime, bytes, meta) VALUES (?, ?, 'ai', 'image/webp', ?, '{}')").run(shaA, `item:${a.id}`, bytes);
  conn().prepare("INSERT INTO icon_studio_events (target, action, asset_sha) VALUES (?, 'applied', ?)").run(`item:${a.id}`, shaA);
  const pubA = catalog.getPublished().items.find(i => i.id === a.id);
  catalog.upsertDraftItem({ ...pubA, image: `/media/icons/${shaA}.webp` });
  const imgB = prepare('2026-W53', b.id);
  // c : préparée hors ligne mais l'admin est revenu à l'emoji dans le panel → jamais appliquée
  prepare('2026-W53', c.id);
  conn().prepare("INSERT INTO icon_studio_events (target, action) VALUES (?, 'reverted_to_emoji')").run(`item:${c.id}`);
  // d : brouillon modifié autrement (texte) → toute la série attend le propriétaire
  const pubD = catalog.getPublished().items.find(i => i.id === d.id);
  catalog.upsertDraftItem({ ...pubD, stories: { ...pubD.stories, fr: `${pubD.stories.fr} (relu)` } });
  const v0 = catalog.getPublished().version;
  const r1 = quiet(() => auto.publishImages(now, { dir: WEEKLY }));
  assert.strictEqual(r1.find(x => x.seriesId === s53.series.id).outcome, 'draft_changed');
  assert.strictEqual(catalog.getPublished().version, v0, 'rien publié');
  // Modification de texte retirée : images publiées seules (a depuis le brouillon, b préparée), c intacte
  catalog.upsertDraftItem(pubD);
  const r2 = quiet(() => auto.publishImages(now, { dir: WEEKLY }));
  const done = r2.find(x => x.seriesId === s53.series.id);
  assert.strictEqual(done.outcome, 'images_applied');
  assert.deepStrictEqual(done.items.map(x => x.id).sort(), [a.id, b.id].sort());
  const pub = catalog.getPublished();
  assert.strictEqual(pub.version, v0 + 1);
  assert.strictEqual(pub.items.find(i => i.id === a.id).image, `/media/icons/${shaA}.webp`);
  assert.strictEqual(pub.items.find(i => i.id === b.id).image, imgB.url);
  assert.strictEqual(pub.items.find(i => i.id === c.id).image, null);
  assert.deepStrictEqual(pub.items.find(i => i.id === d.id).stories, pubD.stories);
  assert.ok(catalog.listAudit().some(x => x.action === 'publish_series' && x.version === pub.version));
  // Une seule fois : si l'admin retire ensuite l'image en jeu, elle n'est jamais republiée
  const cur = pub.items.find(i => i.id === b.id);
  catalog.upsertDraftItem({ ...cur, image: null });
  quiet(() => catalog.publishSeries(s53.series.id, { confirmDrops: true }));
  const v2 = catalog.getPublished().version;
  assert.deepStrictEqual(quiet(() => auto.publishImages(now, { dir: WEEKLY })).filter(x => x.outcome === 'images_applied'), []);
  assert.strictEqual(catalog.getPublished().version, v2);
  assert.strictEqual(aiCalls, 0);
});
