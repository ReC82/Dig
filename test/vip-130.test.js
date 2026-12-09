/**
 * Pass VIP facultatif (#130) — architecture isolée, tout OFF :
 *  - fonction pure `timeline` : cumul, prolongation, révocation recalculée, aucun renouvellement ;
 *  - OFF (défaut) : /api/me/vip → 404 identique pour tous, attribution admin refusée, récompense parrainage inerte ;
 *  - privé : droits de TEST seulement (bac à sable), effacés par le reset de l'avant-première ; idempotence par
 *    requestId ; plafond de jours cumulés ; révocation ; source « achat » refusée ; GO exigé pour un droit réel ;
 *  - récompense VIP du parrainage : activation = GO + note + avant-première publique ; seuil de blocs manuels
 *    validés ; une seule décision par parrainage ; 5 filleuls récompensés à vie au plus ; aucune rétroactivité ;
 *    fragments du parrainage #99 inchangés ;
 *  - isolation : sauvegardes, comptes et classement identiques avant/après ; journal en ajout seul ;
 *    migration idempotente (redémarrage sur la même base) ; textes FR/EN/NL/ES du client.
 * Serveur de test sur un port dédié, base temporaire, jamais la production. Lancer : npm test
 */
'use strict';

const test     = require('node:test');
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const path     = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_VIP || '3253';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });

async function start(env) {
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 150; i++) {
    try { await fetch(`${BASE}/api/version`); return { server, log: () => log }; } catch (_) { await sleep(100); }
  }
  server.kill();
  throw new Error(`serveur non démarré : ${log}`);
}
const stop = s => new Promise(r => { s.server.once('exit', r); s.server.kill(); });

function fingerprint(file) {
  const d = new Database(file, { readonly: true });
  try {
    const h = sql => crypto.createHash('sha256').update(JSON.stringify(d.prepare(sql).all())).digest('hex');
    return {
      users: h('SELECT * FROM users ORDER BY id'),
      saves: h('SELECT user_id, data FROM user_saves ORDER BY user_id'),
      rankings: h('SELECT * FROM season_rankings ORDER BY rowid'),
      referrals: h('SELECT id, referee_id, referrer_id, status, fragments FROM referrals ORDER BY id'),
    };
  } finally { d.close(); }
}

test('timeline : cumul, prolongation, révocation, pas de renouvellement', () => {
  const { timeline } = require('../server/vip');
  const D = 86_400_000;
  const g = [
    { id: 1, days: 7, grantedAt: '2027-01-01 00:00:00' },
    { id: 2, days: 7, grantedAt: '2027-01-03 00:00:00' },            // prolonge : commence à la fin de la 1re
    { id: 3, days: 3, grantedAt: '2027-02-01 00:00:00' },            // après expiration : repart de sa date
  ];
  const t = timeline(g);
  assert.deepStrictEqual(t.map(p => [p.id, p.start.toISOString().slice(0, 10), p.end.toISOString().slice(0, 10)]),
    [[1, '2027-01-01', '2027-01-08'], [2, '2027-01-08', '2027-01-15'], [3, '2027-02-01', '2027-02-04']]);
  const r = timeline([{ ...g[0], revokedAt: '2027-01-02 00:00:00' }, g[1], g[2]]);
  assert.deepStrictEqual(r.map(p => [p.id, p.start.toISOString().slice(0, 10)]), [[2, '2027-01-03'], [3, '2027-02-01']], 'révocation : périodes recalculées');
  assert.strictEqual(t[2].end.getTime() - t[2].start.getTime(), 3 * D);
});

