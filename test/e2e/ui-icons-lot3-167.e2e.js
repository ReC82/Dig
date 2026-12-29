/**
 * Parcours Chromium du lot 3 (#167), serveur de TEST seulement, idéalement sur une COPIE de la base (images déjà en jeu) :
 * Boutique, Saison → Récompenses, Quotidien, Amélios, Collection → Événements, village. 320, 390 et PC en parallèle,
 * puis repli : image en échec → emoji d'origine.
 *   NODE_ENV=development DB_FILE=<copie> PORT=3167 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3167 DIG_E2E_SHOTS=$D NODE_PATH=/tmp/pw22/node_modules node test/e2e/ui-icons-lot3-167.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3167';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const PWD = `${process.env.HOME}/.cache/ms-playwright`;
const exe = process.env.CHROME || fs.readdirSync(PWD).filter(d => /^chromium/.test(d)).sort().map(d => [`${PWD}/${d}/chrome-linux64/chrome`, `${PWD}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const pause = ms => new Promise(r => setTimeout(r, ms));
const LOT = ['fragments', 'upgrade_fragment_shop', 'upgrade_block_reroll', 'missions_jour', 'points_recompense', 'pioche_entretien', 'evenements', 'coffres'];
let ok = 0, bad = 0;
const check = (tag, name, pass, extra = '') => { pass ? ok++ : bad++; if (!pass || process.env.VERBOSE) console.log(`${pass ? 'OK  ' : 'FAIL'} [${tag}] ${name} ${extra}`); };

(async () => {
  const icons = (await (await fetch(`${BASE}/api/ui-icons`)).json()).icons;
  for (const id of LOT) check('api', `${id} servi`, /^\/media\/icons\/[a-f0-9]{16}\.webp$/.test(icons[id] || ''), icons[id]);
  const browser = await chromium.launch({ executablePath: exe });
  const run = async (w, h, tag, broken) => {
    const mobile = w < 500;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    if (broken) await ctx.route(/\/media\/icons\/.*\.webp$/, r => r.abort());
    const u = `l3${tag}${Date.now() % 1e6}`;
    const reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } });
    check(tag, 'compte de test', reg.ok(), String(reg.status()));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${BASE}/`);
    await page.waitForSelector('#block-name:not(:empty)');
    await pause(1800);
    const clean = () => page.evaluate(() => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { d.hidden = true; });
      document.body.classList.remove('wn-open');
    });
    const click = async sel => { await page.waitForSelector(sel, { state: 'attached', timeout: 10000 }).catch(() => { throw new Error(`[${tag}] absent : ${sel}`); }); await clean(); await page.evaluate(s => document.querySelector(s).click(), sel); await pause(700); await clean(); };
    /** Image chargée dans `sel` (ou emoji visible si le réseau refuse les images). */
    const pic = async (name, sel, id, emoji) => {
      if (!broken) await page.waitForFunction(s => { const i = document.querySelector(s)?.querySelector('img.ui-ico'); return i && i.complete && i.naturalWidth > 0; }, sel, { timeout: 6000 }).catch(() => {});
      const r = await page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const i = e.querySelector('img.ui-ico'), b = i && i.getBoundingClientRect(); return { src: i && i.getAttribute('src'), on: !!i && i.complete && i.naturalWidth > 0, w: b && Math.round(b.width), text: e.textContent.trim().slice(0, 40) }; }, sel);
      if (broken) check(tag, `${name} : repli emoji`, !!r && !r.on && r.text.includes(emoji), JSON.stringify(r));
      else check(tag, `${name} : illustré`, !!r && r.on && r.w >= 12 && r.src === icons[id] && !r.text.includes(emoji), JSON.stringify(r));
    };
    const shot = async n => {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(tag, `${n} : aucun débordement`, over <= 1, String(over));
      await page.screenshot({ path: `${SHOTS}/lot3-${tag}-${n}.png` });
    };

    await page.evaluate(() => { for (const m of [DigMatShop, DigRunes, DigBombs]) { m.isOpen = () => true; m.access = async () => true; } });
    await click('#btn-shop');
    await pic('rayon Coffres', '#shop-tab-chests', 'coffres', '📦');
    await pic('rayon Pioche', '#shop-tab-pickaxe', 'pioche_entretien', '⛏');
    await pic('rayon Runes', '#shop-tab-runes', 'runes', '🔮');
    await shot('boutique');
    await click('#btn-season');
    await click('#season-tab-rewards');
    await pic('onglet Récompenses', '#season-tab-rewards', 'points_recompense', '🏅');
    await shot('saison');
    await click('.nav-btn[data-view="daily"]');
    await page.waitForSelector('.daily-tab-ico', { state: 'attached', timeout: 8000 });
    if (w >= 360) await pic('onglet Jour', '.daily-tab-ico', 'missions_jour', '🎯');   // en dessous, l'onglet masque ses icônes (#217)
    await shot('quotidien');
    await click('.nav-btn[data-view="upgrades"]');
    // Cartes masquées par le panel en production (#69) : affichées ici pour contrôler leur image
    await page.evaluate(() => { Upgrades.isHidden = () => false; renderUpgrades(); });
    await pause(400);
    const cards = await page.evaluate(() => [...document.querySelectorAll('.upgrade-icon')].map(e => ({ src: e.querySelector('img.ui-ico')?.getAttribute('src'), text: e.textContent.trim() })));
    for (const [id, emoji] of [['upgrade_fragment_shop', '🔮'], ['upgrade_block_reroll', '🔄']]) check(tag, `carte ${id}`, broken ? cards.some(c => c.text.includes(emoji)) : cards.some(c => c.src === icons[id]));
    await page.evaluate(() => [...document.querySelectorAll('.upgrade-icon')].pop()?.scrollIntoView({ block: 'center' }));
    await shot('amelios');
    await click('.nav-btn[data-view="collection"]');
    await click('#coll-tab-events');
    await pic('onglet Événements', '#coll-tab-events', 'evenements', '🎉');
    await shot('evenements');
    await click('.nav-btn[data-view="village"]');
    await page.waitForSelector('.vil-chip-i', { timeout: 8000 }).catch(() => {});
    const chips = await page.evaluate(() => [...document.querySelectorAll('.vil-chip-i')].map(e => { const i = e.querySelector('img'); return i && i.complete && i.naturalWidth ? i.getAttribute('src') : e.textContent; }));
    check(tag, 'monnaies du village', JSON.stringify(chips) === JSON.stringify(broken ? ['🪙', '💎', '🔮'] : [icons.pieces, icons.gemmes, icons.fragments]), JSON.stringify(chips));
    const bar = await page.evaluate(() => { const r = document.querySelector('.vil-res').getBoundingClientRect(), t = document.querySelector('.vil-title'); return { right: r.right <= innerWidth, h: Math.round(r.height), cut: t.scrollWidth > t.clientWidth + 1 }; });
    // 320 px : « Mon village » était déjà abrégé avec les emojis (même largeur mesurée), non contrôlé ici
    check(tag, 'barre du village sur une ligne, titre entier', bar.right && bar.h < 40 && (w < 360 || !bar.cut), JSON.stringify(bar));
    await shot('village');
    check(tag, 'aucune erreur JS', !errors.length, errors.join(' | ').slice(0, 300));
    await ctx.close();
  };
  const res = await Promise.allSettled([run(320, 640, 'm320'), run(390, 844, 'm390'), run(1280, 900, 'pc'), run(390, 844, 'repli', true)]);
  for (const r of res) if (r.status === 'rejected') { bad++; console.log('FAIL', r.reason.message); }
  await browser.close();
  console.log(`${ok} OK, ${bad} échec(s)`);
  process.exit(bad ? 1 : 0);
})();
