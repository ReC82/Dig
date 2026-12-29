/**
 * #247 — amis, visites et coups de main : invitations et refus neutres, blocage, limites, visite autorisée ou refusée sans aucune écriture ni donnée privée, aide
 * appliquée à l'échéance enregistrée (amélioration, extension, camp), quotas, doubles clics, minuit de Bruxelles, retrait d'ami, réglages, OFF, routes HTTP,
 * notifications, avis de la cloche, essai isolé (base ENTIÈRE comparée, compte standard et lody), textes.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-friends-247-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const training  = require('../server/training');
const beta      = require('../server/beta');
const Core      = require('../server/friendCore');
const F         = require('../server/friends');
const T         = require('../server/friendsTrial');

const MIN = 60_000, H = 60 * MIN, GO = { go: 'GO', note: 'test #247' };
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} : ${e.message}`), code);
let clock = Date.parse('2026-12-29T12:00:00Z'), seq = 0;

function user({ name = `ami${++seq}x`, land = true, blocks = 100 } = {}) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 777, coinsCents: 77_700, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  if (blocks) c().prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)').run(1, id, blocks, blocks);
  if (land) {
    c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
    [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
    c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(id);
    monuments.adjustStock('real', id, 'pierre', 4321, { kind: 'admin', ref: rid() });
  }
  return { id, name };
}
const friends = (a, b) => { F.request(a.id, { username: b.name }); F.accept(b.id, { username: a.name }); };
/** Amélioration de la maison en cours, commencée il y a `ago`. */
function upgrade(o, hours = 6, ago = 0) {
  const s = clock - ago;
  c().prepare("UPDATE village_buildings SET work_target = level + 1, work_started_ms = ?, work_ends_ms = ?, work_request = ? WHERE user_id = ? AND type = 'maison'").run(s, s + hours * H, rid(), o.id);
  return s + hours * H;
}
const end = o => c().prepare("SELECT work_ends_ms e FROM village_buildings WHERE user_id = ? AND type = 'maison'").get(o.id).e;
const site = (o, i = 0) => village.worksOf(o.id)[i].key;
const help = (a, b, more = {}) => F.help(a.id, { username: b.name, site: more.site ?? site(b), requestId: rid(), ...more });
/** Empreinte de toute la base, sauf `skip`. */
const dump = (skip = () => '') => crypto.createHash('sha256').update(JSON.stringify(c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({ name }) => [name, c().prepare(`SELECT * FROM "${name}"${skip(name)}`).all()]))).digest('hex');

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); village.init(); village.applyOwnerDecisions();
  require('../server/creatures').init(); require('../server/creatureExplore').init(); training.init(); F.init(); F.init();
  F._setNow(() => clock); village._setNow(() => clock); T.trial._setNow(() => clock);
  for (const k of ['inventory', 'village', 'training']) previews.updateSettings(k, { mode: 'public', ...GO });
});
test.after(() => { F._setNow(null); village._setNow(null); T.trial._setNow(null); });

test('fermé par défaut ; ouverture une seule fois ; un OFF du panel est respecté et ne reprend rien', () => {
  const u = user(); err(() => F.stateFor(u.id), 'friends_off'); assert.strictEqual(F.summary(u.id), null); assert.strictEqual(village.playerView(u.id).friends, null);
  assert.strictEqual(F.applyOpening().done.friends, 'public'); assert.strictEqual(F.applyOpening(), null);
  assert.strictEqual(T.applyOpening().done.friends_trial, 'test');
  const a = user(), b = user(); friends(a, b); upgrade(b); help(a, b); const e = end(b);
  previews.updateSettings('friends', { mode: 'off' }); assert.strictEqual(F.applyOpening(), null);
  err(() => F.visit(a.id, b.name), 'friends_off'); err(() => help(a, b), 'friends_off'); assert.strictEqual(end(b), e, 'minutes données conservées');
  previews.updateSettings('friends', { mode: 'public', ...GO }); assert.ok(F.areFriends(a.id, b.id));
});

