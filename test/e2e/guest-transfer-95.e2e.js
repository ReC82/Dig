/**
 * Essai navigateur #95 — invité → grande fenêtre « Sauvegardez votre progression » → formulaire
 * d'inscription habituel → partie conservée (F5 et autre navigateur), puis connexion d'un invité à un
 * compte déjà joué (partie du compte reprise, partie invitée gardée et rendue à la déconnexion).
 * Ordinateur 1280×900 et smartphone 390×844. Hors `npm test` (navigateur requis).
 * Serveur de test (base neuve ou copie de production), seuil du rappel abaissé pour l'essai.
 *
 * Lancer :
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   ADMIN=<secret> OUT=/tmp/dossier [INVITE=code1,code2,code3] node test/e2e/guest-transfer-95.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, ADMIN = process.env.ADMIN, OUT = process.env.OUT || '/tmp';
const INVITES = (process.env.INVITE || '').split(',').filter(Boolean);
const H = { Authorization: `Bearer ${ADMIN}`, 'Content-Type': 'application/json' };
const log = (...a) => console.log('✓', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
const FIRST = 5;

async function api(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  assert.ok(res.ok, `${method} ${path} → ${res.status}`);
  return res.json();
}

async function open(b, w, h, url = '/') {
  const mobile = w < 600;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${w}: ${e.message}`));
  await p.goto(BASE + url);
  const lp = await p.$('.lang-pick-btn[data-lang="fr"]');
  if (lp) await lp.click();
  await p.waitForSelector('#block-name:not(:empty)', { state: 'attached' });
  await p.evaluate(() => switchView('dig'));
  await sleep(600);
  const skip = await p.$('#tuto-card button:has-text("Passer")');
  if (skip) { await skip.click(); await sleep(200); }
  return { ctx, p, mobile };
}

/** Mine jusqu'à `blocks` blocs cassés (ou l'ouverture de la grande fenêtre). */
async function mine(P, blocks, { stopOnModal = true } = {}) {
  for (let i = 0; i < 400; i++) {
    const st = await P.p.evaluate(() => ({ b: GameState.stats.blocksDestroyed, modal: !document.getElementById('guest-modal').hidden,
      chest: !document.getElementById('chest-modal').hidden }));
    if (stopOnModal && st.modal) return st.b;
    if (st.chest) { await P.p.click('#btn-collect-chest'); await sleep(250); continue; }
    if (st.b >= blocks) return st.b;
    // Une fenêtre peut s'ouvrir pendant le clic : le clic est alors simplement refusé, on revérifie
    // Clics humains (position et rythme variables) : l'anti-bot de production (#91) repère le même pixel
    const position = { x: 25 + Math.random() * 70, y: 25 + Math.random() * 70 };
    await (P.mobile ? P.p.tap('#block', { timeout: 1500, position }) : P.p.click('#block', { timeout: 1500, position })).catch(() => {});
    await sleep(140 + Math.random() * 160);
  }
  const diag = await P.p.evaluate(() => ({ blocks: GameState.stats.blocksDestroyed, anim: blockAnimating, disabled: Save.disabled,
    dialogs: [...document.querySelectorAll('[role="dialog"]')].filter(d => !d.hidden && d.getClientRects().length).map(d => d.id || d.className),
    charges: GameState.pickaxe }));
  throw new Error(`minage trop long ${JSON.stringify(diag)}`);
}

const state = p => p.evaluate(() => ({ account: !!_account, coins: GameState.coins, depth: GameState.depth, gems: GameState.gems,
  pickaxe: GameState.pickaxeLevel, blocks: GameState.stats.blocksDestroyed, manual: GameState.seasonStats.manualBlocks }));

