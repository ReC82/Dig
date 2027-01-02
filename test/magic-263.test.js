/**
 * #263 — Magie du mineur : découverte, atelier, mana (débit et versement uniques), symbole jugé par le serveur, dégâts en % des PV max (#300),
 * relances tant qu'il reste du mana, blocs protégés, aucun bloc magique classé, crédit anti-triche unique, drapeau (propriétaire seul) et essai isolé pour tous.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-magic-263-'), 'unit.sqlite');
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const rage      = require('../server/rage');
const seasons   = require('../server/seasons');
const magic     = require('../server/magic');
const lab       = require('../server/magicTrial');
const G         = require('../public/js/spellGesture');
const UI        = require('../public/js/magic');

const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now, MIN = 60_000, STEPS = { steps: [1, 2, 3, 4] };
let clock = Date.parse('2026-12-31T09:00:00Z'), seq = 0;
const base = { coins: 9000, coinsCents: 900_000, coinSub: 0, walletV: 2, gems: 9, relicFragments: 5, depth: 200, damage: 23, blockSeed: 987654321 };
const block = (o = {}) => ({ name: 'block.pierre', hp: 5000, maxHp: 6000, reward: 10, depth: 200, seq: 40, ...o });
const save = (u, b = block(), o = {}) => db.upsertUserSave(u, JSON.stringify({ ...base, blockSeq: b.seq, depth: b.depth, block: b, stats: { rageHits: 0, minedByType: {} }, seasonStats: { manualBlocks: 100 }, ...o }));
function player({ depth = 200, name = `m263_${++seq}`, home = true, mana = null } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  save(u); for (const i of ['charbon', 'minerai_fer', 'pierre']) monuments.adjustStock('real', u, i, 60, { kind: 'exploration', ref: rid() });
  if (depth) c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, ?)').run(db.getActiveSeason().id, u, depth);
  if (home) {
    c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
    [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
    const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)"); b.run(u, 'maison', 12, 4, 4); b.run(u, 'atelier_arcanes', 16, 2, 2);
  }
  if (mana != null) c().prepare('INSERT INTO magic_players (user_id, found_ms, learned_ms, mana) VALUES (?, ?, ?, ?)').run(u, clock, clock, mana);
  return u;
}
const stock = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, i)?.qty ?? 0, mana = u => magic.playerView(u, clock).mana;
const coins = u => { const d = JSON.parse(db.getUserSave(u).data); return d.coinsCents / 100; };
const cast = (u, o = {}) => magic.cast(u, { seq: 40, depth: 200, gesture: STEPS, requestId: rid(), ...o }, { nowMs: clock });
const shown = u => village.playerView(u).catalog.find(t => t.id === 'atelier_arcanes')?.status === 'active';   // fermé : statut « hidden », comme les autres ateliers sous drapeau
/** Un refus ne change rien. */
function refused(u, fn, code) {
  const pic = () => JSON.stringify([db.getUserSave(u).data, ...['magic_players', 'mana_ledger', 'mana_batches', 'spell_casts', 'inventory_stock'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))]);
  const b = pic(); err(fn, code); assert.strictEqual(pic(), b, `${code} : rien de modifié`);
}

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/materialSale').init(); require('../server/gemLedger').init(); village.init(); require('../server/runes').init();
  require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init(); require('../server/forcePotion').init(); magic.init();
  seasons.checkAndRotateSeason();
  for (const k of ['inventory', 'village', 'rage']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #263' });
});
test.after(() => { Date.now = realNow; });

test('ouverture : prototype réel pour le propriétaire seul, une fois ; OFF du panel respecté, mana gardé', () => {
  const lody = player({ name: 'lody', mana: 7 }), std = player({ mana: 7 });
  assert.strictEqual(magic.open(lody), false); err(() => cast(lody), 'magic_off');
  assert.deepStrictEqual(magic.applyOpening().done, { mining_magic: 'private' }); assert.strictEqual(magic.applyOpening(), null);
  assert.deepStrictEqual([magic.open(lody), magic.open(std)], [true, false]); refused(std, () => cast(std), 'magic_off'); assert.strictEqual(village.playerView(std).magic, null);
  assert.ok(!shown(std), 'atelier invisible pour un compte ordinaire');
  previews.updateSettings('mining_magic', { mode: 'off' }); refused(lody, () => cast(lody), 'magic_off'); assert.strictEqual(village.playerView(lody).magic, null);
  assert.deepStrictEqual(magic.applyOpening({ ...magic.OPENING, id: 't-off' }).done, { mining_magic: 'inchangé (off)' });
  previews.updateSettings('mining_magic', { mode: 'public', go: 'GO', note: 'suite des tests' }); assert.strictEqual(mana(lody), 7);
});

