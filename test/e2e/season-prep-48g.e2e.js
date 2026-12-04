/**
 * #48-G — essai navigateur du calendrier « Collections de la semaine » (Ligues & Saisons → 🎭).
 * Serveur de test sur une COPIE de base (jamais la production), rien n'est écrit par l'essai.
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   ADMIN_SECRET=… OUT=/tmp/dossier node test/e2e/season-prep-48g.e2e.js
 */
'use strict';
const assert = require('node:assert');
const path = require('path');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const errors = [];
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.goto(`${BASE}/admin/`);
    await page.fill('#secret-input', process.env.ADMIN_SECRET);
    await page.click('#secret-btn');
    await page.waitForSelector('#admin-app:not(.hidden)');
    await page.evaluate(() => document.querySelector('.tab-btn[data-tab="season-overview"]')?.click());
    await page.evaluate(() => loadSeasonThemes());
    await page.waitForSelector('#st-plan .st-plan-row');
    const rows = await page.evaluate(() => [...document.querySelectorAll('#st-plan .st-plan-row')].map(r => ({ week: r.dataset.week, text: r.innerText, cls: r.className })));
    console.log(w, JSON.stringify(rows, null, 1));
    assert.strictEqual(rows.length, 4);
    const overflow = await page.evaluate(() => document.querySelector('#st-plan').scrollWidth > document.querySelector('#st-plan').clientWidth + 1);
    assert.ok(!overflow, 'pas de débordement horizontal');
    await page.locator('#st-plan').screenshot({ path: path.join(process.env.OUT, `st-plan-${w}.png`) });
    // Lien vers l'assistant #39 depuis une semaine qui a une série
    const btn = page.locator('#st-plan .st-plan-row button', { hasText: 'Finaliser et publier' }).first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForSelector('#co-wz-step3');
      await page.screenshot({ path: path.join(process.env.OUT, `wizard-${w}.png`) });
    }
    await ctx.close();
  }
  await b.close();
  assert.deepStrictEqual(errors, []);
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
