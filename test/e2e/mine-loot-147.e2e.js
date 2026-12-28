/**
 * Bombes et runes des coffres de la mine (#147 phase 2) — parcours joueur réel, serveur de TEST seulement (320, 390, PC en français ;
 * 320 en EN/NL/ES/IT) : chances consultables, bombe versée, attente hors ligne, Auto-Dig, Rage, plafond, solde exact, aucun débordement.
 *
 *   La base de test doit porter les tables V4_MINED et les drapeaux `bombs` / `runes` en public.
 *   DIG_E2E_BASE=http://127.0.0.1:3147 DIG_E2E_DB=<base de test> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/mine-loot-147.e2e.js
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
    const mobile = w < 1000, user = `ml147${tag.replace('-', '')}${Date.now() % 100000}`;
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
    const label = () => page.evaluate(() => ({ open: !document.getElementById('chest-modal').hidden, txt: document.getElementById('chest-modal-reward').textContent, over: document.documentElement.scrollWidth > innerWidth + 1 }));
    const collect = () => page.evaluate(async () => {
      for (let i = 0; i < 20 && !document.getElementById('chest-modal').hidden; i++) {
        const d = document.getElementById('discovery-modal');
        if (d && !d.hidden) d.querySelector('button')?.click(); else document.getElementById('btn-collect-chest').click();
        await new Promise(r => setTimeout(r, 150));
      }
    });
    /** Prochain coffre à bombe (vrai tirage du jeu), cassé par le vrai chemin (`how` : options de handleBlockDestroyed). */
    const openChest = (how = { isManual: true }) => page.evaluate(how => {
      const d = GameState.depth;
      for (let seq = GameState.blockSeq + 1; ; seq++) {
        const type = Blocks._pickType(d, Blocks.luckMultiplier(), Blocks.rng(seq, 'type'));
        if (!type.isChest || Chests.roll(type.rarityKey, Blocks.rng(seq, 'reward:chest')).type !== 'bomb') continue;
        GameState.blockSeq = seq - 1; break;
      }
      Blocks.spawn(d); renderBlock?.(); Blocks.current.hp = 0;
      const coins = GameState.coins, amount = Chests.roll(Blocks.current.type.rarityKey, Blocks.rewardRng('chest')).amount;
      handleBlockDestroyed(100, 100, how);
      return { coins, amount };
    }, how);
    const settled = () => page.waitForFunction(() => !GameState.lootClaims.length && !_lootBusy, null, { timeout: 8000 }).catch(() => {});
    const stock = () => Number(sql(`SELECT COALESCE(SUM(qty), 0) FROM bomb_stock WHERE scope = 'real' AND user_id = ${uid}`));

    // Chances des coffres de la mine
    await page.evaluate(() => switchView('shop')); await pause(500);
    await page.evaluate(() => { document.querySelector('[data-shop-tab="chests"], [data-tab="chests"]')?.click(); renderShopChests(); }); await pause(400);
    const row = page.locator('.mined-chests');
    await row.scrollIntoViewIfNeeded(); await pause(300);
    await page.screenshot({ path: `${SHOTS}/ml147-rayon-${tag}.png` });
    check(await page.evaluate(() => [...document.querySelectorAll('.mined-chests-row button')].filter(b => b.offsetWidth >= 44 && b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1).length) === 3, `[${tag}] trois coffres de la mine, touchables et entiers`);
    await page.click('.mined-chests-row [data-mined="epique"]');
    await page.waitForSelector('#odds-modal .odds-table');
    const odds = await page.evaluate(() => ({ rows: document.querySelectorAll('#odds-modal .odds-table tbody tr').length, txt: document.getElementById('odds-modal-body').innerText, over: document.documentElement.scrollWidth > innerWidth + 1, raw: /chest_odds\.|\{\w+\}|undefined/.test(document.getElementById('odds-modal').innerText) }));
    check(odds.rows === 7 && /💣|💥|🎇/.test(odds.txt) && /🔮/.test(odds.txt) && !odds.over && !odds.raw, `[${tag}] chances du coffre en fer : ${odds.rows} lignes`);
    await page.screenshot({ path: `${SHOTS}/ml147-chances-${tag}.png` });
    await page.click('#btn-odds-modal-close');

    // Bombe versée par le serveur
    await page.evaluate(() => { switchView('mine'); GameState.depth = 90;
      GameState.stats.chestsFound = 1; handleQuestsCompleted(Quests.checkAll()); });   // quête « premier coffre » payée avant la mesure
    sql(`INSERT OR IGNORE INTO season_rankings (season_id, user_id) SELECT id, ${uid} FROM seasons WHERE status = 'active'; UPDATE season_rankings SET max_depth = 200 WHERE user_id = ${uid}`);
    let r = await openChest();
    await page.waitForFunction(() => !document.getElementById('chest-modal').hidden, null, { timeout: 6000 });
    await settled(); await pause(300);
    let l = await label();
    check(l.open && /× 1/.test(l.txt) && !/🎁/.test(l.txt) && !l.over, `[${tag}] fenêtre : « ${l.txt} »`);
    await page.screenshot({ path: `${SHOTS}/ml147-bombe-${tag}.png` });
    check(stock() === 1 && await page.evaluate(() => GameState.coins) === r.coins, `[${tag}] 1 bombe en stock, aucune pièce`);
    await collect(); await pause(300);
    const log = await page.evaluate(() => NotifLog.list ? NotifLog.list().filter(x => x.ev === 'chest_rare').length : JSON.stringify(localStorage).split('chest_rare').length - 1);
    check(log === 1, `[${tag}] une seule ligne au Journal (${log})`);

    // Réseau coupé : attente affichée, versée une fois au retour
    await page.route('**/api/me/chest/claim', rt => rt.abort());
    await openChest(); await page.waitForFunction(() => !document.getElementById('chest-modal').hidden, null, { timeout: 6000 }); await pause(500);
    l = await label();
    check(/🎁/.test(l.txt) && !l.over, `[${tag}] en attente : « ${l.txt} »`);
    await page.screenshot({ path: `${SHOTS}/ml147-attente-${tag}.png` });
    await collect();
    await page.unroute('**/api/me/chest/claim');
    await page.evaluate(() => Save.save()); await ready();
    await page.evaluate(() => _claimLoot()); await settled(); await pause(300);
    check(stock() === 2, `[${tag}] après rechargement : ${stock()} bombes`);

    // Auto-Dig, puis Rage : fenêtre après la Rage, contenu déjà confirmé
    if (lang === 'fr') {
      await openChest({ isAuto: true }); await settled(); await pause(700); await collect(); await pause(200);
      check(stock() === 3, `[${tag}] Auto-Dig : ${stock()} bombes`);
      await page.evaluate(() => { window.__rb = window._rageBusy; window._rageBusy = () => true; });
      await openChest(); await settled(); await pause(900);
      l = await label();
      check(!l.open && stock() === 4, `[${tag}] Rage : pas de fenêtre, ${stock()} bombes`);
      await page.evaluate(() => { window._rageBusy = window.__rb; });
      await page.waitForFunction(() => !document.getElementById('chest-modal').hidden, null, { timeout: 8000 }).catch(() => {});
      l = await label();
      check(!l.open || /× 1/.test(l.txt), `[${tag}] après la Rage : ${l.open ? `« ${l.txt} »` : 'fenêtre en file'}`);
      await pause(1200); await collect();
    }

    // Plafond de la saison : pièces du coffre
    sql(`INSERT INTO chest_loot_grants (user_id, season_id, source, chest_id, kind, item, qty, ref) SELECT ${uid}, id, 'shop', 'x', 'bomb', 'petard_terre', 10, 'e2e' FROM seasons WHERE status = 'active'`);
    const had = stock();
    r = await openChest(); await page.waitForFunction(() => !document.getElementById('chest-modal').hidden, null, { timeout: 6000 }); await settled(); await pause(300);
    l = await label();
    const got = await page.evaluate(c => GameState.coins - c, r.coins);
    check(l.txt.includes('💰') && got === r.amount && stock() === had, `[${tag}] plafond atteint : « ${l.txt} », +${got}`);
    await collect(); await pause(500);
    await page.evaluate(async () => { Save.save(); await _pushSave(true); });
    const srv = Number(sql(`SELECT json_extract(data, '$.coins') FROM user_saves WHERE user_id = ${uid}`)), cl = await page.evaluate(() => GameState.coins);
    check(Math.abs(srv - cl) < 5, `[${tag}] solde identique serveur/écran : ${srv} / ${cl}`);
    check(!errors.length, `[${tag}] aucune erreur JS ${errors.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
