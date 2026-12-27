/**
 * #207 — Rage naturelle : seuil réduit de 20 % (500 → 400 frappes) une seule fois, jauges acquises gardées, sources exclues
 * inchangées ; une impulsion sur la barre à chaque % réellement gagné, jamais au chargement, à valeur égale ou pendant une Rage.
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-rage-207-'), 'unit.sqlite');
const db       = require('../server/db');
const previews = require('../server/previews');
const rage     = require('../server/rage');
const css = fs.readFileSync(path.join(__dirname, '../public/css/style.css'), 'utf8');

const c = () => db.getDb();
const T = 1_800_000_000_000;
let n = 0;
const newUser = () => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`r207_${++n}`, 'x').lastInsertRowid);
const hit = (u, hits, t) => rage.onSave(u, { stats: { rageHits: hits } }, { nowMs: t });
const setGauge = (u, g) => c().prepare('INSERT INTO rage_state (user_id, gauge, hits_ref, hits_ms) VALUES (?, ?, ?, ?)').run(u, g, g, T);
const gauge = u => c().prepare('SELECT gauge FROM rage_state WHERE user_id = ?').get(u).gauge;

test.before(() => {
  db.initDb(); previews.init(); require('../server/pvpDuels').init(); require('../server/bombs').init(); rage.init();
  require('../server/seasons').checkAndRotateSeason();
  previews.updateSettings('rage', { mode: 'public', go: 'GO', note: 'test' });
});

test('décision : 500 → 400 une seule fois, jauges gardées en frappes, seul le seuil change', () => {
  const part = newUser(), almost = newUser();
  setGauge(part, 308); setGauge(almost, 450);
  const before = rage.settings(), flag = previews.settings('rage').mode;
  assert.strictEqual(before.threshold, 500);
  assert.deepStrictEqual(rage.applyThresholdCut().done, { threshold: 400 });
  assert.deepStrictEqual(rage.settings(), { ...before, threshold: 400 });
  assert.deepStrictEqual([gauge(part), gauge(almost)], [308, 450], 'aucune jauge réécrite');
  assert.strictEqual(rage.playerView(part).gauge, 308);
  assert.strictEqual(rage.playerView(almost).gauge, 400, 'déjà au-delà : prête');
  assert.ok(rage.activate(almost, { source: 'gauge', requestId: 'gauge2071' }, { nowMs: T }).active);
  assert.strictEqual(previews.settings('rage').mode, flag);
  assert.strictEqual(rage.applyThresholdCut(), null, 'jamais rejouée');
  rage.updateSettings({ threshold: 600 });
  assert.strictEqual(rage.applyThresholdCut(), null);
  assert.strictEqual(rage.settings().threshold, 600, 'réglage ultérieur du panel respecté');
  rage.updateSettings({ threshold: 400 });
});

test('Rage coupée au panel : reste coupée ; seuil déjà personnalisé : −20 % aussi', () => {
  previews.updateSettings('rage', { mode: 'off' });
  rage.updateSettings({ threshold: 1000 });
  assert.deepStrictEqual(rage.applyThresholdCut({ ...rage.THRESHOLD_CUT, id: 'essai-207' }).done, { threshold: 800 });
  assert.strictEqual(previews.settings('rage').mode, 'off');
  assert.strictEqual(hit(newUser(), 10, T), null);
  previews.updateSettings('rage', { mode: 'public', go: 'GO', note: 'test' });
  rage.updateSettings({ threshold: 400 });
});

test('400 frappes remplissent la jauge ; reprise sur un autre appareil sans double gain ; rien pendant la Rage', () => {
  const u = newUser();
  hit(u, 0, T);
  assert.deepStrictEqual(hit(u, 396, T + 60_000), { gauge: 396, threshold: 400, grants: [] });
  assert.throws(() => rage.activate(u, { source: 'gauge', requestId: 'gauge2072' }, { nowMs: T + 60_000 }), e => e.code === 'gauge_not_full');
  assert.strictEqual(hit(u, 396, T + 61_000).gauge, 396, 'autre appareil, même compteur : rien de plus');
  assert.strictEqual(hit(u, 400, T + 62_000).gauge, 400);
  assert.strictEqual(hit(u, 440, T + 70_000).gauge, 400, 'plafond');
  const a = rage.activate(u, { source: 'gauge', requestId: 'gauge2073' }, { nowMs: T + 70_000 });
  assert.strictEqual(a.active.endsMs - a.active.startedMs, 30_000);
  assert.strictEqual(hit(u, 480, T + 80_000).gauge, 0, 'aucune recharge pendant la Rage');
});

// ── Affichage ────────────────────────────────────────────────────────────────────

function mount(state, { reduced = false } = {}) {
  const anims = [];
  const node = tag => {
    const x = { tag, children: [], dataset: {}, style: {}, attrs: {}, hidden: false, _t: '', className: '' };
    Object.assign(x, {
      append: (...k) => { x.children.push(...k); }, appendChild: k => { x.children.push(k); return k; },
      setAttribute: (k, v) => { x.attrs[k] = v; }, getAttribute: k => x.attrs[k] ?? null, addEventListener() {},
      contains: () => false, querySelector: () => null,
      animate: (frames, opt) => { const a = { cls: x.className, frames, opt, cancelled: false, cancel() { a.cancelled = true; } }; anims.push(a); return a; },
    });
    Object.defineProperty(x, 'textContent', { get: () => x._t, set: v => { x._t = v; if (x === host) x.children = []; } });
    return x;
  };
  const host = node('div');
  const all = x => [x, ...x.children.flatMap(all)];
  const doc = { hidden: false, getElementById: id => (id === 'rage-bar' ? host : null), createElement: node, addEventListener() {}, activeElement: null };
  Object.assign(global, { document: doc, window: { matchMedia: () => ({ matches: reduced }) }, GameState: { stats: { rageHits: 0 } }, I18n: { getCurrent: () => 'fr' } });
  delete require.cache[require.resolve('../public/js/rage.js')];
  const R = require('../public/js/rage.js');
  const calls = [];
  R.setDeps({ api: async (m, p) => { calls.push(p); return { ok: true, status: 200, data: { threshold: 400, holdMs: 3000, naturalSecs: 30, milestones: [], active: null, potions: [], ...state, serverNow: Date.now() } }; } });
  const taps = (k, strike = { full: true }, bad = false) => { for (let i = 0; i < k; i++) R.noteHit(strike, bad); };
  const pulses = () => anims.filter(a => a.cls === 'rage-spark').length;
  return { R, taps, pulses, anims, doc, calls, label: () => all(host).find(x => x.className === 'rage-label')._t };
}
const cleanup = () => { for (const k of ['document', 'window', 'GameState', 'I18n']) delete global[k]; };

test('4 coups = 1 % et une impulsion courte ; coups exclus : ni gain ni impulsion ; aucune requête', async () => {
  const m = mount({ gauge: 68 });
  try {
    await m.R.load();
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 17 %', 0], 'rien à l\'ouverture');
    m.taps(3); assert.strictEqual(m.pulses(), 0);
    m.taps(1); assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 18 %', 1]);
    assert.ok(m.anims.every(a => a.opt.duration >= 120 && a.opt.duration <= 220));
    assert.ok(m.anims.every(a => a.frames.every(f => Object.keys(f).every(k => ['opacity', 'color', 'offset'].includes(k)))), 'aucun déplacement');
    m.taps(20, { full: false }); m.taps(20, { full: true, saved: true }); m.taps(20, { full: true }, true); m.taps(20, null);
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 18 %', 1]);
    m.taps(12); assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 21 %', 4]);
    assert.strictEqual(m.anims.filter(a => !a.cancelled).length, 3, 'l\'impulsion précédente est remplacée');
    assert.deepStrictEqual(m.calls, ['/api/rage']);
  } finally { cleanup(); }
});

test('99 → 100 : une impulsion, puis plus rien', async () => {
  const m = mount({ gauge: 396 });
  try {
    await m.R.load();
    m.taps(4); assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 100 %', 1]);
    m.taps(40); assert.strictEqual(m.pulses(), 1);
  } finally { cleanup(); }
});

test('synchronisation : premier recalage, valeur égale, baisse et changement de barème muets ; gain groupé = une impulsion', async () => {
  const m = mount({ gauge: 100 });
  try {
    await m.R.load();
    m.R.onSaveState({ gauge: 120, threshold: 400 }, 0);
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 30 %', 0], 'premier recalage après F5');
    m.R.onSaveState({ gauge: 120, threshold: 400 }, 0);
    m.R.onSaveState({ gauge: 110, threshold: 400 }, 0);
    assert.strictEqual(m.pulses(), 0);
    m.R.onSaveState({ gauge: 160, threshold: 400 }, 0);
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 40 %', 1], 'plusieurs points : une seule');
    m.R.onSaveState({ gauge: 160, threshold: 320 }, 0);
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 50 %', 1], 'le seuil suit le serveur, sans faux gain');
    m.R.onSaveState({ gauge: 160 }, 0);
    assert.strictEqual(m.label(), 'Rage 50 %', 'réponse sans seuil : barème gardé');
  } finally { cleanup(); }
});

test('Rage active, mouvement réduit ou page cachée : aucune impulsion', async () => {
  let m = mount({ gauge: 0, active: { id: 1, source: 'gauge', startedMs: Date.now(), endsMs: Date.now() + 30_000, ranked: true } });
  try {
    await m.R.load(); m.taps(40);
    m.R.onSaveState({ gauge: 0, threshold: 400 }, 0); m.R.onSaveState({ gauge: 40, threshold: 400 }, 0);
    assert.strictEqual(m.pulses(), 0); assert.strictEqual(global.GameState.stats.rageHits, 0);
    m.R.reset();
    m = mount({ gauge: 0 }, { reduced: true });
    await m.R.load(); m.taps(40);
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 10 %', 0]);
    m = mount({ gauge: 0 }); await m.R.load(); m.doc.hidden = true; m.taps(4);
    assert.deepStrictEqual([m.label(), m.pulses()], ['Rage 1 %', 0]);
  } finally { cleanup(); }
});

test('style : invisibles au repos, sans capter le toucher', () => {
  for (const k of ['rage-spark', 'rage-glow']) assert.match(css, new RegExp(`\\.${k} \\{[^}]*position: absolute;[^}]*opacity: 0; pointer-events: none;`));
});
