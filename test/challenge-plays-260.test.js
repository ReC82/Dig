/**
 * #260 — Parties du jour des Épreuves : prix 0, 1, 2, 4… par épreuve et par jour de Bruxelles (été, hiver, changement d'heure), devis exigé, débit unique et
 * atomique, reprise sans frais, brouillon d'avant la règle, récompenses jamais redonnées, réglages, remise à zéro, registre de gemmes, essai isolé, langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-plays-260-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db         = require('../server/db');
const previews   = require('../server/previews');
const creatures  = require('../server/creatures');
const ledger     = require('../server/gemLedger');
const plays      = require('../server/challengePlays');
const filons     = require('../server/filons');
const galleries  = require('../server/galleries');
const survival   = require('../server/survival');
const tower      = require('../server/tower');
const Core       = require('../server/towerCore');
const challenges = require('../server/challenges');
const Logic      = require('../server/filonLogic');
const Gal        = require('../server/galleryLogic');
const T          = require('../server/playsTrial');
const UI         = require('../public/js/plays');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const NOON = Date.parse('2026-12-30T11:00:00Z');
let clock = NOON, seq = 0;

function newUser(gems = 100, name = `p260_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems, relicFragments: 3, stats: { blocksDestroyed: 7 } }));
  return id;
}
const save = u => JSON.parse(db.getUserSave(u).data), gems = u => save(u).gems;
const rows = (u, id) => c().prepare('SELECT * FROM challenge_plays WHERE user_id = ? AND discipline = ? ORDER BY id').all(u, id);
const quote = (u, id) => plays.view(u, id, clock).quote;
const taps = n => Array.from({ length: n }, (_, i) => 200 + i * 180 + ((i * 37) % 61) - 30);
/** Une partie de Tour entière, au prix affiché ; ratée par défaut. */
function climb(u, slot = 'e1', n = 1) {
  const { started, paid } = tower.start(u, { slot, requestId: rid(), quote: quote(u, 'tower') });
  clock += Core.COUNTDOWN_MS + started.seconds * 1000;
  return { ...tower.submit(u, { id: started.id, taps: taps(n), input: 'touch' }).ended, paid };
}
const answer = grid => Logic.count(grid).solution.join('');
const enter = (u, slot, m = filons) => m.start(u, { slot, requestId: rid(), quote: quote(u, m.KEY) });
const solve = (u, slot) => { const v = filons.playerView(u), s = [v.daily, v.eve, ...v.levels].find(x => x?.slot === slot); return filons.solve(u, { slot, cells: answer(s.grid), requestId: rid() }); };
function digling(uid) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, n, uid, uid, uuid);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0, 1)")
    .run(uuid, egg, n, uid, uid, JSON.stringify({ hp: 80, atk: 11, def: 10, shield: 8, speed: 12 }));
  return uuid;
}
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'plays_trial'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); require('../server/monuments').init(); ledger.init(); require('../server/village').init(); creatures.init(); require('../server/creatureExplore').init(); require('../server/training').init?.();
  require('../server/iconStudio').init(); require('../server/seals').init(); require('../server/wildCave').init(); require('../server/pvpDuels').init(); require('../server/brotherhoods').init(); plays.init(); plays.init(); filons.init(); galleries.init(); survival.init(); tower.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  for (const k of ['inventory', 'village', 'creatures', 'seals', 'training', 'filons', 'galleries', 'survival', 'tower']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 260' });
  for (const m of [filons, galleries, survival, tower, T.trial]) m._setNow(() => clock);
});
test.beforeEach(() => { clock = NOON; });
test.after(() => { for (const m of [filons, galleries, survival, tower, T.trial]) m._setNow(null); });

