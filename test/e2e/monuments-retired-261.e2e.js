/**
 * Parcours Chromium réel #261 — seule la Statue reste dans Village → Monuments (320 / 390 / PC, FR/EN/NL/ES), fiche d'un chantier retiré pendant
 * que la page est ouverte, retour à la carte. Serveur de TEST seulement (base neuve, sans NODE_ENV=test : la décision #261 est appliquée).
 *
 *   RATE_LIMIT=off DB_FILE=test-261.sqlite PORT=3261 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3261 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/monuments-retired-261.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3261', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000;
let ko = 0;
const check = (name, ok, extra = '') => { if (!ok) ko++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF), errors = [];
  check('décision appliquée au démarrage', db.prepare("SELECT COUNT(*) n FROM monuments WHERE slug LIKE 'noel-2026-%' AND status = 'archived'").get().n === 3);
  db.prepare("UPDATE monuments SET status = 'active', visibility = 'public', starts_at = '2026-12-01T00:00:00Z', ends_at = '2099-01-01T00:00:00Z', parts = json_set(parts, '$.lockedAt', '2026-12-28T10:31:01.765Z') WHERE slug = 'premier-mineur'").run();
  const USER = `mon261${RUN}`;
  const reg = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, email: `${USER}@example.invalid`, password: 'secret123' }) });
  if (!reg.ok) throw new Error(`inscription : ${reg.status}`);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(USER).id;
  for (const id of ['pierre', 'gres', 'charbon']) db.prepare('INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, 40)').run(uid, id);
  const santa = db.prepare("SELECT id FROM monuments WHERE slug = 'noel-2026-pere-noel-pierre'").get().id;
  const setSanta = s => db.prepare("UPDATE monuments SET status = ?, ends_at = '2099-01-01T00:00:00Z' WHERE id = ?").run(s, santa);
  const browser = await chromium.launch({ executablePath: EXE });
  try {
    for (const [w, h, lang] of [[320, 640, 'fr'], [390, 844, 'nl'], [390, 844, 'en'], [1280, 900, 'es']]) {
      const tag = `${w}-${lang}`, touch = w < 800;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
      await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
      const page = await ctx.newPage(); page.setDefaultTimeout(9000); page.on('pageerror', e => errors.push(`${tag} ${e.message}`));
      await page.goto(BASE + '/');
      await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), USER);
      const mons = async () => {
        await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)');
        await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }' });
        await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-bub-mon'); await pause(500);
        await page.click('.vil-bub-mon'); await page.waitForSelector('.mon-tile');
      };
      const tiles = () => page.$$eval('.mon-tile', l => l.map(x => x.querySelector('.mon-tile-name').textContent));
      await mons();
      const only = await tiles(); check(`${tag} : une seule tuile, la Statue`, only.length === 1 && !/no[eë]l|santa|kerst/i.test(only[0]), only.join(', '));
      check(`${tag} : aucun débordement`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: `${SHOTS}/m261-${tag}.png` });
      // Page restée ouverte : le chantier est retiré entre l'affichage et le don
      setSanta('active'); await mons(); await page.click(`.mon-tile[data-mid="${santa}"]`); await page.click('.mon-give:not([disabled])'); await page.waitForSelector('.mon-confirm');
      setSanta('archived'); const before = db.prepare('SELECT SUM(qty) q FROM inventory_stock WHERE user_id = ?').get(uid).q;
      await page.click('.mon-confirm'); await page.waitForSelector('.mon-msg[role=status]');
      const said = await page.textContent('.mon-msg[role=status]'), want = await page.evaluate(l => DigMonuments._txt[l].e_retired, lang);
      check(`${tag} : « ${want} »`, said === want, said); check(`${tag} : retour à la liste et aux trois onglets`, (await tiles()).length === 1 && (await page.$$('.mon-tab')).length === 3);
      check(`${tag} : aucun débit`, db.prepare('SELECT SUM(qty) q FROM inventory_stock WHERE user_id = ?').get(uid).q === before);
      await page.screenshot({ path: `${SHOTS}/m261-${tag}-retire.png` });
      const direct = await page.evaluate(async id => { const r = await fetch(`/api/monuments/history?monument=${id}`); return [r.status, (await r.json()).code]; }, santa);
      check(`${tag} : ancien lien`, direct[0] === 410 && direct[1] === 'retired', direct.join(' '));
      await page.goBack(); await pause(500); check(`${tag} : Retour → carte`, await page.evaluate(() => !document.querySelector('.mon-tile') && !!document.querySelector('.vil-bub-mon')));
      await ctx.close();
    }
  } finally { await browser.close(); }
  check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  console.log(ko ? `${ko} échec(s)` : 'Tout est vert.'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
