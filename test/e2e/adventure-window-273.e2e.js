/**
 * Parcours Chromium réel #273 — « Partir à l'aventure » : la fenêtre est VUE au-dessus du voile et utilisable, avec les filtres d'un bloqueur de publicité.
 * Serveur de TEST seulement, base neuve :
 *
 *   DB_FILE=<base> PORT=3273 RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3273 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/adventure-window-273.e2e.js
 * DIG_E2E_FILTERS=<dossier de listes .txt, ex. EasyList> : toutes leurs règles de masquage génériques ; sinon l'extrait ci-dessous.
 * DIG_E2E_BLOCK=0 : sans bloqueur. DIG_E2E_ONLY=open : seulement la première ouverture (capture « avant »).
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3273', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de TEST.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse().flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const db = new Database(DBF), results = [], pause = ms => new Promise(r => setTimeout(r, ms)), tag = Date.now().toString(36), errors = [];
db.pragma('busy_timeout = 8000');
const check = (name, ok, extra = '') => results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${!ok && extra !== '' ? ` — ${extra}` : ''}`);

/** Règles de masquage génériques (`##sélecteur`), sans syntaxe étendue. */
function rules() {
  if (process.env.DIG_E2E_BLOCK === '0') return '';
  const dir = process.env.DIG_E2E_FILTERS;
  const sel = dir ? fs.readdirSync(dir).filter(f => f.endsWith('.txt')).flatMap(f => fs.readFileSync(path.join(dir, f), 'utf8').split('\n')).filter(l => /^##[^+^]/.test(l) && !/:(has-text|matches|upward|xpath|remove|style|-abp|min-text|others|watch)/.test(l)).map(l => l.slice(2).trim())
    : ['.adv-box', '#adv-box', '#adv-title', '.ad-btn', '.ad-box', '.ad-modal', '.adsbox', '.ad-container', '[id^="ad-wrap-"]'];
  results.push(`     ${sel.length} règles de masquage`);
  return [...new Set(sel)].map(s => `${s} { display: none !important; }`).join('\n');
}

/** Compte neuf : maison au village, `n` Diglings ; le deuxième est déjà en expédition. */
async function account(k, n) {
  const name = `d273${k}${tag}`.slice(0, 20), r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, email: `${name}@example.invalid`, password: 'secret123' }) });
  if (!r.ok) throw new Error(`inscription ${name} : ${r.status}`);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id, now = Date.now(), e = db.prepare("SELECT e.id e, s.id s, s.rarity r FROM creature_editions e JOIN creature_species s ON s.id = e.species_id WHERE s.id = 'mousselin'").get();
  db.transaction(() => {
    db.prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(uid);
    [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => db.prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(uid, x, y, i));
    db.prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, level) VALUES ('real', ?, 'maison', 12, 12, 4, 4, 1)").run(uid);
    for (let i = 0; i < n; i++) {
      const uuid = crypto.randomUUID();
      db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp, public_no, resonance, hatched_at)
        VALUES (?, 'real', 0, ?, ?, ?, ?, ?, ?, 'f', ?, 'normal', '{"hp":100,"atk":8,"def":18,"shield":14,"speed":9}', '{"active":[],"passive":[]}', 100, 100, 0, 2, 20, ?, 'normal', datetime('now', ?))`).run(uuid, crypto.randomUUID(), e.e, e.s, uid * 1000 + i, uid, uid, e.r, uid * 1000 + i, `-${i} minutes`);
      if (i === 1) db.prepare("INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, kind, zone_id, started_ms, ends_ms, stamina_cost, loot, params) VALUES (?, ?, ?, 0, 'expedition', 'lisiere', ?, ?, 10, '{\"bois\":2}', '{\"mode\":\"normal\",\"durationMinutes\":60}')").run(crypto.randomUUID(), uid, uuid, now - 6e5, now + 3e6);
    }
  })();
  return { name, uid };
}
const runs = a => db.prepare("SELECT * FROM creature_explorations WHERE user_id = ? AND kind = 'adventure'").all(a.uid);
const stamina = a => db.prepare('SELECT MIN(stamina) s FROM creatures WHERE owner_id = ?').get(a.uid).s;
const M = '#adventures-modal';

(async () => {
  const css = rules(), browser = await chromium.launch({ executablePath: EXE });
  const device = async (acc, w, h) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    await ctx.request.post(`${BASE}/api/login`, { data: { username: acc.name, password: 'secret123' } });
    const p = await ctx.newPage(); p.setDefaultTimeout(12000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    const ready = async () => { await p.waitForSelector('#block-name:not(:empty)'); await pause(700); await p.addStyleTag({ content: `#pvp-intro, #discovery-modal, #whatsnew-recap { display: none !important; }\n${css}` }); };
    await p.goto(`${BASE}/`); await ready();
    return { ctx, p, ready, shot: n => p.screenshot({ path: `${SHOTS}/273-${n}.png` }) };
  };
  /** Vu par le joueur : boîte et titre affichés, élément visé réellement au premier plan à son centre, rien ne dépasse. */
  const seen = (p, target) => p.evaluate(([m, t]) => {
    const root = document.querySelector(m); if (!root) return 'fenêtre absente';
    const box = root.firstElementChild, r = box.getBoundingClientRect(), h = root.querySelector('h2').getBoundingClientRect(), b = root.querySelector(t);
    if (r.width < 280 || r.height < 300) return `contenu ${Math.round(r.width)}×${Math.round(r.height)}`; if (!h.height) return 'titre masqué'; if (!b) return `${t} absent`;
    const q = b.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (!q.height || !top || !(b === top || b.contains(top))) return `${t} non cliquable`; return root.scrollWidth > root.clientWidth + 1 ? 'débordement horizontal' : 'ok';
  }, [M, target]);
  const see = async (d, what, target) => { const s = await seen(d.p, target); check(`${what} : fenêtre visible et utilisable`, s === 'ok', s); return s === 'ok'; };
  const toList = { collection: async p => { await p.click('.nav-btn[data-view="collection"]'); await p.click('#coll-tab-creatures'); await p.waitForSelector('.dgc:visible'); }, village: async p => { await p.waitForFunction(() => DigVillage.isAllowed()); await p.click('.nav-btn[data-view="village"]'); await p.click('.vil-bub-diglings'); await p.waitForSelector('.dgc:visible'); } };
  const sheet = async (p, n = 0) => { await p.locator('.dgc:visible').nth(n).click(); await p.click('.dgs-tab[data-t="act"]:visible'); await pause(150); };
  const go = p => p.getByRole('button', { name: 'Partir à l\'aventure' }).filter({ visible: true });
  const closed = async (p, what) => { await pause(250); check(`${what} : fermée, page utilisable`, await p.locator(M).count() === 0 && await p.evaluate(() => { const b = document.querySelector('.nav-btn[data-view="daily"]'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })); };

  // Un parcours par taille d'écran : chacun son compte, ils tournent en parallèle
  const SIZES = [[1366, 768, 'pc1366'], [1024, 768, 'pc1024'], [1920, 1080, 'pc1920'], [820, 1180, 'tablette'], [390, 844, 'm390'], [320, 640, 'm320']];
  const accs = []; for (const s of SIZES) accs.push(await account(s[2], 3));
  const journey = async ([w, h, n], acc) => {
    const d = await device(acc, w, h), { p, shot } = d;
    await toList.collection(p); await sheet(p); await shot(`${n}-fiche`);
    await go(p).click(); await pause(700); await shot(`${n}-ouverte`);
    const ok = await see(d, `${n} fiche (Collection)`, '[data-k="main"]');
    if (process.env.DIG_E2E_ONLY === 'open' || !ok) { await d.ctx.close(); return; }
    const t = await p.innerText(M); check(`${n} : durée, énergie, rien de parti`, /2 h/.test(t) && /⚡\s?40/.test(t) && !runs(acc).length && stamina(acc) === 100);
    await p.keyboard.press('Escape'); await closed(p, `${n} Échap`); check(`${n} : focus rendu au bouton`, await go(p).evaluate(b => b === document.activeElement));
    await go(p).click(); await p.waitForSelector(`${M} [data-k="main"]`); await p.click(`${M} .wc-close`); await closed(p, `${n} croix`);
    // Digling déjà en expédition : pas de départ proposé depuis sa fiche
    await p.goBack(); await p.waitForSelector('.dgc:visible'); await sheet(p, 1); const busy = await go(p).count(); await p.goBack(); await p.waitForSelector('.dgc:visible'); await sheet(p, 0); const free = await go(p).count(); check(`${n} : départ proposé au seul Digling disponible`, busy + free === 1 || (busy === 0 && free === 1), `${busy}/${free}`);
    // Exploration depuis la liste, puis le village
    await p.goBack(); await p.locator('.dgg-to:visible').first().click(); await p.waitForSelector('.dst-card'); await see(d, `${n} Exploration (Collection)`, '.dst-card'); await p.click('[data-k="tab-adv"]'); await see(d, `${n} Exploration → Aventures`, '[data-k="main"]'); await p.click(`${M} .wc-close`); await closed(p, `${n} Exploration`);
    await toList.village(p); await p.locator('.dgg-to:visible').first().click(); await p.waitForSelector('.dst-card'); await see(d, `${n} Exploration (village)`, '.dst-card'); await p.click(`${M} .wc-close`); await pause(200);
    await sheet(p); await go(p).click(); await p.waitForSelector(`${M} [data-k="main"]`); await pause(300); await see(d, `${n} fiche (village)`, '[data-k="main"]'); await shot(`${n}-village`);
    // Choix, annulation, rechargement : toujours rien ; puis double clic sur la confirmation : un seul départ
    await p.click(`${M} [data-k="main"]`); await p.waitForSelector('.dst-dig.is-on'); await see(d, `${n} confirmation`, '[data-k="send"]'); await shot(`${n}-confirmer`); check(`${n} : coût rappelé sur la confirmation`, /Envoyer · 2\sh · ⚡\s?40/.test(await p.innerText('[data-k="send"]')));
    await p.click('[data-k="back"]'); await pause(300); await p.reload(); await d.ready(); check(`${n} : annulation et rechargement sans départ ni dépense`, !runs(acc).length && stamina(acc) === 100);
    await toList.collection(p); await sheet(p); await go(p).click(); await p.click(`${M} [data-k="main"]`); await p.waitForSelector('.dst-dig.is-on'); await p.locator('[data-k="send"]').dblclick().catch(() => {}); await p.waitForSelector('.dst-runs'); await pause(400);
    check(`${n} : double clic, un départ, ⚡40 une fois`, runs(acc).length === 1 && stamina(acc) === 60, `${runs(acc).length} / ${stamina(acc)}`); await shot(`${n}-partie`);
    await p.keyboard.press('Escape'); await closed(p, `${n} après départ`); check(`${n} : l'expédition en cours est intacte`, db.prepare("SELECT COUNT(*) c FROM creature_explorations WHERE user_id = ? AND kind = 'expedition' AND status = 'away'").get(acc.uid).c === 1);
    // Autres fenêtres du jeu avec les mêmes filtres : contenu affiché
    for (const [k, open, id] of [['Amis', 'DigFriends.open({})', '#friends-modal'], ['Essais rapides', 'DigTrialHub.open()', '.wc-modal'], ['Grottes', 'DigWildCave.open()', '#wild-cave-modal']]) {
      const r = await p.evaluate(async ([c, i]) => { try { (0, eval)(c); } catch (e) { return e.message; } await new Promise(z => setTimeout(z, 700)); const b = document.querySelector(i); if (!b) return 'absente'; const q = b.firstElementChild.getBoundingClientRect(); const x = b.querySelector('.wc-close'); if (x) x.click(); return q.height > 200 ? 'ok' : `hauteur ${q.height}`; }, [open, id]); check(`${n} autre fenêtre, ${k}`, r === 'ok', r);
    }
    await d.ctx.close();
  };
  // Deux navigateurs à la fois : machine partagée
  const todo = (process.env.DIG_E2E_ONLY === 'open' ? SIZES.slice(0, 1) : SIZES).map((s, i) => [s, accs[i]]);
  await Promise.all([0, 1].map(async () => { for (let x; (x = todo.shift());) await journey(...x).catch(e => check(`parcours ${x[0][2]}`, false, e.message.split('\n').slice(0, 4).join(' '))); }));
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  await browser.close(); db.close();
  console.log(results.join('\n')); const bad = results.filter(r => r.startsWith('FAIL')).length; console.log(`${results.filter(r => r.startsWith('OK')).length} OK, ${bad} FAIL`); process.exit(bad ? 1 : 0);
})();
