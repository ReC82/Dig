/**
 * Essai navigateur #56-N (04/12/2026) : « Noël sous la mine » à 31 souvenirs dans Collection → Événements.
 * Compteur « n / 31 », 30 cases « À découvrir » sans nom ni image, et la fiche d'un souvenir trouvé identique à
 * celle de Novembre : emoji, rareté, nom, description, « Pourquoi cet objet ? » (date, explication, lien Source).
 * `/api/events` est remplacé par FIXTURE (vue publique réelle d'une copie de la base + un objet marqué trouvé).
 * Hors `npm test` (navigateur requis).
 *
 * Lancer (serveur de test démarré) :
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   FIXTURE=/tmp/events.json FOUND=noel26_19_chaine_marley OUT=/tmp/dossier node test/e2e/noel-31-56n.e2e.js
 */
'use strict';

const assert = require('node:assert');
const fs = require('fs');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp', FOUND = process.env.FOUND;
const EVENTS = JSON.parse(fs.readFileSync(process.env.FIXTURE, 'utf8'));
const errors = [];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.route('**/api/events', r => r.fulfill({ json: EVENTS }));
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.click('.nav-btn[data-view="collection"]');
    await page.waitForSelector(`#events-panel .find-card[data-item="${FOUND}"]`);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const panel = document.getElementById('events-panel');
      const cards = [...panel.querySelectorAll('.find-card[data-item]')];
      return { text: panel.innerText, cards: cards.length, unknown: cards.filter(c => !c.querySelector('img') && /À découvrir/.test(c.innerText)).length,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
    });
    assert.match(m.text, /Noël sous la mine/);
    assert.match(m.text, /1\s*\/\s*31/, `${w} : compteur 1/31`);
    assert.strictEqual(m.cards, 31, `${w} : 31 cases`);
    assert.strictEqual(m.unknown, 30, `${w} : 30 inconnues masquées`);
    assert.ok(!/Chaîne du fantôme/.test(m.text.replace(/Chaîne du fantôme de Marley/, '')), 'pas d\'autre nom divulgué');
    assert.ok(!m.overflow, `${w} : aucun débordement horizontal`);
    await page.screenshot({ path: `${OUT}/noel-collection-${w}.png` });
    // Fiche du souvenir trouvé
    await page.click(`#events-panel .find-card[data-item="${FOUND}"]`);
    await page.waitForSelector('#find-modal:not([hidden])');
    const f = await page.evaluate(() => {
      const mo = document.getElementById('find-modal-inner'), r = mo.getBoundingClientRect();
      const link = document.querySelector('#find-modal-lore .fm-lore-link');
      return { text: mo.innerText, link: link && link.href, rel: link && link.rel, fits: r.left >= 0 && r.right <= window.innerWidth + 1 };
    });
    assert.match(f.text, /Chaîne du fantôme de Marley/);
    assert.match(f.text, /Pourquoi cet objet/);
    assert.match(f.text, /19 décembre 1843/);
    assert.match(f.text, /Dickens/);
    assert.strictEqual(f.link, 'https://fr.wikipedia.org/wiki/Un_chant_de_No%C3%ABl');
    assert.match(f.rel, /noopener/);
    assert.ok(f.fits, `${w} : fiche dans l'écran`);
    await page.screenshot({ path: `${OUT}/noel-fiche-${w}.png` });
    // Fiche d'une inconnue : générique, sans nom
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => { const mo = document.getElementById('find-modal'); if (!mo.hidden) document.getElementById('btn-find-modal-close').click(); });
    await page.click('#events-panel .find-card[data-item="noel26_25_paquet_jamais_livre"]');
    await page.waitForSelector('#find-modal:not([hidden])');
    const u = await page.evaluate(() => document.getElementById('find-modal-inner').innerText);
    assert.ok(!/paquet jamais livré|Pourquoi cet objet/i.test(u), `${w} : inconnue non divulguée`);
    await ctx.close();
    console.log(`${w}px OK`);
  }
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('noel-31-56n : OK');
})().catch(e => { console.error(e); process.exit(1); });
