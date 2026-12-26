/**
 * Parcours Chromium réel #182 (atelier d'artisanat et clés de coffre) — serveur de TEST seulement (base neuve) :
 *  - fermé : ni atelier, ni bouton ; en recette : choix, ingrédients, confirmation, attente, récupération, bouton près du bloc, ouverture
 *    simulée (coffre et partie intacts) ; double clic et deux appareils = un seul débit ;
 *  - public : ouverture réelle (+1 m, aucun bloc manuel, bloc suivant normal), reprise après F5 ; mouvement réduit ; panel ; 4 langues.
 *
 *   RATE_PROFILE_MAX=600 DB_FILE=test-182.sqlite PORT=3182 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3182 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/chest-keys-182.e2e.js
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
const USER = 'cles182';

(async () => {
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  // Annonces d'un compte neuf (duels, nouveautés) : masquées sur toutes les pages du parcours, F5 compris
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const watch = p => { p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  watch(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }, inView));
      await page.screenshot({ path: `${SHOTS}/cles182-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const home = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
    await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(400);
  };
  const workshop = async () => {
    await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(400);
    await page.evaluate(() => DigVillage.goTo(DigKeys.workshop())); await page.waitForSelector('.vil-bscreen'); await pause(300);
  };
  const text = () => page.evaluate(() => document.querySelector('.vil-bscreen').innerText);
  const own = (k, item) => (k === 'test' ? db.prepare("SELECT SUM(qty) qty FROM preview_sandbox_stock WHERE item = ?").get(item)
    : db.prepare('SELECT qty FROM inventory_stock WHERE item = ?').get(item))?.qty ?? 0;
  const keysOf = (scope, item) => db.prepare('SELECT qty FROM chest_key_stock WHERE scope = ? AND item = ?').get(scope, item)?.qty ?? 0;
  const age = ms => db.prepare('UPDATE chest_key_crafts SET started_ms = started_ms - ?, ready_ms = ready_ms - ? WHERE collected_ms IS NULL').run(ms, ms);
  const act = () => page.locator('.vil-key-act');
  const mode = (m, uid) => db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('chest_keys', ?, ?) ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, private_ids = excluded.private_ids").run(m, JSON.stringify([uid]));
  const force = id => page.evaluate(async id => {
    Blocks.current = { ...Blocks.current, type: Blocks.byId(id), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined };
    renderBlock(); Save.save(); await _syncToCloud();
  }, id);
  const state = () => page.evaluate(() => ({ coins: GameState.coins, frags: GameState.relicFragments, depth: GameState.depth, manual: GameState.seasonStats.manualBlocks, chests: GameState.stats.chestsFound,
    seq: Blocks.current.seq, id: Blocks.idOf(Blocks.current.type), hp: Blocks.current.hp, boost: GameState.coinBoostMult ?? null }));

  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, USER);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  const bld = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, state) VALUES ('real', ?, ?, ?, 12, ?, ?, ?)");
  bld.run(uid, 'maison', 12, 4, 4, null);
  for (const [it, q] of [['lingot_fer', 9], ['pierre', 40], ['granite', 40], ['minerai_or', 9]]) db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)").run(uid, it, q);

  // ── Fermé ──
  mode('off', uid); await home(); await force('vieille_caisse');
  check('fermé : aucun bouton clé, aucun atelier au catalogue', await page.locator('#key-quick').isHidden() && !(await page.evaluate(async () => JSON.stringify((await (await fetch('/api/village')).json()).catalog))).includes('"active","id":"artisanat"'));

  // ── Recette : bouton sans clé, atelier ──
  mode('private', uid); bld.run(uid, 'artisanat', 16, 2, 2, 'test');
  db.prepare("UPDATE village_buildings SET level = 3 WHERE type = 'artisanat'").run();   // niveaux : keys-opening-182.e2e.js
  const sb = db.prepare("INSERT INTO preview_sandbox_stock (feature_key, user_id, item, qty) VALUES ('chest_keys', ?, ?, ?)");
  for (const [it, q] of [['lingot_fer', 12], ['pierre', 30], ['granite', 30], ['minerai_or', 10]]) sb.run(uid, it, q);
  await home();
  check('coffre sans clé : bouton grisé à 0', await page.locator('#key-quick').isVisible() && await page.evaluate(() => document.getElementById('key-quick').classList.contains('is-off')) && await page.locator('#bomb-quick').isHidden());
  await page.screenshot({ path: `${SHOTS}/cles182-mine-vide-390.png` });
  await page.locator('#key-quick').click(); await page.waitForSelector('.vil-keys');
  check('sans clé : le bouton mène à l\'atelier', /Tu|Ouvre : Vieille caisse/.test(await text()));
  check('visuels des trois clés chargés', await page.evaluate(() => [...document.querySelectorAll('.vil-key img')].length === 3 && [...document.querySelectorAll('.vil-key img')].every(i => i.complete && i.naturalWidth > 0)));
  await shots('choix', '.vil-key-act');
  await page.locator('.vil-key').nth(2).click(); await pause(150);
  check('coffre en fer : ses ingrédients', /12 \/ 3/.test(await text()) && /10 \/ 2/.test(await text()), (await text()).slice(0, 300));
  for (let i = 0; i < 4; i++) await page.locator('.vil-alch-step').nth(1).click();
  check('stock insuffisant : manque affiché, bouton inactif', await act().isDisabled() && await page.locator('.vil-line.is-missing').count() === 1);
  await shots('manque');
  await page.locator('.vil-key').nth(0).click(); await page.locator('.vil-alch-step').nth(1).click(); await act().click(); await pause(200);
  check('confirmation : coût et durée', /Fabriquer 2 × .*vieille caisse.* pour 2 .* · 10 .*10 s/.test(await text()), (await text()).slice(0, 260));
  await shots('confirmation');
  await page.locator('.vil-confirm .vil-btn-primary').dblclick().catch(() => {}); await pause(700);
  check('double clic : un seul lot, un seul débit', db.prepare('SELECT COUNT(*) n FROM chest_key_crafts').get().n === 1 && own('test', 'lingot_fer') === 10 && own('test', 'pierre') === 20);
  await shots('fabrication');
  age(9000); await workshop(); await page.waitForFunction(() => /Clés prêtes/.test(document.querySelector('.vil-bscreen').innerText), null, { timeout: 12_000 });
  check('prêt à l\'écran, rien crédité avant de récupérer', keysOf('sandbox', 'cle_commun') === 0);
  await shots('pret', '.vil-key-act');
  await page.evaluate(() => DigVillage.goUp()); await pause(400); await page.screenshot({ path: `${SHOTS}/cles182-carte-390.png` });
  await page.evaluate(() => DigVillage.goTo(DigKeys.workshop())); await act().dblclick().catch(() => {}); await page.waitForSelector('.vil-key.is-new'); await pause(600);
  check('double clic : une seule récupération', keysOf('sandbox', 'cle_commun') === 2);
  await page.screenshot({ path: `${SHOTS}/cles182-gain-390.png` });

  // ── Deux appareils ──
  const race = (p, b) => page.evaluate(async ([p, b]) => { const v = await (await fetch('/api/village')).json();
    const post = () => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, ...(p.includes('village') ? { expectRev: v.rev } : {}), requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId }) }).then(r => r.status);
    return (await Promise.all([post(), post()])).sort().join(); }, [p, b]);
  const a = await race('/api/village/keys/start', { item: 'cle_rare', qty: 1 }); age(60_000);
  const g = await race('/api/village/keys/collect', {});
  check('lancements et récupérations simultanés : un seul réussit', a === '200,409' && g === '200,409' && own('test', 'lingot_fer') === 8 && keysOf('sandbox', 'cle_rare') === 1, `${a} ${g}`);

  // ── Mine, recette : confirmation, contenu montré, rien de réel ──
  await home(); await force('vieille_caisse');
  const q = await page.evaluate(() => { const b = document.getElementById('key-quick').getBoundingClientRect(), k = document.getElementById('block').getBoundingClientRect(); return { w: b.width, h: b.height, left: b.left, right: b.right, bl: k.left }; });
  check('bouton ≥ 44 px, à gauche du bloc, dans l\'écran', q.w >= 44 && q.h >= 44 && q.left >= 0 && q.right <= q.bl, JSON.stringify(q));
  await shots('mine', '#key-quick');
  const s0 = await state();
  await page.locator('#key-quick').click(); await page.waitForFunction(() => /vieille caisse/i.test(document.body.innerText) && [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Garder la clé' && b.offsetParent)); await pause(200);
  await shots('ouvrir');
  await page.getByRole('button', { name: 'Garder la clé' }).click(); await pause(300);
  check('annuler : rien débité, coups de nouveau possibles', keysOf('sandbox', 'cle_commun') === 2 && await page.evaluate(() => !blockAnimating));
  await page.locator('#key-quick').click(); await page.getByRole('button', { name: 'Ouvrir', exact: true }).click(); await pause(450);
  await page.screenshot({ path: `${SHOTS}/cles182-tour-390.png` });
  await page.waitForSelector('#chest-modal:not([hidden])'); await pause(400);
  check('recette : contenu montré, mention « essai »', /essai, rien n'est crédité/.test(await page.locator('#chest-modal').innerText()));
  await page.screenshot({ path: `${SHOTS}/cles182-contenu-test-390.png` });
  await page.locator('#chest-modal button').first().click(); await pause(300);
  const s1 = await state();
  check('recette : coffre et partie intacts, une clé de test en moins', JSON.stringify(s0) === JSON.stringify(s1) && keysOf('sandbox', 'cle_commun') === 1, JSON.stringify([s0, s1]));
  await force('pierre'); check('bloc normal : aucun bouton clé', await page.locator('#key-quick').isHidden());
  await force('coffre_fer'); check('autre coffre : sa propre clé (0)', await page.locator('#key-quick').innerText() === '0');
  check('inventaire réel inchangé en recette', own('real', 'lingot_fer') === 9 && own('real', 'pierre') === 40);

  // ── Langues à 320 px ──
  await workshop(); await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /Opens:/, nl: /Opent:/, es: /Abre:/ })) {
    await page.evaluate(x => I18n.setLang(x), l); await pause(400);
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 80));
    await page.screenshot({ path: `${SHOTS}/cles182-${l}-320.png` });
  }
  await page.evaluate(() => I18n.setLang('fr')); await page.setViewportSize({ width: 390, height: 844 });

  // ── Public : ouverture réelle ; mouvement réduit ──
  mode('public', uid); db.prepare("UPDATE village_buildings SET state = NULL WHERE type = 'artisanat'").run();
  await page.emulateMedia({ reducedMotion: 'reduce' }); await workshop();
  check('public : stock réel et durée réelle, lingot nommé', /Lingot de fer/.test(await text()) && /9 \/ 1/.test(await text()) && /5\s?min/.test(await text()), (await text()).slice(0, 300));
  await page.locator('.vil-alch-step').nth(1).click(); await act().click(); await page.locator('.vil-confirm .vil-btn-primary').click(); await pause(600);
  check('mouvement réduit : aucune animation', await page.evaluate(() => [...document.querySelectorAll('.vil-bscreen *')].every(e => getComputedStyle(e).animationName === 'none')));
  age(11 * 60_000); await workshop(); await act().click(); await pause(600);
  check('public : débit et crédit réels', own('real', 'lingot_fer') === 7 && own('real', 'pierre') === 30 && keysOf('real', 'cle_commun') === 2);
  await home(); await force('vieille_caisse');
  const r0 = await state();
  const expected = await page.evaluate(() => Chests.rewardLabel(Chests.roll('commun', Blocks.rewardRng('chest'))));
  await page.locator('#key-quick').click(); await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.waitForSelector('#chest-modal:not([hidden])');
  check('ouverture réelle : contenu identique au coffre cassé', (await page.locator('#chest-modal').innerText()).includes(expected), expected);
  await page.locator('#chest-modal button').first().click(); await pause(500);
  const r1 = await state();
  check('ouverture réelle : +1 m, bloc suivant, aucun bloc manuel, un seul coffre', r1.depth === r0.depth + 1 && r1.seq === r0.seq + 1 && r1.manual === r0.manual && r1.chests === r0.chests + 1 && keysOf('real', 'cle_commun') === 1, JSON.stringify([r0, r1]));
  // F5 entre le débit et l'ouverture : ouvert au retour, sans second débit
  await force('vieille_caisse');
  const c = await state();
  const used = await page.evaluate(async () => { const b = Blocks.current; const r = await _apiFetch('POST', '/api/chest-keys/use', { item: 'cle_commun', seq: b.seq, depth: b.depth, requestId: 'reprise182' + Date.now(), controllerId: _tabId }); return r.status; });
  check('clé débitée juste avant le F5', used === 200 && keysOf('real', 'cle_commun') === 0, String(used));
  await page.goto(BASE + '/'); await page.waitForSelector('#chest-modal:not([hidden])', { timeout: 15_000 });
  await page.locator('#chest-modal button').first().click(); await pause(1200);
  const c1 = await state();
  check('F5 : coffre ouvert une fois, aucun second débit', c1.seq === c.seq + 1 && c1.chests === c.chests + 1 && c1.manual === c.manual && db.prepare("SELECT COUNT(*) n FROM chest_key_uses WHERE scope = 'real'").get().n === 2, JSON.stringify([c, c1]));
  await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1500);
  check('second F5 : rien ne se rouvre', await page.locator('#chest-modal').isHidden() && (await state()).seq === c1.seq);

  // ── Panel ──
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adm = await actx.newPage(); adm.setDefaultTimeout(8000); watch(adm);
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn');
  await adm.waitForSelector('#admin-app:not(.hidden)'); await adm.evaluate(() => { location.hash = '#village/levels'; });
  await adm.waitForSelector('#cky-rows input'); await adm.locator('#cky-rows input[data-k=minutes]').first().fill('7'); await adm.click('#cky-save'); await pause(600);
  check('panel : durée enregistrée, version suivante', db.prepare('SELECT data FROM chest_key_settings').get()?.data.includes('"minutes":7') === true);
  await adm.locator('#cky-card').scrollIntoViewIfNeeded(); await adm.screenshot({ path: `${SHOTS}/cles182-panel-pc.png` });
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
