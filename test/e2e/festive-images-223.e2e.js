/**
 * #223 — les six blocs festifs illustrés dans le vrai bloc miné (320 / 390 / PC), le catalogue du panel, et le repli emoji.
 * Serveur de TEST seulement ; aucun appel IA. La mise en jeu est celle du démarrage du serveur (art/festive-blocks).
 *   Préparer : DB_FILE=<abs> node test/e2e/block-images-167.e2e.js --seed <base source, lue seulement : 4 images du 17/12>
 *   Serveur : NODE_ENV=development ADMIN_SECRET=<essai, 32+ car.> DB_FILE=<abs> PORT=3123 RATE_LIMIT=off node server/index.js
 *   Parcours : DIG_E2E_BASE=http://127.0.0.1:3123 ADMIN=<essai> SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/festive-images-223.e2e.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { admOpenTab } = require('./_admin-nav');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3123', SHOTS = process.env.SHOTS || '/tmp', ADMIN = process.env.ADMIN;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const root = `${process.env.HOME}/.cache/ms-playwright`, dir = fs.readdirSync(root).filter(d => /^chromium/.test(d)).sort().pop();
const exe = ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell'].map(x => `${root}/${dir}/${x}`).find(f => fs.existsSync(f));
const IDS = ['festif_bonhomme_neige', 'festif_boule_neige', 'festif_paquet_cadeau', 'festif_pain_epices', 'festif_bonnet_noel', 'festif_bouchon_champagne'];
const PREPARED = JSON.parse(fs.readFileSync(path.join(__dirname, '../../art/festive-blocks/provenance.json'), 'utf8')).assets;
let ok = 0;
const check = (c, m) => { console.log(`${c ? 'OK ' : 'KO '} ${m}`); if (c) ok++; else process.exitCode = 1; };

async function open(browser, w, h, noImages) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: 2 });
  if (noImages) await ctx.route(/\/media\/icons\/.*\.webp$/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE);
  const u = `f223${w}${noImages ? 'x' : ''}${Date.now() % 100000}`;
  await page.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), u);
  await page.goto(BASE);
  await page.waitForSelector('#block-name:not(:empty)'); await page.waitForTimeout(1200);
  // Fenêtre du cadeau de Noël (jusqu'au 31/12) : fermée comme un joueur, sinon elle cache le bloc des captures
  await page.getByRole('button', { name: 'Génial !' }).click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { d.hidden = true; }); document.body.classList.remove('wn-open'); });
  return { ctx, page, errors };
}
// Bloc festif affiché comme s'il venait du serveur (festiveId) : apparence seule, aucun fragment demandé
const show = (page, id) => page.evaluate(id => { Blocks.current = { ...Blocks.current, type: Blocks.byId(id), hp: 999, maxHp: 999, nature: undefined, festiveId: 'essai' }; renderBlock(); }, id);

(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  await Promise.all([[320, 640], [390, 844], [1280, 900]].map(async ([w, h]) => {
    const { ctx, page, errors } = await open(browser, w, h);
    for (const id of IDS) {
      await show(page, id);
      await page.waitForFunction(id => { const i = document.querySelector('#block-icon img'); return i?.complete && i.naturalWidth > 0 && i.getAttribute('src') === Blocks.byId(id).image; }, id, { timeout: 6000 }).catch(() => {});
      const r = await page.evaluate(() => { const i = document.querySelector('#block-icon img'); const a = i?.getBoundingClientRect(), b = document.getElementById('block').getBoundingClientRect();
        return { src: i?.naturalWidth > 0 ? i.getAttribute('src') : null, size: Math.round(a?.width ?? 0), inside: !!a && a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1 }; });
      check(await page.evaluate(() => { const b = document.getElementById('block').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#block'); }), `${w} : ${id} non masqué`);
      const want = PREPARED[id] ? `/media/icons/${PREPARED[id].sha}.webp` : r.src;
      check(r.src && r.src === want && r.inside, `${w} : ${id} illustré dans le bloc (${r.size} px, ${r.src})`);
      await page.locator('#block').screenshot({ path: `${SHOTS}/f223-${w}-${id}.png` });
      if (id === 'festif_bonhomme_neige') await page.screenshot({ path: `${SHOTS}/f223-${w}-ecran.png` });
    }
    check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${w} : aucun débordement`);
    check(!errors.length, `${w} : aucune erreur JS ${errors.join(' | ').slice(0, 200)}`);
    await ctx.close();
  }));
  const { page: off, ctx } = await open(browser, 390, 844, true);
  for (const id of IDS) {
    await show(off, id); await off.waitForTimeout(300);
    const [seen, icon] = await off.evaluate(id => [document.getElementById('block-icon').textContent.trim(), Blocks.byId(id).icon], id);
    check(seen === icon, `repli emoji si l'image échoue : ${id} (${seen})`);
  }
  await ctx.close();
  // Panel : catalogue des blocs
  const adm = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', ADMIN); await adm.click('#secret-btn');
  await admOpenTab(adm, 'blocks'); await adm.waitForTimeout(1500);
  const srcs = await adm.$$eval('img', els => els.map(e => e.getAttribute('src')));
  for (const id of IDS.filter(i => PREPARED[i])) check(srcs.some(s => s?.includes(PREPARED[id].sha)), `panel, catalogue des blocs : ${id}`);
  const img = adm.locator(`img[src*="${PREPARED.festif_bonhomme_neige.sha}"]`).first();
  if (await img.count()) { await img.scrollIntoViewIfNeeded(); await adm.waitForTimeout(500); await adm.screenshot({ path: `${SHOTS}/f223-panel.png` }); }
  await browser.close(); console.log(`${ok} contrôles OK`);
})().catch(e => { console.error(e); process.exit(1); });
