/**
 * Tests #93 — retour du propriétaire du 19/12/2026 : échanges communautaires 1 contre 1 sans saisie de pseudo.
 *   - Offre publique : double offert réservé dès la publication, dernier exemplaire protégé, même carte refusée,
 *     doublon refusé, rejouable (requestId), annulation / expiration / arrêt d'urgence libèrent la réserve.
 *   - Acceptation directe par un joueur éligible : transfert atomique ; une seule acceptation (la seconde → not_pending) ;
 *     auteur ne peut pas accepter sa propre offre ; preneur sans double libre → rien ne change, l'offre reste publique.
 *   - Limites anti-spam PARTAGÉES avec l'échange privé (propositions en attente, échanges par 24 h).
 *   - Liste : offres des autres seulement, auteurs non éligibles masqués, drapeaux compatible / nouveau pour moi.
 *   - Suggestions de partenaires sans saisie, raison concise et non privée dans la recherche par pseudo.
 *   - Textes du client présents dans les 4 langues.
 * Base temporaire hors server/data/. Lancer : npm test
 */
'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir');
const assert   = require('node:assert');
const path     = require('path');
const crypto   = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_TRADES_PUBLIC || '3287';
const BASE = `http://127.0.0.1:${PORT}`;

const dir = makeTmpDir('dig-trades-public-93-');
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

