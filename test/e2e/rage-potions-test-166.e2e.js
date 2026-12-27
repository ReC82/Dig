/**
 * Parcours Chromium réel de l'essai gratuit des potions de Rage (#166, mode TEST #139), serveur de TEST seulement. Les trois écrans
 * (320×640 et 390×844 tactiles, PC 1280×900) sont joués en parallèle, chacun avec son compte ; le compte PC a de vraies potions.
 * Vérifie : entrée TEST sous le bloc, mine d'essai, coup court, potion bue, maintien de 3 s, relâchement, coffre, fin de Rage, recharge,
 * Retour, et surtout : vrai bloc, profondeur, jauge, pièces et vraies potions inchangés.
 *
 *   NODE_ENV=test DB_FILE=test-166.sqlite PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/rage-potions-test-166.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright`, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const exe = fs.readdirSync(PW).filter(d => /^chromium(_headless_shell)?-/.test(d)).sort().map(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${PW}/${d}/chrome-linux/headless_shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const SECS = 26, results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const admin = async (method, path, body) => { const r = await fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${path} : ${r.status} ${await r.text()}`); };

async function run(browser, [w, h, tag, lang]) {
  const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra !== '' ? ` — ${extra}` : ''}`);
  const mobile = tag !== 'pc', ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  await ctx.addInitScript((l) => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/`);
  const user = `rt${tag}${Date.now() % 100000}`;
  const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
  check('inscription', reg === 200, reg);
  // Jauge réelle pleine : rangée la plus chargée sous le bloc (« Activer » + fiole TEST), et jauge à retrouver intacte à la fin
  await admin('POST', '/api/admin/rage/grant', { username: user, item: 'rage_2', qty: mobile ? 0 : 2, fillGauge: true });
  await page.goto(`${BASE}/`);
  await page.waitForSelector('#rage-bar .rage-pbtn.is-test', { timeout: 15_000 });
  await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' });   // annonces d'un serveur aux décisions actives
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); });
  await page.evaluate(async () => { Save.save(); await _syncToCloud(); });
  const real = () => page.evaluate(async () => { const r = await (await fetch('/api/rage')).json(); return JSON.stringify({ d: GameState.depth, c: GameState.coinsCents, s: Blocks.current.seq, hp: Blocks.current.hp, st: GameState.stats, ss: GameState.seasonStats, pick: GameState.pickaxe && GameState.pickaxe.charges, g: r.gauge, a: r.active, k: r.keptPotions }); });
  const before = await real();
  await page.screenshot({ path: `${SHOTS}/rt-${tag}-1-entree.png` });
  const row = await page.evaluate(() => { const r = document.querySelector('#rage-bar .rage-row'), k = [...r.children].map(e => e.getBoundingClientRect()); return { over: r.scrollWidth - r.clientWidth, right: Math.round(Math.max(...k.map(x => x.right))), w: innerWidth, go: !!r.querySelector('.rage-go'), pill: (() => { const p = r.querySelector('.is-test'); return p.scrollWidth - p.clientWidth; })() }; });
  check('jauge pleine : bouton et fiole TEST tiennent sur la rangée', row.go && row.over <= 0 && row.pill <= 0 && row.right <= row.w, JSON.stringify(row));
  await page.click('#rage-bar .rage-pbtn.is-test');
  await page.waitForSelector('#rage-test-modal .rt-drink');
  await pause(500);
  await page.screenshot({ path: `${SHOTS}/rt-${tag}-2-ouvert.png` });
  const vis = await page.evaluate(() => { const b = [...document.querySelectorAll('.rt-drink, .rt-block')].map(e => e.getBoundingClientRect().bottom); return { max: Math.max(...b), h: innerHeight, badge: !!document.querySelector('.rt-modal .mode-note[data-mode="test"]'), over: document.querySelector('.rt-modal').scrollWidth > innerWidth + 1, small: [...document.querySelectorAll('.rt-modal button')].filter(x => x.getBoundingClientRect().height < 44).length }; });
  check('bloc et boutons « Boire » visibles sans défiler', vis.max <= vis.h, `${Math.round(vis.max)}/${vis.h}`);
  check('phrase « Essai gratuit », aucun débordement, cibles ≥ 44 px', vis.badge && !vis.over && !vis.small, JSON.stringify(vis));
  const cdp = mobile ? await ctx.newCDPSession(page) : null;
  const press = async () => { const r = await page.locator('.rt-block').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else { await page.mouse.move(x, y); await page.mouse.down(); } };
  const release = () => (mobile ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());
  const state = () => page.evaluate(async () => (await (await fetch('/api/rage/test')).json()));
  const hpTxt = () => page.textContent('.rt-hptext');
  const hp0 = await hpTxt(); await press(); await release(); await pause(300);
  check('coup court : le bloc d\'essai perd de la résistance', (await hpTxt()) !== hp0, `${hp0} → ${await hpTxt()}`);
  await page.locator('.rt-drink').nth(0).click();
  await page.waitForSelector('.rt-modal .rage-gauge.is-active');
  let s0 = await state(); check(`Potion I : ${SECS} s du barème, une de moins`, s0.active.endsMs - s0.active.startedMs === SECS * 1000 && s0.potions[0].owned === 0);
  await press(); await pause(1600); await page.screenshot({ path: `${SHOTS}/rt-${tag}-3-maintien.png` }); await release(); await pause(500);
  check('maintien relâché trop tôt : bloc intact', (await state()).block.seq === s0.block.seq);
  const until = s0.block.seq + (4 - (s0.block.seq % 4));   // jusqu'au premier coffre compris
  for (let i = s0.block.seq; i <= until; i++) { await press(); await pause(3750); await release(); await pause(650); if (i === until) await page.screenshot({ path: `${SHOTS}/rt-${tag}-4-coffre.png` }); }
  let s1 = await state();
  check('un bloc par maintien de 3 s, coffre compris', s1.broken === s0.broken + (until - s0.block.seq + 1), `${s0.broken} → ${s1.broken}`);
  await page.waitForFunction(() => !document.querySelector('.rt-modal .rage-gauge.is-active'), null, { timeout: 45_000 });
  await pause(300); await page.screenshot({ path: `${SHOTS}/rt-${tag}-5-fin.png` });
  check('fin de Rage annoncée', /4/.test(await page.textContent('.rt-msg')), await page.textContent('.rt-msg'));
  await page.click('.rt-refill'); await page.waitForFunction(() => !document.querySelector('.rt-potion.is-used'));
  check('potions rendues gratuitement', (await state()).potions.every(p => p.owned === 1));
  await page.click('.rt-help summary'); await page.screenshot({ path: `${SHOTS}/rt-${tag}-6-aide.png` });
  check('vraies potions signalées seulement à qui en a', (await page.locator('.rt-kept').count()) === (mobile ? 0 : 1));
  await page.goBack(); await pause(400);
  check('Retour ferme l\'essai sans quitter le jeu', !(await page.locator('#rage-test-modal').count()) && (await page.locator('#block').isVisible()));
  const after = await real();
  check('vraie partie inchangée (bloc, profondeur, pièces, statistiques, jauge, potions)', after === before, after === before ? '' : `${before} ≠ ${after}`);
  check('aucune erreur console', !errors.length, errors.slice(0, 2).join(' | '));
  await ctx.close();
}
(async () => {
  await admin('PUT', '/api/admin/previews/rage', { mode: 'public', go: 'GO', note: 'e2e #166' });
  await admin('PUT', '/api/admin/previews/rage_potions', { mode: 'test', note: 'e2e #166' });
  // Durée raccourcie sur le serveur de test (45 s réelles : vérifiées par rage-potions-test-166.test.js) : parcours d'une minute
  await admin('PUT', '/api/admin/rage', { settings: { potion1Secs: SECS } });
  const browser = await chromium.launch({ executablePath: exe });
  const out = await Promise.allSettled([[320, 640, 'm320', 'fr'], [390, 844, 'm390', 'nl'], [1280, 900, 'pc', 'fr']].map(v => run(browser, v)));
  await browser.close();
  console.log(results.sort((a, b) => a.slice(5, 11).localeCompare(b.slice(5, 11))).join('\n'));
  for (const o of out) if (o.status === 'rejected') { console.error(o.reason); process.exitCode = 1; }
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
