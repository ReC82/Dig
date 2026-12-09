/**
 * #119 — Early Access : statut Pionnier (badge permanent, pseudo distinctif, +0,5 dégât par coup manuel).
 *  - éligibilité : compte inscrit, ≥ N blocs manuels VALIDÉS (toutes saisons), pas de suspension active,
 *    pendant l'Early Access (pas de date de fin par défaut) ; joueurs existants inclus (rattrapage) ;
 *  - attribution unique et idempotente (rejeu, double appel, rattrapage + jeu) ; badge #38 notifié une fois ;
 *  - bonus +0,5 NON cumulatif entre saisons (une ligne par compte) et toujours présent après un changement de
 *    saison (indépendant de la sauvegarde) ; coup manuel seulement (moteur MicroBonus) ;
 *  - contrôles serveur : playerTotals / budget de dégâts antibot l'incluent, interrupteur ON ou OFF ;
 *  - interrupteurs : attributions OFF (aucun nouveau), bonus OFF (statut gardé, bonus retiré) ; fin fixée → plus
 *    de nouveaux, les anciens gardent tout ; ajout admin même après la fin ;
 *  - classement et fiche publique : `pioneer` sans changement de score ni de rang ; scores figés intacts ;
 *  - parcours HTTP réel : sauvegarde → statut + badge ; /api/me, bonus, classement, fiche publique ; admin protégé.
 * Base temporaire hors server/data/, serveur de test sur un port dédié. Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-ea-119-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db         = require('../server/db');
const badges     = require('../server/badges');
const se         = require('../server/souvenirEffects');
const ea         = require('../server/earlyAccess');
const antibot    = require('../server/antibot');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
let season, seq = 0;
const user = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`ea_${++seq}`, 'x').lastInsertRowid;
/** Blocs manuels validés par le serveur pour une saison (comme le classement #73). */
function blocks(u, n, { sid = season.id, effective = n } = {}) {
  conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, is_active, max_depth)
      VALUES (?, ?, ?, ?, 1, 10) ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks,
      effective_manual_blocks = excluded.effective_manual_blocks, is_active = 1`).run(sid, u, n, effective);
}
const reset = () => conn().prepare(`DELETE FROM admin_config WHERE key LIKE 'early_access_%'`).run();

test.before(() => {
  db.initDb();
  require('../server/blockCatalog').init();
  badges.init();
  se.init();
  require('../server/weeklyTrophies').init();
  require('../server/monthlyEvents').init();
  ea.init();
  season = db.getActiveSeason();
  assert.ok(season);
});

test.after(() => { conn().close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('réglages par défaut : attributions et bonus ON, AUCUNE date de fin inventée, seuil 1 bloc ; badge « pionnier » créé', () => {
  reset();
  assert.deepStrictEqual(ea.settings(), { mode: 'on', bonus: 'on', endsAt: null, minBlocks: 1, open: true });
  assert.strictEqual(ea.EFFECT_V1.value, 0.5);
  assert.strictEqual(ea.EFFECT_V1.kind, 'damage_flat');
  const b = badges.getBadgeRow('pionnier');
  assert.ok(b);
  assert.strictEqual(b.status, 'active');
  assert.strictEqual(b.condition, 'early_access');
  assert.strictEqual(b.endsAt, null);
  for (const l of ['fr', 'en', 'nl', 'es']) { assert.ok(b.names[l]); assert.ok(b.descriptions[l]); }
  assert.ok(!badges.CONDITIONS.includes('early_access'), 'jamais proposée à l\'IA ni au formulaire');
  ea.init();   // second démarrage : rien de dupliqué
  assert.strictEqual(conn().prepare("SELECT COUNT(*) AS n FROM badges WHERE id = 'pionnier'").get().n, 1);
});

test('éligibilité : inscription seule ou Auto-Dig seul → rien ; 1 bloc manuel validé → pionnier, une seule fois', () => {
  reset();
  const u = user();
  assert.strictEqual(ea.evaluate(u), null, 'aucun bloc');
  blocks(u, 5, { effective: 0 });   // clics déclarés mais rien de validé
  assert.strictEqual(ea.evaluate(u), null, 'blocs non validés');
  assert.strictEqual(ea.whyNot(u), 'not_enough_blocks');
  blocks(u, 5, { effective: 1 });
  const got = ea.evaluate(u);
  assert.ok(got);
  assert.strictEqual(got.source, 'live');
  assert.deepStrictEqual(got.bonus, { ...ea.EFFECT_V1 });
  assert.strictEqual(ea.evaluate(u), null, 'rejeu : rien');
  assert.strictEqual(ea.retroAudit().awarded, 0, 'rattrapage : déjà pionnier');
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM early_access_pioneers WHERE user_id = ?').get(u).n, 1);
  // Badge #38 : obtenu, notifié une fois par le parcours habituel
  const pend = badges.pendingNotifications(u);
  assert.deepStrictEqual(pend.map(b => b.id), ['pionnier']);
  badges.markNotified(u, ['pionnier']);
  assert.deepStrictEqual(badges.pendingNotifications(u), []);
  const v = badges.playerView(u).badges.find(b => b.id === 'pionnier');
  assert.strictEqual(v.earned, true);
  // processSave des badges ne ré-attribue rien et ne casse pas la statistique
  badges.processSave(u, { stats: {} });
  assert.strictEqual(conn().prepare("SELECT COUNT(*) AS n FROM player_badges WHERE user_id = ? AND badge_id = 'pionnier'").get(u).n, 1);
});

test('seuil réglable, suspension anti-bot active → pas maintenant, attribué plus tard', () => {
  reset();
  ea.setSettings({ minBlocks: 20 });
  const u = user();
  blocks(u, 19);
  assert.strictEqual(ea.evaluate(u), null);
  blocks(u, 20);
  conn().exec(`CREATE TABLE IF NOT EXISTS antibot_suspensions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, status TEXT, ends_ms INTEGER)`);
  const cols = conn().prepare('PRAGMA table_info(antibot_suspensions)').all().map(c => c.name);
  const hasNotNull = conn().prepare('PRAGMA table_info(antibot_suspensions)').all().filter(c => c.notnull && c.dflt_value == null && !c.pk).map(c => c.name);
  const vals = Object.fromEntries(hasNotNull.map(c => [c, c.endsWith('_ms') ? 0 : (c === 'user_id' ? u : 'x')]));
  Object.assign(vals, { user_id: u, status: 'active', ends_ms: Date.now() + 3_600_000 });
  const keys = Object.keys(vals).filter(k => cols.includes(k));
  conn().prepare(`INSERT INTO antibot_suspensions (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map(k => vals[k]));
  assert.strictEqual(ea.whyNot(u), 'suspended');
  assert.strictEqual(ea.evaluate(u), null);
  conn().prepare("UPDATE antibot_suspensions SET status = 'ended' WHERE user_id = ?").run(u);
  assert.ok(ea.evaluate(u));
  assert.throws(() => ea.setSettings({ minBlocks: 0 }), /1 à/);
  assert.throws(() => ea.setSettings({ mode: 'peut-être' }), /on/);
  assert.throws(() => ea.setSettings({ endsAt: 'demain' }), /ISO/);
});

