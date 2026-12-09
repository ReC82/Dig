'use strict';
// Fixture #128 : crée des fichiers puis attend indéfiniment (interruption par signal).
const test = require('node:test');
const fs = require('fs'); const os = require('os'); const path = require('path');
test('reste bloqué', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-leak-128-'));
  fs.writeFileSync(path.join(dir, 'unit.sqlite'), 'x');
  process.stdout.write('READY-128\n');
  await new Promise(() => setInterval(() => {}, 1000));
});
