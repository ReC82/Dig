/**
 * Parcours Chromium réel #196 — bouton Retour (historique du navigateur) dans tout le jeu, émulation mobile 390 puis PC 1280.
 * `page.goBack()` = retour demandé par le navigateur (même événement popstate que le bouton ou le geste Android) ; ce n'est
 * PAS un essai sur un téléphone physique. Serveur de TEST seulement, base neuve :
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/back-nav-196.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
// Chromium complet ou « headless shell », selon ce qui est installé
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) }).then(r => r.status);

async function player(browser, db, name, opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { if (!location.protocol.startsWith('http')) return; localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); });
  const reg = await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
  check(`${name} : inscription`, reg.status() === 200);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  const up = db.prepare("INSERT INTO inventory_stock (user_id, item, qty, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty");
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'minerai_or']) up.run(uid, it, 5000);
  const ready = async () => {
    await page.waitForSelector('#block-name:not(:empty)');
    await pause(1500);
    // Fenêtres d'accueil éventuelles : fermées par leur propre bouton
    for (let i = 0; i < 6; i++) {
      let b = null;
      for (const sel of ['#pvp-intro .pvp-btn-outline', '#btn-wn-later', '#btn-discovery-close']) if (!b && await page.locator(`${sel}:visible`).count()) b = page.locator(sel);
      if (!b) break;
      await b.click({ timeout: 5000 }); await pause(1000);
    }
  };
  await page.goto(BASE + '/');
  await ready();
  const view = () => page.evaluate(() => document.querySelector('.view:not(.hidden)').id.slice(5));
  const pos = () => page.evaluate(() => DigBack._pos());
  const dbg = () => page.evaluate(() => JSON.stringify({ pos: DigBack._pos(), layers: _backLayers().map(l => l.id), nav: _navTab(), vb: _villageBack }));
  const back = async () => { await page.goBack({ timeout: 5000 }).catch(() => null); await pause(450); };
  const open = async sel => { await page.locator(sel).first().click({ timeout: 8000 }); await pause(700); };
  return { ctx, page, errors, dbg, uid, ready, view, pos, back, open };
}

(async () => {
  for (const k of ['inventory', 'village']) { const st = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'e2e #196' }); check(`drapeau ${k}`, st === 200, String(st)); }
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const P = await player(browser, db, 'retour196', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const { page, view, pos, back, open, dbg } = P;
  await page.evaluate(async () => { GameState.coinsCents = 2_000_000_000; GameState.relicFragments = 50; renderStats(); Save.save(); await _syncToCloud(); });
  for (const [p, b] of [['/api/village/land', {}], ['/api/village/build', { type: 'maison', x: 12, y: 12 }]]) {
    const r = await page.evaluate(async ([p, b]) => { const r = await _villagePay(p, b); return r && r.ok; }, [p, { ...b, requestId: crypto.randomBytes(8).toString('hex') }]);
    check(`préparation ${p}`, r);
  }
  const ins = db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'premiers_pas', 'mousselin', 1, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0)`);
  ins.run(crypto.randomUUID(), crypto.randomUUID(), P.uid, P.uid);
  const hid = await page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.find(b => b.kind === 'house').id);
  const paid = () => page.evaluate(() => GameState.coinsCents);

  // ① Village : cas du propriétaire
  await page.evaluate(() => { window.__same = true; });
  const blk = () => page.evaluate(() => JSON.stringify([Blocks.current.depth, Blocks.current.hp, Blocks.current.seq]));
  const b0 = await blk();
  check('racine : aucune entrée ajoutée', await pos() === 0);
  await open('.nav-btn[data-view="village"]'); await page.waitForSelector('.vil-canvas'); await pause(500);
  check('village ouvert', await view() === 'village' && await pos() === 1);
  await back();
  check('Dig → Village → Retour = Dig, sans rechargement, même bloc', await view() === 'dig' && await page.evaluate(() => window.__same === true) && await blk() === b0, `${b0} / ${await blk()}`);

  await open('.nav-btn[data-view="village"]'); await page.waitForSelector('.vil-canvas'); await pause(500);
  await page.evaluate(id => DigVillage._test.openScreen(id), hid); await page.waitForSelector('.vil-sec-dig .vil-dig-tile'); await pause(500);
  await open('.vil-sec-dig .vil-dig-tile'); await page.waitForSelector('.crm-row');
  await open('.crm-row'); await page.waitForSelector('.vil-diglings .cr-creature');
  check('Village → Maison → Mes Diglings → fiche : 4 niveaux', await pos() === 4, String(await pos()));
  await page.screenshot({ path: `${SHOTS}/back196-fiche.png` });
  await back(); check('Retour : fiche → liste', await page.locator('.crm-row').count() === 1);
  await back(); check('Retour : liste → maison', await page.locator('.vil-hero').count() === 1 && await page.locator('.crm-row').count() === 0);
  await back(); check('Retour : maison → carte', await page.evaluate(() => DigVillage._test.screen()) === null && await view() === 'village');
  const c0 = await paid();
  await open('.vil-bub-build');
  check('catalogue de construction ouvert', await page.evaluate(() => DigVillage._test.sel()?.kind) === 'catalog');
  await back(); check('Retour : catalogue refermé, village affiché', await page.evaluate(() => DigVillage._test.sel()) === null && await view() === 'village');
  await page.evaluate(id => DigVillage._test.openScreen(id), hid); await pause(400);
  await open('.vil-scr-foot .vil-btn');
  check('déplacement de bâtiment en cours', await page.evaluate(() => DigVillage._test.mode()) === 'move');
  await page.screenshot({ path: `${SHOTS}/back196-placement.png` });
  await back(); check('Retour : placement annulé, rien envoyé', await page.evaluate(() => DigVillage._test.mode()) === 'view' && await view() === 'village' && await paid() === c0);
  await back(); check('Retour : village → Dig', await view() === 'dig' && await pos() === 0);

  // Flèche interne puis Retour : pas de double retour
  await open('.nav-btn[data-view="collection"]'); await open('#coll-tab-inventory');
  await open('.nav-btn[data-view="village"]'); await page.waitForSelector('.vil-canvas'); await pause(400);
  check('Collection → Village : 2 niveaux', await pos() === 2);
  await open('.vil-back');
  check('flèche interne → Collection, onglet Inventaire gardé, une entrée retirée', await view() === 'collection' && await page.getAttribute('#coll-tab-inventory', 'aria-selected') === 'true' && await pos() === 1, `${await view()} ${await pos()}`);

  // ② Collection : fiche, bestiaire, Boutique par-dessus
  await page.evaluate(() => { _setCollectionTab('creatures'); }); await pause(1200);
  await open('.cr-seg-btn:nth-child(2)'); 
  if (await page.locator('.cr-btile').count()) {
    await open('.cr-btile');
    check('fiche du bestiaire : un niveau de plus', await pos() === 2 && await page.locator('.cr-bsheet').count() === 1);
    await back(); check('Retour : fiche → bestiaire', await page.locator('.cr-bgrid').count() === 1 && await view() === 'collection');
  } else results.push('INFO bestiaire vide sur cette base (aucune espèce publiée) : fiche non testée');
  await open('#btn-shop'); check('Boutique par-dessus Collection', await view() === 'shop' && await pos() === 2);
  await back(); check('Retour : Boutique → Collection, même onglet', await view() === 'collection' && await page.getAttribute('#coll-tab-creatures', 'aria-selected') === 'true');
  await open('#coll-tab-week');
  await open('#collection-grid .help-tip-btn');
  check('bulle « ? » : un niveau', await pos() === 2);
  await back(); check('Retour : bulle fermée, Collection affichée', !await page.locator('#help-tip:visible').count() && await view() === 'collection');
  const finds = page.locator('#collection-grid button:not(.help-tip-btn):not(.rar-chip)');
  if (!await finds.count()) results.push('INFO aucune collection de la semaine sur cette base : fiche d\'objet non testée');
  else if (await finds.first().click(), await pause(500), await page.locator('#find-modal:visible').count()) {
    check('fiche d\'objet : un niveau', await pos() === 2);
    await back(); check('Retour : fiche fermée, Collection affichée', !await page.locator('#find-modal:visible').count() && await view() === 'collection' && await pos() === 1);
  } else check('fiche d\'objet ouverte', false, await dbg() + await page.evaluate(() => document.getElementById('collection-grid').innerHTML.slice(0, 900)));
  await back(); check('Retour : Collection → Dig', await view() === 'dig', await dbg());

  // ③ Boutique : achat en cours de saisie annulé, jamais validé
  await open('#btn-shop'); await page.evaluate(() => _openShopTab('bombs')); await pause(1200);
  const buy = page.locator('#view-shop button:visible', { hasText: /^Acheter/ }).first();
  if (await buy.count()) {
    await buy.click(); await pause(500);
    const c1 = await paid();
    check('formulaire d\'achat ouvert', await page.locator('#view-shop [data-nav-back]:visible').count() === 1 && await pos() === 2, await dbg());
    await back(); check('Retour : achat annulé, rien débité, Boutique affichée', await page.locator('#view-shop [data-nav-back]:visible').count() === 0 && await view() === 'shop' && await paid() === c1);
  } else check('bouton Acheter trouvé (rayon bombes)', false);
  await back(); check('Retour : Boutique → Dig', await view() === 'dig');

  // ④ Profil et Saison : niveaux existants repris par le gestionnaire commun
  await open('#btn-account'); await open('#prof-tab-account'); await open('[data-prof-sub="referral"]');
  check('Profil → Compte → Parrainage : 3 niveaux', await pos() === 3);
  await back(); check('Retour : Parrainage → Compte', await page.locator('[data-prof-sub="referral"]').count() === 1);
  await back(); check('Retour : Compte → Aperçu', await page.getAttribute('#prof-tab-overview', 'aria-selected') === 'true');
  await back(); check('Retour : Profil → Dig', await view() === 'dig');
  await open('#btn-season'); await pause(800); await open('#season-tab-history');
  await open('.nav-btn[data-view="daily"]');
  check('changement d\'onglet : entrées de la vue quittée retirées', await pos() === 1);
  await back(); check('Retour : Quotidien → Dig', await view() === 'dig');

  // ⑤ Fenêtres par-dessus le minage
  for (const [btn, modal] of [['#btn-minelog', '#minelog-panel'], ['[data-hud]', '#hud-modal'], ['#btn-news', '#news-panel']]) {
    await open(btn);
    const was = await page.locator(`${modal}:visible`).count();
    await back();
    check(`${modal} : ouvert puis fermé par Retour, jeu affiché`, was === 1 && !await page.locator(`${modal}:visible`).count() && await view() === 'dig' && await pos() === 0);
  }
  await page.evaluate(() => DigHelp.open()); await pause(400); await open('#btn-help-close');
  check('fermé par la croix : plus aucune entrée', await pos() === 0);

  // ⑥ Signalement commencé : la saisie n'est pas perdue
  await page.evaluate(() => { DigBeta.openReport ? DigBeta.openReport() : null; }); await pause(500);
  if (await page.locator('#beta-report-modal').count()) {
    await page.fill('#beta-step', 'texte important'); await back();
    check('signalement commencé : Retour demande confirmation, texte gardé', await page.locator('#beta-confirm:visible').count() === 1 && await page.inputValue('#beta-step') === 'texte important');
    await open('#btn-beta-discard'); check('signalement abandonné : racine', await pos() === 0);
  } else results.push('INFO signalement bêta non ouvrable sur ce serveur');

  // ⑦ Rechargement dans un sous-écran, minage, sortie
  await open('#btn-account'); await open('#prof-tab-account');
  await page.reload(); await P.ready();
  check('rechargement dans un sous-écran : Dig, aucune entrée fantôme', await view() === 'dig' && await pos() === 0 && await page.evaluate(() => !(history.state && history.state.digNav)));
  await page.locator('#block-visual, #block-container').first().click({ force: true, position: { x: 60, y: 60 } }).catch(() => null); await pause(300);
  check('minage : aucune entrée ajoutée', await pos() === 0);
  await back();
  check('racine : Retour quitte le jeu vers la page précédente', page.url() === 'about:blank', page.url());
  check('mobile : aucune erreur JavaScript', P.errors.length === 0, P.errors.join(' | '));
  await P.ctx.close();

  // ⑧ PC : retour / suivant du navigateur, clavier
  const Q = await player(browser, db, 'retour196pc', { viewport: { width: 1280, height: 900 } });
  await Q.open('.nav-btn[data-view="upgrades"]'); await Q.open('#btn-account'); await Q.open('#prof-row-settings');
  check('PC : Améliorations → Profil → Paramètres', await Q.pos() === 3);
  await Q.back(); check('PC : Retour → Profil (#194)', await Q.view() === 'profile');
  await Q.back(); check('PC : Retour → Améliorations', await Q.view() === 'upgrades');
  await Q.back(); check('PC : Retour → Dig', await Q.view() === 'dig');
  await Q.page.goForward({ timeout: 3000 }).catch(() => null); await pause(500);
  check('PC : Suivant sans effet, jeu stable', await Q.view() === 'dig' && await Q.pos() === 0);
  await Q.page.evaluate(() => DigHelp.open()); await pause(400); await Q.page.keyboard.press('Escape'); await pause(400);
  check('PC : Échap ferme et retire l\'entrée', await Q.pos() === 0 && !await Q.page.locator('#help-panel:visible').count());
  await Q.back(); check('PC : racine → page précédente', Q.page.url() === 'about:blank');
  check('PC : aucune erreur JavaScript', Q.errors.length === 0, Q.errors.join(' | '));
  await browser.close();
})().catch(e => { results.push('FAIL exception ' + e.stack); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
