/**
 * #248 — confréries : invitations, chef, départs, lancement (N figé), quotas, paliers en équipe / seul / rattrapage, exclusivité par semaine, passage du lundi, lots uniques,
 * vraies actions (blocs, expédition, culture, épreuve), non-impact du classement et de la Compagnie, comptes suspendus ou effacés, réglages, essai isolé, textes.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-brotherhoods-248-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const companies = require('../server/companies');
const Core      = require('../server/brotherhoodCore');
const B         = require('../server/brotherhoods');
const T         = require('../server/brotherhoodTrial');

const H = 3_600_000, DAY = 24 * H, GO = { go: 'GO', note: 'test #248' };
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), n = (sql, ...a) => c().prepare(sql).get(...a).n;
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`), code);
const MON = Date.parse('2027-02-01T09:00:00Z');   // un lundi, 10:00 à Bruxelles
let clock = MON, seq = 0, SEASON = 0;

function user(name = `conf${++seq}x`) { return { id: Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid), name }; }
/** Confrérie de `k` membres, le premier est le chef. */
function group(k) {
  const l = Array.from({ length: k }, () => user()); B.create(l[0].id, { name: `Groupe ${rid()}` });
  for (const u of l.slice(1)) join(l[0], u);
  return l;
}
function join(chief, u) { B.invite(chief.id, { username: u.name }); B.accept(u.id, { id: B.stateFor(u.id).invites[0].id }); }
function launched(k) { const l = group(k); for (const u of l) B.ready(u.id); B.launch(l[0].id, { expected: k }); return l; }
const ACT = ['trip', 'harvest', 'challenge'];
/** `pts` points pour ce compte à partir de lundi, 2 par jour. L'horloge revient à son point de départ. */
function earn(u, pts, from = clock) { const was = clock; let left = pts; for (let d = 0; left > 0; d++) { clock = from + d * DAY; for (const a of ACT.slice(0, 2)) if (left > 0) { assert.ok(B.credit(u.id, a, clock), `${a} jour ${d}`); left--; } } clock = was; }
const me = u => B.stateFor(u.id), due = u => me(u).play.tiers.map(t => (t.due ? t.via : '-')).join();
const stock = (u, i) => c().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(u.id, i)?.qty ?? 0;
const dump = (skip = () => '') => crypto.createHash('sha256').update(JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"${skip(name)}`).all()]))).digest('hex');

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); companies.init(); require('../server/village').init();
  require('../server/creatures').init(); require('../server/creatureExplore').init(); require('../server/friends').init(); B.init(); B.init();
  B._setNow(() => clock); T.trial._setNow(() => clock);
  c().prepare("UPDATE seasons SET start_at = '2027-01-01 00:00:00', end_at = '2027-12-31 23:59:59'").run();
  SEASON = db.getActiveSeason().id;
});
test.after(() => { B._setNow(null); T.trial._setNow(null); });

test('fermé par défaut ; ouverture une seule fois ; un OFF du panel est respecté et ne reprend rien', () => {
  const u = user(); err(() => B.stateFor(u.id), 'brotherhoods_off'); assert.strictEqual(B.summary(u.id), null); assert.deepStrictEqual(B.notices(u.id), []);
  assert.strictEqual(B.applyOpening().done.brotherhoods, 'public'); assert.strictEqual(B.applyOpening(), null); assert.strictEqual(T.applyOpening().done.brotherhoods_trial, 'test');
  B.solo(u.id); earn(u, 3); previews.updateSettings('brotherhoods', { mode: 'off' }); assert.strictEqual(B.applyOpening(), null);
  assert.strictEqual(B.credit(u.id, 'challenge', clock + 3 * DAY), false); err(() => B.claim(u.id, { week: B.weekOf(clock), tier: 1, item: 'bois' }), 'brotherhoods_off');
  previews.updateSettings('brotherhoods', { mode: 'public', ...GO }); assert.strictEqual(due(u), 'solo,-,-');
});

test('semaine : lundi 00:00 à Bruxelles, heure d\'été comprise', () => {
  const w = s => B.weekOf(Date.parse(s));
  assert.strictEqual(w('2027-01-31T22:59:59Z'), '2027-01-25'); assert.strictEqual(w('2027-01-31T23:00:00Z'), '2027-02-01');
  assert.strictEqual(w('2027-06-06T21:59:59Z'), '2027-05-31'); assert.strictEqual(w('2027-06-06T22:00:00Z'), '2027-06-07'); assert.strictEqual(w('2026-12-31T12:00:00Z'), '2026-12-28'); assert.strictEqual(B.nextWeek('2026-12-28'), '2027-01-04');
});

