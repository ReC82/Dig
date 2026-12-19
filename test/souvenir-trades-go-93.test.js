/**
 * Tests #93 — GO du propriétaire du 17/12/2026 : échanges de souvenirs mensuels entre joueurs.
 *   - Accès : public (`trades_enabled`) ou avant-première par compte (« souvenir_trades », recette privée à deux
 *     comptes) ; les DEUX joueurs doivent y avoir accès ; accès retiré → propositions closes, exemplaires libérés.
 *   - Arrêt d'urgence `trades_stop` : tout bloqué (public comme pilote), réservations libérées, reprise confirmée.
 *   - Cartes authentiques : événement mensuel PUBLIC (archives comprises) ; événement de test, objet hebdomadaire,
 *     identifiant inconnu refusés ; jamais le dernier exemplaire.
 *   - Notifications persistantes : reçue, acceptée, refusée, annulée, expirée, contre-proposition, fermée, retour arrière.
 *   - Recherche de joueur, doubles d'un joueur, vue joueur, vue admin.
 *   - Contre-proposition atomique (échec → l'échange initial reste en attente) et rejouable (même requestId).
 *   - Destinataire : nouveau type → bonus existant (un par type), sans « première découverte » ajoutée.
 *   - Conditions anti-abus : assouplir exige une confirmation.
 *   - HTTP : /access sans erreur, routes protégées, recette à deux comptes de bout en bout.
 * Base temporaire hors server/data/. Lancer : npm test
 */
'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir');
const assert   = require('node:assert');
const crypto   = require('crypto');
const path     = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_TRADES_GO || '3254';
const BASE = `http://127.0.0.1:${PORT}`;

const dir = makeTmpDir('dig-trades-go-93-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const news         = require('../server/news');
const ev           = require('../server/monthlyEvents');
const inv          = require('../server/souvenirInventory');
const previews     = require('../server/previews');

const HOUR = 3_600_000;
const DAY = 86_400_000;
let season;
let seq = 0;

function newUser(name = `tg_user_${++seq}`, { ageDays = 30 } = {}) {
  const created = new Date(Date.now() - ageDays * DAY).toISOString().replace('T', ' ').slice(0, 19);
  return db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', created).lastInsertRowid;
}
const nameOf = id => db.getDb().prepare('SELECT username FROM users WHERE id = ?').get(id).username;
function mine(userId, n) {
  db.upsertDepthTracking(userId, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: n, last_gap: 0, updated_ms: Date.now(), dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
  badges.processSave(userId, { stats: { minedByType: { pierre: n } } });
}
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });
const item = (id, extra = {}) => ({ id, icon: '🎁', rarity: 'commun', chancePct: 50, minDepth: 0, dropFrom: [], names: tx(`Objet ${id}`), descs: tx(`Desc ${id}`), ...extra });
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Événement mensuel (créé en test puis passé public, comme un vrai mois publié) ; `ended` : archive. */
function monthly(id, items, { ended = false, audience = 'public', testers = ['tg_tester'] } = {}) {
  const start = ended ? Date.now() - 40 * DAY : Date.now() - HOUR;
  const end = ended ? Date.now() - 10 * DAY : Date.now() + 10 * DAY;
  ev.createEvent({ id, icon: '🧪', audience: 'test', testers, names: tx(`Mois ${id}`), taglines: tx('t'), startsAt: iso(Date.now() - HOUR), endsAt: iso(Date.now() + HOUR), items });
  ev.scheduleEvent(id, { confirmElapsed: true });
  db.getDb().prepare('UPDATE monthly_events SET audience = ?, starts_at = ?, ends_at = ? WHERE id = ?').run(audience, iso(start), iso(end), id);
}
function give(userId, eventId, itemId, extra) {
  db.getDb().prepare('INSERT OR IGNORE INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)').run(userId, eventId, itemId, iso(Date.now()));
  for (let i = 0; i < extra; i++) assert.ok(inv.mintDuplicate(userId, eventId, itemId, { maxCopies: 10 }));
}
/** Deux joueurs éligibles : A a X ×2, B a Y ×2 (Z : personne), dans un mois public archivé. */
function setup({ ended = true } = {}) {
  const a = newUser(), b = newUser();
  mine(a, 1000); mine(b, 1000);
  const e = `tg_${seq}`, X = `tgx_${seq}`, Y = `tgy_${seq}`, Z = `tgz_${seq}`;
  monthly(e, [item(X), item(Y), item(Z)], { ended });
  give(a, e, X, 1); give(b, e, Y, 1);
  return { a, b, e, X, Y, Z, offer: { eventId: e, itemId: X }, want: { eventId: e, itemId: Y } };
}
const kinds = uid => inv.notices(uid).map(n => n.kind);
const clean = () => assert.deepStrictEqual(inv.audit(), { orphanReservations: [], pendingWithoutReservation: [], overMinted: [] });
function pilot(ids) { previews.updateSettings('souvenir_trades', { mode: 'pilot', privateAccounts: [ids[0]], pilotAccounts: ids.slice(1) }); }
function previewOff() { previews.updateSettings('souvenir_trades', { mode: 'off' }); }

