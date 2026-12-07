/**
 * Essai navigateur #122 — bloc mixte (coup manuel + Auto-Dig) dans le VRAI jeu, en conditions réelles.
 *
 * Différences avec l'essai #118 : smartphone tactile (390×844, appuis tactiles réels aux coordonnées du bloc,
 * donc un calque posé sur le bloc intercepterait l'appui), **vrai minuteur Auto-Dig** (amélioration niveau 1,
 * 1 coup/s, aucune fonction du jeu remplacée) ; l'essai fixe seulement les PV du bloc courant pour que
 * l'Auto-Dig termine en quelques secondes. Relevés : compteurs du jeu, profondeur affichée dans le HUD,
 * ligne de classement serveur après sauvegarde (déclarés / validés / profondeur).
 *   M  manuel seul · A  Auto-Dig seul · MA  appui puis Auto-Dig termine · AM  Auto-Dig puis appui final ·
 *   X  concurrence : appui pendant l'animation de casse de l'Auto-Dig (aucun double crédit) ·
 *   F  appui, F5, Auto-Dig termine le même bloc.
 *
 * Lancer (serveur de test démarré, base jetable) :
 *   PW=/chemin/node_modules/playwright-core BASE=http://127.0.0.1:3122 ADMIN=<secret> DB=<chemin base test> \
 *   RULE=last_hit SHOTS=/tmp/dossier node test/e2e/mixed-block-122.e2e.js
 */

'use strict';

const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');
const { chromium } = require(process.env.PW);
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));

const { BASE, ADMIN, DB } = process.env;
const RULE = process.env.RULE || 'last_hit';
const SHOTS = process.env.SHOTS || '/tmp';
const log = (...a) => console.log('✓', ...a);

async function api(method, url, body, headers = {}) {
  const res = await fetch(BASE + url, { method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...headers } });
  return { status: res.status, body: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
}

const counters = game => game.evaluate(() => ({ manual: GameState.seasonStats.manualBlocks, auto: GameState.seasonStats.autoBlocks,
  suspicious: GameState.seasonStats.suspiciousBlocks || 0, clicks: GameState.seasonStats.manualClicks, depth: GameState.depth,
  destroyed: GameState.stats.blocksDestroyed, hud: document.getElementById('stat-depth').textContent.replace(/\s/g, ' ') }));

async function ready(game) {
  await game.waitForFunction(() => typeof GameState !== 'undefined' && Blocks.current && GameState.seasonStats.seasonId > 0, null, { timeout: 20000 });
  await game.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await game.evaluate(() => _pollSeason());
}

/** Auto-Dig réel : niveau 1 de l'amélioration (aucune fonction remplacée) ; 0 = arrêt entre les scénarios. */
const setAutoDig = (game, lvl) => game.evaluate(l => { GameState.upgrades.autodig = l; return Upgrades.getAutoDigDamage(); }, lvl);

async function idle(game) {
  for (let i = 0; i < 80; i++) {
    const ok = await game.evaluate(() => {
      const btn = document.getElementById('btn-collect-chest');
      if (btn && btn.offsetParent) btn.click();
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      if (typeof discoveryOpen === 'function' && discoveryOpen()) document.getElementById('btn-discovery-close')?.click();
      return !blockAnimating && !Save.disabled && !!Blocks.current && Blocks.current.hp > 0 && !Blocks.current.type.isChest && !Blocks.current.festiveId;
    });
    if (ok) return;
    await game.evaluate(() => { if (!blockAnimating && Blocks.current && (Blocks.current.type.isChest || Blocks.current.festiveId)) Blocks.current.hp = 0.01; });
    if (await game.evaluate(() => !blockAnimating && Blocks.current && (Blocks.current.type.isChest || !!Blocks.current.festiveId))) await tap(game);
    await game.waitForTimeout(250);
  }
  throw new Error('bloc jamais prêt');
}
const setHp = (game, hp) => game.evaluate(h => { Blocks.current.maxHp = Math.max(Blocks.current.maxHp, h); Blocks.current.hp = h; }, hp);
/** Appui tactile réel aux coordonnées du bloc (position variable : 25 appuis au même pixel = vérification #91). */
async function tap(game) {
  const box = await game.locator('#block').boundingBox();
  await game.touchscreen.tap(box.x + box.width * (0.35 + Math.random() * 0.3), box.y + box.height * (0.35 + Math.random() * 0.3));
}
async function hand(game) { await game.waitForTimeout(450); await tap(game); }   // ≤ 3 appuis/s : jamais « suspect »
/** Attend que le vrai minuteur Auto-Dig casse le bloc courant. */
async function waitAutoBreak(game, n0) {
  await game.waitForFunction(n => GameState.stats.blocksDestroyed > n, n0, { timeout: 15000 });
}

