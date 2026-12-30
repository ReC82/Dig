/**
 * Parrainage bêta (ticket #99) : lien personnel, inscriptions rattachées, +1 fragment par filleul actif.
 *  - lien stable, opaque (ni ID, ni pseudo, ni e-mail), état public sans information sur le parrain ;
 *  - rattachement UNIQUEMENT à la création d'un nouveau compte (ni connexion, ni compte existant,
 *    ni inscription échouée), une seule fois, autoparrainage refusé ;
 *  - crédit après le seuil de blocs manuels validés, une seule fois, plafond sur 7 jours, interrupteurs
 *    séparés (programme / récompenses), versement atomique et idempotent dans la sauvegarde ;
 *  - mode d'inscription « invite » (#57) jamais contourné sans quota admin ;
 *  - admin : réglages journalisés, annulation, blocage, compteurs sans e-mail ;
 *  - navigateur : capture du lien (F5, partie invitée), code envoyé à l'inscription, textes FR/EN/NL/ES.
 * Serveur de test sur un port dédié, base temporaire (hors server/data/), jamais la production.
 * Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const Database = require('better-sqlite3');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const vm       = require('vm');
const { spawn } = require('child_process');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_REFERRAL || '3199';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');
const read  = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let dir, dbPath, server, db, seasonId;

async function startServer() {
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: dbPath, ADMIN_SECRET: ADMIN,
      SESSION_SECRET: crypto.randomBytes(16).toString('hex'), PUBLIC_BASE_URL: 'https://dig.example.test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 150; i++) {
    try { await fetch(`${BASE}/api/version`); return; } catch (_) {}
    if (server.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`Serveur de test non démarré :\n${log}`);
}

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

let seq = 0;
async function register(refCode, { call = client(), name = `ref99_${++seq}`, extra = {} } = {}) {
  const r = await call('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123', refCode, ...extra });
  return { call, r, id: r.body?.user?.id, name };
}
const admin = (method, url, body) => client()(method, url, body, { Authorization: `Bearer ${ADMIN}` });
const codeOf = link => new URL(link).searchParams.get('ref');
const referralRow = refereeId => db.prepare('SELECT * FROM referrals WHERE referee_id = ?').get(refereeId);
const fragmentsOf = id => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(id).data).relicFragments;

/** Blocs manuels validés par le serveur (simulés directement dans la base de test). */
function setValidatedBlocks(userId, n) {
  db.prepare(`INSERT INTO season_rankings (season_id, user_id, effective_manual_blocks, manual_blocks) VALUES (?, ?, ?, ?)
    ON CONFLICT(season_id, user_id) DO UPDATE SET effective_manual_blocks = excluded.effective_manual_blocks`).run(seasonId, userId, n, n);
}
/** Sauvegarde ordinaire (sans seasonStats : le classement n'est pas recalculé). */
const save = (call, data = {}) => call('POST', '/api/me/save', { data: { coins: 10, relicFragments: 3, ...data } });

/** Parrain avec une partie enregistrée et son code. */
async function referrer() {
  const p = await register();
  assert.strictEqual(p.r.status, 200);
  assert.strictEqual((await save(p.call)).status, 200);
  const v = await p.call('GET', '/api/me/referral');
  assert.strictEqual(v.status, 200, JSON.stringify(v.body));
  return { ...p, code: codeOf(v.body.link), view: v.body };
}

/** Filleul inscrit par le lien puis actif (seuil atteint + une sauvegarde). */
async function activeReferee(code) {
  const f = await register(code);
  assert.strictEqual(f.r.status, 200, JSON.stringify(f.r.body));
  setValidatedBlocks(f.id, 10);
  assert.strictEqual((await save(f.call)).status, 200);
  return f;
}

test.before(async () => {
  dir = makeTmpDir('dig-referral-99-');
  dbPath = path.join(dir, 'referral-99.sqlite');
  await startServer();
  db = new Database(dbPath);
  const r = await client()('GET', '/api/seasons/current');
  seasonId = r.body.season.id;
  assert.ok(seasonId);
});

