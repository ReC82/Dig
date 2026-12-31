/**
 * Parcours Chromium réel #244 — provenance d'un œuf : vraie sauvegarde du jeu → journal, fenêtre, fiche de l'œuf, aide, fiche du Digling. Serveur de TEST
 * seulement (base neuve). 320 FR · 390 NL · PC EN · 320 IT.
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/egg-origin-244.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.PW_HOME || process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], uuid = () => require('crypto').randomUUID();
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang, rx) => {
    const id = `${w}-${lang}`, user = `e244_${lang}${RUN}`, touch = w < 800;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    const shot = n => p.screenshot({ path: `${SHOTS}/244-${id}-${n}.png` }), flat = async n => check(`${id} ${n} : aucun débordement`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    const egg = (ed, sp, ch, prov, status = 'stored', cu = null) => { const u = uuid(), n = db.prepare('SELECT COALESCE(MAX(serial), 0) + 1 n FROM creature_eggs WHERE edition_id = ?').get(ed).n;
      db.prepare("INSERT INTO creature_eggs (uuid, scope, edition_id, species_id, serial, channel, owner_id, original_owner_id, mint_key, provenance, status, creature_uuid, seen_at) VALUES (?, 'real', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(u, ed, sp, n, ch, uid, uid, `t:${u}`, JSON.stringify(prov), status, cu, status === 'hatched' ? '2026-12-30' : null); return [u, n]; };
    const at = new Date().toISOString(), block = { id: 'rubis', rarity: 'epique' };
    await egg('cache_air_2', 'hushlo', 'hidden', { source: 'hidden', rarity: 'peu-commun', depth: 530, pool: ['cache_secret'], blockState: 'proven', block, blockDepth: 529, depthExact: true, at });
    await egg('cache_foudre_2', 'zinglo', 'hidden', { source: 'hidden', rarity: 'peu-commun', depth: 530, blockState: 'several', blockDepth: 529, depthExact: false, at });
    const cu = uuid(), [eu, n] = await egg('cache_terre_2', 'delvo', 'hidden', { source: 'hidden', rarity: 'peu-commun', depth: 530, blocks: 1, at: '2026-12-29T11:23:30.647Z' }, 'hatched', cu);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, public_no) VALUES (?, 'real', 0, ?, 'cache_terre_2', 'delvo', ?, ?, ?, 'm', 'peu-commun', 'normal', '{\"hp\":100,\"atk\":10,\"def\":10,\"shield\":5,\"speed\":10}', '{\"active\":[],\"passive\":[]}', 100, 100, (SELECT COALESCE(MAX(public_no), 0) + 1 FROM creatures))").run(cu, eu, n, uid, uid);
    await p.goto(BASE); await p.waitForSelector('#discovery-modal:visible'); await pause(700);
    const win = await p.innerText('#discovery-modal'); check(`${id} fenêtre : provenance`, /529/.test(win) && !/secret|fr_|undefined|\{/.test(win), win.replace(/\s+/g, ' ').slice(0, 170)); await shot('1-fenetre'); await flat('fenêtre');
    for (let i = 0; i < 3 && await p.locator('#btn-discovery-close:visible').count(); i++) { await p.click('#btn-discovery-close'); await pause(700); }
    const log = () => p.evaluate(() => NotifLog.list({ cat: 'mine' }).filter(e => e.ev === 'egg').map(e => e.text)), l1 = await log();
    check(`${id} journal : deux œufs, une ligne chacun`, l1.length === 2 && l1.some(t => rx.test(t)) && !/secret|undefined|Hushlo|Zinglo/.test(l1.join()), l1.join(' | '));
    await p.reload(); await pause(1800); check(`${id} journal après F5 : rien en double`, (await log()).length === 2);
    await p.waitForFunction(() => _invAccess.inventory); await p.evaluate(() => _openEggInventory()); await p.waitForSelector('.cr-egg-card .cr-from'); await pause(400);
    const from = await p.locator('.cr-egg-card .cr-from').allInnerTexts(); const heads = (await p.locator('.cr-egg-card strong').allInnerTexts()).join(); check(`${id} fiches d'œuf`, !/fossil|foss/i.test(heads) && from.length === 2 && from.some(t => rx.test(t)), from.join(' | '));
    await p.locator('.cr-egg-card .cr-from').first().scrollIntoViewIfNeeded(); await shot('2-oeufs'); await flat('œufs');
    await p.locator('.cr-from-help > summary').click(); const help = await p.innerText('.cr-from-help'); check(`${id} aide : taux du serveur`, /100/.test(help) && /250/.test(help) && /10/.test(help) && !/undefined|\{|fr_help/.test(help), help.replace(/\s+/g, ' '));
    await p.locator('.cr-from-help').scrollIntoViewIfNeeded(); await shot('3-aide'); await flat('aide');
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').first().click(); await p.click('.dgs-tab[data-t="about"]'); await pause(300);
    const about = await p.innerText('.dgs-pane .cr-from'); check(`${id} fiche du Digling : ancien œuf, rien d'inventé`, /530/.test(about) && !/Rubis|Ruby|Robijn|undefined/.test(about), about); await p.locator('.dgs-pane .cr-from').scrollIntoViewIfNeeded(); await shot('4-digling'); await flat('Digling');
    await ctx.close();
  };
  await Promise.all([run(320, 640, 'fr', /Rubis \(Épique\) · 529 m/), run(390, 844, 'nl', /\(Episch\) · 529 m/)]);
  await Promise.all([run(1280, 900, 'en', /Ruby \(Epic\) · 529 m/), run(320, 640, 'it', /\(Epico\) · 529 m/)]);
  await browser.close();
  console.log(out.join('\n')); console.log('Erreurs :', errors.length ? errors.join('\n') : 'aucune');
  process.exit(out.some(x => x.startsWith('FAIL')) || errors.length ? 1 : 0);
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(2); });