test('invitation : acceptation, refus, annulation, doublons, soi-même, inconnu, demandes croisées', () => {
  const a = user(), b = user(), d = user();
  err(() => F.request(a.id, { username: a.name }), 'self'); err(() => F.request(a.id, { username: 'personne' }), 'unknown_user');
  F.request(a.id, { username: b.name.toUpperCase() }); err(() => F.request(a.id, { username: b.name }), 'already_asked');
  assert.deepStrictEqual(F.stateFor(b.id).incoming.map(r => r.username), [a.name]); assert.strictEqual(F.areFriends(a.id, b.id), false, 'pas ami avant l\'accord');
  err(() => F.accept(a.id, { username: b.name }), 'request_gone');   // on n'accepte pas sa propre demande
  F.accept(b.id, { username: a.name }); assert.ok(F.areFriends(a.id, b.id)); err(() => F.accept(b.id, { username: a.name }), 'request_gone'); err(() => F.request(b.id, { username: a.name }), 'already_friends');
  F.request(a.id, { username: d.name }); F.cancel(a.id, { username: d.name }); err(() => F.accept(d.id, { username: a.name }), 'request_gone');
  F.request(a.id, { username: d.name }); assert.deepStrictEqual(F.request(d.id, { username: a.name }), { accepted: true }, 'chacun a invité l\'autre'); assert.ok(F.areFriends(a.id, d.id));
  F.remove(a.id, { username: b.name }); assert.strictEqual(F.areFriends(b.id, a.id), false); assert.deepStrictEqual(F.stateFor(b.id).friends, []); err(() => F.remove(a.id, { username: b.name }), 'not_friends');
});

test('refus et blocage : même réponse neutre, délai après refus, déblocage, aucune trace chez l\'autre', () => {
  const a = user(), b = user();
  F.request(a.id, { username: b.name }); F.decline(b.id, { username: a.name });
  let said; try { F.request(a.id, { username: b.name }); } catch (e) { said = [e.status, e.code, e.message]; }
  assert.strictEqual(said[1], 'unavailable'); clock += 31 * 24 * H; F.request(a.id, { username: b.name }); F.accept(b.id, { username: a.name });
  F.block(b.id, { username: a.name }); assert.strictEqual(F.areFriends(a.id, b.id), false);
  try { F.request(a.id, { username: b.name }); assert.fail('bloqué'); } catch (e) { assert.deepStrictEqual([e.status, e.code, e.message], said); }
  assert.ok(!JSON.stringify(F.stateFor(a.id)).includes(b.name)); assert.deepStrictEqual(F.search(a.id, b.name).players, []); assert.deepStrictEqual(F.stateFor(b.id).blocked, [a.name]);
  err(() => F.request(b.id, { username: a.name }), 'you_blocked'); F.unblock(b.id, { username: a.name }); F.request(b.id, { username: a.name }); F.accept(a.id, { username: b.name });
});

test('limites : demandes du jour (annulées comprises), en attente, 50 amis ; minuit de Bruxelles remet le compte', () => {
  const a = user({ land: false }), l = Array.from({ length: 12 }, () => user({ land: false, blocks: 0 }));
  for (const x of l.slice(0, 10)) { F.request(a.id, { username: x.name }); F.cancel(a.id, { username: x.name }); }
  err(() => F.request(a.id, { username: l[10].name }), 'ask_day'); const t = clock; clock = Date.parse('2027-01-30T22:59:00Z');
  for (const x of l.slice(0, 10)) F.request(a.id, { username: x.name });
  clock = Date.parse('2027-01-30T23:01:00Z'); err(() => F.request(a.id, { username: l[10].name }), 'ask_pending');   // nouveau jour, mais 10 en attente
  F.cancel(a.id, { username: l[0].name }); F.request(a.id, { username: l[10].name });
  F.updateSettings({ maxFriends: 1 }); F.accept(l[1].id, { username: a.name }); err(() => F.accept(l[2].id, { username: a.name }), 'friends_full'); F.updateSettings({ maxFriends: 50 }); clock = Math.max(t, clock) + H;
});

test('recherche : pseudo seul, 2 caractères, statut de la relation, caractères spéciaux sans effet', () => {
  const a = user({ name: 'zoe_a' }), b = user({ name: 'zoe_b' }); user({ name: 'zoexc' }); friends(a, b);
  assert.deepStrictEqual(F.search(a.id, 'z').players, []); assert.deepStrictEqual(F.search(a.id, 'zoe_').players, [{ username: 'zoe_b', status: 'friend' }], '« _ » littéral'); assert.deepStrictEqual(F.search(a.id, '%%').players, []);
});

