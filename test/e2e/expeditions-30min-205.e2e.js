/**
 * Parcours Chromium réel #205 — expéditions de 30 min (serveur de TEST, base neuve, décisions appliquées au démarrage) : un Mousselin et un Niviko.
 *  - fiche : « 30 min · ⚡10 », bois dans chaque lieu, matériaux de construction et trouvailles ; aucun défilement horizontal à 320 / 390 / PC ;
 *  - départ (double clic), rechargement, retour, récupération : crédit unique, butin en icônes, puis « Dernier butin » ; Niviko : 15 min + bois.
 *
 *   DB_FILE=<base> PORT=3157 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3157 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_CHROME=<binaire> NODE_PATH=<…> node test/e2e/expeditions-30min-205.e2e.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { DIG_E2E_BASE: BASE = 'http://127.0.0.1:3157', DIG_E2E_DB: DBF, DIG_E2E_SHOTS: SHOTS = '/tmp', DIG_E2E_CHROME: exe } = process.env;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
let fails = 0;
const check = (name, ok, extra) => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(extra)}`}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/');
  const name = `exp205${Date.now() % 100000}`;
  await page.evaluate(n => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, email: `${n}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const ins = (species, edition, serial) => { const cu = crypto.randomUUID(), egg = crypto.randomUUID();
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid) VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?)`).run(egg, edition, species, serial, uid, uid, cu);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
      VALUES (?, 'real', 1, ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, egg, edition, species, serial, uid, uid); return cu; };
  const moss = ins('mousselin', 'parrains', 90001); ins('givrelutin', 'noel_2026', 90002);
  const open = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
    await pause(900);
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); switchView('collection'); });
    await pause(500);
    await page.evaluate(() => { const t = [...document.querySelectorAll('button')].find(b => /Diglings/.test(b.textContent) && b.offsetParent); t && t.click(); });
    await page.waitForSelector('.crx', { timeout: 8000 }); await pause(500);
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  };
  const box = (gv = false) => page.locator(gv ? '.crx.is-givre' : '.crx:not(.is-givre)').first();
  const shots = async (n, gv) => { for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
    await page.setViewportSize({ width: w, height: h }); await pause(300);
    const over = await page.evaluate(() => [...document.querySelectorAll('.crx, .crx *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth > 0 && !e.closest('.crx-scene')).map(e => e.className).slice(0, 4).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []));
    check(`${n} ${tag} : aucun débordement horizontal`, over.length === 0, over);
    await box(gv).evaluate(e => e.scrollIntoView({ block: 'start' })); await page.evaluate(() => scrollBy(0, -70)); await pause(250);
    await page.screenshot({ path: `${SHOTS}/exp205-${n}-${tag}.png` });
  } await page.setViewportSize({ width: 390, height: 844 }); };
  await open();
  const zones = () => page.evaluate(() => [...document.querySelectorAll('.cr-creature')].filter(c => !c.querySelector('.is-givre')).flatMap(c => [...c.querySelectorAll('.crx-zone')]).map(z => ({ go: z.querySelector('.crx-go').textContent, wood: z.querySelector('.crx-loot').textContent, build: (z.querySelector('.crx-build') || {}).textContent, imgs: z.querySelectorAll('.crx-build .crx-blk').length, fo: (z.querySelector('.crx-fo-title') || {}).textContent })));
  let z = await zones();
  check('deux lieux, 30 min, ⚡10, bois 2–4', z.length === 2 && z.every(x => /30 min/.test(x.go) && /⚡10/.test(x.go) && /Bois 2–4/.test(x.wood)), z);
  check('matériaux de construction et 1–2 trouvailles', z.every(x => x.imgs === 2 && /ou/.test(x.build) && /1–2$/.test(x.build) && /^1–2 trouvailles/.test(x.fo)), z);
  await shots('lieux'); await shots('niviko', true);
  check('Niviko : 15 min et bois 1–2', await page.evaluate(() => [...document.querySelectorAll('.crx.is-givre .crx-zone')].every(q => /15 min/.test(q.textContent) && /Bois 1–2/.test(q.textContent))));
  for (const [lang, re] of [['en', /Wood 2–4/], ['nl', /Hout 2–4/], ['es', /Madera 2–4/]]) {
    await page.evaluate(l => localStorage.setItem('dig_lang', l), lang); await open(); z = await zones();
    check(`langue ${lang}`, z.length === 2 && z.every(x => re.test(x.wood) && !/\bou\b/.test(x.build)), z);
    if (lang === 'nl') await shots('lieux-nl');
  }
  await page.evaluate(() => localStorage.setItem('dig_lang', 'fr')); await open();
  await page.evaluate(() => { const b = document.querySelector('.crx:not(.is-givre) .crx-go'); b.click(); b.click(); }); await pause(1200);
  check('double clic : une seule sortie, ⚡90', db.prepare('SELECT COUNT(*) n FROM creature_explorations WHERE user_id = ?').get(uid).n === 1 && db.prepare('SELECT stamina s FROM creatures WHERE uuid = ?').get(moss).s === 90);
  await open();
  const left = await page.locator('.crx-left').first().textContent();
  check('après F5 : retour dans moins de 30 min', /(29|30) min/.test(left), left);
  await shots('trajet');
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  db.prepare('UPDATE creature_explorations SET started_ms = started_ms - 1860000, ends_ms = ends_ms - 1860000 WHERE user_id = ?').run(uid);
  await open();
  await page.evaluate(() => { const b = document.querySelector('.crx-claim'); b.click(); b.click(); }); await pause(1200);
  const loot = JSON.parse(db.prepare('SELECT loot FROM creature_explorations WHERE user_id = ?').get(uid).loot);
  const stock = Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(uid).map(r => [r.item, r.qty]));
  check('crédit unique de tout le butin', JSON.stringify(Object.entries(loot).sort()) === JSON.stringify(Object.entries(stock).sort()), { loot, stock });
  const chips = () => page.evaluate(() => [...document.querySelectorAll('.crx:not(.is-givre) > .crx-chips .crx-chip, .crx:not(.is-givre) .crx-last .crx-chip')].map(c => ({ t: c.textContent, img: !!c.querySelector('img, svg, .crx-blk *') })));
  let c = await chips();
  check('butin affiché en icônes', c.length === Object.keys(loot).length && c.every(x => x.img), c);
  await shots('butin'); await open(); c = await chips();
  check('dernier butin en icônes après rechargement', c.length === Object.keys(loot).length && c.every(x => x.img), c);
  check('aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close(); db.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
