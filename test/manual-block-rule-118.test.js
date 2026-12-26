/**
 * #118 — Comptage des blocs manuels et blocs mixtes (main + Auto-Dig).
 *
 * Client (public/js : gameState, blocks, save dans un contexte vm) : le jeu suit, bloc par bloc, si un coup
 * manuel non suspect l'a touché (`handHit`, conservé après F5). Un bloc terminé par l'Auto-Dig reste « auto »
 * avec la règle historique `last_hit` (défaut) et devient « manuel » (une seule fois) avec `any_hit`.
 * Les compteurs sont rejoués exactement comme public/js/main.js (onBlockHit / autoDigTick /
 * handleBlockDestroyed), dont la source est contrôlée pour que la simulation ne dérive pas.
 * Serveur : réglage `manual_block_rule` validé, exposé à /api/seasons/current, et les blocs mixtes
 * (un clic par bloc) passent l'anti-autoclic (#10) sans être refusés ni comptés deux fois.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-118-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const db      = require('../server/db');
const seasons = require('../server/seasons');

// ── Client ────────────────────────────────────────────────────────────────────

function device() {
  const store = new Map();
  const localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const ctx = vm.createContext({ localStorage, Date, JSON, Math, Object, Array, Number, String, Boolean, Set, Map });
  for (const [f, name] of [['gameState.js', 'GameState'], ['blocks.js', 'Blocks'], ['chests.js', 'Chests'], ['collection.js', 'Collection'], ['save.js', 'Save']]) {
    vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8')}\nthis.${name} = ${name};`, ctx);
  }
  return ctx;
}

/** Joueur simulé : mêmes décisions de comptage que main.js (coup manuel, coup suspect, tick Auto-Dig). */
function player(rule, d = device()) {
  const G = d.GameState, B = d.Blocks;
  G.depth = 50;
  B.spawn(G.depth);
  const destroyed = ({ isManual = false, isAuto = false, isSuspicious = false }) => {
    if (isManual) G.seasonStats.manualBlocks++;
    else if (isAuto) G.seasonStats.autoBlocks++;
    else if (isSuspicious) G.seasonStats.suspiciousBlocks = (G.seasonStats.suspiciousBlocks || 0) + 1;
    G.stats.blocksDestroyed++;
    G.nextDepth();
    B.spawn(G.depth);
  };
  const p = {
    d, G, B,
    hand(dmg, { suspicious = false } = {}) {
      G.seasonStats.manualClicks++;
      if (!suspicious) B.current.handHit = true;
      const broken = B.hit(dmg), counted = B.handBreakCountsManual(B.current, suspicious, rule);
      if (broken) destroyed({ isManual: counted, isSuspicious: !counted });
    },
    auto(dmg) {
      if (B.hit(dmg)) {
        const mixed = B.autoBreakCountsManual(B.current, rule);
        destroyed(mixed ? { isManual: true } : { isAuto: true });
      }
    },
    hp: () => B.current.hp,
    counts: () => ({ manual: G.seasonStats.manualBlocks, auto: G.seasonStats.autoBlocks, suspicious: G.seasonStats.suspiciousBlocks || 0,
      destroyed: G.stats.blocksDestroyed, depth: G.depth }),
  };
  return p;
}

