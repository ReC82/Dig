/**
 * #166 (GO du propriétaire du 25/12 15:26) — Rage naturelle et œufs fossiles par la VRAIE chaîne serveur, dans l'ordre de
 * POST /api/me/save : activation → maintien 3 s → destruction → sauvegarde (classement, badges, jauge, tirage). Complète le
 * test de sélection des lignes de #177 (fossil-collection-177.test.js) : sauvegardes rapprochées (décision anti-autoclic
 * reportée), potion, extension VIP, rune, bombe, expiration, rejeu ; et potions jamais achetables (retour du 25/12 15:23).
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-rage-fossil-166-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const seasons      = require('../server/seasons');
const bombs        = require('../server/bombs');
const rage         = require('../server/rage');
const creatures    = require('../server/creatures');

const conn = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const T0 = Math.floor(Date.now() / 1000) * 1000;
let seasonId = null, n = 0;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); badges.init(); previews.init(); require('../server/monuments').init();
  require('../server/village').init(); require('../server/pvpDuels').init(); bombs.init(); rage.init();
  require('../server/collectionCatalog').init(); require('../server/iconStudio').init(); creatures.init();
  seasonId = conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? Number(conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid);
  for (const d of [{ id: creatures.FOUNDING_153.id, kind: 'founding153' }, { id: creatures.LEGENDARY_153.id, kind: 'legendary153' }]) {
    const r = creatures.applyOwnerDecisions([d]);
    assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
  }
  for (const k of ['rage', 'rage_potions']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #166' });
});

/** Joueur simulé à `depth` m (300 par défaut) : `sync` rejoue l'ordre serveur d'une sauvegarde et compte les jets. Jets PERDANTS par
 *  défaut (0,99) : un œuf gagné ferme l'édition au joueur (1 par édition) et masquerait un éventuel second jet. */
function player(depth = 300) {
  const uid = Number(conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`rf166_${++n}`, 'x').lastInsertRowid);
  const p = { uid, now: T0, depth, seq: depth, blocks: 299, clicks: 5000, hand: 299, handBy: {}, mined: {}, block: 'diamant', extra: {}, rolls: 0, rand: 0.99 };
  p.data = () => ({ coinsCents: 0, walletV: 2, depth: p.depth, blockSeed: 777 + uid, blockSeq: p.seq,
    block: { name: `block.${p.block}`, hp: 500, maxHp: 900, reward: 1, depth: p.depth, seq: p.seq, ...p.extra },
    stats: { rageHits: 0, minedByType: { ...p.mined } },
    seasonStats: { seasonId, maxDepth: p.depth, manualBlocks: p.blocks, handFinalBlocks: p.hand, handFinalByType: { ...p.handBy }, autoBlocks: 0,
      manualClicks: p.clicks, suspiciousScore: 0, regularityScore: 0 } });
  p.write = () => db.upsertUserSave(uid, JSON.stringify(p.data()));
  p.sync = (secs) => {
    p.now += secs * 1000; p.write(); const d = p.data();
    seasons.syncPlayerRanking(uid, d.seasonStats, { save: d, nowMs: p.now });
    badges.processSave(uid, d, { nowMs: p.now });
    rage.onSave(uid, d, { nowMs: p.now });
    let calls = 0;
    const f = creatures.processSave(uid, { seasonStats: d.seasonStats, nowMs: p.now, rand: () => { calls++; return p.rand; } });
    p.rolls += f ? calls / 2 : calls;         // jet gagné : un second appel choisit le type
    return f;
  };
  /** Le client applique la destruction : moteur normal, manuel seulement si classé, jamais « fini à la main ». */
  p.applyBreak = (ranked) => { p.mined[p.block] = (p.mined[p.block] || 0) + 1; p.depth++; p.seq++; if (ranked) p.blocks++; p.block = 'pierre'; p.extra = {}; };
  p.handBreak = (id) => { p.block = id; p.mined[id] = (p.mined[id] || 0) + 1; p.handBy[id] = (p.handBy[id] || 0) + 1; p.hand++; p.blocks++; p.clicks += 6; p.depth++; p.seq++; };
  p.start = (source = 'gauge') => {
    const name = db.getUserById(uid).username;
    if (source === 'gauge') rage.adminGrant({ username: name, fillGauge: true }); else rage.adminGrant({ username: name, item: source, qty: 1 });
    rage.activate(uid, source === 'gauge' ? { source, requestId: rid() } : { source: 'potion', item: source, requestId: rid() }, { nowMs: p.now });
  };
  p.hold = () => { p.write(); rage.holdStart(uid, { seq: p.seq, depth: p.depth }, { nowMs: p.now }); };
  p.brk = (requestId = rid()) => { p.now += 3000; return rage.breakBlock(uid, { seq: p.seq, depth: p.depth, requestId }, { nowMs: p.now }).break; };
  // Point de départ validé à `depth` m (références serveur posées), puis curseurs du tirage
  p.sync(0);
  conn().prepare('UPDATE player_depth_tracking SET accepted_depth = ? WHERE user_id = ?').run(depth, uid);
  conn().prepare('UPDATE season_rankings SET max_depth = ? WHERE user_id = ?').run(depth, uid);
  p.sync(10); p.sync(10);
  assert.strictEqual(p.rolls, 0, 'aucun rétro-drop');
  return p;
}