test('groupe : nom modéré et unique, invitation, refus, annulation, une seule confrérie, places, tiers sans droit', () => {
  const a = user(), b = user(), d = user(), x = user();
  err(() => B.create(a.id, { name: 'x' }), 'bad_name'); err(() => B.create(a.id, { name: 'Admin' }), 'name_reserved'); B.create(a.id, { name: 'Les Lanternes' }); err(() => B.create(b.id, { name: 'les  lanternes' }), 'name_taken'); err(() => B.create(a.id, { name: 'Autre nom' }), 'already_member');
  err(() => B.invite(b.id, { username: a.name }), 'no_group'); err(() => B.invite(a.id, { username: a.name }), 'self'); err(() => B.invite(a.id, { username: 'personne' }), 'unknown_user');
  B.invite(a.id, { username: b.name.toUpperCase() }); err(() => B.invite(a.id, { username: b.name }), 'already_asked'); const inv = me(b).invites[0]; assert.deepStrictEqual([inv.name, inv.from, inv.members], ['Les Lanternes', a.name, 1]);
  err(() => B.accept(x.id, { id: inv.id }), 'invite_gone'); B.cancel(a.id, { username: b.name }); err(() => B.accept(b.id, { id: inv.id }), 'invite_gone');
  B.invite(a.id, { username: b.name }); B.decline(b.id, { id: me(b).invites[0].id }); err(() => B.invite(a.id, { username: b.name }), 'unavailable'); clock += 8 * DAY; join(a, b); clock -= 8 * DAY;
  err(() => B.invite(b.id, { username: d.name }), 'chief_only'); err(() => B.exclude(b.id, { username: a.name }), 'chief_only'); err(() => B.dissolve(b.id), 'chief_only'); err(() => B.transfer(b.id, { username: a.name }), 'chief_only');
  B.create(d.id, { name: 'Voisins' }); err(() => B.invite(a.id, { username: d.name }), 'taken'); err(() => B.invite(d.id, { username: b.name }), 'taken');
  assert.deepStrictEqual(B.search(a.id, d.name).players, [{ username: d.name, status: 'taken' }]); assert.deepStrictEqual(B.search(x.id, d.name).players, [], 'sans confrérie : aucune recherche');
  for (let i = 0; i < 4; i++) B.invite(a.id, { username: user().name }); err(() => B.invite(a.id, { username: x.name }), 'group_full');
  assert.doesNotMatch(JSON.stringify(me(b)), /"(id|user_?id|email|coins|stock|ip\w*)"/i);
});

test('chef : transfert, succession au départ ou au compte effacé, dernier membre, dissolution ; nom libéré', () => {
  const [a, b, d] = group(3), name = me(a).group.name; B.transfer(a.id, { username: b.name }); assert.ok(me(b).group.chief && !me(a).group.chief);
  B.leave(b.id); assert.ok(me(a).group.chief, 'le plus ancien'); assert.strictEqual(me(b).group, null);
  c().prepare('DELETE FROM brotherhood_members WHERE user_id = ?').run(a.id); c().prepare('DELETE FROM users WHERE id = ?').run(a.id); assert.ok(me(d).group.chief, 'compte effacé');
  B.leave(d.id); B.create(b.id, { name }); const e = user(); join(b, e); B.dissolve(b.id); assert.strictEqual(me(e).group, null); err(() => B.leave(e.id), 'no_group');
});

test('blocage entre amis, compte suspendu, fonction OFF : réponse neutre et aucun point', () => {
  const [a] = group(1), b = user(), z = user(); require('../server/friends'); c().prepare('INSERT INTO friend_blocks (user_id, friend_id, created_ms) VALUES (?, ?, 0)').run(b.id, a.id);
  err(() => B.invite(a.id, { username: b.name }), 'unavailable'); assert.deepStrictEqual(B.search(a.id, b.name).players, []);
  B.solo(z.id); const cols = c().prepare('PRAGMA table_info(antibot_suspensions)').all(), put = { user_id: z.id, status: 'active', ends_ms: clock + H };
  const need = cols.filter(x => put[x.name] !== undefined || (x.notnull && x.dflt_value == null && !x.pk)); c().prepare(`INSERT INTO antibot_suspensions (${need.map(x => x.name)}) VALUES (${need.map(() => '?')})`).run(...need.map(x => put[x.name] ?? 0));
  assert.strictEqual(B.credit(z.id, 'trip', clock), false); err(() => B.create(z.id, { name: 'Suspendus' }), 'suspended'); err(() => B.invite(a.id, { username: z.name }), 'unavailable'); clock += 2 * H; assert.ok(B.credit(z.id, 'trip', clock), 'suspension finie'); clock = MON;
});