test('fragment : profondeur prouvée, une fois ; atelier invisible avant', () => {
  const u = player({ depth: 149 }); refused(u, () => magic.find(u), 'magic_depth'); assert.strictEqual(magic.playerView(u).canFind, false);
  c().prepare('UPDATE season_rankings SET max_depth = 150 WHERE user_id = ?').run(u); assert.strictEqual(magic.playerView(u).canFind, true);
  assert.ok(!shown(u));
  assert.deepStrictEqual(magic.find(u), { duplicate: false }); assert.deepStrictEqual(magic.find(u), { duplicate: true }); assert.ok(shown(u));
});

test('apprendre puis fabriquer : débit exact, un lot, échéance exacte, versé une seule fois, réserve jamais dépassée', () => {
  const u = player(), op = (fn, b = {}) => fn(u, { requestId: rid(), ...b }); refused(u, () => op(magic.learn), 'arcane_required'); magic.find(u);
  refused(u, () => op(magic.brew), 'magic_unknown'); op(magic.learn); refused(u, () => op(magic.learn), 'magic_known');
  const M = village.playerView(u).magic, before = [coins(u), stock(u, 'charbon'), stock(u, 'minerai_fer')], req = rid(); assert.deepStrictEqual([M.mana, M.capacity, M.lot, M.minutes, M.cost.coins, M.cost.materials], [0, 20, 5, 15, 500, { charbon: 3, minerai_fer: 1 }]);
  refused(u, () => op(magic.brew, { version: M.version + 1 }), 'recipe_changed');
  magic.brew(u, { requestId: req, version: M.version }); magic.brew(u, { requestId: req, version: M.version });   // même clé : un seul débit
  assert.deepStrictEqual([coins(u), stock(u, 'charbon'), stock(u, 'minerai_fer')], [before[0] - 500, before[1] - 3, before[2] - 1]);
  refused(u, () => op(magic.brew), 'mana_busy'); clock += 15 * MIN - 1; refused(u, () => op(magic.collect), 'mana_wait'); clock += 1;
  const id = village.playerView(u).magic.job.id; op(magic.collect, { batchId: id }); refused(u, () => op(magic.collect, { batchId: id }), 'mana_empty'); assert.strictEqual(mana(u), 5);
  c().prepare('UPDATE magic_players SET mana = 16 WHERE user_id = ?').run(u); refused(u, () => op(magic.brew), 'mana_full');
  const poor = player({ mana: 0 }); monuments.adjustStock('real', poor, 'charbon', -58, { kind: 'exploration', ref: rid() }); refused(poor, () => magic.brew(poor, { requestId: rid() }), 'missing');
  assert.throws(() => c().prepare('UPDATE mana_ledger SET delta = 9').run(), /ajout seul/);
});

test('sort : 20 % des PV max, un débit, rejeu sans second effet, jamais plus que les PV restants', () => {
  const u = player({ mana: 20 }), req = rid(), a = cast(u, { requestId: req });
  assert.deepStrictEqual([a.duplicate, a.cast.damage, a.cast.hpAfter, mana(u)], [false, 1200, 3800, 15]);
  const b = cast(u, { requestId: req }); assert.deepStrictEqual([b.duplicate, b.cast.id, mana(u)], [true, a.cast.id, 15]); err(() => cast(u, { requestId: req, seq: 41 }), 'request_reused');
  refused(u, () => cast(u), 'spell_pending'); assert.strictEqual(magic.playerView(u, clock).pending.id, a.cast.id, 'sort payé pas encore visible : ni second débit, ni perte');
  save(u, block({ hp: 3800, magic: a.cast.id })); assert.strictEqual(magic.playerView(u, clock).pending, null, 'sort déjà visible : rien à reprendre');
  save(u, block({ seq: 42, hp: 50, maxHp: 1200 })); const k = cast(u, { seq: 42 }).cast; assert.deepStrictEqual([k.damage, k.hpAfter, mana(u)], [50, 0, 10]);
  save(u, block({ seq: 42, hp: 50, maxHp: 1200, magic: k.id })); refused(u, () => cast(u, { seq: 42 }), 'block_mismatch');   // bloc déjà fini par le sort
  save(u, block({ seq: 43 }), { damage: 1e9 }); assert.strictEqual(cast(u, { seq: 43 }).cast.damage, 1200, 'la pioche ne compte pas');
});

