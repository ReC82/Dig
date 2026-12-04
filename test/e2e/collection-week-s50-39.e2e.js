/**
 * Essai navigateur #39 (04/12) — collection de la semaine S50 « Grottes et dés » côté joueur, et
 * assistant admin « Finaliser et publier cette collection ».
 *  Joueur : 7 cartes dès 0/7 (« À découvrir » + jour de référence), 1/7, 7/7 ; mention « trouvables du
 *  lundi au dimanche » ; fiche inconnue = jour de référence sans rien révéler ; fiche trouvée = histoire
 *  + « Pourquoi cet objet ? » sourcé ; F5 conserve l'affichage ; aucun débordement ; 0 erreur JS.
 *  Admin : l'assistant s'ouvre depuis la publication ciblée, 3 étapes, rien n'est publié.
 * Prérequis : serveur sur une COPIE de base où la décision S50 est appliquée et une saison existe
 * pour la semaine 2026-W50 (le catalogue public expose alors la série). Hors `npm test`.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   ADMIN_SECRET=… OUT=/tmp/dossier node test/e2e/collection-week-s50-39.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];

(async () => {
  const real = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  assert.ok(real.series.find(s => s.id === 'grottes_et_des')?.seasonId, 'série S50 exposée avec sa saison');
  // La saison de test W50 n'est pas « active » : le catalogue réel est servi avec la saison en cours
  // du serveur, pour que la synchronisation de saison du jeu ne remette pas l'identifiant à zéro.
  const cur = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
  const cat = { ...real, series: real.series.map(s => (s.id === 'grottes_et_des' ? { ...s, seasonId: cur } : s)),
    seasons: { ...real.seasons, [cur]: { name: 'Saison 50-2026' } } };
  const s50 = cat.series.find(s => s.id === 'grottes_et_des');
  const ids = cat.items.filter(i => i.seriesId === 'grottes_et_des').map(i => i.id);
  assert.strictEqual(ids.length, 7);
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[320, 568], [390, 844], [1280, 900]]) {
    for (const owned of [0, 1, 7]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(`${w}/${owned}: ${e.message}`));
      await page.route('**/api/collections/catalog', r => r.fulfill({ json: cat }));
      await page.goto(BASE);
      const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
      if (await pick.isVisible().catch(() => false)) await pick.click();
      await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, cat.version);
      await page.evaluate(([sid, list]) => { GameState.seasonStats.seasonId = sid; GameState.collection.push(...list); }, [s50.seasonId, ids.slice(0, owned)]);
      await page.click('.nav-btn[data-view="collection"]');
      await page.waitForSelector('.collection-series[data-series="grottes_et_des"]');
      const st = await page.evaluate(() => {
        const sec = document.querySelector('.collection-series[data-series="grottes_et_des"]');
        return { title: sec.querySelector('.collection-series-title').innerText, hint: sec.querySelector('.collection-week-days')?.innerText ?? '',
          cards: [...sec.querySelectorAll('.find-card')].map(c => ({ found: c.classList.contains('found'), name: c.querySelector('.find-name').innerText, day: c.querySelector('.find-day')?.innerText ?? '' })),
          guide: document.querySelector('#collection-guide .cg-item')?.innerText.replace(/\s+/g, ' ') ?? '',
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
      });
      assert.strictEqual(st.cards.length, 7, `${w}/${owned} : 7 cartes`);
      assert.match(st.title, new RegExp(`${owned}/7`));
      assert.match(st.guide, new RegExp(`${owned}/7`));
      assert.match(st.hint, /lundi au dimanche/);
      assert.strictEqual(st.cards.filter(c => !c.found && c.name === 'À découvrir').length, 7 - owned);
      assert.ok(st.cards.every(c => c.day), 'jour de référence sur chaque carte');
      assert.ok(!st.overflow, `${w}/${owned} : débordement horizontal`);
      if (owned < 7) {   // fiche d'un objet inconnu : jour, rien de révélé
        await page.locator('.collection-series[data-series="grottes_et_des"] .find-card:not(.found)').first().click();
        const f = await page.evaluate(() => ({ title: document.getElementById('find-modal-title').innerText, extra: document.getElementById('find-modal-extra').innerText,
          lore: !document.getElementById('find-modal-lore').hidden }));
        assert.strictEqual(f.title, 'Objet non découvert');
        assert.match(f.extra, /Jour de référence/);
        assert.match(f.extra, /tous les jours de la semaine/);
        assert.ok(!f.lore, 'aucun contexte révélé avant la découverte');
        await page.click('#btn-find-modal-close');
      }
      if (owned > 0) {   // fiche trouvée : histoire + « Pourquoi cet objet ? » sourcé
        await page.locator('.collection-series[data-series="grottes_et_des"] .find-card.found').first().click();
        const f = await page.evaluate(() => ({ lore: document.getElementById('find-modal-lore').innerText, hidden: document.getElementById('find-modal-lore').hidden,
          href: document.querySelector('#find-modal-lore a')?.href ?? '' }));
        assert.ok(!f.hidden && /1972|Apollo/.test(f.lore), 'contexte réel affiché');
        assert.match(f.href, /^https:\/\//);
        if (w === 390 && owned === 1) await page.screenshot({ path: `${OUT}/s50-sheet-${w}.png` });
        await page.click('#btn-find-modal-close');
      }
      if (w !== 1280 || owned === 0) await page.locator('.collection-series[data-series="grottes_et_des"]').screenshot({ path: `${OUT}/s50-${w}-${owned}.png` });
      if (owned === 1 && w === 390) {   // F5 : catalogue en cache, même rendu
        await page.reload();
        await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, cat.version);
        await page.evaluate(sid => { GameState.seasonStats.seasonId = sid; }, s50.seasonId);
        await page.click('.nav-btn[data-view="collection"]');
        await page.waitForSelector('.collection-series[data-series="grottes_et_des"] .find-card');
        assert.strictEqual(await page.locator('.collection-series[data-series="grottes_et_des"] .find-card').count(), 7);
      }
      await ctx.close();
    }
  }

  // Admin : assistant ouvert depuis Collections (rien publié)
  if (process.env.ADMIN_SECRET) {
    const before = (await (await fetch(`${BASE}/api/collections/catalog`)).json()).version;
    for (const [w, h] of [[1280, 900], [390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(`admin ${w}: ${e.message}`));
      await page.goto(`${BASE}/admin/`);
      await page.fill('#secret-input', process.env.ADMIN_SECRET);
      await page.click('#secret-btn');
      await page.waitForSelector('#admin-app:not(.hidden)');
      await page.evaluate(() => document.querySelector('.tab-btn[data-tab="collections"]')?.click());
      await page.evaluate(() => loadCollections());
      await page.waitForFunction(() => typeof _co !== 'undefined' && _co);
      await page.evaluate(() => coWizardOpen('tresors_saint_martin', document.body));
      await page.waitForSelector('#co-wz-step3');
      const t = await page.evaluate(() => ({ steps: [...document.querySelectorAll('.co-wz-step h4')].map(x => x.innerText), body: document.getElementById('co-wz-body').innerText }));
      assert.strictEqual(t.steps.length, 3);
      assert.match(t.body, /Saison terminée : publier cette série ne la rendra PAS trouvable/);
      assert.ok(!/Préparer les chances choisies/.test(t.body), 'aucune préparation proposée pour une saison terminée');
      await page.screenshot({ path: `${OUT}/admin-wizard-${w}.png`, fullPage: false });
      await page.evaluate(() => document.getElementById('co-wizard-dialog').close());
      await page.evaluate(() => coWizardOpen('grottes_et_des', document.body));
      await page.waitForSelector('#co-wz-step3');
      const g = await page.evaluate(() => document.getElementById('co-wz-body').innerText);
      assert.match(g, /déjà publiée/);
      await ctx.close();
    }
    const after = (await (await fetch(`${BASE}/api/collections/catalog`)).json()).version;
    assert.strictEqual(after, before, 'aucune publication pendant l\'essai admin');
  }
  await b.close();
  assert.deepStrictEqual(errors, []);
  console.log('OK collection S50 : 0/7, 1/7, 7/7 × 320/390/1280, fiches, F5, assistant admin, 0 erreur JS');
})().catch(e => { console.error(e); process.exit(1); });
