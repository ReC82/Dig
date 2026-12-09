'use strict';
/**
 * #113 — Pièces réellement décimales : solde exact au centime, fractions < 0,01 jamais perdues,
 * migration de l'ancien reliquat sans double comptage, compteur court du HUD, achats en centimes,
 * serveur (coffres, sauvegarde, journal d'audit) avec le même calcul que le jeu.
 */
const test = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const Wallet = require('../server/wallet');

function client({ lang = 'fr' } = {}) {
  const store = new Map();
  const ctx = {
    console, Intl, URLSearchParams, Math, Date, JSON,
    location: { search: '' },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  ctx.I18n.setLang(lang);
  for (const f of ['escapeHtml.js', 'balance.js', 'gameState.js', 'numFmt.js', 'microBonus.js', 'upgrades.js', 'relics.js', 'pickaxeCharges.js', 'save.js', 'blockTrace.js', 'hudSheets.js']) {
    vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  }
  vm.runInContext(`this.Blocks = { current: null, displayName: t => t.name };
    this.GS = GameState; this.H = HudSheets; this.N = NumFmt; this.S = Save; this.MB = MicroBonus; this.U = Upgrades; this.PC = PickaxeCharges;`, ctx);
  return ctx;
}

/** Destruction d'un bloc normal exactement comme main.js (gain principal entier + part % au centime). */
function destroy(c, baseReward, block = { name: 'Pierre', category: 'pierre', isChest: false }) {
  const pct = c.MB.coinsPct(c.GS.eventBonuses, { block, cap: c.GS.eventBonusCaps.coinsPct });
  const mult = c.U.getRewardMultiplier() * c.GS.getCoinBoostMultiplier() * c.GS.getDayBoostMultiplier();
  let cents = 0;
  if (pct > 0) cents = c.GS.addMicroCoins(baseReward * mult * pct / 100 * 1_000_000);
  const reward = Math.ceil(baseReward * mult);
  c.GS.addCoins(reward);
  c.GS.recordDestroy(reward + c.GS.earnedFromCents(cents), block);
  return cents;
}
const trophy1 = { kind: 'coins_pct', value: 1, target: { type: 'all' }, schedule: {}, source: 'weekly_trophy' };

test('10 + 1 % = 10,10 et 1 + 1 % = 1,01 : crédités tout de suite dans le solde', () => {
  const c = client();
  c.GS.setEventBonuses([trophy1]);
  destroy(c, 10);
  assert.strictEqual(c.GS.coinsCents, 1010);
  assert.strictEqual(c.GS.coins, 10.1);
  assert.strictEqual(c.GS.coinSub, 0);
  const d = client();
  d.GS.setEventBonuses([trophy1]);
  destroy(d, 1);
  assert.strictEqual(d.GS.coinsCents, 101);
});

test('fractions < 0,01 : 0,001 × 10 = 0,01 ; × 100 = 0,10 ; jamais perdues ni arrondies vers le haut', () => {
  const c = client();
  for (let i = 0; i < 10; i++) c.GS.addMicroCoins(0.001 * 1_000_000);
  assert.strictEqual(c.GS.coinsCents, 1);
  assert.strictEqual(c.GS.coinSub, 0);
  for (let i = 0; i < 90; i++) c.GS.addMicroCoins(0.001 * 1_000_000);
  assert.strictEqual(c.GS.coinsCents, 10);
  // 0,0042 : rien crédité, fraction gardée
  const d = client();
  assert.strictEqual(d.GS.addMicroCoins(4200), 0);
  assert.strictEqual(d.GS.coinsCents, 0);
  assert.strictEqual(d.GS.coinSub, 4200);
});

test('cumul sans plafond de plusieurs souvenirs et trophées (#81, #100) : somme exacte en centimes', () => {
  const c = client();
  const list = [trophy1, { ...trophy1, source: 'weekly_trophy' }, { kind: 'coins_pct', value: 0.05, target: { type: 'all' }, schedule: {} },
    { kind: 'coins_pct', value: 0.25, target: { type: 'all' }, schedule: {} }];
  c.GS.setEventBonuses(list);
  // 2,30 % sur 10 pièces = 0,23 par bloc ; 100 blocs = 23,00 exactement
  for (let i = 0; i < 100; i++) destroy(c, 10);
  assert.strictEqual(c.GS.coinsCents, 100 * 1000 + 2300);
  assert.strictEqual(c.GS.coinSub, 0);
  // Statistique « pièces gagnées » : entière, même total qu'avant (+23 pièces entières)
  assert.strictEqual(c.GS.stats.totalCoinsEarned, 1023);
  assert.strictEqual(c.GS.stats.earnedCentsCarry, 0);
});

test('achats : 10,10 − 10 = 0,10 ; 9,99 ne paie jamais 10 (rien débité)', () => {
  const c = client();
  c.GS.coinsCents = 1010;
  assert.strictEqual(c.GS.canAfford(10), true);
  assert.strictEqual(c.GS.spendCoins(10), true);
  assert.strictEqual(c.GS.coinsCents, 10);
  c.GS.coinsCents = 999;
  assert.strictEqual(c.GS.canAfford(10), false);
  assert.strictEqual(c.GS.spendCoins(10), false);
  assert.strictEqual(c.GS.coinsCents, 999);
  // Amélioration du Sac : achat refusé à 1 centime près, accepté au prix exact
  const cost = c.U.getCost('bag').coins;
  c.GS.coinsCents = cost * 100 - 1;
  assert.strictEqual(c.U.canAfford('bag'), false);
  assert.strictEqual(c.U.buy('bag'), false);
  c.GS.coinsCents = cost * 100 + 37;
  assert.strictEqual(c.U.buy('bag'), true);
  assert.strictEqual(c.GS.coinsCents, 37);
});

test('migration de l\'ancien reliquat : 100·N + ⌊100·r⌋ centimes, reste en fraction, jamais compté deux fois', () => {
  const c = client();
  const w = c.GS.walletFromSave({ coins: 10, microCarry: { coins: 0.1 } });
  assert.deepStrictEqual([w.cents, w.sub, w.migrated], [1010, 0, true]);
  const w2 = c.GS.walletFromSave({ coins: 2602059, microCarry: { coins: 0.05276 } });
  assert.deepStrictEqual([w2.cents, w2.sub], [260205905, 2760]);
  // Rejouée : format 2 relu à l'identique, l'ancien microCarry éventuel n'est plus ajouté
  const v2 = { ...c.GS.walletFields(w2.cents, w2.sub), microCarry: { coins: 0.05276 } };
  const again = c.GS.walletFromSave(v2);
  assert.deepStrictEqual([again.cents, again.sub, again.migrated], [260205905, 2760, false]);
  // Ancien outil qui n'a modifié que `coins` d'une sauvegarde au format 2 : `coins` fait foi au centime
  assert.strictEqual(c.GS.walletFromSave({ ...v2, coins: 0 }).cents, 0);
  // Valeurs invalides : jamais de solde négatif ni de reliquat ≥ 1
  assert.strictEqual(c.GS.walletFromSave({ coins: -5, microCarry: { coins: 3 } }).cents, 0);
});

test('1, 5 et 20 anciens joueurs avec reliquat : valeur totale conservée (pièces + fraction), aucune pièce donnée ni retirée', () => {
  const c = client();
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const n of [1, 5, 20]) {
    for (let i = 0; i < n; i++) {
      const coins = Math.floor(rnd() * 5_000_000), carry = Math.floor(rnd() * 1_000_000) / 1_000_000;
      const w = c.GS.walletFromSave({ coins, microCarry: { coins: carry } });
      assert.strictEqual(w.cents * 10_000 + w.sub, coins * 1_000_000 + Math.round(carry * 1_000_000), `${coins} + ${carry}`);
      assert.ok(w.sub >= 0 && w.sub < 10_000);
    }
  }
});

