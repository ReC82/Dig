/**
 * #286 — Œuf des missions du premier du mois et fin des flocons au 1er janvier.
 * Horloge passée en paramètre (aucune date du jour) : bornes de Bruxelles, missions partielles et complètes, récurrence, doublons, rattrapage, remise à zéro du
 * compte de recette, secret de l'espèce ; côté page, arrêt de la neige à l'instant exact sans rechargement.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-first-day-286-'), 'unit.sqlite');

const S = m => require(`../server/${m}`);
const db = S('db'), previews = S('previews'), creatures = S('creatures'), live = S('missionsLive'), first = S('firstDayEgg');
const conn = () => db.getDb(), T = iso => Date.parse(iso);
const DEC31 = T('2026-12-31T22:59:00Z'), JAN1 = T('2026-12-31T23:00:00Z'), NOON = T('2027-01-01T11:00:00Z'), LAST = T('2027-01-01T22:59:59.999Z'), JAN2 = T('2027-01-01T23:00:00Z');
const FEB1 = T('2027-02-01T11:00:00Z'), MAR1 = T('2027-03-01T11:00:00Z');
const base = { coins: 100, gems: 2, depth: 40, pickaxeLevel: 3, upgrades: { luck: 1, bag: 1, autodig: 0, fragment_shop: 0 }, stats: { blocksDestroyed: 500, totalCoinsEarned: 9000, gemsFound: 3, chestsFound: 4, totalUpgradesBought: 6 } };
const more = d => ({ ...d, depth: d.depth + 500, stats: Object.fromEntries(Object.entries(d.stats).map(([k, v]) => [k, v + 1_000_000])) });
let n = 0;
const user = (name = `pdm${++n}`) => Number(conn().prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(name).lastInsertRowid);
const put = (u, d) => db.upsertUserSave(u, JSON.stringify(d));
const eggs = u => conn().prepare("SELECT * FROM creature_eggs WHERE owner_id = ? AND edition_id = 'premier_du_mois'").all(u);
/** Sauvegarde acceptée à l'instant `at`, comme la route : compteurs puis attribution. */
const save = (u, d, at) => { put(u, d); live.observeSave(u, d, { nowMs: at }); return first.check(u, { nowMs: at }); };
/** Journée entière : départ, puis tout terminé. */
const play = (u, at) => { save(u, base, at); return save(u, more(base), at); };

test.before(() => {
  db.initDb(); for (const m of ['blockCatalog', 'badges', 'previews', 'monuments', 'gemLedger', 'village', 'missionCatalog', 'missionsLive', 'iconStudio', 'creatures']) S(m).init();
  assert.strictEqual(user('lody'), 1);
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #286' });
  live.setSettings({ mode: 'on', note: 'test #286' });
});

test('décision : fiche publiée, édition ouverte, règle active, une seule fois ; un OFF du panel est respecté', () => {
  assert.strictEqual(first.playerView(1, { nowMs: NOON }), null, 'rien avant la décision');
  const d = creatures.OWNER_DECISIONS.filter(x => x.kind === 'firstDay286');
  assert.strictEqual(creatures.applyOwnerDecisions(d)[0].done.edition, 'active');
  const sp = creatures.species().find(x => x.id === 'avelyr');
  assert.ok(sp.catalogStatus === 'published' && sp.image && sp.eggImage);
  assert.deepStrictEqual(creatures.settings().firstDay, { enabled: true, firstDate: '2027-01-01', recurring: true, skipMonths: [] });
  assert.deepStrictEqual(creatures.applyOwnerDecisions(d), []);
});

test('calendrier : 1er janvier puis chaque 1er du mois, mois exclus, récurrence coupée', () => {
  const s = { firstDate: '2027-01-01', recurring: true, skipMonths: ['2027-03'] };
  for (const [d, ok] of [['2026-12-01', 0], ['2026-12-31', 0], ['2027-01-01', 1], ['2027-01-02', 0], ['2027-01-31', 0], ['2027-02-01', 1], ['2027-02-02', 0], ['2027-03-01', 0], ['2028-01-01', 1]]) assert.strictEqual(first.isOpenDay(d, s), !!ok, d);
  assert.strictEqual(first.nextDay('2026-12-31', s), '2027-01-01'); assert.strictEqual(first.nextDay('2027-01-01', s), '2027-02-01');
  assert.strictEqual(first.nextDay('2027-02-01', s), '2027-04-01'); assert.strictEqual(first.nextDay('2027-12-05', s), '2028-01-01');
  const once = { ...s, recurring: false }; assert.ok(first.isOpenDay('2027-01-01', once) && !first.isOpenDay('2027-02-01', once)); assert.strictEqual(first.nextDay('2027-01-01', once), null);
});

