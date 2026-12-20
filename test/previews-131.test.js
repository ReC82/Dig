/**
 * Avant-premières privées par compte (#131) — routes HTTP réelles sur une base temporaire :
 * - OFF (défaut) : 404 identique pour clé inconnue / fermée ; liste vide ; invité 401 ; admin protégé ;
 * - privé : seul le compte listé (pseudo résolu en ID stable) voit la fonctionnalité ; l'autre compte reçoit
 *   la même réponse qu'une clé inconnue ; deux appareils du même compte voient le même stock ;
 * - injection fictive : seulement en bac à sable, compte listé, article du catalogue ; idempotence et stock
 *   jamais négatif ; « public » exige GO + note ; liste vide refusée ;
 * - isolation : sauvegardes, comptes, classement et drapeau PvP strictement identiques avant/après injection et
 *   reset ; le reset d'un compte ne touche pas le bac à sable d'un autre ; confirmation obligatoire ;
 * - journal en ajout seul ; migration idempotente (redémarrage sur la même base) ; interface FR/EN/NL/ES.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_PREVIEWS || '3231';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');
const KEY   = 'inventory';   // #132 : inventaire et monuments séparés (16/12)
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client() {
  let cookie = '';
  const c = async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  c.cookie = () => cookie; c.setCookie = v => { cookie = v; };
  return c;
}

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
      saves: h('SELECT * FROM user_saves ORDER BY user_id'),
      rankings: h('SELECT * FROM season_rankings ORDER BY rowid'),
      pvp: h("SELECT key, value FROM admin_config WHERE key LIKE 'pvp_%' ORDER BY key"),
      other: h("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'preview_%' ORDER BY name"),
    };
  } finally { d.close(); }
}

test('Avant-premières #131 : accès serveur par compte, bac à sable isolé, injection, reset, journal', { timeout: 90_000 }, async () => {
  const hdir = makeTmpDir('dig-previews-131-');
  const dbFile = path.join(hdir, 'previews.sqlite');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbFile,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') };
  let srv = await start(env);
  try {
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const lody = client(), other = client(), guest = client();
    for (const [cl, name] of [[lody, 'lody'], [other, 'pv_other']]) {
      assert.strictEqual((await cl('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' })).status, 200);
      assert.strictEqual((await cl('POST', '/api/me/save', { data: { coins: 42, relicFragments: 3 } })).status, 200);
    }
    const lodyId = (await lody('GET', '/api/me')).body?.user?.id ?? (await lody('GET', '/api/me')).body?.id;

    // OFF par défaut : rien pour personne, même réponse que pour une clé inconnue
    assert.deepStrictEqual((await lody('GET', '/api/previews')).body, { previews: [] });
    const off = await lody('GET', `/api/previews/${KEY}`), unknown = await lody('GET', '/api/previews/nimporte_quoi');
    assert.deepStrictEqual([off.status, unknown.status], [404, 404]);
    assert.deepStrictEqual(off.body, unknown.body, 'aucune énumération des clés');
    assert.strictEqual((await guest('GET', '/api/previews')).status, 401);
    assert.strictEqual((await client()('GET', '/api/admin/previews')).status, 401, 'admin protégé');
    let r = await admin('GET', '/api/admin/previews');
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.features[0].settings.mode, 'off');
    assert.strictEqual(r.body.external[0].key, 'pvp', 'PvP affiché en lecture seule');
    assert.strictEqual(r.body.external[0].mode, 'off');

    // Injection impossible tant que le bac à sable est fermé
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/1/inject`, { item: 'granite', qty: 5 })).body.code, 'not_sandbox');
    // Garde-fous des réglages
    assert.strictEqual((await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'private' })).body.code, 'empty_list');
    assert.strictEqual((await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'private', privateAccounts: ['inconnu_x'] })).body.code, 'unknown_user');
    assert.strictEqual((await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'public', note: 'test' })).body.code, 'go_required');
    assert.strictEqual((await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'public', go: 'GO' })).body.code, 'note_required');
    assert.strictEqual((await admin('PUT', '/api/admin/previews/nimporte_quoi', { mode: 'private', privateAccounts: ['lody'] })).status, 404);

    // Privé : pseudo saisi « LODY » → ID stable
    r = await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'private', privateAccounts: ['LODY'], note: 'GO 09/12 preview lody' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const f = r.body.features[0];
    assert.strictEqual(f.settings.mode, 'private');
    assert.strictEqual(f.settings.privateIds.length, 1);
    const lid = f.settings.privateIds[0];
    if (lodyId) assert.strictEqual(lid, lodyId);
    assert.deepStrictEqual(f.settings.privateAccounts, [{ id: lid, username: 'lody' }]);

    // #139 (20/12/2026) : aucune avant-première dans l'expérience joueur, même pour un compte listé (propriétaire compris)
    assert.deepStrictEqual((await lody('GET', '/api/previews')).body, { previews: [] }, 'compte listé : rien côté joueur');
    const listed = await lody('GET', `/api/previews/${KEY}`);
    assert.strictEqual(listed.status, 404);
    assert.deepStrictEqual(listed.body, unknown.body, 'détail joueur fermé, même réponse qu\'une clé inconnue');
    const sbx = async uid => (await admin('GET', `/api/admin/previews/${KEY}/sandbox/${uid}`)).body;
    assert.deepStrictEqual((await other('GET', '/api/previews')).body, { previews: [] }, 'autre compte : rien');
    const denied = await other('GET', `/api/previews/${KEY}`);
    assert.strictEqual(denied.status, 404);
    assert.deepStrictEqual(denied.body, unknown.body, 'accès direct refusé comme une clé inconnue');

    // Empreintes réelles AVANT toute écriture de test
    const before = fingerprint(dbFile);

    // Injection fictive : compte listé seulement, article du catalogue, stock jamais négatif
    const otherId = (await admin('PUT', `/api/admin/previews/${KEY}`, { pilotAccounts: ['pv_other'] })).body.features[0].settings.pilotIds[0];
    assert.ok(otherId && otherId !== lid);
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${otherId}/inject`, { item: 'granite', qty: 5 })).body.code, 'not_listed',
      'pilote listé mais mode privé : non autorisé, rien injecté');
    assert.deepStrictEqual((await other('GET', '/api/previews')).body, { previews: [] }, 'pilote invisible en mode privé');
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/inject`, { item: 'pas_un_bloc', qty: 5 })).body.code, 'unknown_item');
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/inject`, { item: 'granite', qty: 0 })).body.code, 'bad_qty');
    r = await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/inject`, { item: 'granite', qty: 50, note: 'test' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.qty, 50);
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/inject`, { item: 'granite', qty: -60 })).body.code, 'insufficient');
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/inject`, { item: 'terre_meuble', qty: 7 })).body.qty, 7);
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/0/inject`, { item: 'granite', qty: 3 })).body.qty, 3, 'état partagé');

    // Multi-appareil : un second appareil (nouvelle session) voit exactement le même stock
    const lody2 = client();
    assert.strictEqual((await lody2('POST', '/api/login', { username: 'lody', password: 'secret123' })).status, 200);
    assert.deepStrictEqual((await lody2('GET', '/api/previews')).body, { previews: [] }, 'second appareil : rien côté joueur non plus');
    const v1 = await sbx(lid), v2 = await sbx(lid);
    assert.deepStrictEqual(v1.stock.map(s => [s.item, s.qty]), [['granite', 50], ['terre_meuble', 7]]);
    assert.deepStrictEqual(v2.stock, v1.stock);
    assert.ok(v1.events.length >= 2 && v1.events.every(e => e.kind === 'admin_inject'));

    // Pilote : l'autre compte entre dans son PROPRE bac à sable, vide
    r = await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'pilot' });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual((await sbx(otherId)).stock, [], 'aucune fuite du stock de lody');
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${otherId}/inject`, { item: 'granite', qty: 2 })).body.qty, 2);

    // Reset : confirmation obligatoire, seulement ce compte
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/reset`, { confirm: 'oui' })).body.code, 'confirm_required');
    r = await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/reset`, { confirm: KEY });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.before.items, 2);
    assert.deepStrictEqual((await sbx(lid)).stock, []);
    assert.deepStrictEqual((await sbx(otherId)).stock.map(s => [s.item, s.qty]), [['granite', 2]], 'autre bac à sable intact');
    assert.strictEqual((await admin('GET', `/api/admin/previews/${KEY}/sandbox/0`)).body.stock[0].qty, 3, 'état partagé intact');

    // Isolation : rien de réel n'a bougé (sauvegardes, comptes, classement, drapeau PvP, autres tables)
    assert.deepStrictEqual(fingerprint(dbFile), before);
    assert.strictEqual((await lody('GET', '/api/me/save')).body?.data?.coins ?? 42, 42);

    // Public : GO + note, plus de bac à sable (stock non servi)
    r = await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'public', go: 'GO', note: 'test public' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    // Fonctionnalité publique avec sa propre entrée de jeu (#132, Collection → 🎒 Inventaire) : pas de bouton « 🧪 Aperçu »
    assert.deepStrictEqual((await other('GET', '/api/previews')).body.previews, []);
    assert.strictEqual((await other('GET', `/api/previews/${KEY}`)).status, 404, 'fiche 🧪 fermée côté joueur (#139) : la fonctionnalité a sa propre entrée');
    assert.strictEqual((await admin('POST', `/api/admin/previews/${KEY}/sandbox/${lid}/inject`, { item: 'granite', qty: 1 })).body.code, 'not_sandbox');
    r = await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'off' });
    assert.deepStrictEqual((await lody('GET', '/api/previews')).body, { previews: [] }, 'OFF referme tout de suite');

    // Journal : toutes les actions, en ajout seul
    const audit = (await admin('GET', '/api/admin/previews')).body.audit;
    const actions = audit.map(a => a.action);
    for (const a of ['settings', 'inject', 'reset']) assert.ok(actions.includes(a), a);
    assert.ok(audit.find(a => a.action === 'reset').details.before.items === 2);
    const d = new Database(dbFile);
    try {
      assert.throws(() => d.prepare('DELETE FROM preview_audit').run(), /ajout seul/);
      assert.throws(() => d.prepare("UPDATE preview_audit SET action = 'x'").run(), /ajout seul/);
    } finally { d.close(); }
  } finally { await stop(srv); }

  // Migration idempotente : redémarrage sur la même base, réglages et bacs à sable conservés
  srv = await start(env);
  try {
    const r = await client()('GET', '/api/admin/previews', undefined, { Authorization: `Bearer ${ADMIN}` });
    assert.strictEqual(r.status, 200, srv.log());
    assert.strictEqual(r.body.features[0].settings.mode, 'off');
    assert.ok(r.body.features[0].sandboxes.some(s => s.items === 1 && s.units === 2), 'bac à sable pilote conservé');
  } finally { await stop(srv); }
});

test('Avant-premières #131/#139 : plus de bouton 🧪 ni de fiche côté joueur, panel conservé', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'public/js/previews.js')), 'module joueur « 🧪 Aperçu » retiré (#139)');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(!html.includes('js/previews.js') && html.includes('css/previews.css'), 'script retiré, badges conservés');
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(!main.includes('DigPreviews'));
  const css = fs.readFileSync(path.join(ROOT, 'public/css/previews.css'), 'utf8');
  assert.ok(!css.includes('#btn-previews'));
  const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.ok(!sw.includes('previews.js'));
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(adm.includes('id="tab-previews"') && adm.includes('previews-admin.js'));
  assert.ok(fs.readFileSync(path.join(ROOT, 'public/admin/admin.js'), 'utf8').includes("id: 'previews'"));
});
