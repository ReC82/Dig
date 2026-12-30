/**
 * Parcours navigateur #272 — écran de chargement.
 *  A. Chargement retardé : composition à 320 / 390 / tablette / couché / PC, quatre langues, mouvements réduits.
 *  B. Disparition dès que le bloc est jouable, premier coup accepté, couleur d'interface rétablie, rien sur les navigations internes.
 *  C. Première visite : choix de la langue avec l'emblème. Chargement long : Réessayer. Fichier manquant : échec, puis Réessayer réussit.
 *  D. Hors ligne (service worker) : écran, emblème et jeu disponibles. Compte connecté : session et partie conservées après rechargement.
 * Serveur de TEST seulement :
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_SHOTS=<dossier> [DIG_E2E_ENGINE=webkit] NODE_PATH=<playwright-core> node test/e2e/splash-272.e2e.js
 */
const pw = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`, ENGINE = process.env.DIG_E2E_ENGINE || 'chromium';
const EXE = fs.readdirSync(PW).filter(d => d.startsWith(ENGINE)).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell', 'pw_run.sh'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { const l = `${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra ? ' — ' + extra : ''}`; results.push(l); console.log(l); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const prefs = lang => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', lang); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); };
const gone = p => p.waitForFunction(() => !document.getElementById('dig-splash') && document.querySelector('#block-name')?.textContent.trim(), null, { timeout: 20000 });

(async () => {
  const browser = await pw[ENGINE].launch({ executablePath: EXE });
  const open = async (opts = {}, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', ...opts });
    if (lang) await ctx.addInitScript(prefs, lang);
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    return { ctx, page, errors };
  };
  const hold = async page => { let release; const gate = new Promise(r => { release = r; }); await page.route('**/js/main.js*', async r => { await gate; await r.continue().catch(() => null); }); return release; };

  const cases = [['fr', 320, 568], ['fr', 390, 844], ['fr', 768, 1024], ['fr', 844, 390], ['fr', 1280, 900], ['en', 320, 568], ['nl', 320, 568], ['es', 320, 568]];
  for (const [lang, width, height] of cases) {
    const { ctx, page } = await open({ viewport: { width, height } }, lang), release = await hold(page);
    await page.goto(BASE + '/', { waitUntil: 'commit' });
    await page.waitForFunction(() => document.querySelector('.spl-phrase')?.textContent && document.querySelector('.spl-logo').naturalWidth);
    const r = await page.evaluate(() => {   // toutes les phrases sont essayées : deux lignes au plus, rien ne bouge
      const out = [], box = s => document.querySelector(s).getBoundingClientRect(), ph = document.querySelector('.spl-phrase'), old = ph.textContent, y = box('.spl-logo').top;
      const s = document.getElementById('dig-splash'), l = box('.spl-logo');
      if (s.scrollWidth > innerWidth || s.scrollHeight > innerHeight) out.push('débordement');
      if (l.width < 130 || Math.abs(l.left + l.width / 2 - innerWidth / 2) > 1) out.push(`emblème ${l.width}`);
      if (document.elementFromPoint(innerWidth / 2, innerHeight - 4) !== s) out.push('jeu visible derrière');
      const longest = 'Deux Diglings se disputent la meilleure pierre pour la sieste. !!!!!';
      ph.textContent = longest; if (ph.getBoundingClientRect().height > 2.9 * 15.2 + 1 || Math.abs(box('.spl-logo').top - y) > 0.5) out.push('phrase sur plus de deux lignes');
      ph.textContent = old; return out.join(', ');
    });
    check(`A ${lang} ${width}×${height}`, !r, r);
    await page.screenshot({ path: `${SHOTS}/272-${ENGINE}-${lang}-${width}x${height}.png` });
    release(); await gone(page); await ctx.close();
  }
  {
    const { ctx, page } = await open({ reducedMotion: 'reduce' }), release = await hold(page);
    await page.goto(BASE + '/', { waitUntil: 'commit' }); await page.waitForSelector('.spl-dots i');
    check('A mouvements réduits : points fixes', await page.evaluate(() => getComputedStyle(document.querySelector('.spl-dots i')).animationName) === 'none');
    release(); await gone(page); await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(), release = await hold(page);
    await page.goto(BASE + '/', { waitUntil: 'commit' }); await page.waitForSelector('.spl-dots i');
    release(); await page.waitForSelector('#dig-splash.is-ready', { state: 'attached' }).catch(() => null);
    const hit = await page.evaluate(() => { const b = document.getElementById('block').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#block'); });
    check('B gestes rendus au jeu dès le début du fondu', hit);
    await gone(page);
    check('B couleur d\'interface du jeu rétablie', await page.getAttribute('meta[name="theme-color"]', 'content') === '#0f0f1a');
    await page.evaluate(() => { switchView('collection'); switchView('dig'); });
    check('B navigation interne : pas d\'écran de chargement', await page.locator('#dig-splash').count() === 0);
    check('B aucune erreur JavaScript', !errors.length, errors.join(' | ')); await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ locale: 'nl-BE' }, null);
    await page.goto(BASE + '/'); await page.waitForFunction(() => !document.getElementById('dig-splash'));
    check('C première visite : choix de la langue, emblème chargé', await page.isVisible('#lang-pick-screen') && await page.evaluate(() => document.getElementById('lang-pick-logo').naturalWidth) === 720);
    await page.screenshot({ path: `${SHOTS}/272-${ENGINE}-langue.png` });
    await page.tap('.lang-pick-btn[data-lang="nl"]'); await gone(page); await pause(500);
    check('C puis le jeu', !await page.isVisible('#lang-pick-screen') && !errors.length, errors.join(' | ')); await ctx.close();
  }
  {
    const { ctx, page } = await open(), release = await hold(page);
    await page.goto(BASE + '/', { waitUntil: 'commit' }); await page.waitForSelector('.spl-retry:visible', { timeout: 14000 });
    check('C chargement long : message et bouton', /plus long/.test(await page.textContent('.spl-text')) && (await page.locator('.spl-retry').boundingBox()).height >= 48);
    await page.screenshot({ path: `${SHOTS}/272-${ENGINE}-long.png` });
    release(); await gone(page); check('C chargement long : le jeu s\'ouvre quand même', true); await ctx.close();
  }
  {
    const { ctx, page } = await open(); await page.route('**/js/gameState.js*', r => r.abort());
    await page.goto(BASE + '/', { waitUntil: 'commit' }); await page.waitForSelector('#dig-splash.is-failed');
    check('C échec : fichier nommé, focus sur Réessayer', await page.textContent('.spl-phrase') === '/js/gameState.js' && await page.evaluate(() => document.activeElement.className) === 'spl-retry');
    await page.screenshot({ path: `${SHOTS}/272-${ENGINE}-echec.png` });
    await page.unroute('**/js/gameState.js*'); await page.tap('.spl-retry'); await gone(page); check('C échec puis Réessayer : jeu ouvert', true); await ctx.close();
  }
  {
    const { ctx, page, errors } = await open({ serviceWorkers: 'allow' }), name = `spl272x${Date.now() % 1e6}`;
    const reg = await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    await page.goto(BASE + '/'); await gone(page); await pause(600);
    const block = await page.evaluate(() => { GameState.coins += 5; Save.save(); return Blocks.current.name || Blocks.current.id; });
    await page.reload(); await gone(page); await pause(600);
    check('D compte : session et bloc conservés', reg.ok() && await page.evaluate(n => typeof _account !== 'undefined' && _account?.username === n, name) && await page.evaluate(() => Blocks.current.name || Blocks.current.id) === block);
    if (ENGINE === 'chromium') {   // le mode hors ligne de Playwright n'est pas fiable avec WebKit
      await page.evaluate(() => navigator.serviceWorker.ready); await pause(1500); await page.reload(); await gone(page);
      check('D emblème et script préchargés', await page.evaluate(async () => { const k = (await Promise.all((await caches.keys()).map(async n => (await (await caches.open(n)).keys()).map(r => r.url)))).flat(); return ['digling-feu-demarrage.webp', 'js/splash.js'].every(f => k.some(u => u.includes(f))); }));
      await ctx.setOffline(true); await page.reload({ waitUntil: 'commit' }); await gone(page);
      check('D hors ligne : le jeu s\'ouvre', await page.isVisible('#block')); await ctx.setOffline(false);
    }
    check('D aucune erreur JavaScript', !errors.length, errors.join(' | ')); await ctx.close();
  }
  await browser.close();
})().catch(e => check('exception', false, e.stack)).finally(() => process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0));
