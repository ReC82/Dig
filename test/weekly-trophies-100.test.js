/**
 * #100 — Collection hebdomadaire 7/7 : trophée exclusif, petit boost et fragment attribués UNE seule fois.
 *  - 0/7, 6/7 : rien ; 7/7 : trophée + bonus + 1 fragment ; jamais 8/7, le trophée n'entre pas dans `collection` ;
 *  - 7 copies du même objet ≠ 7/7 ; objet « serveur seul » falsifié ou trouvé pendant une autre saison : non compté ;
 *  - rejeu de sauvegarde, onglets/appareils multiples, saison archivée : aucune seconde attribution ni fragment ;
 *  - fragments versés une fois (deliverInto / route collect), réglage 0–2 journalisé, arrêt d'urgence ;
 *  - bonus permanent ADDITIF sans plafond (2 trophées + 2 mois de souvenirs), compté dans playerTotals ;
 *  - rétroactivité contrôlée (retroAudit) ; secret avant 7/7 (aucune API publique, textes sans montant) ;
 *  - parcours HTTP réel : sauvegarde → trophée → popup vue → collect → rejeu sans effet.
 * Base temporaire hors server/data/, serveur de test sur un port dédié. Lancer : npm test
 */

'use strict';

const test     = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert   = require('node:assert');
const crypto   = require('crypto');
const fs       = require('fs');
const os       = require('os');
const path     = require('path');
const vm       = require('vm');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-trophy-100-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db       = require('../server/db');
const catalog  = require('../server/collectionCatalog');
const pity     = require('../server/collectionPity');
const ev       = require('../server/monthlyEvents');
const drafts   = require('../server/microBonusDrafts');
const se       = require('../server/souvenirEffects');
const wt       = require('../server/weeklyTrophies');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });
let season, userSeq = 0;
const user = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`wt_${++userSeq}`, 'x').lastInsertRowid;
const IDS = Array.from({ length: 7 }, (_, i) => `wk_obj_${i}`);
const LEG = 'wk_obj_6';   // objet à chance croissante (« serveur seul »)

function publishWeek(seriesId, seasonId, ids) {
  catalog.upsertDraftSeries({ id: seriesId, names: tx(`Semaine ${seriesId}`), seasonId, icon: '🎲' });
  ids.forEach((id, i) => catalog.upsertDraftItem({ id, seriesId, names: tx(`Objet ${id}`), stories: tx(`Histoire ${id}`), icon: '🪨',
    rarity: i === 6 ? 'legendaire' : 'commun', drop: i === 6 ? { from: ['gemme'], minDepth: 1, chance: 0.03, pityStep: 0.003 } : { from: ['pierre'], minDepth: 1, chance: 0.04 },
    dropEnabled: true, active: true }));
  catalog.publishDraft({ confirmDrops: true, confirmIncomplete: true });
}
/** Objet serveur réellement tiré (collection_pity.found_at). */
const serverFind = (u, id, sid = season.id) => conn().prepare(`INSERT INTO collection_pity (user_id, item_id, fails, found_at, season_id, depth)
  VALUES (?, ?, 0, datetime('now'), ?, 100)`).run(u, id, sid);
const saveOf = (ids, sid = season.id) => ({ collection: [...ids], collectionMeta: Object.fromEntries(ids.map(id => [id, { at: Date.now(), n: 1, season: sid }])), relicFragments: 4 });

test.before(() => {
  db.initDb();
  require('../server/blockCatalog').init();
  require('../server/badges').init();
  catalog.init(); pity.init(); ev.init(); drafts.init(); se.init(); wt.init();
  try { require('../server/souvenirInventory').init(); } catch (_) { /* inventaire #93 facultatif ici */ }
  season = db.getActiveSeason();
  assert.ok(season);
  publishWeek('semaine_test', season.id, IDS);
});

