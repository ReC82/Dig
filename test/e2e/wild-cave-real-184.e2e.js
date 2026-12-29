/**
 * Parcours Chromium réel #184 — grottes en PROGRESSION RÉELLE (serveur de TEST, base neuve, ouverte par la décision du démarrage) :
 *  rien repris de l'essai, stamina annoncée puis débitée une fois, vraie créature occupée, abandon, XP, œuf réel du niveau 1 et sa fenêtre de découverte,
 *  grotte niveau 2 (carte, arène, boule, victoire, attente de 2 h, nid), niveau 3 « à venir », compte sans Digling, bestiaire, point « nouveau », langues.
 *
 *   DIG_HOLIDAY_GIFT=0 RATE_PROFILE_MAX=600 RATE_CREATURES_MAX=2000 DB_FILE=test-184r.sqlite PORT=3184 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3184 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/wild-cave-real-184.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3184', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', results = [];
const check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ` — ${extra}` : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const { CAVES } = require('../../server/wildCaveData');

(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE }), errors = [];
  const account = async name => {
    const x = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await x.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await x.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
    const p = await x.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(`pageerror ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
    p.on('response', r => { if (r.status() === 404 && /assets|media/.test(r.url())) errors.push(`404 ${r.url()}`); });
    await p.goto(`${BASE}/`);
    const st = await p.evaluate(async n => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: n, email: `${n}@example.invalid`, password: 'secret123' }) })).status, name);
    check(`inscription ${name}`, st === 200, String(st));
    return { p, uid: db.prepare('SELECT id FROM users WHERE username = ?').get(name).id };
  };
  const flags = () => { for (const k of ['inventory', 'village', 'creatures', 'training']) db.prepare("INSERT INTO preview_features (feature_key, mode) VALUES (?, 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'").run(k); };
  check('décision du démarrage : grottes ouvertes à tous', db.prepare("SELECT mode FROM preview_features WHERE feature_key = 'wild_caves'").get()?.mode === 'public');
  flags();
  const { p: page, uid } = await account(`g184r${Date.now().toString(36)}`), uuid = crypto.randomUUID(), egg = crypto.randomUUID();
  db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test, seen_at) VALUES (?, 'real', 0, 'palier_50', 'pebbo', 900, 'admin', ?, ?, 'hatched', ?, 0, datetime('now'))").run(egg, uid, uid, uuid);
  db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 0, ?, 'palier_50', 'pebbo', 900, ?, ?, 'f', 'commun', 'normal', ?, '{\"active\":[\"jet_galets\"],\"passive\":[]}', 100, 100, 0)").run(uuid, egg, uid, uid, JSON.stringify({ hp: 100, atk: 8, def: 13, shield: 8, speed: 8 }));
  const insert = (scope, cave, stage, at = Date.now()) => db.prepare("INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, status, state, params, stamina_cost, started_ms, ended_ms) VALUES (?, ?, ?, ?, ?, 'x', ?, 'won', '{\"turn\":5}', '{}', 15, ?, ?)").run(crypto.randomUUID(), scope, uid, cave, stage, crypto.randomUUID(), at, at);
  for (const s of CAVES[0].stages) insert('sandbox', 'calcaire', s.id);
  db.prepare("INSERT INTO wild_cave_progress (scope, user_id, cave_id, claimed_ms, egg_uuid, hatched_ms) VALUES ('sandbox', ?, 'calcaire', 1, 'essai:x', 1)").run(uid);
  const stamina = v => (v == null ? db.prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(uuid).stamina : db.prepare('UPDATE creatures SET stamina = ?, stamina_ms = ? WHERE uuid = ?').run(v, Date.now(), uuid));
  const text = (p = page) => p.evaluate(() => document.querySelector('#wild-cave-modal').innerText);
  const shots = async (name, inView, p = page) => {
    for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
      await p.setViewportSize({ width: w, height: h }); await pause(250);
      check(`${name} ${tag} : aucun débordement`, await p.evaluate(() => { const m = document.querySelector('#wild-cave-modal'); return document.documentElement.scrollWidth <= innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1); }));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await p.evaluate(s => { const l = [...document.querySelectorAll(s)]; return l.length && l.every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); }, inView));
      await p.screenshot({ path: `${SHOTS}/reel184-${name}-${tag}.png` });
    }
    await p.setViewportSize({ width: 390, height: 844 }); await pause(120);
  };
  const diglings = async (p = page) => { db.prepare("UPDATE creature_eggs SET seen_at = datetime('now') WHERE edition_id = 'noel_2026' AND seen_at IS NULL").run();   // cadeau du 25 au 31/12 : pas de fenêtre par-dessus la grotte
    await p.goto(`${BASE}/`); await p.waitForSelector('#block-name:not(:empty)'); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && _invAccess.creatures).catch(() => {}); await pause(500); await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); switchView('collection'); _setCollectionTab('creatures', { focus: true }); }); await p.waitForSelector('[data-disc-node="cre:caves"]'); await pause(300); };
  const enter = async (p = page) => { await diglings(p); await p.locator('[data-disc-node="cre:caves"]').dispatchEvent('click'); await p.waitForSelector('#wild-cave-modal .wc-pct, #wild-cave-modal .wc-arena'); await pause(250); };
  async function win() {
    let ball = false;
    for (let i = 0; i < 60; i++) {
      await page.waitForFunction(() => document.querySelector('.wc-result') || document.querySelector('.wc-act.is-attack:not(:disabled)'), null, { timeout: 8000 });
      if (await page.locator('.wc-result').count()) return { won: await page.locator('.wc-result.is-won').count() === 1, ball };
      const is = k => page.locator(`.wc-intent.is-${k}`).count(), smash = await is('smash'), shell = await is('shell');
      await page.locator(smash || shell ? '.wc-act.is-guard' : await page.locator('.wc-act.is-skill:not(:disabled)').count() ? '.wc-act.is-skill' : '.wc-act.is-attack').click();
      if (shell && !ball) { ball = await page.waitForFunction(() => [...document.querySelectorAll('.wc-arena img')].some(x => /-boule/.test(x.src) && x.complete && x.naturalWidth), null, { timeout: 2500 }).then(() => true, () => false); await page.screenshot({ path: `${SHOTS}/reel184-boule-390.png` }); }
    }
    return { won: false, ball };
  }

  // ── Niveau 1 : rien de l'essai, énergie annoncée, une dépense ──
  await diglings(); check('entrée : 0 %, aucun « essai »', /Niveau 1 · 0 %/.test(await page.locator('[data-disc-node="cre:caves"]').getAttribute('aria-label')) && !/essai|TEST|BÊTA/i.test(await page.locator('[data-disc-node="cre:caves"]').getAttribute('aria-label')), await page.locator('[data-disc-node="cre:caves"]').getAttribute('aria-label'));
  await page.locator('[data-disc-node="cre:caves"]').dispatchEvent('click'); await page.waitForSelector('.wc-go');
  check('carte : parcours réel à zéro, énergie avant et après', /Conquête : 0 %[^]*Énergie de Pebbo : 100 → 85/.test(await text()) && !/essai/i.test(await text()), await text()); await shots('carte1', '.wc-go');
  stamina(10); await enter(); check('trop fatigué : bouton fermé, repos annoncé', await page.locator('.wc-go').isDisabled() && /Repos/.test(await text()) && stamina() === 10); stamina(100);
  await enter(); await page.locator('.wc-go').dblclick().catch(() => {}); await page.waitForSelector('.wc-arena'); await pause(250);
  check('double clic : un combat, une dépense', stamina() === 85 && db.prepare("SELECT COUNT(*) n FROM wild_cave_battles WHERE scope = 'real' AND user_id = ?").get(uid).n === 1);
  const dep = await page.evaluate(async u => { const r = await fetch('/api/creatures/explore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creatureUuid: u, zoneId: 'lisiere', requestId: 'e2e184real' }) }); return `${r.status}`; }, uuid);
  check('pendant le combat : pas d\'expédition', /^4/.test(dep) && !db.prepare("SELECT 1 FROM creature_explorations WHERE creature_uuid = ?").get(uuid), dep);
  await page.locator('.wc-quit').click(); check('abandon : énergie non rendue, dit avant', /énergie dépensée n'est pas rendue/.test(await text())); await shots('quitter', '.wc-ask .is-give');
  await page.locator('.wc-ask .is-give').click(); await page.waitForSelector('.wc-go'); check('après abandon : 85 restants', stamina() === 85 && /85 → 70/.test(await text()));
  await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena'); const w1 = await win();
  check('entrée gagnée, XP du Digling affichée', w1.won && /20 %/.test(await text()) && /\+10 XP/.test(await text()) && db.prepare('SELECT xp FROM creatures WHERE uuid = ?').get(uuid).xp === 10, await text()); await shots('victoire', '.wc-result .btn');
  for (const s of CAVES[0].stages.slice(1)) insert('real', 'calcaire', s.id);
  await enter(); check('nid ouvert', /Recueillir/.test(await text())); await page.locator('.wc-nest .wc-go').click(); await page.waitForSelector('#discovery-modal', { state: 'visible' }); await pause(500);
  const eggs = () => db.prepare("SELECT species_id s FROM creature_eggs WHERE owner_id = ? AND channel = 'cave' AND test = 0 AND synthetic = 0").all(uid).map(r => r.s).join();
  check('œuf réel unique, fenêtre de découverte', eggs() === 'karsto' && /La colonie te confie un œuf/.test(await page.locator('#discovery-modal').innerText()), eggs()); await page.screenshot({ path: `${SHOTS}/reel184-oeuf-390.png` });
  const seen = () => db.prepare("UPDATE creature_eggs SET seen_at = datetime('now') WHERE owner_id = ? AND seen_at IS NULL").run(uid); seen();   // fenêtre fermée par le joueur

  // ── Niveau 2 ──
  stamina(100); await enter(); check('niveau 2 ouvert de lui-même', /Grotte des Hexlos[^]*Conquête : 0 %[^]*Grotte niveau 2[^]*Faille tiède/.test(await text()), await text()); await shots('carte2', '.wc-go');
  await page.locator('.wc-level', { hasText: 'Niveau 1' }).click(); check('niveau 1 consultable, retour vers le 2', /Œuf recueilli[^]*Entrer dans la grotte niveau 2/.test(await text())); await shots('nid1'); await page.locator('.wc-go', { hasText: 'niveau 2' }).click();
  await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena'); await pause(400); await shots('combat2', '.wc-act');
  const w2 = await win(); check('première étape du niveau 2 gagnée', w2.won && /20 %/.test(await text())); check('Hexlo se met en boule', w2.ball);
  await page.locator('.wc-result .btn').first().click(); await page.waitForSelector('.wc-wait'); check('attente de 2 h', /^(1:59:\d\d|2:00:00)$/.test(await page.locator('.wc-wait b').innerText()), await page.locator('.wc-wait b').innerText()); await shots('attente2');
  for (const s of CAVES[1].stages.slice(1, 4)) insert('real', 'basalte', s.id, Date.now() - 3 * 3_600_000);
  db.exec('DROP TRIGGER IF EXISTS trg_wild_cave_battles_final'); db.prepare("UPDATE wild_cave_battles SET ended_ms = ended_ms - 7200000 WHERE cave_id = 'basalte'").run(); stamina(100);
  await enter(); await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena'); await pause(400); await shots('doyenne', '.wc-act'); check('doyenne battue avec un Digling commun', (await win()).won);
  await page.locator('.wc-result .btn').first().click(); await page.waitForSelector('.wc-nest'); await shots('nid2', '.wc-nest .wc-go'); await page.locator('.wc-nest .wc-go').dblclick().catch(() => {}); await pause(1200);
  check('second œuf exclusif, un seul', eggs() === 'karsto,hexlo', eggs()); seen(); await enter(); check('niveau 3 à venir, aucun faux combat', /Grotte niveau 3 débloquée[^]*4 h/.test(await text()) && await page.locator('.wc-go').count() === 0); await shots('niveau3');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /Hexlo cave[^]*Conquest: 100%[^]*Egg collected/, nl: /Hexlogrot[^]*Verovering: 100 %[^]*Ei meegenomen/, es: /Cueva de los Hexlos[^]*Conquista: 100 %[^]*Huevo recogido/ })) { await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await enter(); check(`langue ${l}`, re.test(await text()), (await text()).slice(0, 160)); await page.screenshot({ path: `${SHOTS}/reel184-${l}-320.png`, fullPage: true }); }

  // ── Sans Digling ──
  const { p: two } = await account('g184sans'); await enter(two); check('sans Digling : chemin expliqué, aucun combat', /premier œuf[^]*éclore/.test(await text(two)) && await two.locator('.wc-go').count() === 0, await text(two)); await shots('sans', null, two);
  check('aucune erreur JavaScript ni image absente', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(String(e.message).slice(0, 600)); process.exit(1); });
