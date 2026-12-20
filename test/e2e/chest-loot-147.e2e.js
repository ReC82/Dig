/**
 * Parcours Chromium réel du ticket #147 (320×640, 390×844, 1280×900), serveur de TEST seulement :
 *  A. Boutique → 📦 Coffres (#155 ; auparavant sous les Améliorations) → « Récompenses et chances » du coffre rare : lignes 💣/🔮 rares visibles,
 *     règle repliée « Bombes et runes rares », aucun débordement horizontal, aucune erreur console.
 *  B. (PC) Table de TEST publiée par l'admin (coffre rare = pétard à 100 %), ouverture réelle : popup « … dans ton
 *     stock », stock serveur +1 ; puis retour à la version précédente (retour arrière du panel).
 *
 *   NODE_ENV=development DB_FILE=<base de test> PORT=3147 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3147 DIG_E2E_ADMIN=… DIG_E2E_DB=<chemin de la base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/chest-loot-147.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3147';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const DBP = process.env.DIG_E2E_DB;
if (!DBP || /\/home\/ubuntu\/Dig\//.test(DBP)) throw new Error('DIG_E2E_DB : base de TEST obligatoire.');
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const pause = ms => new Promise(r => setTimeout(r, ms));
const sql = q => execFileSync('sqlite3', [DBP, q], { encoding: 'utf8' }).trim();
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` },
  body: body ? JSON.stringify(body) : undefined }).then(async r => ({ status: r.status, data: await r.json().catch(() => null) }));
const out = [];
/** Ferme les fenêtres d'accueil (duels, nouveautés…) qui couvrent l'écran d'un compte neuf. */
const dismiss = page => page.evaluate(() => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(d => { if (!['odds-modal', 'chest-modal'].includes(d.id)) d.remove(); });
});
const check = (ok, msg) => { out.push(`${ok ? 'OK ' : 'KO '} ${msg}`); if (!ok) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[320, 640, 'mob320'], [390, 844, 'mob390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const user = `loot147${tag}${Date.now() % 100000}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { try { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); } catch (_) { /* about:blank */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/');
    await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await pause(1200);
    await dismiss(page);
    await page.evaluate(() => _openShopTab('chests')   /* #155 : coffres dans la Boutique */);
    await pause(800);
    const btn = page.locator('.shop-chest-odds-btn').nth(1);
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForSelector('#odds-modal:not([hidden]) .odds-table');
    await pause(300);
    const odds = await page.evaluate(() => ({
      rows: [...document.querySelectorAll('#odds-modal .odds-table tbody tr')].map(r => r.textContent.trim()),
      sections: [...document.querySelectorAll('#odds-modal .odds-section h3')].map(h => h.textContent.trim()),
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    }));
    check(odds.rows.some(r => /Bombe de roche × 1 \(rare\)/.test(r)) && odds.rows.some(r => /Rune commune × 1 \(rare\)/.test(r)), `[${tag}] chances du coffre rare : ${odds.rows.length} lignes, bombe et rune rares affichées`);
    check(odds.sections.some(s => /Bombes et runes rares/.test(s)), `[${tag}] règle « Bombes et runes rares » repliée sous le tableau`);
    check(!odds.overflowX, `[${tag}] aucun débordement horizontal`);
    await page.screenshot({ path: `${SHOTS}/chest147-odds-rare-${tag}.png` });
    await page.evaluate(() => { document.querySelector('#odds-modal details')?.setAttribute('open', ''); });
    await page.screenshot({ path: `${SHOTS}/chest147-odds-rare-rules-${tag}.png` });
    await page.click('#btn-odds-modal-close');

    if (tag === 'pc' && ADMIN) {
      // B. Ouverture réelle sur une table de TEST (coffre rare = pétard à 100 %), puis retour arrière
      const uid = sql(`SELECT id FROM users WHERE username = '${user}'`);
      await page.evaluate(() => Save.save());
      await pause(1500);
      await page.goto('about:blank');   // plus aucun envoi de la page pendant la mise à jour de la base de TEST
      await pause(500);
      sql(`UPDATE user_saves SET data = json_set(data, '$.coins', 100000, '$.coinsCents', 10000000, '$.coinSub', 0, '$.walletV', 2), version = version + 5 WHERE user_id = ${uid}`);
      const view = (await admin('GET', '/api/admin/rewards')).data;
      const before = view.published.version;
      const t = structuredClone(view.published.tables);
      t.shop.rare.table = [{ weight: 100, type: 'bomb', item: 'petard_terre', qty: 1 }];
      const d = await admin('PUT', '/api/admin/rewards/draft', { tables: t });
      const p = await admin('POST', '/api/admin/rewards/publish', { note: 'e2e #147 (base de test)', expectedBasedOn: before });
      check(d.status === 200 && p.status === 200, `[pc] table de test publiée (brouillon ${d.status}, publication ${p.status} ${JSON.stringify(p.data?.error ?? '')})`);
      await page.goto(BASE + '/');
      await page.waitForSelector('#block-name:not(:empty)');
      await pause(1200);
      await dismiss(page);
      await page.evaluate(() => _openShopTab('chests')   /* #155 : coffres dans la Boutique */);
      await pause(800);
      const dbg = await page.evaluate(() => ({ coins: GameState.coins, acct: typeof _account !== 'undefined' && !!_account }));
      out.push(`·   [pc] avant ouverture : ${JSON.stringify(dbg)}, sauvegarde serveur ${sql(`SELECT json_extract(data, '$.coins') FROM user_saves WHERE user_id = ${uid}`)}`);
      await page.evaluate(() => openShopChest('rare'));
      await page.waitForSelector('#chest-modal:not([hidden])', { timeout: 8000 }).catch(() => {});
      const txt = await page.evaluate(() => document.getElementById('chest-modal-reward')?.textContent ?? '');
      check(/Pétard de terrassier × 1 — dans ton stock/.test(txt), `[pc] popup : « ${txt} »`);
      await page.screenshot({ path: `${SHOTS}/chest147-reward-${tag}.png` });
      const stock = sql(`SELECT qty FROM bomb_stock WHERE scope = 'real' AND user_id = ${uid} AND item = 'petard_terre'`);
      const grants = sql(`SELECT COUNT(*) FROM chest_loot_grants WHERE user_id = ${uid}`);
      check(stock === '1' && grants === '1', `[pc] stock serveur pétard = ${stock}, journal = ${grants}`);
      const rb = await admin('POST', '/api/admin/rewards/rollback', { version: before, note: 'e2e #147 : retour' });
      check(rb.status === 200, `[pc] retour arrière vers v${before} (${rb.status})`);
    }
    check(!errors.length, `[${tag}] aucune erreur console ${errors.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(out.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
