/**
 * Parcours Chromium réel du ticket #164 (points « nouveau » + récapitulatif illustré), serveur de TEST seulement.
 *  1. base de test : inventaire, monuments, village, créatures, échanges, compagnies et duels ouverts à tous ;
 *  2. compte neuf : AUCUN point tant que le palier de blocs n'est pas atteint (déblocage progressif) ;
 *  3. palier atteint : points sur Collection, Saison, Village, onglets Inventaire/Échanges, sans décaler les onglets ;
 *  4. consultation : Inventaire → onglet Inventaire vu (point retiré), Monuments → vu, Échanges → vu ; parents mis à jour ;
 *  5. autre appareil (nouveau contexte, même compte) : l'état vient du serveur ;
 *  6. récapitulatif : nouveauté importante illustrée à la une, bouton direct → Collection › Inventaire › Monuments ;
 *  7. 320×640, 390×844, 1280×900 ; FR puis EN/NL/ES ; aucun débordement horizontal, aucune erreur JS.
 *
 *   NODE_ENV=development DB_FILE=test-164.sqlite PORT=3164 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3164 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/discovery-164.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3164';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
if (!ADMIN) throw new Error('DIG_E2E_ADMIN requis (secret admin de la base de test).');
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const PW = `${process.env.HOME}/.cache/ms-playwright`;   // Chromium complet ou « headless shell », selon ce qui est installé
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const pause = ms => new Promise(r => setTimeout(r, ms));
const out = [];
const check = (ok, msg) => { out.push(`${ok ? 'OK ' : 'KO '} ${msg}`); if (!ok) process.exitCode = 1; };
const admin = async (method, path, body) => {
  const r = await fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch (_) { /* vide */ }
  return { status: r.status, data };
};
const dots = page => page.evaluate(() => [...document.querySelectorAll('[data-disc-node]')]
  .filter(e => e.querySelector(':scope > .disc-dot') && e.getClientRects().length).map(e => e.dataset.discNode).sort());
const dismiss = page => page.evaluate(() => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { d.hidden = true; });
  document.body.classList.remove('wn-open');
});
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

