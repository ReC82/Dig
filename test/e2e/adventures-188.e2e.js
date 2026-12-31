/**
 * Parcours Chromium réel #188 (aventures avec les vrais Diglings) — serveur de TEST seulement (base neuve). Deux parties indépendantes, un compte
 * chacune, à lancer ENSEMBLE sur le même serveur (≈ 1 min) : DIG_E2E_PART=parcours | ecrans.
 *  parcours : entrée, départ (double clic, F5), destination tue, retour, fenêtre de découverte persistante, expédition dans le nouveau lieu, vrai
 *             inventaire, fiche d'un Digling, Retour, mouvement réduit, essai rapide chronométré.
 *  ecrans   : aucun Digling, Niviko, dernier lieu réservé, tout découvert, lieu fermé, alchimie naturelle, cultures, 4 langues à 320 px, panel.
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
  const diglings = async () => { await pause(300);   // fin d'un éventuel retour d'historique
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(700);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); switchView("collection"); _setCollectionTab("creatures", { focus: true }); });
      if (await page.waitForSelector('.cr-pane [data-disc-node="cre:adventures"]', { timeout: 5000 }).catch(() => null)) break;
    }
  };
  const open = async () => { await page.locator('[data-disc-node="cre:adventures"]').first().click(); await page.waitForSelector(`${M} .dst-tabs, ${M} .xpl-found, ${M} .xpl-run`); await pause(200); };
  // Fenêtre Exploration (#253) : onglets, choix d'un Digling, confirmation, puis le détail de la sortie
  const tab = async k => { await page.locator(`[data-k="tab-${k}"]`).click(); await pause(150); };
  const leave = async (dig = '.dst-dig:not(.is-off)') => { await tab('adv'); await page.locator('.xpl-go').click(); await page.locator(dig).last().click(); const id = await page.evaluate(() => document.querySelector('.dst-dig.is-on').dataset.k.slice(4)); await page.locator('[data-k="send"]').dblclick().catch(() => {}); await page.waitForSelector('.dst-runs'); await pause(300); await page.locator(`[data-k="run-${id}"]`).click(); await page.waitForSelector('.xpl-run'); return id; };
  const detail = async () => { await tab('runs'); await page.locator('.dst-run').first().click(); await page.waitForSelector('.xpl-run'); };
  /** Sortie en cours avancée de `ms` : base de test seulement, le verrou « figée au départ » est remis aussitôt. */
  const shift = ms => { const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'trg_creature_expl_frozen'").get().sql; db.transaction(() => { db.exec('DROP TRIGGER trg_creature_expl_frozen'); db.prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE user_id = ? AND status = 'away'").run(ms, ms, uid); db.exec(t); })(); };
  const rest = () => db.prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE owner_id = ?').run(uid);
  const runs = () => db.prepare('SELECT * FROM creature_explorations WHERE user_id = ? ORDER BY id').all(uid);
  const wake = async () => { await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pause(500); };
  const digling = sp => { const uuid = crypto.randomUUID(); db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{"hp":90,"atk":9,"def":9,"shield":9,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(uuid, crypto.randomUUID(), sp, crypto.randomInt(1e8), uid, uid); return uuid; };

  await page.goto(BASE + '/');
  const NAME = `a188${PART}${Date.now() % 1e5}`, st = await page.evaluate(async name => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.test`, password: 'Motdepasse188!' }) })).status, NAME);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(NAME).id;
  for (const k of ['inventory', 'village', 'creatures']) db.prepare("INSERT INTO preview_features (feature_key, mode) VALUES (?, 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'").run(k);
  check('aventures ouvertes à tous au démarrage', db.prepare("SELECT mode FROM preview_features WHERE feature_key = 'adventures'").get()?.mode === 'public');
  if (PART === 'parcours') {
    const moss = digling('mousselin'); digling('lithor');
    await diglings(); const t = await page.locator('[data-disc-node="cre:adventures"]').getAttribute('aria-label');
    check('entrée : 2/10 lieux, sans jargon', /2\/10/.test(t) && !/TEST|BÊTA|gratuit/i.test(t), t); await page.evaluate(() => document.querySelector('[data-disc-node="cre:adventures"]').scrollIntoView({ block: 'center' })); await shots('entree');
    await open(); await tab('adv'); check('fenêtre : durée et énergie, deux lieux connus, huit mystères', /2 h · ⚡40/.test(await text()) && await page.locator('.xpl-grid button').count() === 2 && await page.locator('.xpl-tilep.is-unknown').count() === 8, (await text()).slice(0, 200));
    check('fenêtre : aucun mot de développement', !/\b(bêta|test|recette|pilote)\b/i.test(await text())); await shots('depart', '.xpl-go');
    const pick = await leave();
    check('double clic : une aventure, un débit', runs().length === 1 && runs()[0].kind === 'adventure' && db.prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(pick).stamina === 60);
    check('en route vers l\'inconnu', /En route vers l'inconnu[^]*Retour dans/.test(await text())); check('aucun indice sur le lieu', !new RegExp(runs()[0].zone_id).test(await page.evaluate(() => document.documentElement.outerHTML)));
    await shots('en-route');
    await diglings(); check('F5 : retour annoncé sur l\'entrée', /Retour dans/.test(await page.locator('[data-disc-node="cre:adventures"]').getAttribute('aria-label')));
    check('fiche : aventure suivie, sans destination', await page.evaluate(() => /En découverte[^]*Nouveau lieu/.test(document.querySelector(".cr-pane").innerText)) && !new RegExp(runs()[0].zone_id).test(await page.evaluate(() => document.documentElement.outerHTML)));
    await open(); await detail(); shift(100 * MIN); await wake(); check('sur le retour', /chemin du retour/.test(await text()));
    shift(20 * MIN - 1500); await wake(); await page.waitForSelector('.xpl-run .wc-go'); await shots('rentre', '.xpl-run .wc-go'); await page.locator('.xpl-run .wc-go').dblclick().catch(() => {});
    await page.waitForSelector('.xpl-found'); await pause(1700); check('lieu découvert illustré', /Nouveau lieu découvert/.test(await text())); await shots('decouverte', '.xpl-found .wc-go');
    await page.goBack(); await pause(400); check('Retour du téléphone ferme la fenêtre, pas le jeu', await page.locator(M).count() === 0 && await page.locator('[data-disc-node="cre:adventures"]').isVisible());
    await diglings(); check('non lue : encore annoncée', /Nouveau lieu découvert/.test(await page.locator('[data-disc-node="cre:adventures"]').getAttribute('aria-label'))); await open(); check('non lue : fenêtre toujours là', await page.locator('.xpl-found').count() === 1);
    await page.locator('.xpl-found .wc-go').click(); await page.waitForSelector('.dst-loot');
    const place = db.prepare("SELECT * FROM adventure_places WHERE scope = 'real' AND user_id = ?").get(uid);
    check('lue : fiche du nouveau lieu', await page.locator('.dst-hero').count() === 1 && await page.locator('.dst-loot img').count() > 0); await shots('lieu', '.dst-choose');
    await page.locator('.dst-choose').click(); await page.locator('.dst-dig:not(.is-off)').first().click(); await page.locator('[data-k="send"]').click(); await page.waitForSelector('.dst-runs'); await page.locator('[data-k="back"]').click(); await tab('adv'); check('lue : 3/10', !!place.seen_ms && /3\/10/.test(await text()) && await page.locator('.xpl-grid button').count() === 3);
    await detail(); check('expédition de 30 min dans le lieu découvert', runs()[1].kind === 'expedition' && runs()[1].zone_id === place.place_id && runs()[1].ends_ms - runs()[1].started_ms === 30 * MIN);
    shift(31 * MIN); await wake(); await page.waitForSelector('.xpl-run .wc-go'); await page.locator('.xpl-run .wc-go').dblclick().catch(() => {}); await page.waitForSelector('#trips-recap .trp-one'); await pause(500);
    check('butin réel rangé dans l\'inventaire', /rangé dans ton inventaire/.test(await page.innerText('#trips-recap')) && db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'bois'").get(uid)?.qty >= 2); await shots('butin'); await page.click('#trips-recap [data-k="main"]'); await page.waitForSelector('#trips-recap', { state: 'detached' });
    await page.keyboard.press('Escape'); await pause(300); check('Échap ferme', await page.locator(M).count() === 0);
    rest(); await diglings(); await page.locator('.dgc').first().click(); await page.locator('.xpl-short').first().scrollIntoViewIfNeeded(); await shots('fiche'); await page.locator('.xpl-short').first().click(); await page.waitForSelector('.dst-with'); check('fiche : ce Digling est choisi', /^Envoyer /.test(await page.locator('.xpl-go').innerText()));
    // Essai rapide : aventure, expédition, alchimie, chronométré
    const t0 = Date.now(), T = '#trial-adventure-modal', before = JSON.stringify([runs(), db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid)]);
    await page.locator('[data-k="trial"]').click(); await page.waitForSelector(`${T} .wc-go`); await page.screenshot({ path: `${SHOTS}/aventure188-essai-390.png` });
    for (let i = 0; i < 5; i++) { await page.locator(`${T} [data-k="main"]`).waitFor({ timeout: 40000 }); await page.waitForFunction(m => !document.querySelector(`${m} [data-k="main"]`).disabled, T); await page.locator(`${T} [data-k="main"]`).click(); await pause(700); if (i === 1) await page.screenshot({ path: `${SHOTS}/aventure188-essai-lieu-390.png` }); }
    await page.waitForFunction(m => /fait avec ta récolte/.test(document.querySelector(m).innerText), T, { timeout: 5000 }).catch(() => {});
    check('essai rapide : catalyseur fabriqué en moins de 60 s', /fait avec ta récolte/.test(await page.locator(T).innerText()) && Date.now() - t0 < 60000, `${Math.round((Date.now() - t0) / 1000)} s`); await page.screenshot({ path: `${SHOTS}/aventure188-essai-fin-390.png` });
    check('essai rapide : rien de réel', JSON.stringify([runs(), db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid)]) === before);
    await page.emulateMedia({ reducedMotion: 'reduce' }); rest(); await diglings(); await open(); await leave();
    check('mouvement réduit : aucune animation', await page.evaluate(m => [...document.querySelectorAll(`${m} *`)].every(e => getComputedStyle(e).animationName === 'none'), M) && moss.length === 36);
  } else {
    const D = require('../../server/adventureData'), secret = D.PLACES.map(p => p.id);
    const found = id => db.prepare("INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, run_uuid, seen_ms) VALUES ('real', ?, ?, ?, 'e2e', 1)").run(uid, id, Date.now());
    await page.evaluate(() => DigAdventures.open()); await page.waitForSelector(`${M} .dst-tabs`); await tab('adv'); await page.waitForSelector(`${M} .xpl-none`); check('sans Digling : œuf expliqué, aucun départ', await page.locator('.xpl-go').count() === 0); await shots('aucun'); await page.keyboard.press('Escape');
    digling('givrelutin'); await diglings(); await open(); const free = await page.locator('.dst-card:not(.is-world)').count(); await tab('adv'); check('Niviko : aventure et expéditions comme les autres (#229)', free === 2 && await page.locator('.xpl-go').isEnabled()); await shots('niviko', '.xpl-go'); await page.keyboard.press('Escape');
    digling('mousselin'); secret.slice(0, 7).forEach(found); await pause(300); await diglings(); await open(); await leave(); await page.locator('[data-k="back"]').click();
    check('dernier lieu réservé : 9/10', /9\/10/.test(await text()) && runs()[0].zone_id === secret[7]);
    check('second Digling : derniers lieux déjà visés', /déjà les derniers lieux/.test(await text()) && await page.locator('.xpl-go').count() === 0);
    shift(121 * MIN); await diglings(); await open(); await detail(); await page.locator('.xpl-run .wc-go').click(); await page.waitForSelector('.xpl-found'); await page.locator('.xpl-found .wc-go').click(); await page.waitForSelector('.dst-hero'); await page.locator('[data-k="back"]').click(); await tab('adv'); rest(); await wake();
    check('tout est découvert', /Tous les lieux sont découverts/.test(await text()) && /10\/10/.test(await text())); await shots('complet');
    const moss = db.prepare("SELECT uuid FROM creatures WHERE owner_id = ? AND species_id = 'mousselin'").get(uid).uuid, n = runs().length;
    const refus = await page.evaluate(async id => { const r = await fetch('/api/adventures/depart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creatureUuid: id, requestId: 'refus188refus188' }) }); return [r.status, (await r.json()).code]; }, moss);
    check('refus serveur sans sortie ni débit', refus.join() === '409,all_discovered' && runs().length === n && db.prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(moss).stamina === 100, refus.join());
    check('panel : refusé au joueur', await page.evaluate(async () => (await fetch('/api/admin/adventures')).status) >= 401);
    const adm = async body => (await fetch(`${BASE}/api/admin/adventures`, { method: 'PUT', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) })).status;
    check('panel : lieu fermé', await adm({ closed: ['verger_oublie'] }) === 200); await diglings(); await open(); await page.locator('[data-k="place-verger_oublie"]').click(); await page.waitForSelector('.dst-loot');
    check('lieu fermé : conservé, expédition suspendue', /Verger oublié[^]*Fermé pour le moment/.test(await text()) && await page.locator('.dst-choose').count() === 0); await page.keyboard.press('Escape'); await adm({ closed: [] });
    // Fiche : dix lieux en grille, un seul détaillé
    await page.keyboard.press('Escape'); await diglings(); await page.locator('.dgc').last().click(); await page.waitForSelector('.dgs'); check('fiche : dix lieux compacts, un détail', await page.locator('.crx-pick').first().locator('button').count() === 10); await page.locator('.crx-pick button').nth(7).click(); await pause(200); await page.locator('.crx-pick').first().scrollIntoViewIfNeeded(); await shots('fiche-lieux');
    // Village : cultures découvertes et recette naturelle
    db.prepare("INSERT OR IGNORE INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT OR IGNORE INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [ty, x, y, w] of [['maison', 12, 12, 4], ['alchimie', 16, 12, 2], ['puits', 18, 12, 1]]) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, '2026-01-01')").run(uid, ty, x, y, w, w);
    for (const [k, q] of [['pomme', 4], ['charbon', 4], ['graine_pommier', 1]]) db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET qty = excluded.qty").run(uid, k, q);
    await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(600);
    const v = await page.evaluate(async () => (await (await fetch('/api/village')).json())); const vv = v.village || v; check('cultures : six plantes de plus', vv.crops && vv.crops.plants.length === 9, String(vv.crops && vv.crops.plants.length)); check('alchimie : recettes naturelles connues', vv.alchemy && vv.alchemy.items.every(i => i.natural));
    await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(700); await page.evaluate(() => DigVillage.goTo('alchimie')); await pause(700);
    if (await page.locator('.vil-alch-kind:not(.vil-alch-tabs)').count()) {
      await page.locator('.vil-alch-kind:not(.vil-alch-tabs) button').nth(1).click(); await pause(200); check('alchimie : recette au choix', await page.locator('.vil-alch-kind:not(.vil-alch-tabs) .is-on').first().innerText() === 'Naturelle'); check('alchimie : ingrédient illustré et nommé', await page.locator('.vil-line[data-mat="pomme"] img').count() === 1 && /Pomme sauvage/.test(await page.locator('.vil-line[data-mat="pomme"]').innerText())); await shots('alchimie');
      await page.locator('.vil-alch-go').first().click(); await pause(200); await page.locator('.vil-btn-primary', { hasText: 'Confirmer' }).last().click(); await pause(700);
      check('alchimie : catalyseur fabriqué sans gemme', db.prepare("SELECT qty FROM alchemy_stock WHERE user_id = ? AND item = 'catalyst_1'").get(uid)?.qty === 1 && db.prepare("SELECT qty FROM inventory_stock WHERE user_id = ? AND item = 'pomme'").get(uid).qty === 2);
    } else check('alchimie : écran ouvert', false, (await page.evaluate(() => Object.keys(DigVillage).join())).slice(0, 300));
    await page.setViewportSize({ width: 320, height: 640 });
    for (const [l, re] of Object.entries({ en: /Go on an adventure[^]*Every place has been discovered[^]*Forgotten orchard/, nl: /Op avontuur gaan[^]*Alle plekken zijn ontdekt[^]*Vergeten boomgaard/, es: /Ir de aventura[^]*Todos los lugares están descubiertos[^]*Huerto olvidado/ })) {
      await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await diglings(); await open(); await tab('adv');
      check(`langue ${l}`, re.test(await text()) && await page.evaluate(m => { const x = document.querySelector(m); return x.scrollWidth <= x.clientWidth + 1; }, M), (await text()).slice(0, 200)); await page.screenshot({ path: `${SHOTS}/aventure188-${l}-320.png` });
    }
    const ap = await browser.newPage({ viewport: { width: 1280, height: 900 } }); ap.on('pageerror', e => errors.push('admin ' + e.message));
    await ap.goto(BASE + '/admin/#creatures/adventures'); await ap.fill('#secret-input', process.env.DIG_E2E_ADMIN); await ap.click('#secret-btn'); await ap.waitForSelector('#adva-places tr', { state: 'attached' }); await pause(500);
    if (!(await ap.locator('#adva-card').isVisible())) { await ap.evaluate(() => { location.hash = '#creatures/adventures'; }); await pause(700); }
    check('panel : huit lieux, trois réglages, dernières aventures', await ap.locator('#adva-card').isVisible() && await ap.locator('#adva-places tr').count() === 8 && await ap.locator('#adva-rules input').count() === 3 && await ap.locator('#adva-recent tr').count() > 0);
    await ap.locator('#adva-rules input').first().fill('90'); await ap.click('#adva-save'); await pause(500); check('panel : durée enregistrée', JSON.parse(db.prepare('SELECT data FROM adventure_settings').get().data).adventureMinutes === 90); await adm({ adventureMinutes: 120 });
    await ap.screenshot({ path: `${SHOTS}/aventure188-panel.png` });
    await ap.evaluate(() => { location.hash = '#village/alchemy'; }); await pause(700); check('panel : recettes naturelles modifiables', await ap.locator('.alc-natural').count() === 3 && /pomme/.test(await ap.locator('.alc-natural').first().inputValue())); await ap.click('#alc-save'); await pause(400); check('panel : enregistrer sans changement', /Aucun changement/.test(await ap.locator('#alc-msg').innerText()), await ap.locator('#alc-msg').innerText());
  }
  check('aucune erreur JavaScript ni image absente', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${PART} : ${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