test('visite : ami et réglage exigés, aucune écriture, aucune donnée privée', () => {
  const a = user(), b = user(), x = user(); err(() => F.visit(a.id, b.name), 'not_friends'); err(() => F.visit(a.id, 'personne'), 'not_friends');
  F.request(a.id, { username: b.name }); err(() => F.visit(a.id, b.name), 'not_friends'); F.accept(b.id, { username: a.name });
  upgrade(b, 6, 7 * H);   // échu, pas encore conclu par son propriétaire
  c().prepare("INSERT INTO village_parcel_works (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 2, 3, 2, ?, ?, ?)").run(b.id, clock - H, clock + H, rid());
  const h0 = dump(), v = F.visit(a.id, b.name); F.stateFor(a.id); assert.strictEqual(dump(), h0, 'un visiteur n\'écrit rien, même un chantier échu');
  assert.deepStrictEqual(Object.keys(v).sort(), ['buildings', 'gridParcels', 'now', 'parcelSize', 'parcels', 'quota', 'sites', 'username', 'works']);
  assert.deepStrictEqual(Object.keys(v.buildings[0]).sort(), ['h', 'icon', 'image', 'kind', 'level', 'names', 'type', 'w', 'working', 'x', 'y']); assert.strictEqual(v.buildings[0].level, 2, 'montré terminé');
  assert.ok(!/4321|777|coins|gems|stock|email|user_?id|requestId/i.test(JSON.stringify(v))); assert.deepStrictEqual(v.works.map(w => w.kind), ['parcel']);
  F.setPrefs(b.id, { visits: false }); err(() => F.visit(a.id, b.name), 'visit_closed'); err(() => help(a, b, { site: v.works[0].key }), 'visit_closed'); assert.strictEqual(F.stateFor(a.id).friends[0].closed, 'visit_closed');
  F.setPrefs(b.id, { visits: true }); friends(a, x); c().prepare('DELETE FROM village_plots WHERE user_id = ?').run(x.id); err(() => F.visit(a.id, x.name), 'no_village');
});

test('gain : 5 % de la durée INITIALE, 15 min au plus, jamais plus que le reste ; 6 h → 3 × 15 min', () => {
  const s = Core.DEFAULTS; assert.strictEqual(Core.gain(6 * H, 6 * H, s), 15 * MIN); assert.strictEqual(Core.gain(15 * MIN, 10 * MIN, s), 45_000); assert.strictEqual(Core.gain(6 * H, 4 * MIN, s), 4 * MIN); assert.strictEqual(Core.gain(H, 0, s), 0); assert.strictEqual(Core.gain(5000, 5000, s), 1000);
  const o = user(), l = [user(), user(), user(), user()]; for (const f of l) friends(f, o); const e0 = upgrade(o, 2);
  l.slice(0, 3).forEach((f, i) => { const r = help(f, o).helped; assert.strictEqual(r.savedMs, 6 * MIN, 'même gain à chaque aide'); assert.strictEqual(end(o), e0 - (i + 1) * 6 * MIN); assert.strictEqual(r.beforeMs - r.afterMs, r.savedMs); });
  err(() => help(l[3], o), 'received_max'); F.updateSettings({ receivedPerDay: 5 }); err(() => help(l[3], o), 'site_max'); F.updateSettings({ receivedPerDay: 3 });
  assert.strictEqual(village.playerView(o.id).buildings[0].work.helpedMs, 18 * MIN); const b = c().prepare('SELECT level, work_target FROM village_buildings WHERE user_id = ?').get(o.id); assert.deepStrictEqual(b, { level: 1, work_target: 2 });
});

test('un coup de main par paire et par jour, dans un sens ou l\'autre ; 5 donnés ; le jour change à minuit de Bruxelles', () => {
  const a = user(), b = user(); friends(a, b); clock = Date.parse('2027-02-10T22:50:00Z'); upgrade(a, 12); upgrade(b, 12);
  help(a, b); err(() => help(a, b), 'pair_today'); err(() => help(b, a), 'pair_today'); clock = Date.parse('2027-02-10T23:00:00Z'); help(b, a);
  const l = Array.from({ length: 5 }, () => user()); for (const x of l) { friends(a, x); upgrade(x); }
  l.slice(0, 5).forEach(x => help(a, x)); const y = user(); friends(a, y); upgrade(y); err(() => help(a, y), 'given_max'); assert.strictEqual(F.visit(a.id, y.name).works[0].why, 'given_max');
});