test.before(() => {
  db.initDb();
  newUser('tg_tester');
  blockCatalog.init();
  badges.init();
  news.init();
  ev.init();
  inv.init();
  previews.init();
  season = db.getActiveSeason();
  assert.ok(season);
});
test.after(() => { db.getDb().close(); });

test('accès : fermé par défaut ; avant-première par compte, des deux côtés ; accès retiré → proposition close', () => {
  const { a, b, offer, want } = setup();
  const c = newUser(); mine(c, 1000);
  assert.deepStrictEqual(inv.tradeAccess(a), { allowed: false, reason: 'closed', public: false });
  assert.strictEqual(inv.tradeAccess(null).reason, 'guest');
  assert.throws(() => inv.playerView(a), e => e.code === 'trades_disabled');
  pilot([a, b]);
  try {
    assert.strictEqual(inv.tradeAccess(a).allowed, true);
    assert.strictEqual(inv.tradeAccess(c).allowed, false, 'compte non listé');
    assert.throws(() => inv.propose(a, { to: nameOf(c), offer, want }), e => e.code === 'peer_closed', 'le destinataire doit avoir accès');
    const t = inv.propose(a, { to: nameOf(b), offer, want });
    assert.deepStrictEqual(kinds(b), ['received']);
    // B retiré de la liste pilote : la proposition est close au prochain passage, l'exemplaire de A libéré
    previews.updateSettings('souvenir_trades', { pilotAccounts: [] });
    inv.expireTrades();
    assert.strictEqual(inv.listTrades(a).find(x => x.id === t.id).status, 'cancelled');
    assert.strictEqual(inv.inventory(a).items[`${offer.eventId}/${offer.itemId}`].reserved, 0);
    assert.ok(kinds(a).includes('closed') && kinds(b).includes('closed'));
    clean();
  } finally { previewOff(); }
});

test('recette à deux comptes : proposition, acceptation, notifications, bonus du nouveau type, historique', () => {
  const { a, b, e, X, Y, offer, want } = setup();
  pilot([a, b]);
  try {
    const v = inv.playerView(a);
    assert.deepStrictEqual(v.myCards.map(c => [c.itemId, c.qty, c.tradeable]), [[X, 2, 1]]);
    assert.strictEqual(v.access.public, false);
    assert.strictEqual(v.limits.dailyMax, 10);
    assert.strictEqual(v.eligibility.ok, true);
    const t = inv.propose(a, { to: nameOf(b), offer, want, requestId: 'go-1' });
    assert.strictEqual(t.offer.names.fr, `Objet ${X}`);
    assert.strictEqual(t.offer.tradable, true);
    const vb = inv.playerView(b);
    assert.strictEqual(vb.trades.filter(x => x.status === 'pending' && !x.mine).length, 1, 'reçue');
    assert.strictEqual(inv.playerView(a).trades.filter(x => x.status === 'pending' && x.mine).length, 1, 'envoyée');
    assert.strictEqual(inv.markNoticesSeen(b), 1);
    assert.deepStrictEqual(kinds(b), []);
    inv.accept(b, t.id, { version: t.version });
    assert.deepStrictEqual(kinds(a), ['accepted']);
    // Chacun garde son exemplaire et reçoit un NOUVEAU type → bonus existant (un par type), sans découverte ajoutée
    const qa = inv.quantities(a), qb = inv.quantities(b);
    assert.deepStrictEqual([qa[`${e}/${X}`], qa[`${e}/${Y}`], qb[`${e}/${X}`], qb[`${e}/${Y}`]], [1, 1, 1, 1]);
    assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) AS n FROM monthly_event_finds WHERE user_id = ? AND item_id = ?').get(a, Y).n, 0);
    // souvenirEffects.forPlayer lit inv.quantities (ownedTypes) : le type reçu porte son bonus, une fois
    assert.match(require('fs').readFileSync(path.join(ROOT, 'server/souvenirEffects.js'), 'utf8'), /souvenirInventory'\)\.quantities\(userId\)/);
    // Plus aucun double : rien d'échangeable, le dernier exemplaire reste
    assert.deepStrictEqual(inv.playerView(a).myCards, []);
    assert.throws(() => inv.propose(a, { to: nameOf(b), offer: { eventId: e, itemId: Y }, want: offer }), x => x.code === 'no_free_copy');
    // Historique
    assert.strictEqual(inv.playerView(b).trades.find(x => x.id === t.id).status, 'completed');
    // Retour arrière admin : notifié aux deux
    inv.markNoticesSeen(a); inv.markNoticesSeen(b);
    inv.adminRollback(t.id, { reason: 'recette' });
    assert.deepStrictEqual([kinds(a), kinds(b)], [['rolled_back'], ['rolled_back']]);
    const adm = inv.adminTrades();
    assert.strictEqual(adm.trades[0].id, t.id);
    assert.strictEqual(adm.trades[0].status, 'rolled_back');
    assert.strictEqual(adm.preview.mode, 'pilot');
    clean();
  } finally { previewOff(); }
});