test('lancement : consentement, deux prêts au moins, nombre affiché = nombre figé, chef d\'abord puis tout participant après 24 h', () => {
  const [a, b, d] = group(3); err(() => B.launch(a.id), 'need_two'); B.ready(a.id); err(() => B.launch(a.id), 'need_two'); B.ready(b.id); err(() => B.launch(b.id), 'chief_only'); err(() => B.launch(a.id, { expected: 3 }), 'changed');
  assert.deepStrictEqual([me(d).group.launch.ready, me(d).group.launch.can, me(b).group.launch.can], [2, false, false]); clock += 24 * H; assert.ok(me(b).group.launch.can); err(() => B.launch(d.id), 'chief_only'); B.launch(b.id, { expected: 2 }); clock -= 24 * H;
  assert.deepStrictEqual(me(d).group.site.goals, [6, 12, 18]); err(() => B.ready(d.id), 'started'); err(() => B.solo(a.id), 'week_chosen'); err(() => B.unready(a.id), 'week_chosen'); err(() => B.launch(a.id), 'started');
  B.solo(d.id); assert.strictEqual(me(d).play.mode, 'solo', 'retardataire : voie seule'); assert.ok(B.credit(d.id, 'trip', clock)); assert.strictEqual(me(a).group.site.points, 0, 'le retardataire ne nourrit pas le chantier');
});

test('quotas : une action une fois par jour, 2 par jour, 12 par semaine, minuit de Bruxelles ; rien avant le choix', () => {
  const u = user(); assert.strictEqual(B.credit(u.id, 'trip', clock), false); B.solo(u.id);
  assert.ok(B.credit(u.id, 'trip', clock)); assert.strictEqual(B.credit(u.id, 'trip', clock), false); assert.strictEqual(B.credit(u.id, 'nimporte', clock), false); assert.ok(B.credit(u.id, 'harvest', clock)); assert.strictEqual(B.credit(u.id, 'challenge', clock), false, 'troisième du jour');
  const late = Date.parse('2027-02-01T22:59:59Z'); assert.strictEqual(B.credit(u.id, 'challenge', late), false); assert.ok(B.credit(u.id, 'challenge', late + 1000));
  earn(u, 9, clock + 2 * DAY); assert.strictEqual(me(u).play.points, 12); clock += 6 * DAY + 5 * H; assert.strictEqual(B.credit(u.id, 'challenge', clock), false, '12 au plus'); assert.strictEqual(me(u).room, 0); clock = MON;
});

test('exemple du ticket : 4 joueurs, 12+10+8+6 = 36, tous éligibles aux trois paliers ; avec 2/4/6 au lieu de 3/6/9', () => {
  const l = launched(4); [12, 10, 8, 6].forEach((p, i) => earn(l[i], p)); for (const u of l) assert.strictEqual(due(u), 'team,team,team');
  const v = me(l[3]); assert.deepStrictEqual([v.play.team.points, v.play.team.goals, v.play.team.stage, v.group.trophies], [36, [12, 24, 36], 3, 1]); assert.deepStrictEqual(v.group.members.map(m => m.points), [12, 10, 8, 6]);
});

for (const k of [2, 3, 5, 6]) test(`${k} joueurs à 9 points : trois paliers, et un point de moins retient le dernier`, () => {
  const l = launched(k); l.forEach((u, i) => earn(u, i ? 9 : 8)); assert.strictEqual(due(l[0]), 'team,team,-'); assert.strictEqual(due(l[1]), 'team,team,solo', 'rattrapage seul à 9');
  assert.ok(B.credit(l[0].id, 'challenge', clock + 5 * DAY)); assert.strictEqual(due(l[0]), 'team,team,team'); assert.strictEqual(due(l[1]), 'team,team,team');
});