function newUser(name = `po_user_${++seq}`, { ageDays = 30 } = {}) {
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
const item = id => ({ id, icon: '🎁', rarity: 'commun', chancePct: 50, minDepth: 0, dropFrom: [], names: tx(`Objet ${id}`), descs: tx(`Desc ${id}`) });
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

function monthly(id, items) {
  ev.createEvent({ id, icon: '🧪', audience: 'test', testers: ['po_tester'], names: tx(`Mois ${id}`), taglines: tx('t'), startsAt: iso(Date.now() - HOUR), endsAt: iso(Date.now() + HOUR), items });
  ev.scheduleEvent(id, { confirmElapsed: true });
  db.getDb().prepare('UPDATE monthly_events SET audience = ?, starts_at = ?, ends_at = ? WHERE id = ?').run('public', iso(Date.now() - 40 * DAY), iso(Date.now() - 10 * DAY), id);
}
function give(userId, eventId, itemId, extra) {
  db.getDb().prepare('INSERT OR IGNORE INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)').run(userId, eventId, itemId, iso(Date.now()));
  for (let i = 0; i < extra; i++) assert.ok(inv.mintDuplicate(userId, eventId, itemId, { maxCopies: 10 }));
}
/** A a X ×2, B et C ont Y ×2 ; tous éligibles. Offre de A : X contre Y. */
function setup() {
  const a = newUser(), b = newUser(), c = newUser();
  mine(a, 1000); mine(b, 1000); mine(c, 1000);
  const e = `po_${seq}`, X = `pox_${seq}`, Y = `poy_${seq}`, Z = `poz_${seq}`;
  monthly(e, [item(X), item(Y), item(Z)]);
  give(a, e, X, 1); give(b, e, Y, 1); give(c, e, Y, 1);
  return { a, b, c, e, X, Y, Z, offer: { eventId: e, itemId: X }, want: { eventId: e, itemId: Y } };
}
const qty = (uid, e, i) => inv.inventory(uid).items[`${e}/${i}`] || { qty: 0, tradeable: 0, reserved: 0 };
const clean = () => assert.deepStrictEqual(inv.audit(), { orphanReservations: [], pendingWithoutReservation: [], overMinted: [] });
const status = id => db.getDb().prepare('SELECT status, to_user FROM souvenir_trades WHERE id = ?').get(id);

test.before(() => {
  db.initDb();
  newUser('po_tester');
  blockCatalog.init();
  badges.init();
  news.init();
  ev.init();
  inv.init();
  previews.init();
  season = db.getActiveSeason();
  assert.ok(season);
  inv.updateSettings({ trades_enabled: 1 }, { confirm: true });
});
test.after(() => { db.getDb().close(); });

test('schéma : colonne is_public ajoutée, init idempotent', () => {
  inv.init(); inv.init();
  assert.ok(db.getDb().prepare('PRAGMA table_info(souvenir_trades)').all().some(c => c.name === 'is_public'));
});

test('publication : réserve le double, dernier exemplaire protégé, doublon et même carte refusés, rejouable', () => {
  const { a, e, X, offer, want } = setup();
  assert.throws(() => inv.publishOffer(a, { offer, want: offer }), err => err.code === 'same_type');
  const t = inv.publishOffer(a, { offer, want, requestId: 'r1' });
  assert.strictEqual(t.public, true);
  assert.strictEqual(t.to, null);
  assert.strictEqual(t.status, 'pending');
  assert.deepStrictEqual([qty(a, e, X).qty, qty(a, e, X).reserved, qty(a, e, X).tradeable], [2, 1, 0]);
  assert.strictEqual(inv.publishOffer(a, { offer, want, requestId: 'r1' }).id, t.id, 'même requestId : même offre');
  assert.throws(() => inv.publishOffer(a, { offer, want }), err => err.code === 'duplicate_pending');
  assert.throws(() => inv.publishOffer(a, { offer, want: { eventId: e, itemId: `poz_${seq}` } }), err => err.code === 'no_free_copy', 'dernier exemplaire jamais offert');
  // L'offre apparaît dans « Envoyées » de l'auteur, pas chez les autres
  assert.ok(inv.listTrades(a).some(x => x.id === t.id && x.mine && x.public));
  clean();
});

test('acceptation directe : transfert atomique, une seule acceptation, notification à l\'auteur', () => {
  const { a, b, c, e, X, Y, offer, want } = setup();
  const t = inv.publishOffer(a, { offer, want });
  assert.throws(() => inv.acceptOffer(a, t.id), err => err.code === 'self_trade');
  const done = inv.acceptOffer(b, t.id, { version: t.version });
  assert.strictEqual(done.status, 'completed');
  assert.strictEqual(done.to, nameOf(b));
  assert.deepStrictEqual([qty(a, e, X).qty, qty(a, e, Y).qty, qty(b, e, X).qty, qty(b, e, Y).qty], [1, 1, 1, 1]);
  // Seconde acceptation (C, onglet resté ouvert) : refusée, rien ne bouge
  assert.throws(() => inv.acceptOffer(c, t.id, { version: t.version }), err => err.code === 'not_pending');
  assert.deepStrictEqual([qty(c, e, Y).qty, qty(c, e, X).qty], [2, 0]);
  assert.ok(inv.notices(a).some(n => n.kind === 'accepted' && n.trade.id === t.id && n.trade.to === nameOf(b)));
  assert.ok(inv.listTrades(b).some(x => x.id === t.id && x.status === 'completed'), 'historique du preneur');
  clean();
});

test('preneur sans double libre de la carte recherchée : refus, l\'offre reste publique et réservée', () => {
  const { a, e, X, offer, want } = setup();
  const d = newUser(); mine(d, 1000);
  const t = inv.publishOffer(a, { offer, want });
  assert.throws(() => inv.acceptOffer(d, t.id), err => err.code === 'no_free_copy');
  assert.deepStrictEqual(status(t.id), { status: 'pending', to_user: 0 });
  assert.strictEqual(qty(a, e, X).reserved, 1);
  clean();
});

test('version périmée et offre privée refusées par acceptOffer', () => {
  const { a, b, offer, want } = setup();
  const t = inv.publishOffer(a, { offer, want });
  assert.throws(() => inv.acceptOffer(b, t.id, { version: t.version + 5 }), err => err.code === 'stale');
  const p = inv.propose(b, { to: nameOf(a), offer: want, want: offer });
  assert.throws(() => inv.acceptOffer(a, p.id), err => err.code === 'no_trade', 'un échange privé ne se prend pas comme une offre publique');
  // Et l'offre publique ne s'accepte / refuse pas par la route privée
  assert.throws(() => inv.accept(b, t.id), err => err.code === 'no_trade');
  assert.throws(() => inv.decline(b, t.id), err => err.code === 'no_trade');
  inv.cancel(a, t.id); inv.cancel(b, p.id);
  clean();
});

test('annulation, expiration et arrêt d\'urgence libèrent la réserve', () => {
  const { a, b, e, X, offer, want } = setup();
  const t1 = inv.publishOffer(a, { offer, want });
  assert.strictEqual(inv.cancel(a, t1.id).status, 'cancelled');
  assert.strictEqual(qty(a, e, X).reserved, 0);
  const t2 = inv.publishOffer(a, { offer, want });
  inv.expireTrades(Date.now() + 100 * HOUR);
  assert.strictEqual(status(t2.id).status, 'expired');
  assert.strictEqual(qty(a, e, X).reserved, 0);
  assert.ok(inv.notices(a).some(n => n.kind === 'expired' && n.trade.id === t2.id));
  const t3 = inv.publishOffer(a, { offer, want });
  inv.updateSettings({ trades_stop: 1 });
  try {
    assert.strictEqual(status(t3.id).status, 'cancelled');
    assert.strictEqual(qty(a, e, X).reserved, 0);
    assert.throws(() => inv.publicOffers(b), err => err.code === 'trades_stopped');
    assert.throws(() => inv.publishOffer(a, { offer, want }), err => err.code === 'trades_stopped');
  } finally { inv.updateSettings({ trades_stop: 0 }, { confirm: true }); }
  clean();
});

test('limites anti-spam partagées avec l\'échange privé', () => {
  const a = newUser(), b = newUser(), c2 = newUser();
  mine(a, 1000); mine(b, 1000); mine(c2, 1000);
  const e = `pol_${++seq}`;
  monthly(e, [item(`lx_${seq}`), item(`lw_${seq}`), item(`ly_${seq}`), item(`lz_${seq}`)]);
  const X = { eventId: e, itemId: `lx_${seq}` }, W = { eventId: e, itemId: `lw_${seq}` }, Y = { eventId: e, itemId: `ly_${seq}` }, Z = { eventId: e, itemId: `lz_${seq}` };
  give(a, e, X.itemId, 2); give(a, e, W.itemId, 1); give(b, e, Y.itemId, 2); give(c2, e, Y.itemId, 1);
  inv.updateSettings({ trade_max_pending: 2 });
  try {
    inv.publishOffer(a, { offer: X, want: Y });
    inv.propose(a, { to: nameOf(b), offer: W, want: Y });
    assert.throws(() => inv.publishOffer(a, { offer: X, want: Z }), err => err.code === 'too_many_pending');
    for (const t of inv.listTrades(a).filter(x => x.status === 'pending')) inv.cancel(a, t.id);
    // Limite quotidienne partagée : 1 échange privé conclu → l'acceptation d'une offre publique est refusée
    inv.updateSettings({ trade_daily_max: 1 });
    const t = inv.publishOffer(a, { offer: X, want: Y });
    const p = inv.propose(a, { to: nameOf(b), offer: W, want: Y });
    inv.accept(b, p.id);
    assert.throws(() => inv.acceptOffer(c2, t.id), err => err.code === 'daily_limit');
    assert.deepStrictEqual(status(t.id), { status: 'pending', to_user: 0 }, 'rien n\'a changé');
    inv.cancel(a, t.id);
  } finally { inv.updateSettings({ trade_max_pending: 5, trade_daily_max: 10 }, { confirm: true }); }
  clean();
});

test('liste des offres : autres joueurs, auteurs non éligibles masqués, compatible / nouveau pour moi', () => {
  const { a, b, c, e, X, Y, offer, want } = setup();
  const t = inv.publishOffer(a, { offer, want });
  const viewB = inv.publicOffers(b);
  const o = viewB.offers.find(x => x.id === t.id);
  assert.ok(o, 'offre visible par B');
  assert.strictEqual(o.compatible, true);
  assert.strictEqual(o.newForMe, true);
  assert.strictEqual(o.from, nameOf(a));
  assert.ok(!('fromId' in o) && !('created_at' in o));
  assert.ok(!inv.publicOffers(a).offers.some(x => x.id === t.id), 'pas ses propres offres');
  // Cartes qu'on peut chercher (#175) : toutes celles des mois commencés ; Y possédée par B, X et Z (jamais vues) masquées
  const wl = inv.publicOffers(b).wantable.filter(w => w.eventId === e);
  assert.strictEqual(wl.length, 3);
  assert.deepStrictEqual(wl.filter(w => w.iHave).map(w => w.itemId), [Y]);
  assert.ok(wl.filter(w => !w.iHave).every(w => w.masked && w.itemId.startsWith('~')));
  const fut = `pof_${++seq}`;
  ev.createEvent({ id: fut, icon: '🧪', audience: 'test', testers: ['po_tester'], names: tx('F'), taglines: tx('t'), startsAt: iso(Date.now() - HOUR), endsAt: iso(Date.now() + HOUR), items: [item(`pofi_${seq}`)] });
  ev.scheduleEvent(fut, { confirmElapsed: true });
  db.getDb().prepare('UPDATE monthly_events SET audience = ?, starts_at = ?, ends_at = ? WHERE id = ?').run('public', iso(Date.now() + 5 * DAY), iso(Date.now() + 30 * DAY), fut);
  assert.throws(() => inv.publishOffer(b, { offer: want, want: { eventId: fut, itemId: `pofi_${seq}` } }), err => err.status === 404, 'mois à venir : jamais demandé');
  const d = newUser(); mine(d, 1000);
  const od = inv.publicOffers(d).offers.find(x => x.id === t.id);
  assert.strictEqual(od.compatible, false, 'D n\'a pas de double de Y');
  // Auteur devenu non éligible (suspension anti-bot) : offre masquée et non acceptable
  db.getDb().prepare("INSERT INTO antibot_suspensions (user_id, level, starts_ms, ends_ms, status) VALUES (?, 1, ?, ?, 'active')").run(a, Date.now(), Date.now() + DAY);
  try {
    assert.ok(!inv.publicOffers(c).offers.some(x => x.id === t.id));
    assert.throws(() => inv.acceptOffer(c, t.id), err => err.code === 'peer_not_eligible');
  } finally { db.getDb().prepare('DELETE FROM antibot_suspensions WHERE user_id = ?').run(a); }
  // Preneur non éligible
  const young = newUser(undefined, { ageDays: 0 }); give(young, e, Y, 1);
  assert.throws(() => inv.acceptOffer(young, t.id), err => err.code === 'not_eligible');
  assert.strictEqual(qty(young, e, X).qty, 0);
  inv.cancel(a, t.id);
  clean();
});

test('suggestions sans saisie : partenaires éligibles ayant une carte nouvelle pour moi', () => {
  const { a, b, c } = setup();
  const sug = inv.suggestPartners(a, { limit: 20 }).players.map(p => p.username);
  assert.ok(sug.includes(nameOf(b)) && sug.includes(nameOf(c)));
  const p = inv.suggestPartners(a, { limit: 20 }).players.find(x => x.username === nameOf(b));
  assert.ok(p.newForMe >= 1 && p.newForThem >= 1);
  assert.deepStrictEqual(Object.keys(p).sort(), ['newForMe', 'newForThem', 'tradeable', 'username']);
  // Non éligible : jamais suggéré
  const young = newUser(undefined, { ageDays: 0 });
  const e2 = `poe_${seq}`; monthly(e2, [item(`poq_${seq}`)]); give(young, e2, `poq_${seq}`, 1);
  assert.ok(!inv.suggestPartners(a, { limit: 20 }).players.some(x => x.username === nameOf(young)));
  // Recherche par pseudo : raison concise, sans détail privé
  const r = inv.searchPlayers(a, nameOf(young)).players.find(x => x.username === nameOf(young));
  assert.deepStrictEqual([r.canTrade, r.reason], [false, 'not_eligible']);
  const lonely = newUser(); mine(lonely, 1000);
  const r2 = inv.searchPlayers(a, nameOf(lonely)).players.find(x => x.username === nameOf(lonely));
  assert.deepStrictEqual([r2.canTrade, r2.reason], [true, 'no_doubles']);
});

test('client : textes des offres publiques dans les 4 langues', () => {
  global.I18n = undefined;
  const T = require('../public/js/trades.js')._txt;
  const keys = Object.keys(T.fr);
  for (const k of ['t_offers', 'offers_publish', 'f_compatible', 'f_missing', 'confirm_take', 'sug_title', 'why_not_eligible', 'why_no_doubles', 'public_line']) {
    assert.ok(keys.includes(k), `clé ${k}`);
  }
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(T[l]).filter(k => !(k in T.fr)), [], l), assert.deepStrictEqual(keys.filter(k => !(k in T[l])), [], `${l} complet`);
});

