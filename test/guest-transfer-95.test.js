/**
 * Partie invitée → compte (ticket #95) : transfert contrôlé par le serveur et grande fenêtre de rappel.
 *  - POST /api/me/guest-transfer : une seule fois, seulement sur un compte sans partie, rejeu idempotent,
 *    journal, refus explicites et récupérables, aucun point classé rétroactif ;
 *  - réglages admin du rappel (seuil, espacement) validés et transmis au jeu ;
 *  - DigGuest (navigateur) : copie de secours au transferId stable, rappel dû au seuil puis espacé,
 *    jamais affiché quand le jeu ne le permet pas ;
 *  - main.js : copie AVANT inscription/connexion, message « progression sauvegardée » seulement après
 *    réponse du serveur, partie invitée jamais écrasée à la connexion d'un compte déjà joué.
 * Serveur de test sur un port dédié, base temporaire (hors server/data/), jamais la production.
 * Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const Database = require('better-sqlite3');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const vm       = require('vm');
const { spawn } = require('child_process');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_GUEST || '3195';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');
const read  = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let dir, dbPath, server, db, seasonId;

async function startServer() {
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: dbPath, ADMIN_SECRET: ADMIN,
      SESSION_SECRET: crypto.randomBytes(16).toString('hex') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 150; i++) {
    try { await fetch(`${BASE}/api/version`); return; } catch (_) {}
    if (server.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`Serveur de test non démarré :\n${log}`);
}

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

async function newPlayer(name) {
  const call = client();
  const r = await call('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  return { call, id: r.body.user.id };
}

/** Partie invitée réaliste : 15 blocs cassés, 12 m, compteurs de saison remplis par le navigateur. */
const guestSave = (extra = {}) => ({
  saveVersion: 16, lastSaveTime: Date.now(), coins: 345, gems: 3, depth: 12, pickaxeLevel: 2, damage: 2, relicFragments: 2,
  upgrades: { luck: 1, bag: 0, autodig: 0, fragment_shop: 0, block_reroll: 0 }, collection: [], quests: {},
  stats: { blocksDestroyed: 15, totalCoinsEarned: 400, gemsFound: 3, chestsFound: 0, totalUpgradesBought: 2, minedByType: {} },
  shopChestsBought: { simple: 0, rare: 0, antique: 0 },
  seasonStats: { seasonId, maxDepth: 12, manualBlocks: 15, autoBlocks: 0, manualClicks: 120, suspiciousScore: 0, suspiciousBlocks: 0,
    throttledHits: 0, regularityScore: 0, isActive: true },
  ...extra,
});
const tid = () => crypto.randomUUID();
const saveRow = id => db.prepare('SELECT data, version FROM user_saves WHERE user_id = ?').get(id);
const events = (id, type) => db.prepare('SELECT metadata FROM user_events WHERE user_id = ? AND event_type = ?').all(id, type);
const admin = (method, url, body) => client()(method, url, body, { Authorization: `Bearer ${ADMIN}` });

test.before(async () => {
  dir = makeTmpDir('dig-guest-95-');
  dbPath = path.join(dir, 'guest-95.sqlite');
  await startServer();
  db = new Database(dbPath);
  const r = await client()('GET', '/api/seasons/current');
  seasonId = r.body.season.id;
  assert.ok(seasonId);
});