async function scenario(game, label, steps, expect) {
  await idle(game);
  const before = await counters(game);
  await steps(before);
  await idle(game);
  const after = await counters(game);
  const d = k => after[k] - before[k];
  const got = { manual: d('manual'), auto: d('auto'), suspicious: d('suspicious'), destroyed: d('destroyed'), depth: d('depth'), clicks: d('clicks') };
  assert.deepStrictEqual(got, { suspicious: 0, destroyed: 1, depth: 1, ...expect }, label);
  assert.strictEqual(after.hud, `${after.depth} m`, `${label} : HUD profondeur à jour`);
  log(`[${RULE}] ${label} : clics +${got.clicks}, manuels +${got.manual}, auto +${got.auto}, profondeur ${before.depth}→${after.depth} (HUD « ${after.hud} »)`);
}

(async () => {
  const set = await api('PUT', '/api/admin/config', { key: 'manual_block_rule', value: RULE }, { Authorization: `Bearer ${ADMIN}` });
  assert.strictEqual(set.status, 200, JSON.stringify(set.body));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const name = `mx${crypto.randomBytes(3).toString('hex')}`;
    const reg = await api('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' });
    assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const eq = reg.cookie.indexOf('=');
    await ctx.addCookies([{ name: reg.cookie.slice(0, eq), value: reg.cookie.slice(eq + 1), url: BASE }]);
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial_done', '1'); });
    const game = await ctx.newPage();
    const errors = [];
    game.on('pageerror', e => errors.push(String(e)));
    await game.goto(`${BASE}/`);
    await ready(game);
    const mixed = RULE === 'any_hit';

    await scenario(game, 'M bloc manuel seul (2 appuis)', async () => {
      await setAutoDig(game, 0); await setHp(game, 1e6); await hand(game); await setHp(game, 0.01); await hand(game);
    }, { manual: 1, auto: 0, clicks: 2 });

    await scenario(game, 'A bloc Auto-Dig seul (vrai minuteur)', async b => {
      await setHp(game, 2.5); assert.strictEqual(await setAutoDig(game, 1), 1); await waitAutoBreak(game, b.destroyed); await setAutoDig(game, 0);
    }, { manual: 0, auto: 1, clicks: 0 });

    await scenario(game, 'MA 1 appui puis l\'Auto-Dig termine (vrai minuteur)', async b => {
      await setHp(game, 3.5); await hand(game);
      assert.strictEqual(await game.evaluate(() => Blocks.current.handHit), true, 'contribution manuelle mémorisée');
      await setAutoDig(game, 1); await waitAutoBreak(game, b.destroyed); await setAutoDig(game, 0);
    }, mixed ? { manual: 1, auto: 0, clicks: 1 } : { manual: 0, auto: 1, clicks: 1 });

    await scenario(game, 'AM Auto-Dig entame puis appui final', async () => {
      await setHp(game, 1e6); await setAutoDig(game, 1); await game.waitForFunction(() => Blocks.current.hp < 1e6, null, { timeout: 5000 });
      await setAutoDig(game, 0); await setHp(game, 0.01); await hand(game);
    }, { manual: 1, auto: 0, clicks: 1 });

    // X : l'Auto-Dig casse le bloc ; 3 appuis pendant l'animation de casse → aucun dégât, aucun clic, aucun double crédit
    await scenario(game, 'X appuis pendant la casse par l\'Auto-Dig (concurrence)', async b => {
      await setHp(game, 0.5); await setAutoDig(game, 1);
      await game.waitForFunction(n => GameState.stats.blocksDestroyed > n && blockAnimating, b.destroyed, { timeout: 5000, polling: 5 });
      await tap(game); await tap(game); await tap(game);
      await setAutoDig(game, 0);
    }, { manual: 0, auto: 1, clicks: 0 });

    // F : appui, sauvegarde, F5, l'Auto-Dig termine le MÊME bloc
    await idle(game);
    await setHp(game, 1e6); await hand(game);
    const seq = await game.evaluate(() => { Save.save(); return Blocks.current.seq; });
    const bF = await counters(game);
    await game.reload();
    await ready(game);
    await idle(game);
    assert.strictEqual(await game.evaluate(() => Blocks.current.seq), seq, 'même bloc repris après F5');
    await setHp(game, 1.5); await setAutoDig(game, 1); await waitAutoBreak(game, bF.destroyed); await setAutoDig(game, 0);
    await idle(game);
    const aF = await counters(game);
    assert.deepStrictEqual([aF.manual - bF.manual, aF.auto - bF.auto, aF.depth - bF.depth, aF.clicks - bF.clicks], mixed ? [1, 0, 1, 0] : [0, 1, 1, 0]);
    log(`[${RULE}] F appui, F5, Auto-Dig termine : manuels +${aF.manual - bF.manual}, auto +${aF.auto - bF.auto}, profondeur ${bF.depth}→${aF.depth}`);

    // Sauvegarde cloud → classement serveur
    await game.waitForTimeout(3500);
    await game.evaluate(() => _syncToCloud());
    await game.waitForTimeout(800);
    const final = await counters(game);
    const read = () => { const db = new Database(DB, { readonly: true });
      try { return db.prepare(`SELECT r.manual_blocks, r.effective_manual_blocks, r.auto_blocks, r.manual_clicks, r.max_depth FROM season_rankings r
        JOIN users u ON u.id = r.user_id WHERE u.username = ? ORDER BY r.season_id DESC LIMIT 1`).get(name); } finally { db.close(); } };
    let row = read();
    if (row && row.effective_manual_blocks < row.manual_blocks) {
      await game.waitForTimeout(4000); await game.evaluate(() => _syncToCloud()); await game.waitForTimeout(800); row = read();
    }
    assert.ok(row, 'ligne de classement');
    assert.strictEqual(row.manual_blocks, final.manual);
    assert.strictEqual(row.effective_manual_blocks, final.manual, 'blocs manuels validés = jeu');
    assert.strictEqual(row.auto_blocks, final.auto);
    assert.strictEqual(row.manual_clicks, final.clicks);
    assert.strictEqual(row.max_depth, final.depth, 'profondeur serveur = jeu');
    assert.strictEqual(final.manual + final.auto + final.suspicious, final.destroyed, 'chaque bloc dans un seul compteur');
    log(`[${RULE}] serveur : ${row.manual_blocks} déclarés / ${row.effective_manual_blocks} validés, ${row.auto_blocks} auto, ${row.manual_clicks} clics, profondeur ${row.max_depth} m (jeu ${final.depth} m)`);
    await game.screenshot({ path: `${SHOTS}/122-${RULE}-390.png` });
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    await api('PUT', '/api/admin/config', { key: 'manual_block_rule', value: 'last_hit' }, { Authorization: `Bearer ${ADMIN}` });
  }
})().catch(e => { console.error(e); process.exit(1); });
