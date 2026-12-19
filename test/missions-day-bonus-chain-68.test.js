'use strict';
/**
 * #68 — recette du propriétaire du 19/12 : « application effective +10 % coins 24 h non vérifiée manuellement.
 * Test automatisé moteur attribution/expiration/cumul et affichage dans détail calcul minage » ; « vérifier mission
 * acheter amélioration lorsque toutes améliorations éligibles maxées ».
 *
 * Chaîne complète, avec le VRAI code serveur et le VRAI code du jeu (aucune formule recopiée) :
 *   réclamation de la dernière mission (serveur) → boost enregistré → vue envoyée au jeu (activeBoost, même valeur que
 *   GET /api/me/souvenir-bonuses et que la réponse de réclamation) → GameState.setDayBoost → destruction réelle d'un
 *   bloc (main.js _blockCoins) créditée +10 % → fiche « Détail du bloc » : facteur 🎁 actif, crédit identique →
 *   cumul (boost ×2 du coffre, second jour : durée prolongée, pourcentage jamais additionné) → expiration (crédit et
 *   fiche reviennent à la normale, serveur sans boost).
 * Puis la mission « Acheter des améliorations » : niveaux réellement achetables (barème publié, suspensions du panel,
 * gemmes possédées), jamais attribuée quand il n'en reste aucun, remplacée par une autre mission du même palier.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-day-bonus-chain-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const db = require('../server/db');
const blocks = require('../server/blockCatalog');
const catalog = require('../server/missionCatalog');
const upgrades = require('../server/upgradeCatalog');
const live = require('../server/missionsLive');

db.initDb();
blocks.init();
catalog.init();
upgrades.init();
live.init();
require('../server/badges').init();
const SEASON = (db.getActiveSeason() ?? db.createSeason('Test #68 chaîne', '2026-12-01 00:00:00', '2026-12-31 23:59:59', 'active')).id;

const H = 3_600_000;
const T0 = Date.parse('2026-12-14T09:00:00Z');   // lundi 10:00 à Bruxelles
const conn = () => db.getDb();
const save = (u, d) => db.upsertUserSave(u, JSON.stringify(d));
const load = u => JSON.parse(db.getUserSave(u).data);
let n = 0;
const newUser = () => { n++; return db.createUser(`chain${n}`, `chain${n}@example.invalid`, 'x').id; };
const baseSave = extra => ({ coins: 100, gems: 2, depth: 120, pickaxeLevel: 8, upgrades: { luck: 4, bag: 5, autodig: 2, fragment_shop: 2 },
  stats: { blocksDestroyed: 500, totalCoinsEarned: 9000, gemsFound: 3, chestsFound: 4, totalUpgradesBought: 6 }, ...extra });

function publishGraded() {
  catalog.loadProposalIntoDraft();
  catalog.setDraftDayBoost(catalog.PROPOSAL.dayBoost);
  if (catalog.getDraft()) catalog.publishDraft({ note: 'test #68 chaîne' });
}
function progressAll(u, k = 1) {
  const d = load(u);
  conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(SEASON, u, 5000 * k, 5000 * k);
  conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:charbon', ?)
      ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value`).run(u, 3000 * k);
  save(u, { ...d, depth: d.depth + 500 * k, stats: { ...d.stats, blocksDestroyed: d.stats.blocksDestroyed + 5000 * k,
    totalCoinsEarned: d.stats.totalCoinsEarned + 1e9 * k, gemsFound: d.stats.gemsFound + 100 * k, chestsFound: d.stats.chestsFound + 100 * k,
    totalUpgradesBought: d.stats.totalUpgradesBought + 20 * k } });
}
/** Toutes les missions du jour réclamées ; renvoie la réponse de la DERNIÈRE réclamation (celle du jeu). */
function finishDay(u, nowMs, k) {
  const view = live.playerView(u, { nowMs });
  progressAll(u, k);
  live.observeSave(u, load(u), { nowMs: nowMs + 60_000 });
  let r;
  for (const m of view.missions) r = live.claim(u, { slot: m.slot, nowMs: nowMs + 2 * 60_000 });
  return r;
}

