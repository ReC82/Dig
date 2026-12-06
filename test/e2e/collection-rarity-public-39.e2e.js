/**
 * ⚠ Mise en page d'avant le 06/12 : titres, ligne « un seul exemplaire » et pastilles libellées ont été compactés
 * (retour du propriétaire du 06/12). Essai à jour : test/e2e/collection-compact-39.e2e.js.
 * Essai navigateur #39 (décision du propriétaire du 05/12) — rareté visible sur les 7 cases de la
 * collection de la semaine, y compris les « ? ».
 *  - catalogue réel du serveur (aucune interception) ; compte invité neuf ;
 *  - chaque case porte la couleur ET le libellé de sa rareté (classes == catalogue), le « ? », le
 *    libellé « À découvrir » et l'absence d'image restent pour les objets inconnus ;
 *  - légende 5 raretés + « trouvés / total » == vraie série (0/x puis 1/x après une trouvaille) ;
 *  - fiche d'un « ? » : rareté affichée, ni nom, ni histoire, ni « Pourquoi cet objet ? » ;
 *  - souvenirs du mois (#56) inchangés ici ; 320/390/1280 px sans débordement ; 0 erreur JS.
 * Prérequis : serveur sur une COPIE de la base de production (S49 publiée). Hors `npm test`.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 \
 *   OUT=/tmp/dossier node test/e2e/collection-rarity-public-39.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];

(async () => {
  const cat = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  const cur = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
  const series = cat.series.find(s => s.seasonId === cur);
  assert.ok(series, 'une collection de la semaine pour la saison en cours');
  const SID = series.id;
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[320, 568], [390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForFunction(v => typeof Collection !== 'undefined' && Collection.catalogVersion === v, cat.version);
    await page.waitForFunction(sid => GameState.seasonStats && GameState.seasonStats.seasonId === sid, cur, { timeout: 20000 });
    const expected = await page.evaluate(sid => Collection.FINDS.filter(f => Collection.seriesOf(f)?.id === sid && f.active !== false)
      .map(f => ({ id: f.id, rarity: f.rarity })), SID);
    const total = r => expected.filter(e => e.rarity === r).length;
    for (const owned of [0, 1]) {
      if (owned) await page.evaluate(id => { GameState.collection.push(id); }, expected[0].id);
      await page.click('.nav-btn[data-view="collection"]');
      await page.waitForSelector(`.collection-series[data-series="${SID}"] .rarity-summary`);
      if (owned) await page.evaluate(() => renderCollection());
      const st = await page.evaluate(sid => {
        const sec = document.querySelector(`.collection-series[data-series="${sid}"]`);
        return {
          cards: [...sec.querySelectorAll('.find-card')].map(c => ({ id: c.dataset.item, cls: c.className, found: c.classList.contains('found'),
            icon: c.querySelector('.find-icon').innerText, img: !!c.querySelector('img'), name: c.querySelector('.find-name').innerText,
            rar: c.querySelector('.find-rar')?.innerText ?? '', aria: c.getAttribute('aria-label'),
            border: getComputedStyle(c).borderTopColor })),
          chips: [...sec.querySelectorAll('.rar-chip')].map(c => ({ text: c.innerText.replace(/\s+/g, ' ').trim(), aria: c.getAttribute('aria-label') })),
          monthCards: document.querySelectorAll('#events-panel .find-card.has-rar').length,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      }, SID);
      assert.strictEqual(st.cards.length, expected.length, `${w}/${owned} : ${expected.length} cases`);
      for (const c of st.cards) {
        const e = expected.find(x => x.id === c.id);
        assert.ok(c.cls.includes(`has-rar rar-${e.rarity}`), `${w} : ${c.id} classe ${c.cls}`);
        assert.ok(c.rar.length > 2, `${w} : libellé texte de rareté sur ${c.id}`);
        assert.match(c.aria, /rareté : /, `${w} : aria ${c.aria}`);
        if (!c.found) {
          assert.strictEqual(c.icon, '?'); assert.ok(!c.img); assert.strictEqual(c.name, 'À découvrir');
          assert.match(c.aria, /^Objet non découvert — rareté : /);
        }
      }
      assert.strictEqual(new Set(st.cards.map(c => c.border)).size, new Set(expected.map(e => e.rarity)).size, `${w} : une couleur de bordure par rareté`);
      assert.strictEqual(st.chips.length, 5, `${w} : légende des 5 raretés`);
      const labels = ['Commun', 'Peu commun', 'Rare', 'Épique', 'Légendaire'];
      ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'].forEach((r, i) => {
        const n = total(r), f = owned && expected[0].rarity === r ? 1 : 0;
        assert.strictEqual(st.chips[i].text.toLowerCase(), `${labels[i]} ${n ? `${f}/${n}` : '—'}`.toLowerCase(), `${w}/${owned} : ${JSON.stringify(st.chips[i])}`);
      });
      assert.strictEqual(st.monthCards, 0, 'souvenirs du mois non modifiés ici (#56)');
      assert.ok(!st.overflow, `${w}/${owned} : débordement horizontal`);
      // Fiche d'un « ? » : rareté seulement
      await page.locator(`.collection-series[data-series="${SID}"] .find-card:not(.found)`).first().click();
      const sheet = await page.evaluate(() => ({ title: document.getElementById('find-modal-title').innerText,
        rarity: document.getElementById('find-modal-rarity').innerText, lore: document.getElementById('find-modal-lore')?.innerText ?? '' }));
      assert.ok(sheet.rarity.trim().length > 2, `${w} : rareté dans la fiche`);
      assert.strictEqual(sheet.title, 'Objet non découvert');
      assert.ok(!/https?:|Pourquoi/.test(sheet.lore), `${w} : aucun « Pourquoi » avant découverte ${sheet.lore}`);
      await page.screenshot({ path: `${OUT}/rar-sheet-${w}-${owned}.png` });
      await page.click('#btn-find-modal-close');
      await page.locator(`.collection-series[data-series="${SID}"]`).screenshot({ path: `${OUT}/rar-${w}-${owned}.png` });
      if (!owned) await page.click('.nav-btn[data-view="mine"]').catch(() => {});
    }
    await ctx.close();
  }
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('OK essai rareté : cases colorées + libellé, légende trouvés/total (0 et 1 trouvé), fiche « ? » sans détail, 320/390/1280, 0 erreur JS');
})().catch(e => { console.error(e); process.exit(1); });