test('joueurs existants inclus : rattrapage (aperçu sans écriture, puis attribution « retro » idempotente)', () => {
  reset();
  const a = user(), b = user(), c = user();
  blocks(a, 3); blocks(b, 1);   // c : aucun bloc manuel
  const dry = ea.retroAudit({ dryRun: true });
  const ids = dry.eligible.map(x => x.userId);
  assert.ok(ids.includes(a) && ids.includes(b) && !ids.includes(c));
  assert.ok(!ea.isPioneer(a), 'aperçu : rien écrit');
  const r = ea.retroAudit();
  assert.ok(r.awarded >= 2);
  assert.strictEqual(ea.forPlayer(a).source, 'retro');
  assert.strictEqual(ea.isPioneer(c), false);
  assert.strictEqual(ea.retroAudit().awarded, 0, 'second passage : rien');
});

test('bonus : +0,5 par coup MANUEL, non cumulatif entre saisons, toujours là après un changement de saison', () => {
  reset();
  const u = user();
  blocks(u, 10);
  ea.evaluate(u);
  const list = se.forPlayer(u).bonuses.filter(b => b.source && b.source.pioneer);
  assert.strictEqual(list.length, 1);
  assert.strictEqual(MicroBonus.clickDamage(1, list, { block: { id: 'pierre', category: 'pierre' } }), 1.5);
  assert.strictEqual(MicroBonus.clickDamage(3, list, { block: { id: 'fer', category: 'minerai' } }), 3.5);
  // Nouvelle saison (classement d'une autre saison, nouvelles évaluations) : toujours UN seul +0,5
  const sid2 = conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Saison test 2', datetime('now'), datetime('now', '+7 days'), 'archived')").run().lastInsertRowid;
  blocks(u, 50, { sid: sid2 });
  ea.evaluate(u); ea.evaluate(u); ea.retroAudit();
  assert.strictEqual(se.forPlayer(u).bonuses.filter(b => b.source && b.source.pioneer).length, 1);
  assert.strictEqual(se.playerTotals(u).damage, 0.5);
  // Indépendant de la sauvegarde : rien dans user_saves
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM user_saves WHERE user_id = ?').get(u).n, 0);
  // Hors mode souvenirs : le bonus Pionnier reste (interrupteur propre)
  se.setMode('off', { actor: 'test' });
  try { assert.strictEqual(se.forPlayer(u).bonuses.filter(b => b.source && b.source.pioneer).length, 1); }
  finally { se.setMode('on', { actor: 'test' }); }
  // Invité / non pionnier : rien
  assert.deepStrictEqual(ea.bonuses(null), []);
  assert.deepStrictEqual(ea.bonuses(user()), []);
});

