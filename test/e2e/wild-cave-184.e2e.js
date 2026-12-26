/**
 * Parcours Chromium réel #184 (grottes sauvages) — serveur de TEST seulement (base neuve) :
 *  fermé = invisible ; recette : carte, combat au doigt et au clavier, double clic, F5 et second appareil en plein combat, défaite, abandon, victoire,
 *  attente du lendemain, « Jour suivant » du panel, gardienne, nid, œuf en fenêtre de découverte ; Retour, mouvement réduit, 4 langues, 320/390/PC.
 *
 *   DIG_HOLIDAY_GIFT=0 RATE_PROFILE_MAX=600 RATE_CREATURES_MAX=2000 DB_FILE=test-184.sqlite PORT=3184 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3184 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/wild-cave-184.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3184';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE }), errors = [];
  const context = async () => {
    const x = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await x.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await x.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
    return x;
  };
  const watch = p => { p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  const ctx = await context(), page = await ctx.newPage(); watch(page);
  const text = () => page.evaluate(() => document.querySelector('#wild-cave-modal').innerText);
  const overflow = () => page.evaluate(() => { const m = document.querySelector('#wild-cave-modal'); return document.documentElement.scrollWidth > innerWidth + 1 || (m && m.scrollWidth > m.clientWidth + 1); });
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => [...document.querySelectorAll(s)].every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), inView));
      await page.screenshot({ path: `${SHOTS}/grotte184-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const diglings = async (p = page) => {
    await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await pause(900);
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); _invTabNext = 'cre'; switchView('collection'); _setCollectionTab('inventory', { focus: true }); });
    await p.waitForSelector('.cr-pane'); await pause(400);
  };
  const enter = async (p = page) => { await diglings(p); await p.locator('.wc-tile').click(); await p.waitForSelector('#wild-cave-modal .wc-pct, #wild-cave-modal .wc-arena'); await pause(250); };
  const battle = () => db.prepare('SELECT * FROM wild_cave_battles ORDER BY rowid DESC LIMIT 1').get();
  const turns = () => JSON.parse(battle().state).turn - 1;
  const mode = m => db.prepare("INSERT INTO preview_features (feature_key, mode, private_ids) VALUES ('wild_caves', ?, ?) ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, private_ids = excluded.private_ids").run(m, JSON.stringify([uid]));
  const rest = () => db.prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE test = 1').run();
  const act = k => page.locator(`.wc-act.is-${k}`);
  /** Joue en lisant l'annonce : se protéger du coup puissant, compétence dès que possible. */
  async function win(p = page) {
    for (let i = 0; i < 60; i++) {
      await p.waitForFunction(() => document.querySelector('.wc-result') || document.querySelector('.wc-act.is-attack:not(:disabled)'), null, { timeout: 8000 });
      if (await p.locator('.wc-result').count()) return p.locator('.wc-result.is-won').count();
      const smash = await p.locator('.wc-intent.is-smash').count();
      await p.locator(smash ? '.wc-act.is-guard' : await p.locator('.wc-act.is-skill:not(:disabled)').count() && !(await p.locator('.wc-intent.is-shell').count()) ? '.wc-act.is-skill' : '.wc-act.is-attack').click();
    }
    return 0;
  }

  await page.goto(BASE + '/');
  const st = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'grotte184', email: 'grotte184@example.invalid', password: 'secret123' }) })).status);
  check('inscription', st === 200, String(st));
  const uid = db.prepare("SELECT id FROM users WHERE username = 'grotte184'").get().id;
  for (const k of ['inventory', 'village', 'creatures']) db.prepare("INSERT INTO preview_features (feature_key, mode) VALUES (?, 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'").run(k);
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID();
  db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test, seen_at) VALUES (?, 'real', 1, 'recette', 'opalisse', 1, 'admin', ?, ?, 'hatched', ?, 1, datetime('now'))").run(egg, uid, uid, uuid);
  db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 1, ?, 'recette', 'opalisse', 1, ?, ?, 'f', 'rare', 'normal', ?, '{\"active\":[\"boule_opale\"],\"passive\":[]}', 100, 100, 1)").run(uuid, egg, uid, uid, JSON.stringify({ hp: 98, atk: 9, def: 16, shield: 14, speed: 8 }));

  // ── Fermé puis recette ──
  mode('off'); await diglings(); check('fermé : aucune entrée', await page.locator('.wc-tile').count() === 0);
  mode('private'); await diglings(); check('recette : entrée visible', await page.locator('.wc-tile').count() === 1);
  await page.evaluate(() => document.querySelector('.wc-tile').scrollIntoView({ block: 'center' })); await shots('entree');
  await page.locator('.wc-tile').click(); await page.waitForSelector('.wc-go');
  check('carte : 0 %, cinq étapes, une ouverte', /Conquête : 0 %/.test(await text()) && await page.locator('.wc-spot:not(.wc-spot-nest)').count() === 5 && await page.locator('.wc-spot.is-open').count() === 1);
  await shots('carte', '.wc-go');
  await page.keyboard.press('Escape'); await pause(250); check('Échap ferme la grotte', await page.locator('#wild-cave-modal').count() === 0);
  await page.locator('.wc-tile').click(); await page.waitForSelector('.wc-go'); await pause(400);
  await page.goBack(); await pause(500); check('Retour du téléphone ferme la grotte, pas le jeu', await page.locator('#wild-cave-modal').count() === 0 && await page.locator('.wc-tile').isVisible());

  // ── Combat : double clic, F5, second appareil ──
  await page.locator('.wc-tile').click(); await page.locator('.wc-go').dblclick().catch(() => {}); await page.waitForSelector('.wc-arena'); await pause(300);
  check('double clic : un combat, une dépense', db.prepare('SELECT COUNT(*) n FROM wild_cave_battles').get().n === 1 && db.prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(uuid).stamina === 85);
  await shots('combat', '.wc-act');
  await act('attack').dblclick().catch(() => {}); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOTS}/grotte184-coup-390.png` });
  await page.waitForSelector('.wc-act.is-attack:not(:disabled)'); check('double clic : un seul tour', turns() === 1, battle().state);
  await enter(); check('F5 en plein combat : repris au même tour', /Tour 2/.test(await text()));
  const ctx2 = await context(); await ctx2.addCookies(await ctx.cookies()); const two = await ctx2.newPage(); watch(two); await enter(two);
  await two.locator('.wc-act.is-guard').click(); await two.waitForFunction(() => /Tour 3/.test(document.querySelector('#wild-cave-modal').innerText));
  await act('attack').click(); await page.waitForFunction(() => /Tour 3/.test(document.querySelector('#wild-cave-modal').innerText)); check('second appareil : tour déjà joué, état relu', turns() === 2 && /Tour déjà joué/.test(await text())); await ctx2.close();
  await page.locator('.wc-link').click(); await shots('quitter', '.wc-ask .btn'); await page.locator('.wc-ask .btn-secondary').click(); await page.waitForSelector('.wc-go'); check('abandon : étape à refaire', battle().status === 'left' && /0 %/.test(await text()));

  // ── Défaite (se protéger sans fin) puis victoire ──
  await page.emulateMedia({ reducedMotion: 'reduce' }); rest(); await enter(); await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena');
  check('mouvement réduit : aucune animation', await page.evaluate(() => [...document.querySelectorAll('#wild-cave-modal *')].every(e => getComputedStyle(e).animationName === 'none')));
  db.prepare("UPDATE wild_cave_battles SET state = json_set(state, '$.hp', 1, '$.shield', 0) WHERE status = 'active'").run();
  for (let i = 0; i < 4 && !(await page.locator('.wc-result').count()); i++) { await page.waitForSelector('.wc-act.is-guard:not(:disabled)'); await act('guard').click(); await pause(350); }
  check('défaite : rien de perdu, nouvel essai proposé', await page.locator('.wc-result.is-lost').count() === 1 && /restent acquises/.test(await text()) && /Retenter/.test(await text()), battle().state); await shots('defaite');
  await page.emulateMedia({ reducedMotion: 'no-preference' }); rest(); await page.locator('.wc-result .btn-primary').click(); await page.waitForSelector('.wc-arena');
  check('victoire de l\'entrée', await win() === 1); await shots('victoire', '.wc-result .btn');
  await page.locator('.wc-result .btn').click(); await page.waitForSelector('.wc-pct'); check('suite demain : 20 %, délai affiché, aucun combat possible', /20 %/.test(await text()) && /Suite dans/.test(await text()) && await page.locator('.wc-go').count() === 0); await shots('demain');

  // ── Panel : barème, jour suivant ──
  const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); watch(adm);
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn'); await adm.waitForSelector('#admin-app:not(.hidden)');
  await adm.evaluate(() => { location.hash = '#creatures/caves'; }); await adm.waitForSelector('#wca-rows input');
  await adm.fill('#wca-cost', '12'); await adm.click('#wca-save'); await pause(500); check('panel : barème enregistré', /"staminaCost":12/.test(JSON.stringify(db.prepare('SELECT * FROM wild_cave_settings').all()).replace(/\\/g, '')));
  await adm.locator('#wca-card').scrollIntoViewIfNeeded(); await adm.screenshot({ path: `${SHOTS}/grotte184-panel-pc.png` });
  const nextDay = async () => { await adm.locator('#wca-accounts button').click(); await pause(500); };

  // ── Jours suivants, gardienne, nid ──
  for (const n of [40, 60, 80, 100]) {
    await nextDay(); rest(); await enter(); await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena');
    if (n === 100) await shots('gardienne', '.wc-act');
    check(`étape gagnée : ${n} %`, await win() === 1 && (await text()).includes(`${n} %`));
  }
  await page.locator('.wc-result .btn').click(); await page.waitForSelector('.wc-nest'); await shots('nid', '.wc-nest .wc-go');
  await page.locator('.wc-nest .wc-go').dblclick().catch(() => {}); await page.addStyleTag({ content: '#discovery-modal { display: flex !important; }' }); await pause(1500);
  check('œuf recueilli une fois, fenêtre de découverte', db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'cave' AND test = 1").get().n === 1 && await page.evaluate(() => /colonie te confie/i.test(document.getElementById('discovery-modal').innerText)), await page.evaluate(() => document.getElementById('discovery-modal').innerText.slice(0, 200)));
  for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(300); await page.screenshot({ path: `${SHOTS}/grotte184-oeuf-${tag}.png` }); }
  await page.setViewportSize({ width: 390, height: 844 }); await enter(); check('nid recueilli : plus rien à réclamer', /Œuf recueilli/.test(await text()) && await page.locator('.wc-go').count() === 0);
  await page.evaluate(() => DigWildCave.close());

  // ── Langues à 320 px ──
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /Conquest: 100%[^]*Egg collected/, nl: /Verovering: 100 %[^]*Ei meegenomen/, es: /Conquista: 100 %[^]*Huevo recogido/ })) {
    await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await enter();
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 200)); await page.screenshot({ path: `${SHOTS}/grotte184-${l}-320.png` });
  }
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
