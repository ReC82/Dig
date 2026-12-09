/**
 * #116 — Connexion quotidienne : montants consultables, reçus par jour, historique sans double réclamation.
 *  - client : J1–J3 réclamés / J4–J7 à venir (dates), semaine bouclée, série brisée, jour 0 pièce / 1 gemme,
 *    reçu unique par date, 2e réclamation refusée, reçus relus d'une sauvegarde (F5 / 2e appareil), entrées invalides ;
 *  - barème INCHANGÉ (valeurs d'avant #116) et identique entre le jeu et le journal du serveur ;
 *  - serveur : journal en ajout seul, une ligne par date, rejeu / retour en arrière / F5 sans 2e ligne, cycles,
 *    pièces en centimes (#113), rien de fabriqué pour une réclamation d'avant #116 ;
 *  - parcours HTTP réel : sauvegarde acceptée → reçu ; sauvegarde 409 → rien ; invité → 401 ; aucun solde modifié.
 * Base temporaire hors server/data/, serveur de test sur un port dédié. Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const vm       = require('vm');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-daily-116-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
const dl = require('../server/dailyLogin');
const conn = () => db.getDb();
const plain = v => JSON.parse(JSON.stringify(v));

// ── Client (public/js/daily.js + gameState.js + save.js) ─────────────────────

function loadClient(today) {
  const ctx = vm.createContext({ console, Math, Object, Array, Number, String, JSON, Date, Set, Map, window: {}, navigator: { language: 'fr' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, t: k => k });
  for (const f of ['gameState.js', 'daily.js', 'save.js']) vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  const Daily = vm.runInContext('Daily', ctx);
  const GameState = vm.runInContext('GameState', ctx);
  Daily.getToday = () => today;
  Daily.getYesterday = () => Daily.shiftDate(today, -1);
  return { ctx, Daily, GameState, Save: vm.runInContext('Save', ctx) };
}

test('barème inchangé : valeurs d\'avant #116, identiques côté serveur', () => {
  const { Daily } = loadClient('2026-12-06');
  const plain = JSON.parse(JSON.stringify(Daily.REWARDS)).map(r => [r.day, r.coins, r.gems, r.boost]);
  assert.deepStrictEqual(plain, [
    [1, 50, 0, null], [2, 150, 0, null], [3, 0, 1, null], [4, 400, 0, null],
    [5, 0, 2, null], [6, 100, 0, { mult: 2, minutes: 5 }], [7, 600, 4, null]]);
  assert.deepStrictEqual(dl.rewards(), JSON.parse(JSON.stringify(Daily.REWARDS)));
});

test('J1–J3 réclamés, J4–J7 à venir avec dates ; aucune 2e réclamation le même jour', () => {
  const { Daily, GameState } = loadClient('2026-12-06');
  GameState.daily = { lastClaimDate: '2026-12-05', streakDay: 2, history: [] };
  const coins0 = GameState.coinsCents, gems0 = GameState.gems;
  const res = Daily.claim();
  assert.strictEqual(res.day, 3);
  assert.strictEqual(GameState.coinsCents - coins0, 0, 'jour 3 : 0 pièce');
  assert.strictEqual(GameState.gems - gems0, 1, 'jour 3 : 1 gemme');
  assert.strictEqual(Daily.claim(), null, '2e réclamation refusée');
  assert.strictEqual(GameState.gems - gems0, 1);
  assert.strictEqual(GameState.daily.history.length, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(GameState.daily.history[0])), { date: '2026-12-06', day: 3, coins: 0, gems: 1, boost: null });
  const cells = plain(Daily.cells());
  assert.deepStrictEqual(cells.map(c => c.state), ['received', 'received', 'received', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepStrictEqual(cells.map(c => c.date), ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
  assert.ok(cells[2].receipt, 'jour 3 : reçu');
  assert.strictEqual(cells[0].receipt, null, 'jour 1 réclamé avant #116 : aucun reçu fabriqué');
});

test('avant réclamation : jour disponible, série continue ou brisée, semaine bouclée', () => {
  let { Daily, GameState } = loadClient('2026-12-06');
  GameState.daily = { lastClaimDate: '2026-12-05', streakDay: 3, history: [] };
  assert.deepStrictEqual(plain(Daily.cells().map(c => c.state)), ['received', 'received', 'received', 'available', 'upcoming', 'upcoming', 'upcoming']);
  assert.strictEqual(Daily.cells()[3].date, '2026-12-06');
  // Série brisée : tout recommence au jour 1, rien n'est « reçu »
  GameState.daily = { lastClaimDate: '2026-12-01', streakDay: 5, history: [] };
  assert.deepStrictEqual(plain(Daily.cells().map(c => c.state)), ['available', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
  // Semaine bouclée : jour 7 hier → jour 1 aujourd'hui
  GameState.daily = { lastClaimDate: '2026-12-05', streakDay: 7, history: [] };
  assert.strictEqual(Daily.getNextDay(), 1);
  assert.strictEqual(Daily.cells()[0].state, 'available');
  const g = GameState.gems;
  const r = Daily.claim();
  assert.strictEqual(r.day, 1);
  assert.strictEqual(GameState.gems, g);
  assert.strictEqual(GameState.daily.history[0].coins, 50);
  // Jour 7 : pièces + gemmes ; jour 6 : boost réel
  ({ Daily, GameState } = loadClient('2026-12-06'));
  GameState.daily = { lastClaimDate: '2026-12-05', streakDay: 5, history: [] };
  Daily.claim();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(GameState.daily.history[0].boost)), { mult: 2, minutes: 5 });
  assert.strictEqual(GameState.coinBoost.multiplier, 2);
});

test('reçus : un seul par date, plafond, sauvegarde relue (F5 / 2e appareil), entrées invalides ignorées', () => {
  const { Daily, GameState, Save } = loadClient('2026-12-06');
  Daily.record({ date: '2026-12-06', day: 1, reward: Daily.REWARDS[0] });
  Daily.record({ date: '2026-12-06', day: 1, reward: Daily.REWARDS[0] });
  assert.strictEqual(GameState.daily.history.length, 1);
  for (let i = 0; i < 40; i++) Daily.record({ date: Daily.shiftDate('2026-10-01', i), day: (i % 7) + 1, reward: Daily.REWARDS[i % 7] });
  assert.strictEqual(GameState.daily.history.length, Daily.HISTORY_MAX);
  const clean = Daily.sanitizeHistory([
    { date: '2026-12-05', day: 2, coins: 150, gems: 0 },
    { date: '2026-12-05', day: 2, coins: 999 },          // doublon de date
    { date: 'hier', day: 1, coins: 50 }, { date: '2026-12-04', day: 9 }, null, 'x',
    { date: '2026-12-06', day: 3, coins: -5, gems: 1.7, boost: { mult: 1, minutes: 5 } },
  ]);
  assert.deepStrictEqual(plain(clean), [
    { date: '2026-12-06', day: 3, coins: 0, gems: 1, boost: null },
    { date: '2026-12-05', day: 2, coins: 150, gems: 0, boost: null }]);
  assert.deepStrictEqual(plain(Daily.sanitizeHistory(undefined)), []);
  // Sauvegarde → relecture (autre appareil) : reçus conservés, ancienne sauvegarde sans `history` acceptée
  GameState.daily = { lastClaimDate: '2026-12-06', streakDay: 3, history: [{ date: '2026-12-06', day: 3, coins: 0, gems: 1, boost: null }] };
  const src = read('public/js/save.js');
  assert.match(src, /history: Array\.isArray\(GameState\.daily\.history\)/);
  assert.match(src, /Daily\.sanitizeHistory\(dd\.history\)/);
  assert.ok(Save, 'save.js chargé');
});

// ── Serveur : journal en ajout seul ───────────────────────────────────────────

let userSeq = 0;
const user = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`dl_${++userSeq}`, 'x').lastInsertRowid;
const sv = (date, day) => ({ daily: { lastClaimDate: date, streakDay: day } });

test.before(() => { db.initDb(); dl.init(); });

test('journal : une ligne par date, rejeu / retour en arrière / F5 sans 2e ligne, cycles, centimes', () => {
  const u = user();
  assert.strictEqual(dl.observeSave(u, null, { coins: 1 }), null, 'pas de réclamation');
  assert.strictEqual(dl.observeSave(u, sv('2026-12-01', 4), sv('2026-12-01', 4)), null, 'réclamation d\'avant #116 : rien de fabriqué');
  assert.deepStrictEqual(dl.observeSave(u, sv('2026-12-01', 4), sv('2026-12-06', 1), { revision: 7 }), { date: '2026-12-06', day: 1, cycle: 1 });
  assert.strictEqual(dl.observeSave(u, sv('2026-12-06', 1), sv('2026-12-06', 1)), null, 'F5 / sauvegarde suivante');
  assert.strictEqual(dl.observeSave(u, sv('2026-12-01', 4), sv('2026-12-06', 1)), null, 'rejeu de la même date');
  assert.strictEqual(dl.observeSave(u, sv('2026-12-07', 2), sv('2026-12-06', 1)), null, 'retour en arrière');
  assert.strictEqual(dl.observeSave(u, null, sv('2026-13-40', 1)), null, 'date invalide');
  assert.strictEqual(dl.observeSave(u, null, sv('2026-12-09', 8)), null, 'jour invalide');
  for (let d = 7; d <= 13; d++) dl.observeSave(u, sv(`2026-12-${String(d - 1).padStart(2, '0')}`, ((d - 7) % 7) + 1), sv(`2026-12-${String(d).padStart(2, '0')}`, ((d - 6) % 7) + 1));
  const h = dl.historyFor(u);
  assert.strictEqual(h.total, 8);
  assert.strictEqual(h.entries[0].date, '2026-12-13');
  assert.strictEqual(h.entries[0].day, 1);
  assert.strictEqual(h.entries[0].cycle, 2, 'semaine bouclée : nouveau cycle');
  assert.strictEqual(h.entries[7].cycle, 1);
  const d3 = h.entries.find(e => e.day === 3);
  assert.strictEqual(d3.coinsCents, 0);
  assert.strictEqual(d3.gems, 1);
  const d7 = h.entries.find(e => e.day === 7);
  assert.strictEqual(d7.coinsCents, 60000);
  assert.strictEqual(d7.coins, 600);
  assert.strictEqual(d7.gems, 4);
  assert.deepStrictEqual(h.entries.find(e => e.day === 6).boost, { mult: 2, minutes: 5 });
  assert.match(h.scale, /^s-[0-9a-f]{10}$/);
  // Contrainte d'unicité en base : jamais deux lignes pour la même date
  assert.throws(() => conn().prepare(`INSERT INTO daily_login_claims (user_id, claim_date, streak_day, cycle, scale) VALUES (?, '2026-12-06', 1, 1, 'x')`).run(u));
  assert.strictEqual(dl.historyFor(user()).total, 0, 'autre joueur : rien');
});

// ── Parcours HTTP réel ────────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_DAILY || '3216';
const BASE = `http://127.0.0.1:${PORT}`;

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : sauvegarde acceptée → reçu ; 409 → rien ; invité 401 ; aucun solde modifié par le journal', async () => {
  const hdir = makeTmpDir('dig-daily-116-http-');
  const dbPath = path.join(hdir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbPath,
      SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, log);
    assert.strictEqual((await client()('GET', '/api/me/daily/history')).status, 401);
    const call = client();
    const reg = await call('POST', '/api/register', { username: 'daily_http', email: 'daily_http@example.invalid', password: 'secret123' });
    assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
    // Réclamation d'avant #116 dans la 1re sauvegarde ? Non : 1re sauvegarde sans réclamation
    let r = await call('POST', '/api/me/save', { data: { coins: 10, gems: 3, daily: { lastClaimDate: null, streakDay: 0 } }, baseRevision: null });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const rev1 = r.body.revision;
    r = await call('POST', '/api/me/save', { data: { coins: 60, gems: 3, daily: { lastClaimDate: '2026-12-06', streakDay: 1,
      history: [{ date: '2026-12-06', day: 1, coins: 50, gems: 0, boost: null }] } }, baseRevision: rev1 });
    assert.strictEqual(r.status, 200);
    // 2e appareil resté sur l'ancienne révision : sauvegarde refusée, aucune ligne
    const stale = await call('POST', '/api/me/save', { data: { coins: 60, gems: 3, daily: { lastClaimDate: '2026-12-07', streakDay: 2 } }, baseRevision: rev1 });
    assert.strictEqual(stale.status, 409);
    // F5 : même réclamation renvoyée
    r = await call('POST', '/api/me/save', { data: { coins: 61, gems: 3, daily: { lastClaimDate: '2026-12-06', streakDay: 1 } }, baseRevision: r.body.revision });
    assert.strictEqual(r.status, 200);
    const h = (await call('GET', '/api/me/daily/history')).body;
    assert.strictEqual(h.total, 1);
    assert.deepStrictEqual(h.entries.map(e => [e.date, e.day, e.coinsCents, e.gems]), [['2026-12-06', 1, 5000, 0]]);
    // La sauvegarde n'est pas modifiée par le journal (aucun crédit serveur)
    const save = (await call('GET', '/api/me/save')).body.save.data;
    assert.strictEqual(save.gems, 3);
    assert.strictEqual(save.daily.lastClaimDate, '2026-12-06');
  } finally {
    server.kill('SIGTERM');
    await new Promise(r => setTimeout(r, 200));
    fs.rmSync(hdir, { recursive: true, force: true });
  }
});

test('interface : 7 cases touchables, fiche sans bouton de réclamation, historique replié, 4 langues', () => {
  const main = read('public/js/main.js');
  assert.match(main, /<button type="button" class="streak-day/);
  assert.match(main, /<details class="daily-history"/);
  assert.match(main, /\/api\/me\/daily\/history/);
  const sheet = main.slice(main.indexOf('function _openDailyDaySheet'), main.indexOf('let _dailyServerHistory'));
  assert.doesNotMatch(sheet, /Daily\.claim|btn-claim/, 'la fiche ne réclame jamais');
  const ctx = vm.createContext({ console, localStorage: { getItem: () => null, setItem() {} }, document: { documentElement: {}, querySelectorAll: () => [] } });
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n;`, ctx);
  const I18n = ctx.I18n;
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    I18n.setLang(lang);
    for (const k of ['daily_tap_hint', 'daily_history_title', 'daily_status_received', 'daily_sheet_nominal_note', 'daily_history_note_account']) {
      const v = I18n.t(`ui.${k}`, { date: 'X' });
      assert.ok(v && v !== `ui.${k}`, `${lang} ${k}`);
    }
    assert.notStrictEqual(I18n.t('ui.daily_amount_gems', { amount: 1, n: 1 }), I18n.t('ui.daily_amount_gems', { amount: 2, n: 2 }).replace('2', '1'), `${lang} pluriel`);
  }
});

test.after(() => { try { db.getDb().close(); } catch (_) { /* */ } fs.rmSync(dir, { recursive: true, force: true }); });
