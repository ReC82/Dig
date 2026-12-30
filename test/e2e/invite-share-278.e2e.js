/**
 * #278 — Partager une invitation, parcours Chromium (390, 320, 1280) : message visible, boutons à l'écran, partage natif
 * (simulé), annulation, refus → copie, PC sans partage natif, copie message / lien, WhatsApp intercepté, puis ouverture du
 * lien par un autre navigateur et inscription rattachée une seule fois. Serveur et base de TEST seulement :
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/invite-share-278.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de test.');
const cache = `${process.env.HOME}/.cache/ms-playwright`;
const dir = fs.readdirSync(cache).filter(d => /^chromium(_headless_shell)?-/.test(d)).sort().pop();
const exe = [`${cache}/${dir}/chrome-linux64/chrome`, `${cache}/${dir}/chrome-headless-shell-linux64/chrome-headless-shell`].find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
let bad = 0;
const check = (tag, name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra !== '' ? ` — ${extra}` : ''}`); };
const sql = q => execFileSync('sqlite3', [DBF, q], { encoding: 'utf8' }).trim();
const init = lang => { localStorage.setItem('dig_lang', lang); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 }));
  addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }); };

(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  let invite;
  for (const [w, h, tag, lang, native] of [[390, 844, 'mob', 'fr', true], [320, 640, 'm320', 'nl', true], [320, 640, 'm320it', 'it', false], [1280, 900, 'pc', 'fr', false]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.addInitScript(init, lang);
    await ctx.addInitScript(on => {
      window.__shares = []; window.__shareError = null;
      Object.defineProperty(navigator, 'share', { configurable: true, value: on ? async d => { window.__shares.push(d); if (window.__shareError) throw new DOMException('x', window.__shareError); } : undefined });
    }, native);
    await ctx.route('https://wa.me/**', r => r.fulfill({ contentType: 'text/html', body: 'wa' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const name = `i278${tag}${Date.now() % 1e6}`;
    const reg = await page.request.post(`${BASE}/api/register`, { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    const uid = (await reg.json()).user.id;
    await page.goto(BASE);
    await page.waitForTimeout(1500);
    await page.click('#btn-account'); await page.click('#prof-tab-account'); await page.click('#prof-row-referral');
    await page.waitForSelector('#referral-message');
    await page.waitForTimeout(300);
    const link = await page.textContent('#referral-link'), msg = await page.textContent('#referral-message');
    const code = sql(`SELECT code FROM referral_codes WHERE user_id = ${uid}`);
    check(tag, 'lien = code du compte', new URL(link).search === `?ref=${code}`);
    check(tag, 'message : lien une fois, ni pseudo ni e-mail', msg.split(link).length === 2 && !msg.includes(name));
    check(tag, 'partage natif proposé seulement si disponible', !!(await page.$('#btn-referral-share')) === native);
    for (const id of [native ? 'btn-referral-share' : 'btn-referral-copy-message', 'btn-referral-whatsapp', 'btn-referral-copy-message', 'btn-referral-copy']) {
      const r = await page.evaluate(i => { const b = document.getElementById(i).getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return { h: b.height, seen: !!top && document.getElementById(i).contains(top), fit: document.getElementById(i).scrollWidth <= document.getElementById(i).clientWidth + 1 }; }, id);
      check(tag, `${id} visible sans défiler, ≥ 44 px, non coupé`, r.seen && r.h >= 44 && r.fit, JSON.stringify(r));
    }
    check(tag, 'aucun défilement horizontal', await page.evaluate(() => { const v = document.getElementById('view-profile'); return v.scrollWidth <= v.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
    await page.screenshot({ path: `${SHOTS}/i278-${tag}.png` });
    const clip = () => page.evaluate(() => navigator.clipboard.readText());
    const status = () => page.textContent('#referral-msg');
    await page.click('#btn-referral-copy');
    check(tag, 'lien seul copié', await clip() === link && !!(await status()));
    await page.click('#btn-referral-copy-message');
    check(tag, 'message complet copié', await clip() === msg && /✔/.test(await status()));
    if (native) {
      await page.evaluate(() => navigator.clipboard.writeText('avant'));
      await page.click('#btn-referral-share');
      check(tag, 'partage : texte complet', await page.evaluate(() => window.__shares[0].text) === msg);
      await page.evaluate(() => { window.__shareError = 'AbortError'; });
      await page.click('#btn-referral-share'); await page.waitForTimeout(100);
      check(tag, 'annulation sans effet', await clip() === 'avant' && await status() === '');
      await page.evaluate(() => { window.__shareError = 'NotAllowedError'; });
      await page.click('#btn-referral-share'); await page.waitForTimeout(150);
      check(tag, 'partage refusé → message copié', await clip() === msg && /✔/.test(await status()));
    }
    const [pop] = await Promise.all([ctx.waitForEvent('page'), page.click('#btn-referral-whatsapp')]);
    await pop.waitForLoadState();
    check(tag, 'WhatsApp : même texte, aucun destinataire', new URL(pop.url()).pathname === '/' && new URL(pop.url()).searchParams.get('text') === msg);
    await pop.close();
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = () => false; });
    await page.click('#btn-referral-copy-message'); await page.waitForTimeout(100);
    check(tag, 'copie impossible : texte sélectionné', (await page.evaluate(() => getSelection().toString())).includes(link) && !/✔/.test(await status()));
    check(tag, 'code inchangé', sql(`SELECT COUNT(*) || ':' || MAX(code) FROM referral_codes WHERE user_id = ${uid}`) === `1:${code}`);
    check(tag, 'aucune erreur JS', !errors.length, errors.join(' | '));
    if (tag === 'mob') invite = { code, uid };
    await ctx.close();
  }
  // Ami : lien ouvert dans un autre navigateur, rechargement, puis inscription par le formulaire
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(init, 'fr');
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(`${BASE}/?ref=${invite.code}`); await page.waitForTimeout(1200);
  check('ami', 'code retiré de l’adresse', !page.url().includes('ref='));
  await page.reload(); await page.waitForTimeout(1200);
  const name = `ami278${Date.now() % 1e6}`;
  const out = await page.evaluate(async n => {
    const r = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, email: `${n}@example.invalid`, password: 'secret123', refCode: DigReferral.pending() }) });
    return r.json();
  }, name);
  check('ami', 'inscription rattachée', out.referral?.attached === true);
  check('ami', 'une seule attribution, au bon parrain', sql(`SELECT COUNT(*) || ':' || MAX(referrer_id) FROM referrals WHERE referee_id = ${out.user.id}`) === `1:${invite.uid}`);
  await browser.close();
  console.log(bad ? `${bad} ÉCHEC(S)` : 'TOUT OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