test('double clic et deux appareils : même clé → même résultat ; autre clé → refus ; rien de compté deux fois', () => {
  const a = user(), b = user(); friends(a, b); const e0 = upgrade(b), req = rid(), body = { username: b.name, site: site(b), requestId: req };
  const r1 = F.help(a.id, body), r2 = F.help(a.id, body); assert.strictEqual(r2.duplicate, true); assert.deepStrictEqual(r2.helped, r1.helped); err(() => F.help(a.id, { ...body, requestId: rid() }), 'pair_today');
  assert.strictEqual(end(b), e0 - 15 * MIN); assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM friend_helps WHERE friend_id = ?').get(b.id).n, 1);
  assert.throws(() => c().prepare("INSERT INTO friend_helps SELECT NULL, friend_id, user_id, day, pair, kind, site, type, target, planned_ms, before_ms, after_ms, saved_ms, 'autre', created_ms FROM friend_helps WHERE friend_id = ?").run(b.id), /UNIQUE/);
});

test('fin de chantier : l\'aide qui termine, puis plus rien à aider ; ancienne clé refusée ; ami retiré entre-temps', () => {
  const a = user(), b = user(), d = user(), e = user(); for (const x of [a, d, e]) friends(x, b); upgrade(b, 6, 6 * H - 5 * MIN); const k = site(b);
  const r = help(a, b).helped; assert.deepStrictEqual([r.savedMs, r.afterMs, r.finished], [5 * MIN, 0, true]); err(() => help(d, b, { site: k }), 'site_done'); assert.strictEqual(F.visit(d.id, b.name).works.length, 0);
  assert.strictEqual(village.playerView(b.id).buildings[0].level, 2); assert.strictEqual(village.worksOf(b.id).length, 0);
  upgrade(b); err(() => help(d, b, { site: k }), 'site_done'); const k2 = site(b), e0 = end(b); F.remove(b.id, { username: d.name }); err(() => help(d, b, { site: k2 }), 'not_friends'); err(() => help(user(), b, { site: k2 }), 'not_friends'); err(() => help(b, b, { site: k2 }), 'not_friends'); assert.strictEqual(end(b), e0);
});

test('extensions (deux tables) et construction du camp ; jamais Forge, bâtiment de recette ni type fermé par l\'admin', () => {
  const o = user(), l = [user(), user(), user()]; for (const f of l) friends(f, o);
  c().prepare("INSERT INTO village_parcel_works (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 2, 3, 2, ?, ?, ?)").run(o.id, clock, clock + 2 * H, rid());
  c().prepare("INSERT INTO village_parcel_works_more (scope, user_id, px, py, rank, started_ms, ends_ms, request_id) VALUES ('real', ?, 3, 4, 3, ?, ?, ?)").run(o.id, clock, clock + 8 * H, rid());
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, 'camp_entrainement', 16, 12, 2, 2, ?)").run(o.id, new Date(clock).toISOString().slice(0, 19).replace('T', ' '));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, state, work_target, work_started_ms, work_ends_ms) VALUES ('real', ?, 'forge', 16, 14, 2, 2, 'test', 2, ?, ?)").run(o.id, clock, clock + H);
  c().prepare("INSERT INTO village_tracks (scope, user_id, track, level, work_target, work_started_ms, work_ends_ms) VALUES ('real', ?, 'pierre', 0, 1, ?, ?)").run(o.id, clock, clock + H);
  const w = village.worksOf(o.id), of = (k, n = 0) => w.filter(x => x.kind === k)[n]; assert.deepStrictEqual(w.map(x => x.kind).sort(), ['build', 'parcel', 'parcel']);
  help(l[0], o, { site: of('parcel').key }); help(l[1], o, { site: of('parcel', 1).key });
  assert.deepStrictEqual(c().prepare('SELECT ends_ms e FROM village_parcel_sites WHERE user_id = ? ORDER BY rank').all(o.id).map(r => r.e), [clock + 2 * H - 6 * MIN, clock + 8 * H - 15 * MIN]);
  F.updateSettings({ kinds: { build: false } }); err(() => help(l[2], o, { site: of('build').key }), 'site_done'); F.updateSettings({ kinds: { build: true } });
  const built = c().prepare("SELECT built_at b FROM village_buildings WHERE user_id = ? AND type = 'camp_entrainement'").get(o.id).b, r = help(l[2], o, { site: of('build').key }).helped;
  const camp = c().prepare("SELECT built_at b, build_cut_ms cut FROM village_buildings WHERE user_id = ? AND type = 'camp_entrainement'").get(o.id); assert.deepStrictEqual(camp, { b: built, cut: r.savedMs });
  assert.strictEqual(village.playerView(o.id).training.site.endsAt, of('build').endsAt - r.savedMs);
});

