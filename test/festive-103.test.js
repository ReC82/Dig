/**
 * #103 — Décembre festif : neige légère et blocs festifs rares donnant 1 fragment garanti.
 *  - 6 blocs festifs dans le catalogue #37, hors tirage ordinaire (inactifs) : probabilités, PV anti-bot inchangés ;
 *  - apparition décidée par le serveur sur les blocs manuels VALIDÉS (jamais rétroactive), un seul en attente,
 *    plafonds par jour et par période, hors période / OFF / anti-bot / rafale : rien ;
 *  - paiement exactement une fois (rejeu, autre compte, bloc non validé, période finie : refusé) ;
 *  - client : bloc festif forcé avec les PV du tirage ordinaire, jamais tiré par le pool ; neige CSS sans clic ;
 *  - parcours HTTP réel : sauvegarde → bloc festif → claim → +1 fragment dans la sauvegarde, rejeu sans effet.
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
const vm       = require('vm');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-festive-103-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db      = require('../server/db');
const bc      = require('../server/blockCatalog');
const festive = require('../server/festive');

const conn = () => db.getDb();
let season, userSeq = 0;
const user = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`fv_${++userSeq}`, 'x').lastInsertRowid;
const setManual = (u, n) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(season.id, u, n, n);
const DEC = Date.parse('2026-12-10T12:00:00Z');
const always = () => 0;   // tirage qui réussit toujours

test.before(() => {
  db.initDb();
  bc.init();
  festive.init();
  season = db.getActiveSeason();
  assert.ok(season);
});

test.after(() => { conn().close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('catalogue #37 : 6 blocs festifs publiés, inactifs, hors tirage ordinaire et hors PV anti-bot', () => {
  const types = bc.getPublished().types;
  const fest = types.filter(t => t.festive);
  assert.deepStrictEqual(fest.map(t => t.id), festive.FESTIVE_IDS);
  assert.strictEqual(fest.length, 6);
  for (const t of fest) {
    assert.strictEqual(t.active, false, `${t.id} inactif`);
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(t.names[l], `${t.id} ${l}`);
    assert.strictEqual(t.image, null, 'aucune image IA');
  }
  for (const d of [1, 50, 400, 900]) assert.ok(!bc.odds(bc.getPublished().types, d).some(o => festive.FESTIVE_IDS.includes(o.id)), `pool ${d} m`);
  // Le validateur garde le drapeau et force l'inactivité (une publication admin ne les rend jamais tirables)
  const v = bc.validateCatalog(types.map(t => (t.festive ? { ...t, active: true } : t)));
  assert.deepStrictEqual(v.errors, []);
  assert.ok(v.types.filter(t => t.festive).every(t => t.active === false));
  // Migration idempotente : un second init ne publie rien de plus
  const ver = bc.getPublished().version;
  bc.init();
  assert.strictEqual(bc.getPublished().version, ver);
  assert.ok(bc.publicCatalog({ format: 2 }).types.filter(t => t.festive).length === 6);
});

test('apparition : jamais rétroactive, sur blocs manuels validés, un seul en attente, plafonds jour et période', () => {
  const u = user();
  setManual(u, 500);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'premier passage : curseur posé, aucun bloc rétroactif');
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'aucun nouveau bloc manuel');
  setManual(u, 501);
  const a = festive.processSave(u, { nowMs: DEC, rand: always });
  assert.ok(a && /^[a-f0-9]{24}$/.test(a.id) && festive.FESTIVE_IDS.includes(a.typeId));
  setManual(u, 520);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'un seul bloc en attente');
  assert.deepStrictEqual(festive.forPlayer(u, DEC).pending, { id: a.id, typeId: a.typeId }, 'F5 : le même bloc revient');
  // Paiement, puis 2e bloc du jour, puis plafond quotidien (2) atteint
  const data = { relicFragments: 3 };
  setManual(u, 521);
  festive.claimInto(u, a.id, data, { nowMs: DEC });
  setManual(u, 530);
  const b = festive.processSave(u, { nowMs: DEC, rand: always });
  assert.ok(b);
  setManual(u, 531);
  festive.claimInto(u, b.id, data, { nowMs: DEC });
  assert.strictEqual(data.relicFragments, 5);
  setManual(u, 600);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'plafond quotidien atteint : plus de bloc');
  // Lendemain (Bruxelles) : de nouveau possible ; plafond de période
  festive.updateSettings({ periodCap: 3 }, { actor: 'test' });
  setManual(u, 610);
  const c = festive.processSave(u, { nowMs: DEC + 86_400_000, rand: always });
  assert.ok(c);
  setManual(u, 611);
  festive.claimInto(u, c.id, data, { nowMs: DEC + 86_400_000 });
  setManual(u, 700);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC + 2 * 86_400_000, rand: always }), null, 'plafond de période atteint');
  festive.updateSettings({ periodCap: festive.DEFAULTS.periodCap }, { actor: 'test' });
  assert.strictEqual(festive.forPlayer(u, DEC + 2 * 86_400_000).found, 3);
});

test('hasard : la chance suit les blocs validés ; rafale, hors période, OFF et anti-bot : aucun bloc', () => {
  const u = user();
  setManual(u, 10);
  festive.processSave(u, { nowMs: DEC });
  setManual(u, 11);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: () => 0.9 }), null, '1 bloc à 0,8 % : 0,9 ne tire rien');
  setManual(u, 11 + festive.MAX_BLOCKS_PER_SAVE + 1);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'rafale ignorée');
  setManual(u, 2000);
  assert.strictEqual(festive.processSave(u, { nowMs: Date.parse('2027-01-02T10:00:00Z'), rand: always }), null, 'janvier : rien');
  setManual(u, 2001);
  assert.strictEqual(festive.processSave(u, { nowMs: Date.parse('2026-11-30T22:59:00Z'), rand: always }), null, 'avant le 1er décembre (Bruxelles) : rien');
  festive.updateSettings({ mode: 'off' }, { actor: 'test' });
  setManual(u, 2002);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'OFF : rien');
  festive.updateSettings({ mode: 'on' }, { actor: 'test' });
  conn().prepare(`INSERT INTO antibot_challenges (user_id, season_id, status, mode, created_ms) VALUES (?, ?, 'pending', 'enforce', ?)`).run(u, season.id, DEC);
  setManual(u, 2003);
  assert.strictEqual(festive.processSave(u, { nowMs: DEC, rand: always }), null, 'vérification anti-bot en cours : rien');
  conn().prepare(`UPDATE antibot_challenges SET status = 'solved' WHERE user_id = ?`).run(u);
  setManual(u, 2004);
  assert.ok(festive.processSave(u, { nowMs: DEC, rand: always }), 'vérification résolue : de nouveau possible');
});

test('paiement : exactement une fois ; bloc non validé, autre compte, anti-bot, période finie : refusé', () => {
  const u = user(), v = user();
  setManual(u, 1); festive.processSave(u, { nowMs: DEC });
  setManual(u, 2);
  const a = festive.processSave(u, { nowMs: DEC, rand: always });
  const data = { relicFragments: 0 };
  const code = fn => { try { fn(); return 'ok'; } catch (e) { assert.ok(e instanceof festive.FestiveError, e.stack); return e.code; } };
  assert.strictEqual(code(() => festive.claimInto(u, a.id, data, { nowMs: DEC })), 'not_validated', 'aucun bloc manuel validé depuis son apparition');
  assert.strictEqual(code(() => festive.claimInto(u, 'zz', data, { nowMs: DEC })), 'invalid');
  setManual(u, 3);
  assert.strictEqual(code(() => festive.claimInto(v, a.id, data, { nowMs: DEC })), 'not_found', 'bloc d\'un autre joueur');
  conn().prepare(`INSERT INTO antibot_suspensions (user_id, season_id, level, starts_ms, ends_ms, status, origin) VALUES (?, ?, 1, ?, ?, 'active', 'auto')`)
    .run(u, season.id, DEC - 1000, DEC + 60_000);
  assert.strictEqual(code(() => festive.claimInto(u, a.id, data, { nowMs: DEC })), 'antibot', 'suspension : le fragment attend');
  assert.strictEqual(code(() => festive.claimInto(u, a.id, data, { nowMs: DEC + 120_000 })), 'ok', 'suspension finie');
  assert.strictEqual(data.relicFragments, 1);
  assert.strictEqual(code(() => festive.claimInto(u, a.id, data, { nowMs: DEC + 120_000 })), 'already_claimed', 'rejeu');
  assert.strictEqual(data.relicFragments, 1);
  // Période finie : le bloc en attente expire, rien n'est payé
  setManual(u, 10);
  const b = festive.processSave(u, { nowMs: DEC + 86_400_000, rand: always });
  setManual(u, 11);
  assert.strictEqual(code(() => festive.claimInto(u, b.id, data, { nowMs: Date.parse('2027-01-01T08:00:00Z') })), 'expired');
  assert.strictEqual(conn().prepare('SELECT status FROM festive_blocks WHERE id = ?').get(b.id).status, 'expired');
  assert.strictEqual(data.relicFragments, 1);
  assert.strictEqual(festive.forPlayer(u, Date.parse('2027-01-01T08:00:00Z')).snow.on, false, 'neige finie en janvier');
});

test('réglages validés et journalisés ; simulation plafonnée ; vue admin', () => {
  assert.throws(() => festive.updateSettings({ mode: 'maybe' }), festive.FestiveError);
  assert.throws(() => festive.updateSettings({ chancePerMille: 500 }), festive.FestiveError);
  assert.throws(() => festive.updateSettings({ startsAt: '2027-02-01T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' }), festive.FestiveError);
  assert.strictEqual(festive.updateSettings({ snowIntensity: 'normal' }, { actor: 'test' }).snowIntensity, 'normal');
  festive.updateSettings({ snowIntensity: 'light' }, { actor: 'test' });
  const sim = festive.simulate(festive.settings(), { days: 26 });
  for (const p of sim.profiles) {
    assert.ok(p.perDay <= festive.DEFAULTS.dailyCap && p.perPeriod <= festive.DEFAULTS.periodCap, p.id);
  }
  assert.strictEqual(sim.profiles.find(p => p.id === 'autoclick').perPeriod, festive.DEFAULTS.periodCap, 'jamais illimité');
  assert.ok(Math.abs(festive._expectedCapped(100, 0.01, 1000) - 1) < 1e-9, 'sans plafond : n × p');
  const v = festive.adminView(DEC);
  assert.strictEqual(v.types.length, 6);
  assert.ok(v.log.some(l => l.action === 'settings'));
  assert.ok(v.totals.delivered >= 4);
});

test('client : bloc festif forcé avec les PV du tirage ordinaire, jamais tiré par le pool', () => {
  const ctx = { console, Math, GameState: { blockSeq: 0, blockSeed: 12345, upgrades: {}, relicBonuses: {} } };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/blocks.js')}\nthis.Blocks = Blocks;`, ctx);
  const B = ctx.Blocks;
  assert.ok(B.applyCatalog(bc.publicCatalog({ format: 2 })));
  const fest = B.byId('festif_bonhomme_neige');
  assert.ok(fest && fest.festive && fest.active === false);
  for (const d of [1, 100, 700]) assert.ok(!B.blockOdds(d, 0).some(o => o.type.festive), `aucun festif tiré à ${d} m`);
  for (let i = 0; i < 2000; i++) assert.ok(!B.spawn(30).type.festive);
  // Même rang, même graine : PV identiques avec ou sans bloc festif
  ctx.GameState.blockSeq = 41; const normal = B.spawn(120);
  ctx.GameState.blockSeq = 41; const forced = B.spawn(120, { forceType: fest });
  assert.strictEqual(forced.type.id, 'festif_bonhomme_neige');
  assert.strictEqual(forced.maxHp, normal.maxHp);
  assert.strictEqual(forced.seq, normal.seq);
});

test('client : neige CSS légère, sans clic, derrière le bloc ; réglage par appareil ; Auto-Dig et paiement manuel', () => {
  const css = read('public/css/style.css');
  assert.match(css, /#snow-layer \{[^}]*pointer-events: none/);
  assert.match(css, /#snow-layer \{[^}]*z-index: 0/);
  assert.match(css, /#block-container \{ position: relative; z-index: 1; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*#snow-layer \{ display: none; \}/);
  assert.match(css, /#snow-layer\.is-paused \.snowflake \{ animation-play-state: paused; \}/);
  const store = new Map();
  const ctx = { setTimeout: () => 0, clearTimeout: () => {}, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    navigator: { hardwareConcurrency: 2 }, innerWidth: 390, matchMedia: () => ({ matches: false }), document: undefined };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/festive.js')}\nthis.F = DigFestive;`, ctx);
  const F = ctx.F;
  F.applyConfig({ snow: { on: true, intensity: 'normal' }, festive: { on: true } });
  assert.ok(F.flakeCount() >= 6 && F.flakeCount() <= 10, 'petit écran, appareil modeste : 10 flocons au plus');
  assert.ok(F.shouldSnow());
  F.setSnowAllowed(false);
  assert.strictEqual(F.shouldSnow(), false, 'masquée par le joueur');
  F.setSnowAllowed(true);
  ctx.matchMedia = () => ({ matches: true });
  assert.strictEqual(F.shouldSnow(), false, 'moins d\'animations demandé');
  assert.ok(F.onSpawn({ id: 'a'.repeat(24), typeId: 'festif_boule_neige' }));
  const cur = { type: { id: 'festif_boule_neige' } };
  assert.ok(F.link(cur) && cur.festiveId === 'a'.repeat(24));
  assert.strictEqual(F.link({ type: { id: 'pierre' } }), false);
  F.applyConfig({ snow: { on: false }, festive: { on: false } });
  assert.strictEqual(F.pending, null, 'période finie : plus de bloc en attente côté client');

  const main = read('public/js/main.js');
  assert.match(main, /if \(Blocks\.current && Blocks\.current\.festiveId\) return;\s+\/\/ bloc festif/, 'l\'Auto-Dig attend devant un bloc festif');
  assert.match(main, /if \(festiveId && isManual && !fastFinish\) _claimFestive\(festiveId\);/, 'paiement demandé seulement après un coup manuel');
  assert.match(main, /'\/api\/me\/festive\/claim'/);
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/festive.js') > 0 && html.indexOf('js/festive.js') < html.indexOf('js/main.js'));
  const i18n = read('public/js/i18n.js');
  for (const k of ['block_hint', 'snow_label', 'snow_hint', 'claimed_toast', 'claim_later']) {
    assert.strictEqual((i18n.match(new RegExp(`\\b${k}:`, 'g')) || []).length, 4, `${k} FR/EN/NL/ES`);
  }
});

// ── Parcours HTTP réel ────────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_FESTIVE || '3197';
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

test('HTTP : sauvegarde → bloc festif → claim → +1 fragment une fois ; invité ; admin protégé', async () => {
  const hdir = makeTmpDir('dig-festive-103-http-');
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
      const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
      // Période ouverte maintenant, chance forte pour un tirage certain (réglages de test)
      const now = Date.now();
      let r = await admin('PUT', '/api/admin/festive/settings', { startsAt: new Date(now - 3_600_000).toISOString(),
        endsAt: new Date(now + 3_600_000).toISOString(), chancePerMille: 100 });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual(r.body.open, true);
      assert.strictEqual((await client()('GET', '/api/admin/festive')).status, 401);
      assert.strictEqual((await admin('PUT', '/api/admin/festive/settings', { dailyCap: 99 })).status, 400);

      const guest = client();
      const pub = await guest('GET', '/api/festive/config');
      assert.strictEqual(pub.status, 200);
      assert.strictEqual(pub.body.snow.on, true);
      assert.strictEqual((await guest('GET', '/api/me/festive')).status, 401, 'invité : neige seulement');

      const call = client();
      assert.strictEqual((await call('POST', '/api/register', { username: 'festive_http', email: 'festive_http@example.invalid', password: 'secret123' })).status, 200);
      const uid = hdb.prepare("SELECT id FROM users WHERE username = 'festive_http'").get().id;
      const rank = n => hdb.prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
        ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(sid, uid, n, n);
      r = await call('POST', '/api/me/save', { data: { coins: 1, relicFragments: 3 } });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.body.festiveSpawn, undefined, 'premier passage : aucun bloc rétroactif');
      rank(200);   // 200 blocs manuels validés (classement #73) : à 10 %, tirage quasi certain
      r = await call('POST', '/api/me/save', { data: { coins: 2, relicFragments: 3 }, baseRevision: r.body.revision });
      assert.strictEqual(r.status, 200);
      const spawn1 = r.body.festiveSpawn;
      assert.ok(spawn1 && spawn1.id, JSON.stringify(r.body));
      const me = await call('GET', '/api/me/festive');
      assert.deepStrictEqual(me.body.pending, spawn1);
      // Pas encore cassé à la main (aucun nouveau bloc validé) : refusé
      r = await call('POST', '/api/me/festive/claim', { id: spawn1.id });
      assert.strictEqual(r.status, 409);
      assert.strictEqual(r.body.code, 'not_validated');
      rank(201);
      // Un autre joueur ne peut pas réclamer ce bloc
      const other = client();
      await other('POST', '/api/register', { username: 'festive_other', email: 'festive_other@example.invalid', password: 'secret123' });
      await other('POST', '/api/me/save', { data: { coins: 1 } });
      assert.strictEqual((await other('POST', '/api/me/festive/claim', { id: spawn1.id })).status, 404);
      r = await call('POST', '/api/me/festive/claim', { id: spawn1.id });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual(r.body.delivered, 1);
      assert.strictEqual(r.body.newRelicFragments, 4);
      r = await call('POST', '/api/me/festive/claim', { id: spawn1.id });
      assert.strictEqual(r.status, 409);
      assert.strictEqual(r.body.code, 'already_claimed');
      assert.strictEqual(JSON.parse(hdb.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).relicFragments, 4, 'vrai portefeuille');
      assert.strictEqual((await call('GET', '/api/me/festive')).body.pending, null);
      // Arrêt d'urgence : plus rien
      r = await admin('PUT', '/api/admin/festive/settings', { mode: 'off' });
      assert.strictEqual(r.body.settings.mode, 'off');
      assert.strictEqual((await guest('GET', '/api/festive/config')).body.festive.on, false);
      const av = await admin('GET', '/api/admin/festive');
      assert.strictEqual(av.body.totals.delivered, 1);
      // Catalogue public : les 6 blocs festifs présents, inactifs
      const cat = await guest('GET', '/api/blocks/catalog?format=2');
      assert.strictEqual(cat.body.types.filter(t => t.festive && t.active === false).length, 6);
    } finally { hdb.close(); }
  } finally {
    server.kill();
    await new Promise(r => server.once('exit', r));
    fs.rmSync(hdir, { recursive: true, force: true });
  }
});