test.after(() => {
  if (db) db.close();
  if (server) server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

// ── Serveur ───────────────────────────────────────────────────────────────────

test('inscription : la partie invitée est rattachée telle quelle, sans point classé rétroactif, et journalisée', async () => {
  const { call, id } = await newPlayer('guest95a');
  const transferId = tid();
  const r = await call('POST', '/api/me/guest-transfer', { data: guestSave(), transferId });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.revision, 1);
  const data = JSON.parse(saveRow(id).data);
  // Vrais acquis conservés à l'identique (aucun gain ajouté, aucune perte)
  for (const [k, v] of Object.entries({ coins: 345, gems: 3, depth: 12, pickaxeLevel: 2, relicFragments: 2 })) assert.strictEqual(data[k], v, k);
  assert.strictEqual(data.upgrades.luck, 1);
  assert.strictEqual(data.stats.blocksDestroyed, 15);
  // Compteurs classés remis à zéro ; saison et profondeur max gardées
  for (const k of ['manualBlocks', 'manualClicks', 'autoBlocks', 'suspiciousScore', 'suspiciousBlocks', 'throttledHits', 'regularityScore']) {
    assert.strictEqual(data.seasonStats[k], 0, k);
  }
  assert.strictEqual(data.seasonStats.seasonId, seasonId);
  assert.strictEqual(data.seasonStats.maxDepth, 12);
  assert.strictEqual(data.guestTransfer.id, transferId);
  // La réponse contient la sauvegarde à appliquer et le résumé
  assert.strictEqual(r.body.save.data.coins, 345);
  assert.strictEqual(r.body.save.revision, 1);
  assert.deepStrictEqual(r.body.summary, { coins: 345, gems: 3, fragments: 2, depth: 12, pickaxeLevel: 2, blocks: 15, guestManualBlocks: 15 });
  // Journal : un événement, aucune donnée personnelle
  const ev = events(id, 'guest_save_transferred');
  assert.strictEqual(ev.length, 1);
  const meta = JSON.parse(ev[0].metadata);
  assert.strictEqual(meta.transferId, transferId);
  assert.strictEqual(meta.summary.guestManualBlocks, 15);
  assert.doesNotMatch(ev[0].metadata, /guest95a|example/);
  // Classement : rien de crédité par le transfert
  const rank = db.prepare('SELECT manual_blocks, effective_manual_blocks FROM season_rankings WHERE user_id = ?').get(id);
  assert.ok(!rank || (rank.manual_blocks === 0 && (rank.effective_manual_blocks ?? 0) === 0), JSON.stringify(rank));

  // La partie continue : sauvegarde ordinaire suivante, compteurs repartis de zéro → seuls les nouveaux blocs comptent
  const next = guestSave({ coins: 360, depth: 14, stats: { ...guestSave().stats, blocksDestroyed: 17 },
    seasonStats: { ...data.seasonStats, maxDepth: 14, manualBlocks: 2, manualClicks: 9, isActive: true } });
  const s = await call('POST', '/api/me/save', { data: next, baseRevision: 1 });
  assert.strictEqual(s.status, 200, JSON.stringify(s.body));
  const after = db.prepare('SELECT manual_blocks, effective_manual_blocks FROM season_rankings WHERE user_id = ? AND season_id = ?').get(id, seasonId);
  assert.ok(after && after.manual_blocks <= 2 && (after.effective_manual_blocks ?? 0) <= 2, JSON.stringify(after));
});

test('double envoi / réponse perdue : rejeu idempotent, rien n\'est réécrit ; autre transfert refusé', async () => {
  const { call, id } = await newPlayer('guest95b');
  const transferId = tid();
  const [a, b] = await Promise.all([
    call('POST', '/api/me/guest-transfer', { data: guestSave(), transferId }),
    call('POST', '/api/me/guest-transfer', { data: guestSave({ coins: 999 }), transferId }),
  ]);
  assert.deepStrictEqual([a.status, b.status], [200, 200], JSON.stringify([a.body, b.body]));
  assert.strictEqual([a.body, b.body].filter(x => x.replayed).length, 1);
  assert.strictEqual(saveRow(id).version, 1);
  assert.strictEqual(events(id, 'guest_save_transferred').length, 1);
  const kept = JSON.parse(saveRow(id).data).coins;
  // F5 pendant l'envoi : même transferId → rejoué, version inchangée
  const again = await call('POST', '/api/me/guest-transfer', { data: guestSave({ coins: 5000 }), transferId });
  assert.strictEqual(again.status, 200);
  assert.strictEqual(again.body.replayed, true);
  assert.strictEqual(saveRow(id).version, 1);
  assert.strictEqual(JSON.parse(saveRow(id).data).coins, kept);
  // Un AUTRE transfert (autre onglet, autre partie invitée) n'écrase jamais la partie du compte
  const other = await call('POST', '/api/me/guest-transfer', { data: guestSave({ coins: 1 }), transferId: tid() });
  assert.strictEqual(other.status, 409);
  assert.strictEqual(other.body.code, 'account_has_save');
  assert.strictEqual(JSON.parse(saveRow(id).data).coins, kept);
});

test('compte déjà joué (connexion) : la partie invitée ne l\'écrase jamais', async () => {
  const { call, id } = await newPlayer('guest95c');
  const own = { saveVersion: 16, coins: 7, depth: 3, stats: { blocksDestroyed: 2 }, seasonStats: { seasonId, maxDepth: 3, manualBlocks: 2, manualClicks: 10 } };
  assert.strictEqual((await call('POST', '/api/me/save', { data: own, baseRevision: null })).status, 200);
  const r = await call('POST', '/api/me/guest-transfer', { data: guestSave(), transferId: tid() });
  assert.strictEqual(r.status, 409);
  assert.strictEqual(r.body.code, 'account_has_save');
  assert.strictEqual(JSON.parse(saveRow(id).data).coins, 7);
  assert.strictEqual(saveRow(id).version, 1);
  assert.strictEqual(events(id, 'guest_save_transferred').length, 0);
});

test('partie incohérente : refus explicite, rien d\'écrit, nouvel essai possible avec une partie valable', async () => {
  const { call, id } = await newPlayer('guest95d');
  const transferId = tid();
  const cases = [
    guestSave({ depth: 50 }),                                  // 50 m avec 15 blocs cassés
    guestSave({ coins: -5 }),
    guestSave({ gems: 'beaucoup' }),
    guestSave({ depth: 0 }),
    guestSave({ stats: null }),
    guestSave({ coins: 1e18 }),
  ];
  for (const data of cases) {
    const r = await call('POST', '/api/me/guest-transfer', { data, transferId });
    assert.strictEqual(r.status, 400, JSON.stringify(data).slice(0, 80));
    assert.strictEqual(r.body.code, 'guest_save_invalid');
    assert.ok(Array.isArray(r.body.fields) && r.body.fields.length);
  }
  assert.strictEqual(saveRow(id), undefined);
  assert.strictEqual(events(id, 'guest_save_rejected').length, cases.length);
  for (const body of [{ data: guestSave(), transferId: 'x' }, { data: guestSave(), transferId: 42 }, { data: guestSave() }]) {
    const r = await call('POST', '/api/me/guest-transfer', body);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.code, 'invalid_id');
  }
  const ok = await call('POST', '/api/me/guest-transfer', { data: guestSave(), transferId });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(saveRow(id).version, 1);
});

