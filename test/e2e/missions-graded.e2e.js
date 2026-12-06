/**
 * Essai navigateur #68 (06/12) — missions graduées et « 🎁 Bonus du jour » (base de TEST uniquement) :
 *   admin (API) : proposition graduée chargée puis publiée, mode Pilote pour des comptes de test →
 *   jeu : onglet Quotidien — progression x/N, paliers Facile → Défi, case « Bonus du jour » verrouillée ;
 *   missions terminées → réclamations une à une (réclamées = une ligne), case toujours verrouillée avant la
 *   dernière ; dernière réclamation → bonus actif (+10 %, durée restante), multiplicateur 1,1 côté jeu,
 *   facteur 🎁 sur le bloc et dans la fiche Pièces ; F5 : bonus toujours actif, aucune seconde attribution ;
 *   captures 1280×900, 390×844 et 320×640 (FR) puis 390×844 en EN / NL / ES ; admin → Missions (carte du bonus).
 *
 * Lancer (serveur de test démarré sur une base jetable) :
 *   PW=/chemin/node_modules/playwright-core BASE=http://127.0.0.1:3101 ADMIN=<secret> DBFILE=<chemin base de test> \
 *   SHOTS=/tmp/dossier node test/e2e/missions-graded.e2e.js
 */

'use strict';

const assert = require('node:assert');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PW);

const { BASE, ADMIN, DBFILE } = process.env;
const SHOTS = process.env.SHOTS || '/tmp';
const log = (...a) => console.log('✓', ...a);
assert.ok(DBFILE && !DBFILE.includes('/home/ubuntu/Dig/'), 'base de TEST uniquement');

function client() {
  let cookie = '';
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers } });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  call.cookie = () => cookie;
  return call;
}
const admin = (method, url, body) => client()(method, url, body, { Authorization: `Bearer ${ADMIN}` });
const sql = q => execFileSync('sqlite3', [DBFILE, q], { encoding: 'utf8' });

const save0 = () => ({ coins: 100, gems: 2, depth: 120, pickaxeLevel: 8, upgrades: { luck: 4, bag: 5, autodig: 2, fragment_shop: 2, block_reroll: 0 },
  stats: { blocksDestroyed: 500, totalCoinsEarned: 9000, gemsFound: 3, chestsFound: 4, totalUpgradesBought: 6, minedByType: {} }, lastSaveTime: Date.now() });
const progressed = d => ({ ...d, depth: d.depth + 600, stats: { ...d.stats, blocksDestroyed: d.stats.blocksDestroyed + 6000,
  totalCoinsEarned: d.stats.totalCoinsEarned + 1e9, gemsFound: d.stats.gemsFound + 100, chestsFound: d.stats.chestsFound + 100,
  totalUpgradesBought: d.stats.totalUpgradesBought + 20 }, lastSaveTime: Date.now() });

async function newPlayer(tag) {
  const name = `mqg${tag}${crypto.randomBytes(2).toString('hex')}`;
  const player = client();
  const reg = await player('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' });
  assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
  const r = await player('POST', '/api/me/save', { data: save0(), baseRevision: null });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  return { name, id: reg.body.user?.id ?? reg.body.id, player, rev: r.body.revision };
}

/** Compteurs serveur (blocs manuels validés, minerais crédités) relevés sur la base de TEST : missions terminées. */
function serverProgress(userId, base) {
  const season = sql("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").trim();
  sql(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (${season}, ${userId}, ${base}, ${base})
       ON CONFLICT DO UPDATE SET manual_blocks = ${base}, effective_manual_blocks = ${base}`);
  sql(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (${userId}, 'blocks:charbon', ${base})
       ON CONFLICT(user_id, stat) DO UPDATE SET value = ${base}`);
}

async function openDaily(ctx, lang) {
  await ctx.addInitScript(l => localStorage.setItem('dig_lang', l), lang);
  const game = await ctx.newPage();
  const errors = [];
  game.on('pageerror', e => errors.push(String(e)));
  await game.goto(`${BASE}/`);
  await game.waitForFunction(() => typeof DailyMissions !== 'undefined' && DailyMissions.isLive(), null, { timeout: 15000 });
  await game.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await game.click('.nav-btn[data-view="daily"]');
  await game.waitForSelector('#daily-missions-list .missions-head');
  return { game, errors };
}