test('Rage naturelle : un légendaire détruit = exactement un jet, sans compteur « fini à la main »', () => {
  const p = player(); const hand = p.hand;
  p.start(); p.hold(); p.applyBreak(p.brk().ranked);
  p.sync(1);
  assert.strictEqual(p.rolls, 1); assert.strictEqual(p.hand, hand);
  p.sync(5); p.handBreak('pierre'); p.sync(5);
  assert.strictEqual(p.rolls, 1, 'jamais un second jet');
  const w = player(); w.rand = 0;
  w.start(); w.hold(); w.applyBreak(w.brk().ranked);
  const f = w.sync(1);
  assert.ok(f, 'jet gagné : un œuf');
  assert.strictEqual(JSON.parse(conn().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(f.uuid).provenance).source, 'rage');
});

test('sauvegardes rapprochées : décision anti-autoclic reportée → le jet a lieu à la sauvegarde suivante, une seule fois', () => {
  const p = player();
  p.start(); p.hold();
  p.sync(2);                                   // sauvegarde périodique pendant le maintien
  p.now -= 2000; p.applyBreak(p.brk().ranked);
  p.sync(0.5);                                 // < 3 s après la précédente : bloc manuel pas encore validé
  assert.strictEqual(p.rolls, 0);
  p.sync(4);
  assert.strictEqual(p.rolls, 1, 'le jet n\'est pas perdu');
  p.sync(4); p.handBreak('pierre'); p.sync(4);
  assert.strictEqual(p.rolls, 1);
});

test('même légendaire déclaré aussi « fini à la main » par le client : un seul jet ; un autre fini à la main : le sien en plus', () => {
  const p = player();
  p.start(); p.hold(); const b = p.brk(); p.applyBreak(b.ranked);
  p.handBy.diamant = 1; p.hand++;              // client modifié : le bloc de la Rage déclaré aussi fini à la main
  for (let i = 0; i < 3; i++) p.handBreak('pierre');
  p.sync(5);
  assert.strictEqual(p.rolls, 1);
  const q = player();
  q.start(); q.hold(); q.applyBreak(q.brk().ranked); q.handBreak('emeraude'); q.clicks += 60;
  q.sync(12);
  assert.strictEqual(q.rolls, 2, 'deux blocs distincts = deux jets');
});

