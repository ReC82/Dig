/**
 * Parcours Chromium réel #215 — Résonances (serveur de TEST, base neuve) : éclosion réelle d'un œuf trouvé en minant (chances de TEST portées à
 * 100 % par l'API du panel), révélation, fiche, filtres, liste de la maison, expédition, 4 langues, 320 / 390 / PC, animations réduites, panel.
 *
 *   DB_FILE=<base> PORT=3215 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 ADMIN_SECRET=<≥ 32 car.> node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3215 DIG_E2E_DB=<base> DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> DIG_E2E_CHROME=<binaire> NODE_PATH=<…> node test/e2e/resonance-215.e2e.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { DIG_E2E_BASE: BASE = 'http://127.0.0.1:3215', DIG_E2E_DB: DBF, DIG_E2E_SHOTS: SHOTS = '/tmp', DIG_E2E_CHROME: exe, DIG_E2E_ADMIN: ADMIN } = process.env;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
let fails = 0;
const check = (name, ok, extra) => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(extra)}`}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [1280, 900, 'pc'], [390, 844, '390']];
const setOdds = odds => fetch(`${BASE}/api/admin/creatures/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: JSON.stringify({ resonance: { odds } }) }).then(r => r.status);
(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: exe }), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
    addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal, #whatsnew-recap { display: none !important; }'; document.head.appendChild(e); }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/');
  const name = `res215${Date.now() % 100000}`;
  await page.evaluate(n => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, email: `${n}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  let n = 0;
  const ins = (species, edition, res, channel = 'mining') => { const cu = crypto.randomUUID(), egg = crypto.randomUUID(), s = 90000 + ++n;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid) VALUES (?, 'real', ?, ?, ?, ?, ?, ?, 'hatched', ?)").run(egg, edition, species, s, channel, uid, uid, cu);
    db.prepare(`INSERT INTO creatures (uuid, scope, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, resonance, hatched_at)
      VALUES (?, 'real', ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, ?, datetime('now', ?))`).run(cu, egg, edition, species, s, uid, uid, res, `-${n} minutes`); return cu; };
  const edOf = sp => db.prepare('SELECT id FROM creature_editions WHERE species_id = ? ORDER BY id').get(sp).id;
  const leg = ins('ripplo', edOf('ripplo'), 'legendaire'); ins('embrik', edOf('embrik'), 'epique'); ins('tuftik', edOf('tuftik'), 'rare'); ins('mousselin', edOf('mousselin'), null);
  db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
  [[3, 3], [4, 3]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
  db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(uid);
  const inc = Number(db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'incubateur', 16, 12, 2, 2)").run(uid).lastInsertRowid);
  db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'charbon', 100) ON CONFLICT(user_id, item) DO UPDATE SET qty = 100").run(uid);
  const home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => DigVillage.isAllowed(), null, { timeout: 10_000 }); await pause(500); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); };
  const over = sel => page.evaluate(s => [...document.querySelectorAll(`${s} *`)].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth > 0 && !e.closest('.crx-scene, .cr-portrait, .cri-hatch-stage, .vil-top, .vil-scr-title, .dga-demo')).map(e => `${e.className}:${e.textContent.slice(0, 30)}`).slice(0, 4).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []), sel);
  const shots = async (tag, sel, at) => { for (const [w, h, s] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(200); if (at) await page.locator(at).first().evaluate(e => e.scrollIntoView({ block: 'center' })); await pause(150);
    const o = await over(sel); check(`${tag} ${s} : aucun débordement`, !o.length, o); await page.screenshot({ path: `${SHOTS}/res215-${tag}-${s}.png` }); } };
  const tab = async () => { await home(); await page.evaluate(() => _openCreatureSheet(null)); await page.waitForSelector('#creatures-panel .cr-creature'); await pause(500); };
  const cards = () => page.locator('#creatures-panel .cr-creature').count();

  // ── Collection : fiches, badge, filtre, aide ──
  await tab();
  const badges = await page.locator('#creatures-panel .cr-res-badge').allInnerTexts();
  check('trois badges, aucun pour le Digling Normal', badges.join() === 'Résonance légendaire,Résonance épique,Résonance rare' && await cards() === 4, [badges, await cards()]);
  check('cristaux chargés', await page.evaluate(async () => { const l = [...document.querySelectorAll('#creatures-panel .cr-res-fx img')]; l.forEach(i => { i.loading = 'eager'; }); await Promise.all(l.map(i => i.decode())); return l.length >= 3 && l.every(i => i.naturalWidth === 192); }));
  await shots('collection', '#creatures-panel', '#creatures-panel .cr-origins');
  const chip = t => page.locator(`#creatures-panel .cr-origin[aria-label="${t}"]`);
  await chip('Résonance épique').click(); await pause(200);
  check('filtre : une seule fiche, puce indiquée', await cards() === 1 && await chip('Résonance épique').getAttribute('aria-pressed') === 'true', await cards());
  await page.locator('#creatures-panel [aria-label="Filtrer par Résonance"] .cr-origin').first().click(); await pause(200);
  check('filtre retiré', await cards() === 4, await cards());
  check('puces ≥ 44 px', await page.evaluate(() => [...document.querySelectorAll('#creatures-panel .cr-origin')].every(b => b.getBoundingClientRect().height >= 43)));
  const help = page.locator('#creatures-panel .cr-res-help'); await help.locator('summary').click();
  const ht = (await help.innerText()).replace(/\s/g, ' ');
  check('aide : chances publiques, pas de grotte annoncée', /rare 4 %, épique 0,9 %, légendaire 0,1 %/.test(ht) && !/grotte/.test(ht), ht);
  for (const l of ['en', 'nl', 'es', 'fr']) { await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await tab(); const o = await over('#creatures-panel'); const t = await page.locator('.cr-res-badge').first().innerText();
    check(`${l} 320 : ${t}`, !o.length && !/rz_/.test(await page.locator('#creatures-panel').innerText()), o); }
  await page.setViewportSize({ width: 390, height: 844 });

  // ── Maison du village et expédition ──
  await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(500);
  await page.evaluate(() => DigVillage.goTo('maison')); await page.waitForSelector('.vil-dig-tile'); await pause(400);
  check('maison : portraits avec Résonance', await page.locator('.vil-dig-ava.cr-res').count() === 3);
  await page.locator('.vil-dig-tile').click(); await page.waitForSelector('.crm-row'); await pause(300);
  check('liste : Résonance lue par le lecteur d\'écran', /Résonance légendaire/.test(await page.locator('.crm-row').first().getAttribute('aria-label')));
  await page.screenshot({ path: `${SHOTS}/res215-liste-390.png` });
  const dep = await page.evaluate(async u => { const d = await (await fetch('/api/creatures')).json(), c = d.creatures.find(x => x.uuid === u), z = c.exploration.zones.find(z => !z.locked) || c.exploration.zones[0];
    return (await fetch('/api/creatures/explore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creatureUuid: u, zoneId: z.id, requestId: crypto.randomUUID().replace(/-/g, ''), controllerId: _tabId }) })).status; }, leg);
  await page.evaluate(u => _openCreatureSheet(u), leg); await page.waitForSelector('#creatures-panel .cr-creature'); await pause(900);
  check('expédition : effet autour du marcheur', dep === 200 && await page.locator('.crx-walker.res-legendaire .cr-res-fx').count() === 1, dep);
  await page.screenshot({ path: `${SHOTS}/res215-fiche-390.png` });

  // ── Éclosion réelle (chances de TEST) ──
  check('panel : somme fausse refusée', await setOdds({ normal: 95, rare: 4, epique: 0.9, legendaire: 0.2 }) === 400);
  for (const [lvl, label] of [['epique', 'Résonance épique'], ['normal', null]]) {
    await setOdds({ normal: 0, rare: 0, epique: 0, legendaire: 0, [lvl]: 100 });
    const uuid = crypto.randomUUID();
    db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, provenance, seen_at) VALUES (?, 'real', ?, 'pebbo', ?, 'mining', ?, ?, 'stored', '{\"source\":\"mining\"}', datetime('now'))").run(uuid, edOf('pebbo'), 95000 + ++n, uid, uid);
    await home(); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-canvas'); await pause(400);
    await page.evaluate(id => DigVillage._test.openScreen(id), inc); await page.locator('.cri-pick button').first().click(); await page.waitForSelector('.cri-gauges'); await pause(300);
    db.prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs') WHERE egg_uuid = ?").run(uuid);
    await page.evaluate(id => { switchView('dig'); switchView('village'); }, inc); await pause(600); await page.evaluate(id => DigVillage._test.openScreen(id), inc); await page.waitForSelector('.cri-hatch'); await pause(300);
    check(`${lvl} : aucun indice avant l'éclosion`, !/[Rr]ésonance/.test(await page.locator('.vil-bscreen').innerText()) && await page.locator('.vil-bscreen .cr-res').count() === 0);
    await page.locator('.cri-hatch').click(); await page.waitForSelector('.cri-hatch-scene.is-reveal'); await pause(1200);
    const b = await page.locator('.cri-hatch-scene .cr-res-badge').allInnerTexts();
    check(`${lvl} : révélation`, label ? b.join() === label && await page.locator('.cri-reveal.res-epique .cr-res-fx').count() === 1 : !b.length && await page.locator('.cri-reveal.cr-res').count() === 0, b);
    check(`${lvl} : enregistré`, db.prepare('SELECT resonance r FROM creatures WHERE egg_uuid = ?').get(uuid).r === lvl);
    if (label) await shots('revelation', '.cri-hatch-scene');
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await setOdds({ normal: 95, rare: 4, epique: 0.9, legendaire: 0.1 });

  // ── Animations réduites et panel ──
  await page.emulateMedia({ reducedMotion: 'reduce' }); await tab();
  check('animations réduites : effet présent, immobile', await page.evaluate(() => { const i = document.querySelector('.cr-res-fx i'); return !!i && getComputedStyle(i).animationName === 'none' && getComputedStyle(i).opacity === '1'; }));
  const ad = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); ad.on('pageerror', x => errors.push(`admin ${x.message}`));
  await ad.goto(BASE + '/admin/'); await ad.fill('#secret-input', ADMIN); await ad.click('#secret-btn'); await ad.waitForSelector('#admin-app:not(.hidden)');
  await ad.evaluate(() => { location.hash = '#a/resonances'; }); await ad.waitForSelector('#cre-rz-prev figure'); await pause(600);
  const count = () => db.prepare('SELECT (SELECT COUNT(*) FROM creature_eggs) + (SELECT COUNT(*) FROM creatures) + (SELECT COUNT(*) FROM creature_ops) n').get().n, n0 = count();
  await ad.selectOption('#cre-rz-sp', 'glinto'); await pause(500);
  check('panel : quatre aperçus, rien n\'est créé', await ad.locator('#cre-rz-prev figure').count() === 4 && await ad.locator('#cre-rz-prev .cr-res').count() === 3 && count() === n0);
  check('panel : chances affichées', await ad.inputValue('#cre-rz-legendaire') === '0.1' && /Épique 2/.test(await ad.innerText('#cre-rz-state')), await ad.innerText('#cre-rz-state'));
  await ad.locator('#cre-rz-prev').scrollIntoViewIfNeeded(); await ad.screenshot({ path: `${SHOTS}/res215-panel.png` });
  await ad.fill('#cre-rz-rare', '5'); await ad.click('#cre-rz-save'); await pause(500);
  check('panel : somme fausse refusée, message clair', /exactement 100/.test(await ad.innerText('#cre-msg')), await ad.innerText('#cre-msg'));
  await ad.fill('#cre-rz-rare', '4'); await ad.click('#cre-rz-save'); await pause(500);
  check('panel : enregistré', /Résonances enregistrées/.test(await ad.innerText('#cre-msg')), await ad.innerText('#cre-msg'));
  check('aucune erreur de page', !errors.length, errors);
  await browser.close(); console.log(fails ? `${fails} échec(s)` : 'TOUT OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
