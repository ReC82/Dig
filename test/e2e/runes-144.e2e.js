/**
 * Parcours Chromium réels du ticket #144 — correction du 17/12 (PC 1280×900, smartphone 390×844), serveur de TEST :
 *  A. Barème rééquilibré visible dans la Boutique (courbe réglée par l'admin), achat d'une rune Pierre au nouveau prix.
 *  B. Activation (décision du 17/12 23:38) : le bloc affiché intact devient Pierre lui aussi ; tous les blocs qui
 *     APPARAISSENT ensuite (sauf coffres) sont des blocs Pierre (nom affiché « Pierre », contour), compteur 10 → 0,
 *     un décrément par bloc transformé cassé — à la main ET à la bombe (bombe de roche sur un bloc transformé).
 *  C. F5 au milieu de l'effet : même bloc transformé, même compteur.
 *  D. Serveur : effet terminé, 10 pierres converties (journal kind « rune »), aucune autre conversion.
 *  E. Aucun débordement horizontal, aucune erreur console.
 *
 *   NODE_ENV=test DB_FILE=test-144.sqlite PORT=3101 ADMIN_SECRET=… RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> NODE_PATH=<playwright-core>:<better-sqlite3> node test/e2e/runes-144.e2e.js
 */
const { chromium } = require('playwright-core');
const Database = require('better-sqlite3');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Base de TEST obligatoire.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (m, u, b) => fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: b ? JSON.stringify(b) : undefined });