/** Jeu réel : modules du navigateur + code de crédit extrait de main.js. */
function client() {
  const ctx = { console, Intl, URLSearchParams, Math, Date, JSON, location: { search: '' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null, hidden: true } };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  ctx.I18n.setLang('fr');
  for (const f of ['escapeHtml.js', 'balance.js', 'gameState.js', 'numFmt.js', 'microBonus.js', 'upgrades.js', 'relics.js', 'pickaxeCharges.js', 'blockTrace.js', 'hudSheets.js']) {
    vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  }
  const main = read('public/js/main.js');
  const fn = main.slice(main.indexOf('function _blockCoins('), main.indexOf('/**\n * Gain des souvenirs affiché pendant le minage'));
  vm.runInContext(`${fn}\nthis.blockCoins = _blockCoins;`, ctx);
  vm.runInContext('this.Blocks = { current: null, displayName: t => t.name }; this.GS = GameState; this.H = HudSheets; this.U = Upgrades;', ctx);
  return ctx;
}
const pierre = { name: 'Pierre', category: 'pierre', isChest: false, rarityKey: 'commun' };
/** Destruction réelle d'un bloc à `nowMs` (main.js lit Date.now()) : centimes ajoutés au solde. */
function destroyAt(c, reward, nowMs) {
  const realNow = Date.now;
  Date.now = () => nowMs;
  try {
    const before = c.GS.coinsCents;
    const sc = c.blockCoins(reward, pierre);
    c.GS.addCoins(sc.main);
    return c.GS.coinsCents - before;
  } finally { Date.now = realNow; }
}
const dayFactor = (c, nowMs) => {
  c.Blocks.current = { type: pierre, hp: 40, maxHp: 55, reward: 154, depth: 30, seq: 1 };
  const m = c.H.blockModel(nowMs);
  return { m, f: m.coins.factors.find(x => x.key === 'day') };
};

test('le jeu reçoit le bonus du jour par les deux chemins du serveur (chargement et réclamation)', () => {
  const idx = read('server/index.js');
  const route = idx.slice(idx.indexOf("app.get('/api/me/souvenir-bonuses'"), idx.indexOf("app.get('/api/me/event-discoveries'"));
  assert.match(route, /missionsLive\.activeBoost\(req\.session\.userId/);
  assert.match(route, /dayBoost \}\)/);
  const main = read('public/js/main.js');
  assert.match(main, /GameState\.setDayBoost\(res\.data\.dayBoost\)/, 'chargement / toutes les 10 min');
  assert.match(main, /GameState\.setDayBoost\(data\.boost\)/, 'réponse de réclamation');
  assert.match(main, /GameState\.setDayBoost\(data && data\.boost\)/, 'vue des missions');
});