test.after(() => {
  if (db) db.close();
  if (server) server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

// ── Lien ──────────────────────────────────────────────────────────────────────

test('lien personnel : stable, opaque, sur le domaine public ; état public sans information sur le parrain', async () => {
  assert.strictEqual((await client()('GET', '/api/me/referral')).status, 401);
  const a = await referrer();
  assert.match(a.view.link, /^https:\/\/dig\.example\.test\/\?ref=[a-z2-9]{10}$/);
  assert.doesNotMatch(a.code, new RegExp(`${a.id}|${a.name}`));
  assert.strictEqual(codeOf((await a.call('GET', '/api/me/referral')).body.link), a.code, 'même lien à chaque visite');
  assert.deepStrictEqual({ registered: a.view.registered, fragments: a.view.fragments, pendingFragments: a.view.pendingFragments }, { registered: 0, fragments: 0, pendingFragments: 0 });
  assert.deepStrictEqual(a.view.rules, { rewardsEnabled: true, rewardFragments: 1, activationBlocks: 10, weeklyCap: 5 });
  const pub = await client()('GET', `/api/referral/${a.code}`);
  assert.deepStrictEqual(pub.body, { valid: true, enabled: true });
  assert.strictEqual((await client()('GET', '/api/referral/zzzzzzzzzz')).body.valid, false);
  assert.strictEqual((await client()('GET', '/api/referral/..%2Fadmin')).body.valid, false);
});

// ── Rattachement ──────────────────────────────────────────────────────────────

test('0 / 1 / 5 filleuls : même lien plusieurs fois, compteur à la création réelle du compte seulement', async () => {
  const a = await referrer();
  // Une simple visite du lien ne compte pas
  await client()('GET', `/api/referral/${a.code}`);
  assert.strictEqual((await a.call('GET', '/api/me/referral')).body.registered, 0);
  const first = await register(a.code);
  assert.strictEqual(first.r.status, 200);
  assert.deepStrictEqual(first.r.body.referral, { attached: true });
  assert.strictEqual((await a.call('GET', '/api/me/referral')).body.registered, 1);
  for (let i = 0; i < 4; i++) assert.strictEqual((await register(a.code)).r.status, 200);
  const v = (await a.call('GET', '/api/me/referral')).body;
  assert.strictEqual(v.registered, 5);
  assert.strictEqual(v.waiting, 5);
  assert.strictEqual(v.fragments, 0, 'aucun fragment sans activité');
  // Le filleul sait qu'il est rattaché, pas à qui
  const me = (await first.call('GET', '/api/me/referral')).body;
  assert.deepStrictEqual(me.referee, { referred: true, active: false });
  assert.doesNotMatch(JSON.stringify(me), new RegExp(a.name));
});

test('jamais sur connexion, compte existant, inscription échouée (e-mail pris) ni code invalide', async () => {
  const a = await referrer();
  const old = await register();
  // Connexion d'un compte existant avec un code : ignoré
  const call = client();
  assert.strictEqual((await call('POST', '/api/login', { username: old.name, password: 'secret123', refCode: a.code })).status, 200);
  assert.strictEqual(referralRow(old.id), undefined);
  // E-mail déjà utilisé : inscription refusée, rien n'est rattaché
  const dup = await client()('POST', '/api/register', { username: 'ref99_dup', email: `${old.name}@example.invalid`, password: 'secret123', refCode: a.code });
  assert.strictEqual(dup.status, 409);
  // Mot de passe trop court : refus, rien n'est compté ; nouvel essai valide : compté une fois
  const bad = await client()('POST', '/api/register', { username: 'ref99_retry', email: 'ref99_retry@example.invalid', password: '123', refCode: a.code });
  assert.strictEqual(bad.status, 400);
  const ok = await register(a.code, { name: 'ref99_retry' });
  assert.strictEqual(ok.r.status, 200);
  assert.strictEqual((await a.call('GET', '/api/me/referral')).body.registered, 1);
  // Rejeu de la même inscription : pseudo pris, aucune 2e attribution
  assert.strictEqual((await register(a.code, { name: 'ref99_retry' })).r.status, 409);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?').get(a.id).n, 1);
  // Code invalide : inscription normale, sans rattachement
  const inv = await register('abcdefghjk');
  assert.strictEqual(inv.r.status, 200);
  assert.strictEqual(inv.r.body.referral, undefined);
  assert.strictEqual(referralRow(inv.id), undefined);
});

test('autoparrainage refusé : la session du parrain qui crée un compte avec son propre lien', async () => {
  const a = await referrer();
  const r = await register(a.code, { call: a.call });
  assert.strictEqual(r.r.status, 200);
  assert.strictEqual(r.r.body.referral, undefined);
  assert.strictEqual(referralRow(r.id), undefined);
  const audit = db.prepare("SELECT COUNT(*) AS n FROM referral_audit WHERE action = 'self_referral_refused'").get().n;
  assert.ok(audit >= 1);
  // Contrainte SQL : un compte ne peut pas être son propre parrain, ni avoir deux parrains
  assert.throws(() => db.prepare('INSERT INTO referrals (referee_id, referrer_id, code) VALUES (?, ?, ?)').run(a.id, a.id, a.code), /CHECK/);
  const b = await register(a.code);
  assert.throws(() => db.prepare('INSERT INTO referrals (referee_id, referrer_id, code) VALUES (?, ?, ?)').run(b.id, r.id, 'x'), /UNIQUE/);
});

test('deux liens visités : le dernier envoyé à l\'inscription compte, jamais réécrit ensuite', async () => {
  const a = await referrer();
  const b = await referrer();
  const f = await register(b.code);
  assert.strictEqual(referralRow(f.id).referrer_id, b.id);
  // Une nouvelle inscription ne peut pas réutiliser ce compte ; la ligne reste celle de b
  await f.call('POST', '/api/login', { username: f.name, password: 'secret123', refCode: a.code });
  assert.strictEqual(referralRow(f.id).referrer_id, b.id);
});

test('inscriptions simultanées avec le même lien : toutes comptées, une ligne par compte', async () => {
  const a = await referrer();
  const rs = await Promise.all(Array.from({ length: 6 }, () => register(a.code)));
  assert.ok(rs.every(x => x.r.status === 200));
  assert.strictEqual((await a.call('GET', '/api/me/referral')).body.registered, 6);
});

// ── Activation, crédit, versement ─────────────────────────────────────────────

test('crédit : seuil de blocs manuels validés, +1 fragment une seule fois, versement atomique et idempotent', async () => {
  const a = await referrer();
  const f = await register(a.code);
  setValidatedBlocks(f.id, 9);
  await save(f.call);
  assert.strictEqual(referralRow(f.id).status, 'registered', '9 blocs : pas encore actif');
  setValidatedBlocks(f.id, 10);
  await save(f.call);
  const row = referralRow(f.id);
  assert.strictEqual(row.status, 'credited');
  assert.strictEqual(row.fragments, 1);
  await save(f.call); await save(f.call);
  assert.strictEqual(referralRow(f.id).fragments, 1, 'sauvegardes suivantes : aucun crédit de plus');

  let v = (await a.call('GET', '/api/me/referral')).body;
  assert.deepStrictEqual({ rewarded: v.rewarded, fragments: v.fragments, pendingFragments: v.pendingFragments, waiting: v.waiting },
    { rewarded: 1, fragments: 1, pendingFragments: 1, waiting: 0 });
  assert.strictEqual(fragmentsOf(a.id), 3, 'pas encore versé');
  // Deux versements simultanés : un seul fragment au total
  const [c1, c2] = await Promise.all([a.call('POST', '/api/me/referral/collect', {}), a.call('POST', '/api/me/referral/collect', {})]);
  assert.strictEqual(c1.status, 200); assert.strictEqual(c2.status, 200);
  assert.strictEqual(c1.body.delivered + c2.body.delivered, 1);
  const got = c1.body.delivered ? c1.body : c2.body;
  assert.strictEqual(got.newRelicFragments, 4);
  assert.ok(Number.isInteger(got.revision));
  assert.strictEqual(fragmentsOf(a.id), 4);
  // Rejeu : rien de plus ; aucune route ne permet d'ajouter des fragments librement
  assert.strictEqual((await a.call('POST', '/api/me/referral/collect', { fragments: 50 })).body.delivered, 0);
  assert.strictEqual(fragmentsOf(a.id), 4);
  v = (await a.call('GET', '/api/me/referral')).body;
  assert.strictEqual(v.pendingFragments, 0);
  // Le filleul ne reçoit rien et voit seulement qu'il est actif
  assert.deepStrictEqual((await f.call('GET', '/api/me/referral')).body.referee, { referred: true, active: true });
  assert.strictEqual((await f.call('POST', '/api/me/referral/collect', {})).body.delivered, 0);
});

test('plafond : au plus N filleuls récompensés par parrain sur 7 jours ; au-delà comptés sans fragment', async () => {
  assert.strictEqual((await admin('PUT', '/api/admin/referral/settings', { weeklyCap: 2 })).status, 200);
  try {
    const a = await referrer();
    for (let i = 0; i < 3; i++) await activeReferee(a.code);
    const v = (await a.call('GET', '/api/me/referral')).body;
    assert.deepStrictEqual({ registered: v.registered, rewarded: v.rewarded, capped: v.capped, fragments: v.fragments },
      { registered: 3, rewarded: 2, capped: 1, fragments: 2 });
  } finally {
    await admin('PUT', '/api/admin/referral/settings', { weeklyCap: 5 });
  }
});

test('arrêt d\'urgence des récompenses : parrainages enregistrés, aucun fragment', async () => {
  assert.strictEqual((await admin('PUT', '/api/admin/referral/settings', { rewardsEnabled: false })).status, 200);
  try {
    const a = await referrer();
    assert.strictEqual(a.view.rules.rewardsEnabled, false);
    const f = await activeReferee(a.code);
    assert.strictEqual(referralRow(f.id).status, 'rewards_off');
    const v = (await a.call('GET', '/api/me/referral')).body;
    assert.deepStrictEqual({ registered: v.registered, fragments: v.fragments, pendingFragments: v.pendingFragments }, { registered: 1, fragments: 0, pendingFragments: 0 });
  } finally {
    await admin('PUT', '/api/admin/referral/settings', { rewardsEnabled: true });
  }
});

test('programme coupé : lien refusé, inscription sans rattachement ; réactivé : le même lien remarche', async () => {
  const a = await referrer();
  assert.strictEqual((await admin('PUT', '/api/admin/referral/settings', { enabled: false })).status, 200);
  try {
    assert.deepStrictEqual((await client()('GET', `/api/referral/${a.code}`)).body, { valid: false, enabled: false });
    const v = (await a.call('GET', '/api/me/referral')).body;
    assert.strictEqual(v.enabled, false);
    assert.strictEqual(v.link, null);
    const f = await register(a.code);
    assert.strictEqual(f.r.status, 200);
    assert.strictEqual(referralRow(f.id), undefined);
  } finally {
    await admin('PUT', '/api/admin/referral/settings', { enabled: true });
  }
  assert.strictEqual((await client()('GET', `/api/referral/${a.code}`)).body.valid, true);
});

test('admin : blocage d\'un parrain (lien mort, filleuls en attente non récompensés), déblocage avec nouveau lien', async () => {
  const a = await referrer();
  const waiting = await register(a.code);
  assert.strictEqual((await admin('POST', `/api/admin/referral/referrers/${a.id}/block`, { reason: 'test' })).status, 200);
  assert.strictEqual((await client()('GET', `/api/referral/${a.code}`)).body.valid, false);
  assert.strictEqual((await a.call('GET', '/api/me/referral')).body.link, null);
  const late = await register(a.code);
  assert.strictEqual(referralRow(late.id), undefined, 'lien révoqué : plus aucun rattachement');
  setValidatedBlocks(waiting.id, 10);
  await save(waiting.call);
  assert.strictEqual(referralRow(waiting.id).status, 'blocked');
  assert.strictEqual(referralRow(waiting.id).fragments, 0);
  assert.strictEqual((await admin('POST', `/api/admin/referral/referrers/${a.id}/unblock`)).status, 200);
  const next = codeOf((await a.call('GET', '/api/me/referral')).body.link);
  assert.notStrictEqual(next, a.code);
  assert.strictEqual((await client()('GET', `/api/referral/${a.code}`)).body.valid, false, 'l\'ancien lien reste mort');
});

test('admin : annulation d\'un parrainage crédité non versé (plus de versement) ; compteurs sans e-mail ; journal', async () => {
  const a = await referrer();
  const f = await activeReferee(a.code);
  assert.strictEqual(referralRow(f.id).status, 'credited');
  const rv = await admin('POST', `/api/admin/referral/${referralRow(f.id).id}/revoke`);
  assert.strictEqual(rv.status, 200, JSON.stringify(rv.body));
  assert.strictEqual((await a.call('POST', '/api/me/referral/collect', {})).body.delivered, 0);
  assert.strictEqual(fragmentsOf(a.id), 3);
  const v = (await a.call('GET', '/api/me/referral')).body;
  assert.strictEqual(v.registered, 0);
  const sum = await admin('GET', '/api/admin/referral');
  assert.strictEqual(sum.status, 200);
  assert.doesNotMatch(JSON.stringify(sum.body), /@example\.invalid|password|email/i);
  assert.ok(sum.body.totals.registered >= 1);
  assert.ok(sum.body.audit.some(x => x.action === 'revoke_referral'));
  assert.strictEqual((await client()('GET', '/api/admin/referral')).status, 401);
  // Réglages bornés et journalisés
  assert.strictEqual((await admin('PUT', '/api/admin/referral/settings', { rewardFragments: 1000 })).status, 400);
  assert.strictEqual((await admin('PUT', '/api/admin/referral/settings', { enabled: 'yes' })).status, 400);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM referral_audit WHERE action = 'settings'").get().n >= 1);
});

test('partie invitée (#95) : inscription par le lien, transfert sans perte, puis crédit après de NOUVEAUX blocs validés', async () => {
  const a = await referrer();
  const f = await register(a.code);
  const guest = { saveVersion: 16, lastSaveTime: Date.now(), coins: 345, gems: 3, depth: 12, pickaxeLevel: 2, damage: 2, relicFragments: 2,
    upgrades: { luck: 1, bag: 0, autodig: 0, fragment_shop: 0, block_reroll: 0 }, collection: [], quests: {},
    stats: { blocksDestroyed: 15, totalCoinsEarned: 400, gemsFound: 3, chestsFound: 0, totalUpgradesBought: 2, minedByType: {} },
    shopChestsBought: { simple: 0, rare: 0, antique: 0 },
    seasonStats: { seasonId, maxDepth: 12, manualBlocks: 15, autoBlocks: 0, manualClicks: 120, suspiciousScore: 0, suspiciousBlocks: 0,
      throttledHits: 0, regularityScore: 0, isActive: true } };
  const tr = await f.call('POST', '/api/me/guest-transfer', { data: guest, transferId: crypto.randomUUID() });
  assert.strictEqual(tr.status, 200, JSON.stringify(tr.body));
  assert.strictEqual(fragmentsOf(f.id), 2, 'progression invitée conservée');
  assert.strictEqual(referralRow(f.id).status, 'registered', 'blocs de la partie invitée : jamais comptés pour l\'activation');
  setValidatedBlocks(f.id, 10);
  await save(f.call, { relicFragments: 2 });
  assert.strictEqual(referralRow(f.id).status, 'credited');
});

// ── Mode d'inscription « invite » (#57) ───────────────────────────────────────

test('mode invitation : le lien ne remplace pas un code sans quota admin ; avec quota, borné par parrain', async () => {
  const a = await referrer();
  assert.strictEqual((await admin('PUT', '/api/admin/beta/settings', { registrationMode: 'invite' })).status, 200);
  try {
    const denied = await register(a.code);
    assert.strictEqual(denied.r.status, 403);
    assert.strictEqual(denied.r.body.code, 'invite_required');
    assert.strictEqual((await admin('PUT', '/api/admin/referral/settings', { inviteQuota: 1 })).status, 200);
    const okr = await register(a.code);
    assert.strictEqual(okr.r.status, 200, JSON.stringify(okr.r.body));
    assert.strictEqual(referralRow(okr.id).via_invite_quota, 1);
    const over = await register(a.code);
    assert.strictEqual(over.r.status, 403, 'quota épuisé : code d\'invitation de nouveau exigé');
    assert.strictEqual((await register('abcdefghjk')).r.status, 403, 'lien invalide : aucune ouverture');
    // Avec un vrai code d'invitation, le parrainage est rattaché sans consommer le quota
    const inv = await admin('POST', '/api/admin/beta/invites', { maxUses: 1 });
    const withCode = await register(a.code, { extra: { inviteCode: inv.body.invites[0].code } });
    assert.strictEqual(withCode.r.status, 200, JSON.stringify(withCode.r.body));
    assert.strictEqual(referralRow(withCode.id).via_invite_quota, 0);
    assert.strictEqual((await admin('PUT', '/api/admin/beta/settings', { registrationMode: 'closed' })).status, 200);
    assert.strictEqual((await register(a.code)).r.status, 403, 'inscriptions fermées : jamais ouvertes par un lien');
  } finally {
    await admin('PUT', '/api/admin/beta/settings', { registrationMode: 'open' });
    await admin('PUT', '/api/admin/referral/settings', { inviteQuota: 0 });
  }
});

// ── Navigateur ────────────────────────────────────────────────────────────────

function loadClient(search, store = {}) {
  const ls = {
    getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
  };
  const replaced = [];
  const ctx = {
    location: { search, pathname: '/', hash: '' }, localStorage: ls, URLSearchParams, Date, JSON,
    history: { replaceState: (_a, _b, url) => replaced.push(url) }, t: k => k, fetch: async () => ({ ok: false }),
  };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/referral.js')}\nthis.DigReferral = DigReferral;`, ctx);
  return { R: ctx.DigReferral, store, replaced };
}

test('navigateur : lien capturé et retiré de l\'adresse, gardé après F5, dernier lien gagnant, oublié après inscription', () => {
  const first = loadClient('?ref=abcdefghjk&lang=fr');
  assert.strictEqual(first.R.pending(), 'abcdefghjk');
  assert.deepStrictEqual(first.replaced, ['/?lang=fr']);
  // F5 / autre page / PWA du même navigateur : relu depuis l'appareil
  const reload = loadClient('', first.store);
  assert.strictEqual(reload.R.pending(), 'abcdefghjk');
  // Deuxième lien explicite : remplace le premier
  const second = loadClient('?ref=zzzzzzzzzz', first.store);
  assert.strictEqual(second.R.pending(), 'zzzzzzzzzz');
  second.R.clear();
  assert.strictEqual(loadClient('', first.store).R.pending(), null);
  // Valeur forgée : ignorée
  assert.strictEqual(loadClient('?ref=<script>').R.pending(), null);
  // Expiré (30 jours)
  const old = { dig_ref: JSON.stringify({ code: 'abcdefghjk', at: Date.now() - 31 * 86400000 }) };
  assert.strictEqual(loadClient('', old).R.pending(), null);
});

test('main.js : code envoyé avec l\'inscription seulement, oublié après création ; carte Profil ; versement atomique', () => {
  const main = read('public/js/main.js');
  assert.match(main, /refCode = DigReferral\.pending\(\)/);
  assert.match(main, /'\/api\/register', \{ username, email, password, inviteCode, refCode \}/);
  assert.doesNotMatch(main, /'\/api\/login', \{[^}]*refCode/);
  assert.match(main, /DigReferral\.clear\(\)/);
  assert.match(main, /'\/api\/me\/referral\/collect'/);
  assert.match(main, /DigReferral\.share\(/);    // #278 : partage et copie dans referral.js
  assert.match(main, /DigReferral\.copy\(/);
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/referral.js') > 0 && html.indexOf('js/referral.js') < html.indexOf('js/main.js'));
});

test('textes FR/EN/NL/ES du parrainage complets', () => {
  const src = read('public/js/i18n.js');
  const blocks = src.split('      referral: {').slice(1).map(b => b.slice(0, b.indexOf('\n      },')));
  assert.strictEqual(blocks.length, 4);
  const keys = b => [...b.matchAll(/^\s+([a-z_]+):/gm)].map(m => m[1]).sort();
  for (const b of blocks.slice(1)) assert.deepStrictEqual(keys(b), keys(blocks[0]));
  for (const k of ['title', 'copy', 'copied', 'reward_rule', 'beta_note', 'welcome', 'attached', 'credited', 'count_registered']) {
    assert.ok(keys(blocks[0]).includes(k), k);
  }
});
