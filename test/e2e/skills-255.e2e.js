/**
 * Parcours Chromium réel #255 — trois emplacements choisis sur un vrai Digling, étagère de 24 sceaux, vrai combat de grotte (attaque et protection spéciales puis
 * gestes normaux), Épreuve, essai des compétences chronométré depuis Paramètres → Bêta, panel. Serveur de TEST seulement. 320 FR · 390 ES · PC EN (clavier).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/skills-255.e2e.js
 */
const { chromium } = require('playwright-core');
const openTrial = require('./_trial-hub');   // #269 : essais dans Paramètres → Bêta
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const { SEALS } = require('../../server/sealData');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();
  const browser = await chromium.launch({ executablePath: EXE });
  const page = async (w, h, lang) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(`${w}-${lang} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /seals|caves|assets|creatures|skills|survival/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    return { ctx, p, touch };
  };
  const run = async (w, h, lang) => {
    const id = `${w}-${lang}`, user = `e255_${lang}${RUN}`, { ctx, p, touch } = await page(w, h, lang), shot = n => p.screenshot({ path: `${SHOTS}/255-${id}-${n}.png` });
    const fits = async (n, box) => { const r = await p.evaluate(b => {
      const x = [...document.querySelectorAll(b)].pop(), seen = [...x.querySelectorAll('button, .sl-txt b, .sl-txt small, .wc-act small, .wc-act b, .sl-trio b')].filter(e => e.offsetHeight), bad = seen.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `${e.className}:${e.textContent.slice(0, 24)}`);
      const low = seen.filter(e => e.tagName === 'BUTTON' && e.offsetHeight < 44).map(e => e.className), img = [...x.querySelectorAll('img')].filter(e => e.complete && !e.naturalWidth).map(e => e.src);
      return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth ? 'déborde' : bad.length ? `coupé ${bad}` : low.length ? `petit ${low}` : img.length ? `image ${img}` : /undefined|\bNaN\b|\{|\bk_|\bf_/.test(x.innerText) ? x.innerText : ''; }, box); check(`${id} ${n} : tient à l'écran`, !r, r); };
    const press = async s => { const l = p.locator(s).first(); await l.waitFor(); if (touch) await l.click(); else { await l.focus(); await p.keyboard.press('Enter'); } };
    await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user).then(r => { if (!db.prepare('SELECT 1 FROM users WHERE username = ?').get(user)) throw new Error(`inscription : ${r}`); });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, uuid = crypto.randomUUID(), egg = crypto.randomUUID(), n = 5000 + db.prepare('SELECT COUNT(*) n FROM creature_eggs').get().n;
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, n, uid, uid, uuid);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0, 5)").run(uuid, egg, n, uid, uid, JSON.stringify({ hp: 90, atk: 12, def: 12, shield: 10, speed: 14 }));
    for (const s of SEALS) { db.prepare('INSERT OR IGNORE INTO seal_discoveries (user_id, seal_id, found_ms, seen_ms) VALUES (?, ?, 1, 1)').run(uid, s.id); db.prepare('INSERT OR REPLACE INTO seal_stock VALUES (?, ?, 1)').run(uid, s.id); }
    for (const s of ['ronce_vive', 'garde_profonde', 'frappe_fissurante', 'manteau_ecorce', 'concentration', 'second_souffle']) db.prepare('INSERT INTO seal_skills VALUES (?, ?, ?, 1)').run(uuid, s, uid);
    db.prepare('INSERT INTO seal_active VALUES (?, ?)').run(uuid, 'frappe_fissurante');
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures); await pause(800);
    // Fiche, emplacements
    await p.evaluate(() => { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.locator('.dgc').first().click(); await p.click('.dgs-tab[data-t="skill"]'); await p.waitForSelector('.sl-line'); await fits('fiche', '.sl-line'); await press('.sl-line button');
    const S = '#seals-modal', now = s => p.waitForFunction(([k, x]) => document.querySelector(`[data-slot="${k}"] .is-on`)?.innerText.includes(x), s), name = x => SEALS.find(s => s.id === x).names[lang];
    await p.waitForSelector(`${S} [data-slot="guard"]`); await pause(400); await now(['talent', name('frappe_fissurante')]); check(`${id} ancien choix conservé en talent`, true); await fits('emplacements', `${S} .fyd-box, ${S} .wc-box`); await shot('1-emplacements');
    const choose = async (slot, x) => { await p.evaluate(k => { const d = document.querySelector(`[data-slot="${k}"] .sl-fold`); d.open = true; }, slot); await press(`${S} [data-k="eq:${slot}:${x}"]`); await now([slot, name(x)]); };
    await p.evaluate(() => document.querySelectorAll('.sl-fold').forEach(d => { d.open = true; })); await pause(300); await fits('volets ouverts', `${S} .fyd-box, ${S} .wc-box`); await p.screenshot({ path: `${SHOTS}/255-${id}-2-volets.png` });
    await choose('attack', 'frappe_fissurante'); await choose('guard', 'garde_profonde'); await choose('talent', 'concentration'); await shot('3-choisis');
    const row = db.prepare('SELECT slot, seal_id s FROM seal_slots WHERE creature_uuid = ? ORDER BY slot').all(uuid); check(`${id} choix côté serveur, sans doublon`, JSON.stringify(row) === '[{"slot":"attack","s":"frappe_fissurante"},{"slot":"guard","s":"garde_profonde"}]' && db.prepare('SELECT seal_id s FROM seal_active WHERE creature_uuid = ?').get(uuid).s === 'concentration', JSON.stringify(row));
    await p.keyboard.press('Escape'); await pause(700); await p.click('.cr-bback'); await press('[data-disc-node="cre:seals"]'); await p.waitForSelector('.sl-grid'); await pause(500); check(`${id} étagère : 24 sceaux en trois familles`, await p.locator('button.sl-tile').count() === 24 && await p.locator('.sl-grid').count() === 3); await fits('étagère', `${S} .fyd-box, ${S} .wc-box`); await shot('4-etagere');
    await press('[data-k="s:arc_profondeurs"]'); await p.waitForSelector('.sl-sheet'); await fits('fiche du sceau', `${S} .fyd-box, ${S} .wc-box`); await shot('5-sceau'); await p.keyboard.press('Escape'); await pause(200); await p.keyboard.press('Escape'); await pause(500);
    // Combat : joue jusqu'à la fin de la scène ; relève les cartes vues
    const fight = async (root, tag, max = 40) => { const seen = new Set(); let t = 0; await p.waitForSelector(`${root} .wc-acts`); await pause(500);
      const sig = () => p.evaluate(q => { const b = document.querySelector(q), a = b && b.querySelector('.wc-turn'), x = b && b.querySelector('.wc-act.is-attack'); return a && x && !x.disabled ? a.textContent : ''; }, root);
      for (; await p.locator(`${root} .wc-acts`).count() && t < max; t++) {
        const s = await p.evaluate(q => { const b = document.querySelector(q), g = k => b.querySelector(`.wc-act.is-${k}`); return { a: g('attack').classList.contains('is-special'), g: g('guard').classList.contains('is-special'), smash: !!b.querySelector('.wc-intent.is-smash'), shell: !!b.querySelector('.wc-intent.is-shell'), sk: !g('skill').disabled }; }, root);
        seen.add(`a${+s.a}`).add(`g${+s.g}`); if (t < 5) { await fits(`${tag} tour ${t + 1}`, root); await shot(`${tag}-t${t + 1}`); }
        const was = await sig(); await press(`${root} .wc-acts [data-k="${s.smash ? 'guard' : s.shell && s.sk ? 'skill' : 'main'}"]`); if (!t) { await pause(420); await shot(`${tag}-geste`); }
        for (let i = 0; i < 90; i++) { await pause(70); const q = await sig(); if ((q && q !== was) || !(await p.locator(`${root} .wc-acts`).count())) break; }
      } return { seen, t }; };
    const t0 = Date.now(), real = () => JSON.stringify(['seal_ledger', 'seal_ops', 'wild_cave_battles', 'survival_runs'].map(x => db.prepare(`SELECT COUNT(*) n FROM ${x} WHERE user_id = ?`).get(uid).n)), r0 = real();
    await p.evaluate(() => { switchView('settings'); }); await openTrial(p, 'skills_trial'); const M = '#skill-trial-modal'; await p.waitForSelector(`${M} .sl-types`); await pause(500); await fits('essai : accueil', `${M} .fyd-box, ${M} .wc-box`); await shot('6-essai');
    await press(`${M} [data-k="type:foudre"]`); await p.waitForSelector(`${M} [data-k="type:foudre"].is-on`); await p.evaluate(() => { document.querySelector('#skill-trial-modal [data-slot="attack"] .sl-fold').open = true; }); await press(`${M} [data-k="eq:attack:arc_profondeurs"]`); await p.waitForFunction(x => document.querySelector('#skill-trial-modal [data-slot="attack"] .is-on').innerText.includes(x), name('arc_profondeurs')); await press(`${M} [data-k="main"]`);
    const e = await fight(M, 'essai'); await p.waitForSelector(`${M} .sl-types`); await pause(300); await shot('7-essai-fin'); const secs = Math.round((Date.now() - t0) / 1000); check(`${id} essai : ${e.t} tours, compétences puis gestes normaux, rien de réel`, ['a1', 'a0', 'g1'].every(x => e.seen.has(x)) && secs < 120 && real() === r0, `${secs} s, ${[...e.seen]}`);
    await p.keyboard.press('Escape'); await pause(400);
    await p.evaluate(() => DigWildCave.open()); await p.waitForSelector('.sl-trio'); await pause(500); await p.locator('.sl-trio').scrollIntoViewIfNeeded(); await fits('avant le combat', '.wc-card'); await shot('8-avant'); await press('.wc-go'); const g = await fight('#wild-cave-modal', 'grotte'); await pause(500); await shot('9-resultat');
    const b = db.prepare('SELECT * FROM wild_cave_battles WHERE user_id = ?').get(uid); check(`${id} vraie grotte : ${g.t} tours, trois choix figés`, ['strike', 'cover', 'ability'].every(k => JSON.parse(b.params).me[k]) && g.seen.has('a1') && g.seen.has('a0') && b.status !== 'active', `${b.status} ${[...g.seen]}`);
    await p.evaluate(() => document.querySelector('#wild-cave-modal .wc-close')?.click()); await pause(300);
    await p.evaluate(() => DigSurvival.open()); await p.waitForSelector('#survival-modal .sl-trio'); await press('#survival-modal .wc-go'); const v = await fight('#survival-modal', 'survie', 5); { const me = JSON.parse(db.prepare('SELECT params FROM survival_runs WHERE user_id = ? ORDER BY rowid DESC').get(uid).params).me; check(`${id} Épreuve : mêmes compétences`, v.seen.has('g1') && !!me.strike && !!me.cover && !!me.ability, [...v.seen].join()); }
    await ctx.close();
  };
  const admin = async () => {
    const { ctx, p } = await page(1280, 900, 'fr'); await p.goto(`${BASE}/admin/`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#admin-app:not(.hidden)'); await pause(500);
    await p.goto(`${BASE}/admin/#creatures/caves`); await p.waitForSelector('#sea-rows tr', { state: 'attached' }); await pause(800); check('admin 24 sceaux', await p.locator('#sea-rows tr').count() === 24);
    const T = '#sea-rows tr[data-seal="voute_glaise"]', txt = () => p.innerText(`${T} [data-preview]`), was = await txt(), put = b => Promise.all([p.waitForResponse(r => r.request().method() === 'PUT' && /admin\/seals/.test(r.url())), p.click(b)]).then(() => pause(300));
    await p.fill(`${T} [data-fx="ward"]`, '0.2'); await put('#sea-preview'); const seen = await txt(), v = () => db.prepare('SELECT version v FROM seal_settings').get()?.v ?? 0, v0 = v(); check('admin aperçu changé, rien d\'enregistré', seen !== was && !v0, seen.replace(/\n/g, ' / '));
    await p.locator(T).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/255-admin.png` }); await p.fill(`${T} [data-fx="ward"]`, '0.65'); await p.fill('#sea-fit', '2'); await put('#sea-save'); await p.fill('#sea-fit', '3'); await put('#sea-save'); check('admin enregistrement versionné', v() === 2 && /enregistrés/.test(await p.innerText('#sea-msg')), v()); await ctx.close();
  };
  await Promise.all([...[[320, 640, 'fr'], [390, 844, 'es'], [1280, 800, 'en']].map(a => run(...a).catch(e => check(`${a[0]}-${a[2]} parcours`, false, e.message.split('\n').slice(0, 3).join(' ')))), admin().catch(e => check('admin', false, e.message.split('\n')[0]))]);
  check('aucune erreur de page', !errors.length, [...new Set(errors)].slice(0, 6).join(' | '));
  await browser.close(); console.log(out.join('\n')); const bad = out.filter(l => l.startsWith('FAIL')).length; console.log(`${out.length - bad}/${out.length}`); process.exit(bad ? 1 : 0);
})();