test.after(() => { conn().close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('0/7 et 6/7 : rien ; 7/7 : un trophée, bonus +1 % pièces, 1 fragment en attente ; jamais dans `collection`', () => {
  const u = user();
  assert.deepStrictEqual(wt.evaluate(u, saveOf([])), []);
  assert.deepStrictEqual(wt.evaluate(u, saveOf(IDS.slice(0, 6))), [], '6/7 sans le légendaire');
  serverFind(u, LEG);   // tiré par le serveur : possédé même si la sauvegarde ne l'a pas encore (mergeInto)
  assert.deepStrictEqual(wt.evaluate(u, saveOf([...IDS.slice(0, 5), LEG])), [], '6/7 avec le légendaire');
  const data = saveOf(IDS);
  const got = wt.evaluate(u, data);
  assert.strictEqual(got.length, 1);
  assert.strictEqual(got[0].seriesId, 'semaine_test');
  assert.strictEqual(got[0].id, 'trophy_semaine_test');
  assert.deepStrictEqual(got[0].effect, MicroBonus.normalize(wt.EFFECT_V1));
  assert.strictEqual(got[0].fragments, 1);
  assert.strictEqual(got[0].fragmentsDelivered, false);
  assert.match(got[0].names.fr, /Semaine semaine_test/);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(got[0].names[l] && got[0].descs[l], l);
  assert.strictEqual(data.collection.length, 7, 'le trophée n\'est jamais un 8e objet');
  assert.ok(!data.collection.includes('trophy_semaine_test'));
  assert.strictEqual(wt.pendingDelivery(u), 1);
});

test('rejeu, F5, onglets et appareils multiples, saison archivée : aucune seconde attribution', () => {
  const u = user();
  serverFind(u, LEG);
  assert.strictEqual(wt.evaluate(u, saveOf(IDS)).length, 1);
  for (let k = 0; k < 5; k++) assert.deepStrictEqual(wt.evaluate(u, saveOf(IDS)), []);
  // Collection devenue « archives » (saison suivante active) : toujours rien de plus
  conn().prepare("UPDATE seasons SET status = 'closed' WHERE id = ?").run(season.id);
  const next = conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Suivante', '2030-01-01 00:00:00', '2030-01-07 23:59:59', 'active')").run().lastInsertRowid;
  try {
    assert.deepStrictEqual(wt.evaluate(u, saveOf(IDS)), []);
    assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM weekly_trophies WHERE user_id = ?').get(u).n, 1);
    assert.strictEqual(wt.pendingDelivery(u), 1);
  } finally {
    conn().prepare('DELETE FROM seasons WHERE id = ?').run(next);
    conn().prepare("UPDATE seasons SET status = 'active' WHERE id = ?").run(season.id);
  }
});

test('7 copies du même objet, objet serveur falsifié, objet trouvé pendant une autre saison : jamais 7/7', () => {
  const u = user();
  serverFind(u, LEG);
  assert.deepStrictEqual(wt.evaluate(u, saveOf(Array(7).fill(IDS[0]))), [], '7 exemplaires ≠ 7 types');
  const v = user();   // légendaire présent dans la sauvegarde mais jamais tiré par le serveur
  assert.deepStrictEqual(wt.evaluate(v, saveOf(IDS)), []);
  const w = user();
  serverFind(w, LEG);
  const data = saveOf(IDS);
  data.collectionMeta[IDS[0]].season = season.id + 999;   // noté trouvé pendant une autre saison
  assert.deepStrictEqual(wt.evaluate(w, data), []);
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM weekly_trophies WHERE user_id IN (?, ?, ?)').get(u, v, w).n, 0);
});

test('fragments : versés une seule fois dans la sauvegarde ; réglage 0–2 journalisé, appliqué aux prochains trophées', () => {
  const u = user();
  serverFind(u, LEG);
  wt.evaluate(u, saveOf(IDS));
  const data = { relicFragments: 4 };
  assert.deepStrictEqual(wt.deliverInto(u, data), { fragments: 1, series: ['semaine_test'] });
  assert.strictEqual(data.relicFragments, 5);
  assert.deepStrictEqual(wt.deliverInto(u, data), { fragments: 0, series: [] });
  assert.strictEqual(data.relicFragments, 5);
  assert.strictEqual(wt.forPlayer(u).trophies.semaine_test.fragmentsDelivered, true);
  assert.throws(() => wt.setFragments(3), /0 à 2/);
  assert.throws(() => wt.setFragments(-1), /0 à 2/);
  assert.strictEqual(wt.setFragments(2, { actor: 'test' }), 2);
  const v = user();
  serverFind(v, LEG);
  assert.strictEqual(wt.evaluate(v, saveOf(IDS))[0].fragments, 2);
  assert.strictEqual(wt.forPlayer(u).trophies.semaine_test.fragments, 1, 'trophée déjà obtenu inchangé');
  wt.setFragments(0);
  const w = user();
  serverFind(w, LEG);
  assert.strictEqual(wt.evaluate(w, saveOf(IDS))[0].fragments, 0);
  assert.strictEqual(wt.pendingDelivery(w), 0);
  wt.setFragments(1);
  assert.ok(conn().prepare("SELECT COUNT(*) AS n FROM weekly_trophy_log WHERE action = 'fragments_setting'").get().n >= 3);
});

test('arrêt d\'urgence : plus d\'attribution ni de bonus appliqué, trophée conservé, reprise au retour sur ON', () => {
  const u = user();
  serverFind(u, LEG);
  wt.evaluate(u, saveOf(IDS));
  wt.setMode('off', { actor: 'test' });
  try {
    const v = user();
    serverFind(v, LEG);
    assert.deepStrictEqual(wt.evaluate(v, saveOf(IDS)), []);
    assert.deepStrictEqual(wt.bonuses(u), []);
    assert.strictEqual(se.forPlayer(u).bonuses.filter(b => b.source?.trophy).length, 0);
    assert.strictEqual(wt.ownedEffects(u).length, 1, 'borne serveur : effet possédé toujours compté');
    assert.strictEqual(wt.forPlayer(u).trophies.semaine_test.id, 'trophy_semaine_test');
  } finally { wt.setMode('on'); }
  assert.strictEqual(wt.bonuses(u).length, 1);
});

test('bonus permanent ADDITIF sans plafond : 2 trophées + 2 mois de souvenirs s\'additionnent (moteur #81)', () => {
  const u = user();
  serverFind(u, LEG);
  wt.evaluate(u, saveOf(IDS));
  // 2e collection hebdomadaire (autre saison, déjà close) complétée pendant SA saison
  const old = conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Ancienne', '2020-01-01 00:00:00', '2020-01-07 23:59:59', 'closed')").run().lastInsertRowid;
  const ids2 = Array.from({ length: 7 }, (_, i) => `wk2_obj_${i}`);
  publishWeek('semaine_deux', old, ids2);
  serverFind(u, ids2[6], old);
  const data = saveOf(IDS);
  for (const id of ids2) { data.collection.push(id); data.collectionMeta[id] = { at: 1, n: 1, season: old }; }
  assert.strictEqual(wt.evaluate(u, data).length, 1);
  assert.strictEqual(wt.bonuses(u).length, 2);
  // 2 mois de souvenirs : +0,5 % et +2 % de pièces
  const mk = (id, value) => {
    conn().prepare(`INSERT INTO monthly_events (id, status, audience, names, taglines, starts_at, ends_at)
      VALUES (?, 'archived', 'public', '{"fr":"x"}', '{}', '2026-11-01T00:00:00Z', '2026-11-30T23:00:00Z')`).run(id);
    conn().prepare(`INSERT INTO monthly_event_items (event_id, id, sort, icon, names, descs, rarity, chance_pct) VALUES (?, 'a', 0, '🪨', '{"fr":"x"}', '{"fr":"x"}', 'rare', 0.1)`).run(id);
    conn().prepare('INSERT INTO souvenir_effects (event_id, item_id, rarity, effect, version) VALUES (?, ?, ?, ?, ?)')
      .run(id, 'a', 'rare', JSON.stringify(MicroBonus.normalize({ kind: 'coins_pct', value, target: { type: 'all' }, schedule: {} })), 'test');
    conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)').run(u, id, 'a', '2026-11-10T10:00:00Z');
  };
  mk('mois_un', 0.5); mk('mois_deux', 2);
  se.setMode('on');
  const totals = se.playerTotals(u);
  assert.strictEqual(totals.coinsPct, 4.5, '1 + 1 + 0,5 + 2');
  const list = se.forPlayer(u).bonuses;
  assert.strictEqual(list.filter(b => b.source?.trophy).length, 2);
  assert.strictEqual(MicroBonus.coinsPct(list, { block: { id: 'pierre', category: 'pierre' }, nowMs: Date.now(), cap: MicroBonus.SAFETY_BOUNDS.coinsPct }), 4.5);
  // Simulation 1/5/20/52 : cumul linéaire, aucun effet sur les blocs détruits à la main
  const sim = wt.simulate();
  assert.deepStrictEqual(sim.map(r => r.coinsPct), [1, 5, 20, 52]);
  assert.deepStrictEqual(sim.map(r => r.fragments), [1, 5, 20, 52]);
  for (const r of sim) for (const p of Object.values(r.profiles)) assert.ok(p.blocksAvg === 0, 'aucun bloc manuel en plus');
});

test('rétroactivité contrôlée : 7/7 déjà en sauvegarde → un trophée « retro » ; 6/7 → rien ; contrôle lecture seule', () => {
  const full = user(), six = user();
  serverFind(full, LEG); serverFind(six, LEG);
  const ins = conn().prepare("INSERT INTO user_saves (user_id, data, version) VALUES (?, ?, 1)");
  ins.run(full, JSON.stringify(saveOf(IDS)));
  ins.run(six, JSON.stringify(saveOf([...IDS.slice(0, 5), LEG])));
  const before = conn().prepare('SELECT data FROM user_saves WHERE user_id = ?').get(full).data;
  const dry = wt.retroAudit({ dryRun: true });
  assert.ok(dry.awarded.some(a => a.userId === full && a.seriesId === 'semaine_test'));
  assert.ok(!dry.awarded.some(a => a.userId === six));
  assert.ok(dry.partial.some(a => a.userId === six && a.owned === 6));
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM weekly_trophies WHERE user_id = ?').get(full).n, 0, 'lecture seule');
  const real = wt.retroAudit();
  assert.ok(real.awarded.some(a => a.userId === full));
  assert.strictEqual(conn().prepare('SELECT source FROM weekly_trophies WHERE user_id = ?').get(full).source, 'retro');
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM weekly_trophies WHERE user_id = ?').get(six).n, 0);
  assert.strictEqual(conn().prepare('SELECT data FROM user_saves WHERE user_id = ?').get(full).data, before, 'sauvegarde jamais réécrite');
  assert.ok(!wt.retroAudit().awarded.some(a => a.userId === full), 'second passage : rien');
});

test('secret avant 7/7 : catalogue public sans trophée, textes de la case sans nature ni montant (5 langues)', () => {
  const pub = JSON.stringify(catalog.publicCatalog());
  assert.doesNotMatch(pub, /trophy|Trophée|coins_pct/);
  const ctx = vm.createContext({ console, Intl, localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] }, location: { search: '' }, document: { documentElement: {}, querySelectorAll: () => [] } });
  ctx.window = ctx;
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/i18n.js') + '\nthis.I18n = I18n;', ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) {
    for (const k of ['reward_title', 'reward_locked', 'reward_story', 'reward_complete', 'reward_complete_story', 'reward_note']) {
      const v = ctx.I18n.get(`collection.${k}`, lang);
      assert.doesNotMatch(v, /fragment|%|pièce|coin|moned|munt|bonus|trophée|trophy|trofe/i, `${lang} ${k}`);
    }
    for (const k of ['trophy_done_title', 'trophy_toast', 'trophy_fragments_label', 'trophy_fragments_pending', 'trophy_fragments_done', 'trophy_rule']) {
      assert.ok(String(ctx.I18n.get(`collection.${k}`, lang)).length > 3, `${lang} ${k}`);
    }
  }
  const main = read('public/js/main.js');
  assert.match(main, /'\/api\/me\/weekly-trophies'/);
  assert.match(main, /_celebrateWeeklyTrophy/);
  assert.match(main, /weekly-trophies\/collect/);
});

