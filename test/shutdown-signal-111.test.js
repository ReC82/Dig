/**
 * #111 — le serveur s'arrête TOUJOURS sur SIGTERM, même pendant l'écriture d'une session.
 *
 * Cause des runs GitHub Actions « failed » des 04–06/12 (ranking-depth, fragment-pack-85, xss :
 * « test timed out after 120000ms ») : session-file-store écrit chaque session avec
 * write-file-atomic, qui installe un gestionnaire SIGTERM (signal-exit) pendant l'écriture puis le
 * retire. Un SIGTERM reçu dans cette fenêtre était perdu : le serveur de test continuait de tourner
 * et le fichier de test ne se terminait jamais. Mesure avant correction : 5 arrêts manqués sur 100.
 * Correction : gestionnaire SIGTERM/SIGINT permanent dans server/index.js (fermeture de la base,
 * sortie 0). Aucune base réelle, port dédié, aucun secret.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_SHUTDOWN_111 || '3138';
const BASE = `http://127.0.0.1:${PORT}`;

/** Démarre un serveur sur une base temporaire ; `exited` donne { code, signal }. */
async function startServer(dir) {
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', RATE_LIMIT: 'off', PORT,
      DB_FILE: path.join(dir, 'shutdown.sqlite'), SESSIONS_DIR: path.join(dir, 'sessions'),
      SESSION_SECRET: crypto.randomBytes(16).toString('hex') },
  });
  child.log = '';
  child.stdout.on('data', d => { child.log += d; });
  child.stderr.on('data', d => { child.log += d; });
  child.exited = new Promise(r => child.once('exit', (code, signal) => r({ code, signal })));
  let up = false;
  for (let i = 0; i < 150 && !up; i++) {
    try { up = (await fetch(`${BASE}/api/version`, { signal: AbortSignal.timeout(2000) })).ok; }
    catch (_) { await new Promise(r => setTimeout(r, 100)); }
  }
  assert.ok(up, child.log);
  return child;
}

/** SIGTERM puis attente bornée : jamais de test bloqué, SIGKILL de secours si le serveur survit. */
async function stopWithin(child, ms) {
  child.kill('SIGTERM');
  const res = await Promise.race([child.exited, new Promise(r => setTimeout(() => r('HUNG'), ms))]);
  if (res === 'HUNG') { child.kill('SIGKILL'); await child.exited; }
  return res;
}

test('SIGTERM : sortie propre (code 0, base fermée), pas une mort par signal', async () => {
  const dir = makeTmpDir('dig-shutdown-111-');
  try {
    const child = await startServer(dir);
    const res = await stopWithin(child, 5000);
    assert.notStrictEqual(res, 'HUNG', `serveur toujours actif 5 s après SIGTERM\n${child.log}`);
    assert.deepStrictEqual(res, { code: 0, signal: null }, child.log);
    assert.match(child.log, /\[arrêt\] SIGTERM reçu/);
    assert.ok(!fs.existsSync(path.join(dir, 'shutdown.sqlite-wal')) || fs.statSync(path.join(dir, 'shutdown.sqlite-wal')).size === 0,
      'base fermée proprement (WAL vidé)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('SIGTERM pendant des écritures de session : le serveur s\'arrête à chaque fois (12 essais)', async () => {
  const dir = makeTmpDir('dig-shutdown-111-');
  try {
    for (let it = 0; it < 12; it++) {
      const child = await startServer(path.join(dir, String(it)));
      const reg = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: `stop${it}`, email: `stop${it}@example.invalid`, password: 'secret123' }) });
      assert.strictEqual(reg.status, 200, child.log);
      const cookie = reg.headers.get('set-cookie').split(';')[0];
      // Rafale de requêtes authentifiées : chacune réécrit le fichier de session (fenêtre du bug)
      const burst = Array.from({ length: 30 }, () =>
        fetch(`${BASE}/api/me`, { headers: { Cookie: cookie }, signal: AbortSignal.timeout(5000) }).catch(() => null));
      await new Promise(r => setTimeout(r, (it * 7) % 30));
      const res = await stopWithin(child, 5000);
      await Promise.allSettled(burst);
      assert.notStrictEqual(res, 'HUNG', `essai ${it} : SIGTERM ignoré pendant une écriture de session\n${child.log.slice(-1500)}`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
