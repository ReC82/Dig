/**
 * Essai navigateur #221 — archives des saisons : une ligne par saison, repliées, la plus récente en haut, recherche,
 * filtres, ouverture, Retour (bouton du jeu et du téléphone), 320 / 390 / 1280 px, 0 erreur JS, sauvegarde intacte.
 * Catalogue simulé (5 saisons passées sur deux années), joueur invité : aucune donnée réelle.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3101 \
 *   OUT=/tmp/dossier node test/e2e/collection-archives-221.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];

(async () => {
  const sid = (await (await fetch(`${BASE}/api/seasons/current`)).json()).season.id;
  const base = await (await fetch(`${BASE}/api/collections/catalog`)).json();
  const day = n => new Date(Date.UTC(2026, 11, 7) + n * 86_400_000).toISOString().slice(0, 10);
  const PAST = [   // ordre du catalogue volontairement mélangé
    ['des', 'Le Butin des Grottes et des Dés', 'The Caves and Dice Hoard', 'Saison 50-2026', 0, 9001],
    ['gel', 'Les Éclats de l’Hiver', 'Winter Shards', 'Saison 2-2027', 35, 9000],
    ['solstice', 'Les Étincelles du Solstice', 'The Solstice Sparks', 'Saison 52-2026', 14, 9004],
    ['passage', 'Les Trouvailles du Passage', 'The New Year Crossing Finds', 'Saison 53-2026', 21, 9003],
    ['nuit', 'La Nuit des Fossiles', 'Fossil Night', 'Saison 1-2027', 28, 9002],
  ];
  const tx = (fr, en) => ({ fr, en, nl: en, es: en });
  const mk = (s, n, fr) => ({ id: `${s}_${n}`, seriesId: s, names: tx(fr, `${s} item ${n}`), stories: tx('Histoire', 'Story'), icon: '🪨', rarity: 'commun', active: true,
    dropEnabled: false, drop: { from: [], minDepth: 0, chance: 0 } });
  const catalog = {
    ...base, version: base.version + 100,
    series: [...base.series.filter(s => s.id === 'origines'), ...PAST.map(([id, fr, en, , , season]) => ({ id, names: tx(fr, en), seasonId: season, icon: '🎲', active: true })),
      { id: 'semaine', names: tx('Collection en cours', 'Current collection'), seasonId: sid, icon: '🕯️', active: true }],
    seasons: { [sid]: { id: sid, name: 'Saison test' }, ...Object.fromEntries(PAST.map(([, , , name, d, season]) => [season, { id: season, name, startAt: `${day(d)} 00:00:00`, endAt: `${day(d + 6)} 23:59:59` }])) },
    items: [...base.items.filter(i => i.seriesId === 'origines'), ...PAST.flatMap(([id]) => [1, 2, 3, 4, 5, 6, 7].map(n => mk(id, n, n === 3 && id !== 'des' ? `Lampe ${id}` : `Objet ${id} ${n}`))), ...[1, 2, 3, 4, 5, 6, 7].map(n => mk('semaine', n, `Semaine ${n}`))],
  };
  const origin = catalog.items.filter(i => i.seriesId === 'origines').map(i => i.id);
  const ownedIds = [...origin, ...[1, 2, 3, 4, 5, 6, 7].map(n => `des_${n}`), 'gel_1', 'solstice_3', 'solstice_4', 'passage_1', 'nuit_3'];

  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  await Promise.all([[320, 568], [390, 844], [1280, 900]].map(async ([w, h]) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.route('**/api/collections/catalog', r => r.fulfill({ json: catalog }));
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForFunction(v => Collection.catalogVersion === v, catalog.version);
    await page.evaluate(([s, ids]) => {
      document.querySelectorAll('[role="dialog"]').forEach(d => { d.hidden = true; });
      GameState.seasonStats.seasonId = s; GameState.collection = [...ids];
    }, [sid, ownedIds]);
    await page.evaluate(() => switchView('collection'));
    const rows = () => page.$$eval('.arch-row', l => l.filter(x => x.checkVisibility()).map(x => x.dataset.arch));
    const overflow = () => page.evaluate(() => { const v = document.getElementById('view-collection'); return Math.max(v.scrollWidth - v.clientWidth, document.documentElement.scrollWidth - innerWidth); });
    const scroll = () => page.evaluate(() => document.getElementById('view-collection').scrollTop);

    // Replié par défaut, aucune grille passée, aucune trace des origines, collection en cours séparée
    assert.deepStrictEqual(await rows(), []);
    assert.deepStrictEqual(await page.$$eval('.collection-series', l => l.map(x => x.dataset.series)), ['semaine']);
    assert.match(await page.textContent('#collection-archives summary'), /Saisons passées · 5/);
    await page.click('#collection-archives summary');
    const ALL = ['gel', 'nuit', 'passage', 'solstice', 'des'];
    assert.deepStrictEqual(await rows(), ALL, 'la plus récente en haut, sur deux années');
    assert.strictEqual(await page.locator('#collection-archives .find-card').count(), 0, 'toutes repliées');
    assert.doesNotMatch(await page.textContent('#coll-panel-week'), /origines/i);
    assert.match(await page.textContent('.arch-row[data-arch="des"]'), /Saison 50-2026.*7\/7/);
    assert.ok(await overflow() <= 0, `débordement ${w}`);
    await page.locator('#arch-search').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/221-${w}-liste.png` });
    const small = await page.$$eval('.arch-row, .arch-states button, #arch-search, #arch-year', l => l.filter(x => x.getBoundingClientRect().height < 44).length);
    assert.strictEqual(small, 0, 'cibles tactiles');
    assert.ok(await page.evaluate(() => document.getElementById('arch-search').getBoundingClientRect().top === document.getElementById('arch-year').getBoundingClientRect().top), 'recherche et année sur une ligne');

    // Recherche d'un objet : lignes restées repliées, objet nommé, champ et focus conservés, même après un rendu de fond
    await page.click('#arch-search');
    await page.keyboard.type('LAMPE');
    assert.deepStrictEqual(await rows(), ['nuit', 'solstice']);
    assert.match(await page.textContent('.arch-row[data-arch="solstice"] .arch-hit'), /Lampe solstice/);
    assert.strictEqual(await page.locator('#collection-archives .find-card').count(), 0);
    await page.keyboard.press('ArrowLeft');
    await page.evaluate(() => renderCollection());
    assert.deepStrictEqual(await page.evaluate(() => [document.activeElement.id, document.activeElement.value, document.activeElement.selectionStart]), ['arch-search', 'LAMPE', 4]);
    await page.selectOption('#arch-year', '2026');
    assert.deepStrictEqual(await rows(), ['solstice']);
    await page.screenshot({ path: `${OUT}/221-${w}-recherche.png` });

    // Ouverture depuis la recherche : grille, carte trouvée entourée, fiche, puis Retour
    // Défilement au moment du toucher (Playwright fait défiler avant de cliquer)
    await page.evaluate(() => document.addEventListener('pointerdown', () => { window.__sc = document.getElementById('view-collection').scrollTop; }, { capture: true, once: true }));
    await page.click('.arch-row[data-arch="solstice"]');
    const before = await page.evaluate(() => window.__sc);
    if (w === 320) assert.ok(before > 0, 'liste réellement défilée');
    assert.strictEqual(await page.locator('#collection-archives .find-card').count(), 7);
    assert.deepStrictEqual(await page.$$eval('.arch-match', l => l.map(x => x.dataset.item)), ['solstice_3']);
    assert.ok(await overflow() <= 0);
    assert.deepStrictEqual(await page.$$eval('.collection-series', l => l.filter(x => x.checkVisibility()).map(x => x.dataset.series)), ['solstice'], 'saison ouverte seule à l\'écran');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/221-${w}-saison.png` });
    await page.click('.find-card[data-item="solstice_3"]');
    await page.waitForSelector('#find-modal:not([hidden])');
    await page.waitForTimeout(100);
    await page.goBack().catch(() => {});   // Retour du téléphone : la fiche, puis la saison
    await page.waitForFunction(() => document.getElementById('find-modal').hidden);
    assert.strictEqual(await page.locator('#collection-archives .find-card').count(), 7);
    await page.waitForTimeout(100);
    await page.goBack().catch(() => {});
    await page.waitForSelector('.arch-row[data-arch="solstice"]');
    assert.deepStrictEqual(await rows(), ['solstice'], 'recherche et année conservées');
    assert.strictEqual(await page.inputValue('#arch-search'), 'LAMPE');
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.arch), 'solstice');
    const after = await scroll();
    assert.ok(Math.abs(after - before) <= 2, `défilement retrouvé (${w} : ${before} → ${after})`);

    // État vide, tout afficher, filtres
    await page.click('[data-arch-state="complete"]');
    assert.deepStrictEqual(await rows(), []);
    assert.match(await page.textContent('.arch-none'), /Aucune collection/);
    await page.screenshot({ path: `${OUT}/221-${w}-vide.png` });
    await page.click('[data-arch-reset]');
    assert.deepStrictEqual(await rows(), ALL);
    await page.click('[data-arch-state="complete"]');
    assert.deepStrictEqual(await rows(), ['des']);
    await page.click('[data-arch-state="incomplete"]');
    assert.deepStrictEqual(await rows(), ALL.slice(0, 4));
    // Clavier + bouton « ‹ »
    await page.focus('.arch-row[data-arch="nuit"]');
    await page.keyboard.press('Enter');
    await page.click('[data-arch-back]');
    assert.deepStrictEqual(await rows(), ALL.slice(0, 4), 'filtre conservé');

    // Autre langue : noms et recherche traduits
    await page.click('[data-arch-state="all"]');
    await page.evaluate(() => I18n.setLang('en'));
    await page.fill('#arch-search', 'fossil');
    assert.deepStrictEqual(await rows(), ['nuit']);
    assert.match(await page.textContent('#collection-archives summary'), /Past seasons/);

    // Autre onglet puis retour : tout est replié ; objets du joueur intacts, origines comprises
    await page.evaluate(() => { _setCollectionTab('events'); _setCollectionTab('week'); });
    assert.deepStrictEqual(await rows(), []);
    assert.deepStrictEqual((await page.evaluate(() => GameState.collection)).sort(), [...ownedIds].sort());
    // Objet des origines trouvé en minant : ni archives dépliées ni pastille
    await page.evaluate(id => { GameState.collection = GameState.collection.filter(x => x !== id); switchView('dig'); clearNavBadge('collection'); Collection.add(id); handleFindDrop(Collection.getById(id)); }, origin[0]);
    assert.strictEqual(await page.evaluate(() => _collectionArchivesOpen), false);
    await page.waitForSelector('#discovery-modal:not([hidden])');
    console.log(w, 'ok');
    await ctx.close();
  }));
  await b.close();
  assert.deepStrictEqual(errors, []);
  console.log('OK');
})().catch(e => { console.error(e, errors); process.exit(1); });
