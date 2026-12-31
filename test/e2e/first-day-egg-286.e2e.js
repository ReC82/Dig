/**
 * Parcours Chromium réel #286 — passage de minuit au Nouvel An sur une page restée ouverte : neige arrêtée, encart de l'œuf, missions finies, œuf reçu.
 * Serveur de TEST à l'horloge décalée (CLOCK_SHIFT_MS, minuit de Bruxelles dans une à deux minutes) :
 *   PW=<playwright-core> BASE=http://127.0.0.1:3101 DB=<base> ADMIN=<secret de test> OUT=<dossier> CLOCK_SHIFT_MS=<ms> node test/e2e/first-day-egg-286.e2e.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const { BASE, DB, OUT, PW, ADMIN } = process.env, SHIFT = Number(process.env.CLOCK_SHIFT_MS), { chromium } = require(PW || 'playwright-core');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
if (!/^http:\/\/127\.0\.0\.1:3[1-9]\d\d$/.test(BASE || '') || !DB || /\/home\/ubuntu\/Dig\//.test(DB) || !Number.isFinite(SHIFT)) throw new Error('Serveur et base de test uniquement.');
const root = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(root).sort().reverse().flatMap(d => [`${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${root}/${d}/chrome-linux64/chrome`]).find(f => fs.existsSync(f));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${ok || x === '' ? '' : ` — ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
const MIDNIGHT = Date.parse('2026-12-31T23:00:00Z'), now = () => Date.now() + SHIFT, wait = ms => new Promise(r => setTimeout(r, ms)), RUN = Date.now() % 1e6;

(async () => {
  const db = new Database(DB); db.pragma('busy_timeout = 5000'); const browser = await chromium.launch({ executablePath: exe });
  await fetch(`${BASE}/api/admin/missions/live`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: JSON.stringify({ mode: 'on', note: 'essai local 286' }) });
  check('départ avant minuit', now() < MIDNIGHT - 30_000, `${MIDNIGHT - now()} ms`);
  const one = async ([w, h, lang]) => {
    const id = `${w}-${lang}`, user = `d286_${w}${lang}${RUN}`, touch = w < 800, errors = [];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', timezoneId: 'Europe/Brussels' });
    await ctx.addInitScript(([l, shift]) => {
      const Real = Date; window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } };
      localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro,#news-modal,#soon-modal,#whatsnew-modal,#whatsnew-recap{display:none!important}'; document.head.appendChild(e); });
    }, [lang, SHIFT]);
    const p = await ctx.newPage(); p.setDefaultTimeout(10_000); p.on('pageerror', e => errors.push(e.message)); let loads = 0; p.on('load', () => loads++);
    const shot = n => p.screenshot({ path: `${OUT}/286-${id}-${n}.png` });
    await p.goto(BASE); await p.request.post(`${BASE}/api/register`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.waitForTimeout(1500);
    const snow = () => p.evaluate(() => ({ on: DigFestive.snowSeason(), festive: DigFestive.festiveOn(), nodes: [...document.querySelectorAll('[class*="snow"]')].filter(e => e.getClientRects().length && !e.closest('#view-settings,.modal')).length }));
    const before = await snow(); check(`${id} 31/12 : neige active`, before.on && before.festive && before.nodes > 0, before); await shot('1-neige-31-12');
    await p.evaluate(() => { switchView('daily'); }); await p.waitForTimeout(500);
    check(`${id} 31/12 : aucun encart d'œuf`, await p.locator('.first-day').count() === 0); await p.evaluate(() => switchView('dig')); const seen = loads;

    // Minuit, page restée ouverte
    await wait(Math.max(0, MIDNIGHT - now() - 1500)); const last = await snow(); check(`${id} 23:59:58 : neige encore là`, last.on, last);
    await wait(Math.max(0, MIDNIGHT - now() + 1200)); const after = await snow(); check(`${id} 00:00:01 : neige et blocs de fête arrêtés sans recharger`, !after.on && !after.festive && after.nodes === 0 && loads === seen, { ...after, loads, seen });
    await p.waitForTimeout(600); await shot('2-apres-minuit'); check(`${id} aucun œuf donné par la seule connexion`, db.prepare("SELECT COUNT(*) n FROM first_day_egg_grants WHERE user_id = ?").get(uid).n === 0);
    await wait(6000); await p.evaluate(() => switchView('daily')); await p.waitForSelector('.first-day', { timeout: 15_000 });
    const fits = async n => { const r = await p.evaluate(() => { const t = document.querySelector('.first-day'), W = innerWidth, all = [t, ...t.querySelectorAll('*')]; return { wide: document.documentElement.scrollWidth > W, out: all.filter(e => e.getBoundingClientRect().right > W + 1).length, cut: all.filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).length, h: Math.round(t.getBoundingClientRect().height), low: [...t.querySelectorAll('button')].filter(b => b.getBoundingClientRect().height < 44).length, text: t.innerText }; }); check(`${id} ${n} : compact et entier`, !r.wide && !r.out && !r.cut && !r.low && r.h <= 110 && !/avelyr|undefined|fd_/i.test(r.text), r); console.log(`     ${JSON.stringify(r.text)}`); };
    await fits('encart à faire'); await p.evaluate(() => document.querySelector('.first-day').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await shot('3-encart');

    // Toutes les missions sauf une, puis la dernière (compteurs du serveur), sans aucun clic sur « Réclamer »
    const finish = all => { const r = db.prepare('SELECT day, missions, counters FROM daily_mission_days WHERE user_id = ? ORDER BY day DESC').get(uid), ms = JSON.parse(r.missions), c = JSON.parse(r.counters);
      ms.forEach((m, i) => { if (all || i < ms.length - 1) c[m.type] = { ...(c[m.type] || { last: 0 }), gained: Math.max(m.target, c[m.type]?.gained || 0) }; }); db.prepare('UPDATE daily_mission_days SET counters = ? WHERE user_id = ? AND day = ?').run(JSON.stringify(c), uid, r.day); return r.day; };
    check(`${id} journée du 1er janvier`, finish(false) === '2027-01-01'); await p.evaluate(async () => { GameState.stats.blocksDestroyed += 1; Save.save(); await _syncToCloud(); await _loadLiveMissions(true); }); await p.waitForTimeout(700);
    const part = await p.locator('.first-day-sub b').innerText(); check(`${id} partiel affiché, pas d'œuf`, /^[1-9]\/\d$/.test(part) && part[0] !== part[2] && db.prepare("SELECT COUNT(*) n FROM first_day_egg_grants WHERE user_id = ?").get(uid).n === 0, part);
    finish(true); await Promise.all([p.evaluate(async () => { GameState.stats.blocksDestroyed += 1; Save.save(); await _syncToCloud(); }), p.request.get(`${BASE}/api/me/missions`), p.request.get(`${BASE}/api/me/missions`)]);
    await p.waitForSelector('#discovery-modal', { state: 'visible' }).catch(() => {}); await p.waitForTimeout(900); const modal = await p.locator('#discovery-modal').innerText().catch(() => ''); check(`${id} fenêtre de découverte, espèce non nommée`, modal.length > 10 && !/avelyr|undefined|disc_/i.test(modal), modal); console.log(`     ${JSON.stringify(modal)}`); await shot('4-decouverte');
    check(`${id} un seul œuf malgré trois demandes`, db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND edition_id = 'premier_du_mois'").get(uid).n === 1);
    await p.locator(w === 390 ? '#btn-discovery-close' : '#discovery-modal .disc-alt, #btn-discovery-alt').first().click(); await p.waitForTimeout(1200); if (w !== 390) check(`${id} « Voir mon œuf » de la fenêtre mène à l'œuf`, await p.evaluate(() => { const r = document.querySelector('.cr-egg-card.is-first-day')?.getBoundingClientRect(); return !!r && r.top > 0 && r.top < innerHeight - 60; })); check(`${id} une seule fenêtre`, !(await p.locator('#discovery-modal').isVisible())); await p.evaluate(() => switchView('daily')); await p.evaluate(() => _loadLiveMissions(true)); await p.waitForTimeout(900);
    check(`${id} encart « obtenu »`, await p.locator('.first-day.is-got').count() === 1); await fits('encart obtenu'); await p.evaluate(() => document.querySelector('.first-day').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await shot('5-obtenu');
    await p.locator('.first-day-go').click(); await p.waitForTimeout(1200); await shot('6-mon-oeuf');
    check(`${id} l'œuf est visible après « Voir »`, await p.evaluate(() => [...document.images].some(i => /ff55638b9fa8a304/.test(i.src) && i.naturalWidth && i.getBoundingClientRect().top > 0 && i.getBoundingClientRect().bottom < innerHeight)));
    check(`${id} aucune erreur de page`, !errors.length, errors); await ctx.close();
  };
  await Promise.all([[320, 640, 'fr'], [390, 844, 'nl'], [1280, 900, 'en']].map(a => one(a).catch(e => check(`${a[0]} parcours`, false, e.message))));
  await browser.close(); console.log(bad ? `${bad} échec(s)` : 'Tout est bon'); process.exit(bad ? 1 : 0);
})();
