/**
 * #140 — Changement d'adresse dans un vrai navigateur : la partie d'un invité passe de l'ancienne adresse à la nouvelle, une seule fois ;
 * un joueur inscrit ne transmet rien ; liens conservés ; ancienne copie jamais effacée. À lancer après deploy/vps/test-vps.sh, sur la même machine.
 *   PLAYWRIGHT_CORE=<dossier> CHROME=/usr/bin/google-chrome OLD=https://ancien.example.test NEW=https://play.example.test OUT=<dossier> node test/e2e/origin-move-140.e2e.js
 */
'use strict';
const assert = require('assert'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { OLD, NEW, OUT = '.', CHROME } = process.env;
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--host-resolver-rules=MAP *.example.test 127.0.0.1'] });
  const page = async () => { const c = await b.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'block', locale: 'fr-BE', viewport: { width: 390, height: 844 } }); return c.newPage(); };
  const get = (p, k) => p.evaluate(x => localStorage.getItem(x), k), save = d => JSON.stringify({ saveVersion: 3, walletV: 2, coins: 12, coinsCents: 1200, coinSub: 0, gems: 3, depth: d, note: 'é' });
  let p = await page(); await p.goto(OLD); await p.evaluate(s => { localStorage.setItem('dig_save_v1', s); localStorage.setItem('dig_lang', 'fr'); }, save(77)); await p.reload();
  await p.screenshot({ path: path.join(OUT, 'demenagement-390.png') });
  await p.click('#go'); await p.waitForURL(u => u.origin === NEW && !u.hash); await p.waitForTimeout(2500);
  assert.strictEqual(JSON.parse(await get(p, 'dig_save_v1')).depth, 77, 'partie reprise'); assert.strictEqual(await get(p, 'dig_lang'), 'fr');
  await p.screenshot({ path: path.join(OUT, 'nouvelle-adresse-390.png') });
  await p.goto(OLD); assert.strictEqual(JSON.parse(await get(p, 'dig_save_v1')).depth, 77, 'ancienne copie gardée');
  await p.evaluate(s => localStorage.setItem('dig_save_v1', s), save(5)); await p.reload(); await p.click('#go'); await p.waitForURL(u => u.origin === NEW && !u.hash); await p.waitForTimeout(1500);
  assert.strictEqual(JSON.parse(await get(p, 'dig_save_v1')).depth, 77, 'jamais remplacée');
  p = await page(); await p.goto(OLD); await p.evaluate(s => { localStorage.setItem('dig_save_v1', s); localStorage.setItem('dig_cloud_meta', '{"userId":1,"revision":2}'); }, save(9)); await p.reload();
  assert.strictEqual(await p.getAttribute('#go', 'href'), `${NEW}/`, 'inscrit : rien dans le lien');
  await p.goto(`${OLD}/reinitialiser.html?a=1#jeton=abc`); assert.strictEqual(await p.getAttribute('#go', 'href'), `${NEW}/reinitialiser.html?a=1#jeton=abc`);
  await p.goto(`${OLD}/?ref=CODE`); assert.match(await p.getAttribute('#go', 'href'), /\/\?ref=CODE$/);
  await b.close(); console.log('déménagement : tous les contrôles réussis');
})().catch(e => { console.error(e); process.exit(1); });