test('prix : gratuit, puis 1, 2, 4… 64 ; huit parties par jour ; entiers sûrs', () => {
  assert.deepStrictEqual(Array.from({ length: 8 }, (_, i) => plays.priceOf(i + 1, plays.DEFAULTS)), [0, 1, 2, 4, 8, 16, 32, 64]);
  const u = newUser(200), paid = [];
  for (let i = 0; i < 8; i++) { const v = plays.view(u, 'tower', clock); paid.push(v.price); assert.strictEqual(v.left, 8 - i); climb(u); }
  assert.deepStrictEqual(paid, [0, 1, 2, 4, 8, 16, 32, 64]); assert.strictEqual(gems(u), 200 - 127);
  assert.deepStrictEqual([plays.view(u, 'tower', clock).price, plays.view(u, 'tower', clock).quote, plays.view(u, 'tower', clock).left], [null, null, 0]);
  err(() => climb(u), 'day_full'); assert.strictEqual(gems(u), 73); assert.strictEqual(rows(u, 'tower').length, 8);
  assert.deepStrictEqual(rows(u, 'tower').slice(0, 3).map(r => [r.n, r.price, r.gems_before, r.gems_after, r.slot]), [[1, 0, null, null, 'e1'], [2, 1, 200, 199, 'e1'], [3, 2, 199, 197, 'e1']]);
  assert.throws(() => c().prepare('DELETE FROM challenge_plays WHERE user_id = ?').run(u), /conservées/); assert.throws(() => c().prepare('UPDATE challenge_plays SET price = 0 WHERE user_id = ?').run(u), /figée/);
});

test('le débit ne touche que les gemmes de la sauvegarde, avec une nouvelle révision', () => {
  const u = newUser(10); climb(u); const before = save(u), v = db.getUserSave(u).version, r = climb(u);
  assert.deepStrictEqual(save(u), { ...before, gems: 9 }); assert.deepStrictEqual(r.paid, { cost: { gems: 1 }, wallet: { gems: 9, revision: v + 1 } }); assert.strictEqual(db.getUserSave(u).version, v + 1);
});

test('devis : exigé pour payer, périmé après un autre départ ou un réglage ; gratuit sans devis', () => {
  const u = newUser(); tower.start(u, { slot: 'e1', requestId: rid() }); tower.quit(u, { id: tower.playerView(u).active.id });
  err(() => tower.start(u, { slot: 'e1', requestId: rid() }), 'price_changed'); const seen = quote(u, 'tower'); climb(u);
  err(() => tower.start(u, { slot: 'e1', requestId: rid(), quote: seen }), 'price_changed'); assert.strictEqual(gems(u), 99);
  const q = quote(u, 'tower'); plays.updateSettings({ tower: { base: 3 } }); err(() => tower.start(u, { slot: 'e1', requestId: rid(), quote: q }), 'price_changed'); assert.strictEqual(plays.view(u, 'tower', clock).price, 6);
  plays.updateSettings({ tower: { base: 1 } }); assert.strictEqual(gems(u), 99);
});

test('double clic et deux appareils : une clé = une partie, un seul débit', () => {
  const u = newUser(); climb(u); const key = rid(), q = quote(u, 'tower'), a = tower.start(u, { slot: 'e1', requestId: key, quote: q }), b = tower.start(u, { slot: 'e1', requestId: key, quote: q });
  assert.strictEqual(b.duplicate, true); assert.strictEqual(b.started.id, a.started.id); assert.deepStrictEqual(b.paid, { duplicate: true, cost: { gems: 1 }, wallet: { gems: 99, revision: db.getUserSave(u).version } });
  err(() => tower.start(u, { slot: 'e1', requestId: rid(), quote: q }), 'busy'); assert.strictEqual(gems(u), 99); assert.strictEqual(rows(u, 'tower').length, 2);
  // Grilles : le second appareil retrouve la partie ouverte
  enter(u, 'n1'); const f = quote(u, 'filons'); assert.deepStrictEqual(filons.start(u, { slot: 'n1', requestId: rid(), quote: f }), { slot: 'n1', resumed: true, paid: null }); assert.strictEqual(rows(u, 'filons').length, 1);
});

