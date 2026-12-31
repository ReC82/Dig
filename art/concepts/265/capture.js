/** Étude #265 : même vrai écran de minage, même état, quatre habillages (actuel, A, B, C). Serveur de TEST seulement.
 *  DIG_E2E_BASE=http://127.0.0.1:3101 OUT=<dossier> NODE_PATH=<playwright-core> node art/concepts/265/capture.js
 *  Pictogrammes d'interface : lus sur l'API publique de lecture du jeu en ligne (ICONS_FROM), rien n'y est écrit. */
const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path');
const sharp = require('../../../node_modules/sharp');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', OUT = process.env.OUT, LIVE = process.env.ICONS_FROM || 'http://127.0.0.1:3000';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Serveur de test obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const css = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const THEMES = { actuel: '', a: css('theme-a-lanterne.css'), b: css('_decor.css') + css('theme-b-galerie.css'), c: css('_decor.css') + css('theme-c-grotte.css') };
const pause = ms => new Promise(r => setTimeout(r, ms));
const lum = c => { const f = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const TEXTS = ['.stat .label', '#stat-coins', '#stat-gems', '#stat-depth', '#stat-pickaxe', '#stat-damage', '#stat-relics', '#block-name', '.rarity-badge', '#hp-text', '.rage-label', '.rage-q', '#pick-charges-text', '.blk-k', '.blk-v', '.mine-btn-l', '.ch-entry-l', '.egg-goal-d', '.egg-goal-l', '#bonus-timer', '.nav-btn.active .nav-label', '.nav-btn:not(.active) .nav-label'];
(async () => {
  const browser = await chromium.launch({ executablePath: EXE }), report = {};
  await Promise.all([[390, 844], [320, 640], [1280, 900]].map(async ([w, h]) => {
    const mobile = w < 500, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await ctx.route('**/concept-265/*', r => r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(path.join(__dirname, path.basename(new URL(r.request().url()).pathname))) }));
    for (const g of ['**/api/ui-icons', '**/media/icons/*']) await ctx.route(g, async r => { const x = await fetch(LIVE + new URL(r.request().url()).pathname); await r.fulfill({ status: x.status, contentType: x.headers.get('content-type'), body: Buffer.from(await x.arrayBuffer()) }); });
    let act = null, gauge = 248;
    await ctx.route('**/api/rage', async r => { const x = await r.fetch(); const j = await x.json(); await r.fulfill({ json: { ...j, gauge, active: act ? { source: 'gauge', ranked: true, startedMs: Date.now() - 7000, endsMs: Date.now() + 23000 } : null, serverNow: Date.now() } }); });
    const u = `da${w}${Date.now() % 1e6}`; const reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: u, email: `${u}@example.invalid`, password: 'secret123' } }); if (!reg.ok()) throw new Error('inscription ' + reg.status());
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => console.log('ERR', w, e.message));
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForSelector('#rage-bar:not([hidden])'); await pause(1200);
    await page.addStyleTag({ content: '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-panel, #discovery-modal, #update-banner, #save-toast, .toast, [class*="toast"], dialog { display: none !important; }' });
    const set = st => page.evaluate(async st => {
      Object.assign(GameState, { depth: 214 }); GameState.coinsCents = 4862000; GameState.gems = 37; GameState.pickaxeLevel = 42; Relics.applyBonuses();
      if (GameState.pickaxe) Object.assign(GameState.pickaxe, { charges: st.charges, at: Date.now(), depleted: false });
      const type = Blocks.byId(st.type); Blocks.current = { ...Blocks.current, type, maxHp: 1660, hp: 1660 * st.pct, reward: 4990, festiveId: undefined, nature: undefined, runeId: undefined };
      await DigRage.load(); renderBlock(); renderStats(); renderCharges();
    }, st);
    const theme = t => page.evaluate(c => { let s = document.getElementById('da265'); if (!s) { s = document.createElement('style'); s.id = 'da265'; } s.textContent = c; document.body.appendChild(s); }, THEMES[t]);
    const states = { or: { type: 'minerai_or', pct: 0.68, charges: 3900 }, ...(w === 390 ? { pierre: { type: 'pierre', pct: 1, charges: 5000 }, critique: { type: 'diamant', pct: 0.14, charges: 420, rage: true } } : {}) };
    for (const [n, st] of Object.entries(states)) {
      act = st.rage; gauge = st.rage ? 0 : 248; await set(st);
      for (const t of Object.keys(THEMES)) {
        await set(st); await theme(t); await pause(350);
        await page.screenshot({ path: `${OUT}/${t}-${w}-${n}.png` });
        if (n !== 'or') continue;
        const els = await page.evaluate(sel => sel.flatMap(s => [...document.querySelectorAll(s)].slice(0, 1).filter(e => e.getClientRects().length).map(e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number); return { s, c, x: b.x, y: b.y, w: b.width, h: b.height }; })), TEXTS);
        await page.evaluate(() => { const s = document.createElement('style'); s.id = 'nt'; s.textContent = '* { color: transparent !important; text-shadow: none !important; }'; document.body.appendChild(s); }); await pause(320);
        const k = mobile ? 2 : 1, { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        await page.evaluate(() => document.getElementById('nt').remove());
        const rows = els.map(e => { const r = []; for (let y = Math.max(0, e.y * k | 0); y < Math.min(info.height, (e.y + e.h) * k); y += 2) for (let x = Math.max(0, e.x * k | 0); x < Math.min(info.width, (e.x + e.w) * k); x += 2) { const i = (y * info.width + x) * 3; r.push(ratio(e.c, [data[i], data[i + 1], data[i + 2]])); } r.sort((a, b) => a - b); return [e.s, +(r[r.length * 0.1 | 0] || 0).toFixed(1)]; });
        const geo = await page.evaluate(() => { const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; return { sx: document.documentElement.scrollWidth - innerWidth, vueDeborde: document.getElementById('view-dig').scrollHeight - document.getElementById('view-dig').clientHeight, petits: [...document.querySelectorAll('#view-dig button, #stats button, #bottom-nav button')].filter(vis).filter(b => b.offsetWidth < 44 && b.offsetHeight < 44 || b.offsetHeight < 44).map(b => b.id || b.className), coupes: [...document.querySelectorAll('.stat-val, .blk-v, .mine-btn-l, .nav-label, #hp-text')].filter(vis).filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.className) }; });
        report[`${t}-${w}`] = { contraste: Object.fromEntries(rows), ...geo };
      }
    }
    if (w === 390) { const c = await ctx.newCDPSession(page); act = null; gauge = 248; await set(states.or); await c.send('Emulation.setEmulatedVisionDeficiency', { type: 'deuteranopia' }); for (const t of Object.keys(THEMES)) { await theme(t); await pause(350); await page.screenshot({ path: `${OUT}/${t}-390-daltonien.png` }); } await c.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' }); }
    if (w === 390) {   // écrans voisins : effets de bord de chaque habillage
      for (const v of ['shop', 'village']) { await page.evaluate(x => switchView(x), v); await pause(900); for (const t of Object.keys(THEMES)) { await theme(t); await pause(300); await page.screenshot({ path: `${OUT}/${t}-390-${v}.png` }); } }
      await page.evaluate(() => switchView('dig')); const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      for (const t of Object.keys(THEMES)) { await theme(t); await pause(400); report[`fluidite-${t}`] = await page.evaluate(() => new Promise(done => { const b = document.getElementById('block'), d = []; let last = performance.now(), t0 = last, n = 0; const f = now => { d.push(now - last); last = now; if (++n % 8 === 0) { b.classList.remove('anim-hit'); void b.offsetWidth; b.classList.add('anim-hit'); } now - t0 < 2500 ? requestAnimationFrame(f) : done({ ips: Math.round(d.length / 2.5), p95ms: Math.round(d.sort((x, y) => x - y)[d.length * 0.95 | 0]) }); }; requestAnimationFrame(f); })); }
    }
    await ctx.close();
  }));
  await browser.close(); fs.writeFileSync(`${OUT}/mesures.json`, JSON.stringify(report, null, 1));
  const keys = Object.keys(report).filter(k => report[k].contraste).sort(); console.log(Object.entries(report).filter(([k]) => /^fluidite/.test(k)).map(([k, v]) => k + ' ' + JSON.stringify(v)).join(' | ')); console.log('texte'.padEnd(32), keys.join('  ')); for (const s of TEXTS) console.log(s.padEnd(32), keys.map(k => String(report[k].contraste[s] ?? '-').padStart(k.length)).join('  '));
  for (const k of keys) { const { contraste, ...g } = report[k]; console.log(k, JSON.stringify(g)); }
})().catch(e => { console.error(e); process.exit(1); });
