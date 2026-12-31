/**
 * Parcours Chromium réel #252 — « Mes Diglings » : galerie, filtres, fiche à rubriques, expédition ≠ aventure. Serveur de TEST seulement, base neuve :
 *
 *   DB_FILE=<base> PORT=3252 RATE_LIMIT=off ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3252 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/mes-diglings-252.e2e.js
 * DIG_E2E_PARTS=a,b… : seulement ces parties (chacune a ses comptes, elles tournent en parallèle).
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..'), Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3')), { PLACES } = require(path.join(ROOT, 'server', 'adventureData.js'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3252', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de TEST.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse().flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const db = new Database(DBF), results = [], pause = ms => new Promise(r => setTimeout(r, ms)), tag = Date.now().toString(36);
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${!ok && extra !== '' ? ` — ${extra}` : ''}`);
const note = t => results.push(`     ${t}`);
db.pragma('busy_timeout = 8000');

/** Compte neuf avec `n` Diglings ; `runs` : { rang: ['expedition'|'adventure', minutes restantes] } (négatif = déjà rentré). */
let turn = Promise.resolve();   // un compte à la fois : une seule écriture directe dans la base
const account = (...a) => (turn = turn.catch(() => {}).then(() => _account(...a)));
async function _account(part, n, runs = {}, village = true) {
  const name = `d252${part}${tag}`.slice(0, 20), r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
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
      const p = n <= 3 ? pairs[0] : pairs[i % pairs.length], uuid = crypto.randomUUID(), res = ['normal', 'normal', 'normal', 'rare', 'epique'][i % 5]; ids.push(uuid);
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
    const shot = async n => { await p.waitForFunction(() => [...document.images].every(i => i.complete || i.getBoundingClientRect().top > innerHeight), null, { timeout: 4000 }).catch(() => {}); await p.screenshot({ path: `${SHOTS}/252-${n}.png` }); };
    const fits = async what => check(`${what} : rien ne dépasse`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.dgg, .dgs')].every(b => b.scrollWidth <= b.clientWidth + 1)));
    const seen = () => p.evaluate(() => [...document.querySelectorAll('.dgc')].filter(b => { const r = b.getBoundingClientRect(), nav = document.querySelector('.nav-btn[data-view="collection"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= (nav.height ? nav.top : innerHeight); }).length);
    return { ctx, p, ready, list, shot, fits, seen };
  };
  const PARTS = {
    // ① Expédition et aventure de même durée, au même moment : liste, fiche, fenêtre Aventures, F5, second appareil, retours
    async a() {
      const acc = await account('a', 3, { 0: ['expedition', 50], 1: ['adventure', 50], 2: ['expedition', -1] }), { p, ctx, list, ready, shot, fits } = await device(acc, 320, 640);
      const states = q => q.locator('.dgg .dgc-state').evaluateAll(l => l.map(x => `${x.dataset.k}:${x.innerText.replace(/\s+/g, ' ')}`).join(' | '));
      await list(); await p.waitForSelector('.dgc'); await pause(400);
      const s = await states(p); check('liste : expédition et aventure distinctes, lieu connu / nouveau lieu', /away:🧺 ?En récolte.*Lisière/.test(s) && /adv:🧭 ?En découverte.*Nouveau lieu/.test(s) && /back:🎒 ?Butin prêt/.test(s), s);
      check('le lieu de l\'aventure n\'est nulle part dans la page', !(await p.content()).includes(PLACES[0].names.fr)); await shot('trois-320'); await fits('liste 320');
      await p.reload(); await ready(); await list(); await p.waitForSelector('.dgc'); check('F5 : mêmes états', /away:/.test(await states(p)) && /adv:/.test(await states(p)));
      const second = await device(acc, 390, 844); await second.list(); await second.p.waitForSelector('.dgc'); check('second appareil : mêmes états', /away:/.test(await states(second.p)) && /adv:/.test(await states(second.p))); await second.ctx.close();
      await p.locator('.dgc:has(.is-adv)').click(); await p.waitForSelector('.dgs'); await pause(300);
      check('fiche aventure : nature dite, sans lieu', /En découverte/.test(await p.innerText('.dgs-card')) && /Nouveau lieu/.test(await p.innerText('.dgs-card'))); await shot('fiche-aventure-320'); await fits('fiche 320');
      await p.click('.cr-bback'); await p.locator('.dgc:has(.is-away)').click(); await p.waitForSelector('.dgs'); check('fiche expédition : nature et lieu', /En récolte/.test(await p.innerText('.dgs-card')) && /Lisière/.test(await p.innerText('.dgs-card')));
      await p.click('.cr-bback'); await p.locator('.dgg-to').first().click(); await p.click('[data-k="tab-runs"]'); await p.waitForSelector('.dst-runs'); await pause(300);
      const t = await p.locator('.dst-runs small').allInnerTexts(); check('fenêtre Exploration : mêmes mots', t.some(x => /En récolte/.test(x)) && t.some(x => /En découverte/.test(x)) && t.some(x => /Butin prêt/.test(x)), t.join(' | ')); await shot('aventures-320');
      await p.click('.wc-close'); await pause(300); await p.locator('.dgc-claim').click(); await p.waitForSelector('#trips-recap .trp-one'); await pause(300); await shot('recupere-320');
      const got = await p.innerText('#trips-recap'); await p.click('#trips-recap [data-k="main"]'); await p.waitForSelector('#trips-recap', { state: 'detached' }); await pause(300); check('récupéré depuis la carte, fiche de retour (#259)', /Mousselin/.test(got) && await p.locator('.dgc-claim').count() === 0, got);
      await ctx.close();
    },
    // Retours : « Lieu découvert » ≠ « Butin prêt », puis la découverte s'ouvre
    async b() {
      const b = await device(await account('b', 2, { 0: ['adventure', -1], 1: ['expedition', -1] }), 390, 844); await b.list(); await b.p.waitForSelector('.dgc'); await pause(300);
      const k = await b.p.locator('.dgg .dgc-state').evaluateAll(l => l.map(x => `${x.dataset.k}:${x.innerText.replace(/\s+/g, ' ')}`).join(' | '));
      check('retours : lieu découvert ≠ butin prêt', /found:🗺️ ?Découverte prête/.test(k) && /back:🎒 ?Butin prêt/.test(k), k); check('« Tout récupérer » absent pour un seul butin', await b.p.locator('.dgg-all').count() === 0); await b.shot('retours-390');
      await b.p.locator('.dgc-cell:has(.is-found) .dgc-claim').click(); await b.p.waitForSelector('.xpl-found'); check('la découverte s\'affiche', (await b.p.innerText('.xpl-found')).includes(PLACES[0].names.fr)); await b.ctx.close();
    },
    // ② 50 Diglings : filtres, recherche, tri, retour à la même place, tout récupérer, hors ligne
    async c() {
      const runs = { 0: ['expedition', 50], 1: ['adventure', 50], 14: ['adventure', -1] }; for (const i of [10, 11, 12, 13]) runs[i] = ['expedition', -1];
      const { p, ctx, list, shot, fits, seen } = await device(await account('c', 50, runs), 390, 844), cards = () => p.locator('.dgc').count();
      await list(); await p.waitForSelector('.dgc'); await pause(500); note(`cartes entières visibles à 390 × 844, sans défiler : ${await seen()}`); await shot('cinquante-390'); check('premier lot de 24', await cards() === 24, await cards());
      await p.click('.dgg-chip.is-adv'); check('filtre « En découverte » : un seul', await cards() === 1); await p.click('.dgg-chip.is-adv'); check('filtre retiré d\'un second appui', await cards() >= 24);
      await p.click('.dgg-more'); await shot('filtres-390'); await fits('filtres 390'); await p.fill('.dgg-q', 'mousselin'); const m = await cards(); check('recherche par nom sur toute la collection', m > 0 && m < 24 && (await p.locator('.dgc strong').allTextContents()).every(x => x === 'Mousselin'), m);
      await p.fill('.dgg-q', 'zzzz'); check('aucun résultat : dit clairement', await p.locator('.dgg-none').count() === 1); await shot('aucun-390'); await p.click('.dgg-count .dgg-link'); check('filtres effacés', await p.inputValue('.dgg-q') === '' && await cards() >= 24);
      await p.selectOption('.dgg-sort', 'level'); check('tri par niveau', (await p.locator('.dgc-sub b').first().textContent()) === 'Niv. 4');
      const res = p.locator('.dgg-f select').last(); await res.selectOption({ index: 1 }); const kept = await p.innerText('.dgg-count'); await p.click('.dgg-more');
      const at = await p.evaluate(() => { const c = [...document.querySelectorAll('.dgc')].at(-1); c.scrollIntoView({ block: 'center' }); return c.dataset.uuid; }); await pause(300); const y = () => p.evaluate(u => Math.round(document.querySelector(`.dgc[data-uuid="${u}"]`).getBoundingClientRect().top), at), y0 = await y();
      await p.click(`.dgc[data-uuid="${at}"]`); await p.waitForSelector('.dgs'); await p.goBack(); await p.waitForSelector('.dgc'); await pause(300);
      check('retour du téléphone : même filtre, même place, même carte', await p.innerText('.dgg-count') === kept && Math.abs(await y() - y0) < 4 && await p.evaluate(() => document.activeElement.dataset.uuid) === at, `${y0} → ${await y()}`);
      await p.click('.dgg-count .dgg-link'); check('« Tout récupérer » : 4 expéditions', /4/.test(await p.innerText('.dgg-all'))); await p.click('.dgg-all'); await p.waitForSelector('#trips-recap .trp-one'); await pause(300); await shot('tout-recupere-390');
      const all = [await p.locator('#trips-recap .trp-one').count(), await p.innerText('#trips-recap h2')]; await p.click('#trips-recap [data-k="main"]'); await p.waitForSelector('#trips-recap', { state: 'detached' }); await pause(300);
      check('tous les butins reçus, l\'aventure reste à découvrir', all[0] === 4 && /^4 .* sont rentrés/.test(all[1]) && await p.locator('.dgg-chip.is-loot').count() === 0 && await p.locator('.dgg-chip.is-found').count() === 1);
      await ctx.setOffline(true); await p.click('#coll-tab-week'); await p.click('#coll-tab-creatures'); await p.waitForSelector('.dgg-stale'); check('hors ligne : dernier état affiché et annoncé', await cards() >= 24); await shot('hors-ligne-390');
      await ctx.setOffline(false); await p.click('.dgg-stale .dgg-link'); await pause(1200); check('réseau revenu : avis retiré', await p.locator('.dgg-stale').count() === 0); await ctx.close();
    },
    // ③ Fiche : rubriques, clavier, langues ; un seul Digling, sans village
    async d() {
      const { p, ctx, list, shot, fits } = await device(await account('d', 1, {}, false), 390, 844); await list(); await p.waitForSelector('.dgc'); check('un seul Digling : ni filtre ni tri inutiles', await p.locator('.dgg-chip, .dgg-q').count() === 0); await shot('un-390');
      await p.click('.dgc'); await p.waitForSelector('.dgs'); await pause(300); await shot('fiche-390'); const tabs = await p.locator('.dgs-tab').evaluateAll(l => l.map(x => x.dataset.t)); note(`rubriques : ${tabs.join(', ')}`);
      for (const t of tabs) { await p.click(`.dgs-tab[data-t="${t}"]`); await pause(120); await shot(`onglet-${t}-390`); check(`rubrique ${t} : contenu`, (await p.innerText('.dgs-pane')).trim().length > 5); }
      await p.locator('.dgs-tab.is-on').focus(); await p.keyboard.press('Home'); check('clavier : première rubrique', await p.evaluate(() => document.activeElement.dataset.t) === 'act');
      await p.click('.dgs-fav'); check('favori', await p.getAttribute('.dgs-fav', 'aria-pressed') === 'true'); await p.click('.dgs-harvest summary'); await shot('recolte-390');
      await p.setViewportSize({ width: 320, height: 640 });
      for (const l of ['en', 'nl', 'es', 'it', 'fr']) { await p.evaluate(x => I18n.setLang(x), l); await pause(350); await fits(`fiche ${l} 320`); await shot(`fiche-${l}-320`); await p.click('.cr-bback'); await pause(150); await fits(`liste ${l} 320`); await shot(`liste-${l}-320`); await p.click('.dgc'); await p.waitForSelector('.dgs'); }
      await ctx.close();
      const z = await device(await account('z', 0), 320, 640); await z.list(); await z.p.waitForSelector('.cr-seg'); await z.p.locator('.cr-seg-btn').first().click(); await pause(200); check('aucun Digling : aide, pas de galerie vide', await z.p.locator('.dgg-grid').count() === 0 && await z.p.locator('.cr-pane .mon-note').count() > 0); await z.shot('zero-320'); await z.ctx.close();
    },
    // ④ Village : bulle et maison mènent à la même galerie ; retour ; grand écran
    async e() {
      const acc = await account('e', 50, { 0: ['expedition', 50], 1: ['adventure', 50] }), { p, ctx, shot, fits } = await device(acc, 1280, 900), cols = () => p.evaluate(() => getComputedStyle(document.querySelector('.dgg-grid')).gridTemplateColumns.split(' ').length);
      await p.waitForFunction(() => DigVillage.isAllowed()); await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-bub-diglings'); await pause(600);
      await p.click('.vil-bub-diglings'); await p.waitForSelector('.dgc'); await pause(400); await shot('village-pc'); await fits('village PC'); note(`colonnes village PC : ${await cols()}`); check('PC : 3 à 7 colonnes', await cols() >= 3 && await cols() <= 7);
      await p.locator('.dgc').nth(3).click(); await p.waitForSelector('.dgs'); await pause(400); await shot('village-fiche-pc'); await fits('fiche PC'); await p.goBack(); await p.waitForSelector('.dgg-grid'); await pause(200); check('retour : même carte au clavier', await p.evaluate(() => document.activeElement.classList.contains('dgc')));
      await p.goBack(); await pause(400); check('retour : la carte du village', await p.locator('.vil-bub-diglings').isVisible()); await p.setViewportSize({ width: 390, height: 844 }); await pause(500); await p.click('.vil-bub-diglings'); await p.waitForSelector('.dgc'); await pause(300); await shot('village-390'); check('390 : 2 colonnes', await cols() === 2);
      note(`cartes entières visibles depuis le village à 390 : ${await p.evaluate(() => [...document.querySelectorAll('.dgc')].filter(b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).length)}`); await ctx.close();
      const q = await device(acc, 1280, 900); await q.list(); await q.p.waitForSelector('.dgc'); await pause(400); await q.shot('collection-pc'); await q.fits('Collection PC'); await q.ctx.close();
    },
    // ⑤ 200 et 500 Diglings : temps d'ouverture, lots, recherche
    async f() {
      for (const n of [200, 500]) {
        const { p, ctx, list, seen } = await device(await account(`f${n}`, n, { 0: ['expedition', 50] }), 390, 844), t0 = Date.now(); await list(); await p.waitForSelector('.dgc'); const t1 = Date.now() - t0;
        check(`${n} : première page de 24 cartes`, await p.locator('.dgc').count() === 24); await p.click('.dgg-more'); const t2 = await p.evaluate(() => { const q = document.querySelector('.dgg-q'), a = performance.now(); q.value = 'mousselin'; q.dispatchEvent(new Event('input')); return Math.round(performance.now() - a); });
        const hits = await p.locator('.dgc').count(); check(`${n} : recherche dans toute la collection`, hits > 2, hits); await p.click('.dgg-count .dgg-link'); await p.click('.dgg-more');
        for (let i = 0; i < 3; i++) { await p.evaluate(() => document.querySelector('.dgg-next').scrollIntoView()); await pause(250); } const c = await p.locator('.dgc').count(); check(`${n} : la suite arrive en défilant`, c >= 72, c); note(`${n} Diglings : liste affichée en ${t1} ms (dont 300 ms de pause du test), recherche ${t2} ms, ${await seen()} cartes à l'écran`); await ctx.close();
      }
    },
  };
  const want = (process.env.DIG_E2E_PARTS || Object.keys(PARTS).join()).split(',');
  await Promise.all(want.map(k => PARTS[k]().catch(e => check(`partie ${k}`, false, e.message.split('\n').slice(0, 4).join(' ')))));
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close(); db.close();
  console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.filter(r => r.startsWith('OK')).length} OK, ${bad} FAIL`); process.exit(bad ? 1 : 0);
})();
