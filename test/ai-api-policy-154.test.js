'use strict';
/**
 * #154 — Politique permanente API IA : arrêt sur crédits épuisés, garde-fou mensuel local retiré par défaut (GO du
 * propriétaire du 21/12/2026, réactivable par lui seul), journal, documentation.
 * Aucun appel réseau, aucune clé : journaux et configuration synthétiques dans un dossier temporaire.
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const ab = require('../tools/icons/ai-budget');
const oa = require('../tools/icons/openai-images');
const ROOT = path.join(__dirname, '..');

const NOW = new Date('2026-12-20T12:00:00Z');
const at = (iso) => new Date(iso).toISOString();

test('garde-fou mensuel : seul le mois civil UTC compte, refus au-delà du plafond', () => {
  const entries = [
    { at: at('2026-11-30T23:59:00Z'), ok: true, cost_usd: 15 },
    { at: at('2026-12-01T00:00:01Z'), ok: true, cost_usd: 12 },
    { at: at('2026-12-10T10:00:00Z'), ok: false, cost_usd: 0, error: 'OpenAI 400 moderation_blocked' },
  ];
  assert.deepStrictEqual(ab.monthSpend(entries, NOW), { month: '2026-12', usd: 12, calls: 2, failures: 1 });
  const ok = ab.preflight({ entries, plannedUsd: 0.25, guardUsd: 20, now: NOW });
  assert.strictEqual(ok.remainingUsd, 8);
  assert.throws(() => ab.preflight({ entries, plannedUsd: 8.5, guardUsd: 20, now: NOW }), (e) => e.code === 'AI_MONTHLY_GUARD' && /garde-fou mensuel/.test(e.message));
});

test('GO du 21/12 : aucun garde-fou mensuel par défaut, l\'arrêt sur crédits épuisés reste actif', () => {
  assert.strictEqual(ab.MONTHLY_GUARD_DEFAULT_USD, null);
  assert.strictEqual(ab.resolveMonthlyGuard(undefined, undefined), null);
  assert.strictEqual(ab.resolveMonthlyGuard('', ''), null);
  const big = [{ at: at('2026-12-05T10:00:00Z'), ok: true, cost_usd: 150 }];
  const r = ab.preflight({ entries: big, plannedUsd: 5, guardUsd: null, now: NOW });
  assert.deepStrictEqual(r, { month: '2026-12', spentUsd: 150, guardUsd: null, remainingUsd: null });
  const exhausted = { at: at('2026-12-20T10:00:00Z'), ok: false, cost_usd: 0, error: 'OpenAI 429 insufficient_quota' };
  assert.throws(() => ab.preflight({ entries: [...big, exhausted], guardUsd: null, now: NOW }), (e) => e.code === 'AI_EXHAUSTED');
  const rep = ab.usageReport(big, { now: NOW, guardUsd: null });
  assert.strictEqual(rep.guardUsd, null);
  assert.strictEqual(rep.remainingUsd, null);
  assert.match(require('../tools/icons/ai-usage').format(rep), /aucun garde-fou mensuel local \(limite = crédits prépayés\)/);
});

test('garde-fou mensuel réactivé : la configuration du propriétaire fixe le plafond, l\'environnement peut seulement l\'abaisser', () => {
  assert.strictEqual(ab.resolveMonthlyGuard('35', undefined), 35);
  assert.strictEqual(ab.resolveMonthlyGuard('35', '5'), 5, 'abaissé par l\'environnement');
  assert.strictEqual(ab.resolveMonthlyGuard('35', '500'), 35, 'jamais relevé par l\'environnement');
  assert.strictEqual(ab.resolveMonthlyGuard('n/a', undefined), null, 'valeur illisible = aucun garde-fou');
  assert.strictEqual(ab.resolveMonthlyGuard(undefined, '5'), 5, 'une session peut se fixer un plafond plus strict');
});

test('crédits épuisés : pause des appels, puis un essai permis ; un succès lève l\'état', () => {
  const exhausted = { at: at('2026-12-20T10:00:00Z'), ok: false, cost_usd: 0,
    error: 'OpenAI 429 insufficient_quota  : You exceeded your current quota, please check your plan and billing details.' };
  const before = { at: at('2026-12-20T09:00:00Z'), ok: true, cost_usd: 0.08 };
  assert.ok(ab.isQuotaExhaustedMessage(exhausted.error));
  assert.ok(!ab.isQuotaExhaustedMessage('OpenAI 429 rate_limit_exceeded (réessayer après 20 s)'), 'une limitation de débit n\'est pas un épuisement');
  const st = ab.exhaustion([before, exhausted], NOW);
  assert.strictEqual(st.exhausted, true);
  assert.strictEqual(st.paused, true);
  assert.throws(() => ab.preflight({ entries: [before, exhausted], now: NOW }), (e) => e.code === 'AI_EXHAUSTED' && /continue la tâche sans API/.test(e.message));
  // 7 h plus tard : un essai est permis (un refus pour crédit épuisé n'est pas facturé)
  const later = new Date('2026-12-20T17:00:00Z');
  assert.strictEqual(ab.exhaustion([before, exhausted], later).paused, false);
  assert.doesNotThrow(() => ab.preflight({ entries: [before, exhausted], now: later }));
  // Succès après recharge du propriétaire : plus d'épuisement
  const after = { at: at('2026-12-20T11:00:00Z'), ok: true, cost_usd: 0.08 };
  assert.strictEqual(ab.exhaustion([before, exhausted, after], NOW).exhausted, false);
});

test('client OpenAI : un refus insufficient_quota est marqué, sans la clé', async () => {
  const dir = makeTmpDir('dig-154-');
  try {
    const key = path.join(dir, 'key.env');
    fs.writeFileSync(key, 'OPENAI_API_KEY=sk-test-0123456789abcdef\n', { mode: 0o600 });
    const cfgFile = path.join(dir, 'openai.env');
    fs.writeFileSync(cfgFile, `DIG_OPENAI_KEY_FILE=${key}\nDIG_AI_MONTHLY_GUARD_USD=12\n`, { mode: 0o600 });
    const cfg = oa.loadConfig(cfgFile);
    assert.strictEqual(cfg.monthlyGuardUsd, process.env.DIG_AI_MONTHLY_GUARD_USD ? Math.min(12, Number(process.env.DIG_AI_MONTHLY_GUARD_USD)) : 12);
    const fetch429 = async () => ({ ok: false, status: 429, headers: { get: () => null }, text: async () => JSON.stringify({ error: {
      type: 'insufficient_quota', code: 'insufficient_quota', message: 'You exceeded your current quota, please check your plan and billing details.' } }) });
    await assert.rejects(oa.callImages(cfg, oa.buildRequest(cfg, { prompt: 'p' }), { fetchImpl: fetch429 }), (err) => {
      assert.strictEqual(err.quotaExhausted, true);
      assert.doesNotMatch(err.message, /sk-test|0123456789abcdef/);
      return true;
    });
    const fetchRate = async () => ({ ok: false, status: 429, headers: { get: () => '3' }, text: async () => JSON.stringify({ error: {
      type: 'requests', code: 'rate_limit_exceeded', message: 'Rate limit reached' } }) });
    await assert.rejects(oa.callImages(cfg, oa.buildRequest(cfg, { prompt: 'p' }), { fetchImpl: fetchRate }), (err) => err.quotaExhausted === false);
    // checkBudget : plafond du lot puis politique #154 sur le journal commun
    const monthEntries = [{ at: new Date().toISOString(), ok: true, cost_usd: 11.9 }];
    assert.throws(() => oa.checkBudget({ ...cfg, monthlyGuardUsd: 12 }, 1, [], { common: monthEntries }), (e) => e.code === 'AI_MONTHLY_GUARD');
    const r = oa.checkBudget({ ...cfg, monthlyGuardUsd: 12 }, 1, [], { common: [] });
    assert.strictEqual(r.monthly.remainingUsd, 12);
    assert.strictEqual(oa.checkBudget(cfg, 1, [], { common: null }).monthly, null);
    // Sans garde-fou mensuel (défaut depuis le 21/12) : seule la dépense du lot et l'épuisement comptent
    const none = oa.checkBudget({ ...cfg, monthlyGuardUsd: null }, 1, [], { common: [{ at: new Date().toISOString(), ok: true, cost_usd: 500 }] });
    assert.strictEqual(none.monthly.guardUsd, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bilan du journal : mois, sources, modèles, échecs récents', () => {
  const entries = [
    { at: at('2026-12-19T11:57:04Z'), source: 'village-149', model: 'gpt-image-x', ok: true, cost_usd: 0.07 },
    { at: at('2026-12-19T12:00:00Z'), material: 'fer', model: 'gpt-image-x', ok: true, cost_usd: 0.08 },
    { at: at('2026-12-19T13:00:00Z'), source: 'admin-icons', model: 'gpt-text', ok: false, cost_usd: 0, error: 'OpenAI 404 model_not_found' },
  ];
  const r = ab.usageReport(entries, { now: NOW, guardUsd: 20 });
  assert.strictEqual(r.monthUsd, 0.15);
  assert.strictEqual(r.months['2026-12'].calls, 3);
  assert.strictEqual(r.months['2026-12'].bySource['icons-cli'].calls, 1);
  assert.strictEqual(r.months['2026-12'].byModel['gpt-image-x'].usd, 0.15);
  assert.strictEqual(r.recentFailures.length, 1);
  const text = require('../tools/icons/ai-usage').format(r);
  assert.match(text, /2026-12 : 0\.15 USD estimés \/ garde-fou 20 USD/);
});

test('politique #154 inscrite : CLAUDE.md + docs/AI-API-POLICY.md', () => {
  const claude = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  assert.match(claude, /API IA autorisées par défaut.*#154/);
  assert.match(claude, /docs\/AI-API-POLICY\.md/);
  assert.match(claude, /tools\/icons\/ai-usage\.js/);
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'AI-API-POLICY.md'), 'utf8');
  assert.match(claude, /autorisation générale du 21\/12\/2026/);
  assert.match(claude, /ne vaut pas GO de gameplay/);
  assert.ok(doc.includes('Autorisation générale images du 21/12/2026'));
  assert.ok(doc.includes('GO du propriétaire du 21/12/2026 : garde-fou mensuel retiré'));
  assert.match(claude, /garde-fou mensuel local de 20 USD retiré/);
  assert.doesNotMatch(claude, /20 USD par\s+défaut/);
  for (const s of ['insufficient_quota', 'DIG_AI_MONTHLY_GUARD_USD', 'Claude Max', 'recharge automatique', 'Harmonisation', 'une image par appel']) {
    assert.ok(doc.includes(s), `doc : « ${s} » attendu`);
  }
});

test('instructions du 24/12 inscrites : image individuelle sans plafond, assets IA + animations = « livré » (U13/U14)', () => {
  const claude = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'AI-API-POLICY.md'), 'utf8');
  const ux = fs.readFileSync(path.join(ROOT, 'docs', 'UX-MOBILE.md'), 'utf8');
  assert.match(claude, /Assets IA et animations = définition de « livré »/);
  assert.match(claude, /Aucun plafond à\s+saisir pour une image individuelle/);
  assert.match(claude, /prefers-reduced-motion/);
  assert.match(claude, /U1–U14/);
  assert.ok(doc.includes('Reprise du 24/12/2026 : image individuelle sans plafond obligatoire'));
  assert.ok(doc.includes('Instruction permanente du 24/12/2026 : assets IA et animations'));
  assert.ok(doc.includes('quota_exhausted'));
  assert.match(ux, /\| U13 \|/);
  assert.match(ux, /\| U14 \|/);
});
