/**
 * #186 — expéditions : place du Digling, sens de marche, étiquette, barre et compte à rebours issus des mêmes
 * horodatages ; orientation native de chaque illustration. Purement visuel : durée, butin et stamina inchangés.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-walk-186-'), 'unit.sqlite');
global.DigNaming = require('../public/js/naming.js');
const C = require('../public/js/creatures.js');
const { FACING, facingOf } = require('../server/creatureFacing');
const MIN = 60_000;

test('orientation : chaque illustration versionnée est renseignée, image inconnue → gauche', () => {
  const root = path.join(ROOT, 'art/creatures');
  const imgs = fs.readdirSync(root).flatMap(d => fs.readdirSync(path.join(root, d)).map(f => /^creature-(.+)\.webp$/.exec(f)).filter(Boolean).map(m => [d, m[1]]));
  assert.ok(imgs.length >= 14);
  for (const [species, key] of imgs) assert.ok(Object.hasOwn(FACING, key), `${species} (${key}) : orientation à renseigner dans server/creatureFacing.js`);
  assert.strictEqual(facingOf('/media/icons/80a45d778758774b.webp'), 'left', 'Opalisse');
  assert.strictEqual(facingOf('/media/icons/ec174b811c05ce21.webp'), 'right', 'Nacrelle');
  for (const v of [null, undefined, '', '/media/icons/ffffffffffffffff.webp', '/x/constructor.webp']) assert.strictEqual(facingOf(v), 'left');
});

for (const [name, dur] of [['recette 30 min', 30 * MIN], ['publique 2 h', 120 * MIN], ['4 h', 240 * MIN]]) {
  test(`trajet ${name} : aller, sur place, retour, sans saut, arrivée à l'échéance seulement`, () => {
    const t0 = Date.parse('2026-12-26T10:00:00.000Z');
    const x = { startedAt: new Date(t0).toISOString(), endsAt: new Date(t0 + dur).toISOString(), trip: { out: 1 / 3, back: 2 / 3 } };
    const at = ms => { const p = C._xPhase(x, t0 + ms); return { ...p, ...C._xPlace(p.progress, x.trip) }; };
    assert.deepStrictEqual([at(0).phase, at(0).at, at(0).toward], ['depart', 0, 'right']);
    assert.deepStrictEqual([at(dur / 2).phase, at(dur / 2).at], ['explore', 1]);
    assert.deepStrictEqual([at(dur).phase, at(dur).at, at(dur).toward], ['back', 0, 'left']);
    let prev = at(0);
    for (let ms = 1000; ms <= dur; ms += 1000) {
      const cur = at(ms), d = cur.at - prev.at;
      assert.ok(Math.abs(d) <= 3.001 * 1000 / dur, `saut à ${ms} ms`);
      if (d > 1e-9) assert.strictEqual(prev.toward, 'right', `avance vers le lieu, tête à droite (${ms})`);
      if (d < -1e-9) assert.strictEqual(cur.toward, 'left', `rentre, tête à gauche (${ms})`);
      assert.strictEqual(cur.toward === 'left', cur.phase === 'return' || cur.phase === 'back');
      if (ms < dur) assert.ok(cur.at > 0, 'jamais arrivé avant l\'échéance');
      prev = cur;
    }
    const last = at(dur - MIN);   // retour de recette du 26/12 : 1 min restante
    assert.strictEqual(last.phase, 'return');
    assert.ok(Math.abs(last.at - 3 * MIN / dur) < 1e-9 && last.at <= 0.1 + 1e-9, 'presque rentré, exactement à la mesure du temps restant');
  });
}

test('le serveur envoie l\'orientation et les étapes du trajet utilisées par la scène', () => {
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.match(src('server/creatures.js'), /facing: facingOf\(f\.image\)/);
  assert.match(src('server/creatureExplore.js'), /trip: \{ out: PHASE_DEPART, back: PHASE_RETURN \}/);
  assert.match(src('server/creatureExplore.js'), /PHASE_DEPART = 1 \/ 3, PHASE_RETURN = 2 \/ 3/);
});
