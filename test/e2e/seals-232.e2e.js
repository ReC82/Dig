/**
 * Parcours Chromium réel #232 — sceau trouvé par une vraie sauvegarde, fenêtre, apprentissage, choix de la capacité, revente, vrai combat de grotte avec la
 * compétence apprise, essai rapide chronométré, panel. Serveur de TEST seulement (base neuve, décisions appliquées). 320 FR · 390 ES · PC EN (clavier).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/seals-232.e2e.js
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
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /seals|caves|assets|creatures/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `e232_${lang}${RUN}`, { ctx, p, touch } = await page(w, h, lang);
    const shot = n => p.screenshot({ path: `${SHOTS}/232-${id}-${n}.png` });
    const fits = async (n, box = '.wc-box') => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(), bad = [...x.querySelectorAll('button, .sl-txt b, .wc-act small, .wc-act b')].filter(e => e.offsetHeight && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.slice(0, 20));
      const low = [...x.querySelectorAll('button')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bb[êe]ta\b/.test(x.innerText) ? x.innerText : ''; }, box); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async (s, last = false) => { const l = last ? p.locator(s).last() : p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, sid = db.prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
    db.prepare('INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, 60, 60, 60) ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = 60').run(sid, uid);
    // Aucun Digling encore : le premier sceau arrive avec une vraie sauvegarde
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await p.evaluate(async () => { Save.save(); await _syncToCloud(); });
    const close = async () => { for (let i = 0; i < 6 && await p.locator('#discovery-modal:visible').count(); i++) { const t = await p.innerText('#discovery-modal'); if (/Frappe|Cracking|Golpe agr/.test(t)) return t; await pause(900); await p.click('#btn-discovery-close'); await pause(500); } return ''; };
    await p.waitForSelector('#discovery-modal:visible', { timeout: 20000 }); await pause(900); const t = await close();
    check(`${id} fenêtre du premier sceau, prochain œuf indiqué`, /\d+ m/.test(t) && !/undefined|\{|disc_/.test(t), t.replace(/\s+/g, ' ').slice(0, 200)); await shot('1-fenetre'); await pause(900); await p.click('#btn-discovery-close'); await pause(700);
    check(`${id} fenêtre acquittée`, db.prepare('SELECT seen_ms s FROM seal_discoveries WHERE user_id = ?').get(uid).s > 0);
    // Un Digling, des doubles
    const uuid = crypto.randomUUID(), egg = crypto.randomUUID(), n = db.prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 5000;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, n, uid, uid, uuid);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0)").run(uuid, egg, n, uid, uid, JSON.stringify({ hp: 90, atk: 12, def: 12, shield: 10, speed: 14 }));
    for (const [s, q] of [['frappe_fissurante', 2], ['ronce_vive', 1], ['elan_cristallin', 1]]) db.prepare('INSERT INTO seal_stock VALUES (?, ?, ?) ON CONFLICT(user_id, seal_id) DO UPDATE SET qty = excluded.qty').run(uid, s, q), db.prepare('INSERT OR IGNORE INTO seal_discoveries (user_id, seal_id, found_ms, seen_ms) VALUES (?, ?, 1, 1)').run(uid, s);
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(800);
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').first().click(); await p.click('.dgs-tab[data-t="skill"]'); await p.waitForSelector('.sl-line'); await pause(700);
    await p.evaluate(() => document.querySelector('.sl-line').scrollIntoView({ block: 'center' })); await shot('2-fiche'); await fits('fiche du Digling', '.sl-line');
    // Apprendre, puis choisir
    await press('.sl-line button'); await p.waitForSelector('#seals-modal .sl-row'); await pause(400); await fits('capacité'); await shot('3-capacite');
    await press('[data-k="le:frappe_fissurante"]'); await p.waitForSelector('.sl-ask'); await fits('confirmation'); await shot('4-confirmation'); await p.keyboard.press('Escape'); await pause(200);
    check(`${id} annuler ne coûte rien`, await p.locator('.sl-ask').count() === 0 && await p.locator('#seals-modal').count() === 1 && db.prepare("SELECT qty q FROM seal_stock WHERE user_id = ? AND seal_id = 'frappe_fissurante'").get(uid).q === 2);
    await press('[data-k="le:frappe_fissurante"]'); await press('.sl-ask [data-k="main"]'); await p.waitForSelector('[data-slot="talent"] .sl-fold'); await p.evaluate(() => { document.querySelector('[data-slot="talent"] .sl-fold').open = true; }); await press('[data-k="eq:talent:frappe_fissurante"]'); await p.waitForFunction(() => document.querySelector('[data-slot="talent"] .sl-row.is-on') && /Frappe|Cracking|Golpe/.test(document.querySelector('[data-slot="talent"] .sl-row.is-on').innerText)); await fits('capacité choisie'); await shot('5-choisie');
    check(`${id} appris et choisi côté serveur`, db.prepare('SELECT seal_id s FROM seal_active WHERE creature_uuid = ?').get(uuid)?.s === 'frappe_fissurante'); await p.keyboard.press('Escape');
    await p.waitForFunction(() => /Frappe|Cracking|Golpe agr/.test(document.querySelector('.sl-line')?.innerText || ''), null, { timeout: 5000 }).catch(() => {});   // relue au serveur à la fermeture
    check(`${id} fiche à jour`, /Frappe|Cracking|Golpe agr/.test(await p.innerText('.sl-line')), await p.innerText('.sl-line'));
    // Étagère, fiche, revente
    await p.click('.cr-bback'); await press('[data-disc-node="cre:seals"]'); await p.waitForSelector('.sl-grid'); await pause(400); await fits('étagère'); await shot('6-etagere'); check(`${id} étagère : 3 trouvés, 21 inconnus`, await p.locator('button.sl-tile').count() === 3 && /21/.test(await p.innerText('.sl-left')));
    await press('button.sl-tile'); await p.waitForSelector('.sl-sheet'); await pause(300); await fits('fiche du sceau'); await shot('7-sceau'); const before = await p.evaluate(() => GameState.coinsCents);
    await press('[data-k="sell1"]'); await press('.sl-ask [data-k="main"]'); await p.waitForSelector('.fyd-done'); await pause(500); const gain = await p.evaluate(() => GameState.coinsCents) - before;
    check(`${id} revente : 300 pièces, réserve à 0`, gain === 30000 && db.prepare("SELECT qty q FROM seal_stock WHERE user_id = ? AND seal_id = 'frappe_fissurante'").get(uid).q === 0, gain); await shot('8-vendu');
    await p.keyboard.press('Escape'); await pause(300); check(`${id} retour à l'étagère`, await p.locator('.sl-grid').count() === 1);
    // Essai rapide
    const t0 = Date.now(), real = () => JSON.stringify(['seal_ledger', 'seal_ops', 'wild_cave_battles'].map(x => db.prepare(`SELECT COUNT(*) n FROM ${x} WHERE user_id = ?`).get(uid).n)), r0 = real(), M = '#seal-trial-modal';
    await openTrial(p, 'seals_trial'); await p.waitForSelector(`${M} .sl-block`); await pause(300); await fits('essai : mine'); await shot('9-essai-mine'); await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} .is-new`); await fits('essai : sceau'); await shot('10-essai-sceau');
    await press(`${M} [data-k="main"]`); await p.waitForSelector(`${M} [data-k="pick:native"]`); await fits('essai : choix'); await press(`${M} [data-k="pick:native"]`); await pause(400);
    const fight = async (root, name) => { let shots = 0, turns = 0; await p.waitForSelector(`${root} .wc-acts`); await pause(500);
      while (await p.locator(`${root} .wc-acts`).count() && turns < 40) {
        const k = await p.evaluate(q => { const b = document.querySelector(q), s = b.querySelector('[data-k="skill"]'); return !s.disabled ? 'skill' : b.querySelector('.wc-intent.is-smash') ? 'guard' : 'main'; }, root);
        if (k === 'skill' && !shots++) { await fits(`${name} : combat`); await shot(`${name}-combat`); }
        const sig = () => p.evaluate(q => { const b = document.querySelector(q); const a = b && b.querySelector('.wc-turn'); return a && b.querySelector('.wc-act.is-attack') && !b.querySelector('.wc-act.is-attack').disabled ? a.textContent : ''; }, root), was = await sig();
        await press(`${root} .wc-acts [data-k="${k}"]`); if (k === 'skill' && shots === 1) { await pause(420); await shot(`${name}-geste`); }
        for (let i = 0; i < 80; i++) { await pause(80); const s = await sig(); if (s && s !== was || !(await p.locator(`${root} .wc-acts`).count())) break; } turns++;
      } return turns; };
    await press(`${M} [data-k="main"]`); const a = await fight(M, 'natif'); await p.waitForSelector(`${M} [data-k="pick:learned"].is-on`); await press(`${M} [data-k="main"]`); const b = await fight(M, 'appris'); await p.waitForSelector(`${M} [data-k="reset"]`); await fits('essai : comparaison'); await shot('11-essai-fin');
    const secs = Math.round((Date.now() - t0) / 1000); check(`${id} essai : ${a} tours puis ${b}, sous 3 min, rien de réel`, b < a && secs < 180 && real() === r0, `${secs} s`);
    await p.keyboard.press('Escape'); await pause(300); await p.keyboard.press('Escape'); await pause(500);
    // Vrai combat
    await p.evaluate(() => DigWildCave.open()); await p.waitForSelector('.wc-skill'); await pause(500); await p.locator('.wc-skill').scrollIntoViewIfNeeded(); await fits('avant le combat'); await shot('12-avant-combat');
    await press('.wc-go'); const c = await fight('.wc-box', 'reel'); await pause(600); await shot('13-resultat'); check(`${id} vrai combat joué avec la compétence apprise`, /"skillId"|frappe_fissurante/.test(JSON.stringify(db.prepare('SELECT * FROM wild_cave_battles WHERE user_id = ?').all(uid))), `${c} tours`);
    await ctx.close();
  };
  const admin = async (w, h) => {
    const { ctx, p } = await page(w, h, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#creatures/caves`); await p.waitForSelector('#sea-rows tr', { state: 'attached' }); await pause(800); const vis = await p.locator('#sea-card').isVisible();
    check(`admin-${w} carte visible, 24 sceaux`, vis && await p.locator('#sea-rows tr').count() === 24); if (vis) { await p.locator('#sea-card').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/232-admin-${w}.png` });
      await p.fill('#sea-daily', '5'); const saved = () => p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/seals/.test(r.url())).then(() => p.waitForFunction(() => document.getElementById('sea-msg').textContent, null, { timeout: 5000 }));
      await Promise.all([saved(), p.click('#sea-save')]); const m = await p.innerText('#sea-msg'); await p.fill('#sea-daily', '4'); await Promise.all([saved(), p.click('#sea-save')]); check(`admin-${w} enregistrement`, /enregistrés/.test(m), m); }
    await ctx.close();
  };
  // Comptes indépendants : les trois écrans et le panel en même temps
  await Promise.all([...[[320, 640, 'fr'], [390, 844, 'es'], [1280, 800, 'en']].map(a => run(...a).catch(e => check(`${a[0]}-${a[2]} parcours`, false, e.message.split('\n').slice(0, 3).join(' ')))),
    admin(1280, 900).catch(e => check('admin', false, e.message.split('\n')[0]))]);
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); db.close(); console.log(out.join('\n')); console.log(`${out.filter(x => x.startsWith('OK')).length} / ${out.length}`); process.exit(out.some(x => x.startsWith('FAIL')) ? 1 : 0);
})();