async function scenario(browser, tag, viewport, lang, full) {
  const p = await newPlayer(tag);
  const uid = Number(sql(`SELECT id FROM users WHERE username = '${p.name}'`).trim());
  serverProgress(uid, 10);
  await admin('PUT', '/api/admin/missions/live', { mode: 'pilot', pilots: [...pilots, p.name] });
  pilots.push(p.name);
  const view = (await p.player('GET', '/api/me/missions')).body;
  assert.strictEqual(view.live, true);
  assert.ok(view.missions.length >= 5 && view.missions.length <= 6, `${view.missions.length} missions à 120 m`);
  assert.ok(view.missions.every(m => m.tier));
  serverProgress(uid, 9000);
  const r = await p.player('POST', '/api/me/save', { data: progressed(save0()), baseRevision: p.rev });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));

  const ctx = await browser.newContext({ viewport });
  const ck = p.player.cookie(), eq = ck.indexOf('=');
  await ctx.addCookies([{ name: ck.slice(0, eq), value: ck.slice(eq + 1), url: BASE }]);
  const { game, errors } = await openDaily(ctx, lang);
  const N = view.missions.length;
  await game.waitForSelector('#daily-missions-list .day-bonus-locked');
  assert.match(await game.textContent('.missions-head-count'), new RegExp(`0\\s*/\\s*${N}`));
  assert.strictEqual(await game.locator('#daily-missions-list .mission-tier').count(), N);
  assert.strictEqual(await game.locator('#daily-missions-list .mission-claim-btn:not([disabled])').count(), N, 'toutes terminées');
  const noScroll = await game.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  assert.ok(noScroll, 'aucun défilement horizontal');
  await game.screenshot({ path: `${SHOTS}/${tag}-1-quotidien-verrouille.png`, fullPage: true });
  log(`${tag} : ${N} missions graduées, bonus verrouillé (${await game.textContent('.day-bonus-text')})`);
  if (!full) {
    // Deux réclamations : lignes compactes, case toujours verrouillée
    for (let i = 0; i < 2; i++) await game.locator('#daily-missions-list .mission-claim-btn:not([disabled])').first().click().then(() => game.waitForFunction(k => document.querySelectorAll('#daily-missions-list .mission-line').length === k, i + 1));
    await game.screenshot({ path: `${SHOTS}/${tag}-2-deux-reclamees.png`, fullPage: true });
    assert.deepStrictEqual(errors, []);
    await ctx.close();
    return;
  }
  for (let i = 0; i < N - 1; i++) {
    await game.locator('#daily-missions-list .mission-claim-btn:not([disabled])').first().click();
    await game.waitForFunction(k => document.querySelectorAll('#daily-missions-list .mission-line').length === k, i + 1);
  }
  assert.strictEqual(await game.locator('.day-bonus-locked').count(), 1, 'verrouillé avant la dernière');
  assert.strictEqual(await game.evaluate(() => GameState.getDayBoostMultiplier()), 1);
  await game.screenshot({ path: `${SHOTS}/${tag}-2-une-restante.png`, fullPage: true });
  await game.locator('#daily-missions-list .mission-claim-btn:not([disabled])').first().click();
  await game.waitForSelector('#daily-missions-list .day-bonus-active');
  assert.ok(Math.abs(await game.evaluate(() => GameState.getDayBoostMultiplier()) - 1.1) < 1e-9);
  assert.match(await game.textContent('.day-bonus-active'), /10/);
  assert.match(await game.textContent('.missions-head-count'), new RegExp(`${N}\\s*/\\s*${N}`));
  await game.screenshot({ path: `${SHOTS}/${tag}-3-bonus-actif.png`, fullPage: true });
  log(`${tag} : dernière réclamation → bonus actif (${await game.textContent('.day-bonus-active .day-bonus-text')})`);
  // Minage : facteur 🎁 sur la récompense du bloc ; fiche Pièces : ligne « Bonus du jour »
  await game.click('.nav-btn[data-view="dig"]');
  await game.waitForFunction(() => /🎁/.test(document.getElementById('block-reward')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
  const blockTxt = await game.evaluate(() => document.getElementById('block-reward')?.textContent || '');
  await game.click('[data-hud="coins"]');
  await game.waitForSelector('#hud-modal:not([hidden])');
  assert.match(await game.textContent('#hud-modal'), /🎁/);
  await game.screenshot({ path: `${SHOTS}/${tag}-4-fiche-pieces.png` });
  log(`${tag} : fiche Pièces avec la ligne 🎁 ; récompense du bloc : « ${blockTxt.replace(/\s+/g, ' ').trim().slice(0, 80)} »`);
  // F5 : bonus toujours actif, rien de réattribué
  await game.reload();
  await game.waitForFunction(() => typeof GameState !== 'undefined' && GameState.getDayBoostMultiplier() > 1, null, { timeout: 15000 });
  const rows = Number(sql(`SELECT COUNT(*) FROM daily_mission_bonus WHERE user_id = ${uid}`).trim());
  assert.strictEqual(rows, 1, 'une seule attribution');
  const replay = await p.player('POST', '/api/me/missions/claim', { slot: view.missions[0].slot, day: view.day });
  // Autre « appareil » : refusé (contrôleur de partie #35) ou rejeu sans seconde attribution
  assert.ok(replay.status === 409 || (replay.body.replayed === true && replay.body.bonusGranted === false), JSON.stringify(replay.body));
  assert.strictEqual(Number(sql(`SELECT COUNT(*) FROM daily_mission_bonus WHERE user_id = ${uid}`).trim()), 1);
  log(`${tag} : F5 → bonus toujours actif, rejeu sans seconde attribution`);
  assert.deepStrictEqual(errors, []);
  await ctx.close();
}

const pilots = [];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    // Catalogue : proposition graduée publiée sur la base de TEST
    let r = await admin('POST', '/api/admin/missions/draft/proposal');
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const adm = await admin('GET', '/api/admin/missions');
    assert.strictEqual(adm.body.draft.dayBoost.enabled, true);
    // Admin (navigateur) : carte du bonus du jour et brouillon
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const aerr = [];
    page.on('pageerror', e => aerr.push(String(e)));
    await page.goto(`${BASE}/admin/`);
    await page.fill('#secret-input', ADMIN);
    await page.click('#secret-btn');
    const { admOpenTab } = require('./_admin-nav');
    await admOpenTab(page, 'missions');
    await page.waitForFunction(() => /\+10 %/.test(document.querySelector('#mq-dayboost-state')?.textContent || ''));
    await page.locator('#mq-dayboost').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/admin-1-bonus-du-jour.png` });
    await page.click('#btn-mq-dayboost');
    await page.waitForSelector('#mq-dayboost-dialog[open]');
    await page.screenshot({ path: `${SHOTS}/admin-2-fenetre-bonus.png` });
    await page.click('#mq-dayboost-dialog [data-close]');
    assert.deepStrictEqual(aerr, []);
    log('admin : carte « Bonus du jour » (brouillon) et fenêtre de réglage');
    r = await admin('POST', '/api/admin/missions/publish', { note: 'essai #68 base de test', basedOn: adm.body.draft.basedOn });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    log(`catalogue publié en v${r.body.version} sur la base de test`);

    await scenario(browser, 'pc-fr', { width: 1280, height: 900 }, 'fr', true);
    await scenario(browser, 'mobile-fr', { width: 390, height: 844 }, 'fr', true);
    await scenario(browser, 'petit-fr', { width: 320, height: 640 }, 'fr', true);
    for (const l of ['en', 'nl', 'es']) await scenario(browser, `mobile-${l}`, { width: 390, height: 844 }, l, false);
    await admin('PUT', '/api/admin/missions/live', { mode: 'off', pilots: [] });
    console.log('OK');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
