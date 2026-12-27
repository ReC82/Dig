/**
 * #118 (26/12/2026) — Réconciliation profondeur / blocs manuels validés de S52.
 *
 * Défauts prouvés sur la production (lecture seule) et rejoués ici avec les fenêtres réelles, anonymisées :
 *  1. la réduction « proportionnelle » de l'anti-autoclic (#10) arrondissait vers 0 : un bloc entier perdu dès
 *     8,02 clics/s pour un seuil de 8 (les 15 blocs non validés de S52, au lieu de moins d'un bloc) ;
 *  2. un bloc mixte fini par l'Auto-Dig dans la sauvegarde suivante laissait la profondeur classée 1 m derrière le jeu ;
 *  3. les bombes / potions / clés manquaient à la réconciliation de la fiche admin.
 * Lancer : node --test test/block-reconciliation-118.test.js
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-118b-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const db      = require('../server/db');
const seasons = require('../server/seasons');
const antibot = require('../server/antibot');

const CFG = { max_effective_cps: '8', anti_autoclick_enabled: 'true', manual_block_rule: 'any_hit' };
const T0 = Date.UTC(2026, 11, 26, 9, 0, 0);
let n = 0;
const user = () => Number(db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`rec_${++n}`, 'x').lastInsertRowid);

test.before(() => { db.initDb(); require('../server/bombs').init(); });
test.after(() => { db.getDb().close(); fs.rmSync(dir, { recursive: true, force: true }); });

/** Rejoue des fenêtres [secondes, clics, blocs] ; retourne le total validé et les actions. */
function replay(windows, { cfg = CFG, sid = 990001, uid = user() } = {}) {
  let clicks = 10, blocks = 1, t = T0;
  let r = seasons.processAntiCheat(uid, sid, { manualClicks: clicks, manualBlocks: blocks }, cfg, 'x', t);
  const actions = [];
  for (const [secs, c, b] of windows) {
    clicks += c; blocks += b; t = Math.floor(t / 1000) * 1000 + secs * 1000;   // référence serveur à la seconde
    r = seasons.processAntiCheat(uid, sid, { manualClicks: clicks, manualBlocks: blocks }, cfg, 'x', t);
    actions.push(r.action);
  }
  return { uid, validated: r.effectiveManualBlocks - 1, declared: blocks - 1, actions };
}

test('fenêtres réelles à 8,0–9,3 clics/s, un bloc chacune : 13 perdus avant, moins d\'un bloc maintenant', () => {
  // [durée, clics] des 13 fenêtres « reduced » à 0 bloc accepté d'un joueur de S52
  const real = [[12.67, 102], [12.24, 105], [12.36, 115], [12.89, 113], [13.01, 108], [12.51, 112], [12.22, 98],
    [12.39, 105], [12.61, 107], [12.48, 104], [12.49, 104], [12.84, 103], [12.86, 103]];
  const r = replay(real.map(([s, c]) => [s, c, 1]));
  assert.ok(r.actions.every(a => a === 'reduced'), 'toujours signalé : contrôle inchangé');
  // ≈ 0,64 bloc retiré par la proportion : 12 crédités, fraction restante < 1 en attente
  assert.strictEqual(r.validated, 12);
});

test('la réduction reste proportionnelle : jamais plus que blocs × seuil / cadence', () => {
  for (const [cps, ratio] of [[10, 0.8], [12, 8 / 12], [16, 0.5], [32, 0.25], [200, 0.1]]) {
    const r = replay(Array.from({ length: 60 }, () => [12, cps * 12, 1]));
    assert.ok(r.validated <= 60 * ratio + 1e-6, `${cps}/s : ${r.validated}`);
    assert.ok(r.validated >= 60 * ratio - 1.001, `${cps}/s : ${r.validated}`);
  }
});

test('plafond cadence × fenêtre et refus « plus de blocs que de clics » inchangés', () => {
  const flood = replay([[3, 3000, 3000]]);
  assert.ok(flood.validated <= 24, String(flood.validated));
  const noClick = replay([[12, 0, 50]]);
  assert.deepStrictEqual([noClick.validated, noClick.actions[0]], [1, 'rejected']);   // au plus le clic reporté (#118)
  // La fraction reportée ne crédite jamais un bloc sans bloc déclaré
  const idle = replay([[12, 98, 1], [12, 110, 0], [12, 110, 0], [12, 20, 0]]);
  assert.ok(idle.validated <= 1);
});