/** La page montre le sort reçu, puis sauvegarde. */
const land = (u, k, maxHp) => save(u, block({ seq: k.seq, depth: k.depth, hp: k.hpAfter, maxHp, magic: k.id }));
test('relances : 20 mana = quatre sorts de suite sur le même bloc, le cinquième refusé ; cas réel de 36 377 PV', () => {
  const u = player({ mana: 20 }), at = { seq: 77, depth: 955 }, max = 36377, got = []; save(u, block({ ...at, hp: max, maxHp: max }));
  for (let i = 0; i < 4; i++) { const k = cast(u, at).cast; got.push(k.damage); land(u, k, max); }
  assert.deepStrictEqual(got, [7275.4, 7275.4, 7275.4, 7275.4]); assert.strictEqual(mana(u), 0); assert.strictEqual(JSON.parse(db.getUserSave(u).data).block.hp, 7275.4); refused(u, () => cast(u, at), 'no_mana');
  // Crédit anti-triche : jamais plus que les PV de ce bloc, quel que soit le nombre de sorts ; aucun mètre sans sort mortel
  const full = require('../server/bombs').budgetHp(base.blockSeed, 77, 955), d = magic.depthCredit(u, db.getActiveSeason().id, 956, clock);
  assert.ok(d.minHp <= full.min + 1e-6 && d.exactHp <= (full.exact ?? full.min) + 1e-6 && d.meters === 0, JSON.stringify([d, full]));
  assert.strictEqual(magic.rankDebit(u, db.getActiveSeason().id, { depth: 956, manualBlocks: 101 }, clock), 1, 'quatre sorts, un seul bloc magique');
  // Cinq sorts jusqu'au bout : le dernier finit le bloc, un seul mètre, rien ne déborde
  const w = player({ mana: 30 }); save(w, block({ hp: 1000, maxHp: 1000 })); for (let i = 0; i < 5; i++) { const k = cast(w).cast; assert.strictEqual(k.hpAfter, 800 - 200 * i); if (k.hpAfter) land(w, k, 1000); }
  assert.deepStrictEqual([mana(w), magic.depthCredit(w, db.getActiveSeason().id, 201, clock).meters], [5, 1]);
  // Une sauvegarde qui rend des PV au bloc ne change rien au calcul
  const x = player({ mana: 10 }), k1 = cast(x).cast; save(x, block({ hp: 5900, magic: k1.id })); assert.strictEqual(cast(x).cast.hpAfter, 2600);
});

test('bloc touché avant la mise à jour et ancien index unique : relance permise, aucune ligne perdue, retour à l\'ancien code possible', () => {
  const u = player({ mana: 20 }), a = cast(u).cast; land(u, a, 6000);
  const rows = () => c().prepare('SELECT id, damage, hp_after FROM spell_casts ORDER BY id').all(), uniq = () => c().prepare('PRAGMA index_list(spell_casts)').all().find(i => i.name === 'idx_spell_casts_block').unique;
  // État d'avant #300 : un sort par bloc au plus, index unique
  c().exec('CREATE TEMP TABLE keep300 AS SELECT * FROM spell_casts'); c().exec('DELETE FROM spell_casts WHERE id NOT IN (SELECT MIN(id) FROM spell_casts GROUP BY user_id, seed, seq)');
  const old = 'CREATE UNIQUE INDEX IF NOT EXISTS idx_spell_casts_block ON spell_casts (user_id, seed, seq)'; c().exec(`DROP INDEX idx_spell_casts_block; ${old}`);
  const before = rows(); assert.strictEqual(uniq(), 1); magic.init(); magic.init(); assert.strictEqual(uniq(), 0); assert.deepStrictEqual(rows(), before);
  const b = cast(u).cast; assert.deepStrictEqual([b.damage, b.hpAfter, mana(u)], [1200, 2600, 10]);
  assert.doesNotThrow(() => c().exec(old), 'l\'ancien serveur redémarre malgré deux sorts sur un bloc'); assert.strictEqual(uniq(), 0);
  c().exec('INSERT OR IGNORE INTO spell_casts SELECT * FROM keep300; DROP TABLE keep300');
});