test('sauvegarde : ancien format → chargé, réécrit au format 2 avec microCarry à 0 ; F5 = même solde', () => {
  const c = client();
  c.S._applyParsed(c.S._migrate({ saveVersion: 16, coins: 67584, microCarry: { coins: 0.3493 }, stats: { totalCoinsEarned: 5 } }));
  assert.strictEqual(c.GS.coinsCents, 6758434);
  assert.strictEqual(c.GS.coinSub, 9300);
  const data = c.S.serialize(1);
  assert.strictEqual(data.walletV, 2);
  assert.strictEqual(data.coinsCents, 6758434);
  assert.strictEqual(data.coins, 67584.34);
  assert.strictEqual(data.coinSub, 9300);
  assert.strictEqual(data.microCarry.coins, 0);
  const d = client();
  d.S._applyParsed(d.S._migrate(JSON.parse(JSON.stringify(data))));
  assert.strictEqual(d.GS.coinsCents, 6758434);
  assert.strictEqual(d.GS.coinSub, 9300);
  assert.strictEqual(JSON.stringify(d.S.serialize(1)), JSON.stringify(data));
});

test('HUD compact : FR 68K / 1,68M / 2,45M, troncature aux seuils, exact sous 1 000, autres langues', () => {
  const c = client();
  const N = c.N;
  const cases = [[0, '0,00'], [1010, '10,10'], [99999, '999,99'], [100000, '1K'], [6824537, '68K'], [99999999, '999K'],
    [100000000, '1M'], [168024537, '1,68M'], [245012485, '2,45M'], [99999999999, '999M'], [100000000000, '1Md']];
  for (const [cents, txt] of cases) assert.strictEqual(N.coinsCompact(cents, 'fr').replace(/\s/g, ' '), txt, String(cents));
  assert.strictEqual(N.coinsCompact(168024537, 'en'), '1.68M');
  assert.strictEqual(N.coinsCompact(120000000000, 'en'), '1.2B');
  assert.strictEqual(N.coinsCompact(168024537, 'nl'), '1,68M');
  assert.strictEqual(N.coinsCompact(120000000000, 'nl'), '1,2mld');
  assert.strictEqual(N.coinsCompact(245012485, 'es'), '2,45M');
  assert.strictEqual(N.coinsExact(168024537, 'fr').replace(/\s/g, ' '), '1 680 245,37');
  assert.strictEqual(N.coinsExact(168024537, 'en'), '1,680,245.37');
});