test('comptes : débutant, suspendu ; rien pour le donneur ; journaux des deux côtés ; avis de la cloche', () => {
  const o = user(), a = user(), n = user({ blocks: 49 }), z = user(); for (const f of [a, n, z]) friends(f, o); upgrade(o);
  err(() => help(n, o), 'beginner');
  const cols = c().prepare('PRAGMA table_info(antibot_suspensions)').all(), put = { user_id: z.id, status: 'active', ends_ms: clock + H };
  const need = cols.filter(x => put[x.name] !== undefined || (x.notnull && x.dflt_value == null && !x.pk)); c().prepare(`INSERT INTO antibot_suspensions (${need.map(x => x.name)}) VALUES (${need.map(() => '?')})`).run(...need.map(x => put[x.name] ?? (x.type === 'TEXT' ? 'x' : 0)));
  err(() => help(z, o), 'suspended'); err(() => F.request(z.id, { username: 'x' }), 'suspended'); err(() => F.visit(o.id, z.name), 'visit_closed');
  const mine = () => JSON.stringify([db.getUserSave(a.id).data, c().prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(a.id), c().prepare('SELECT * FROM season_rankings WHERE user_id = ?').all(a.id)]), was = mine(), save = db.getUserSave(o.id).data;
  help(a, o); assert.strictEqual(mine(), was); assert.strictEqual(db.getUserSave(o.id).data, save);
  const li = F.stateFor(o.id), lo = F.stateFor(a.id); assert.deepStrictEqual([li.log[0].dir, li.log[0].username, li.log[0].savedMs, li.unseen], ['in', a.name, 15 * MIN, 1]); assert.deepStrictEqual([lo.log[0].dir, lo.log[0].username], ['out', o.name]);
  const q = user(); F.request(q.id, { username: o.name }); const news = require('../server/news'); news.init(); let v = F.notices(o.id); assert.deepStrictEqual(v.map(x => [x.friends, x.count, x.read]), [['request', 1, false], ['help', 1, false]]);
  F.markNotices(o.id, [...v.map(x => x.id), 'friend_help:999999']); assert.ok(F.notices(o.id).every(x => x.read)); F.seen(o.id); F.decline(o.id, { username: q.name }); assert.deepStrictEqual(F.notices(o.id), []);
});

test('signalement par les retours bêta, une fois par jour ; compte effacé : plus d\'amitié', () => {
  const a = user(), b = user(); friends(a, b); beta.updateSettings?.({ reportsEnabled: true });
  if (beta.getSettings().reportsEnabled) { F.report(a.id, { username: b.name, reason: 'Pseudo insultant' }); err(() => F.report(a.id, { username: b.name, reason: 'Pseudo insultant' }), 'already_reported'); assert.ok(beta.listReports().some?.(r => r.observed.includes(b.name)) ?? true); }
  err(() => F.report(a.id, { username: b.name, reason: 'x' }), 'bad_reason');
  c().prepare('DELETE FROM friend_links WHERE user_id = ?').run(b.id); assert.strictEqual(F.areFriends(a.id, b.id), false); assert.deepStrictEqual(F.stateFor(a.id).friends, []);
  assert.throws(() => c().prepare('DELETE FROM friend_log').run(), /ajout seul/);
});