test('niveau du joueur (#160) : +0,25 point par niveau, 25 % au plus ; fermé = niveau 1', () => {
  const X = require('../server/playerXp'); X.init(); const u = player({ mana: 20 }), lv = n => c().prepare('INSERT INTO player_xp (user_id, level, created_ms) VALUES (?, ?, 0) ON CONFLICT(user_id) DO UPDATE SET level = excluded.level').run(u, n);
  lv(21); assert.deepStrictEqual(magic.playerView(u).spell, { id: 'breche', mana: 5, level: 1, pct: 20, maxPct: 25 }, 'niveaux fermés');
  previews.updateSettings('player_xp', { mode: 'public', go: 'GO', note: 'test #300' });
  for (const [n, pct] of [[1, 20], [2, 20.25], [10, 22.25], [15, 23.5], [21, 25], [60, 25]]) { lv(n); assert.deepStrictEqual([magic.playerView(u).spell.pct, village.playerView(u).magic.spell.pct], [pct, pct], `niveau ${n}`); }
  lv(10); const shown_ = G.damage({ pct: magic.playerView(u).spell.pct, maxHp: 6000, hp: 5000 }), k = cast(u).cast; assert.deepStrictEqual([shown_, k.damage], [1335, 1335], 'annoncé = retiré');
  assert.deepStrictEqual({ ...c().prepare('SELECT pct, player_level FROM spell_casts WHERE id = ?').get(k.id) }, { pct: 22.25, player_level: 10 }); previews.updateSettings('player_xp', { mode: 'off' });
});

test('refus sans débit : geste raté, bloc changé, protégé, Rage, autre appareil', () => {
  const u = player({ mana: 20 }), line = { points: Array.from({ length: 12 }, (_, i) => [i * 80, 500]) };
  for (const g of [undefined, {}, line, { steps: [1, 2, 4, 3] }, { points: 'x' }, { points: [[1, 2]] }]) refused(u, () => cast(u, { gesture: g }), 'bad_gesture');
  refused(u, () => cast(u, { seq: 39 }), 'block_mismatch'); refused(u, () => cast(u, { depth: 201 }), 'block_mismatch'); for (const s of [0, 1.5, '40', null]) refused(u, () => cast(u, { seq: s }), 'bad_block'); refused(u, () => cast(u, { requestId: 'x' }), 'bad_request_id');
  err(() => magic.cast(u, { seq: 40, depth: 200, gesture: STEPS, requestId: rid() }, { nowMs: clock, mayWrite: () => false }), 'not_controller');
  for (const id of ['coffre_bois', 'rubis', 'diamant', 'fer_meteorique', 'cristal_ancien']) { save(u, block({ name: `block.${id}` })); refused(u, () => cast(u), 'protected'); }
  save(u, block({ nature: 'block.charbon', runeId: 3 })); refused(u, () => cast(u), 'protected'); save(u);
  rage.adminGrant({ username: db.getUserById(u).username, fillGauge: true }); rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: clock }); refused(u, () => cast(u), 'rage_active');
});

test('jamais classé : Rage sur un bloc touché, bloc déclaré manuel retiré une fois, jeu normal inchangé', () => {
  const u = player({ mana: 20 }), sid = db.getActiveSeason().id, k = cast(u).cast; save(u, block({ hp: k.hpAfter, magic: k.id }));
  assert.strictEqual(magic.touched(u, base.blockSeed, 40), true); rage.adminGrant({ username: db.getUserById(u).username, fillGauge: true }); rage.activate(u, { source: 'gauge', requestId: rid() }, { nowMs: clock });
  rage.holdStart(u, { seq: 40, depth: 200 }, { nowMs: clock + 100 }); rage.breakBlock(u, { seq: 40, depth: 200, requestId: rid() }, { nowMs: clock + 3200 });
  const row = c().prepare('SELECT ranked, natural FROM rage_breaks WHERE user_id = ?').get(u); assert.deepStrictEqual({ ...row }, { ranked: 0, natural: 0 });
  assert.deepStrictEqual(magic.depthCredit(u, sid, 201, clock), { meters: 0, minHp: 0, exactHp: 0 }, 'PV déjà crédités par la Rage');
  const honest = player({ mana: 20 }), cheat = player({ mana: 20 }); for (const x of [honest, cheat]) { cast(x); assert.strictEqual(magic.rankDebit(x, sid, { depth: 200, manualBlocks: 100 }, clock), 0, 'bloc pas encore dépassé'); }
  assert.strictEqual(magic.rankDebit(honest, sid, { depth: 211, manualBlocks: 110 }, clock), 0, '11 m, 10 blocs à la main'); assert.strictEqual(magic.rankDebit(cheat, sid, { depth: 211, manualBlocks: 111 }, clock), 1); assert.strictEqual(magic.rankDebit(cheat, sid, { depth: 211, manualBlocks: 111 }, clock), 0, 'une seule fois');
});

