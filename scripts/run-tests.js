#!/usr/bin/env node
'use strict';
/**
 * Lanceur de `npm test` (#128) — aucun résidu dans /tmp, même en cas d'échec.
 *
 * Avant #128, chaque fichier de test créait ses dossiers `/tmp/dig-*` (bases SQLite, sessions,
 * fichiers de serveur de test) et une bonne partie ne les supprimait jamais : ~4 000 dossiers et
 * 10 Go accumulés en quatre jours sur le serveur partagé.
 *
 * Ce lanceur :
 *   1. crée UN dossier privé par exécution (`<TMPDIR>/dig-testrun-XXXXXX`, mkdtemp → nom unique,
 *      deux sessions concurrentes ne partagent donc jamais leurs fichiers) ;
 *   2. lance `node --test` avec TMPDIR/TMP/TEMP pointant vers ce dossier : `os.tmpdir()` des
 *      fichiers de test ET des serveurs de test qu'ils démarrent y écrit tout ;
 *   3. supprime ce dossier — et seulement lui — à la fin, que les tests réussissent, échouent ou
 *      soient interrompus (SIGINT/SIGTERM/SIGHUP relayés au processus de test, puis nettoyage).
 *
 * Usage : `npm test` (tous les test/*.test.js) ou `npm test -- test/x.test.js test/y.test.js`.
 * `DIG_TEST_KEEP_TMP=1` conserve le dossier pour un diagnostic (son chemin est affiché).
 * Le code de sortie est celui de `node --test` (1 si interrompu par un signal).
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RUN_PREFIX = 'dig-testrun-';
const ROOT = path.join(__dirname, '..');
const NODE_TEST_FLAGS = ['--test', '--test-concurrency=1', '--test-timeout=120000'];

function defaultTestFiles() {
  return fs.readdirSync(path.join(ROOT, 'test'))
    .filter((f) => f.endsWith('.test.js'))
    .sort()
    .map((f) => path.join('test', f));
}

/** Supprime le dossier de l'exécution (jamais un autre chemin). Retourne true si absent ensuite. */
function removeRunDir(runDir) {
  if (!runDir || !path.basename(runDir).startsWith(RUN_PREFIX)) return false;
  try {
    fs.rmSync(runDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (e) {
    process.stderr.write(`[run-tests] nettoyage incomplet de ${runDir} : ${e.message}\n`);
  }
  return !fs.existsSync(runDir);
}

function main(argv) {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), RUN_PREFIX));
  const keep = process.env.DIG_TEST_KEEP_TMP === '1';
  // #190 : les options `--…` (ex. `--test-reporter=…`) sont transmises à node --test ; le reste = fichiers.
  const extraFlags = argv.filter((a) => a.startsWith('--'));
  const fileArgs = argv.filter((a) => !a.startsWith('--'));
  const files = fileArgs.length ? fileArgs : defaultTestFiles();
  const env = { ...process.env, TMPDIR: runDir, TMP: runDir, TEMP: runDir, DIG_TEST_RUN_DIR: runDir };
  // Lancé depuis un test (test #128), ne pas hériter du mode « sous-processus » de node --test.
  delete env.NODE_TEST_CONTEXT;
  // #168 : le cadeau de Noël (horloge réelle) ne doit pas créer d'œufs ni d'événements dans les serveurs des autres suites.
  if (env.DIG_HOLIDAY_GIFT === undefined) env.DIG_HOLIDAY_GIFT = '0';

  // #190 : groupe de processus dédié — une interruption arrête aussi les serveurs de test lancés par les
  // fichiers (petits-enfants). Avant, un `kill` du lanceur laissait un `server/index.js` orphelin sur son port :
  // la suite suivante interrogeait ce serveur périmé et échouait à tort (#43 SMTP, port 3243, 25/12).
  const child = spawn(process.execPath, [...NODE_TEST_FLAGS, ...extraFlags, ...files], { cwd: ROOT, env, stdio: 'inherit', detached: process.platform !== 'win32' });
  const killGroup = (sig) => {
    try { process.kill(-child.pid, sig); } catch { try { child.kill(sig); } catch { /* déjà terminé */ } }
  };

  let finished = false;
  const finish = (code) => {
    if (finished) return;
    finished = true;
    if (keep) process.stderr.write(`[run-tests] dossier temporaire conservé : ${runDir}\n`);
    else removeRunDir(runDir);
    process.exit(code);
  };

  let signalled = null;
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      signalled = sig;
      killGroup(sig);
      // Filet : si le processus de test ne s'arrête pas, on nettoie quand même.
      setTimeout(() => { killGroup('SIGKILL'); finish(1); }, 10000).unref();
    });
  }
  child.on('error', (e) => { process.stderr.write(`[run-tests] ${e.message}\n`); finish(1); });
  child.on('exit', (code, sig) => {
    // Un serveur de test resté vivant dans le groupe après la fin de node --test est un orphelin : arrêté.
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* groupe vide : cas normal */ }
    finish(signalled || sig ? (code || 1) : (code ?? 1));
  });
}

module.exports = { RUN_PREFIX, removeRunDir, defaultTestFiles };

if (require.main === module) main(process.argv.slice(2));
