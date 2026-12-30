/**
 * Parcours Chromium #264 — logo B « Digling de feu » et retrait de l'Aide de l'en-tête.
 *  A. 5 langues × 320 / 360 / 390 / 768 / 1280 et téléphone couché : logo de 40 px chargé, en-tête de 48 px, ordre des boutons, aucun chevauchement ni débordement.
 *  B. Aucun saut de mise en page au chargement (image retardée) ; ancien logo par ?logo=a.
 *  C. Profil → Paramètres → Aide au toucher ; fermeture, focus et Retour ; ? contextuel ; dernière étape du tutoriel.
 *  D. Hors ligne (service worker) : le logo reste affiché.
 * Serveur de TEST seulement, base neuve :
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/logo-264.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ' — ' + extra : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const ready = async p => { await p.waitForSelector('#block-name:not(:empty)'); await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' }); };
const prefs = () => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); };

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.addInitScript(prefs);
  const name = `logo264x${Date.now() % 1e6}`;
  const reg = await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
  check('inscription', reg.ok(), String(reg.status()));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/?lang=it'); await ready(page); await pause(800);

  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) for (const [w, h] of [[320, 640], [360, 740], [390, 844], [768, 1024], [844, 390], [1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(l => { I18n.setLang(l); switchView('dig'); }, lang); await pause(120);
    const r = await page.evaluate(() => {
      const q = s => document.querySelector(s).getBoundingClientRect(), out = [], img = document.querySelector('#game-logo img');
      const seq = ['#btn-news', '#btn-shop', '#game-logo img', '#btn-season', '#btn-account'].map(q), ban = document.querySelector('#beta-banner');
      if ([...document.querySelectorAll('header button')].map(b => b.id).join() !== 'btn-news,btn-shop,btn-season,btn-account') out.push('boutons');
      if (!img.complete || !img.naturalWidth || img.alt !== 'DIG!') out.push('logo absent');
      if (Math.abs(seq[2].height - 40) > 0.1 || Math.abs(seq[2].width - 131) > 1) out.push(`logo ${seq[2].width}×${seq[2].height}`);
      if (Math.abs(q('header').height - 48) > 0.5) out.push(`en-tête ${q('header').height}`);
      if (document.documentElement.scrollWidth > innerWidth) out.push('débordement');
      if (seq.some((x, i) => i && seq[i - 1].right > x.left - (i === 2 || i === 3 ? 4 : -0.5))) out.push('chevauchement');
      if (seq.some((x, i) => i !== 2 && (x.width < 40 || x.height < 44))) out.push('bouton trop petit');
      if (ban && ban.offsetHeight && seq.some(x => x.bottom > ban.getBoundingClientRect().top + 0.5)) out.push('mord sur le bandeau');
      return out.join(', ');
    });
    check(`A ${lang} ${w}×${h}`, !r, r);
    if (lang === 'fr') await page.screenshot({ path: `${SHOTS}/264-${w}.png` });
  }

  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => I18n.setLang('fr'));
  await page.tap('#btn-account'); await pause(300); await page.tap('#prof-row-settings'); await pause(300);
  const row = await page.locator('#help-open').boundingBox();
  check('C ligne Aide visible sans défiler', row && row.height >= 44 && row.y > 48 && row.y + row.height < 700, JSON.stringify(row));
  await page.screenshot({ path: `${SHOTS}/264-parametres.png` });
  await page.tap('#help-open'); await pause(300);
  check('C fiche Aide complète', await page.isVisible('#help-panel') && /Comment jouer/.test(await page.textContent('#help-body')) && await page.locator('#help-body details').count() > 10);
  await page.screenshot({ path: `${SHOTS}/264-aide.png` });
  await page.tap('#btn-help-close'); await pause(300);
  check('C fermeture : Paramètres, focus sur la ligne Aide', !await page.isVisible('#help-panel') && await page.evaluate(() => document.activeElement.id) === 'help-open');
  await page.tap('#help-open'); await pause(300); await page.goBack().catch(() => null); await pause(400);
  check('C Retour du téléphone ferme la fiche seulement', !await page.isVisible('#help-panel') && await page.isVisible('#view-settings'));
  await page.focus('#help-open'); await page.keyboard.press('Enter'); await pause(200);
  check('C ouverture au clavier', await page.isVisible('#help-panel')); await page.keyboard.press('Escape');
  await page.evaluate(() => switchView('collection')); await pause(300);
  await page.locator('.help-tip-btn:visible').first().tap(); await pause(200);
  check('C ? contextuel : bulle', await page.isVisible('#help-tip'));
  await page.tap('#help-tip .help-tip-more'); await pause(200);
  check('C « En savoir plus » ouvre la fiche', await page.isVisible('#help-panel')); await page.keyboard.press('Escape');
  await page.evaluate(() => { switchView('dig'); DigTutorial.restart(); }); await pause(600);
  for (let i = 0; i < 5; i++) { await page.locator('#tuto-card [data-tuto="next"]').tap(); await pause(350); }
  check('C dernière étape du tutoriel : Profil, puis Paramètres', /Profil, puis Paramètres/.test(await page.textContent('#tuto-card')), await page.textContent('#tuto-card'));
  await page.screenshot({ path: `${SHOTS}/264-tutoriel.png` });
  await page.locator('#tuto-card [data-tuto="skip"], #tuto-card [data-tuto="next"]').first().tap();

  const cold = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });   // rien en cache
  await cold.addInitScript(prefs);
  let slow = await cold.newPage(), release; const gate = new Promise(r => { release = r; });
  await cold.route('**/digling-feu-entete.webp*', async r => { await gate; await r.continue(); });
  await slow.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  const box = () => slow.evaluate(() => { const i = document.querySelector('#game-logo img'), a = i.getBoundingClientRect(), h = document.querySelector('header').getBoundingClientRect(); return { n: i.naturalWidth, b: [a.x, a.y, a.width, a.height, h.height].map(v => Math.round(v)).join() }; });
  const before = await box(); release(); await slow.waitForFunction(() => document.querySelector('#game-logo img').naturalWidth > 0); const after = await box();
  check('B aucun saut quand le logo arrive', before.n === 0 && before.b === after.b, JSON.stringify([before, after]));
  await cold.close(); slow = await ctx.newPage();
  await slow.goto(BASE + '/?logo=a'); await ready(slow);
  check('B ancien logo en aperçu (?logo=a)', /a-lingot\.svg/.test(await slow.getAttribute('#game-logo img', 'src')));
  await slow.goto(BASE + '/'); await ready(slow);
  await slow.evaluate(() => navigator.serviceWorker.ready); await pause(1500); await slow.reload(); await ready(slow);
  await ctx.setOffline(true); await slow.reload().catch(() => null); await pause(800);
  check('D hors ligne : logo affiché', await slow.evaluate(() => { const i = document.querySelector('#game-logo img'); return !!i && i.complete && i.naturalWidth > 0; }));
  await ctx.setOffline(false);
  check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  await browser.close();
})().catch(e => results.push('FAIL exception ' + e.stack)).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
