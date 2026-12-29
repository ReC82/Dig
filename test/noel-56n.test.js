/**
 * #56-N (décision du propriétaire du 04/12/2026, issuecomment-7411453070) : Noël sous la mine 31/31.
 * Reproduit l'état de production (5 objets publiés + 26 propositions, planifié, rév. 4), puis le démarrage :
 * import des « Pourquoi cet objet ? », publication des 26 propositions, dates de référence des 5 objets initiaux.
 * Seuls changent : le drapeau proposition des 26, les 5 ref_date et les 31 explications.
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

// Scénario daté (#234) : `Date` part de ce jour-là pour tout le fichier, quel que soit le jour réel de l'exécution.
test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-04T14:00:00Z') });
const dir = makeTmpDir('dig-noel-56n-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_AI_FAKE = '1';

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const ev           = require('../server/monthlyEvents');

const CONTENT = path.join(__dirname, '..', 'server', 'content');
const LORE = JSON.parse(fs.readFileSync(path.join(CONTENT, 'event-lore', 'noel_2026.json'), 'utf8'));
const PROPS = JSON.parse(fs.readFileSync(path.join(CONTENT, 'event-proposals', 'noel-2026.json'), 'utf8'));
const B = (local) => Date.parse(ev.brusselsToUtc(local));
const DEC = Object.fromEntries(ev.OWNER_DECISIONS.map(d => [d.id, d]));
const PUBLISH = DEC['issue56-noel-2026-propositions'];
const REFS = DEC['issue56-noel-2026-refdates'];
const SCHEDULES = ev.OWNER_DECISIONS.filter(d => !d.kind);
const strip = ({ proposal, refDate, ...i }) => i;

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  require('../server/news').init();
  require('../server/blockAi').init();
  ev.init();
});

test.after(() => {
  try { db.getDb().close(); } catch (_) { /* déjà fermée */ }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('décisions #56-N : liste exacte des 26 propositions et dates de référence du fichier relu', () => {
  assert.ok(PUBLISH && REFS, 'deux décisions #56-N');
  assert.deepStrictEqual([...PUBLISH.itemIds].sort(), PROPS.items.map(i => i.id).sort(), 'les 26 identifiants du fichier de propositions');
  assert.strictEqual(PUBLISH.itemIds.length, 26);
  for (const [id, d] of Object.entries(REFS.refDates)) assert.strictEqual(LORE.items[id].refDate, d, `${id} : refDate du fichier lore`);
  assert.strictEqual(Object.keys(REFS.refDates).length, 5);
});

test('démarrage sur l\'état de production : 31 publiés, 31/31 explications vérifiées, chances inchangées, jamais rejoué', () => {
  ev.importPrepared(path.join(CONTENT, 'events'));
  ev.applyOwnerDecisions(SCHEDULES, B('2026-11-08T16:00'));
  ev.importProposals(path.join(CONTENT, 'event-proposals'));
  const before = ev.getEvent('noel_2026');
  assert.strictEqual(before.status, 'scheduled');
  assert.strictEqual(before.revision, 4, 'même révision qu\'en production');
  assert.strictEqual(before.items.filter(i => i.proposal).length, 26);

  // Ordre du démarrage (server/index.js) : explications, puis décisions
  const added = ev.importLore(path.join(CONTENT, 'event-lore'));
  assert.ok(added >= 31);
  const now = B('2026-12-04T15:00');
  const out = ev.applyOwnerDecisions(ev.OWNER_DECISIONS, now);
  const mine = out.filter(o => o.decision.startsWith('issue56-noel-2026-p') || o.decision === REFS.id);
  assert.deepStrictEqual(mine.map(o => [o.decision, o.outcome]), [[PUBLISH.id, 'applied'], [REFS.id, 'applied']]);

  const after = ev.getEvent('noel_2026', now);
  assert.strictEqual(after.status, 'scheduled', 'reste planifié');
  assert.strictEqual(after.state, 'active');
  assert.deepStrictEqual([after.startsAt, after.endsAt], [before.startsAt, before.endsAt]);
  assert.strictEqual(after.revision, 6);
  assert.strictEqual(after.items.length, 31);
  assert.strictEqual(after.items.filter(i => i.proposal).length, 0, '0 proposition');
  // Rien d'autre que proposal / refDate ne bouge (chances, profondeurs, drop_from, textes, images, ordre)
  assert.deepStrictEqual(after.items.map(strip), before.items.map(strip));
  for (const it of after.items) {
    const old = before.items.find(i => i.id === it.id);
    if (REFS.refDates[it.id]) assert.strictEqual(it.refDate, REFS.refDates[it.id]);
    else assert.strictEqual(it.refDate, old.refDate);
  }
  assert.strictEqual(new Set(after.items.map(i => i.refDate)).size, 31, 'une date par jour, du 01 au 31');
  const lore = ev.getLore('noel_2026');
  assert.strictEqual(Object.values(lore).filter(l => l.verified).length, 31);
  assert.deepStrictEqual(ev.loreReadiness(after), { verified: 31, total: 31, missing: [] });
  const c = ev.contentChecks(after);
  assert.strictEqual(c.published, 31);
  assert.strictEqual(c.proposals, 0);
  assert.deepStrictEqual(c.missing, []);

  // Vue joueur : 31 cases, toutes masquées tant que rien n'est trouvé
  const v = ev.publicView(null, now).active.find(e => e.id === 'noel_2026');
  assert.strictEqual(v.items.length, 31);
  assert.ok(v.items.every(i => i.found === false && !i.names && !i.lore));

  // Jamais rejoué
  assert.deepStrictEqual(ev.applyOwnerDecisions(ev.OWNER_DECISIONS, now), []);
  assert.strictEqual(ev.getEvent('noel_2026', now).revision, 6);
});

test('décision ignorée (et journalisée) si la fiche a changé : aucune publication sur hypothèse', () => {
  const now = B('2026-12-04T15:00');
  const res = ev.applyOwnerDecisions([{ ...PUBLISH, id: 'test-56n-rev' }], now);
  assert.strictEqual(res[0].outcome, 'skipped');
  assert.match(res[0].reason, /rév\. 6/);
  const res2 = ev.applyOwnerDecisions([{ ...PUBLISH, id: 'test-56n-list', revision: 6 }], now);
  assert.strictEqual(res2[0].outcome, 'skipped');
  assert.match(res2[0].reason, /propositions différentes/);
  const res3 = ev.applyOwnerDecisions([{ ...REFS, id: 'test-56n-ref', revision: 6, refDates: { inconnu: '12-01' } }], now);
  assert.strictEqual(res3[0].outcome, 'skipped');
  assert.strictEqual(ev.getEvent('noel_2026', now).revision, 6, 'aucune écriture');
});