(async () => {
  const note = 'parcours #164 (base de test)';
  for (const k of ['inventory', 'monuments', 'village', 'creatures']) {
    const r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note });
    out.push(`·   ${k} public : ${r.status}`);
  }
  out.push(`·   échanges : ${(await admin('PUT', '/api/admin/souvenirs/settings', { settings: { trades_enabled: 1 }, go: 'GO', confirm: true })).status}`);
  out.push(`·   compagnies : ${(await admin('PUT', '/api/admin/companies/settings', { mode: 'on', note })).status}`);
  out.push(`·   duels : ${(await admin('PUT', '/api/admin/pvp/settings', { mode: 'on', go: 'GO', note })).status}`);

  const browser = await chromium.launch({ executablePath: EXE });
  const runs = [[390, 844, 'mob390', 'fr'], [320, 640, 'mob320', 'fr'], [1280, 900, 'pc', 'fr'], [390, 844, 'mob390', 'en'], [390, 844, 'mob390', 'nl'], [320, 640, 'mob320', 'es']];
  for (const [w, h, tag, lang] of runs) {
    const mobile = tag !== 'pc';
    const id = `${tag}-${lang}`;
    const mk = async () => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
      await ctx.addInitScript(l => { try { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) { /* about:blank */ } }, lang);
      return ctx;
    };
    const ctx = await mk();
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/');
    const user = `d164${tag.slice(-3)}${lang}${Date.now() % 100000}`;
    await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await pause(1800);
    await dismiss(page);

    // 2. Compte neuf : aucun point avant le palier
    const pend0 = await page.evaluate(() => DigDiscover.pending());
    check(pend0.length === 0, `${id} : compte neuf, aucun point avant le palier (${pend0.join(',') || '∅'})`);
    const tabsBefore = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav .nav-btn, #collection-tabs .coll-tab')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.width)]; }));

    // 3. Palier atteint (simulation locale du compteur de blocs : l'affichage seulement)
    await page.evaluate(() => { GameState.stats.blocksDestroyed = 1000; DigDiscover.render(); });
    await pause(200);
    const d1 = await dots(page);
    for (const n of ['nav:collection', 'hdr:season', 'nav:village']) check(d1.includes(n), `${id} : point sur ${n}`);
    const tabsAfter = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav .nav-btn, #collection-tabs .coll-tab')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.width)]; }));
    check(JSON.stringify(tabsBefore) === JSON.stringify(tabsAfter), `${id} : aucun onglet décalé par les points`);
    const aria = await page.evaluate(() => { const b = document.querySelector('.nav-btn[data-view="collection"]'); const d = document.getElementById(b.getAttribute('aria-describedby') || '-'); return d ? d.textContent : ''; });
    check(aria.length > 3, `${id} : point annoncé aux lecteurs d'écran (« ${aria} »)`);
    if (lang === 'fr') await page.screenshot({ path: `${SHOTS}/d164-${id}-1-nav.png` });

    // 4. Collection → onglets Inventaire / Échanges marqués ; consultation effective
    await page.click('.nav-btn[data-view="collection"]');
    await pause(500);
    const d2 = await dots(page);
    check(d2.includes('coll:inventory') && d2.includes('coll:trades'), `${id} : points sur les onglets Inventaire et Échanges (${d2.join(',')})`);
    if (lang === 'fr') await page.screenshot({ path: `${SHOTS}/d164-${id}-2-collection.png` });
    await page.click('#coll-tab-inventory');
    await page.waitForSelector('.mon-tabs');
    await pause(900);
    const d3 = await dots(page);
    check(!d3.includes('inv:inv'), `${id} : onglet Inventaire consulté → point retiré`);
    check(d3.includes('inv:mon') && d3.includes('inv:egg') && d3.includes('coll:creatures'), `${id} : points sur Monuments, Objets spéciaux, Diglings (${d3.join(',')})`);
    check(d3.includes('coll:inventory'), `${id} : parent Inventaire garde son point tant qu'un sous-onglet est nouveau`);
    if (lang === 'fr') await page.screenshot({ path: `${SHOTS}/d164-${id}-3-inventaire.png` });
    for (const k of ['mon', 'egg']) {
      await page.click(`.mon-tab[data-disc-node="inv:${k}"]`);
      await pause(700);
    }
    const d4 = await dots(page);
    check(!d4.some(n => n.startsWith('inv:')) && !d4.includes('coll:inventory'), `${id} : sous-onglets consultés → Inventaire sans point (${d4.join(',')})`);
    await page.click('#coll-tab-creatures');   // #192 : Diglings au premier niveau
    await pause(900);
    await page.click('#coll-tab-trades');
    await pause(700);
    const d5 = await dots(page);
    check(!d5.includes('coll:trades') && !d5.includes('nav:collection'), `${id} : Échanges consulté → Collection sans point (${d5.join(',')})`);
    check(d5.includes('hdr:season') && d5.includes('nav:village'), `${id} : Saison et Village gardent leur point`);
    check(!(await overflow(page)), `${id} : aucun débordement horizontal (Collection)`);

    // 5. Autre appareil : même compte, état serveur
    const cookies = await ctx.cookies();
    const ctx2 = await mk();
    await ctx2.addCookies(cookies);
    const p2 = await ctx2.newPage();
    p2.on('pageerror', e => errors.push(`(2) ${e.message}`));
    await p2.goto(BASE + '/');
    await p2.waitForSelector('#block-name:not(:empty)');
    await pause(1800);
    await p2.evaluate(() => { GameState.stats.blocksDestroyed = 1000; DigDiscover.render(); });
    const pend2 = await p2.evaluate(() => DigDiscover.pending());
    check(!pend2.some(k => ['inventory', 'monuments', 'eggs', 'creatures', 'trades'].includes(k)) && pend2.includes('village'),
      `${id} : 2e appareil → état serveur (${pend2.join(',')})`);
    await ctx2.close();

    // Village : ouvrir l'onglet le consulte
    await dismiss(page);
    await page.click('.nav-btn[data-view="village"]');
    await pause(900);
    check(!(await page.evaluate(() => DigDiscover.pending())).includes('village'), `${id} : Village ouvert → consulté`);
    await page.evaluate(() => switchView('dig'));

    // 6. Récapitulatif illustré + bouton direct
    const cr = await admin('POST', '/api/admin/news', { titles: { fr: 'Monuments : une galerie illustrée', en: 'Monuments: an illustrated gallery', nl: 'Monumenten: een geïllustreerde galerij', es: 'Monumentos: una galería ilustrada' },
      summaries: { fr: 'Chaque don fait grandir le monument.', en: 'Every donation makes the monument grow.', nl: 'Elke gift laat het monument groeien.', es: 'Cada donación hace crecer el monumento.' },
      kind: 'feature', importance: 'major', appLink: 'monuments', imageUrl: '/assets/village/v1/house-1-256.webp', icon: '🗿' });
    const nid = cr.data && cr.data.item && cr.data.item.id;
    if (nid) await admin('POST', `/api/admin/news/${nid}/publish`, {});
    const cr2 = await admin('POST', '/api/admin/news', { titles: { fr: 'Petit plus', en: 'Small extra', nl: 'Klein extraatje', es: 'Pequeño extra' }, summaries: { fr: 'Un détail.' }, kind: 'feature', importance: 'minor', appLink: 'collection' });
    if (cr2.data && cr2.data.item) await admin('POST', `/api/admin/news/${cr2.data.item.id}/publish`, {});
    await page.evaluate(() => DigNews.openRecap());
    await page.waitForSelector('#whatsnew-recap:not([hidden]) .wn-hero');
    await pause(600);
    const hero = await page.evaluate(() => {
      const h = document.querySelector('.wn-hero'); const img = h.querySelector('img'); const b = h.querySelector('.wn-go');
      const r = b.getBoundingClientRect();
      return { img: !!img && img.complete && img.naturalWidth > 0, btn: b.textContent, visible: r.bottom <= window.innerHeight && r.top >= 0, thumbs: document.querySelectorAll('#wn-recap-body .wn-item.has-thumb .nm-thumb').length };
    });
    check(hero.img, `${id} : image de la nouveauté à la une chargée`);
    check(hero.visible, `${id} : bouton direct visible sans défiler (« ${hero.btn} »)`);
    check(hero.thumbs >= 1, `${id} : autres nouveautés en liste illustrée (${hero.thumbs})`);
    check(!(await overflow(page)), `${id} : aucun débordement horizontal (récapitulatif)`);
    await page.screenshot({ path: `${SHOTS}/d164-${id}-4-recap.png` });
    await page.click('.wn-hero .wn-go');
    await pause(1000);
    const where = await page.evaluate(() => ({ coll: !document.getElementById('view-collection').classList.contains('hidden'),
      inv: document.getElementById('coll-tab-inventory').getAttribute('aria-selected'), sub: (document.querySelector('.mon-tab[aria-selected="true"]') || {}).dataset?.discNode }));
    check(where.coll && where.inv === 'true' && where.sub === 'inv:mon', `${id} : bouton direct → Collection › Inventaire › Monuments (${JSON.stringify(where)})`);
    if (nid) await admin('POST', `/api/admin/news/${nid}/archive`, {});
    if (cr2.data && cr2.data.item) await admin('POST', `/api/admin/news/${cr2.data.item.id}/archive`, {});

    check(errors.length === 0, `${id} : aucune erreur JS${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await ctx.close();
  }
  await browser.close();
  console.log(out.join('\n'));
  console.log(`${out.filter(l => l.startsWith('OK')).length} OK, ${out.filter(l => l.startsWith('KO')).length} KO`);
})().catch(e => { console.error(e); process.exit(1); });