test('échec d\'ouverture : rien n\'est compté ni débité', () => {
  const u = newUser(); climb(u);
  err(() => tower.start(u, { slot: 'e3', requestId: rid(), quote: quote(u, 'tower') }), 'locked'); err(() => tower.start(u, { slot: 'e1', requestId: '!', quote: quote(u, 'tower') }), 'bad_request_id');
  err(() => tower.start(u, { slot: 'e1', requestId: rid(), quote: quote(u, 'tower') }, { mayWrite: () => false }), 'not_controller');
  // Panne après le débit, avant la partie : tout est annulé
  c().exec("CREATE TRIGGER t260_panne BEFORE INSERT ON tower_attempts BEGIN SELECT RAISE(ABORT, 'panne'); END");
  assert.throws(() => tower.start(u, { slot: 'e1', requestId: rid(), quote: quote(u, 'tower') }), /panne/); c().exec('DROP TRIGGER t260_panne');
  assert.strictEqual(gems(u), 100); assert.strictEqual(rows(u, 'tower').length, 1);
});

test('gemmes insuffisantes : refus, solde intact, jamais négatif ; sans sauvegarde non plus', () => {
  const u = newUser(2); climb(u); climb(u); assert.strictEqual(gems(u), 1);
  assert.throws(() => climb(u), e => e.code === 'no_gems' && e.extra.need === 2 && e.extra.have === 1); assert.strictEqual(gems(u), 1); assert.strictEqual(rows(u, 'tower').length, 2); assert.strictEqual(tower.playerView(u).active, null);
  const none = newUser(); c().prepare('DELETE FROM user_saves WHERE user_id = ?').run(none); climb(none); err(() => climb(none), 'no_gems');
});

test('épreuves séparées ; niveaux et défi du jour d\'une même épreuve ensemble', () => {
  const u = newUser(); enter(u, 'n1'); solve(u, 'n1');
  assert.deepStrictEqual(['filons', 'galleries', 'survival', 'tower'].map(k => plays.view(u, k, clock).price), [1, 0, 0, 0]);
  enter(u, filons.playerView(u).daily.slot); assert.strictEqual(gems(u), 99); enter(u, 'n2'); assert.strictEqual(gems(u), 97); assert.deepStrictEqual(rows(u, 'filons').map(r => r.price), [0, 1, 2]);
  enter(u, 'n1', galleries); assert.strictEqual(gems(u), 97);
});

test('grille : reprise, indice et recommencement sans frais, même le lendemain ; après la réussite, nouvelle partie', () => {
  const u = newUser(), l = n => filons.playerView(u).levels[n - 1], cells = l(1).cells.replace('.', '1');
  assert.strictEqual(l(1).playing, false); for (const f of [() => filons.save(u, { slot: 'n1', cells, rev: 0 }), () => filons.hint(u, { slot: 'n1', cells }), () => filons.solve(u, { slot: 'n1', cells: answer(l(1).grid), requestId: rid() })]) err(f, 'no_play');
  enter(u, 'n1'); assert.strictEqual(l(1).playing, true); filons.save(u, { slot: 'n1', cells, rev: 0 }); filons.hint(u, { slot: 'n1', cells }); filons.save(u, { slot: 'n1', cells: l(1).cells.replace('1', '.'), rev: 1 });
  clock += 3 * 86_400_000; assert.strictEqual(l(1).playing, true); assert.strictEqual(enter(u, 'n1').resumed, true); assert.strictEqual(plays.view(u, 'filons', clock).freeLeft, 1);
  const first = solve(u, 'n1'); assert.ok(first.first && first.reward.length); assert.strictEqual(l(1).playing, false); err(() => solve(u, 'n1'), 'no_play');
  enter(u, 'n1'); const again = solve(u, 'n1'); assert.deepStrictEqual([again.first, again.reward], [false, []], 'gratuite ou payée, une seconde réussite ne redonne rien');
  const stock = JSON.stringify(c().prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(u)); enter(u, 'n1'); assert.strictEqual(gems(u), 99); assert.deepStrictEqual(solve(u, 'n1').reward, []); assert.strictEqual(JSON.stringify(c().prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(u)), stock);
});

