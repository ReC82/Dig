/**
 * Décor assombri et lanternes (#285) : avant / après et contrôles sur la page réellement servie. Serveur de TEST seulement (~1 min).
 *   NODE_ENV=development DB_FILE=test-285.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 OUT=<dossier> OLD_CSS=<ancienne gallery.css> NODE_PATH=<playwright-core> node test/e2e/decor-lanterns-285.e2e.js
 * Contrôles : halo centré sur la flamme peinte à chaque largeur et après redimensionnement, aucun clic intercepté, contraste des textes (pixels),
 * mouvement réduit = aucune animation, écran quitté = lanternes retirées, fluidité pendant les coups (processeur ralenti 4 fois). Code 1 si échec.
 */
const { chromium } = require('playwright-core'), fs = require('fs'), sharp = require('sharp');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', OUT = process.env.OUT || '/tmp', LIVE = process.env.ICONS_FROM || 'http://127.0.0.1:3000';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Serveur de test obligatoire');
const OLD = process.env.OLD_CSS ? fs.readFileSync(process.env.OLD_CSS, 'utf8') : null;
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const pause = ms => new Promise(r => setTimeout(r, ms));
const lum = c => { const f = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const TEXTS = ['.stat .label', '#stat-coins', '#stat-damage', '#block-name', '.rarity-badge', '#hp-text', '.rage-label', '#pick-charges-text', '.blk-k', '.blk-v', '#btn-pvp .mine-btn-l', '#btn-minelog .mine-btn-l', '#btn-block-bonus .mine-btn-l', '.ch-entry-l', '.egg-goal-l', '#bonus-timer', '.nav-btn:not(.active):not(.nav-btn-village) .nav-label'];
const FORMATS = [[320, 640], [390, 844], [430, 932], [820, 1180], [1280, 900]];
const failures = [], check = (ok, msg) => { if (!ok) failures.push(msg); };
const GOLD = { type: 'minerai_or', pct: 0.68, charges: 3900 };

async function open(browser, [w, h], reduced) {
  const mobile = w < 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  for (const g of ['**/api/ui-icons', '**/media/icons/*']) await ctx.route(g, async r => { const x = await fetch(LIVE + new URL(r.request().url()).pathname); await r.fulfill({ status: x.status, contentType: x.headers.get('content-type'), body: Buffer.from(await x.arrayBuffer()) }); });
  const st = { rage: false };
  await ctx.route('**/api/rage', async r => { const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, gauge: st.rage ? 0 : 248, active: st.rage ? { source: 'gauge', ranked: true, startedMs: Date.now() - 7000, endsMs: Date.now() + 23000 } : null, serverNow: Date.now() } }); });
  const u = `dl${w}${Date.now() % 1e6}`, reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } });
  if (!reg.ok()) throw new Error('inscription ' + reg.status());
  const page = await ctx.newPage(); page.setDefaultTimeout(9000); page.on('pageerror', e => failures.push(`${w} : erreur ${e.message}`));
  await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForSelector('#rage-bar:not([hidden])', { state: 'attached' }); await pause(1200);
  for (let i = 0; i < 6; i++) { let hit = false; for (const s of ['#pvp-intro .pvp-btn-outline', '#btn-wn-later', '#btn-discovery-close']) if (!hit && await page.locator(`${s}:visible`).count()) { await page.locator(s).click(); hit = true; } await pause(hit ? 600 : 250); }
  await page.addStyleTag({ content: '#news-modal, #soon-modal, #whatsnew-modal, #whatsnew-panel, #update-banner, #save-toast, .toast, .evt-toast { display: none !important; }' });
  if (OLD) await page.evaluate(css => { const s = document.createElement('style'); s.id = 'old'; s.textContent = css; document.body.append(s); s.sheet.disabled = true; }, OLD);
  const look = on => page.evaluate(on => { document.querySelector('link[href*="gallery.css"]').disabled = !on; document.getElementById('old').sheet.disabled = on; }, on);
  const set = async s => { st.rage = !!s.rage; await page.evaluate(async st => {
    Object.assign(GameState, { depth: 214, coinsCents: 4862000, gems: 37, pickaxeLevel: 42 }); Relics.applyBonuses();
    if (GameState.pickaxe) Object.assign(GameState.pickaxe, { charges: st.charges, at: Date.now(), depleted: false });
    Blocks.current = { ...Blocks.current, type: Blocks.byId(st.type), maxHp: 1660, hp: 1660 * st.pct, reward: 4990, festiveId: undefined, nature: undefined, runeId: undefined };
    await DigRage.load(); renderBlock(); renderStats(); renderCharges(); }, s); await pause(250); };
  return { ctx, page, look, set, k: mobile ? 2 : 1, shot: n => page.screenshot({ path: `${OUT}/${n}.png` }) };
}
/** Écart entre le centre du halo et celui de la flamme peinte (coordonnées de l'image), en px. */
const anchor = page => page.evaluate(() => { const a = document.querySelector('#app'), b = a.getBoundingClientRect(), H = a.clientHeight, x0 = b.left + a.clientLeft, y0 = b.top + a.clientTop;
  return [['ln-l', x0 + 160 / 1350 * H, 185], ['ln-r', x0 + a.clientWidth - 57 / 1350 * H, 465]].map(([c, x, y]) => { const r = document.querySelector('.' + c).getBoundingClientRect(); return +Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y0 - y / 1350 * H).toFixed(1); }); });
