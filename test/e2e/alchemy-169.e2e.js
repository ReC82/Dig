/**
 * Parcours Chromium réel #169 (Atelier d'alchimie) — serveur de TEST seulement (base neuve, décisions appliquées au démarrage) :
 *  - catalogue du village (visuel IA, coût), atelier construit, carte ; écran de l'atelier : quantité, coût, confirmation, stock ;
 *  - double clic = une seule fabrication ; gemmes insuffisantes = bouton inactif ;
 *  - incubateur : catalyseurs inactifs à froid, avant → après, utilisation, avertissement de perte + suggestion, prêt, éclosion ;
 *  - panel ⚗️ Alchimie ; FR/EN/NL/ES ; captures 320 / 390 / 1280, aucun débordement, aucune erreur JavaScript.
 *
 *   DB_FILE=test-169.sqlite PORT=3169 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3169 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/alchemy-169.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3169';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const STOCK = { pierre: 5000, gres: 2000, charbon: 200, granite: 2000, minerai_fer: 2000, quartz: 100, obsidienne: 100 };
const rid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

async function newPage(browser, lang = 'fr') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
  return { ctx, page: await ctx.newPage() };
}
async function register(page, u) {
  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, u);
  check(`inscription ${u}`, st === 200, String(st));
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.addStyleTag({ content: '#pvp-intro, #discovery-modal { display: none !important; }' });
  await pause(1500);
  await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
  await pause(300);
}

(async () => {
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const watch = page => { page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); }); };
  const shots = async (page, name, focus) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(350);
      if (focus) await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), focus);
      await pause(150);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(`${name} ${tag} : aucun débordement horizontal`, !ov);
      await page.screenshot({ path: `${SHOTS}/alc169-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  const seed = async (page, user, gems) => {
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    await page.evaluate(async g => { GameState.coinsCents = 2_000_000_000; GameState.gems = g; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); }, gems);
    const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
    for (const [it, q] of Object.entries(STOCK)) up.run(uid, it, q);
    const pay = (p, b) => page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return { ok: r && r.ok, code: r && r.data && r.data.code }; }, [p, { ...b, requestId: rid() }]);
    for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }], ['/api/village/parcel', { px: 4, py: 3 }],
      ['/api/village/parcel', { px: 2, py: 3 }], ['/api/village/build', { type: 'incubateur', x: 16, y: 12 }], ['/api/village/build', { type: 'incubateur_evenement', x: 8, y: 12 }]]) {
      const r = await pay(p, b);
      check(`préparation ${user} ${b.type || p}`, r.ok, JSON.stringify(r));
    }
    return { uid, pay };
  };
  const bid = (page, type) => page.evaluate(async t => (await (await fetch('/api/village')).json()).buildings.find(b => b.type === t)?.id ?? null, type);
  const openB = async (page, type) => {
    await page.evaluate(() => switchView('village'));
    await page.waitForSelector('.vil-canvas', { timeout: 10_000 }); await pause(700);
    const id = await bid(page, type);
    await page.evaluate(id => DigVillage._test.openScreen(id), id); await pause(800);
  };
  const own = (uid, it) => db.prepare("SELECT qty FROM alchemy_stock WHERE scope = 'real' AND user_id = ? AND item = ?").get(uid, it)?.qty ?? 0;
  const led = uid => db.prepare('SELECT COUNT(*) n FROM alchemy_ledger WHERE user_id = ?').get(uid).n;

  check('décision du propriétaire appliquée au démarrage : public', JSON.parse(db.prepare("SELECT new_value v FROM admin_config_decisions WHERE id LIKE 'issue169-%'").get()?.v ?? '{}').alchemy === 'public');
  let { ctx, page } = await newPage(browser); watch(page);
  await register(page, 'alchi169');
  const { uid, pay } = await seed(page, 'alchi169', 14);

  // ── Catalogue puis carte ──
  await page.evaluate(() => DigVillage.goTo('alchimie'));
  await page.waitForSelector('.vil-cat-item.is-focus', { timeout: 10_000 }).catch(() => null);
  await pause(900);
  const cat = await page.evaluate(() => { const li = document.querySelector('.vil-cat-item.is-focus'); if (!li) return null; const im = li.querySelector('.vil-cat-img');
    return { name: li.querySelector('strong').textContent, cost: (li.querySelector('.vil-cat-cost') || {}).textContent, img: !!im && im.complete && im.naturalWidth > 0, dis: (li.querySelector('.vil-cat-go') || {}).disabled }; });
  check('catalogue : atelier 2×2, visuel chargé, coût, constructible', cat && /alchimie · 2×2/.test(cat.name) && cat.img && /6\D?000/.test(cat.cost || '') && !cat.dis, JSON.stringify(cat));
  await shots(page, 'catalogue', '.vil-cat-item.is-focus');
  const r = await pay('/api/village/build', { type: 'alchimie', x: 10, y: 12 });
  check('atelier construit', r.ok, JSON.stringify(r));
  await page.reload(); await page.waitForSelector('#block-name:not(:empty)'); await pause(1200);
  await page.addStyleTag({ content: '#pvp-intro, #discovery-modal { display: none !important; }' });
  await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(1500);
  await shots(page, 'carte');

  // ── Atelier : fabrication ──
  await openB(page, 'alchimie');
  const w0 = await page.evaluate(() => ({ cards: document.querySelectorAll('.vil-alch').length, imgs: [...document.querySelectorAll('.vil-alch-img')].every(i => i.naturalWidth > 0), help: document.querySelector('.vil-alch-help').open }));
  check('atelier : 3 catalyseurs illustrés, aide repliée', w0.cards === 3 && w0.imgs && !w0.help, JSON.stringify(w0));
  await shots(page, 'atelier');
  const card = n => page.locator('.vil-alch').nth(n);
  await card(0).locator('.vil-alch-step').nth(1).click(); await pause(200);
  await card(0).locator('.vil-alch-go').click(); await pause(300);
  await shots(page, 'atelier-confirmation');
  const coal0 = db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty;
  await page.locator('.vil-confirm button').first().dblclick().catch(() => {});
  await pause(1200);
  const g1 = await page.evaluate(() => GameState.gems);
  check('fabrication ×2 (double clic) : 2 gemmes, 4 charbons, une seule opération', own(uid, 'catalyst_1') === 2 && g1 === 12 && led(uid) === 1
    && coal0 - db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'charbon'").get(uid).qty === 4, `stock ${own(uid, 'catalyst_1')}, gemmes ${g1}, journal ${led(uid)}`);
  await shots(page, 'atelier-fabrique');
  for (const n of [1, 2]) { await card(n).locator('.vil-alch-go').click(); await pause(250); await page.locator('.vil-confirm button').first().click(); await pause(1100); }
  check('catalyseurs II et III fabriqués', own(uid, 'catalyst_2') === 1 && own(uid, 'catalyst_3') === 1);
  const dis = await page.evaluate(() => [...document.querySelectorAll('.vil-alch-go')].map(b => b.disabled));
  check('3 gemmes restantes : II possible, III inactif', !dis[0] && !dis[1] && dis[2], JSON.stringify(dis));

  // ── Incubateur événementiel ──
  await openB(page, 'incubateur_evenement');
  await page.locator('.cri-pick:not(.is-wrong) button').click(); await page.waitForSelector('.cri-gauges'); await pause(700);
  const cold = await page.evaluate(() => ({ dis: [...document.querySelectorAll('.cri-cat')].every(b => b.disabled), need: !document.querySelector('.cri-cat-need').hidden }));
  check('à froid : catalyseurs inactifs, raison affichée', cold.dis && cold.need, JSON.stringify(cold));
  await page.locator('.is-heat button').nth(1).click(); await pause(900);
  await page.locator('.cri-cat').nth(2).click(); await pause(1200);
  const eta = await page.evaluate(() => document.querySelector('.cri-cat-eta').textContent);
  check('temps restant avant → après affiché', /(2 h|1 h 59).*→.*(1 h|59 min)/.test(eta), eta);
  await shots(page, 'incubateur-choix', '.cri-cat-ask');
  await page.locator('.cri-cat-go').dblclick().catch(() => {}); await pause(700);
  await page.screenshot({ path: `${SHOTS}/alc169-incubateur-utilise-390.png` });
  await pause(600);
  check('−60 min : un seul catalyseur utilisé', own(uid, 'catalyst_3') === 0 && led(uid) === 4, `journal ${led(uid)}`);
  // 25 min restantes : perte annoncée pour II, suggestion absente si aucun plus petit ne couvre
  const left = min => { db.prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs') - ?, last_tick_ms = ? WHERE user_id = ? AND status = 'active'").run(min * 60000, Date.now(), uid); };
  left(8);
  await openB(page, 'incubateur_evenement');
  await page.locator('.cri-cat').nth(1).click(); await pause(1200);
  const loss = await page.evaluate(() => ({ t: document.querySelector('.cri-cat-loss').textContent, hid: document.querySelector('.cri-cat-loss').hidden, go: document.querySelector('.cri-cat-go').textContent }));
  check('perte annoncée, plus petit catalyseur suggéré', !loss.hid && /22/.test(loss.t) && /−?10 min|\sI\b/.test(loss.t), JSON.stringify(loss));
  await shots(page, 'incubateur-perte', '.cri-cat-ask');
  await page.locator('.cri-cat').nth(0).click(); await pause(1100);
  await page.locator('.cri-cat-go').click(); await pause(1500);
  const st = db.prepare("SELECT status FROM creature_eggs WHERE owner_id = ? AND edition_id = 'noel_2026'").get(uid).status;
  check('à l\'échéance : prêt, pas d\'éclosion automatique', !!(await page.$('.cri-hatch')) && st === 'incubating' && own(uid, 'catalyst_1') === 1, st);
  await shots(page, 'incubateur-pret');
  await page.locator('.cri-hatch').click(); await page.waitForSelector('.cri-hatch-scene.is-reveal', { timeout: 10_000 }); await pause(500);
  check('éclosion volontaire', db.prepare("SELECT status FROM creature_eggs WHERE owner_id = ? AND edition_id = 'noel_2026'").get(uid).status === 'hatched');
  await ctx.close();

  // ── Langues ──
  for (const [l, re] of Object.entries({ en: /Hatching Catalyst/, nl: /Broedkatalysator/, es: /Catalizador/ })) {
    ({ ctx, page } = await newPage(browser, l)); watch(page);
    await register(page, `alchi169${l}`);
    const s = await seed(page, `alchi169${l}`, 20);
    await s.pay('/api/village/build', { type: 'alchimie', x: 10, y: 12 });
    await page.reload(); await page.waitForSelector('#block-name:not(:empty)'); await pause(1000);
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal { display: none !important; }' });
    await openB(page, 'alchimie');
    const t = await page.evaluate(() => document.querySelector('.vil-alch')?.textContent);
    check(`langue ${l} : atelier`, re.test(t || ''), t);
    await page.setViewportSize({ width: 320, height: 640 }); await pause(300);
    check(`langue ${l} 320 : aucun débordement`, !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    await page.screenshot({ path: `${SHOTS}/alc169-atelier-${l}-320.png` });
    await ctx.close();
  }

  // ── Panel ──
  ({ ctx, page } = await newPage(browser)); watch(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/admin/`); await page.fill('#secret-input', process.env.DIG_E2E_ADMIN); await page.click('#secret-btn');
  await page.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
  await page.evaluate(() => { location.hash = '#village/alchemy'; }); await pause(1500);
  const adm = await page.evaluate(() => ({ vis: !!document.getElementById('alc-card')?.offsetParent, rows: document.querySelectorAll('#alc-rows tr').length, prop: document.getElementById('alc-prop').textContent, rec: document.querySelectorAll('#alc-recent tr').length }));
  check('panel : 3 recettes proportionnelles, mouvements listés', adm.vis && adm.rows === 3 && /✅/.test(adm.prop) && adm.rec >= 5, JSON.stringify(adm));
  await page.fill('#alc-rows tr:nth-child(1) .alc-min', '15'); await page.click('#alc-save'); await pause(900);
  check('panel : 10 → 15 min enregistré, écart de proportion signalé', /⚠️/.test(await page.textContent('#alc-prop')));
  await page.screenshot({ path: `${SHOTS}/alc169-panel-pc.png` });
  await page.fill('#alc-rows tr:nth-child(1) .alc-min', '10'); await page.click('#alc-save'); await pause(900);
  await page.setViewportSize({ width: 390, height: 844 }); await pause(300);
  await page.screenshot({ path: `${SHOTS}/alc169-panel-390.png` });
  await ctx.close();

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(2); });
