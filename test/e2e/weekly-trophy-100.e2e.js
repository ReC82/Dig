/**
 * Essai navigateur #100 — collection de la semaine 7/7 → trophée, bonus, fragment, popup unique.
 *  - compte de test créé dans la base de TEST (copie), connecté par le vrai formulaire d'API ;
 *  - 6/7 : case verrouillée, aucune révélation ; 7/7 (objets « serveur seul » tirés par le serveur dans la copie) →
 *    sauvegarde → fenêtre « Collection terminée ! » avec le vrai trophée, le bonus réel et +1 fragment versé ;
 *  - F5 : aucune nouvelle fenêtre, aucun fragment de plus, case « trophée obtenu » consultable ;
 *  - 320 / 390 / 1280 px sans débordement ; 0 erreur JS.
 * Prérequis : serveur sur une COPIE de la base de production (collection de la semaine publiée). Hors `npm test`.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 \
 *   DB=/chemin/copie.sqlite OUT=/tmp/dossier node test/e2e/weekly-trophy-100.e2e.js
 */
'use strict';

const assert = require('node:assert');
const path = require('path');
const { chromium } = require(process.env.PW);
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const bcrypt = require(path.join(__dirname, '..', '..', 'node_modules', 'bcryptjs'));
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];

(async () => {
  const cat = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  const cur = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
  const series = cat.series.find(s => s.seasonId === cur);
  assert.ok(series, 'une collection de la semaine pour la saison en cours');
  const items = cat.items.filter(i => i.seriesId === series.id && i.active !== false);
  assert.strictEqual(items.length, 7);
  const serverOnly = items.filter(i => i.serverDrop).map(i => i.id);
  const db = new Database(process.env.DB);
  const name = `trophy_e2e_${Date.now() % 100000}`;
  const uid = db.prepare('INSERT INTO users (username, email, password_hash, email_verified_at) VALUES (?, ?, ?, datetime(\'now\'))')
    .run(name, `${name}@example.invalid`, bcrypt.hashSync('secret123', 4)).lastInsertRowid;
  for (const id of serverOnly) {
    db.prepare("INSERT INTO collection_pity (user_id, item_id, fails, found_at, season_id, depth) VALUES (?, ?, 0, datetime('now'), ?, 120)").run(uid, id, cur);
  }
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('dig_lang', 'fr'));
  await page.goto(BASE);
  const login = await page.evaluate(async n => (await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: n, password: 'secret123' }) })).status, name);
  assert.strictEqual(login, 200, 'connexion');
  await page.reload();
  await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, cat.version);
  await page.waitForFunction(sid => GameState.seasonStats && GameState.seasonStats.seasonId === sid && typeof _account !== 'undefined' && _account && _cloudReady, cur, { timeout: 20000 });
  const frag0 = await page.evaluate(() => GameState.relicFragments || 0);
  // 6/7 (le serveur a déjà tiré les objets « serveur seul » : ils sont réinjectés) → rien
  const clientIds = items.filter(i => !i.serverDrop).map(i => i.id);
  await page.evaluate(async ids => { for (const id of ids) Collection.add(id); Save.save(); await _syncToCloud(); }, clientIds.slice(0, 7 - serverOnly.length - 1));
  await page.click('.nav-btn[data-view="collection"]');
  const sel = `.collection-series[data-series="${series.id}"] .weekly-reward`;
  await page.waitForSelector(sel);
  let txt = await page.locator(sel).innerText();
  assert.doesNotMatch(txt, /fragment|bonus|%|Trophée/i, '6/7 : secret');
  assert.ok(await page.locator('#find-modal').isHidden(), 'aucune fenêtre à 6/7');
  // 7/7 → trophée
  await page.evaluate(async ids => { for (const id of ids) Collection.add(id); Save.save(); await _syncToCloud(); }, clientIds);
  await page.waitForFunction(() => !document.getElementById('find-modal').hidden && /Collection terminée/.test(document.getElementById('find-modal-title').innerText), null, { timeout: 15000 });
  const sheet = await page.evaluate(() => ({ title: document.getElementById('find-modal-title').innerText, extra: document.getElementById('find-modal-extra').innerText,
    story: document.getElementById('find-modal-story').innerText, art: document.getElementById('find-modal-art').innerText }));
  assert.match(sheet.title, /Collection terminée ! Trophée « /);
  assert.match(sheet.extra, /\+1 % de pièces/i);
  assert.match(sheet.extra, /\+1 🔮/);
  assert.match(sheet.story, /une seule fois/);
  assert.strictEqual(sheet.art, '🏆');
  await page.screenshot({ path: `${OUT}/trophy-popup-390.png` });
  await page.waitForFunction(f => GameState.relicFragments === f + 1, frag0, { timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.waitForSelector(`${sel}.unlocked`);
  txt = await page.locator(sel).innerText();
  assert.match(txt, /Trophée/);
  await page.locator(sel).screenshot({ path: `${OUT}/trophy-tile-390.png` });
  const row = db.prepare('SELECT fragments, fragments_status, seen_at FROM weekly_trophies WHERE user_id = ?').get(uid);
  assert.strictEqual(row.fragments_status, 'delivered');
  assert.ok(row.seen_at);
  const bonus = await page.evaluate(() => GameState.eventBonuses.filter(x => x.source && x.source.trophy).length);
  assert.strictEqual(bonus, 1, 'bonus du trophée appliqué par le moteur');
  // F5 : pas de nouvelle fenêtre ni de fragment ; fiche consultable
  await page.reload();
  await page.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && Object.keys(GameState.weeklyTrophies || {}).length === 1, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  assert.ok(await page.locator('#find-modal').isHidden(), 'F5 : aucune nouvelle fenêtre');
  assert.strictEqual(await page.evaluate(() => GameState.relicFragments), frag0 + 1, 'F5 : aucun fragment de plus');
  for (const [w, h] of [[320, 568], [1280, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.click('.nav-btn[data-view="collection"]');
    await page.waitForSelector(`${sel}.unlocked`);
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `${w} : débordement`);
    await page.click(sel);
    const s2 = await page.evaluate(() => ({ title: document.getElementById('find-modal-title').innerText, found: document.getElementById('find-modal-found').innerText,
      extra: document.getElementById('find-modal-extra').innerText }));
    assert.match(s2.title, /^Trophée « /);
    assert.match(s2.found, /Trouvé le/);
    assert.match(s2.extra, /dans ta réserve/);
    await page.screenshot({ path: `${OUT}/trophy-sheet-${w}.png` });
    await page.keyboard.press('Escape');
  }
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS n FROM weekly_trophies WHERE user_id = ?').get(uid).n, 1);
  db.close();
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('OK essai #100 : 6/7 secret, 7/7 → fenêtre unique (trophée, +1 % pièces, +1 fragment versé), F5 sans doublon, 320/390/1280, 0 erreur JS');
})().catch(e => { console.error(e); process.exit(1); });
