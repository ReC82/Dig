'use strict';
/** #182 — Le compteur de fabrication ne repart pas quand on rouvre l'Atelier : tout vient de l'échéance du serveur. */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const V = require('../public/js/village.js')._test;

const MIN = 60_000, T0 = 1_800_000_000_000;   // heure du serveur
/** Appareil dont l'horloge avance de `drift` ms ; `latency` : trajet de la réponse. */
function device(t, drift) {
  let server = T0;
  t.mock.method(Date, 'now', () => server + drift);
  const job = { id: 1, item: 'cle_commun', qty: 1, startedAt: T0, endsAt: T0 + 5 * MIN };
  return {
    job, at: ms => { server = T0 + ms; },
    load(latency = 0) { const now = server; server += latency; V.receive({ now, buildings: [], chestKeys: { items: [], job } }); },
  };
}

for (const drift of [0, 3 * 3600_000, -3 * 3600_000]) {
  test(`rouvrir sans nouveau chargement : le temps continue de baisser (horloge décalée de ${drift / 3600_000} h)`, t => {
    const d = device(t, drift);
    d.load();
    assert.strictEqual(V.secLeft(d.job), 300);
    for (const s of [5, 62, 180, 299]) { d.at(s * 1000); assert.strictEqual(V.secLeft(d.job), 300 - s); assert.strictEqual(V.keysReady(), false); }
    d.at(5 * MIN); assert.strictEqual(V.secLeft(d.job), 0); assert.strictEqual(V.keysReady(), true, 'prêt à l\'échéance, sans rechargement');
  });
}

test('une réponse lente ne fait pas remonter le compteur ; une horloge réglée est reprise', t => {
  const d = device(t, 7 * 24 * 3600_000);   // plus grand que l'écart précédent de plus de 10 s : nouvelle référence
  d.load(100);
  d.at(60_000); const before = V.secLeft(d.job);
  d.load(4000);   // réponse reçue 4 s plus tard
  assert.ok(V.secLeft(d.job) <= before - 3, 'les 4 s de trajet sont bien décomptées');
  assert.strictEqual(V.keysReady(), false);
});

test('jamais « prêt » avant le serveur', t => {
  const d = device(t, -9 * 24 * 3600_000);
  d.load(800); d.at(5 * MIN - 1);
  assert.strictEqual(V.keysReady(), false);
});

test('aucun écran du village ne recalcule l\'écart d\'horloge avec une vue ancienne', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public/js/village.js'), 'utf8');
  assert.doesNotMatch(src, /Date\.now\(\)\s*-\s*\(?_data\.now/);
});

test('« Vieille caisse ouverte ! » en français, autres coffres et langues inchangés', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'public/js/main.js'), 'utf8');
  const [, re, to] = main.match(/ui\.chest_title'.*\.replace\(\/(.+?)\/, '(.+?)'\)/);
  const f = s => s.replace(new RegExp(re), to);
  assert.strictEqual(f('Vieille caisse ouvert !'), 'Vieille caisse ouverte !');
  for (const s of ['Coffre en bois ouvert !', 'Coffre en fer ouvert !', 'Old crate opened!', '¡Caja vieja abierto!']) assert.strictEqual(f(s), s);
});
