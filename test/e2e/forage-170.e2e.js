/**
 * (Barème public d'avant #205 : 2 h, ⚡40. Le parcours actuel des sorties de 30 min est expeditions-30min-205.e2e.js.)
 * Parcours Chromium réel #170 — régimes par espèce et butins naturels de recette (serveur de TEST seulement, base neuve,
 * décisions appliquées au démarrage).
 *  - Digling de recette (Opalisse) : 2 lieux, pastilles illustrées selon le régime ; régime simulé depuis l'API admin ;
 *    départ (double clic), retour, récupération, inventaire de recette, inventaire réel intact ;
 *  - Digling public (Fougerol) : régime affiché, Lisière et bois seulement ; 4 langues ; captures 320 / 390 / 1280 ;
 *  - ouverture publique simulée : 2 lieux, départ, récupération, crédit réel, inventaire ;
 *  - panel admin : tableau espèce × lieu et enregistrement.
 *
 *   DIG_HOLIDAY_GIFT=0 DB_FILE=<base> PORT=3170 ADMIN_SECRET=… node server/index.js        (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3170 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/forage-170.e2e.js
 *
 * Depuis l'ouverture publique (#171, 26/12) : parcours de RECETTE ; il referme d'abord la fonctionnalité dans la base de TEST.
 * Parcours réel : crops-opening-171.e2e.js.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3170';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const cache = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
// Chromium complet, sinon « headless shell » (seul installé sur la machine le 26/12)
const exe = [['chromium-', 'chrome-linux64/chrome'], ['chromium_headless_shell-', 'chrome-headless-shell-linux64/chrome-headless-shell']]
  .flatMap(([p, f]) => fs.readdirSync(cache).filter(d => d.startsWith(p)).sort().reverse().map(d => path.join(cache, d, f))).find(f => fs.existsSync(f));
if (!exe) throw new Error(`Chromium introuvable dans ${cache}`);
const SHOTS = process.env.DIG_E2E_SHOTS;
if (!SHOTS) throw new Error('DIG_E2E_SHOTS : dossier de captures obligatoire');
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

(async () => {
  for (const key of ['inventory', 'village']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #170' });
  const db = new Database(DBF);
  db.prepare("UPDATE creature_explore_settings SET data = json_set(data, '$.forage.public.enabled', json('false'), '$.forage.public.openedAt', NULL)").run();   // état d'avant l'ouverture publique
  const browser = await chromium.launch({ executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('response', r => { if (r.status() === 429) errors.push('429 ' + r.url()); if (r.status() === 404 && /assets/.test(r.url())) errors.push('404 ' + r.url()); });
  const shots = async (name, sel) => {
    for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
      await page.setViewportSize({ width: w, height: h });
      await pause(250);
      await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
      await pause(120);
      await page.screenshot({ path: `${SHOTS}/forage170-${name}-${tag}.png` });
      const over = await page.evaluate(s => { const b = document.querySelector(s); return b ? b.scrollWidth - b.clientWidth : -1; }, sel);
      check(`${name} ${tag} : aucun débordement`, over >= 0 && over <= 1, String(over));
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await page.goto(BASE + '/');
  const reg = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'mineur170', email: 'mineur170@example.invalid', password: 'secret123' }) })).status);
  check('inscription', reg === 200, String(reg));
  const uid = db.prepare("SELECT id FROM users WHERE username = 'mineur170'").get().id;
  const ins = (species, test) => {
    const egg = crypto.randomUUID(), cu = crypto.randomUUID(), ed = test ? 'recette' : 'fossile_nature';
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
      VALUES (?, 'real', ?, ?, ?, 1, 'admin', ?, ?, 'hatched', ?, ?)`).run(egg, test, ed, species, uid, uid, cu, test);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', ?, ?, ?, ?, 1, ?, ?, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, test, egg, ed, species, uid, uid, test);
  };
  ins('fougerol', 0); ins('opalisse', 1);
  const open = async () => {
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
    await pause(500);
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.evaluate(async () => { switchView('collection'); await DigCreatures.load(); });
    const inv = page.locator('button', { hasText: '🎒' }).first();
    if (await inv.count()) await inv.click().catch(() => null);
    await pause(400);
    await page.locator('.mon-tab', { hasText: 'Diglings' }).click().catch(async e => { await page.screenshot({ path: `${SHOTS}/echec.png` }); console.error(errors.join('\n')); throw e; });
    await page.waitForSelector('.crx.is-test', { timeout: 8000 });
    await pause(300);
  };
  // Relecture sur place (sans recharger la page : la limite de débit normale du serveur serait atteinte)
  const refresh = async lang => {
    await page.evaluate(async l => { if (l) I18n.setLang(l); await DigCreatures.load(); }, lang);
    await page.locator('.mon-tab').first().click();
    await page.locator('.mon-tab', { hasText: 'Diglings' }).click();
    await page.waitForSelector('.crx.is-test');
    await pause(400);
  };
  const read = () => page.evaluate(() => {
    const zone = z => ({ name: z.querySelector('strong').textContent, chips: [...z.querySelectorAll('.crx-chip')].map(c => c.textContent), imgs: [...z.querySelectorAll('.crx-chip img')].every(i => i.complete && i.naturalWidth > 0), fo: (z.querySelector('.crx-forage') || {}).textContent || null });
    const t = document.querySelector('.crx.is-test'), p = [...document.querySelectorAll('.crx')].find(b => !b.classList.contains('is-test'));
    return { diets: [...document.querySelectorAll('.cr-diet')].map(d => d.textContent.trim()), test: t && [...t.querySelectorAll('.crx-zone')].map(zone), pub: p && [...p.querySelectorAll('.crx-zone')].map(zone) };
  });
  const sim = d => admin('PUT', '/api/admin/creatures/explore', { forage: d });

  await open();
  let st = await read();
  check('régimes affichés sur les cartes', st.diets.some(d => /Herbivore/.test(d)) && st.diets.some(d => /Insectivore/.test(d)), JSON.stringify(st.diets));
  check('recette : 2 lieux, butins de l\'insectivore', st.test.length === 2 && /Insectes 1–4/.test(st.test[0].chips.join()) && /Soie/.test(st.test[0].chips.join()) && !/Baies/.test(st.test[0].chips.join()), JSON.stringify(st.test));
  check('public : Lisière seule, aucun butin naturel', st.pub.length === 1 && st.pub[0].fo === null && st.pub[0].chips.length === 0, JSON.stringify(st.pub));
  let r = await sim({ simulateDiet: 'omnivore' });
  check('régime simulé (panel)', r.status === 200, String(r.status));
  await refresh();
  st = await read();
  check('omnivore : plantes, insectes et graine 5 %, visuels chargés', st.test[0].imgs && st.test[1].imgs && /Baies/.test(st.test[0].chips.join()) && /Graine de roncier 5 %/.test(st.test[0].chips.join()) && /simulé/.test(st.test[0].fo), JSON.stringify(st.test[0]));
  await shots('zones-omnivore', '.crx.is-test');
  await sim({ simulateDiet: 'carnivore/piscivore' });
  await refresh();
  st = await read();
  check('piscivore : rien pour son régime en forêt, poisson au lac', /Rien pour son régime/.test(st.test[0].fo) && /Poisson 2–4/.test(st.test[1].chips.join()), JSON.stringify(st.test));
  // Sortie herbivore avec graine certaine
  await sim({ simulateDiet: 'herbivore', seedChancePct: 100 });
  await refresh();
  const real = () => JSON.stringify(db.prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? ORDER BY item').all(uid));
  const before = real();
  const go = page.locator('.crx.is-test .crx-go').nth(1);
  await Promise.all([go.click(), go.click({ timeout: 1200 }).catch(() => null)]);
  await page.waitForSelector('.crx.is-test .crx-live');
  const n = db.prepare('SELECT COUNT(*) n, MAX(zone_id) z FROM creature_explorations').get();
  check('double clic : une seule sortie, au lac', n.n === 1 && n.z === 'rives_lac', JSON.stringify(n));
  await shots('trajet', '.crx.is-test');
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');   // base de TEST : avance de 31 min
  db.prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE status = 'away'").run(31 * 60_000, 31 * 60_000);
  await refresh();
  const cl = page.locator('.crx-claim').first();
  await Promise.all([cl.click(), cl.click({ timeout: 1200 }).catch(() => null)]);
  await page.waitForSelector('.crx-chips.is-new');
  await pause(700);
  const loot = JSON.parse(db.prepare('SELECT loot FROM creature_explorations').get().loot);
  const reg2 = Object.fromEntries(db.prepare('SELECT item, SUM(qty) q FROM creature_explore_loot WHERE test = 1 AND credited = 0 GROUP BY item').all().map(x => [x.item, x.q]));
  check('butin de recette inscrit une fois, graine trouvée', reg2.graine_roseau === 1 && JSON.stringify(Object.entries(reg2).sort()) === JSON.stringify(Object.entries(loot).sort()), JSON.stringify(reg2));
  check('inventaire réel intact', real() === before);
  await page.evaluate(() => { document.querySelector('.crx-bag').open = true; });
  check('inventaire de recette illustré', await page.evaluate(() => /Graine de roseau ×1/.test(document.querySelector('.crx-bag').textContent)));
  await shots('butin', '.crx.is-test');
  for (const [l, re] of [['en', /Herbivore/], ['nl', /Herbivoor/], ['es', /Herbívoro/]]) {
    await refresh(l);
    st = await read();
    check(`langue ${l}`, st.diets.some(d => re.test(d)) && st.test[1].chips.length > 0 && !/x_|undefined/.test(st.test[1].fo), st.test[1].fo);
  }
  // Ouverture publique (en production : décision conjointe de #171, openPublicForage) simulée dans la base de TEST
  await sim({ public: { seedChancePct: 100 } });
  const xs = JSON.parse(db.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data);
  Object.assign(xs.forage.public, { enabled: true, openedAt: new Date().toISOString() });
  db.prepare('UPDATE creature_explore_settings SET data = ? WHERE id = 1').run(JSON.stringify(xs));
  await refresh('fr');
  st = await read();
  check('public ouvert : 2 lieux, herbivore, visuels', st.pub.length === 2 && st.pub.every(z => z.imgs) && /Baies/.test(st.pub[0].chips.join()) && /Graine de lampiole 50 %/.test(st.pub[1].chips.join()) && !/Insectes|de roseau/.test(JSON.stringify(st.pub)), JSON.stringify(st.pub));
  await shots('public-zones', '.crx:not(.is-test)');
  await page.locator('.crx:not(.is-test) .crx-go').nth(1).click();
  await page.waitForSelector('.crx:not(.is-test) .crx-live');
  db.prepare("UPDATE creature_explorations SET started_ms = started_ms - ?, ends_ms = ends_ms - ? WHERE status = 'away'").run(121 * 60_000, 121 * 60_000);
  await refresh();
  const pc = page.locator('.crx:not(.is-test) .crx-claim');
  await Promise.all([pc.click(), pc.click({ timeout: 1200 }).catch(() => null)]);
  await page.waitForSelector('.crx:not(.is-test) .crx-chips.is-new');
  await pause(700);
  const pl = JSON.parse(db.prepare('SELECT loot FROM creature_explorations WHERE test = 0').get().loot), own = Object.fromEntries(JSON.parse(real()).map(r => [r.item, r.qty]));
  check('butin public crédité une fois au stock réel', Object.keys(pl).length > 1 && Object.entries(pl).every(([i, q]) => own[i] === q), JSON.stringify([pl, own]));
  check('message « ajouté à ton inventaire »', await page.evaluate(() => { const t = document.querySelector('.crx:not(.is-test) .cri-msg').textContent; return /Ajouté à ton inventaire/.test(t) && !/recette/i.test(t); }));
  await shots('public-butin', '.crx:not(.is-test)');
  await page.locator('.mon-tab').first().click();
  await pause(900);
  check('visible dans l\'inventaire', await page.evaluate(re => new RegExp(re).test(document.body.innerText), pl.graine_ble ? 'Graine de blé' : 'Graine de lampiole'));
  for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) { await page.setViewportSize({ width: w, height: h }); await pause(250); await page.screenshot({ path: `${SHOTS}/forage170-inventaire-${tag}.png` }); }
  r = await admin('GET', '/api/admin/creatures');
  const row = r.body && r.body.exploration && r.body.exploration.forage.species.find(s => s.id === 'nacrelle');
  check('panel : aperçu espèce × lieu', !!row && row.key === 'carnivore/piscivore', JSON.stringify(row && row.key));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/admin/`); await page.fill('#secret-input', process.env.DIG_E2E_ADMIN); await page.click('#secret-btn');
  await page.waitForSelector('#admin-app:not(.hidden)'); await pause(400);
  await page.evaluate(() => { location.hash = '#creatures/tests'; });
  await page.waitForFunction(() => document.querySelectorAll('#cre-fo-rows tr').length > 5);
  await page.evaluate(() => { const d = document.getElementById('cre-forage'); d.open = true; d.scrollIntoView(); });
  await page.selectOption('#cre-fo-sim', ''); await page.fill('#cre-fo-seed', '5'); await page.click('#cre-fo-save'); await pause(700);
  const fo = JSON.parse(db.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get().data).forage;
  check('panel : formulaire enregistré (régime réel, graine 5 %)', fo.simulateDiet === null && fo.seedChancePct === 5 && fo.enabled === true && fo.public.enabled === true && fo.public.tables.lisiere.length === 8, JSON.stringify([fo.simulateDiet, fo.seedChancePct]));
  await page.evaluate(() => document.getElementById('cre-forage').scrollIntoView());
  await page.screenshot({ path: `${SHOTS}/forage170-panel.png` });
  check('aucune erreur JavaScript ni visuel absent', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  db.close();
  console.log(results.join('\n'));
  const fails = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(results.filter(x => x.startsWith('FAIL')).join('\n')); console.error(e); process.exit(1); });
