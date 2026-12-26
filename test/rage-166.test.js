/**
 * Mode Rage + potions Rage I/II/III (#166). Base temporaire, modules (pas de HTTP) :
 * jauge (écart borné, plafond, pas de recharge en Rage), activation (jauge pleine, idempotence, refus si active),
 * maintien serveur 3 s (2,9 s refusé), expiration, bloc changé, bloc déjà détruit (Rage / bombe), duel/anti-bot,
 * potions (stock, jauge intacte, non classées), paliers rétroactifs 0/1/2/3 une seule fois, classement (allocation
 * consommée une fois par processAntiCheat), crédit anti-bot mètre + PV une fois, accès off/privé/public.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-rage-166-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db       = require('../server/db');
const previews = require('../server/previews');
const seasons  = require('../server/seasons');
const pvp      = require('../server/pvpDuels');
const bombs    = require('../server/bombs');
const rage     = require('../server/rage');

const KEY = 'rage';
let n = 0;
const newUser = () => Number(db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`rage_user_${++n}`, 'x').lastInsertRowid);
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const SEED = 987654321;
function save(uid, { block = 'pierre', seq = 40, depth = 30, hp = 500, hits = 0, festiveId } = {}) {
  db.upsertUserSave(uid, JSON.stringify({ coinsCents: 1000, walletV: 2, depth, blockSeed: SEED, blockSeq: seq,
    block: block ? { name: `block.${block}`, hp, maxHp: 900, reward: 10, depth, seq, ...(festiveId ? { festiveId } : {}) } : null,
    stats: { rageHits: hits, minedByType: {} } }));
}
const T0 = 1_800_000_000_000;
function fillGauge(uid, t = T0) {
  save(uid, { hits: 0 }); rage.onSave(uid, JSON.parse(db.getUserSave(uid).data), { nowMs: t });
  let hits = 0, now = t;
  while ((rage.playerView(uid, { nowMs: now }).gauge) < rage.settings().threshold) {
    now += 60_000; hits += 600;
    save(uid, { hits }); rage.onSave(uid, JSON.parse(db.getUserSave(uid).data), { nowMs: now });
  }
  return now;
}

test.before(() => {
  db.initDb(); previews.init(); pvp.init(); bombs.init(); rage.init();
  seasons.checkAndRotateSeason();
  previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: 'test #166' });
  previews.updateSettings('rage_potions', { mode: 'public', go: 'GO', note: 'test #166' });
});

test('accès : off → 404 ; privé → seulement les comptes listés (réel) ; invité refusé', () => {
  const a = newUser(), b = newUser();
  previews.updateSettings(KEY, { mode: 'private', privateAccounts: [db.getUserById(a).username] });
  assert.ok(rage.access(a)); assert.strictEqual(rage.access(b), null); assert.strictEqual(rage.access(0), null);
  err(() => rage.playerView(b), 'preview_off');
  previews.updateSettings(KEY, { mode: 'off' });
  err(() => rage.playerView(a), 'preview_off');
  previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: 'test #166' });
});

test('jauge : premier passage sans rétro-crédit, écart borné par la cadence, plafond, pas de recharge en Rage', () => {
  const u = newUser();
  save(u, { hits: 5000 }); rage.onSave(u, { stats: { rageHits: 5000 } }, { nowMs: T0 });
  assert.strictEqual(rage.playerView(u, { nowMs: T0 }).gauge, 0, 'aucun rétro-crédit');
  rage.onSave(u, { stats: { rageHits: 5400 } }, { nowMs: T0 + 10_000 });   // 400 frappes en 10 s > 10 CPS
  const g1 = rage.playerView(u, { nowMs: T0 }).gauge;
  const cps = parseFloat(db.getAdminConfig().max_effective_cps) || 10;
  assert.strictEqual(g1, Math.floor(cps * 10) + 1, 'borné à max_effective_cps × 10 s + 1');
  rage.onSave(u, { stats: { rageHits: 100 } }, { nowMs: T0 + 20_000 });     // compteur revenu en arrière : rebase
  assert.strictEqual(rage.playerView(u, { nowMs: T0 }).gauge, g1);
  rage.onSave(u, { stats: { rageHits: 99_999 } }, { nowMs: T0 + 3_600_000 });
  assert.strictEqual(rage.playerView(u, { nowMs: T0 }).gauge, 500, 'plafond = seuil');
  const r = rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: T0 + 3_600_000 });
  assert.strictEqual(r.gauge, 0);
  rage.onSave(u, { stats: { rageHits: 100_200 } }, { nowMs: T0 + 3_610_000 });
  assert.strictEqual(rage.playerView(u, { nowMs: T0 + 3_610_000 }).gauge, 0, 'pas de recharge pendant la Rage');
});

test('activation : jauge non pleine refusée, idempotente, refus sans consommation si une Rage est active', () => {
  const u = newUser();
  save(u); rage.onSave(u, { stats: { rageHits: 0 } }, { nowMs: T0 });
  err(() => rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: T0 }), 'gauge_not_full');
  const t = fillGauge(u, T0);
  const req = rid();
  const a = rage.activate(u, { source: 'gauge', requestId: req }, { nowMs: t });
  assert.strictEqual(a.active.endsMs - a.active.startedMs, 30_000);
  assert.ok(a.active.ranked);
  const again = rage.activate(u, { source: 'gauge', requestId: req }, { nowMs: t + 10 });
  assert.ok(again.duplicate);
  db.getDb().prepare('INSERT INTO potion_stock (user_id, item, qty) VALUES (?, ?, 1)').run(u, 'rage_1');
  err(() => rage.activate(u, { source: 'potion', item: 'rage_1', requestId: rid() }, { nowMs: t + 1000 }), 'already_active');
  assert.strictEqual(rage.stockOf(u).rage_1, 1, 'potion non consommée');
  err(() => rage.activate(u, { source: 'gauge', requestId: rid() }, { mayWrite: () => false, nowMs: t + 40_000 }), 'not_controller');
});

test('maintien : 3 s serveur exigées (2,9 s refusé), un seul bloc par maintien, bloc changé/expiré/déjà détruit refusés', () => {
  const u = newUser();
  const t = fillGauge(u, T0);
  save(u, { seq: 40, depth: 30 });
  err(() => rage.holdStart(u, { seq: 40, depth: 30 }, { nowMs: t }), 'not_active');
  rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: t });
  rage.holdStart(u, { seq: 40, depth: 30 }, { nowMs: t + 100 });
  err(() => rage.breakBlock(u, { seq: 40, depth: 30, requestId: rid() }, { nowMs: t + 100 + 2900 }), 'hold_short');
  const req = rid();
  const b = rage.breakBlock(u, { seq: 40, depth: 30, requestId: req }, { nowMs: t + 100 + 3000 });
  assert.strictEqual(b.break.ranked, true);
  assert.ok(rage.breakBlock(u, { seq: 40, depth: 30, requestId: req }, { nowMs: t + 3200 }).duplicate, 'rejeu idempotent');
  err(() => rage.breakBlock(u, { seq: 40, depth: 30, requestId: rid() }, { nowMs: t + 3300 }), 'already_broken');
  save(u, { seq: 41, depth: 31 });
  err(() => rage.breakBlock(u, { seq: 41, depth: 31, requestId: rid() }, { nowMs: t + 7000 }), 'no_hold');   // relâchement obligatoire
  rage.holdStart(u, { seq: 41, depth: 31 }, { nowMs: t + 7000 });
  save(u, { seq: 42, depth: 32 });   // bloc changé (Auto-Dig) pendant le maintien
  err(() => rage.breakBlock(u, { seq: 42, depth: 32, requestId: rid() }, { nowMs: t + 10_500 }), 'no_hold');
  err(() => rage.breakBlock(u, { seq: 41, depth: 31, requestId: rid() }, { nowMs: t + 10_500 }), 'block_mismatch');
  rage.holdStart(u, { seq: 42, depth: 32 }, { nowMs: t + 28_000 });
  err(() => rage.breakBlock(u, { seq: 42, depth: 32, requestId: rid() }, { nowMs: t + 31_000 }), 'expired');   // terminé après expiration
  // coffre accepté, bloc festif refusé
  const v = newUser(); const tv = fillGauge(v, T0);
  rage.activate(v, { source: 'gauge', requestId: rid() }, { nowMs: tv });
  save(v, { block: 'coffre_commun', seq: 9, depth: 9 });
  rage.holdStart(v, { seq: 9, depth: 9 }, { nowMs: tv });
  assert.strictEqual(rage.breakBlock(v, { seq: 9, depth: 9, requestId: rid() }, { nowMs: tv + 3000 }).break.blockId, 'coffre_commun');
  save(v, { block: 'pierre', seq: 10, depth: 10, festiveId: 'f1' });
  err(() => rage.holdStart(v, { seq: 10, depth: 10 }, { nowMs: tv + 4000 }), 'not_allowed');
  // bloc déjà bombardé
  save(v, { seq: 11, depth: 11 });
  db.getDb().prepare(`INSERT INTO bomb_uses (scope, user_id, item, block_id, seed, seq, depth, stock_after, request_id)
    VALUES ('real', ?, 'bombe_roche', 'pierre', ?, 11, 11, 0, ?)`).run(v, SEED, rid());
  err(() => rage.holdStart(v, { seq: 11, depth: 11 }, { nowMs: tv + 5000 }), 'already_broken');
});

test('duel PvP / vérification anti-bot : maintien refusé', () => {
  const u = newUser(); const t = fillGauge(u, T0);
  rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: t });
  save(u);
  const orig = pvp.roundInPlay;
  pvp.roundInPlay = () => ({ id: 1 });
  try { err(() => rage.holdStart(u, { seq: 40, depth: 30 }, { nowMs: t }), 'pvp_busy'); }
  finally { pvp.roundInPlay = orig; }
});

test('potions : stock débité une fois, jauge intacte, durée par niveau, destruction classée une fois (26/12)', () => {
  const u = newUser();
  save(u); rage.onSave(u, { stats: { rageHits: 0 } }, { nowMs: T0 });
  rage.onSave(u, { stats: { rageHits: 200 } }, { nowMs: T0 + 60_000 });
  db.getDb().prepare('INSERT INTO potion_stock (user_id, item, qty) VALUES (?, ?, 2)').run(u, 'rage_3');
  err(() => rage.activate(u, { source: 'potion', item: 'rage_2', requestId: rid() }, { nowMs: T0 + 60_000 }), 'no_potion');
  const a = rage.activate(u, { source: 'potion', item: 'rage_3', requestId: rid() }, { nowMs: T0 + 60_000 });
  assert.strictEqual(a.active.endsMs - a.active.startedMs, 90_000);
  assert.strictEqual(a.gauge, 200, 'jauge non vidée');
  assert.strictEqual(rage.stockOf(u).rage_3, 1);
  rage.holdStart(u, { seq: 40, depth: 30 }, { nowMs: T0 + 61_000 });
  const b = rage.breakBlock(u, { seq: 40, depth: 30, requestId: rid() }, { nowMs: T0 + 64_000 });
  assert.strictEqual(b.break.ranked, true);
  assert.ok(a.active.ranked && a.active.source === 'potion');
  const sid = db.getActiveSeason().id;
  assert.strictEqual(rage.rankCredit(u, sid), 1); assert.strictEqual(rage.rankCredit(u, sid), 0, 'jamais deux fois');
  // Réglage du panel : potions hors classement, fixé à l'activation
  rage.updateSettings({ potionsRanked: false });
  const v = newUser(); save(v);
  db.getDb().prepare('INSERT INTO potion_stock (user_id, item, qty) VALUES (?, ?, 1)').run(v, 'rage_1');
  assert.strictEqual(rage.activate(v, { source: 'potion', item: 'rage_1', requestId: rid() }, { nowMs: T0 }).active.ranked, false);
  rage.updateSettings({ potionsRanked: true });
  rage.holdStart(v, { seq: 40, depth: 30 }, { nowMs: T0 });
  assert.strictEqual(rage.breakBlock(v, { seq: 40, depth: 30, requestId: rid() }, { nowMs: T0 + 3000 }).break.ranked, false);
  assert.strictEqual(rage.rankCredit(v, sid), 0);
});

test('paliers de profondeur : 0/1/2/3 selon la preuve serveur, rétroactifs, une seule fois', () => {
  const season = db.getActiveSeason() ?? (() => { seasons.checkAndRotateSeason?.(); return db.getActiveSeason(); })();
  const sid = season?.id ?? 1;
  const mk = d => {
    const u = newUser();
    if (d > 0) db.getDb().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, ?)').run(sid, u, d);
    return u;
  };
  const tiers = u => rage.playerView(u).milestones.map(m => m.tier);
  assert.deepStrictEqual(tiers(mk(99)), []);
  assert.deepStrictEqual(tiers(mk(100)), [1]);
  assert.deepStrictEqual(tiers(mk(260)), [1, 2]);
  const deep = mk(812);
  assert.deepStrictEqual(rage.grantMilestones(deep).map(g => g.item), ['rage_1', 'rage_2', 'rage_3']);
  assert.deepStrictEqual(rage.grantMilestones(deep), [], 'jamais deux fois');
  rage.onSave(deep, { stats: { rageHits: 1 } });
  assert.deepStrictEqual(rage.stockOf(deep), { rage_1: 1, rage_2: 1, rage_3: 1 });
  // fermé → rien attribué ; compte non listé en privé → rien
  previews.updateSettings(KEY, { mode: 'off' });
  const closed = mk(600);
  assert.deepStrictEqual(rage.grantMilestones(closed), []);
  previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: 'test #166' });
  assert.strictEqual(rage.grantMilestones(closed).length, 3, 'attribué à l\'ouverture, sans duplication ensuite');
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM potion_ledger WHERE user_id = ? AND kind = 'milestone'").get(closed).n, 3);
});

test('classement : un bloc classé par destruction naturelle, consommé une fois ; crédit anti-bot mètre + PV une fois', () => {
  const u = newUser(); const t = fillGauge(u, T0);
  const sid = db.getActiveSeason().id;
  rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: t });
  save(u, { seq: 40, depth: 30 });
  rage.holdStart(u, { seq: 40, depth: 30 }, { nowMs: t });
  rage.breakBlock(u, { seq: 40, depth: 30, requestId: rid() }, { nowMs: t + 3000 });
  assert.strictEqual(rage.rankCredit(u, sid), 1);
  assert.strictEqual(rage.rankCredit(u, sid), 0, 'une seule fois');
  const c1 = rage.depthCredit(u, sid, 31);
  assert.strictEqual(c1.meters, 1); assert.ok(c1.minHp > 0);
  assert.strictEqual(rage.depthCredit(u, sid, 99).meters, 0);
  // processAntiCheat : un bloc sans clic accepté grâce à la Rage, refusé sans elle
  const v = newUser(); const tv = fillGauge(v, T0);
  const SID = db.getActiveSeason().id;
  const cfg = { max_effective_cps: '10', anti_autoclick_enabled: 'true', manual_block_rule: 'last_hit' };
  seasons.processAntiCheat(v, SID, { manualClicks: 100, manualBlocks: 10 }, cfg, 'v', tv);
  const r0 = seasons.processAntiCheat(v, SID, { manualClicks: 100, manualBlocks: 11 }, cfg, 'v', tv + 10_000);
  assert.strictEqual(r0.effectiveManualBlocks, 10, 'bloc sans clic refusé');
  rage.activate(v, { source: 'gauge', requestId: rid() }, { nowMs: tv + 10_000 });
  save(v, { seq: 50, depth: 40 });
  rage.holdStart(v, { seq: 50, depth: 40 }, { nowMs: tv + 10_000 });
  rage.breakBlock(v, { seq: 50, depth: 40, requestId: rid() }, { nowMs: tv + 13_000 });
  const r1 = seasons.processAntiCheat(v, SID, { manualClicks: 100, manualBlocks: 12 }, cfg, 'v', tv + 20_000);
  assert.strictEqual(r1.effectiveManualBlocks, 11, 'exactement un bloc Rage classé');
  const r2 = seasons.processAntiCheat(v, SID, { manualClicks: 100, manualBlocks: 13 }, cfg, 'v', tv + 30_000);
  assert.strictEqual(r2.effectiveManualBlocks, 11, 'pas de double score');
});

test('réglages : bornes, paliers ordonnés, journal ; décision propriétaire appliquée une fois', () => {
  err(() => rage.updateSettings({ threshold: 1 }), 'bad_value');
  err(() => rage.updateSettings({ milestone1: 300 }), 'bad_value');
  err(() => rage.updateSettings({ nope: 1 }), 'bad_key');
  const r = rage.updateSettings({ potion1Secs: 50 }, { actor: 't' });
  assert.ok(r.changed); assert.strictEqual(rage.settings().potion1Secs, 50);
  rage.updateSettings({ potion1Secs: 45 });
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM rage_audit WHERE action = 'settings'").get().n, 4);   // 2 ici + 2 au test des potions
});

test('outil de recette admin : potions et jauge pleine journalisées, bornes', () => {
  const u = newUser(); const name = db.getUserById(u).username;
  err(() => rage.adminGrant({ username: 'personne_x' }), 'no_user');
  err(() => rage.adminGrant({ username: name, item: 'rage_9', qty: 1 }), 'not_potion');
  err(() => rage.adminGrant({ username: name, item: 'rage_1', qty: 99 }), 'bad_qty');
  const r = rage.adminGrant({ username: name, item: 'rage_2', qty: 2, fillGauge: true }, { actor: 't' });
  assert.deepStrictEqual(r.owned, { rage_2: 2 }); assert.strictEqual(r.gauge, rage.settings().threshold);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM rage_audit WHERE action = 'admin_grant'").get().n, 1);
});
