/**
 * #107 — Fiche publique d'un joueur ouverte depuis le classement.
 *  - joueur sans statistique, joueur actif, inconnu (404), identifiant invalide (400) ;
 *  - score de saison = blocs manuels VALIDÉS (jamais la valeur déclarée), rang identique au classement ;
 *  - souvenirs : types distincts (doublons #93 non comptés), x / N de l'événement en cours, événement privé ignoré ;
 *  - bonus : moteur serveur (possédé / actif aujourd'hui), reliques au niveau de la sauvegarde ;
 *  - badges : seulement les badges obtenus, épinglés d'abord ;
 *  - confidentialité : aucune clé ni valeur privée (e-mail, soldes, sauvegarde brute, anti-bot…) ;
 *  - changement de pseudo : même identifiant, fiche à jour ; sections masquables sans toucher au score ;
 *  - parcours HTTP réel : classement → userId → fiche, `self`, rate limit, lecture seule.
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
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-profile-107-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db       = require('../server/db');
const badges   = require('../server/badges');
const ev       = require('../server/monthlyEvents');
const drafts   = require('../server/microBonusDrafts');
const se       = require('../server/souvenirEffects');
const wt       = require('../server/weeklyTrophies');
const catalog  = require('../server/collectionCatalog');
const pity     = require('../server/collectionPity');
const pp       = require('../server/publicProfile');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
let season, seq = 0;
const user = (name = `pp_${++seq}`) => conn().prepare("INSERT INTO users (username, email, password_hash, created_at) VALUES (?, ?, 'hash-secret', '2026-11-03 10:00:00')")
  .run(name, `${name}@example.invalid`).lastInsertRowid;
const rank = (uid, manual, effective, depth) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active, manual_clicks, suspicious_score)
  VALUES (?, ?, ?, ?, ?, 1, 999999, 77)`).run(season.id, uid, depth, manual, effective);
const save = (uid, data) => conn().prepare('INSERT OR REPLACE INTO user_saves (user_id, data) VALUES (?, ?)').run(uid, JSON.stringify(data));
const own = (uid, eventId, itemId) => conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)')
  .run(uid, eventId, itemId, '2026-12-02T10:00:00Z');
const tx = s => ({ fr: s, en: `${s} EN`, nl: `${s} NL`, es: `${s} ES` });

/** Clés interdites dans toute la réponse publique, à toute profondeur. */
const FORBIDDEN_KEYS = ['email', 'password', 'password_hash', 'passwordHash', 'coins', 'gems', 'relicFragments', 'fragments', 'balance',
  'ip', 'lastLogin', 'last_login', 'sessions', 'referral', 'code', 'discord', 'google', 'x', 'antibot', 'suspicious', 'suspiciousScore',
  'manualClicks', 'manual_clicks', 'risk', 'riskLevel', 'sanction', 'data', 'save', 'saves', 'shopChestsBought', 'settings', 'telemetry',
  'blockSeed', 'pendingFragments', 'manualBlocksBroken', 'reportedMaxDepth'];
