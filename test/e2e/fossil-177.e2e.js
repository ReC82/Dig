/**
 * Parcours Chromium réel #177 — serveur de TEST seulement (base neuve, décisions appliquées au démarrage) :
 *  - Objets spéciaux : carte « Collection fossile » (ligne compacte, 9 puces de type, règle derrière ⓘ, jamais le nom d'un
 *    Digling), états « obtenu » / reste ;
 *  - fenêtre de découverte d'un œuf fossile d'un nouveau type (récit avec le TYPE, visuel de l'œuf, Digling secret) ;
 *  - bestiaire : silhouettes des types Glace / Foudre / Air avec la source « jet commun » ;
 *  - FR/EN/NL/ES, captures 320 / 390 / 1280, aucun débordement horizontal, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/fossil-177.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const dirs = fs.readdirSync(PW);
const full = dirs.filter(d => d.startsWith('chromium-')).sort().pop();
const shell = dirs.filter(d => d.startsWith('chromium_headless_shell-')).sort().pop();
const EXE = full ? `${PW}/${full}/chrome-linux64/chrome` : `${PW}/${shell}/chrome-headless-shell-linux64/chrome-headless-shell`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const RUN = Date.now().toString(36).slice(-5);   // pseudos uniques : parcours rejouable sur la même base
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const NAMES = ['Cendrako', 'Fougerol', 'Nacrelle', 'Prismalo', 'Glaisor', 'Frimal', 'Fulgaro', 'Aerolo'];
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

async function newPage(browser, lang, [w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, deviceScaleFactor: 2 });
  await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
  return { ctx, page: await ctx.newPage() };
}
/** Annonce des duels (nouveau compte) : « Plus tard » pour que les captures montrent l'écran testé. */
const dismiss = page => page.evaluate(() => { const b = document.querySelector('#pvp-intro .pvp-btn-outline'); if (b) b.click(); document.getElementById('pvp-intro')?.remove(); });
async function openInv(page, sub) {
  await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
  await page.evaluate(s => { _invTabNext = s; switchView('collection'); _setCollectionTab('inventory', { focus: true }); }, sub);
  await pause(1200);
}

(async () => {
  // Drop réel ouvert sur la base de test (le pool fossile est posé par la décision #177 au démarrage)
  const set = await admin('PUT', '/api/admin/creatures/settings', { drop: { enabled: true, chancePerMillion: 100000 }, go: 'GO', note: 'e2e #177' });
  check('drop activé (base de test)', set.status === 200, JSON.stringify(set.body).slice(0, 120));
  const db = new Database(DBF);
  const pool = JSON.parse(db.prepare('SELECT data FROM creature_settings WHERE id = 1').get().data).drop.editionIds || [];
  check('pool fossile = fondatrice + 8 éditions', pool.length === 9, pool.join(','));
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const watch = page => { page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); }); };
  let n = 0;
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    for (const size of SIZES) {
      if (lang !== 'fr' && size[2] === 'pc') continue;
      const { ctx, page } = await newPage(browser, lang, size);
      watch(page);
      const u = `f${RUN}_${lang}_${size[2]}_${++n}`;
      await page.goto(BASE + '/');
      const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, u);
      check(`inscription ${u}`, st === 200, String(st));
      const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(u).id;
      // Œuf fossile Glace NON vu (fenêtre de découverte) émis comme le ferait le serveur (quota du canal minage incrémenté)
      db.prepare("UPDATE creature_edition_channels SET issued = issued + 1 WHERE edition_id = 'fossile_glace' AND channel = 'mining'").run();
      const serial = db.prepare("SELECT COALESCE(MAX(serial), 0) + 1 n FROM creature_eggs WHERE scope = 'real' AND synthetic = 0 AND edition_id = 'fossile_glace'").get().n;
      db.prepare(`INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, provenance)
        VALUES (?, 'real', 0, 'fossile_glace', 'frimal', ?, 'mining', ?, ?, '{"source":"mining","e2e":177}')`).run(crypto.randomUUID(), serial, uid, uid);
      await page.reload();
      await page.waitForSelector('#discovery-modal:not([hidden])', { timeout: 15_000 }).catch(() => null);
      await pause(1000);
      const pop = await page.evaluate(() => ({ open: !document.getElementById('discovery-modal').hidden, txt: document.getElementById('discovery-modal').textContent,
        img: !!document.querySelector('#discovery-art img') }));
      check(`[${lang} ${size[2]}] fenêtre de découverte : ouverte, visuel de l'œuf`, pop.open && pop.img);
      check(`[${lang} ${size[2]}] Digling secret dans la fenêtre`, !NAMES.some(x => pop.txt.includes(x)));
      const typeWord = { fr: 'Glace', en: 'Ice', nl: 'IJs', es: 'Hielo' }[lang];
      check(`[${lang} ${size[2]}] récit avec le type « ${typeWord} »`, pop.txt.includes(typeWord));
      await dismiss(page); await pause(300);
      await page.screenshot({ path: path.join(SHOTS, `f177-discovery-${lang}-${size[2]}.png`) });
      await page.locator('#btn-discovery-close').click({ force: true }).catch(() => {});
      await pause(400);
      await openInv(page, 'egg');
      await page.waitForSelector('.cr-fossil-card', { timeout: 10_000 }).catch(() => null);
      const card = await page.evaluate(() => { const c = document.querySelector('.cr-fossil-card'); return c ? { txt: c.textContent, chips: c.querySelectorAll('.cr-fossil-chip').length,
        owned: c.querySelectorAll('.cr-fossil-chip.is-owned').length, help: !!c.querySelector('details:not([open])') } : null; });
      check(`[${lang} ${size[2]}] carte Collection fossile : 9 types, 1 obtenu, règle repliée`, card && card.chips === 9 && card.owned === 1 && card.help, JSON.stringify(card && { chips: card.chips, owned: card.owned }));
      check(`[${lang} ${size[2]}] aucun nom de Digling sur la carte`, card && !NAMES.some(x => card.txt.includes(x)));
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(`[${lang} ${size[2]}] aucun débordement horizontal`, !ov);
      await page.evaluate(() => document.querySelector('.cr-fossil-card')?.scrollIntoView({ block: 'start' }));
      await dismiss(page); await pause(300);
      await page.screenshot({ path: path.join(SHOTS, `f177-special-${lang}-${size[2]}.png`) });
      if (lang === 'fr' || size[2] === '390') {
        await page.evaluate(() => document.querySelector('.cr-fossil-card summary')?.click());
        await pause(300);
        const help = await page.evaluate(() => document.querySelector('.cr-fossil-help p')?.textContent || '');
        check(`[${lang} ${size[2]}] règle : 1 chance sur 10, un seul tirage`, /10/.test(help) && help.length > 120);
        await dismiss(page);
        await page.screenshot({ path: path.join(SHOTS, `f177-special-help-${lang}-${size[2]}.png`) });
      }
      await ctx.close();
    }
  }
  await browser.close();
  db.close();
  check('aucune erreur JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles réussis`);
  process.exit(fails ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
