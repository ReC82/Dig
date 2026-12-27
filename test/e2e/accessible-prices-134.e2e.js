/**
 * Parcours Chromium du ticket #134 (GO du 26/12/2026), 320 / 390 / PC en parallèle, serveur de TEST dont la base a reçu le
 * barème accessible : prix affichés en Boutique ; bloc « terre » sous rune mais diamant à l'origine → pétard jamais
 * utilisable (icône grisée, explication et bonne bombe en Boutique, refus du serveur sans débit) ; bloc naturel inchangé.
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/accessible-prices-134.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const SHOTS = process.env.SHOTS || '/tmp';
const cache = path.join(process.env.PW_CACHE || process.env.HOME + '/.cache/ms-playwright');
const dir = fs.readdirSync(cache).filter(d => /^chromium/.test(d)).sort().pop();
const exe = ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux64/chrome', 'chrome-linux/headless_shell', 'chrome-linux/chrome'].map(p => path.join(cache, dir, p)).find(p => fs.existsSync(p));
const out = [];
const check = (tag, name, ok, extra = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`);

async function run(browser, w, h, tag) {
  const mobile = w < 700;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/');
  const user = `p134${tag}${Date.now() % 100000}`;
  await page.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
  await page.goto(BASE + '/');
  await page.waitForSelector('#block-name:not(:empty)');
  await page.waitForTimeout(800);
  await page.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); GameState.coinsCents = 10_000_000; renderStats(); Save.save(); await _syncToCloud(); });
  await page.evaluate(() => _openBombShop());
  await page.waitForSelector('#shop-bombs .bomb-shop-row');
  const prices = await page.$$eval('#shop-bombs .bomb-shop-row', r => r.map(e => (e.querySelector('.matshop-meta').textContent.match(/[\d\s\u202f\u00a0]+/) || [''])[0].replace(/\D/g, '')));
  check(tag, 'prix des bombes', prices.join() === '3500,18000,120000,500000', prices.join());
  await page.screenshot({ path: `${SHOTS}/p134-${tag}-bombes.png` });
  const bought = await page.evaluate(async () => { const r = await _buyBomb({ item: 'petard_terre', qty: 2, unitCents: 350000, requestId: 'e2e134buy' + Date.now() }); await DigBombs.load(); return [r.ok, GameState.coinsCents]; });
  check(tag, 'achat de 2 pétards à 3 500', bought[0] && bought[1] === 9_300_000, JSON.stringify(bought));
  const force = (type, nature) => page.evaluate(async ([t, n]) => {
    switchView('dig');
    Blocks.current = { ...Blocks.current, type: Blocks.byId(t), hp: 99999, maxHp: 99999, festiveId: undefined, nature: n ? Blocks.byId(n) : undefined, runeId: n ? 7 : undefined };
    renderBlock(); _renderBombHud(); Save.save(); await _syncToCloud();
    const b = document.getElementById('bomb-quick');
    return { off: b.classList.contains('is-off'), item: b.dataset.item, label: b.getAttribute('aria-label') };
  }, [type, nature]);
  let s = await force('terre_meuble');
  check(tag, 'terre naturelle : pétard prêt', !s.off && s.item === 'petard_terre', JSON.stringify(s));
  s = await force('terre_meuble', 'diamant');
  check(tag, 'terre sous rune, diamant à l\'origine : pétard indisponible, origine dite', s.off && /diamant/i.test(s.label), JSON.stringify(s));
  await page.screenshot({ path: `${SHOTS}/p134-${tag}-mine.png` });
  const srv = await page.evaluate(async () => { const r = await _apiFetch('POST', '/api/bombs/use', { item: 'petard_terre', requestId: 'e2e134use' + Date.now(), seq: Blocks.current.seq, depth: Blocks.current.depth, controllerId: _tabId });
    const v = await (await fetch('/api/bombs')).json(); return [r.status, r.data && r.data.code, v.items.find(i => i.item === 'petard_terre').owned]; });
  check(tag, 'requête forcée : refus du serveur, rien débité', srv.join() === '409,incompatible_origin,2', srv.join());
  await (mobile ? page.tap('#bomb-quick') : page.click('#bomb-quick'));
  await page.waitForSelector('#shop-bombs .bomb-origin');
  await page.waitForTimeout(500);
  const f = await page.evaluate(() => { const p = document.querySelector('#shop-bombs .bomb-origin'), r = p.getBoundingClientRect();
    return { row: document.querySelector('#shop-bombs .is-target').dataset.item, visible: r.top >= 0 && r.bottom <= innerHeight, text: p.textContent, over: document.documentElement.scrollWidth - innerWidth }; });
  check(tag, 'Boutique : charge à gemmes proposée, explication visible, sans débordement', f.row === 'charge_gemmes' && f.visible && f.over <= 0, JSON.stringify(f));
  await page.screenshot({ path: `${SHOTS}/p134-${tag}-explication.png` });
  for (const t of ['runes', 'materials']) { await page.evaluate(x => _openShopTab(x), t); await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/p134-${tag}-${t}.png` }); }
  check(tag, 'aucune erreur de page', !errors.length, errors.join(' | '));
  await ctx.close();
}
(async () => {
  const r = await fetch(`${BASE}/api/admin/previews/bombs`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify({ mode: 'public', go: 'GO', note: 'e2e #134' }) });
  if (!r.ok) throw new Error(`drapeau bombs : ${r.status}`);
  const browser = await chromium.launch({ executablePath: exe });
  await Promise.all([[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']].map(([w, h, t]) => run(browser, w, h, t).catch(e => check(t, 'parcours', false, e.message.slice(0, 400)))));
  await browser.close();
  console.log(out.sort().join('\n'));
  process.exitCode = out.some(l => l.startsWith('FAIL')) ? 1 : 0;
})();
