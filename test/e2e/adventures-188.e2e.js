/**
 * Parcours Chromium réel #188 (aventures de découverte) — serveur de TEST seulement (base neuve). Deux parties indépendantes, un compte chacune,
 * à lancer ENSEMBLE sur le même serveur (≈ 1 min) : DIG_E2E_PART=parcours | ecrans.
 *  parcours : entrée, départ en aventure (double clic, F5), sens de marche, retour, fenêtre de découverte persistante, expédition, butin d'essai,
 *             fiche et maison du village, Retour, mouvement réduit, vraies tables intactes.
 *  ecrans   : joueur sans Digling (prêté), dernier lieu réservé, tout découvert, lieu fermé, 4 langues à 320 px, panel.
 *
 *   DIG_HOLIDAY_GIFT=0 RATE_LIMIT=off DB_FILE=test-188.sqlite PORT=3188 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_PART=parcours DIG_E2E_BASE=http://127.0.0.1:3188 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/adventures-188.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3188';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', PART = process.env.DIG_E2E_PART;
if (!['parcours', 'ecrans'].includes(PART)) throw new Error('DIG_E2E_PART : parcours ou ecrans');
const results = [], check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']], MIN = 60_000;

(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE }), errors = [];
  db.pragma('busy_timeout = 5000');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  page.on('response', r => { if (r.status() === 404 && /\/assets\//.test(r.url())) errors.push('404 ' + r.url()); });
  const M = '#adventures-modal', text = () => page.evaluate(m => document.querySelector(m).innerText, M);
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(200);
      check(`${name} ${tag} : aucun débordement horizontal`, await page.evaluate(m => { const x = document.querySelector(m); return document.documentElement.scrollWidth <= innerWidth + 1 && (!x || x.scrollWidth <= x.clientWidth + 1); }, M));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.height >= 40; }, inView));
      await page.screenshot({ path: `${SHOTS}/aventure188-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(100);
  };
  const diglings = async () => {
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(700);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); _invTabNext = 'cre'; switchView('collection'); _setCollectionTab('inventory', { focus: true }); });
      if (await page.waitForSelector('.cr-pane .adv-tile', { timeout: 5000 }).catch(() => null)) break;
    }
  };
  const open = async () => { await page.locator('.adv-tile').first().click(); await page.waitForSelector(`${M} .adv-team, ${M} .adv-found`); await pause(200); };
  const shift = ms => db.prepare("UPDATE adventure_runs SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE user_id = ? AND status = 'away'").run(ms, ms, uid);
  const rest = () => db.prepare('DELETE FROM adventure_diglings WHERE user_id = ?').run(uid);
  const runs = () => db.prepare('SELECT * FROM adventure_runs WHERE user_id = ? ORDER BY id').all(uid);
  const real = () => JSON.stringify([['creatures', 'owner_id'], ['creature_explorations', 'user_id'], ['creature_explore_loot', 'user_id'], ['inventory_stock', 'user_id'], ['creature_ops', 'user_id'], ['season_rankings', 'user_id']].map(([t, k]) => db.prepare(`SELECT * FROM ${t} WHERE ${k} = ?`).all(uid)));

  await page.goto(BASE + '/');
  const NAME = `a188${PART}`, st = await page.evaluate(async name => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.test`, password: 'Motdepasse188!' }) })).status, NAME);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(NAME).id;
  for (const k of ['inventory', 'village', 'creatures']) db.prepare("INSERT INTO preview_features (feature_key, mode) VALUES (?, 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'").run(k);
  check('essai ouvert à tous au démarrage', db.prepare("SELECT mode || test_open m FROM preview_features WHERE feature_key = 'adventures'").get()?.m === 'pilot1');

  if (PART === 'parcours') {
    const digling = (sp, serial) => { const uuid = crypto.randomUUID(); db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'epique', 'normal', '{"hp":90,"atk":9,"def":9,"shield":9,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(uuid, crypto.randomUUID(), sp, serial, uid, uid); return uuid; };
    const moss = digling('mousselin', 901); digling('lithor', 902);
    const before = real();
    await diglings(); const t = await page.locator('.adv-tile').innerText();
    check('entrée : essai gratuit annoncé, sans étiquette, 2/10 lieux', /^(?![^]*TEST)[^]*aucun gain réel[^]*2\/10/.test(t), t); await page.evaluate(() => document.querySelector('.adv-tile').scrollIntoView({ block: 'center' })); await shots('entree');
    await open(); check('fenêtre : durée et énergie avant départ, deux lieux connus, huit mystères', /2 h · ⚡60/.test(await text()) && await page.locator('.adv-grid button').count() === 2 && await page.locator('.adv-tilep.is-unknown').count() === 8);
    await shots('depart', '.adv-go');
    await page.locator('.adv-go').dblclick().catch(() => {}); await page.waitForSelector('.adv-run'); await pause(300);
    check('double clic : une aventure, un débit', runs().length === 1 && db.prepare('SELECT stamina FROM adventure_diglings WHERE user_id = ?').get(uid).stamina === 40);
    check('en route vers l\'inconnu, tête vers la destination', /En route vers l'inconnu[^]*Retour dans 2 h/.test(await text()) && await page.evaluate(() => { const s = document.querySelector('.adv-run .crx-scene'); return s.classList.contains('is-flip') === (s.dataset.facing !== 'right'); }));
    check('aucun indice sur le lieu', !new RegExp(runs()[0].place_id).test(await page.evaluate(() => document.documentElement.outerHTML)));
    await shots('en-route');
    await diglings(); check('F5 : retour annoncé sur l\'entrée', /Retour dans/.test(await page.locator('.adv-tile').innerText())); await open();
    shift(100 * MIN); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pause(500); check('sur le retour, tête vers la maison', /chemin du retour/.test(await text()) && await page.evaluate(() => { const s = document.querySelector('.adv-run .crx-scene'); return s.classList.contains('is-flip') === (s.dataset.facing !== 'left'); }));
    db.prepare("UPDATE adventure_runs SET ends_ms = ? WHERE user_id = ? AND status = 'away'").run(Date.now() + 2500, uid); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector('.adv-found'); await pause(1700); check('retour sans recharger : lieu découvert illustré', /Nouveau lieu découvert/.test(await text())); await shots('decouverte', '.adv-found .wc-go');
    await page.goBack(); await pause(400); check('Retour du téléphone ferme la fenêtre, pas le jeu', await page.locator(M).count() === 0 && await page.locator('.adv-tile').isVisible());
    await diglings(); check('non lue : encore annoncée', /Nouveau lieu découvert/.test(await page.locator('.adv-tile').innerText())); await open(); check('non lue : fenêtre toujours là', await page.locator('.adv-found').count() === 1);
    await page.locator('.adv-found .wc-go').click(); await page.waitForSelector('.adv-team');
    const place = db.prepare('SELECT * FROM adventure_places WHERE user_id = ?').get(uid);
    check('lue : lieu choisi, 3/10', !!place.seen_ms && /3\/10/.test(await text()) && await page.locator('.adv-grid button').count() === 3);
    // Expédition dans le nouveau lieu, avec l'autre Digling
    await page.locator('.adv-dig').nth(1).click(); await page.locator('.adv-exp').scrollIntoViewIfNeeded(); check('butins possibles illustrés', await page.locator('.adv-place .crx-chip img').count() > 0); await shots('lieu');
    await page.locator('.adv-exp').click(); await page.waitForSelector('.adv-run'); check('expédition de 30 min dans le lieu découvert', runs()[1].kind === 'expedition' && runs()[1].place_id === place.place_id && runs()[1].ends_ms - runs()[1].started_ms === 30 * MIN);
    shift(31 * MIN); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForSelector('.adv-run .wc-go'); await page.locator('.adv-run .wc-go').dblclick().catch(() => {}); await page.waitForSelector('.adv-got'); await pause(500);
    check('butin d\'essai rangé dans le sac', /sac d'essai/.test(await text()) && await page.locator('.adv-got .crx-chip').count() > 0 && await page.locator('.adv-bag').count() === 1); await shots('butin');
    await page.keyboard.press('Escape'); await pause(300); check('Échap ferme', await page.locator(M).count() === 0);
    // Fiche d'un Digling et maison du village
    check('fiche : raccourci', await page.locator('.adv-short').count() === 2); await page.locator('.adv-short').first().click(); await page.waitForSelector('.adv-team');
    check('fiche : ce Digling est déjà choisi', await page.locator('.adv-dig.is-on').count() === 1); await page.keyboard.press('Escape');
    await page.evaluate(() => { const b = document.createElement('div'); b.id = 'maison188'; document.querySelector('.view:not(.hidden)').appendChild(b); return DigCreatures.mountMine(b, { apiFn: _apiFetch }); });
    check('maison : même entrée, à jour', /3\/10/.test(await page.locator('#maison188 .adv-tile').innerText()));
    await page.emulateMedia({ reducedMotion: 'reduce' }); rest(); await diglings(); await open(); await page.locator('.adv-dig').first().click(); await page.locator('.adv-go').click(); await page.waitForSelector('.adv-run');
    check('mouvement réduit : aucune animation', await page.evaluate(m => [...document.querySelectorAll(`${m} *`)].every(e => getComputedStyle(e).animationName === 'none'), M));
    check('rien de réel : créatures, expéditions, inventaire, classement identiques', real() === before && moss.length === 36);
  } else {
    const before = real(), D = require('../../server/adventureData'), secret = D.PLACES.filter(p => !p.start).map(p => p.id);
    const found = id => db.prepare("INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid, seen_ms) VALUES ('sandbox', ?, ?, ?, 'e2e', 1)").run(uid, id, Date.now());
    await diglings(); await open(); check('sans Digling : Mousselin prêté', /Mousselin \(prêté\)/.test(await text())); await shots('pret', '.adv-go');
    // Dernier lieu réservé
    secret.slice(0, 7).forEach(found); await page.keyboard.press('Escape'); await pause(300); await diglings(); await open(); await page.locator('.adv-go').click(); await page.waitForSelector('.adv-run');
    check('dernier lieu réservé : 9/10', /9\/10/.test(await text()) && runs()[0].place_id === secret[7]);
    shift(121 * MIN); await diglings(); await open(); await page.locator('.adv-found .wc-go').click(); await page.waitForSelector('.adv-hero'); rest(); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pause(400);
    check('tout est découvert : départ impossible, raison affichée', /Tous les lieux sont découverts/.test(await text()) && await page.locator('.adv-go').isDisabled() && /10\/10/.test(await text())); await shots('complet');
    const n = runs().length, refus = await page.evaluate(async () => { const r = await fetch('/api/adventures/depart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'adventure', diglingId: 'essai:pret', requestId: 'e2e-refus-188' }) }); return [r.status, (await r.json()).code]; });
    check('refus serveur sans sortie ni débit', refus.join() === '409,all_discovered' && runs().length === n && !db.prepare('SELECT 1 FROM adventure_diglings WHERE user_id = ?').get(uid), refus.join());
    // Panel : refusé au joueur ; lieu fermé puis rouvert par l'admin
    check('panel : refusé au joueur', await page.evaluate(async () => (await fetch('/api/admin/adventures')).status) >= 401);
    const adm = async body => (await fetch(`${BASE}/api/admin/adventures`, { method: 'PUT', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) })).status;
    check('panel : lieu fermé', await adm({ closed: ['verger_oublie'] }) === 200); await diglings(); await open(); await page.locator('[data-k="place-verger_oublie"]').click();
    check('lieu fermé : conservé, expédition suspendue', /Verger oublié[^]*Fermé pour le moment/.test(await text()) && await page.locator('.adv-exp').isDisabled() && /10\/10/.test(await text())); await adm({ closed: [] });
    // Langues à 320 px
    await page.setViewportSize({ width: 320, height: 640 });
    for (const [l, re] of Object.entries({ en: /Go on an adventure[^]*Every place has been discovered[^]*Forgotten orchard/, nl: /Op avontuur gaan[^]*Alle plekken zijn ontdekt[^]*Vergeten boomgaard/, es: /Ir de aventura[^]*Todos los lugares están descubiertos[^]*Huerto olvidado/ })) {
      await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await diglings(); await open();
      check(`langue ${l}`, re.test(await text()) && await page.evaluate(m => { const x = document.querySelector(m); return x.scrollWidth <= x.clientWidth + 1; }, M), (await text()).slice(0, 300)); await page.screenshot({ path: `${SHOTS}/aventure188-${l}-320.png` });
    }
    check('rien de réel pour ce compte', real() === before);
    // Écran du panel
    const ap = await browser.newPage({ viewport: { width: 1280, height: 900 } }); ap.on('pageerror', e => errors.push('admin ' + e.message));
    await ap.goto(BASE + '/admin/#creatures/adventures'); await ap.fill('#secret-input', process.env.DIG_E2E_ADMIN); await ap.click('#secret-btn'); await ap.waitForSelector('#adva-places tr', { state: 'attached' }); await pause(500);
    if (!(await ap.locator('#adva-card').isVisible())) { await ap.evaluate(() => { location.hash = '#creatures/adventures'; }); await pause(700); }
    check('panel : dix lieux, huit réglages, compte listé', await ap.locator('#adva-card').isVisible() && await ap.locator('#adva-places tr').count() === 10 && await ap.locator('#adva-rules input').count() === 8 && /10\/10 lieux/.test(await ap.locator('#adva-accounts').innerText()));
    await ap.locator('#adva-rules input').first().fill('90'); await ap.click('#adva-save'); await pause(500); check('panel : durée enregistrée', JSON.parse(db.prepare('SELECT data FROM adventure_settings').get().data).adventureMinutes === 90); await adm({ adventureMinutes: 120 });
    await ap.screenshot({ path: `${SHOTS}/aventure188-panel.png` });
  }
  check('aucune erreur JavaScript ni image absente', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${PART} : ${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
