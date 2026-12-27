/**
 * Essai navigateur #118 — comptage des blocs manuels et blocs mixtes Auto-Dig, dans le VRAI jeu (base de TEST).
 *
 * Pour chaque règle (`manual_block_rule` = last_hit puis any_hit, posée par l'API admin), un compte neuf joue
 * dans le navigateur ; les vrais `onBlockHit` (clic réel sur le bloc) et `autoDigTick` du jeu sont utilisés.
 * Seuls les PV du bloc courant et les dégâts de l'Auto-Dig sont fixés par l'essai pour décider QUI casse
 * le bloc. Scénarios, compteurs relevés avant/après chaque destruction :
 *   A bloc 100 % manuel · B un coup manuel puis Auto-Dig termine · C Auto-Dig puis dernier coup manuel ·
 *   D plusieurs coups manuels puis Auto-Dig · E bloc 100 % Auto-Dig · F coup manuel, F5, Auto-Dig termine.
 * Puis sauvegarde cloud → ligne de classement serveur (blocs manuels déclarés et validés).
 *
 * Lancer (serveur de test démarré, base jetable) :
 *   PW=/chemin/node_modules/playwright-core BASE=http://127.0.0.1:3118 ADMIN=<secret> DB=<chemin base test> \
 *   SHOTS=/tmp/dossier node test/e2e/manual-block-rule-118.e2e.js
 */

'use strict';

const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');
const { chromium } = require(process.env.PW);
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));

const { BASE, ADMIN, DB } = process.env;
const SHOTS = process.env.SHOTS || '/tmp';
const out = [];
const log = (...a) => { console.log('✓', ...a); out.push(a.join(' ')); };

async function api(method, url, body, headers = {}) {
  const res = await fetch(BASE + url, { method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...headers } });
  return { status: res.status, body: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
}

async function ready(game) {
  await game.waitForFunction(() => typeof GameState !== 'undefined' && Blocks.current && GameState.seasonStats.seasonId > 0, null, { timeout: 20000 });
  await game.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  // Fenêtres d'annonce (duels, quoi de neuf…) ajoutées depuis : hors sujet ici, masquées pour ne pas couvrir le bloc
  await game.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }' });
  // Auto-Dig piloté par l'essai : 0 dégât entre les étapes (le minuteur réel du jeu tourne toujours)
  await game.evaluate(() => { window.__ad = 0; Upgrades.getAutoDigDamage = () => window.__ad; });
  await game.evaluate(() => _pollSeason());
}

const counters = game => game.evaluate(() => ({ manual: GameState.seasonStats.manualBlocks, auto: GameState.seasonStats.autoBlocks,
  suspicious: GameState.seasonStats.suspiciousBlocks || 0, clicks: GameState.seasonStats.manualClicks, depth: GameState.depth,
  destroyed: GameState.stats.blocksDestroyed, rule: _manualBlockRule }));
/** Bloc prêt : animation finie ; coffre (« Récupérer ») ou fenêtre de découverte fermés s'ils apparaissent. */
async function idle(game) {
  for (let i = 0; i < 60; i++) {
    const ok = await game.evaluate(() => {
      const btn = document.getElementById('btn-collect-chest');
      if (btn && btn.offsetParent) btn.click();
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      return !blockAnimating && !Save.disabled && !!Blocks.current && Blocks.current.hp > 0 && !Blocks.current.type.isChest && !Blocks.current.festiveId;
    });
    if (ok) return;
    // Coffre ou bloc festif tiré comme bloc suivant : on le casse à part (hors scénario)
    await game.evaluate(() => { if (!blockAnimating && Blocks.current && (Blocks.current.type.isChest || Blocks.current.festiveId)) Blocks.current.hp = 0.01; });
    if (await game.evaluate(() => !blockAnimating && Blocks.current && (Blocks.current.type.isChest || !!Blocks.current.festiveId))) await tap(game);
    await game.waitForTimeout(250);
  }
  throw new Error('bloc jamais prêt');
}
const setHp = (game, hp) => game.evaluate(h => { Blocks.current.maxHp = Math.max(Blocks.current.maxHp, h); Blocks.current.hp = h; }, hp);
/** Clic humain : position variable sur le bloc (25 clics au même pixel déclenchent la vérification #91). */
const tap = game => game.click('#block', { position: { x: 20 + Math.floor(Math.random() * 40), y: 20 + Math.floor(Math.random() * 40) } });
async function hand(game) { await game.waitForTimeout(400); await tap(game); }   // ≤ 3 coups/s : jamais « suspect »
async function autoFinish(game) {
  const ok = await game.evaluate(() => { const n = GameState.stats.blocksDestroyed; window.__ad = 1e6; autoDigTick(); window.__ad = 0; return GameState.stats.blocksDestroyed === n + 1; });
  assert.ok(ok, 'l\'Auto-Dig a cassé le bloc');
}