test('Pass VIP #130 : OFF par défaut, droits de test en privé, parrainage VIP gardé par GO, isolation', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-vip-130-');
  const dbFile = path.join(hdir, 'vip.sqlite');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbFile,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), PUBLIC_BASE_URL: 'https://dig.example.test' };
  let srv = await start(env);
  const db = new Database(dbFile);
  try {
    const seasonId = (await client()('GET', '/api/seasons/current')).body.season.id;
    const setBlocks = (uid, n) => db.prepare(`INSERT INTO season_rankings (season_id, user_id, effective_manual_blocks, manual_blocks) VALUES (?, ?, ?, ?)
      ON CONFLICT(season_id, user_id) DO UPDATE SET effective_manual_blocks = excluded.effective_manual_blocks`).run(seasonId, uid, n, n);
    const reg = async (name, refCode) => {
      const c = client();
      const r = await c('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123', refCode });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual((await c('POST', '/api/me/save', { data: { coins: 10, relicFragments: 3 } })).status, 200);
      return { c, id: r.body.user.id, name };
    };
    const lody = await reg('lody'), other = await reg('vip_other');

    // ── OFF : 404 identique, rien d'attribuable ──
    const a = await lody.c('GET', '/api/me/vip'), b = await other.c('GET', '/api/me/vip');
    assert.deepStrictEqual([a.status, b.status], [404, 404]);
    assert.deepStrictEqual(a.body, b.body);
    assert.strictEqual((await client()('GET', '/api/me/vip')).status, 401);
    assert.strictEqual((await client()('GET', '/api/admin/vip')).status, 401, 'admin protégé');
    let r = await admin('GET', '/api/admin/vip');
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.preview.mode, 'off');
    assert.strictEqual(r.body.settings.referralVipEnabled, false);
    assert.strictEqual(r.body.payments, false);
    assert.ok(r.body.benefits.every(x => x.wired === false), 'aucun avantage branché');
    assert.ok(r.body.benefits.some(x => x.key === 'pickaxe_regen_speed' && x.status === 'excluded'));
    assert.deepStrictEqual([r.body.settings.referrerDays, r.body.settings.refereeDays, r.body.settings.maxRewarded, r.body.settings.activationBlocks], [7, 7, 5, 100]);
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7, note: 'test' })).body.code, 'not_in_preview');
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7, source: 'purchase', note: 'test' })).body.code, 'bad_source', 'achat refusé');

    const before = fingerprint(dbFile);

    // ── Privé (lody) : droits de TEST ──
    r = await admin('PUT', '/api/admin/previews/vip_pass', { mode: 'private', privateAccounts: ['lody'], note: 'test 130' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual((await other.c('GET', '/api/me/vip')).status, 404, 'autre compte : fermé');
    r = await lody.c('GET', '/api/me/vip');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual([r.body.status.active, r.body.status.remainingDays, r.body.status.autoRenew, r.body.payments], [false, 0, false, false]);
    assert.ok(r.body.benefits.every(x => x.active === false));
    assert.ok(!r.body.benefits.some(x => x.status === 'excluded'));
    assert.strictEqual((await admin('POST', '/api/admin/previews/vip_pass/sandbox/' + lody.id + '/inject', { item: 'granite', qty: 1 })).body.code, 'no_items');
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7 })).body.code, 'note_required');
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 40, note: 'trop' })).body.code, 'bad_days');
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: other.id, days: 7, note: 'x y z' })).body.code, 'not_in_preview');
    r = await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7, note: 'essai lody', requestId: 'req-aaaaaaaa' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual([r.body.created, r.body.sandbox, r.body.status.active, r.body.status.remainingDays], [true, true, true, 7]);
    r = await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7, note: 'essai lody', requestId: 'req-aaaaaaaa' });
    assert.deepStrictEqual([r.body.created, r.body.status.remainingDays], [false, 7], 'même requestId : idempotent');
    r = await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7, note: 'prolongation', requestId: 'req-bbbbbbbb' });
    assert.strictEqual(r.body.status.remainingDays, 14, 'cumul et prolongation');
    // Plafond de jours cumulés
    assert.strictEqual((await admin('PUT', '/api/admin/vip/settings', { maxBankedDays: 20 })).status, 200);
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: lody.id, days: 7, note: 'plafond', requestId: 'req-cccccccc' })).body.code, 'banked_full');
    r = await lody.c('GET', '/api/me/vip');
    assert.deepStrictEqual([r.body.status.active, r.body.status.remainingDays, r.body.status.sandbox], [true, 14, true]);
    // Révocation
    const gid = (await admin('GET', '/api/admin/vip')).body.recent.find(g => g.note === 'prolongation').id;
    assert.strictEqual((await admin('POST', `/api/admin/vip/grants/${gid}/revoke`, { reason: 'test' })).body.already, false);
    assert.strictEqual((await admin('POST', `/api/admin/vip/grants/${gid}/revoke`, { reason: 'test' })).body.already, true);
    assert.strictEqual((await lody.c('GET', '/api/me/vip')).body.status.remainingDays, 7);
    // Activer la récompense parrainage : refusé sans GO, sans note, puis sans avant-première publique
    assert.strictEqual((await admin('PUT', '/api/admin/vip/settings', { referralVipEnabled: true })).body.code, 'go_required');
    assert.strictEqual((await admin('PUT', '/api/admin/vip/settings', { referralVipEnabled: true, go: 'GO' })).body.code, 'note_required');
    assert.strictEqual((await admin('PUT', '/api/admin/vip/settings', { referralVipEnabled: true, go: 'GO', note: 'décision' })).body.code, 'feature_not_public');

    // Isolation : rien de réel n'a bougé
    assert.deepStrictEqual(fingerprint(dbFile), before, 'sauvegardes, comptes, classement et parrainages intacts');
    // Reset du bac à sable : les droits de TEST disparaissent, le journal reste
    r = await admin('POST', `/api/admin/previews/vip_pass/sandbox/${lody.id}/reset`, { confirm: 'vip_pass' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual((await lody.c('GET', '/api/me/vip')).body.status.grants, 0);
    assert.throws(() => db.prepare('DELETE FROM vip_audit').run(), /ajout seul/);

    // ── Parrainage → VIP (public + GO), seuil, unicité, plafond 5 à vie, aucune rétroactivité ──
    const link = (await lody.c('GET', '/api/me/referral')).body.link;
    const code = new URL(link).searchParams.get('ref');
    const old = await reg('vip_old', code);            // parrainage ANTÉRIEUR à l'activation
    setBlocks(old.id, 150);
    assert.strictEqual((await admin('PUT', '/api/admin/previews/vip_pass', { mode: 'public', go: 'GO', note: 'test public 130' })).status, 200);
    r = await admin('GET', '/api/admin/vip');
    assert.strictEqual(r.body.retro.eligible, 1, 'aperçu rétroactif chiffré');
    assert.strictEqual(r.body.retro.referrerDays, 7);
    const vipTotal = () => db.prepare('SELECT COUNT(*) AS n FROM vip_grants WHERE sandbox = 0').get().n;
    assert.strictEqual(vipTotal(), 0, 'aperçu : aucune écriture');
    r = await admin('PUT', '/api/admin/vip/settings', { referralVipEnabled: true, go: 'GO', note: 'test GO 130', maxBankedDays: 120 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.settings.referralSince);
    // L'ancien filleul se sauvegarde : rien (parrainage antérieur)
    await old.c('POST', '/api/me/save', { data: { coins: 11, relicFragments: 3 } });
    assert.strictEqual(vipTotal(), 0, 'aucune attribution rétroactive');
    // 6 nouveaux filleuls ; le 1er sous le seuil
    await sleep(1100);   // created_at des nouveaux parrainages > referral_since (résolution à la seconde)
    const kids = [];
    for (let i = 0; i < 6; i++) kids.push(await reg(`vip_kid${i}`, code));
    setBlocks(kids[0].id, 99);
    await kids[0].c('POST', '/api/me/save', { data: { coins: 11 } });
    assert.strictEqual(vipTotal(), 0, 'sous le seuil de 100 blocs : rien');
    for (const k of kids) { setBlocks(k.id, 100); await k.c('POST', '/api/me/save', { data: { coins: 12 } }); await k.c('POST', '/api/me/save', { data: { coins: 13 } }); }
    const rows = db.prepare('SELECT status, COUNT(*) AS n FROM vip_referral_rewards GROUP BY status ORDER BY status').all();
    assert.deepStrictEqual(rows, [{ status: 'capped', n: 1 }, { status: 'granted', n: 5 }], '5 récompensés à vie, une décision par parrainage');
    r = await lody.c('GET', '/api/me/vip');
    assert.deepStrictEqual([r.body.status.sandbox, r.body.status.remainingDays, r.body.referral.rewarded], [false, 35, 5], 'parrain : 5 × 7 = 35 jours');
    const k0 = await kids[0].c('GET', '/api/me/vip');
    assert.strictEqual(k0.body.status.remainingDays, 7, 'filleul validé : 7 jours');
    assert.strictEqual((await kids[5].c('GET', '/api/me/vip')).body.status.remainingDays, 0, 'au-delà du plafond : rien au filleul');
    assert.ok(!JSON.stringify(r.body).includes('vip_kid'), 'aucune identité de filleul exposée');
    // Fragments #99 inchangés : chaque filleul actif reste crédité selon #99 (1 fragment, plafond hebdo 5)
    assert.strictEqual(db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE status = 'credited'").get().n, 5);
    // Droit réel manuel : GO exigé
    assert.strictEqual((await admin('POST', '/api/admin/vip/grants', { userId: other.id, days: 3, note: 'réel' })).body.code, 'go_required');

    // ── Migration idempotente : redémarrage sur la même base ──
    db.close();
    await stop(srv);
    srv = await start(env);
    r = await admin('GET', '/api/admin/vip');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.settings.referralVipEnabled, true, 'réglages conservés');
    assert.strictEqual(r.body.totals.grants >= 10, true);
  } finally {
    try { db.close(); } catch (_) {}
    await stop(srv);
  }
});

