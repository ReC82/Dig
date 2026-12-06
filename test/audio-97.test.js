/**
 * #97 — Sons de pioche selon le matériau et musique d'ambiance facultative.
 *  - deux réglages indépendants, ÉTEINTS par défaut, volumes bornés et mémorisés sur l'appareil ;
 *  - réglages éteints : aucun AudioContext créé (zéro son, zéro calcul) ;
 *  - un son par coup validé, famille = catégorie réelle du catalogue #37, limiteur de voix (clics rapides) ;
 *  - onglet caché : contexte suspendu, aucun son ; tout éteindre ferme le contexte ;
 *  - musique : seulement si activée et après un geste ; jamais au chargement ;
 *  - branchement : son appelé dans onBlockHit APRÈS la limite de cadence, jamais par l'Auto-Dig ;
 *  - textes FR/EN/NL/ES/IT, aucun fichier son téléchargé.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** Faux Web Audio : compte les contextes, les nœuds et les démarrages de sources. */
function fakeAudio() {
  const stats = { contexts: 0, starts: 0, nodes: 0, closed: 0, suspended: 0, resumed: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = extra => { stats.nodes++; return { connect() {}, ...extra }; };
  class AudioContext {
    constructor() { stats.contexts++; this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; }
    createGain() { return node({ gain: param() }); }
    createOscillator() { return node({ type: 'sine', frequency: param(), detune: param(), start() { stats.starts++; }, stop() {} }); }
    createBufferSource() { return node({ buffer: null, start() { stats.starts++; }, stop() {} }); }
    createBiquadFilter() { return node({ type: 'lowpass', Q: param(), frequency: param() }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d }; }
    suspend() { stats.suspended++; this.state = 'suspended'; return Promise.resolve(); }
    resume() { stats.resumed++; this.state = 'running'; return Promise.resolve(); }
    close() { stats.closed++; this.state = 'closed'; return Promise.resolve(); }
  }
  return { AudioContext, stats };
}

function client({ audio = true, prefs = {} } = {}) {
  const store = new Map(Object.entries(prefs));
  const fa = fakeAudio();
  const listeners = {};
  let now = 1000;
  const timers = [];
  const ctx = {
    console, Math, JSON, Number, String, Object, Array, Float32Array, Promise,
    performance: { now: () => now },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    navigator: {},
    document: { visibilityState: 'visible', addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); } },
  };
  ctx.window = audio ? { AudioContext: fa.AudioContext, addEventListener() {} } : { addEventListener() {} };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/audio.js')}\n;this.A = DigAudio;`, ctx, { filename: 'audio.js' });
  return { A: ctx.A, stats: fa.stats, store, ctx, listeners, timers, advance: ms => { now += ms; } };
}

const pierre = { category: 'pierre' };

test('défauts : sons ET musique éteints, volumes 50 / 30', () => {
  const { A } = client();
  assert.deepStrictEqual({ ...A.prefs() }, { sfx: false, music: false, sfxVol: 50, musicVol: 30 });
});

test('réglages éteints : aucun AudioContext créé, aucun son, même en cliquant', () => {
  const { A, stats, listeners } = client();
  for (let i = 0; i < 20; i++) assert.strictEqual(A.hit(pierre), false);
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) listeners[ev].forEach(f => f());
  assert.strictEqual(stats.contexts, 0);
  assert.strictEqual(stats.starts, 0);
  assert.strictEqual(A.musicPlaying(), false);
});

test('sons activés : un son par coup, deux réglages indépendants, volumes bornés et mémorisés', () => {
  const { A, stats, store } = client();
  A.setPref('sfx', true);
  assert.strictEqual(store.get('dig.audio.sfx'), '1');
  assert.strictEqual(store.get('dig.audio.music'), undefined, 'la musique reste éteinte');
  assert.strictEqual(stats.contexts, 1);
  assert.strictEqual(A.hit(pierre), true);
  assert.ok(stats.starts >= 2 && stats.starts <= 4, `quelques sources par coup (${stats.starts})`);
  assert.strictEqual(A.musicPlaying(), false);
  A.setPref('sfxVol', 250); assert.strictEqual(A.prefs().sfxVol, 100);
  A.setPref('musicVol', -4); assert.strictEqual(A.prefs().musicVol, 0);
  store.set('dig.audio.sfxVol', 'abc'); assert.strictEqual(A.prefs().sfxVol, 50, 'valeur illisible → défaut');
  assert.strictEqual(A.gainFor(0, 1), 0);
  assert.ok(A.gainFor(100, A.SFX_MAX) <= 0.55 && A.gainFor(100, A.MUSIC_MAX) <= 0.22, 'volumes maximaux maîtrisés');
  assert.ok(A.gainFor(50, 1) < 0.5, 'courbe douce');
});

