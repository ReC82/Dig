'use strict';
// Fixture #128 : même fuite, puis échec du test.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
test('échoue après avoir créé des fichiers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-leak-128-'));
  fs.writeFileSync(path.join(dir, 'http.sqlite'), 'x');
  assert.strictEqual(1, 2);
});
