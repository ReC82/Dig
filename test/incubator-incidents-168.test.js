/**
 * #168 — recette du propriétaire du 25/12/2026 14:47–14:48 : deux incidents résiduels de l'incubateur événementiel.
 *
 *  1. « Trop de tentatives. Réessayez dans 21 s. » à la construction : journal nginx de 14:47 → 10 actions Diglings
 *     (1 placement, 6 « +1 charbon », 3 caresses) en 22 s, puis POST /api/village/build refusé (429). Cause : le village et
 *     les Diglings partageaient le compteur `shop` (10 / min / compte) de la boutique. Désormais : compteurs séparés
 *     `village` (30 / min) et `creatures` (60 / min), boutique inchangée ; une vraie rafale reste refusée (429).
 *  2. « Tu caresses l'œuf… » dans un incubateur VIDE juste construit : message client (variable du module) hérité d'une
 *     caresse dans un autre incubateur. Désormais : message lié à l'ouverture d'incubateur d'où part l'action et à l'œuf
 *     concerné ; vidé à chaque ouverture ; pas recopié dans l'onglet Inventaire. État serveur jamais en cause.
 * Lancer : npm test
 */
'use strict';

const test     = require('node:test');
const assert   = require('node:assert');
const fs       = require('fs');
const path     = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.DIG_TEST_PORT_INCIDENTS_168 || '3297';
const BASE = `http://127.0.0.1:${PORT}`;
const fetch = (url, opts = {}) => globalThis.fetch(url, { signal: AbortSignal.timeout(10000), ...opts });

let dir;
test.before(() => { dir = makeTmpDir('dig-inc168-'); });
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

async function startUp(env = {}) {
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, PORT, SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: path.join(dir, `t-${Date.now()}.sqlite`), DIG_HOLIDAY_GIFT: '0', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.log = '';
  child.stdout.on('data', d => { child.log += d; });
  child.stderr.on('data', d => { child.log += d; });
  child.exited = new Promise(r => child.on('exit', code => r(code)));
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${BASE}/health`); return child; } catch (_) {}
    if (child.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 100));
  }
  child.kill();
  throw new Error(`serveur non démarré :\n${child.log}`);
}
async function stop(child) {
  child.kill();
  const t = setTimeout(() => child.kill('SIGKILL'), 5000);
  await child.exited;
  clearTimeout(t);
}

test('limiteurs : village et Diglings ne partagent plus le compteur de la boutique, rafale toujours refusée', async () => {
  const srv = await startUp();
  try {
    const r0 = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'inc168', email: 'inc168@example.invalid', password: 'secret123' }) });
    assert.strictEqual(r0.status, 200);
    const cookie = r0.headers.get('set-cookie').split(';')[0];
    const post = (url, body = {}) => fetch(`${BASE}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });

    // Scène du 25/12 14:47 : 1 placement + 6 charbon + 3 caresses (10 actions Diglings en < 1 min)…
    const scene = ['incubate', 'fuel', 'fuel', 'fuel', 'fuel', 'fuel', 'fuel', 'care', 'care', 'care'];
    for (const k of scene) {
      const r = await post(`/api/creatures/${k}`, { eggUuid: 'absent', requestId: `r-${k}-${Math.random()}` });
      assert.notStrictEqual(r.status, 429, `creatures/${k}`);
    }
    // … puis la construction : plus jamais « Trop de tentatives » (le refus éventuel est métier, pas un 429)
    const b = await post('/api/village/build', { type: 'incubateur_evenement', x: 8, y: 12, requestId: 'b1' });
    assert.notStrictEqual(b.status, 429, 'village/build après 10 actions Diglings');
    // La boutique garde son propre plafond de 10 / min, intact
    for (let i = 0; i < 10; i++) assert.notStrictEqual((await post('/api/shop/materials/buy', { item: 'x', qty: 1, requestId: `s${i}` })).status, 429, `boutique ${i + 1}`);
    assert.strictEqual((await post('/api/shop/materials/buy', { item: 'x', qty: 1, requestId: 's11' })).status, 429, 'boutique : 11e achat refusé');
    // Les compteurs village / Diglings ne sont pas consommés par la boutique
    assert.notStrictEqual((await post('/api/village/build', { type: 'x', x: 0, y: 0, requestId: 'b2' })).status, 429);

    // Rafale anormale toujours refusée : Diglings au-delà de 60 / min, village au-delà de 30 / min (message + Retry-After)
    let st = 0;
    for (let i = scene.length; i < 60; i++) { st = (await post('/api/creatures/care', { eggUuid: 'absent', requestId: `c${i}` })).status; assert.notStrictEqual(st, 429, `Diglings ${i + 1}`); }
    const c61 = await post('/api/creatures/care', { eggUuid: 'absent', requestId: 'c61' });
    assert.strictEqual(c61.status, 429, 'Diglings : 61e action refusée');
    const j = await c61.json();
    assert.ok(j.retryAfter >= 1 && j.retryAfter <= 60 && Number(c61.headers.get('retry-after')) === j.retryAfter, JSON.stringify(j));
    for (let i = 2; i < 30; i++) assert.notStrictEqual((await post('/api/village/move', { buildingId: 1, x: 0, y: 0, requestId: `m${i}` })).status, 429, `village ${i + 1}`);
    assert.strictEqual((await post('/api/village/move', { buildingId: 1, x: 0, y: 0, requestId: 'm31' })).status, 429, 'village : 31e action refusée');
  } finally { await stop(srv); }
});

