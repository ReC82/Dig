/**
 * Parcours Chromium réel #245 — Épreuve des profondeurs : essai gratuit joué et chronométré (choix, défaite, rejouer), épreuve réelle (départ, combat,
 * fermeture et reprise, second appareil, choix, arrêt confirmé, récompenses), panel. Serveur de TEST seulement. 320 FR · 390 NL · PC EN (clavier).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/survival-245.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], pages = {};
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare("INSERT INTO challenge_play_settings (id, data, version) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1").run(JSON.stringify(Object.fromEntries(['filons', 'galleries', 'survival', 'tower'].map(k => [k, { enabled: false }]))));   // #260 : parties libres ici, la règle a son parcours (plays-260)
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000); pages[`${w}-${lang}`] = p; p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && r.status() !== 409 && /survival|challenges|seals|caves|assets|creatures/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `e245_${lang}${RUN}`, { ctx, p, touch } = await page(w, h, lang), t00 = Date.now();
    const shot = n => p.screenshot({ path: `${SHOTS}/245-${id}-${n}.png` });
    const fits = async (n, box = '.wc-box') => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(), bad = [...x.querySelectorAll('button, .sl-txt b, .sv-tiers small, .sv-boon small, .wc-act small, .wc-act b')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/.test(x.innerText) ? x.innerText : ''; }, box); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async (s, last = false) => { const l = last ? p.locator(s).last() : p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    const uuid = crypto.randomUUID(), egg = crypto.randomUUID(), n = db.prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 5000;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, n, uid, uid, uuid);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0)").run(uuid, egg, n, uid, uid, JSON.stringify({ hp: 90, atk: 12, def: 12, shield: 10, speed: 14 }));
    const load = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await p.addStyleTag({ content: '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }' }); await pause(700); await p.evaluate(() => document.querySelectorAll('.modal, #discovery-modal').forEach(m => m.id === 'discovery-modal' && m.classList.add('hidden')));
      await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.waitForSelector('[data-disc-node="cre:survival"]'); await pause(500); };
    const run1 = () => db.prepare('SELECT * FROM survival_runs WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(uid), B = '.sv-box';
    /** Joue jusqu'à `until()` ; attend la fin de l'animation entre deux tours. */
    const play = async (name, until, smart = true) => { let n = 0, f = 0, b = 0, c = 0; const seen = {};
      while (n++ < 90 && !(await until())) {
        const k = await p.evaluate(([q, s]) => { const x = document.querySelector(q); if (!x) return ''; if (x.querySelector('.sv-boon')) return 'choice'; if (x.querySelector('.sv-next')) return 'between'; const a = x.querySelector('.wc-act.is-attack'); if (!a || a.disabled) return ''; const sk = x.querySelector('[data-k="skill"]'); return !sk.disabled ? 'skill' : s && x.querySelector('.wc-intent.is-smash') ? 'guard' : 'main'; }, [B, smart]);
        if (!k) { await pause(70); n--; if (++b > 400) throw new Error(`${name} bloqué`); continue; } b = 0;
        if (!seen[k]) { seen[k] = 1; if (k === 'skill' || k === 'choice' || k === 'between') { await pause(250); await fits(`${name} ${k}`); await shot(`${name}-${k}`); const v = await p.evaluate(q => { const s = document.querySelector(`${q} .sv-stop`), r = s && s.getBoundingClientRect(); return !!r && r.bottom <= innerHeight && r.top >= 0; }, B); check(`${id} ${name} ${k} : « Terminer » visible sans défiler`, v); } }
        if (k === 'choice') { c++; await press(`${B} [data-k="${c % 2 ? 'main' : 'shield'}"]`); await p.waitForSelector(`${B} .wc-acts`); } else if (k === 'between') { await press(`${B} [data-k="main"]`); await p.waitForSelector(`${B} .wc-acts`); } else { f++; await p.evaluate(q => { document.querySelector(q).dataset.vu = '1'; }, `${B} .wc-acts`); await press(`${B} .wc-acts [data-k="${k}"]`); await p.waitForFunction(q => !document.querySelector(q), `${B} .wc-acts[data-vu]`); }
      } return { turns: f, choices: c }; };
    await load(); await p.locator('[data-disc-node="cre:survival"]').scrollIntoViewIfNeeded(); await shot('0-entree');
    const real = () => JSON.stringify(['survival_runs', 'survival_tiers', 'inventory_ledger', 'creature_xp_log'].map(t => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n)), mine = () => JSON.stringify([db.prepare('SELECT COUNT(*) n FROM survival_runs WHERE user_id = ?').get(uid).n, db.prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(uuid).stamina]);
    await press('[data-disc-node="cre:survival"]'); await p.waitForSelector('.sv-hero'); await pause(500); await fits('accueil'); await shot('1-accueil');
    check(`${id} « Commencer » visible sans défiler`, await p.evaluate(() => document.querySelector('.sv-box .wc-go').getBoundingClientRect().bottom <= innerHeight));
    // Essai gratuit, chronométré
    const m0 = mine(), t0 = Date.now(); await openTrial(p, 'survival_trial'); await p.waitForSelector(`${B} .wc-go`); await pause(400); await fits('essai accueil'); await shot('2-essai'); await press(`${B} .wc-go`); await p.waitForSelector(`${B} .wc-acts`);
    const a = await play('essai', () => p.locator(`${B} .sv-end`).count()), secs = Math.round((Date.now() - t0) / 1000); await pause(500); await fits('essai bilan'); await shot('3-essai-bilan');
    check(`${id} essai joué jusqu'à la défaite, sous 3 min, rien de réel`, a.choices >= 1 && secs < 180 && mine() === m0, `${secs} s, ${a.turns} tours, ${a.choices} choix`);
    await press(`${B} .sv-end [data-k="main"]`); await p.waitForSelector(`${B} .wc-acts`); check(`${id} essai : rejouer`, true); await press(`${B} [data-k="stop"]`); await p.waitForSelector('.sl-ask'); await press('.sl-ask [data-k="yes"]'); await p.waitForSelector(`${B} .sv-end`);
    await press(`${B} [data-k="real"]`); await pause(600); await p.waitForSelector(`${B} .wc-go`);
    // Épreuve réelle
    await press(`${B} .wc-go`); await p.waitForSelector(`${B} .wc-acts`); check(`${id} énergie débitée une fois`, db.prepare('SELECT stamina s FROM creatures WHERE uuid = ?').get(uuid).s === 85);
    await play('reel', async () => run1().waves >= 1 && JSON.parse(run1().state).phase === 'fight'); await pause(1500);
    const was = run1().state; await p.keyboard.press('Escape'); await pause(500); check(`${id} fermer = suspendre`, run1().status === 'active' && await p.locator(B).count() === 0);
    await load(); await p.locator('[data-disc-node="cre:survival"]').scrollIntoViewIfNeeded(); await shot('4-en-cours'); await press('[data-disc-node="cre:survival"]'); await p.waitForSelector(`${B} .wc-acts`); await pause(400); check(`${id} reprise au même tour`, run1().state === was);
    // Second appareil : même compte, tour joué ailleurs → vue remise à jour, rien de rejoué
    const s1 = JSON.parse(run1().state), r2 = await p.evaluate(b => fetch('/api/challenges/survival/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.status), { runUuid: run1().uuid, wave: s1.wave, turn: s1.combat.turn, action: 'guard' }), after = run1().state;
    await press(`${B} .wc-acts [data-k="main"]`); await pause(900); check(`${id} tour périmé : rien de rejoué`, r2 === 200 && run1().state === after, r2); await fits('après un tour périmé'); await shot('5-perime');
    await play('reel', async () => run1().waves >= 3 && JSON.parse(run1().state).phase === 'fight' || run1().status !== 'active'); await pause(1200);
    if (run1().status === 'active') { await press(`${B} [data-k="stop"]`); await p.waitForSelector('.sl-ask'); await fits('arrêt'); await shot('6-arret'); await press('.sl-ask [data-k="main"]'); await p.waitForSelector(`${B} .wc-acts`); check(`${id} « Continuer » ne termine rien`, run1().status === 'active'); await press(`${B} [data-k="stop"]`); await press('.sl-ask [data-k="yes"]'); }
    await p.waitForSelector(`${B} .sv-end`); await pause(500); await fits('bilan'); await shot('7-bilan'); const res = JSON.parse(run1().result);
    check(`${id} palier 3 payé une fois`, res.tiers.includes(3) && res.gain.xp >= 2 && db.prepare("SELECT qty q FROM inventory_stock WHERE user_id = ? AND item = 'bois'").get(uid).q >= 2, JSON.stringify(res));
    await press(`${B} .sv-end [data-k="home"]`); await p.waitForSelector('.sv-hero'); await pause(300); await p.evaluate(() => document.querySelectorAll('.sv-box details').forEach(d => { d.open = true; })); await fits('accueil ouvert'); await shot('8-accueil-apres');
    check(`${id} record affiché, palier coché`, await p.locator('.sv-tiers li.is-done').count() >= 1 && new RegExp(String(res.waves)).test(await p.innerText('.sv-hero')));
    await p.evaluate(() => history.back()); await pause(600); check(`${id} bouton Retour ferme l'écran`, await p.locator(B).count() === 0);
    await p.evaluate(() => DigChallenges.open && DigChallenges.open()); await pause(900); await shot('9-epreuves'); check(`${id} présente dans Épreuves`, await p.evaluate(() => /Épreuve des prof|Trial of the|Proef van de/.test(document.body.innerText)));
    console.log(`--   ${id} : ${Math.round((Date.now() - t00) / 1000)} s`); await ctx.close();
  };
  const admin = async (w, h) => {
    const { ctx, p } = await page(w, h, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#challenges`); await p.waitForSelector('#svv-tiers tr', { state: 'attached' }); await pause(800); const vis = await p.locator('#svv-card').isVisible();
    check(`admin-${w} carte visible`, vis && await p.locator('#svv-tiers tr').count() >= 5); if (vis) { await p.locator('#svv-card').scrollIntoViewIfNeeded(); await p.locator('#svv-card').screenshot({ path: `${SHOTS}/245-admin-${w}.png` });
      const saved = p.waitForResponse(r => r.request().method() === 'PUT' && /challenges\/survival/.test(r.url())); await p.locator('#svv-rules input').first().fill('16'); await p.click('#svv-save'); const r = await saved; await pause(500); check(`admin-${w} enregistrement`, r.status() === 200, await p.innerText('#svv-msg'));
      const s2 = p.waitForResponse(r => r.request().method() === 'PUT'); await p.locator('#svv-rules input').first().fill('15'); await p.click('#svv-save'); await s2; }
    await ctx.close();
  };
  // Comptes indépendants : les trois écrans et le panel en même temps
  await Promise.all([...[[320, 640, 'fr'], [390, 844, 'nl'], [1280, 800, 'en']].map(a => run(...a).catch(async e => { const p = pages[`${a[0]}-${a[2]}`]; await p.screenshot({ path: `${SHOTS}/245-${a[0]}-${a[2]}-ECHEC.png` }).catch(() => {}); check(`${a[0]}-${a[2]} parcours`, false, e.message.split('\n').slice(0, 3).join(' ')); })),
    admin(1280, 900).catch(e => check('admin', false, e.message.split('\n')[0]))]);
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
