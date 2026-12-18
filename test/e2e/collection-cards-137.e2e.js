/**
 * Parcours Chromium réels du ticket #137 (PC 1280×900, smartphone 390×844), serveur de TEST seulement :
 *  - compte inscrit → GET /api/collection/cards = enabled (décision du propriétaire appliquée au démarrage du serveur de test) ;
 *  - Collection → 🎉 Événements : toucher un souvenir possédé ouvre une CARTE (cadre de rareté, n°, effets exacts, ×N,
 *    action « Échanger un double » seulement avec l'onglet Échanges ouvert) ; un « ? » ouvre un dos de carte sans rien révéler ;
 *  - objet de collection (semaine / archives) : carte « un seul exemplaire » ; drapeau OFF → ancienne fiche ;
 *  - clavier (Tab dans la fiche, Échap), NL, aucune barre horizontale, aucune erreur console.
 * Les données d'événement sont simulées côté navigateur (route /api/events) : aucune donnée réelle.
 *
 *   DB_FILE=test-137.sqlite PORT=3131 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3131 NODE_PATH=<playwright-core> node test/e2e/collection-cards-137.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3131';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });

const now = Date.now();
const iso = ms => new Date(ms).toISOString();
const EVENTS = {
  active: [{ id: 'noel_test', icon: '🎄', names: tx('Noël sous la mine'), taglines: tx('x'), startsAt: iso(now - 10 * 864e5), endsAt: iso(now + 10 * 864e5), items: [
    { id: 'etoile', found: true, foundAt: iso(now - 2 * 864e5), icon: '⭐', image: null, names: tx('Étoile du sapin'), descs: tx('Elle brillait tout en haut du sapin avant de tomber dans la mine.'), rarity: 'legendaire', no: 1,
      qty: 3, tradeable: 2, discovered: true, copies: [{ origin: 'mined', at: iso(now - 864e5) }, { origin: 'received', at: iso(now - 3600e3) }],
      bonus: { kind: 'damage_flat', value: 0.05, target: { type: 'all' }, schedule: {}, extras: [{ kind: 'coins_pct', value: 1, target: { type: 'category', id: 'pierre' }, schedule: { weekdays: [1] } }] } },
    { id: 'chaussette', found: true, foundAt: iso(now - 864e5), icon: '🧦', image: null, names: tx('Chaussette'), descs: tx('Une chaussette.'), rarity: 'commun', no: 2 },
    { id: 'secret1', found: false, rarity: 'epique' },
    { id: 'secret2', found: false, rarity: 'rare' },
  ] }],
  upcoming: [],
  souvenirs: [],
  souvenirBonus: { enabled: true, caps: {}, stacking: 'uncapped', count: 1 },
};

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.route('**/api/events', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(EVENTS) }));
    await page.route('**/api/souvenirs/trades/access', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ allowed: true, public: true, unread: 0 }) }));
    await page.route('**/api/souvenirs/trades', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access: { public: true },
      eligibility: { ok: true, reasons: [] }, limits: { done24h: 0, dailyMax: 5, pendingSent: 0, maxPending: 3, ttlHours: 48 }, myCards: [], trades: [], notices: [] }) }));
    await page.goto(BASE + '/');
    const user = `card${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.waitForFunction(() => _cardsAccess.enabled && _tradesAccess.allowed, null, { timeout: 15_000 }).catch(() => {});
    check(tag, 'serveur : cartes activées pour ce compte inscrit', await page.evaluate(() => _cardsAccess.enabled && DigCard.isEnabled()));

    // Fenêtres d'accueil d'un compte neuf (intro PvP, etc.) : hors périmètre, fermées pour le parcours
    await pause(1500);
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close());
      document.querySelectorAll('[role="dialog"]:not(#find-modal)').forEach(d => { d.hidden = true; d.style.display = 'none'; }); });
    // Souvenir du mois possédé ×3 avec effets
    await page.evaluate(() => { switchView('collection'); _setCollectionTab('events'); });
    await page.waitForSelector('#events-panel .find-card[data-item="etoile"]');
    if (mobile) await page.tap('#events-panel .find-card[data-item="etoile"]'); else await page.click('#events-panel .find-card[data-item="etoile"]');
    await page.waitForSelector('#find-modal:not([hidden]) #find-modal-card .dig-card');
    await pause(350);
    const a = await page.evaluate(() => {
      const c = document.querySelector('#find-modal-card .dig-card');
      const inner = document.getElementById('find-modal-inner');
      return { txt: c.innerText, cls: c.className, legacyHidden: getComputedStyle(document.getElementById('find-modal-title')).display === 'none',
        labelled: document.getElementById('find-modal').getAttribute('aria-labelledby'), title: document.getElementById('find-modal-card-title')?.textContent,
        overflowX: c.scrollWidth > c.clientWidth + 1 || inner.scrollWidth > inner.clientWidth + 1, docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        trade: !!document.querySelector('#find-modal-extra .fm-action'), tradeTxt: document.querySelector('#find-modal-extra .fm-action')?.textContent,
        cardW: c.getBoundingClientRect().width, focus: document.activeElement?.id };
    });
    check(tag, 'carte : cadre légendaire', /dc-rar-legendaire/.test(a.cls), a.cls);
    check(tag, 'carte : nom + n° 1/4 + collection', a.title === 'Étoile du sapin' && /N° 1\/4/.test(a.txt) && /Noël sous la mine/.test(a.txt));
    check(tag, 'carte : effets exacts (dégâts permanents actifs + pièces Pierre les lundis)', /\+0,05 dégât par coup sur tous les blocs/.test(a.txt) && /lundis/.test(a.txt) && /Permanent/i.test(a.txt), a.txt.replace(/\n/g, ' | ').slice(0, 400));
    check(tag, 'carte : Possédé ×3 + 2 doubles', /Possédé ×3/.test(a.txt) && /2 double/.test(a.txt));
    check(tag, 'carte : ancienne en-tête masquée, titre accessible = nom de la carte', a.legacyHidden && a.labelled === 'find-modal-card-title');
    check(tag, 'carte : aucune barre horizontale', !a.overflowX && !a.docOverflow, `${a.cardW}px`);
    check(tag, 'action « Échanger un double » présente', a.trade && /Échanger un double/.test(a.tradeTxt || ''));
    await page.screenshot({ path: `${SHOTS}/cards137-${tag}-souvenir.png` });
    await page.locator('#find-modal-inner').screenshot({ path: `${SHOTS}/cards137-${tag}-souvenir-card.png` }).catch(() => {});
    // Clavier : Tab atteint les actions et revient (focus gardé dans la fiche)
    const seen = [];
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => (document.getElementById('find-modal').contains(document.activeElement) ? (document.activeElement.className || document.activeElement.id) : 'DEHORS'))); }
    check(tag, 'clavier : focus reste dans la fiche et atteint « Échanger »', !seen.includes('DEHORS') && seen.some(s => /fm-action/.test(s)), seen.join(','));
    // Action d'échange → onglet Échanges
    await page.click('#find-modal-extra .fm-action');
    await pause(400);
    const tabNow = await page.evaluate(() => ({ tab: _collTab, hidden: document.getElementById('find-modal').hidden }));
    check(tag, 'Échanger → fiche fermée, onglet 🔄 Échanges', tabNow.tab === 'trades' && tabNow.hidden, JSON.stringify(tabNow));

    // Dos de carte (« ? ») : rien révélé
    await page.evaluate(() => _setCollectionTab('events'));
    await page.waitForSelector('#events-panel .find-card[data-item="secret1"]');
    await page.click('#events-panel .find-card[data-item="secret1"]');
    await page.waitForSelector('#find-modal:not([hidden]) .dig-card.dc-back');
    const b = await page.evaluate(() => ({ txt: document.querySelector('#find-modal-card .dig-card').innerText, img: !!document.querySelector('#find-modal-card img'),
      action: !!document.querySelector('#find-modal-extra .fm-action'), cls: document.querySelector('#find-modal-card .dig-card').className }));
    check(tag, 'dos de carte : rareté épique seule, aucun nom/effet/n°/action', /dc-rar-epique/.test(b.cls) && /Objet non découvert/.test(b.txt) && !/N°|Effets|Possédé/.test(b.txt) && !b.img && !b.action, b.txt.replace(/\n/g, ' | '));
    await page.screenshot({ path: `${SHOTS}/cards137-${tag}-back.png` });
    await page.keyboard.press('Escape');
    check(tag, 'Échap ferme la fiche', await page.evaluate(() => document.getElementById('find-modal').hidden));

    // Souvenir ×1 sans effet : pas de bloc d'effets, pas d'action d'échange
    await page.click('#events-panel .find-card[data-item="chaussette"]');
    await page.waitForSelector('#find-modal:not([hidden]) .dig-card');
    const c = await page.evaluate(() => ({ fx: !!document.querySelector('#find-modal-card .dc-fx'), action: !!document.querySelector('#find-modal-extra .fm-action'), txt: document.querySelector('#find-modal-card').innerText }));
    check(tag, 'souvenir ×1 sans effet : aucun bloc d\'effets ni action', !c.fx && !c.action && /Possédé ×1/.test(c.txt));
    await page.keyboard.press('Escape');

    // Objet de collection (origines) possédé : carte « un seul exemplaire »
    const d = await page.evaluate(() => {
      const f = Collection.FINDS[0];
      if (!GameState.collection.includes(f.id)) GameState.collection.push(f.id);
      const s = Collection.SERIES.find(x => x.id === (f.seriesId || 'origines'));
      showFindSheet(f, s, {});
      const card = document.querySelector('#find-modal-card .dig-card');
      return { txt: card ? card.innerText : '', cls: card ? card.className : '' };
    });
    check(tag, 'objet de collection : carte, n°, un seul exemplaire, jamais ×N', /N° \d+\/\d+/.test(d.txt) && /Un seul exemplaire/.test(d.txt) && !/×\d/.test(d.txt), d.txt.replace(/\n/g, ' | '));
    await page.screenshot({ path: `${SHOTS}/cards137-${tag}-weekly.png` });
    await page.keyboard.press('Escape');

    // NL
    await page.evaluate(() => I18n.setLang('nl'));
    await page.click('#events-panel .find-card[data-item="etoile"]').catch(async () => { await page.evaluate(() => _setCollectionTab('events')); await page.click('#events-panel .find-card[data-item="etoile"]'); });
    await page.waitForSelector('#find-modal:not([hidden]) .dig-card');
    const nl = await page.evaluate(() => document.querySelector('#find-modal-card').innerText);
    check(tag, 'NL : textes de la carte traduits', /Souvenir van de maand/.test(nl) && /Effecten in het spel/.test(nl) && /In bezit ×3/.test(nl), nl.replace(/\n/g, ' | ').slice(0, 200));
    await page.keyboard.press('Escape');
    await page.evaluate(() => I18n.setLang('fr'));

    // Aperçu d'échange (cartes compactes) dans la largeur de l'écran
    const p = await page.evaluate(() => {
      const box = document.createElement('div'); box.className = 'trd-preview'; box.id = 'test-preview';
      box.style.cssText = 'position:fixed;left:8px;right:8px;top:80px;z-index:9999;background:#111;padding:8px';
      const c = o => DigCard.html({ found: true, kind: 'monthly', compact: true, lang: 'fr', ...o });
      box.innerHTML = `<div class="trd-preview-side"><p class="trd-preview-label">Tu donnes</p>${c({ name: 'Étoile du sapin', icon: '⭐', rarity: 'legendaire', rarityLabel: 'Légendaire', setIcon: '🎄', setName: 'décembre 2026', qty: 3 })}</div>`
        + `<span class="trd-preview-arrow">⇄</span><div class="trd-preview-side"><p class="trd-preview-label">Tu reçois</p>${c({ name: 'Boule de verre', icon: '🔮', rarity: 'rare', rarityLabel: 'Rare', setIcon: '🎄', setName: 'décembre 2026' })}</div>`;
      document.body.appendChild(box);
      return { over: box.scrollWidth > box.clientWidth + 1 };
    });
    check(tag, 'aperçu d\'échange compact : tient dans l\'écran', !p.over);
    await page.locator('#test-preview').screenshot({ path: `${SHOTS}/cards137-${tag}-trade-preview.png` });
    await page.evaluate(() => document.getElementById('test-preview').remove());

    // Drapeau OFF → ancienne fiche
    const off = await page.evaluate(() => {
      _cardsAccess = { enabled: false }; DigCard.setEnabled(false);
      const f = Collection.FINDS[0];
      showFindSheet(f, Collection.SERIES.find(x => x.id === (f.seriesId || 'origines')), {});
      const r = { cardHidden: document.getElementById('find-modal-card').hidden, title: getComputedStyle(document.getElementById('find-modal-title')).display !== 'none',
        labelled: document.getElementById('find-modal').getAttribute('aria-labelledby') };
      return r;
    });
    check(tag, 'drapeau OFF : ancienne fiche', off.cardHidden && off.title && off.labelled === 'find-modal-title', JSON.stringify(off));
    check(tag, 'aucune erreur console', !errors.length, errors.join(' | ').slice(0, 300));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