test('familles = catégories réelles du catalogue #37 ; inconnue ou festive → pierre ; coffre reconnu', () => {
  const { A } = client();
  const cats = read('server/blockCatalog.js').match(/const CATEGORIES = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1));
  assert.deepStrictEqual([...A.FAMILIES].sort(), [...cats].sort(), 'une famille sonore par catégorie, ni plus ni moins');
  for (const c of cats) { assert.strictEqual(A.familyOf({ category: c }), c); assert.ok(A.RECIPES[c], `recette ${c}`); }
  assert.strictEqual(A.familyOf({ category: 'inconnue' }), 'pierre');
  assert.strictEqual(A.familyOf(null), 'pierre');
  assert.strictEqual(A.familyOf({ category: 'pierre', isChest: true }), 'coffre');
  for (const r of Object.values(A.RECIPES)) assert.ok(r.dur <= 0.3, 'sons courts');
});

test('variations légères et bornées (hauteur ±4 %, volume 85–100 %)', () => {
  const { A } = client();
  for (const x of [0, 0.5, 0.999]) {
    const v = A.variation(() => x);
    assert.ok(v.pitch >= 0.96 && v.pitch <= 1.04);
    assert.ok(v.gain >= 0.85 && v.gain <= 1);
  }
});

test('clics rapides : écart minimal et au plus 4 voix simultanées ; les sons finis libèrent leur voix', () => {
  const { A, advance } = client({ prefs: { 'dig.audio.sfx': '1' } });
  A.unlock();
  assert.strictEqual(A.hit(pierre), true);
  assert.strictEqual(A.hit(pierre), false, 'deux coups dans la même milliseconde : un seul son');
  let played = 1;
  const gem = { category: 'gemme' };   // sons longs (0,30 s) : les voix s'accumulent
  for (let i = 0; i < 10; i++) { advance(45); if (A.hit(gem)) played++; }
  assert.ok(A._voices.length <= A.MAX_VOICES, 'jamais plus de 4 voix');
  assert.ok(played < 11, 'certains sons omis au-delà de la limite');
  advance(1000);
  assert.strictEqual(A.hit(gem), true, 'voix libérées');
  // 8 coups/s (125 ms) sur de la pierre : tous joués
  let ok = 0;
  for (let i = 0; i < 16; i++) { advance(125); if (A.hit(pierre)) ok++; }
  assert.strictEqual(ok, 16);
});

test('onglet caché : contexte suspendu et aucun son ; retour : reprise ; tout éteindre ferme le contexte', () => {
  const c = client({ prefs: { 'dig.audio.sfx': '1' } });
  c.A.unlock();
  c.ctx.document.visibilityState = 'hidden';
  c.listeners.visibilitychange.forEach(f => f());
  assert.strictEqual(c.stats.suspended, 1);
  c.advance(500);
  assert.strictEqual(c.A.hit(pierre), false);
  c.ctx.document.visibilityState = 'visible';
  c.listeners.visibilitychange.forEach(f => f());
  assert.ok(c.stats.resumed >= 1);
  c.advance(500);
  assert.strictEqual(c.A.hit(pierre), true);
  c.A.setPref('sfx', false);
  assert.strictEqual(c.stats.closed, 1);
  assert.strictEqual(c.A._ctx, null);
  c.advance(500);
  assert.strictEqual(c.A.hit(pierre), false);
});

test('contexte en attente d\'un geste (F5, iOS) : relancé, son omis plutôt que joué en retard', () => {
  const c = client({ prefs: { 'dig.audio.sfx': '1' } });
  c.A.unlock();
  c.A._ctx.state = 'suspended';
  c.A._ctx.resume = () => { c.stats.resumed++; return Promise.resolve(); };   // le navigateur refuse encore
  assert.strictEqual(c.A.hit(pierre), false);
  assert.strictEqual(c.stats.resumed, 1);
});

test('musique : jamais au chargement ; seulement si activée, après un geste ; arrêt à la désactivation', () => {
  const off = client({ prefs: { 'dig.audio.sfx': '1' } });
  off.listeners.pointerdown.forEach(f => f());
  assert.strictEqual(off.A.musicPlaying(), false, 'sons seuls : pas de musique');

  const on = client({ prefs: { 'dig.audio.music': '1' } });
  assert.strictEqual(on.stats.contexts, 0, 'F5 : rien avant un geste');
  assert.strictEqual(on.A.musicPlaying(), false);
  on.listeners.touchend.forEach(f => f());
  assert.strictEqual(on.stats.contexts, 1);
  assert.strictEqual(on.A.musicPlaying(), true);
  assert.ok(on.stats.starts > 0, 'premier accord programmé');
  assert.strictEqual(on.A.hit(pierre), false, 'musique seule : pas de son de pioche');
  on.A.setPref('music', false);
  assert.strictEqual(on.A.musicPlaying(), false);
  assert.strictEqual(on.stats.closed, 1, 'plus rien d\'actif : contexte fermé');
});