function keysDeep(o, out = new Set()) {
  if (Array.isArray(o)) o.forEach(v => keysDeep(v, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { out.add(k); keysDeep(v, out); }
  return out;
}

const NOW = Date.parse('2026-12-08T12:00:00Z');   // mardi

test.before(() => {
  db.initDb();
  require('../server/blockCatalog').init();
  badges.init();
  catalog.init(); pity.init(); ev.init(); drafts.init(); se.init(); wt.init();
  require('../server/souvenirInventory').init();
  require('../server/relicCatalog').init();
  se.setMode('on', { actor: 'test' });
  season = db.getActiveSeason();
  assert.ok(season);
  // Événement public en cours (3 objets proposés + 1 proposition non publiée) et un événement privé (test)
  conn().prepare(`INSERT INTO monthly_events (id, status, audience, names, taglines, starts_at, ends_at)
    VALUES ('dec_pp', 'scheduled', 'public', '{"fr":"Décembre"}', '{}', '2026-12-01T00:00:00Z', '2026-12-31T23:00:00Z')`).run();
  conn().prepare(`INSERT INTO monthly_events (id, status, audience, names, taglines, starts_at, ends_at)
    VALUES ('priv_pp', 'scheduled', 'testers', '{"fr":"Test"}', '{}', '2026-12-01T00:00:00Z', '2026-12-31T23:00:00Z')`).run();
  const insI = conn().prepare(`INSERT INTO monthly_event_items (event_id, id, sort, icon, names, descs, rarity, chance_pct, proposal)
    VALUES (?, ?, ?, '🪨', '{"fr":"x"}', '{"fr":"x"}', ?, 0.1, ?)`);
  const insE = conn().prepare('INSERT INTO souvenir_effects (event_id, item_id, rarity, effect, version) VALUES (?, ?, ?, ?, ?)');
  insI.run('dec_pp', 'd_all', 0, 'rare', 0);
  insI.run('dec_pp', 'd_coins', 1, 'commun', 0);
  insI.run('dec_pp', 'd_tue', 2, 'epique', 0);
  insI.run('dec_pp', 'd_prop', 3, 'commun', 1);
  insI.run('priv_pp', 'p_x', 0, 'legendaire', 0);
  insE.run('dec_pp', 'd_all', 'rare', JSON.stringify(MicroBonus.normalize({ kind: 'damage_flat', value: 0.05 })), 'test');
  insE.run('dec_pp', 'd_coins', 'commun', JSON.stringify(MicroBonus.normalize({ kind: 'coins_pct', value: 0.5 })), 'test');
  // Actif le mercredi seulement : possédé mais pas actif un mardi
  insE.run('dec_pp', 'd_tue', 'epique', JSON.stringify(MicroBonus.normalize({ kind: 'damage_flat', value: 0.1, schedule: { weekdays: [3] } })), 'test');
});

test.after(() => { conn().close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('inconnu ou identifiant invalide : null ; nouveau joueur sans rien : fiche vide mais valide', () => {
  assert.strictEqual(pp.build(999999), null);
  assert.strictEqual(pp.build(0), null);
  assert.strictEqual(pp.build(NaN), null);
  const u = user('pp_new');
  const p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(p.username, 'pp_new');
  assert.strictEqual(p.memberSince, '2026-11-03');
  assert.strictEqual(p.level, null, 'aucun niveau inventé');
  assert.strictEqual(p.season.ranked, false);
  assert.strictEqual(p.season.rank, null);
  assert.strictEqual(p.season.manualBlocks, 0);
  assert.strictEqual(p.pickaxe, null, 'pas de sauvegarde : pas de pioche inventée');
  assert.strictEqual(p.lifetime.manualBlocks, 0);
  assert.strictEqual(p.collections.monthly.types, 0);
  assert.strictEqual(p.collections.monthly.current.total, 3, 'objets proposés seulement (pas la proposition)');
  assert.strictEqual(p.badges.earned, 0);
  assert.deepStrictEqual(p.badges.highlights, []);
});

test('saison : blocs VALIDÉS (jamais la valeur déclarée) et rang identique au classement', () => {
  const a = user('pp_a'), b = user('pp_b');
  rank(a, 500, 120, 300);   // déclare 500, validé 120
  rank(b, 200, 200, 90);
  const pa = pp.build(a, { nowMs: NOW, useCache: false });
  const pb = pp.build(b, { nowMs: NOW, useCache: false });
  assert.strictEqual(pa.season.manualBlocks, 120);
  assert.strictEqual(pb.season.manualBlocks, 200);
  const lb = require('../server/seasons').buildGlobalLeaderboard(season.id, 1).leaderboard;
  assert.strictEqual(pb.season.rank, lb.find(r => r.userId === b).rank);
  assert.strictEqual(pa.season.rank, lb.find(r => r.userId === a).rank);
  assert.ok(pb.season.rank < pa.season.rank, 'le rang suit les blocs validés, pas la profondeur');
  assert.strictEqual(pa.season.maxDepth, 300);
  assert.strictEqual(pa.lifetime.manualBlocks, 120);
  assert.strictEqual(pa.lifetime.bestDepth, 300);
  assert.strictEqual(pa.lifetime.seasonsWithBlocks, 1);
});

test('souvenirs : 1 type ×3 exemplaires = 1 ; événement privé ignoré ; x / N en cours ; raretés', () => {
  const u = user('pp_souv');
  own(u, 'dec_pp', 'd_all');
  const ins = conn().prepare(`INSERT INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since)
    VALUES ('dec_pp', 'd_all', ?, 'duplicate', ?, ?, '2026-12-03T10:00:00Z', '2026-12-03T10:00:00Z')`);
  for (let k = 0; k < 2; k++) ins.run(u, `pp-${u}-${k}`, u);
  own(u, 'priv_pp', 'p_x');
  let p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(p.collections.monthly.types, 1, 'doublons et événement privé non comptés');
  assert.strictEqual(p.collections.monthly.current.owned, 1);
  assert.strictEqual(p.collections.monthly.current.total, 3);
  assert.strictEqual(p.collections.monthly.rarities.rare, 1);
  assert.strictEqual(p.collections.monthly.rarities.legendaire, 0);
  own(u, 'dec_pp', 'd_coins'); own(u, 'dec_pp', 'd_tue');
  p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(p.collections.monthly.types, 3);
  assert.strictEqual(p.collections.monthly.current.owned, 3);
  // Bonus : possédé (0,05 + 0,1 dégât, 0,5 % pièces) ; actif un mardi : 0,05 dégât seulement
  const s = p.bonuses.souvenirs;
  assert.strictEqual(p.bonuses.enabled, true);
  assert.strictEqual(s.types, 3);
  assert.strictEqual(s.owned.damage, 0.15);
  assert.strictEqual(s.active.damage, 0.05);
  assert.strictEqual(s.owned.coinsPct, 0.5);
  assert.strictEqual(s.active.coinsPct, 0.5);
  // Même total que le moteur serveur utilisé par les contrôles (#81)
  assert.strictEqual(se.playerTotals(u).damage, s.owned.damage);
});

test('pioche, améliorations et reliques : quelques nombres de la sauvegarde, valeurs du catalogue publié', () => {
  const u = user('pp_pick');
  save(u, { coins: 123456, gems: 77, relicFragments: 9, pickaxeLevel: 7, damage: 11, upgrades: { luck: 3, bag: 2, autodig: 1, fragment_shop: 4 },
    relics: { eye_of_miner: 2, golden_heart: 0, unknown_relic: 3 }, stats: { blocksDestroyed: 10 }, shopChestsBought: { simple: 3 } });
  const p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.deepStrictEqual(p.pickaxe, { level: 7, damage: 11, upgrades: { luck: 3, bag: 2, autodig: 1 } });
  assert.strictEqual(p.bonuses.relics.length, 1, 'relique inconnue ou niveau 0 : ignorée');
  assert.strictEqual(p.bonuses.relics[0].id, 'eye_of_miner');
  assert.strictEqual(p.bonuses.relics[0].level, 2);
  assert.strictEqual(p.bonuses.relics[0].effect, 'damage_flat');
  assert.strictEqual(p.bonuses.relics[0].value, 4);
  const json = JSON.stringify(p);
  assert.doesNotMatch(json, /123456|hash-secret|example\.invalid/);
});

test('collection hebdomadaire : x / 7 de la saison, sans double compte ; trophée affiché sans fragment ni effet', () => {
  const ids = Array.from({ length: 7 }, (_, i) => `pp_obj_${i}`);
  catalog.upsertDraftSeries({ id: 'semaine_pp', names: tx('Semaine PP'), seasonId: season.id, icon: '🎲' });
  ids.forEach(id => catalog.upsertDraftItem({ id, seriesId: 'semaine_pp', names: tx(id), stories: tx(id), icon: '🪨', rarity: 'commun',
    drop: { from: ['pierre'], minDepth: 1, chance: 0.04 }, dropEnabled: true, active: true }));
  catalog.publishDraft({ confirmDrops: true, confirmIncomplete: true });
  const u = user('pp_week');
  const meta = list => Object.fromEntries(list.map(id => [id, { at: NOW, n: 1, season: season.id }]));
  save(u, { collection: [ids[0], ids[0], ids[1]], collectionMeta: meta([ids[0], ids[1]]) });
  let p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(p.collections.weekly.current.owned, 2, 'doublon dans la sauvegarde : compté une fois');
  assert.strictEqual(p.collections.weekly.current.total, 7);
  assert.deepStrictEqual(p.collections.weekly.trophies, []);
  wt.setMode('on', { actor: 'test' });
  const data = { collection: ids, collectionMeta: meta(ids) };
  save(u, data);
  assert.strictEqual(wt.evaluate(u, data).length, 1);
  p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(p.collections.weekly.current.owned, 7);
  assert.strictEqual(p.collections.weekly.trophies.length, 1);
  assert.deepStrictEqual(Object.keys(p.collections.weekly.trophies[0]).sort(), ['at', 'icon', 'names', 'seriesIcon', 'seriesId']);
  assert.strictEqual(p.bonuses.trophies.count, 1);
  assert.strictEqual(p.bonuses.trophies.owned.coinsPct, 1);
});

test('badges : seulement les obtenus (jamais un badge à venir), épinglés d\'abord, 5 au plus', () => {
  const u = user('pp_badge');
  const all = badges.listBadges().filter(b => b.status === 'active').slice(0, 7);
  assert.ok(all.length >= 7);
  const ins = conn().prepare('INSERT INTO player_badges (user_id, badge_id, earned_at, value, notified, pinned_at) VALUES (?, ?, ?, 1, 1, ?)');
  all.forEach((b, i) => ins.run(u, b.id, `2026-12-0${i + 1}T10:00:00Z`, i === 0 ? '2026-12-07T10:00:00Z' : null));
  const p = pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(p.badges.earned, 7);
  assert.strictEqual(p.badges.highlights.length, 5);
  assert.strictEqual(p.badges.highlights[0].id, all[0].id, 'épinglé en premier');
  assert.strictEqual(p.badges.highlights[0].pinned, true);
  assert.strictEqual(p.badges.highlights[1].id, all[6].id, 'puis les plus récents');
  const earnedIds = new Set(all.map(b => b.id));
  assert.ok(p.badges.highlights.every(b => earnedIds.has(b.id)));
  assert.ok(p.badges.highlights.every(b => !('progress' in b) && !('criterion' in b)));
});

test('confidentialité : aucune clé privée, aucune valeur sensible, sur une fiche complète', () => {
  const u = user('pp_priv');
  rank(u, 50, 50, 40);
  own(u, 'dec_pp', 'd_all');
  save(u, { coins: 999001, gems: 999002, relicFragments: 999003, pickaxeLevel: 2, damage: 2, relics: { eye_of_miner: 1 },
    referral: { code: 'REFSECRET' }, settings: { lang: 'fr' } });
  const p = pp.build(u, { nowMs: NOW, useCache: false });
  const keys = keysDeep(p);
  for (const k of FORBIDDEN_KEYS) assert.ok(!keys.has(k), `clé interdite « ${k} »`);
  const json = JSON.stringify(p);
  assert.doesNotMatch(json, /999001|999002|999003|REFSECRET|hash-secret|example\.invalid|999999/);
  assert.deepStrictEqual(Object.keys(p).sort(), ['badges', 'bonuses', 'collections', 'hidden', 'id', 'level', 'lifetime', 'memberSince', 'pickaxe', 'pioneer', 'season', 'username']);   // pioneer : #119
});

test('changement de pseudo : même identifiant, fiche à jour (après le cache court)', () => {
  const u = user('pp_old');
  assert.strictEqual(pp.build(u, { nowMs: NOW }).username, 'pp_old');
  conn().prepare("UPDATE users SET username = 'pp_renamed' WHERE id = ?").run(u);
  assert.strictEqual(pp.build(u, { nowMs: NOW + 1000 }).username, 'pp_old', 'cache court (30 s)');
  assert.strictEqual(pp.build(u, { nowMs: NOW + pp.CACHE_TTL_MS + 1 }).username, 'pp_renamed');
});

test('sections masquables par l\'admin, sans jamais masquer le score de saison', () => {
  const u = user('pp_hide');
  rank(u, 10, 10, 12);
  db.setAdminConfig ? db.setAdminConfig('public_profile_hidden', 'pickaxe, badges,season,bogus')
    : conn().prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('public_profile_hidden', 'pickaxe, badges,season,bogus')").run();
  try {
    const p = pp.build(u, { nowMs: NOW, useCache: false });
    assert.deepStrictEqual(p.hidden.sort(), ['badges', 'pickaxe']);
    assert.ok(!('pickaxe' in p) && !('badges' in p));
    assert.strictEqual(p.season.manualBlocks, 10, 'le score reste visible');
    assert.ok(p.lifetime && p.collections && p.bonuses);
  } finally { conn().prepare("DELETE FROM admin_config WHERE key = 'public_profile_hidden'").run(); }
});

test('lecture seule : aucune écriture en base pendant la construction de la fiche', () => {
  const u = user('pp_ro');
  rank(u, 30, 30, 20);
  save(u, { collection: ['pp_obj_0', 'pp_obj_0'], collectionMeta: { pp_obj_0: { n: 5 } }, pickaxeLevel: 3 });
  const before = conn().prepare('SELECT total_changes() AS n').get().n;
  pp.build(u, { nowMs: NOW, useCache: false });
  assert.strictEqual(conn().prepare('SELECT total_changes() AS n').get().n, before);
});

test('client : lignes du classement cliquables par identifiant, fiche en fenêtre, 4 langues', () => {
  const main = read('public/js/main.js');
  assert.match(main, /data-player-id="\$\{escapeHtml\(row\.userId\)\}"/);
  assert.match(main, /\/api\/players\/\$\{.*\}\/profile/);
  assert.match(main, /function _openPlayerCard/);
  const vm = require('vm');
  const ctx = vm.createContext({ console, Intl, localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] }, location: { search: '' }, document: { documentElement: {}, querySelectorAll: () => [] } });
  ctx.window = ctx;
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/i18n.js') + '\nthis.I18n = I18n;', ctx);
  const keys = ['title', 'open', 'close', 'member_since', 'season_blocks', 'season_depth', 'rank_rule', 'lifetime', 'lt_since', 'collections',
    'bonuses', 'b_damage', 'b_coins', 'b_save', 'b_today', 'relics', 'r_damage_flat', 'r_coins_pct', 'r_luck_pct', 'r_hp_reduction',
    'r_relic_fragment_bonus', 'r_autodig_bonus', 'badges', 'error', 'not_found', 'busy', 'my_full_profile', 'level_short'];
  const fr = Object.fromEntries(keys.map(k => [k, ctx.I18n.get(`pcard.${k}`, 'fr')]));
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    for (const k of keys) {
      const v = ctx.I18n.get(`pcard.${k}`, lang);
      assert.ok(typeof v === 'string' && v.length > 0, `${lang} : pcard.${k}`);
      if (lang !== 'fr' && ['title', 'close', 'rank_rule', 'member_since', 'lt_since', 'b_note'].includes(k)) assert.notStrictEqual(v, fr[k], `${lang} : pcard.${k} traduit`);
    }
    // Le texte « ce qui est visible » du Profil ne dit plus que statistiques et badges sont privés
    assert.doesNotMatch(ctx.I18n.get('profile.private_info', lang), /statisti|badge|insignia/i, lang);
  }
});

// ── Parcours HTTP réel ────────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_PROFILE || '3187';
const BASE = `http://127.0.0.1:${PORT}`;

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
  };
}