test('membre inactif : rien pour lui sous 2 points, rattrapage seul pour les autres, jamais deux lots pour un palier', () => {
  const [a, b, z] = launched(3); earn(a, 12); earn(b, 12); assert.strictEqual(me(a).play.team.points, 24); assert.strictEqual(due(a), 'team,team,solo'); assert.strictEqual(due(z), '-,-,-');
  const week = B.weekOf(clock); assert.deepStrictEqual(B.claim(a.id, { week, tier: 3, item: 'roseau' }), { item: 'roseau', qty: 1, tier: 3 }); earn(z, 3); assert.strictEqual(me(z).play.team.points, 27); assert.strictEqual(due(z), 'team,-,-');
  assert.strictEqual(due(a), 'team,team,team'); assert.deepStrictEqual(B.claim(a.id, { week, tier: 3, item: 'bois' }), { duplicate: true, item: 'roseau', qty: 1, tier: 3 }); assert.deepStrictEqual([stock(a, 'roseau'), stock(a, 'bois')], [1, 0]);
});

test('lots : trois par semaine au plus, au choix, refus avant l\'heure, renvoi sans doublon, encore dus la semaine suivante', () => {
  const u = user(); B.solo(u.id); const week = B.weekOf(clock); err(() => B.claim(u.id, { week, tier: 1, item: 'bois' }), 'not_due'); earn(u, 12);
  err(() => B.claim(u.id, { week, tier: 1, item: 'diamant' }), 'bad_lot'); err(() => B.claim(u.id, { week, tier: 4, item: 'bois' }), 'not_due'); err(() => B.claim(u.id, { week: '2027-01-25', tier: 1, item: 'bois' }), 'not_due');
  B.claim(u.id, { week, tier: 1, item: 'bois' }); B.claim(u.id, { week, tier: 1, item: 'bois' }); B.claim(u.id, { week, tier: 2, item: 'pierre' }); assert.deepStrictEqual([stock(u, 'bois'), stock(u, 'pierre')], [3, 3]);
  clock += 7 * DAY; assert.deepStrictEqual(me(u).dues.map(d => [d.week, d.tier]), [[week, 3]]); assert.strictEqual(me(u).play, null, 'nouvelle semaine, nouveau choix'); assert.strictEqual(B.notices(u.id)[0].brotherhood, 'lot');
  B.claim(u.id, { week, tier: 3, item: 'bois' }); assert.strictEqual(n('SELECT COUNT(*) n FROM brotherhood_claims WHERE user_id = ?', u.id), 3); assert.deepStrictEqual(B.notices(u.id), []); assert.strictEqual(me(u).solos, 1); clock = MON;
});

test('départ, exclusion, dissolution en cours : seuils stables, acquis conservés, suite en solo, aucun second groupe', () => {
  const [a, b, d] = launched(3); earn(a, 6); earn(b, 6); earn(d, 6); assert.strictEqual(me(d).play.team.points, 18); assert.strictEqual(due(d), 'team,team,-');
  B.exclude(a.id, { username: d.name }); assert.strictEqual(due(d), 'team,team,-', 'dus même après exclusion'); assert.strictEqual(me(a).group.site.n, 3); assert.deepStrictEqual(me(a).group.site.goals, [9, 18, 27]);
  B.claim(d.id, { week: B.weekOf(clock), tier: 1, item: 'bois' }); earn(d, 3, clock + 3 * DAY); assert.strictEqual(me(a).group.site.points, 18, 'un ancien membre ne nourrit plus le chantier'); assert.strictEqual(me(d).play.points, 9); assert.strictEqual(due(d), 'team,team,solo');
  err(() => B.solo(d.id), 'week_chosen'); const [x] = group(1); join(x, d); err(() => B.ready(d.id), 'week_chosen'); B.ready(d.id, { when: 'next' });
  B.dissolve(a.id); assert.strictEqual(due(b), 'team,team,-'); earn(b, 3, clock + 3 * DAY); assert.strictEqual(due(b), 'team,team,solo'); assert.strictEqual(n('SELECT COUNT(*) n FROM brotherhood_plays WHERE user_id = ?', d.id), 2);
});

test('lundi : les inscrits partent seuls même si personne n\'ouvre l\'écran ; un seul inscrit → voie seule ; retrait possible avant', () => {
  const [a, b, d, z] = group(4); for (const u of [a, b, d]) B.ready(u.id, { when: 'next' }); B.unready(d.id, { when: 'next' }); B.leave(z.id);
  const [p, q] = group(2); B.ready(p.id, { when: 'next' }); const s = user(); B.solo(s.id, { when: 'next' }); clock += 7 * DAY;
  assert.ok(B.credit(b.id, 'trip', clock)); assert.deepStrictEqual([me(d).group.site.n, me(a).play.active, me(a).play.team.points], [2, true, 1]); assert.strictEqual(me(d).play, null);
  assert.ok(B.credit(p.id, 'trip', clock)); assert.strictEqual(me(p).play.mode, 'solo'); assert.strictEqual(me(q).group.site, null); assert.ok(B.credit(s.id, 'trip', clock)); clock = MON;
});

