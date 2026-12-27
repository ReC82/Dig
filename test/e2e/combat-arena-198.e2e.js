/**
 * Parcours Chromium réel #198 (arène de combat) — serveur de TEST seulement (base neuve), ≈ 1 min :
 *  pattes sur la dalle et face à face pour plusieurs espèces (320/390/PC), jauges et bulle jamais recouvertes ; les gestes et la riposte, retour au
 *  point d'ancrage ; chiffres affichés = événements du serveur ; double appui, fermeture et rechargement en plein geste ; mouvement réduit et
 *  réglage « Animer mes Diglings » coupé. DIG_E2E_FILM=1 : enregistre en plus les images de l'aperçu animé.
 *
 *   DIG_HOLIDAY_GIFT=0 RATE_LIMIT=off DB_FILE=test-198.sqlite PORT=3198 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3198 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/combat-arena-198.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3198', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0;
const check = (name, cond, extra = '') => { if (cond) ok++; else { ko++; console.log(`FAIL ${name} — ${extra}`); } };
const SPECIES = { opalisse: '80a45d778758774b', mousselin: '8bdab4a562d29c63', prismalo: '422175f783d4d5fe', taupyre: '26d0fcff0b90c3eb', aerolo: '1d940ef77425a029' };

(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE }), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  // Illustrations de l'atelier absentes d'une base neuve : servies depuis art/creatures, comme en ligne.
  await page.route('**/media/icons/*.webp', r => { const id = path.basename(new URL(r.request().url()).pathname, '.webp'), sp = Object.keys(SPECIES).find(k => SPECIES[k] === id), f = sp && path.join(__dirname, '../../art/creatures', sp, `creature-${id}.webp`); return f ? r.fulfill({ path: f, contentType: 'image/webp' }) : r.continue(); });
  await page.goto(BASE + '/');
  const st = await page.evaluate(async () => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'arene198', email: 'arene198@example.invalid', password: 'secret123' }) })).status);
  check('inscription', st === 200, st);
  const uid = db.prepare("SELECT id FROM users WHERE username = 'arene198'").get().id, uuids = {};
  for (const k of ['inventory', 'village', 'creatures']) db.prepare("INSERT INTO preview_features (feature_key, mode) VALUES (?, 'public') ON CONFLICT(feature_key) DO UPDATE SET mode = 'public'").run(k);
  db.prepare("INSERT INTO preview_features (feature_key, mode, test_open) VALUES ('wild_caves', 'pilot', 1) ON CONFLICT(feature_key) DO UPDATE SET mode = 'pilot', test_open = 1").run();
  Object.entries(SPECIES).forEach(([sp, img], i) => {
    const egg = crypto.randomUUID(), u = uuids[sp] = crypto.randomUUID(); db.prepare('UPDATE creature_species SET image = ? WHERE id = ?').run(`/media/icons/${img}.webp`, sp);
    db.prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test, seen_at) VALUES (?, 'real', 0, 'recette', ?, ?, 'admin', ?, ?, 'hatched', ?, 0, datetime('now'))").run(egg, sp, 900 + i, uid, uid, u);
    db.prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', 0, ?, 'recette', ?, ?, ?, ?, 'f', 'rare', 'normal', ?, ?, 100, 100, 0)")
      .run(u, egg, sp, 900 + i, uid, uid, JSON.stringify({ hp: 98, atk: 9, def: 16, shield: 14, speed: 8 }), JSON.stringify({ active: sp === 'opalisse' ? ['boule_opale'] : sp === 'mousselin' ? ['roulade_mousse'] : [], passive: [] }));
  });
  const post = (k, b) => page.evaluate(async ([k, b]) => { const r = await _apiFetch('POST', `/api/caves/${k}`, b); return r.data; }, [k, b]);
  const row = () => db.prepare('SELECT * FROM wild_cave_battles WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(uid);
  /** Combat neuf ; `state` : état forcé dans cette base de test (tour, PV, recharge). */
  async function battle(sp, stage = 'entree', state = {}) {
    if (row()?.status === 'active') await post('leave', { battleUuid: row().uuid });
    db.prepare('UPDATE wild_cave_trial_fighters SET stamina = 100 WHERE user_id = ?').run(uid);
    const r = await post('start', { caveId: 'calcaire', stageId: stage, creatureUuid: `essai:${uuids[sp]}`, requestId: crypto.randomUUID().replace(/-/g, '') });
    if (!r.caves) throw new Error(`départ refusé : ${JSON.stringify(r)}`);
    for (const [k, v] of Object.entries(state)) db.prepare(`UPDATE wild_cave_battles SET state = json_set(state, '$.${k}', ?) WHERE id = ?`).run(v, row().id);
    await reopen();
  }
  async function reopen() {
    await page.evaluate(() => { DigWildCave.close(); DigWildCave.open(); }); await page.waitForSelector('.ca-scene');
    await page.waitForFunction(() => [...document.querySelectorAll('.ca-turn img')].every(i => i.complete && i.naturalWidth)); await pause(250);
  }
  const act = k => page.locator(`.wc-act.is-${k}`), ready = () => page.waitForSelector('.wc-act.is-attack:not(:disabled), .wc-result');
  /** Bas réel de la silhouette et point de sol, en px de la page. */
  const pose = () => page.evaluate(() => Object.fromEntries(['me', 'foe'].map(k => {
    const a = document.querySelector(`.ca-actor.is-${k}`), b = a.querySelector('.ca-body').getBoundingClientRect(), s = a.querySelector('.ca-shadow').getBoundingClientRect(), img = a.querySelector('.ca-img');
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 128, 128); const d = g.getImageData(0, 0, 128, 128).data;
    let foot = 0, top = 127, l = 127, r = 0; for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) if (d[(y * 128 + x) * 4 + 3] > 90) { foot = Math.max(foot, y + 1); top = Math.min(top, y); l = Math.min(l, x); r = Math.max(r, x + 1); }
    const flip = a.querySelector('.ca-turn').classList.contains('is-flip'), L = flip ? 128 - r : l, R = flip ? 128 - l : r, k2 = b.width / 128;
    return [k, { foot: b.top + foot * k2, top: b.top + top * k2, left: b.left + L * k2, right: b.left + R * k2, sTop: s.top, sBottom: s.bottom, sMid: (s.left + s.right) / 2, flip }];
  })));
  const box = s => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }, s);
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

  // ── Ancrage, orientation, chevauchements ──
  for (const sp of Object.keys(SPECIES)) {
    await battle(sp);
    for (const [w, h, tag] of sp === 'opalisse' || sp === 'mousselin' ? [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']] : [[320, 640, '320']]) {
      await page.setViewportSize({ width: w, height: h }); await pause(200);
      const p = await pose(), arena = await box('.wc-arena'), plates = [await box('.is-foe .wc-hp'), await box('.is-me .wc-hp'), await box('.wc-intent')];
      for (const k of ['me', 'foe']) {
        const q = p[k];
        check(`${sp} ${tag} ${k} : pattes dans l'ombre au sol`, q.foot > q.sTop && q.foot <= q.sBottom + 1, JSON.stringify(q));
        check(`${sp} ${tag} ${k} : entière dans le cadre`, q.left >= arena.left - 1 && q.right <= arena.right + 1, JSON.stringify([q, arena]));
        plates.forEach((b, i) => check(`${sp} ${tag} ${k} : panneau ${i} jamais recouvert`, !hit(q, b), JSON.stringify([q, b])));
      }
      check(`${sp} ${tag} : face à face`, p.me.flip === !['prismalo', 'aerolo'].includes(sp) && !p.foe.flip);
      check(`${sp} ${tag} : boutons visibles sans défiler`, await page.evaluate(() => [...document.querySelectorAll('.wc-act')].every(e => e.getBoundingClientRect().bottom <= innerHeight)));
      await page.screenshot({ path: `${SHOTS}/arene198-${sp}-${tag}.png` });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });

  // ── Interface : quatre langues, aucune coupure, annonces, recharge, sortie unique ──
  const fits = () => page.evaluate(() => [...document.querySelectorAll('.wc-act b, .wc-act small, .wc-hp-top b, .wc-intent, .wc-turn, .wc-quit, .wc-shield > b')].filter(e => e.getClientRects().length).flatMap(e => {
    const bad = e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline', r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), b = (e.closest('.wc-act') || e).getBoundingClientRect();
    const words = [...e.childNodes].filter(n => n.nodeType === 3).flatMap(n => [...n.textContent.matchAll(/[\p{L}\d]+/gu)].filter(m => { const w = document.createRange(); w.setStart(n, m.index); w.setEnd(n, m.index + m[0].length); return new Set([...w.getClientRects()].map(q => Math.round(q.top))).size > 1; }).map(m => m[0]));
    return bad || t.right > b.right + 1 || t.left < b.left - 1 || words.length ? [`${e.className || e.tagName} « ${e.textContent} » ${words}`] : []; }));
  const won = db.prepare("INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, status, state, params, stamina_cost, started_ms, ended_ms) VALUES (?, 'sandbox', ?, 'calcaire', ?, 'x', ?, 'won', '{\"turn\":5}', '{}', 15, ?, ?)");
  const winAll = () => { for (const s of ['entree', 'galerie', 'salle', 'veilleur']) won.run(crypto.randomUUID(), uid, s, crypto.randomUUID(), Date.now() - 9e7, Date.now() - 8e7); };
  await post('leave', { battleUuid: row().uuid }); winAll();
  const SAY = { 1: 'va attaquer', 2: 'prend son élan', 3: 'prépare un coup puissant', 4: 'se met en boule' };
  for (const l of ['fr', 'en', 'nl', 'es']) for (const [t, say] of Object.entries(SAY)) {
    await battle('mousselin', 'gardienne', { turn: +t, cooldown: t % 2 ? 2 : 0 });
    await page.evaluate(l => { I18n.setLanguage ? I18n.setLanguage(l) : I18n.setLang(l); DigWildCave.close(); DigWildCave.open(); }, l); await page.waitForSelector('.ca-scene');
    for (const [w, h] of [[320, 640], [390, 844], [1280, 900]]) {
      await page.setViewportSize({ width: w, height: h }); await pause(120);
      const cut = await fits(); check(`textes ${l} ${w} annonce ${t}`, !cut.length, cut.join(' | '));
      const q = await pose(); for (const k of ['me', 'foe']) for (const p of ['.wc-intent', '.is-foe .wc-hp', '.is-me .wc-hp', '.wc-turn']) check(`${l} ${w} annonce ${t} : ${p} ne couvre pas ${k}`, !hit(q[k], await box(p)), JSON.stringify([q[k], await box(p)]));
      check(`${l} ${w} : cibles tactiles`, await page.evaluate(() => [...document.querySelectorAll('.wc-act, .wc-quit')].every(e => { const r = e.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && r.bottom <= innerHeight && r.right <= innerWidth; })));
      await page.screenshot({ path: `${SHOTS}/hud198-${l}-${w}-${t}.png` });
    }
    if (l === 'fr') check(`annonce ${t} au nom du Karsto`, (await page.locator('.wc-intent').innerText()).includes(`Karsto ${say}`));
  }
  await page.evaluate(() => { I18n.setLanguage ? I18n.setLanguage('fr') : I18n.setLang('fr'); }); await page.setViewportSize({ width: 390, height: 844 });
  await post('leave', { battleUuid: row().uuid }); db.prepare('DELETE FROM wild_cave_battles WHERE user_id = ?').run(uid);
  await battle('opalisse', 'entree'); const card = await page.locator('.wc-act.is-skill').innerText();
  check('recharge en toutes lettres, bouton inactif', /Dans 2 tours/.test(card) && await page.locator('.wc-act.is-skill').isDisabled(), card);
  check('une seule sortie', await page.locator('.wc-close').count() === 0 && await page.locator('.wc-quit').count() === 1);
  await page.locator('.wc-quit').click(); await page.screenshot({ path: `${SHOTS}/hud198-quitter.png` });
  await page.keyboard.press('Escape'); check('Échap ferme le choix, pas le combat', await page.locator('.wc-ask').count() === 0 && await page.locator('.ca-scene').count() === 1);
  await page.locator('.wc-quit').click(); await page.locator('.wc-ask .is-pause').click(); check('pause : combat gardé', row().status === 'active' && await page.locator('#wild-cave-modal').count() === 0);
  await reopen(); await page.locator('.wc-quit').click(); await page.locator('.wc-ask .is-give').click(); await page.waitForSelector('.wc-pct'); check('abandon après confirmation', row().status === 'left' && await page.locator('.wc-close').count() === 1);

  // ── Gestes : chiffres du serveur, retour au point de départ, image de chaque moment ──
  let film = 0;
  const shoot = async (name, ms) => { const t = Date.now(), end = t + ms; let i = 0; while (Date.now() < end) { await page.screenshot({ path: `${SHOTS}/film-${name}-${String(i++).padStart(3, '0')}-${Date.now() - t}.jpg`, type: 'jpeg', quality: 82, clip: await page.evaluate(() => { const r = document.querySelector('.wc-arena').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) }).catch(() => {}); film++; } };
  async function turn(name, k, peek, melee) {
    await page.evaluate(() => { window._scene = document.querySelector('.ca-scene'); });
    const p0 = await pose(), b0 = JSON.parse(row().state);
    await page.evaluate(() => { window._seen = []; window._obs?.disconnect(); window._obs = new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.className && /wc-dmg|wc-abs|ca-orb|ca-spark/.test(n.className)) setTimeout(() => window._seen.push([n.className, n.textContent])); }))); window._obs.observe(document.querySelector('.ca-scene'), { childList: true }); });
    const res = page.waitForResponse(r => /caves\/turn/.test(r.url())), t0 = Date.now();
    await act(k).click(); const { events } = await (await res).json();
    if (process.env.DIG_E2E_FILM) await shoot(name, 1500); else if (peek) for (const [tag, ms] of peek) { await pause(Math.max(0, ms - (Date.now() - t0))); await page.screenshot({ path: `${SHOTS}/arene198-geste-${name}-${tag}.png` }); }
    await ready(); const took = Date.now() - t0, seen = await page.evaluate(() => window._seen);
    const want = events.flatMap(e => [e.damage > 0 ? `−${e.damage}` : null, e.absorbed > 0 ? `−${e.absorbed}` : null]).filter(Boolean);
    check(`${name} : chiffres affichés = tour du serveur`, JSON.stringify(seen.filter(s => /wc-(dmg|abs)/.test(s[0])).map(s => s[1])) === JSON.stringify(want), JSON.stringify([seen, events]));
    check(`${name} : projectile seulement pour la compétence`, seen.some(s => /ca-orb/.test(s[0])) === (k === 'skill' && !melee));
    check(`${name} : séquence courte`, took < 2600, took);
    if (await page.locator('.wc-arena').count()) {
      const p1 = await pose(), s1 = JSON.parse(row().state);
      for (const w of ['me', 'foe']) check(`${name} : ${w} revenu à son point de sol`, Math.abs(p1[w].foot - p0[w].foot) < 1 && Math.abs(p1[w].left - p0[w].left) < 1);
      check(`${name} : même scène d'un tour à l'autre (aucun clignotement)`, await page.evaluate(() => window._scene === document.querySelector('.ca-scene')));
      check(`${name} : jauges = état du serveur`, await page.evaluate(() => [...document.querySelectorAll('.wc-hp-n')].map(e => parseInt(e.textContent, 10)).join()) === `${s1.foeHp},${s1.hp}` && s1.turn === b0.turn + 1);
    }
    return { events, seen };
  }
  db.prepare('DELETE FROM wild_cave_battles WHERE user_id = ?').run(uid);
  await battle('opalisse', 'entree', { cooldown: 0 });
  await turn('attaque', 'attack', [['impact', 330], ['riposte', 960]]);
  await turn('boule', 'skill', [['vol', 420], ['impact', 620]]);
  const g = await turn('protection', 'guard', [['bouclier', 200], ['coup', 720]]);
  check('protection : coup puissant encaissé derrière le bouclier', g.events.some(e => e.act === 'smash') && g.seen.some(s => /is-block/.test(s[0])));
  await post('leave', { battleUuid: row().uuid }); winAll();
  await battle('mousselin', 'gardienne', { turn: 4 });
  for (const [w, h, tag] of [[320, 640, '320'], [1280, 900, 'pc']]) { await page.setViewportSize({ width: w, height: h }); await pause(200); const q = await pose(), a = await box('.wc-arena'); check(`gardienne ${tag} : dans le cadre, sans chevauchement`, q.foe.right <= a.right + 1 && !hit(q.foe, await box('.is-foe .wc-hp')) && !hit(q.foe, await box('.wc-intent')) && !hit(q.foe, q.me), JSON.stringify([q, a])); await page.screenshot({ path: `${SHOTS}/arene198-gardienne-${tag}.png` }); }
  await page.setViewportSize({ width: 390, height: 844 });
  await battle('mousselin', 'gardienne', { cooldown: 0 });
  const roll = await turn('roulade', 'skill', [['elan', 330], ['impact', 520]], true); check('roulade : au contact, sans projectile', roll.events[0].damage + roll.events[0].absorbed > 0);
  await battle('mousselin', 'gardienne', { turn: 4 });
  const c = await turn('carapace', 'attack', [['boule', 180], ['coup', 540]]);
  check('carapace : boule avant le coup, éclat atténué', c.seen.some(s => /is-block/.test(s[0])));

  // ── Double appui, fermeture et rechargement en plein geste ──
  await battle('opalisse', 'gardienne');
  await act('attack').dblclick().catch(() => {}); await ready(); check('double appui : un seul tour', JSON.parse(row().state).turn === 2, row().state);
  await act('attack').click(); await page.waitForFunction(() => document.querySelector('.ca-fx')); await page.locator('.wc-quit').click();
  check('quitter en plein geste : pause possible, abandon en attente de la fin du tour', await page.locator('.wc-ask .is-give').isDisabled() && await page.locator('.ca-scene').count() === 1);
  await page.locator('.wc-ask .is-pause').click(); await pause(100);
  check('fermeture en plein geste', await page.locator('#wild-cave-modal').count() === 0);
  await reopen(); await ready(); const s3 = JSON.parse(row().state);
  check('reprise : tour compté une fois, jauges du serveur', s3.turn === 3 && await page.evaluate(() => [...document.querySelectorAll('.wc-hp-n')].map(e => parseInt(e.textContent, 10)).join()) === `${s3.foeHp},${s3.hp}`, JSON.stringify(s3));
  await act('attack').click(); await page.waitForFunction(() => document.querySelector('.ca-fx'));
  await page.reload(); await page.waitForFunction(() => typeof DigWildCave !== 'undefined' && document.querySelector('#block-name:not(:empty)')); await reopen(); const s4 = JSON.parse(row().state);
  check('rechargement en plein geste : même état', s4.turn === 4 && await page.evaluate(() => parseInt(document.querySelector('.is-foe .wc-hp-n').textContent, 10)) === s4.foeHp);

  // ── Sans mouvement : réglage du joueur, puis préférence du téléphone ──
  for (const mode of ['réglage', 'mouvement réduit']) {
    if (mode === 'réglage') await page.evaluate(() => DiglingAnim.setEnabled(false)); else { await page.evaluate(() => DiglingAnim.setEnabled(true)); await page.emulateMedia({ reducedMotion: 'reduce' }); }
    await battle('opalisse', 'gardienne', { cooldown: 0 });
    await page.evaluate(() => { window._moves = 0; const f = Element.prototype.animate; if (!window._wrapped) { window._wrapped = true; Element.prototype.animate = function (...a) { window._moves++; return f.apply(this, a); }; } });
    for (const k of ['skill', 'guard']) await turn(`${mode} ${k}`, k);
    check(`${mode} : aucun déplacement ni animation`, await page.evaluate(() => window._moves === 0 && [...document.querySelectorAll('#wild-cave-modal *')].every(e => getComputedStyle(e).animationName === 'none')));
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // ── Fin de combat ──
  await battle('opalisse', 'gardienne', { foeHp: 1, foeShield: 0 }); await act('attack').click(); await page.waitForSelector('.ca-actor.is-foe.is-down', { state: 'attached' }); await pause(380); await page.screenshot({ path: `${SHOTS}/arene198-victoire.png` });
  await page.waitForSelector('.wc-result.is-won'); check('victoire : adversaire à terre puis résultat', row().status === 'won');
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close(); console.log(`${ok}/${ok + ko} OK${film ? ` — ${film} images` : ''}`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
