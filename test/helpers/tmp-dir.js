'use strict';
/**
 * Dossiers temporaires des tests (#128).
 *
 * `makeTmpDir('dig-xxx-')` remplace `fs.mkdtempSync(path.join(os.tmpdir(), 'dig-xxx-'))` : le
 * dossier est supprimé à la sortie du processus de test (réussite OU échec : l'événement `exit`
 * est émis dans les deux cas), y compris quand le fichier est lancé seul avec `node --test`.
 * Sous `npm test`, `os.tmpdir()` pointe en plus vers le dossier privé de l'exécution
 * (scripts/run-tests.js), lui-même supprimé à la fin : double filet.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const created = new Set();

function cleanupTmpDirs() {
  for (const dir of created) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    created.delete(dir);
  }
}

function makeTmpDir(prefix = 'dig-test-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  created.add(dir);
  return dir;
}

process.on('exit', cleanupTmpDirs);

module.exports = { makeTmpDir, cleanupTmpDirs };