async function scenario(game, label, steps, expect) {
  await idle(game);
  const before = await counters(game);
  await steps();
  const after = await counters(game);
  const d = k => after[k] - before[k];
  const got = { manual: d('manual'), auto: d('auto'), suspicious: d('suspicious'), destroyed: d('destroyed'), depth: d('depth') };
  assert.deepStrictEqual(got, { ...expect, suspicious: 0, destroyed: 1, depth: 1 }, `${label} (${after.rule})`);
  log(`[${after.rule}] ${label} : manuels ${before.manual}→${after.manual}, auto ${before.auto}→${after.auto}, profondeur ${before.depth}→${after.depth}, clics +${d('clicks')}`);
}

async function run(browser, rule, viewport) {
  const set = await api('PUT', '/api/admin/config', { key: 'manual_block_rule', value: rule }, { Authorization: `Bearer ${ADMIN}` });
  assert.strictEqual(set.status, 200, JSON.stringify(set.body));
  const name = `mb${rule.replace('_', '')}${crypto.randomBytes(2).toString('hex')}`;
  const reg = await api('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' });
  assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
  const ctx = await browser.newContext({ viewport });
  const eq = reg.cookie.indexOf('=');
  await ctx.addCookies([{ name: reg.cookie.slice(0, eq), value: reg.cookie.slice(eq + 1), url: BASE }]);
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial_done', '1'); });
  const game = await ctx.newPage();
  const errors = [];
  game.on('pageerror', e => errors.push(String(e)));
  await game.goto(`${BASE}/`);
  await ready(game);
  assert.strictEqual((await counters(game)).rule, rule);
  const mixed = rule === 'any_hit';

  await scenario(game, 'A bloc 100 % manuel (3 coups)', async () => {
    await setHp(game, 1e6); await hand(game); await hand(game);
    await setHp(game, 0.01); await hand(game);
  }, { manual: 1, auto: 0 });
  await scenario(game, 'B 1 coup manuel puis Auto-Dig termine', async () => {
    await setHp(game, 1e6); await hand(game); await autoFinish(game);
  }, mixed ? { manual: 1, auto: 0 } : { manual: 0, auto: 1 });
  await scenario(game, 'C Auto-Dig puis dernier coup manuel', async () => {
    await setHp(game, 1e6); await game.evaluate(() => { window.__ad = 5; autoDigTick(); window.__ad = 0; });
    await setHp(game, 0.01); await hand(game);
  }, { manual: 1, auto: 0 });
  await scenario(game, 'D 3 coups manuels puis Auto-Dig termine (compté une fois)', async () => {
    await setHp(game, 1e6); await hand(game); await hand(game); await hand(game); await autoFinish(game);
  }, mixed ? { manual: 1, auto: 0 } : { manual: 0, auto: 1 });
  await scenario(game, 'E bloc 100 % Auto-Dig', async () => { await autoFinish(game); }, { manual: 0, auto: 1 });

  // G : rafale humaine rapide ~9,5 tapes/s pendant 4 s, puis le coup qui casse. any_hit (GO du 26/12) : les premiers coups
  // étaient valides → bloc compté une fois ; last_hit : « trop rapide », non compté. H : bloc suivant sans aucun coup valide → jamais compté
  {
    await game.waitForTimeout(3100);   // cadence retombée : les premiers coups de la rafale sont valides
    await idle(game);
    const valid0 = await game.evaluate(() => GameState.seasonStats.suspiciousValidBlocks || 0);
    const b = await counters(game);
    await setHp(game, 1e6);
    const box = await game.locator('#block').boundingBox();
    const sus0 = await game.evaluate(() => GameState.seasonStats.suspiciousScore);
    const start = Date.now();
    for (let i = 0; i < 38; i++) {
      await game.mouse.click(box.x + 20 + Math.random() * 40, box.y + 20 + Math.random() * 40);
      await game.waitForTimeout(Math.max(0, start + (i + 1) * 105 - Date.now()));   // ≈ 9,5 tapes/s
    }
    await setHp(game, 0.01);
    const fast0 = await game.evaluate(() => [GameState.seasonStats.fastManualBlocks || 0, GameState.seasonStats.fastOnlyBlocks || 0]);
    await game.mouse.click(box.x + 30 + Math.random() * 20, box.y + 30 + Math.random() * 20);
    const cps = 39 / ((Date.now() - start) / 1000);
    await idle(game);
    const a = await counters(game);
    const sus = await game.evaluate(() => GameState.seasonStats.suspiciousScore) - sus0;
    assert.ok(cps > 8.2, `cadence mesurée ${cps.toFixed(1)}`);
    assert.strictEqual(a.destroyed - b.destroyed, 1);
    const fast1 = await game.evaluate(() => [GameState.seasonStats.fastManualBlocks || 0, GameState.seasonStats.fastOnlyBlocks || 0]);
    assert.strictEqual(a.suspicious - b.suspicious, mixed ? 0 : 1, 'last_hit : « trop rapide » (règle #74)');
    assert.strictEqual(a.manual - b.manual, mixed ? 1 : 0, 'any_hit : compté une seule fois');
    assert.deepStrictEqual([fast1[0] - fast0[0], fast1[1] - fast0[1]], [mixed ? 1 : 0, 0], 'mesuré');
    assert.strictEqual(await game.evaluate(() => GameState.seasonStats.suspiciousValidBlocks || 0) - valid0, mixed ? 0 : 1);
    log(`[${rule}] G rafale humaine ${cps.toFixed(1)} tapes/s (39 coups) puis coup final : manuels ${b.manual}→${a.manual}, suspects ${b.suspicious}→${a.suspicious}, ${sus}/39 coups jugés suspects`);
  }

  // H : la cadence reste trop rapide et le bloc neuf ne reçoit que des coups non valides → non compté dans les deux règles
  {
    await idle(game);
    await game.waitForTimeout(3100);
    const b = await counters(game);
    // cadence déjà dépassée avant le premier coup sur ce bloc : même mesure que le jeu (_clickLog, 3 s)
    await game.evaluate(() => { const t = Date.now(); for (let i = 0; i < 30; i++) _clickLog.push(t - 900 + i * 30); });
    await setHp(game, 0.01);
    await tap(game);
    await idle(game);
    const a = await counters(game);
    assert.deepStrictEqual([a.manual - b.manual, a.suspicious - b.suspicious, a.depth - b.depth], [0, 1, 1]);
    log(`[${rule}] H uniquement des coups trop rapides : manuels ${b.manual}→${a.manual}, non comptés ${b.suspicious}→${a.suspicious}`);
    await game.waitForTimeout(3100);
  }

  // F : coup manuel, sauvegarde, F5, puis l'Auto-Dig termine le MÊME bloc
  await idle(game);
  await setHp(game, 1e6); await hand(game);
  const seq = await game.evaluate(() => { Save.save(); return Blocks.current.seq; });
  const beforeF = await counters(game);
  await game.reload();
  await ready(game);
  assert.strictEqual(await game.evaluate(() => Blocks.current.seq), seq, 'même bloc repris après F5');
  assert.strictEqual(await game.evaluate(() => Blocks.current.handHit), true, 'contribution manuelle conservée après F5');
  await idle(game);
  assert.strictEqual(await game.evaluate(() => Blocks.current.seq), seq, 'toujours le même bloc');
  await autoFinish(game);
  const afterF = await counters(game);
  assert.strictEqual(afterF.manual - beforeF.manual, mixed ? 1 : 0);
  assert.strictEqual(afterF.auto - beforeF.auto, mixed ? 0 : 1);
  log(`[${rule}] F coup manuel, F5, Auto-Dig termine : manuels ${beforeF.manual}→${afterF.manual}, auto ${beforeF.auto}→${afterF.auto}`);

  // Sauvegarde cloud → classement serveur
  await game.waitForTimeout(3500);   // anti-autoclic : fenêtre ≥ 3 s avant décision
  await game.evaluate(() => _syncToCloud());
  await game.waitForTimeout(500);
  const final = await counters(game);
  const db = new Database(DB, { readonly: true });
  const row = db.prepare(`SELECT r.manual_blocks, r.effective_manual_blocks, r.auto_blocks, r.max_depth FROM season_rankings r
    JOIN users u ON u.id = r.user_id WHERE u.username = ? ORDER BY r.season_id DESC LIMIT 1`).get(name);
  db.close();
  assert.ok(row, 'ligne de classement créée');
  if (row.effective_manual_blocks < row.manual_blocks) {
    // Fenêtre anti-autoclic < 3 s « en attente » (#10) : décidée à la sauvegarde suivante, rien n'est perdu
    log(`[${rule}] serveur : ${row.manual_blocks} déclarés / ${row.effective_manual_blocks} validés (fenêtre < 3 s en attente) → nouvelle sauvegarde dans 4 s`);
    await game.waitForTimeout(4000);
    await game.evaluate(() => { GameState.stats.totalCoinsEarned += 0; return _syncToCloud(); });
    await game.waitForTimeout(500);
    const db2 = new Database(DB, { readonly: true });
    Object.assign(row, db2.prepare(`SELECT r.effective_manual_blocks FROM season_rankings r JOIN users u ON u.id = r.user_id
      WHERE u.username = ? ORDER BY r.season_id DESC LIMIT 1`).get(name));
    db2.close();
  }
  assert.strictEqual(row.effective_manual_blocks, row.manual_blocks, 'tous les blocs manuels déclarés validés');
  assert.strictEqual(row.manual_blocks, final.manual);
  assert.strictEqual(row.auto_blocks, final.auto);
  assert.strictEqual(final.manual + final.auto + final.suspicious, final.destroyed, 'chaque bloc dans exactement un compteur');
  log(`[${rule}] serveur : ${row.manual_blocks} déclarés / ${row.effective_manual_blocks} validés, ${row.auto_blocks} auto, profondeur ${row.max_depth} m (jeu : ${final.depth} m, ${final.destroyed} blocs cassés)`);
  // Saison : « Blocs non comptés » visible pour soi sous any_hit, fermé par défaut, détail au toucher
  await game.evaluate(() => switchView('season'));
  await game.waitForSelector('#season-rules-row');
  const btn = game.locator('[data-season-uncounted]');
  assert.strictEqual(await btn.count(), mixed ? 1 : 0);
  if (mixed) {
    for (const [w, h] of [[320, 640], [390, 844], [1280, 900]]) {
      await game.setViewportSize({ width: w, height: h });
      if (await btn.getAttribute('aria-expanded') === 'true') await btn.click();
      assert.ok(await game.locator('#season-uncounted-more').isHidden());
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      assert.ok(await game.locator('#season-uncounted-more').isVisible());
      assert.ok((await btn.boundingBox()).height >= 44, 'zone tactile');
      assert.ok(await game.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'aucun débordement');
      await game.locator('#season-uncounted-more').scrollIntoViewIfNeeded();
      await game.screenshot({ path: `${SHOTS}/118-saison-${w}.png` });
    }
    const txt = (await game.locator('#season-uncounted-more').innerText()).replace(/\s+/g, ' ');
    assert.match(await btn.innerText(), new RegExp(`: ${final.suspicious} `));
    assert.ok(!/avant la nouvelle/.test(txt), txt);
    log(`[${rule}] Saison : ${(await btn.innerText()).trim()} — ${txt}`);
  }
  await game.screenshot({ path: `${SHOTS}/118-${rule}-${viewport.width}.png` });
  assert.deepStrictEqual(errors, []);
  await ctx.close();
  return { rule, final, row };
}

(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const res = [];
    res.push(await run(browser, 'last_hit', { width: 1280, height: 900 }));
    res.push(await run(browser, 'any_hit', { width: 390, height: 844 }));
    const back = await api('PUT', '/api/admin/config', { key: 'manual_block_rule', value: 'last_hit' }, { Authorization: `Bearer ${ADMIN}` });
    assert.strictEqual(back.status, 200);
    log('réglage remis à last_hit');
    console.log(JSON.stringify(res));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
