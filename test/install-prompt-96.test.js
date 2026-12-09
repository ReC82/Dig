/**
 * Installer Dig sur l'écran d'accueil (ticket #96) :
 *  - réglages admin (seuil en blocs, délai « Plus tard ») validés et transmis au jeu ;
 *  - DigInstall : smartphone seulement, jamais si installé/standalone, une fois par visite, délai après
 *    refus, « Ne plus me le proposer » définitif, bouton natif SEULEMENT avec beforeinstallprompt,
 *    instructions par navigateur sinon, appinstalled mémorisé, entrée permanente dans l'Aide ;
 *  - coordination avec le rappel d'inscription #95 (DigGuest.settled) et câblage dans main.js.
 * Serveur de test sur un port dédié, base temporaire (hors server/data/), jamais la production.
 * Lancer : npm test
 */

'use strict';

const test      = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert    = require('node:assert');
const crypto    = require('crypto');
const fs        = require('fs');
const os        = require('os');
const path      = require('path');
const vm        = require('vm');
const { spawn } = require('child_process');

const ROOT  = path.join(__dirname, '..');
const PORT  = process.env.DIG_TEST_PORT_INSTALL || '3196';
const BASE  = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');
const read  = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DAY   = 86_400_000;

const UA = {
  iphone:  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad:    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  fbIos:   'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0]',
  pc:      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
};

let dir, server;

