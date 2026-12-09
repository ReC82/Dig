/**
 * #110 — plus de quota interne de 40 images / 24 h pour les images lancées À LA MAIN par l'admin
 * (décision du propriétaire du 06/12). Transport factice : AUCUN appel payant.
 * - 39, 40, 41, 60 images déjà comptées : le clic suivant passe immédiatement (blocs, objets, Refaire) ;
 * - une seule génération à la fois (double clic), lots toujours refusés sans plafond et limités à 40/24 h ;
 * - plafond de dépense toujours désactivé par défaut, jamais réactivé ; coûts journalisés et affichés ;
 * - limite imposée par OpenAI (429) : message clair « pas par Dig », délai affiché ;
 * - quota des appels texte (blockAi) inchangé ;
 * - routes : 401 sans clé admin, 41e image acceptée, aussi après un redémarrage.
 * Lancer : npm test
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

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_ICON_QUOTA_110 || '3157';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');

const dir = makeTmpDir('dig-icon-quota-110-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db       = require('../server/db');
const blocks   = require('../server/blockCatalog');
const blockAi  = require('../server/blockAi');
const coll     = require('../server/collectionCatalog');
const studio   = require('../server/iconStudio');
const spendCap = require('../server/aiSpendCap');
const oa       = require('../tools/icons/openai-images');

db.initDb();
blocks.init();
blockAi.init();
coll.init();
studio.init();
const conn = () => db.getDb();

let calls = 0;
let nextError = null;
const fakeImage = async () => {
  calls++;
  if (nextError) { const e = nextError; nextError = null; throw new Error(e); }
  return { png: await studio.fakeIconPng(calls * 41) };
};
studio.setFakeTransport({ image: fakeImage });

/** Simule n images déjà générées dans les dernières 24 h (journal de l'atelier). */
function seedImages(n, target = 'block:pierre') {
  const ins = conn().prepare("INSERT INTO icon_studio_calls (target, model, ok, cost_usd, cost_basis, duration_ms) VALUES (?, 'fake-image', 1, 0.08, 'test', 1000)");
  for (let i = 0; i < n; i++) ins.run(target);
}
const imagesToday = () => studio.status().imagesToday;
const clearCalls = () => conn().prepare('DELETE FROM icon_studio_calls').run();

async function genOk(key, opts) {
  const before = calls;
  const job = studio.generate(key, opts);
  assert.strictEqual(job.status, 'running', JSON.stringify(job));
  const j = await studio.waitJob();
  assert.strictEqual(j.status, 'done', JSON.stringify(j));
  assert.strictEqual(calls, before + 1, 'exactement une image par clic');
  return j;
}

test('39, 40, 41 puis 60 images déjà comptées : le clic manuel suivant passe tout de suite', async () => {
  clearCalls();
  seedImages(39);
  await genOk('block:diamant');
  assert.strictEqual(imagesToday(), 40);
  await genOk('block:diamant');                 // 41e : refusée avant #110
  assert.strictEqual(imagesToday(), 41);
  await genOk('block:diamant');
  seedImages(60 - imagesToday());
  assert.strictEqual(imagesToday(), 60);
  const j = await genOk('item:relic');           // objet de collection (contrôle du sujet compris)
  assert.ok(j.result.sha && j.result.check, 'image stockée et sujet contrôlé');
  // « Refaire » ciblé d'une proposition existante
  await genOk('item:relic', { basedOn: j.result.sha, instruction: 'more weathered' });
  const ev = conn().prepare("SELECT details FROM icon_studio_events WHERE target = 'item:relic' AND action = 'generated' ORDER BY id DESC").get();
  assert.strictEqual(JSON.parse(ev.details).basedOn, j.result.sha, 'Refaire tracé');
  assert.strictEqual(imagesToday(), 62);
});

