/**
 * Tests #175 — cartes manquantes proposées dans une offre publique, identité masquée, parcours compact.
 *   - Cause du retour du 25/12 : seules les cartes ayant un double quelque part étaient listées ; quand tous les doubles sont
 *     au demandeur, aucune carte manquante. Désormais : toutes les cartes publiées des mois commencés, double ou non.
 *   - Jamais un mois à venir, un brouillon, une carte retirée ou une proposition ; jamais de nom, d'image ni d'identifiant.
 *   - Référence masquée acceptée à la publication, refusée si elle ne correspond à rien ; réservation et transfert inchangés.
 * Base temporaire. Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const fs     = require('fs');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-trades-175-'), 'unit.sqlite');
const db = require('../server/db');
const badges = require('../server/badges');
const ev = require('../server/monthlyEvents');
const inv = require('../server/souvenirInventory');

const HOUR = 3_600_000, DAY = 86_400_000;
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });
let season, seq = 0;
const sql = (q, ...a) => db.getDb().prepare(q).run(...a);

function user(name = `u175_${++seq}`) {
  const id = sql('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)', name, 'x', new Date(Date.now() - 30 * DAY).toISOString().replace('T', ' ').slice(0, 19)).lastInsertRowid;
  db.upsertDepthTracking(id, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0, accepted_depth: 1000, last_gap: 0,
    updated_ms: Date.now(), dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
  badges.processSave(id, { stats: { minedByType: { pierre: 1000 } } });
  return id;
}
function month(id, names, { start = -40 * DAY, end = -10 * DAY, status = 'scheduled' } = {}) {
  ev.createEvent({ id, icon: '🧪', audience: 'test', testers: ['t175'], names: tx(id), taglines: tx('t'), startsAt: iso(Date.now() - HOUR), endsAt: iso(Date.now() + HOUR),
    items: names.map(n => ({ id: `${id}_${n}`, icon: '🎁', rarity: 'rare', chancePct: 50, minDepth: 0, dropFrom: [], names: tx(`Secret ${n}`), descs: tx('d') })) });
  ev.scheduleEvent(id, { confirmElapsed: true });
  sql('UPDATE monthly_events SET audience = ?, starts_at = ?, ends_at = ?, status = ? WHERE id = ?', 'public', iso(Date.now() + start), iso(Date.now() + end), status, id);
}
function give(uid, e, n, extra = 0) {
  sql('INSERT OR IGNORE INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)', uid, e, `${e}_${n}`, iso(Date.now()));
  for (let i = 0; i < extra; i++) assert.ok(inv.mintDuplicate(uid, e, `${e}_${n}`, { maxCopies: 10 }));
}
const cardsOf = (uid, e) => inv.publicOffers(uid).wantable.filter(c => c.eventId === e);
const clean = () => assert.deepStrictEqual(inv.audit(), { orphanReservations: [], pendingWithoutReservation: [], overMinted: [] });

test.before(() => {
  db.initDb();
  require('../server/blockCatalog').init(); badges.init(); require('../server/news').init(); ev.init(); inv.init(); require('../server/previews').init();
  season = db.getActiveSeason();
  user('t175');
  inv.updateSettings({ trades_enabled: 1 }, { confirm: true });
});
test.after(() => { db.getDb().close(); });

test('cas du propriétaire : tous les doubles sont à moi → mes cartes manquantes sont proposées, en premier et masquées', () => {
  const a = user(), e = 'm175a';
  month(e, ['pull', 'lettre', 'renne', 'etoile']);
  give(a, e, 'pull', 1); give(a, e, 'lettre');
  const w = cardsOf(a, e);
  assert.deepStrictEqual(w.map(c => [c.iHave > 0, c.no]), [[false, 3], [false, 4], [true, 1], [true, 2]]);
  for (const c of w.slice(0, 2)) {
    assert.deepStrictEqual([c.masked, c.image, c.rarity, c.available], [true, null, 'rare', false]);
    assert.doesNotMatch(JSON.stringify(c), /Secret|renne|etoile|🎁/, 'ni nom, ni icône, ni identifiant parlant');
  }
  // Publier sans double disponible : l'offre attend ; mon dernier exemplaire reste protégé, le reste inchangé
  const t = inv.publishOffer(a, { offer: { eventId: e, itemId: `${e}_pull` }, want: { eventId: e, itemId: w[0].itemId } });
  assert.strictEqual(t.want.no, 3);
  assert.doesNotMatch(JSON.stringify(t.want), /Secret|renne/);
  assert.doesNotMatch(JSON.stringify(inv.playerView(a).trades.map(x => x.want)), /renne/i, '« Envoyées » reste masqué');
  assert.throws(() => inv.publishOffer(a, { offer: { eventId: e, itemId: `${e}_pull` }, want: { eventId: e, itemId: w[1].itemId } }), x => x.code === 'no_free_copy');
  // Un autre joueur trouve la carte puis un double : disponible, il accepte, je la découvre
  const b = user(); give(b, e, 'renne', 1);
  assert.strictEqual(cardsOf(a, e)[0].available, true);
  const seen = inv.publicOffers(b).offers.find(o => o.id === t.id);
  assert.deepStrictEqual([seen.compatible, seen.want.itemId], [true, `${e}_renne`], 'le possesseur voit la vraie carte');
  const c = user();
  assert.strictEqual(inv.publicOffers(c).offers.find(o => o.id === t.id).want.masked, true, 'un joueur sans la carte ne voit qu\'un numéro');
  inv.acceptOffer(b, t.id, { version: seen.version });
  const got = inv.playerView(a).trades.find(x => x.id === t.id);
  assert.strictEqual(got.want.names.fr, 'Secret renne');
  assert.throws(() => inv.acceptOffer(b, t.id), x => x.code === 'not_pending');
  clean();
});

test('double réservé ou joueur non éligible : pas « disponible »', () => {
  const a = user(), b = user(), e = 'm175b';
  month(e, ['un', 'deux']);
  give(a, e, 'un', 1); give(b, e, 'deux', 1);
  assert.strictEqual(cardsOf(a, e)[0].available, true);
  const t = inv.publishOffer(b, { offer: { eventId: e, itemId: `${e}_deux` }, want: cardsOf(b, e)[0] });
  assert.strictEqual(cardsOf(a, e)[0].available, false, 'réservé');
  inv.cancel(b, t.id);
  sql("INSERT INTO antibot_suspensions (user_id, level, starts_ms, ends_ms, status) VALUES (?, 1, ?, ?, 'active')", b, Date.now(), Date.now() + DAY);
  assert.strictEqual(cardsOf(a, e)[0].available, false, 'suspendu');
  clean();
});

test('jamais un mois à venir, un brouillon, une carte retirée ni une référence inventée', () => {
  const a = user(), e = 'm175c';
  month(e, ['un', 'deux', 'retiree']);
  month('m175fut', ['x'], { start: 5 * DAY, end: 30 * DAY });
  month('m175dra', ['x'], { status: 'draft' });
  give(a, e, 'un', 1);
  const refs = Object.fromEntries(['m175fut', 'm175dra'].map(k => { sql('UPDATE monthly_events SET starts_at = ?, status = ? WHERE id = ?', iso(Date.now() - DAY), 'scheduled', k); const r = cardsOf(a, k)[0]; return [k, r]; }));
  const retired = cardsOf(a, e).find(c => c.no === 3);
  sql('UPDATE monthly_events SET starts_at = ? WHERE id = ?', iso(Date.now() + 5 * DAY), 'm175fut');
  sql("UPDATE monthly_events SET status = 'draft' WHERE id = 'm175dra'");
  sql('UPDATE monthly_event_items SET enabled = 0 WHERE event_id = ? AND id = ?', e, `${e}_retiree`);
  assert.deepStrictEqual([cardsOf(a, 'm175fut').length, cardsOf(a, 'm175dra').length, cardsOf(a, e).filter(c => !c.iHave).length], [0, 0, 1]);
  const offer = { eventId: e, itemId: `${e}_un` };
  for (const want of [refs.m175fut, refs.m175dra, retired, { eventId: 'm175fut', itemId: 'm175fut_x' }, { eventId: 'm175dra', itemId: 'm175dra_x' },
    { eventId: e, itemId: '~0000000000000000' }, { eventId: 'nexistepas', itemId: '~0000000000000000' }]) {
    assert.throws(() => inv.publishOffer(a, { offer, want }), x => x.status === 404 || x.status === 400, JSON.stringify(want));
  }
  assert.strictEqual(inv.inventory(a).items[`${e}/${e}_un`].reserved, 0, 'rien de réservé après un refus');
  // Une référence masquée ne sert qu'à demander : jamais à offrir ni dans un échange privé
  const b = user();
  assert.throws(() => inv.propose(a, { to: db.getDb().prepare('SELECT username FROM users WHERE id = ?').get(b).username, offer, want: cardsOf(a, e)[0] }), x => x.status === 400);
  clean();
});

test('compte complet : aucune carte manquante, les possédées restent demandables', () => {
  const a = user(), e = 'm175d';
  month(e, ['un', 'deux']);
  give(a, e, 'un', 1); give(a, e, 'deux');
  const w = cardsOf(a, e);
  assert.ok(w.length === 2 && w.every(c => c.iHave && !c.masked));
  const t = inv.publishOffer(a, { offer: { eventId: e, itemId: `${e}_un` }, want: { eventId: e, itemId: `${e}_deux` } });
  assert.strictEqual(t.want.names.fr, 'Secret deux');
  inv.cancel(a, t.id);
  clean();
});

test('client : une seule bascule avec les deux intitulés, parcours commun, textes complets en 4 langues', () => {
  const src = fs.readFileSync(path.join(__dirname, '../public/js/trades.js'), 'utf8');
  const T = require('../public/js/trades.js')._txt;
  for (const l of ['fr', 'en', 'nl', 'es']) {
    assert.deepStrictEqual(Object.keys(T[l]).sort(), Object.keys(T.fr).sort(), l);
    assert.notStrictEqual(T[l].own_show, T[l].own_hide);
  }
  assert.strictEqual(src.split("'own_hide' : 'own_show'").length, 2, 'une seule bascule');
  assert.match(src, /aria-expanded', String\(!!f\.showOwned\)/);
  assert.strictEqual(src.match(/return _flow\((pub|form|ctr),/g).length, 3);
  assert.doesNotMatch(src, /pub_show_owned|pub_no_want/);
});
