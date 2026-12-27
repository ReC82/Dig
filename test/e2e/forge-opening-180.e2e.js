/**
 * Parcours Chromium réel #180/#183 — ouverture publique (GO du 26/12/2026), serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES :
 * Forge sans pierre → « Aller au Sanctuaire » → construction payée → incantation → récupération → niveau 1, puis 2 ; amélioration de la Forge
 * en fenêtre (inactive si une ressource manque) ; double clic, reconnexion, 320 / 390 / PC, 4 langues, aucun reste de recette.
 *
 *   RATE_PROFILE_MAX=600 DB_FILE=test-180.sqlite PORT=3180 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3180 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/forge-opening-180.e2e.js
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
  check('démarrage : les trois ouvertures appliquées ensemble', db.prepare("SELECT mode FROM preview_features WHERE feature_key = 'lithomancy'").get()?.mode === 'public'
    && db.prepare('SELECT forge_tiers_mode m FROM village_settings').get().m === 'on' && db.prepare("SELECT recipe FROM village_levels WHERE type = 'forge.pierre' AND level = 1").get().recipe.includes('affinite_pierre'));
  db.prepare("UPDATE village_catalog SET status = 'active', levels_mode = 'on' WHERE id = 'forge'").run();
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/');
  const name = `ouv${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [5, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  const bld = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  bld.run(uid, 'maison', 12, 4, 4); bld.run(uid, 'forge', 17, 3, 3);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  for (const [i, q] of [['pierre', 60], ['gres', 25], ['charbon', 70], ['minerai_fer', 15], ['granite', 40]]) put(i, q);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const wallet = () => { const d = JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data); return [Math.floor(d.coinsCents / 100), d.relicFragments]; };
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(500); };
  const show = async type => { await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(300); await page.evaluate(t => DigVillage.goTo(t), type); await page.waitForSelector('.vil-bscreen'); await pause(400); };
  const shots = async (n, sel) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded();
      check(`${n} ${tag} : aucun débordement`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.vil-bscreen button')].some(b => b.getBoundingClientRect().right > innerWidth + 1))));
      await page.screenshot({ path: `${SHOTS}/ouv180-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  await home();
  await page.evaluate(async () => { GameState.coinsCents = 100_000_000; GameState.relicFragments = 5; renderStats(); Save.save(); await _syncToCloud(); });

  // Forge : coût en pierres, chemin vers le Sanctuaire, aucun reste de recette
  await show('forge');
  const card = page.locator('.vil-branch').first();
  check('Forge : 1 pierre d\'affinité demandée, aucune en stock', /Pierre d'affinité \(Pierre\)\s*0 \/ 1/.test(await card.innerText()), (await card.innerText()).slice(0, 300));
  check('aucun onglet ni texte de recette', !/Recette|🧪/.test(await text()));
  check('pierre manquante : jamais proposée à l\'achat', !/Acheter/.test(await card.innerText()));
  check('bouton de forge inactif sans pierre', await card.locator('.vil-btn-primary').isDisabled());
  await shots('forge-sans-pierre', '.vil-to-sanct');
  await card.locator('.vil-to-sanct').click(); await pause(500);
  const cat = page.locator('.vil-cat-item', { hasText: 'Sanctuaire' });
  check('sans sanctuaire : le bouton mène à sa construction', await cat.isVisible() && /15\s?000/.test(await cat.innerText()));
  await page.screenshot({ path: `${SHOTS}/ouv180-construire-390.png` });
  const r = await page.evaluate(() => _villagePay('/api/village/build', { type: 'sanctuaire', x: 21, y: 12, requestId: 'e2e180build000001' }).then(x => !!x?.ok));
  check('sanctuaire construit et payé', r && own('pierre') === 20 && own('gres') === 5 && own('charbon') === 60 && wallet()[0] === 985_000, JSON.stringify([own('pierre'), wallet()]));

  // Incantation puis forge, niveaux 1 et 2
  for (const n of [1, 2]) {
    put('pierre', 50); const ch = own('charbon');
    await show('forge'); await page.locator('.vil-branch').first().locator('.vil-to-sanct').click(); await pause(500);
    if (n === 2) { await page.locator('.vil-alch-step').last().click(); await pause(150); }
    if (n === 1) await shots('sanctuaire');
    await page.locator('.vil-bscreen button', { hasText: 'Lancer l\'incantation' }).click(); await page.locator('.vil-confirm .vil-btn-primary').dblclick(); await pause(800);
    check(`incantation ×${n} : un seul débit`, own('pierre') === 50 - 5 * n && own('charbon') === ch - 2 * n && db.prepare('SELECT COUNT(*) c FROM village_incantations WHERE user_id = ? AND collected_ms IS NULL').get(uid).c === 1);
    db.prepare('UPDATE village_incantations SET started_ms = started_ms - 7200000, ready_ms = ready_ms - 7200000 WHERE user_id = ?').run(uid);
    await show('sanctuaire'); await page.locator('.vil-bscreen button', { hasText: 'Récupérer' }).dblclick(); await pause(800);
    check(`récupération ×${n} unique`, own('affinite_pierre') === n, String(own('affinite_pierre')));
    const [c0, f0] = wallet(), [cc, ff] = [[100_000, 1], [300_000, 1]][n - 1];
    put('minerai_fer', 20); await show('forge');
    await page.locator('.vil-fg-go').click(); await pause(200);
    await pause(300); await page.locator('.vil-modal-yes').dblclick(); await pause(900);
    check(`niveau ${n} : débit exact, une fois`, own('affinite_pierre') === 0 && own('minerai_fer') === 20 - [4, 6][n - 1] && wallet()[0] === c0 - cc && wallet()[1] === f0 - ff, JSON.stringify([own('affinite_pierre'), own('minerai_fer'), wallet(), c0, f0]));
    db.prepare('UPDATE village_tracks SET work_started_ms = work_started_ms - 86400000, work_ends_ms = work_ends_ms - 86400000 WHERE user_id = ?').run(uid);
    await show('forge');
    check(`niveau ${n} acquis après reconnexion, +${n}`, new RegExp(`${n} / 5`).test(await page.locator('.vil-branch').first().innerText()) && new RegExp(`\\+${n}`).test(await page.locator('.vil-fg-stat b').first().innerText()));
  }

  // Bâtiment : fenêtre, inactif si manque, puis lancement réel
  put('granite', 10); await show('forge');
  await page.locator('.vil-up-go').click(); await pause(450); check('amélioration : fenêtre ouvrable, validation inactive si une ressource manque', await page.locator('.vil-modal-yes').isDisabled() && await page.locator('.vil-modal .vil-line.is-missing').count() >= 1); await page.locator('.vil-modal-no').click(); await pause(500);
  put('granite', 40); put('minerai_fer', 25); put('charbon', 40); await show('forge');
  await page.locator('.vil-up-go').scrollIntoViewIfNeeded(); await page.locator('.vil-up-go').click(); await pause(300);
  const dlg = page.locator('[role=dialog]:visible, dialog[open]').last();
  check('fenêtre réelle : coût et durée, sans mention de recette', /niveau 2/.test(await dlg.innerText()) && /250\s?000/.test(await dlg.innerText()) && /6\s?h/.test(await dlg.innerText()) && !/🧪|Recette/.test(await dlg.innerText()), (await dlg.innerText()).slice(0, 300));
  await shots('fenetre');
  const b0 = wallet()[0];
  await dlg.locator('.vil-btn-primary').dblclick(); await pause(900);
  check('amélioration lancée, payée une fois', wallet()[0] === b0 - 250_000 && own('granite') === 0 && !!db.prepare("SELECT work_ends_ms w FROM village_buildings WHERE user_id = ? AND type = 'forge'").get(uid).w);
  db.prepare("UPDATE village_buildings SET work_started_ms = work_started_ms - 86400000, work_ends_ms = work_ends_ms - 86400000 WHERE user_id = ? AND type = 'forge'").run(uid);
  await show('forge');
  check('niveau 2 : granite et fer ouverts', await page.locator('.vil-fg-tile:not(.is-locked)').count() === 7, String(await page.locator('.vil-fg-tile:not(.is-locked)').count()));
  await shots('forge-niv2');
  for (const [l, re] of [['en', /Affinity stone/], ['nl', /Affiniteitssteen/], ['es', /Piedra de afinidad/]]) {
    await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await show('forge');
    check(`langue ${l}`, re.test(await text()) && !/Pierre d'affinité|undefined/.test(await text()));
  }
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