test('textes du Pass VIP en avant-première : FR/EN/NL/ES', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/js/previews.js'), 'utf8');
  for (const k of ['f_vip_pass', 'vip_active', 'vip_inactive', 'vip_norenew', 'vip_nobenefit']) {
    assert.strictEqual(src.split(`${k}:`).length - 1, 4, `${k} dans les 4 langues`);
  }
});

test('simulateur #130 : espérance PvP par jour, plafond commun, coûts des reliques', () => {
  const S = require('../tools/balance/vip-pvp-130-sim');
  const m = { accept: 0.6, win: 0.5 };
  assert.strictEqual(+S.pvpPerDay(S.SCENARIOS.none, m).toFixed(3), 0);
  assert.strictEqual(+S.pvpPerDay(S.SCENARIOS.free1, m).toFixed(3), 0.9);
  assert.strictEqual(+S.pvpPerDay(S.SCENARIOS.vip3, m).toFixed(3), 1.8);
  assert.ok(S.pvpPerDay(S.SCENARIOS.vip3cap, m) < S.pvpPerDay(S.SCENARIOS.vip3, m));
  assert.strictEqual(+S.pvpPerDay(S.SCENARIOS.vip3, { accept: 1, win: 1 }).toFixed(3), 6, 'maximum #126 : 6 🔮/j');
  assert.strictEqual(+S.pvpPerDay(S.SCENARIOS.vip3cap, { accept: 1, win: 1 }).toFixed(3), 3);
  assert.deepStrictEqual([S.EYE_TOTAL, S.ALL_TOTAL], [129, 1617]);
  assert.strictEqual(+S.weeksTo(10, [5, 5, 5], 0).toFixed(2), 2);
  assert.strictEqual(+S.weeksTo(10, [5, 5, 5], 5).toFixed(2), 1);
});
