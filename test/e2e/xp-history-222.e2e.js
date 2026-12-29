/**
 * Parcours Chromium #222 — historique d'XP dans la fiche d'un Digling : replié par défaut, ouverture, lieux et niveaux, page suivante, filtre,
 * gain reçu pendant l'ouverture, réouverture, second appareil, autre joueur refusé, Niviko, niveau maximum, 4 langues, 320 / 390 / PC.
 *
 *   DB_FILE=<base> PORT=3222 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js      (serveur de TEST, base neuve)
 *   DIG_E2E_BASE=http://127.0.0.1:3222 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_CHROME=<binaire> NODE_PATH=<…> node test/e2e/xp-history-222.e2e.js
 */
const { chromium } = require('playwright-core');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { DIG_E2E_BASE: BASE = 'http://127.0.0.1:3222', DIG_E2E_DB: DBF, DIG_E2E_SHOTS: SHOTS = '/tmp', DIG_E2E_CHROME: exe } = process.env;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
let fails = 0;
const check = (name, ok, extra) => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(extra)}`}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: exe }), errors = [];
  const device = async () => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }); });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); await p.goto(BASE + '/'); return p; };
  const post = (p, u, b) => p.evaluate(([u, b]) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.status), [u, b]);
  const join = async p => { const n = `xp222${crypto.randomBytes(3).toString('hex')}`; await post(p, '/api/register', { username: n, email: `${n}@example.invalid`, password: 'secret123' }); return { n, id: db.prepare('SELECT id FROM users WHERE username = ?').get(n).id }; };
  const page = await device(), me = await join(page), uid = me.id;
  let serial = 90000 + uid * 10;
  const ins = (species, edition) => { const cu = crypto.randomUUID(), egg = crypto.randomUUID(), n = ++serial;
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid) VALUES (?, 'real', 0, ?, ?, ?, 'admin', ?, ?, 'hatched', ?)`).run(egg, edition, species, n, uid, uid, cu);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
      VALUES (?, 'real', 0, ?, ?, ?, ?, ?, ?, 'f', 'commun', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, egg, edition, species, n, uid, uid); return cu; };
  const moss = ins('mousselin', 'parrains'), lith = ins('lithor', 'parrains'), nivi = ins('givrelutin', 'noel_2026');
  const at = m => `datetime('now', '-${m} minutes')`;
  const lvl = x => { let l = 1; while (l < 10 && x >= l * 20 + 5 * l * (l - 1)) l++; return l; };
  const log = (cu, source, ref, xp, min) => { const r = db.prepare('SELECT level, xp FROM creatures WHERE uuid = ?').get(cu), to = lvl(r.xp + xp);
    db.prepare(`INSERT INTO creature_xp_log (user_id, creature_uuid, source, ref, xp, level_from, level_to, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ${at(min)})`).run(uid, cu, source, ref, xp, r.level, to);
    db.prepare('UPDATE creatures SET xp = xp + ?, level = ? WHERE uuid = ?').run(xp, to, cu); };
  const trip = (cu, zone, min) => { const id = crypto.randomUUID(); db.prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params, status, claimed_ms) VALUES (?, ?, ?, 0, ?, 1, 2, 10, '{}', '{"mode":"normal","xp":5}', 'claimed', 3)`).run(id, uid, cu, zone); log(cu, 'expedition', id, 5, min); };
  const camp = (cu, program, xp, got, min) => { const id = db.prepare("INSERT INTO training_sessions (user_id, creature_uuid, program, xp, coins, version, status, started_ms, ready_ms, closed_ms) VALUES (?, ?, ?, ?, 0, 1, 'done', 1, 2, 3)").run(uid, cu, program, xp).lastInsertRowid; log(cu, 'training', `session:${id}`, got, min); };
  const cave = (cu, stage, min) => { const id = crypto.randomUUID(); db.prepare(`INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, status, state, params, stamina_cost, started_ms, ended_ms) VALUES (?, 'real', ?, 'calcaire', ?, ?, ?, 'won', '{}', '{}', 10, 1, 2)`).run(id, uid, stage, cu, id); log(cu, 'cave', id, 10, min); };
  for (let i = 0; i < 7; i++) trip(moss, 'lisiere', 9000 - i * 600);
  camp(moss, 'court', 10, 10, 1500); camp(moss, 'long', 40, 40, 700); cave(moss, 'salle', 30);
  db.prepare('UPDATE creatures SET xp = 535, level = 9 WHERE uuid = ?').run(lith); camp(lith, 'long', 40, 5, 60);

  // Une fiche à la fois depuis #252 : `who` = Digling ouvert depuis sa carte.
  const open = async (p, who = moss) => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await pause(500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.evaluate(() => { switchView('collection'); }); await p.locator('#view-collection [role="tab"]:visible', { hasText: 'Diglings' }).first().click(); await p.locator(`.dgc[data-uuid="${who}"]`).click(); await p.waitForSelector('.cr-creature .cr-xh-btn').catch(async e => { await p.screenshot({ path: `${SHOTS}/xp222-echec.png` }); throw e; }); await pause(300); };
  const btn = (p, cu) => p.locator(`[aria-controls="cr-xh-${cu}"]`).first(), pan = cu => `.cr-xh[data-uuid="${cu}"]`;
  const rows = (p, cu) => p.locator(`${pan(cu)} .cr-xh-row`).allInnerTexts();
  await open(page);
  check('replié par défaut, bouton nommé, ≥ 44 px', await btn(page, moss).getAttribute('aria-expanded') === 'false' && !await page.locator(pan(moss)).isVisible() && (await btn(page, moss).boundingBox()).height >= 44 && /Historique d'XP/.test(await btn(page, moss).getAttribute('aria-label')));
  await open(page, nivi); const never = await page.locator('.cr-noxp').allInnerTexts();
  check('Niviko : niveau et historique comme les autres (#229)', never.length === 0 && await btn(page, nivi).count() === 1, never); await open(page);
  await btn(page, moss).click(); await page.waitForSelector(`${pan(moss)} .cr-xh-row`);
  let r = await rows(page, moss);
  check('8 lignes, la plus récente en haut : grotte et étape, +10 XP', r.length === 8 && /Victoire en grotte\nGrotte des Karstos · Salle des piliers/.test(r[0]) && /\+10 XP/.test(r[0]), r);
  check('longue séance : +40 XP et niveau atteint', /Entraînement\nLongue séance/.test(r[1]) && /\+40 XP/.test(r[1]) && /Niveau \d atteint/.test(r[1]), r[1]);
  await page.locator(`${pan(moss)} .cr-xh-more`).click(); await page.waitForFunction(s => document.querySelectorAll(`${s} .cr-xh-row`).length === 10, pan(moss));
  check('Voir plus : 10 lignes, puis plus de bouton', await page.locator(`${pan(moss)} .cr-xh-more`).count() === 0);
  await page.locator(`${pan(moss)} select`).selectOption('expedition'); await page.waitForFunction(s => document.querySelectorAll(`${s} .cr-xh-row`).length === 7, pan(moss));
  check('filtre Expédition : 7 lignes', (await rows(page, moss)).every(x => /Expédition\nLisière/.test(x) && /\+5 XP/.test(x)));
  await page.locator(`${pan(moss)} select`).selectOption(''); await page.waitForFunction(s => document.querySelectorAll(`${s} .cr-xh-row`).length === 8, pan(moss));
  for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
    await page.setViewportSize({ width: w, height: h }); await pause(250); await btn(page, moss).evaluate(e => e.closest('.cr-card').scrollIntoView({ block: 'start' }));
    const o = await page.evaluate(s => [document.documentElement.scrollWidth > innerWidth, ...[...document.querySelectorAll(`${s} *, .cr-level-head, .cr-level-head *`)].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className)], pan(moss));
    check(`${tag} : aucun débordement`, o.length === 1 && !o[0], o);
    const head = await page.locator('.cr-level-head').first().evaluate(e => [...e.children].map(x => { const b = x.getBoundingClientRect(); return [b.left, b.right]; }));
    check(`${tag} : niveau sur une ligne`, await page.locator('.cr-level-n').first().evaluate(e => e.getBoundingClientRect().height < 30));
    check(`${tag} : niveau, XP et bouton sans chevauchement`, head.every((b, i) => !i || b[0] >= head[i - 1][1] - 1), head);
    await page.screenshot({ path: `${SHOTS}/xp222-${tag}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, lith); await btn(page, lith).click(); await page.waitForSelector(`${pan(lith)} .cr-xh-row`); const mx = await page.locator(pan(lith)).innerText();
  check('niveau maximum : dit, gain plafonné signalé, historique partiel daté', /ne gagne plus d'XP/.test(mx) && /\+5 XP/.test(mx) && /limité par le niveau maximum/.test(mx) && /disponible à partir du/.test(mx), mx);
  await btn(page, lith).evaluate(e => e.closest('.cr-card').scrollIntoView({ block: 'start' })); await page.screenshot({ path: `${SHOTS}/xp222-max.png` });
  await open(page); await btn(page, moss).click(); await page.waitForSelector(`${pan(moss)} .cr-xh-row`); await btn(page, moss).click(); check('replié au second toucher', !await page.locator(pan(moss)).isVisible());
  trip(moss, 'lisiere', 0); await btn(page, moss).click(); await page.waitForFunction(s => /Expédition/.test(document.querySelector(`${s} .cr-xh-row`)?.innerText), pan(moss));
  check('réouverture : nouveau gain en haut', /Expédition/.test((await rows(page, moss))[0]));
  // Second appareil, puis un autre joueur
  const p2 = await device(); check('second appareil : connexion', await post(p2, '/api/login', { username: me.n, password: 'secret123' }) === 200);
  const read = p => p.evaluate(u => fetch(`/api/creatures/${u}/xp`).then(async r => [r.status, (await r.json()).items?.map(x => x.id)]), moss);
  check('second appareil : même historique', JSON.stringify(await read(p2)) === JSON.stringify(await read(page)));
  const p3 = await device(), no = await read(p3); await join(p3); const no2 = await read(p3);
  check('invité 401, autre joueur 404, aucune ligne', no[0] === 401 && no2[0] === 404 && !no[1] && !no2[1], [no, no2]);
  await page.route('**/api/creatures/*/xp*', x => x.abort()); await btn(page, moss).click(); await btn(page, moss).click(); await pause(400);
  check('réseau coupé : message et Réessayer', /Historique indisponible/.test(await page.locator(pan(moss)).innerText()) && await page.locator(`${pan(moss)} button`).count() >= 1); await page.unroute('**/api/creatures/*/xp*');
  for (const [l, re] of [['en', /Cave victory/], ['nl', /Overwinning in grot/], ['es', /Victoria en cueva/]]) {
    await page.evaluate(v => localStorage.setItem('dig_lang', v), l); await page.setViewportSize({ width: 320, height: 640 }); await open(page); await btn(page, moss).click(); await page.waitForSelector(`${pan(moss)} .cr-xh-row`);
    const o = await page.evaluate(() => [document.documentElement.scrollWidth > innerWidth, [...document.querySelectorAll('.cr-level-head')].some(e => e.scrollWidth > e.clientWidth + 1)]);
    check(`${l} : traduit, tient à 320 px`, re.test(await page.locator(pan(moss)).innerText()) && !o[0] && !o[1], o);
    await page.screenshot({ path: `${SHOTS}/xp222-${l}.png` });
  }
  check('aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close(); console.log(fails ? `${fails} ÉCHEC(S)` : 'TOUT EST VERT'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
