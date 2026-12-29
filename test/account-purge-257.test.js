/**
 * #257 — purge de deux comptes de test nommés par le propriétaire : identité exacte, une seule fois, tout ou rien ; classements figés
 * et autres joueurs intacts, protections rétablies ; ancienne session et ancien jeton refusés, pseudo et adresse réinscriptibles.
 * Comptes jetables et base temporaire uniquement ; port ≠ 3000.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_PURGE_257 || '3257';
const BASE = `http://127.0.0.1:${PORT}`;
const dir  = makeTmpDir('dig-purge-257-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db     = require('../server/db');
const purge  = require('../server/accountPurge257');
const points = require('../server/rewardPoints');
const { hashToken } = require('../server/accountRoutes');
const c = () => db.getDb();
const one = (sql, ...a) => c().prepare(sql).get(...a);
const n = (t, id, col = 'user_id') => one(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`, id).n;
const target = (id, username) => ({ id, username, identity: purge.identityOf(one('SELECT id, username, created_at FROM users WHERE username = ?', username)) });
const protections = () => c().prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all();
let server, log = '';

const call = async (method, url, body, cookie) => {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.get('set-cookie');
  return { status: res.status, body: await res.json().catch(() => null), cookie: set ? set.split(';')[0] : cookie, deleted: res.headers.get('x-dig-account-deleted') };
};

test.before(async () => {
  // Le vrai serveur crée toutes les tables et leurs protections
  server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT, NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), SESSION_SECRET: crypto.randomBytes(16).toString('hex') } });
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  let up = false;
  for (let i = 0; i < 200 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
  assert.ok(up, log);
  db.initDb();
});
test.after(() => server?.kill());

/** Compte jetable au profil de « testeur » : essai de boutique, points et classement figé d'une saison, œuf, journaux. */
function furnish(u, other, k) {
  const season = Number(c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES (?, '2026-01-01', '2026-01-08', 'closed')").run(`Saison ${k}`).lastInsertRowid);
  const st = c().prepare('INSERT INTO season_standings (season_id, position, rank, user_id, max_depth, effective_manual_blocks, manual_blocks, eligible) VALUES (?, ?, ?, ?, 10, 5, 5, 1)');
  st.run(season, 1, 1, other.id); st.run(season, 2, 2, u.id);
  const led = c().prepare('INSERT INTO reward_point_ledger (user_id, delta, balance_after, kind, use, season_id, idem_key) VALUES (?, ?, ?, ?, ?, ?, ?)');
  led.run(u.id, 1, 1, 'admin_credit', null, null, `${k}1`);
  const spend = led.run(u.id, -1, 0, 'spend', 'virtual', null, `${k}2`).lastInsertRowid;
  led.run(u.id, 1, 1, 'refund', 'virtual', null, `${k}3`);
  const award = led.run(u.id, 5, 6, 'season_award', null, season, `${k}4`).lastInsertRowid;
  c().prepare("INSERT INTO reward_point_awards (season_id, mode, user_id, rank, eligible_count, tier, points, scale_version, ledger_id) VALUES (?, 'live', ?, 2, 2, 'active', 5, 1, ?)").run(season, u.id, award);
  c().prepare('INSERT INTO reward_point_wallets (user_id, balance, earned_total, spent_total) VALUES (?, 6, 7, 1)').run(u.id);
  c().prepare("INSERT INTO shop_orders (user_id, item_id, kind, cost, status, request_key, spend_ledger_id, item_snapshot) VALUES (?, 1, 'virtual', 1, 'cancelled', ?, ?, '{}')").run(u.id, k, spend);
  c().prepare("INSERT INTO shop_audit (actor, action, user_id) VALUES ('player', 'order_create', ?)").run(u.id);
  const egg = crypto.randomUUID();
  c().prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, test)
    VALUES (?, 'real', 0, 'noel_2026', 'givrelutin', ?, 'event', ?, ?, 'stored', 0)`).run(egg, 900 + u.id, u.id, u.id);
  c().prepare("INSERT INTO creature_ops (scope, user_id, kind, request_id, egg_uuid) VALUES ('real', ?, 'found', ?, ?)").run(u.id, `mint-${egg}`, egg);
  c().prepare("INSERT INTO creature_audit (action, details) VALUES ('holiday', ?)").run(JSON.stringify({ userId: u.id, uuid: egg }));
  c().prepare("INSERT INTO bug_reports (user_id, step, observed, device, diagnostics) VALUES (?, ?, 'essai pour les testeurs', 'PC', '{}')").run(u.id, `depuis ${u.username}.`);
  c().prepare('INSERT INTO beta_invites (code, label) VALUES (?, ?)').run(`DIG-${k}`, u.username.toUpperCase());
  c().prepare("INSERT INTO season_mail_outbox (dedupe_key, kind, subject, body_text, attachment, created_at, updated_at) VALUES (?, 'end', 's', ?, ?, 'x', 'x')")
    .run(k, `- ${u.username} — rien\n- ${u.username}_bis — 3 blocs`, `1;${u.username};0`);
  db.logUserEvent(u.id, 'essai', { a: 1 });
  return { season, egg };
}

test('parcours complet : purge, ancienne session et ancien jeton refusés, réinscription neuve avec la même adresse', async () => {
  const id = { username: 'jetable257', email: 'jetable257@example.test', password: 'secret257' };
  const reg = await call('POST', '/api/register', id);
  assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
  const u = one("SELECT * FROM users WHERE username = 'jetable257'"), w = db.createUser('jetable257_bis', 'temoin257@example.test', 'x');
  db.upsertUserSave(u.id, JSON.stringify({ coins: 1234, depth: 18 })); db.upsertUserSave(w.id, JSON.stringify({ coins: 11 }));
  const { season } = furnish(u, w, 'k257a');
  c().prepare("INSERT INTO shop_audit (actor, action, user_id) VALUES ('player', 'order_create', ?)").run(w.id);
  const token = crypto.randomBytes(32).toString('hex');
  db.createAuthToken(u.id, 'reset_password', hashToken(token), u.email, 60);
  assert.strictEqual((await call('POST', '/api/register', id)).status, 409, 'avant : adresse prise');
  const guards = protections(), frozen = JSON.stringify(c().prepare('SELECT * FROM season_standings').all()), wSave = JSON.stringify(db.getUserSave(w.id));

  const t = target('essai-257-a', 'jetable257'), [r] = purge.apply([t]);
  assert.strictEqual(r.ok, true, r.error);
  assert.deepStrictEqual(r.done.kept, { reward_point_awards: 1, reward_point_ledger: 1, season_standings: 1 });
  assert.deepStrictEqual(purge.apply([t]), [], 'jamais rejouée');

  // Autres joueurs, classement figé et protections : inchangés
  assert.deepStrictEqual(protections(), guards);
  assert.strictEqual(JSON.stringify(c().prepare('SELECT * FROM season_standings').all()), frozen);
  assert.strictEqual(JSON.stringify(db.getUserSave(w.id)), wSave);
  assert.throws(() => c().prepare('DELETE FROM season_standings WHERE season_id = ?').run(season), /immuable/);
  assert.throws(() => c().prepare('DELETE FROM shop_audit WHERE user_id = ?').run(w.id), /ajout seul/);
  assert.strictEqual(points.verifyLedger().ok, true, 'compte supprimé ≠ écart du registre');
  assert.strictEqual(c().pragma('foreign_key_check').length, 0);

  // Plus rien de personnel, y compris dans les textes et la trace
  for (const tb of ['user_saves', 'user_events', 'auth_tokens', 'reward_point_wallets', 'shop_orders', 'shop_audit', 'creature_ops', 'play_controllers']) assert.strictEqual(n(tb, u.id), 0, tb);
  assert.strictEqual(n('creature_eggs', u.id, 'owner_id'), 0);
  const left = [];
  for (const { name: tb } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) for (const row of c().prepare(`SELECT * FROM "${tb}"`).all()) {
    const s = JSON.stringify(row).toLowerCase();
    if (/jetable257(?!_bis)/.test(s)) left.push(tb);
  }
  assert.deepStrictEqual(left, []);
  assert.strictEqual(one("SELECT body_text b FROM season_mail_outbox WHERE dedupe_key = 'k257a'").b, '- compte supprimé — rien\n- jetable257_bis — 3 blocs');
  const bug = one("SELECT * FROM bug_reports WHERE observed = 'essai pour les testeurs'");
  assert.deepStrictEqual([bug.user_id, bug.step, bug.device, bug.diagnostics], [null, 'depuis compte supprimé.', '', null]);

  // Ancien onglet, ancien mot de passe, ancien lien
  const save = await call('POST', '/api/me/save', { data: { coins: 999999 }, baseRevision: 1 }, reg.cookie);
  assert.deepStrictEqual([save.status, save.deleted], [401, '1']);
  assert.strictEqual((await call('POST', '/api/login', id)).status, 401);
  assert.strictEqual((await call('POST', '/api/auth/password/reset', { token, password: 'nouveau257' })).status, 400);

  // Même pseudo, même adresse : identité neuve, progression vierge, et la purge ne la vise plus
  const again = await call('POST', '/api/register', id);
  assert.strictEqual(again.status, 200, JSON.stringify(again.body));
  const id2 = again.body.user.id;
  assert.ok(id2 > w.id);
  assert.strictEqual(db.getUserSave(id2), null);
  for (const tb of ['season_rankings', 'season_standings', 'reward_point_wallets', 'reward_point_ledger', 'monthly_event_finds']) assert.strictEqual(n(tb, id2), 0, tb);
  c().prepare("DELETE FROM admin_config_decisions WHERE id = 'essai-257-a'").run();   // comme après restauration d'une ancienne sauvegarde
  assert.deepStrictEqual(purge.apply([t]), []);
  assert.ok(db.getUserById(id2));
});

test('refus : gain réel ou objet venu d\'un tiers → ce compte reste entier, l\'autre est traité', () => {
  const a = db.createUser('refus257', 'refus257@example.test', 'x'), b = db.createUser('sain257', 'sain257@example.test', 'x'), w = db.createUser('tiers257', 'tiers257@example.test', 'x');
  const { egg } = furnish(a, w, 'k257b'); furnish(b, w, 'k257c');
  const ta = target('essai-257-b', 'refus257'), tb = target('essai-257-c', 'sain257'), guards = protections();
  c().prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, test)
    VALUES (?, 'real', 0, 'noel_2026', 'givrelutin', 990, 'event', ?, ?, 'stored', 0)`).run(crypto.randomUUID(), a.id, w.id);
  const [ra, rb] = purge.apply([ta, tb]);
  assert.deepStrictEqual([ra.ok, ra.refused, rb.ok], [false, true, true]);
  assert.ok(db.getUserById(a.id) && !db.getUserById(b.id));
  assert.ok(one('SELECT 1 FROM creature_eggs WHERE uuid = ?', egg));
  assert.strictEqual(n('shop_orders', a.id), 1);
  assert.strictEqual(one("SELECT 1 FROM admin_config_decisions WHERE id = 'essai-257-b'"), undefined);
  assert.deepStrictEqual(protections(), guards);
});

test('cibles réelles : deux comptes, aucun compte de cette base ne correspond', () => {
  assert.deepStrictEqual(purge.TARGETS.map(t => t.username), ['testeur', 'test10']);
  for (const t of purge.TARGETS) db.createUser(t.username, `${t.username}@example.test`, 'x');
  assert.deepStrictEqual(purge.apply(), []);
  for (const t of purge.TARGETS) assert.ok(db.getUserByUsername(t.username), 'même pseudo, autre identité : intact');
});