test('grille commencée avant la règle : elle se termine sans partie ni frais', () => {
  const u = newUser(); plays.updateSettings({ filons: { enabled: false } }); assert.strictEqual(plays.view(u, 'filons', clock), null); assert.strictEqual('plays' in filons.playerView(u), false);
  filons.save(u, { slot: 'n1', cells: filons.playerView(u).levels[0].cells.replace('.', '1'), rev: 0 }); plays.updateSettings({ filons: { enabled: true } });
  assert.strictEqual(filons.playerView(u).levels[0].playing, true); assert.ok(solve(u, 'n1').first); assert.strictEqual(rows(u, 'filons').length, 0); assert.strictEqual(plays.view(u, 'filons', clock).price, 0);
});

test('minuit à Bruxelles, hiver, été et changement d\'heure : retour du gratuit, un devis payant d\'hier ne coûte rien', () => {
  for (const [last, first] of [['2026-12-30T22:59:59Z', '2026-12-30T23:00:00Z'], ['2027-07-01T21:59:59Z', '2027-07-01T22:00:00Z']]) {
    const u = newUser(); clock = Date.parse(last) - 600_000; climb(u); clock = Date.parse(last); assert.deepStrictEqual([plays.view(u, 'tower', clock).price, plays.view(u, 'tower', clock).leftMs], [1, 1000]);
    const old = quote(u, 'tower'); clock = Date.parse(first); assert.strictEqual(plays.view(u, 'tower', clock).price, 0);
    assert.strictEqual(tower.start(u, { slot: 'e1', requestId: rid(), quote: old }).paid, null); assert.strictEqual(gems(u), 100);
  }
  assert.strictEqual(plays.view(1, 'tower', Date.parse('2027-03-27T23:00:00Z')).leftMs, 23 * 3_600_000, 'passage à l\'heure d\'été'); assert.strictEqual(plays.view(1, 'tower', Date.parse('2027-10-30T22:00:00Z')).leftMs, 25 * 3_600_000);
});

test('défi du jour commencé avant minuit : il garde sa grille, se finit le lendemain, une récompense par jour', () => {
  const u = newUser(); clock = Date.parse('2026-12-30T22:50:00Z'); const slot = filons.playerView(u).daily.slot; enter(u, slot);   // lancé, aucun coup joué
  clock += 20 * 60_000; const v = filons.playerView(u); assert.notStrictEqual(v.daily.slot, slot); assert.deepStrictEqual([v.eve.slot, v.eve.playing, v.plays.price], [slot, true, 0]);
  assert.ok(solve(u, slot).first); assert.strictEqual(filons.playerView(u).eve, null); err(() => filons.start(u, { slot, requestId: rid() }) && filons.start(u, { slot: 'j-2026-12-29', requestId: rid() }), 'day_over');
  enter(u, v.daily.slot); assert.strictEqual(filons.playerView(u).daily.playing, true);
});

test('Tour : partie arrêtée à l\'objectif, abandon compté, récompense unique même en payant', () => {
  const u = newUser(), target = Core.STAGES[0].target, won = climb(u, 'e1', target + 6); assert.deepStrictEqual([won.status, won.score, won.first], ['won', target, true]);
  const a = tower.start(u, { slot: 'e1', requestId: rid(), quote: quote(u, 'tower') }).started; tower.quit(u, { id: a.id }); assert.strictEqual(plays.view(u, 'tower', clock).price, 2, 'abandon compté'); assert.strictEqual(gems(u), 99);
  const again = climb(u, 'e1', target); assert.deepStrictEqual([again.status, again.first, again.reward], ['won', false, []]); assert.strictEqual(gems(u), 97);
});