test('bornes de Bruxelles : rien le 31/12 à 23:59 ni le 02/01 à 00:00, œuf du 01/01 00:00 à 23:59:59', () => {
  for (const at of [DEC31, JAN1 - 1, JAN2, JAN2 + 3_600_000]) { const u = user(); assert.strictEqual(play(u, at), null); assert.strictEqual(eggs(u).length, 0); }
  for (const at of [JAN1, NOON, LAST]) { const u = user(), e = play(u, at); assert.strictEqual(e.day, '2027-01-01'); assert.strictEqual(eggs(u).length, 1); }
});

test('missions : connexion seule et missions partielles ne suffisent pas ; la dernière donne l\'œuf sans réclamation', () => {
  const u = user(); assert.strictEqual(save(u, base, NOON), null);
  const row = live.ensureDay(u, { nowMs: NOON }), one = row.missions[0]; assert.ok(row.missions.length > 1);
  const part = { ...row.counters, [one.type]: { last: 0, gained: one.target } };
  conn().prepare('UPDATE daily_mission_days SET counters = ? WHERE user_id = ?').run(JSON.stringify(part), u);
  assert.strictEqual(first.check(u, { nowMs: NOON }), null);
  const v = first.playerView(u, { nowMs: NOON }); assert.ok(v.done >= 1 && v.done < v.total && !v.received && v.total === row.missions.length); assert.strictEqual(v.endsAt, JAN2);
  assert.ok(save(u, more(base), NOON)); assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM daily_mission_claims WHERE user_id = ?').get(u).n, 0);
  assert.strictEqual(first.playerView(u, { nowMs: NOON }).received, true);
  // Les récompenses habituelles restent à réclamer
  assert.ok(live.claim(u, { slot: 0, nowMs: NOON }).reward);
});

test('aucune preuve, aucun œuf : zéro mission, réclamation du seul navigateur, progrès de la veille, compte inconnu', () => {
  const zero = user(); save(zero, base, NOON); conn().prepare("UPDATE daily_mission_days SET missions = '[]' WHERE user_id = ?").run(zero); assert.strictEqual(first.check(zero, { nowMs: NOON }), null);
  const web = user(), ids = save(web, base, NOON) || live.ensureDay(web, { nowMs: NOON }).missions.map(m => ({ id: m.id, claimed: true, target: 1 }));
  assert.strictEqual(save(web, { ...base, dailyMissions: { date: '2027-01-01', missions: ids } }, NOON), null);
  const eve = user(); play(eve, DEC31); assert.strictEqual(save(eve, more(base), JAN1), null, 'les blocs de la veille ne comptent pas'); assert.strictEqual(eggs(eve).length, 0);
  assert.strictEqual(first.check(987654, { nowMs: NOON }), null);
});

test('session continue : missions finies après minuit seulement → œuf du nouveau jour', () => {
  const u = user(); save(u, base, DEC31); assert.strictEqual(save(u, base, JAN1 + 1000), null); assert.ok(save(u, more(base), JAN1 + 60_000));
});

test('une seule fois par compte : rejeu, deux appareils, mois suivants, éclosion, redémarrage', () => {
  const u = user(); assert.ok(play(u, NOON)); for (let i = 0; i < 3; i++) assert.strictEqual(first.check(u, { nowMs: NOON }), null);
  conn().prepare("UPDATE creature_eggs SET status = 'hatched' WHERE owner_id = ?").run(u);
  const d = more(more(base)); save(u, d, FEB1); assert.strictEqual(save(u, more(d), FEB1), null); assert.strictEqual(first.playerView(u, { nowMs: FEB1 }).received, true);
  first.reconcile({ nowMs: FEB1 }); assert.strictEqual(eggs(u).length, 1);
});

test('absent en janvier : œuf le 1er février ou le 1er mars, jamais un autre jour', () => {
  const u = user(); assert.strictEqual(play(u, T('2027-01-15T11:00:00Z')), null); assert.strictEqual(play(u, FEB1).day, '2027-02-01');
  const w = user(); assert.strictEqual(play(w, T('2027-02-02T11:00:00Z')), null); assert.strictEqual(play(w, MAR1).day, '2027-03-01');
});