test('limiteurs : réglables par variable d\'environnement et neutres avec RATE_LIMIT=off', () => {
  const { createRateLimiters } = require('../server/rateLimits');
  const off = createRateLimiters({ RATE_LIMIT: 'off' });
  assert.strictEqual(typeof off.village, 'function');
  assert.strictEqual(typeof off.creatures, 'function');
  const on = createRateLimiters({ RATE_VILLAGE_MAX: '5', RATE_CREATURES_MAX: '7' });
  assert.ok(on.village !== on.shop && on.creatures !== on.shop && on.village !== on.creatures);
  const src = fs.readFileSync(path.join(ROOT, 'server/villageRoutes.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'server/creatureRoutes.js'), 'utf8');
  assert.match(src, /app\.post\(path, limit\.village/);
  assert.match(src, /app\.post\(path, limit\.creatures/);
});

// ── Client : message de caresse limité à l'incubateur et à l'œuf concernés ──────────────────────────────────────────

/** Mini DOM suffisant pour le rendu de l'incubateur (creatures.js n'utilise que createElement / classes / requêtes). */
function fakeDom() {
  class Node {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.className = ''; this._text = ''; this.attrs = {}; this.style = {}; this.disabled = false; this.dataset = {}; this.parentNode = null; this.isConnected = true; this.listeners = {}; }
    get classList() {
      const self = this;
      const list = () => self.className.split(/\s+/).filter(Boolean);
      return { add: (...c) => { self.className = [...new Set([...list(), ...c])].join(' '); }, remove: (...c) => { self.className = list().filter(x => !c.includes(x)).join(' '); },
        toggle: (c, on) => { const has = list().includes(c); const want = on === undefined ? !has : !!on; if (want && !has) self.classList.add(c); if (!want && has) self.classList.remove(c); return want; },
        contains: c => list().includes(c) };
    }
    set textContent(v) { this._text = String(v); if (v === '') this.children = []; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    appendChild(c) { if (c) { c.parentNode = this; this.children.push(c); } return c; }
    append(...cs) { cs.forEach(c => this.appendChild(typeof c === 'string' ? Object.assign(new Node('#text'), { _text: c }) : c)); }
    prepend(c) { this.children.unshift(c); }
    replaceWith() {} remove() {} insertBefore(c) { this.appendChild(c); }
    setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
    click() { (this.listeners.click || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); }
    _all() { return this.children.flatMap(c => [c, ...c._all()]); }
    _match(sel) {
      return sel.split(',').some(s => {
        const last = s.trim().split(/\s+|>/).filter(Boolean).pop();
        const m = last.match(/^([a-z]*)((?:\.[\w-]+)*)/i);
        const tag = m[1], classes = (m[2] || '').split('.').filter(Boolean);
        return (!tag || this.tagName === tag.toUpperCase()) && classes.every(c => this.classList.contains(c));
      });
    }
    querySelector(sel) { return this._all().find(n => n._match(sel)) || null; }
    querySelectorAll(sel) { return this._all().filter(n => n._match(sel)); }
  }
  return { createElement: t => new Node(t), createTextNode: t => Object.assign(new Node('#text'), { _text: t }), Node };
}

test('client : incubateur vide = aucun « Tu caresses l\'œuf », caresse réelle affichée seulement dans son incubateur', async () => {
  const dom = fakeDom();
  global.document = dom;
  global.window = global;
  global.matchMedia = () => ({ matches: true, addEventListener() {} });
  delete require.cache[require.resolve('../public/js/creatures.js')];
  const C = require('../public/js/creatures.js');
  const now = Date.now();
  const egg = { uuid: 'e1', serial: 1, editionId: 'noel_2026', eggClass: 'event', names: { fr: 'Œuf de Noël' }, rarity: 'epic', species: { id: 'givrelutin', names: { fr: 'Niviko' } },
    incubation: { buildingId: 1, durationMs: 7_200_000, progressMs: 60_000, progress: 0.01, speed: 1, timeScale: 1, fuel: 2, fuelMax: 4, fuelPerHour: 1, fuelRealMsLeft: 7_200_000,
      careDueAt: new Date(now + 86_400_000).toISOString(), careMode: 'pause', ready: false, heating: true } };
  const state = () => ({ nowMs: Date.now(), eggs: [JSON.parse(JSON.stringify(egg))], creatures: [], fuelStock: 10, rules: { timeScale: 1 },
    incubators: [{ id: 1, eggClass: 'event', free: false }, { id: 2, eggClass: 'event', free: true }], placeable: [] });
  const calls = [];
  const api = async (method, url, body) => {
    calls.push(`${method} ${url.split('?')[0]}`);   // `?compact=1` (#252) : format de réponse, même route
    if (method === 'GET') return { ok: true, status: 200, data: state() };
    if (url.split('?')[0] === '/api/creatures/care') return { ok: true, status: 200, data: { ok: true, creatures: state() } };
    return { ok: false, status: 429, data: { error: 'Trop de tentatives. Réessayez dans 21 s.', retryAfter: 21 } };
  };
  const has = (box, re) => re.test(box.textContent);
  try {

  // 1. Caresse réelle dans l'incubateur n° 1 → message + cœurs, uniquement là
  const boxA = dom.createElement('div');
  await C.mountIncubator(boxA, { buildingId: 1, apiFn: api });
  assert.ok(!has(boxA, /caresses/), 'ouverture : aucun message de caresse');
  const pet = boxA.querySelector('.cri-pet');
  assert.ok(pet, 'bouton Caresser présent');
  pet.click();
  await new Promise(r => setTimeout(r, 20));
  assert.ok(has(boxA, /Tu caresses l'œuf/), 'caresse réussie : retour visible dans CET incubateur');
  assert.ok(boxA.querySelector('.cri-hearts').classList.contains('is-on'), 'cœurs animés');
  assert.ok(calls.includes('POST /api/creatures/care'));

  // 2. Ouverture de l'incubateur n° 2 (vide, juste construit) → aucun message hérité, placement normal
  const boxB = dom.createElement('div');
  await C.mountIncubator(boxB, { buildingId: 2, apiFn: api });
  assert.ok(!has(boxB, /caresses|caress|frémit/), 'incubateur vide : aucun message de caresse fantôme');
  assert.ok(!boxB.querySelector('.cri-gauges'), 'incubateur vide : pas de jauges de soin');

  // 3. Retour dans l'incubateur n° 1 → nouvelle ouverture, message non rejoué
  const boxA2 = dom.createElement('div');
  await C.mountIncubator(boxA2, { buildingId: 1, apiFn: api });
  assert.ok(!has(boxA2, /caresses/), 'réouverture : pas de message rejoué');
  assert.ok(!boxA2.querySelector('.cri-hearts').classList.contains('is-on'));

  // 4. Onglet Inventaire : le message d'un incubateur n'y est pas recopié
  boxA2.querySelector('.cri-pet').click();
  await new Promise(r => setTimeout(r, 20));
  assert.ok(has(boxA2, /Tu caresses l'œuf/));
  C._set({ ...state(), eggs: [] });   // vue Inventaire minimale (même module, même message en mémoire)
  const pane = C.paneSpecial();
  assert.ok(!has(pane, /Tu caresses l'œuf/), 'onglet Inventaire : pas de message hérité');

  // 5. Plafond anti-rafale : message traduit avec le délai, pas le texte brut du serveur
  const api429 = async (method) => method === 'GET' ? { ok: true, status: 200, data: state() } : { ok: false, status: 429, data: { error: 'Trop de tentatives. Réessayez dans 21 s.', retryAfter: 21 } };
  const boxC = dom.createElement('div');
  await C.mountIncubator(boxC, { buildingId: 1, apiFn: api429 });
  boxC.querySelector('.cri-pet').click();
  await new Promise(r => setTimeout(r, 20));
  assert.ok(has(boxC, /Trop d'actions d'affilée : réessaie dans 21 s\./), boxC.textContent.slice(0, 200));
  } finally { C.stopIncubator(); }
});

test('client : message anti-rafale traduit FR/EN/NL/ES (village + Diglings), confirmation du village conservée', () => {
  const C = require('../public/js/creatures.js');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.match(C._txt[l].e_rate || '', /\{s\}/, `creatures ${l}`);
  const v = fs.readFileSync(path.join(ROOT, 'public/js/village.js'), 'utf8');
  assert.strictEqual((v.match(/e_rate: '/g) || []).length, 4, 'village : e_rate dans les 4 langues');
  // 429 : la confirmation reste ouverte (même clé de requête) au lieu d'être effacée
  const i = v.indexOf('if (r.status === 429)');
  assert.ok(i > 0 && i < v.indexOf('_pending = null; _confirm = null;\n    const code = d.code;'), 'branche 429 avant l\'effacement de la confirmation');
});
