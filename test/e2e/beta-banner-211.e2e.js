/**
 * Parcours Chromium #211 — bandeau bêta touchable, croix indépendante, explication depuis Paramètres, Retour, 5 langues × 320 / 390 / 1280,
 * aucune étiquette BÊTA / TEST / Recette ni défilement horizontal imposé dans les écrans parcourus. ≈ 1 min.
 * Serveur de TEST seulement, base neuve, décisions de démarrage actives :
 *   DIG_HOLIDAY_GIFT=0 RATE_LIMIT=off DB_FILE=<base> PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/beta-banner-211.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', results = [];
const check = (n, ok, x = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ` — ${x}` : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640], [390, 844], [1280, 900]];

(async () => {
  const db = new Database(DBF);
  db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const browser = await chromium.launch({ executablePath: EXE });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
    const u = `bandeau${Date.now() % 1e6}`;
    check('inscription', (await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } })).ok());
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(u).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3], [2, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    const add = (t, x, y, w, h) => Number(db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, h).lastInsertRowid);
    add('maison', 12, 12, 4, 4);
    const B = { sanctuaire: add('sanctuaire', 16, 12, 2, 2), alchimie: add('alchimie', 18, 12, 2, 2), forge: add('forge', 8, 12, 3, 3), atelier: add('atelier', 12, 16, 3, 3) };
    const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    const start = async (l = 'fr') => {
      await page.goto(`${BASE}/?lang=${l}`); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForSelector('#beta-banner'); await pause(700);
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap, #news-modal { display: none !important; }' });
      await page.evaluate(x => I18n.setLang(x), l); await pause(150);
    };
    const M = '#beta-about-modal', open = () => page.locator(M).count();
    await start();
    // ── Bandeau : toucher, Retour, Échap, clic autour, croix ──
    await page.click('.beta-banner-open'); check('toucher le bandeau ouvre l\'explication', await open() === 1);
    check('aucun achat réel, rien de retiré, essais expliqués', /aucun achat en argent réel/.test(await page.innerText(M)) && /pas une raison de te le retirer/.test(await page.innerText(M)) && /essais gratuits/.test(await page.innerText(M)));
    await page.keyboard.press('Tab'); check('focus gardé dans la fenêtre', await page.evaluate(() => document.activeElement.id) === 'btn-beta-about-ok');
    await pause(100); await page.goBack().catch(() => null); await pause(300);
    check('Retour du téléphone ferme l\'explication, pas le jeu', await open() === 0 && await page.locator('#block-name').isVisible());
    await page.focus('.beta-banner-open'); await page.keyboard.press('Enter'); check('clavier : Entrée ouvre', await open() === 1);
    await page.keyboard.press('Escape'); check('Échap ferme, focus rendu', await open() === 0 && await page.evaluate(() => document.activeElement.className) === 'beta-banner-open');
    await page.click('.beta-banner-open'); await page.mouse.click(5, 800); check('toucher à côté ferme', await open() === 0);
    for (const l of ['fr', 'en', 'nl', 'es', 'it']) {
      await page.evaluate(x => I18n.setLang(x), l);
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h }); await page.click('.beta-banner-open'); await pause(80);
        const bad = await page.evaluate(() => {
          const out = [], q = s => document.querySelector(s), box = q('#beta-about-inner'), ok = q('#btn-beta-about-ok').getBoundingClientRect(), lab = q('.beta-banner-label');
          if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) out.push('débordement');
          if (box.scrollHeight > box.clientHeight + 1) out.push('défilement');
          if (ok.height < 44 || ok.bottom > innerHeight) out.push('bouton');
          if (lab.scrollWidth > lab.clientWidth) out.push('bandeau tronqué');
          if (q('#beta-banner').getBoundingClientRect().height > 28) out.push('bandeau épais');
          if (/beta\.\w+/.test(box.innerText)) out.push('clé brute');
          return out.join();
        });
        check(`explication ${l} ${w}`, !bad, bad);
        if (l === 'fr' || (l === 'nl' && w === 320)) await page.screenshot({ path: `${SHOTS}/211-explication-${l}-${w}.png` });
        await page.click('#btn-beta-about-ok');
      }
    }
    // ── Écrans : aucune étiquette, aucun défilement horizontal imposé (reste connu : tickets #208, #212, #202) ──
    const KNOWN = ['shop-tabs', 'vil-cat-tabs', 'vil-fchips'], known = new Set();
    const scan = async (name, note = false) => {
      const r = await page.evaluate(() => {
        const vis = [...document.querySelectorAll('.view:not(.hidden), [role="dialog"]')].filter(e => e.getClientRects().length), side = [];
        for (const v of vis) for (const e of v.querySelectorAll('*')) if (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) side.push(e.className || e.id);
        return { words: (vis.map(e => e.innerText).join('\n').match(/.*(B[ÊÈE]TA\b|\bTEST\b|\b[Rr]ecette de|🧪|Bâtiment de test).*/g) || []), side, over: document.documentElement.scrollWidth > innerWidth, notes: document.querySelectorAll('.mode-note').length };
      });
      r.side = r.side.filter(c => { const k = KNOWN.find(x => String(c).includes(x)); if (k) known.add(k); return !k; });
      check(`${name} : aucune étiquette ni défilement latéral`, !r.words.length && !r.side.length && !r.over && r.notes === +note, JSON.stringify(r));
    };
    await page.evaluate(() => I18n.setLang('fr'));
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      for (const v of ['dig', 'upgrades', 'collection', 'daily', 'season', 'shop', 'profile']) { await page.evaluate(x => switchView(x), v); await pause(250); await scan(`${v} ${w}`); }
      await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(300);
      for (const [k, id] of Object.entries(B)) { await page.evaluate(i => DigVillage._test.openScreen(i), id); await pause(200); await scan(`${k} ${w}`); if (k === 'atelier') { check(`atelier ${w} : fonction à venir`, /Fonction à venir/.test(await page.innerText('.vil-bscreen'))); if (w === 390) await page.screenshot({ path: `${SHOTS}/211-atelier-390.png` }); } }
      await page.evaluate(() => switchView('collection')); await page.locator('#collection-tabs .coll-tab', { hasText: 'Diglings' }).click(); await page.waitForSelector('.wc-tile'); await scan(`diglings ${w}`);
      await page.screenshot({ path: `${SHOTS}/211-diglings-${w}.png` });
      for (const [tile, modal, k] of [['.wc-tile', '#wild-cave-modal', 'grottes'], ['.adv-tile', '#adventures-modal', 'aventures']]) {
        check(`${k} ${w} : essai gratuit dit sur l'entrée`, /Essai gratuit, aucun gain réel/.test(await page.locator(tile).first().innerText()));
        await page.locator(tile).first().click(); await page.waitForSelector('.mode-note'); await pause(300); await scan(`${k} ${w}`, true);
        await page.screenshot({ path: `${SHOTS}/211-${k}-${w}.png` }); await page.keyboard.press('Escape'); await pause(200);
      }
      const inv = page.locator('#collection-tabs .coll-tab', { hasText: 'Inventaire' }); await inv.click(); await page.waitForSelector('#inventory-panel .mon-tabs'); await pause(200); await scan(`inventaire ${w}`);
      await page.screenshot({ path: `${SHOTS}/211-inventaire-${w}.png` });
    }
    // ── Croix, puis accès depuis les Paramètres ──
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => switchView('dig'));
    await page.click('.beta-banner-close'); check('la croix ferme sans ouvrir l\'explication', await page.locator('#beta-banner').count() === 0 && await open() === 0);
    await page.evaluate(() => switchView('settings')); await pause(250); await page.locator('#btn-beta-about').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/211-parametres-390.png` });
    await page.click('#btn-beta-about'); check('bandeau masqué : explication depuis les Paramètres', await open() === 1); await pause(100);
    await page.goBack().catch(() => null); await pause(300); check('Retour revient aux Paramètres', await open() === 0 && await page.locator('#view-settings').isVisible());
    results.push(`INFO défilements connus, portés par un autre ticket : ${[...known].join(', ') || 'aucun visible'}`);
    check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  } catch (e) { check('parcours complet', false, e.stack); }
  await browser.close(); db.close();
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