test('anti-triche : un sort crédite ses PV une fois, et le mètre seulement s\'il finit le bloc', () => {
  const sid = db.getActiveSeason().id, u = player({ mana: 20 }); cast(u); assert.deepStrictEqual(magic.depthCredit(u, sid, 200, clock).meters, 0);
  const a = magic.depthCredit(u, sid, 201, clock); assert.strictEqual(a.meters, 0); assert.ok(a.minHp > 0 && a.minHp <= 1200 && a.exactHp > 0 && a.exactHp <= 1200); assert.deepStrictEqual(magic.depthCredit(u, sid, 201, clock), { meters: 0, minHp: 0, exactHp: 0 });
  const w = player({ mana: 20 }); save(w, block({ hp: 100 })); cast(w); assert.strictEqual(magic.depthCredit(w, sid, 201, clock).meters, 1);
  assert.match(read('server/seasons.js'), /require\('\.\/magic'\)\.depthCredit[^]*require\('\.\/magic'\)\.rankDebit|require\('\.\/magic'\)\.rankDebit[^]*require\('\.\/magic'\)\.depthCredit/);
});

test('navigateur : bloc magique jamais manuel, conservé après F5 ; écran et serveur calculent pareil', () => {
  const vm = require('vm'), ctx = { GameState: { blockSeq: 50 }, console }; vm.createContext(ctx); vm.runInContext(`${read('public/js/blocks.js')};this.B = Blocks;`, ctx); const B = ctx.B;
  assert.deepStrictEqual([B.handBreakCountsManual({ handHit: true, magic: 3 }, false, 'any_hit'), B.autoBreakCountsManual({ handHit: true, magic: 3 }, 'any_hit'), B.handBreakCountsManual({}, false, 'any_hit'), B.autoBreakCountsManual({ handHit: true }, 'any_hit')], [false, false, true, true]);
  B.current = { type: B.TYPES[0], hp: 40, maxHp: 90, reward: 3, depth: 9, seq: 12, magic: 7 }; const s = B.snapshot(); assert.strictEqual(s.magic, 7); B.current = null; assert.ok(B.resume(s, 9)); assert.strictEqual(B.current.magic, 7);
  assert.strictEqual(G.damage({ pct: 20, maxHp: 36377, hp: 36377 }), 7275.4); assert.match(read('public/js/main.js'), /magic\\\/\(found\|cast\)/);
});

test('symbole : Z et éclair acceptés dans les deux sens, autres gestes refusés', () => {
  const path_ = (v, n = 40) => { const out = []; for (let i = 0; i < v.length - 1; i++) for (let k = 0; k < n / 3; k++) out.push([0, 1].map(a => Math.round(v[i][a] + (v[i + 1][a] - v[i][a]) * k / (n / 3)))); out.push(v[v.length - 1]); return out; }, ok = v => G.check(path_(v)).ok;
  const Z = [[200, 200], [800, 200], [200, 800], [800, 800]]; for (const v of [Z, Z.slice().reverse(), [[300, 150], [720, 260], [280, 700], [700, 850]], [[100, 350], [900, 350], [100, 650], [900, 650]]]) assert.ok(ok(v), JSON.stringify(v));
  for (const v of [[[800, 200], [200, 200], [800, 800], [200, 800]], [[200, 800], [200, 200], [800, 800], [800, 200]], [[200, 200], [800, 200], [500, 800]], [[100, 500], [900, 500]], [[200, 200], [800, 200], [800, 800], [200, 800], [200, 200]]]) assert.ok(!ok(v), JSON.stringify(v));
  assert.strictEqual(G.check(path_(Z.map(p => p.map(x => 400 + Math.round(x / 10))))).reason, 'small'); assert.ok(G.pack(path_(Z, 900)).length <= G.MAX_POINTS && G.check(G.pack(path_(Z, 900))).ok);
});