test('Survie : gratuite puis en gemmes, en plus de l\'énergie ; refus sans énergie = aucun débit ; reprise sans frais ; palier du jour une fois', () => {
  const u = newUser(), d = digling(u), go = () => survival.start(u, { creatureUuid: d, requestId: rid(), quote: quote(u, 'survival') }), energy = () => c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(d).stamina;
  assert.strictEqual(survival.playerView(u).plays.price, 0); go(); assert.ok(energy() < 100); const run = survival.playerView(u).run; assert.ok(run); err(go, 'run_active'); assert.strictEqual(rows(u, 'survival').length, 1);
  survival.end(u, { runUuid: run.uuid }); c().prepare('UPDATE creatures SET stamina = 0, stamina_ms = ? WHERE uuid = ?').run(clock, d);
  assert.throws(go); assert.strictEqual(gems(u), 100); assert.strictEqual(rows(u, 'survival').length, 1);
  c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = ? WHERE uuid = ?').run(clock, d); assert.deepStrictEqual(go().paid.cost, { gems: 1 }); assert.strictEqual(gems(u), 99);
  const tier = survival.settings().tiers[0].wave, pay = () => { const r = c().prepare("SELECT * FROM survival_runs WHERE user_id = ? AND status = 'active'").get(u), s = JSON.parse(r.state); s.cleared = tier; c().prepare('UPDATE survival_runs SET state = ?, waves = ? WHERE id = ?').run(JSON.stringify(s), tier, r.id); survival.end(u, { runUuid: r.uuid }); return survival.playerView(u).last.tiers; };
  assert.deepStrictEqual(pay(), [tier]); c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = ? WHERE uuid = ?').run(clock, d); go(); assert.deepStrictEqual(pay(), [], 'payer ne redonne pas le palier du jour');
});

test('registre de gemmes actif : débité une fois, solde insuffisant refusé', () => {
  const u = newUser(3); ledger.setMode('observe'); ledger.observeSave(u, save(u), { revision: db.getUserSave(u).version, nowMs: clock, values: {} });
  climb(u); climb(u); const e = c().prepare("SELECT * FROM gem_ledger WHERE user_id = ? AND reason = 'challenge'").all(u); assert.deepStrictEqual(e.map(x => [x.delta, x.balance_after]), [[-1, 2]]); assert.strictEqual(gems(u), 2);
  c().prepare('UPDATE gem_accounts SET balance = 1 WHERE user_id = ?').run(u); err(() => climb(u), 'no_gems'); assert.strictEqual(gems(u), 2); ledger.setMode('off');
});

test('réglages : bornes, version, règle coupée ; remise à zéro sans rendre de gemme', () => {
  for (const bad of [{ tower: { free: 0 } }, { tower: { max: 21 } }, { tower: { mult: 1.5 } }, { tower: { enabled: 'oui' } }, { tower: { free: 9 } }, { inconnue: {} }, { tower: { max: 20, base: 50, mult: 4 } }]) err(() => plays.updateSettings(bad), 'bad_setting');
  assert.strictEqual(plays.updateSettings({ tower: { max: 8 } }).changed, false);
  const u = newUser(100, 'recette260'); climb(u); climb(u); assert.strictEqual(plays.view(u, 'tower').price, plays.view(u, 'tower').price);
  c().prepare('DROP TRIGGER trg_challenge_plays_frozen').run(); c().prepare('UPDATE challenge_plays SET day = ? WHERE user_id = ?').run(filons.dayOf(Date.now()), u); plays.init();
  assert.strictEqual(plays.view(u, 'tower').price, 2); assert.deepStrictEqual(plays.resetToday({ username: 'recette260', discipline: 'tower' }), { reset: 2 }); assert.strictEqual(plays.view(u, 'tower').price, 0); assert.strictEqual(gems(u), 99); assert.strictEqual(rows(u, 'tower').length, 2);
  err(() => plays.resetToday({ username: 'personne', discipline: 'tower' }), 'not_found'); err(() => plays.resetToday({ username: 'recette260', discipline: 'x' }), 'bad_setting');
  const a = plays.adminView(); assert.deepStrictEqual(a.disciplines[0].prices, [0, 1, 2, 4, 8, 16, 32, 64]); assert.ok(a.recent.some(r => r.username === 'recette260' && r.voided));
});

