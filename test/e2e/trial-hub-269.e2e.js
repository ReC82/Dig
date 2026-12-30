/**
 * Parcours réel #269 — inscription par l'interface, premier terrain sans aucun essai, puis Paramètres → Bêta → « Essais rapides » : chaque essai
 * s'ouvre, dit une fois qu'il est gratuit, tient à l'écran et rend la main au catalogue. Tablette (tout), 320 (toutes langues), 390 (bandeau, partie
 * avancée), PC (clavier). Serveur de TEST seulement, décisions appliquées (sans NODE_ENV=test), base neuve.
 *   RATE_LIMIT=off DB_FILE=test-269.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<node_modules avec playwright-core> node test/e2e/trial-hub-269.e2e.js
 * DIG_E2E_BEFORE=1 : captures seules, sur une version antérieure.
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB, BEFORE = process.env.DIG_E2E_BEFORE === '1';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`, EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1000000, results = [], errors = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
const TRIAL = /essa[iy]|accéléré|\(1 min\)|\btry\b|\btrial|proberen|probeer|\bproef|\bprobar|\bprueba|\bprova/i;

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const device = async (tag, w, h, touch, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(`${tag} ${e.message}`)); p.on('response', r => { if (r.status() >= 400 && /quick-trial|forge|foundry|assets/.test(r.url())) errors.push(`${tag} ${r.status()} ${r.url()}`); });
    const home = async () => { await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }' }); };
    const shot = n => p.screenshot({ path: `${SHOTS}/${BEFORE ? 'avant' : 'apres'}-${n}-${tag}.png` });
    const register = async () => {
      await p.evaluate(() => switchView('settings')); await p.click('.account-tab[data-tab="register"]'); if (tag === 'tablette') await shot('0-inscription');
      const u = `t269${tag}${RUN}`.slice(0, 20); await p.fill('#acc-username', u); await p.fill('#acc-email', `${u}@example.invalid`); await p.fill('#acc-password', 'motdepasse269'); await p.click('#btn-account-submit');
      await p.waitForFunction(() => !document.getElementById('view-dig').classList.contains('hidden')); await p.waitForFunction(() => DigVillage.isAllowed());
      return db.prepare('SELECT id FROM users WHERE username = ?').get(u).id;
    };
    const land = async () => { await p.evaluate(() => switchView('village')); await p.waitForSelector('.vil-acq'); await pause(600); };
    const fits = async (name, sel) => { const r = await p.evaluate(s => {
      const box = document.querySelector(s); if (document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth) return 'déborde';
      const low = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length && b.offsetHeight < 36).map(b => b.textContent); if (low.length) return `petit : ${low.join()}`;
      const cut = [...box.querySelectorAll('button, p, b, small')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent); return cut.length ? `coupé : ${cut.join()}` : /undefined|NaN|\{\w+\}/.test(box.innerText) ? 'texte brut' : true;
    }, sel); check(`${tag} ${name} : tient à l'écran`, r === true, r === true ? '' : r); };
    /** Aucun libellé d'essai visible dans l'écran courant. */
    const clean = async name => { const odd = await p.evaluate(() => [...document.querySelectorAll('.view:not(.hidden) :is(button, summary, a)')].filter(b => b.getClientRects().length).map(b => b.textContent.trim())); const bad = odd.filter(t => TRIAL.test(t)); check(`${tag} ${name} : aucun essai`, !bad.length, bad.join(' | ')); };
    const hub = async () => { await p.evaluate(() => switchView('settings')); const b = p.locator('#btn-trial-hub'); await b.scrollIntoViewIfNeeded(); await b.click(); await p.waitForSelector('#trial-hub-modal .th-item'); await pause(250); };
    return { ctx, p, home, shot, register, land, fits, clean, hub };
  };
  const real = uid => JSON.stringify(['inventory_stock', 'inventory_ledger', 'village_plots', 'village_buildings', 'creatures', 'creature_eggs', 'creature_explorations', 'seal_stock', 'friendships', 'user_gems'].map(t => { try { const k = db.prepare(`PRAGMA table_info(${t})`).all().map(x => x.name).find(x => ['user_id', 'owner_id'].includes(x)); return k ? db.prepare(`SELECT * FROM ${t} WHERE ${k} = ?`).all(uid) : []; } catch (_) { return []; } }));
  const jobs = {
    tablette: async () => {
      const d = await device('tablette', 820, 1180, true); await d.home();
      if (!BEFORE) { await d.p.evaluate(() => switchView('settings')); await d.p.locator('#beta-trials').scrollIntoViewIfNeeded(); check('invité : une phrase, aucun bouton', /Crée un compte/.test(await d.p.innerText('#beta-trials')) && await d.p.locator('#btn-trial-hub').count() === 0); await d.shot('invite'); }
      const uid = await d.register(); await d.shot('1-demarrage'); await d.land(); await d.shot('2-terrain'); if (BEFORE) { await d.p.evaluate(() => switchView('settings')); await d.p.locator('.settings-section-beta, #settings-display').last().scrollIntoViewIfNeeded(); await d.shot('3-parametres'); return; }
      await d.clean('premier terrain'); await d.fits('premier terrain', '.vil-acq'); const buy = await d.p.evaluate(() => { const b = document.querySelector('.vil-acq .vil-btn-primary'); return [b.disabled, document.getElementById(b.getAttribute('aria-describedby'))?.textContent]; }); check('achat impossible : bouton éteint, raison liée', buy[0] === true && /continue à miner/.test(buy[1]), buy.join());
      const was = real(uid); await d.hub(); await d.fits('catalogue', '#trial-hub-modal .fyd-box'); await d.shot('3-catalogue');
      const keys = await d.p.evaluate(() => DigTrialHub.ITEMS.map(i => i.key)), shown = await d.p.locator('.th-item').count(); check('catalogue : tous les essais ouverts, sans village', shown === keys.length, `${shown}/${keys.length}`);
      for (const k of keys) {
        const b = d.p.locator(`#btn-trial-${k}`); await b.scrollIntoViewIfNeeded(); await b.click();
        const ok = await d.p.waitForFunction(() => { const m = [...document.querySelectorAll('.wc-modal')].pop(); return m.id !== 'trial-hub-modal' && m.querySelector('.mode-note') && !/Chargement/.test(m.innerText); }, null, { timeout: 6000 }).then(() => true, () => false); await pause(120);
        const r = await d.p.evaluate(() => { const m = [...document.querySelectorAll('.wc-modal')].pop(); return { id: m.id, n: m.querySelectorAll('.mode-note').length, note: m.querySelector('.mode-note')?.textContent || '', over: m.scrollWidth > m.clientWidth }; });
        await d.p.keyboard.press('Escape'); await pause(120); const back = await d.p.evaluate(() => [document.querySelectorAll('.wc-modal').length, document.activeElement?.id].join());
        check(`essai ${k} : ouvert, gratuité dite une fois, retour au catalogue`, ok && r.n === 1 && /aucune ressource réelle/.test(r.note) && !r.over && back === `1,btn-trial-${k}`, `${r.id} ${back}`);
      }
      check('rien de réel n\'a changé', real(uid) === was); await d.p.goBack(); await pause(300); check('Retour : catalogue fermé, Paramètres conservés', await d.p.evaluate(() => !document.querySelector('.wc-modal') && !document.getElementById('view-settings').classList.contains('hidden')));
      await d.land(); await d.clean('retour au terrain');
    },
    320: async () => {
      const d = await device('320', 320, 640, true); await d.home(); await d.register();
      if (BEFORE) { await d.land(); await d.shot('2-terrain'); return; }
      for (const l of ['fr', 'en', 'nl', 'es', 'it']) { await d.p.evaluate(x => localStorage.setItem('dig_lang', x), l); await d.home(); await d.p.waitForFunction(() => DigVillage.isAllowed()); await d.land(); await d.clean(`terrain ${l}`); await d.fits(`terrain ${l}`, '.vil-acq'); const y = await d.p.evaluate(() => { const b = document.querySelector('.vil-acq .vil-btn-primary').getBoundingClientRect(), dock = document.querySelector('.vil-dock-acq')?.getBoundingClientRect(); return [Math.round(b.bottom), Math.round(Math.min(innerHeight, dock ? dock.top : innerHeight))]; }); check(`320 terrain ${l} : achat visible sans défiler, noms entiers`, y[0] <= y[1] && await d.p.evaluate(() => [...document.querySelectorAll('.vil-acq .vil-line-name')].every(n => n.scrollWidth <= n.clientWidth + 1)), y.join('/')); await d.shot(`2-terrain-${l}`); await d.hub(); await d.fits(`catalogue ${l}`, '#trial-hub-modal .fyd-box'); await d.shot(`3-catalogue-${l}`); await d.p.keyboard.press('Escape'); await pause(400); }   // l'entrée d'historique du catalogue est retirée avant le rechargement
    },
    390: async () => {
      const d = await device('390', 390, 844, true); await d.home(); const uid = await d.register(); if (BEFORE) { await d.land(); await d.shot('2-terrain'); return; }
      await d.land(); await d.shot('2-terrain');
      db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid); [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
      const own = [['maison', 12, 12, 4], ['maroquinerie', 16, 12, 2], ['camp_entrainement', 18, 12, 2], ['puits', 16, 14, 1], ['incubateur', 18, 14, 2], ['forge', 12, 16, 3]]; for (const [t, x, y, w] of own) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, 1, '2026-12-01 00:00:00')").run(uid, t, x, y, w, w);
      await d.home(); await d.p.waitForFunction(() => DigVillage.isAllowed()); await d.p.evaluate(() => switchView('village')); await d.p.waitForSelector('.vil-dock'); await pause(500); await d.clean('village');
      for (const [t] of own.slice(1)) { await d.p.evaluate(x => DigVillage.goTo(x), t); await pause(450); await d.clean(t); if (t === 'forge') { await d.p.click('[data-track="pierre"]'); await pause(300); await d.clean('Forge → Pierre'); await d.shot('4-forge-pierre'); } }
      for (const v of ['collection', 'upgrades', 'daily', 'shop', 'dig']) { await d.p.evaluate(x => switchView(x), v); await pause(400); await d.clean(v); }
      await d.p.evaluate(() => switchView('collection')); await d.p.locator('#coll-tab-creatures').click(); await pause(700); await d.clean('Collection → Diglings'); await d.shot('5-diglings');
      await d.p.evaluate(() => DigBeta.openAbout()); await d.shot('6-explication'); await d.p.click('#btn-beta-about-trials'); await d.p.waitForSelector('#trial-hub-modal .th-item'); check('explication de la bêta → catalogue', await d.p.locator('#beta-about-modal').count() === 0); await d.shot('3-catalogue');
      await d.p.locator('#btn-trial-tower_trial').click(); await d.p.waitForSelector('#tower-trial-modal .tw-pick'); await d.p.goBack(); await pause(300); check('Retour : essai fermé, catalogue dessous', await d.p.evaluate(() => document.querySelectorAll('.wc-modal').length === 1 && !!document.getElementById('trial-hub-modal')));
    },
    pc: async () => {
      const d = await device('pc', 1280, 900, false); await d.home(); await d.register(); await d.land(); await d.shot('2-terrain'); if (BEFORE) return; await d.clean('terrain');
      await d.p.evaluate(() => switchView('settings')); await d.p.locator('#btn-trial-hub').scrollIntoViewIfNeeded(); await d.shot('3-parametres'); await d.p.focus('#btn-trial-hub'); await d.p.keyboard.press('Enter'); await d.p.waitForSelector('.th-item'); await pause(200); await d.shot('3-catalogue'); await d.p.keyboard.press('Tab'); await d.p.keyboard.press('Enter');
      check('clavier : premier essai ouvert', await d.p.waitForFunction(() => document.querySelectorAll('.wc-modal').length === 2).then(() => true, () => false)); await d.p.keyboard.press('Escape'); await d.p.keyboard.press('Escape'); await pause(150); check('clavier : deux Échap, focus rendu au bouton', await d.p.evaluate(() => document.activeElement?.id) === 'btn-trial-hub');
    },
  };
  await Promise.all(Object.entries(jobs).map(([n, f]) => f().catch(e => check(`parcours ${n}`, false, e.message.split('\n').slice(0, 3).join(' ')))));
  await browser.close(); check('aucune erreur de page', !errors.length, errors.join(' ; '));
  console.log(results.join('\n')); process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0;
})();
