/**
 * Parcours Chromium réel #231 — barre du bas à cinq destinations (village au centre) et trophée Saison à côté du Profil :
 * 5 langues × 320 / 390 / 1280, joueur neuf, joueur existant avec village, invité ; pastilles, retours, aucun coup de pioche.
 * Serveur de TEST seulement (base neuve) :
 *   RATE_LIMIT=off DB_FILE=test-231.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/nav-village-231.e2e.js
 * Facultatif : DIG_E2E_ICONS=<dossier> (ui.json + images de l'atelier) ; DIG_E2E_CAPTURE=1 : captures seules (version d'avant).
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', ICONS = process.env.DIG_E2E_ICONS, ONLY = !!process.env.DIG_E2E_CAPTURE, RUN = Date.now() % 1e6;
const results = [], errors = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640], [390, 844], [1280, 900]];

(async () => {
  const db = new Database(DBF);
  const user = async (tag, village) => {
    const name = `nav231${tag}${RUN}`;
    const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    if (village) {
      const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
      db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, 3, 3, 0)").run(uid);
      db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    }
    return name;
  };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (name, lang = 'fr', w = 390, h = 844) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700, deviceScaleFactor: w < 700 ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); }, lang);
    if (ICONS) {
      await ctx.route('**/api/ui-icons', r => r.fulfill({ contentType: 'application/json', body: fs.readFileSync(`${ICONS}/ui.json`) }));
      await ctx.route('**/media/icons/*', r => { const f = `${ICONS}/${path.basename(new URL(r.request().url()).pathname)}`; return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(f) }) : r.fulfill({ status: 404 }); });
    }
    if (name) { const r = await ctx.request.post(`${BASE}/api/login`, { data: { username: name, password: 'secret123' } }); if (!r.ok()) throw new Error(`connexion ${r.status()}`); }
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(`${lang} ${e.message}`));
    await p.goto(`${BASE}/?lang=${lang}`); await p.waitForSelector('#block-name:not(:empty)');
    await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-modal, #news-modal, #soon-modal, #whatsnew-recap { display: none !important; }' });
    if (name) await p.waitForFunction(() => DigVillage.isAllowed());
    await pause(900);
    return p;
  };
  const view = p => p.evaluate(() => document.querySelector('.view:not(.hidden)').id.slice(5));
  const tap = async (p, s) => { await p.click(s); await pause(350); };
  const back = async p => { await p.goBack({ timeout: 3000 }).catch(() => null); await pause(350); };
  const clicks = p => p.evaluate(() => `${GameState.seasonStats?.manualClicks || 0}/${Blocks.current.hp}`);

  const neuf = await user('n', false), petit = await user('p', false), ancien = await user('a', true);   // un compte par fenêtre (session unique #35)

  // 1. Géométrie et captures : 5 langues × 3 tailles
  await Promise.all(['fr', 'en', 'nl', 'es', 'it'].map(async lang => {
    const p = await open(await user(lang, false), lang);
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); await pause(250);
      await p.screenshot({ path: `${SHOTS}/231-${lang}-${w}.png` });
      if (ONLY) continue;
      const bad = await p.evaluate(() => {
        const out = [], r = e => e.getBoundingClientRect(), q = s => document.querySelector(s);
        const btns = [...document.querySelectorAll('.nav-btn')].filter(b => r(b).width), nav = r(q('#bottom-nav')), v = q('.nav-btn-village');
        if (btns.map(b => b.dataset.view).join() !== 'dig,upgrades,village,collection,daily') out.push('ordre');
        if (new Set(btns.map(b => Math.round(r(b).top))).size !== 1) out.push('plusieurs lignes');
        if (Math.abs(r(v).left + r(v).width / 2 - innerWidth / 2) > 1) out.push('village pas au centre');
        const ico = b => r(b.querySelector('.nav-icon')).height;
        if (btns.some(b => b !== v && ico(b) >= ico(v) * 0.85)) out.push('village pas plus grand');
        if (btns.some(b => r(b).width < 44 || r(b).height < 44)) out.push('zone tactile');
        for (const b of btns) { const l = b.querySelector('.nav-label'); if (l.scrollWidth > l.clientWidth + 1) out.push(`libellé coupé ${l.textContent}`); if (r(l).bottom > nav.bottom || r(b.querySelector('.nav-icon-wrap')).top < nav.top) out.push(`dépasse ${l.textContent}`); }
        if (document.documentElement.scrollWidth > innerWidth) out.push('débordement');
        const seq = ['#btn-help', '#btn-news', '#btn-shop', '#game-logo img', '#btn-season', '#btn-account'].map(s => r(q(s)));
        seq.forEach((x, i) => { if (i && seq[i - 1].right > x.left + 0.5) out.push(`en-tête chevauché ${i}`); if (i !== 3 && (x.width < 40 || x.height < 44)) out.push(`en-tête petit ${i}`); });
        const ban = q('#beta-banner'); if (ban && r(ban).height && seq.some(x => x.bottom > r(ban).top + 0.5)) out.push('mord sur le bandeau bêta');
        if (seq[5].right > innerWidth) out.push('Profil hors écran');
        const b = r(q('#block')); if (b.bottom > nav.top || !document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('#block')) out.push('bloc masqué');
        if (!q('#btn-season').getAttribute('aria-label') || /undefined|nav\./.test(q('#btn-season').getAttribute('aria-label'))) out.push('nom accessible');
        return out.join(', ');
      });
      check(`barre et en-tête ${lang} ${w}`, !bad, bad);
    }
    await p.context().close();
  }));
  if (ONLY) { await browser.close(); return; }

  // 2. Parcours : joueur existant (390) et joueur neuf (1280)
  await Promise.all([[ancien, 390, 844], [neuf, 1280, 900], [petit, 320, 640]].map(async ([name, w, h], i) => {
    const p = await open(name, 'fr', w, h), id = `${i ? 'neuf' : 'existant'} ${w}`, c0 = await clicks(p);
    check(`${id} démarrage sur Dig, village non actif`, await view(p) === 'dig' && await p.evaluate(() => document.querySelector('.nav-btn.active').dataset.view) === 'dig');
    for (const v of ['upgrades', 'collection', 'daily']) { await tap(p, `.nav-btn[data-view="${v}"]`); check(`${id} ${v}`, await view(p) === v && await p.locator('.nav-btn.active').getAttribute('data-view') === v); }
    await tap(p, '#btn-season'); await p.waitForSelector('#season-tab-ranking');
    check(`${id} trophée → Saison, signalé, barre neutre`, await view(p) === 'season' && await p.getAttribute('#btn-season', 'aria-current') === 'page' && await p.evaluate(() => document.getElementById('bottom-nav').classList.contains('hdr-view-open')));
    const tabs = await p.locator('#view-season [role="tab"]').count(); check(`${id} onglets de la Saison`, tabs >= 3, String(tabs));
    if (!i) await p.screenshot({ path: `${SHOTS}/231-saison-${w}.png` });
    await tap(p, '#season-tab-history'); await back(p); check(`${id} Retour : historique → classement`, await view(p) === 'season' && await p.getAttribute('#season-tab-ranking', 'aria-selected') === 'true');
    await tap(p, '#btn-account'); await back(p); check(`${id} Profil depuis la Saison → Retour à la Saison`, await view(p) === 'season');
    await tap(p, '#btn-shop'); await tap(p, '#btn-shop'); check(`${id} Boutique depuis la Saison, second appui → Saison`, await view(p) === 'season');
    await tap(p, '#btn-account'); await tap(p, '#prof-row-settings'); await back(p); await back(p); check(`${id} Paramètres → Profil → Saison`, await view(p) === 'season');
    await back(p); check(`${id} Saison → onglet d'origine`, await view(p) === 'daily');
    await tap(p, '#btn-season'); await tap(p, '#btn-season'); check(`${id} second appui sur le trophée → onglet d'origine`, await view(p) === 'daily');
    await tap(p, '.nav-btn[data-view="village"]'); await pause(600); check(`${id} village ouvert`, await view(p) === 'village');
    if (!i) await p.screenshot({ path: `${SHOTS}/231-village-${w}.png` });
    await back(p); check(`${id} village → Retour`, await view(p) === 'daily');
    await p.evaluate(() => switchView('season')); await pause(300); check(`${id} route directe « season »`, await view(p) === 'season');
    await tap(p, '.nav-btn[data-view="dig"]');
    // Clavier et pastilles
    await p.focus('#btn-season'); await p.keyboard.press('Enter'); await pause(300); check(`${id} clavier`, await view(p) === 'season');
    await p.keyboard.press('Shift+Tab'); await tap(p, '.nav-btn[data-view="dig"]');
    await p.evaluate(() => { setNavBadge('season'); document.getElementById('btn-season').classList.add('has-news'); });
    check(`${id} pastille visible sur le trophée`, await p.locator('#btn-season #badge-season').isVisible());
    if (!i) await p.screenshot({ path: `${SHOTS}/231-pastilles-${w}.png`, clip: { x: 0, y: 0, width: w, height: 120 } });
    check(`${id} aucun coup de pioche`, await clicks(p) === c0, `${c0} → ${await clicks(p)}`);
    await p.reload(); await p.waitForSelector('#block-name:not(:empty)'); check(`${id} rechargement : Dig actif`, await view(p) === 'dig' && await p.locator('.nav-btn.active').getAttribute('data-view') === 'dig');
    await p.context().close();
  }));

  // 3. Invité : pas de village (règle inchangée), quatre entrées régulières, Saison accessible ; étape « classement » du tutoriel
  const g = await open(null, 'fr', 320, 640);
  const n = await g.evaluate(() => [...document.querySelectorAll('.nav-btn')].map(b => b.getBoundingClientRect()).filter(r => r.width).map(r => Math.round(r.width)).join());
  check('invité : quatre entrées sur toute la largeur', n === '80,80,80,80', n); await g.screenshot({ path: `${SHOTS}/231-invite-320.png` });
  await tap(g, '#btn-season'); check('invité : Saison', await view(g) === 'season'); await back(g);
  await g.evaluate(() => DigTutorial.start(5)); await pause(500);
  const ring = await g.evaluate(() => { const a = document.querySelector('.tuto-ring').getBoundingClientRect(), b = document.getElementById('btn-season').getBoundingClientRect(); return Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 3 && Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 3; });
  check('tutoriel : « classement » entoure le trophée', ring); await g.screenshot({ path: `${SHOTS}/231-tutoriel-320.png` });
  check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  await browser.close();
})().catch(e => results.push('FAIL exception ' + e.stack)).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