test('page Épreuves : prochaine partie de chaque mode, le même compteur que sa fenêtre', () => {
  const u = newUser(); clock = Date.now(); climb(u); const by = Object.fromEntries(challenges.available(u).map(m => [m.id, m.plays])); assert.deepStrictEqual([by.tower.price, by.filons.price, by.galleries.price, by.survival.price], [1, 0, 0, 0]);
});

test('essai isolé : gratuit, 1, 2, 4, solde trop court, minuit, une récompense simulée ; aucune table réelle écrite (compte standard et lody)', () => {
  assert.strictEqual(T.applyOpening().done.plays_trial, 'test'); assert.strictEqual(T.applyOpening(), null);
  for (const u of [newUser(5), newUser(5, 'lody')]) {
    const before = fingerprint(), run = (k, b = {}) => T.trial.run(k, u, { requestId: rid(), ...b }), v = () => T.view(u), paid = [];
    for (let i = 0; i < 4; i++) { paid.push(v().plays.price); run('start', { quote: v().plays.quote }); err(() => run('start'), 'busy'); assert.strictEqual(v().run.n, i + 1); run('finish', { won: i > 0 }); assert.strictEqual(v().last.first, i === 1); }
    assert.deepStrictEqual(paid, [0, 1, 2, 4]); assert.deepStrictEqual([v().stock.gems, v().plays.price], [0, 8]); err(() => run('start', { quote: v().plays.quote }), 'no_gems'); err(() => run('start'), 'price_changed');
    run('midnight'); assert.deepStrictEqual([v().day, v().plays.price], [2, 0]); run('start'); run('finish', { won: false }); run('reset'); assert.deepStrictEqual([v().day, v().stock.gems], [1, 7]);
    assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écran : cinq langues complètes, prix courts, pas de jargon ; chaque épreuve annonce la règle', () => {
  const pub = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
  const keys = Object.keys(UI._txt.fr).sort(); for (const [l, t] of Object.entries(UI._txt)) { assert.deepStrictEqual(Object.keys(t).sort(), keys, l); for (const k of keys) { assert.deepStrictEqual((t[k].match(/\{\w+\}/g) || []).sort(), (UI._txt.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); assert.ok(!/\bb[êe]ta\b|quota|session/i.test(t[k]), t[k]); } }
  assert.deepStrictEqual([UI.price(null), UI.price({ price: 0 }), UI.price({ price: 4 }), UI.price({ price: null }), UI.tag(undefined)], ['', 'Gratuit', '4\u00a0💎', 'Demain', '']);
  assert.strictEqual(T.view(newUser()).trial, true); assert.ok(pub('js/plays.js').includes('read: d => (d.trial === true ? d : d.trial)'), 'la lecture de l\'essai rend la vue elle-même');
  const r = UI.rules(plays.offer(0, plays.DEFAULTS, 'j', NOON)); assert.strictEqual(r.length, 2); assert.ok(r[1].includes('1, 2, 4, 8…'));
  const html = pub('index.html'); assert.ok(html.indexOf('js/plays.js') > 0 && html.indexOf('js/plays.js') < html.indexOf('js/challenges.js'));
  for (const f of ['js/tower.js', 'js/survival.js', 'js/logicGame.js']) { assert.ok(pub(f).includes('P.rules(') && pub(f).includes('P.ask('), f); assert.ok(!/illimité|unlimited|onbeperkt|ilimitad|illimitat/i.test(pub(f)), f); }
});