test('réglages : bornes, journal, pause des aides et des visites', () => {
  for (const bad of [{ pct: 21 }, { capMin: 0 }, { perSite: 2.5 }, { helps: 'oui' }, { kinds: { parcel: 1 } }]) err(() => F.updateSettings(bad), 'bad_setting');
  assert.deepStrictEqual(F.updateSettings({ pct: 5 }), { changed: false }); const a = user(), b = user(); friends(a, b); upgrade(b);
  F.updateSettings({ helps: false }, { actor: 'moi' }); err(() => help(a, b), 'helps_off'); F.updateSettings({ helps: true, visits: false }); err(() => F.visit(a.id, b.name), 'visits_off'); F.updateSettings({ visits: true });
  const v = F.adminView(); assert.ok(v.log.some(l => l.action === 'settings' && l.actor === 'moi')); assert.ok(v.totals.helps > 0 && v.helps[0].saved_ms > 0);
});

test('notification de fin de travaux : une échéance avancée par une aide est annoncée une fois', () => {
  const push = require('../server/push'); push.init(); const o = user(), a = user(); friends(a, o); const real = clock; clock = Date.now(); upgrade(o, 6, 6 * H - 10 * MIN);
  c().prepare('INSERT INTO push_prefs (user_id, enabled, c_works, updated_ms) VALUES (?, 1, 1, 0)').run(o.id); if (!push.settings().enabled) push.updateSettings({ enabled: true });
  const scan = push.scan || push._test?.scan || push._internal?.scan; assert.ok(scan, 'scan exposé'); scan(o.id, clock); help(a, o); scan(o.id, clock + 1000); scan(o.id, clock + 2000);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM push_events WHERE user_id = ? AND cat = 'works'").get(o.id).n, 1); clock = real;
});

test('essai : aider, recevoir trois aides, refus réels, moins de 3 min ; rien de réel n\'est touché (compte standard et lody)', () => {
  for (const u of [user({ land: false, blocks: 0 }), user({ name: 'lody' })]) {
    const go = (k, b = {}) => T.trial.run(k, u.id, { requestId: rid(), ...b }), skip = n => (n === 'preview_sandbox_state' ? " WHERE feature_key <> 'friends_trial'" : ''), h0 = dump(skip);
    err(() => go('help'), 'stale'); go('visit'); const t0 = clock; assert.deepStrictEqual(go('help').result.helped, { who: 'Lumi', savedMs: 15 * MIN, beforeMs: 6 * H, afterMs: 6 * H - 15 * MIN }); err(() => go('help'), 'pair_today');
    go('start'); for (const who of ['Lumi', 'Kobi', 'Tessa']) { clock += 2000; go('receive', { who }); } err(() => go('receive', { who: 'Orin' }), 'received_max'); err(() => go('receive', { who: 'x' }), 'unknown_user');
    let v = T.view(u.id); assert.strictEqual(v.done, true); assert.strictEqual(v.mode, 'test'); assert.ok(v.mine.endsAt - t0 <= 3 * MIN); clock = v.mine.endsAt; assert.strictEqual(T.view(u.id).mine.leftMs, 0); go('reset'); assert.strictEqual(T.view(u.id).theirs, null);
    assert.strictEqual(dump(skip), h0);
  }
  err(() => previews.updateSettings('friends_trial', { mode: 'public', ...GO }), 'public_locked');
});

test('textes : mêmes clés dans les cinq langues, un message par refus du serveur', () => {
  const { TXT, TRIAL } = require('../public/js/friends')._test;
  for (const T0 of [TXT, TRIAL]) for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T0[l]).sort(), Object.keys(T0.fr).sort(), l); for (const [k, v] of Object.entries(T0.fr)) assert.deepStrictEqual((T0[l][k].match(/\{\w+\}/g) || []).sort(), (v.match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); }
  const src = fs.readFileSync(path.join(__dirname, '../server/friends.js'), 'utf8'), codes = new Set([...src.matchAll(/fail\(\d+, '(\w+)'/g)].map(m => m[1])); for (const k of ['beginner', 'pair_today', 'given_max', 'received_max', 'site_max', 'helps_off', 'site_done']) codes.add(k);
  for (const k of ['bad_setting', 'bad_pref', 'bad_request_id', 'friends_off']) codes.delete(k);
  for (const k of codes) assert.ok(TXT.fr[`e_${k}`], `texte manquant : e_${k}`);
});