test('statut : cumul du jour affiché (nombre et coût), aucun quota manuel, plafond toujours désactivé', () => {
  const s = studio.status();
  assert.strictEqual(s.manualDailyQuota, null);
  assert.strictEqual(s.maxImagesPerDay, undefined, 'plus de « N/40 images » dans le panel');
  assert.strictEqual(s.maxBatchImagesPerDay, 40, 'quota des lots seulement');
  assert.ok(s.imagesTodayUsd > 4, `coût des 24 h : ${s.imagesTodayUsd}`);
  assert.deepStrictEqual([s.capEnabled, s.budgetReached, s.remainingUsd], [false, false, null], 'plafond de dépense non réactivé');
  assert.strictEqual(spendCap.policy().enabled, false, 'politique persistée inchangée');
  // Coûts journalisés pour chaque image réelle (factice ici) : contrôles du sujet séparés
  const real = conn().prepare("SELECT COUNT(*) n FROM icon_studio_calls WHERE cost_basis = 'test' AND target NOT LIKE 'check:%' AND duration_ms < 1000").get().n;
  assert.ok(real >= 5, `${real} appels générés journalisés`);
  // Panel : plus de blocage « Images bloquées jusqu'à demain »
  const js = fs.readFileSync(path.join(ROOT, 'public/admin/admin.js'), 'utf8');
  assert.doesNotMatch(js, /Images bloquées jusqu'à demain/);
  assert.doesNotMatch(js, /maxImagesPerDay/);
  assert.match(js, /aucun quota pour les images lancées à la main/);
});

test('une génération à la fois : double clic et deuxième onglet refusés pendant l\'appel', async () => {
  let release;
  studio.setFakeTransport({ image: async () => { calls++; await new Promise(r => { release = r; }); return { png: await studio.fakeIconPng(7) }; } });
  const before = calls;
  studio.generate('block:diamant');
  assert.throws(() => studio.generate('block:diamant'), e => e.status === 429 && /déjà en cours/.test(e.message), 'double clic');
  assert.throws(() => studio.generate('item:relic'), e => e.status === 429, 'autre onglet, autre fiche');
  while (!release) await new Promise(r => setImmediate(r));
  release();
  assert.strictEqual((await studio.waitJob()).status, 'done');
  assert.strictEqual(calls, before + 1, 'un seul appel');
  studio.setFakeTransport({ image: fakeImage });
});

test('lots : refusés sans plafond (03/11) ; avec plafond, toujours limités à 40 images / 24 h', () => {
  assert.ok(imagesToday() >= 40);
  const before = calls;
  assert.throws(() => studio.generateSeries('origines'), e => e.status === 409 && /une image par clic/.test(e.message));
  studio.setSpendCap({ enabled: true, capUsd: 1000 });
  assert.throws(() => studio.generateSeries('origines'), e => e.status === 429 && /lot/.test(e.message) && /ne sont pas limitées/.test(e.message));
  studio.setSpendCap({ enabled: false });
  assert.strictEqual(calls, before, 'aucun appel');
  assert.strictEqual(studio.status().capEnabled, false);
});

test('plafond réactivé par l\'admin : il bloque toujours (seul le quota manuel a disparu)', () => {
  const spent = studio.status().globalSpentUsd;
  studio.setSpendCap({ enabled: true, capUsd: Math.max(0.01, Math.floor(spent * 100) / 100) });
  assert.throws(() => studio.generate('block:diamant'), e => e.status === 402);
  studio.setSpendCap({ enabled: false });
  assert.strictEqual(studio.status().capEnabled, false);
});

test('limite de débit d\'OpenAI : message clair « pas par Dig », délai affiché, rien de contourné', async () => {
  // Transport réel avec un fetch simulé : délai Retry-After repris dans l'erreur
  const fetchImpl = async () => ({ ok: false, status: 429, headers: new Map([['retry-after', '20']]),
    text: async () => JSON.stringify({ error: { type: 'requests', code: 'rate_limit_exceeded', message: 'Rate limit reached' } }) });
  const cfgDir = makeTmpDir('dig-110-key-');
  const keyFile = path.join(cfgDir, 'key');
  fs.writeFileSync(keyFile, 'sk-test-110-not-a-real-key', { mode: 0o600 });
  let msg;
  try { await oa.callImages({ keyFile }, { endpoint: 'http://invalid.local', body: '{}', json: true }, { fetchImpl }); } catch (e) { msg = e.message; }
  fs.rmSync(cfgDir, { recursive: true, force: true });
  assert.match(String(msg), /^OpenAI 429 requests rate_limit_exceeded \(réessayer après 20 s\)/, msg);
  assert.match(studio.providerLimit(msg), /imposée par OpenAI \(pas par Dig\) : réessayez dans 20 s/);
  assert.match(studio.providerLimit('OpenAI 429 insufficient_quota insufficient_quota : You exceeded your current quota'), /compte OpenAI/);
  assert.strictEqual(studio.providerLimit('OpenAI 500 server_error : boom'), null);
  // Dans l'atelier : échec journalisé (coût 0), message clair, pas de nouvel essai automatique
  const before = calls;
  nextError = msg;
  studio.generate('block:diamant');
  const j = await studio.waitJob();
  assert.strictEqual(j.status, 'failed');
  assert.match(j.error, /OpenAI \(pas par Dig\)/);
  assert.strictEqual(calls, before + 1, 'aucune relance');
  assert.deepStrictEqual([studio.listCalls()[0].ok, studio.listCalls()[0].cost_usd], [false, 0]);
  await genOk('block:diamant');                  // le clic suivant repart normalement
});

test('appels texte (blockAi) : quota de 40 / 24 h inchangé', async () => {
  // #111 : transport factice AVANT de lire le statut. Sans fichier ~/.config/dig/openai.env (runner GitHub),
  // status() répond { configured: false } sans callsToday : la boucle n'insérait alors rien et la CI échouait.
  blockAi.setFakeTransport({ json: async () => ({ data: {} }) });
  const ins = conn().prepare("INSERT INTO block_ai_calls (kind, model, ok, cost_usd) VALUES ('test', 'fake', 1, 0)");
  const n = blockAi.status().callsToday;
  assert.ok(Number.isInteger(n), JSON.stringify(blockAi.status()));
  for (let i = n; i < 40; i++) ins.run();
  assert.strictEqual(blockAi.status().callsToday, 40);
  await assert.rejects(blockAi.guardedJson({ kind: 'x', source: 'test', name: 'x', schema: {}, messages: [] }), e => e.status === 429 && /40 appels/.test(e.message));
  blockAi.setFakeTransport(null);
});

test('l\'objet annoncé à l\'IA est celui de la fiche ouverte, pas le premier du catalogue', () => {
  const a = studio.getTarget('item:relic').identity, b = studio.getTarget('item:ancient_coin').identity;
  assert.ok(a && b && a.name !== b.name, JSON.stringify({ a, b }));
  assert.strictEqual(a.name, coll.getPublished().items.find(i => i.id === 'relic').names.en);
});

test('routes : admin requis ; 41e image manuelle acceptée, aussi après un redémarrage', async (t) => {
  const httpDb = path.join(dir, 'http.sqlite');
  const env = { ...process.env, PORT, DIG_AI_FAKE: '1', NODE_ENV: 'test', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: httpDb,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') };
  const start = async () => {
    const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    server.stdout.on('data', d => { log += d; });
    server.stderr.on('data', d => { log += d; });
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, log);
    return server;
  };
  const stop = s => new Promise(r => { s.once('exit', r); s.kill(); });
  let server = await start();
  t.after(() => server.kill());
  const H = { Authorization: `Bearer ${ADMIN}`, 'Content-Type': 'application/json' };
  const version = (await (await fetch(`${BASE}/api/version`)).json()).version;
  const gen = (key, headers = H) => fetch(`${BASE}/api/admin/icons/targets/${key}/generate`, { method: 'POST',
    headers: { ...headers, 'X-Dig-Admin-Build': version }, body: JSON.stringify({ target: key }) });
  const waitDone = async () => {
    for (let i = 0; i < 200; i++) {
      const r = await (await fetch(`${BASE}/api/admin/icons/job`, { headers: H })).json();
      if (r.job && r.job.status !== 'running') return r;
      await new Promise(res => setTimeout(res, 50));
    }
    throw new Error('génération jamais terminée');
  };
  // Serveur démarré : la table existe. 40 images déjà générées (cas du propriétaire le 06/12)
  const Database = require('better-sqlite3');
  const raw = new Database(httpDb);
  const ins = raw.prepare("INSERT INTO icon_studio_calls (target, model, ok, cost_usd, cost_basis, duration_ms) VALUES ('block:pierre', 'fake-image', 1, 0.08, 'test', 1000)");
  for (let i = 0; i < 40; i++) ins.run();

  assert.strictEqual((await gen('block:diamant', { 'Content-Type': 'application/json' })).status, 401, 'sans clé admin');
  assert.strictEqual((await gen('block:diamant', { Authorization: 'Bearer faux', 'Content-Type': 'application/json' })).status, 401, 'mauvaise clé');
  let res = await gen('block:diamant');
  assert.strictEqual(res.status, 200, JSON.stringify(await res.clone().json()));
  let done = await waitDone();
  assert.strictEqual(done.job.status, 'done', JSON.stringify(done.job));
  assert.deepStrictEqual([done.status.imagesToday, done.status.manualDailyQuota], [41, null]);

  // Redémarrage : le compteur (en base) reste à 41, la 42e passe aussi
  await stop(server);
  server = await start();
  res = await gen('block:diamant');
  assert.strictEqual(res.status, 200, JSON.stringify(await res.clone().json()));
  done = await waitDone();
  assert.strictEqual(done.job.status, 'done');
  assert.strictEqual(done.status.imagesToday, 42);
  raw.close();
});