test('fiche Pièces #108 : solde exact au centime et exemple crédité = moteur (10 + 1 % → 10,10)', () => {
  const c = client();
  c.GS.setEventBonuses([trophy1]);
  c.GS.coinsCents = 168024537;
  c.Blocks.current = { reward: 10, type: { name: 'Pierre', category: 'pierre', isChest: false } };
  const m = c.H.coinsModel();
  assert.strictEqual(m.balanceCents, 168024537);
  assert.strictEqual(m.example.creditedCents, 1010);
  const html = c.H.coinsHtml(m).replace(/\s/g, ' ');
  assert.match(html, /Solde exact/);
  assert.match(html, /1 680 245,37/);
  assert.match(html, /10,10/);
  assert.doesNotMatch(html, /Réserve/);
  // Sans fraction en cours, aucune aide « reste < 0,01 » ; avec une fraction, seulement une aide « ? » repliée
  assert.doesNotMatch(html, /data-hud-tip="csub"/);
  c.GS.coinSub = 4200;
  assert.match(c.H.coinsHtml(c.H.coinsModel()), /data-hud-tip="csub"/);
  // Le moteur crédite bien ce que la fiche annonce
  c.GS.coinSub = 0; c.GS.coinsCents = 0;
  destroy(c, 10);
  assert.strictEqual(c.GS.coinsCents, 1010);
});

test('gemmes, fragments et compteurs restent entiers', () => {
  const c = client();
  c.GS.setEventBonuses([trophy1]);
  destroy(c, 7, { name: 'Gemme', category: 'gemme', isChest: false, isGem: true });
  assert.ok(Number.isInteger(c.GS.gems));
  assert.ok(Number.isInteger(c.GS.stats.blocksDestroyed));
  assert.ok(Number.isInteger(c.GS.stats.totalCoinsEarned));
  assert.strictEqual(c.GS.coinsCents, 707);
});

test('serveur : Wallet = même lecture que le jeu ; crédit, débit et normalisation idempotente', () => {
  const data = { coins: 2000, microCarry: { coins: 0.1 } };
  assert.strictEqual(Wallet.read(data).cents, 200010);
  assert.strictEqual(Wallet.debit(data, 2000), true);
  assert.deepStrictEqual([data.coinsCents, data.coins, data.walletV, data.microCarry.coins], [10, 0.1, 2, 0]);
  assert.strictEqual(Wallet.debit(data, 1), false);
  assert.strictEqual(data.coinsCents, 10);
  Wallet.credit(data, 500);
  assert.strictEqual(data.coinsCents, 50010);
  const before = JSON.stringify(data);
  Wallet.normalize(data); Wallet.normalize(data);
  assert.strictEqual(JSON.stringify(data), before);
  // Un ancien code serveur qui ne lirait que `coins` voit le solde exact
  assert.strictEqual(data.coins, 500.1);
});

// ── Serveur HTTP : coffres et sauvegarde ─────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_WALLET || '3113';
const BASE = `http://127.0.0.1:${PORT}`;
let dir, server, db;