test('fraction reportée : remise à 0 au changement de saison, conservée sinon', () => {
  const uid = user();
  replay([[12, 100, 1]], { uid, sid: 990010 });
  const rest = () => db.getDb().prepare('SELECT accept_rest AS r FROM player_click_tracking WHERE user_id = ?').get(uid).r;
  assert.ok(rest() > 0.9 && rest() < 1);
  db.upsertClickTracking(uid, 990010, 110, 2, '2026-12-26 09:00:12', 1);   // appel sans fraction (défi résolu)
  assert.ok(rest() > 0.9);
  seasons.processAntiCheat(uid, 990011, { manualClicks: 0, manualBlocks: 0 }, CFG, 'x', T0 + 9e6);
  assert.strictEqual(rest(), 0);
});

test('bloc de Rage classé (sans clic) : jamais réduit par la cadence des clics de la fenêtre', () => {
  const rage = require('../server/rage');
  const orig = rage.rankCredit;
  try {
    rage.rankCredit = () => 1;
    // 1 bloc de Rage + 96 × 1,25 clics rapides sans autre bloc
    assert.strictEqual(replay([[12, 120, 1]]).validated, 1);
    rage.rankCredit = () => 0;
    assert.strictEqual(replay([[12, 120, 1]]).validated, 0);
  } finally { rage.rankCredit = orig; }
});

// ── Chaîne complète d'une sauvegarde : client → validation → ligne publique ──────────────────────────────

const row = (sid, uid) => db.getPlayerSeasonEntry(sid, uid);

test('bloc mixte à cheval sur deux sauvegardes : +1 manuel ET +1 m aussitôt, une seule fois ; auto pur : 0 manuel, +1 m', () => {
  db.setAdminConfig('manual_block_rule', 'any_hit');
  const s = seasons.checkAndRotateSeason(new Date()) ?? db.getActiveSeason();
  const sid = (db.getActiveSeason() ?? s).id;
  const uid = user();
  const start = Date.now();
  let i = 0;
  const save = (maxDepth, manualClicks, manualBlocks, autoBlocks = 0) => {
    seasons.syncPlayerRanking(uid, { seasonId: sid, maxDepth, manualClicks, manualBlocks, autoBlocks, suspiciousScore: 0 }, { nowMs: start + 12_000 * i++ });
    const e = row(sid, uid);
    return e && [e.max_depth, e.effective_manual_blocks, e.auto_blocks];
  };
  save(1, 0, 0);
  assert.deepStrictEqual(save(11, 60, 10), [11, 10, 0], '10 blocs manuels');
  assert.deepStrictEqual(save(11, 63, 10), [11, 10, 0], '3 coups sur le bloc en cours');
  assert.deepStrictEqual(save(12, 63, 11), [12, 11, 0], 'l\'Auto-Dig finit : +1 m et +1 manuel sans attendre un clic');
  assert.deepStrictEqual(save(12, 63, 11), [12, 11, 0], 'même sauvegarde rejouée : aucun double crédit');
  assert.deepStrictEqual(save(13, 63, 11, 1), [13, 11, 1], 'bloc 100 % Auto-Dig : +1 m, 0 manuel');
  assert.deepStrictEqual(save(20, 63, 18, 1), [14, 12, 1], 'blocs sans clic forgés : au plus un par fenêtre');
  // Ligne publique, carte du joueur et base : même valeur
  const line = seasons.buildCurrentSeasonResponse(uid);
  assert.ok(JSON.stringify(line).includes('"manualBlocks":12'));
});

