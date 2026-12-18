/**
 * #148 — Audit global (phase 2, LECTURE SEULE), compléments au parcours audit-148-journey :
 *  G. Smartphone 390×844, nouvel invité qui ACCEPTE le tutoriel : texte et passage de chaque étape
 *     (en jouant normalement : coups sur le bloc, ouverture des onglets désignés), durée totale.
 *  H. Cloche des actualités d'un invité neuf : nombre de non-lus, contenu de la première page.
 *  I. Compte inscrit neuf (base de test) : onglets visibles en plus (village…), captures.
 *
 * JAMAIS contre la production : même serveur de test que audit-148-journey.e2e.js.
 *   PW=<…/playwright-core> BASE=http://127.0.0.1:3148 OUT=$D node test/e2e/audit-148-tutorial.e2e.js
 */
'use strict';

const fs = require('fs');
const { chromium } = require(process.env.PW || 'playwright-core');
const BASE = process.env.BASE || 'http://127.0.0.1:3148';
const OUT = process.env.OUT || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Audit réservé à un serveur de test.');
const exeDir = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const CHROME = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/${exeDir}/chrome-linux64/chrome`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {};
const cardText = p => p.evaluate(() => { const c = document.getElementById('tuto-card'); return c && !c.hidden && c.getClientRects().length > 0 ? c.innerText.replace(/\s+/g, ' ').trim().slice(0, 220) : ''; });

async function tapBlock(page, n) {
  const box = await page.locator('#block').boundingBox();
  for (let i = 0; i < n; i++) {
    await page.evaluate(() => { const b = document.getElementById('btn-collect-chest'); if (b && b.getClientRects().length > 0) b.click(); });
    await page.touchscreen.tap(box.x + box.width * (0.3 + Math.random() * 0.4), box.y + box.height * (0.3 + Math.random() * 0.4));
    await sleep(260 + Math.random() * 100);
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  // G + H
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-BE' });
    await ctx.addInitScript(() => localStorage.setItem('dig_lang', 'fr'));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForSelector('#tuto-card', { state: 'visible', timeout: 15000 });
    await sleep(800);
    const t0 = Date.now();
    const steps = [{ at: 0, text: await cardText(page) }];
    await page.click('#tuto-card button:has-text("Découvrir")');
    for (let guard = 0; guard < 14; guard++) {
      await sleep(600);
      const txt = await cardText(page);
      if (!txt) break;
      if (steps[steps.length - 1].text !== txt) steps.push({ at: Date.now() - t0, text: txt });
      await page.screenshot({ path: `${OUT}/audit-148-tuto-${steps.length}.png` });
      // Joue comme un joueur : suit la consigne si elle est actionnable, sinon « Suivant ».
      if (/bloc|touche|tape|creuse/i.test(txt) && steps.length <= 2) { await tapBlock(page, 4); continue; }
      const nav = /Améliorations|Amélios/.test(txt) && steps.length === 4 ? '.nav-btn[data-view="upgrades"]' : null;
      if (nav) { await page.click(nav).catch(() => {}); await sleep(400); }
      const next = page.locator('#tuto-card button').filter({ hasText: /Suivant|Terminer|C'est parti|Compris|OK/i }).first();
      if (await next.count()) await next.click().catch(() => {});
    }
    out.tutorial = { steps, totalMs: Date.now() - t0, endCard: await cardText(page), errors };
    // H. cloche
    await page.click('.nav-btn[data-view="dig"]').catch(() => {});
    out.bell = await page.evaluate(() => (document.querySelector('#btn-news .badge, #btn-news [class*="badge"], #btn-news [class*="count"]')?.textContent || '').trim());
    await page.click('#btn-news').catch(() => {});
    await sleep(900);
    out.bellPanel = await page.evaluate(() => {
      const p = [...document.querySelectorAll('[role="dialog"]')].find(e => !e.hidden && e.getClientRects().length > 0);
      return p ? { id: p.id, text: p.innerText.replace(/\s+/g, ' ').slice(0, 900) } : null;
    });
    await page.screenshot({ path: `${OUT}/audit-148-bell.png` });
    await ctx.close();
  }
  // I. compte inscrit neuf
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-BE' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
    const page = await ctx.newPage();
    const name = `aud148_${Date.now() % 1e6}`;
    const r = await page.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'audit148pw' } });
    out.register = r.status();
    await page.goto(BASE + '/', { waitUntil: 'load' }); await sleep(6000);   // laisse arriver les fenêtres différées (état PvP…)
    out.registeredTabs = await page.evaluate(() => [...document.querySelectorAll('.nav-btn')].filter(b => b.getClientRects().length > 0).map(b => b.dataset.view));
    out.headerButtons = await page.evaluate(() => [...document.querySelectorAll('header button, #header button, .hdr-btn')].filter(b => b.getClientRects().length > 0).map(b => b.id || b.className).slice(0, 12));
    await page.screenshot({ path: `${OUT}/audit-148-registered-dig.png` });
    // Fenêtres ouvertes d'office à la première ouverture d'un compte neuf (interruptions), fermées comme un joueur.
    out.registeredPopups = [];
    for (let i = 0; i < 6; i++) {
      const dlg = await page.evaluate(() => {
        const d = [...document.querySelectorAll('[role="dialog"]')].find(e => !e.hidden && e.getClientRects().length > 0 && e.id !== 'tuto-card');
        if (!d) return null;
        const btns = [...d.querySelectorAll('button')].filter(b => b.getClientRects().length > 0);
        const close = btns.find(b => /plus tard|fermer|passer|compris|ok|✕|×/i.test(b.textContent + (b.getAttribute('aria-label') || ''))) || btns[btns.length - 1];
        const info = { id: d.id, text: d.innerText.replace(/\s+/g, ' ').slice(0, 260), closedWith: close ? (close.textContent.trim() || close.getAttribute('aria-label')) : null };
        return info;
      });
      if (!dlg) break;
      out.registeredPopups.push(dlg);
      await page.screenshot({ path: `${OUT}/audit-148-registered-popup-${i + 1}.png` });
      await page.evaluate(() => {
        const d = [...document.querySelectorAll('[role="dialog"]')].find(e => !e.hidden && e.getClientRects().length > 0 && e.id !== 'tuto-card');
        const btns = [...d.querySelectorAll('button')].filter(b => b.getClientRects().length > 0);
        const close = btns.find(b => /plus tard|fermer|passer|compris|ok|✕|×/i.test(b.textContent + (b.getAttribute('aria-label') || ''))) || btns[btns.length - 1];
        if (close) close.click(); else d.hidden = true;
      });
      await sleep(700);
    }
    for (const v of ['village', 'collection']) {
      const b = page.locator(`.nav-btn[data-view="${v}"]`);
      if (await b.count() && await b.first().isVisible()) { await b.first().click({ timeout: 5000 }).catch(e => { out['blocked_' + v] = e.message.split('\n').find(l => /intercepts/.test(l)) || 'clic impossible'; }); await sleep(900); await page.screenshot({ path: `${OUT}/audit-148-registered-${v}.png` }); }
    }
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/audit-148-tutorial.json`, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