test('refus, annulation, expiration : exemplaire libéré et l\'autre joueur prévenu', () => {
  const { a, b, offer, want } = setup();
  pilot([a, b]);
  try {
    let t = inv.propose(a, { to: nameOf(b), offer, want });
    inv.decline(b, t.id);
    assert.ok(kinds(a).includes('declined'));
    t = inv.propose(a, { to: nameOf(b), offer, want });
    inv.cancel(a, t.id);
    assert.ok(kinds(b).includes('cancelled'));
    t = inv.propose(a, { to: nameOf(b), offer, want });
    inv.expireTrades(Date.now() + 49 * HOUR);
    assert.strictEqual(inv.listTrades(a).find(x => x.id === t.id).status, 'expired');
    assert.ok(kinds(a).includes('expired') && kinds(b).includes('expired'));
    assert.strictEqual(inv.inventory(a).items[`${offer.eventId}/${offer.itemId}`].tradeable, 1);
    clean();
  } finally { previewOff(); }
});

test('contre-proposition : atomique en cas d\'échec, rejouable, puis conclue', () => {
  const { a, b, e, X, Y, Z, offer, want } = setup();
  give(a, e, Z, 1);                       // A : Z ×2 aussi
  pilot([a, b]);
  try {
    const t = inv.propose(a, { to: nameOf(b), offer, want });
    // Échec forcé : B a déjà atteint son plafond de propositions en attente → l'échange initial reste en attente, rien n'est libéré
    inv.updateSettings({ trade_max_pending: 1 });
    const c0 = newUser(); mine(c0, 1000); give(c0, e, X, 1);
    pilot([a, b, c0]);
    const other = inv.propose(b, { to: nameOf(c0), offer: want, want: offer });
    assert.throws(() => inv.counter(b, t.id, { want: { eventId: e, itemId: Z } }), x => x.code === 'too_many_pending');
    assert.strictEqual(inv.listTrades(a).find(x => x.id === t.id).status, 'pending', 'tout ou rien');
    assert.strictEqual(inv.inventory(a).items[`${e}/${X}`].reserved, 1);
    inv.cancel(b, other.id);
    inv.updateSettings({ trade_max_pending: 5 }, { confirm: true });
    const c = inv.counter(b, t.id, { want: { eventId: e, itemId: Z }, requestId: 'ctr-1' });
    assert.strictEqual(inv.counter(b, t.id, { want: { eventId: e, itemId: Z }, requestId: 'ctr-1' }).id, c.id, 'rejeu : même contre-proposition');
    assert.ok(kinds(a).includes('countered'));
    assert.strictEqual(inv.listTrades(a).find(x => x.id === t.id).status, 'countered');
    assert.strictEqual(inv.inventory(a).items[`${e}/${X}`].reserved, 0, 'exemplaire de A libéré');
    const done = inv.accept(a, c.id);
    assert.strictEqual(done.status, 'completed');
    assert.strictEqual(inv.quantities(a)[`${e}/${Y}`], 1);
    assert.strictEqual(inv.quantities(b)[`${e}/${Z}`], 1);
    assert.strictEqual(inv.quantities(a)[`${e}/${Z}`], 1, 'A garde son dernier Z');
    clean();
  } finally { previewOff(); }
});

