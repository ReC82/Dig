/**
 * Parcours Chromium réel #175 : publication compacte, cartes manquantes d'abord, bascule « cartes que j'ai », échange conclu
 * entre deux comptes. Serveur de TEST seulement, base neuve :
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/trades-compact-175.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const SIZES = [[320, 640, '320'], [1280, 900, 'pc'], [390, 844, '390']];
let ok = 0, ko = 0;
const check = (n, c, x = '') => { c ? ok++ : ko++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${!c && x !== '' ? ` — ${x}` : ''}`); };

(async () => {
  const db = new Database(DBF);
  const NOV = 'novembre_histoire_2026', DEC = 'noel_2026';
  const items = e => db.prepare('SELECT id FROM monthly_event_items WHERE event_id = ? AND enabled = 1 AND proposal = 0 ORDER BY sort, id').all(e).map(r => r.id);
  db.prepare("UPDATE monthly_events SET status = 'scheduled', audience = 'public', starts_at = ?, ends_at = ? WHERE id = ?").run('2026-11-30T23:01:00Z', new Date(Date.now() + 5 * 864e5).toISOString(), DEC);
  db.prepare("UPDATE monthly_events SET status = 'scheduled', audience = 'public', starts_at = '2026-10-31T23:01:00Z', ends_at = '2026-11-30T23:00:00Z' WHERE id = ?").run(NOV);
  db.prepare('UPDATE monthly_event_items SET proposal = 0 WHERE event_id = ?').run(DEC);
  const dec = items(DEC), nov = items(NOV);
  const have = (uid, e, id, extra = 0) => {
    db.prepare('INSERT OR IGNORE INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)').run(uid, e, id, new Date().toISOString());
    for (let i = 0; i < extra; i++) db.prepare("INSERT INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since) VALUES (?,?,?,'duplicate',?,?,?,?)").run(e, id, uid, `e2e:${uid}:${id}:${i}`, uid, new Date().toISOString(), new Date().toISOString());
  };
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const player = async name => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const r = await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    check(`${name} : inscription`, r.status() === 200, r.status());
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
    db.prepare("UPDATE users SET created_at = datetime('now', '-30 days') WHERE id = ?").run(uid);
    db.prepare("INSERT OR REPLACE INTO player_depth_tracking (user_id, season_id, accepted_depth, updated_ms) VALUES (?, (SELECT id FROM seasons WHERE status = 'active' LIMIT 1), 1000, ?)").run(uid, Date.now());
    db.prepare('INSERT OR REPLACE INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, 1000)').run(uid, 'blocks:pierre');
    const open = async (tab = true) => {
      await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
      await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap, #find-discovery, .toast, #toast-container, .achievement-toast { display: none !important; }' });
      await page.waitForFunction(() => !document.getElementById('coll-tab-trades').hidden);
      await page.click('.nav-btn[data-view="collection"]');
      if (tab) { await page.click('#coll-tab-trades'); await page.waitForSelector('.trd-publish, .trd-filters'); }
    };
    return { ctx, page, uid, open };
  };
  const inView = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return 'absent'; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && (h === e || e.contains(h)) ? true : `${r.top}-${r.bottom}/${innerHeight} ${h && h.className}`; }, sel);
  const wide = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  // A : même situation que le propriétaire (seul détenteur de doubles) ; B : partenaire ; D : compte complet
  const A = await player('owner175'), B = await player('peer175'), D = await player('full175');
  dec.slice(0, 28).forEach((id, i) => have(A.uid, DEC, id, i === 17 ? 2 : i === 5 ? 1 : 0)); nov.slice(0, 9).forEach(id => have(A.uid, NOV, id));
  dec.forEach((id, i) => have(D.uid, DEC, id, i === 0 ? 1 : 0)); nov.forEach(id => have(D.uid, NOV, id));
  const p = A.page;
  await A.open();
  const elig = await p.evaluate(() => fetch('/api/souvenirs/trades').then(r => r.json()));
  check('éligible', elig.eligibility.ok, JSON.stringify(elig.eligibility));
  await p.click('.trd-publish');
  check('étape 1 : seulement mes doubles', await p.locator('.trd-flow .trd-pick-btn').count() === 2);
  await p.locator('.trd-flow .trd-pick-btn').first().click();
  check('double choisi replié avec Modifier, une seule fois', await p.locator('.trd-chosen').count() === 1 && await p.locator('.trd-selbar').count() === 0);
  const missing = dec.length - 28 + nov.length - 9;
  check(`cartes manquantes seules par défaut (${missing})`, await p.locator('.trd-get .trd-pick-btn').count() === missing, await p.locator('.trd-get .trd-pick-btn').count());
  check('identité masquée', !(await p.locator('.trd-get img').count()) && /Carte n° \d+/.test(await p.locator('.trd-get .trd-name').first().textContent()));
  check('aucun double : expliqué', /Aucun joueur/.test(await p.locator('.trd-get').textContent()));
  const tg = p.locator('.trd-owned-toggle');
  check('bascule unique, intitulé Afficher', await tg.count() === 1 && /^Afficher/.test(await tg.textContent()));
  for (const [w, h, tag] of SIZES) { await p.setViewportSize({ width: w, height: h }); await p.screenshot({ path: `${SHOTS}/175-manquantes-${tag}.png` }); check(`${tag} : liste sans débordement`, await wide(p)); }
  await tg.click();
  check('affichées : Masquer + groupe possédées', /^Masquer/.test(await tg.textContent()) && await tg.getAttribute('aria-expanded') === 'true' && await p.locator('.trd-get .trd-pick-btn').count() === dec.length + nov.length - 1);
  check('focus gardé sur la bascule', await p.evaluate(() => document.activeElement.classList.contains('trd-owned-toggle')));
  await p.screenshot({ path: `${SHOTS}/175-possedees-390.png` });
  // Une carte possédée choisie n'est pas perdue quand on masque
  await p.locator('.trd-get .trd-pick').nth(1).locator('.trd-pick-btn').first().click();
  await p.locator('[data-trd-edit="get"]').click();
  await tg.click();
  check('masquées : la carte choisie reste affichée', /^Afficher/.test(await tg.textContent()) && await p.locator('.trd-chosen[data-trd-side="get"]').count() === 1);
  await p.locator('[data-trd-edit="get"]').click();
  check('« Garder ce choix » → aperçu', await p.locator('.trd-preview').count() === 1);
  await p.locator('[data-trd-edit="get"]').click();
  // Recherche et mois
  await p.fill('.trd-find', '20'); check('recherche par numéro', await p.locator('.trd-get .trd-pick-btn').count() === 1, await p.locator('.trd-get .trd-pick-btn').count());
  await p.fill('.trd-find', 'zzz'); check('recherche vide expliquée', /Aucune carte ne correspond/.test(await p.locator('.trd-get').textContent()));
  await p.fill('.trd-find', ''); await p.selectOption('.trd-month', '2026-12');
  check('filtre par mois', await p.locator('.trd-get .trd-pick-btn').count() === dec.length - 28);
  await p.locator('.trd-get .trd-pick-btn').first().click();
  for (const [w, h, tag] of SIZES) {
    await p.setViewportSize({ width: w, height: h });
    await p.locator('[data-trd-edit="get"]').click(); await p.locator('.trd-get .trd-pick-btn').first().click();   // vrai geste : la saisie se recale
    await p.screenshot({ path: `${SHOTS}/175-apercu-${tag}.png` });
    const v = await inView(p, '.trd-send');
    check(`${tag} : résumé non couvert par le bouton`, await p.evaluate(() => { const b = document.querySelector('.trd-send').getBoundingClientRect(); return document.querySelector('.trd-flow .trd-why').getBoundingClientRect().bottom <= b.top + 1; }));
    check(`${tag} : confirmation visible sans défiler`, v === true, v); check(`${tag} : titre et Annuler visibles`, await inView(p, '.trd-flow-head .mon-cancel') === true); check(`${tag} : aperçu sans débordement`, await wide(p));
  }
  check('carte masquée dans l\'aperçu', await p.locator('.trd-preview .dc-back').count() === 1);
  for (const l of ['en', 'nl', 'es', 'fr']) { await p.evaluate(x => I18n.setLang(x), l); await p.setViewportSize({ width: 320, height: 640 }); check(`${l} 320 : sans débordement`, await wide(p)); if (l !== 'fr') await p.screenshot({ path: `${SHOTS}/175-apercu-${l}-320.png` }); }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('.trd-send'); await p.waitForSelector('.trd-trade');
  check('publiée : visible dans Envoyées, masquée', /Carte n° \d+ \(décembre 2026\)/.test(await p.locator('.trd-trade').first().textContent()), await p.locator('.trd-trade').first().textContent());
  await p.screenshot({ path: `${SHOTS}/175-envoyees-390.png` });
  await p.locator('.trd-trade .mon-cancel').first().click(); await p.waitForFunction(() => !document.querySelector('.trd-trade'));
  check('annulation : réservation libérée', db.prepare('SELECT COUNT(*) n FROM souvenir_copies WHERE trade_id IS NOT NULL').get().n === 0);

  // B trouve deux exemplaires d'une carte manquante de A : disponible, privé, puis offre publique conclue
  have(B.uid, DEC, dec[29], 1); have(B.uid, DEC, dec[0], 1);
  await A.open(); await p.click('[data-trd-tab="new"]'); await p.waitForSelector('.trd-sug .mon-chip');
  await p.locator('.trd-sug .trd-player', { hasText: 'peer175' }).locator('.mon-chip').click(); await p.waitForSelector('.trd-flow');
  await p.locator('.trd-flow .trd-pick-btn').first().click();
  check('privé : seulement son double qui me manque', await p.locator('.trd-get .trd-pick-btn').count() === 1);
  await p.locator('.trd-owned-toggle').click(); check('privé : bascule', await p.locator('.trd-get .trd-pick-btn').count() === 2);
  await p.locator('.trd-get .trd-pick-btn').first().click(); await p.screenshot({ path: `${SHOTS}/175-prive-390.png` });
  check('privé : confirmation visible', await inView(p, '.trd-send') === true);
  await p.goBack(); check('Retour : saisie fermée, rien envoyé', await p.locator('.trd-flow').count() === 0 && db.prepare("SELECT COUNT(*) n FROM souvenir_trades WHERE status = 'pending'").get().n === 0);
  // Depuis la grille : double présélectionné
  await A.open(false); await p.click('#coll-tab-events'); await p.waitForSelector('.find-trade'); await p.locator('.find-trade').first().click();
  await p.waitForSelector('.trd-publish'); await p.screenshot({ path: `${SHOTS}/175-grille-390.png` }); await p.click('.trd-publish');
  check('depuis la grille : directement les cartes recherchées', await p.locator('.trd-chosen[data-trd-side="give"]').count() === 1 && await p.locator('.trd-get').count() === 1 && await p.locator('.trd-back').count() === 1);
  check('disponible en tête', /Double disponible/.test(await p.locator('.trd-get .trd-pick-btn').first().textContent()));
  await p.locator('.trd-get .trd-pick-btn').first().click(); await p.click('.trd-send'); await p.waitForSelector('.trd-trade');
  await B.open(); await B.page.waitForSelector('.trd-offer'); await B.page.locator('.trd-offer .btn-primary').click(); await B.page.screenshot({ path: `${SHOTS}/175-accepter-390.png` });
  await B.page.locator('.trd-confirm .btn-primary').click(); await B.page.waitForFunction(() => /conclu/.test(document.querySelector('#trades-panel .mon-msg')?.textContent || ''));
  check('échange conclu entre deux comptes', db.prepare('SELECT user_id FROM souvenir_copies WHERE item_id = ?').get(dec[29]).user_id === A.uid && db.prepare("SELECT status FROM souvenir_trades ORDER BY id DESC").get().status === 'completed');
  // Compte complet
  await D.open(); await D.page.click('.trd-publish'); await D.page.locator('.trd-flow .trd-pick-btn').first().click();
  check('complet : expliqué, bascule en tête', /toutes les cartes parues/.test(await D.page.locator('.trd-get').textContent()) && await D.page.locator('.trd-get .trd-pick-btn').count() === 0 && await D.page.locator('.trd-owned-toggle').count() === 1);
  await D.page.screenshot({ path: `${SHOTS}/175-complet-390.png` });
  check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(`\n${ok} OK, ${ko} FAIL`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