function http() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}
async function newPlayer(name) {
  const call = http();
  const r = await call('POST', '/api/register', { username: name, email: `${name}@example.invalid`, password: 'secret123' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  return { call, id: r.body.user.id };
}
const base = { relicFragments: 0, collection: [], shopChestsBought: { simple: 0, rare: 0, antique: 0 } };
const rowOf = id => JSON.parse(db.prepare('SELECT data FROM user_saves WHERE user_id = ?').get(id).data);
const setRaw = (id, data) => db.prepare('UPDATE user_saves SET data = ? WHERE user_id = ?').run(JSON.stringify(data), id);

test.describe('serveur', () => {
  test.before(async () => {
    dir = makeTmpDir('dig-wallet-113-');
    const dbPath = path.join(dir, 'wallet.sqlite');
    server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT, SESSIONS_DIR: path.join(dir, 'sessions'), DB_FILE: dbPath, ADMIN_SECRET: crypto.randomBytes(16).toString('hex'), SESSION_SECRET: crypto.randomBytes(16).toString('hex') } });
    let log = '';
    server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    if (!up) throw new Error(`Serveur non démarré :\n${log}`);
    db = new Database(dbPath);
  });
  test.after(() => { if (db) db.close(); if (server) server.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

  test('coffre simple (2 000) : ancien solde 1 999 + reliquat 0,995 = 1 999,99 → refusé, rien débité', async () => {
    const { call, id } = await newPlayer('wallet_poor');
    assert.strictEqual((await call('POST', '/api/me/save', { data: { ...base, coins: 1 } })).status, 200);
    setRaw(id, { ...base, coins: 1999, microCarry: { coins: 0.995 } });
    const before = JSON.stringify(rowOf(id));
    const r = await call('POST', '/api/me/shop/chest/open', { chestId: 'simple' });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(JSON.stringify(rowOf(id)), before);
  });

  test('coffre simple : 2 000,10 (ancien reliquat 0,10) → solde exact 0,10 + gain, format 2, reliquat jamais recrédité', async () => {
    const { call, id } = await newPlayer('wallet_ok');
    assert.strictEqual((await call('POST', '/api/me/save', { data: { ...base, coins: 1 } })).status, 200);
    setRaw(id, { ...base, coins: 2000, microCarry: { coins: 0.1 } });
    const r = await call('POST', '/api/me/shop/chest/open', { chestId: 'simple' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const gain = r.body.reward.type === 'coins' ? r.body.reward.amount : 0;
    assert.strictEqual(r.body.newCoinsCents, 10 + gain * 100);
    const d = rowOf(id);
    assert.deepStrictEqual([d.coinsCents, d.walletV, d.microCarry.coins], [10 + gain * 100, 2, 0]);
    assert.strictEqual(Wallet.read(d).cents, 10 + gain * 100);
  });

  test('sauvegarde : premier passage au format 2 journalisé (audit) ; ancien onglet converti sans double reliquat', async () => {
    const { call, id } = await newPlayer('wallet_mig');
    assert.strictEqual((await call('POST', '/api/me/save', { data: { ...base, coins: 1 } })).status, 200);
    setRaw(id, { ...base, coins: 67584, microCarry: { coins: 0.3493 } });
    // Nouveau client : il a converti en chargeant la sauvegarde
    const v2 = { ...base, ...Wallet.write({}, 6758434, 9300) };
    assert.strictEqual((await call('POST', '/api/me/save', { data: v2 })).status, 200);
    const ev = db.prepare("SELECT metadata FROM user_events WHERE user_id = ? AND event_type = 'wallet_cents_migrated'").all(id);
    assert.strictEqual(ev.length, 1);
    const meta = JSON.parse(ev[0].metadata);
    assert.deepStrictEqual([meta.fromCoins, meta.fromCarry, meta.expectedCents, meta.expectedSub, meta.cents, meta.sub], [67584, 0.3493, 6758434, 9300, 6758434, 9300]);
    // Ancien onglet encore ouvert (format 1) : stocké au format 2, valeur = ses pièces + son reliquat, une seule fois
    assert.strictEqual((await call('POST', '/api/me/save', { data: { ...base, coins: 67584.34, microCarry: { coins: 0.003 } } })).status, 200);
    const d = rowOf(id);
    assert.deepStrictEqual([d.coinsCents, d.coinSub, d.walletV, d.microCarry.coins], [6758434, 3000, 2, 0]);
    assert.strictEqual(db.prepare("SELECT COUNT(*) n FROM user_events WHERE user_id = ? AND event_type = 'wallet_cents_migrated'").get(id).n, 1);
    // F5 : la sauvegarde renvoyée est exacte
    const g = await call('GET', '/api/me/save');
    assert.strictEqual(g.body.save.data.coinsCents, 6758434);
  });
});
