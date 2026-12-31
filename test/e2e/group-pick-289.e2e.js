/**
 * Parcours Chromium réel #289 — sélection groupée des récolteurs : tout sélectionner au-delà de la liste, filtres combinés, choix hors filtre, passage en récolte longue,
 * départ d'un autre appareil, envoi par lots, fermeture sans départ. 320 FR (30) · 320 ES (5) · 390 NL (200) · 430 IT (1) · PC EN (500).
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=<≥ 32 car.> RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 node server/index.js
 *   DIG_E2E_BASE=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/group-pick-289.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [], A = '#adventures-modal', SPECIES = ['mousselin', 'sleeto', 'lithor', 'taupyre', 'opalisse'];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${!ok && x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));
let serial = 200_000 + RUN * 10;

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: EXE });
  const run = async (w, h, lang, count) => {
    const touch = w < 800, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { if (location.protocol === 'about:') return; localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(), id = `${w}-${lang}-${count}`; p.setDefaultTimeout(15_000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    p.on('response', r => { if (r.status() >= 400 && /adventures|creatures/.test(r.url())) errors.push(`${id} ${r.status()} ${r.url()}`); });
    const user = `e289_${lang}${count}_${RUN}`; await p.goto(BASE);
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.text()), user);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, uuids = [];
    const add = db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{}', '{\"active\":[],\"passive\":[]}', ?, 100, 0, ?)");
    db.transaction(() => { for (let i = 0; i < count; i++) { const u = crypto.randomUUID(); uuids.push(u); add.run(u, crypto.randomUUID(), SPECIES[i % 5], ++serial, uid, uid, i % 10 === 9 ? 3 : i % 10 === 7 ? 20 : 100, 1 + i % 5); }   // un sur dix épuisé, un sur dix trop fatigué pour la récolte longue
      for (let i = 0; i < Math.min(3, count); i++) db.prepare("INSERT INTO sawmill_gear (craft_id, user_id, item, creature_uuid) VALUES (?, ?, 'carriole', ?)").run(uid * 10 + i, uid, i === 0 ? uuids[0] : null); })();
    const shot = n => p.screenshot({ path: `${SHOTS}/289-${id}-${n}.png` }), trips = () => db.prepare("SELECT COUNT(*) n FROM creature_explorations WHERE user_id = ? AND status = 'away'").get(uid).n, sel = () => p.evaluate(() => Number((document.querySelector('.dst-count-line span')?.textContent.match(/\d[\d.,  ]*/) || ['0'])[0].replace(/\D/g, '')));
    const fits = async n => { const r = await p.evaluate(b => { const x = document.querySelector(b), seen = [...x.querySelectorAll('button, p, li, small, b, summary')].filter(e => e.offsetHeight), cut = seen.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className || e.tagName);
      const low = seen.filter(e => e.tagName === 'BUTTON' && e.offsetHeight < 44).map(e => `${e.className} ${e.offsetHeight}`), foot = x.querySelector('.dst-foot-bar:not([hidden])'); return document.documentElement.scrollWidth > innerWidth || x.scrollWidth > x.clientWidth + 1 ? 'déborde' : cut.length ? `coupé ${cut}` : low.length ? `petit ${low}` : foot && foot.offsetHeight > innerHeight * 0.55 ? `pied ${foot.offsetHeight}/${innerHeight}` : /undefined|\bNaN\b|\{/.test(x.innerText) ? x.innerText : ''; }, A); check(`${id} ${n} : tient`, !r, r); };
    const spot = async () => { await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && typeof DigAdventures !== 'undefined'); await p.evaluate(() => DigAdventures.open()); await p.locator('.dst-card').first().click(); await p.click('.dst-choose'); await p.waitForSelector('.dst-list > *'); }, k = x => p.locator(`${A} [data-k="${x}"]`);
    const ok = uuids.filter((_, i) => i % 10 !== 9).length;
    await spot(); await pause(300); await fits('choix'); await shot('1-choix');
    if (count === 1) { check(`${id} pas de filtre inutile`, !await k('filters').count()); await k('all').click(); check(`${id} envoi à un`, await k('send').isVisible()); await fits('un seul'); await shot('2-un'); await k('close').click(); check(`${id} fermer n'envoie rien`, trips() === 0); await ctx.close(); return; }
    const t0 = Date.now(); await k('all').click(); await pause(50); console.log(`${id} : tout sélectionner en ${Date.now() - t0} ms`); check(`${id} tous les disponibles, liste affichée ou non`, await sel() === ok, `${await sel()} / ${ok}`); check(`${id} rien n'est parti`, trips() === 0); await fits('tout choisi'); await shot('2-tout');
    await k('all').click(); check(`${id} tout désélectionner`, await sel() === 0 && !await k('send').count());
    // Filtres combinés
    await k('filters').click(); await fits('filtres'); await shot('3-filtres'); const diets = await k('pdiet').locator('option').evaluateAll(o => o.map(x => [x.value, x.textContent])); check(`${id} régimes comptés`, diets.length > 2 && diets.slice(1).every(d => /\(\d+\)$/.test(d[1])), JSON.stringify(diets));
    const want = Number(diets[1][1].match(/\((\d+)\)$/)[1]); await k('pdiet').selectOption(diets[1][0]); await k('all').click(); check(`${id} groupe du régime = nombre annoncé`, await sel() === want, `${await sel()} / ${want}`); await k('filters').click(); await fits('groupe filtré'); await shot('4-groupe');
    await k('filters').click(); await k('pdiet').selectOption(diets[2][0]); check(`${id} choix gardé et dit hors filtre`, await sel() === want && await k('out').count() === 1); await fits('hors filtre'); await k('filters').click(); await shot('5-hors-filtre'); await k('all').click(); const both = await sel(); check(`${id} second groupe ajouté`, both > want, both);
    await k('out').click(); check(`${id} hors filtre retirés`, await sel() === both - want, await sel()); await k('on-diet').click(); check(`${id} filtre retiré d'un tap`, !await p.locator('.dst-on').count()); await k('clear').click(); check(`${id} sélection vide`, await sel() === 0);
    // Récolte longue : carrioles
    await k('all').click(); await k('kind-long').click(); await pause(200); const long = await sel(); check(`${id} récolte longue : trois carrioles, retraits dits`, long === 3 && await p.locator('.dst-state .is-warn').count() === 1, long); await fits('longue'); await shot('6-longue'); await k('kind-normal').click(); check(`${id} retour en normale : rien d'ajouté`, await sel() === 3);
    if (count === 30) { await k('close').click(); await pause(200); check(`${id} fermer n'envoie rien`, trips() === 0); await spot(); check(`${id} réouverture : sélection vide`, await sel() === 0); }
    // Un Digling part d'un autre appareil pendant le choix
    await k('all').click(); const n = await sel(); await p.evaluate(u => fetch('/api/adventures/expedition', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creatureUuid: u, zoneId: 'lisiere', requestId: 'autreappareil289' + Math.random().toString(36).slice(2) }) }).then(r => r.status), uuids[1]);
    if (n > 1) { await k('send').dblclick().catch(() => {}); await p.waitForSelector('.dst-sent', { timeout: 60_000 }); await pause(300); }
    const away = trips(), dup = db.prepare('SELECT COUNT(*) n FROM (SELECT creature_uuid FROM creature_explorations WHERE user_id = ? GROUP BY creature_uuid HAVING COUNT(*) > 1)').get(uid).n; check(`${id} chacun parti une fois, refus dit`, away === n && dup === 0 && await p.locator('.xpl-got .wc-note').count() === 1, `${away} / ${n}, doublons ${dup}`); await fits('compte rendu'); await shot('7-parti');
    await ctx.close();
  };
  const safe = (n, f) => f.catch(e => check(n, false, e.message.split('\n').slice(0, 3).join(' ')));
  await Promise.all([safe('320', run(320, 568, 'fr', 30)), safe('320es', run(320, 640, 'es', 5)), safe('pc', run(1280, 900, 'en', 500))]); await Promise.all([safe('390', run(390, 844, 'nl', 200)), safe('430', run(430, 932, 'it', 1))]);
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS', [...new Set(errors)].join('\n')); const bad = out.filter(x => x.startsWith('FAIL')).length + errors.length; console.log(`${out.length} contrôles, ${bad} échec(s)`); process.exit(bad ? 1 : 0);
})();