test('réglages : bornes, matériaux de la mine, réserve cohérente ; appliqués aussitôt', () => {
  const v0 = magic.settings().version; for (const [b, code] of [[{ basePct: 0 }, 'bad_setting'], [{ basePct: 20.255 }, 'bad_setting'], [{ basePct: 26 }, 'bad_setting'], [{ maxPct: 101 }, 'bad_setting'], [{ mana: 2.5 }, 'bad_setting'], [{ lot: 30 }, 'bad_setting'], [{ coins: '' }, 'bad_setting'], [{ materials: {} }, 'bad_recipe'], [{ materials: { herbes: 2 } }, 'bad_material']]) assert.throws(() => magic.updateSettings(b), e => e.status === 400, code);
  assert.strictEqual(magic.settings().version, v0); magic.updateSettings({ basePct: 12.5, mana: 4 }); const u = player({ mana: 5 }); assert.strictEqual(cast(u).cast.damage, 750); assert.strictEqual(mana(u), 1); magic.updateSettings({ basePct: 20, mana: 5 });
  c().prepare('UPDATE magic_settings SET data = json_set(data, \'$.hits\', 20, \'$.capPct\', 25)').run(); assert.ok(!('hits' in magic.settings()), 'réglages d\'avant #300 ignorés'); assert.ok(magic.adminView().recent.length > 0);
});

test('essai rapide : isolé pour tous, parcours complet, geste raté sans débit, recommencer', () => {
  let now = clock; lab._setNow(() => now);
  const lody = c().prepare("SELECT id FROM users WHERE username = 'lody'").get().id, std = player(), novice = player({ depth: 0, home: false }), view = u => lab.view(u), run = (k, u, b = {}) => lab.run(k, u, { requestId: rid(), ...b });
  previews.updateSettings('mining_magic', { mode: 'off' });   // l'essai ne dépend pas du prototype réel
  err(() => view(std), 'preview_off'); assert.deepStrictEqual(lab.applyOpening().done, { magic_trial: 'test' }); assert.strictEqual(lab.applyOpening(), null); err(() => previews.updateSettings('magic_trial', { mode: 'public', go: 'GO', note: 'x' }), 'public_locked');
  const print = () => JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'magic_trial'" : ''}`).all()])), before = print();
  for (const u of [lody, std, novice]) {
    const t0 = now; assert.deepStrictEqual([view(u).mode, view(u).step], ['test', 'found']); err(() => run('learn', u), 'stale'); run('found', u); run('learn', u); assert.deepStrictEqual([view(u).step, view(u).mana, view(u).brew.recipe.coins], ['brew', 5, 500]);
    run('brew', u); err(() => run('collect', u), 'wait'); now = view(u).job.endsAt; run('collect', u); assert.deepStrictEqual([view(u).mana, view(u).block.damage], [10, 1200]);
    err(() => run('cast', u, { gesture: { steps: [1, 3, 2, 4] } }), 'bad_gesture'); assert.strictEqual(view(u).mana, 10); run('cast', u, { gesture: STEPS }); assert.deepStrictEqual([view(u).mana, view(u).block.hp, view(u).block.damage], [5, 4800, 1200]);
    run('cast', u, { gesture: STEPS }); assert.deepStrictEqual([view(u).step, view(u).mana], ['done', 0]); err(() => run('cast', u, { gesture: STEPS }), 'stale'); assert.ok(now - t0 < MIN); run('reset', u); assert.strictEqual(view(u).step, 'found');
  }
  assert.strictEqual(print(), before); lab._setNow(null);
});

test('textes en cinq langues, images, notification, compte de test', () => {
  const T = UI._test.TXT, keys = Object.keys(T.fr).sort(), marks = s => (s.match(/\{\w+\}/g) || []).sort(), V = read('public/js/village.js');
  for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual(marks(T[l][k]), marks(T.fr[k]), `${l}.${k}`); }
  for (const k of ['mg_help', 'mg_ask', 'e_mana_full', 'e_arcane_required']) assert.strictEqual(V.split(` ${k}: '`).length - 1, 5, k);
  for (const f of ['arcane-1-256', 'arcane-1-768', 'mana-256', 'grimoire-fragment-256']) assert.ok(fs.statSync(path.join(ROOT, `public/assets/village/v1/${f}.webp`)).size > 2000);
  assert.match(V, /_recipeBox\(M\.cost\)/, 'recette en pièces : vrai solde, pas un stock isolé');
  assert.strictEqual(read('server/pushText.js').split(" mana: '").length - 1, 5); assert.match(read('public/index.html'), /js\/quickTrial\.js[^]*js\/spellGesture\.js[^]*js\/magic\.js[^]*js\/trialHub\.js/);
  const qa = JSON.parse(read('test/fixtures/qa-reset-tables-270.json')); for (const t of ['magic_players', 'mana_batches', 'mana_ledger', 'spell_casts']) assert.ok(qa.includes(t), t);
});
