/**
 * Parcours Chromium réels du ticket #106 (PC 1280×900, smartphone 390×844 et 320×640), serveur de TEST seulement :
 *  A. Rafale de coups (10/s, DIG_E2E_BURST_S secondes, 60 par défaut sur PC) avec une gemme intercalée :
 *     « −N » limités à l'écran, message « Gemme trouvée » visible dans la zone d'événements pendant la rafale,
 *     zone au-dessus des « −N », sans capter de clic ; aucun dégât noté dans le journal.
 *  B. Après 30 s : bouton 📜 Journal → la gemme y est (filtre Minage par défaut), « Tout » montre aussi le reste.
 *  C. F5 : journal conservé, aucun doublon ; découverte serveur représentée → notée une seule fois.
 *  D. 205 événements → 200 lignes, le plus ancien évincé ; message vide explicite après Effacer.
 *  E. Le bouton Journal ne détourne aucun coup ; Échap ferme ; 0 erreur console.
 *
 *   DB_FILE=test-106.sqlite PORT=3106 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3106 NODE_PATH=<playwright-core> node test/e2e/mine-log-106.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3106';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium')).sort().pop();
const EXE = ['chrome-linux64/chrome', 'chrome-linux/headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell']
  .map(p => `${process.env.HOME}/.cache/ms-playwright/${exe}/${p}`).find(p => fs.existsSync(p));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const ONLY = process.env.DIG_E2E_ONLY ? process.env.DIG_E2E_ONLY.split(',') : null;   // ex. mob,m320
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob'], [320, 640, 'm320']].filter(v => !ONLY || ONLY.includes(v[2]))) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag !== 'pc', isMobile: tag !== 'pc' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.evaluate(() => { NotifLog.clear(); _updateMinelogDot(); });

    // A. Rafale à 10 coups/s avec une gemme intercalée à mi-parcours
    const burstS = Number(process.env.DIG_E2E_BURST_S || (tag === 'pc' ? 60 : 12));
    const total = burstS * 10;
    let maxDmg = 0, gemSeenDuringBurst = 0, toastAboveDmg = true;
    const t0 = Date.now();
    for (let i = 0; i < total; i++) {
      if (i === Math.floor(total / 2)) {
        await page.evaluate(() => {
          const gem = Blocks.TYPES.find(t => t.isGem);
          Blocks.spawn(GameState.depth, { forceType: gem });
          Blocks.current.hp = 0.0001;
          blockAnimating = false;
          renderBlock();
        });
      }
      const st = await page.evaluate(() => {
        const cm = document.getElementById('chest-modal');
        if (cm && !cm.hidden) document.getElementById('btn-collect-chest').click();   // vrai coffre tombé : récupéré
        const r = document.getElementById('block').getBoundingClientRect();
        onBlockHit(r.left + r.width / 2, r.top + r.height / 2, null);
        const dmg = document.querySelectorAll('.float-text.dmg').length;
        const toast = [...document.querySelectorAll('#event-toasts .evt-text')].some(e => /Gemme trouvée/.test(e.textContent));
        const box = document.getElementById('event-toasts');
        const z = box ? Number(getComputedStyle(box).zIndex) : Infinity;
        const dz = document.querySelector('.float-text.dmg') ? Number(getComputedStyle(document.querySelector('.float-text.dmg')).zIndex) : 0;
        return { dmg, toast, above: z > dz };
      });
      maxDmg = Math.max(maxDmg, st.dmg);
      if (st.toast) gemSeenDuringBurst++;
      if (!st.above) toastAboveDmg = false;
      if (i === Math.floor(total / 2) + 3) await page.screenshot({ path: `${SHOTS}/mine106-${tag}-burst.png` });
      const wait = t0 + (i + 1) * 100 - Date.now();
      if (wait > 0) await pause(wait);
    }
    check(tag, `A rafale ${burstS} s à 10 coups/s : « −N » à l'écran ≤ 6`, maxDmg <= 6, `max ${maxDmg}`);
    check(tag, 'A « Gemme trouvée » lisible pendant la rafale (≥ 4 s de coups)', gemSeenDuringBurst >= 35, `${gemSeenDuringBurst} relevés à 100 ms`);
    check(tag, 'A zone d\'événements au-dessus des « −N »', toastAboveDmg);
    const pe = await page.evaluate(() => getComputedStyle(document.getElementById('event-toasts')).pointerEvents);
    check(tag, 'A zone d\'événements ne capte aucun clic', pe === 'none');
    const mine = await page.evaluate(() => NotifLog.list({ cat: 'mine' }).map(e => e.text));
    check(tag, 'A gemme notée une fois dans le journal', mine.filter(t => /Gemme trouvée/.test(t)).length === 1, JSON.stringify(mine.slice(0, 5)));
    const all = await page.evaluate(() => NotifLog.list().map(e => e.text));
    check(tag, 'A aucun dégât / pièce ordinaire noté', !all.some(t => /^[−-]\s?\d|^\+\d+ 💰$/.test(t)), JSON.stringify(all.slice(0, 6)));
    // Toast placé hors du bloc et des boutons
    const geo = await page.evaluate(() => {
      DigToasts.show({ icon: '🔍', text: 'Fossile trouvé ! (contrôle de position, message un peu long pour passer à la ligne)' });
      DigToasts.show({ icon: '📦', text: 'Coffre en bois : +160 💰' });
      const box = document.getElementById('event-toasts').getBoundingClientRect();
      const b = document.getElementById('block').getBoundingClientRect();
      const hdr = [...document.querySelectorAll('header button')].map(x => x.getBoundingClientRect());
      const ov = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
      return { onBlock: ov(box, b), onHdr: hdr.some(r => ov(box, r)), bottom: box.bottom, blockTop: b.top };
    });
    check(tag, 'A zone d\'événements hors du bloc', !geo.onBlock, JSON.stringify(geo));
    check(tag, 'A zone d\'événements hors des boutons d\'en-tête', !geo.onHdr);
    await pause(400);
    await page.screenshot({ path: `${SHOTS}/mine106-${tag}-toasts.png` });

    // B. 30 s plus tard (simulé par l'attente des toasts) : Journal
    await pause(tag === 'pc' ? 30_000 : 18_000);   // file pleine : 2 affichés + 6 en attente, 4 s minimum chacun
    check(tag, 'B messages retirés de l\'écran (file vidée)', await page.evaluate(() => document.querySelectorAll('#event-toasts .evt-toast').length === 0));
    check(tag, 'B pastille du Journal visible', await page.isVisible('#btn-minelog .minelog-dot'));
    // Fenêtres du jeu ouvertes pendant la longue rafale (vrai coffre, rappel invité #95) : fermées
    await page.evaluate(() => {
      const cm = document.getElementById('chest-modal'); if (cm && !cm.hidden) document.getElementById('btn-collect-chest').click();
      const gm = document.getElementById('guest-modal'); if (gm && !gm.hidden) gm.hidden = true;
    });
    const clicksBefore = await page.evaluate(() => GameState.seasonStats.manualClicks);
    await (tag === 'pc' ? page.click('#btn-minelog') : page.tap('#btn-minelog'));
    await page.waitForSelector('#minelog-panel:not([hidden])');
    check(tag, 'E le bouton Journal ne compte aucun coup', (await page.evaluate(() => GameState.seasonStats.manualClicks)) === clicksBefore);
    const txt = await page.textContent('#minelog-body');
    check(tag, 'B gemme retrouvée dans le Journal (filtre Minage)', /Gemme trouvée/.test(txt));
    check(tag, 'B mention « sur cet appareil »', /cet appareil/.test(txt));
    check(tag, 'B heure affichée', await page.evaluate(() => !!document.querySelector('#minelog-body time')));
    const fits = await page.evaluate(() => { const r = document.getElementById('minelog-panel-inner').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && document.documentElement.scrollWidth <= innerWidth; });
    check(tag, 'B Journal tient dans l\'écran', fits);
    await page.screenshot({ path: `${SHOTS}/mine106-${tag}-journal.png` });
    await page.keyboard.press('Escape');
    check(tag, 'E Échap ferme le Journal', await page.evaluate(() => document.getElementById('minelog-panel').hidden));
    check(tag, 'B pastille éteinte après lecture', !(await page.isVisible('#btn-minelog .minelog-dot')));

    // C. F5 : conservé, sans doublon ; découverte serveur représentée deux fois → une ligne
    await page.evaluate(() => { _logMineEvent('🎁', 'Objet d\'événement trouvé : Boule test', 'success', 'souvenir', 'disc:999001'); });
    const n1 = await page.evaluate(() => NotifLog.list().length);
    await pause(600);   // retour d'historique du volet fermé (#196)
    await page.reload();
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => { _logMineEvent('🎁', 'Objet d\'événement trouvé : Boule test', 'success', 'souvenir', 'disc:999001'); });
    const n2 = await page.evaluate(() => NotifLog.list().length);
    check(tag, 'C F5 : journal conservé, découverte non dupliquée', n1 === n2 && n1 > 0, `${n1} → ${n2}`);

    // D. 205 événements → 200
    await page.evaluate(() => { for (let i = 1; i <= 205; i++) NotifLog.add({ icon: '🔍', text: `Trouvaille ${i}`, cat: 'mine', ev: 'find' }); });
    const l = await page.evaluate(() => NotifLog.list().map(e => e.text));
    check(tag, 'D 200 lignes au plus, la plus ancienne évincée', l.length === 200 && l[0] === 'Trouvaille 205' && !l.includes('Trouvaille 5') && l.includes('Trouvaille 6'), `${l.length}`);
    await page.click('#btn-minelog');
    page.once('dialog', d => d.accept());
    await page.click('#btn-minelog-clear');
    await pause(200);
    check(tag, 'D Effacer → message explicite', /Aucun événement remarquable/.test(await page.textContent('#minelog-body')));
    await page.click('[data-notif-filter="all"]');
    check(tag, 'D filtre « Tout »', (await page.getAttribute('[data-notif-filter="all"]', 'aria-pressed')) === 'true');
    await page.click('#btn-minelog-close');
    await page.screenshot({ path: `${SHOTS}/mine106-${tag}-mine.png` });
    check(tag, 'E 0 erreur console', errors.length === 0, errors.slice(0, 3).join(' | '));
    console.log(results.filter(r => r.includes(`[${tag}]`)).join('\n'));
    await ctx.close();
  }
  await browser.close();
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
