/**
 * #118 (GO du propriétaire du 26/12/2026, 1b / 2a / 3a) — bloc fini par une tape trop rapide.
 *
 * Règle prospective : en `any_hit`, un bloc déjà touché par au moins un coup manuel valide compte UNE fois même si sa
 * dernière tape est trop rapide ; un bloc frappé seulement par des coups non valides ne compte jamais. Le serveur garde
 * tous ses contrôles (cadence, plus de blocs que de clics, rejeu, saison). Indication « Blocs non comptés » : compte
 * connecté seulement, chiffres décidés seulement.
 * Lancer : node --test test/fast-finish-118.test.js
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const MAIN = read('public/js/main.js');
const dir = makeTmpDir('dig-118c-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
const db      = require('../server/db');
const seasons = require('../server/seasons');
const antibot = require('../server/antibot');

test.before(() => db.initDb());
test.after(() => { db.getDb().close(); fs.rmSync(dir, { recursive: true, force: true }); });

let n = 0;
const user = () => Number(db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`fast_${++n}`, 'x').lastInsertRowid);
const T0 = Date.UTC(2026, 11, 26, 12, 0, 0);
const CFG = { max_effective_cps: '8', anti_autoclick_enabled: 'true', manual_block_rule: 'any_hit' };

// ── Client : vraies fonctions de main.js (début de handleBlockDestroyed) et de blocks.js ──────────────────

function game(rule) {
  const ctx = vm.createContext({ Date, JSON, Math, Object, Array, Number, String, Boolean, Set, Map,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  for (const [f, name] of [['gameState.js', 'GameState'], ['blocks.js', 'Blocks']]) vm.runInContext(`${read(`public/js/${f}`)}\nthis.${name} = ${name};`, ctx);
  const a = MAIN.indexOf('function handleBlockDestroyed('), b = MAIN.indexOf('  const { reward: baseReward', a);
  assert.ok(a > 0 && b > a);
  vm.runInContext(`let _account = {}, _hasShownGuestWarning = true;\n${MAIN.slice(a, b)}}\nthis.count = handleBlockDestroyed;`, ctx);
  const { GameState: G, Blocks: B } = ctx;
  G.depth = 5; B.spawn(5);
  return {
    G, B,
    hit(suspicious, breaks) {
      G.seasonStats.manualClicks++;
      B.current.hp = breaks ? 0 : 5;
      if (!suspicious) B.current.handHit = true;
      const counted = B.handBreakCountsManual(B.current, suspicious, rule);   // mêmes lignes que onBlockHit (source contrôlée ci-dessous)
      if (breaks) { ctx.count(0, 0, { isManual: counted, isSuspicious: !counted, fastFinish: counted && suspicious }); G.nextDepth(); B.spawn(G.depth); }
    },
    s: () => { const s = G.seasonStats; return [s.manualBlocks, s.suspiciousBlocks, s.fastManualBlocks, s.fastOnlyBlocks, s.suspiciousValidBlocks]; },
  };
}

test('any_hit : coup valide puis tape finale trop rapide → compté une seule fois', () => {
  const g = game('any_hit');
  g.hit(false, false);
  assert.deepStrictEqual(g.s(), [0, 0, 0, 0, 0], 'une simple frappe ne crédite rien');
  g.hit(true, false); g.hit(true, true);
  assert.deepStrictEqual(g.s(), [1, 0, 1, 0, 0]);
  assert.strictEqual(g.B.current.handHit, false, 'bloc suivant : preuve remise à zéro');
});

test('any_hit : uniquement des coups non valides → jamais compté, même après un bloc validé', () => {
  const g = game('any_hit');
  g.hit(false, true);
  for (let i = 0; i < 5; i++) { g.hit(true, false); g.hit(true, true); }
  assert.deepStrictEqual(g.s(), [1, 5, 0, 5, 0]);
});

test('last_hit : règle historique inchangée (tape finale trop rapide → non compté)', () => {
  const g = game('last_hit');
  g.hit(false, false); g.hit(true, true);
  assert.deepStrictEqual(g.s(), [0, 1, 0, 0, 1]);
});

test('source : la règle est lue avant le bloc suivant ; œufs et blocs festifs exigent toujours une dernière tape valide', () => {
  const hit = MAIN.slice(MAIN.indexOf('function onBlockHit('), MAIN.indexOf('function _isMixedManual('));
  assert.match(hit, /const counted = Blocks\.handBreakCountsManual\(Blocks\.current, suspicious, _manualBlockRule\);\n  if \(destroyed\) handleBlockDestroyed\(/);
  assert.match(hit, /if \(!suspicious\) Blocks\.current\.handHit = true;/);
  assert.match(hit, /if \(destroyed && !suspicious\) GameState\.seasonStats\.handFinalBlocks/);
  assert.match(MAIN, /if \(festiveId && isManual && !fastFinish\) _claimFestive\(festiveId\);/);
});

test('F5 : la preuve du coup valide suit la sauvegarde du même bloc', () => {
  const g = game('any_hit');
  g.hit(false, false);
  const snap = JSON.parse(JSON.stringify(g.B.snapshot()));
  assert.strictEqual(snap.handHit, true);
  assert.strictEqual(g.B.handBreakCountsManual(snap, true, 'any_hit'), true);
  delete snap.handHit;
  assert.strictEqual(g.B.handBreakCountsManual(snap, true, 'any_hit'), false);
  assert.strictEqual(g.B.handBreakCountsManual(null, true, 'any_hit'), false);
});

// ── Serveur : protections intactes ────────────────────────────────────────────────────────────────────────

const claim = (uid, sid, clicks, blocks, secs) => seasons.processAntiCheat(uid, sid, { manualClicks: clicks, manualBlocks: blocks }, CFG, 'x', T0 + secs * 1000);

test('serveur : autoclicker 12/s dont tous les blocs seraient déclarés manuels → toujours réduit à 8/12', () => {
  const uid = user(); claim(uid, 990001, 0, 0, 0);
  let r;
  for (let i = 1; i <= 30; i++) r = claim(uid, 990001, i * 144, i * 6, i * 12);
  assert.strictEqual(r.action, 'reduced');
  assert.ok(r.effectiveManualBlocks <= 120 && r.effectiveManualBlocks >= 119, String(r.effectiveManualBlocks));
});

test('serveur : rejeu de la même sauvegarde et compteur gonflé sans clic → aucun bloc de plus', () => {
  const uid = user(); claim(uid, 990001, 0, 0, 0);
  assert.strictEqual(claim(uid, 990001, 40, 4, 12).effectiveManualBlocks, 4);
  for (const s of [24, 36]) assert.strictEqual(claim(uid, 990001, 40, 4, s).effectiveManualBlocks, 4);
  assert.strictEqual(claim(uid, 990001, 40, 60, 48).effectiveManualBlocks, 5, 'au plus le bloc en cours (report d\'un clic)');
});

test('serveur : nouvelle saison → rien n\'est repris de la précédente', () => {
  const uid = user(); claim(uid, 990001, 0, 0, 0); claim(uid, 990001, 80, 9, 12);
  assert.strictEqual(claim(uid, 990002, 3, 1, 24).effectiveManualBlocks, 1);
});

// ── Indication joueur ─────────────────────────────────────────────────────────────────────────────────────

test('API : notValidated = blocs refusés, pour soi seulement ; fenêtre en attente et fraction reportée exclues', () => {
  db.setAdminConfig('manual_block_rule', 'any_hit');
  const sid = db.getActiveSeason().id, uid = user(), t = Math.floor(Date.now() / 1000) * 1000 - 60_000;   // référence serveur à la seconde
  const st = (c, b) => ({ seasonId: sid, maxDepth: 1 + b, manualClicks: c, manualBlocks: b, autoBlocks: 0 });
  const mine = () => seasons.buildCurrentSeasonResponse(uid).player.notValidated;
  seasons.syncPlayerRanking(uid, st(5, 1), { nowMs: t });
  seasons.syncPlayerRanking(uid, st(197, 9), { nowMs: t + 12_000 });   // 16/s : moitié des 8 blocs
  assert.strictEqual(mine(), 4);
  seasons.syncPlayerRanking(uid, st(200, 11), { nowMs: t + 13_000 });   // < 3 s : rien n'est décidé
  assert.strictEqual(mine(), 4);
  seasons.syncPlayerRanking(uid, st(203, 12), { nowMs: t + 26_000 });
  assert.strictEqual(mine(), 4);
  const lb = JSON.stringify(seasons.buildGlobalLeaderboard(sid));
  assert.ok(!/notValidated|suspicious|fastManual/.test(lb), 'jamais dans le classement public');
});

test('mesure : échantillon et fiche admin distinguent les blocs classés malgré une tape trop rapide', () => {
  const uid = user(), sid = db.getActiveSeason().id;
  const ss = { seasonId: sid, maxDepth: 9, manualClicks: 60, manualBlocks: 6, autoBlocks: 0, suspiciousBlocks: 2, fastManualBlocks: 4, fastOnlyBlocks: 2 };
  antibot.recordSaveSample(uid, sid, { reportedDepth: 9, acceptedDepth: 9, seasonStats: ss });
  assert.deepStrictEqual(db.getDb().prepare('SELECT manual_blocks AS m, suspicious_blocks AS s, suspicious_valid_blocks AS v, fast_manual_blocks AS f FROM antibot_save_samples WHERE user_id = ?').get(uid), { m: 6, s: 2, v: null, f: 4 });
  assert.deepStrictEqual(antibot.forgedCounters({ fastManualBlocks: -1, fastOnlyBlocks: 0.5 }), ['fastManualBlocks', 'fastOnlyBlocks']);
  db.getDb().prepare('INSERT INTO user_saves (user_id, data, version) VALUES (?, ?, 1)').run(uid, JSON.stringify({ depth: 9, stats: { blocksDestroyed: 8 }, seasonStats: ss }));
  const o = antibot.playerReport(uid, { config: db.getAdminConfig() }).blockOrigin;
  assert.strictEqual(o.fastManual, 4);
  assert.strictEqual(o.season, 8, 'inclus dans les manuels, jamais compté deux fois');
});

function seasonView(lang, { stats, player = {}, rule = 'any_hit', account = { id: 1 }, open = true } = {}) {
  const store = new Map([['dig_lang', lang]]);
  const ctx = vm.createContext({ Number, Math, String, JSON, Object, Array, Set, Map, Intl, Date, console, navigator: { language: lang },
    localStorage: { getItem: k => store.get(k) ?? null, setItem() {}, removeItem() {} },
    document: { documentElement: {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, addEventListener() {} } });
  ctx.window = ctx;
  vm.runInContext(`${read('public/js/i18n.js')}\nthis.I18n = I18n;`, ctx);
  ctx.I18n.init?.();
  ctx.t = (k, p) => ctx.I18n.t(k, p);
  Object.assign(ctx, { _account: account, _seasUncOpen: open, GameState: { seasonStats: { seasonId: 7, ...stats } },
    _seasData: { season: { id: 7 }, config: { manualBlockRule: rule }, player: { isActive: true, notValidated: 0, ...player } } });
  const a = MAIN.indexOf('function _seasonUncounted()'), b = MAIN.indexOf('function _seasonRankingHtml()', a);
  return vm.runInContext(`${MAIN.slice(a, b)}\n_seasonUncountedHtml()`, ctx).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

test('Saison : total, causes séparées, anciens blocs distingués, 4 langues', () => {
  const stats = { suspiciousBlocks: 63, fastOnlyBlocks: 2 };
  const fr = seasonView('fr', { stats, player: { notValidated: 2 } });
  assert.match(fr, /Blocs non comptés : 65 /);
  assert.match(fr, /au moins un coup manuel valide pour compter/);
  assert.match(fr, /Tapes trop rapides : 63 \(dont 61 avant la nouvelle règle\)/);
  assert.match(fr, /Non validés par le serveur : 2/);
  assert.match(fr, /pas une pénalité/);
  for (const [l, re] of [['en', /Blocks not counted: 65/], ['nl', /Niet meegetelde blokken: 65/], ['es', /Bloques no contados: 65/]]) {
    const h = seasonView(l, { stats, player: { notValidated: 2 } });
    assert.match(h, re); assert.ok(!/season\.uncounted|\{n\}/.test(h));
  }
});

test('Saison : rien à zéro, en invité, avec une autre saison ou sous last_hit', () => {
  const stats = { suspiciousBlocks: 5, fastOnlyBlocks: 5 };
  assert.strictEqual(seasonView('fr', { stats: { suspiciousBlocks: 0 } }), '');
  assert.strictEqual(seasonView('fr', { stats, account: null }), '');
  assert.strictEqual(seasonView('fr', { stats: { ...stats, seasonId: 6 } }), '');
  assert.strictEqual(seasonView('fr', { stats, rule: 'last_hit' }), '');
  assert.ok(!/avant la nouvelle/.test(seasonView('fr', { stats })), 'aucun ancien bloc → pas de mention');
});