test('HTTP multi-comptes : publication, liste, deux acceptations simultanées → une seule réussit, suggestions, recherche', async () => {
  // Le serveur et le test partagent la même base temporaire (WAL) : le test prépare souvenirs et comptes, le serveur sert.
  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: process.env.DB_FILE,
      ADMIN_SECRET: crypto.randomBytes(16).toString('hex'), SESSION_SECRET: crypto.randomBytes(16).toString('hex') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  const j = async (method, url, { cookie, body } = {}) => {
    const r = await fetch(`${BASE}${url}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch (_) {}
    return { status: r.status, data };
  };
  try {
    let up = false;
    for (let i = 0; i < 100 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, log);
    const reg = async name => {
      const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
      assert.strictEqual(r.status, 200, await r.text());
      return r.headers.get('set-cookie').split(';')[0];
    };
    const ca = await reg('pohttpa'), cb = await reg('pohttpb'), cc = await reg('pohttpc');
    const id = n => db.getDb().prepare('SELECT id FROM users WHERE username = ?').get(n).id;
    const [a, b, c] = ['pohttpa', 'pohttpb', 'pohttpc'].map(id);
    db.getDb().prepare("UPDATE users SET created_at = datetime('now', '-30 days') WHERE id IN (?, ?, ?)").run(a, b, c);
    for (const u of [a, b, c]) mine(u, 1000);
    const e = `poh_${++seq}`, X = `phx_${seq}`, Y = `phy_${seq}`;
    monthly(e, [item(X), item(Y)]);
    give(a, e, X, 1); give(b, e, Y, 1); give(c, e, Y, 1);
    assert.strictEqual((await j('GET', '/api/souvenirs/trades/offers')).status, 401);
    const pub = await j('POST', '/api/souvenirs/trades/offers', { cookie: ca, body: { offer: { eventId: e, itemId: X }, want: { eventId: e, itemId: Y }, requestId: 'h1' } });
    assert.strictEqual(pub.status, 200, JSON.stringify(pub.data));
    const replay = await j('POST', '/api/souvenirs/trades/offers', { cookie: ca, body: { offer: { eventId: e, itemId: X }, want: { eventId: e, itemId: Y }, requestId: 'h1' } });
    assert.strictEqual(replay.data.trade.id, pub.data.trade.id, 'double clic : même offre');
    const list = await j('GET', '/api/souvenirs/trades/offers', { cookie: cb });
    const o = list.data.offers.find(x => x.id === pub.data.trade.id);
    assert.ok(o && o.compatible && o.newForMe && o.from === 'pohttpa');
    assert.ok(list.data.counts.compatible >= 1);
    // B et C acceptent en même temps : une seule acceptation réussit
    const [rb, rc] = await Promise.all([
      j('POST', `/api/souvenirs/trades/offers/${o.id}/accept`, { cookie: cb, body: { version: o.version } }),
      j('POST', `/api/souvenirs/trades/offers/${o.id}/accept`, { cookie: cc, body: { version: o.version } }),
    ]);
    const st = [rb.status, rc.status].sort();
    assert.deepStrictEqual(st, [200, 409], JSON.stringify([rb.data, rc.data]));
    const loser = rb.status === 409 ? rb : rc;
    assert.ok(['not_pending', 'stale'].includes(loser.data.code));
    assert.strictEqual(qty(a, e, X).qty + qty(b, e, X).qty + qty(c, e, X).qty, 2, 'aucun exemplaire créé ni perdu');
    assert.strictEqual(qty(a, e, Y).qty, 1);
    const va = await j('GET', '/api/souvenirs/trades', { cookie: ca });
    assert.ok(va.data.notices.some(n => n.kind === 'accepted'));
    // Suggestions et recherche
    const sg = await j('GET', '/api/souvenirs/trades/suggestions', { cookie: ca });
    assert.strictEqual(sg.status, 200);
    assert.ok(Array.isArray(sg.data.players));
    const sr = await j('GET', '/api/souvenirs/trades/players?q=pohttp', { cookie: ca });
    assert.ok(sr.data.players.every(p => 'reason' in p));
    clean();
  } finally {
    server.kill();
  }
});
