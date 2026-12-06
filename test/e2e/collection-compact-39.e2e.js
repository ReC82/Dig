/**
 * Essai navigateur #39 — retour du propriétaire du 06/12 (collection de la semaine compactée), hors `npm test`.
 * Pour chaque langue (FR/EN/NL/ES/IT) × largeur (320/360/390/430/1280) × état (0/7, 6/7, 7/7, simulé côté client) :
 *  - mesure « haut de la vue Collection → 1re carte » (KPI du propriétaire) et capture ;
 *  - un seul titre (nom de la série), aucun « Collection de la semaine », un SEUL « x/7 » (case secrète),
 *    aucune phrase « un seul exemplaire » / « un objet par jour » ; pas de débordement horizontal ;
 *  - pastilles : raretés présentes seulement, cible ≥ 44×36 px, libellé dans aria-label ;
 * puis, en FR 360 px : bulle de chaque pastille, Entrée / Échap (focus rendu), appui ailleurs, ? weekly, fiche
 * de la case secrète sans aucun détail de récompense. Catalogue réel, compte invité neuf (rien n'est enregistré).
 *
 *   PW=/chemin/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 \
 *   OUT=/tmp/dossier node test/e2e/collection-compact-39.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const LANGS = (process.env.LANGS || 'fr,en,nl,es,it').split(',');
const WIDTHS = (process.env.W || '320,360,390,430,1280').split(',').map(Number);
const errors = [];

async function open(b, w, lang) {
  const h = w > 900 ? 900 : 844;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${lang}/${w}: ${e.message}`));
  await page.goto(BASE);
  const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
  if (await pick.isVisible().catch(() => false)) await pick.click();
  await page.waitForFunction(() => typeof Collection !== 'undefined' && Collection.catalogVersion && Collection.currentSeasonId() != null, null, { timeout: 20000 });
  await page.evaluate(l => { if (I18n.getCurrent() !== l) { I18n.setLang(l); if (typeof applyTranslations === 'function') applyTranslations(); } }, lang);
  await page.click('.nav-btn[data-view="collection"]');
  return { ctx, page, h };
}

const setFound = (page, n) => page.evaluate(k => {
  const s = Collection.SERIES.find(x => x.seasonId === Collection.currentSeasonId());
  const ids = Collection.FINDS.filter(f => f.seriesId === s.id).sort((a, b) => (a.refDate || '').localeCompare(b.refDate || '')).map(f => f.id);
  GameState.collection = GameState.collection.filter(id => !ids.includes(id)).concat(ids.slice(0, k));
  renderCollection();
}, n);

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const rows = [];
  for (const lang of LANGS) for (const w of WIDTHS) for (const n of [0, 6, 7]) {
    const { ctx, page, h } = await open(b, w, lang);
    await setFound(page, n);
    const st = await page.evaluate(() => {
      const view = document.getElementById('view-collection');
      const sec = document.querySelector('#collection-grid .collection-series');
      const card = sec.querySelector('.find-card');
      const txt = document.getElementById('collection-grid').innerText;
      return {
        toFirstCard: Math.round(card.getBoundingClientRect().top - view.getBoundingClientRect().top),
        overflow: document.documentElement.scrollWidth > innerWidth,
        titles: sec.querySelectorAll('h3').length, title: sec.querySelector('h3').innerText,
        weekHelp: !!sec.querySelector('h3 + .help-tip-btn[data-help="weekly"]'),
        x7: (txt.match(/\b\d\/7\b/g) || []).length, count: sec.querySelector('.weekly-reward-count').innerText,
        header: document.getElementById('collection-header').hidden, titleBar: !!view.querySelector('.view-title-bar'),
        chips: [...sec.querySelectorAll('.rar-chip')].map(c => ({ r: c.dataset.rarity, total: +c.dataset.total, aria: c.getAttribute('aria-label'),
          w: c.getBoundingClientRect().width, h: c.getBoundingClientRect().height, text: c.innerText.trim() })),
        tileH: sec.querySelector('.weekly-reward').getBoundingClientRect().height,
        rules: /un seul exemplaire|only one copy|één exemplaar|un solo ejemplar|Un objet par jour|One item per day/.test(txt),
      };
    });
    assert.ok(!st.overflow, `${lang}/${w}/${n} : débordement`);
    assert.ok(!st.titleBar && st.header, `${lang}/${w} : petit titre Collection / compteur général retirés`);
    assert.strictEqual(st.titles, 1, `${lang}/${w} : un seul titre`);
    assert.ok(st.weekHelp, `${lang}/${w} : ? à côté du titre`);
    assert.doesNotMatch(st.title, /\d\/7/);
    assert.strictEqual(st.x7, 1, `${lang}/${w}/${n} : un seul x/7`);
    assert.strictEqual(st.count, `${n}/7`);
    assert.ok(!st.rules, `${lang}/${w} : phrases de règle retirées`);
    assert.ok(st.chips.length >= 1 && st.chips.every(c => c.total > 0 && c.w >= 44 && c.h >= 36 && /^\d+\/\d+$/.test(c.text) && c.aria.length > c.text.length),
      `${lang}/${w} : pastilles ${JSON.stringify(st.chips)}`);
    assert.ok(st.tileH >= 44, `${lang}/${w} : case ≥ 44 px`);
    rows.push({ lang, w, n, toFirstCard: st.toFirstCard });
    await page.screenshot({ path: `${OUT}/compact-${lang}-${w}-${n}of7.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, 844) } });
    await ctx.close();
  }

  // Interactions (FR, 360 px, 6/7)
  const { ctx, page } = await open(b, 360, 'fr');
  await setFound(page, 6);
  const W = '#collection-grid .collection-rarity';
  const n = await page.locator(`${W} .rar-chip`).count();
  for (let i = 0; i < n; i++) {
    const chip = page.locator(`${W} .rar-chip`).nth(i);
    await chip.tap();
    assert.strictEqual(await chip.getAttribute('aria-expanded'), 'true');
    assert.strictEqual(await page.locator('.rar-pop').count(), 1);
    const pop = await page.$eval('.rar-pop', e => e.innerText);
    assert.match(pop, /\d\/\d trouvé/);
    assert.doesNotMatch(pop, /collection\.rarity_def/);
  }
  await page.screenshot({ path: `${OUT}/compact-pop-360.png` });
  await page.locator(`${W} .rar-chip`).nth(n - 1).tap();   // 2e appui : fermée
  assert.strictEqual(await page.locator('.rar-pop').count(), 0);
  await page.locator(`${W} .rar-chip`).first().focus();
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.locator('.rar-pop').count(), 1);
  await page.keyboard.press('Escape');
  assert.strictEqual(await page.locator('.rar-pop').count(), 0);
  assert.ok(await page.evaluate(() => document.activeElement.classList.contains('rar-chip')), 'focus rendu à la pastille');
  await page.locator(`${W} .rar-chip`).first().tap();
  await page.tap('#collection-month');   // appui ailleurs (loin des boutons : ajustement tactile de Chromium)
  assert.strictEqual(await page.locator('.rar-pop').count(), 0);
  await page.tap('#collection-grid .help-tip-btn[data-help="weekly"]');
  await page.waitForSelector('#help-tip:not([hidden])');
  assert.match(await page.$eval('#help-tip', e => e.innerText), /aucun double/);
  await page.keyboard.press('Escape');
  await page.tap('.weekly-reward');
  await page.waitForSelector('#find-modal:not([hidden])');
  const sheet = await page.$eval('#find-modal', e => e.innerText);
  assert.match(sheet, /Récompense secrète/);
  assert.doesNotMatch(sheet, /fragment|bonus|%|gemme/i);
  await ctx.close();
  await b.close();
  console.log(JSON.stringify(rows));
  assert.deepStrictEqual(errors, []);
  console.log('OK — collection compacte : 1 titre, 1 x/7, pastilles + bulle, 0 erreur JS');
})().catch(e => { console.error(e); process.exit(1); });