test('sans session : 401 ; une autre page a la main (#35) : refusé', async () => {
  const anon = client();
  assert.strictEqual((await anon('POST', '/api/me/guest-transfer', { data: guestSave(), transferId: tid() })).status, 401);
  const { call, id } = await newPlayer('guest95e');
  const other = 'other-tab-1234567';
  assert.strictEqual((await call('POST', '/api/me/play/claim', { controllerId: other })).status, 200);
  const r = await call('POST', '/api/me/guest-transfer', { data: guestSave(), transferId: tid(), controllerId: 'mine-tab-12345678' });
  assert.strictEqual(r.status, 409);
  assert.strictEqual(r.body.notController, true);
  assert.strictEqual(saveRow(id), undefined);
});

test('réglages admin du rappel : bornes vérifiées et valeurs transmises au jeu', async () => {
  let cur = await client()('GET', '/api/seasons/current');
  assert.deepStrictEqual(cur.body.config.guestReminder, { firstBlocks: 20, everyBlocks: 60 });
  for (const [key, value] of [['guest_reminder_blocks', '-1'], ['guest_reminder_blocks', 'abc'], ['guest_reminder_every', '5'], ['guest_reminder_every', '100001']]) {
    const r = await admin('PUT', '/api/admin/config', { key, value });
    assert.strictEqual(r.status, 400, `${key}=${value}`);
  }
  assert.strictEqual((await admin('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: '35' })).status, 200);
  assert.strictEqual((await admin('PUT', '/api/admin/config', { key: 'guest_reminder_every', value: '100' })).status, 200);
  cur = await client()('GET', '/api/seasons/current');
  assert.deepStrictEqual(cur.body.config.guestReminder, { firstBlocks: 35, everyBlocks: 100 });
  assert.strictEqual((await admin('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: '0' })).status, 200);
  cur = await client()('GET', '/api/seasons/current');
  assert.strictEqual(cur.body.config.guestReminder.firstBlocks, 0);
  await admin('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: '20' });
  await admin('PUT', '/api/admin/config', { key: 'guest_reminder_every', value: '60' });
});

// ── Navigateur : DigGuest ─────────────────────────────────────────────────────

function fakeDom() {
  const els = new Map();
  const el = id => {
    if (!els.has(id)) {
      els.set(id, { id, hidden: id === 'guest-modal', textContent: '', innerHTML: '', dataset: {}, isConnected: true,
        listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, focus() { doc.activeElement = this; },
        querySelectorAll: () => [] });
    }
    return els.get(id);
  };
  const doc = { activeElement: null, getElementById: el };
  return { doc, el };
}

function loadGuest({ canShow = () => true } = {}) {
  const store = new Map();
  const { doc, el } = fakeDom();
  const ctx = {
    console, document: doc, crypto: { randomUUID: () => crypto.randomUUID() },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    t: (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k), escapeHtml: s => String(s), I18n: { getCurrent: () => 'fr' },
  };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/guestProgress.js')}\nthis.DigGuest = DigGuest;`, ctx);
  const G = ctx.DigGuest;
  G.init();
  let registered = 0;
  G.hooks({ canShow, onRegister: () => { registered++; } });
  return { G, store, el, registered: () => registered };
}

const browserSave = blocks => ({ coins: blocks * 3, depth: blocks + 1, pickaxeLevel: 2, gems: 1, relicFragments: 0, stats: { blocksDestroyed: blocks } });

test('DigGuest : rappel au seuil (20 par défaut), puis seulement après l\'espacement, jamais si le jeu ne le permet pas', () => {
  let allow = false;
  const { G, store, el, registered } = loadGuest({ canShow: () => allow });
  assert.strictEqual(G.onBlock(browserSave(19)), false);
  assert.strictEqual(G.onBlock(browserSave(20)), false, 'tutoriel / autre fenêtre : pas affiché');
  assert.strictEqual(store.has(G.REMIND_KEY), false, 'rien de consommé tant que non affiché');
  allow = true;
  assert.strictEqual(G.onBlock(browserSave(21)), true);
  assert.strictEqual(el('guest-modal').hidden, false);
  assert.strictEqual(el('guest-modal-title').textContent, 'guest.remind_title');
  assert.strictEqual(el('btn-guest-primary').textContent, 'guest.btn_register');
  assert.strictEqual(el('btn-guest-secondary').hidden, false);
  // Vraies valeurs de la partie sauvegardée, en grands chiffres
  const cards = el('guest-modal-cards').innerHTML;
  assert.match(cards, /63<\/strong>/);   // pièces
  assert.match(cards, /stats\.depth_val:\{"n":"22"\}/);
  assert.match(cards, /💎/);
  assert.doesNotMatch(cards, /🔮/, 'pas de fragments affichés à 0');
  // « Continuer sans compte » : fermé, rappel suivant seulement 60 blocs plus tard
  el('btn-guest-secondary').listeners.click();
  assert.strictEqual(el('guest-modal').hidden, true);
  assert.strictEqual(G.onBlock(browserSave(22)), false);
  assert.strictEqual(G.onBlock(browserSave(80)), false);
  assert.strictEqual(G.onBlock(browserSave(81)), true);
  // CTA principal : ouvre le formulaire d'inscription habituel
  el('btn-guest-primary').listeners.click();
  assert.strictEqual(registered(), 1);
  assert.strictEqual(el('guest-modal').hidden, true);
  // Échap ferme sans inscription
  G.configure({ firstBlocks: 5, everyBlocks: 10 });
  assert.strictEqual(G.onBlock(browserSave(91)), true);
  el('guest-modal').listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.strictEqual(el('guest-modal').hidden, true);
  assert.strictEqual(registered(), 1);
  // Seuil 0 = jamais ; valeurs invalides → défauts
  G.configure({ firstBlocks: 0, everyBlocks: 10 });
  assert.strictEqual(G.due(10_000), false);
  G.configure({ firstBlocks: -3, everyBlocks: 2 });
  assert.strictEqual(G.due(19, null), false);
  assert.strictEqual(G.due(20, null), true);
});

test('DigGuest : copie de secours au transferId stable, effacée seulement sur demande', () => {
  const { G } = loadGuest();
  assert.strictEqual(G.hasProgress({ depth: 1, coins: 0, stats: { blocksDestroyed: 0 } }), false);
  assert.strictEqual(G.snapshot({ depth: 1, coins: 0, stats: { blocksDestroyed: 0 } }), null, 'partie vide : aucune copie');
  const a = G.snapshot(browserSave(5));
  const b = G.snapshot(browserSave(9));
  assert.ok(a.transferId && a.transferId === b.transferId, 'même identifiant pour les renvois');
  assert.strictEqual(G.backup().data.stats.blocksDestroyed, 9);
  G.clearBackup();
  assert.strictEqual(G.backup(), null);
  assert.notStrictEqual(G.snapshot(browserSave(3)).transferId, a.transferId);
  assert.deepStrictEqual({ ...G.values(browserSave(4)) }, { coins: 12, depth: 5, pickaxeLevel: 2, gems: 1, fragments: 0, blocks: 4 });
});

// ── main.js : ordre des opérations ────────────────────────────────────────────

test('main.js : copie avant inscription, « sauvegardée » après confirmation serveur, compte joué jamais écrasé', () => {
  const js = read('public/js/main.js');
  const submit = js.slice(js.indexOf("_onAccountSubmit('form-account-login'"));
  assert.ok(submit.indexOf('DigGuest.snapshot(local)') < submit.indexOf('_doRegister('), 'copie avant la création du compte');
  assert.match(submit, /if \(!_showGuestOutcome\(\) && registering\) showAchievement\('✅', t\('account\.registered_play'\)\)/);
  const transfer = js.slice(js.indexOf('async function _transferGuest'), js.indexOf('function _scheduleGuestRetry'));
  // « saved » seulement après la réponse OK, copie effacée seulement à ce moment
  assert.ok(transfer.indexOf("res?.ok && res.data?.save") < transfer.indexOf('DigGuest.clearBackup()'));
  assert.strictEqual(transfer.split('DigGuest.clearBackup()').length, 2, 'un seul endroit efface la copie');
  const sync = js.slice(js.indexOf('async function _syncAfterLogin'), js.indexOf('// ── Onglet unique (#18)'));
  // Connexion à un compte joué : copie invitée gardée avant d'appliquer la partie du compte
  assert.ok(sync.indexOf('DigGuest.snapshot(local)') < sync.indexOf('_applyCloudSave(cloud)'));
  // Échec réseau : rien n'est poussé (pas de sauvegarde ordinaire qui contournerait le transfert)
  assert.match(sync, /if \(moved === 'retry' \|\| moved === 'locked'\) \{[\s\S]{0,200}?return;/);
  // Déconnexion : la partie invitée gardée revient
  const logout = js.slice(js.indexOf('async function _doLogout'), js.indexOf('// ── Sauvegarde cloud regroupée'));
  assert.match(logout, /_restoreGuestBackup\(\)/);
  // Fenêtre jamais par-dessus le tutoriel ou une autre fenêtre
  assert.match(js, /function _guestReminderCanShow\(\) \{[\s\S]{0,400}DigTutorial\.isActive\(\) && DigTutorial\.currentStep\(\) !== 0/);
});

test('index.html : fenêtre accessible et script chargé avant main.js', () => {
  const html = read('public/index.html');
  assert.match(html, /<div id="guest-modal" hidden role="dialog" aria-modal="true" aria-labelledby="guest-modal-title"/);
  assert.ok(html.indexOf('js/guestProgress.js') > 0 && html.indexOf('js/guestProgress.js') < html.indexOf('js/main.js'));
  const css = read('public/css/style.css');
  assert.match(css, /#guest-modal-inner \{[\s\S]{0,300}max-width: 560px;/);
  assert.match(css, /\.guest-card-value \{ font-size: 1\.6rem;/);
});
