/**
 * Habillage « Galerie des mineurs » (#282) : avant / après sur la page réellement servie. Serveur de TEST seulement.
 *   NODE_ENV=development DB_FILE=test-282.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 OUT=<dossier> NODE_PATH=<playwright-core> node test/e2e/gallery-look-282.e2e.js
 * « Avant » = même page, feuille gallery.css désactivée (ce que fait game_look = classique). Mesures : contraste des textes sur les pixels,
 * débordement, textes coupés, zones tactiles, fluidité pendant une rafale de coups (processeur ralenti 4 fois). Code 1 si un critère échoue.
 * Pictogrammes : lecture publique du jeu en ligne (ICONS_FROM), rien n'y est écrit.
 */
const { chromium } = require('playwright-core'), fs = require('fs'), sharp = require('sharp');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', OUT = process.env.OUT || '/tmp', LIVE = process.env.ICONS_FROM || 'http://127.0.0.1:3000';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Serveur de test obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const pause = ms => new Promise(r => setTimeout(r, ms));
const lum = c => { const f = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const TEXTS = ['.stat .label', '#stat-coins', '#stat-gems', '#stat-depth', '#stat-pickaxe', '#stat-damage', '#stat-relics', '#block-name', '.rarity-badge', '#hp-text', '.rage-label', '.rage-q', '#pick-charges-text', '.blk-k', '.blk-v', '#btn-minelog .mine-btn-l', '#btn-block-bonus .mine-btn-l', '.ch-entry-l', '.egg-goal-d', '.egg-goal-l', '#bonus-timer', '.nav-btn.active .nav-label', '.nav-btn:not(.active):not(.nav-btn-village) .nav-label', '.nav-btn-village .nav-label', '.beta-banner-label'];
const FORMATS = [[320, 640], [390, 844], [430, 932], [820, 1180], [1280, 900]];
const failures = [], report = {};
let fluidity = async () => {};
const check = (ok, msg) => { if (!ok) failures.push(msg); };

async function run(browser, [w, h]) {
  const mobile = w < 900, k = mobile ? 2 : 1, main = w === 390;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: k, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  for (const g of ['**/api/ui-icons', '**/media/icons/*']) await ctx.route(g, async r => { const x = await fetch(LIVE + new URL(r.request().url()).pathname); await r.fulfill({ status: x.status, contentType: x.headers.get('content-type'), body: Buffer.from(await x.arrayBuffer()) }); });
  let act = null, gauge = 248;
  await ctx.route('**/api/rage', async r => { const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, gauge, active: act ? { source: 'gauge', ranked: true, startedMs: Date.now() - 7000, endsMs: Date.now() + 23000 } : null, serverNow: Date.now() } }); });
  const u = `gl${w}${Date.now() % 1e6}`, reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } });
  if (!reg.ok()) throw new Error('inscription ' + reg.status());
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.setDefaultNavigationTimeout(25000); page.on('pageerror', e => failures.push(`${w} : erreur ${e.message}`));
  const HIDE = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-panel, #discovery-modal, #update-banner, #save-toast, .toast, .evt-toast, dialog { display: none !important; }';
  const open = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForSelector('#rage-bar:not([hidden])', { state: 'attached' }).catch(e => { page.screenshot({ path: `${OUT}/bloque-${w}.png` }); throw e; }); await pause(1500);
    // Fenêtres d'accueil : fermées par leur bouton (masquées seulement, elles bloqueraient les coups et les fiches)
    for (let i = 0; i < 5; i++) { let hit = false; for (const s of ['#pvp-intro .pvp-btn-outline', '#btn-wn-later', '#btn-discovery-close']) if (!hit && await page.locator(`${s}:visible`).count()) { await page.locator(s).click(); hit = true; } await pause(hit ? 700 : 250); }
    await page.addStyleTag({ content: HIDE }); await page.waitForSelector('.nav-btn-village:not([hidden])', { state: 'attached' }).catch(() => console.log(w, 'village non reçu (limite de requêtes ?)'));
    await calm(); };
  const calm = () => page.evaluate(() => document.querySelectorAll('[role="dialog"][id*="modal"]:not([hidden])').forEach(d => { d.hidden = true; }));
  const look = on => page.evaluate(on => { document.querySelector('link[href*="gallery.css"]').disabled = !on; }, on);
  const set = async st => { act = st.rage; gauge = st.rage ? 0 : 248; await page.evaluate(async st => {
    Object.assign(GameState, { depth: 214 }); GameState.coinsCents = 4862000; GameState.gems = 37; GameState.pickaxeLevel = 42; Relics.applyBonuses();
    if (GameState.pickaxe) Object.assign(GameState.pickaxe, { charges: st.charges, at: Date.now(), depleted: false });
    const type = Blocks.byId(st.type); Blocks.current = { ...Blocks.current, type, maxHp: 1660, hp: 1660 * st.pct, reward: 4990, festiveId: undefined, nature: undefined, runeId: undefined };
    await DigRage.load(); renderBlock(); renderStats(); renderCharges(); }, st); };
  const shot = n => page.screenshot({ path: `${OUT}/${n}.png` });
  const measure = async key => {
    const els = await page.evaluate(sel => sel.flatMap(s => [...document.querySelectorAll(s)].slice(0, 1).filter(e => e.getClientRects().length).map(e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number); return { s, c, x: b.x, y: b.y, w: b.width, h: b.height }; })), TEXTS);
    const nt = await page.addStyleTag({ content: '* { color: transparent !important; text-shadow: none !important; transition: none !important; }' }); await pause(200);
    const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await nt.evaluate(s => s.remove());
    const contrast = Object.fromEntries(els.map(e => { const r = []; for (let y = Math.max(0, e.y * k | 0); y < Math.min(info.height, (e.y + e.h) * k); y += 2) for (let x = Math.max(0, e.x * k | 0); x < Math.min(info.width, (e.x + e.w) * k); x += 2) { const i = (y * info.width + x) * 3; r.push(ratio(e.c, [data[i], data[i + 1], data[i + 2]])); } r.sort((a, b) => a - b); return [e.s, +(r[r.length * 0.1 | 0] || 0).toFixed(1)]; }));
    const geo = await page.evaluate(() => { const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', v = document.getElementById('view-dig'); return {
      overflowX: document.documentElement.scrollWidth - innerWidth, tooTall: v.scrollHeight - v.clientHeight,
      plate: (() => { const h = document.getElementById('block-header').getBoundingClientRect(), n = document.getElementById('block-name').getBoundingClientRect(), r = document.querySelector('.rarity-badge').getBoundingClientRect(); return n.top >= h.top && r.bottom <= h.bottom; })(),
      small: [...document.querySelectorAll('#view-dig button, #stats button, #bottom-nav button')].filter(vis).filter(b => b.offsetHeight < 44).map(b => b.id || b.className),
      cut: [...document.querySelectorAll('.stat-val, .blk-v, .mine-btn-l, .nav-label, #hp-text, .stat .label')].filter(vis).filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.textContent) }; });
    return (report[key] = { contrast, ...geo });
  };
  await open();
  const GOLD = { type: 'minerai_or', pct: 0.68, charges: 3900 };
  await set(GOLD);
  for (const on of [false, true]) {
    await look(on); await pause(250); const n = on ? 'apres' : 'avant'; await shot(`${n}-${w}-rare`);
    const m = await measure(`${n}-${w}`);
    if (on) {
      for (const [s, v] of Object.entries(m.contrast)) check(v >= 4.5, `${w} : contraste ${v} pour ${s}`);
      check(m.overflowX <= 0, `${w} : débordement horizontal ${m.overflowX}`);
      const b = report[`avant-${w}`];
      check(m.tooTall <= b.tooTall, `${w} : zone de jeu plus haute (${b.tooTall} → ${m.tooTall})`);
      check(m.small.length <= b.small.length, `${w} : boutons trop petits ${m.small}`); check(m.cut.length <= b.cut.length, `${w} : textes coupés ${m.cut}`);
    }
  }
  // Vrais coups au centre et au bord du bloc : le cadre et le décor ne retiennent aucun toucher
  await set({ ...GOLD, pct: 1 }); await look(true);
  const box = await page.locator('#block').boundingBox(), hp = () => page.evaluate(() => Blocks.current.hp);
  for (const [dx, dy] of [[0.5, 0.5], [0.06, 0.5], [0.5, 0.95]]) { const h0 = await hp(); await page.mouse.click(box.x + box.width * dx, box.y + box.height * dy); await pause(260); const h1 = await hp(); check(h1 < h0, `${w} : coup ignoré en ${dx},${dy} (${h0} → ${h1})`); }
  await set(GOLD);
  if (main) {
    for (const [n, st] of Object.entries({ commun: { type: 'pierre', pct: 1, charges: 5000 }, legendaire: { type: 'diamant', pct: 0.14, charges: 420, rage: true } }))
      for (const on of [false, true]) { await look(on); await set(st); await pause(250); await shot(`${on ? 'apres' : 'avant'}-390-${n}`); if (on) for (const [s, v] of Object.entries((await measure(`apres-390-${n}`)).contrast)) check(v >= 4.5, `${n} : contraste ${v} pour ${s}`); }
    await set(GOLD); await look(true);
    for (const [n, sel] of Object.entries({ rage: '.rage-gauge-btn', oeuf: '#egg-goal', bonus: '#btn-bonus-boost', journal: '#btn-minelog', fiche: '.stat-btn[data-hud="pickaxe"]', epreuves: '#btn-challenges' })) {
      if (!await page.locator(sel).isVisible()) { console.log('absent', sel); continue; }
      await page.click(sel); await pause(600); await shot(`fenetre-${n}`); await page.keyboard.press('Escape'); await pause(200); await calm(); await page.evaluate(() => switchView('dig'));
    }
    for (const v of ['upgrades', 'collection', 'daily', 'season', 'shop', 'profile', 'settings', 'village']) for (const on of [false, true]) {
      if (on === false && !['shop', 'collection'].includes(v)) continue;
      await look(on); await page.evaluate(x => switchView(x), v); await pause(700); await shot(`${on ? 'apres' : 'avant'}-390-vue-${v}`);
    }
    await page.evaluate(() => switchView('dig')); await look(true);
    fluidity = async () => {
    const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await look(true); await pause(900);
    for (const on of [false, true, true, false]) { await look(on); await pause(900); const r = await page.evaluate(() => new Promise(done => { const b = document.getElementById('block'), d = []; let last = performance.now(), n = 0; const t0 = last, f = now => { d.push(now - last); last = now; if (++n % 8 === 0) { b.classList.remove('anim-hit'); void b.offsetWidth; b.classList.add('anim-hit'); } now - t0 < 2500 ? requestAnimationFrame(f) : done({ ips: Math.round(d.length / 2.5), p95: Math.round(d.sort((x, y) => x - y)[d.length * 0.95 | 0]) }); }; requestAnimationFrame(f); })); (report[on ? 'fluidite-apres' : 'fluidite-avant'] ??= []).push(r); }
    const best = k => Math.max(...report[k].map(r => r.ips)); check(best('fluidite-apres') >= best('fluidite-avant') - 5, `fluidité : ${best('fluidite-avant')} → ${best('fluidite-apres')} images/s`);
      await ctx.close(); };
    return;
  }
  if (w === 320) for (const lang of ['en', 'nl', 'es', 'it']) {
    await page.evaluate(l => localStorage.setItem('dig_lang', l), lang); await open(); await set(GOLD); await look(false); await pause(250); const b = await measure(`avant-320-${lang}`); await look(true); await pause(200); await shot(`apres-320-${lang}`); const m = await measure(`apres-320-${lang}`); check(m.plate, `320 ${lang} : nom du bloc hors de sa plaquette`); check(m.tooTall <= b.tooTall, `320 ${lang} : zone plus haute ${b.tooTall} → ${m.tooTall}`);
    check(m.overflowX <= 0 && m.cut.length <= b.cut.length, `320 ${lang} : ${m.overflowX} ${m.cut}`); for (const [s, v] of Object.entries(m.contrast)) check(v >= 4.5, `320 ${lang} : contraste ${v} pour ${s}`);
  }
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  await Promise.all(FORMATS.map((f, i) => pause(i * 1500).then(() => run(browser, f))));
  await fluidity();   // seule, une fois les autres formats finis
  await browser.close(); fs.writeFileSync(`${OUT}/mesures-282.json`, JSON.stringify(report, null, 1));
  for (const [k, v] of Object.entries(report)) console.log(k, v.contrast ? `min ${Math.min(...Object.values(v.contrast))} · débord ${v.overflowX}/${v.tooTall} · petits ${v.small} · coupés ${v.cut}` : JSON.stringify(v));
  console.log(failures.length ? 'ÉCHECS\n' + failures.join('\n') : 'OK'); process.exit(failures.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