test('contrôles serveur : budget de dégâts antibot = base + 0,5, même bonus OFF (client en retard)', () => {
  reset();
  const u = user(), n = user();
  blocks(u, 2);
  ea.evaluate(u);
  assert.strictEqual(antibot.maxClickDamageFor(n), antibot.MAX_CLICK_DAMAGE ?? 25);
  assert.strictEqual(antibot.maxClickDamageFor(u), antibot.maxClickDamageFor(n) + 0.5);
  ea.setSettings({ bonus: 'off' });
  assert.deepStrictEqual(ea.bonuses(u), [], 'bonus OFF : plus appliqué');
  assert.strictEqual(ea.forPlayer(u).bonus, null);
  assert.ok(ea.isPioneer(u), 'statut gardé');
  assert.strictEqual(antibot.maxClickDamageFor(u), antibot.maxClickDamageFor(n) + 0.5, 'borne haute inchangée');
  ea.setSettings({ bonus: 'on' });
});

test('fin de l\'Early Access : plus de nouveaux pionniers, les anciens gardent tout ; badge masqué pour les autres ; ajout admin', () => {
  reset();
  const old = user();
  blocks(old, 4);
  assert.ok(ea.evaluate(old));
  const past = new Date(Date.now() - 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  ea.setSettings({ endsAt: past });
  assert.strictEqual(ea.settings().open, false);
  assert.strictEqual(Date.parse(badges.getBadgeRow('pionnier').endsAt), Date.parse(past), 'fin recopiée dans le badge');
  const late = user();
  blocks(late, 100);
  assert.strictEqual(ea.whyNot(late), 'closed');
  assert.strictEqual(ea.evaluate(late), null);
  assert.strictEqual(ea.retroAudit().awarded, 0);
  assert.ok(ea.isPioneer(old));
  assert.strictEqual(ea.bonuses(old).length, 1);
  assert.ok(!badges.playerView(late).badges.some(b => b.id === 'pionnier'), 'badge introuvable : masqué');
  assert.ok(badges.playerView(old).badges.some(b => b.id === 'pionnier' && b.earned), 'toujours dans la collection');
  // Participant oublié : ajout admin, même après la fin, journalisé
  const g = ea.grant(late, { actor: 'test' });
  assert.strictEqual(g.already, false);
  assert.strictEqual(g.pioneer.source, 'admin');
  assert.strictEqual(ea.grant(late, { actor: 'test' }).already, true);
  assert.throws(() => ea.grant(999999), /introuvable/);
  ea.setSettings({ endsAt: '' });
  assert.strictEqual(ea.settings().endsAt, null);
  assert.strictEqual(badges.getBadgeRow('pionnier').endsAt, null);
  // Attributions OFF : aucun nouveau
  ea.setSettings({ mode: 'off' });
  const u = user(); blocks(u, 3);
  assert.strictEqual(ea.evaluate(u), null);
  ea.setSettings({ mode: 'on' });
  assert.ok(ea.evaluate(u));
  const log = conn().prepare("SELECT action FROM early_access_log WHERE action = 'settings'").all();
  assert.ok(log.length >= 4, 'réglages journalisés');
});

test('classement : `pioneer` ajouté sans changer rang ni score ; fiche publique ; scores figés intacts', () => {
  reset();
  const seasons = require('../server/seasons');
  const p = user(), q = user();
  blocks(p, 7); blocks(q, 9);
  ea.evaluate(p);
  const before = conn().prepare('SELECT * FROM season_rankings ORDER BY id').all();
  const lb = seasons.buildGlobalLeaderboard(season.id, 1).leaderboard;
  const rp = lb.find(r => r.userId === p), rq = lb.find(r => r.userId === q);
  assert.strictEqual(rp.pioneer, true);
  assert.strictEqual(rq.pioneer, undefined);
  assert.strictEqual(rp.manualBlocks, 7);
  assert.ok(rq.rank < rp.rank, 'tri inchangé (9 > 7)');
  assert.deepStrictEqual(conn().prepare('SELECT * FROM season_rankings ORDER BY id').all(), before, 'aucune écriture de classement');
  const pp = require('../server/publicProfile');
  pp.clearCache();
  const prof = pp.build(p, { useCache: false });
  assert.ok(prof.pioneer && /^\d{4}-\d{2}-\d{2}$/.test(prof.pioneer.since));
  assert.deepStrictEqual(Object.keys(prof.pioneer), ['since'], 'ni source ni acteur');
  assert.strictEqual(prof.bonuses.pioneer.owned.damage, 0.5);
  assert.strictEqual(prof.bonuses.trophies.owned.damage, 0, 'jamais compté comme trophée');
  assert.strictEqual(pp.build(q, { useCache: false }).pioneer, null);
});

test('simulation : +0,1 / +0,25 / +0,5 croissants, +0,5 marqué validé ; vue admin cohérente', () => {
  const sim = ea.simulate();
  assert.deepStrictEqual(sim.map(r => r.value), [0.1, 0.25, 0.5]);
  assert.deepStrictEqual(sim.map(r => r.validated), [false, false, true]);
  for (const k of ['debutant', 'moyen', 'haut', 'pire']) {
    assert.ok(sim[0].profiles[k].blocksPct <= sim[1].profiles[k].blocksPct && sim[1].profiles[k].blocksPct <= sim[2].profiles[k].blocksPct, k);
  }
  assert.ok(sim[2].profiles.debutant.blocksPct > sim[2].profiles.haut.blocksPct, 'effet relatif plus fort chez les débutants');
  const v = ea.adminView();
  assert.ok(v.totals.pioneers >= 1);
  assert.strictEqual(v.settings.endsAt, null);
  assert.ok(Array.isArray(v.recent) && Array.isArray(v.log));
});

test('client : fiche « Ta pioche » sépare la ligne Pionnier ; i18n FR/EN/NL/ES ; pseudo distinctif accessible', () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const hud = read('public/js/hudSheets.js');
  assert.match(hud, /isPioneer = b => !!\(b && b\.source && b\.source\.pioneer\)/);
  assert.match(hud, /hud\.p_pioneer/);
  const i18n = read('public/js/i18n.js');
  for (const k of ['p_chip_pioneer', 'p_pioneer', 'p_pioneer_help', 'pioneer_tag', 'pioneer_since', 'pioneer_awarded', 'early_access']) {
    assert.strictEqual((i18n.match(new RegExp(`[\\s{,]${k}: `, 'g')) || []).length, 4, `${k} dans les 4 langues`);
  }
  const main = read('public/js/main.js');
  assert.match(main, /function _pioneerName\(username, pioneer\)/);
  assert.match(main, /class="sr-only"> \(\$\{tag\}\)/, 'information lue sans la couleur');
  assert.match(read('public/css/style.css'), /--pioneer: #67e8f9/);
});

// ── Parcours HTTP réel ────────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_EA || '3197';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : sauvegarde après un bloc validé → pionnier + badge une fois ; /api/me, bonus, classement, fiche ; admin protégé', async () => {
  const hdir = makeTmpDir('dig-ea-119-http-');
  const dbPath = path.join(hdir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbPath, ADMIN_SECRET: ADMIN,
      SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, log);
    const Database = require('better-sqlite3');
    const hdb = new Database(dbPath);
    try {
      const sid = hdb.prepare("SELECT id FROM seasons WHERE status = 'active'").get().id;
      const call = client();
      const reg = await call('POST', '/api/register', { username: 'pioneer_http', email: 'pioneer_http@example.invalid', password: 'secret123' });
      assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
      assert.strictEqual(reg.body.user?.pioneer ?? null, null, 'inscription seule : pas pionnier');
      let r = await call('POST', '/api/me/save', { data: { coins: 1 } });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.body.pioneer, undefined, 'aucun bloc validé : rien');
      const uid = hdb.prepare("SELECT id FROM users WHERE username = 'pioneer_http'").get().id;
      hdb.prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, is_active, max_depth)
          VALUES (?, ?, 3, 3, 1, 4) ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = 3, effective_manual_blocks = 3, is_active = 1`).run(sid, uid);
      r = await call('POST', '/api/me/save', { data: { coins: 2 }, baseRevision: r.body.revision });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.ok(r.body.pioneer, 'statut attribué à cette sauvegarde');
      assert.strictEqual(r.body.pioneer.bonus.value, 0.5);
      assert.ok((r.body.badgesEarned || []).some(b => b.id === 'pionnier'), 'badge notifié dans la même réponse');
      r = await call('POST', '/api/me/save', { data: { coins: 3 }, baseRevision: r.body.revision });
      assert.strictEqual(r.body.pioneer, undefined, 'rejeu : rien');
      assert.strictEqual(hdb.prepare('SELECT COUNT(*) AS n FROM early_access_pioneers WHERE user_id = ?').get(uid).n, 1);
      const me = (await call('GET', '/api/me')).body;
      assert.ok(me.user.pioneer && me.user.pioneer.since);
      const bon = (await call('GET', '/api/me/souvenir-bonuses')).body.bonuses;
      assert.strictEqual(bon.filter(b => b.source?.pioneer && b.kind === 'damage_flat' && b.value === 0.5).length, 1);
      assert.strictEqual((await call('GET', '/api/events')).status, 200, 'liste des souvenirs intacte');
      const lb = (await client()('GET', '/api/seasons/active/leaderboard')).body.leaderboard;
      assert.strictEqual(lb.find(x => x.userId === uid).pioneer, true);
      const prof = (await client()('GET', `/api/players/${uid}/profile`)).body;
      assert.ok(prof.pioneer || prof.profile?.pioneer, JSON.stringify(prof).slice(0, 300));
      // Admin : protégé ; réglages validés ; ajout manuel par pseudo
      assert.strictEqual((await client()('GET', '/api/admin/early-access')).status, 401);
      const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
      const v = await admin('GET', '/api/admin/early-access');
      assert.strictEqual(v.status, 200);
      assert.strictEqual(v.body.settings.endsAt, null);
      assert.strictEqual(v.body.totals.pioneers, 1);
      assert.strictEqual((await admin('PUT', '/api/admin/early-access/settings', { minBlocks: -1 })).status, 400);
      await call('POST', '/api/register', { username: 'pioneer_late', email: 'pioneer_late@example.invalid', password: 'secret123' });
      const g = await admin('POST', '/api/admin/early-access/grant', { username: 'pioneer_late' });
      assert.strictEqual(g.status, 200, JSON.stringify(g.body));
      assert.strictEqual(g.body.pioneer.source, 'admin');
      assert.strictEqual((await admin('POST', '/api/admin/early-access/grant', { username: 'inconnu_xyz' })).status, 404);
      const au = await admin('POST', '/api/admin/early-access/audit', {});
      assert.strictEqual(au.status, 200);
      assert.strictEqual(typeof au.body.eligible, 'number');
    } finally { hdb.close(); }
  } finally {
    server.kill('SIGTERM');
    await new Promise(r => server.once('exit', r));
    fs.rmSync(hdir, { recursive: true, force: true });
  }
});
