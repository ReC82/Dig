/**
 * Parcours Chromium réel #181/#182 — ouverture publique (GO du 26/12/2026), serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES :
 * points « nouveau » → atelier construit et payé par l'écran → clé verrouillée → fonte (raccourci) → clé → amélioration payée → clé de coffre en bois →
 * coffre ouvert pour de vrai, une fois, disparu, reprise après déconnexion ; double clic, 320 / 390 / PC, 4 langues, aucun reste de recette.
 *
 *   RATE_PROFILE_MAX=600 DB_FILE=test-182.sqlite PORT=3182 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3182 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/keys-opening-182.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3182';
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
  if (process.env.DIG_E2E_FRESH !== '0') check('démarrage : fonte et clés ouvertes ensemble', db.prepare("SELECT outcome FROM admin_config_decisions WHERE id = 'issue181-182-public-opening-2026-12-26'").get()?.outcome === 'applied');
  db.prepare("UPDATE preview_features SET mode = 'public', private_ids = '[]' WHERE feature_key IN ('smelting', 'chest_keys')").run();
  db.prepare("UPDATE village_catalog SET status = 'active' WHERE id = 'forge'").run();
  db.prepare('DELETE FROM chest_key_settings').run();
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/');
  const name = `cle${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3], [5, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  const bld = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, ?, ?)");
  bld.run(uid, 'maison', 12, 4, 4); bld.run(uid, 'forge', 17, 3, 3);
  const put = (item, qty) => db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty').run(uid, item, qty);
  for (const [i, q] of [['pierre', 60], ['charbon', 10], ['minerai_fer', 40], ['granite', 60]]) put(i, q);
  const own = item => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, item)?.qty ?? 0;
  const keysOf = item => db.prepare("SELECT qty FROM chest_key_stock WHERE scope = 'real' AND user_id = ? AND item = ?").get(uid, item)?.qty ?? 0;
  const coins = () => Math.floor(JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).coinsCents / 100);
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(500); };
  const map = async () => { await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(400); };
  const show = async type => { await map(); await page.evaluate(t => DigVillage.goTo(t), type); await page.waitForSelector('.vil-bscreen'); await pause(400); };
  const shots = async (n, sel) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded();
      check(`${n} ${tag} : aucun débordement`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.vil-bscreen button')].some(b => b.getBoundingClientRect().right > innerWidth + 1))));
      await page.screenshot({ path: `${SHOTS}/ouv182-${n}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const confirm = async () => { await page.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(900); };
  const older = (t, ms, where = '') => db.prepare(`UPDATE ${t} SET started_ms = started_ms - ?, ready_ms = ready_ms - ?${t === 'village_smelts' ? `, unit_start_ms = unit_start_ms - ${ms}, paused_ms = paused_ms - ${ms}, stop_ms = stop_ms - ${ms}` : ''} WHERE user_id = ?${where}`).run(ms, ms, uid);
  const state = () => page.evaluate(() => ({ coins: GameState.coins, frags: GameState.relicFragments, depth: GameState.depth, manual: GameState.seasonStats.manualBlocks, chests: GameState.stats.chestsFound, seq: Blocks.current.seq }));
  const force = id => page.evaluate(async id => { Blocks.current = { ...Blocks.current, type: Blocks.byId(id), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined }; renderBlock(); Save.save(); await _syncToCloud(); }, id);
  await home();
  await page.evaluate(async () => { GameState.coinsCents = 20_000_000; GameState.stats.totalBlocks = GameState.stats.blocksDestroyed = 5000; renderStats(); Save.save(); await _syncToCloud(); });

  // Points « nouveau », construction payée par l'écran
  await map();
  check('nouveautés annoncées : atelier et fonte', (await page.evaluate(() => DigDiscover.pending())).filter(k => ['craft_workshop', 'smelting'].includes(k)).length === 2, (await page.evaluate(() => DigDiscover.pending())).join());
  await page.screenshot({ path: `${SHOTS}/ouv182-carte-390.png` });
  await page.evaluate(() => DigVillage.goTo('artisanat')); await pause(400);
  const cat = page.locator('.vil-cat-detail[data-type="artisanat"]');
  check('catalogue : coût réel, sans mention de recette', /8\s?000/.test(await cat.innerText()) && !/Recette|🧪/.test(await cat.innerText()), (await cat.innerText()).slice(0, 200));
  await page.screenshot({ path: `${SHOTS}/ouv182-catalogue-390.png` });
  const c0 = coins();
  const r = await page.evaluate(() => _villagePay('/api/village/build', { type: 'artisanat', x: 21, y: 12, requestId: 'e2e182build000001' }).then(x => !!x?.ok));
  check('atelier construit et payé une fois', r && coins() === c0 - 8000 && own('pierre') === 30 && own('granite') === 40 && own('minerai_fer') === 30, JSON.stringify([coins(), own('pierre')]));

  // Atelier niveau 1 : clé suivante verrouillée, lingots manquants → fourneau
  await show('artisanat');
  check('aucun texte de recette', !/Recette|🧪|test/i.test(await text()));
  check('niveau 1 : deux clés verrouillées', await page.locator('.vil-key.is-locked').count() === 2);
  check('prochain niveau : clé, durée et coût', /coffre en bois/i.test(await page.locator('.vil-up-sec').innerText()) && /40\s?000/.test(await page.locator('.vil-up-sec').innerText()) && /1\s?h/.test(await page.locator('.vil-up-sec').innerText()), (await page.locator('.vil-up-sec').innerText()).slice(0, 200));
  await shots('niveau1');
  await page.locator('.vil-key').nth(1).click(); await pause(200);
  check('clé verrouillée : niveau requis et recette, aucun bouton', /Atelier niveau 2/.test(await text()) && await page.locator('.vil-key-act').count() === 0 && await page.locator('.vil-recipe').count() >= 1);
  await shots('verrou');
  await page.locator('.vil-key').nth(0).click(); await pause(200);
  check('sans lingot : fabrication inactive, jamais proposé à l\'achat', await page.locator('.vil-key-act').isDisabled() && !/Acheter/.test(await page.locator('.vil-recipe').first().innerText()));
  await page.locator('.vil-to-smelt').click(); await pause(500);
  check('raccourci : onglet Fonte de la Forge', await page.locator('.vil-smelt').isVisible() && !/Recette|🧪/.test(await text()));
  await shots('fonte');
  check('point « fonte » éteint une fois vu', !(await page.evaluate(() => DigDiscover.pending())).includes('smelting'));

  // Fonte réelle
  for (let i = 0; i < 2; i++) await page.locator('.vil-alch-step').nth(1).click();
  await page.locator('.vil-smelt-act').click(); await pause(450); await page.locator('.vil-modal-yes').dblclick(); await pause(900);
  check('fonte ×3 : un seul débit réel', own('minerai_fer') === 21 && own('charbon') === 7 && db.prepare("SELECT COUNT(*) n FROM village_smelts WHERE scope = 'real' AND user_id = ?").get(uid).n === 1, JSON.stringify([own('minerai_fer'), own('charbon')]));
  older('village_smelts', 46 * 60_000); await show('forge');
  await page.locator('.vil-smelt-take').dblclick().catch(() => {}); await pause(900);
  check('3 lingots récupérés une fois', own('lingot_fer') === 3, String(own('lingot_fer')));

  // Clé de vieille caisse pendant les travaux de l'atelier
  await show('artisanat'); await page.locator('.vil-key-act').click(); await confirm();
  check('clé lancée : débit exact', own('lingot_fer') === 2 && own('pierre') === 25);
  const c1 = coins();
  await page.locator('.vil-up-go').scrollIntoViewIfNeeded(); await page.locator('.vil-up-go').click(); await pause(200);
  check('confirmation d\'amélioration : coût', /40\s?000/.test(await page.locator('.vil-confirm').innerText())); await confirm();
  check('amélioration payée une fois', coins() === c1 - 40_000 && own('granite') === 20 && own('minerai_fer') === 11, JSON.stringify([c1, coins(), own('granite'), own('minerai_fer')]));
  await shots('travaux');
  older('chest_key_crafts', 6 * 60_000); await show('artisanat'); await page.locator('.vil-key-act').click(); await pause(900);
  check('clé récupérée pendant les travaux', keysOf('cle_commun') === 1);
  db.prepare("UPDATE village_buildings SET work_started_ms = work_started_ms - 3600000, work_ends_ms = work_ends_ms - 3600000 WHERE user_id = ? AND type = 'artisanat'").run(uid);
  await show('artisanat');
  check('niveau 2 après reconnexion : coffre en bois débloqué', await page.locator('.vil-key.is-locked').count() === 1 && /coffre en fer/i.test(await page.locator('.vil-up-sec').innerText()));
  await page.locator('.vil-key').nth(1).click(); await pause(150); await shots('niveau2', '.vil-key-act');
  await page.locator('.vil-key-act').click(); await confirm(); older('chest_key_crafts', 16 * 60_000, ' AND collected_ms IS NULL');
  await show('artisanat'); await page.locator('.vil-key-act').click(); await pause(900);
  check('clé de coffre en bois : 2 lingots et 5 granite', keysOf('cle_rare') === 1 && own('lingot_fer') === 0 && own('granite') === 15);

  // Ouverture réelle : contenu normal, une fois, coffre disparu, +1 m, aucun bloc manuel
  await home(); await force('coffre_bois');
  const s0 = await state(), want = await page.evaluate(() => Chests.rewardLabel(Chests.roll('rare', Blocks.rewardRng('chest'))));
  await page.locator('#key-quick').click(); await pause(300); await shots('ouvrir');
  check('confirmation sans mention d\'essai', !/🧪/.test(await page.evaluate(() => [...document.querySelectorAll('[role=dialog], dialog[open]')].filter(e => e.offsetParent !== null || e.open).map(e => e.innerText).join(' '))));
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).dblclick().catch(() => {});
  await page.waitForSelector('#chest-modal:not([hidden])'); await pause(400);
  const shown = await page.locator('#chest-modal').innerText();
  check('contenu = celui du coffre cassé, crédité pour de vrai', shown.includes(want) && !/essai/.test(shown), want);
  await page.screenshot({ path: `${SHOTS}/ouv182-contenu-390.png` });
  await page.locator('#chest-modal button').first().click(); await pause(500);
  const s1 = await state();
  check('coffre disparu : +1 m, bloc suivant, aucun bloc manuel, un coffre, une clé', s1.depth === s0.depth + 1 && s1.seq === s0.seq + 1 && s1.manual === s0.manual && s1.chests === s0.chests + 1 && keysOf('cle_rare') === 0, JSON.stringify([s0, s1]));

  // Coupure entre le débit et l'ouverture, déconnexion puis reconnexion : ouvert une seule fois
  await force('vieille_caisse'); const s2 = await state();
  const used = await page.evaluate(async () => { const b = Blocks.current; return (await _apiFetch('POST', '/api/chest-keys/use', { item: 'cle_commun', seq: b.seq, depth: b.depth, requestId: 'coupure182' + Date.now(), controllerId: _tabId })).status; });
  await page.evaluate(() => fetch('/api/logout', { method: 'POST' }));
  await page.goto(BASE + '/'); await pause(800);
  await page.evaluate(async u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), name);
  await page.goto(BASE + '/'); await page.waitForSelector('#chest-modal:not([hidden])', { timeout: 15_000 });
  await page.locator('#chest-modal button').first().click(); await pause(1200);
  const s3 = await state();
  check('reconnexion : coffre payé ouvert une fois', used === 200 && s3.seq === s2.seq + 1 && s3.chests === s2.chests + 1 && s3.manual === s2.manual && keysOf('cle_commun') === 0, JSON.stringify([used, s2, s3]));
  await home(); check('rien ne se rouvre ensuite', await page.locator('#chest-modal').isHidden() && (await state()).seq === s3.seq);

  for (const [l, re] of [['en', /Workshop level 3/], ['nl', /Werkplaats niveau 3/], ['es', /Taller nivel 3/]]) {
    await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await show('artisanat'); await page.locator('.vil-key').nth(2).click(); await pause(200);
    check(`langue ${l}`, re.test(await text()) && !/undefined|ky_/.test(await text()));
    await page.setViewportSize({ width: 320, height: 640 }); await pause(200); await page.screenshot({ path: `${SHOTS}/ouv182-${l}-320.png` }); await page.setViewportSize({ width: 390, height: 844 });
  }
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
