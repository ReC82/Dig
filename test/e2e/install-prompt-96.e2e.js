/**
 * Essai navigateur #96 — invitation « Installer Dig » sur smartphone.
 *  A. Android 390×844, invité : rappel d'inscription #95 d'abord, AUCUNE invitation dans la même visite ;
 *     visite suivante → carte non bloquante avec instructions Android (pas de bouton natif sans prompt),
 *     au-dessus de la barre du bas ; « Plus tard » → rien après F5.
 *  B. iPhone 320×568, compte : invitation au seuil, instructions Safari, « Ne plus me le proposer »
 *     définitif ; entrée permanente dans l'Aide (instructions, « Fermer »).
 *  C. Android 430×932 en anglais, prompt natif simulé (beforeinstallprompt) : bouton « Install Dig »,
 *     prompt() au clic, toast seulement après appinstalled.
 *  D. Application déjà installée (display-mode standalone) : ni invitation ni entrée dans l'Aide.
 *  E. Ordinateur 1280×900 : jamais d'invitation mobile.
 * Hors `npm test` (navigateur requis). Serveur de test seulement (jamais la production).
 *
 * Lancer :
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   ADMIN=<secret> OUT=/tmp/dossier node test/e2e/install-prompt-96.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, ADMIN = process.env.ADMIN, OUT = process.env.OUT || '/tmp';
const H = { Authorization: `Bearer ${ADMIN}`, 'Content-Type': 'application/json' };
const log = (...a) => console.log('✓', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
const GUEST_FIRST = 4, INSTALL_FIRST = 6;

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  iphone:  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
};

async function api(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  assert.ok(res.ok, `${method} ${path} → ${res.status}`);
  return res.json();
}

async function newContext(b, w, h, { ua, init, lang = 'fr' } = {}) {
  const mobile = w < 600;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, ...(ua ? { userAgent: ua } : {}) });
  if (init) await ctx.addInitScript(init);
  return { ctx, mobile, lang };
}

async function open(C, url = '/') {
  const p = C.p || await C.ctx.newPage();
  if (!C.p) p.on('pageerror', e => errors.push(e.message));
  C.p = p;
  await p.goto(BASE + url);
  const lp = await p.$(`.lang-pick-btn[data-lang="${C.lang}"]`);
  if (lp) await lp.click();
  await p.waitForSelector('#block-name:not(:empty)', { state: 'attached' });
  await p.evaluate(() => switchView('dig'));
  await sleep(600);
  const skip = await p.$('#tuto-card button:has-text("Passer"), #tuto-card button:has-text("Skip")');
  if (skip) { await skip.click(); await sleep(200); }
  return p;
}

const cardOpen = p => p.evaluate(() => { const c = document.getElementById('install-card'); return !!c && !c.hidden; });

/** Mine `n` blocs de plus (s'arrête si `stopOn` devient vrai) ; coffres ramassés au passage. */
async function mine(C, n, stopOn = async () => false) {
  const p = C.p;
  const target = (await p.evaluate(() => GameState.stats.blocksDestroyed)) + n;
  for (let i = 0; i < 900; i++) {
    if (await stopOn()) return true;
    const st = await p.evaluate(() => ({ b: GameState.stats.blocksDestroyed, chest: !document.getElementById('chest-modal').hidden }));
    if (st.chest) { await p.click('#btn-collect-chest'); await sleep(250); continue; }
    if (st.b >= target) { await sleep(1500); return stopOn(); }   // laisse passer la vérification différée (1,2 s)
    const position = { x: 25 + Math.random() * 70, y: 25 + Math.random() * 70 };
    await (C.mobile ? p.tap('#block', { timeout: 1500, position }) : p.click('#block', { timeout: 1500, position })).catch(() => {});
    await sleep(140 + Math.random() * 160);
  }
  const diag = await p.evaluate(() => ({ blocks: GameState.stats.blocksDestroyed, anim: blockAnimating, disabled: Save.disabled,
    dialogs: [...document.querySelectorAll('[role="dialog"]')].filter(d => !d.hidden && d.getClientRects().length).map(d => d.id || d.className),
    charges: GameState.pickaxe, view: document.querySelector('.view.active')?.id }));
  throw new Error(`minage trop long ${JSON.stringify(diag)}`);
}

