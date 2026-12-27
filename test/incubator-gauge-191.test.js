/**
 * #191 — jauge des incubateurs sur la carte du village et avis « prêt à éclore ».
 *
 * Base temporaire, horloge figée : état de la carte = temps de chauffe/soin réellement validé (vide, en cours, pause
 * chaleur, pause soin, prêt hors ligne) ; lecture seule ; un avis par cycle, lu une fois par compte, jamais pour un autre
 * joueur, un œuf non placé ou un cycle éclos ; deux incubateurs ; extrapolation du client jamais « prête » d'elle-même.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-gauge-191-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');
const news         = require('../server/news');
const Grid         = require('../public/js/villageGrid');

const H = 3_600_000, MIN = 60_000;
const IN = Date.parse('2026-12-25T09:00:00.000Z');
const rid = () => crypto.randomBytes(8).toString('hex');
const c = () => db.getDb();
const realNow = Date.now;
let clock = IN;
const at = ms => { clock = ms; Date.now = () => clock; };
let seq = 0;

function player() {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`g191_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'quartz', 'obsidienne']) monuments.adjustStock('real', u, it, 1000, { kind: 'mined' });
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.buyParcel(u, { px: 2, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  village.build(u, { type: 'incubateur_evenement', x: 8, y: 12, requestId: rid() });
  return u;
}
const bld = (u, type) => c().prepare("SELECT id FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = ?").get(u, type).id;
const xmasEgg = u => creatures.processHoliday(u, { nowMs: IN, trigger: 'test' }).uuid;
const starterEgg = u => creatures.mintEgg({ scope: 'real', userId: u, editionId: 'premiers_pas', channel: 'starter', mintKey: `starter:${u}` }).uuid;
const act = (fn, u, eggUuid, extra = {}) => creatures[fn](u, { eggUuid, requestId: rid(), ...extra });
const map = u => village.playerView(u).incubations;
const view = u => news.publicView(u, new Date(clock));
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-3, `${msg} : ${a} ≠ ${b}`);

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init(); news.init();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #191' });
  creatures.applyIncubator157(); creatures.applyStarter163(); creatures.applyHoliday168(); creatures.applyEventIncubator168();
  at(IN);
});
test.after(() => { Date.now = realNow; });

test('vide ou œuf non placé : ni jauge ni avis', () => {
  at(IN);
  const u = player(); xmasEgg(u); starterEgg(u);
  assert.deepStrictEqual(map(u), []);
  assert.deepStrictEqual(view(u).notices, []);
  assert.strictEqual(view(u).unreadNotices, 0);
  assert.strictEqual(Grid.incState(undefined).state, 'empty');
});

test('cycle complet : en cours, pause chaleur, reprise, prêt hors ligne, avis unique lu une fois, éclosion', () => {
  at(IN);
  const u = player(), e = xmasEgg(u), ev = bld(u, 'incubateur_evenement');
  act('incubate', u, e);
  assert.strictEqual(Grid.incState(map(u)[0]).state, 'wait', 'placé sans charbon : attention');
  assert.strictEqual(view(u).noticeNextMs, null, 'aucune fin prévue sans chaleur');
  act('fuel', u, e, { qty: 1 });   // 1 charbon = 1 h sur 2 h nécessaires
  at(IN + 30 * MIN);
  let m = map(u)[0];
  assert.strictEqual(m.buildingId, ev);
  assert.strictEqual(Grid.incState(m).state, 'run'); near(Grid.incState(m).progress, 0.25, '30 min / 2 h');
  assert.strictEqual(view(u).noticeNextMs, null, 'le charbon ne suffit pas : pas de fausse échéance');
  at(IN + 5 * H);                  // 5 h écoulées, 1 h chauffée seulement
  m = map(u)[0];
  assert.strictEqual(m.ready, false); assert.strictEqual(Grid.incState(m).state, 'wait'); near(Grid.incState(m).progress, 0.5, 'pause : % réel conservé');
  assert.deepStrictEqual(view(u).notices, []);
  act('fuel', u, e, { qty: 2 });
  near(view(u).noticeNextMs, 1 * H, 'fin prévue dans 1 h');
  const before = c().prepare('SELECT progress_ms, last_tick_ms, fuel_milli FROM creature_incubations WHERE egg_uuid = ?').get(e);
  at(IN + 9 * H);                  // fin survenue hors ligne
  assert.strictEqual(Grid.incState(map(u)[0]).state, 'ready');
  let v = view(u);
  assert.strictEqual(v.notices.length, 1);
  assert.deepStrictEqual({ b: v.notices[0].buildingId, t: v.notices[0].building.type, r: v.notices[0].read }, { b: ev, t: 'incubateur_evenement', r: false });
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(v.notices[0].building.names[l], l);
  assert.strictEqual(v.unread, v.unreadNews + v.changes.unread + 1);
  assert.strictEqual(view(u).notices[0].id, v.notices[0].id, 'relecture : même avis, pas un second');
  assert.deepStrictEqual(c().prepare('SELECT progress_ms, last_tick_ms, fuel_milli FROM creature_incubations WHERE egg_uuid = ?').get(e), before, 'lecture seule');
  // un autre compte ne peut ni voir ni acquitter cet avis
  const other = player();
  assert.deepStrictEqual(view(other).notices, []);
  assert.strictEqual(creatures.markReadyRead(other, [v.notices[0].id], clock), 0);
  assert.strictEqual(view(u).unreadNotices, 1);
  news.markSeen(u, new Date(clock), { notices: [v.notices[0].id] });
  v = view(u);
  assert.strictEqual(v.unreadNotices, 0); assert.strictEqual(v.notices[0].read, true, 'lu mais toujours listé');
  assert.strictEqual(Grid.incState(map(u)[0]).state, 'ready', 'le ✓ reste après la lecture');
  act('hatch', u, e);
  assert.deepStrictEqual(map(u), []); assert.deepStrictEqual(view(u).notices, []);
});

test('pause faute de soin, puis deux incubateurs suivis séparément', () => {
  at(IN);
  const u = player(), e = xmasEgg(u), s = starterEgg(u);
  act('incubate', u, e); act('fuel', u, e, { qty: 3 });
  act('incubate', u, s); act('fuel', u, s, { qty: 20 });
  const ev = bld(u, 'incubateur_evenement'), or = bld(u, 'incubateur');
  at(IN + 3 * H);
  const by = Object.fromEntries(map(u).map(m => [m.buildingId, Grid.incState(m).state]));
  assert.deepStrictEqual(by, { [ev]: 'ready', [or]: 'run' });
  assert.deepStrictEqual(view(u).notices.map(n => n.buildingId), [ev]);
  c().prepare('UPDATE creature_incubations SET last_care_ms = ? WHERE egg_uuid = ?').run(IN - 40 * 24 * H, s);
  c().prepare("UPDATE creature_incubations SET params = json_set(params, '$.careExpired', 'pause') WHERE egg_uuid = ?").run(s);
  const m = map(u).find(x => x.buildingId === or);
  assert.strictEqual(m.speed, 0); assert.strictEqual(Grid.incState(m).state, 'wait');
  assert.strictEqual(Grid.incState(m, 5 * H).progress, Grid.incState(m).progress, 'en pause : la jauge ne bouge pas');
});

test('acquittement refusé avant la fin réelle ; identifiants invalides ignorés', () => {
  at(IN);
  const u = player(), e = xmasEgg(u);
  act('incubate', u, e); act('fuel', u, e, { qty: 3 });
  const id = map(u)[0].id;
  news.markSeen(u, new Date(clock), { notices: [id, 'x', null, -1] });
  news.markSeen(u, new Date(clock), { notices: 'tout' });
  at(IN + 3 * H);
  assert.strictEqual(view(u).unreadNotices, 1, 'un acquittement anticipé ne masque pas l\'avis');
});

test('incubation fermée dans le panel : ni jauge ni avis', () => {
  at(IN);
  const u = player(), e = xmasEgg(u);
  act('incubate', u, e); act('fuel', u, e, { qty: 3 }); at(IN + 3 * H);
  assert.strictEqual(view(u).notices.length, 1);
  previews.updateSettings('creatures', { mode: 'off', go: 'GO', note: 'test #191' });
  try { assert.deepStrictEqual(creatures.mapIncubations(u), []); assert.deepStrictEqual(view(u).notices, []); }
  finally { previews.updateSettings('creatures', { mode: 'public', go: 'GO', note: 'test #191' }); }
});

test('extrapolation du client : bornée, jamais « prête » sans le serveur, relecture demandée aux transitions', () => {
  const i = { ready: false, progressMs: 0, durationMs: 2 * H, speed: 1, timeScale: 1, heatMs: 3 * H, careMs: 10 * H };
  near(Grid.incState(i, 1 * H).progress, 0.5, '1 h');
  assert.deepStrictEqual(Grid.incState(i, 1 * H).due, false);
  const end = Grid.incState(i, 9 * H);
  assert.deepStrictEqual(end, { state: 'run', progress: 0.99, due: true });
  const cold = Grid.incState({ ...i, heatMs: 1 * H }, 90 * MIN);
  assert.strictEqual(cold.state, 'wait'); assert.strictEqual(cold.due, true); near(cold.progress, 0.5, 'arrêt au froid');
  const care = Grid.incState({ ...i, careMs: 1 * H }, 90 * MIN);
  assert.strictEqual(care.state, 'wait'); near(care.progress, 0.5, 'arrêt au soin dû');
  const slow = Grid.incState({ ...i, careMs: 0, speed: 0.5 }, 1 * H);
  assert.strictEqual(slow.state, 'wait'); near(slow.progress, 0.25, 'soin dépassé, vitesse ralentie'); assert.strictEqual(slow.due, false);
  assert.strictEqual(Grid.incState({ ...i, ready: true }).state, 'ready');
});

test('textes de l\'avis dans toutes les langues du jeu', () => {
  const i18n = fs.readFileSync(path.join(__dirname, '..', 'public/js/i18n.js'), 'utf8');
  assert.strictEqual((i18n.match(/^\s+egg_ready: '/gm) || []).length, 4);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public/js/locales/it.js'), 'utf8'), /"egg_ready"/);
  const v = fs.readFileSync(path.join(__dirname, '..', 'public/js/village.js'), 'utf8');
  for (const k of ['inc_run', 'inc_wait', 'inc_ready']) assert.strictEqual((v.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 4, k);
});
