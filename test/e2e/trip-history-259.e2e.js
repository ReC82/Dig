/**
 * Parcours Chromium réel #259 — retours sur l'écran de minage : pastille, attente pendant une Rage ou un geste, ouverture au calme, « Plus tard », récolte groupée,
 * fiche détaillée (sacoche, niveau, graine), rechargement, second appareil, réseau coupé, historique (Exploration, fiche d'un Digling), filtres, 320 / 390 / PC.
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js     (serveur de TEST)
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/trip-history-259.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`, EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const RUN = Date.now() % 1e6, out = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms)), check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ' — ' + JSON.stringify(x) : ''}`);
const P = { mode: 'normal', durationMinutes: 30, staminaCost: 10, rewards: [{ item: 'bois', min: 2, max: 4 }], rev: 3, level: 4, load: 5, xp: 5, build: { chancePct: 100, items: [{ item: 'pierre', min: 1, max: 2 }] }, forage: { diet: 'omnivore', items: [], seeds: [], seedChancePct: 0 },
  yield: [{ id: 'sacoche_recolte', pct: 0, gear: 1, items: ['bois'], qty: 1, load: 2, flat: { bois: 1 } }, { id: 'poche_graines', pct: 0, gear: 2, items: ['graine_ble'], qty: 1, chance: 25, load: 3 }, { id: 'niveau', pct: 0, level: 4, flat: { bois: 1 } }] };

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); const browser = await chromium.launch({ executablePath: EXE });
  const device = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-recap, #discovery-modal, #install-card { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /trips|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { p, ready: async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); },
      shot: n => p.screenshot({ path: `${SHOTS}/259-${w}-${lang}-${n}.png` }),
      fits: async (n, box) => { const r = await p.evaluate(b => { const x = document.querySelector(b); if (!x) return ['absent']; return [...(document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? ['page déborde'] : []), ...[...x.querySelectorAll('*')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && !/SELECT|OPTION/.test(e.tagName) && !e.matches('.wc-head') && getComputedStyle(e).display !== 'inline').map(e => e.className), ...[...x.querySelectorAll('button, summary, select')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => `petit ${e.className}`), ...[...x.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src)]; }, box); check(`${w} ${lang} ${n} : tient, touches ≥ 44 px`, !r.length, r); } };
  };
  const auth = (p, u, route) => p.evaluate(([u, r]) => fetch(r, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.status), [u, route]);
  const account = async (d, tag) => { const user = `e259${tag}${RUN}`; await d.p.goto(BASE); let st = await auth(d.p, user, '/api/register'); if (st === 500) { await pause(800); st = await auth(d.p, user, '/api/register'); /* base de test verrouillée par la seconde connexion de ce parcours */ } if (st >= 400) throw new Error(`inscription ${tag} : ${st}`); return { user, uid: db.prepare('SELECT id FROM users WHERE username = ?').get(user).id }; };
  let serial = 50_000 + RUN % 10_000;
  const digling = (uid, species) => { const uuid = crypto.randomUUID(), egg = crypto.randomUUID(), n = ++serial;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', ?, ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, species, n, uid, uid, uuid);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp) VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{\"hp\":100,\"atk\":8,\"def\":18,\"shield\":14,\"speed\":9}', '{\"active\":[],\"passive\":[]}', 100, 100, 0, 4, 90)").run(uuid, egg, species, n, uid, uid); return uuid; };
  const back = (uid, cu, loot, o = {}) => { const now = Date.now(), end = now + (o.inMs ?? -1000); db.prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, ?, ?, ?, ?, 10, ?, ?)").run(crypto.randomUUID(), uid, cu, o.kind || 'expedition', o.zone || 'lisiere', end - 1_800_000, end, JSON.stringify(loot), JSON.stringify(o.params || P)); };
  const stock = (uid, i) => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
  const M = '#trips-recap', H = '#trips-history';

  const full = async () => {
    const d = await device(390, 844, 'fr'), { p } = d, { user, uid } = await account(d, 'a'), a = digling(uid, 'mousselin'), b = digling(uid, 'lithor');
    // Retour pendant le minage : la pastille d'abord, jamais la fenêtre au milieu d'un geste
    back(uid, a, { bois: 5, pierre: 2 }, { inMs: 5000 }); await d.ready(); check('avant le retour : ni pastille ni fenêtre', await p.locator('#trips-chip:visible').count() === 0 && await p.locator(M).count() === 0);
    const hits = setInterval(() => p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))).catch(() => {}), 700);
    await p.waitForSelector('#trips-chip:visible'); await pause(4500); check('minage en cours : pastille « Butin prêt », aucune fenêtre', /Butin prêt/.test(await p.locator('#trips-chip').innerText()) && await p.locator(M).count() === 0); await d.shot('pastille');
    await p.evaluate(() => { window.__r = DigRage.isActive; DigRage.isActive = () => true; }); clearInterval(hits); await pause(5000); check('pendant une Rage : toujours aucune fenêtre', await p.locator(M).count() === 0);
    await p.evaluate(() => { DigRage.isActive = window.__r; }); await p.waitForSelector(M); check('au calme : la fiche s\'ouvre seule', /Retour d'expédition/.test(await p.locator(M).innerText())); await pause(500); await d.shot('pret'); await d.fits('butin à récolter', M);
    const t1 = await p.locator(M).innerText(); check('rien n\'est dévoilé ni versé avant la récolte', !/×/.test(t1) && stock(uid, 'bois') === 0, t1);
    await p.locator(`${M} [data-k="later"]`).click(); await pause(5500); check('« Plus tard » : pas de réouverture, pastille gardée', await p.locator(M).count() === 0 && await p.locator('#trips-chip:visible').count() === 1);
    await p.locator('#trips-chip').click(); await p.waitForSelector(M); check('pastille cachée derrière la fenêtre', await p.locator('#trips-chip:visible').count() === 0);
    // Réseau coupé, puis nouvel essai
    await p.route('**/api/trips/collect', r => r.abort()); await p.locator(`${M} [data-k="main"]`).click(); await p.waitForSelector(`${M} .wc-msg:not(.is-empty)`); check('réseau coupé : dit, rien de compté', /Réessaie/.test(await p.locator(`${M} .wc-msg`).innerText()) && stock(uid, 'bois') === 0); await p.unroute('**/api/trips/collect');
    await p.locator(`${M} [data-k="main"]`).click(); await p.waitForSelector(`${M} .trp-loot`); await pause(900); const t2 = (await p.locator(M).innerText()).replace(/\u00a0/g, ' '); await d.shot('recu'); await d.fits('butin reçu', M);
    check('5 bois = 3 trouvés + sacoche + niveau ; sacoche sans effet dite ; XP', /3 trouvé\(s\) · \+1 [^·]*récolte[^·]* · \+1 niveau 4/i.test(t2) && /×5/.test(t2) && /sans effet cette fois/.test(t2) && /\+5 XP/.test(t2), t2); check('inventaire = fiche', stock(uid, 'bois') === 5 && stock(uid, 'pierre') === 2);
    await d.ready(); await p.waitForSelector(M); check('rechargée avant lecture : la fiche revient, sans nouveau crédit', /×5/.test(await p.locator(M).innerText()) && stock(uid, 'bois') === 5);
    await p.goBack(); await pause(500); check('Retour du téléphone : fiche fermée, jeu ouvert', await p.locator(M).count() === 0 && await p.evaluate(() => isViewActive('dig')));
    await pause(600); await d.ready(); await pause(5500); check('lue : plus jamais montrée', await p.locator(M).count() === 0 && await p.locator('#trips-chip:visible').count() === 0);
  };
  const groups = async () => {
    const d = await device(390, 844, 'fr'), { p } = d, { user, uid } = await account(d, 'b'), a = digling(uid, 'mousselin'), b = digling(uid, 'lithor');
    back(uid, a, { bois: 5, pierre: 2 }); await p.evaluate(async () => { const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json()); const r = await post('/api/trips/collect', { requestId: 'e2e259premier' }); await post('/api/trips/seen', { trips: r.trips.map(t => t.uuid) }); }); await d.ready(); await p.evaluate(() => DigCreatures.load());
    // Trois retours ensemble, dont une aventure, depuis Quotidien ; second appareil
    const c2 = digling(uid, 'mousselin'); back(uid, a, { bois: 4, graine_ble: 1 }, { params: { ...P, yield: [] } }); back(uid, b, { bois: 2 }, { params: { mode: 'normal' } }); back(uid, c2, {}, { kind: 'adventure', zone: 'carriere', params: { mode: 'adventure' } });
    await p.evaluate(() => { switchView('daily'); return DigTrips.refresh(); }); await p.waitForSelector(M); check('Quotidien : une seule fenêtre pour trois retours, lieu tu', (await p.locator(`${M} .trp-back li`).count()) === 3 && /Un lieu à découvrir/.test(await p.locator(M).innerText()));
    await d.shot('groupe-pret'); await p.locator(`${M} [data-k="main"]`).click(); await p.waitForSelector(`${M} .trp-one`); await pause(700); const t3 = await p.locator(M).innerText(); await d.shot('groupe'); await d.fits('trois retours', M);
    check('total, une section par Digling, lieu découvert, ancien rapport sans détail', await p.locator(`${M} .trp-one`).count() === 3 && /En tout/i.test(t3) && /Lieu découvert/.test(t3) && /Détail des bonus indisponible/.test(t3), t3);
    const e = await device(390, 844, 'fr'); await e.p.goto(BASE); await auth(e.p, user, '/api/login'); const seen2 = await e.p.evaluate(() => fetch('/api/trips/recap').then(r => r.json())); check('second appareil : même fiche, rien à récolter', seen2.trips.length === 3 && seen2.readyCount === 0);
    await p.locator(`${M} [data-k="hist"]`).click(); await p.waitForSelector(`${H} .trp-row`); await pause(400); check('second appareil : lue partout', (await e.p.evaluate(() => fetch('/api/trips/recap').then(r => r.json()))).trips.length === 0); await e.p.context().close();
    // Historique
    await d.shot('historique'); await d.fits('historique', H); check('4 sorties, totaux = inventaire', /4 sorties/.test(await p.locator(H).innerText()) && new RegExp(`Bois\\s*×${stock(uid, 'bois')}`).test(await p.locator(`${H} .trp-sum`).innerText()), await p.locator(H).innerText());
    await p.locator(`${H} .trp-row summary`).last().click(); await pause(200); check('détail au toucher : provenance, durée, sacoches', /3 trouvé/.test(await p.locator(`${H} .trp-row[open]`).innerText()) && /Durée/.test(await p.locator(`${H} .trp-row[open]`).innerText()) && /Sacoches portées/.test(await p.locator(`${H} .trp-row[open]`).innerText())); await d.shot('historique-detail');
    await p.locator(`${H} [data-k="f-item"]`).selectOption('seeds'); await p.waitForFunction(() => document.querySelectorAll('#trips-history .trp-row').length === 1); check('filtre graines : 1 sortie, seules les graines comptées', await p.locator(`${H} .trp-sum li`).count() === 1);
    await p.locator(`${H} [data-k="f-creature"]`).selectOption(b); await p.waitForSelector(`${H} [data-k="reset"]`); await p.locator(`${H} [data-k="reset"]`).click(); await p.waitForFunction(() => document.querySelectorAll('#trips-history .trp-row').length === 4); await p.keyboard.press('Escape'); check('Échap ferme l\'historique', await p.locator(H).count() === 0);
    // Exploration, puis récolte depuis la galerie et fiche d'un Digling
    await p.evaluate(() => DigAdventures.open()); await p.locator('.xpl-box [data-k="history"]').click(); await p.waitForSelector(`${H} .trp-row`); await p.keyboard.press('Escape'); check('Exploration : historique par-dessus, Exploration reste ouverte', await p.locator('.xpl-box').count() === 1); await d.fits('Exploration, en-tête', '.xpl-box .trp-link'); await d.shot('exploration'); await p.locator('.xpl-box [data-k="close"]').click();
    back(uid, a, { bois: 3 }, { params: { ...P, yield: [] } }); await p.evaluate(() => { switchView('collection'); }); await p.locator('#view-collection [role="tab"]:visible', { hasText: 'Diglings' }).first().click(); await p.locator(`.dgc[data-uuid="${a}"]`).click(); await p.locator('.crx-claim').click(); await p.waitForSelector(`${M} .trp-loot`); check('récolte depuis la fiche : même fenêtre, même rendu', /×3/.test(await p.locator(M).innerText())); await p.locator(`${M} [data-k="main"]`).click(); await pause(400);
    check('aucun petit message en haut pour un butin', !(await p.evaluate(() => JSON.stringify(localStorage))).includes('explore:'));
    await p.locator('.cr-xh-btn').first().click(); await p.locator('[data-k="xh-loot"]').click(); await p.waitForSelector('.cr-xh .trp-row'); check('fiche : onglet Butins de ce Digling seulement', await p.locator('.cr-xh .trp-row').count() === 3 && await p.locator('.cr-xh [data-k="f-creature"]').count() === 0, await p.locator('.cr-xh .trp-row').count()); await p.locator('.cr-xh').scrollIntoViewIfNeeded(); await d.fits('fiche, Butins', '.cr-xh'); await d.shot('fiche-butins');
    await p.locator('[data-k="xh-xp"]').click(); await p.waitForSelector('.cr-xh .cr-xh-row'); check('onglet XP inchangé', await p.locator('.cr-xh .cr-xh-row').count() >= 2); check('aucun double crédit à la fin', stock(uid, 'bois') === 14, stock(uid, 'bois'));
  };
  const small = async (w, h, lang) => {
    const d = await device(w, h, lang), { p } = d, { uid } = await account(d, lang), l = ['mousselin', 'lithor', 'mousselin'].map(s => digling(uid, s)); back(uid, l[0], { bois: 5, pierre: 2, graine_ble: 2 }); await d.ready(); await p.waitForSelector('#trips-chip:visible'); await pause(450); await d.shot('pastille');
    const over = await p.evaluate(() => { const a = document.getElementById('trips-chip').getBoundingClientRect(); return [...document.querySelectorAll('#view-dig button, #block, #hp-bar-wrap')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.left < a.right && r.right > a.left && r.top < a.bottom - 0.5 && r.bottom > a.top + 0.5; }).map(b => b.id); }); check(`${w} ${lang} : la pastille ne couvre aucun bouton`, !over.length, over);
    await p.waitForSelector(M); await pause(400); await d.fits('à récolter', M); await d.shot('pret'); await p.locator(`${M} [data-k="main"]`).click(); await p.waitForSelector(`${M} .trp-loot`); await pause(800); await d.fits('reçu', M); await d.shot('recu'); await p.locator(`${M} [data-k="main"]`).click();
    back(uid, l[1], { bois: 2 }); back(uid, l[2], { bois: 3 }); await p.evaluate(() => DigTrips.refresh()); await p.waitForSelector(M); await p.locator(`${M} [data-k="main"]`).click(); await p.waitForSelector(`${M} .trp-one`); await pause(700); await d.shot('groupe'); await d.fits('groupe', M);
    await p.locator(`${M} [data-k="hist"]`).click(); await p.waitForSelector(`${H} .trp-row`); await p.locator(`${H} summary`).first().click(); await pause(300); await d.fits('historique', H); await d.shot('historique');
    check(`${lang} : aucun texte français resté`, lang === 'fr' || !/Retour d'exp|trouvé|Historique|sorties/.test(await p.locator(H).innerText()));
  };
  const jobs = await Promise.allSettled([full(), groups(), small(320, 640, 'nl'), small(1280, 900, 'en'), small(320, 640, 'es').then(() => small(390, 844, 'it'))]);
  if (process.env.DIG_E2E_ADMIN) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(`admin ${e.message}`));
    await p.goto(`${BASE}/admin/#creatures`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#cre-trips-check', { state: 'attached' }); await p.waitForTimeout(500);
    await p.evaluate(() => { document.getElementById('cre-trips-check').closest('details').open = true; }); await p.click('#cre-trips-check'); await p.waitForFunction(() => /sur \d+ retour/.test(document.getElementById('cre-trips-sum').textContent));
    const t = await p.innerText('#cre-trips-sum'); check('panel : « Vérifier » ne trouve aucun écart', /Aucun écart/.test(t) && await p.locator('#cre-trips-table').isHidden(), t); await p.close();
  }
  jobs.forEach(j => { if (j.status === 'rejected') check('parcours interrompu', false, String(j.reason.stack || j.reason).slice(0, 700)); });
  check('aucune erreur JavaScript ni fichier manquant', !errors.length, errors); console.log(out.join('\n')); const f = out.filter(x => x.startsWith('FAIL')).length; console.log(f ? `${f} ÉCHEC(S)` : `TOUT EST VERT (${out.length})`); await browser.close(); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
