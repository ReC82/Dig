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

for (const [name, dur] of [['givre 15 min', 15 * MIN], ['30 min', 30 * MIN], ['2 h', 120 * MIN], ['4 h', 240 * MIN]]) {
  test(`trajet ${name} : aller-retour continu, demi-tour à la moitié du temps, arrivée à l'échéance seulement`, () => {
    const t0 = Date.parse('2026-12-26T10:00:00.000Z');
    const x = { startedAt: new Date(t0).toISOString(), endsAt: new Date(t0 + dur).toISOString(), trip: { out: 0.45, back: 0.55 } };
    const at = ms => { const p = C._xPhase(x, t0 + ms); return { ...p, ...C._xPlace(p.progress) }; };
    // [part du temps, étiquette, place, sens] — repères du propriétaire (28/12) : T−24, T−22,5, T−15, T−7,5 et T−3 min sur 30
    for (const [f, phase, place, toward] of [[0, 'depart', 0, 'right'], [0.2, 'depart', 0.4, 'right'], [0.25, 'depart', 0.5, 'right'], [0.44, 'depart', 0.88, 'right'],
      [0.5, 'explore', 1, 'left'], [0.56, 'return', 0.88, 'left'], [0.75, 'return', 0.5, 'left'], [0.9, 'return', 0.2, 'left'], [1, 'back', 0, 'left']]) {
      const c = at(dur * f);
      assert.deepStrictEqual([c.phase, c.toward], [phase, toward], `${f}`);
      assert.ok(Math.abs(c.at - place) < 1e-9 && Math.abs(c.progress - f) < 1e-9, `${f} : place ${c.at}, barre ${c.progress}`);
    }
    let prev = at(0);
    for (let ms = 1000; ms <= dur; ms += 1000) {
      const cur = at(ms), d = cur.at - prev.at;
      assert.ok(Math.abs(Math.abs(d) - 2000 / dur) < 1e-9, `vitesse constante, ni pause ni saut (${ms} ms)`);
      assert.strictEqual(prev.toward, d > 0 ? 'right' : 'left', `tête dans le sens de la marche (${ms})`);
      if (ms < dur) assert.ok(cur.at > 0, 'jamais arrivé avant l\'échéance');
      prev = cur;
    }
  });
}

test('place bornée ; une horloge en avance ou en retard ne sort pas le Digling du décor', () => {
  assert.deepStrictEqual(C._xPlace(-1), { at: 0, toward: 'right' });
  assert.deepStrictEqual(C._xPlace(2), { at: 0, toward: 'left' });
});

test('le serveur envoie l\'orientation et les bornes des étiquettes, identiques à celles de l\'écran', () => {
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.match(src('server/creatures.js'), /facing: facingOf\(f\.image\)/);
  assert.match(src('server/creatureExplore.js'), /trip: \{ out: PHASE_DEPART, back: PHASE_RETURN \}/);
  assert.match(src('server/creatureExplore.js'), /PHASE_DEPART = 0\.45, PHASE_RETURN = 0\.55/);
  assert.match(src('public/js/creatures.js'), /TRIP = \{ out: 0\.45, back: 0\.55 \}/);
});
