/**
 * Parcours Chromium réel #266 — bascule de saison page ouverte : anciens PV, reset, courbe adoucie, 2 matériaux dès 250 m, rechargement. 320 FR · PC EN.
 * Serveur de TEST seulement : DIG_E2E_BASE, DIG_E2E_DB, DIG_E2E_SHOTS. La saison en cours est reculée d'une semaine, puis le serveur ouvre la vraie suivante.
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const db = new Database(DBF), browser = await chromium.launch({ executablePath: EXE }), players = [];
  const s0 = db.prepare("SELECT * FROM seasons WHERE status = 'active'").get(), monday = s0.start_at.slice(0, 10);
  db.prepare("UPDATE seasons SET start_at = datetime(start_at, '-7 days'), end_at = datetime(end_at, '-7 days') WHERE id = ?").run(s0.id);
  db.prepare("INSERT INTO admin_config (key, value) VALUES ('mining_curve_from', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(monday);
  db.prepare("UPDATE seasons SET end_at = '2099-01-01 00:00:00' WHERE id = ?").run(s0.id);   // encore en cours tant que les pages s'ouvrent
  for (const [w, h, lang] of [[320, 640, 'fr'], [1280, 900, 'en']]) {
    const id = `${w}-${lang}`, user = `c266_${lang}${RUN}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, serviceWorkers: 'block' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap, #discovery-modal { display: none !important; }'; document.head.appendChild(e); }); }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(`${id} ${e.message}`));
    await p.goto(BASE); await p.waitForFunction(() => typeof DigNews !== 'undefined');
    await p.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), user);
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && GameState.seasonStats.seasonId > 0); await pause(400);
    const old = await p.evaluate(() => { GameState.depth = 700; GameState.coins = 50; const b = Blocks.spawn(700); return { curve: GameState.seasonStats.curve, hp: b.maxHp, plain: [100, 700].map(d => Blocks.hpOf(180, d)) }; });
    check(`${id} avant le reset : anciens PV`, old.curve === 0 && old.plain[1] === Math.ceil(180 * (1 + 699 * 0.12)), JSON.stringify(old));
    players.push({ id, p, ctx, uid: db.prepare('SELECT id FROM users WHERE username = ?').get(user).id });
  }
  db.prepare("UPDATE seasons SET end_at = datetime(?, '-1 second') WHERE id = ?").run(`${monday} 00:00:00`, s0.id);
  for (const { id, p, uid } of players) {
    const now = await p.evaluate(async () => { await _pollSeason(); return { id: GameState.seasonStats.seasonId, curve: GameState.seasonStats.curve, depth: GameState.depth, hp: [100, 700].map(d => Blocks.hpOf(180, d)) }; });
    check(`${id} page restée ouverte : nouvelle saison, 1 m, courbe active`, now.id !== s0.id && now.curve === 1 && now.depth === 1 && now.hp[0] === Math.ceil(180 * (1 + 99 * 0.12)) && now.hp[1] < 6000, JSON.stringify(now));
    // Partie préparée à 300 m : profondeur retenue côté serveur, pioche rapide ; les coups suivants sont réels
    await p.evaluate(() => { Save.save(); }); await pause(1500);
    db.prepare(`INSERT INTO player_depth_tracking (user_id, season_id, ref_clicks, ref_auto, accepted_depth, updated_ms) VALUES (?, ?, 0, 0, 300, ?) ON CONFLICT(user_id) DO UPDATE SET season_id = excluded.season_id, accepted_depth = 300, hand_tokens = 40, dmg_depth = 300, dmg_credit = 90000, xhp_state = NULL, updated_ms = excluded.updated_ms`).run(uid, now.id, Date.now());
    db.prepare('UPDATE badge_tracking SET season_id = ?, ref_depth = 300 WHERE user_id = ?').run(now.id, uid);
    await p.evaluate(() => { const s = GameState.seasonStats; GameState.depth = 300; s.maxDepth = 300; GameState.damage = 400; GameState.upgrades.luck = 1; const pierre = Blocks.byId('pierre'); Blocks._pickType = (orig => function (d, m, r) { return m === 1 ? orig.call(this, d, m, r) : pierre; })(Blocks._pickType); Blocks.current = null; spawnBlock(); });
    await pause(900);
    const sheet = await p.evaluate(() => { return HudSheets.blockModel()?.block ?? null; });
    check(`${id} fiche : 2 par bloc`, !!sheet && sheet.base === 2);
    const start = await p.evaluate(() => GameState.stats.minedByType.pierre || 0);
    for (let i = 0; i < 90 && await p.evaluate(s => (GameState.stats.minedByType.pierre || 0) - s < 5, start); i++) { await p.evaluate(() => { GameState.damage = 400; if (discoveryOpen()) document.getElementById('btn-discovery-close').click(); }); await p.locator('#block').click({ position: { x: 30 + (i * 17) % 60, y: 35 + (i * 11) % 50 }, force: true }).catch(() => {}); await pause(130 + (i * 37) % 90); }
    const mined = await p.evaluate(s => (GameState.stats.minedByType.pierre || 0) - s, start); await p.evaluate(() => Save.save()); await pause(2500); await p.evaluate(() => Save.save()); await pause(2500);
    const led = Object.fromEntries(db.prepare("SELECT kind, SUM(delta) q FROM inventory_ledger WHERE user_id = ? AND item = 'pierre' GROUP BY kind").all(uid).map(r => [r.kind, r.q]));
    check(`${id} blocs cassés à la main : 2 pierres chacun`, mined >= 5 && led.mined >= 5 && led.mined === led.mined_deep, `${mined} blocs, ${JSON.stringify(led)}`);
    check(`${id} aucun signal anti-triche`, db.prepare("SELECT COUNT(*) n FROM security_events WHERE user_id = ? AND type IN ('block_hp_mismatch', 'exact_hp_budget', 'damage_budget')").get(uid).n === 0);
    const b0 = await p.evaluate(() => ({ hp: Blocks.current.maxHp, seq: Blocks.current.seq })); await p.screenshot({ path: `${SHOTS}/266-curve-${id}.png` });
    await p.reload(); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady); await pause(500);
    const b1 = await p.evaluate(() => ({ hp: Blocks.current.maxHp, seq: Blocks.current.seq, curve: GameState.seasonStats.curve })); check(`${id} rechargement : même bloc, même courbe`, b1.hp === b0.hp && b1.seq === b0.seq && b1.curve === 1, JSON.stringify([b0, b1]));
  }
  await browser.close(); db.close();
  check('aucune erreur de page', !errors.length, errors.join(' | ')); console.log(out.join('\n')); process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
