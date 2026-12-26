/**
 * Parcours Chromium réel #180 (Forge v3 de recette) — serveur de TEST seulement (base neuve) : départ = situation du propriétaire (1 pierre
 * d'affinité de test, 17 pierres réelles) ; coût, confirmation, double clic, attente, récupération, 1 → 2 via le Sanctuaire, palier, onglet réel
 * inchangé, autre compte, 4 langues, 320 / 390 / PC.
 *
 *   RATE_PROFILE_MAX=600 DB_FILE=test-180.sqlite PORT=3180 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3180 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/forge-trial-180.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3180';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [];
  const browser = await chromium.launch({ executablePath: EXE });
  const newPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
    return p;
  };
  const account = async (page, name) => {
    await page.goto(BASE + '/');
    const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, name);
    check(`inscription ${name}`, st === 200, String(st));
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3], [5, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    const bld = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, state) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)");
    bld.run(uid, 'maison', 12, 12, 4, 4, null); bld.run(uid, 'forge', 17, 12, 3, 3, null); bld.run(uid, 'sanctuaire', 21, 12, 2, 2, 'test');
    db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'pierre', 17)").run(uid);
    return uid;
  };
  db.prepare("UPDATE village_catalog SET status = 'active', levels_mode = 'on' WHERE id = 'forge'").run();
  const page = await newPage(), uid = await account(page, 'forge180');
  db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('lithomancy', 'private', ?) ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, private_ids = excluded.private_ids").run(JSON.stringify([uid]));
  const sb = db.prepare("INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES ('lithomancy', ?, ?, ?)");
  for (const [it, q] of [['affinite_pierre', 1], ['pierre', 28], ['charbon', 70], ['minerai_fer', 24]]) sb.run(uid, it, q);

  const text = (p = page) => p.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('.vil-bscreen button')].some(b => b.getBoundingClientRect().right > innerWidth + 1));
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView && tag !== '320') check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, inView));
      await page.screenshot({ path: `${SHOTS}/forge180-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const forge = async (p = page) => {
    await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(400);
    await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-canvas'); await pause(300);
    await p.evaluate(() => DigVillage.goTo('forge')); await p.waitForSelector('.vil-tabs'); await pause(300);
  };
  const own = item => db.prepare("SELECT qty FROM preview_sandbox_stock WHERE feature_key = 'lithomancy' AND user_id = ? AND item = ?").get(uid, item)?.qty ?? 0;
  const realPic = () => JSON.stringify([db.prepare('SELECT item, qty FROM inventory_stock').all(), db.prepare('SELECT * FROM village_tracks').all(), db.prepare('SELECT type, level, work_target FROM village_buildings').all()]);
  const wallet = () => page.evaluate(async () => { const v = (await (await fetch('/api/village')).json()).have; return JSON.stringify([v.coins, v.gems, v.fragments]); });
  const age = () => db.prepare('UPDATE forge_trials SET work_started_ms = 1, work_ends_ms = 2 WHERE work_ends_ms IS NOT NULL').run();
  const act = () => page.locator('.vil-trial-act'), yes = () => page.locator('.vil-confirm .vil-btn-primary');

  await forge(); const before = realPic(), money = await wallet();
  check('ouverture : 1 pierre d\'affinité demandée, stock de test, « Recette » affiché', /Pierre d'affinité \(Pierre\)\s*1 \/ 1/.test(await text()) && /🧪 Recette : stock de test/.test(await text()) && !/150/.test((await text()).replace('100 000', '')), (await text()).slice(0, 600));
  check('icônes chargées', await page.evaluate(() => [...document.querySelectorAll('.vil-stone img, .vil-trial img')].every(i => i.complete && i.naturalWidth > 0)));
  await shots('niveau1', '.vil-trial-act');
  await act().click(); await pause(200);
  check('confirmation : coût et durée de test', /1 Pierre d'affinité \(Pierre\) · 8 Charbon · 4 Minerai de fer de test \? Durée : 4 min/.test(await text()), (await text()).slice(0, 400));
  await shots('confirmation');
  await yes().dblclick().catch(() => {}); await pause(1200);
  check('double clic : une seule consommation', own('affinite_pierre') === 0 && own('charbon') === 62 && own('minerai_fer') === 20);
  await shots('travaux');
  age(); await page.evaluate(() => DigVillage.goUp()); await pause(500); await forge();
  check('prêt après rechargement', /Niveau 1 prêt/.test(await text())); await shots('pret', '.vil-trial-act');
  await act().dblclick().catch(() => {}); await pause(900);
  check('récupéré une fois : niveau de test 1, aperçu du bonus, 2 pierres demandées', /Niveau de test 1 \/ 5/.test(await text()) && /Aperçu : \+1 [^\n]*non appliqué/.test(await text()) && /0 \/ 2/.test(await text()), (await text()).slice(0, 700));
  await shots('niveau2');
  check('sans pierre : bouton inactif', await act().isDisabled());
  await page.locator('button', { hasText: 'Aller au Sanctuaire' }).click(); await page.waitForSelector('.vil-lith-act'); await pause(200);
  await page.locator('.vil-alch-step').nth(1).click(); await page.locator('.vil-lith-act').click(); await yes().click(); await pause(700);
  db.prepare('UPDATE village_incantations SET started_ms = 1, ready_ms = 2 WHERE collected_ms IS NULL').run();
  await pause(300);
  await forge(); await page.evaluate(() => DigVillage.goTo('sanctuaire')); await page.waitForSelector('.vil-lith-act'); await pause(300); await page.locator('.vil-lith-act').click(); await pause(800);
  check('Sanctuaire → 2 pierres de test', own('affinite_pierre') === 2, String(own('affinite_pierre')));
  await page.evaluate(() => DigVillage.goTo('forge')); await pause(400);
  await act().click(); await yes().click(); await pause(700); age(); await forge(); await act().click(); await pause(700);
  check('chemin 1 → 2 : 2 pierres consommées, niveau de test 2', own('affinite_pierre') === 0 && /Niveau de test 2 \/ 5/.test(await text()));
  await page.locator('.vil-trial-refill').click(); await pause(600);
  check('compléter : sans pierre d\'affinité', own('charbon') >= 138 && own('affinite_pierre') === 0 && await page.locator('.vil-trial-refill').count() === 0, String(own('charbon')));
  // Amélioration du bâtiment : coût en lignes de recette, vraie fenêtre, aucun déplacement de l'écran
  const modal = page.locator('.vil-modal'), up = page.locator('.vil-up-go'), scroll = () => page.evaluate(() => Math.round(document.querySelector('.vil-trial-bld').getBoundingClientRect().top));   // place de la section à l'écran
  const job = () => db.prepare("SELECT work_ends_ms FROM forge_trials WHERE user_id = ? AND track = ''").get(uid)?.work_ends_ms ?? null;
  const posts = []; page.on('request', r => { if (/forge-trial\/upgrade/.test(r.url())) posts.push(r.url()); });
  check('badges : niveau de test et niveau réel distincts', await page.evaluate(() => [...document.querySelectorAll('.vil-hero-lv')].map(e => e.textContent).join('|')) === '🧪 Test : niv. 1|Réel : niv. 1');
  await page.locator('.vil-trial-bld').scrollIntoViewIfNeeded(); await shots('batiment');
  check('section : coût en lignes (5), aucun coût en texte continu, aucun achat proposé', await page.locator('.vil-trial-bld .vil-line').count() === 5 && !/250 000 🪙/.test(await page.locator('.vil-trial-bld').innerText()) && await page.locator('.vil-trial-bld .has-buy').count() === 0);
  for (const [w, h, tag] of SIZES) {
    await page.setViewportSize({ width: w, height: h }); await pause(200); await up.scrollIntoViewIfNeeded(); await pause(200); const y0 = await scroll();
    await up.dblclick(); await pause(450);
    check(`fenêtre ${tag} : double tap sur Améliorer → ouverte, rien lancé, écran immobile`, await modal.count() === 1 && job() === null && !posts.length && Math.abs(await scroll() - y0) <= 1, `${y0} → ${await scroll()}`);
    check(`fenêtre ${tag} : entière à l'écran, boutons ≥ 44 px`, await page.evaluate(() => { const r = document.querySelector('.vil-modal-sheet').getBoundingClientRect(), s = document.querySelector('.vil-modal-sheet'); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && s.scrollHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1 && [...s.querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44); }));
    await page.screenshot({ path: `${SHOTS}/forge180-fenetre-${tag}.png` });
    check(`fenêtre ${tag} : aucun nom tronqué`, await page.evaluate(() => [...document.querySelectorAll('.vil-modal .vil-line-name')].every(e => e.scrollWidth <= e.clientWidth + 1)));
    if (tag === '320') await page.locator('.vil-modal-no').click();
    else if (tag === '390') await page.evaluate(() => history.back());
    else await page.keyboard.press('Escape');
    await pause(400);
    check(`fenêtre ${tag} : ${tag === '320' ? 'Annuler' : tag === '390' ? 'Retour du téléphone' : 'Échap'} ferme sans action, Forge toujours ouverte, écran immobile`, await modal.count() === 0 && await up.count() === 1 && job() === null && !posts.length && Math.abs(await scroll() - y0) <= 1, `${y0} → ${await scroll()}`);
  }
  await page.setViewportSize({ width: 390, height: 844 }); await pause(150); await up.click(); await pause(450);
  const mt = await modal.innerText();
  check('fenêtre : titre, gain, quantités réelles / nécessaires, durées, essai gratuit', /Améliorer la Forge au niveau 2/.test(mt) && /Débloque les matériaux peu communs/.test(mt) && /Granite\s*0 \/ 40\s*✕/.test(mt) && /Durée de test : 6 min/.test(mt) && /Prévue en réel : 6 h/.test(mt) && /rien n'est débité/.test(mt), mt);
  check('fenêtre : stock réel insuffisant n\'empêche pas l\'essai', await page.locator('.vil-modal .is-missing').count() > 0 && await page.locator('.vil-modal-yes').isEnabled());
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  check('fenêtre : focus gardé dedans', await page.evaluate(() => document.querySelector('.vil-modal').contains(document.activeElement)));
  await page.locator('.vil-modal-no').click(); await page.setViewportSize({ width: 320, height: 640 });
  for (const l of ['en', 'nl', 'es']) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(300); await up.click(); await pause(450);
    check(`fenêtre ${l} 320 : traduite, sans débordement`, !/Améliorer|Débloque|Prévue/.test(await modal.innerText()) && await page.evaluate(() => { const s = document.querySelector('.vil-modal-sheet'); return s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().bottom <= innerHeight && [...s.querySelectorAll('.vil-line-name')].every(e => e.scrollWidth <= e.clientWidth + 1); }), await modal.innerText());
    await page.screenshot({ path: `${SHOTS}/forge180-fenetre-${l}-320.png` });
    await page.locator('.vil-modal-no').click(); await pause(150);
  }
  await page.evaluate(() => I18n.setLang('fr')); await page.setViewportSize({ width: 390, height: 844 }); await pause(300);
  await page.route('**/forge-trial/upgrade', r => r.abort(), { times: 1 }); await up.scrollIntoViewIfNeeded(); await up.click(); await pause(450); await page.locator('.vil-modal-yes').click(); await pause(500);
  check('réseau coupé : message dans la fenêtre, rien lancé', await page.locator('.vil-modal .vil-msg-err').count() === 1 && job() === null);
  posts.length = 0; const y1 = await scroll();
  await page.locator('.vil-modal-yes').dblclick().catch(() => {}); await pause(900);
  check('confirmation unique : une seule demande, travaux lancés, fenêtre fermée, section toujours à l\'écran', posts.length === 1 && job() > Date.now() && await modal.count() === 0 && await scroll() >= 0 && await scroll() < 760 && /niveau 2 dans/.test(await page.locator('.vil-trial-bld').innerText()), `${posts.length} ; ${y1} → ${await scroll()}`);
  await shots('batiment-travaux');
  await forge(); check('travaux conservés après rechargement', /niveau 2 dans/.test(await page.locator('.vil-trial-bld').innerText()));
  age(); await forge();
  check('badge : test niv. 2, réel niv. 1', await page.evaluate(() => [...document.querySelectorAll('.vil-hero-lv')].map(e => e.textContent).join('|')) === '🧪 Test : niv. 2|Réel : niv. 1');
  check('palier 2 : 7 branches ouvertes', await page.locator('.vil-stone').count() === 7 && /Forge de test : niveau 2 \/ 5/i.test(await text()), String(await page.locator('.vil-stone').count()));
  await page.locator('.vil-trial-bld').scrollIntoViewIfNeeded(); await shots('palier');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /Forge level 3/, nl: /Smeed niveau 3/, es: /Forjar el nivel 3/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(400);
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 200)); await page.screenshot({ path: `${SHOTS}/forge180-${l}-320.png` });
  }
  await page.evaluate(() => I18n.setLang('fr')); await page.setViewportSize({ width: 390, height: 844 }); await pause(300);
  await page.locator('.vil-tab', { hasText: 'Réel' }).click(); await pause(300);
  check('onglet Réel : ancien coût, niveau 0, aucun bonus', /17 \/ 150/.test(await text()) && /Niv\. 0 \/ 5/.test(await text()) && !/affinité/.test(await text()), (await text()).slice(0, 500));
  check('onglet Réel : un seul badge, niveau réel', await page.evaluate(() => [...document.querySelectorAll('.vil-hero-lv')].map(e => e.textContent).join('|')) === 'Niv. 1');
  await shots('reel');
  check('rien de réel modifié (stock, niveaux, bâtiments, monnaies)', realPic() === before && await wallet() === money);

  const p2 = await newPage(); await account(p2, 'voisin180'); await forge(p2);
  check('autre compte : ancien barème, aucune trace de la recette', /17 \/ 150/.test(await text(p2)) && !/Recette|affinité/.test(await text(p2)) && await p2.evaluate(async () => { const v = await (await fetch('/api/village')).json(); return v.forgeTrial === null
    && (await fetch('/api/village/forge-trial/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ track: 'pierre', level: 1, requestId: 'abcdefgh1234' }) })).status === 404; }), (await text(p2)).slice(0, 300));
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
