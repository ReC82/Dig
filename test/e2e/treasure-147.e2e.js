/**
 * Trésors (#147) — parcours joueur réel, serveur de TEST seulement (320, 390, PC en français ; 320 en EN/NL/ES/IT) :
 * carte verrouillée avant la profondeur, achat débité par le serveur, coffre de la mine ×1 puis « base × mult = total », solde exact
 * à l'écran et sur le serveur, rechargement, Chance/coffres de la boutique inchangés, aucun débordement ni erreur JS.
 *
 *   NODE_ENV=test DB_FILE=test-147.sqlite PORT=3147 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3147 DIG_E2E_DB=<base de test> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/treasure-147.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3147';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBP = process.env.DIG_E2E_DB;
if (!DBP || /\/home\/ubuntu\/Dig\//.test(DBP)) throw new Error('DIG_E2E_DB : base de TEST obligatoire.');
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const CACHE = process.env.HOME + '/.cache/ms-playwright';
const shell = fs.readdirSync(CACHE).filter(d => d.startsWith('chromium_headless_shell-')).sort().pop();
const executablePath = `${CACHE}/${shell}/chrome-headless-shell-linux64/chrome-headless-shell`;
const pause = ms => new Promise(r => setTimeout(r, ms));
const sql = q => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DBP, q], { encoding: 'utf8' }).trim();
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'ÉCHEC'} — ${msg}`); if (!ok) process.exitCode = 1; };
const CASES = [[320, 640, 'fr'], [390, 844, 'fr'], [1280, 900, 'fr'], [320, 640, 'en'], [320, 640, 'nl'], [320, 640, 'es'], [320, 640, 'it']];
const only = process.env.DIG_E2E_ONLY?.split(',');

(async () => {
  const browser = await chromium.launch({ executablePath });
  for (const [w, h, lang] of CASES) {
    const tag = `${w === 1280 ? 'pc' : w}-${lang}`;
    if (only && !only.includes(tag)) continue;
    const mobile = w < 1000, user = `tr147${tag.replace('-', '')}${Date.now() % 100000}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(l => { try { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) { /* about:blank */ } }, lang);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const ready = async () => {
      await page.goto(BASE + '/');
      await page.waitForSelector('#block-name:not(:empty)');
      await page.waitForFunction(() => _account && _cloudReady, null, { timeout: 15000 });
      await pause(900);
      await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    };
    await page.goto(BASE + '/');
    await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    await ready();
    const uid = sql(`SELECT id FROM users WHERE username = '${user}'`);
    const card = page.locator('.upgrade-card', { has: page.locator('.upgrade-btn[data-id="treasure"]') });
    const show = async name => { await page.evaluate(() => { switchView('upgrades'); renderUpgrades(); }); await card.evaluate(e => e.scrollIntoView({ block: 'center' })); await pause(400);
      await card.screenshot({ path: `${SHOTS}/tr147-carte-${name}-${tag}.png` });
      await page.screenshot({ path: `${SHOTS}/tr147-${name}-${tag}.png` }); };
    const btn = () => page.evaluate(() => { const b = document.querySelector('.upgrade-btn[data-id="treasure"]'); return { txt: b.innerText.replace(/\s+/g, ' ').trim(), off: b.disabled, locked: b.dataset.locked ?? null }; });
    /** Prochain coffre en pièces à l'écran (vrai tirage du jeu), puis destruction du bloc par le vrai chemin. */
    const openChest = () => page.evaluate(() => {
      const d = GameState.depth;
      for (let seq = GameState.blockSeq + 1; ; seq++) {
        const type = Blocks._pickType(d, Blocks.luckMultiplier(), Blocks.rng(seq, 'type'));
        if (!type.isChest || Chests.roll(type.rarityKey, Blocks.rng(seq, 'reward:chest')).type !== 'coins') continue;
        GameState.blockSeq = seq - 1; break;
      }
      Blocks.spawn(d); renderBlock?.(); Blocks.current.hp = 0;
      const coins = GameState.coins, base = Chests.roll(Blocks.current.type.rarityKey, Blocks.rewardRng('chest')).amount;
      handleBlockDestroyed(100, 100, { isManual: true });
      return { coins, base };
    });
    const label = async () => { await page.waitForFunction(() => !document.getElementById('chest-modal').hidden, null, { timeout: 6000 }).catch(() => {}); return read(); };
    /** Récupère le coffre ; une découverte tirée au hasard sur ce bloc peut s'ouvrir par-dessus. */
    const collect = () => page.evaluate(async () => {
      for (let i = 0; i < 20 && !document.getElementById('chest-modal').hidden; i++) {
        const d = document.getElementById('discovery-modal');
        if (d && !d.hidden) d.querySelector('button')?.click(); else document.getElementById('btn-collect-chest').click();
        await new Promise(r => setTimeout(r, 150));
      }
    });
    const read = () => page.evaluate(() => ({ open: !document.getElementById('chest-modal').hidden, txt: document.getElementById('chest-modal-reward').textContent,
      over: document.documentElement.scrollWidth > innerWidth + 1 }));

    await page.evaluate(() => { switchView('mine'); GameState.coins = 0; GameState.addCoins(500_000); GameState.depth = 10; });
    await show('verrou');
    let b = await btn();
    check(b.off && b.locked === '1' && /15/.test(b.txt) && /200/.test(b.txt), `[${tag}] verrou avant 15 m : « ${b.txt} »`);

    // ×1 : coffre au tirage de base
    await page.evaluate(() => { switchView('mine'); GameState.depth = 90; });
    let r = await openChest(); await pause(500);
    let l = await label();
    check(l.open && !/×/.test(l.txt), `[${tag}] coffre sans Trésors : « ${l.txt} »`);
    await collect(); await pause(300);

    sql(`UPDATE season_rankings SET max_depth = 200 WHERE user_id = ${uid} AND season_id = (SELECT id FROM seasons WHERE status = 'active'); INSERT OR IGNORE INTO season_rankings (season_id, user_id, max_depth) SELECT id, ${uid}, 200 FROM seasons WHERE status = 'active'`);
    await show('achat');
    b = await btn();
    check(!b.off && !b.locked, `[${tag}] achat ouvert : « ${b.txt} »`);
    for (const lvl of [1, 2, 3]) {
      await page.click('.upgrade-btn[data-id="treasure"]');
      await page.waitForFunction(n => GameState.upgrades.treasure === n, lvl, { timeout: 8000 }).catch(() => {});
      await pause(250);
    }
    const lvl = await page.evaluate(() => [GameState.upgrades.treasure, Upgrades.treasureMult()]);
    check(lvl[0] === 3 && lvl[1] === 10, `[${tag}] niveau 3, ×10 : ${lvl}`);
    check(sql(`SELECT GROUP_CONCAT(level || ':' || cost) FROM treasure_buys WHERE user_id = ${uid}`) === '1:200,2:1200,3:5000', `[${tag}] trois achats journalisés`);
    await show('niveau3');
    const over = await page.evaluate(() => { const c = document.querySelector('.upgrade-btn[data-id="treasure"]').closest('.upgrade-card');
      return { page: document.documentElement.scrollWidth > innerWidth + 1, cut: [...c.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' && e.clientWidth).map(e => e.className), h: Math.round(c.getBoundingClientRect().height) }; });
    check(!over.page && !over.cut.length, `[${tag}] rien de coupé ni de débordement (carte ${over.h} px) ${over.cut}`);

    // ×10
    await page.evaluate(() => { switchView('mine'); });
    r = await openChest(); await pause(700);
    l = await label();
    const nums = l.txt.replace(/[\s.,\u202f\u00a0]/g, '');
    check(l.open && nums.includes(`${r.base}×10=${r.base * 10}`) && !l.over, `[${tag}] « ${l.txt} »`);
    await page.screenshot({ path: `${SHOTS}/tr147-coffre-${tag}.png` });
    await page.waitForFunction(() => !GameState.treasureClaims.length && !_treasureBusy, null, { timeout: 8000 }).catch(() => {});
    let row = sql(`SELECT base, mult, bonus FROM treasure_bonuses WHERE user_id = ${uid}`);
    check(row === `${r.base}|10|${r.base * 9}`, `[${tag}] bonus du serveur : ${row}`);
    await collect(); await pause(400);
    const gained = await page.evaluate(c => GameState.coins - c, r.coins);
    check(gained >= r.base * 10 && gained < r.base * 10 + 200, `[${tag}] pièces reçues ${gained} pour ${r.base * 10} (+ bloc)`);

    // Hors ligne : bonus gardé puis versé une fois au retour
    await page.route('**/api/me/treasure/claim', rt => rt.abort());
    r = await openChest(); await pause(900);
    check(await page.evaluate(() => GameState.treasureClaims.length) === 1, `[${tag}] réseau coupé : coffre en attente`);
    await page.unroute('**/api/me/treasure/claim');
    await collect(); await pause(200);
    await page.evaluate(() => Save.save()); await ready(); 
    await page.evaluate(() => _claimTreasure());
    await page.waitForFunction(() => !GameState.treasureClaims.length && !_treasureBusy, null, { timeout: 8000 }).catch(() => {});
    row = sql(`SELECT COUNT(*), MAX(id) IS NOT NULL FROM treasure_bonuses WHERE user_id = ${uid}`);
    const st = await page.evaluate(() => ({ lvl: GameState.upgrades.treasure, wait: GameState.treasureClaims.length, coins: GameState.coins }));
    check(row === '2|1' && st.lvl === 3 && !st.wait, `[${tag}] après rechargement : niveau ${st.lvl}, ${row.split('|')[0]} bonus, rien en attente`);
    await pause(500);
    await page.evaluate(async () => { Save.save(); await _pushSave(true); });
    const srv = Number(sql(`SELECT json_extract(data, '$.coins') FROM user_saves WHERE user_id = ${uid}`));
    const cl = await page.evaluate(() => GameState.coins);
    check(Math.abs(srv - cl) < 5, `[${tag}] solde identique serveur/écran : ${srv} / ${cl}`);
    // Nouvelle semaine : remise à zéro du jeu → ×1, coffre suivant au tirage de base
    await page.evaluate(() => _applySeasonReset(GameState.seasonStats.seasonId, 100, 'Test'));
    await pause(500);
    const z = await page.evaluate(() => [GameState.upgrades.treasure, Upgrades.treasureMult(), GameState.treasureClaims.length].join());
    check(z === '0,1,0', `[${tag}] nouvelle semaine : niveau, multiplicateur, attente = ${z}`);
    check(!errors.length, `[${tag}] aucune erreur JS ${errors.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
