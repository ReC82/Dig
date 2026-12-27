/**
 * Parcours Chromium réel du ticket #155 (refonte de la navigation), serveur de TEST seulement, 320×640, 390×844 et
 * 1280×900, en français puis un passage par langue (en, nl, es) :
 *  - nouveau joueur (compte neuf) et ancien joueur (pièces, objectifs déjà faits) :
 *    1. Amélios : seulement les améliorations (aucun coffre, objectif ni bouton de réinitialisation) ;
 *    2. Boutique → 📦 Coffres : cartes des coffres + « Récompenses et chances » ; lien du guide « Coffres » ;
 *    3. Quotidien : missions puis 🎯 Objectifs repliés (compteur n/total), dépliés au toucher, état gardé ;
 *    4. Saison : bouton 👥 Compagnies dans la ligne du haut (si les compagnies sont ouvertes), plus sur le minage ;
 *    5. Paramètres : zone sensible repliée → « Réinitialiser la partie » demande confirmation (refusée : rien ne change) ;
 *    6. lien d'annonce « chests » → Boutique, rayon Coffres ;
 *  - invité : rayon Coffres visible sans compte ;
 *  - aucun débordement horizontal, aucune erreur JS ; captures pleine page dans DIG_E2E_SHOTS.
 *
 *   NODE_ENV=development DB_FILE=test-155.sqlite PORT=3155 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3155 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/navigation-155.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3155';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const pause = ms => new Promise(r => setTimeout(r, ms));
const out = [];
const check = (ok, msg) => { out.push(`${ok ? 'OK ' : 'KO '} ${msg}`); if (!ok) process.exitCode = 1; };
const dismiss = page => page.evaluate(() => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { if (!['odds-modal', 'companies-modal'].includes(d.id)) d.hidden = true; });
});

(async () => {
  if (ADMIN) {
    const r = await fetch(`${BASE}/api/admin/companies/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` },
      body: JSON.stringify({ mode: 'on', note: 'parcours #155 (base de test)' }) });
    out.push(`·   compagnies ON sur la base de test : ${r.status}`);
  }
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const runs = [[320, 640, 'mob320', 'fr', 'new'], [390, 844, 'mob390', 'fr', 'old'], [1280, 900, 'pc', 'fr', 'old'],
    [320, 640, 'mob320', 'en', 'new'], [390, 844, 'mob390', 'nl', 'new'], [390, 844, 'mob390', 'es', 'new'], [390, 844, 'mob390', 'fr', 'guest']];
  for (const [w, h, tag, lang, kind] of runs) {
    const mobile = tag !== 'pc';
    const id = `${tag}-${lang}-${kind}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(l => { try { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) { /* about:blank */ } }, lang);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.dismiss());   // confirmation de réinitialisation : refusée
    await page.goto(BASE + '/');
    if (kind !== 'guest') {
      const user = `nav155${tag.slice(-3)}${lang}${Date.now() % 100000}`;
      await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
      await page.goto(BASE + '/');
    }
    await page.waitForSelector('#block-name:not(:empty)');
    await pause(1200);
    await dismiss(page);
    if (kind === 'old') {
      // Ancien joueur : quelques objectifs accomplis (progression locale de la partie de test)
      await page.evaluate(() => { for (const d of Quests.DEFS.slice(0, 3)) GameState.quests[d.id] = true; Save.save(); });
    }
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

    // 1. Amélios
    await page.click('.nav-btn[data-view="upgrades"]');
    await pause(500);
    const up = await page.evaluate(() => ({ cards: document.querySelectorAll('#view-upgrades .upgrade-card').length,
      extra: ['shop-chests-list', 'quests-list', 'btn-reset'].filter(x => document.querySelector(`#view-upgrades #${x}`)),
      h: document.getElementById('view-upgrades').scrollHeight }));
    check(up.cards >= 4 && !up.extra.length && !(await overflow()), `[${id}] Amélios : ${up.cards} améliorations seules, hauteur ${up.h}px`);
    await page.screenshot({ path: `${SHOTS}/nav155-${id}-amelios.png`, fullPage: true });

    // 2. Boutique → 📦 Coffres
    await page.click('#btn-shop');
    await pause(600);
    await page.click('#shop-tab-chests');
    await pause(600);
    const ch = await page.evaluate(() => ({ cards: document.querySelectorAll('#shop-chests-list .shop-chest-card').length,
      odds: document.querySelectorAll('#shop-chests-list .shop-chest-odds-btn').length,
      guide: !!document.querySelector('#shop-guide-chests .shop-guide [aria-current="page"]'),
      firstY: Math.round(document.querySelector('#shop-chests-list .shop-chest-btn')?.getBoundingClientRect().top ?? -1) }));
    check(ch.cards >= 1 && ch.odds === ch.cards && ch.guide && ch.firstY > 0 && ch.firstY < h && !(await overflow()),
      `[${id}] Boutique → Coffres : ${ch.cards} coffres, 1er bouton y=${ch.firstY}, guide « ici »`);
    await page.screenshot({ path: `${SHOTS}/nav155-${id}-coffres.png`, fullPage: true });
    await page.locator('.shop-chest-odds-btn').first().click();
    const odds = await page.waitForSelector('#odds-modal:not([hidden])', { timeout: 4000 }).then(() => true).catch(() => false);
    check(odds, `[${id}] « Récompenses et chances » s'ouvre depuis la Boutique`);
    await page.keyboard.press('Escape');
    await pause(300);

    // 3. Quotidien → Objectifs
    await page.click('.nav-btn[data-view="daily"]');
    await pause(600);
    await dismiss(page);
    const d0 = await page.evaluate(() => {
      const det = document.getElementById('daily-objectives'), mis = document.getElementById('daily-missions-list');
      return { exists: !!det, open: det?.open, after: !!(det && mis && (mis.compareDocumentPosition(det) & Node.DOCUMENT_POSITION_FOLLOWING)),
        count: document.getElementById('daily-obj-count')?.textContent, items: document.querySelectorAll('#quests-list .quest-card').length };
    });
    check(d0.exists && !d0.open && d0.after && /^\d+\/\d+$/.test(d0.count || '') && d0.items > 0,
      `[${id}] Quotidien : Objectifs repliés sous les missions (${d0.count}, ${d0.items} cartes)`);
    if (kind === 'old') check((d0.count || '').startsWith('3/'), `[${id}] ancien joueur : 3 objectifs accomplis comptés`);
    await page.click('#daily-objectives > summary');
    await pause(300);
    await page.evaluate(() => document.getElementById('daily-objectives').scrollIntoView());
    await page.screenshot({ path: `${SHOTS}/nav155-${id}-quotidien-objectifs.png`, fullPage: true });
    await page.click('.nav-btn[data-view="dig"]');
    await pause(300);
    await page.click('.nav-btn[data-view="daily"]');
    await pause(400);
    check(await page.evaluate(() => document.getElementById('daily-objectives').open), `[${id}] Objectifs : état déplié gardé pendant la visite`);

    // 4. Saison → Compagnies
    await page.click('.nav-btn[data-view="season"]');
    await pause(1200);
    const co = await page.evaluate(() => {
      const b = document.getElementById('btn-companies');
      return { inSeason: !!b?.closest('#view-season'), onDig: !!document.querySelector('#view-dig #btn-companies'), visible: !!b && !b.hidden && b.getClientRects().length > 0,
        y: b ? Math.round(b.getBoundingClientRect().top) : -1, enabled: typeof DigCompanies !== 'undefined' && DigCompanies.enabled };
    });
    check(!co.onDig, `[${id}] Compagnies : plus de bouton sur l'écran de minage`);
    if (co.enabled) {
      check(co.inSeason && co.visible && co.y > 0 && co.y < h, `[${id}] Saison : bouton 👥 Compagnies visible en haut (y=${co.y})`);
      await page.click('#btn-companies');
      const open = await page.waitForSelector('#companies-modal:not([hidden])', { timeout: 4000 }).then(() => true).catch(() => false);
      check(open, `[${id}] 👥 ouvre la fenêtre des compagnies`);
      await page.screenshot({ path: `${SHOTS}/nav155-${id}-compagnies.png` });
      await page.keyboard.press('Escape');
      await pause(300);
    } else out.push(`·   [${id}] compagnies fermées pour ce compte (${kind}) : bouton absent, attendu`);
    await page.screenshot({ path: `${SHOTS}/nav155-${id}-saison.png`, fullPage: true });

    // 5. Paramètres → zone sensible → réinitialisation (confirmation refusée)
    const before = await page.evaluate(() => ({ coins: GameState.coinsCents, quests: Object.keys(GameState.quests).length }));
    await page.click('#btn-account'); await page.click('#prof-row-settings');
    await pause(600);
    const s0 = await page.evaluate(() => ({ det: !!document.getElementById('settings-danger'), open: document.getElementById('settings-danger')?.open,
      btnVisible: !!document.getElementById('btn-reset')?.checkVisibility() }));
    check(s0.det && !s0.open && !s0.btnVisible, `[${id}] Paramètres : zone sensible repliée, bouton caché par défaut`);
    await page.click('#settings-danger > summary');
    await page.click('#btn-reset');
    await pause(300);
    const after = await page.evaluate(() => ({ coins: GameState.coinsCents, quests: Object.keys(GameState.quests).length }));
    check(JSON.stringify(before) === JSON.stringify(after), `[${id}] confirmation refusée : partie intacte`);
    await page.evaluate(() => document.getElementById('settings-danger').scrollIntoView());
    await page.screenshot({ path: `${SHOTS}/nav155-${id}-parametres.png`, fullPage: true });

    // 6. Lien d'annonce « chests »
    await page.evaluate(() => { switchView('dig'); _whatsNewGo('chests'); });
    await pause(600);
    check(await page.evaluate(() => isViewActive('shop') && !!document.querySelector('#shop-tab-chests.is-active')), `[${id}] annonce « coffres » → Boutique, rayon Coffres`);

    check(!errors.length, `[${id}] aucune erreur JS${errors.length ? ' : ' + errors.slice(0, 2).join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close();
  console.log(out.join('\n'));
})().catch(e => { console.error(out.join('\n')); console.error(e); process.exit(1); });
