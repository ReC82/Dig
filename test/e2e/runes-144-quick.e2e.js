/**
 * Parcours Chromium réels du ticket #144 — GO UX du propriétaire du 18/12 (PC 1280×900, smartphone 390×844), serveur de TEST :
 *  A. Hausse ×10 (courbe 44 720, plancher 250) : Pierre 100 000 pièces, Diamant 11 000 000 dans la Boutique.
 *  B. Sans rune : icône 🔮 à droite du bloc, grisée ; un toucher ouvre la Boutique → Runes ; retour au minage.
 *  C. Avec 2 runes Pierre + 1 Charbon : pastille 3 ; sélecteur compact (matériau, quantité) ; Activer → confirmation ;
 *     Annuler ne consomme rien ; Confirmer active la Pierre sans passer par la Boutique (stock 1, bloc Pierre, pastille 10).
 *  D. Rune active : le sélecteur montre matériau + blocs restants, boutons Activer désactivés ; serveur : 2e activation 409.
 *  E. Autre appareil (achat direct à l'API) : le sélecteur recharge le stock à l'ouverture. Échap ferme.
 *  F. Icône dans l'écran, sans chevauchement du bloc ni de 💣 ; aucun débordement ; aucune erreur console.
 *
 *   NODE_ENV=test DB_FILE=test-144.sqlite PORT=3101 ADMIN_SECRET=… RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> NODE_PATH=<playwright-core>:<better-sqlite3> node test/e2e/runes-144-quick.e2e.js
 */
const { chromium } = require('playwright-core');
const Database = require('better-sqlite3');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Base de TEST obligatoire.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (m, u, b) => fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: b ? JSON.stringify(b) : undefined });
const inside = (a, w, h) => a && a.x >= 0 && a.y >= 0 && a.x + a.width <= w && a.y + a.height <= h;
const overlap = (a, b) => !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