// ── Parcours HTTP réel ────────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_TROPHY || '3196';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(16).toString('hex');

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test('HTTP : sauvegarde 7/7 → trophée une fois ; secret pour les autres ; popup vue ; collect une fois ; admin protégé', async () => {
  const hdir = makeTmpDir('dig-trophy-100-http-');
  const dbPath = path.join(hdir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbPath, ADMIN_SECRET: ADMIN,
      SESSION_SECRET: crypto.randomBytes(16).toString('hex') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, log);
    const Database = require('better-sqlite3');
    const hdb = new Database(dbPath);
    try {
      const sid = hdb.prepare("SELECT id FROM seasons WHERE status = 'active'").get().id;
      const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
      // Publication d'une collection hebdomadaire par l'admin (brouillon → publication)
      assert.strictEqual((await admin('PUT', '/api/admin/collections/draft/series/semaine_http', { series: { id: 'semaine_http', names: tx('Semaine HTTP'), seasonId: sid, icon: '🎲' } })).status, 200);
      const hids = Array.from({ length: 7 }, (_, i) => `http_obj_${i}`);
      for (const id of hids) {
        const r = await admin('PUT', `/api/admin/collections/draft/items/${id}`, { item: { id, seriesId: 'semaine_http', names: tx(id), stories: tx(id), icon: '🪨', rarity: 'commun',
          drop: { from: ['pierre'], minDepth: 1, chance: 0.04 }, dropEnabled: true, active: true } });
        assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      }
      const pubR = await admin('POST', '/api/admin/collections/publish', { confirmDrops: true, confirmIncomplete: true });
      assert.strictEqual(pubR.status, 200, JSON.stringify(pubR.body));

      const call = client();
      const reg = await call('POST', '/api/register', { username: 'trophy_http', email: 'trophy_http@example.invalid', password: 'secret123' });
      assert.strictEqual(reg.status, 200, JSON.stringify(reg.body));
      const other = client();
      await other('POST', '/api/register', { username: 'trophy_other', email: 'trophy_other@example.invalid', password: 'secret123' });
      assert.strictEqual((await client()('GET', '/api/me/weekly-trophies')).status, 401, 'invité : rien');
      const meta = ids => Object.fromEntries(ids.map(id => [id, { at: Date.now(), n: 1, season: sid }]));
      let r = await call('POST', '/api/me/save', { data: { coins: 1, relicFragments: 3, collection: hids.slice(0, 6), collectionMeta: meta(hids.slice(0, 6)) } });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.body.weeklyTrophies, undefined, '6/7 : rien');
      r = await call('POST', '/api/me/save', { data: { coins: 1, relicFragments: 3, collection: hids, collectionMeta: meta(hids) }, baseRevision: r.body.revision });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.body.weeklyTrophies.length, 1);
      assert.strictEqual(r.body.weeklyTrophies[0].seriesId, 'semaine_http');
      const rev = r.body.revision;
      r = await call('POST', '/api/me/save', { data: { coins: 2, relicFragments: 3, collection: hids, collectionMeta: meta(hids) }, baseRevision: rev });
      assert.strictEqual(r.body.weeklyTrophies, undefined, 'rejeu : rien');
      // Secret : un autre joueur ne voit rien ; le bonus du trophée est dans la liste du moteur #81
      assert.deepStrictEqual((await other('GET', '/api/me/weekly-trophies')).body.trophies, {});
      const mine = (await call('GET', '/api/me/weekly-trophies')).body;
      assert.strictEqual(mine.pendingFragments, 1);
      assert.strictEqual(mine.trophies.semaine_http.seen, false);
      const bon = (await call('GET', '/api/me/souvenir-bonuses')).body.bonuses;
      assert.strictEqual(bon.filter(b => b.source?.trophy === 'semaine_http' && b.kind === 'coins_pct' && b.value === 1).length, 1);
      assert.strictEqual((await call('GET', '/api/events')).status, 200, 'liste des souvenirs intacte avec un bonus de trophée');
      // Popup vue une fois
      assert.strictEqual((await call('POST', '/api/me/weekly-trophies/semaine_http/seen')).body.changed, true);
      assert.strictEqual((await call('POST', '/api/me/weekly-trophies/semaine_http/seen')).body.changed, false);
      // Versement du fragment : une seule fois
      r = await call('POST', '/api/me/weekly-trophies/collect', {});
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual(r.body.delivered, 1);
      assert.strictEqual(r.body.newRelicFragments, 4);
      r = await call('POST', '/api/me/weekly-trophies/collect', {});
      assert.strictEqual(r.body.delivered, 0);
      const uid = hdb.prepare("SELECT id FROM users WHERE username = 'trophy_http'").get().id;
      assert.strictEqual(JSON.parse(hdb.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(uid).data).relicFragments, 4);
      // Admin : protégé, réglages validés
      assert.strictEqual((await client()('GET', '/api/admin/weekly-trophies')).status, 401);
      const av = await admin('GET', '/api/admin/weekly-trophies');
      assert.strictEqual(av.status, 200);
      assert.strictEqual(av.body.totals.trophies, 1);
      assert.strictEqual(av.body.totals.delivered, 1);
      assert.strictEqual((await admin('PUT', '/api/admin/weekly-trophies/settings', { fragments: 5 })).status, 400);
      assert.strictEqual((await admin('PUT', '/api/admin/weekly-trophies/settings', { mode: 'off' })).body.mode, 'off');
      assert.strictEqual((await call('GET', '/api/me/souvenir-bonuses')).body.bonuses.filter(b => b.source?.trophy).length, 0);
      assert.strictEqual((await admin('POST', '/api/admin/weekly-trophies/audit', { dryRun: true })).status, 200);
    } finally { hdb.close(); }
  } finally {
    server.kill();
    fs.rmSync(hdir, { recursive: true, force: true });
  }
});