test('cartes authentiques : mois public (archives comprises) seulement ; test, hebdo et inconnu refusés', () => {
  const { a, b, e, X, offer, want } = setup({ ended: true });
  pilot([a, b]);
  try {
    assert.ok(inv.propose(a, { to: nameOf(b), offer, want }), 'archive : échangeable');
    // Événement de test : refusé même avec des doubles
    const te = `tgt_${seq}`, ti = `tgti_${seq}`;
    monthly(te, [item(ti), item(`${ti}b`)], { audience: 'test', testers: [nameOf(a)] });
    give(a, te, ti, 1);
    assert.throws(() => inv.propose(a, { to: nameOf(b), offer: { eventId: te, itemId: ti }, want }), x => x.status === 404);
    assert.ok(!inv.playerView(a).myCards.some(c => c.eventId === te), 'jamais listé');
    // Objet inconnu / hebdomadaire : jamais de double, jamais échangeable
    assert.strictEqual(inv.mintDuplicate(a, 'semaine_xyz', 'objet_xyz', { maxCopies: 3 }), null);
    assert.throws(() => inv.propose(a, { to: nameOf(b), offer: { eventId: 'semaine_xyz', itemId: 'objet_xyz' }, want }), x => x.status === 404);
    assert.throws(() => inv.propose(a, { to: nameOf(b), offer: { eventId: 'coins', itemId: 'gems' }, want }), x => x.status === 404);
    assert.strictEqual(inv.inventory(a).items[`${e}/${X}`].qty, 2);
  } finally { previewOff(); }
});

test('recherche de joueur et doubles d\'un joueur : comptes avec accès seulement, pseudo et nombres', () => {
  const { a, b, e, Y } = setup();
  const c = newUser(`${nameOf(b)}_zz`);
  pilot([a, b]);
  try {
    assert.deepStrictEqual(inv.searchPlayers(a, 'x').players, [], '2 caractères au moins');
    const found = inv.searchPlayers(a, nameOf(b)).players;
    assert.deepStrictEqual(found, [{ username: nameOf(b), canTrade: true, tradeable: 1, types: 1, reason: null }], 'sans accès : non listé ; jamais soi-même');
    assert.ok(!found.some(p => p.username === nameOf(c)));
    assert.deepStrictEqual(inv.searchPlayers(a, '%%').players, []);
    const cards = inv.playerCards(a, nameOf(b));
    assert.deepStrictEqual(cards.cards.map(x => [x.eventId, x.itemId, x.tradeable, x.iHave]), [[e, Y, 1, 0]]);
    assert.throws(() => inv.playerCards(a, nameOf(c)), x => x.code === 'no_user');
    assert.throws(() => inv.playerCards(a, nameOf(a)), x => x.code === 'no_user');
  } finally { previewOff(); }
});

test('arrêt d\'urgence : tout bloqué, réservations libérées, reprise confirmée ; assouplir exige une confirmation', () => {
  const { a, b, offer, want } = setup();
  pilot([a, b]);
  inv.updateSettings({ trades_enabled: 1 }, { confirm: true });
  try {
    const t = inv.propose(a, { to: nameOf(b), offer, want });
    inv.updateSettings({ trades_stop: 1 });
    assert.strictEqual(inv.listTrades(a).find(x => x.id === t.id).status, 'cancelled');
    assert.strictEqual(inv.inventory(a).items[`${offer.eventId}/${offer.itemId}`].reserved, 0);
    assert.strictEqual(inv.tradeAccess(a).reason, 'stopped');
    assert.throws(() => inv.propose(a, { to: nameOf(b), offer, want }), x => x.code === 'trades_stopped');
    assert.throws(() => inv.playerView(b), x => x.code === 'trades_stopped');
    assert.throws(() => inv.updateSettings({ trades_stop: 0 }), x => x.code === 'confirm_required');
    inv.updateSettings({ trades_stop: 0 }, { confirm: true });
    assert.strictEqual(inv.tradeAccess(a).reason, 'public');
    for (const k of [{ trade_min_account_days: 3 }, { trade_min_blocks: 100 }, { trade_daily_max: 20 }, { trade_ttl_hours: 72 }, { trade_max_pending: 9 }]) {
      assert.throws(() => inv.updateSettings(k), x => x.code === 'confirm_required', JSON.stringify(k));
    }
    assert.strictEqual(inv.updateSettings({ trade_daily_max: 5 }).trade_daily_max, 5, 'durcir : sans confirmation');
    inv.updateSettings({ trade_daily_max: 10 }, { confirm: true });
    clean();
  } finally { inv.updateSettings({ trades_enabled: 0, trades_stop: 0 }, { confirm: true }); previewOff(); }
});

