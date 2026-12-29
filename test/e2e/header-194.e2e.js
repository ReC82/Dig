/**
 * Parcours Chromium #194 — en-tête compact : bandeau bêta sans signalement, trophée et Profil à droite, Profil → Paramètres.
 * 5 langues × 320 / 390 / 1280, puis Retour (bouton et historique) depuis l'Aperçu, l'onglet Compte et un lien direct.
 * Serveur de TEST seulement, base neuve :
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off node server/index.js      (bandeau : beta_settings.banner_enabled = 1)
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/header-194.e2e.js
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

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
  const name = `entete194x${Date.now() % 1e6}`;
  const reg = await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
  check('inscription', reg.ok(), String(reg.status()));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '/?lang=it'); await page.waitForSelector('#block-name:not(:empty)'); await pause(1200);
  await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' });
  check('bandeau bêta : explication (#211) et croix', await page.locator('#beta-banner button').count() === 2 && await page.locator('.beta-banner-close').count() === 1);
  check('trophée (#231) puis Profil à droite', await page.locator('.header-btns button').count() === 2);

  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) for (const [w, h] of [[320, 640], [390, 844], [1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(l => { I18n.setLang(l); switchView('profile'); }, lang); await pause(200);
    const bad = await page.evaluate(() => {
      const q = s => document.querySelector(s).getBoundingClientRect(), out = [];
      const seq = ['#btn-help', '#btn-news', '#btn-shop', '#game-logo img', '#btn-season', '#btn-account'].map(q), row = q('#prof-row-settings'), label = document.querySelector('.beta-banner-label');
      if (document.documentElement.scrollWidth > innerWidth) out.push('débordement');
      if (label.scrollWidth > label.clientWidth) out.push('bandeau tronqué');
      if (seq.some((x, i) => i && seq[i - 1].right > x.left + 0.5)) out.push('chevauchement');
      if (seq.some(x => x.bottom > q('#beta-banner').top + 0.5)) out.push('mord sur le bandeau');
      if (seq.some((x, i) => i !== 3 && (x.width < 40 || x.height < 44))) out.push('bouton trop petit');
      if (row.height < 44 || row.bottom > q('#bottom-nav').top) out.push('Paramètres hors écran');
      return out.join(', ');
    });
    check(`en-tête et Profil ${lang} ${w}`, !bad, bad);
    if (lang === 'fr' || w === 320) await page.screenshot({ path: `${SHOTS}/194-${lang}-${w}.png` });
  }

  await page.evaluate(() => I18n.setLang('fr'));
  const view = () => page.evaluate(() => document.querySelector('.view:not(.hidden)').id.slice(5));
  const pos = () => page.evaluate(() => DigBack._pos());
  const tap = async s => { await page.click(s, { timeout: 5000 }); await pause(350); };
  const back = async () => { await page.goBack({ timeout: 3000 }).catch(() => null); await pause(350); };
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await tap('.nav-btn[data-view="upgrades"]'); await tap('#btn-account'); await tap('#prof-row-settings');
    check(`${w} Aperçu → Paramètres : 3 niveaux, Profil signalé`, await view() === 'settings' && await pos() === 3 && await page.getAttribute('#btn-account', 'aria-current') === 'true', String(await pos()));
    const missing = await page.evaluate(() => ['btn-account-logout', 'btn-account-change-password', 'lang-current', 'opt-precise', 'notif-history', 'btn-reset'].filter(i => !document.querySelector(`#view-settings #${i}`)).join());
    check(`${w} tous les réglages présents`, !missing, missing);
    await back(); check(`${w} Retour → Profil`, await view() === 'profile' && await pos() === 2);
    await back(); check(`${w} Retour → Améliorations`, await view() === 'upgrades' && await pos() === 1);
    await tap('#btn-account'); await tap('#prof-tab-account'); await tap('#prof-row-settings');
    check(`${w} Compte → Paramètres : 4 niveaux`, await pos() === 4, String(await pos()));
    await tap('#btn-settings-back');
    check(`${w} bouton Retour → onglet Compte, focus sur la ligne`, await view() === 'profile' && await page.getAttribute('#prof-tab-account', 'aria-selected') === 'true' && await page.evaluate(() => document.activeElement.id) === 'prof-row-settings' && await pos() === 3);
    await tap('#prof-row-settings'); await tap('#btn-account');
    check(`${w} bouton Profil depuis les Paramètres → Aperçu`, await view() === 'profile' && await pos() === 2);
    await tap('#btn-account'); check(`${w} second appui → Améliorations`, await view() === 'upgrades');
    await page.evaluate(() => switchView('settings')); await pause(300); await back();
    check(`${w} lien direct → Retour à l'onglet d'origine`, await view() === 'upgrades');
    await tap('.nav-btn[data-view="dig"]');
  }
  check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  await browser.close();
})().catch(e => results.push('FAIL exception ' + e.stack)).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
