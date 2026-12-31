/**
 * Parcours Chromium réel #267 — Quotidien → Épreuves et rappel du village. Serveur de TEST seulement (épreuves, village et Diglings ouverts à tous au démarrage).
 *   PW=<playwright-core> BASE=http://127.0.0.1:3101 DB=<base> ADMIN=<secret admin de test> OUT=<dossier> node test/e2e/daily-hub-267.e2e.js
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { BASE, DB, OUT, PW, ADMIN } = process.env, { chromium } = require(PW || 'playwright-core');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
if (!/^http:\/\/127\.0\.0\.1:3[1-9]\d\d$/.test(BASE || '') || !DB || /\/home\/ubuntu\/Dig\//.test(DB)) throw new Error('Serveur et base de test uniquement.');
const root = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(root).sort().reverse().flatMap(d => [`${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${root}/${d}/chrome-linux64/chrome`]).find(f => fs.existsSync(f));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${ok || x === '' ? '' : ` — ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
const RUN = Date.now() % 1e6, H = 3_600_000;

(async () => {
  const db = new Database(DB); db.pragma('busy_timeout = 5000'); const browser = await chromium.launch({ executablePath: exe });
  const live = await fetch(`${BASE}/api/admin/missions/live`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: JSON.stringify({ mode: 'on', note: 'essai local 267' }) }).then(r => r.json()); if (live.error) throw new Error(live.error);   // onglet Semaine ouvert, comme en ligne
  const other = db.prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(`d267_autre${RUN}`).lastInsertRowid;   // reçoit les œufs retirés
  // Trois écrans à la fois dans un seul navigateur : l'essentiel du temps est de l'attente
  const todo = [[320, 640, 'fr'], [390, 844, 'nl'], [390, 844, 'fr'], [320, 640, 'es'], [390, 844, 'it'], [1280, 900, 'en']], one = async ([w, h, lang]) => {
    const id = `${w}-${lang}`, user = `d267_${w}${lang}${RUN}`, touch = w < 800, errors = [];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro,#news-modal,#soon-modal,#whatsnew-modal,#whatsnew-recap,#discovery-modal{display:none!important}'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); p.on('response', r => { if (r.status() >= 400 && /daily\/hub|challenges/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    const shot = n => p.screenshot({ path: `${OUT}/267-${id}-${n}.png` });
    const tab = async t => { await p.evaluate(() => switchView('dig')); await p.evaluate(() => switchView('daily')); await p.locator(`#daily-tab-${t}`).click(); await p.waitForTimeout(500); };
    const fits = async n => { const r = await p.evaluate(() => { const v = document.getElementById('view-daily'), W = innerWidth, all = [...v.querySelectorAll('*')].filter(e => e.getClientRects().length);
      return { wide: document.documentElement.scrollWidth > W, out: all.filter(e => { const b = e.getBoundingClientRect(); return b.right > W + 1 || b.left < -1; }).map(e => e.className), cut: all.filter(e => e.matches('button,h3,.dh-chip-l,.daily-tab-name') && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), low: all.filter(e => e.matches('button:not(.help-tip-btn)') && e.offsetHeight < 40).map(e => e.className), text: (v.innerText.match(/undefined|NaN|\{\w*\}|\[object|\b[Bb][êe]ta\b/) || [])[0] }; });
      check(`${id} ${n} : tient à l'écran`, !r.wide && !r.out.length && !r.cut.length && !r.low.length && !r.text, r); };
    await p.goto(BASE);
    if (w === 390 && lang === 'fr') { await p.waitForFunction(() => typeof DigDailyHub !== 'undefined' && document.getElementById('view-daily')); await p.waitForTimeout(800); await tab('challenges'); check('invité : inscription proposée', await p.locator('#daily-challenges-list .wk-btn').count() === 1); await shot('0-invite'); }
    await p.request.post(`${BASE}/api/register`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, load = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForTimeout(700); };
    await load(); await p.evaluate(async () => { GameState.stats.blocksDestroyed = 40; GameState.gems = 3; Save.save(); await _syncToCloud(); }); await load();

    // Sans Digling
    await tab('day'); check(`${id} trois onglets, aucun texte coupé`, await p.evaluate(() => { const b = [...document.querySelectorAll('.daily-tab')]; return b.length === 3 && b.every(x => x.scrollWidth <= x.clientWidth + 1); }));
    check(`${id} rien au village : aucune section`, await p.locator('#daily-village').isHidden());
    await tab('challenges'); await p.waitForSelector('.dh-card'); const n = await p.locator('.dh-card').count(); check(`${id} quatre épreuves`, n === 4, n);
    check(`${id} sans Digling : prérequis sur la seule Survie`, await p.locator('.dh-card.is-need').count() === 1 && await p.locator('.dh-card[data-mode="survival"].is-need').count() === 1);
    await fits('Épreuves'); await shot('1-epreuves'); await p.locator('.dh-card.is-need .dh-go').scrollIntoViewIfNeeded(); await shot('2-prerequis');
    // Un compte neuf a déjà l'œuf de la saison : la voie est l'incubateur ; sans aucun œuf : l'écran des Diglings
    if (db.prepare("SELECT 1 FROM creature_eggs WHERE owner_id = ? AND status = 'stored'").get(uid)) { await p.locator('.dh-card.is-need .dh-go').click(); await p.waitForTimeout(900); check(`${id} œuf en réserve : village`, await p.evaluate(() => isViewActive('village'))); db.prepare("UPDATE creature_eggs SET owner_id = ? WHERE owner_id = ? AND status = 'stored'").run(other, uid); await tab('challenges'); await p.waitForTimeout(400); }
    await p.locator('.dh-card.is-need .dh-go').click(); await p.waitForTimeout(900); check(`${id} « Découvrir » : écran des Diglings`, await p.evaluate(() => isViewActive('collection') && !document.getElementById('coll-panel-creatures').hidden)); await shot('3-diglings');

    // Même partie depuis les deux entrées
    await tab('challenges'); await p.locator('.dh-card[data-mode="filons"] .dh-go').click(); await p.waitForSelector('#filons-modal .fil-row'); await p.locator('#filons-modal .fil-row.is-open').first().click(); await p.locator('#filons-modal .pl-ask [data-k="main"]').click(); await p.waitForTimeout(700);
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); if (await p.locator('#filons-modal').count()) await p.locator('#filons-modal .wc-close').click();
    check(`${id} partie quittée : « Reprendre »`, await p.waitForSelector('.dh-card[data-mode="filons"].is-resume').then(() => true, () => false)); await shot('4-reprendre');
    await p.evaluate(() => switchView('dig')); await p.locator('#btn-challenges').click(); await p.waitForSelector('#challenges-modal .ch-card'); await p.locator('#challenges-modal .ch-card').first().click(); await p.waitForSelector('#filons-modal .fil-row'); await p.waitForTimeout(300);
    await p.locator('#filons-modal .fil-row.is-open').first().click(); await p.waitForTimeout(400);
    check(`${id} même partie depuis Dig, un seul droit compté`, await p.locator('#filons-modal .pl-ask').count() === 0 && db.prepare('SELECT COUNT(*) n FROM challenge_plays WHERE user_id = ?').get(uid).n === 1);

    // Digling fatigué, puis prêt ; village
    const pet = crypto.randomUUID(), egg = crypto.randomUUID(), serial = 700_000 + uid, now = Date.now();
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, serial, uid, uid, pet);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, stamina_ms, test) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 0, 100, ?, 0)").run(pet, egg, serial, uid, uid, JSON.stringify({ hp: 90, atk: 12, def: 12, shield: 9, speed: 14 }), now);
    await load(); await tab('challenges'); check(`${id} Digling fatigué : son délai`, await p.waitForSelector('.dh-card[data-mode="survival"].is-busy').then(() => true, () => false)); await fits('Digling fatigué');
    db.prepare('UPDATE creatures SET stamina = 100 WHERE uuid = ?').run(pet);
    db.prepare("INSERT OR IGNORE INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); const b = db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, ?, ?, ?)");
    if (!db.prepare("SELECT 1 FROM village_parcels WHERE user_id = ?").get(uid)) db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0)").run(uid);
    b.run(uid, 'maison', 12, 12, 2, 2); b.run(uid, 'maroquinerie', 14, 12, 2, 2);
    db.prepare("INSERT INTO leather_crafts (user_id, item, cost, version, started_ms, ready_ms) VALUES (?, ?, '{}', 1, ?, ?)").run(uid, require('../../server/leather').ITEMS[0].id, now - H, now - 1000);
    db.prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms) VALUES ('real', ?, 3, 3, 'ble', 'graine_ble', 'ble', 2, ?, 0, ?, ?)").run(uid, H, now - 2 * H, now - 2 * H);
    await load(); await tab('day'); await p.waitForSelector('.dh-chip').catch(() => {}); const chips = await p.locator('.dh-chip').allInnerTexts(); check(`${id} rappel : récolte et fabrication`, chips.length === 2, chips); await fits('Jour'); await shot('5-village');
    await p.locator('.dh-chip[data-k="v:craft"]').click(); await p.waitForTimeout(1500); check(`${id} fabrication : écran de l'atelier`, await p.evaluate(() => isViewActive('village') && DigVillage.backDepth() > 0)); await shot('6-atelier');
    await tab('day'); await p.locator('.dh-chip[data-k="v:crop"]').click(); await p.waitForTimeout(1500); check(`${id} récolte : vue des cultures`, await p.locator('.vil-crop-row').count() > 0); await shot('7-cultures');
    await tab('challenges'); check(`${id} Digling prêt : Survie jouable`, await p.locator('.dh-card[data-mode="survival"].is-ready').count() === 1); await p.locator('.dh-card[data-mode="survival"] .dh-go').click(); check(`${id} Survie ouverte`, await p.waitForSelector('#survival-modal, .sv-hero').then(() => true, () => false));
    check(`${id} aucune erreur`, !errors.length, errors); await ctx.close();
  };
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) { const s = todo.shift(); await one(s).catch(e => check(`${s[0]}-${s[2]} parcours complet`, false, e.message)); } }));
  await browser.close(); db.close(); console.log(bad ? `${bad} échec(s)` : 'TOUT OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
