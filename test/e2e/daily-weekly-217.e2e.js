/**
 * #217 — Quotidien : connexion compacte, onglets Jour | Semaine (Objectifs retiré), missions de la semaine (parcours Chromium réel).
 * 320, 390, 430 px et PC, en FR/EN/NL/ES/IT : aucun défilement horizontal, aucune étiquette de développement, un compteur par onglet,
 * réclamation réelle, F5, second appareil, récompense finale, invité, nombre à 7 chiffres lisible, carte du panel (réglage et simulation).
 *
 * JAMAIS contre la production : DB_FILE=test-217.sqlite PORT=3117 RATE_LIMIT=off ADMIN_SECRET=<secret> node server/index.js puis
 *   BASE=http://127.0.0.1:3117 DB=<chemin test-217.sqlite> ADMIN=<secret> OUT=<dossier> PW=<playwright-core> node test/e2e/daily-weekly-217.e2e.js
 */
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const { BASE, DB, ADMIN, OUT, PW } = process.env;
const { chromium } = require(PW || 'playwright-core');
if (!/^http:\/\/127\.0\.0\.1:3[1-9]\d\d$/.test(BASE || '') || !DB || /\/home\/ubuntu\/Dig\//.test(DB)) throw new Error('Serveur et base de test uniquement.');
const root = `${process.env.HOME}/.cache/ms-playwright`, shell = fs.readdirSync(root).filter(d => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = `${root}/${shell}/${fs.readdirSync(`${root}/${shell}`).find(d => d.startsWith('chrome'))}/chrome-headless-shell`;
const sql = q => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DB, q], { encoding: 'utf8' }).trim();
let bad = 0;
const check = (ok, name, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };
const admin = (m, u, b) => fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: b && JSON.stringify(b) }).then(r => r.json());
const BANNED = /\bB[ÊE]TA\b|\bTEST\b|recette|pilote|undefined|\{[a-z]\}|NaN|\[object/;

(async () => {
  const set = await admin('PUT', '/api/admin/missions/live', { mode: 'on', note: 'essai local 217' });
  if (set.error) throw new Error(set.error);
  const season = sql("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  const browser = await chromium.launch({ executablePath: exe });
  const open = async (w, h, lang, state) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, storageState: state });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); }, lang);
    // Fenêtre de découverte (œuf de saison offert à un compte neuf, #168) : hors sujet ici, elle recouvrirait les onglets
    await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#discovery-modal{display:none!important}'; document.head.appendChild(st); }));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.dismiss());
    return { ctx, page, errors };
  };
  const daily = async page => {
    await page.waitForFunction(() => typeof DigWeekly !== 'undefined' && typeof GameState !== 'undefined');
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.querySelectorAll('[role="dialog"]:not([hidden])').forEach(d => { d.hidden = true; }); });
    await page.evaluate(() => document.querySelector('.nav-btn[data-view="daily"]').click());
    await page.waitForSelector('.daily-tabs');
    await page.waitForTimeout(500);
  };
  const layout = page => page.evaluate(() => {
    const v = document.getElementById('view-daily'), W = document.documentElement.clientWidth;
    const out = [...v.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1); }).map(e => e.className);
    const cut = [...v.querySelectorAll('.mission-name,.daily-tab-name,.daily-tab-n,.wk-gain small,.mission-count,.mission-claim-label')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
    return { wide: document.documentElement.scrollWidth - W, out, cut, tabsY: Math.round(document.querySelector('.daily-tabs').getBoundingClientRect().bottom), text: v.innerText, small: [...v.querySelectorAll('button,summary')].filter(e => e.getClientRects().length && !e.closest('.help-tip-btn') && !e.classList.contains('help-tip-btn') && e.getBoundingClientRect().height < 35).map(e => e.className) };
  });
  const ok = (l, h, tag) => check(l.wide <= 0 && !l.out.length && !l.cut.length && !BANNED.test(l.text) && l.tabsY < h && !l.small.length, tag, JSON.stringify({ ...l, text: (l.text.match(BANNED) || [])[0] }));

  // Un joueur, toutes les tailles et toutes les langues
  const first = await open(390, 844, 'fr');
  const name = `h217${Date.now() % 1e6}`;
  const reg = await first.page.request.post(`${BASE}/api/register`, { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
  const uid = (await reg.json()).user.id;
  sql(`UPDATE users SET created_at = '2026-01-01 00:00:00' WHERE id = ${uid}`);
  await first.page.goto(BASE);
  await first.page.waitForTimeout(1500);
  await first.page.evaluate(async () => { GameState.stats.blocksDestroyed = 60; GameState.stats.chestsFound = 1; Save.save(); await _syncToCloud(); await DigWeekly.load(true); });
  const state = await first.ctx.storageState();
  await first.ctx.close();
  for (const [w, h, lang] of [[320, 640, 'fr'], [320, 640, 'nl'], [320, 640, 'es'], [390, 844, 'en'], [390, 844, 'it'], [430, 932, 'fr'], [1280, 900, 'fr']]) {
    const { ctx, page, errors } = await open(w, h, lang, state), tag = `${w}-${lang}`;
    await page.goto(BASE);
    await daily(page);
    ok(await layout(page), h, `[${tag}] Jour`);
    await page.screenshot({ path: `${OUT}/217-${tag}-jour.png` });
    await page.click('#daily-tab-week');
    await page.waitForSelector('#weekly-missions-list .mission-card');
    await page.waitForTimeout(400);
    const l = await layout(page);
    ok(l, h, `[${tag}] Semaine`);
    check(await page.evaluate(() => [...document.querySelectorAll('#weekly-missions-list .mission-card')].every(c => (c.querySelector('.wk-gain-q img, .wk-gain-q .wk-pic') || /^\p{Extended_Pictographic}/u.test(c.querySelector('.wk-gain-q').textContent)) && c.querySelector('.wk-gain small').textContent.trim() && !c.querySelector('.mission-claim-btn'))), `[${tag}] récompense illustrée et nommée, pas de bouton avant la fin`);
    await page.screenshot({ path: `${OUT}/217-${tag}-semaine.png` });
    check(await page.evaluate(() => { const b = [...document.querySelectorAll('.daily-tab')], r = b.map(x => x.getBoundingClientRect()), g = document.querySelector('.daily-tabs').getBoundingClientRect(); return b.map(x => x.dataset.tab).join() === 'day,week,challenges' && !document.querySelector('#quests-list,#daily-panel-goals') && Math.abs(r[0].width - r[1].width) < 2 && Math.abs(r[2].right - g.right) < 2; }), `[${tag}] trois onglets, toute la largeur, plus d'Objectifs`);
    check(!errors.length, `[${tag}] aucune erreur`, errors.join(' | '));
    await ctx.close();
  }

  // Progression réelle, réclamation, F5, second appareil
  const a = await open(390, 844, 'fr', state);
  await a.page.goto(BASE);
  await daily(a.page);
  await a.page.evaluate(() => { document.getElementById('btn-claim')?.click(); });
  const play = async i => {
    sql(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (${season}, ${uid}, ${i * 200}, ${i * 200}) ON CONFLICT DO UPDATE SET manual_blocks = ${i * 200}, effective_manual_blocks = ${i * 200}`);
    sql(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (${uid}, 'blocks:charbon', ${i * 200}) ON CONFLICT(user_id, stat) DO UPDATE SET value = ${i * 200}`);
    await a.page.evaluate(async () => { GameState.stats.chestsFound += 20; Save.save(); await _syncToCloud(); await DigWeekly.load(true); });
  };
  await play(1);
  await a.page.click('#daily-tab-week');
  await a.page.waitForSelector('#weekly-missions-list .mission-claim-btn');
  check(await a.page.evaluate(() => document.getElementById('daily-tab-week').classList.contains('has-claim') && !document.getElementById('badge-daily').hidden), 'repère « à réclamer » sur l\'onglet et le menu');
  await a.page.waitForTimeout(4500);
  await a.page.screenshot({ path: `${OUT}/217-reclamer.png` });
  const n0 = await a.page.locator('#weekly-missions-list .mission-claim-btn').count();
  await a.page.locator('#weekly-missions-list .mission-claim-btn').first().dblclick();
  await a.page.waitForFunction(() => DigWeekly.count().startsWith('1/'), null, { timeout: 8000 });
  check(sql(`SELECT COUNT(*) FROM weekly_mission_claims WHERE user_id = ${uid}`) === '1', 'double tap : une seule réclamation');
  const toast = await a.page.waitForFunction(() => document.body.innerText.match(/Récompense reçue : [^\n]+/)?.[0], null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => null);
  check(!!toast && !BANNED.test(toast), 'annonce de la récompense', toast);
  await a.page.reload();
  await daily(a.page);
  await a.page.click('#daily-tab-week');
  await a.page.waitForSelector('#weekly-missions-list .mission-history');
  check(await a.page.locator('#weekly-missions-list .mission-claim-btn').count() === n0 - 1, 'F5 : réclamée une fois, le reste conservé');
  // Trois jours de jeu (journal du serveur avancé en base de test), puis tout réclamer
  sql(`UPDATE weekly_mission_weeks SET days = '{"a":50,"b":50,"c":50}' WHERE user_id = ${uid}`);
  await a.page.evaluate(() => DigWeekly.load(true));
  for (let i = 0; i < 6; i++) {
    const b = a.page.locator('#weekly-missions-list .mission-claim-btn').first();
    if (!await b.count()) break;
    const before = await a.page.evaluate(() => DigWeekly.count());
    await b.click();
    await a.page.waitForFunction(x => DigWeekly.count() !== x, before, { timeout: 8000 });
  }
  const end = await a.page.evaluate(() => ({ count: DigWeekly.count(), frag: GameState.relicFragments, final: !!document.querySelector('.wk-final-done') }));
  const [x, y] = end.count.split('/');
  check(x === y && end.final && end.frag === 1, 'tout réclamé : récompense finale reçue une fois', JSON.stringify(end));
  await a.page.evaluate(() => document.querySelector('#weekly-missions-list .mission-history > summary').click());
  await a.page.waitForTimeout(5000);
  ok(await layout(a.page), 844, 'semaine terminée');
  await a.page.screenshot({ path: `${OUT}/217-termine.png` });
  // Nombre à sept chiffres (mission du 28/12)
  await a.page.evaluate(() => { const m = DailyMissions._live.missions.find(z => !z.claimed); Object.assign(m, { type: 'earn_coins', descs: { fr: 'Gagner {t} pièces' }, target: 1500000, progress: 1234567, base: 1e12, reward: { coins: 150000, gems: 0 } }); _setDailyTab('day'); _renderMissionsOnly(); });
  await a.page.setViewportSize({ width: 320, height: 640 });
  const big = await layout(a.page);
  check(/1\s500\s000/.test(big.text) && /1\s234\s567/.test(big.text), 'nombres séparés (1 500 000)');
  ok(big, 640, 'mission à 7 chiffres en 320 px');
  await a.page.screenshot({ path: `${OUT}/217-grand-nombre-320.png` });
  check(!a.errors.length, 'aucune erreur du parcours', a.errors.join(' | '));
  await a.ctx.close();

  // Objectifs retirés : partie invitée d'avant (version 16) avec une récompense due, versée une seule fois
  const o = await open(390, 844, 'fr');
  await o.page.goto(BASE);
  await o.page.waitForFunction(() => typeof Save !== 'undefined' && GameState.blockSeed > 0);
  await o.page.evaluate(() => { const d = Save.serialize(); Object.assign(d, { saveVersion: 16, quests: { break10: true } }, GameState.walletFields(50000, 0)); d.gems = 0; d.stats.blocksDestroyed = 30; d.stats.gemsFound = 1; Save.disabled = true; localStorage.setItem(Save.KEY, JSON.stringify(d)); });
  const due = [];
  for (let i = 0; i < 2; i++) { await o.page.reload(); await o.page.waitForFunction(() => typeof GameState !== 'undefined' && GameState.blockSeed > 0); await o.page.waitForTimeout(800); due.push(await o.page.evaluate(() => { Save.save(); return [GameState.coinsCents, GameState.gems, Object.keys(GameState.quests).join()].join(' '); })); }
  check(due.every(x => x === '70000 1 break10,find_gem'), 'ancien objectif dû : versé une fois, conservé après F5', due.join(' | '));
  check(!o.errors.length, 'ancienne partie : aucune erreur', o.errors.join(' | '));
  await o.ctx.close();

  // Invité
  const g = await open(320, 640, 'fr');
  await g.page.goto(BASE);
  await daily(g.page);
  await g.page.click('#daily-tab-week');
  ok(await layout(g.page), 640, 'invité : Semaine');
  await g.page.screenshot({ path: `${OUT}/217-invite.png` });
  await g.page.click('.wk-btn');
  await g.page.waitForTimeout(400);
  check(await g.page.evaluate(() => /créer|inscri/i.test(document.body.innerText)), 'invité : inscription ouverte');
  check(!g.errors.length, 'invité : aucune erreur', g.errors.join(' | '));
  await g.ctx.close();

  // Panel
  for (const w of [1280, 390]) {
    const p = await open(w, 900, 'fr');
    await p.ctx.addInitScript(s => { sessionStorage.setItem('adminToken', s); sessionStorage.setItem('admin_token', s); }, ADMIN);
    await p.page.goto(`${BASE}/admin/`);
    const field = p.page.locator('input[type="password"]:visible').first();
    if (await field.count()) { await field.fill(ADMIN); await field.press('Enter'); }
    await p.page.waitForTimeout(1500);
    await p.page.evaluate(() => { location.hash = '#missions'; });
    await p.page.waitForSelector('#mw-body tr button', { timeout: 10000 });
    await p.page.locator('#mw-body tr button').nth(1).click();
    await p.page.click('#mw-simulate');
    await p.page.waitForSelector('#mw-sim-out details');
    check(await p.page.locator('#mw-sim-out details').count() === 4, `[panel ${w}] simulation 20/100/250/800 m`);
    await p.page.locator('#mq-week').screenshot({ path: `${OUT}/217-panel-${w}.png` });
    if (w === 1280) {
      await p.page.locator('#mw-edit [data-b="target"]').first().fill('55');
      await p.page.click('#mw-save');
      await p.page.waitForFunction(() => /Brouillon enregistré/.test(document.getElementById('mw-msg').textContent));
      const d = await admin('GET', '/api/admin/missions');
      check(d.draft.weekly.missions[1].bands[0].target === 55 && d.published.weekly.missions[1].bands[0].target === 60, '[panel] modification en brouillon seulement');
      check(/Semaine/.test(await p.page.textContent('#mq-draft-body')), '[panel] différence affichée');
      await admin('DELETE', '/api/admin/missions/draft');
    }
    check(!p.errors.length, `[panel ${w}] aucune erreur`, p.errors.join(' | '));
    await p.ctx.close();
  }
  await browser.close();
  console.log(bad ? `${bad} ÉCHEC(S)` : 'TOUT VERT');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