test('chaque légendaire publié compte à sa profondeur ; autre matériau, type trop profond ou non publié : jamais', () => {
  const types = new Map(require('../server/blockCatalog').getPublished().types.map(t => [t.id, t]));
  const roll = (m, depth) => {
    const p = player(depth); p.block = m;
    p.start(); p.hold(); p.applyBreak(p.brk().ranked); p.sync(5);
    return p.rolls;
  };
  const mats = creatures.dropMaterials(), pub = mats.filter(m => types.has(m));
  assert.ok(pub.includes('diamant') && pub.includes('emeraude'), pub.join());
  for (const m of pub) {
    const min = types.get(m).minDepth;
    assert.strictEqual(roll(m, Math.max(300, min)), 1, m);
    if (min > 250) assert.strictEqual(roll(m, min - 1), 0, `${m} déclaré trop tôt`);
  }
  for (const m of mats.filter(x => !types.has(x))) assert.strictEqual(roll(m, 5000), 0, `${m} non publié`);
  assert.strictEqual(roll('pierre', 300), 0);
});

test('exclus : potions I/II/III (classées depuis le 26/12, ou non par réglage), extension VIP, rune, bombe', () => {
  for (const [item, ranked] of [['rage_1', true], ['rage_2', true], ['rage_3', true], ['rage_1', false]]) {
    rage.updateSettings({ potionsRanked: ranked });
    const p = player(); p.start(item); p.hold(); p.applyBreak(p.brk().ranked); p.sync(5); p.handBreak('pierre'); p.sync(5);
    assert.strictEqual(p.rolls, 0, `${item} classée=${ranked}`);
  }
  rage.updateSettings({ potionsRanked: true });
  // Extension VIP : session de 45 s dont 30 s communes ; destruction à 33 s
  const v = player(); v.start();
  conn().prepare('INSERT INTO rage_sessions (user_id, source, started_ms, ends_ms, ranked_until_ms, vip, request_id) VALUES (?, ?, ?, ?, ?, 1, ?)')
    .run(v.uid, 'gauge', v.now, v.now + 45_000, v.now + 30_000, rid());
  v.now += 30_000; v.hold(); const vb = v.brk(); assert.strictEqual(vb.ranked, false);
  v.applyBreak(vb.ranked); v.sync(5); v.handBreak('pierre'); v.sync(5);
  assert.strictEqual(v.rolls, 0, 'extension VIP');
  // Bloc transformé en diamant par une rune
  const r = player(); r.extra = { nature: 'pierre', runeId: 'rune_diamant' };
  r.start(); r.hold(); r.applyBreak(r.brk().ranked); r.sync(5);
  assert.strictEqual(r.rolls, 0, 'rune');
  // Bombe : bloc déjà détruit → la Rage est refusée, aucune ligne
  const b = player(); b.start(); b.hold();
  const cols = conn().prepare('PRAGMA table_info(bomb_uses)').all().filter(c => c.notnull && c.dflt_value == null && !c.pk).map(c => c.name);
  const known = { scope: 'real', user_id: b.uid, seed: 777 + b.uid, seq: b.seq, depth: b.depth, block_id: 'diamant', request_id: rid(), min_hp: 1 };
  const all = [...new Set([...Object.keys(known).filter(k => conn().prepare('PRAGMA table_info(bomb_uses)').all().some(c => c.name === k)), ...cols])];
  conn().prepare(`INSERT INTO bomb_uses (${all.join(',')}) VALUES (${all.map(() => '?').join(',')})`).run(...all.map(k => known[k] ?? 1));
  err(() => b.brk(), 'already_broken');
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM rage_breaks WHERE user_id = ?').get(b.uid).n, 0);
});

