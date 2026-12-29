/**
 * Parcours Chromium réel #184 (grottes sauvages) — serveur de TEST seulement (base neuve) :
 *  fermé = invisible ; TEST gratuit : carte, combat, double clic, F5 et second appareil en plein combat, défaite, abandon, victoire, compte à rebours
 *  d'une heure et réouverture sans recharger, attente levée par le panel, gardienne, nid, œuf et éclosion d'essai, niveau 2 ouvert (progression réelle : wild-cave-real-184.e2e.js) ; compte sans
 *  Digling (prêté) ; vraie créature et vraies tables intactes ; Retour, mouvement réduit, 4 langues, 320/390/PC.
 *
 *  Trois parties indépendantes, un compte chacune, à lancer ENSEMBLE sur le même serveur (≈ 1 min) : DIG_E2E_PART=combat | nid | novice.
 *
 *   DIG_HOLIDAY_GIFT=0 RATE_PROFILE_MAX=600 RATE_CREATURES_MAX=2000 DB_FILE=test-184.sqlite PORT=3184 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_PART=combat DIG_E2E_BASE=http://127.0.0.1:3184 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/wild-cave-184.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3184';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const PART = process.env.DIG_E2E_PART;
if (!['combat', 'nid', 'novice'].includes(PART)) throw new Error('DIG_E2E_PART : combat, nid ou novice');
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra !== '' ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE }), errors = [];
  const context = async () => {
    const x = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await x.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await x.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
    return x;
  };
  const watch = p => { p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); }); };
  const ctx = await context(), page = await ctx.newPage(); watch(page);
  const text = () => page.evaluate(() => document.querySelector('#wild-cave-modal').innerText);
  const overflow = () => page.evaluate(() => { const m = document.querySelector('#wild-cave-modal'); return document.documentElement.scrollWidth > innerWidth + 1 || (m && m.scrollWidth > m.clientWidth + 1); });
  const shots = async (name, inView) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(300);
      check(`${name} ${tag} : aucun débordement horizontal`, !(await overflow()));
      if (inView) check(`${name} ${tag} : action visible sans défiler`, await page.evaluate(s => [...document.querySelectorAll(s)].every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), inView));
      await page.screenshot({ path: `${SHOTS}/grotte184-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(150);
  };
  const diglings = async (p = page) => {
    await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)'); await pause(900);
    for (let i = 0; i < 3; i++) {   // démarrage lent quand les trois parties tournent ensemble
      await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); _invTabNext = 'cre'; switchView('collection'); _setCollectionTab('inventory', { focus: true }); });
      if (await p.waitForSelector('.cr-pane', { timeout: 5000 }).catch(() => null)) break;
    }
    await p.waitForSelector('.cr-pane'); await pause(400);
  };
  const enter = async (p = page) => { await diglings(p); await p.locator('[data-disc-node="cre:caves"]').click(); await p.waitForSelector('#wild-cave-modal .wc-pct, #wild-cave-modal .wc-arena'); await pause(250); };
  const battle = () => db.prepare('SELECT * FROM wild_cave_battles WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(uid);
  const turns = () => JSON.parse(battle().state).turn - 1;
  const mode = m => db.prepare("INSERT INTO preview_features (feature_key, mode, test_open) VALUES ('wild_caves', ?, ?) ON CONFLICT(feature_key) DO UPDATE SET mode = excluded.mode, test_open = excluded.test_open, note = ?").run(m === 'test' ? 'pilot' : m, m === 'test' ? 1 : 0, m === 'test' ? 'e2e prêt' : null);
  const rest = () => db.prepare('UPDATE wild_cave_trial_fighters SET stamina = 100 WHERE user_id = ?').run(uid);
  const trialStamina = () => db.prepare('SELECT stamina FROM wild_cave_trial_fighters WHERE user_id = ? AND fighter_id = ?').get(uid, `essai:${uuid}`)?.stamina;
  /** Avance le temps de l'attente : la dernière victoire est datée de `ago` ms (déclencheur de base retiré dans cette base de test seulement). */
  const wonAgo = ago => { db.exec('DROP TRIGGER IF EXISTS trg_wild_cave_battles_final'); db.prepare("UPDATE wild_cave_battles SET ended_ms = ? WHERE id = (SELECT MAX(id) FROM wild_cave_battles WHERE status = 'won' AND user_id = ?)").run(Date.now() - ago, uid); };
  const won = stage => db.prepare("INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, status, state, params, stamina_cost, started_ms, ended_ms) VALUES (?, 'sandbox', ?, 'calcaire', ?, 'x', ?, 'won', '{\"turn\":5}', '{}', 15, ?, ?)").run(crypto.randomUUID(), uid, stage, crypto.randomUUID(), Date.now(), Date.now());
  const real = () => JSON.stringify([['creatures', 'owner_id'], ['creature_eggs', 'owner_id'], ['creature_incubations', 'user_id'], ['inventory_stock', 'user_id'], ['season_rankings', 'user_id']].map(([t, k]) => db.prepare(`SELECT * FROM ${t} WHERE ${k} = ?`).all(uid)));
  const act = k => page.locator(`.wc-act.is-${k}`);
  /** Joue en lisant l'annonce : se protéger du coup puissant, compétence dès que possible. */
  async function win(p = page) {
    for (let i = 0; i < 60; i++) {
      await p.waitForFunction(() => document.querySelector('.wc-result') || document.querySelector('.wc-act.is-attack:not(:disabled)'), null, { timeout: 8000 });
      if (await p.locator('.wc-result').count()) return p.locator('.wc-result.is-won').count();
      const smash = await p.locator('.wc-intent.is-smash').count();
      await p.locator(smash ? '.wc-act.is-guard' : await p.locator('.wc-act.is-skill:not(:disabled)').count() && !(await p.locator('.wc-intent.is-shell').count()) ? '.wc-act.is-skill' : '.wc-act.is-attack').click();
    }
    return 0;
  }

  await page.goto(BASE + '/');
  const NAME = `g184${PART}`, st = await page.evaluate(async name => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) })).status, NAME);
  check('inscription', st === 200, String(st));
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(NAME).id;
  if (PART !== 'combat') for (let i = 0; i < 400 && db.prepare("SELECT note FROM preview_features WHERE feature_key = 'wild_caves'").get()?.note !== 'e2e prêt'; i++) await pause(100);   // la partie « combat » ferme puis rouvre les grottes
  for (const k of ['inventory', 'village', 'creatures']) db.prepare("INSERT INTO preview_features (feature_key, mode) VALUES (?, 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'").run(k);
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), serial = 100 + uid;
  if (PART !== 'novice') db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test, seen_at) VALUES (?, 'real', 0, 'recette', 'opalisse', ?, 'admin', ?, ?, 'hatched', ?, 0, datetime('now'))").run(egg, serial, uid, uid, uuid);
  if (PART !== 'novice') db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 0, ?, 'recette', 'opalisse', ?, ?, ?, 'f', 'rare', 'normal', ?, '{\"active\":[\"boule_opale\"],\"passive\":[]}', 100, 100, 0)").run(uuid, egg, serial, uid, uid, JSON.stringify({ hp: 98, atk: 9, def: 16, shield: 14, speed: 8 }));

  const before = real();
  if (PART === 'combat') {
  // ── Fermé puis TEST ──
  mode('off'); await diglings(); check('fermé : aucune entrée', await page.locator('[data-disc-node="cre:caves"]').count() === 0);
  mode('test'); await diglings(); check('TEST : entrée visible, essai annoncé', await page.locator('[data-disc-node="cre:caves"]').count() === 1 && /^(?![^]*TEST)[^]*Essai gratuit, aucun gain réel/.test(await page.locator('[data-disc-node="cre:caves"]').getAttribute('aria-label')));
  await page.evaluate(() => document.querySelector('[data-disc-node="cre:caves"]').scrollIntoView({ block: 'center' })); await shots('entree');
  await page.locator('[data-disc-node="cre:caves"]').click(); await page.waitForSelector('.wc-go');
  check('carte : 0 %, cinq étapes, une ouverte', /Conquête : 0 %/.test(await text()) && await page.locator('.wc-spot:not(.wc-spot-nest)').count() === 5 && await page.locator('.wc-spot.is-open').count() === 1);
  check('dans la grotte : essai gratuit expliqué, étape et niveau distincts', /^(?![^]*TEST)[^]*aucune ressource réelle utilisée, aucun gain réel/.test(await text()) && /Karsto · Étape 1/.test(await text()) && /Grotte niveau 1/.test(await text()) && /Niveau 2 · Verrouillée/.test(await text()));
  await shots('carte', '.wc-go');
  await page.keyboard.press('Escape'); await pause(250); check('Échap ferme la grotte', await page.locator('#wild-cave-modal').count() === 0);
  await page.locator('[data-disc-node="cre:caves"]').click(); await page.waitForSelector('.wc-go'); await pause(400);
  await page.goBack(); await pause(500); check('Retour du téléphone ferme la grotte, pas le jeu', await page.locator('#wild-cave-modal').count() === 0 && await page.locator('[data-disc-node="cre:caves"]').isVisible());

  // ── Combat : double clic, F5, second appareil ──
  await page.locator('[data-disc-node="cre:caves"]').click(); await page.locator('.wc-go').dblclick().catch(() => {}); await page.waitForSelector('.wc-arena'); await pause(300);
  check('double clic : un combat, une dépense', db.prepare('SELECT COUNT(*) n FROM wild_cave_battles WHERE user_id = ?').get(uid).n === 1 && trialStamina() === 85);
  await shots('combat', '.wc-act');
  await act('attack').dblclick().catch(() => {}); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOTS}/grotte184-coup-390.png` });
  await page.waitForSelector('.wc-act.is-attack:not(:disabled)'); check('double clic : un seul tour', turns() === 1, battle().state);
  await enter(); check('F5 en plein combat : repris au même tour', /Tour 2/.test(await text()));
  const ctx2 = await context(); await ctx2.addCookies(await ctx.cookies()); const two = await ctx2.newPage(); watch(two); await enter(two);
  await two.locator('.wc-act.is-guard').click(); await two.waitForFunction(() => /Tour 3/.test(document.querySelector('#wild-cave-modal').innerText));
  await act('attack').evaluate(e => e.click()); /* direct : l'avis « autre appareil » (#150) peut déjà couvrir l'écran */ await page.waitForFunction(() => /Tour 3/.test(document.querySelector('#wild-cave-modal').innerText)); check('second appareil : tour déjà joué, état relu', turns() === 2 && /Tour déjà joué/.test(await text())); await ctx2.close();
  await enter();   // la partie est reprise ici : sinon le battement de session annonce, à raison, l'autre appareil (#150)
  await page.locator('.wc-quit').click(); await shots('quitter', '.wc-ask .is-give'); await page.locator('.wc-ask .is-give').click(); await page.waitForSelector('.wc-go'); check('abandon : étape à refaire', battle().status === 'left' && /0 %/.test(await text()));

  // ── Défaite (se protéger sans fin) puis victoire ──
  await page.emulateMedia({ reducedMotion: 'reduce' }); rest(); await enter(); await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena');
  check('mouvement réduit : aucune animation', await page.evaluate(() => [...document.querySelectorAll('#wild-cave-modal *')].every(e => getComputedStyle(e).animationName === 'none')));
  db.prepare("UPDATE wild_cave_battles SET state = json_set(state, '$.hp', 1, '$.shield', 0) WHERE status = 'active'").run();
  for (let i = 0; i < 4 && !(await page.locator('.wc-result').count()); i++) { await act('guard').click(); await page.waitForSelector('.wc-act.is-guard:not(:disabled), .wc-result'); }   // l'issue reste lisible un instant, même sans mouvement (#198)
  check('défaite : rien de perdu, nouvel essai proposé', await page.locator('.wc-result.is-lost').count() === 1 && /restent acquises/.test(await text()) && /Retenter/.test(await text()), battle().state); await shots('defaite');
  await page.emulateMedia({ reducedMotion: 'no-preference' }); rest(); await page.locator('.wc-result .btn-primary').click(); await page.waitForSelector('.wc-arena');
  check('victoire de l\'entrée', await win() === 1); await shots('victoire', '.wc-result .btn');
  await page.locator('.wc-result .btn').click(); await page.waitForSelector('.wc-pct'); const clockText = () => page.locator('.wc-wait b').innerText();
  check('attente : 20 %, une heure affichée, aucun combat possible', /20 %/.test(await text()) && /^(59:\d\d|1:00:00|60:00)$/.test(await clockText()) && await page.locator('.wc-go').count() === 0, await clockText()); await shots('attente');
  const c0 = await clockText(); await pause(2100); check('compte à rebours vivant', await clockText() !== c0);
  wonAgo(3_600_000 - 6000); await enter(); check('rechargement : attente relue du serveur', /^00:0\d$/.test(await clockText()), await clockText());
  await page.evaluate(() => { Date.now = () => 4e12; }); await page.waitForSelector('.wc-go', { timeout: 9000 }); check('étape rouverte seule, sans recharger ni croire l\'heure du téléphone', /Galerie basse/.test(await text()));
  check('rien de réel : vraie créature et stamina identiques', real() === before);
  }

  if (PART === 'nid') {
  won('entree'); await enter(); check('étape déjà gagnée conservée : 20 %', /20 %/.test(await text()));

  // ── Panel : barème, attentes, attente levée ──
  const adm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); watch(adm);
  await adm.goto(`${BASE}/admin/`); await adm.fill('#secret-input', process.env.DIG_E2E_ADMIN); await adm.click('#secret-btn'); await adm.waitForSelector('#admin-app:not(.hidden)');
  await adm.evaluate(() => { location.hash = '#creatures/caves'; }); await adm.waitForSelector('#wca-rows input');
  check('panel : attentes par niveau', JSON.stringify(await adm.locator('#wca-waits input').evaluateAll(l => l.map(i => i.value))) === '["60","120","240","480"]');
  await adm.fill('#wca-waits input[data-level="4"]', '500'); await adm.click('#wca-save'); await pause(500);   // niveau 4 : sans effet sur les autres parties
  check('panel : barème enregistré', JSON.parse(db.prepare('SELECT data FROM wild_cave_settings').get().data).waitMinutes[4] === 500);
  await adm.locator('#wca-card').scrollIntoViewIfNeeded(); await adm.screenshot({ path: `${SHOTS}/grotte184-panel-pc.png` });
  await adm.evaluate(() => wildCaveAdminLoad()); await pause(400);
  const nextDay = async () => { await adm.evaluate(() => wildCaveAdminLoad()); await pause(400); await adm.locator('#wca-accounts p', { hasText: NAME }).locator('button').click(); await pause(500); };

  // ── Jours suivants, gardienne, nid ──
  for (const n of [40, 60, 80, 100]) {
    await nextDay(); rest(); await enter(); await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena');
    if (n === 100) await shots('gardienne', '.wc-act');
    check(`étape gagnée : ${n} %`, await win() === 1 && (await text()).includes(`${n} %`));
  }
  await page.locator('.wc-result .btn').click(); await page.waitForSelector('.wc-nest'); await shots('nid', '.wc-nest .wc-go');
  await page.locator('.wc-nest .wc-go').dblclick().catch(() => {}); await page.waitForSelector('.wc-nest.is-egg, .wc-nest.is-born'); await pause(300);
  if (await page.locator('.wc-nest.is-egg').count()) { check('œuf d\'essai montré sur place', /Œuf d'essai recueilli/.test(await text())); await shots('oeuf', '.wc-nest .wc-go'); await page.locator('.wc-nest .wc-go').click(); }
  await page.waitForSelector('.wc-nest.is-born'); check('éclosion d\'essai, niveau 2 débloqué et ouvert', /Un Karsto est né/.test(await text()) && /ne rejoint pas ta collection/.test(await text()) && /Niveau 1 · Terminée/.test(await text()) && /Entrer dans la grotte niveau 2/.test(await text())); await shots('eclosion');
  check('rien de réel : créatures, œufs, incubateur, inventaire, classement identiques', real() === before);

  }

  if (PART === 'novice') {
  // ── Compte sans Digling : créature prêtée ──
  await enter(); check('sans Digling : Mousselin prêté, comment avoir le sien, parcours à 0 %', /Conquête : 0 %[^]*Mousselin[^]*Prêté pour l'essai[^]*premier œuf/.test(await text())); await shots('pret', '.wc-go');
  await page.locator('.wc-go').click(); await page.waitForSelector('.wc-arena'); check('sans Digling : première étape gagnée', await win() === 1);
  check('panel : refusé au joueur', await page.evaluate(async () => (await fetch('/api/admin/caves/skip-wait', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"userId":1}' })).status) >= 401);
  check('rien de réel pour ce compte', real() === before);

  // ── Langues à 320 px ──
  for (const x of ['galerie', 'salle', 'veilleur', 'gardienne']) won(x);
  db.prepare("INSERT INTO wild_cave_progress (scope, user_id, cave_id, claimed_ms, egg_uuid, hatched_ms) VALUES ('sandbox', ?, 'calcaire', 1, 'essai:x', 1)").run(uid);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [l, re] of Object.entries({ en: /Conquest: 100%[^]*A Karsto is born/, nl: /Verovering: 100 %[^]*een Karsto geboren/, es: /Conquista: 100 %[^]*Ha nacido un Karsto/ })) {
    await page.evaluate(x => localStorage.setItem('dig_lang', x), l); await enter(); await page.locator('button.wc-level').first().click();   // la grotte suivante s'ouvre d'elle-même
    check(`langue ${l}`, re.test(await text()) && !(await overflow()), (await text()).slice(0, 200)); await page.screenshot({ path: `${SHOTS}/grotte184-${l}-320.png` });
  }
  }
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close();
  console.log(results.filter(x => process.env.DIG_E2E_VERBOSE || x.startsWith('FAIL')).join('\n'));
  const fail = results.filter(x => x.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