async function register(p, name) {
  const r = await p.evaluate(async n => (await _apiFetch('POST', '/api/register', { username: n, email: `${n}@example.com`, password: 'motdepasse96' })).ok, name);
  assert.ok(r, 'inscription');
}

/** Carte visible, dans l'écran, au-dessus de la barre du bas, zones tactiles ≥ 44 px. */
async function checkLayout(p, w, h) {
  await sleep(400);   // fin de l'animation d'apparition
  const g = await p.evaluate(() => {
    const r = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height }; };
    const card = document.getElementById('install-card');
    return { card: r(card), nav: r(document.getElementById('bottom-nav')), block: r(document.getElementById('block')),
      buttons: [...card.querySelectorAll('button')].map(r) };
  });
  assert.ok(g.card.l >= 0 && g.card.r <= w && g.card.t >= 0, `carte dans l'écran ${JSON.stringify(g.card)}`);
  assert.ok(g.card.b <= g.nav.t + 0.5, `carte au-dessus de la barre du bas ${JSON.stringify(g)}`);
  for (const b of g.buttons) assert.ok(b.h >= 44, `bouton ≥ 44 px (${b.h})`);
  return g;
}

(async () => {
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: String(GUEST_FIRST) });
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_every', value: '100' });
  await api('PUT', '/api/admin/config', { key: 'install_prompt_blocks', value: String(INSTALL_FIRST) });
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const stamp = Date.now().toString(36).slice(-4);

  // ── A. Android 390×844, invité ────────────────────────────────────────────
  {
    const C = await newContext(b, 390, 844, { ua: UA.android });
    const p = await open(C);
    const guestOpen = () => p.evaluate(() => !document.getElementById('guest-modal').hidden);
    assert.ok(await mine(C, GUEST_FIRST + 2, guestOpen), 'rappel #95 au seuil');
    assert.strictEqual(await cardOpen(p), false, 'jamais les deux ensemble');
    await p.click('#btn-guest-secondary');
    await mine(C, INSTALL_FIRST + 4);
    assert.strictEqual(await cardOpen(p), false, 'invité : pas d\'invitation dans la visite du rappel');
    log('A 390 Android invité : rappel d\'inscription d\'abord, aucune invitation d\'installation dans la même visite');

    await open(C);   // visite suivante
    assert.ok(await mine(C, 6, () => cardOpen(p)), 'invitation à la visite suivante');
    const txt = await p.textContent('#install-card');
    assert.match(txt, /Installez Dig sur votre téléphone/);
    assert.match(txt, /Lancez le jeu directement depuis l’écran d’accueil, sans rechercher le site\./);
    assert.doesNotMatch(txt, /Ouvrez le menu ⋮ du navigateur/, 'compacte d\'abord');
    assert.match(txt, /Plus tard/);
    assert.match(txt, /Ne plus me le proposer/);
    assert.strictEqual(await p.$('#install-card [data-install="native"]'), null, 'pas de bouton natif sans prompt');
    await checkLayout(p, 390, 844);
    // Non bloquante : le minage continue avec la carte affichée
    const before = await p.evaluate(() => GameState.stats.blocksDestroyed);
    await mine(C, 1);
    assert.ok(await p.evaluate(() => GameState.stats.blocksDestroyed) > before, 'on peut creuser carte ouverte');
    assert.strictEqual(await cardOpen(p), true);
    await p.screenshot({ path: `${OUT}/96-390-android-invitation.png` });
    await p.click('#install-card [data-install="steps"]');
    assert.match(await p.textContent('#install-card'), /Ouvrez le menu ⋮ du navigateur/);
    assert.match(await p.textContent('#install-card'), /Installer l’application/);
    await checkLayout(p, 390, 844);
    await p.screenshot({ path: `${OUT}/96-390-android-etapes.png` });
    // Changement d'onglet : carte cachée
    await p.evaluate(() => switchView('upgrades'));
    assert.strictEqual(await cardOpen(p), false, 'cachée hors de l\'écran de minage');
    log('A 390 Android : invitation à la visite suivante, instructions Android, non bloquante, au-dessus de la barre');

    await open(C);
    assert.strictEqual(await mine(C, 4, () => cardOpen(p)), false, 'F5 : invitation déjà comptée, pas répétée');
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('dig_install_prompt_v1')));
    assert.ok(st.snoozeUntil > Date.now() + 6 * 86_400_000, JSON.stringify(st));
    log('A 390 Android : rechargement → pas de nouvelle invitation (reproposée dans 7 jours)');
    await C.ctx.close();
  }

  // ── B. iPhone 320×568, compte ─────────────────────────────────────────────
  {
    const C = await newContext(b, 320, 568, { ua: UA.iphone });
    let p = await open(C);
    await register(p, `i96b${stamp}`);
    p = await open(C);
    assert.ok(await p.evaluate(() => !!_account), 'connecté');
    assert.ok(await mine(C, INSTALL_FIRST + 4, () => cardOpen(p)), 'compte : invitation au seuil');
    const g = await checkLayout(p, 320, 568);
    assert.ok(g.card.t >= (g.block.t + g.block.b) / 2, `carte compacte : le bloc reste jouable ${JSON.stringify(g)}`);
    await p.screenshot({ path: `${OUT}/96-320-iphone-invitation.png` });
    await p.click('#install-card [data-install="steps"]');
    const txt = await p.textContent('#install-card');
    assert.match(txt, /Touchez Partager/);
    assert.match(txt, /Sur l’écran d’accueil/);
    assert.match(txt, /Touchez « Ajouter »/);
    assert.strictEqual(await p.$('#install-card [data-install="native"]'), null, 'iOS : aucun bouton natif');
    await checkLayout(p, 320, 568);
    await p.screenshot({ path: `${OUT}/96-320-iphone-etapes.png` });
    await p.click('#install-card [data-install="never"]');
    assert.strictEqual(await cardOpen(p), false);
    log('B 320 iPhone compte : invitation au seuil, instructions Safari, tient en 320 px');

    await p.evaluate(() => localStorage.setItem('dig_install_prompt_v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('dig_install_prompt_v1')), snoozeUntil: 0 })));
    p = await open(C);
    assert.strictEqual(await mine(C, 6, () => cardOpen(p)), false, '« Ne plus me le proposer » définitif');
    // Entrée permanente dans l'Aide
    await p.evaluate(() => switchView('settings')); await p.click('#help-open');
    await p.waitForSelector('#help-panel:not([hidden]) [data-install-help]');
    await p.screenshot({ path: `${OUT}/96-320-iphone-aide.png` });
    await p.click('[data-install-help]');
    assert.strictEqual(await p.$eval('#help-panel', e => e.hidden), true, 'Aide fermée');
    assert.strictEqual(await cardOpen(p), true);
    assert.match(await p.textContent('#install-card'), /Touchez Partager/);
    assert.match(await p.textContent('#install-card'), /Fermer/);
    assert.strictEqual(await p.$('#install-card [data-install="never"]'), null);
    await checkLayout(p, 320, 568);
    await p.screenshot({ path: `${OUT}/96-320-iphone-depuis-aide.png` });
    await p.click('#install-card .install-btn-link');
    assert.strictEqual(await cardOpen(p), false);
    log('B 320 iPhone : « Ne plus me le proposer » respecté, instructions toujours accessibles depuis l\'Aide');
    await C.ctx.close();
  }

  // ── C. Android 430×932, anglais, prompt natif simulé ──────────────────────
  {
    const fakePrompt = () => {
      window.__prompted = 0;
      window.addEventListener('load', () => setTimeout(() => {
        const ev = new Event('beforeinstallprompt', { cancelable: true });
        ev.prompt = () => { window.__prompted++; return Promise.resolve(); };
        ev.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
        window.dispatchEvent(ev);
      }, 300));
    };
    const C = await newContext(b, 430, 932, { ua: UA.android, init: fakePrompt, lang: 'en' });
    let p = await open(C);
    await register(p, `i96c${stamp}`);
    p = await open(C);
    assert.ok(await p.evaluate(() => DigInstall.hasNativePrompt()), 'prompt natif reçu');
    assert.ok(await mine(C, INSTALL_FIRST + 4, () => cardOpen(p)));
    const txt = await p.textContent('#install-card');
    assert.match(txt, /Install Dig on your phone/);
    assert.match(txt, /Install Dig/);
    assert.doesNotMatch(txt, /Open the browser menu/, 'bouton natif : pas d\'instructions manuelles');
    await checkLayout(p, 430, 932);
    await p.screenshot({ path: `${OUT}/96-430-android-natif-en.png` });
    await p.click('#install-card [data-install="native"]');
    await sleep(200);
    assert.strictEqual(await p.evaluate(() => window.__prompted), 1, 'prompt() appelé sur le clic');
    assert.strictEqual(await cardOpen(p), false);
    assert.strictEqual(await p.evaluate(() => !!JSON.parse(localStorage.getItem('dig_install_prompt_v1')).installed), false,
      'rien n\'est affirmé avant appinstalled');
    await p.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await sleep(300);
    assert.ok(await p.evaluate(() => !!JSON.parse(localStorage.getItem('dig_install_prompt_v1')).installed));
    log('C 430 Android EN : bouton « Install Dig » seulement avec le prompt natif, prompt() au clic, installé après appinstalled');
    await C.ctx.close();
  }

  // ── D. Déjà installée (standalone) ─────────────────────────────────────────
  {
    const standalone = () => {
      const orig = window.matchMedia.bind(window);
      window.matchMedia = q => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : orig(q));
    };
    const C = await newContext(b, 390, 844, { ua: UA.android, init: standalone });
    let p = await open(C);
    await register(p, `i96d${stamp}`);
    p = await open(C);
    assert.strictEqual(await mine(C, INSTALL_FIRST + 4, () => cardOpen(p)), false, 'application installée : aucune invitation');
    await p.evaluate(() => switchView('settings')); await p.click('#help-open');
    await p.waitForSelector('#help-panel:not([hidden])');
    assert.strictEqual(await p.$('[data-install-help]'), null, 'pas d\'entrée Aide dans l\'application installée');
    log('D 390 application installée : ni invitation ni entrée Aide, navigation normale');
    await C.ctx.close();
  }

  // ── E. Ordinateur 1280×900 ────────────────────────────────────────────────
  {
    const C = await newContext(b, 1280, 900);
    let p = await open(C);
    await register(p, `i96e${stamp}`);
    p = await open(C);
    assert.strictEqual(await mine(C, INSTALL_FIRST + 4, () => cardOpen(p)), false, 'PC : pas d\'invitation mobile');
    await p.evaluate(() => switchView('settings')); await p.click('#help-open');
    await p.waitForSelector('#help-panel:not([hidden])');
    assert.strictEqual(await p.$('[data-install-help]'), null, 'PC sans prompt natif : pas d\'entrée');
    log('E 1280 ordinateur : aucune invitation, aucune entrée sans prompt natif');
    await C.ctx.close();
  }

  await b.close();
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: '20' });
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_every', value: '60' });
  await api('PUT', '/api/admin/config', { key: 'install_prompt_blocks', value: '30' });
  assert.deepStrictEqual(errors, [], `erreurs JavaScript : ${errors.join(' | ')}`);
  log('aucune erreur JavaScript');
})().catch(e => { console.error('✗', e); process.exit(1); });
