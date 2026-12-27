/**
 * Parcours Chromium du ticket #189 (PC 1280×900, 390×844, 320×640), serveur de TEST seulement : journal déjà saturé par
 * d'anciennes bombes, vraies fonctions du jeu (bombe, coffre, gemme), lecture du 📜 Journal dans les 4 langues.
 *   DB_FILE=test-189.sqlite PORT=3101 RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/journal-189.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const SHOTS = process.env.SHOTS || '/tmp';
const cache = process.env.HOME + '/.cache/ms-playwright/';
const executablePath = fs.readdirSync(cache).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-linux/headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(p => `${cache}${d}/${p}`)).find(p => fs.existsSync(p));
let failed = 0;
const check = (tag, name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };

(async () => {
  const browser = await chromium.launch({ executablePath });
  await Promise.all([[1280, 900, 'pc'], [390, 844, 'mob'], [320, 640, 'm320']].map(async ([width, height, tag]) => {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: tag !== 'pc', isMobile: tag !== 'pc' });
    await ctx.addInitScript(() => {
      if (localStorage.getItem('dig_lang')) return;
      localStorage.setItem('dig_lang', 'fr');
      localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      const at = Date.now() - 86400000;
      const old = Array.from({ length: 197 }, (_, i) => ({ at: at - i, type: 'success', icon: '💣', text: `BOUM ! Or détruit par Charge à minerai. ${i}`, count: 3, cat: 'mine' }));
      old.push({ at: at - 300, type: 'success', icon: '📦', text: 'Coffre en bois : 💰 420 pièces', count: 1, cat: 'mine' },
        { at: at - 301, type: 'success', icon: '📦', text: 'Coffre en bois : 🔮 2 fragments de relique', count: 1, cat: 'mine' },
        { at: at - 302, type: 'success', icon: '🥚', text: 'Œuf fossilisé trouvé', count: 1, cat: 'mine', key: 'creature-find:x' });
      localStorage.setItem('dig_notif_log', JSON.stringify(old));
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    const texts = () => page.evaluate(() => NotifLog.list().map(e => e.text));
    let l = await texts();
    check(tag, 'anciennes bombes et coffre à pièces écartés, œuf et fragments conservés', l.length === 2 && /fragments/.test(l[0]) && /Œuf/.test(l[1]), JSON.stringify(l.slice(0, 4)));
    const depth0 = await page.evaluate(() => GameState.depth);
    const bombs = await page.evaluate(async () => {
      let seen = 0;
      for (let i = 0; i < 40; i++) { blockAnimating = false; _bombDestroy(`BOUM ! ${i}`); await new Promise(r => setTimeout(r, 20)); if (/BOUM/.test(document.getElementById('event-toasts')?.textContent || '')) seen++; }
      return seen;
    });
    check(tag, '40 bombes : message immédiat visible, +40 m, rien au journal', bombs > 0 && (await page.evaluate(() => GameState.depth)) === depth0 + 40 && (await texts()).length === 2);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const c = Blocks.TYPES.find(x => x.isChest);
      showChestPopup(c, { type: 'coins', amount: 99 }); document.getElementById('chest-modal').hidden = true;
      showChestPopup(c, { type: 'relics', amount: 1 }); document.getElementById('btn-collect-chest').click();
    });
    await page.waitForTimeout(300);
    const gems = await page.evaluate(() => {
      const before = GameState.stats.gemsFound; Collection.tryDrop = () => null;   // trouvaille aléatoire écartée
      Blocks.spawn(GameState.depth, { forceType: Blocks.TYPES.find(x => x.isGem) }); Blocks.current.hp = 0; blockAnimating = false;
      handleBlockDestroyed(100, 100, {});
      return GameState.stats.gemsFound - before;
    });
    l = (await page.evaluate(() => NotifLog.list({ cat: 'mine' }).map(e => e.text))).filter(x => !/terminé/.test(x));   // objectifs du premier jour (« Gemme ! terminé ») à part
    check(tag, 'gemme créditée et coffre à fragment notés une fois, coffre à pièces absent', gems === 1 && l.length === 4 && /Gemme trouvée/.test(l[0]) && /1 fragment/.test(l[1]), JSON.stringify(l));
    await page.waitForTimeout(1200);
    await page.evaluate(() => { for (const id of ['chest-modal', 'guest-modal']) { const m = document.getElementById(id); if (m) m.hidden = true; } });
    await page.click('#btn-minelog');
    await page.waitForSelector('#minelog-panel:not([hidden])');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/j189-${tag}.png` });
    const fits = await page.evaluate(() => { const r = document.getElementById('minelog-panel-inner').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && document.documentElement.scrollWidth <= innerWidth; });
    check(tag, 'Journal tient dans l\'écran', fits);
    await page.keyboard.press('Escape');
    for (const [lang, re] of [['en', /remarkable/], ['nl', /bijzondere/], ['es', /destacados/], ['fr', /remarquables/]]) {
      await page.evaluate(x => { I18n.setLang(x); openMinelog(); }, lang);
      check(tag, `description ${lang}`, re.test(await page.textContent('#minelog-body')));
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(600);   // retour d'historique du volet fermé (#196)
    const n = (await texts()).length;
    await page.reload();
    await page.waitForSelector('#block-name:not(:empty)');
    check(tag, 'F5 : journal conservé', (await texts()).length === n);
    check(tag, '0 erreur console', !errors.length, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
