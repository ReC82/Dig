/**
 * Parcours Chromium réel du ticket #167 (lot 1 du rattrapage graphique), serveur de TEST seulement :
 *  1. au démarrage, les 3 pictogrammes préparés (art/ui-icons) sont servis par /api/ui-icons ;
 *  2. barre du bas : onglet Village illustré, même taille que les autres onglets ;
 *  3. minage : icône ronde des runes illustrée (grisée sans stock, comme avant), sans chevaucher le bloc ;
 *  4. Collection → Inventaire : onglet « Objets spéciaux » précédé de l'œuf mystère, libellé conservé ;
 *  5. repli : image en échec → emoji d'origine ; 320×640, 390×844, 1280×900 ; aucun débordement, aucune erreur JS.
 *
 *   NODE_ENV=development DB_FILE=test-167.sqlite PORT=3167 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3167 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/ui-icons-167.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3167';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
if (!ADMIN) throw new Error('DIG_E2E_ADMIN requis (secret admin de la base de test).');
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const pause = ms => new Promise(r => setTimeout(r, ms));
const out = [];
const check = (ok, msg) => { out.push(`${ok ? 'OK ' : 'KO '} ${msg}`); if (!ok) process.exitCode = 1; };
const admin = async (method, path, body) => {
  const r = await fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: body ? JSON.stringify(body) : undefined });
  return r.status;
};
const dismiss = page => page.evaluate(() => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { d.hidden = true; });
  document.body.classList.remove('wn-open');
});

(async () => {
  for (const k of ['inventory', 'village', 'creatures', 'runes']) out.push(`·   ${k} public : ${await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'parcours #167 (base de test)' })}`);
  const icons = (await (await fetch(`${BASE}/api/ui-icons`)).json()).icons;
  for (const id of ['village', 'runes', 'objets_speciaux']) check(/^\/media\/icons\/[a-f0-9]{16}\.webp$/.test(icons[id] || ''), `/api/ui-icons sert ${id} (${icons[id]})`);

  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[390, 844, 'mob390'], [320, 640, 'mob320'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { try { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) { /* about:blank */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const user = `u167${tag.slice(-3)}${Date.now() % 100000}`;
    await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await pause(1800);
    await dismiss(page);

    // 2. Barre du bas : Village illustré, aligné sur les autres onglets
    await page.waitForSelector('.nav-btn[data-view="village"]:not([hidden])', { timeout: 8000 }).catch(() => {});
    const nav = await page.evaluate(() => {
      const box = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) }; };
      const img = document.querySelector('.nav-btn[data-view="village"] .nav-icon img.ui-ico');
      return { img: !!img && img.complete && img.naturalWidth > 0, v: box('.nav-btn[data-view="village"] .nav-icon img.ui-ico'), c: box('.nav-btn[data-view="collection"] .nav-icon img.ui-ico'),
        label: document.querySelector('.nav-btn[data-view="village"] .nav-label')?.textContent, aria: document.querySelector('.nav-btn[data-view="village"]')?.getAttribute('aria-label') };
    });
    check(nav.img, `${tag} : onglet Village illustré (image chargée)`);
    check(nav.v && (!nav.c || (nav.v.w === nav.c.w && nav.v.y === nav.c.y)), `${tag} : même taille/alignement que Collection (${JSON.stringify(nav.v)} / ${JSON.stringify(nav.c)})`);
    check(!!nav.label && !!nav.aria && !/🏡/.test(nav.label), `${tag} : libellé et nom accessible conservés (« ${nav.label} » / « ${nav.aria} »)`);

    // 3. Minage : icône ronde des runes
    await page.waitForSelector('#rune-quick:not([hidden])', { timeout: 10000 }).catch(() => {});
    await pause(300);
    const rq = await page.evaluate(() => {
      const b = document.getElementById('rune-quick'); if (!b || b.hidden) return null;
      const img = b.querySelector('.rune-quick-ico img.ui-ico'); const r = b.getBoundingClientRect(); const k = document.getElementById('block').getBoundingClientRect();
      const ir = img && img.getBoundingClientRect();
      return { img: !!img && img.complete && img.naturalWidth > 0, off: b.classList.contains('is-off'), size: ir && [Math.round(ir.width), Math.round(ir.height)], btn: [Math.round(r.width), Math.round(r.height)],
        overlap: !(r.right <= k.left || r.left >= k.right || r.bottom <= k.top || r.top >= k.bottom), aria: b.getAttribute('aria-label') };
    });
    check(rq && rq.img, `${tag} : icône des runes illustrée (${JSON.stringify(rq)})`);
    check(rq && rq.off && /Boutique/.test(rq.aria || ''), `${tag} : sans stock, toujours grisée avec son libellé`);
    check(rq && rq.btn[0] >= 44 && !rq.overlap, `${tag} : zone tactile ≥ 44 px, sans chevaucher le bloc`);
    await page.screenshot({ path: `${SHOTS}/u167-${tag}-1-minage.png` });

    // 4. Collection → Inventaire → onglet Objets spéciaux
    await page.click('.nav-btn[data-view="collection"]');
    await pause(500);
    await page.click('#coll-tab-inventory');
    await page.waitForSelector('.mon-tabs');
    await pause(900);
    const tab = await page.evaluate(() => {
      const b = document.querySelector('.mon-tab[data-disc-node="inv:egg"]'); if (!b) return null;
      const img = b.querySelector('.ui-lead img.ui-ico');
      return { img: !!img && img.complete && img.naturalWidth > 0, text: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) };
    });
    check(tab && tab.img && /Objets spéciaux/.test(tab.text) && !/🥚/.test(tab.text), `${tag} : onglet Objets spéciaux avec l'œuf illustré (${JSON.stringify(tab)})`);
    await page.click('.mon-tab[data-disc-node="inv:egg"]');
    await pause(700);
    const tab2 = await page.evaluate(() => !!document.querySelector('.mon-tab[data-disc-node="inv:egg"] .ui-lead img.ui-ico'));
    check(tab2, `${tag} : onglet sélectionné, image conservée au re-rendu`);
    await page.screenshot({ path: `${SHOTS}/u167-${tag}-2-inventaire.png` });
    check(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), `${tag} : aucun débordement horizontal`);
    check(errors.length === 0, `${tag} : aucune erreur JS (${errors.join(' | ').slice(0, 200)})`);
    await ctx.close();
  }

  // 5. Repli : image refusée par le réseau → emoji d'origine
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/\/media\/icons\/.*\.webp$/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) { /* about:blank */ } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/');
  const user = `f167${Date.now() % 100000}`;
  await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await pause(2500);
  const fb = await page.evaluate(() => ({ v: document.querySelector('.nav-btn[data-view="village"] .nav-icon')?.textContent, r: document.querySelector('#rune-quick .rune-quick-ico')?.textContent }));
  check(fb.v === '🏡' && fb.r === '🔮', `repli : emoji d'origine si l'image ne charge pas (${JSON.stringify(fb)})`);
  await browser.close();
  console.log(out.join('\n'));
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(1); });