(async () => {
  for (const k of ['inventory', 'runes', 'bombs']) {
    const r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'e2e #144' });
    if (!r.ok) throw new Error(`drapeau ${k} : ${r.status}`);
  }
  // État de la production après la décision ×10 : courbe 4 472 × 10, plancher 25 × 10
  const rs = await admin('PUT', '/api/admin/runes', { coef: 44720, exponent: 0.5, minCoins: 250, rarityMult: { commun: 1, 'peu-commun': 1.5, rare: 3, epique: 4.5, legendaire: 4.5 } });
  const adm = await rs.json();
  const pc = it => adm.prices.find(p => p.item === it).priceCents;
  check('admin', 'Pierre 100 000 · Diamant 11 000 000', rs.ok && pc('pierre') === 10_000_000 && pc('diamant') === 1_100_000_000, `${pc('pierre')} ${pc('diamant')}`);
  const raw = new Database(DBF);
  raw.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const user = `rq${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    const uid = raw.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    for (const it of ['pierre', 'charbon']) raw.prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, 1)').run(uid, `blocks:${it}`);
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.waitForSelector('#rune-quick:not([hidden])', { timeout: 10_000 }).catch(() => {});
    await pause(500);
    await page.evaluate(async () => { GameState.coinsCents = 500_000_000; renderStats(); Save.save(); await _syncToCloud(); });

    // B. Sans rune : grisée → Boutique → Runes, puis retour au minage
    const off = await page.evaluate(() => { const b = document.getElementById('rune-quick'); return { hidden: b.hidden, off: b.classList.contains('is-off'), label: b.getAttribute('aria-label'), n: b.querySelector('.rune-quick-n')?.hidden }; });
    check(tag, 'icône 🔮 visible et grisée sans stock', !off.hidden && off.off && off.n === true && /Boutique/.test(off.label), JSON.stringify(off));
    await page.click('#rune-quick');
    await page.waitForSelector('#shop-runes .matshop-row', { timeout: 10_000 }).catch(() => {});
    const shop = await page.evaluate(() => ({ shop: isViewActive('shop'), txt: document.getElementById('shop-runes')?.textContent || '' }));
    check(tag, 'grisée → Boutique, rayon Runes', shop.shop && /Rune : Pierre/.test(shop.txt), shop.txt.slice(0, 80));
    check(tag, 'Boutique : Pierre à 100 000 pièces', /100[\s  .,]?000/.test(shop.txt), shop.txt.match(/Prix[^·]*/)?.[0]);
    await page.click('#btn-shop');                     // même bouton 🛒 : retour à la vue précédente (minage)
    await pause(400);
    const back = await page.evaluate(() => isViewActive('dig') && !document.getElementById('rune-quick').hidden);
    check(tag, 'retour au minage : icône toujours là', back);

    // C. Achat (Boutique) puis activation directe depuis le minage
    for (const [it, q] of [['pierre', 2], ['charbon', 1]]) {
      const unit = await page.evaluate(async i => (await (await fetch('/api/runes')).json()).items.find(x => x.item === i).priceCents, it);
      const r = await page.evaluate(async a => _buyRune({ item: a.it, qty: a.q, unitCents: a.unit, requestId: 'rqbuy' + a.it + Date.now() }), { it, q, unit });
      check(tag, `achat ${q} × ${it}`, r.ok, JSON.stringify(r.data));
    }
    await page.evaluate(async () => { await DigRunes.load(); });
    await pause(200);
    const stock = await page.evaluate(() => { const b = document.getElementById('rune-quick'); return { off: b.classList.contains('is-off'), n: b.querySelector('.rune-quick-n').textContent }; });
    check(tag, 'pastille = 3 runes en stock', !stock.off && stock.n === '3', JSON.stringify(stock));
    const boxes = await page.evaluate(() => { const r = id => { const e = document.getElementById(id); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }; return { q: r('rune-quick'), block: r('block'), bomb: r('bomb-quick') }; });
    check(tag, 'icône dans l\'écran, sans chevaucher le bloc ni 💣', inside(boxes.q, w, h) && !overlap(boxes.q, boxes.block) && !overlap(boxes.q, boxes.bomb), JSON.stringify(boxes));
    await page.screenshot({ path: `${SHOTS}/runes-quick-${tag}-stock.png` });
    await page.click('#rune-quick');
    await page.waitForSelector('#rune-pick .rune-pick-row');
    const rows = await page.$$eval('#rune-pick .rune-pick-row', ls => ls.map(l => l.textContent));
    check(tag, 'sélecteur : Pierre ×2 et Charbon ×1', rows.length === 2 && rows.some(t => /Pierre.*×2/.test(t)) && rows.some(t => /Charbon.*×1/.test(t)), rows.join(' | '));
    const pick = await page.evaluate(() => { const b = document.getElementById('rune-pick').getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
    check(tag, 'sélecteur entièrement visible', inside(pick, w, h), JSON.stringify(pick));
    await page.screenshot({ path: `${SHOTS}/runes-quick-${tag}-picker.png` });
    const pierreBtn = () => page.locator('#rune-pick .rune-pick-row', { hasText: 'Pierre' }).locator('.rune-pick-go');
    await pierreBtn().click();
    const ask = await page.textContent('#rune-pick .is-confirm');
    check(tag, 'confirmation compacte', /10 prochains blocs en Pierre/.test(ask), ask);
    await page.click('#rune-pick .rune-pick-no');
    const still = await page.evaluate(async () => (await (await fetch('/api/runes')).json()));
    check(tag, 'Annuler : rien consommé, aucune rune active', still.items.find(i => i.item === 'pierre').owned === 2 && !still.active);
    await pierreBtn().click();
    await page.screenshot({ path: `${SHOTS}/runes-quick-${tag}-confirm.png` });
    const seq0 = await page.evaluate(() => Blocks.current.seq);
    await page.click('#rune-pick .rune-pick-ok');
    await page.waitForSelector('#rune-pick', { state: 'hidden', timeout: 10_000 }).catch(() => {});
    await pause(600);
    const act = await page.evaluate(() => { const b = document.getElementById('rune-quick'); return { pick: document.getElementById('rune-pick').hidden, active: b.classList.contains('is-active'),
      n: b.querySelector('.rune-quick-n').textContent, name: document.getElementById('block-name').textContent, seq: Blocks.current.seq, label: b.getAttribute('aria-label'),
      shop: isViewActive('shop') }; });
    check(tag, 'activation directe : sélecteur fermé, on reste au minage', act.pick && !act.shop, JSON.stringify(act));
    check(tag, 'icône active : pastille 10, matériau dans le libellé', act.active && act.n === '10' && /Pierre/.test(act.label), JSON.stringify(act));
    check(tag, 'bloc affiché intact transformé en Pierre', act.seq === seq0 && /Pierre/.test(act.name), act.name);
    const srv = await page.evaluate(async () => (await (await fetch('/api/runes')).json()));
    check(tag, 'serveur : Pierre active, stock Pierre 1', srv.active && srv.active.item === 'pierre' && srv.items.find(i => i.item === 'pierre').owned === 1, JSON.stringify(srv.active));
    await page.screenshot({ path: `${SHOTS}/runes-quick-${tag}-active.png` });

    // D. Rune active : pas de remplacement accidentel
    await page.click('#rune-quick');
    await page.waitForSelector('#rune-pick .rune-pick-active');
    const busy = await page.evaluate(() => ({ line: document.querySelector('#rune-pick .rune-pick-active').textContent, dis: [...document.querySelectorAll('#rune-pick .rune-pick-go')].every(b => b.disabled),
      note: document.getElementById('rune-pick').textContent }));
    check(tag, 'sélecteur : matériau + blocs restants, Activer désactivé', /Pierre · encore 10 \/ 10/.test(busy.line) && busy.dis && /Une seule rune/.test(busy.note), JSON.stringify(busy));
    await page.screenshot({ path: `${SHOTS}/runes-quick-${tag}-busy.png` });
    const second = await page.evaluate(async () => { const r = await fetch('/api/runes/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item: 'charbon', requestId: 'rqsecond' + Date.now(), controllerId: _tabId }) }); return { s: r.status, b: await r.json() }; });
    check(tag, 'serveur : 2e activation refusée (409), rien consommé', second.s === 409 && second.b.code === 'already_active', JSON.stringify(second));
    await page.keyboard.press('Escape');
    check(tag, 'Échap ferme le sélecteur', await page.evaluate(() => document.getElementById('rune-pick').hidden));

    // E. Autre appareil : achat direct à l'API → le sélecteur recharge le stock à l'ouverture
    const unitC = await page.evaluate(async () => (await (await fetch('/api/runes')).json()).items.find(x => x.item === 'charbon').priceCents);
    const other = await page.evaluate(async u => (await fetch('/api/runes/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item: 'charbon', qty: 1, unitCents: u, requestId: 'rqother' + Date.now(), controllerId: _tabId }) })).status, unitC);
    await page.click('#rune-quick');
    await page.waitForFunction(() => /Charbon.*×2/.test(document.getElementById('rune-pick').textContent), null, { timeout: 5000 }).catch(() => {});
    const multi = await page.textContent('#rune-pick');
    check(tag, 'autre appareil : stock rechargé (Charbon ×2)', other === 200 && /Charbon.*×2/.test(multi), `${other} ${multi.slice(0, 120)}`);
    await page.mouse.click(5, h - 5);
    check(tag, 'toucher ailleurs ferme le sélecteur', await page.evaluate(() => document.getElementById('rune-pick').hidden));

    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(tag, 'aucun débordement horizontal', ov <= 0, String(ov));
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  raw.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); console.log(results.join('\n')); process.exit(1); });
