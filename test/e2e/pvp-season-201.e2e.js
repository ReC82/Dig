/**
 * Parcours Chromium réel #201 — défi en attente « jusqu'à la fin de la saison », bouton de durée retiré, « Expiré – saison terminée ».
 * Serveur de TEST seulement, base neuve :
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/pvp-season-201.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` — ${extra}`}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF);
  const put = await fetch(`${BASE}/api/admin/pvp/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` },
    body: JSON.stringify({ mode: 'on', go: 'GO', note: 'e2e #201', minManualBlocks: 0 }) });
  check('réglages de test', put.ok, String(put.status));
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', localStorage.getItem('e2e_lang') || 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const name = `duel201_${Date.now() % 1e6}`;
  await ctx.request.post(`${BASE}/api/register`, { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  db.prepare("INSERT INTO pvp_intro (user_id, seen_at, action) VALUES (?, ?, 'close')").run(uid, new Date().toISOString());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // Défi de 1 min publié il y a 30 h ; saison finissant dans 2 j 5 h (défi et saison de la base de test)
  const now = Date.now(), iso = ms => new Date(ms).toISOString(), sql = ms => iso(ms).slice(0, 19).replace('T', ' ');
  const season = db.prepare("SELECT id FROM seasons WHERE status = 'active'").get().id;
  db.prepare('UPDATE seasons SET start_at = ?, end_at = ? WHERE id = ?').run(sql(now - 4 * 86_400_000), sql(now + 53.5 * 3_600_000), season);
  const id = 'ab'.repeat(12), t0 = iso(now - 30 * 3_600_000);
  db.prepare(`INSERT INTO pvp_matches (id, status, creator_id, tier, duration_s, reward, rules, arena, created_at, opened_at, open_until, season_id)
    VALUES (?, 'open', ?, 0, 60, 1, '{"minWinCps":1}', '{}', ?, ?, ?, ?)`).run(id, uid, t0, t0, iso(now - 6 * 3_600_000), season);
  db.prepare(`INSERT INTO pvp_rounds (match_id, user_id, role, day, started_at, deadline, submitted_at, score, broken) VALUES (?, ?, 'creator', '2000-01-01', ?, ?, ?, 214, 9)`).run(id, uid, t0, t0, t0);

  const show = async lang => {
    await page.goto(BASE + '/'); await page.evaluate(l => localStorage.setItem('e2e_lang', l), lang); await page.reload();
    await page.addStyleTag({ content: '#discovery-modal, #whatsnew-recap, #news-modal { display: none !important; }' });
    await page.waitForSelector('#btn-pvp:not([hidden])', { timeout: 15_000 });
    await page.evaluate(() => DigPvp.openModal()); await page.waitForSelector('.pvp-waiting, .pvp-history li'); await pause(400);
    return page.locator('#pvp-modal').innerText();
  };
  const fits = () => page.evaluate(() => { const s = document.querySelector('.pvp-sheet'); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; });
  for (const [lang, re] of [['fr', /jusqu'à la fin de la saison \(2 j 5 h\)/], ['en', /until the end of the season \(2 d 5 h\)/], ['nl', /tot het einde van het seizoen \(2 d 5 u\)/], ['es', /hasta el final de la temporada \(2 d 5 h\)/]]) {
    const txt = await show(lang);
    check(`${lang} : défi en attente après 30 h`, re.test(txt), txt);
    for (const [w, h] of [[320, 640], [390, 844], [1280, 900]]) {
      await page.setViewportSize({ width: w, height: h }); await pause(150);
      check(`${lang} ${w} px : rien ne déborde`, await fits());
      if (lang === 'fr') await page.screenshot({ path: path.join(SHOTS, `201-attente-${w}.png`) });
    }
  }
  const fr = await show('fr');
  check('durée en attente : pas de second défi proposé', await page.locator('.pvp-create').count() === 2 && /Ton défi de 1 min attend déjà un adversaire/.test(fr), fr);
  const dup = await ctx.request.post(`${BASE}/api/pvp/challenges`, { data: { tier: 0 } });
  check('serveur : doublon refusé', dup.status() === 409 && (await dup.json()).code === 'already_open');

  // Fin de saison
  db.prepare('UPDATE seasons SET end_at = ? WHERE id = ?').run(sql(Date.now() - 2000), season);
  const end = await show('fr');
  check('historique : Expiré – saison terminée', /Expiré – saison terminée/.test(end), end);
  check('la durée est de nouveau proposée', await page.locator('.pvp-create').count() === 3);
  for (const w of [320, 390, 1280]) {
    await page.setViewportSize({ width: w, height: w === 1280 ? 900 : 844 }); await pause(150);
    check(`fin ${w} px : rien ne déborde`, await fits());
    await page.screenshot({ path: path.join(SHOTS, `201-fin-${w}.png`) });
  }
  check('aucune erreur de page', !errors.length, errors.join(' | '));
  await browser.close(); db.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