(async () => {
  for (const k of ['inventory', 'runes', 'bombs']) {
    const r = await admin('PUT', `/api/admin/previews/${k}`, { mode: 'public', go: 'GO', note: 'e2e #144' });
    if (!r.ok) throw new Error(`drapeau ${k} : ${r.status}`);
  }
  const rs = await admin('PUT', '/api/admin/runes', { coef: 4472, exponent: 0.5, rarityMult: { commun: 1, 'peu-commun': 1.5, rare: 3, epique: 4.5, legendaire: 4.5 } });
  const adm = await rs.json();
  check('admin', 'courbe de prix enregistrée', rs.ok && adm.settings.formula === 'curve', JSON.stringify(adm.settings));
  check('admin', 'Pierre 10 000 · Diamant 1 100 000', adm.prices.find(p => p.item === 'pierre').priceCents === 1_000_000 && adm.prices.find(p => p.item === 'diamant').priceCents === 110_000_000);
  const raw = new Database(DBF);
  raw.pragma('busy_timeout = 5000');
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    const user = `rune${tag}${Date.now() % 100000}`;
    const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
    check(tag, 'inscription', reg === 200, String(reg));
    const uid = raw.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    raw.prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:pierre', 1)").run(uid);   // Pierre déjà découverte
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(800);
    await page.evaluate(async () => { GameState.coinsCents = 5_000_000; renderStats(); Save.save(); await _syncToCloud(); });

    // A. Barème dans la Boutique + achat
    const view = await page.evaluate(async () => (await fetch('/api/runes')).json());
    const pierre = view.items.find(i => i.item === 'pierre');
    check(tag, 'Boutique : rune Pierre à 10 000 pièces', pierre && pierre.priceCents === 1_000_000 && pierre.unlocked, JSON.stringify(pierre));
    const buy = await page.evaluate(async () => _buyRune({ item: 'pierre', qty: 1, unitCents: 1_000_000, requestId: 'e2ebuy' + Date.now() }));
    check(tag, 'achat : 10 000 pièces débitées', buy.ok && (await page.evaluate(() => GameState.coinsCents)) === 4_000_000);

    // Bombes de roche (compatibles avec un bloc affiché « Pierre ») pour la voie bombe
    const bombs = await page.evaluate(async () => (await fetch('/api/bombs')).json());
    const roche = (bombs.items || []).find(i => i.item === 'bombe_roche');
    const bb = roche && await page.evaluate(async p => _buyBomb({ item: 'bombe_roche', qty: 2, unitCents: p, requestId: 'e2ebomb' + Date.now() }), roche.priceCents);
    check(tag, 'achat de 2 bombes de roche', !!(bb && bb.ok), JSON.stringify(bb && bb.data));
    await page.evaluate(async () => { GameState.coinsCents = 5_000_000; renderStats(); Save.save(); await _syncToCloud(); });

    // B. Activation : bloc affiché intact transformé lui aussi
    const shown0 = await page.evaluate(() => ({ id: Blocks.idOf(Blocks.current.type), seq: Blocks.current.seq, chest: !!Blocks.current.type.isChest }));
    const act = await page.evaluate(async () => { const r = await _activateRune({ item: 'pierre', requestId: 'e2eact' + Date.now() }); await DigRunes.load(); _renderRuneHud(); return r; });
    check(tag, 'activation', act.ok, JSON.stringify(act.data));
    const after0 = await page.evaluate(() => ({ shown: document.getElementById('block-name').textContent, id: Blocks.idOf(Blocks.current.type), seq: Blocks.current.seq,
      nature: Blocks.idOf(Blocks.natureOf(Blocks.current)), rune: Blocks.current.runeId || null, left: DigRunes.predicted(),
      hud: document.getElementById('rune-hud').textContent, ring: document.getElementById('block').classList.contains('rune-charged') }));
    check(tag, 'bloc affiché intact à l\'activation : Pierre lui aussi (même n°)', after0.seq === shown0.seq
      && (shown0.chest || shown0.id === 'pierre' ? after0.id === shown0.id : (after0.id === 'pierre' && after0.nature === shown0.id && !!after0.rune && after0.ring && /Pierre/.test(after0.shown))),
      `${shown0.id} → ${after0.id}<${after0.nature}>`);
    check(tag, 'compteur 🔮 Pierre · 10', /Pierre · 10/.test(after0.hud), after0.hud);

    // Casser des blocs à la main (clics réels) jusqu'à la fin de l'effet
    const breakOne = async () => {
      const s = await page.evaluate(() => Blocks.current.seq);
      for (let i = 0; i < 80; i++) {
        // Coffre cassé : fenêtre « Récupérer ! » (le coffre n'est jamais remplacé par la rune)
        if (await page.evaluate(() => !document.getElementById('chest-modal').hidden)) { await page.click('#btn-collect-chest'); await pause(300); }
        // Trouvaille (souvenir, collection) : fenêtre « Continuer » (jamais liée à la rune)
        if (await page.evaluate(() => !document.getElementById('discovery-modal').hidden)) { await page.click('#btn-discovery-close', { timeout: 3000 }).catch(() => {}); await pause(300); }
        if (await page.evaluate(q => Blocks.current && Blocks.current.seq > q && !blockAnimating, s)) break;
        if (process.env.DIG_E2E_DEBUG && i % 10 === 9) console.error(tag, 'clic', i, JSON.stringify(await page.evaluate(() => ({ seq: Blocks.current && Blocks.current.seq, hp: Blocks.current && Blocks.current.hp, anim: blockAnimating, dlg: [...document.querySelectorAll('dialog[open], [role=dialog]:not([hidden])')].map(d => d.id) }))));
        // Clics humains : position et rythme variables (le détecteur d'autoclic #91 réagit aux clics au même pixel)
        const pos = { x: 30 + Math.floor(Math.random() * 60), y: 30 + Math.floor(Math.random() * 60) };
        if (mobile) await page.tap('#block', { position: pos, timeout: 1500 }).catch(() => {}); else await page.click('#block', { position: pos, timeout: 1500 }).catch(() => {});   // fenêtre de coffre apparue entre-temps : refermée au tour suivant
        await pause(140 + Math.floor(Math.random() * 160));
        if (await page.evaluate(q => Blocks.current && Blocks.current.seq > q && !blockAnimating, s)) break;
      }
      await pause(250);
    };
    const log = after0.rune ? [after0] : [];
    let reloaded = false, bombed = 0;
    // Voie bombe : bombe de roche sur un bloc transformé (nature d'origine quelconque) → −1, le suivant est encore Pierre
    const bombOne = async () => {
      const r = await page.evaluate(async () => { const c = Blocks.current; return _useBomb({ item: 'bombe_roche', seq: c.seq, depth: c.depth, requestId: 'e2euse' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10) }); });
      for (let i = 0; i < 30 && await page.evaluate(() => blockAnimating); i++) await pause(100);
      await pause(300);
      return r;
    };
    for (let n = 0; n < 30; n++) {
      const cur = log.length ? log[log.length - 1] : null;
      if (cur && cur.rune && cur.nature !== 'pierre' && bombed < 2 && n >= 1) {
        const r = await bombOne();
        check(tag, `bombe ${bombed + 1} sur un bloc transformé (${cur.nature})`, r.ok, JSON.stringify(r.data));
        bombed++;
      } else await breakOne();
      const st = await page.evaluate(() => ({ shown: document.getElementById('block-name').textContent, id: Blocks.idOf(Blocks.current.type),
        nature: Blocks.idOf(Blocks.natureOf(Blocks.current)), rune: Blocks.current.runeId || null, left: DigRunes.predicted(),
        hud: document.getElementById('rune-hud').hidden ? '' : document.getElementById('rune-hud').textContent,
        ring: document.getElementById('block').classList.contains('rune-charged') }));
      log.push(st);
      if (st.rune && !reloaded && st.left <= 6) {
        // C. F5 au milieu de l'effet
        await page.evaluate(async () => { Save.save(); await _syncToCloud(); });
        await page.reload();
        await page.waitForSelector('#block-name:not(:empty)');
        await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
        await pause(1500);
        const st2 = await page.evaluate(() => ({ id: Blocks.idOf(Blocks.current.type), nature: Blocks.idOf(Blocks.natureOf(Blocks.current)), rune: Blocks.current.runeId || null, left: DigRunes.predicted() }));
        check(tag, 'F5 : même bloc transformé et même compteur', st2.id === st.id && st2.nature === st.nature && st2.rune === st.rune && st2.left === st.left, `${JSON.stringify(st)} → ${JSON.stringify(st2)}`);
        await page.screenshot({ path: `${SHOTS}/runes144-${tag}-after-f5.png` });
        reloaded = true;
      }
      if (n === 1) await page.screenshot({ path: `${SHOTS}/runes144-${tag}-transformed.png` });
      if (!st.rune && st.left === 0) break;
    }
    const during = log.filter(s => s.rune);
    check(tag, '10 blocs transformés affichés « Pierre » avec contour', during.length === 10 && during.every(s => s.id === 'pierre' && /Pierre/.test(s.shown) && s.ring),
      during.map(s => `${s.shown}<${s.nature}>`).join(','));
    const lefts = during.map(s => s.left);
    check(tag, 'compteur 10 → 1 un par bloc', JSON.stringify(lefts) === JSON.stringify([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]), JSON.stringify(lefts));
    const between = log.slice(0, log.indexOf(during[during.length - 1]) + 1).filter(s => !s.rune);
    check(tag, 'aucun autre matériau pendant l\'effet (coffres seulement)', between.every(s => ['vieille_caisse', 'coffre_bois', 'coffre_fer', 'pierre'].includes(s.id) || /^festif_/.test(s.id)), between.map(s => s.id).join(','));
    check(tag, 'voie bombe exercée (2 bombes sur des blocs transformés)', bombed === 2, String(bombed));

    // D. Serveur
    await page.evaluate(async () => { Save.save(); await _syncToCloud(); });
    await pause(500);
    await page.evaluate(async () => { Save.save(); await _syncToCloud(); });
    const eff = raw.prepare("SELECT remaining, status, acked FROM rune_effects WHERE scope = 'real' AND user_id = ? ORDER BY id DESC LIMIT 1").get(uid);
    const conv = raw.prepare("SELECT COALESCE(SUM(delta), 0) q FROM inventory_ledger WHERE user_id = ? AND kind = 'rune'").get(uid).q;
    check(tag, 'serveur : effet terminé, 10 pierres converties', eff.status === 'done' && eff.remaining === 0 && conv === 10, `${JSON.stringify(eff)} conv=${conv}`);
    const hudEnd = await page.evaluate(() => document.getElementById('rune-hud').hidden);
    check(tag, 'compteur masqué à la fin', hudEnd === true);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(tag, 'aucun débordement horizontal', ov <= 0, String(ov));
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    results.push(`INFO [${tag}] user=${user} blocs=${log.map(s => s.id + (s.rune ? '*' : '')).join(' ')}`);
    await ctx.close();
  }
  await browser.close();
  raw.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); console.log(results.join('\n')); process.exit(1); });
