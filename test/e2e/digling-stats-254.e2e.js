/**
 * Parcours Chromium réel #254 — fiche d'un Digling (statistiques, gains, vitesse), envoi en expédition, ordre d'un combat de grotte, essai rapide complet, panel.
 * Serveur de TEST seulement, base neuve :
 *   DB_FILE=<base> PORT=3154 RATE_LIMIT=off ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3154 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> DIG_E2E_ADMIN=<secret> NODE_PATH=<playwright-core> node test/e2e/digling-stats-254.e2e.js
 * DIG_E2E_PARTS=a,b… : seulement ces parties (chacune a son compte, elles tournent en parallèle).
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3154', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de TEST.');
const PW = `${process.env.DIG_E2E_PW || `${process.env.HOME}/.cache/ms-playwright`}/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse().flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const db = new Database(DBF), results = [], pause = ms => new Promise(r => setTimeout(r, ms)), tag = Date.now().toString(36);
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${!ok && extra !== '' ? ` — ${String(extra).slice(0, 300)}` : ''}`), note = t => results.push(`     ${t}`);
db.pragma('busy_timeout = 8000'); db.prepare('UPDATE beta_settings SET banner_enabled = 1').run();

let turn = Promise.resolve();
const account = (...a) => (turn = turn.catch(() => {}).then(() => _account(...a)));
async function _account(part, list) {
  const name = `d254${part}${tag}`.slice(0, 20), r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
  if (!r.ok) throw new Error(`inscription ${name} : ${r.status}`);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id, ids = [];
  const pairs = db.prepare("SELECT e.id e, s.id s, s.rarity r FROM creature_editions e JOIN creature_species s ON s.id = e.species_id WHERE e.id != 'recette' ORDER BY e.id").all();
  db.transaction(() => list.forEach(([species, level], i) => {
    const p = pairs.find(x => x.s === species), uuid = crypto.randomUUID(); ids.push(uuid);
    db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp, public_no)
      VALUES (?, 'real', 0, ?, ?, ?, ?, ?, ?, 'f', ?, 'normal', '{"hp":103,"atk":11.4,"def":12.2,"shield":9,"speed":12}', '{"active":[],"passive":[]}', 100, 100, 0, ?, 0, ?)`).run(uuid, crypto.randomUUID(), p.e, p.s, uid * 100 + i, uid, uid, p.r, level, uid * 100 + i);
  }))();
  return { name, uid, ids };
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE }), errors = [];
  const device = async (acc, w, h, lang = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, deviceScaleFactor: w < 800 ? 2 : 1 });
    await ctx.addInitScript(l => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    await ctx.request.post(`${BASE}/api/login`, { data: { username: acc.name, password: 'secret123' } });
    const p = await ctx.newPage(); p.setDefaultTimeout(20000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    p.on('response', r => { if (r.status() >= 400 && /quick-trial|caves|creatures|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await p.goto(`${BASE}/`); await p.waitForSelector('#block-name:not(:empty)'); await pause(900); await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }' });
    const shot = async n => { await p.waitForFunction(() => [...document.images].every(i => i.complete || i.getBoundingClientRect().top > innerHeight), null, { timeout: 4000 }).catch(() => {}); await p.screenshot({ path: `${SHOTS}/254-${n}.png` }); };
    const fits = async (what, sel = 'body') => check(`${what} : rien ne dépasse ni n'est coupé`, await p.evaluate(s => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(`${s}, ${s} .dgs-stats dt, ${s} .dgs-stats dd, ${s} .btn, ${s} .sl-row`)].every(b => b.scrollWidth <= b.clientWidth + 1), sel));
    const clear = async what => { const over = await p.evaluate(() => { const a = document.querySelector('.wc-first').getBoundingClientRect(); return [...document.querySelectorAll('.wc-f, .wc-turn, .wc-intent, .wc-status > *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.className); }); check(`${what} : l'ordre ne couvre rien`, !over.length, over); };
    const sheet = async i => { await p.evaluate(() => { switchView('collection'); }); await p.click('#coll-tab-creatures'); await p.waitForSelector('.dgc'); await p.locator('.dgc').nth(i).click(); await p.waitForSelector('.dgs-stats'); await pause(300); };
    return { ctx, p, shot, fits, sheet, clear };
  };
  const PARTS = {
    // ① Fiche : valeurs, gains, durée exacte, aide ; 320, 390, PC et langues ; départ à la durée annoncée
    async a() {
      const acc = await account('a', [['mousselin', 4]]), d = await device(acc, 390, 844), { p, shot, fits } = d; await d.sheet(0); await shot('fiche-390'); await fits('fiche 390', '.dgs');
      const t = await p.innerText('.dgs'); check('fiche : profil, initiative, gains du niveau 5, durée face à la base', /niveau 5/.test(t) && /Initiative/.test(t) && await p.locator('.dgs-up').count() >= 4 && /\d+ min( \d+ s)? au lieu de 30 min/.test(t.replace(/\u00a0/g, ' ')), t);
      await p.click('.dgs-help summary'); await pause(150); await p.locator('.dgs-help').scrollIntoViewIfNeeded(); await shot('fiche-aide-390');
      for (const [w, h, n] of [[320, 640, '320'], [1280, 900, 'pc']]) { await p.setViewportSize({ width: w, height: h }); await pause(200); await p.locator('.dgs-stats').scrollIntoViewIfNeeded(); await fits(`fiche ${n}`, '.dgs'); await shot(`fiche-${n}`); }
      await p.setViewportSize({ width: 320, height: 640 }); for (const l of ['en', 'nl', 'es', 'it', 'fr']) { await p.evaluate(x => I18n.setLang(x), l); await pause(300); await d.sheet(0).catch(() => {}); await p.locator('.dgs-stats').scrollIntoViewIfNeeded(); await fits(`fiche ${l} 320`, '.dgs'); if (l !== 'fr') await shot(`fiche-${l}-320`); }
      await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => DigAdventures.open()); await p.waitForSelector('.dst-card'); await p.locator('.dst-card').first().click(); await p.click('.dst-choose'); await p.locator('.dst-dig').first().click(); await pause(200); await shot('envoi-390');
      const go = (await p.innerText('.dst-foot-bar')).replace(/\u00a0/g, ' '), m = go.match(/(\d+) min(?: (\d+) s)?/); await p.click('[data-k="send"]'); await pause(900);
      const r = db.prepare('SELECT ends_ms - started_ms d FROM creature_explorations WHERE user_id = ?').get(acc.uid); check('durée annoncée = durée réelle du départ', m && r && r.d === (m[1] * 60 + Number(m[2] || 0)) * 1000 && r.d < 1800000, `${go} / ${r?.d}`); await d.ctx.close();
    },
    // ② Vraie grotte : ordre annoncé, initiatives, tour joué
    async b() {
      const acc = await account('b', [['mousselin', 1]]), d = await device(acc, 390, 844), { p, shot, fits } = d; await p.evaluate(() => switchView('collection')); await p.click('#coll-tab-creatures'); await p.waitForSelector('.dgc');
      await p.locator('[data-disc-node="cre:caves"]').dispatchEvent('click'); await p.waitForSelector('.wc-go'); await p.click('.wc-go'); await pause(800); const again = p.locator('.wc-pick, .wc-go'); if (!await p.locator('.wc-first').count() && await again.count()) { await again.first().click(); }
      await p.waitForSelector('.wc-first'); await pause(500); const t = await p.innerText('.wc-first'); check('grotte : initiatives et premier à agir', /💨 \d+(\.\d)? – \d+/.test(t) && /agit en premier/.test(t), t); await shot('grotte-390'); await fits('grotte 390'); await d.clear('grotte 390');
      await p.setViewportSize({ width: 320, height: 640 }); await pause(300); await shot('grotte-320'); await fits('grotte 320'); await d.clear('grotte 320'); await p.setViewportSize({ width: 1280, height: 900 }); await pause(300); await shot('grotte-pc'); await d.clear('grotte PC');
await d.ctx.close();
    },
    // ③ Essai rapide complet depuis Paramètres → Bêta, compte neuf sans Digling ; rien de réel
    async c() {
      const acc = await account('c', []), d = await device(acc, 390, 844), { p, shot, fits } = d, T = '#stats-trial-modal', k = x => `${T} [data-k="${x}"]`; await p.evaluate(() => switchView('settings')); await p.waitForSelector('#btn-trial-stats'); await p.locator('#btn-trial-stats').scrollIntoViewIfNeeded(); await shot('parametres-390');
      const t0 = Date.now(); await p.click('#btn-trial-stats'); await p.waitForSelector(k('main')); await pause(400); await shot('essai-390'); await fits('essai 390', T); await p.click(k('lvl-10')); await p.waitForSelector(`${k('lvl-10')}.is-on`); await pause(200); await shot('essai-niv10-390');
      for (const f of ['main', 'fight-fast', 'fight-tie']) {
        await p.click(k(f)); await p.waitForSelector(`${T} .wc-first`); await pause(250); if (f !== 'main') await shot(`essai-${f}-390`); const s = [];
        for (let i = 0; i < 30 && await p.locator(`${T} .wc-first`).count(); i++) { s.push(await p.locator(`${T} .wc-first`).getAttribute('class')); const n = await p.innerText(`${T} .wc-turn`); await p.locator(`${T} .wc-act.is-skill:not(:disabled), ${T} .wc-act.is-attack:not(:disabled)`).last().click(); await p.waitForFunction(([q, x]) => { const e = document.querySelector(`${q} .wc-turn`); return !e || (e.innerText !== x && document.querySelector(`${q} .wc-act:not(:disabled)`)); }, [T, n]); await pause(60); }
        const who = s.map(x => (x.includes('is-me') ? 'm' : 'f')).join(''); check(`essai ${f} : ordre`, f === 'main' ? /^m+$/.test(who) : f === 'fight-fast' ? /^f+$/.test(who) : /^(mf)+m?$/.test(who), who);
      }
      await p.waitForSelector(k('race')); await p.click(k('race')); await pause(1200); await p.locator(`${T} .fyd-busy`).last().scrollIntoViewIfNeeded(); await shot('essai-course-390'); await p.waitForSelector(`${T} .fyd-done`, { timeout: 40000 }); await p.locator(`${T} .fyd-done`).scrollIntoViewIfNeeded(); await shot('essai-fin-390');
      const s = Math.round((Date.now() - t0) / 1000); note(`essai joué en ${s} s`); check('essai : moins de 3 min', s < 180); await p.setViewportSize({ width: 320, height: 640 }); await pause(200); await fits('essai 320', T); await shot('essai-320'); await p.setViewportSize({ width: 1280, height: 900 }); await pause(200); await shot('essai-pc');
      check('essai : rien de réel', ['creatures WHERE owner_id', 'creature_explorations WHERE user_id', 'inventory_stock WHERE user_id'].every(q => db.prepare(`SELECT COUNT(*) n FROM ${q} = ?`).get(acc.uid).n === 0)); await d.ctx.close();
    },
    // ⑤ Épreuve des profondeurs : même scène, même ordre annoncé, PV du niveau
    async e() {
      const acc = await account('e', [['mousselin', 6]]), d = await device(acc, 390, 844), { p, shot, fits } = d; await p.evaluate(() => DigSurvival.open()); await p.waitForSelector('.sv-box [data-k="main"]'); await pause(400); await p.locator('.sv-box .sl-row').first().click().catch(() => {}); await pause(200);
      if (!await p.locator('.sv-box .wc-first').count()) await p.click('.sv-box [data-k="main"]'); await p.waitForSelector('.sv-box .wc-first'); await pause(500); await shot('survie-390'); await fits('survie 390', '.sv-box'); await d.clear('survie 390');
      const me = JSON.parse(db.prepare('SELECT params FROM survival_runs WHERE user_id = ?').get(acc.uid).params), s = await p.evaluate(() => _creatures?.creatures?.[0]?.stats).catch(() => null); check('survie : PV du niveau, une seule progression', me.me.hp === (s ? s.hp : 121), `${me.me.hp} / ${s?.hp}`);
      await p.setViewportSize({ width: 320, height: 640 }); await pause(300); await shot('survie-320'); await fits('survie 320', '.sv-box'); await d.clear('survie 320'); await d.ctx.close();
    },
    // ④ Panel
    async d() {
      if (!process.env.DIG_E2E_ADMIN) { note('panel non joué : DIG_E2E_ADMIN absent'); return; }
      const p = await browser.newPage({ viewport: { width: 1280, height: 900 } }); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push('admin ' + e.message)); p.on('dialog', x => x.accept());
      await p.goto(`${BASE}/admin/#village/levels`); await p.fill('#secret-input', process.env.DIG_E2E_ADMIN); await p.click('#secret-btn'); await p.waitForSelector('#dst-rows tr', { state: 'attached' }); await pause(500);
      await p.locator('#dst-card').waitFor({ state: 'visible' }); await p.evaluate(() => { document.querySelectorAll('#dst-card details').forEach(x => { x.open = true; }); document.getElementById('dst-card').scrollIntoView(); }); await pause(300); await p.locator('#dst-card').screenshot({ path: `${SHOTS}/254-panel.png` });
      const i = p.locator('#dst-fields input').first(); await i.fill('2'); await p.click('#dst-save'); await pause(700); const s = () => JSON.parse(db.prepare('SELECT data FROM digling_stats_settings').get().data).initiative; check('panel : enregistré', s() === 2); check('panel : journal lisible', /initiative : 1 → 2/.test(await p.locator('#dst-recent').textContent()));
      await i.fill('9'); await p.click('#dst-save'); await pause(500); check('panel : borne refusée', s() === 2 && /entre 0 et 5/.test(await p.innerText('#dst-msg'))); await i.fill('1'); await p.click('#dst-save'); await pause(500); check('panel : remis', s() === 1);
    },
  };
  const want = (process.env.DIG_E2E_PARTS || Object.keys(PARTS).join()).split(','), par = want.filter(k => k !== 'd');
  const go = k => PARTS[k]().catch(e => check(`partie ${k}`, false, e.message.split('\n').slice(0, 4).join(' ')));
  await Promise.all(par.map(go)); if (want.includes('d')) await go('d');   // le panel change un réglage commun : après les autres
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close(); db.close();
  console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.filter(r => r.startsWith('OK')).length} OK, ${bad} FAIL`); process.exit(bad ? 1 : 0);
})();
