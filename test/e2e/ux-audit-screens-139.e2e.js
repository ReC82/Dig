/**
 * Audit UX mobile-first progressif (#139, règle permanente du propriétaire du 19/12) — serveur de TEST seulement.
 * Capture chaque écran joueur principal à 320×640, 390×844 et 1280×900 pour un compte inscrit neuf, et mesure
 * automatiquement les critères objectifs de docs/UX-MOBILE.md :
 *   - débordement horizontal (aucun) ;
 *   - zones tactiles < 44 px (mobile) parmi les boutons visibles ;
 *   - premier bouton d'action visible sans défilement (« au-dessus de la ligne de flottaison ») ;
 *   - longs paragraphes ouverts par défaut (bloc de texte visible > 240 caractères) ;
 *   - hauteur de page en nombre d'écrans.
 * Il ne modifie rien et ne remplace pas la revue des captures (cohérence graphique, hiérarchie, contraste).
 *
 *   NODE_ENV=test DB_FILE=test-139.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 [DIG_E2E_ADMIN=… (ouvre inventaire/village sur la base de test)] DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/ux-audit-screens-139.e2e.js
 * Sortie : une ligne par écran et format + <dossier>/ux139-<écran>-<format>.png (pleine page).
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const pause = ms => new Promise(r => setTimeout(r, ms));
const SCREENS = ['dig', 'upgrades', 'collection', 'daily', 'season', 'village', 'shop', 'profile', 'settings'];

(async () => {
  if (process.env.DIG_E2E_ADMIN) for (const key of ['inventory', 'village']) {
    await fetch(`${BASE}/api/admin/previews/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` },
      body: JSON.stringify({ mode: 'public', go: 'GO', note: 'audit UX #139 (base de test)' }) });
  }
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const rows = [];
  for (const [w, h, tag] of [[320, 640, 'mob320'], [390, 844, 'mob390'], [1280, 900, 'pc']]) {
    const mobile = tag !== 'pc';
    const user = `ux139${tag}${Date.now() % 100000}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/');
    await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(800);
    for (const v of SCREENS) {
      const ok = await page.evaluate(v => {
        const el = document.getElementById('view-' + v);
        if (!el) return false;
        try { switchView(v); } catch (e) { return false; }
        window.scrollTo(0, 0);
        return true;
      }, v);
      if (!ok) { rows.push(`SKIP [${tag}] ${v}`); continue; }
      await pause(900);
      const m = await page.evaluate(() => {
        const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
        const view = document.querySelector('.view:not(.hidden)') || document.body;
        const btns = [...view.querySelectorAll('button, a[href], [role="button"], input[type="checkbox"], select')].filter(vis);
        const small = btns.filter(b => { const r = b.getBoundingClientRect(); return r.height < 44 && r.width < 44; });
        const firstAction = btns.find(b => !/back|close|retour|info|help/i.test(b.id + ' ' + b.className));
        const longText = [...view.querySelectorAll('p, li, div')].filter(e => vis(e) && !e.closest('details:not([open])') && e.children.length === 0 && e.textContent.trim().length > 240);
        return {
          overflowX: document.documentElement.scrollWidth > innerWidth + 1,
          screens: +(Math.max(document.documentElement.scrollHeight, ...(() => { const a = []; for (let e = view; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) a.push(e.scrollHeight); return a; })(), view.scrollHeight) / innerHeight).toFixed(1),
          buttons: btns.length,
          small: small.length,
          smallIds: small.slice(0, 4).map(b => b.id || b.className.split(' ')[0] || b.tagName).join(','),
          firstActionY: firstAction ? Math.round(firstAction.getBoundingClientRect().top) : -1,
          longText: longText.length,
          details: view.querySelectorAll('details').length,
        };
      });
      const fold = m.firstActionY >= 0 && m.firstActionY < h;
      const flags = [m.overflowX && 'DÉBORDEMENT', mobile && m.small && `${m.small} zones<44px (${m.smallIds})`, !fold && 'action hors écran', m.longText && `${m.longText} long(s) texte(s)`, m.screens > 4 && `${m.screens} écrans de haut`].filter(Boolean);
      rows.push(`${flags.length ? 'WARN' : 'OK  '} [${tag}] ${v} — ${m.screens} écran(s), ${m.buttons} actions, 1re action y=${m.firstActionY}, ${m.details} accordéon(s)${flags.length ? ' — ' + flags.join(' ; ') : ''}`);
      await page.screenshot({ path: `${SHOTS}/ux139-${v}-${tag}.png`, fullPage: true });
    }
    if (errors.length) rows.push(`ERR  [${tag}] ${errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(rows.join('\n'));
  process.exit(rows.some(r => r.startsWith('ERR')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