test('rattrapage : journée terminée selon le serveur mais pas servie → honorée après coup ; partielle, autre jour ou mois exclu : rien', () => {
  const late = user(), part = user(), other = user();
  put(late, base); live.observeSave(late, base, { nowMs: NOON }); live.observeSave(late, more(base), { nowMs: NOON });
  put(part, base); live.observeSave(part, base, { nowMs: NOON });
  put(other, base); live.observeSave(other, base, { nowMs: JAN2 }); live.observeSave(other, more(base), { nowMs: JAN2 });
  const S0 = creatures.settings().firstDay; creatures.updateSettings({ firstDay: { skipMonths: ['2027-01'] } }); first.reconcile({ nowMs: JAN2 + 1 }); assert.strictEqual(eggs(late).length, 0);
  creatures.updateSettings({ firstDay: { skipMonths: S0.skipMonths, enabled: false } }); first.reconcile({ nowMs: JAN2 + 1 }); assert.strictEqual(eggs(late).length, 0);
  creatures.updateSettings({ firstDay: { enabled: true } }); first.reconcile({ nowMs: JAN2 + 1 });
  assert.deepStrictEqual([late, part, other].map(u => eggs(u).length), [1, 0, 0]);
  assert.strictEqual(JSON.parse(eggs(late)[0].provenance).day, '2027-01-01');
});

test('compte de recette : la remise à zéro n\'efface pas la trace, donc jamais un second œuf', () => {
  const qa = S('qaAccount'); assert.ok(Object.hasOwn(qa.KEEP, 'first_day_egg_grants') && !qa.tableNames().includes('first_day_egg_grants'));
  const u = user(); play(u, NOON);
  // Vraie remise à zéro : œufs et journées effacés, trace gardée
  conn().transaction(() => qa.wipe(u, 1))(); assert.strictEqual(eggs(u).length, 0);
  assert.strictEqual(play(u, NOON + 1000), null); assert.strictEqual(eggs(u).length, 0);
});

test('œuf ordinaire et secret : incubateur habituel, 18 h, provenance claire, espèce jamais envoyée avant l\'éclosion', () => {
  const u = user(); play(u, NOON); const e = creatures.playerView(u).eggs.find(x => x.firstDay);
  assert.strictEqual(e.eggClass, 'ordinary'); assert.strictEqual(e.holiday, false); assert.strictEqual(e.edition.origin, 'event'); assert.strictEqual(e.from.kind, 'first_day'); assert.strictEqual(e.rules.durationHours, 18); assert.ok(e.eggImage);
  assert.ok(!/avelyr/i.test(JSON.stringify([creatures.playerView(u), first.playerView(u, { nowMs: NOON })])));
  assert.strictEqual(first.publicSource({ nowMs: DEC31 }), null, 'rien au bestiaire avant le premier jour');
  assert.deepStrictEqual(first.publicSource({ nowMs: NOON }), { kind: 'first_day', live: true, next: '2027-01-01' }); assert.strictEqual(first.publicSource({ nowMs: JAN2 }).next, '2027-02-01');
});

test('panel : dates et mois invalides refusés, réglages de Noël intacts', () => {
  const h = creatures.settings().holiday;
  for (const bad of [{ firstDate: '2027-02-30' }, { firstDate: 'x' }, { skipMonths: ['2027-13'] }, { skipMonths: 'x' }]) assert.throws(() => creatures.updateSettings({ firstDay: bad }), e => e.status === 400);
  assert.deepStrictEqual(creatures.settings().holiday, h); assert.deepStrictEqual(first.stats({ nowMs: DEC31 }).upcoming.slice(0, 3), ['2027-01-01', '2027-02-01', '2027-03-01']);
});

test('neige : fermée au 01/01 00:00 par le serveur, et par la page restée ouverte à l\'instant exact', t => {
  const festive = S('festive'); festive.init();
  assert.ok(festive.publicConfig(JAN1 - 1).snow.on); const off = festive.publicConfig(JAN1); assert.ok(!off.snow.on && !off.festive.on);
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: JAN1 - 5 * 3_600_000 + 90_000 });   // horloge de l'appareil en avance de 90 s
  const F = require('../public/js/festive'); let ended = 0; F.onEnd = () => ended++;
  F.applyConfig(festive.publicConfig(JAN1 - 5 * 3_600_000)); F.pending = { id: 'a', typeId: 'b' };
  t.mock.timers.tick(5 * 3_600_000 - 1000); assert.ok(F.snowSeason() && F.festiveOn() && !ended);
  t.mock.timers.tick(1000); assert.ok(!F.snowSeason() && !F.festiveOn() && F.pending === null); assert.strictEqual(ended, 1);
  t.mock.timers.tick(3_600_000); assert.strictEqual(ended, 1);
});