(async () => {
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: String(FIRST) });
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_every', value: '10' });
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const stamp = Date.now().toString(36).slice(-4);

  for (const [i, [w, h]] of [[1280, 900], [390, 844]].entries()) {
    const tag = String(w);
    const P = await open(b, w, h, INVITES[i] ? `/?invite=${INVITES[i]}` : '/');

    // 1. Invité : grande fenêtre au seuil, valeurs RÉELLES de la partie sauvegardée
    await mine(P, FIRST + 3);
    await P.p.waitForSelector('#guest-modal:not([hidden])', { timeout: 5000 });
    const shown = await state(P.p);
    const saved = await P.p.evaluate(() => JSON.parse(localStorage.getItem('dig_save_v1')));
    assert.strictEqual(saved.coins, shown.coins, 'fenêtre ouverte sur une partie déjà sauvegardée');
    const modal = await P.p.textContent('#guest-modal');
    assert.match(modal, /Sauvegardez votre progression !/);
    assert.match(modal, /En créant un compte, retrouvez votre partie et continuez sur vos appareils\./);
    assert.match(modal, /Je m’inscris et je garde ma progression/);
    assert.match(modal, /Continuer sans compte/);
    const cards = await P.p.$$eval('.guest-card', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    assert.ok(cards.some(c => c.includes(shown.coins.toLocaleString('fr')) && /Pièces/.test(c)), JSON.stringify(cards));
    assert.ok(cards.some(c => c.includes(`${shown.depth}`) && /Profondeur/.test(c)), JSON.stringify(cards));
    assert.ok(cards.some(c => /Pioche/.test(c) && c.includes(`${shown.pickaxe}`)), JSON.stringify(cards));
    const box = await P.p.$eval('#guest-modal-inner', e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, r: r.right, b: r.bottom }; });
    assert.ok(box.l >= 0 && box.r <= w && box.b <= h, `fenêtre dans l'écran ${JSON.stringify(box)}`);
    assert.ok(box.h >= Math.min(560, h - 32) - 1, `grande fenêtre (${box.h}px)`);
    const btn = await P.p.$eval('#btn-guest-primary', e => { const r = e.getBoundingClientRect(); return { h: r.height, b: r.bottom }; });
    assert.ok(btn.h >= 48 && btn.b <= h, `bouton principal visible ${JSON.stringify(btn)}`);
    assert.strictEqual(await P.p.evaluate(() => document.activeElement?.id), 'btn-guest-primary', 'focus sur le bouton principal');
    await P.p.screenshot({ path: `${OUT}/95-${tag}-1-rappel.png` });
    log(`${tag} : grande fenêtre après ${shown.blocks} blocs — ${shown.coins} pièces, ${shown.depth} m, pioche Nv.${shown.pickaxe}`);

    // 2. « Continuer sans compte » : la partie continue, rappel espacé (10 blocs)
    await P.p.click('#btn-guest-secondary');
    assert.strictEqual(await P.p.$eval('#guest-modal', e => e.hidden), true);
    const before = (await state(P.p)).blocks;
    await mine(P, before + 3);
    assert.strictEqual(await P.p.$eval('#guest-modal', e => e.hidden), true, 'pas de rappel avant l\'espacement');
    await mine(P, before + 14);
    await P.p.waitForSelector('#guest-modal:not([hidden])', { timeout: 5000 });
    log(`${tag} : « Continuer sans compte » → partie continue, rappel suivant ${await P.p.evaluate(() => GameState.stats.blocksDestroyed) - before} blocs plus tard`);

    // 3. « Je m'inscris… » → formulaire HABITUEL, note sur la partie, erreur sans perte, puis succès
    await P.p.click('#btn-guest-primary');
    await P.p.waitForSelector('#acc-email');
    assert.strictEqual(await P.p.evaluate(() => _accountTab), 'register');
    assert.match(await P.p.textContent('#acc-guest-note'), /sera rattachée à ce nouveau compte/);
    const g = await state(P.p);
    const user = `g95${tag}${stamp}`;
    await P.p.fill('#acc-username', user);
    await P.p.fill('#acc-email', `${user}@example.com`);
    await P.p.fill('#acc-password', '123');
    await P.p.press('#acc-password', 'Enter');
    await P.p.waitForFunction(() => /6 caractères/.test(document.getElementById('acc-error')?.textContent || ''));
    assert.deepStrictEqual(await state(P.p), g, 'erreur de validation : partie intacte');
    await P.p.screenshot({ path: `${OUT}/95-${tag}-2-formulaire.png` });
    if (INVITES.length && !INVITES[i]) await P.p.fill('#acc-invite', INVITES[2]);
    await P.p.fill('#acc-password', 'motdepasse95');
    await P.p.press('#acc-password', 'Enter');
    await P.p.waitForSelector('#guest-modal:not([hidden])', { timeout: 10000 });
    assert.match(await P.p.textContent('#guest-modal-title'), /Compte créé — progression sauvegardée/);
    const after = await state(P.p);
    assert.ok(after.account);
    for (const k of ['coins', 'depth', 'gems', 'pickaxe', 'blocks']) assert.strictEqual(after[k], g[k], `${k} conservé`);
    assert.strictEqual(after.manual, 0, 'classement : compteur de la saison démarre au compte');
    assert.strictEqual(await P.p.evaluate(() => localStorage.getItem('dig_guest_backup_v1')), null, 'copie effacée après confirmation');
    await P.p.screenshot({ path: `${OUT}/95-${tag}-3-sauvegarde.png` });
    await P.p.click('#btn-guest-primary');
    log(`${tag} : inscription → « Compte créé — progression sauvegardée » ; ${after.coins} pièces, ${after.depth} m, ${after.blocks} blocs conservés`);

    // 4. F5 puis autre navigateur (autre appareil) : mêmes acquis, sans double attribution
    await mine(P, after.blocks + 2, { stopOnModal: false });
    const cont = await state(P.p);
    await P.p.evaluate(() => _flushCloudOnExit());
    await sleep(1500);
    await P.p.reload();
    await P.p.waitForSelector('#block-name:not(:empty)', { state: 'attached' });
    await sleep(2500);
    const f5 = await state(P.p);
    for (const k of ['coins', 'depth', 'blocks']) assert.strictEqual(f5[k], cont[k], `F5 : ${k}`);
    assert.strictEqual(await P.p.$eval('#guest-modal', e => e.hidden), true, 'F5 : pas de nouvelle fenêtre');
    const other = await open(b, 390, 844);
    await other.p.evaluate(() => switchView('settings'));
    await other.p.waitForSelector('#acc-username');
    await other.p.fill('#acc-username', user);
    await other.p.fill('#acc-password', 'motdepasse95');
    await other.p.press('#acc-password', 'Enter');
    await other.p.waitForFunction(() => !!_account, null, { timeout: 8000 });
    await sleep(1500);
    const dev2 = await state(other.p);
    for (const k of ['coins', 'depth', 'blocks']) assert.strictEqual(dev2[k], cont[k], `autre appareil : ${k}`);
    log(`${tag} : F5 et autre appareil → ${dev2.coins} pièces, ${dev2.depth} m, ${dev2.blocks} blocs`);
    await other.ctx.close();
    await P.ctx.close();
  }

  // 5. Invité qui se CONNECTE à un compte déjà joué : partie du compte reprise, invitée gardée puis rendue
  {
    const P = await open(b, 1280, 900);
    await P.p.evaluate(() => DigGuest.configure({ firstBlocks: 0, everyBlocks: 10 }));
    await mine(P, 4, { stopOnModal: false });
    const guest = await state(P.p);
    await P.p.evaluate(() => { _accountTab = 'login'; switchView('settings'); });
    await P.p.waitForSelector('#acc-username');
    assert.match(await P.p.textContent('#acc-guest-note'), /seulement si ce compte n’a encore aucune partie/);
    await P.p.fill('#acc-username', `g95390${stamp}`);
    await P.p.fill('#acc-password', 'motdepasse95');
    await P.p.press('#acc-password', 'Enter');
    await P.p.waitForSelector('#guest-modal:not([hidden])', { timeout: 10000 });
    assert.match(await P.p.textContent('#guest-modal-title'), /Partie de votre compte reprise/);
    const acc = await state(P.p);
    assert.ok(acc.account && acc.blocks !== guest.blocks, 'partie du compte reprise');
    assert.ok(await P.p.evaluate(() => !!localStorage.getItem('dig_guest_backup_v1')), 'copie invitée gardée');
    await P.p.screenshot({ path: `${OUT}/95-1280-4-connexion-compte-joue.png` });
    await P.p.click('#btn-guest-primary');
    await P.p.evaluate(() => _doLogout());
    await sleep(800);
    const back = await state(P.p);
    for (const k of ['coins', 'depth', 'blocks']) assert.strictEqual(back[k], guest[k], `déconnexion : partie invitée ${k}`);
    log(`connexion à un compte joué : compte (${acc.blocks} blocs) repris, invitée (${guest.blocks} blocs) gardée puis rendue à la déconnexion`);
    await P.ctx.close();
  }

  await b.close();
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_blocks', value: '20' });
  await api('PUT', '/api/admin/config', { key: 'guest_reminder_every', value: '60' });
  assert.deepStrictEqual(errors, [], 'aucune erreur JavaScript');
  log('aucune erreur JavaScript');
})().catch(e => { console.error(e); process.exit(1); });