test('exemples à écouter : jouent les 5 familles même sons éteints, puis referment le contexte', () => {
  const c = client();
  assert.strictEqual(c.A.preview(), true);
  assert.strictEqual(c.stats.contexts, 1);
  const before = c.stats.starts;
  c.timers.forEach(t => t.fn());
  assert.ok(c.stats.starts > before, 'les cinq familles jouées');
  assert.strictEqual(c.stats.closed, 1, 'sons éteints : contexte refermé après l\'essai');
  assert.strictEqual(c.A.prefs().sfx, false, 'le réglage n\'est pas modifié');
});

test('navigateur sans Web Audio : aucun plantage, message dans Paramètres', () => {
  const c = client({ audio: false, prefs: { 'dig.audio.sfx': '1', 'dig.audio.music': '1' } });
  assert.strictEqual(c.A.hit(pierre), false);
  c.A.unlock();
  assert.strictEqual(c.A.preview(), false);
  assert.ok(c.A.settingsSectionHtml(k => k).includes('audio.unsupported'));
});

test('section Paramètres : deux interrupteurs indépendants décochés par défaut, volumes masqués, bouton d\'essai', () => {
  const { A } = client();
  const html = A.settingsSectionHtml(k => k);
  assert.match(html, /id="opt-sfx"(?! checked)/);
  assert.match(html, /id="opt-music"(?! checked)/);
  assert.ok(html.includes('id="opt-sfx-vol"') && html.includes('id="opt-music-vol"'));
  assert.strictEqual((html.match(/class="settings-audio-vol" hidden/g) || []).length, 2);
  assert.ok(html.includes('btn-audio-try'));
  const on = client({ prefs: { 'dig.audio.sfx': '1', 'dig.audio.sfxVol': '70' } }).A.settingsSectionHtml(k => k);
  assert.match(on, /id="opt-sfx" checked/);
  assert.match(on, /value="70"/);
});

test('branchement : un son par coup validé dans onBlockHit, après la limite de cadence ; jamais par l\'Auto-Dig', () => {
  const main = read('public/js/main.js');
  const hitFn = main.slice(main.indexOf('function onBlockHit('), main.indexOf('function autoDigTick('));
  const autoFn = main.slice(main.indexOf('function autoDigTick('), main.indexOf('function coordsFrom('));
  assert.strictEqual((hitFn.match(/DigAudio\.hit\(/g) || []).length, 1, 'un seul appel');
  assert.ok(hitFn.indexOf('DigAudio.hit(') > hitFn.indexOf('_takeHitToken()'), 'après la limite de cadence (#74)');
  assert.ok(hitFn.indexOf('DigAudio.hit(') > hitFn.indexOf('AntibotGate.blocksManual()'), 'après la vérification anti-bot');
  assert.ok(hitFn.indexOf('DigAudio.hit(') < hitFn.indexOf('handleBlockDestroyed('), 'avant les récompenses');
  assert.ok(!autoFn.includes('DigAudio'), 'Auto-Dig muet');
  assert.ok(!main.slice(main.indexOf('function handleBlockDestroyed(')).split('function onBlockHit(')[0].includes('DigAudio'), 'aucun second son à la destruction');
  assert.ok(main.includes('DigAudio.settingsSectionHtml(t)') && main.includes('DigAudio.bindSettings(container)'));
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/audio.js') > 0 && html.indexOf('js/audio.js') < html.indexOf('js/main.js'));
});

test('aucun fichier son à télécharger ni appel réseau dans le module audio', () => {
  const src = read('public/js/audio.js');
  assert.ok(!/\.(mp3|ogg|wav|m4a|webm)\b/i.test(src));
  assert.ok(!/fetch\(|XMLHttpRequest|new Audio\(/.test(src));
});

test('textes FR/EN/NL/ES complets et italien à jour', () => {
  const store = new Map();
  const ctx = { console, Intl, URLSearchParams, location: { search: '' },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null } };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  const keys = ['title', 'sfx_label', 'sfx_hint', 'music_label', 'music_hint', 'volume', 'try', 'unsupported'];
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    ctx.I18n.setLang(lang);
    for (const k of keys) { const v = ctx.t(`audio.${k}`); assert.ok(v && v !== `audio.${k}`, `${lang} audio.${k}`); }
  }
  const it = JSON.parse(read('i18n/it.json')).entries;
  for (const k of keys) assert.ok(it[`audio.${k}`], `it audio.${k}`);
});