const call = async (method, url, body, headers = {}) => {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const admin = (method, url, body) => call(method, url, body, { Authorization: `Bearer ${ADMIN}` });

test.before(async () => {
  dir = makeTmpDir('dig-install-96-');
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: path.join(dir, 'install-96.sqlite'),
      ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', d => { log += d; });
  server.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 150; i++) {
    try { await fetch(`${BASE}/api/version`); return; } catch (_) {}
    if (server.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`Serveur de test non démarré :\n${log}`);
});

test.after(() => {
  if (server) server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

// ── Serveur ───────────────────────────────────────────────────────────────────

test('réglages admin de l\'invitation : défauts 30 blocs / 7 jours, bornes vérifiées, valeurs transmises au jeu', async () => {
  let cur = await call('GET', '/api/seasons/current');
  assert.deepStrictEqual(cur.body.config.installPrompt, { firstBlocks: 30, snoozeDays: 7 });
  for (const [key, value] of [['install_prompt_blocks', '-1'], ['install_prompt_blocks', 'abc'], ['install_prompt_blocks', '100001'],
    ['install_prompt_snooze_days', '0'], ['install_prompt_snooze_days', '366'], ['install_prompt_snooze_days', '2.5']]) {
    assert.strictEqual((await admin('PUT', '/api/admin/config', { key, value })).status, 400, `${key}=${value}`);
  }
  assert.strictEqual((await admin('PUT', '/api/admin/config', { key: 'install_prompt_blocks', value: '50' })).status, 200);
  assert.strictEqual((await admin('PUT', '/api/admin/config', { key: 'install_prompt_snooze_days', value: '14' })).status, 200);
  cur = await call('GET', '/api/seasons/current');
  assert.deepStrictEqual(cur.body.config.installPrompt, { firstBlocks: 50, snoozeDays: 14 });
  assert.strictEqual((await admin('PUT', '/api/admin/config', { key: 'install_prompt_blocks', value: '0' })).status, 200);
  cur = await call('GET', '/api/seasons/current');
  assert.strictEqual(cur.body.config.installPrompt.firstBlocks, 0, '0 = jamais');
  await admin('PUT', '/api/admin/config', { key: 'install_prompt_blocks', value: '30' });
  await admin('PUT', '/api/admin/config', { key: 'install_prompt_snooze_days', value: '7' });
});

// ── Navigateur : DigInstall ───────────────────────────────────────────────────

/** DOM minimal : la carte est créée par le module (document.createElement). */
function fakeDom() {
  const byId = new Map();
  const mk = tag => {
    const el = {
      tagName: tag, id: '', hidden: false, dataset: {}, attrs: {}, listeners: {}, isConnected: true, _html: '',
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      get innerHTML() { return this._html; }, set innerHTML(v) { this._html = v; },
      querySelector: () => null, contains: () => false, focus() {},
    };
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: mk,
    body: { appendChild(el) { byId.set(el.id, el); } },
    getElementById: id => byId.get(id) ?? null,
  };
  return { doc, card: () => byId.get('install-card') };
}

function loadInstall({ ua = UA.android, standalone = false, store = new Map(), canShow = () => true } = {}) {
  const { doc, card } = fakeDom();
  const winListeners = {};
  const toasts = [];
  const nav = { userAgent: ua, maxTouchPoints: /Macintosh/.test(ua) ? 5 : 0, standalone: false };
  const ctx = {
    console, document: doc, navigator: nav,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    t: k => (k.startsWith('install.steps_') && k !== 'install.steps_lead' ? `${k}-1|${k}-2|${k}-3` : k), escapeHtml: s => String(s),
    I18n: { onLangChange() {} },
  };
  ctx.window = {
    navigator: nav,
    matchMedia: q => ({ matches: standalone && q === '(display-mode: standalone)' }),
    addEventListener: (type, fn) => { winListeners[type] = fn; },
  };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/installPrompt.js')}\nthis.DigInstall = DigInstall;`, ctx);
  const I = ctx.DigInstall;
  I.init();
  I.hooks({ canShow, toast: m => toasts.push(m) });
  const state = () => JSON.parse(store.get(I.KEY) || '{}');
  const click = act => card().listeners.click({ target: { closest: () => ({ dataset: { install: act } }) } });
  /** Faux événement beforeinstallprompt (Chrome Android). */
  const fireBip = (outcome = 'accepted') => {
    const ev = { prevented: false, prompted: 0, preventDefault() { this.prevented = true; },
      prompt() { this.prompted++; return Promise.resolve(); }, userChoice: Promise.resolve({ outcome }) };
    winListeners.beforeinstallprompt(ev);
    return ev;
  };
  return { I, store, card, state, click, fireBip, winListeners, toasts };
}

/** Casse `n` blocs (compteur total `from`+i) ; renvoie true si l'invitation s'est ouverte. */
function mine(I, from, n) {
  let opened = false;
  for (let i = 1; i <= n; i++) opened = I.onBlock(from + i) || opened;
  return opened;
}

test('DigInstall : plateforme détectée pour les instructions (iPhone, iPad, Android, Samsung, navigateur intégré, PC)', () => {
  const { I } = loadInstall();
  const p = (ua, touch = 0) => I.platform({ userAgent: ua, maxTouchPoints: touch });
  assert.strictEqual(p(UA.iphone), 'ios');
  assert.strictEqual(p(UA.ipad, 5), 'ios', 'iPadOS se présente comme un Mac tactile');
  assert.strictEqual(p(UA.ipad, 0), 'desktop', 'vrai Mac : pas de proposition');
  assert.strictEqual(p(UA.android), 'android');
  assert.strictEqual(p(UA.samsung), 'samsung');
  assert.strictEqual(p(UA.fbIos), 'inapp');
  assert.strictEqual(p(UA.pc), 'desktop');
  for (const k of ['ios', 'android', 'samsung', 'inapp', 'desktop']) assert.ok(I.stepsKey(k), k);
});

test('DigInstall : smartphone, seuil de 30 blocs, 3 blocs minimum dans la visite, une seule fois par visite', () => {
  const { I, card, state, click } = loadInstall();
  assert.strictEqual(mine(I, 0, 29), false, 'sous le seuil');
  assert.strictEqual(I.onBlock(30), true);
  assert.strictEqual(card().hidden, false);
  assert.strictEqual(card().attrs['aria-modal'], 'false', 'carte non bloquante');
  assert.strictEqual(card().dataset.native, '0');
  assert.doesNotMatch(card().innerHTML, /install\.steps_android-1/, 'carte compacte : le bloc reste visible');
  assert.doesNotMatch(card().innerHTML, /data-install="native"/, 'jamais de bouton natif sans beforeinstallprompt');
  assert.match(card().innerHTML, /data-install="steps"[^>]*>install\.btn_how/);
  click('steps');
  assert.match(card().innerHTML, /install\.steps_android-1.*install\.steps_android-3/s, 'Android sans prompt natif : instructions');
  assert.doesNotMatch(card().innerHTML, /data-install="steps"/);
  assert.strictEqual(card().hidden, false);
  assert.match(card().innerHTML, /install\.btn_later/);
  assert.match(card().innerHTML, /install\.btn_never/);
  // Proposition comptée dès l'affichage (F5 = même délai que « Plus tard »)
  assert.ok(state().snoozeUntil > Date.now() + 6 * DAY);
  I.hide();
  assert.strictEqual(mine(I, 30, 50), false, 'une seule fois par visite');

  // Vétéran qui recharge la page : jamais au tout premier bloc
  const v = loadInstall();
  assert.strictEqual(v.I.onBlock(5000), false);
  assert.strictEqual(v.I.onBlock(5001), false);
  assert.strictEqual(v.I.onBlock(5002), true);
});

test('DigInstall : jamais sur PC, dans l\'application installée, après « Ne plus me le proposer » ou appinstalled', () => {
  assert.strictEqual(mine(loadInstall({ ua: UA.pc }).I, 100, 20), false, 'PC : pas d\'invitation mobile');
  const sa = loadInstall({ standalone: true });
  assert.strictEqual(mine(sa.I, 100, 20), false, 'lancé depuis l\'écran d\'accueil');
  assert.ok(sa.state().installed, 'mémorisé : le navigateur ne le reproposera pas');
  assert.strictEqual(sa.I.helpAvailable(), false, 'entrée Aide masquée dans l\'application');

  const n = loadInstall();
  assert.strictEqual(mine(n.I, 100, 3), true);
  n.click('never');
  assert.strictEqual(n.card().hidden, true);
  assert.strictEqual(n.state().never, true);
  const again = loadInstall({ store: n.store });
  assert.strictEqual(mine(again.I, 200, 20), false, 'refus définitif sur l\'appareil');
  assert.strictEqual(again.I.helpAvailable(), true, 'chemin permanent conservé dans l\'Aide');

  const inst = loadInstall();
  inst.winListeners.appinstalled();
  assert.ok(inst.state().installed);
  assert.deepStrictEqual(inst.toasts, ['install.installed_toast']);
  assert.strictEqual(mine(inst.I, 100, 20), false);
});

test('DigInstall : « Plus tard » / ✕ / Échap → reproposé seulement après le délai (7 jours par défaut, réglable)', () => {
  const a = loadInstall();
  a.I.configure({ firstBlocks: 30, snoozeDays: 3 });
  assert.strictEqual(mine(a.I, 100, 3), true);
  a.click('later');
  assert.strictEqual(a.card().hidden, true);
  const until = a.state().snoozeUntil;
  assert.ok(until > Date.now() + 2.9 * DAY && until < Date.now() + 3.1 * DAY);
  const b = loadInstall({ store: a.store });
  assert.strictEqual(mine(b.I, 200, 10), false, 'rechargement : toujours en pause');
  assert.strictEqual(b.I.due(300, { state: b.state(), now: until + 1, sessionBlocks: 10, shown: false }), true, 'délai écoulé');
  // Échap = « Plus tard »
  const c = loadInstall();
  assert.strictEqual(mine(c.I, 100, 3), true);
  c.card().listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.strictEqual(c.card().hidden, true);
  assert.ok(!c.state().never);
  // Seuil 0 = jamais ; valeurs invalides → défauts
  c.I.configure({ firstBlocks: 0, snoozeDays: 7 });
  assert.strictEqual(c.I.due(1e6, { state: {}, sessionBlocks: 10, shown: false }), false);
  c.I.configure({ firstBlocks: -1, snoozeDays: 999 });
  assert.strictEqual(c.I.due(29, { state: {}, sessionBlocks: 10, shown: false }), false);
  assert.strictEqual(c.I.due(30, { state: {}, sessionBlocks: 10, shown: false }), true);
});

test('DigInstall : jamais affichée quand le jeu ne le permet pas (fenêtre, tutoriel, rappel #95) — retentée au bloc suivant', () => {
  let allow = false;
  const { I, card, store } = loadInstall({ canShow: () => allow });
  assert.strictEqual(mine(I, 100, 10), false);
  assert.strictEqual(store.has(I.KEY), false, 'rien de consommé tant que non affichée');
  allow = true;
  assert.strictEqual(I.onBlock(111), true);
  assert.strictEqual(card().hidden, false);
});

test('DigInstall : vrai prompt natif → bouton « Installer Dig », prompt() au clic, userChoice respecté, jamais d\'installation affirmée', async () => {
  const a = loadInstall();
  const ev = a.fireBip('accepted');
  assert.strictEqual(ev.prevented, true, 'mini-barre automatique du navigateur remplacée par l\'invitation au bon moment');
  assert.strictEqual(a.I.hasNativePrompt(), true);
  assert.strictEqual(mine(a.I, 100, 3), true);
  assert.strictEqual(a.card().dataset.native, '1');
  assert.match(a.card().innerHTML, /data-install="native"[^>]*>install\.btn_install/);
  assert.doesNotMatch(a.card().innerHTML, /install\.steps_android-1/);
  a.click('native');
  await new Promise(r => setTimeout(r, 10));
  assert.strictEqual(ev.prompted, 1);
  assert.strictEqual(a.card().hidden, true);
  assert.ok(a.state().accepted);
  assert.ok(!a.state().installed, 'installée seulement à l\'événement appinstalled');
  assert.deepStrictEqual(a.toasts, []);
  assert.strictEqual(a.I.hasNativePrompt(), false, 'un prompt ne sert qu\'une fois');

  const d = loadInstall();
  d.fireBip('dismissed');
  d.I.openManual();
  d.click('native');
  await new Promise(r => setTimeout(r, 10));
  assert.ok(d.state().snoozeUntil > Date.now(), 'refus du prompt natif = « Plus tard »');
  assert.ok(!d.state().installed && !d.state().accepted);
});

test('DigInstall : entrée permanente de l\'Aide (instructions sur iPhone, bouton natif sur PC seulement si disponible)', () => {
  const ios = loadInstall({ ua: UA.iphone });
  assert.match(ios.I.helpEntryHtml(), /data-install-help/);
  let closed = 0;
  assert.strictEqual(ios.I.onHelpClick({ target: { closest: () => ({}) } }, () => closed++), true);
  assert.strictEqual(closed, 1);
  assert.strictEqual(ios.card().hidden, false);
  assert.strictEqual(ios.card().dataset.mode, 'manual');
  assert.match(ios.card().innerHTML, /install\.steps_ios-1.*install\.steps_ios-3/s);
  assert.doesNotMatch(ios.card().innerHTML, /data-install="native"/, 'iOS : aucune API d\'installation inventée');
  assert.doesNotMatch(ios.card().innerHTML, /install\.btn_never/, 'depuis l\'Aide : simple « Fermer »');
  ios.click('close');
  assert.strictEqual(ios.card().hidden, true);
  assert.deepStrictEqual(ios.state(), {}, 'fermer depuis l\'Aide ne change pas la règle de l\'invitation');

  const pc = loadInstall({ ua: UA.pc });
  assert.strictEqual(pc.I.helpEntryHtml(), '', 'PC sans prompt natif : rien');
  pc.fireBip();
  assert.match(pc.I.helpEntryHtml(), /data-install-help/, 'PC avec prompt natif : entrée proposée');
});

// ── Coordination avec le rappel d'inscription (#95) ──────────────────────────

test('DigGuest.settled : l\'invité voit d\'abord « Sauvegardez votre progression », l\'installation seulement à une visite suivante', () => {
  const store = new Map();
  const ctx = {
    console, document: { getElementById: () => null },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
  };
  vm.createContext(ctx);
  vm.runInContext(`${read('public/js/guestProgress.js')}\nthis.DigGuest = DigGuest;`, ctx);
  const G = ctx.DigGuest;
  const now = Date.now();
  assert.strictEqual(G.settled(40, now), false, 'rappel jamais montré : il passe d\'abord');
  store.set(G.REMIND_KEY, JSON.stringify({ atBlocks: 20, shown: 1, at: now + 5 }));
  assert.strictEqual(G.settled(40, now), false, 'rappel montré pendant cette visite : pas d\'empilement');
  store.set(G.REMIND_KEY, JSON.stringify({ atBlocks: 20, shown: 1, at: now - DAY }));
  assert.strictEqual(G.settled(40, now), true, 'visite suivante, rappel pas encore de nouveau dû');
  assert.strictEqual(G.settled(80, now), false, 'rappel de nouveau dû : il reste prioritaire');
  G.configure({ firstBlocks: 0, everyBlocks: 60 });
  store.clear();
  assert.strictEqual(G.settled(5, now), true, 'rappel désactivé par l\'admin');
});

test('main.js / Aide / page : invitation câblée sur les blocs cassés, cachée hors minage et derrière le rappel #95', () => {
  const main = read('public/js/main.js');
  assert.match(main, /DigInstall\.configure\(data\.config\?\.installPrompt\)/);
  assert.match(main, /if \(destroyed\) _installPromptSoon\(\);/);
  assert.match(main, /DigGuest\.onBlock\(_localSaveData\(\)\)\) DigInstall\.hide\(\)/, 'rappel #95 ouvert → carte fermée');
  const canShow = main.slice(main.indexOf('function _installPromptCanShow'), main.indexOf('function _installPromptSoon'));
  for (const re of [/isViewActive\('dig'\)/, /DigGuest\.isOpen\(\)/, /DigTutorial\.isActive\(\)/, /aria-modal="true"/, /DigGuest\.settled\(/]) {
    assert.match(canShow, re);
  }
  assert.match(main, /if \(viewId !== 'dig' && typeof DigInstall !== 'undefined'\) DigInstall\.hide\(\)/);
  assert.match(read('public/js/help.js'), /DigInstall\.helpEntryHtml\(\)/);
  const html = read('public/index.html');
  assert.ok(html.indexOf('js/installPrompt.js') > html.indexOf('js/guestProgress.js') && html.indexOf('js/installPrompt.js') < html.indexOf('js/main.js'));
  // Sous les fenêtres modales (900+), au-dessus de la barre du bas, zones tactiles ≥ 44 px
  const css = read('public/css/style.css');
  const block = css.slice(css.indexOf('#install-card {'), css.indexOf('#install-card[hidden]'));
  assert.match(block, /z-index: 850/);
  assert.match(block, /var\(--nav-h\)/);
  assert.match(css, /#install-card \.install-close \{[^}]*width: 44px; height: 44px/);
});

test('textes : FR/EN/NL/ES complets et italien à jour pour l\'invitation', () => {
  const ctx = { console, Intl, URLSearchParams, location: { search: '' },
    localStorage: { getItem: () => null, setItem() {} },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}) } };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n;`, ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  const keys = ['title', 'text', 'btn_how', 'steps_lead', 'steps_ios', 'steps_android', 'steps_samsung', 'steps_inapp', 'steps_desktop', 'note',
    'btn_install', 'btn_later', 'btn_never', 'btn_close', 'installed_toast', 'help_title', 'help_text', 'help_btn'];
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) {
    for (const k of keys) assert.ok(ctx.I18n.has(`install.${k}`, lang), `${lang} install.${k}`);
  }
  // Texte demandé par le propriétaire
  const fr = read('public/js/i18n.js');
  assert.match(fr, /title: "Installez Dig sur votre téléphone"/);
  assert.match(fr, /text: "Lancez le jeu directement depuis l’écran d’accueil, sans rechercher le site\."/);
  assert.match(fr, /btn_install: "Installer Dig"/);
  assert.match(fr, /steps_ios: "Touchez Partager[^"]*Sur l’écran d’accueil[^"]*Ajouter/);
});
