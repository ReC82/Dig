'use strict';
// Fixture #128 : un test « négligent » qui crée des dossiers temporaires sans les supprimer.
const test = require('node:test');
const fs = require('fs'); const os = require('os'); const path = require('path');
test('laisse des fichiers dans os.tmpdir()', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-leak-128-'));
  fs.writeFileSync(path.join(dir, 'unit.sqlite'), 'x');
  fs.mkdirSync(path.join(dir, 'sessions'));
});