test('chaîne complète : attribution → +10 % réellement crédités → fiche du bloc → cumul → expiration', () => {
  const u = newUser();
  save(u, baseSave());
  publishGraded();
  live.setSettings({ mode: 'pilot', pilots: [db.getUserById(u).username] });
  const c = client();
  const now = T0 + 3 * H;

  // Avant : aucun boost → crédit normal, facteur 🎁 absent de la fiche
  c.GS.setDayBoost(live.activeBoost(u, { nowMs: now }), now);
  const plain = destroyAt(c, 154, now);
  assert.strictEqual(plain, Math.ceil(154 * c.U.getRewardMultiplier()) * 100);
  assert.strictEqual(dayFactor(c, now).f.active, false);

  // Attribution : dernière réclamation → boost serveur, même objet que celui que reçoit le jeu
  const r = finishDay(u, T0, 1);
  assert.strictEqual(r.bonusGranted, true);
  const sent = live.activeBoost(u, { nowMs: now });
  assert.deepStrictEqual({ pct: r.boost.pct, endsAt: r.boost.endsAt }, { pct: sent.pct, endsAt: sent.endsAt });
  assert.strictEqual(sent.pct, 10);
  const ends = T0 + 2 * 60_000 + 24 * H;
  assert.strictEqual(sent.endsAt, ends, '24 h à partir de la dernière réclamation');
  c.GS.setDayBoost(JSON.parse(JSON.stringify(sent)), now);   // transport JSON comme la route

  // Crédit réel = ⌈154 × multiplicateur × 1,1⌉ ; la fiche donne exactement ce crédit et montre 🎁 +10 %
  const boosted = destroyAt(c, 154, now);
  assert.strictEqual(boosted, Math.ceil(154 * c.U.getRewardMultiplier() * 1.1) * 100);
  assert.ok(boosted > plain);
  const { m, f } = dayFactor(c, now);
  assert.strictEqual(f.active, true);
  assert.strictEqual(f.pct, 10);
  assert.ok(Math.abs(f.mult - 1.1) < 1e-12);
  assert.strictEqual(m.coins.example.creditedCents, boosted, 'fiche = crédit réel');
  const html = c.H.blockHtml(m);
  assert.match(html, /<li class="hud-row"><span class="hud-row-l">🎁 [^<]+<\/span><span class="hud-row-v">×.1,1</, 'ligne 🎁 active × 1,1');
  assert.doesNotMatch(html, /Bonus du jour : aucun/);
  assert.match(c.H.coinsHtml(c.H.coinsModel(now)), /🎁/);

  // Cumul 1 : boost ×2 d'un coffre → deux facteurs distincts multipliés (jamais l'un à la place de l'autre)
  c.GS.setCoinBoost(2, H, now);
  const both = destroyAt(c, 154, now);
  assert.strictEqual(both, Math.ceil(154 * c.U.getRewardMultiplier() * 2 * 1.1) * 100);
  assert.strictEqual(dayFactor(c, now).m.coins.example.creditedCents, both);
  c.GS.coinBoost = { multiplier: 1, expiresAt: 0 };

  // Cumul 2 : missions du lendemain toutes réclamées pendant le boost → durée ajoutée, plafond 48 h, +10 % (pas +20 %)
  const T1 = T0 + 15 * H;   // mardi 01:00 à Bruxelles
  const r2 = finishDay(u, T1, 2);
  assert.strictEqual(r2.bonusGranted, true);
  assert.strictEqual(r2.boost.pct, 10, 'pourcentage jamais additionné');
  const granted2 = T1 + 2 * 60_000;
  assert.strictEqual(r2.boost.endsAt, Math.min(ends + 24 * H, granted2 + 48 * H));
  c.GS.setDayBoost(r2.boost, granted2);
  assert.ok(Math.abs(c.GS.getDayBoostMultiplier(granted2) - 1.1) < 1e-12, '× 1,1 et pas × 1,21');
  assert.strictEqual(destroyAt(c, 154, granted2), boosted);
  // Rejeu (double clic, F5) : aucune attribution de plus
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM daily_mission_bonus WHERE user_id = ?').get(u).n, 2);

  // Expiration : à la seconde près, le crédit et la fiche reviennent à la normale ; le serveur n'envoie plus rien
  const end = r2.boost.endsAt;
  assert.strictEqual(destroyAt(c, 154, end - 1), boosted, 'encore actif juste avant la fin');
  assert.strictEqual(destroyAt(c, 154, end), plain, 'terminé à l\'échéance');
  assert.strictEqual(dayFactor(c, end).f.active, false);
  assert.match(c.H.blockHtml(dayFactor(c, end).m), /hud-row-off"><span class="hud-row-l">🎁 Bonus du jour : aucun/);
  assert.strictEqual(live.activeBoost(u, { nowMs: end }), null);
  c.GS.setDayBoost(live.activeBoost(u, { nowMs: end }), end);   // rechargement suivant
  assert.strictEqual(c.GS.getDayBoostMultiplier(end), 1);
  live.setSettings({ mode: 'off' });
});

// ── Mission « Acheter des améliorations » ──────────────────────────────────────

const MAXED = { pickaxe: 15, luck: 12, bag: 12, autodig: 5, fragment_shop: 0 };

test('améliorations achetables : barème publié, suspensions du panel, gemmes possédées', () => {
  // Barème d'origine sans suspension : Boutique de fragments (10 niveaux en pièces) comptée, Auto-Dig 6 = 35 💎
  assert.strictEqual(live.upgradeRoom(MAXED, 0), 10);
  assert.strictEqual(live.upgradeRoom(MAXED, 35), 11);
  // Cas réel du 19/12 : Boutique de fragments masquée dans le panel, Auto-Dig 6 hors de portée → plus rien
  upgrades.setControl('fragment_shop', { purchases: true, effects: false, hidden: true }, { reason: 'test #68', confirm: 'fragment_shop' });
  assert.strictEqual(live.upgradeRoom(MAXED, 15), 0);
  assert.strictEqual(live.upgradeRoom(MAXED, 34), 0);
  assert.strictEqual(live.upgradeRoom(MAXED, 35), 1);
  assert.strictEqual(live.upgradeRoom({ ...MAXED, autodig: 6 }, 999), 0);
  // Niveaux en gemmes cumulés dans l'ordre (Auto-Dig 3 → 6 : 8 + 18 + 35)
  assert.strictEqual(live.upgradeRoom({ ...MAXED, autodig: 3 }, 26), 2);
  assert.strictEqual(live.upgradeRoom({ ...MAXED, autodig: 3 }, 25), 1);
  // Achat suspendu (sans masquer) : non compté non plus
  upgrades.setControl('luck', { purchases: true, effects: false, hidden: false }, { reason: 'test #68', confirm: 'luck' });
  assert.strictEqual(live.upgradeRoom({ ...MAXED, luck: 10 }, 0), 0);
  upgrades.setControl('luck', { purchases: false, effects: false, hidden: false }, { reason: 'test #68', confirm: 'luck' });
  assert.strictEqual(live.upgradeRoom({ ...MAXED, luck: 10 }, 0), 2);
});

test('plus aucune amélioration achetable : jamais « Acheter des améliorations », remplacée dans le même palier', () => {
  publishGraded();
  const pub = catalog.getPublished();
  const users = [];
  for (let i = 0; i < 12; i++) {
    const u = newUser();
    save(u, baseSave({ depth: 704, gems: 15, pickaxeLevel: 15, upgrades: { luck: 12, bag: 12, autodig: 5, fragment_shop: 0, block_reroll: 0 } }));
    users.push(u);
  }
  live.setSettings({ mode: 'pilot', pilots: users.map(u => db.getUserById(u).username) });
  // Même profil sans la correction (calcul d'origine) : la mission sortait dans une partie des tirages
  const legacy = { depth: 704, accountDays: 60, upgrades: MAXED };
  let legacyHits = 0, hits = 0, counts = [];
  for (let d = 0; d < 30; d++) {
    const date = new Date(T0 + d * 864e5).toISOString().slice(0, 10);
    for (const u of users.slice(0, 4)) {
      if (catalog.planDay(pub, { date, profile: legacy, playerKey: String(u) }).missions.some(m => m.type === 'buy_upgrades')) legacyHits++;
    }
  }
  assert.ok(legacyHits > 0, 'le cas existait avant la correction');
  for (let d = 0; d < 10; d++) {
    for (const u of users) {
      const v = live.playerView(u, { nowMs: T0 + d * 864e5 });
      if (v.missions.some(m => m.type === 'buy_upgrades')) hits++;
      counts.push(v.missions.length);
    }
  }
  assert.strictEqual(hits, 0, 'jamais attribuée sans niveau achetable');
  assert.ok(counts.every(k => k === counts[0] && k >= 5), 'même nombre de missions : remplacée, pas retirée');
  const row = conn().prepare('SELECT profile FROM daily_mission_days WHERE user_id = ? ORDER BY day DESC LIMIT 1').get(users[0]);
  assert.strictEqual(JSON.parse(row.profile).upgradeRoom, 0, 'profil enregistré (visible dans l\'inspection admin)');

  // Le même joueur avec 35 💎 : un niveau achetable → mission possible, objectif 1 au plus
  const rich = newUser();
  save(rich, baseSave({ depth: 704, gems: 35, pickaxeLevel: 15, upgrades: { luck: 12, bag: 12, autodig: 5, fragment_shop: 0 } }));
  live.setSettings({ mode: 'pilot', pilots: [db.getUserById(rich).username] });
  let seen = 0;
  for (let d = 0; d < 40; d++) {
    const m = live.playerView(rich, { nowMs: T0 + d * 864e5 }).missions.find(x => x.type === 'buy_upgrades');
    if (m) { seen++; assert.strictEqual(m.target, 1); }
  }
  assert.ok(seen > 0);
  live.setSettings({ mode: 'off' });
});
