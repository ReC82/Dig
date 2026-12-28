/**
 * Parcours Chromium réel #186 — progression visuelle et sens de marche des expéditions (serveur de TEST, base neuve).
 * Horloge simulée : les dates de l'expédition sont reculées dans la base de TEST, aucune attente réelle.
 * Digling × durée : Opalisse 30 min (essai), Pebbo 30 min et Mousselin 4 h (réels), Niviko 2 h, Nacrelle 2 h (regarde à droite).
 * Puis un trajet complet de 40 s en temps réel, relevé chaque seconde : vitesse constante, demi-tour à la moitié, sans saut.
 * À chaque étape : place mesurée à l'écran, orientation réelle de l'image, barre et compte à rebours, puis captures.
 *
 *   DB_FILE=<base> PORT=3186 RATE_LIMIT=off ADMIN_SECRET=… node server/index.js   (sans NODE_ENV=test : décisions appliquées)
 *   DIG_E2E_BASE=http://127.0.0.1:3186 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/expedition-walk-186.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3186';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.HOME + '/.cache/ms-playwright/';
const dir = fs.readdirSync(PW).filter(d => /^chromium/.test(d)).sort().pop();
const EXE = ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell'].map(f => PW + dir + '/' + f).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
let ok = 0, ko = 0;
const check = (name, cond, extra = '') => { cond ? ok++ : ko++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra && !cond ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const MIN = 60_000;
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) });
const CASES = [
  { sp: 'opalisse', img: '80a45d778758774b', ed: 'recette', test: 1, mode: 'test', min: 30, zone: 'lisiere', native: 'left' },
  { sp: 'givrelutin', img: 'edba2ebba5479b83', ed: 'noel_2026', test: 0, mode: 'givre', min: 120, zone: 'grotte_givre', native: 'left' },
  { sp: 'nacrelle', img: 'ec174b811c05ce21', ed: 'parrains', test: 0, mode: 'normal', min: 120, zone: 'lisiere', native: 'right' },
  { sp: 'pebbo', img: '553894937e4d2c57', ed: 'palier_50', test: 0, mode: 'normal', min: 30, zone: 'lisiere', native: 'left' },
  { sp: 'mousselin', img: '8bdab4a562d29c63', ed: 'premiers_pas', test: 0, mode: 'normal', min: 240, zone: 'lisiere', native: 'left' },
];
// [nom, part du temps écoulée ou ms restantes, étape, place 0–1 attendue, sens de marche]
const STEPS = [['depart', 0.01, 'depart', 0.02, 'right'], ['aller-20', 0.2, 'depart', 0.4, 'right'], ['aller-25', 0.25, 'depart', 0.5, 'right'],
  ['avant-milieu', 0.48, 'explore', 0.96, 'right'], ['milieu', 0.501, 'explore', 0.998, 'left'], ['retour-75', 0.75, 'return', 0.5, 'left'], ['retour-90', 0.9, 'return', 0.2, 'left'],
  ['1min', { left: MIN }, 'return', null, 'left'], ['zero', { left: 0 }, 'back', 0, 'left']].filter(x => !process.env.DIG_E2E_STEP || x[0] === process.env.DIG_E2E_STEP);

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #186' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/');
  await page.evaluate(async () => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'marche186', email: 'marche186@example.invalid', password: 'secret123' }) }));
  const uid = db.prepare("SELECT id FROM users WHERE username = 'marche186'").get().id;
  db.exec('DROP TRIGGER IF EXISTS trg_creature_expl_frozen');
  const now = Date.now();
  CASES.forEach((k, i) => {
    const egg = crypto.randomUUID(); k.cu = crypto.randomUUID(); k.serial = 900 + i;
    db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test)
      VALUES (?, 'real', 1, ?, ?, ?, 'admin', ?, ?, 'hatched', ?, ?)`).run(egg, k.ed, k.sp, k.serial, uid, uid, k.cu, k.test);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 1, ?, ?, ?, ?, ?, ?, 'f', 'rare', 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(k.cu, egg, k.ed, k.sp, k.serial, uid, uid, k.test);
    db.prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, status, started_ms, ends_ms, stamina_cost, loot, params)
      VALUES (?, ?, ?, ?, ?, 'away', ?, ?, 30, '{"bois":3}', ?)`).run(crypto.randomUUID(), uid, k.cu, k.test, k.zone, now, now + k.min * MIN, JSON.stringify({ mode: k.mode }));
  });
  const setAt = when => { for (const k of CASES) {
    const d = k.min * MIN, t = Date.now(), end = typeof when === 'number' ? t + d * (1 - when) : t + when.left;
    db.prepare("UPDATE creature_explorations SET started_ms = ?, ends_ms = ? WHERE creature_uuid = ?").run(Math.round(end - d), Math.round(end), k.cu);
  } };
  const open = async () => {
    await page.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); switchView('collection'); });
    await pause(300);
    await page.evaluate(() => DigCreatures.load());
    await page.locator('#coll-tab-week').click();   // onglet quitté puis rouvert : vraie réouverture
    await page.locator('#coll-tab-creatures').click().catch(async e => { await page.screenshot({ path: `${SHOTS}/walk186-echec.png` }); throw e; });
    await page.waitForFunction(n => document.querySelectorAll('.crx-live').length === n, CASES.length, { timeout: 6000 }).catch(async e => {
      await page.screenshot({ path: `${SHOTS}/walk186-echec.png` });
      console.error(JSON.stringify(await page.evaluate(async () => (await (await fetch('/api/creatures')).json()).creatures.map(c => [c.speciesId, c.exploration?.mode, c.exploration?.current?.phase]))));
      throw e;
    });
  };
  const reload = async () => {
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.addStyleTag({ content: '#pvp-intro, #discovery-modal { display: none !important; }' });
    await pause(1500);
    await open(); await pause(400);
  };
  // Mesures réelles : bord gauche du Digling dans la scène et signe de l'échelle horizontale appliquée à l'image
  const read = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.crx-live')].map(n => {
    const sc = n.querySelector('.crx-scene'), w = n.querySelector('.crx-walker'), s = sc.getBoundingClientRect();
    return [n.querySelector('.crx-walker img').src, { phase: n.dataset.phase, at: ((w.getBoundingClientRect().left - s.left) / s.width - 0.04) / 0.72,
      flip: new DOMMatrix(getComputedStyle(n.querySelector('.crx-turn')).transform).a < 0, bar: parseFloat(n.querySelector('.crx-bar > span').style.width) / 100,
      left: n.querySelector('.crx-left').textContent, state: n.querySelector('.crx-state').textContent, img: !!n.querySelector('.crx-walker img')?.naturalWidth }];
  })));
  const of = (all, k) => Object.entries(all).find(([key]) => key.includes(k.img))?.[1];
  const judge = (all, name, phase, place, toward, frac) => { for (const k of CASES) {
    const m = of(all, k); if (!m) { check(`${k.sp} ${name} : scène présente`, false, JSON.stringify(Object.keys(all))); continue; }
    const want = place ?? 2 * MIN / (k.min * MIN), bar = typeof frac === 'number' ? frac : 1 - frac.left / (k.min * MIN);
    const head = m.flip ? (k.native === 'left' ? 'right' : 'left') : k.native;
    check(`${k.sp} ${k.min} min · ${name} : place ${m.at.toFixed(2)}, tête ${head}, barre ${(m.bar * 100).toFixed(1)} % · ${m.state} ${m.left}`,
      m.img && m.phase === phase && Math.abs(m.at - want) < 0.03 && head === toward && Math.abs(m.bar - bar) < 0.01, JSON.stringify({ m, want, toward, bar }));
  } };
  setAt(0.01); await reload();
  for (const [name, when, phase, place, toward] of STEPS) {
    setAt(when); await open(); await pause(1500);
    judge(await read(), name, phase, place, toward, when);
    const live = page.locator('.crx-live');
    await page.evaluate(() => { for (const n of document.querySelectorAll('nav')) if (getComputedStyle(n).position === 'fixed') n.style.visibility = 'hidden'; });
    for (let i = 0; i < CASES.length; i++) await live.nth(i).screenshot({ path: `${SHOTS}/walk186-${name}-${i}.png` });
  }
  // Passage réel de l'échéance, page ouverte : retour au point de départ puis bouton « Récupérer » sans recharger
  setAt({ left: 3000 }); await open(); await pause(600);
  const before = await read();
  check('3 s avant l\'échéance : pas encore rentré, tout près', CASES.every(k => { const m = of(before, k); return m.phase === 'return' && m.at < 0.03; }));
  await page.waitForFunction(n => document.querySelectorAll('.crx-claim').length === n, CASES.length, { timeout: 9000 });
  check('échéance atteinte page ouverte : butin proposé sans recharger', true);
  // Trajet complet en temps réel, page ouverte : aucune horloge simulée, seule la durée est courte (base de TEST)
  const RUN = 40_000, t0 = Date.now();
  for (const k of CASES) db.prepare('UPDATE creature_explorations SET started_ms = ?, ends_ms = ? WHERE creature_uuid = ?').run(t0, t0 + RUN, k.cu);
  await open();
  const track = [];
  while (Date.now() < t0 + RUN - 1200) {
    const all = await read(), f = (Date.now() - t0) / RUN;
    track.push({ f, all });
    if (track.length % 4 === 1) await page.locator('.crx-live').first().screenshot({ path: `${SHOTS}/walk186-reel-${String(Math.round(f * 100)).padStart(3, '0')}.png` });
    await pause(Math.max(0, 1000 - (Date.now() - t0) % 1000));
  }
  for (const k of CASES) {
    const pts = track.map(p => ({ f: p.f, ...of(p.all, k) })), late = 0.09;   // 1 s de glissement + 1 s de cadence = 5 % du temps, soit 0,1 de place au pire
    const ideal = f => f < 0.5 ? 2 * f : 2 * (1 - f), worst = Math.max(...pts.map(p => Math.min(...[0, 0.0125, 0.025, 0.0375, 0.05].map(d => Math.abs(p.at - ideal(Math.max(0, p.f - d)))))));
    const jump = Math.max(...pts.slice(1).map((p, i) => Math.abs(p.at - pts[i].at) / Math.max(0.02, p.f - pts[i].f))), top = pts.reduce((a, b) => b.at > a.at ? b : a);
    check(`${k.sp} · trajet réel de 40 s, ${pts.length} relevés : écart max ${worst.toFixed(3)}, plus loin à ${(top.f * 100).toFixed(0)} % du temps (${top.at.toFixed(2)}), vitesse max ${jump.toFixed(1)}`,
      pts.length > 25 && worst < late && Math.abs(top.f - 0.5) < 0.08 && top.at > 0.9 && jump < 4);
  }
  // Rechargement complet en plein retour : même place
  setAt(0.85); await reload();
  judge(await read(), 'retour après rechargement', 'return', 0.3, 'left', 0.85);
  await page.evaluate(() => document.querySelector('.crx-live').scrollIntoView({ block: 'center' })); await pause(300);
  const off = await page.evaluate(() => [...document.querySelectorAll('.crx-scene')].map(s => { const r = s.getBoundingClientRect(); return [r.bottom > 0 && r.top < innerHeight, s.hasAttribute('data-off'), getComputedStyle(s.querySelector('.crx-walker img')).animationPlayState]; }));
  check('hors écran : animation en pause ; à l\'écran : active', off.some(o => o[0] && o[2] === 'running') && off.filter(o => !o[0]).every(o => o[1] && o[2] === 'paused'), JSON.stringify(off));
  for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
    await page.setViewportSize({ width: w, height: h }); await pause(1300);
    await page.evaluate(() => document.querySelector('.crx-live').scrollIntoView({ block: 'center' })); await pause(150);
    judge(await read(), `retour ${tag}`, 'return', 0.3, 'left', 0.85);
    check(`${tag} : aucun débordement horizontal`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: `${SHOTS}/walk186-page-${tag}.png` });
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rm = await page.evaluate(() => [getComputedStyle(document.querySelector('.crx-walker img')).animationName, getComputedStyle(document.querySelector('.crx-walker')).transitionProperty, getComputedStyle(document.querySelector('.crx-turn')).transform]);
  check('mouvement réduit : aucune animation', rm[0] === 'none', JSON.stringify(rm));
  judge(await read(), 'mouvement réduit', 'return', 0.3, 'left', 0.85);
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); db.close();
  console.log(`\n${ok}/${ok + ko} contrôles OK`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