test('plafond quotidien et concurrence : deux acceptations, un seul transfert', () => {
  const { a, b, e, X, offer, want } = setup();
  pilot([a, b]);
  try {
    const t = inv.propose(a, { to: nameOf(b), offer, want });
    const r1 = (() => { try { return inv.accept(b, t.id, { version: t.version }); } catch (x) { return x; } })();
    const r2 = (() => { try { return inv.accept(b, t.id, { version: t.version }); } catch (x) { return x; } })();
    assert.strictEqual(r1.status, 'completed');
    assert.ok(r2 instanceof inv.SouvenirError && ['not_pending', 'stale'].includes(r2.code));
    assert.strictEqual(inv.quantities(b)[`${e}/${X}`], 1);
    assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) AS n FROM souvenir_copy_log WHERE trade_id = ? AND action = 'transfer'").get(t.id).n, 2);
    clean();
  } finally { previewOff(); }
});

// ── HTTP ──────────────────────────────────────────────────────────────────────

test('HTTP : /access sans erreur, avant-première à deux comptes de bout en bout, admin', async () => {
  const adminSecret = crypto.randomBytes(16).toString('hex');
  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: path.join(dir, 'http.sqlite'), ADMIN_SECRET: adminSecret, SESSION_SECRET: crypto.randomBytes(16).toString('hex') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  const admin = { Authorization: `Bearer ${adminSecret}`, 'Content-Type': 'application/json' };
  const j = async (method, url, { cookie, body, headers } = {}) => {
    const r = await fetch(`${BASE}${url}`, { method, headers: { ...(headers || {}), ...(cookie ? { Cookie: cookie } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch (_) {}
    return { status: r.status, data };
  };
  try {
    let up = false;
    for (let i = 0; i < 100 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, log);
    assert.deepStrictEqual((await j('GET', '/api/souvenirs/trades/access')).data, { allowed: false, public: false, unread: 0 });
    assert.strictEqual((await j('GET', '/api/souvenirs/trades')).status, 401);
    assert.strictEqual((await j('GET', '/api/admin/souvenirs/trades')).status, 401);
    const reg = async name => {
      const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
      assert.strictEqual(r.status, 200);
      return r.headers.get('set-cookie').split(';')[0];
    };
    const ca = await reg('tghttpa'), cb = await reg('tghttpb');
    assert.strictEqual((await j('GET', '/api/souvenirs/trades/access', { cookie: ca })).data.allowed, false);
    assert.strictEqual((await j('GET', '/api/souvenirs/trades', { cookie: ca })).data.code, 'trades_disabled');
    // Avant-première pilote pour les deux comptes (panel 🧪 Avant-premières)
    const pv = await j('PUT', '/api/admin/previews/souvenir_trades', { headers: admin, body: { mode: 'pilot', privateAccounts: ['tghttpa'], pilotAccounts: ['tghttpb'] } });
    assert.strictEqual(pv.status, 200, JSON.stringify(pv.data));
    assert.deepStrictEqual((await j('GET', '/api/souvenirs/trades/access', { cookie: cb })).data, { allowed: true, public: false, unread: 0 });
    const view = await j('GET', '/api/souvenirs/trades', { cookie: ca });
    assert.strictEqual(view.status, 200);
    assert.deepStrictEqual(view.data.myCards, []);
    assert.deepStrictEqual(view.data.eligibility.reasons, ['account_too_new', 'not_enough_blocks'], 'conditions inchangées : un compte neuf ne peut pas échanger');
    const s = await j('GET', '/api/souvenirs/trades/players?q=tghttp', { cookie: ca });
    assert.deepStrictEqual(s.data.players.map(p => [p.username, p.canTrade]), [['tghttpb', false]]);
    const p = await j('POST', '/api/souvenirs/trades', { cookie: ca, body: { to: 'tghttpb', offer: { eventId: 'abc', itemId: 'abc' }, want: { eventId: 'abc', itemId: 'abd' } } });
    assert.strictEqual(p.status, 404);
    assert.strictEqual((await j('POST', '/api/souvenirs/trades/notices/seen', { cookie: ca, body: {} })).data.seen, 0);
    const adm = await j('GET', '/api/admin/souvenirs/trades', { headers: admin });
    assert.strictEqual(adm.status, 200);
    assert.strictEqual(adm.data.preview.mode, 'pilot');
    // Ouverture publique : décision distincte, « GO » exigé en plus de la confirmation
    const noGo = await j('PUT', '/api/admin/souvenirs/settings', { headers: admin, body: { settings: { trades_enabled: 1 }, confirm: true } });
    assert.deepStrictEqual([noGo.status, noGo.data.code], [400, 'go_required']);
    assert.strictEqual((await j('GET', '/api/admin/souvenirs', { headers: admin })).data.settings.trades_enabled, 0);
    // Arrêt d'urgence depuis le panel
    assert.strictEqual((await j('PUT', '/api/admin/souvenirs/settings', { headers: admin, body: { settings: { trades_stop: 1 } } })).status, 200);
    assert.strictEqual((await j('GET', '/api/souvenirs/trades', { cookie: ca })).data.code, 'trades_stopped');
    assert.strictEqual((await j('GET', '/api/souvenirs/trades/access', { cookie: ca })).data.allowed, false);
  } finally {
    server.kill();
  }
});

test('client : textes complets FR/EN/NL/ES, notification lisible, onglet et carte admin branchés', () => {
  const fs = require('fs');
  global.I18n = { getCurrent: () => 'fr', onLangChange: () => {}, has: () => false };
  const T = require('../public/js/trades.js');
  const keys = Object.keys(T._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(T._txt[l]).filter(k => !keys.includes(k)), [], `${l} : clé en trop`);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(keys.filter(k => !(k in T._txt[l])), [], `${l} : clé manquante`);
  // Chaque code d'erreur du serveur lié aux échanges a un message joueur
  const src = fs.readFileSync(path.join(ROOT, 'server/souvenirInventory.js'), 'utf8');
  const codes = [...new Set([...src.slice(src.indexOf('// ── Échanges')).matchAll(/'([a-z_]+)'\)/g)].map(m => m[1]))]
    .filter(c => /^(no_free_copy|daily_limit|too_many_pending|not_pending|stale|peer_not_eligible|not_eligible|peer_closed|duplicate_pending|trades_stopped|offer_gone)$/.test(c));
  for (const c of codes) assert.ok(T._txt.fr[`e_${c}`], c);
  const n = { id: 1, kind: 'accepted', trade: { mine: true, to: 'bob', from: 'ann', offer: { names: { fr: 'Pull' } }, want: { names: { fr: 'Lettre' } } } };
  assert.strictEqual(T.noticeText(n), 'bob a accepté ton échange : tu as reçu Lettre.');
  for (const k of ['received', 'countered', 'accepted', 'declined', 'cancelled', 'expired', 'closed', 'failed', 'rolled_back']) assert.ok(T._txt.fr[`n_${k}`], k);
  delete global.I18n;
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /id="coll-tab-trades"[^>]*hidden/);
  assert.match(html, /js\/trades\.js/);
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.match(main, /_loadTradesAccess\(\)/);
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.match(adm, /id="st-card"/);
  assert.match(adm, /souvenir-trades-admin\.js/);
});

test('admin : souvenir-trades-admin.js ne redéclare aucun nom global du panel (script classique partagé)', () => {
  const fs = require('fs');
  const top = src => new Set([...src.matchAll(/^(?:const|let|var|function|async function|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  const mine = top(fs.readFileSync(path.join(ROOT, 'public/admin/souvenir-trades-admin.js'), 'utf8'));
  for (const f of fs.readdirSync(path.join(ROOT, 'public/admin')).filter(x => x.endsWith('.js') && x !== 'souvenir-trades-admin.js')) {
    const other = top(fs.readFileSync(path.join(ROOT, 'public/admin', f), 'utf8'));
    assert.deepStrictEqual([...mine].filter(n => other.has(n)), [], f);
  }
});
