/**
 * #294 — Inviter depuis l'Aperçu du Profil, parcours Chromium (320, 390, 430, PC), avec et sans partage natif, compte non éligible
 * (#270) et invité. Les contextes tournent en parallèle dans un seul navigateur. Serveur et base de TEST seulement :
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/invite-profile-294.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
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
const sql = q => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DBF, q], { encoding: 'utf8' }).trim();
const init = lang => { localStorage.setItem('dig_lang', lang); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 }));
  addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }); };

async function run(browser, [w, h, tag, lang, mode, kind = 'player']) {
  const native = mode === 'native';
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(init, lang);
  await ctx.addInitScript(on => {
    window.__shares = []; window.__shareError = null; window.__copied = null;
    Object.defineProperty(navigator, 'share', { configurable: true, value: on ? async d => { window.__shares.push(d); if (window.__shareError) throw new DOMException('x', window.__shareError); } : undefined });
    // presse-papiers propre à chaque page : celui du navigateur est partagé entre les contextes parallèles
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async v => { window.__copied = v; } } });
  }, native);
  await ctx.route('https://wa.me/**', r => r.fulfill({ contentType: 'text/html', body: 'wa' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let uid;
  if (kind !== 'guest') {
    const name = `p294${tag}${Date.now() % 1e6}`;
    const reg = await page.request.post(`${BASE}/api/register`, { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    uid = (await reg.json()).user.id;
    if (kind === 'qa') {
      process.env.DB_FILE = path.basename(DBF);
      const { identityOf } = require('../../server/qaAccount');
      const u = JSON.parse(execFileSync('sqlite3', ['-json', DBF, `SELECT * FROM users WHERE id = ${uid}`], { encoding: 'utf8' }))[0];
      sql(`INSERT INTO qa_accounts (user_id, identity) VALUES (${uid}, '${identityOf(u)}')`);
    }
  }
  await page.goto(BASE); await page.waitForTimeout(1500);
  await page.click('#btn-account');
  await page.waitForSelector('#prof-row-settings'); await page.waitForTimeout(1200);
  const shot = n => page.screenshot({ path: `${SHOTS}/p294-${tag}${n}.png` });
  if (kind !== 'player') {
    await shot('');
    check(tag, 'aucune invitation affichée', !(await page.$('.invite-card')) && !(await page.content()).includes('?ref='));
    check(tag, 'aucune erreur JS', !errors.length, errors.join(' | '));
    return ctx.close();
  }
  const code = sql(`SELECT code FROM referral_codes WHERE user_id = ${uid}`);
  const link = await page.textContent('#referral-link'), msg = await page.textContent('#referral-message');
  check(tag, 'lien = code du compte', new URL(link).search === `?ref=${code}`);
  check(tag, 'message : lien une fois', msg.split(link).length === 2);
  for (const id of ['btn-referral-share', 'btn-referral-copy', 'btn-invite-more']) {
    const r = await page.evaluate(i => { const e = document.getElementById(i), b = e.getBoundingClientRect(), top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return { w: Math.round(b.width), h: Math.round(b.height), seen: !!top && e.contains(top), fit: e.scrollWidth <= e.clientWidth + 1 }; }, id);
    check(tag, `${id} visible sans défiler, ≥ 44 px, non coupé`, r.seen && r.h >= 44 && r.w >= 44 && r.fit, JSON.stringify(r));
  }
  check(tag, 'entre identité et Paramètres', await page.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; return y('.profile-card') < y('.invite-card') && y('.invite-card') < y('#prof-row-settings'); }));
  const noScroll = () => page.evaluate(() => { const v = document.getElementById('view-profile'); return v.scrollWidth <= v.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  check(tag, 'aucun défilement horizontal', await noScroll());
  await shot('');
  const clip = () => page.evaluate(() => window.__copied), status = () => page.textContent('#referral-msg');
  await page.click('#btn-referral-copy');
  check(tag, 'lien seul copié', await clip() === link && /✔/.test(await status()));
  const open = () => page.evaluate(() => !document.getElementById('referral-choices').hidden);
  await page.evaluate(() => { window.__copied = 'avant'; });
  await page.click('#btn-referral-share'); await page.waitForTimeout(100);
  if (native) {
    check(tag, 'partage : texte complet, rien d’autre', await page.evaluate(() => window.__shares[0].text) === msg && await clip() === 'avant' && !(await open()));
    await page.evaluate(() => { window.__shareError = 'AbortError'; });
    await page.click('#btn-referral-share'); await page.waitForTimeout(100);
    check(tag, 'annulation sans effet', await clip() === 'avant' && await status() === '' && !(await open()));
    await page.evaluate(() => { window.__shareError = 'NotAllowedError'; });
    await page.click('#btn-referral-share'); await page.waitForTimeout(100);
    check(tag, 'partage refusé → copié + choix', await clip() === msg && /✔/.test(await status()) && await open());
  } else check(tag, 'choix ouverts, rien copié ni envoyé', await open() && await clip() === 'avant');
  check(tag, 'choix : aucun défilement horizontal', await noScroll());
  await shot('-choix');
  await page.click('#btn-referral-copy-message');
  check(tag, 'message copié', await clip() === msg && /✔/.test(await status()));
  const [pop] = await Promise.all([ctx.waitForEvent('page'), page.click('#btn-referral-whatsapp')]);
  await pop.waitForLoadState();
  check(tag, 'WhatsApp : même texte, aucun destinataire', new URL(pop.url()).pathname === '/' && new URL(pop.url()).searchParams.get('text') === msg);
  await pop.close();
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('x'); }; document.execCommand = () => false; });
  await page.click('#btn-referral-copy-message'); await page.waitForTimeout(100);
  check(tag, 'copie impossible : texte montré et sélectionné', (await page.evaluate(() => getSelection().toString())).includes(link) && !/✔/.test(await status()));
  await page.click('#btn-invite-more'); await page.waitForSelector('#referral-card');
  check(tag, 'ⓘ → suivi complet, même lien', await page.textContent('#referral-link') === link && !!(await page.$('.referral-stats')));
  await page.click('[data-prof-sub-back]'); await page.click('#prof-tab-overview'); await page.waitForSelector('.invite-card');
  check(tag, 'retour à l’Aperçu, une seule carte', await page.evaluate(() => document.querySelectorAll('#referral-link').length) === 1);
  check(tag, 'code inchangé', sql(`SELECT COUNT(*) || ':' || MAX(code) FROM referral_codes WHERE user_id = ${uid}`) === `1:${code}`);
  const pub = await page.request.get(`${BASE}/api/players/${uid}/profile`);
  check(tag, 'fiche publique sans code', !(await pub.text()).includes(code), pub.status());
  check(tag, 'aucune erreur JS', !errors.length, errors.join(' | '));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  const all = [[390, 844, 'mob', 'fr', 'native'], [320, 640, 'm320', 'nl', 'native'], [320, 640, 'm320it', 'it', 'none'], [430, 932, 'm430', 'es', 'none'], [1280, 900, 'pc', 'fr', 'none'],
    [390, 844, 'qa', 'fr', 'native', 'qa'], [390, 844, 'invite', 'fr', 'native', 'guest']];
  for (let i = 0; i < all.length; i += 3) await Promise.all(all.slice(i, i + 3).map(c => run(browser, c)));   // 3 à la fois : machine partagée
  await browser.close();
  console.log(bad ? `${bad} ÉCHEC(S)` : 'TOUT OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
