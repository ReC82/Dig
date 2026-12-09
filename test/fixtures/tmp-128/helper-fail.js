'use strict';
// Fixture #128 : utilise test/helpers/tmp-dir.js puis échoue ; écrit le chemin créé dans $OUT_128.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { makeTmpDir } = require('../../helpers/tmp-dir');
test('helper : échec', () => {
  const dir = makeTmpDir('dig-helper-128-');
  fs.writeFileSync(path.join(dir, 'unit.sqlite'), 'x');
  fs.writeFileSync(process.env.OUT_128, dir);
  assert.ok(fs.existsSync(dir));
  if (process.env.FAIL_128 === '1') assert.fail('échec volontaire');
});