test('source : main.js applique la règle dans autoDigTick et marque handHit sur un coup manuel non suspect', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public', 'js', 'main.js'), 'utf8');
  const hit = src.slice(src.indexOf('function onBlockHit('), src.indexOf('function autoDigTick('));
  assert.match(hit, /const destroyed = Blocks\.hit\(strike\.damage\);\s*\n\s*\/\/[^\n]*#118[^\n]*\n\s*if \(!suspicious\) Blocks\.current\.handHit = true;/);
  assert.ok(hit.indexOf('handHit = true') < hit.indexOf('if (destroyed) handleBlockDestroyed'), 'marqué avant le bloc suivant');
  assert.match(hit, /handleBlockDestroyed\(cx, cy, \{ isManual: counted, isSuspicious: !counted, fastFinish: counted && suspicious \}\)/);
  const tick = src.slice(src.indexOf('function autoDigTick('), src.indexOf('// ── Événements ──', src.indexOf('function autoDigTick(')));
  assert.match(tick, /const mixed = _isMixedManual\(Blocks\.current\);/);
  assert.match(tick, /mixed \? \{ isManual: true \} : \{ isAuto: true \}/);
  assert.match(src, /function _isMixedManual\(block\) \{\s*return Blocks\.autoBreakCountsManual\(block, _manualBlockRule\);/);
  assert.match(src, /let _manualBlockRule\s*= 'last_hit';/);
  assert.strictEqual((src.match(/_manualBlockRule = data\.config\?\.manualBlockRule === 'any_hit' \? 'any_hit' : 'last_hit';/g) || []).length, 2);
  // Coup dans la vérification anti-bot / bridé / extension : sortie AVANT tout marquage (aucune contribution)
  assert.ok(hit.indexOf('handHit') > hit.indexOf('_takeHitToken()'));
  assert.ok(hit.indexOf('handHit') > hit.indexOf('AntibotGate.blocksManual()'));
});

for (const rule of ['last_hit', 'any_hit']) {
  test(`scénarios de minage — règle ${rule}`, () => {
    const mixed = rule === 'any_hit';

    // 1. Sans Auto-Dig, bloc entièrement manuel (plusieurs coups)
    let p = player(rule);
    let hp = p.hp();
    p.hand(hp / 4); p.hand(hp / 4); p.hand(hp / 4); p.hand(hp / 4);
    assert.deepStrictEqual(p.counts(), { manual: 1, auto: 0, suspicious: 0, destroyed: 1, depth: 51 });

    // 2. Un seul coup manuel puis Auto-Dig termine
    p = player(rule); hp = p.hp();
    p.hand(1); p.auto(hp);
    assert.deepStrictEqual(p.counts(), { manual: mixed ? 1 : 0, auto: mixed ? 0 : 1, suspicious: 0, destroyed: 1, depth: 51 });

    // 3. Auto-Dig d'abord, dernier coup manuel → toujours manuel (les deux règles)
    p = player(rule); hp = p.hp();
    p.auto(hp - 1); p.hand(5);
    assert.deepStrictEqual(p.counts(), { manual: 1, auto: 0, suspicious: 0, destroyed: 1, depth: 51 });

    // 4. Plusieurs coups manuels puis Auto-Dig : compté UNE seule fois
    p = player(rule); hp = p.hp();
    p.hand(1); p.hand(1); p.hand(1); p.auto(hp);
    assert.deepStrictEqual(p.counts(), { manual: mixed ? 1 : 0, auto: mixed ? 0 : 1, suspicious: 0, destroyed: 1, depth: 51 });

    // 5. Bloc entièrement automatique : jamais manuel
    p = player(rule);
    p.auto(p.hp());
    assert.deepStrictEqual(p.counts(), { manual: 0, auto: 1, suspicious: 0, destroyed: 1, depth: 51 });

    // 6. Le marqueur ne déborde pas sur le bloc suivant (bloc manuel puis bloc 100 % auto)
    p = player(rule);
    p.hand(p.hp()); p.auto(p.hp());
    assert.deepStrictEqual(p.counts(), { manual: 1, auto: 1, suspicious: 0, destroyed: 2, depth: 52 });

    // 7. Coup suspect (cadence > max_effective_cps) puis Auto-Dig : aucune contribution manuelle
    p = player(rule); hp = p.hp();
    p.hand(1, { suspicious: true }); p.auto(hp);
    assert.deepStrictEqual(p.counts(), { manual: 0, auto: 1, suspicious: 0, destroyed: 1, depth: 51 });

    // 8. Coup valide puis bloc cassé par un coup suspect : compté une fois en any_hit (GO du 26/12), « suspect » en last_hit (#74)
    p = player(rule); hp = p.hp();
    p.hand(1); p.hand(hp, { suspicious: true });
    assert.deepStrictEqual(p.counts(), { manual: rule === 'any_hit' ? 1 : 0, auto: 0, suspicious: rule === 'any_hit' ? 0 : 1, destroyed: 1, depth: 51 });

    // 9. Uniquement des coups suspects : jamais manuel, dans les deux règles
    p = player(rule); hp = p.hp();
    p.hand(1, { suspicious: true }); p.hand(hp, { suspicious: true });
    assert.deepStrictEqual(p.counts(), { manual: 0, auto: 0, suspicious: 1, destroyed: 1, depth: 51 });
  });

  test(`F5 / autre appareil au milieu d'un bloc touché à la main — règle ${rule}`, () => {
    const a = player(rule);
    const hp = a.hp();
    a.hand(1);
    a.d.Save.save();
    // Rafraîchissement : nouvelle page, même stockage local
    const b2 = device();
    b2.localStorage.setItem(a.d.Save.KEY, a.d.localStorage.getItem(a.d.Save.KEY));
    assert.ok(b2.Save.load());
    assert.strictEqual(b2.Blocks.resume(b2.Save.loadedBlock, b2.GameState.depth), true);
    assert.strictEqual(b2.Blocks.current.handHit, true, 'contribution manuelle conservée après F5');
    const p = player(rule, b2);
    // player() tire un nouveau bloc : on reprend le bloc sauvegardé
    b2.GameState.depth = a.G.depth;
    b2.Blocks.resume(b2.Save.loadedBlock, b2.GameState.depth);
    const before = p.counts();
    p.auto(hp);
    const after = p.counts();
    assert.strictEqual(after.manual - before.manual, rule === 'any_hit' ? 1 : 0);
    assert.strictEqual(after.auto - before.auto, rule === 'any_hit' ? 0 : 1);
    assert.strictEqual(after.destroyed - before.destroyed, 1);
  });
}

test('sauvegarde : handHit absent tant qu\'aucun coup manuel (format inchangé), ancien bloc sans champ → false', () => {
  const p = player('last_hit');
  assert.ok(!('handHit' in p.B.snapshot()));
  p.hand(1);
  assert.strictEqual(p.B.snapshot().handHit, true);
  const d = device();
  d.GameState.depth = 50; d.GameState.blockSeq = 5;
  const old = { ...p.B.snapshot(), seq: 5 }; delete old.handHit;
  assert.strictEqual(d.Blocks.resume(old, 50), true);
  assert.strictEqual(d.Blocks.current.handHit, false);
  assert.strictEqual(d.Blocks.autoBreakCountsManual(d.Blocks.current, 'any_hit'), false);
  assert.strictEqual(d.Blocks.autoBreakCountsManual(null, 'any_hit'), false);
  assert.strictEqual(d.Blocks.autoBreakCountsManual({ handHit: true }, 'last_hit'), false);
  assert.strictEqual(d.Blocks.autoBreakCountsManual({ handHit: true }, 'other'), false);
});

test('décompte du cas signalé (#118) : chaque bloc détruit est dans exactement un compteur', () => {
  // Rejeu type : 20 blocs en invité (remis à zéro au transfert #95), puis 35 manuels, 37 suspects, 2 Auto-Dig
  const p = player('last_hit');
  for (let i = 0; i < 35; i++) p.hand(p.hp());
  for (let i = 0; i < 37; i++) p.hand(p.hp(), { suspicious: true });
  for (let i = 0; i < 2; i++) p.auto(p.hp());
  const c = p.counts();
  assert.strictEqual(c.manual + c.auto + c.suspicious, c.destroyed);
  assert.deepStrictEqual(c, { manual: 35, auto: 2, suspicious: 37, destroyed: 74, depth: 124 });
});

// ── Serveur ───────────────────────────────────────────────────────────────────

test.before(() => { db.initDb(); });
test.after(() => { db.getDb().close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('réglage manual_block_rule : seed last_hit puis décision any_hit (#122) appliquée une fois, validation stricte, exposé au jeu', () => {
  // #122 : GO du propriétaire du 07/12 → décision unique last_hit → any_hit, journalisée.
  assert.strictEqual(db.getAdminConfig().manual_block_rule, 'any_hit');
  const dec = db.getDb().prepare("SELECT * FROM admin_config_decisions WHERE id = 'issue122-any-hit-2026-12-07'").get();
  assert.strictEqual(dec.outcome, 'applied');
  assert.strictEqual(dec.old_value, 'last_hit');
  assert.strictEqual(dec.new_value, 'any_hit');
  assert.strictEqual(seasons.buildCurrentSeasonResponse(null).config.manualBlockRule, 'any_hit');
  db.setAdminConfig('manual_block_rule', 'last_hit');
  assert.strictEqual(seasons.manualBlockRule({}), 'last_hit');
  assert.strictEqual(seasons.manualBlockRule({ manual_block_rule: 'any_hit' }), 'any_hit');
  assert.strictEqual(seasons.manualBlockRule({ manual_block_rule: 'nimporte' }), 'last_hit');
  assert.strictEqual(seasons.validateManualBlockRule('autre', 'x'), null);
  assert.deepStrictEqual(seasons.validateManualBlockRule('manual_block_rule', ' any_hit '), { value: 'any_hit' });
  assert.ok(seasons.validateManualBlockRule('manual_block_rule', 'all').error);
  assert.strictEqual(seasons.buildCurrentSeasonResponse(null).config.manualBlockRule, 'last_hit');
  db.setAdminConfig('manual_block_rule', 'any_hit');
  assert.strictEqual(seasons.buildCurrentSeasonResponse(null).config.manualBlockRule, 'any_hit');
  db.setAdminConfig('manual_block_rule', 'last_hit');
});

test('serveur : blocs mixtes (1 clic par bloc, Auto-Dig termine) acceptés par l\'anti-autoclic sans double comptage', () => {
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('mixed_118', 'x').lastInsertRowid;
  const sid = 999118;
  const cfg = { max_effective_cps: '8', anti_autoclick_enabled: 'true' };
  const t0 = Date.UTC(2026, 11, 7, 1, 0, 0);
  let r = seasons.processAntiCheat(uid, sid, { manualClicks: 0, manualBlocks: 0 }, cfg, 'mixed_118', t0);
  assert.strictEqual(r.action, 'init');
  // 10 sauvegardes espacées de 12 s : 2 blocs mixtes (1 clic chacun) + 1 bloc manuel (5 clics) par fenêtre
  let clicks = 0, blocks = 0;
  for (let i = 1; i <= 10; i++) {
    clicks += 2 + 5; blocks += 3;
    r = seasons.processAntiCheat(uid, sid, { manualClicks: clicks, manualBlocks: blocks }, cfg, 'mixed_118', t0 + i * 12000);
    assert.strictEqual(r.action, 'none', `fenêtre ${i}`);
  }
  assert.strictEqual(r.effectiveManualBlocks, 30);
  // Plus de blocs déclarés que de clics reste refusé (un bloc manuel exige un clic)
  r = seasons.processAntiCheat(uid, sid, { manualClicks: clicks + 1, manualBlocks: blocks + 5 }, cfg, 'mixed_118', t0 + 11 * 12000);
  assert.strictEqual(r.action, 'rejected');
  assert.strictEqual(r.effectiveManualBlocks, 31);
});

test('serveur : bloc mixte à cheval sur deux sauvegardes (coup, sauvegarde, Auto-Dig termine) — refusé en last_hit, accepté en any_hit', () => {
  const t0 = Date.UTC(2026, 11, 7, 2, 0, 0);
  const play = rule => {
    const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`carry_${rule}`, 'x').lastInsertRowid;
    const cfg = { max_effective_cps: '8', anti_autoclick_enabled: 'true', manual_block_rule: rule };
    const sid = 999119;
    const res = [];
    // init : 5 clics, 5 blocs ; W1 : 6 clics (+1 sur le bloc en cours), 5 blocs ; W2 : Auto-Dig finit → 6 blocs, 6 clics
    res.push(seasons.processAntiCheat(uid, sid, { manualClicks: 5, manualBlocks: 5 }, cfg, 'x', t0));
    res.push(seasons.processAntiCheat(uid, sid, { manualClicks: 6, manualBlocks: 5 }, cfg, 'x', t0 + 12000));
    res.push(seasons.processAntiCheat(uid, sid, { manualClicks: 6, manualBlocks: 6 }, cfg, 'x', t0 + 24000));
    // Un 2e bloc sans aucun clic ensuite : toujours refusé (pas de clic d'avance)
    res.push(seasons.processAntiCheat(uid, sid, { manualClicks: 6, manualBlocks: 7 }, cfg, 'x', t0 + 36000));
    return res;
  };
  const last = play('last_hit');
  assert.strictEqual(last[2].action, 'rejected');
  assert.strictEqual(last[2].effectiveManualBlocks, 5);
  const any = play('any_hit');
  assert.strictEqual(any[2].action, 'none');
  assert.strictEqual(any[2].effectiveManualBlocks, 6);
  assert.strictEqual(any[3].action, 'rejected');
  assert.strictEqual(any[3].effectiveManualBlocks, 6);
});

test('serveur : en any_hit, le report ne dépasse jamais un clic par fenêtre', () => {
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('carry_bound', 'x').lastInsertRowid;
  const cfg = { max_effective_cps: '8', anti_autoclick_enabled: 'true', manual_block_rule: 'any_hit' };
  const t0 = Date.UTC(2026, 11, 7, 3, 0, 0);
  seasons.processAntiCheat(uid, 999120, { manualClicks: 100, manualBlocks: 10 }, cfg, 'x', t0);   // 90 clics d'avance
  const r = seasons.processAntiCheat(uid, 999120, { manualClicks: 100, manualBlocks: 30 }, cfg, 'x', t0 + 12000);
  assert.strictEqual(r.action, 'rejected');
  assert.strictEqual(r.effectiveManualBlocks, 11);
});