test('last_hit : profondeur classée inchangée (aucun mètre reporté)', () => {
  db.setAdminConfig('manual_block_rule', 'last_hit');
  const sid = db.getActiveSeason().id, uid = user(), start = Date.now();
  const cfg = db.getAdminConfig();
  const st = (d, c, b) => ({ seasonId: sid, maxDepth: d, manualClicks: c, manualBlocks: b, autoBlocks: 0 });
  seasons.syncPlayerRanking(uid, st(1, 0, 0), { nowMs: start });
  seasons.syncPlayerRanking(uid, st(6, 40, 5), { nowMs: start + 12_000 });
  seasons.syncPlayerRanking(uid, st(6, 42, 5), { nowMs: start + 24_000 });
  assert.strictEqual(seasons.validateDepth(uid, sid, st(7, 42, 6), cfg, 'x', start + 36_000).acceptedDepth, 6);
  db.setAdminConfig('manual_block_rule', 'any_hit');
});

// ── Preuve prospective et fiche admin ───────────────────────────────────────────────────────────────────

test('échantillon : blocs finis par une tape trop rapide, et ceux déjà touchés par un coup valide', () => {
  const uid = user(), sid = db.getActiveSeason().id;
  antibot.recordSaveSample(uid, sid, { reportedDepth: 5, acceptedDepth: 5, seasonStats: { manualClicks: 9, manualBlocks: 1, suspiciousBlocks: 3, suspiciousValidBlocks: 2 } });
  antibot.recordSaveSample(uid, sid, { reportedDepth: 5, acceptedDepth: 5, seasonStats: { manualClicks: 9, manualBlocks: 1 } });   // ancien client
  const rows = db.getDb().prepare('SELECT suspicious_blocks AS s, suspicious_valid_blocks AS v FROM antibot_save_samples WHERE user_id = ? ORDER BY id').all(uid);
  assert.deepStrictEqual(rows, [{ s: 3, v: 2 }, { s: null, v: null }]);
  assert.deepStrictEqual(antibot.forgedCounters({ suspiciousValidBlocks: -1 }), ['suspiciousValidBlocks']);
});

test('client : la mesure n\'ajoute aucun bloc manuel et suit la sauvegarde et les remises à zéro', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8');
  const main = read('main.js');
  const d = main.slice(main.indexOf('function handleBlockDestroyed('), main.indexOf('const { reward: baseReward'));
  assert.match(d, /else if \(isSuspicious\) \{[\s\S]*if \(Blocks\.current\.handHit\) GameState\.seasonStats\.suspiciousValidBlocks/);
  assert.strictEqual((d.match(/manualBlocks\+\+/g) || []).length, 1);
  for (const src of [main, read('save.js')]) assert.match(src, /suspiciousBlocks: 0, suspiciousValidBlocks: 0, fastManualBlocks: 0, fastOnlyBlocks: 0,/);
  for (const k of ['fastManualBlocks', 'fastOnlyBlocks']) assert.match(read('save.js'), new RegExp(`${k}\\s*= ss\\.${k}\\s*\\?\\? 0`));
  assert.match(read('save.js'), /suspiciousValidBlocks = ss\.suspiciousValidBlocks \?\? 0/);
});

test('fiche admin : bombes comptées dans la saison, validés distincts des déclarés', () => {
  const uid = user(), sid = db.getActiveSeason().id;
  const ins = db.getDb().prepare(`INSERT INTO bomb_uses (scope, user_id, item, block_id, seed, seq, depth, season_id, stock_after, request_id)
    VALUES (?, ?, 'petard_terre', 'pierre', 7, ?, 5, ?, 0, ?)`);
  ins.run('real', uid, 1, sid, `real-${uid}-1`); ins.run('real', uid, 2, sid, `real-${uid}-2`); ins.run('sandbox', uid, 3, sid, `sand-${uid}-3`);
  db.getDb().prepare('INSERT INTO user_saves (user_id, data, version) VALUES (?, ?, 1)').run(uid, JSON.stringify({ depth: 13,
    stats: { blocksDestroyed: 30 }, seasonStats: { seasonId: sid, maxDepth: 13, manualBlocks: 6, autoBlocks: 1, suspiciousBlocks: 3, suspiciousValidBlocks: 2 } }));
  const o = antibot.playerReport(uid, { config: db.getAdminConfig() }).blockOrigin;
  assert.strictEqual(o.special, 2);
  assert.strictEqual(o.season, 12);
  assert.strictEqual(o.season, o.seasonDepthBlocks, 'chaque mètre de la saison est attribué');
  assert.strictEqual(o.suspiciousValid, 2);
  assert.strictEqual(o.outsideSeason, 18);
});
