/**
 * Retrait des trois chantiers de Noël (#261) : archivés sans suppression, dons réels rendus une seule fois et seulement si le débit est
 * prouvé, anciens liens refusés, monuments achevés et Statue du premier mineur (#210) intacts.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T04:00:00Z') });
process.env.DB_FILE = path.join(makeTmpDir('dig-monuments-261-'), 'unit.sqlite');
const mon       = require('../public/js/monuments.js');
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const P         = require('../server/monumentParts');

const c = () => db.getDb();
const T0 = Date.parse('2026-12-31T04:00:00Z');
const rid = () => crypto.randomBytes(8).toString('hex');
const DEC = monuments.OWNER_DECISIONS.find(d => d.id === 'issue261-retire-noel-2026-2026-12-31');
const PUB = monuments.OWNER_DECISIONS.filter(d => d.id !== DEC.id);
const SLUGS = ['noel-2026-pere-noel-pierre', 'noel-2026-pere-noel-fer', 'noel-2026-pere-noel-or'];
const bySlug = s => monuments.allMonuments().find(m => m.slug === s);
const stock = u => monuments.stockOf('real', u);
const rows = (t, w = '1') => JSON.stringify(c().prepare(`SELECT * FROM ${t} WHERE ${w}`).all());
const count = t => c().prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
const forget = () => c().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(DEC.id);
const code = (fn, k, status) => assert.throws(fn, e => e.code === k && (!status || e.status === status), k);
let seq = 0;
function user(items = { pierre: 200, gres: 200, charbon: 200, argile: 50, minerai_fer: 100, granite: 100, minerai_or: 60, rubis: 30 }) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`m261_${++seq}`, 'x').lastInsertRowid);
  for (const [id, q] of Object.entries(items)) monuments.adjustStock('real', u, id, q, { kind: 'mined' });
  return u;
}
const give = (u, slug, item, qty, requestId = rid()) => monuments.contribute(u, bySlug(slug).id, { item, qty, requestId }, { nowMs: T0 });
let statue, a, b, startA, replay;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init();
  monuments.applyOwnerDecisions(PUB); P.seedFirst();
  statue = P.open(bySlug('premier-mineur').id, { go: 'GO' }, { nowMs: T0 }).id;
});

test('décision : exactement les trois identifiants de Noël', () => assert.deepStrictEqual(DEC.retire, SLUGS));

test('restitution : exactement les matériaux débités, une fois par don, historique et Statue intacts', () => {
  a = user(); b = user(); startA = stock(a); replay = rid();
  const n = monuments.playerView(a, { nowMs: T0 }).monuments.find(m => m.id === statue).parts.next;
  P.participate(a, statue, { requestId: rid(), rank: n.rank, version: n.version }, { nowMs: T0 });
  const afterStatue = stock(a);
  give(a, SLUGS[0], 'pierre', 13, replay); give(a, SLUGS[0], 'pierre', 17); give(a, SLUGS[0], 'charbon', 11); give(a, SLUGS[1], 'granite', 22); give(a, SLUGS[2], 'rubis', 7);
  // Don de test : jamais rendu. Don sans débit retrouvé, ou débit d'une autre quantité : laissé tel quel et signalé.
  const add = (scope, u, qty, req) => Number(c().prepare("INSERT INTO monument_contributions (scope, monument_id, user_id, item, qty, request_id) VALUES (?, ?, ?, 'gres', ?, ?)").run(scope, bySlug(SLUGS[0]).id, u, qty, req).lastInsertRowid);
  add('sandbox', b, 5, rid());
  const lost = add('real', b, 4, rid()), odd = rid(), oddId = add('real', b, 6, odd);
  monuments.adjustStock('real', b, 'gres', -5, { kind: 'contribute', ref: odd });
  const bStock = stock(b), gifts = rows('monument_contributions'), parts = rows('monument_parts'), st = rows('monuments', `id = ${statue}`), view = JSON.stringify(monuments.playerView(a, { nowMs: T0 }).monuments.find(m => m.id === statue).progress);

  const [r] = monuments.applyOwnerDecisions([DEC]);
  assert.deepStrictEqual(r.done.retired, {
    [SLUGS[0]]: { gifts: 3, units: 41, already: 0, unclear: [lost, oddId] }, [SLUGS[1]]: { gifts: 1, units: 22, already: 0, unclear: [] }, [SLUGS[2]]: { gifts: 1, units: 7, already: 0, unclear: [] } });
  assert.deepStrictEqual(stock(a), afterStatue, 'seul le lot de la Statue reste dépensé'); assert.strictEqual(startA.pierre - stock(a).pierre, 5);
  assert.deepStrictEqual(stock(b), bStock, 'cas douteux et don de test : aucun crédit');
  assert.strictEqual(rows('monument_contributions'), gifts, 'aucun don effacé ni modifié'); assert.strictEqual(rows('monument_parts'), parts);
  assert.strictEqual(rows('monuments', `id = ${statue}`), st); assert.strictEqual(JSON.stringify(monuments.playerView(a, { nowMs: T0 }).monuments.find(m => m.id === statue).progress), view);
  for (const s of SLUGS) { const m = bySlug(s); assert.deepStrictEqual([m.status, m.visibility, m.stages.length], ['archived', 'public', 5]); }
});

test('rejeu : redémarrage, ou décision effacée, ne rend rien une deuxième fois', () => {
  const s = JSON.stringify(stock(a)), led = count('inventory_ledger');
  assert.deepStrictEqual(monuments.applyOwnerDecisions([DEC]), []);
  forget(); const [r] = monuments.applyOwnerDecisions([DEC]);
  assert.deepStrictEqual([r.done.retired[SLUGS[0]].gifts, r.done.retired[SLUGS[0]].already], [0, 3]);
  assert.deepStrictEqual([JSON.stringify(stock(a)), count('inventory_ledger'), count('monument_refunds')], [s, led, 5]);
  assert.throws(() => c().prepare('DELETE FROM monument_refunds').run(), /ajout seul/); assert.throws(() => c().prepare('UPDATE monument_refunds SET qty = 1').run(), /ajout seul/);
});

test('joueur : seule la Statue est visible ; ancien lien, don et renvoi ne débitent rien', () => {
  const v = monuments.playerView(a, { nowMs: T0 }); assert.deepStrictEqual(v.monuments.map(m => m.slug), ['premier-mineur']);
  const s = JSON.stringify(stock(a)), n = count('monument_contributions');
  for (const slug of SLUGS) { code(() => give(a, slug, bySlug(slug).recipe[0].item, 1), 'retired', 410); code(() => monuments.history(a, { monumentId: bySlug(slug).id }), 'retired', 410); }
  assert.strictEqual(give(a, SLUGS[0], 'pierre', 13, replay).duplicate, true, 'renvoi d\'un ancien don : reconnu, aucun débit');
  code(() => P.participate(a, bySlug(SLUGS[0]).id, { requestId: rid(), rank: 1, version: 'x' }, { nowMs: T0 }), 'not_found');
  assert.deepStrictEqual([JSON.stringify(stock(a)), count('monument_contributions')], [s, n]);
  assert.ok(monuments.history(a).mine.length >= 5, 'son propre journal reste lisible');
});

test('pastille du village : ne vient plus que de la Statue', () => {
  const todo = u => P.summary(u, { nowMs: T0 }).todo;
  assert.strictEqual(todo(a), false, 'participation du jour déjà faite'); assert.strictEqual(todo(user()), true); assert.strictEqual(todo(user({ rubis: 30 })), false, 'rubis utile au seul chantier retiré');
});

test('panel : définitions, dons et restitutions restent lisibles ; un chantier rouvert ne compte pas les dons rendus', () => {
  const m = monuments.adminView({ nowMs: T0 }).monuments.find(x => x.slug === SLUGS[0]);
  assert.deepStrictEqual([m.realContributions, m.refunds], [5, { gifts: 3, units: 41 }]); code(() => monuments.deleteMonument(m.id), 'has_real');
  monuments.saveMonument(m.id, { status: 'active' }); assert.strictEqual(monuments.progressOf('real', bySlug(SLUGS[0])).done, 10, 'seuls les deux dons non rendus');
  assert.strictEqual(monuments.applyOwnerDecisions([DEC]).length, 0, 'réouverture dans le panel respectée'); monuments.saveMonument(m.id, { status: 'archived' });
});

test('monument achevé : jamais retiré ni remboursé, même archivé il reste en galerie', () => {
  const m = monuments.saveMonument(null, { slug: 'acheve-261', names: { fr: 'Achevé' }, recipe: [{ item: 'pierre', qty: 3 }], startsAt: '2026-12-01T00:00:00Z', endsAt: '2027-02-01T00:00:00Z', status: 'active', visibility: 'public', go: 'GO' });
  give(a, 'acheve-261', 'pierre', 3); const s = JSON.stringify(stock(a));
  const [r] = monuments.applyOwnerDecisions([{ ...DEC, id: 'essai-261', retire: ['acheve-261', 'premier-mineur', 'inconnu'] }]);
  assert.deepStrictEqual(r.done.retired, { 'acheve-261': 'inchangé (achevé)', 'premier-mineur': 'inchangé (participations)', inconnu: 'absent' });
  assert.deepStrictEqual([bySlug('acheve-261').status, bySlug('premier-mineur').status, JSON.stringify(stock(a))], ['active', 'active', s]);
  monuments.saveMonument(m.id, { status: 'archived' }); assert.strictEqual(monuments.playerView(a, { nowMs: T0 }).monuments.find(x => x.id === m.id).phase, 'completed');
});

test('client : phrase « retiré » en 4 langues et page ouverte traitée', () => {
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(mon._txt[l].e_retired, l);
  const src = fs.readFileSync(path.join(__dirname, '../public/js/monuments.js'), 'utf8'); assert.match(src, /code === 'retired'\) await load\(\)/);
});
