/**
 * Tests du ticket #165 — décision écrite « GO PUBLICATION JANVIER » (issuecomment-8067061297, 25/12/2026).
 *   - la décision vise exactement la fiche préparée telle qu'elle est en production (brouillon, rév. 32 =
 *     import du fichier + 31 illustrations rangées), mois civil de janvier 2027 ;
 *   - appliquée une seule fois : planifiée 01/01/2027 00:01 → 01/02/2027 00:00 (Bruxelles) ET 31 images publiées ;
 *     jamais rejouée (redémarrage, repasse en brouillon par le propriétaire) ;
 *   - horloge : décembre seul jusqu'au 31/12 23:59:59, minute vide à 00:00, janvier dès 00:01 jusqu'au 31/01 23:59:59 ;
 *   - aucun drop avant l'heure, drops pendant tout janvier, les 31 souvenirs restent tirables jusqu'au 31/01,
 *     possessions de décembre conservées ;
 *   - le barème des fiches n'est pas modifié par la décision.
 * Base temporaire hors server/data/.
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-jan165-pub-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const studio       = require('../server/iconStudio');
const ev           = require('../server/monthlyEvents');

const ID = 'janvier_histoire_2027';
const FILE = path.join(ROOT, 'server/content/events/janvier-histoire-2027.json');
const JAN = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const DECISION = ev.OWNER_DECISIONS.find(d => d.id === 'issue165-janvier-histoire-2027-planifie');
const ALWAYS = () => 0;
// Heure de Bruxelles en hiver = UTC+1
const B = local => Date.parse(`${local}:00+01:00`);
let season, userSeq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`jan165_pub_${++userSeq}`, 'x').lastInsertRowid;
function mine(userId, depth, minedByType) {
  db.upsertDepthTracking(userId, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: depth, last_gap: 0, updated_ms: Date.now(), dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
  badges.processSave(userId, { stats: { minedByType } });
}

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  studio.init();
  ev.init();
  season = db.getActiveSeason();
});

test.after(() => { db.getDb().close(); });

test('décision écrite : présente, mois civil de janvier 2027, images demandées, fiche visée = brouillon préparé (rév. 32)', () => {
  assert.ok(DECISION, 'décision #165 présente');
  assert.deepStrictEqual([DECISION.eventId, DECISION.year, DECISION.month, DECISION.publishImages, DECISION.kind], [ID, 2027, 1, true, undefined]);
  // Même chemin qu'au démarrage en production : fichier préparé, explications, puis les 31 illustrations rangées
  const tmp = fs.mkdtempSync(path.join(dir, 'prep-'));
  fs.copyFileSync(FILE, path.join(tmp, 'janvier-histoire-2027.json'));
  assert.deepStrictEqual(ev.importPrepared(tmp), [ID]);
  ev.importLore();
  assert.strictEqual(ev.loreReadiness(ev.getEvent(ID)).verified, 31, '31 explications vérifiées');
  assert.strictEqual(ev.importPreparedImages(), 31);
  const cur = ev.getEvent(ID, B('2026-12-25T21:00'));
  assert.deepStrictEqual([cur.status, cur.revision, cur.audience], ['draft', DECISION.revision, 'public']);
  assert.ok(cur.items.every(i => i.image && i.publishedImage === null), 'images rangées, pas encore publiées');
  const b = ev.monthBounds(2027, 1);
  assert.deepStrictEqual([cur.startsAt, cur.endsAt], [b.startsAt, b.endsAt], 'déjà aux bornes du mois : aucune date réécrite');
  assert.deepStrictEqual([Date.parse(b.startsAt), Date.parse(b.endsAt)], [B('2027-01-01T00:01'), B('2027-02-01T00:00')], 'Bruxelles 01/01 00:01 → 01/02 00:00');
});

test('application unique : planifié + 31 images publiées, barème inchangé, rien de rejoué', () => {
  const now = B('2026-12-25T21:30');
  const before = ev.getEvent(ID, now);
  // Décembre en cours, déjà planifié (fiche minimale) pour vérifier la transition
  ev.createEvent({ id: 'dec_t', icon: '🎄', audience: 'public',
    names: { fr: 'Décembre', en: 'December', nl: 'December', es: 'Diciembre' },
    taglines: { fr: 'Test.', en: 'Test.', nl: 'Test.', es: 'Test.' },
    startsAt: ev.monthBounds(2026, 12).startsAt, endsAt: ev.monthBounds(2026, 12).endsAt,
    items: [{ id: 'dec_t_a', icon: '🎁', rarity: 'commun', chancePct: 0.25, minDepth: 0, dropFrom: [],
      names: { fr: 'Paquet', en: 'Parcel', nl: 'Pakje', es: 'Paquete' }, descs: { fr: 'Un paquet.', en: 'A parcel.', nl: 'Een pakje.', es: 'Un paquete.' } }] }, { source: 'test' });
  ev.scheduleEvent('dec_t', { confirmRates: true, confirmPublic: true, confirmElapsed: true, nowMs: now });

  const out = ev.applyOwnerDecisions([DECISION], now);
  assert.deepStrictEqual(out.map(o => [o.decision, o.outcome, o.imagesPublished]), [[DECISION.id, 'applied', 31]]);
  const jan = ev.getEvent(ID, now);
  assert.deepStrictEqual([jan.status, jan.state], ['scheduled', 'planned'], 'planifié, jamais présenté comme actif avant sa date');
  assert.strictEqual(jan.items.length, 31);
  assert.ok(jan.items.every(i => i.publishedImage && i.publishedImage === i.image), '31/31 images publiées');
  const rates = e => e.items.map(i => [i.id, i.rarity, i.chancePct, i.minDepth, JSON.stringify(i.dropFrom), i.enabled]);
  assert.deepStrictEqual(rates(jan), rates(before), 'barème des fiches inchangé');
  assert.deepStrictEqual(jan.items.map(i => i.names), before.items.map(i => i.names), 'catalogue inchangé');
  assert.ok(ev.isFullMonth(jan));
  // Rejouée au redémarrage : rien ; repassé en brouillon par le propriétaire : jamais replanifié
  assert.deepStrictEqual(ev.applyOwnerDecisions([DECISION], now), []);
  const log = ev.listLog(200).filter(l => l.eventId === ID || l.event_id === ID).map(l => l.action);
  assert.ok(log.includes('owner_decision_applied') && log.includes('publish_images'), 'journalisée');
});

test('horloge 31/12 → 01/01 → 01/02 : décembre seul, minute vide, janvier du 01/01 00:01 au 31/01 23:59:59', () => {
  assert.deepStrictEqual(ev.publicActiveAt(B('2026-12-25T21:30')), ['dec_t']);
  assert.deepStrictEqual(ev.publicActiveAt(B('2026-12-31T23:59') + 59_999), ['dec_t']);
  assert.deepStrictEqual(ev.publicActiveAt(B('2027-01-01T00:00')), []);
  assert.deepStrictEqual(ev.publicActiveAt(B('2027-01-01T00:00') + 59_999), []);
  assert.deepStrictEqual(ev.publicActiveAt(B('2027-01-01T00:01')), [ID]);
  assert.deepStrictEqual(ev.publicActiveAt(B('2027-01-15T12:00')), [ID]);
  assert.deepStrictEqual(ev.publicActiveAt(B('2027-01-31T23:59') + 59_999), [ID], '31/01 inclus');
  assert.deepStrictEqual(ev.publicActiveAt(B('2027-02-01T00:00')), [], 'fin exclusive au 01/02 00:00');
  assert.strictEqual(ev.getEvent(ID, B('2027-01-01T00:01')).state, 'active');
  assert.strictEqual(ev.getEvent(ID, B('2027-02-01T00:00')).state, 'ended');
});

test('drops : aucun avant 00:01, janvier tirable tout le mois, 31 souvenirs tous éligibles jusqu\'au 31/01, décembre conservé', () => {
  const u = newUser();
  mine(u, 30, { pierre: 5 });
  ev.processSave(u, { nowMs: B('2026-12-31T23:58'), rand: ALWAYS });            // curseur de décembre
  mine(u, 31, { pierre: 6 });
  const lastDec = ev.processSave(u, { nowMs: B('2026-12-31T23:59') + 59_000, rand: ALWAYS });
  assert.deepStrictEqual(lastDec.map(f => f.eventId), ['dec_t'], 'souvenir de décembre trouvé le 31/12');
  mine(u, 32, { pierre: 7 });
  assert.deepStrictEqual(ev.processSave(u, { nowMs: B('2027-01-01T00:00') + 30_000, rand: ALWAYS }), [], 'aucun drop avant l\'heure');
  assert.deepStrictEqual(ev.processSave(u, { nowMs: B('2027-01-01T00:01'), rand: ALWAYS }), [], 'premier passage : curseur seulement');
  // Tirage forcé à chaque passage du 01/01 au 31/01 : les 31 souvenirs (profondeur 30 m ≥ 20 m) sortent tous
  const got = new Set();
  let n = 7;
  for (let day = 1; day <= 31 && got.size < 31; day++) {
    for (let k = 0; k < 2 && got.size < 31; k++) {
      mine(u, 32 + n, { pierre: ++n });
      const at = B(`2027-01-${String(day).padStart(2, '0')}T${day === 31 ? '23:5' + (k + 7) : '1' + k + ':00'}`);
      for (const f of ev.processSave(u, { nowMs: at, rand: ALWAYS })) { assert.strictEqual(f.eventId, ID); got.add(f.itemId); }
    }
  }
  assert.strictEqual(got.size, 31, `31 souvenirs obtenus pendant janvier (${got.size})`);
  // Plus rien après la fin ; décembre et janvier restent dans l'inventaire
  mine(u, 200, { pierre: 500 });
  assert.deepStrictEqual(ev.processSave(u, { nowMs: B('2027-02-01T00:00') + 1000, rand: ALWAYS }), []);
  const view = ev.publicView(u, B('2027-03-01T12:00'));
  assert.deepStrictEqual(view.souvenirs.map(s => s.id).sort(), ['dec_t', ID].sort());
  assert.strictEqual(view.souvenirs.find(s => s.id === ID).items.length, 31);
  assert.ok(view.souvenirs.find(s => s.id === ID).items.every(i => i.image), 'images visibles par le joueur');
});