async function startServer(env = {}) {
  const hdir = makeTmpDir('dig-profile-107-http-');
  const dbPath = path.join(hdir, 'http.sqlite');
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbPath,
      ADMIN_SECRET: crypto.randomBytes(16).toString('hex'), SESSION_SECRET: crypto.randomBytes(16).toString('hex'), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  let up = false;
  for (let i = 0; i < 150 && !up; i++) {
    try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
  }
  assert.ok(up, log);
  return { server, hdir, dbPath, log: () => log,
    stop: async () => { server.kill(); await new Promise(r => server.once('exit', r)); fs.rmSync(hdir, { recursive: true, force: true }); } };
}

test('HTTP : classement → identifiant → fiche ; self ; 404 / 400 ; aucune donnée privée ; scores inchangés', async () => {
  const srv = await startServer();
  try {
    const Database = require('better-sqlite3');
    const hdb = new Database(srv.dbPath);
    try {
      const me = client(), other = client(), guest = client();
      assert.strictEqual((await me('POST', '/api/register', { username: 'pp_me', email: 'pp_me@example.invalid', password: 'secret123' })).status, 200);
      assert.strictEqual((await other('POST', '/api/register', { username: 'pp_rival', email: 'pp_rival@example.invalid', password: 'secret123' })).status, 200);
      const sid = hdb.prepare("SELECT id FROM seasons WHERE status = 'active'").get().id;
      const idOf = n => hdb.prepare('SELECT id FROM users WHERE username = ?').get(n).id;
      const rivalId = idOf('pp_rival'), meId = idOf('pp_me');
      hdb.prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, is_active, manual_clicks)
        VALUES (?, ?, 80, 70, 64, 1, 4242)`).run(sid, rivalId);
      hdb.prepare("INSERT OR REPLACE INTO user_saves (user_id, data) VALUES (?, ?)").run(rivalId, JSON.stringify({ coins: 31337, gems: 4141, pickaxeLevel: 4, damage: 4 }));
      const fp = () => hdb.prepare('SELECT * FROM season_rankings ORDER BY id').all();
      const before = JSON.stringify([fp(), hdb.prepare('SELECT * FROM user_saves ORDER BY id').all()]);

      const lb = await guest('GET', `/api/seasons/${sid}/leaderboard`);
      const row = lb.body.leaderboard.find(r => r.username === 'pp_rival');
      assert.strictEqual(row.userId, rivalId);
      const r = await guest('GET', `/api/players/${row.userId}/profile`);
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.match(r.headers.get('cache-control') || '', /max-age=30/);
      assert.strictEqual(r.body.profile.username, 'pp_rival');
      assert.strictEqual(r.body.profile.self, false);
      assert.strictEqual(r.body.profile.season.manualBlocks, row.manualBlocks);
      assert.strictEqual(r.body.profile.season.rank, row.rank);
      assert.strictEqual(r.body.profile.pickaxe.level, 4);
      const json = JSON.stringify(r.body);
      assert.doesNotMatch(json, /31337|4141|4242|example\.invalid|password/);
      for (const k of FORBIDDEN_KEYS) assert.ok(!keysDeep(r.body).has(k), `clé interdite « ${k} »`);

      assert.strictEqual((await me('GET', `/api/players/${meId}/profile`)).body.profile.self, true);
      assert.strictEqual((await other('GET', `/api/players/${meId}/profile`)).body.profile.self, false);
      assert.strictEqual((await guest('GET', '/api/players/987654/profile')).status, 404);
      for (const bad of ['abc', '-1', '0', '1.5', '99999999999999999999']) {
        assert.strictEqual((await guest('GET', `/api/players/${bad}/profile`)).status, 400, bad);
      }
      // Aucune API privée accessible par ce biais
      assert.strictEqual((await guest('GET', '/api/me/save')).status, 401);
      // F5 / deux sessions : même fiche
      const again = await other('GET', `/api/players/${rivalId}/profile`);
      assert.deepStrictEqual({ ...again.body.profile, self: false }, r.body.profile);
      assert.strictEqual(JSON.stringify([fp(), hdb.prepare('SELECT * FROM user_saves ORDER BY id').all()]), before, 'scores et sauvegardes intacts');
    } finally { hdb.close(); }
  } finally { await srv.stop(); }
});

test('HTTP : aspiration en masse freinée (429 au-delà de la limite par minute)', async () => {
  const srv = await startServer({ RATE_LIMIT: 'on', RATE_PROFILE_MAX: '5' });
  try {
    const c = client();
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await c('GET', `/api/players/${i + 1}/profile`)).status);
    assert.ok(codes.slice(0, 5).every(s => s !== 429), codes.join(','));
    assert.strictEqual(codes[6], 429, codes.join(','));
  } finally { await srv.stop(); }
});