test('blocs : 10 puis 30 blocs manuels validés, jamais ceux d\'avant ni l\'Auto-Dig ; classement et Compagnie inchangés', () => {
  const seasons = require('../server/seasons'), u = user(), set = v => c().prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, auto_blocks) VALUES (?, ?, ?, ?, 9000) ON CONFLICT DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks').run(SEASON, u.id, v + 50, v);
  set(500); B.solo(u.id); const go = v => { set(v); B.onProgress(u.id, SEASON, { nowMs: clock }); return me(u).today; };
  assert.deepStrictEqual([go(509).blocks, me(u).play.points], [9, 0]); assert.deepStrictEqual(go(510).done, ['blocks']); assert.deepStrictEqual(go(510).blocks, 10); go(400); go(510); assert.strictEqual(me(u).today.blocks, 10, 'une correction n\'est jamais recomptée'); assert.deepStrictEqual(go(530).done, ['blocks', 'blocks2']);
  clock += DAY; go(560); assert.strictEqual(me(u).play.points, 4); clock = MON;
  const rank = () => JSON.stringify(['season_rankings', 'companies', 'company_contrib', 'company_season', 'company_members', 'user_saves'].map(t => c().prepare(`SELECT * FROM ${t}`).all())), was = rank(); const l = launched(2); earn(l[0], 9); earn(l[1], 9); B.claim(l[0].id, { week: B.weekOf(clock), tier: 1, item: 'bois' }); assert.strictEqual(rank(), was);
  assert.match(fs.readFileSync(path.join(__dirname, '../server/seasons.js'), 'utf8'), /brotherhoods'\)\.onProgress/); assert.ok(seasons.syncPlayerRanking);
});

test('vraies actions branchées : expédition et culture réelles, épreuve réussie la première fois ; une panne ne casse jamais l\'action', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '../server', f), 'utf8');
  assert.match(src('creatureExplore.js'), /if \(!e\.test\) require\('\.\/brotherhoods'\)\.credit\(userId, 'trip'/); assert.match(src('crops.js'), /if \(scope === 'real'\) require\('\.\/brotherhoods'\)\.credit\(userId, 'harvest'/);
  const filons = require('../server/filons'), tower = require('../server/tower'); require('./helpers/free-plays')(); filons.init(); tower.init(); for (const k of ['inventory', 'filons']) previews.updateSettings(k, { mode: 'public', ...GO }); filons._setNow(() => clock);
  const u = user(); B.solo(u.id); const text = [...require('../server/filonLogic').count(filons.playerView(u.id).levels[0].grid, 1).solution].flat().join('');
  filons.solve(u.id, { slot: 'n1', cells: text, requestId: rid() }); assert.deepStrictEqual(me(u).today.done, ['challenge']); filons._setNow(null);
  c().exec('ALTER TABLE brotherhood_points RENAME TO bp_off'); const log = console.error; console.error = () => {}; try { assert.strictEqual(B.credit(u.id, 'trip', clock), false); } finally { console.error = log; c().exec('ALTER TABLE bp_off RENAME TO brotherhood_points'); }
});

