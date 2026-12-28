/**
 * Compagnies — pilote duos de mineurs (#82, GO du propriétaire du 17/12/2026) — module serveur :
 * - drapeau OFF par défaut (aucun accès) ; décision du propriétaire appliquée une fois ;
 * - exactement 2 membres, création / invitation par pseudo ou par lien / acceptation des règles obligatoire ;
 * - score saisonnier = blocs manuels validés PENDANT l'appartenance (aucun transfert antérieur, plus haut niveau) ;
 * - contributions conservées par la compagnie d'origine après un départ ; classement individuel intact ;
 * - départ libre, exclusion après 48 h, délai 24 h, 1 remplacement / saison, verrouillage des 48 dernières heures ;
 * - palmarès figé à la clôture : présent, ancienneté ≥ 48 h, part ≥ 10 % ; égalités ; jamais recalculé ;
 * - anomalies (même IP, compte récent, départ tardif) ; concurrence (un seul siège, une seule compagnie).
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-companies-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
const co = require('../server/companies');

db.initDb();
co.init();
const conn = () => db.getDb();
const H = 3_600_000;
// Saison de test : lundi 21/12/2026 00:00 UTC → dimanche 27/12/2026 23:59:59 UTC
for (const s of conn().prepare("SELECT id FROM seasons WHERE status = 'active'").all()) conn().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(s.id);
const season = db.createSeason('Saison test 52', '2026-12-21 00:00:00', '2026-12-27 23:59:59', 'active');
const START = Date.parse('2026-12-21T00:00:00Z');
const END = Date.parse('2026-12-27T23:59:59Z');
let seq = 0;
const newUser = (created = '2026-12-01 10:00:00') => conn().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`mineur_${++seq}`, 'x', created).lastInsertRowid;
const name = id => db.getUserById(id).username;
const code = c => err => err instanceof co.CompanyError && err.code === c;
/** Total de blocs manuels validés du joueur pour la saison (comme après une sauvegarde contrôlée) + crédit compagnie. */
function blocks(userId, total, nowMs, seasonId = season.id) {
  conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, is_active) VALUES (?, ?, ?, ?, 1)
    ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`)
    .run(seasonId, userId, total, total);
  return co.onProgress(userId, seasonId, { nowMs });
}
const rankingRow = (cid, nowMs) => co.computeRanking(season.id, { endMs: END, nowMs }).find(r => r.companyId === cid);
const duo = (a, b, nowMs, nameStr) => {
  const cid = co.create(a, { name: nameStr, acceptRules: true, nowMs });
  const { token } = co.inviteLink(a, { nowMs });
  co.join(b, { token, acceptRules: true, nowMs });
  return cid;
};

test('drapeau OFF par défaut : aucun accès ; décision du propriétaire → ON une seule fois, OFF du panel respecté', () => {
  const a = newUser();
  assert.strictEqual(co.settings().mode, 'off');
  assert.throws(() => co.stateFor(a), code('companies_off'));
  assert.throws(() => co.create(a, { name: 'Les Taupes', acceptRules: true }), code('companies_off'));
  assert.strictEqual(co.onProgress(a, season.id), 0, 'aucun crédit OFF');
  assert.deepStrictEqual(co.applyOwnerDecisions().map(r => r.id), ['issue82-companies-pilot-on-2026-12-17']);
  assert.strictEqual(co.settings().mode, 'on');
  co.updateSettings({ mode: 'off' });
  assert.deepStrictEqual(co.applyOwnerDecisions(), [], 'décision jamais rejouée');
  assert.strictEqual(co.settings().mode, 'off', 'OFF du panel conservé');
  co.updateSettings({ mode: 'on' });
  assert.strictEqual(co.accessFor(null).allowed, false, 'invité : aucun accès');
  assert.deepStrictEqual(co.rulesView().teamSize, 2);
  assert.throws(() => co.updateSettings({ minSharePct: 80 }), code('bad_value'));
});

test('création, règles obligatoires, nom validé et unique ; invitation par pseudo ; exactement 2 membres', () => {
  const t = START + 2 * H;
  const a = newUser(), b = newUser(), c = newUser();
  assert.throws(() => co.create(a, { name: 'Les Taupes', nowMs: t }), code('rules_required'));
  for (const bad of ['ab', 'x'.repeat(25), '<script>', 'Admin team', 'Team Hitler']) assert.throws(() => co.create(a, { name: bad, acceptRules: true, nowMs: t }), err => err instanceof co.CompanyError);
  assert.doesNotThrow(() => co.normalizeName('Computation Crew'), 'pas de faux positif de sous-chaîne');
  const cid = co.create(a, { name: '  Les   Taupes  ', acceptRules: true, nowMs: t });
  assert.strictEqual(conn().prepare('SELECT name FROM companies WHERE id = ?').get(cid).name, 'Les Taupes');
  assert.throws(() => co.create(c, { name: 'les taupes', acceptRules: true, nowMs: t }), code('name_taken'));
  assert.throws(() => co.create(a, { name: 'Autre', acceptRules: true, nowMs: t }), code('already_member'));
  assert.throws(() => co.inviteUser(b, { username: name(a), nowMs: t }), code('no_company'));
  co.inviteUser(a, { username: name(b).toUpperCase(), nowMs: t });
  co.inviteUser(a, { username: name(c), nowMs: t });
  assert.throws(() => co.inviteUser(a, { username: name(a), nowMs: t }), code('self'));
  assert.throws(() => co.inviteUser(a, { username: 'personne_xyz', nowMs: t }), code('unknown_user'));
  const st = co.stateFor(b, { nowMs: t });
  assert.strictEqual(st.invites.length, 1);
  assert.strictEqual(st.invites[0].company, 'Les Taupes');
  assert.throws(() => co.join(b, { inviteId: st.invites[0].id, nowMs: t }), code('rules_required'));
  assert.throws(() => co.join(newUser(), { inviteId: st.invites[0].id, acceptRules: true, nowMs: t }), code('unknown_invite'), 'invitation nominative : réservée au destinataire');
  co.join(b, { inviteId: st.invites[0].id, acceptRules: true, nowMs: t + 1000 });
  const sc = co.stateFor(c, { nowMs: t + 2000 });
  assert.strictEqual(sc.invites.length, 0, 'compagnie complète : les autres invitations tombent');
  assert.throws(() => co.inviteLink(a, { nowMs: t }), code('full'));
  const sa = co.stateFor(a, { nowMs: t + 2000 });
  assert.strictEqual(sa.company.members.length, 2);
  assert.ok(sa.company.complete && sa.company.iAmFounder);
});

test('score = blocs validés pendant l\'appartenance seulement ; plus haut niveau ; classement individuel intact', () => {
  const t = START + 3 * H;
  const a = newUser(), b = newUser(), x = newUser();
  blocks(a, 500, t - H);   // avant la compagnie : jamais transféré
  blocks(b, 200, t - H);
  const cid = duo(a, b, t, 'Pic et Pelle');
  assert.strictEqual(blocks(a, 560, t + H), 60);
  assert.strictEqual(blocks(b, 230, t + H), 30);
  assert.strictEqual(blocks(a, 540, t + 2 * H), 0, 'correction à la baisse : rien retiré');
  assert.strictEqual(blocks(a, 565, t + 3 * H), 5, 'recompté seulement au-delà du plus haut niveau');
  assert.strictEqual(blocks(x, 900, t + 3 * H), 0, 'sans compagnie : rien');
  const r = rankingRow(cid, t + 3 * H);
  assert.strictEqual(r.score, 95);
  assert.deepStrictEqual(r.members.map(m => m.blocks), [65, 30]);
  const ind = conn().prepare('SELECT effective_manual_blocks FROM season_rankings WHERE season_id = ? AND user_id = ?').get(season.id, a).effective_manual_blocks;
  assert.strictEqual(ind, 565, 'le classement individuel n\'est pas modifié');
  // Une autre saison repart de zéro pour la même compagnie
  const other = db.createSeason('Saison test autre', '2027-01-04 00:00:00', '2027-01-10 23:59:59', 'scheduled');
  assert.strictEqual(blocks(a, 40, t + 4 * H, other.id), 40, 'nouvelle saison : total de la saison');
});

test('départ : contributions conservées par la compagnie d\'origine ; délai 24 h ; fondateur transmis ; dissolution', () => {
  const t = START + 4 * H;
  const a = newUser(), b = newUser(), c = newUser();
  const cid = duo(a, b, t, 'Galerie Nord');
  blocks(a, 100, t + H); blocks(b, 80, t + H);
  assert.throws(() => co.leave(a, { nowMs: t + 2 * H }), code('confirm_required'));
  const out = co.leave(a, { confirm: true, nowMs: t + 2 * H });   // le fondateur part : b devient fondateur
  assert.strictEqual(out.newFounder, name(b));
  blocks(a, 150, t + 3 * H);   // après le départ : plus rien pour Galerie Nord
  let r = rankingRow(cid, t + 3 * H);
  assert.strictEqual(r.score, 180);
  assert.deepStrictEqual(r.former.map(f => [f.username, f.blocks]), [[name(a), 100]], 'contribution historique conservée');
  assert.throws(() => co.create(a, { name: 'Nouvelle', acceptRules: true, nowMs: t + 10 * H }), code('cooldown'));
  const cid2 = co.create(a, { name: 'Nouvelle', acceptRules: true, nowMs: t + 26 * H });
  blocks(a, 170, t + 27 * H);
  assert.strictEqual(rankingRow(cid2, t + 27 * H).score, 20, 'repère posé à l\'arrivée : 150 → 170');
  assert.strictEqual(rankingRow(cid, t + 27 * H).score, 180, 'origine inchangée');
  // Dernier membre parti → dissolution (identité et score de saison conservés)
  co.leave(b, { confirm: true, nowMs: t + 28 * H });
  const c0 = conn().prepare('SELECT status FROM companies WHERE id = ?').get(cid);
  assert.strictEqual(c0.status, 'dissolved');
  r = rankingRow(cid, t + 28 * H);
  assert.ok(r.dissolved && r.score === 180 && r.members.length === 0);
  assert.throws(() => co.join(c, { token: 'zzzzzzzzzzzz', acceptRules: true, nowMs: t }), code('unknown_invite'));
});

test('exclusion seulement après 48 h ; remplacement 1 / saison ; aucun remplacement ni exclusion pendant les 48 dernières heures', () => {
  const t = START + 5 * H;   // lundi 05:00
  const a = newUser(), b = newUser(), c = newUser(), d = newUser(), e = newUser();
  const cid = duo(a, b, t, 'Les Rapides');
  assert.throws(() => co.exclude(a, { memberId: b, nowMs: t + 47 * H }), code('too_early'));
  assert.throws(() => co.exclude(b, { memberId: a, nowMs: t + 49 * H }), code('not_founder'));
  co.exclude(a, { memberId: b, nowMs: t + 49 * H });
  // Premier remplacement de la saison : accepté
  let { token } = co.inviteLink(a, { nowMs: t + 50 * H });
  co.join(c, { token, acceptRules: true, nowMs: t + 50 * H });
  assert.strictEqual(co.stateFor(a, { nowMs: t + 50 * H }).company.replacementsUsed, 1);
  // Départ volontaire de c (possible à tout moment), puis second remplacement refusé
  co.leave(c, { confirm: true, nowMs: t + 51 * H });
  ({ token } = co.inviteLink(a, { nowMs: t + 52 * H }));
  assert.throws(() => co.join(d, { token, acceptRules: true, nowMs: t + 52 * H }), code('replacement_limit'));
  // Autre duo : remplacement pendant les 48 dernières heures refusé, exclusion aussi, départ toujours possible
  const f = newUser(), g = newUser(), h = newUser();
  duo(f, g, t, 'Fin de Semaine');
  const lock = END - 48 * H;
  assert.throws(() => co.exclude(f, { memberId: g, nowMs: lock + H }), code('locked'));
  const out = co.leave(g, { confirm: true, nowMs: lock + H });
  assert.strictEqual(out.late, true, 'départ tardif signalé');
  ({ token } = co.inviteLink(f, { nowMs: lock + 2 * H }));
  assert.throws(() => co.join(h, { token, acceptRules: true, nowMs: lock + 2 * H }), code('locked'));
  // Première formation (pas un remplacement) reste possible en fin de saison, mais sans ancienneté suffisante
  const cid3 = duo(e, h, lock + 3 * H, 'Derniers Venus');
  blocks(e, 50, lock + 4 * H); blocks(h, 50, lock + 4 * H);
  assert.ok(rankingRow(cid3, lock + 4 * H).members.every(m => !m.seniorityOk));
  assert.ok(cid);
});

test('lien d\'invitation : un seul actif, expiration, aperçu ; concurrence : un seul siège', () => {
  const t = START + 6 * H;
  const a = newUser(), b = newUser(), c = newUser();
  co.create(a, { name: 'Lien Unique', acceptRules: true, nowMs: t });
  const l1 = co.inviteLink(a, { nowMs: t });
  const l2 = co.inviteLink(a, { nowMs: t + 1000 });
  assert.throws(() => co.join(b, { token: l1.token, acceptRules: true, nowMs: t + 2000 }), code('invite_used'), 'ancien lien annulé');
  const p = co.previewInvite(b, { token: l2.token, nowMs: t + 2000 });
  assert.strictEqual(p.state, 'valid');
  assert.strictEqual(p.company.name, 'Lien Unique');
  assert.throws(() => co.join(b, { token: l2.token, acceptRules: true, nowMs: t + 73 * H }), code('invite_expired'));
  const l3 = co.inviteLink(a, { nowMs: t + 3000 });
  co.join(b, { token: l3.token, acceptRules: true, nowMs: t + 4000 });
  assert.throws(() => co.join(c, { token: l3.token, acceptRules: true, nowMs: t + 5000 }), err => err instanceof co.CompanyError, 'second arrivant refusé');
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM company_members WHERE left_ms IS NULL AND company_id = (SELECT company_id FROM company_members WHERE user_id = ?)').get(a).n, 2);
  // Un joueur ne peut être actif que dans une compagnie (index unique)
  assert.throws(() => conn().prepare('INSERT INTO company_members (company_id, user_id, joined_ms) VALUES (999, ?, 1)').run(b), /UNIQUE/);
});

test('suggestions de pseudos : fondateur avec une place libre, début du pseudo, 6 au plus, rien de privé, suspendus absents', () => {
  const t = START + 7 * H;
  const add = n => conn().prepare("INSERT INTO users (username, email, password_hash, created_at) VALUES (?, ?, 'x', '2026-12-01 10:00:00')").run(n, `${n}@example.invalid`).lastInsertRowid;
  const boss = add('zoe_boss'), out = add('zoe_out');
  const ids = {}; for (const n of ['zoe', 'zoe_a', 'zoe_b', 'zoe_c', 'zoexd', 'zoe_long1', 'zoe_long2', 'azoe']) ids[n] = add(n);
  const find = (q, who = boss) => co.searchInvitees(who, q, { nowMs: t + 1000 }).players;
  assert.throws(() => find('zoe'), code('no_company'), 'sans compagnie : pas d\'annuaire');
  co.create(boss, { name: 'Zoé et Cie', acceptRules: true, nowMs: t });
  assert.deepStrictEqual(find('z'), [], 'moins de 2 caractères');
  assert.deepStrictEqual(find('  '), []);
  assert.deepStrictEqual(find('%%'), [], 'joker pris au pied de la lettre');
  const all = find(' ZOE ');
  assert.strictEqual(all.length, 6, 'au plus 6');
  assert.strictEqual(all[0].username, 'zoe', 'le plus court d\'abord');
  assert.ok(all.every(p => p.username.startsWith('zoe') && p.username !== 'zoe_boss'), 'début du pseudo, jamais soi-même');
  assert.ok(all.every(p => Object.keys(p).sort().join() === 'status,username'), 'pseudo et état d\'invitation seulement');
  assert.deepStrictEqual(find('zoe_').map(p => p.username).filter(n => n === 'zoexd'), [], '_ littéral');
  // États utiles à l'invitation
  co.inviteUser(boss, { username: 'zoe_a', nowMs: t });
  duo(ids.zoe_b, ids.zoe_c, t, 'Duo Zoe BC');
  const st = Object.fromEntries(find('zoe_').map(p => [p.username, p.status]));
  assert.strictEqual(st.zoe_a, 'invited'); assert.strictEqual(st.zoe_b, 'in_company'); assert.strictEqual(st.zoe_out, null);
  // Suspendu : absent, sans explication
  require('../server/antibotResponses').init?.();
  conn().exec("CREATE TABLE IF NOT EXISTS antibot_suspensions (id INTEGER PRIMARY KEY, user_id INTEGER, status TEXT, ends_ms INTEGER)");
  const cols = conn().prepare('PRAGMA table_info(antibot_suspensions)').all().filter(c => c.notnull && c.dflt_value === null && !c.pk && !['user_id', 'status', 'ends_ms'].includes(c.name));
  conn().prepare(`INSERT INTO antibot_suspensions (user_id, status, ends_ms${cols.map(c => `, ${c.name}`).join('')}) VALUES (?, 'active', ?${cols.map(c => (/INT/.test(c.type) ? ', 0' : ", 'x'")).join('')})`).run(out, t + H);
  assert.ok(!find('zoe_o').length, 'suspendu non proposé');
  // Le serveur revérifie toujours l'invitation ; un simple membre ou un duo complet n'a pas de recherche
  assert.throws(() => co.inviteUser(boss, { username: 'zoe_disparu', nowMs: t }), code('unknown_user'));
  assert.throws(() => co.inviteUser(boss, { username: 'ZOE_BOSS', nowMs: t }), code('self'));
  assert.throws(() => co.inviteUser(boss, { username: 'zoe_a', nowMs: t }), code('already_invited'));
  assert.throws(() => find('zoe', ids.zoe_c), code('not_founder'));
  assert.throws(() => find('zoe', ids.zoe_b), code('full'));
});

test('palmarès figé à la clôture : présence, ancienneté ≥ 48 h, part ≥ 10 % ; égalités ; jamais recalculé ; anomalies', () => {
  const t = START + 8 * H;
  const a = newUser(), b = newUser(), c = newUser(), d = newUser('2026-12-20 12:00:00');
  const c1 = duo(a, b, t, 'Equipe Egale A');
  const c2 = duo(c, d, t, 'Equipe Egale B');
  blocks(a, 950, t + 10 * H); blocks(b, 50, t + 10 * H);           // 1000 : b = 5 % → non éligible
  blocks(c, 500, t + 11 * H); blocks(d, 500, t + 11 * H);           // 1000 aussi, atteint plus tard
  conn().prepare("INSERT INTO company_log (company_id, user_id, action, ip_hash, created_ms) VALUES (?, ?, 'join', ?, ?)").run(c2, c, co.ipHash('1.2.3.4'), t);
  conn().prepare("INSERT INTO company_log (company_id, user_id, action, ip_hash, created_ms) VALUES (?, ?, 'join', ?, ?)").run(c2, d, co.ipHash('1.2.3.4'), t);
  assert.deepStrictEqual(co.freezeClosed(END - H), [], 'saison en cours : rien de figé');
  const live = co.stateFor(a, { nowMs: END - H });
  assert.ok(live.ranking.length >= 2 && !('eligible' in live.ranking[0]) && !('anomalies' in live.ranking[0]), 'aucune donnée d\'éligibilité d\'autrui côté joueur');
  assert.ok(live.company.members.every(m => 'shareOk' in m), 'ma compagnie : conditions visibles');
  co.freezeClosed(END + 60_000);
  const rows = conn().prepare('SELECT * FROM company_results WHERE season_id = ? ORDER BY rank').all(season.id);
  const r1 = rows.find(r => r.company_id === c1), r2 = rows.find(r => r.company_id === c2);
  assert.ok(r1.rank < r2.rank, 'égalité : le premier à atteindre le score passe devant');
  assert.strictEqual(r1.eligible, 1, 'seul le membre à ≥ 10 % est éligible');
  assert.strictEqual(r2.eligible, 2);
  const an = JSON.parse(r2.anomalies).map(x => x.type);
  assert.ok(an.includes('same_ip') && an.includes('young_account'));
  // Jamais recalculé : un crédit tardif ou un changement de réglage ne modifie pas le palmarès figé
  co.updateSettings({ minSharePct: 0 });
  co.freezeClosed(END + 2 * H);
  assert.strictEqual(conn().prepare('SELECT eligible FROM company_results WHERE season_id = ? AND company_id = ?').get(season.id, c1).eligible, 1);
  co.updateSettings({ minSharePct: 10 });
  const st = co.stateFor(a, { nowMs: END + 3 * H });
  assert.ok(st.last && st.last.top.length >= 2, 'dernier palmarès visible');
  assert.strictEqual(st.season, null, 'entre deux saisons : aucun classement en cours');
  const av = co.adminView({ nowMs: END + 3 * H });
  assert.ok(av.frozen.length >= 1 && av.log.length > 0);
});

test('journal en ajout seul', () => {
  assert.throws(() => conn().prepare('DELETE FROM company_log').run(), /ajout seul/);
  assert.throws(() => conn().prepare("UPDATE company_log SET action = 'x'").run(), /ajout seul/);
});
