/**
 * Parcours Chromium réel #229 — Niviko, Digling comme les autres, plus son monde. Serveur de TEST seulement (base neuve, décisions appliquées).
 * 390 : fiche (niveau, deux sections), expédition ordinaire, sortie spéciale, 2/2 puis ordinaire encore possible, F5, second appareil, aventures ·
 * 320 : fiche et essai rapide complet, compte sans Niviko (espèce tue) · PC · en/nl/es à 320.
 *   RATE_LIMIT=off DB_FILE=… PORT=3129 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=… DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/event-diglings-229.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3129', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`);

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');   // base de TEST : échéances avancées
  const browser = await chromium.launch({ executablePath: EXE }); let serial = 90000 + Math.floor(Math.random() * 9e6);
  const open = async (tag, w, h, touch, lang = 'fr', same = null) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${tag} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /creatures|quick-trial|assets|media/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + '/');
    const n = same || `ev229${tag}${crypto.randomBytes(3).toString('hex')}`;
    await page.evaluate(([u, b]) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), [same ? '/api/login' : '/api/register', { username: n, email: `${n}@example.invalid`, password: 'secret123' }]);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(n).id;
    const own = (species, edition) => { const cu = crypto.randomUUID(), egg = crypto.randomUUID(), k = ++serial;
      db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid) VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?)`).run(egg, edition, species, k, uid, uid, cu);
      db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
        VALUES (?, 'real', 0, ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, egg, edition, species, k, uid, uid); return cu; };
    const diglings = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await pause(400); await page.evaluate(() => switchView('collection')); await page.locator('#view-collection [role="tab"]:visible', { hasText: 'Diglings' }).first().click(); if (await page.waitForSelector('.dgc', { timeout: 4000 }).catch(() => null)) { const n = page.locator('.dgc', { hasText: 'Niviko' }); await (await n.count() ? n : page.locator('.dgc')).first().click(); } await page.waitForSelector('.cr-creature'); await pause(400); };
    const shot = (name, sel) => (async () => { if (sel) await page.locator(sel).first().evaluate(e => { e.style.scrollMarginTop = '270px'; e.scrollIntoView({ block: 'start' }); }); await pause(700); await page.screenshot({ path: `${SHOTS}/p229-${name}.png` }); })();
    return { page, uid, name: n, own, diglings, shot, txt: s => page.locator(s).first().innerText() };
  };
  /** Ni débordement, ni texte coupé, ni bouton trop petit, ni image cassée, ni texte brut. */
  const fits = async (s, name, root) => { const r = await s.page.evaluate(root => {
    const box = document.querySelector(root); if (!box) return 'absent'; if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth + 1) return 'déborde';
    const vis = e => e.getClientRects().length > 0, all = q => [...box.querySelectorAll(q)].filter(vis);
    const low = all('button').filter(b => b.offsetHeight < 38).map(b => b.textContent); if (low.length) return `petit : ${low.join()}`;
    const cut = all('button, p, li, b, strong, span').filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.textContent); if (cut.length) return `coupé : ${cut.join()}`;
    const bad = [...box.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src); if (bad.length) return `image : ${bad.join()}`;
    return /\b(x_\w+|undefined|NaN|BÊTA|TEST)\b/.test(box.innerText.replace(/\(TEST\)/g, '')) ? `texte brut : ${box.innerText}` : true;
  }, root); check(`${name} : tient à l'écran`, r === true, String(r)); };
  const ORD = '.cr-creature .crx:not(.is-givre)', WORLD = '.cr-creature .crx.is-givre';
  const back = uid => db.prepare("UPDATE creature_explorations SET started_ms = started_ms - 3600000, ends_ms = ends_ms - 3600000 WHERE user_id = ? AND status = 'away'").run(uid);
  const rest = uid => db.prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE owner_id = ?').run(uid);
  const runs = uid => db.prepare('SELECT * FROM creature_explorations WHERE user_id = ? ORDER BY id').all(uid), qty = (uid, i) => db.prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, i)?.qty ?? 0;
  const trial = async (s, shots) => {
    const T = '#trial-world-modal', t = Date.now(), press = async (re, last) => { const b = s.page.locator(`${T} .wc-go:visible`, { hasText: re }).first(); await b.waitFor({ timeout: 35000 }); await b.click(); if (!last) await pause(350); };
    await s.page.waitForSelector(`${T} .fyd-pic`); await pause(300); await fits(s, `essai départ ${shots}`, '.fyd-box'); await s.shot(`essai-${shots}`); const first = await s.txt(T);
    await press(/Partir en expédition/); await press(/Récupérer/); check('essai : +5 XP et niveau 2', /\+5 XP/.test(await s.txt(T)) && /Niveau 2 atteint/.test(await s.txt(T)), await s.txt(T)); await fits(s, `essai retour ${shots}`, '.fyd-box'); await s.shot(`essai-retour-${shots}`);
    for (const p of [/Grotte du givre/, /Clairière/]) { await press(p); await press(/Récupérer/); }
    check('essai : 2/2, départ spécial retiré, ordinaire ouvert', /2 \/ 2/.test(await s.txt(T)) && /reviens demain/.test(await s.txt(T)) && await s.page.locator(`${T} .wc-go:visible`).count() === 1); await s.shot(`essai-limite-${shots}`);
    await press(/Partir en expédition/); await press(/Récupérer/, true); await pause(500); check('essai terminé en moins de 60 s', /repart quand même/.test(await s.txt(T)) && Date.now() - t < 60000, `${Date.now() - t}`); await fits(s, `essai fin ${shots}`, '.fyd-box'); await s.shot(`essai-fin-${shots}`);
    results.push(`     durée de l'essai : ${Math.round((Date.now() - t) / 1000)} s`); return first;
  };
  const jobs = {
    fiche: async () => {
      const s = await open('a', 390, 844, true), { page, uid } = s, nv = s.own('givrelutin', 'noel_2026'); await s.diglings();
      const card = await s.txt('.cr-creature'); check('fiche : niveau 1, XP, historique, sacoche ou rien, deux sections', /Niveau 1/.test(card) && /0 \/ 20 XP/.test(card) && /Expéditions/.test(await s.txt(ORD)) && /Monde de Niviko/.test(await s.txt(WORLD)) && /0 \/ 2/.test(await s.txt(WORLD)) && !/ne gagne pas/.test(card), card);
      check('ordinaire : 30 min ⚡10, +5 XP ; monde : 15 min ⚡30, +2 XP', /30 min · ⚡10/.test(await s.txt(ORD)) && /\+5 XP/.test(await s.txt(ORD)) && /15 min · ⚡30/.test(await s.txt(WORLD)) && /\+2 XP/.test(await s.txt(WORLD)), `${await s.txt(ORD)} / ${await s.txt(WORLD)}`);
      await fits(s, 'fiche 390', '.cr-creature'); await s.shot('fiche-390', '.cr-creature'); await s.shot('ordinaire-390', ORD); await s.shot('monde-390', WORLD);
      await page.locator(`${ORD} .crx-go`).first().evaluate(b => { b.click(); b.click(); }); await page.waitForSelector(`${ORD} .crx-live`); check('ordinaire : un seul départ, monde masqué pendant la sortie', runs(uid).length === 1 && /"mode":"normal"/.test(runs(uid)[0].params) && await page.locator(WORLD).count() === 0);
      await s.diglings(); check('F5 : sortie retrouvée', await page.locator(`${ORD} .crx-live`).count() === 1); back(uid); await s.diglings(); await page.locator('.crx-claim').first().click(); await page.waitForSelector('#trips-recap .trp-xp'); await page.click('#trips-recap [data-k="main"]'); await page.waitForSelector('#trips-recap', { state: 'detached' }); await pause(300);
      check('retour : bois et +5 XP', qty(uid, 'bois') >= 2 && db.prepare('SELECT xp FROM creatures WHERE uuid = ?').get(nv).xp === 5 && /5 \/ 20 XP/.test(await s.txt('.cr-creature'))); await s.shot('retour-390', ORD);
      for (const i of [0, 1]) { rest(uid); await s.diglings(); await page.locator(`${WORLD} .crx-go`).nth(i).click(); await page.waitForSelector(`${WORLD} .crx-live`); if (!i) { check('sortie spéciale : titre et décor de son monde', /Monde de Niviko/.test(await s.txt(WORLD)) && /grotte_givre/.test(await page.locator(`${WORLD} .crx-scene`).getAttribute('style'))); await s.shot('sortie-speciale-390', WORLD);
        await page.click('.cr-bback'); await page.locator('[data-disc-node="cre:adventures"]').first().click(); await page.locator('[data-k="tab-runs"]').click(); await page.locator('.dst-run').first().click(); await page.waitForSelector('.xpl-run'); await pause(300); check('aventures : sortie spéciale nommée', /Grotte du givre/.test(await s.txt('.xpl-run')), await s.txt('.xpl-run')); await page.keyboard.press('Escape'); await pause(200); }
        back(uid); await s.diglings(); await page.locator('.crx-claim').first().click(); await page.waitForSelector('#trips-recap .trp-xp'); await page.click('#trips-recap [data-k="main"]'); await page.waitForSelector('#trips-recap', { state: 'detached' }); await pause(300); }
      check('ressources exclusives : une de chaque', qty(uid, 'glace_antique') === 1 && qty(uid, 'eclat_etoile_noel') === 1); rest(uid); await s.diglings();
      check('2/2 : départs spéciaux inactifs, ordinaire actif', /2 \/ 2/.test(await s.txt(WORLD)) && /Reviens demain/.test(await s.txt(WORLD)) && await page.locator(`${WORLD} .crx-go:enabled`).count() === 0 && await page.locator(`${ORD} .crx-go`).first().isEnabled()); await fits(s, 'limite 390', '.cr-creature'); await s.shot('limite-390', WORLD);
      const r = await page.evaluate(c => fetch('/api/creatures/explore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creatureUuid: c, zoneId: 'grotte_givre', requestId: 'force229force' }) }).then(async x => [x.status, (await x.json()).code]), nv); check('troisième sortie forcée : refusée par le serveur', r[0] === 409 && r[1] === 'daily_limit', r); errors.splice(0, errors.length, ...errors.filter(e => !/^409 .*explore$/.test(e)));
      const s2 = await open('a2', 1280, 900, false, 'fr', s.name); await s2.diglings(); check('second appareil : même compteur', /2 \/ 2/.test(await s2.txt(WORLD))); await fits(s2, 'fiche PC', '.cr-creature'); await s2.shot('fiche-pc', '.cr-creature'); await s2.shot('monde-pc', WORLD);
      await page.locator(`${ORD} .crx-go`).first().click(); await page.waitForSelector(`${ORD} .crx-live`); check('après 2/2 : expédition ordinaire partie', runs(uid).length === 4);
    },
    petit: async () => {
      const s = await open('b', 320, 640, true); s.own('givrelutin', 'noel_2026'); s.own('mousselin', 'parrains'); await s.diglings(); await fits(s, 'fiche 320', '.cr-creature'); await s.shot('fiche-320', '.cr-creature'); await s.shot('ordinaire-320', ORD); await s.shot('monde-320', WORLD);
      check('autre Digling : pas de monde exclusif', await s.page.locator(WORLD).count() === 1 && await s.page.locator('.cr-creature').count() === 1);
      const real = () => JSON.stringify(['creatures', 'inventory_stock', 'creature_explorations', 'creature_xp_log'].map(t => db.prepare(`SELECT * FROM ${t} WHERE ${t === 'creatures' ? 'owner_id' : 'user_id'} = ?`).all(s.uid))), was = real();
      await openTrial(s.page, 'world_trial'); const first = await trial(s, '320'); check('essai : isolation dite, Niviko nommé (déjà éclos)', /aucune ressource réelle/.test(first) && /Niviko/.test(first), first); check('essai : rien de réel', real() === was);
    },
    sans: async () => {
      const s = await open('c', 390, 844, true); db.prepare("INSERT OR REPLACE INTO season_rankings (season_id, user_id, max_depth) VALUES ((SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1), ?, 60)").run(s.uid); await s.page.goto(BASE + '/'); await s.page.waitForFunction(() => _invAccess.inventory); await s.page.evaluate(() => _openEggInventory()); await s.page.waitForSelector('.cr-pg-step').catch(async e => { await s.page.screenshot({ path: `${SHOTS}/p229-echec.png` }); throw e; }); await pause(300); await openTrial(s.page, 'world_trial'); await s.page.waitForSelector('#trial-world-modal .fyd-pic'); const t = await s.txt('#trial-world-modal'); check('sans Niviko : essai ouvert, espèce tue', /Digling mystère/.test(t) && !/Niviko/.test(t), t); await s.shot('essai-mystere-390');
    },
    ...Object.fromEntries(['en', 'nl', 'es'].map(l => [l, async () => { const s = await open(l, 320, 640, true, l); s.own('givrelutin', 'noel_2026'); await s.diglings(); await fits(s, `fiche 320 ${l}`, '.cr-creature'); await s.shot(`monde-320-${l}`, WORLD); await openTrial(s.page, 'world_trial'); await s.page.waitForSelector('#trial-world-modal .fyd-pic'); await pause(300); await fits(s, `essai 320 ${l}`, '.fyd-box'); }])),
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n').slice(0, 4).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