test('réglages : bornes, cohérence, journal ; un chantier lancé garde son barème', () => {
  for (const bad of [{ perDay: 9 }, { perWeek: 20 }, { team: [3, 3, 9] }, { solo: [3, 6, 13] }, { mins: [4, 6, 9] }, { lots: [{ item: 'diamant', qty: 1 }] }, { lots: [{ item: 'bois', qty: 11 }] }, { lots: [] }, { blocks2: 10 }, { actions: { trip: 'oui' } }, { maxMembers: 1 }]) err(() => B.updateSettings(bad), 'bad_setting');
  const u = user(); B.solo(u.id); earn(u, 3); B.updateSettings({ solo: [4, 8, 12], lots: [{ item: 'argile', qty: 2 }] }, { actor: 'moi' }); assert.strictEqual(due(u), 'solo,-,-'); B.claim(u.id, { week: B.weekOf(clock), tier: 1, item: 'bois' }); assert.strictEqual(stock(u, 'bois'), 3);
  const w = user(); B.solo(w.id); assert.deepStrictEqual(me(w).play.tiers.map(t => t.solo), [4, 8, 12]); B.updateSettings({ solo: [3, 6, 9], lots: Core.DEFAULTS.lots.map(x => ({ ...x })) }); assert.deepStrictEqual(B.updateSettings({}), { changed: false });
  const v = B.adminView(); assert.ok(v.log.some(l => l.action === 'settings' && l.actor === 'moi')); assert.ok(v.totals.points > 0 && v.given.length); const [a, b] = group(2), id = B.adminView().groups.find(g => g.name === me(a).group.name).id; B.adminGroup({ id, name: 'Nom correct' }); assert.strictEqual(me(b).group.name, 'Nom correct'); B.adminGroup({ id, dissolve: true }); assert.strictEqual(me(b).group, null);
  assert.throws(() => c().prepare('DELETE FROM brotherhood_log').run(), /ajout seul/);
});

test('simulation du panel : inactif, équipe régulière, seul', () => {
  assert.deepStrictEqual(B.simulate({ points: [12, 10, 8, 6] }).players.map(p => [p.lots, p.alone]), [[3, 3], [3, 3], [3, 2], [3, 2]]); assert.deepStrictEqual(B.simulate({ points: [12, 12, 0] }).players.map(p => p.lots), [3, 3, 0]);
  assert.deepStrictEqual(B.simulate({ points: [9] }).players.map(p => p.lots), [3]); assert.deepStrictEqual(B.simulate({ points: [6, 12] }).players.map(p => p.lots), [3, 3]); err(() => B.simulate({ points: [] }), 'bad_setting');
});

test('essai : une semaine à 1, 2 et 4 ; mêmes règles ; rien de réel n\'est touché (compte standard et lody)', () => {
  for (const u of [user(), user('lody')]) for (const size of T.SIZES) {
    const go = (k, b = {}) => T.trial.run(k, u.id, { requestId: rid(), ...b }).result, skip = t => (t === 'preview_sandbox_state' ? " WHERE feature_key <> 'brotherhoods_trial'" : ''), h0 = dump(skip);
    err(() => go('act', { action: 'blocks' }), 'stale'); go('start', { size }); let taps = 1; err(() => go('claim', { tier: 1, item: 'bois' }), 'not_due');
    for (let d = 1; d <= 7; d++) { for (const action of ['blocks', 'trip']) if (T.view(u.id).today.left) { go('act', { action }); taps++; } if (d === 1) { err(() => go('act', { action: 'blocks' }), 'done'); err(() => go('act', { action: 'harvest' }), 'day_full'); } if (d < 7) { go('next'); taps++; } }
    const v = T.view(u.id); assert.deepStrictEqual([v.points, v.stage, v.over, v.mode], [12, 3, true, 'test'], `à ${size}`); for (const tier of [1, 2, 3]) go('claim', { tier, item: 'bois' }); err(() => go('claim', { tier: 1, item: 'bois' }), 'stale'); assert.strictEqual(T.view(u.id).stock.materials.bois, 9); assert.ok(taps < 25);
    err(() => go('next'), 'stale'); go('reset'); assert.strictEqual(T.view(u.id).size, 0); assert.strictEqual(dump(skip), h0);
  }
  err(() => previews.updateSettings('brotherhoods_trial', { mode: 'public', ...GO }), 'public_locked');
});

test('textes : mêmes clés et variables dans les cinq langues, un message par refus du serveur', () => {
  const { TXT, TRIAL } = require('../public/js/brotherhood')._test, vars = s => (s.match(/\{\w+\}/g) || []).sort();
  for (const T0 of [TXT, TRIAL]) for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T0[l]).sort(), Object.keys(T0.fr).sort(), l); for (const [k, v] of Object.entries(T0.fr)) assert.deepStrictEqual(vars(T0[l][k]), vars(v), `${l}.${k}`); }
  const codes = new Set([...fs.readFileSync(path.join(__dirname, '../server/brotherhoods.js'), 'utf8').matchAll(/fail\(\d+, '(\w+)'/g)].map(m => m[1])); for (const k of ['bad_setting', 'brotherhoods_off', 'bad_lot']) codes.delete(k); for (const k of [...codes, 'taken', 'is_member', 'bad_name', 'name_reserved', 'name_refused']) assert.ok(TXT.fr[`e_${k}`], `texte manquant : e_${k}`);
});
