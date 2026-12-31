/**
 * Parcours Chromium réel #253 — Exploration : lieux, ressources, choix des Diglings, envoi de plusieurs, retours, aventure, monde exclusif, ateliers, essai. Serveur de TEST seulement, base neuve :
 *
 *   DB_FILE=<base> PORT=3253 RATE_LIMIT=off ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3253 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/destinations-253.e2e.js
 * DIG_E2E_PARTS=a,b… : seulement ces parties (chacune a ses comptes, elles tournent en parallèle).
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..'), Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3')), { PLACES } = require(path.join(ROOT, 'server', 'adventureData.js'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3253', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de TEST.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse().flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const db = new Database(DBF), results = [], pause = ms => new Promise(r => setTimeout(r, ms)), tag = Date.now().toString(36);
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${!ok && extra !== '' ? ` — ${extra}` : ''}`);
const note = t => results.push(`     ${t}`);
db.pragma('busy_timeout = 8000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();   // section Bêta des Paramètres, comme en ligne

/** Compte neuf avec `n` Diglings ; `runs` : { rang: ['expedition'|'adventure', minutes restantes] } (négatif = déjà rentré). */
let turn = Promise.resolve();   // un compte à la fois : une seule écriture directe dans la base
const account = (...a) => (turn = turn.catch(() => {}).then(() => _account(...a)));
async function _account(part, n, runs = {}, village = true, sps = []) {
  const name = `d253${part}${tag}`.slice(0, 20), r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
  if (!r.ok) throw new Error(`inscription ${name} : ${r.status}`);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id, now = Date.now(), ids = []; let place = 0;
  const pairs = db.prepare("SELECT e.id e, s.id s, s.rarity r FROM creature_editions e JOIN creature_species s ON s.id = e.species_id WHERE e.id != 'recette' AND s.id != 'opalisse' ORDER BY s.id = 'mousselin' DESC, e.id").all();
  db.transaction(() => {
    if (village) {
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    }
    for (let i = 0; i < n; i++) {
      const p = sps[i] ? pairs.find(x => x.s === sps[i]) : n <= 3 ? pairs[0] : pairs[i % pairs.length], uuid = crypto.randomUUID(), res = ['normal', 'normal', 'normal', 'rare', 'epique'][i % 5]; ids.push(uuid);
      db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp, public_no, resonance, hatched_at)
        VALUES (?, 'real', 0, ?, ?, ?, ?, ?, ?, 'f', ?, 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0, ?, ?, ?, ?, datetime('now', ?))`).run(uuid, crypto.randomUUID(), p.e, p.s, uid * 1000 + i, uid, uid, p.r, 1 + (i % 4), [0, 20, 60, 130][i % 4], uid * 1000 + i, res, `-${i} minutes`);
      const run = runs[i]; if (!run) continue;
      const adv = run[0] === 'adventure', end = now + run[1] * 60_000;
      db.prepare('INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, ?, ?, ?, ?, 10, ?, ?)').run(crypto.randomUUID(), uid, uuid, run[0], adv ? PLACES[place++].id : 'lisiere', end - 3_600_000, end, adv ? '{}' : '{"bois":2}', JSON.stringify({ mode: adv ? 'adventure' : 'normal', durationMinutes: 60, staminaCost: 10, xp: 5 }));
    }
  })();
  return { name, uid, ids };
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE }), errors = [];
  const device = async (acc, w, h, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, deviceScaleFactor: w < 800 ? 2 : 1 });
    await ctx.addInitScript(l => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    await ctx.request.post(`${BASE}/api/login`, { data: { username: acc.name, password: 'secret123' } });
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    const ready = async () => { await p.waitForSelector('#block-name:not(:empty)'); await pause(900); await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' }); };
    await p.goto(`${BASE}/`); await ready();
    const list = async () => { await p.click('.nav-btn[data-view="collection"]'); await pause(300); await p.click('#coll-tab-creatures'); };
    const shot = async n => { await p.waitForFunction(() => [...document.images].every(i => i.complete || i.getBoundingClientRect().top > innerHeight), null, { timeout: 4000 }).catch(() => {}); await p.screenshot({ path: `${SHOTS}/253-${n}.png` }); };
    const fits = async what => check(`${what} : rien ne dépasse`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#adventures-modal, #adventures-modal .wc-box, .fyd-modal')].every(b => b.scrollWidth <= b.clientWidth + 1)));
    const seen = () => p.evaluate(() => [...document.querySelectorAll('.dgc')].filter(b => { const r = b.getBoundingClientRect(), nav = document.querySelector('.nav-btn[data-view="collection"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= (nav.height ? nav.top : innerHeight); }).length);
    return { ctx, p, ready, list, shot, fits, seen };
  };
  const M = '#adventures-modal';
  /** Lieux découverts d'avance (déjà lus) ; `sp` : espèce imposée. */
  const known = (acc, k) => { for (const p of PLACES.slice(0, k)) db.prepare("INSERT OR IGNORE INTO adventure_places (scope, user_id, place_id, discovered_ms, seen_ms, run_uuid) VALUES ('real', ?, ?, ?, ?, 'e2e')").run(acc.uid, p.id, Date.now() - 1e6, Date.now()); };
  /** Sorties avancées : base de test seulement, le verrou « figée au départ » est remis aussitôt. */
  const shift = (acc, ms) => { const t = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'trg_creature_expl_frozen'").get().sql; db.transaction(() => { db.exec('DROP TRIGGER trg_creature_expl_frozen'); db.prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE user_id = ? AND status = 'away'").run(ms, ms, acc.uid); db.exec(t); })(); };
  const runs = acc => db.prepare('SELECT * FROM creature_explorations WHERE user_id = ? ORDER BY id').all(acc.uid);
  const open = async (d, arg = '') => { await d.p.evaluate(a => DigAdventures.open(null, null, a ? JSON.parse(a) : {}), arg); await d.p.waitForSelector(`${M} .dst-tabs, ${M} .xpl-found`); await pause(350); };
  const text = p => p.innerText(M), wake = async p => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pause(500); };
  const PARTS = {
    // ① Parcours complet : ressource → lieu → Digling → départ → retour au lieu → récupération ; double appui ; Retour du téléphone
    async a() {
      const acc = await account('a', 3, {}, true, [null, 'sleeto']), d = await device(acc, 390, 844), { p, shot, fits } = d;
      await d.list(); await p.waitForSelector('.dgc'); await p.locator('.dgg-to').first().click(); await p.waitForSelector(`${M} .dst-card`); await pause(400); await shot('lieux-390'); await fits('lieux 390');
      check('depuis Mes Diglings : trois onglets, deux lieux, compteur 2/10', await p.locator('.dst-tab').count() === 3 && await p.locator('.dst-card').count() === 2 && /2\/10/.test(await text(p)));
      check('aucun mot de développement', !/\b(bêta|test|recette|pilote)\b/i.test(await text(p))); const html = await p.content(); check('lieux inconnus absents de la page', PLACES.every(x => !html.includes(x.names.fr)));
      await p.selectOption('[data-k="want"]', 'roseau'); await pause(200); check('recherche « Roseau » : un seul lieu, chance et Diglings capables', await p.locator('.dst-card').count() === 1 && /Rives[^]*%[^]*3 des tiens/.test(await p.innerText('.dst-card')), await p.innerText('.dst-grid')); await shot('ressource-390');
      await p.click('.dst-card'); await p.waitForSelector('.dst-loot'); await pause(300); await shot('lieu-390'); await fits('lieu 390'); check('bouton de choix visible sans défiler', await p.evaluate(() => { const r = document.querySelector('.dst-choose').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
      check('fiche : rubriques et régimes', /Toujours[^]*Construction[^]*Récoltes[^]*Chasse et pêche[^]*Graines/.test(await text(p)) && /Roseau[^]*Tous les Diglings/.test(await text(p)));
      await p.click('.dst-choose'); await p.waitForSelector('.dst-dig'); await pause(200); check('rien n\'est choisi ni parti avant un geste', await p.locator('.dst-dig.is-on').count() === 0 && await p.locator('.dst-foot-bar').isHidden() && !runs(acc).length);
      await p.locator('.dst-dig').first().click(); await pause(150); await shot('choix-390'); await fits('choix 390'); const one = await p.innerText('.dst-foot-bar'); check('aperçu et coût avant de confirmer', /Butin possible[^]*Bois[^]*Envoyer · 30 min · ⚡10/.test(one), one); check('confirmation visible sans défiler', await p.evaluate(() => { const r = document.querySelector('[data-k="send"]').getBoundingClientRect(); return r.bottom <= innerHeight + 1; }));
      await p.locator('[data-k="send"]').dblclick().catch(() => {}); await p.waitForSelector('.dst-runs'); await pause(400); check('double appui : un départ, un débit, on reste sur le lieu', runs(acc).length === 1 && runs(acc)[0].zone_id === 'rives_lac' && /est en route/.test(await text(p)) && await p.locator('.dst-hero').count() === 1); await shot('parti-390');
      await p.click('.dst-choose'); await p.waitForSelector('.dst-dig.is-off'); check('déjà parti : grisé, avec la raison et le temps', /En expédition · /.test(await p.innerText('.dst-dig.is-off')) && await p.locator('.dst-dig.is-off').isDisabled());
      await p.goBack(); await pause(300); check('Retour du téléphone : la fiche du lieu', await p.locator('.dst-hero').count() === 1); await p.goBack(); await pause(300); check('puis les lieux, filtre gardé', await p.inputValue('[data-k="want"]') === 'roseau'); await p.goBack(); await pause(300); check('puis la fenêtre se ferme', await p.locator(M).count() === 0);
      await p.reload(); await d.ready(); await open(d); check('F5 : sortie retrouvée', await p.innerText('.dst-count') === '1'); shift(acc, 31 * 60_000); await wake(p); await p.locator('.dst-card').filter({ hasText: 'Rives' }).click(); await p.waitForSelector('.dst-claim'); await shot('rentre-390');
      const want = JSON.parse(runs(acc)[0].loot); await p.locator('.dst-claim').dblclick().catch(() => {}); await p.waitForSelector('#trips-recap .trp-one'); await pause(500); const have = Object.fromEntries(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ?').all(acc.uid).map(r => [r.item, r.qty])); check('butin du départ reçu une seule fois', Object.entries(want).every(([k, q]) => have[k] === q), JSON.stringify([want, have])); await shot('butin-390'); await p.click('#trips-recap [data-k="main"]'); await p.waitForSelector('#trips-recap', { state: 'detached' });
      // Même destination, même butin sur la fiche du Digling
      await p.keyboard.press('Escape'); await pause(150); await p.keyboard.press('Escape'); await pause(300); await d.list(); await p.locator('.dgc').last().click(); await p.waitForSelector('.dgs'); await p.click('.dgs-harvest summary'); await p.click('.dgs-places'); await p.waitForSelector('.dst-with'); check('depuis la fiche : ce Digling déjà choisi', await p.locator('.dst-with').count() === 1); await p.locator('.dst-card').first().click(); await p.waitForSelector('.dst-choose'); const w = await p.innerText('.dst-choose'); check('un seul geste pour l\'envoyer', /^Envoyer /.test(w), w); await shot('fiche-lieu-390');
      await p.click('.dst-choose'); await p.waitForSelector('.dst-dig.is-on'); await d.ctx.close();
    },
    // ② 200 Diglings, tous les lieux : lots, filtres, envoi de plusieurs avec un refus, tout récupérer, PC et 320
    async b() {
      const acc = await account('b', 200, { 0: ['expedition', 50], 1: ['adventure', 50], 2: ['expedition', -1], 3: ['expedition', -1] }), d = await device(acc, 390, 844), { p, shot, fits } = d; known(acc, 6);
      const t0 = Date.now(); await open(d); note(`200 Diglings, 8 lieux : ouverture en ${Date.now() - t0} ms (dont 350 de pause)`); check('huit lieux', await p.locator('.dst-grid').first().locator('.dst-card').count() === 8); await shot('tous-390');
      for (const [w, h, n] of [[320, 640, '320'], [1280, 900, 'pc'], [390, 844, '390']]) { await p.setViewportSize({ width: w, height: h }); await pause(200); await fits(`lieux ${n}`); await shot(`lieux200-${n}`); }
      await p.selectOption('[data-k="want"]', 'seeds'); await pause(150); const c = await p.locator('.dst-chance').allInnerTexts(); check('graines : tous les lieux, meilleure chance d\'abord', c.length === 8 && /12,5/.test(c[0]), c.join(' | ')); await shot('graines-390');
      await p.selectOption('[data-k="want"]', 'cuir'); await pause(150); check('cuir : seulement les lieux de chasse', await p.locator('.dst-card').count() >= 1 && !/Rives/.test(await p.innerText('.dst-grid')));
      await p.locator('.dst-card').first().click(); await p.click('.dst-choose'); await p.waitForSelector('.dst-list'); check('lot de 24, meilleure chance d\'abord', await p.locator('.dst-dig').count() === 24 && /%/.test(await p.locator('.dst-dig').first().innerText()));
      await p.click('[data-k="filters"]'); await p.fill('.dgg-q', 'mousselin'); const m = await p.locator('.dst-dig').count(); check('recherche par nom', m > 0 && m < 24, m); await fits('filtres 390'); await shot('choix-filtres-390'); await p.fill('.dgg-q', ''); await p.selectOption('[data-k="pdiet"]', { index: 1 }); check('filtre par régime', await p.locator('.dst-dig').count() > 0); await p.selectOption('[data-k="pdiet"]', ''); await p.click('[data-k="filters"]');
      for (let i = 0; i < 4; i++) await p.locator('.dst-dig:not(.is-off)').nth(i).click(); await pause(200); await shot('choix4-390'); const f = await p.innerText('.dst-foot-bar'); check('quatre : butin réuni, coût de chacun', /Butin possible des 4 réunis[^]*Envoyer les 4 · 30 min · ⚡10 chacun/.test(f), f);
      const ids = await p.locator('.dst-dig.is-on').evaluateAll(l => l.map(x => x.dataset.k.slice(4))); db.prepare('UPDATE creatures SET stamina = 2, stamina_ms = ? WHERE uuid = ?').run(Date.now(), ids[0]); const n0 = runs(acc).length;
      await p.click('[data-k="send"]'); await p.waitForSelector('.dst-sent'); await pause(300); check('trois partis, un refus expliqué', runs(acc).length === n0 + 3 && /3 Diglings sont en route[^]*n'est pas parti : /.test(await text(p)), (await text(p)).slice(0, 300)); await shot('partiel-390');
      await p.click('[data-k="back"]'); await p.click('[data-k="tab-runs"]'); await p.waitForSelector('.dst-runs'); await pause(200); const r = await p.locator('.dst-kind').allInnerTexts(); check('En cours : expédition et aventure distinctes', r.some(x => /🧺 En expédition · /.test(x)) && r.some(x => /🧭 En aventure · Nouveau lieu/.test(x)), r.join(' | ')); await shot('encours-390'); await fits('en cours 390');
      await p.click('[data-k="claim-all"]'); await p.waitForSelector('#trips-recap .trp-one'); check('tout récupérer : deux retours', await p.locator('#trips-recap .trp-one').count() === 2 && /^2 .* sont rentrés/.test(await p.innerText('#trips-recap h2'))); await p.click('#trips-recap [data-k="main"]'); await p.waitForSelector('#trips-recap', { state: 'detached' }); await p.locator('.dst-run').first().click(); await p.waitForSelector('.crx-scene'); await pause(300); await shot('trajet-390');
      await p.setViewportSize({ width: 320, height: 640 }); await p.keyboard.press('Escape'); await p.click('[data-k="tab-exp"]'); await p.selectOption('[data-k="want"]', ''); await p.locator('.dst-card').nth(3).click(); await pause(250); await shot('lieu-320'); await fits('lieu 320'); await p.click('.dst-choose'); await p.locator('.dst-dig:not(.is-off)').first().click(); await pause(150); await shot('choix-320'); await fits('choix 320');
      await p.setViewportSize({ width: 1280, height: 900 }); await pause(200); await shot('choix-pc'); await p.keyboard.press('Escape'); await pause(200); await shot('lieu-pc'); await d.ctx.close();
    },
    // ③ Aventure : seul Digling, lieu tu, découverte, favori ; hors ligne
    async c() {
      const acc = await account('c', 1), d = await device(acc, 320, 640), { p, shot, fits } = d; await open(d, '{"tab":"adv"}'); await shot('aventure-320'); await fits('aventure 320'); check('aventure : durée, énergie, huit mystères', /2 h · ⚡40|⚡40/.test(await text(p)) && await p.locator('.xpl-tilep.is-unknown').count() === 8);
      await p.click('.xpl-go'); await p.waitForSelector('.dst-dig'); await p.locator('.dst-dig').click(); await p.click('[data-k="send"]'); await p.waitForSelector('.dst-runs'); await pause(300); const s = runs(acc)[0]; check('une aventure, destination absente de la page', s.kind === 'adventure' && !(await p.content()).includes(s.zone_id) && /Nouveau lieu/.test(await text(p)));
      shift(acc, 125 * 60_000); await wake(p); await p.waitForSelector('.dst-claim'); check('« Découvrir le lieu », pas « Récupérer »', /Découvrir/.test(await p.innerText('.dst-claim'))); await p.click('.dst-claim'); await p.waitForSelector('.xpl-found'); await pause(1700); await shot('decouverte-320');
      await p.click('.xpl-found .wc-go'); await p.waitForSelector('.dst-loot'); check('la fiche du nouveau lieu s\'ouvre', /Ce qu'on y trouve/.test(await text(p)) && await p.locator('.dst-hero').count() === 1); await p.click('[data-k="fav"]'); await p.click('[data-k="back"]'); await pause(200); check('favori en tête, 3/10', await p.locator('.dst-card').first().locator('.dst-star').count() === 1 && /3\/10/.test(await text(p)));
      await d.ctx.setOffline(true); await wake(p); check('hors ligne : dit, écran gardé', /connexion|réseau/i.test(await p.innerText('.wc-msg')) && await p.locator('.dst-card').count() === 3); await d.ctx.setOffline(false); await wake(p); check('réseau revenu', await p.locator('.wc-msg.is-empty').count() === 1); await d.ctx.close();
    },
    // ④ Ateliers et cultures : « Trouver » ouvre les bons lieux ; langues à 320 ; monde exclusif
    async d() {
      const acc = await account('d', 2, {}, true, [null, 'givrelutin']), d = await device(acc, 390, 844), { p, shot, fits } = d; db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maroquinerie', 16, 12, 2, 2, 1)").run(acc.uid);
      await p.waitForFunction(() => DigVillage.isAllowed()); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-bub-diglings'); await pause(500); await p.evaluate(() => DigVillage.goTo('maroquinerie')); await pause(500); await shot('atelier0-390'); const b = p.locator('[data-find="roseau"]').first(); await b.waitFor(); await b.scrollIntoViewIfNeeded(); await shot('atelier-390'); await b.click(); await p.waitForSelector(`${M} .dst-card`); await pause(200); check('maroquinerie : roseau manquant → son lieu', await p.inputValue('[data-k="want"]') === 'roseau' && await p.locator('.dst-card').count() === 1); await p.keyboard.press('Escape'); await pause(300);
      await open(d); check('lieux exclusifs à part, avec la limite du jour', await p.locator('.dst-h.is-world').count() === 1 && /0\/2 aujourd'hui/.test(await p.innerText('.dst-h.is-world'))); await p.locator('.dst-card.is-world').first().scrollIntoViewIfNeeded(); await shot('exclusif-390'); await p.locator('.dst-card.is-world').first().click(); await p.click('.dst-choose'); await p.locator('.dst-dig').first().click(); check('seul le Digling de ce monde peut y aller', await p.locator('.dst-dig').count() === 1); await p.click('[data-k="send"]'); await p.waitForSelector('.dst-sent'); check('une seule sortie à la fois, dit clairement', /déjà en cours dans ces lieux/.test(await text(p)) && await p.locator('.dst-choose').count() === 0); await shot('exclusif-parti-390'); await p.keyboard.press('Escape');
      await p.setViewportSize({ width: 320, height: 640 }); for (const l of ['en', 'nl', 'es', 'it', 'fr']) { await p.keyboard.press('Escape'); await pause(150); await p.evaluate(x => I18n.setLang(x), l); await pause(250); await open(d); await fits(`lieux ${l}`); if (l !== 'fr') await shot(`lieux-${l}-320`); await p.locator('.dst-card').first().click(); await pause(150); await fits(`lieu ${l}`); if (l === 'nl' || l === 'it') await shot(`lieu-${l}-320`); await p.click('.dst-choose'); await p.locator('.dst-dig:not(.is-off)').first().click(); await fits(`choix ${l}`); const t = await text(p); check(`${l} : aucune clé brute`, !/\b[a-z]+_[a-z]+\b|\{\w+\}/.test(t), (t.match(/\b[a-z]+_[a-z]+\b|\{\w+\}/) || [])[0]); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); }
      await d.ctx.close();
    },
    // ⑤ Essai court : Paramètres → Bêta, compte neuf sans village ; rien de réel ; aucun bouton d'essai ajouté ailleurs
    async e() {
      const acc = await account('e', 0, {}, false), d = await device(acc, 390, 844), { p, shot, fits } = d, before = JSON.stringify([runs(acc), db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(acc.uid)]); await open(d); check('sans Digling : lieux visibles, œuf expliqué dans la fiche', await p.locator('.dst-card').count() === 2); await p.locator('.dst-card').first().click(); check('aucun départ proposé', await p.locator('.dst-choose').count() === 0 && await p.locator('.xpl-none').count() === 1); await shot('zero-390'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
      await p.evaluate(() => switchView('settings'));  const t0 = Date.now(), T = '#trial-places-modal'; await openTrial(p, 'places_trial'); await p.waitForSelector(`${T} .fyd-opt`); await pause(300); await shot('essai-390'); await fits('essai 390');
      for (const [w, z] of [[0, 'lisiere'], [1, 'lisiere'], [1, 'rives_lac']]) { await p.click(`${T} [data-k="who-${w}"]`); await p.click(`${T} [data-k="place-${z}"]`); await p.click(`${T} [data-k="main"]`); await p.waitForSelector(`${T} .fyd-busy`); await p.waitForSelector(`${T} [data-k="main"]:not(:disabled)`, { timeout: 40000 }); await p.click(`${T} [data-k="main"]`); await p.waitForSelector(`${T} .fyd-loot`); await pause(250); }
      const s = Math.round((Date.now() - t0) / 1000); check('trois sorties comparées en moins de 3 min', s < 180 && await p.locator(`${T} .fyd-loot`).count() === 3, `${s} s`); note(`essai joué en ${s} s`); await p.locator(`${T} .fyd-loot`).last().scrollIntoViewIfNeeded(); await shot('essai-fin-390'); check('essai : rien de réel', JSON.stringify([runs(acc), db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(acc.uid)]) === before); await p.setViewportSize({ width: 320, height: 640 }); await fits('essai 320'); await d.ctx.close();
    },
    // ⑥ Panel : chance par lieu, butin réel, enregistrement (DIG_E2E_ADMIN = ADMIN_SECRET du serveur de test)
    async f() {
      if (!process.env.DIG_E2E_ADMIN) { note('panel non joué : DIG_E2E_ADMIN absent'); return; }
      const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push('admin ' + e.message)); p.on('dialog', x => x.accept());
      await p.goto(`${BASE}/admin/#creatures`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#cre-fo-places tr', { state: 'attached' }); await pause(400);
      check('panel : une ligne par lieu, chance de graine réglée', await p.locator('#cre-fo-places tr').count() >= 10 && await p.locator('[data-seed-zone="lisiere"]').inputValue() === '12.5'); await p.evaluate(() => { const d = document.getElementById('cre-forage'); for (let e = d; e; e = e.parentElement) { if (e.tagName === 'DETAILS') e.open = true; } }); const t = p.locator('#cre-fo-places'); if (await t.isVisible()) { await t.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/253-panel-pc.png` }); }
      await p.locator('[data-seed-zone="lisiere"]').evaluate(i => { i.value = '14'; }); await p.evaluate(() => creaturesAdminForageSave()); await pause(900); const saved = JSON.parse(db.prepare('SELECT data FROM creature_explore_settings').get().data).forage.public.seedZones; check('panel : enregistré pour ce lieu seulement', saved.lisiere === 14 && saved.rives_lac === 12.5, JSON.stringify(saved)); await p.locator('[data-seed-zone="lisiere"]').evaluate(i => { i.value = '12.5'; }); await p.evaluate(() => creaturesAdminForageSave()); await pause(600); await p.close();
    },
  };
  const want = (process.env.DIG_E2E_PARTS || Object.keys(PARTS).join()).split(',');
  await Promise.all(want.map(k => PARTS[k]().catch(e => check(`partie ${k}`, false, e.message.split('\n').slice(0, 4).join(' ')))));
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close(); db.close();
  console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.filter(r => r.startsWith('OK')).length} OK, ${bad} FAIL`); process.exit(bad ? 1 : 0);
})();