async function contrast(p, key) {
  const { page, k } = p, els = await page.evaluate(sel => sel.flatMap(s => [...document.querySelectorAll(s)].slice(0, 1).filter(e => e.getClientRects().length).map(e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return { s, c: getComputedStyle(e).color.match(/[\d.]+/g).map(Number), x: b.x, y: b.y, w: b.width, h: b.height }; })), TEXTS);
  const nt = await page.addStyleTag({ content: '* { color: transparent !important; text-shadow: none !important; transition: none !important; }' }); await pause(150);
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); await nt.evaluate(s => s.remove());
  let min = 99; for (const e of els) { const r = []; for (let y = Math.max(0, e.y * k | 0); y < Math.min(info.height, (e.y + e.h) * k); y += 2) for (let x = Math.max(0, e.x * k | 0); x < Math.min(info.width, (e.x + e.w) * k); x += 2) { const i = (y * info.width + x) * 3; r.push(ratio(e.c, [data[i], data[i + 1], data[i + 2]])); } r.sort((a, b) => a - b); const v = r[r.length * 0.1 | 0] || 0; min = Math.min(min, v); check(v >= 4.5, `${key} : contraste ${v.toFixed(1)} pour ${e.s}`); }
  console.log(key, 'contraste min', min.toFixed(1));
}
async function run(browser, f) {
  const [w, h] = f, p = await open(browser, f, false), { page, look, set, shot } = p;
  await set(GOLD);
  if (OLD) { await look(false); await pause(200); await shot(`avant-${w}`); await look(true); await pause(200); }
  await shot(`apres-${w}`);
  const glow = at => page.evaluate(at => document.getAnimations().filter(a => /^lantern-/.test(a.animationName)).forEach(a => { if (at == null) return a.play(); a.pause(); a.currentTime = (a.effect.getComputedTiming().delay || 0) + at[a.animationName] * a.effect.getComputedTiming().duration; }), at);
  await glow({ 'lantern-glow': 0.371, 'lantern-flame': 0.501 }); await contrast(p, `${w} lueur au maximum`); await glow(null);
  const off = await anchor(page); check(Math.max(...off) <= 2, `${w} : halo décalé ${off}`);
  await page.setViewportSize({ width: w, height: h - 140 }); await pause(200); const off2 = await anchor(page); check(Math.max(...off2) <= 2, `${w} redimensionné : halo décalé ${off2}`); await page.setViewportSize({ width: w, height: h });
  const n = await page.evaluate(() => { const r = [...document.querySelectorAll('#lanterns i')].map(e => e.getBoundingClientRect()); return { anims: document.getAnimations().filter(a => /^lantern-/.test(a.animationName)).length, catches: r.some(b => document.elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2).some(e => e.closest('#lanterns'))), overflow: document.documentElement.scrollWidth - innerWidth }; });
  check(n.anims === 4 && !n.catches && n.overflow <= 0, `${w} : ${JSON.stringify(n)}`); console.log(w, 'halo', off, off2, JSON.stringify(n));
  if (w === 320 || w === 390) {
    await set({ type: 'diamant', pct: 0.14, charges: 420, rage: true });
    if (OLD) { await look(false); await pause(150); await shot(`avant-${w}-legendaire`); await look(true); await pause(150); }
    await shot(`apres-${w}-legendaire`); await contrast(p, `${w} légendaire`);
    // Boutons disponibles (bombe, rune, mana) : états visuels seulement
    await set({ type: 'pierre', pct: 1, charges: 5000 });
    await page.evaluate(() => { for (const s of ['#bomb-quick', '#rune-quick']) document.querySelector(s)?.classList.remove('is-off'); const m = document.getElementById('magic-quick'), b = document.getElementById('rune-quick'); m.hidden = false; m.innerHTML = '<img src="/assets/village/v1/mana-256.webp" alt=""><span class="rune-quick-n">40/40</span>'; if (!m.style.top) { m.style.left = b.style.left; m.style.right = b.style.right; m.style.top = `${b.offsetTop + 62}px`; } });
    if (OLD) { await look(false); await pause(150); await shot(`avant-${w}-boutons`); await look(true); await pause(150); }
    await shot(`apres-${w}-boutons`);
  }
  if (w === 390) {
    await set({ ...GOLD, pct: 1 }); const b = await page.locator('#block').boundingBox(), hp = () => page.evaluate(() => Blocks.current.hp), h0 = await hp(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await pause(250); check(await hp() < h0, 'coup ignoré');
    await page.click('#btn-minelog'); await pause(500); await shot('fenetre-journal'); await page.keyboard.press('Escape'); await pause(300);
    await page.evaluate(() => switchView('shop')); await pause(400); await shot('vue-boutique'); check(await page.evaluate(() => getComputedStyle(document.getElementById('lanterns')).display === 'none'), 'lanternes encore là en Boutique');
    await page.evaluate(() => switchView('dig')); await pause(300); check(await page.evaluate(() => getComputedStyle(document.getElementById('lanterns')).display === 'block'), 'lanternes absentes au retour');
  }
  return p;
}
async function fluidity(p) {
  const { ctx, page } = p, c = await ctx.newCDPSession(page), res = { fixe: [], anime: [] }; await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (const on of [false, true, true, false, false, true, true, false, false, true]) {
    await page.evaluate(on => document.documentElement.classList.toggle('lanterns-still', !on), on); await pause(700);
    res[on ? 'anime' : 'fixe'].push(await page.evaluate(() => new Promise(done => { const b = document.getElementById('block'), t0 = performance.now(); let n = 0; const f = now => { if (++n % 8 === 0) { b.classList.remove('anim-hit'); void b.offsetWidth; b.classList.add('anim-hit'); } now - t0 < 2500 ? requestAnimationFrame(f) : done(Math.round(n / 2.5)); }; requestAnimationFrame(f); })));
  }
  console.log('images/s pendant les coups', JSON.stringify(res)); const m = a => a.reduce((x, y) => x + y) / a.length; check(m(res.anime) >= m(res.fixe) - 4, `fluidité ${JSON.stringify(res)}`);
}
(async () => {
  const browser = await chromium.launch({ executablePath: EXE }), pages = {};
  for (const lot of [FORMATS.slice(0, 3), FORMATS.slice(3)]) await Promise.all(lot.map(async f => { const p = await run(browser, f); if (f[0] === 390) pages.main = p; else await p.ctx.close(); }));
  const r = await open(browser, [390, 844], true); await r.set(GOLD);
  check(await r.page.evaluate(() => !document.getAnimations().some(a => /^lantern-/.test(a.animationName)) && +getComputedStyle(document.querySelector('.ln-l')).opacity > 0.5), 'mouvement réduit : lueur animée ou absente'); await r.ctx.close();
  // Boucle : une image toutes les 0,6 s, lanterne de gauche
  for (let i = 0; i < 6; i++) { await pages.main.page.screenshot({ path: `${OUT}/boucle-${i}.png`, clip: { x: 0, y: 60, width: 390, height: 320 } }); await pause(600); }
  await fluidity(pages.main); await browser.close();
  console.log(failures.length ? 'ÉCHECS\n' + failures.join('\n') : 'OK'); process.exit(failures.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
