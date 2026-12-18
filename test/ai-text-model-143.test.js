/**
 * Ticket #143 — vérification IA du sujet (Atelier d'icônes) et modèle texte OpenAI partagé.
 * Incident : `gpt-5-mini` arrêté par OpenAI le 11/12/2026 → « 404 model_not_found » à chaque contrôle.
 * Aucun appel réseau réel : `fetch` est simulé, la clé est factice, le journal est temporaire.
 * - défaut gpt-6-luna et ses tarifs ; modèle configurable ; tarif prudent pour un modèle inconnu ;
 * - modèle arrêté connu refusé AVANT tout appel, message explicite ;
 * - 404 model_not_found traduit en message explicite (clé jamais recopiée) ; requête envoyée au bon modèle ;
 * - Atelier : contrôle en échec = « non contrôlée » (jamais « ✓ »), relance explicite qui remplace le verdict.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-ai-text-143-');
const KEY = 'sk-test-143-abcdefghijklmnopqrstuvwxyz';
const keyFile = path.join(dir, 'key.env');
const cfgFile = path.join(dir, 'openai.env');
fs.writeFileSync(keyFile, `OPENAI_API_KEY=${KEY}\n`, { mode: 0o600 });
const writeCfg = (extra = '') => fs.writeFileSync(cfgFile, `DIG_OPENAI_KEY_FILE=${keyFile}\n${extra}`, { mode: 0o600 });
writeCfg();
process.env.DIG_OPENAI_CONFIG = cfgFile;
process.env.DIG_ICONS_LEDGER = path.join(dir, 'ledger.jsonl');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
delete process.env.DIG_AI_FAKE;

const tm      = require('../tools/icons/text-model');
const db      = require('../server/db');
const blockAi = require('../server/blockAi');
const blocks  = require('../server/blockCatalog');
const coll    = require('../server/collectionCatalog');
const studio  = require('../server/iconStudio');

db.initDb();
blocks.init();
blockAi.init();
coll.init();
studio.init();

const SCHEMA = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
const realFetch = global.fetch;
let requests = [];
function mockFetch(handler) {
  requests = [];
  global.fetch = async (url, init) => { requests.push({ url, body: JSON.parse(init.body) }); return handler(url, init); };
}
const jsonRes = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

test.after(() => { global.fetch = realFetch; });

test('modèle texte : défaut gpt-6-luna et ses tarifs ; configurable ; tarif prudent si inconnu', () => {
  const d = tm.textModelConfig({});
  assert.deepStrictEqual([d.model, d.prices, d.pricesKnown, d.retired], ['gpt-6-luna', { input: 0.1, output: 0.5 }, true, null]);
  const terra = tm.textModelConfig({ DIG_TEXT_MODEL: 'gpt-6.1-terra' });
  assert.deepStrictEqual([terra.model, terra.prices], ['gpt-6.1-terra', { input: 1, output: 5 }]);
  const unknown = tm.textModelConfig({ DIG_TEXT_MODEL: 'futur-modele' });
  assert.deepStrictEqual([unknown.prices, unknown.pricesKnown], [tm.FALLBACK_PRICES, false], 'jamais sous-estimé');
  const priced = tm.textModelConfig({ DIG_TEXT_MODEL: 'futur-modele', DIG_TEXT_PRICE_INPUT_PER_M: '0.2', DIG_TEXT_PRICE_OUTPUT_PER_M: '0.8' });
  assert.deepStrictEqual([priced.prices, priced.pricesKnown], [{ input: 0.2, output: 0.8 }, true], 'tarifs configurés prioritaires');
  const old = tm.textModelConfig({ DIG_TEXT_MODEL: 'gpt-5-mini' });
  assert.match(old.retired, /gpt-5-mini.*arrêté par OpenAI le 11\/12\/2026.*DIG_TEXT_MODEL.*gpt-6-luna/);
  // Plus aucun défaut gpt-5-mini dans le code (panel et outil de traduction)
  for (const f of ['server/blockAi.js', 'tools/i18n/translate.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /'gpt-5-mini'/, f);
  }
});

test('panel : statut sans secret, modèle par défaut, modèle arrêté signalé', () => {
  writeCfg();
  let s = blockAi.status();
  assert.deepStrictEqual([s.configured, s.textModel, s.textModelProblem], [true, 'gpt-6-luna', null]);
  assert.doesNotMatch(JSON.stringify(s), new RegExp(KEY));
  writeCfg('DIG_TEXT_MODEL=gpt-5-mini\n');
  s = blockAi.status();
  assert.match(s.textModelProblem, /arrêté par OpenAI/);
  writeCfg();
});

test('appel texte : bon modèle envoyé, coût au tarif gpt-6-luna', async () => {
  writeCfg();
  mockFetch(async () => jsonRes(200, { model: 'gpt-6-luna-2026-11-01', choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } }));
  const out = await blockAi.guardedJson({ kind: 'icon-subject-check', source: 'admin-icons', name: 't143', schema: SCHEMA, messages: [{ role: 'user', content: 'x' }] });
  assert.strictEqual(requests.length, 1);
  assert.match(requests[0].url, /\/chat\/completions$/);
  assert.strictEqual(requests[0].body.model, 'gpt-6-luna');
  assert.strictEqual(requests[0].body.response_format.type, 'json_schema');
  assert.deepStrictEqual(out.data, { ok: true });
  assert.strictEqual(out.cost.cost_usd, Number(((1000 * 0.1 + 200 * 0.5) / 1e6).toFixed(5)));
});

test('404 model_not_found : erreur explicite, journalisée, clé jamais recopiée', async () => {
  writeCfg('DIG_TEXT_MODEL=gpt-7-inexistant\n');
  mockFetch(async () => jsonRes(404, { error: { type: 'invalid_request_error', code: 'model_not_found',
    message: `The model \`gpt-7-inexistant\` does not exist or you do not have access to it. Key ${KEY}` } }));
  await assert.rejects(
    blockAi.guardedJson({ kind: 'icon-subject-check', source: 'admin-icons', name: 't143', schema: SCHEMA, messages: [{ role: 'user', content: 'x' }] }),
    e => e.status === 502 && /modèle texte « gpt-7-inexistant » indisponible/.test(e.message) && /DIG_TEXT_MODEL/.test(e.message) && !e.message.includes(KEY));
  const row = db.getDb().prepare("SELECT model, ok, error FROM block_ai_calls ORDER BY id DESC LIMIT 1").get();
  assert.deepStrictEqual([row.model, row.ok], ['gpt-7-inexistant', 0]);
  assert.ok(!row.error.includes(KEY), 'clé masquée dans le journal');
  writeCfg();
});

test('modèle arrêté connu : refus explicite AVANT tout appel (aucune requête, aucune dépense)', async () => {
  writeCfg('DIG_TEXT_MODEL=gpt-5-mini\n');
  mockFetch(async () => { throw new Error('ne doit pas être appelé'); });
  await assert.rejects(
    blockAi.guardedJson({ kind: 'badge-text', source: 'admin-badges', name: 't143', schema: SCHEMA, messages: [{ role: 'user', content: 'x' }] }),
    e => e.status === 503 && /arrêté par OpenAI le 11\/12\/2026/.test(e.message));
  assert.strictEqual(requests.length, 0);
  writeCfg();
});

test('Atelier : contrôle du sujet en échec = « non contrôlée », relance explicite qui remplace le verdict', async () => {
  let checkFails = true;
  studio.setFakeTransport({
    image: async () => ({ png: await studio.fakeIconPng(91) }),
    check: async ({ identity }) => {
      if (checkFails) throw new Error("Échec de l'appel IA (icon-subject-check) : OpenAI 404 invalid_request_error model_not_found : modèle texte indisponible");
      return { seen: `a ${identity.name.toLowerCase()}`, matches: true, confidence: 'high' };
    },
  });
  // Génération unitaire : l'image est conservée, le contrôle est marqué en échec avec sa cause
  studio.generate('item:relic');
  const job = await studio.waitJob();
  assert.strictEqual(job.status, 'done', JSON.stringify(job));
  assert.match(job.result.check.error, /model_not_found/);
  assert.notStrictEqual(job.result.check.matches, true, 'jamais validée en silence');
  let a = studio.getTarget('item:relic').assets.find(x => x.sha === job.result.sha);
  assert.match(a.subjectCheck.error, /model_not_found/);

  // Relance explicite (route du panel) : verdict réel, qui remplace l'erreur
  checkFails = false;
  const r = await studio.checkAsset('item:relic', job.result.sha);
  assert.deepStrictEqual([r.matches, r.error], [true, undefined]);
  a = studio.getTarget('item:relic').assets.find(x => x.sha === job.result.sha);
  assert.deepStrictEqual([a.subjectCheck.matches, a.subjectCheck.error], [true, undefined]);
  await assert.rejects(studio.checkAsset('item:relic', '0000000000000000'), e => e.status === 404);
  await assert.rejects(studio.checkAsset('block:diamant', job.result.sha), e => e.status === 400, 'blocs non contrôlés');

  // Collection entière : un objet dont le contrôle échoue est « unchecked », pas « done »
  checkFails = true;
  studio.setSpendCap({ enabled: true, capUsd: +(studio.status().globalSpentUsd + 1).toFixed(2) });
  studio.generateSeries('origines');
  const j = await studio.waitJob();
  const generated = j.items.filter(i => i.sha);
  assert.ok(generated.length >= 1, JSON.stringify(j.items));
  for (const it of generated) {
    assert.strictEqual(it.state, 'unchecked', JSON.stringify(it));
    assert.match(it.check.error, /model_not_found/);
  }
  studio.setSpendCap({ enabled: false });
});

test('panel admin : état « Non contrôlée », cause affichée et bouton de relance', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'admin', 'admin.js'), 'utf8');
  assert.match(js, /unchecked: \['⚠ Non contrôlée', 'warn'\]/);
  assert.match(js, /Contrôle du sujet non effectué : \$\{it\.check\.error\}/);
  assert.match(js, /\/recheck`/);
  assert.match(js, /Relancer le contrôle du sujet/);
  const idx = fs.readFileSync(path.join(__dirname, '..', 'server', 'index.js'), 'utf8');
  assert.match(idx, /app\.post\('\/api\/admin\/icons\/targets\/:key\/recheck', requireAdmin, limit\.icons/);
});