test('potion classée : +1 bloc au classement, +1 m, matériau une fois, 0 œuf même déclaré « fini à la main » ; la Rage naturelle suivante garde son jet', () => {
  const row = uid => conn().prepare('SELECT effective_manual_blocks b, max_depth d FROM season_rankings WHERE user_id = ? AND season_id = ?').get(uid, seasonId);
  const p = player(); p.rand = 0; const r0 = row(p.uid), clicks = p.clicks;
  p.start('rage_1'); p.hold(); const b = p.brk(); assert.strictEqual(b.ranked, true);
  p.sync(0.2);                                 // sauvegarde périodique avant que le client applique la destruction
  p.applyBreak(b.ranked);
  p.handBy.diamant = 1; p.hand++;              // client modifié
  p.sync(5); p.sync(5);
  const r1 = row(p.uid);
  assert.strictEqual(r1.b, r0.b + 1); assert.strictEqual(r1.d, r0.d + 1); assert.strictEqual(p.clicks, clicks, 'aucun clic fictif');
  assert.strictEqual(p.mined.diamant, 1);
  assert.strictEqual(p.rolls, 0, 'aucun jet pour une potion');
  p.handBreak('pierre'); p.sync(5); assert.strictEqual(p.rolls, 0);
  p.rand = 0.99; p.now += 60_000; p.block = 'emeraude';
  p.start(); p.hold(); p.applyBreak(p.brk().ranked); p.sync(5);
  assert.strictEqual(p.rolls, 1, 'Rage naturelle : son jet');
  const q = player();                          // potion + légendaire vraiment fini à la main dans le même envoi : un jet, celui de la main
  q.start('rage_2'); q.hold(); q.applyBreak(q.brk().ranked); q.handBreak('emeraude'); q.sync(6);
  assert.strictEqual(q.rolls, 1);
});

test('maintien trop court, expiration, autre appareil : aucune destruction, aucun jet ; rejeu de la requête : un seul jet', () => {
  const s = player(); s.start(); s.hold(); s.now -= 100; err(() => s.brk(), 'hold_short');
  s.now += 40_000; err(() => s.brk(), 'expired');
  s.sync(5); assert.strictEqual(s.rolls, 0);
  const o = player(); o.start(); o.hold();
  err(() => rage.breakBlock(o.uid, { seq: o.seq, depth: o.depth, requestId: rid() }, { nowMs: o.now + 3000, mayWrite: () => false }), 'not_controller');
  const p = player(); const req = rid();
  p.start(); p.hold(); const b1 = p.brk(req);
  const again = rage.breakBlock(p.uid, { seq: p.seq, depth: p.depth, requestId: req }, { nowMs: p.now + 500 });
  assert.ok(again.duplicate); assert.strictEqual(again.break.id, b1.id);
  p.write(); err(() => rage.breakBlock(p.uid, { seq: p.seq, depth: p.depth, requestId: rid() }, { nowMs: p.now + 600 }), 'already_broken');
  p.applyBreak(b1.ranked); p.sync(5); p.sync(0); p.sync(5);
  assert.strictEqual(p.rolls, 1);
});

test('palier : un légendaire à 249 m ne donne aucun jet, à 250 m un jet', () => {
  for (const [d, want] of [[249, 0], [250, 1]]) {
    const p = player(d);
    p.start(); p.hold(); p.applyBreak(p.brk().ranked); p.sync(5);
    assert.strictEqual(p.rolls, want, `${d} m`);
  }
});

test('potions jamais achetables : origines possibles = palier, atelier d\'alchimie (#228) ou outil admin, aucun autre module ne crédite le stock', () => {
  const u = player().uid;
  for (const kind of ['buy', 'shop', 'vip', 'trade', 'chest', 'craft']) {
    assert.throws(() => conn().prepare('INSERT INTO potion_ledger (user_id, item, delta, qty_after, kind, ref) VALUES (?, ?, 1, 1, ?, ?)').run(u, 'rage_1', kind, `${kind}:1`), /CHECK/);
  }
  const files = fs.readdirSync(path.join(ROOT, 'server')).filter(f => f.endsWith('.js') && f !== 'rage.js');
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'server', f), 'utf8'), /potion_stock|potion_ledger/, f);
  assert.deepStrictEqual(files.filter(f => /addCrafted/.test(fs.readFileSync(path.join(ROOT, 'server', f), 'utf8'))), ['ragePotionCraft.js'], 'un seul autre producteur : la fabrication, sans monnaie');
  const routes = fs.readFileSync(path.join(ROOT, 'server', 'rageRoutes.js'), 'utf8');
  assert.doesNotMatch(routes, /buy|purchase|price|sell/i);
  assert.match(routes, /app\.post\('\/api\/admin\/rage\/grant', requireAdmin/);
});
