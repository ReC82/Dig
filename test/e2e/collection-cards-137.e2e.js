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
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob'], [320, 640, 'm320']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.route('**/api/events', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(EVENTS) }));
    await page.route('**/api/souvenirs/trades/access', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ allowed: true, public: true, unread: 0 }) }));
    const MY = [{ eventId: 'noel_test', itemId: 'etoile', names: tx('Étoile du sapin'), icon: '⭐', image: null, rarity: 'legendaire', month: '2026-12', eventIcon: '🎄', qty: 3, tradeable: 2, reserved: 0 }];
    await page.route('**/api/souvenirs/trades', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access: { public: true },
      eligibility: { ok: true, reasons: [] }, limits: { done24h: 1, dailyMax: 5, pendingSent: 0, maxPending: 3, ttlHours: 48 }, myCards: MY, trades: [], notices: [] }) }));
    const OFFER = { id: 7, version: 1, from: 'autre', offer: { eventId: 'noel_test', itemId: 'boule', names: tx('Boule de verre'), icon: '🔮', rarity: 'rare', month: '2026-12' },
      want: MY[0], compatible: true, newForMe: true };
    await page.route('**/api/souvenirs/trades/offers', r => r.request().method() === 'GET'
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ offers: [OFFER], counts: { all: 1, compatible: 1, missing: 1 }, wantable: [] }) })
      : r.fulfill({ status: 500, body: '{}' }));
    await page.route('**/api/souvenirs/trades/suggestions', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ players: [] }) }));
    const posts = [];
    page.on('request', rq => { if (rq.method() === 'POST' && /\/api\/souvenirs\/trades/.test(rq.url()) && !/notices\/seen/.test(rq.url())) posts.push(rq.url()); });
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
        trade: !!document.querySelector('#find-modal-actions .fm-action'), tradeTxt: document.querySelector('#find-modal-actions .fm-action')?.textContent,
        cardW: c.getBoundingClientRect().width, focus: document.activeElement?.id };
    });
    // Recette du 19/12 : action et ✕ visibles SANS défiler, histoire/provenance repliées, disponibilité ≠ effet permanent
    const r19 = await page.evaluate(() => {
      const vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5; };
      const acc = [...document.querySelectorAll('#find-modal-inner .fm-acc')];
      return { x: vis(document.getElementById('btn-find-modal-x')), act: vis(document.querySelector('#find-modal-actions .fm-action')),
        close: vis(document.getElementById('btn-find-modal-close')), scrollTop: document.getElementById('find-modal-inner').scrollTop,
        accs: acc.map(d => d.querySelector('summary').textContent), anyOpen: acc.some(d => d.open),
        storyOnCard: /tout en haut du sapin/.test(document.querySelector('#find-modal-card').innerText), focus: document.activeElement?.id };
    });
    check(tag, '19/12 : ✕ en haut, « Échanger un double » et Fermer visibles dès l\'ouverture (sans défiler)', r19.x && r19.act && r19.close && r19.scrollTop === 0, JSON.stringify(r19));
    check(tag, '19/12 : histoire + provenance repliées par défaut, hors recto', r19.accs.some(t => /Histoire/.test(t)) && r19.accs.some(t => /Provenance/.test(t)) && !r19.anyOpen && !r19.storyOnCard, r19.accs.join(' / '));
    check(tag, '19/12 : focus initial sur ✕', r19.focus === 'btn-find-modal-x', r19.focus);
    check(tag, '19/12 : disponibilité « Trouvable… » distincte de « Effet permanent »', /Trouvable en minant jusqu/.test(a.txt) && /Effet permanent/.test(a.txt) && !/(^|\n)Jusqu/.test(a.txt), a.txt.replace(/\n/g, ' | ').slice(-200));
    const dupNote = await page.evaluate(() => document.querySelector('#find-modal-extra .fm-note')?.textContent || '');
    check(tag, '19/12 : note des doubles à jour (échanges ouverts)', /onglet 🔄 Échanges/.test(dupNote) && !/ouverture des échanges/.test(dupNote), dupNote);
    await page.click('#find-modal-inner .fm-acc summary');
    check(tag, '19/12 : section repliée s\'ouvre au toucher', await page.evaluate(() => document.querySelector('#find-modal-inner .fm-acc').open && /tout en haut du sapin/.test(document.querySelector('#find-modal-inner .fm-acc').innerText)));
    await page.evaluate(() => { document.getElementById('find-modal-inner').scrollTop = 1e6; });
    await pause(150);
    check(tag, '19/12 : ✕ et barre d\'actions restent visibles après défilement', await page.evaluate(() => {
      const v = e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 0.5; };
      return v(document.getElementById('btn-find-modal-x')) && v(document.querySelector('#find-modal-actions .fm-action'));
    }));
    await page.evaluate(() => { document.getElementById('find-modal-inner').scrollTop = 0; });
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
    // Action d'échange → onglet Échanges, carte présélectionnée et visible, rien d'envoyé
    await page.click('#find-modal-actions .fm-action');
    await page.waitForSelector('.trd-selbar .trd-card', { timeout: 5000 }).catch(() => {});
    await pause(300);
    const tabNow = await page.evaluate(() => ({ tab: _collTab, hidden: document.getElementById('find-modal').hidden,
      sel: document.querySelector('.trd-selbar')?.innerText || '', chip: document.querySelector('[data-trd-filter="sel"]')?.getAttribute('aria-pressed'),
      offers: document.querySelectorAll('.trd-offer').length, intro: !!document.querySelector('.trd-pane details'), quota: document.querySelector('.trd-quota')?.textContent,
      info: document.querySelector('.trd-info-btn')?.getAttribute('aria-expanded'), over: document.documentElement.scrollWidth > innerWidth + 1 }));
    check(tag, 'Échanger → fiche fermée, onglet 🔄 Échanges', tabNow.tab === 'trades' && tabNow.hidden, JSON.stringify(tabNow));
    check(tag, '19/12 : carte présélectionnée visible + filtre « Contre ma carte » actif', /Carte choisie/.test(tabNow.sel) && /Étoile du sapin/.test(tabNow.sel) && tabNow.chip === 'true' && tabNow.offers === 1, JSON.stringify(tabNow));
    check(tag, '19/12 : écran compact (pas d\'intro dans le flux, quotas courts, ℹ️ fermé)', !tabNow.intro && /1\/5/.test(tabNow.quota || '') && tabNow.info === 'false' && !tabNow.over, JSON.stringify(tabNow));
    await page.click('.trd-info-btn');
    check(tag, '19/12 : ℹ️ ouvre les règles à la demande', await page.evaluate(() => /1 contre 1/.test(document.getElementById('trd-rules')?.innerText || '') && document.querySelector('.trd-info-btn').getAttribute('aria-expanded') === 'true'));
    await page.screenshot({ path: `${SHOTS}/cards137-${tag}-trades-preselect.png` });
    // Publier : la carte choisie est déjà « Tu donnes » (cochée), rien n'est envoyé sans clic sur Publier
    await page.click('.trd-publish');
    const pub = await page.evaluate(() => [...document.querySelectorAll('.trd-pub .trd-pick-btn[aria-checked="true"]')].map(b => b.innerText).join('|'));
    check(tag, '19/12 : publication → double choisi présélectionné', /Étoile du sapin/.test(pub), pub);
    await page.click('.trd-pub .mon-cancel');
    // Sous-onglet Privé : sélection conservée et visible
    await page.click('[data-trd-tab="new"]');
    await pause(200);
    check(tag, '19/12 : sélection conservée dans « Privé »', await page.evaluate(() => !!document.querySelector('.trd-selbar') && !!document.querySelector('.trd-pick-btn[aria-checked="true"]')));
    // Retour vers la Collection : même carte focalisée
    await page.click('.trd-back');
    await pause(500);
    const back = await page.evaluate(() => ({ tab: _collTab, focus: document.activeElement?.dataset?.item }));
    check(tag, '19/12 : « ‹ Collection » revient sur la carte d\'origine', back.tab === 'events' && back.focus === 'etoile', JSON.stringify(back));
    check(tag, '19/12 : aucune proposition envoyée automatiquement', posts.length === 0, posts.join(','));
    // Raccourci de la grille (double libre) → même présélection
    await page.waitForSelector('#events-panel .find-trade[data-trade-item="etoile"]');
    const grid = await page.evaluate(() => {
      const hs = [...document.querySelectorAll('#events-panel .event-series .find-card')].map(c => Math.round(c.getBoundingClientRect().height));
      const names = [...document.querySelectorAll('#events-panel .event-series .find-name')].every(n => n.scrollWidth <= n.clientWidth + 1 && getComputedStyle(n).textOverflow !== 'ellipsis');
      // Alignement mesuré par ligne de la grille (3 colonnes à 320 px, 4 au-delà) : position relative au haut de la case
      const rel = sel => [...document.querySelectorAll('#events-panel .event-series .find-card')].map(c => { const e = c.querySelector(sel).getBoundingClientRect(); const r = c.getBoundingClientRect(); return Math.round(sel === '.find-rar' ? e.bottom - r.top : e.top + e.height / 2 - r.top); });
      const rars = rel('.find-rar'), icons = rel('.find-icon');
      return { hs, names, rarAligned: Math.max(...rars) - Math.min(...rars) <= 1, iconAligned: Math.max(...icons) - Math.min(...icons) <= 1, rars, icons, noTradeOnSingle: !document.querySelector('.find-trade[data-trade-item="chaussette"]') };
    });
    check(tag, '19/12 : grille de hauteur homogène, noms entiers', new Set(grid.hs).size === 1 && grid.names && grid.rarAligned && grid.iconAligned, JSON.stringify(grid));
    check(tag, '19/12 : raccourci 🔄 seulement sur un double libre', grid.noTradeOnSingle);
    await page.screenshot({ path: `${SHOTS}/cards137-${tag}-grid.png` });
    await page.click('#events-panel .find-trade[data-trade-item="etoile"]');
    await page.waitForSelector('.trd-selbar .trd-card', { timeout: 5000 }).catch(() => {});
    check(tag, '19/12 : raccourci de la grille → Échanges avec la carte choisie', await page.evaluate(() => _collTab === 'trades' && /Étoile du sapin/.test(document.querySelector('.trd-selbar')?.innerText || '')));
    // Pastille de notification hors flux : libellé de l'onglet Échanges aligné avec et sans pastille
    const dot = await page.evaluate(async () => {
      const lab = id => document.querySelector(`#${id} span[data-i18n]`).getBoundingClientRect();
      const d = document.getElementById('trades-dot');
      d.hidden = true; const a0 = lab('coll-tab-trades'); const e0 = lab('coll-tab-events');
      d.hidden = false; await new Promise(r => requestAnimationFrame(r)); const a1 = lab('coll-tab-trades');
      const dr = d.getBoundingClientRect(); const tb = document.getElementById('coll-tab-trades').getBoundingClientRect();
      const res = { same: Math.abs(a0.top - a1.top) < 0.5 && Math.abs(a0.left - a1.left) < 0.5, alignedWithEvents: Math.abs(a0.top - e0.top) < 1.5 || Math.abs(a0.bottom - e0.bottom) < 1.5,
        inside: dr.right <= tb.right + 0.5 && dr.top >= tb.top - 0.5, a0: a0.top, a1: a1.top, e0: e0.top };
      return res;
    });
    check(tag, '19/12 : pastille Échanges hors flux (libellé immobile, dans l\'onglet)', dot.same && dot.inside, JSON.stringify(dot));
    await page.locator('#collection-tabs').screenshot({ path: `${SHOTS}/cards137-${tag}-tabs-dot.png` }).catch(() => {});
    await page.evaluate(() => { document.getElementById('trades-dot').hidden = true; });

    // Dos de carte (« ? ») : rien révélé
    await page.evaluate(() => _setCollectionTab('events'));
    await page.waitForSelector('#events-panel .find-card[data-item="secret1"]');
    await page.click('#events-panel .find-card[data-item="secret1"]');
    await page.waitForSelector('#find-modal:not([hidden]) .dig-card.dc-back');
    const b = await page.evaluate(() => ({ txt: document.querySelector('#find-modal-card .dig-card').innerText, img: !!document.querySelector('#find-modal-card img'),
      action: !!document.querySelector('#find-modal-inner .fm-action'), cls: document.querySelector('#find-modal-card .dig-card').className }));
    check(tag, 'dos de carte : rareté épique seule, aucun nom/effet/n°/action', /dc-rar-epique/.test(b.cls) && /Objet non découvert/.test(b.txt) && !/N°|Effets|Possédé/.test(b.txt) && !b.img && !b.action, b.txt.replace(/\n/g, ' | '));
    await page.screenshot({ path: `${SHOTS}/cards137-${tag}-back.png` });
    await page.keyboard.press('Escape');
    check(tag, 'Échap ferme la fiche', await page.evaluate(() => document.getElementById('find-modal').hidden));

    // Souvenir ×1 sans effet : pas de bloc d'effets, pas d'action d'échange
    await page.click('#events-panel .find-card[data-item="chaussette"]');
    await page.waitForSelector('#find-modal:not([hidden]) .dig-card');
    const c = await page.evaluate(() => ({ fx: !!document.querySelector('#find-modal-card .dc-fx'), action: !!document.querySelector('#find-modal-inner .fm-action'), txt: document.querySelector('#find-modal-card').innerText }));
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

    // EN / NL / ES : carte, barre d'actions et écran Échanges traduits, sans débordement
    const LANGS = { en: [/Souvenir of the month/, /Can be mined until/, /Permanent effect/, /Trade a duplicate/, /Chosen card/],
      nl: [/Souvenir van de maand/, /Te vinden tijdens het graven/, /Blijvend effect/, /Een dubbele ruilen/, /Gekozen kaart/],
      es: [/Recuerdo del mes/, /Se puede encontrar minando/, /Efecto permanente/, /Intercambiar un repetido/, /Carta elegida/] };
    for (const [lg, re] of Object.entries(LANGS)) {
      await page.evaluate(l => { I18n.setLang(l); _setCollectionTab('events'); }, lg);
      await page.waitForSelector('#events-panel .find-card[data-item="etoile"]');
      await page.click('#events-panel .find-card[data-item="etoile"]');
      await page.waitForSelector('#find-modal:not([hidden]) .dig-card');
      const L1 = await page.evaluate(() => ({ card: document.querySelector('#find-modal-card').innerText, act: document.querySelector('#find-modal-actions .fm-action')?.textContent || '',
        over: document.getElementById('find-modal-inner').scrollWidth > document.getElementById('find-modal-inner').clientWidth + 1,
        actVis: (() => { const r = document.querySelector('#find-modal-actions .fm-action').getBoundingClientRect(); return r.bottom <= innerHeight + 0.5; })() }));
      check(tag, `${lg.toUpperCase()} : carte + action traduites, visibles, sans débordement`, re[0].test(L1.card) && re[1].test(L1.card) && re[2].test(L1.card) && re[3].test(L1.act) && !L1.over && L1.actVis, L1.card.replace(/\n/g, ' | ').slice(0, 160));
      await page.click('#find-modal-actions .fm-action');
      await page.waitForSelector('.trd-selbar', { timeout: 5000 }).catch(() => {});
      const L2 = await page.evaluate(() => ({ sel: document.querySelector('.trd-selbar')?.innerText || '', over: document.documentElement.scrollWidth > innerWidth + 1,
        tabsOver: [...document.querySelectorAll('.trd-tabs .mon-tab')].some(b => b.scrollWidth > b.clientWidth + 1) }));
      check(tag, `${lg.toUpperCase()} : écran Échanges traduit, sans débordement`, re[4].test(L2.sel) && !L2.over, JSON.stringify(L2));
      if (lg === 'nl' && tag === 'm320') await page.screenshot({ path: `${SHOTS}/cards137-${tag}-trades-nl.png` });
    }
    await page.evaluate(() => { I18n.setLang('fr'); _setCollectionTab('events'); });
    await page.waitForSelector('#events-panel .find-card[data-item="etoile"]');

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
