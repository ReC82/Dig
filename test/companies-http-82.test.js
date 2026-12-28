/**
 * Compagnies — pilote duos (#82) — routes HTTP et interface :
 * - OFF : routes joueur 404, invité 401, admin protégé ;
 * - ON : création (règles obligatoires), lien d'invitation, aperçu, adhésion, classement, crédit des blocs validés
 *   par la vraie sauvegarde (/api/me/save), départ, vue admin, modération ;
 * - interface : script et style chargés avant main.js, textes FR/EN/NL/ES complets, rubrique du panel,
 *   aucun montant affiché aux joueurs.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
const { spawn } = require('child_process');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_COMPANIES || '3282';
const BASE  = `http://127.0.0.1:${PORT}`;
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
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('HTTP : OFF fermé ; ON : créer, inviter par lien, rejoindre, crédit par la sauvegarde, partir, admin', { timeout: 90_000 }, async () => {
  const hdir = makeTmpDir('dig-companies-82-http-');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: path.join(hdir, 'http.sqlite'),
      ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); }
    }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const a = client(), b = client(), guest = client();
    for (const [cl, name] of [[a, 'duo_alice'], [b, 'duo_bob']]) {
      assert.strictEqual((await cl('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' })).status, 200);
    }
    // OFF (défaut en test) : tout fermé
    for (const [m, u] of [['GET', '/api/companies/state'], ['POST', '/api/companies'], ['POST', '/api/companies/join'], ['POST', '/api/companies/leave'], ['POST', '/api/companies/invite-link'], ['GET', '/api/companies/invitees?q=duo']]) {
      const r = await a(m, u, m === 'GET' ? undefined : {});
      assert.strictEqual(r.status, 404, `${m} ${u} : ${JSON.stringify(r.body)}`);
    }
    assert.strictEqual((await guest('GET', '/api/companies/state')).status, 401);
    assert.strictEqual((await client()('GET', '/api/admin/companies')).status, 401, 'admin protégé');
    let r = await admin('PUT', '/api/admin/companies/settings', { mode: 'on', note: 'test #82' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.settings.mode, 'on');

    // Création : règles obligatoires
    assert.strictEqual((await a('POST', '/api/companies', { name: 'Les Foreurs' })).body.code, 'rules_required');
    r = await a('POST', '/api/companies', { name: 'Les Foreurs', acceptRules: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.company.name, 'Les Foreurs');
    assert.ok(r.body.rules && r.body.rules.teamSize === 2);
    // Suggestions de pseudos (28/12) : fondateur seulement, pseudo seul
    r = await a('GET', '/api/companies/invitees?q=duo_');
    assert.deepStrictEqual(r.body, { players: [{ username: 'duo_bob', status: null }] });
    assert.deepStrictEqual((await a('GET', '/api/companies/invitees?q[]=duo_')).body, { players: [] });
    assert.strictEqual((await b('GET', '/api/companies/invitees?q=duo_')).body.code, 'no_company');
    assert.strictEqual((await guest('GET', '/api/companies/invitees?q=duo_')).status, 401);
    r = await a('POST', '/api/companies/invite', { username: 'duo_inconnu' });
    assert.strictEqual(r.status, 404); assert.strictEqual(r.body.code, 'unknown_user');
    r = await a('POST', '/api/companies/invite-link', {});
    assert.strictEqual(r.status, 200);
    const token = r.body.token;
    assert.ok(/^[A-Za-z0-9_-]{8,40}$/.test(token));
    r = await b('GET', `/api/companies/invites/preview?token=${token}`);
    assert.strictEqual(r.body.state, 'valid');
    assert.strictEqual(r.body.company.name, 'Les Foreurs');
    r = await b('POST', '/api/companies/join', { token, acceptRules: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.company.members.length, 2);

    // Crédit par la vraie sauvegarde (blocs manuels validés de la saison active)
    const season = (await a('GET', '/api/seasons/current')).body;
    const seasonId = season?.season?.id ?? season?.id;
    assert.ok(seasonId, JSON.stringify(season).slice(0, 300));
    r = await a('POST', '/api/me/save', { data: { lastSaveTime: Date.now(), coins: 1, seasonStats: { seasonId, maxDepth: 5, manualBlocks: 3, autoBlocks: 0, manualClicks: 30 } } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    // Le serveur a validé 0 bloc (profondeur non prouvée) : rien de crédité
    assert.strictEqual((await a('GET', '/api/companies/state')).body.company.score, 0, 'blocs non validés : aucun crédit');
    // Blocs validés par le serveur (comme après plusieurs sauvegardes prouvées), puis sauvegarde suivante → crédit
    const Database = require('better-sqlite3');
    const raw = new Database(path.join(hdir, 'http.sqlite'));
    raw.prepare("UPDATE season_rankings SET manual_blocks = 12, effective_manual_blocks = 12 WHERE season_id = ? AND user_id = (SELECT id FROM users WHERE username = 'duo_alice')").run(seasonId);
    raw.close();
    r = await a('POST', '/api/me/save', { data: { lastSaveTime: Date.now(), coins: 1, seasonStats: { seasonId, maxDepth: 5, manualBlocks: 0, autoBlocks: 0, manualClicks: 0 } } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const st = (await a('GET', '/api/companies/state')).body;
    const me = st.company.members.find(m => m.me);
    assert.strictEqual(me.blocks, 12, `blocs crédités : ${JSON.stringify(st.company)}`);
    assert.strictEqual(st.company.score, me.blocks);
    assert.strictEqual(st.ranking[0].name, 'Les Foreurs');

    // Départ, vue admin, modération
    r = await b('POST', '/api/companies/leave', { confirm: true });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.state.company, null);
    assert.ok(r.body.state.cooldownUntil, 'délai affiché');
    r = await admin('GET', '/api/admin/companies');
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.companies.length === 1 && r.body.live.length === 1 && r.body.log.length >= 4);
    const cid = r.body.companies[0].id;
    r = await admin('POST', `/api/admin/companies/${cid}/rename`, { name: 'Foreurs Unis' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual((await a('GET', '/api/companies/state')).body.company.name, 'Foreurs Unis');
  } finally {
    server.kill('SIGTERM');
    await sleep(200);
  }
});

test('interface : chargée avant main.js, textes complets en 4 langues, aucun montant, rubrique du panel', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('js/companies.js') && html.includes('css/companies.css'));
  assert.ok(html.indexOf('js/companies.js') < html.indexOf('js/main.js'), 'chargé avant main.js');
  const mod = require('../public/js/companies.js');
  const T = mod._txt;
  const keys = Object.keys(T.fr).sort();
  for (const l of ['en', 'nl', 'es']) {
    assert.deepStrictEqual(Object.keys(T[l]).sort(), keys, `clés ${l}`);
    assert.strictEqual(T[l].rules.length, T.fr.rules.length, `règles ${l}`);
    assert.deepStrictEqual(Object.keys(T[l].log).sort(), Object.keys(T.fr.log).sort(), `journal ${l}`);
  }
  // Recette du 19/12 : résumé ≤ 2 phrases, lien « Règles détaillées », consentement compact, onglets, plus de case à cocher
  for (const l of ['fr', 'en', 'nl', 'es']) {
    assert.ok(T[l].intro.split(/[.!?](\s|$)/).filter(x => x && x.trim()).length <= 2, `résumé ≤ 2 phrases (${l})`);
    for (const k of ['rules_link', 'consent', 'tab_duo', 'tab_ranking']) assert.ok(T[l][k], `${k} ${l}`);
    assert.ok(!('accept_rules' in T[l]));
  }
  assert.strictEqual(T.fr.intro, "Fais équipe avec un autre mineur. Vos blocs cassés à la main s'additionnent dans un classement commun.");
  const src = fs.readFileSync(path.join(ROOT, 'public/js/companies.js'), 'utf8');
  assert.ok(!/type = 'checkbox'/.test(src), 'plus de case à cocher');
  assert.ok(/rulesOpen: false/.test(src), 'règles détaillées repliées par défaut');
  assert.ok((src.match(/acceptRules: true/g) || []).length >= 3, 'acceptation toujours transmise (création + 2 voies de rejoindre)');
  // Retour du 28/12 : aucun message d'une action de la fenêtre dans un toast (caché derrière elle), erreurs traduites
  assert.strictEqual((src.match(/deps\.toast\(/g) || []).length, 2, 'toast : fenêtre fermée et invité seulement');
  for (const k of ['unknown_user', 'self', 'already_invited', 'too_many_invites', 'full', 'network', 'rate', 'server']) for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(T[l][`e_${k}`], `e_${k} ${l}`);
  const all = JSON.stringify(T);
  assert.ok(!/€|euro|\bEUR\b/i.test(all), 'aucun montant affiché aux joueurs');
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  assert.ok(adm.includes('id="tab-companies"') && adm.includes('companies-admin.js'));
  const nav = fs.readFileSync(path.join(ROOT, 'public/admin/admin.js'), 'utf8');
  assert.ok(nav.includes("id: 'companies'"));
});
