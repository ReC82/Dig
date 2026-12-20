'use strict';
// #151 (GO du propriétaire du 19/12) : maintien de la bombe ramené à 2 s, progression visible SUR LE BLOC (le pouce
// masque l'anneau de l'icône sur téléphone), annulation immédiate, aucun conflit avec le clic de minage.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

test('#151 : maintien de 2 secondes et textes FR/EN/NL/ES à jour', () => {
  const ui = require('../public/js/bombs.js');
  assert.strictEqual(ui.HOLD_MS, 2000);
  for (const l of ['fr', 'en', 'nl', 'es']) {
    for (const k of ['hold_aria', 'hold_hint']) {
      assert.match(ui._txt[l][k], /\b2\b/, `${l}.${k} annonce 2 s`);
      assert.doesNotMatch(ui._txt[l][k], /\b3\b/, `${l}.${k} ne parle plus de 3 s`);
    }
  }
});

test('#151 : calque de progression posé sur le bloc, sans capter les clics ni masquer les PV', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/js/bombs.js'), 'utf8');
  assert.ok(js.includes("getElementById('block')") && js.includes("'bomb-hold-fill'"), 'calque créé dans #block');
  assert.ok(/f\.style\.setProperty\('--hold'/.test(js), 'progression synchronisée sur le même tick que l\'anneau');
  const css = fs.readFileSync(path.join(ROOT, 'public/css/style.css'), 'utf8');
  const rule = css.slice(css.indexOf('.bomb-hold-fill {'), css.indexOf('}', css.indexOf('.bomb-hold-fill {')));
  assert.ok(rule.includes('pointer-events: none'), 'le calque ne capte aucun clic de minage');
  assert.ok(rule.includes('position: absolute') && rule.includes('inset: 0'), 'calque limité au bloc (les PV sont sous le bloc)');
  assert.ok(!/transition/.test(rule), 'aucune transition : remise à zéro immédiate à l\'annulation');
  assert.match(css, /\.bomb-hold-fill::before \{[^}]*transform-origin: 50% 100%[^}]*scaleY\(var\(--hold\)\)/, 'remplissage vertical de bas en haut');
  assert.match(css, /\.bomb-hold-fill::before \{[^}]*rgba\(/, 'remplissage semi-transparent (illustration visible)');
  // L'anneau de l'icône reste en indicateur secondaire
  assert.ok(js.includes("'bomb-quick-ring'") && css.includes('.bomb-ring-arc'));
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const blk = html.slice(html.indexOf('<div id="block"'), html.indexOf('</div>', html.indexOf('<div id="block"')));
  assert.ok(!blk.includes('hp-bar'), 'barre de PV hors du bloc : jamais recouverte par le calque');
});

test('#151 : changelog joueur de la livraison', () => {
  const cl = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-20-bombes-maintien-2s.json'), 'utf8'));
  assert.strictEqual(cl.kind, 'feature');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.match(cl.titles[l], /2/);
});
