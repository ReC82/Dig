/**
 * #154 (propriétaire, 24/12/2026) — parcours d'image IA individuelle du panel harmonisé avec la politique API IA :
 * - plus de plafond OBLIGATOIRE pour UNE image (ancien refus « cap_required » des monuments #132 retiré) ;
 * - plafond ⚙ Config → Budget IA appliqué seulement s'il est explicitement activé (« cap_reached ») ;
 * - arrêt sur crédits épuisés : refus du fournisseur → « quota_exhausted », aucun essai automatique, pause courte ;
 * - une image par appel, un appel à la fois, coût et modèle journalisés.
 * Transport factice : aucun appel réel, aucune dépense.
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-ai-single-154-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db  = require('../server/db');
const catalog = require('../server/blockCatalog');
const ai  = require('../server/blockAi');
const cap = require('../server/aiSpendCap');

db.initDb();
catalog.init();
ai.init();
const conn = () => db.getDb();

let imageCalls = 0;
let failWith = null;
let gate = null;
ai.setFakeTransport({
  text: async () => ({ data: { names: { fr: 'x', en: 'x', nl: 'x', es: 'x' } } }),
  image: async () => {
    imageCalls += 1;
    if (gate) await gate;
    if (failWith) throw new Error(failWith);
    return { webp: Buffer.from(`RIFF-fake-webp-${imageCalls}`) };
  },
});

const calls = () => conn().prepare("SELECT kind, model, ok, error, cost_usd FROM block_ai_calls WHERE kind = 'image' ORDER BY id").all();

test('sans plafond activé : UNE image générée, coût et modèle journalisés', async () => {
  assert.strictEqual(cap.policy().enabled, false);
  assert.doesNotThrow(() => ai.precheckImage());
  const r = await ai.generateStandaloneImage({ subject: 'a low-poly statue', source: 'admin-monuments' });
  assert.match(r.url, /^\/media\/blocks\/[a-f0-9]{16}\.webp$/);
  assert.strictEqual(imageCalls, 1);
  const c = calls().at(-1);
  assert.strictEqual(c.ok, 1);
  assert.ok(c.model, 'modèle journalisé');
  assert.ok(Number.isFinite(c.cost_usd), 'coût journalisé');
});

test('plafond facultatif : appliqué seulement s\'il est explicitement activé', () => {
  cap.setPolicy({ capUsd: 0.001, enabled: true });
  assert.throws(() => ai.precheckImage(), e => e.status === 402 && e.code === 'cap_reached');
  cap.setPolicy({ enabled: false });
  assert.doesNotThrow(() => ai.precheckImage());
});

test('un appel à la fois : une seconde génération simultanée est refusée', async () => {
  let open; gate = new Promise(res => { open = res; });
  const first = ai.generateStandaloneImage({ subject: 'statue A' });
  await new Promise(res => setImmediate(res));
  await assert.rejects(ai.generateStandaloneImage({ subject: 'statue B' }), e => e.status === 429);
  open(); gate = null;
  await first;
});

test('crédits épuisés : refus « quota_exhausted », aucun essai automatique, pause des appels suivants', async () => {
  const before = imageCalls;
  failWith = 'OpenAI 429 insufficient_quota: You exceeded your current quota';
  await assert.rejects(ai.generateStandaloneImage({ subject: 'statue C' }), e => e.status === 402 && e.code === 'quota_exhausted');
  assert.strictEqual(imageCalls, before + 1, 'un seul appel, pas de nouvel essai automatique');
  failWith = null;
  assert.throws(() => ai.precheckImage(), e => e.status === 402 && e.code === 'quota_exhausted' && /Aucun achat ni recharge/.test(e.message));
  assert.strictEqual(imageCalls, before + 1, 'aucun appel pendant la pause');
  // Pause écoulée (refus daté de plus d'une heure ; base de test jetable : déclencheur « ajout seul » levé ici seulement) : un nouveau clic manuel est de nouveau permis
  conn().exec('DROP TRIGGER IF EXISTS trg_block_ai_calls_no_update');
  conn().prepare("UPDATE block_ai_calls SET created_at = datetime('now', '-2 hours') WHERE ok = 0").run();
  assert.doesNotThrow(() => ai.precheckImage());
});

test('code et interface : plus aucun « cap_required » ni bouton fermé faute de plafond', () => {
  const routes = fs.readFileSync(path.join(ROOT, 'server/monumentRoutes.js'), 'utf8');
  assert.doesNotMatch(routes, /cap_required/);
  assert.doesNotMatch(routes, /aiSpendCap\.policy\(\)\.enabled\)/);
  const ui = fs.readFileSync(path.join(ROOT, 'public/admin/monuments-admin.js'), 'utf8');
  assert.doesNotMatch(ui, /!\(_mon\.ai\?\.capEnabled\)/);
  assert.doesNotMatch(ui, /exige un plafond/);
});
