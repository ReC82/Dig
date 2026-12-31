/**
 * Parcours Chromium réel #290 — brume mobile et bâtiments au travail : lots réels en base, fin à l'échéance sans réseau, prêt / pause sans effet, pan, zoom,
 * rotation, écran d'un bâtiment, placement, mouvement réduit, onglet caché, réglage du panel, 15 et 49 parcelles, fluidité. Serveur de TEST seulement.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-290.sqlite PORT=3190 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3190 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/village-life-290.e2e.js
 *   DIG_E2E_BEFORE=1 : captures seules (ancienne version). DIG_E2E_LOOP=1 : images de la boucle (loop-NN.png). DIG_E2E_PART=etats | perf : moitié du parcours (perf : seule sur la machine).
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3190', DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', RUN = Date.now() % 1e6, BEFORE = process.env.DIG_E2E_BEFORE === '1', PART = process.env.DIG_E2E_PART || '', out = [], errors = [];
const check = (n, ok, x = '') => out.push(`${ok ? 'OK  ' : 'FAIL'} ${n}${x !== '' ? ' — ' + x : ''}`), pause = ms => new Promise(r => setTimeout(r, ms));
const diamond = n => { const l = []; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) l.push([3 + x, 3 + y]); return l.sort((a, b) => Math.max(Math.abs(a[0] - 3), Math.abs(a[1] - 3)) - Math.max(Math.abs(b[0] - 3), Math.abs(b[1] - 3)) || Math.abs(a[0] - 3) + Math.abs(a[1] - 3) - Math.abs(b[0] - 3) - Math.abs(b[1] - 3)).slice(0, n); };
const TOWN = [['maison', 12, 12, 4, 4], ['alchimie', 8, 12, 2, 2], ['puits', 10, 12, 2, 2], ['fonderie', 8, 14, 2, 2], ['artisanat', 10, 14, 2, 2], ['forge', 16, 12, 3, 3], ['mecanique', 16, 15, 2, 1], ['scierie', 18, 15, 2, 1],
  ['atelier_arcanes', 12, 8, 2, 2], ['sanctuaire', 14, 8, 2, 2], ['pharmacie', 12, 10, 2, 2], ['maroquinerie', 14, 10, 2, 2], ['incubateur', 12, 16, 3, 3], ['composteur', 12, 19, 2, 1], ['camp_entrainement', 16, 17, 2, 2]];

(async () => {
  const db = new Database(DBF); db.pragma('busy_timeout = 5000');
  /** Lot réel en base : colonnes obligatoires remplies d'après la table. */
  const lot = (table, uid, ms, v = {}) => {
    const now = Date.now(), all = { user_id: uid, scope: 'real', qty: 1, cost: '{}', version: 1, started_ms: now - 60_000, ready_ms: now + ms, ends_ms: now + ms, end_ms: now + ms, ...v };
    const cols = db.pragma(`table_info(${table})`).filter(c => !c.pk && (c.name in all || (c.notnull && c.dflt_value == null)));
    db.prepare(`INSERT INTO ${table} (${cols.map(c => c.name)}) VALUES (${cols.map(() => '?')})`).run(...cols.map(c => all[c.name] ?? (/INT/.test(c.type) ? 1 : 'x')));
  };
  const prepare = async (tag, parcels, town) => {
    const user = `m290${tag}${RUN}`, r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, email: `${user}@example.invalid`, password: 'secret123' }) });
    if (!r.ok) throw new Error(`inscription ${tag} : ${r.status}`);
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id;
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    parcels.forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    for (const [t, x, y, w, h] of town) db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, ?, ?, ?, ?, ?, ?)").run(uid, t, x, y, w, h, t === 'maison' ? 10 : 1);
    db.prepare("UPDATE village_buildings SET built_at = '2026-12-01 00:00:00' WHERE user_id = ?").run(uid);   // camp : chantier terminé
    return { user, uid, id: t => db.prepare('SELECT id FROM village_buildings WHERE user_id = ? AND type = ?').get(uid, t)?.id };
  };
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (user, w, h, o = {}) => {
    const touch = w < 1000, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, serviceWorkers: 'block', ...(o.ctx || {}) });
    await ctx.addInitScript(() => { if (location.protocol === 'about:') return; localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(`${user} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && /village|assets/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    if (o.edit) await page.route('**/api/village', async r => { const a = await r.fetch(), j = await a.json(); o.edit(j); await r.fulfill({ response: a, json: j }); });
    await page.goto(BASE + '/'); await page.evaluate(u => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: 'secret123' }) }), user);
    const s = { page, ctx,
      village: async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal, #whatsnew-recap { display: none !important; }' });
        await page.waitForFunction(() => DigVillage.isAllowed()); await page.evaluate(() => switchView('village')); await page.waitForSelector('.vil-dock'); await pause(1200); },
      life: () => page.evaluate(() => DigVillage._test.life()), ctl: async i => { await page.click(`.vil-cbtn >> nth=${i}`); await pause(300); },
      shot: (n, clip) => page.screenshot({ path: `${SHOTS}/290-${BEFORE ? 'avant' : 'apres'}-${n}.png`, ...(clip ? { clip } : {}) }),
      // luminance moyenne changée entre deux instants, sur les points opaques d'un calque
      moved: (sel, ms) => page.evaluate(async ([q, wait]) => { const c = document.querySelector(q), px = () => c.getContext('2d').getImageData(0, 0, c.width, c.height).data, a = px(); await new Promise(r => setTimeout(r, wait)); const b = px(); if (a.length !== b.length) return -1;
        let n = 0, d = 0, m = 0, al = 0; for (let i = 0; i < a.length; i += 16) if (a[i + 3] > 20 || b[i + 3] > 20) { n++; const k = Math.abs((a[i] + a[i + 1] + a[i + 2]) - (b[i] + b[i + 1] + b[i + 2])) / 7.65; d += k; m = Math.max(m, k); al = Math.max(al, Math.abs(a[i + 3] - b[i + 3])); } return { avg: +(d / Math.max(1, n)).toFixed(2), max: +m.toFixed(1), alpha: al }; }, [sel, ms]) };
    return s;
  };
  const fill = (u, ms) => {   // un lot réel par atelier
    lot('village_smelts', u.uid, ms, { recipe: 'lingot_fer', output: 'lingot_fer', qty: 3, unit_start_ms: Date.now() - 1000, unit_ms: ms, base_ms: ms });
    lot('mechanics_crafts', u.uid, ms, { item: 'engrenage' }); lot('sawmill_crafts', u.uid, ms, { item: 'planche_bois' }); lot('chest_key_crafts', u.uid, ms, { item: 'cle_coffre_commun' });
    lot('mana_batches', u.uid, ms); lot('compost_batches', u.uid, ms, { recipe: 'surface' }); lot('potion_crafts', u.uid, ms, { item: 'potion_rage_1' }); lot('pharmacy_batches', u.uid, ms, { remedy: 'sirop' }); lot('leather_crafts', u.uid, ms, { item: 'sacoche' });
    lot('village_wells', u.uid, ms, { building_id: u.id('puits') });
  };

  const A = await prepare('a', diamond(15), TOWN); fill(A, 3_600_000);
  if (BEFORE) { await Promise.all([[390, 844], [1280, 900]].map(async ([w, h]) => { const s = await open(A.user, w, h); await s.village(); await s.shot(`${w}`); await s.ctl(3); await s.shot(`${w}-ensemble`); })); await browser.close(); return; }

  if (PART !== 'perf') await Promise.all([
    (async () => {   // téléphone : états réels, gestes, écran, placement, rotation
      const s = await open(A.user, 390, 844), { page } = s; await s.village(); let l = await s.life();
      const v = await page.evaluate(async () => { const x = await (await fetch('/api/village')).json(); return x.buildings.map(b => b.kind); }), busy = v.filter((_, i) => l.modes[i]);
      check('lots réels : ateliers au travail reconnus', ['alchemy', 'well', 'foundry', 'crafting', 'mechanics', 'sawmill', 'pharmacy', 'leather', 'compost'].every(k => busy.includes(k)), busy.join());
      check('sans lot : maison, forge (fonte déménagée), incubateur vide, camp, sanctuaire au repos', !['house', 'forge', 'incubator', 'training', 'sanctuary'].some(k => busy.includes(k)));
      await s.shot('390'); check('horloge en marche', l.on);
      const t1 = (await s.life()).t; await pause(1000); const t2 = (await s.life()).t; check('temps réel de l\'animation', t2 - t1 > 0.8 && t2 - t1 < 1.5, (t2 - t1).toFixed(2));
      const paints = await page.evaluate(async () => { const c = document.querySelector('.vil-canvas').getContext('2d'), f = c.setTransform; let n = 0; c.setTransform = function (...a) { n++; return f.apply(this, a); }; await new Promise(r => setTimeout(r, 1500)); c.setTransform = f; return n; });
      check('la carte n\'est pas redessinée par l\'animation', paints <= 4, paints);
      await s.ctl(3); await s.shot('390-ensemble'); l = await s.life(); check('vue d\'ensemble : brume visible', l.mist);
      const m = await s.moved('.vil-life-mist', 2500); check('brume : mouvement perceptible, limites fixes', m.avg > 0.4 && m.alpha <= 2, JSON.stringify(m));
      for (let i = 0; i < 6; i++) await s.ctl(1); l = await s.life(); check('zoom arrière maximal : effets locaux masqués', l.list.length === 0 || (await page.evaluate(() => DigVillage._test.cam().s)) * 60 > 34, l.list.length);
      await s.ctl(2); const same = await page.evaluate(() => { const [a, b, c] = ['.vil-canvas', '.vil-life-fx', '.vil-life-mist'].map(q => document.querySelector(q).getBoundingClientRect()); return [Math.abs(a.width - b.width), Math.abs(a.height - b.height), document.elementFromPoint(150, 400).className]; });
      check('calques alignés, sans clic', same[0] < 1 && same[1] < 1 && /vil-canvas/.test(same[2]), same.join());
      await page.setViewportSize({ width: 844, height: 390 }); await pause(500); const r = await page.evaluate(() => { const a = document.querySelector('.vil-canvas'), b = document.querySelector('.vil-life-fx'); return [a.width, b.width, a.height, b.height, DigVillage._test.life().on]; }); check('rotation : calques recalés', r[0] === r[1] && r[2] === r[3] && r[4], r.join()); await s.shot('844-paysage'); await page.setViewportSize({ width: 390, height: 844 }); await pause(400);
      await page.evaluate(i => DigVillage._test.openScreen(i), A.id('scierie')); await pause(500); check('écran d\'un bâtiment : animation arrêtée', !(await s.life()).on);
      await page.evaluate(() => DigVillage.goUp()); await pause(500); check('retour à la carte : reprise', (await s.life()).on);
      await page.evaluate(() => DigVillage.goTo('citerne')); await pause(500); check('catalogue : animation arrêtée', !(await s.life()).on); await page.evaluate(() => { for (let i = 0; i < 4 && DigVillage.backDepth() > 0; i++) DigVillage.goUp(); }); await pause(500); check('catalogue fermé : reprise', (await s.life()).on);
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); }); await pause(400); check('onglet caché : arrêt', !(await s.life()).on);
      await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await pause(400); check('onglet revenu : reprise', (await s.life()).on);
      await page.evaluate(() => switchView('dig')); await pause(300); check('village quitté : arrêt', !(await s.life()).on); await s.ctx.close();
    })(),
    (async () => {   // fin à l'échéance, sans réseau, puis réouverture ; lots prêts et en pause
      const B = await prepare('b', diamond(9), TOWN.slice(0, 8)); fill(B, 14_000);
      const s = await open(B.user, 390, 844); await s.village(); const before = await s.life(); await s.ctx.setOffline(true); await pause(14_500); const after = await s.life(); await s.shot('390-prets');
      check('échéance hors ligne : plus aucun effet', before.modes.filter(Boolean).length >= 5 && !after.modes.some(Boolean) && !after.list.length, `${before.modes.filter(Boolean).length} → ${after.modes.filter(Boolean).length}`);
      check('pastilles « prêt » posées à l\'échéance', after.badges > before.badges, `${before.badges} → ${after.badges}`);
      await s.ctx.setOffline(false); await s.village(); const back = await s.life(); check('réouverture : fonte suivante en cours, le reste au repos', back.modes.filter(Boolean).length <= 1, back.modes.join()); await s.ctx.close();
    })(),
  ]);
  if (PART !== 'perf') await Promise.all([
    (async () => {   // états simulés : incubateur, camp, sanctuaire, chantier, pause
      const now = () => Date.now(), sim = d => { const at = k => d.buildings.find(b => b.kind === k), j = { startedAt: now() - 1000, endsAt: now() + 9e6 }; d.lithomancy = { ...(d.lithomancy || { items: [] }), job: { id: 1, ...j } }; d.training = { ...(d.training || { diglings: [], programs: [] }), job: { id: 1, ...j }, site: null }; at('house').work = { target: 2, ...j };
        d.incubations = [{ buildingId: at('incubator').id, ready: false, heatMs: 9e6, careMs: 9e6, speed: 1, progressMs: 1000, durationMs: 9e7 }]; if (d.smelting && d.smelting.job) Object.assign(d.smelting.job, { paused: true, endsAt: null }); d.magic = { ...(d.magic || {}), job: { id: 1, qty: 1, ...j } }; };
      const s = await open(A.user, 320, 640, { edit: sim }); await s.village(); const l = await s.life(), k = await s.page.evaluate(async () => (await (await fetch('/api/village')).json()).buildings.map(b => b.kind)), on = Object.fromEntries(k.map((x, i) => [x, l.modes[i]]));
      check('simulés : incubateur, camp, sanctuaire actifs, maison en chantier, fonte en pause sans effet', on.incubator === 'job' && on.training === 'job' && on.sanctuary === 'job' && on.arcane === 'job' && on.house === 'works' && !on.foundry, JSON.stringify(on)); await s.shot('320'); await s.ctl(0); await s.ctl(0); await s.shot('320-zoom'); await s.ctx.close();
    })(),
    (async () => {   // mouvement réduit
      const s = await open(A.user, 390, 844, { ctx: { reducedMotion: 'reduce' } }); await s.village(); const l = await s.life(), a = await s.moved('.vil-life-fx', 1500), b = l.mist ? await s.moved('.vil-life-mist', 1500) : { avg: 0 };
      check('mouvement réduit : image fixe, activité lisible', l.t === 0 && l.list.length > 0 && a.avg === 0 && b.avg === 0, `${l.list.length} effets, ${a.avg}/${b.avg}`); await s.shot('390-reduit'); await s.ctx.close();
    })(),
  ]);
  if (PART !== 'perf') { // PC, puis réglage du panel
    const s = await open(A.user, 1280, 900); await s.village(); await s.shot('1280'); await s.ctl(0); await s.ctl(0); await s.ctl(0); await s.shot('1280-zoom'); if (process.env.DIG_E2E_LOOP) for (let i = 0; i < 48; i++) await s.page.screenshot({ path: `${SHOTS}/loop-${String(i).padStart(2, '0')}.png`, clip: { x: 250, y: 60, width: 720, height: 560 } });
    const cam = () => s.page.evaluate(() => DigVillage._test.cam()), c0 = await cam(); await s.page.mouse.move(640, 450); await s.page.mouse.down(); await s.page.mouse.move(520, 380, { steps: 6 }); await s.page.mouse.up(); const c1 = await cam(); check('déplacement à la souris intact', c1.x > c0.x && c1.y > c0.y); await s.ctx.close();
    db.prepare("UPDATE admin_config SET value = 'off' WHERE key = 'village_fx'").run();
    const q = await open(A.user, 1280, 900); await q.village(); const l = await q.life(); check('panel « off » : village immobile, sans effet', !l.on || (!l.list.length && l.t === 0), JSON.stringify([l.on, l.t, l.list.length])); await q.shot('1280-off'); await q.ctx.close();
    db.prepare("UPDATE admin_config SET value = 'on' WHERE key = 'village_fx'").run();
  }
  if (PART !== 'etats') { // 49 parcelles, plus de 50 bâtiments : seul en piste, pour une mesure fiable
    const more = []; for (const [px, py] of diamond(49).slice(9)) for (const [dx, dy] of [[0, 0], [2, 2]]) more.push(['fontaine', px * 4 + dx, py * 4 + dy, 2, 2]);
    const D = await prepare('d', diamond(49), [...TOWN, ...more]); fill(D, 3_600_000); const s = await open(D.user, 390, 844); await s.village(); const { page } = s;
    const cdp = await s.ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const perf = async n => { const r = await page.evaluate(async () => { const c = document.querySelector('.vil-canvas'), f = [], fx = []; let last = performance.now(); for (let i = 0; i < 60; i++) { c.dispatchEvent(new KeyboardEvent('keydown', { key: i % 2 ? 'ArrowLeft' : 'ArrowRight', bubbles: true })); await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); f.push(n - last); last = n; fx.push(DigVillage._test.life().ms); } const med = a => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1); return { image: med(f), calque: med(fx), carte: +DigVillage._test.paintMs().toFixed(1) }; }); check(`fluidité ${n} (processeur ÷ 4)`, r.calque < 8, JSON.stringify(r)); };
    const idle = async n => { await cdp.send('Performance.enable'); await page.evaluate(async () => {   // forêt mise en images par la carte (#284) : attendre une seconde sans redessin
      const c = document.querySelector('.vil-canvas').getContext('2d'), f = c.setTransform; let n = 0; c.setTransform = function (...x) { n++; return f.apply(this, x); };
      for (let i = 0, calm = 0; i < 40 && calm < 2; i++) { n = 0; await new Promise(r => setTimeout(r, 500)); calm = n ? 0 : calm + 1; } delete c.setTransform; });
      const g = async () => (await cdp.send('Performance.getMetrics')).metrics.find(x => x.name === 'TaskDuration').value; const a = await g(); await pause(4000); const b = await g(); check(`repos ${n} : processeur occupé (÷ 4)`, (b - a) / 4 < 0.5, `${((b - a) / 4 * 100).toFixed(1)} %`); };
    await perf('49 parcelles, carte de près'); await idle('de près'); await s.ctl(3); await s.shot('390-49'); await perf('49 parcelles, ensemble'); await idle('ensemble'); await s.ctx.close();
  }
  await browser.close(); console.log(out.join('\n')); if (errors.length) console.log('ERREURS\n' + [...new Set(errors)].join('\n'));
  const bad = out.filter(x => x.startsWith('FAIL')).length; console.log(`${out.length - bad}/${out.length}`); process.exit(bad || errors.length ? 1 : 0);
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(1); });
