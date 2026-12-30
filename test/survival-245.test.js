/**
 * #245 — Épreuve des profondeurs (Survie) : règles pures (PV, recharge et usages conservés, choix, gardien, difficulté, série toujours finie), épreuve réelle
 * (stamina une fois, tour rejoué ou périmé, reprise, une seule à la fois, occupation du Digling), seuils du jour et premières victoires payés une fois,
 * record, historique XP, réglages, ouverture unique ; grottes inchangées ; essai isolé (base ENTIÈRE comparée, compte standard et lody) ; langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-survival-245-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const caves     = require('../server/wildCave');
const seals     = require('../server/seals');
const training  = require('../server/training');
const S         = require('../server/survival');
const T         = require('../server/survivalTrial');
const Core      = require('../server/survivalCore');
const Combat    = require('../server/wildCaveCombat');
const Stats     = require('../server/diglingStats');
const { DEFAULTS, FAUNA } = require('../server/survivalData');
const audit     = require('../scripts/beta-flags-audit');
const DigSurvival = require('../public/js/survival');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-29T12:00:00Z'), seq = 0, lody, other;

function newUser(name = `s245_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
const STATS = { hp: 80, atk: 11, def: 10, shield: 8, speed: 12 }, STRONG = { hp: 400, atk: 60, def: 45, shield: 20, speed: 30 };
function digling(uid, { speciesId = 'mousselin', level = 1, stats = STATS } = {}) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', ?, ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, speciesId, n, uid, uid, uuid);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0, ?)")
    .run(uuid, egg, speciesId, n, uid, uid, JSON.stringify(stats), level);
  return uuid;
}
const row = u => c().prepare('SELECT * FROM survival_runs WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(u);
const begin = (u, creatureUuid, requestId = rid()) => { S.start(u, { creatureUuid, requestId }); return S.playerView(u).run; };
const stock = (u, k) => c().prepare('SELECT qty n FROM inventory_stock WHERE user_id = ? AND item = ?').get(u, k)?.n ?? 0;
/** Joue une étape de l'épreuve en cours comme un joueur attentif. */
function step(u, choice = 'heal') {
  const r = row(u), run = JSON.parse(r.state), me = JSON.parse(r.params).me;
  if (run.phase === 'fight') return S.turn(u, { runUuid: r.uuid, wave: run.wave, turn: run.combat.turn, action: Core.reads(run.combat, me, run.foe) });
  return S.next(u, { runUuid: r.uuid, wave: run.wave, choice: run.phase === 'choice' ? choice : null });
}
/** Gagne `n` vagues puis termine l'épreuve. */
function reach(u, uuid, n) {
  begin(u, uuid);
  for (let i = 0; i < 3000 && row(u).status === 'active' && row(u).waves < n; i++) step(u);
  if (row(u).status === 'active') S.end(u, { runUuid: row(u).uuid });
  assert.strictEqual(row(u).waves, n); return S.playerView(u).last;
}
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'survival_trial'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('./helpers/free-plays')(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); creatures.init(); explore.init(); training.init?.(); require('../server/iconStudio').init(); seals.init(); caves.init(); S.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  for (const k of ['inventory', 'village', 'creatures', 'seals', 'training']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 245' });
  S._setNow(() => clock); caves._setNow(() => clock); seals._setNow(() => clock); lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => { for (const m of [S, caves, seals]) m._setNow(null); });

test('ouverture : fermé par défaut, bêta réelle et essai une seule fois ; un OFF du panel n\'est jamais rejoué', () => {
  assert.strictEqual(S.playerView(lody), null); err(() => S.start(lody, { requestId: rid() }), 'preview_off');
  assert.deepStrictEqual(S.applyOpening().done, { survival: 'public' }); assert.strictEqual(S.applyOpening(), null); assert.ok(T.applyOpening());
  assert.ok(S.open(lody) && S.open(other)); assert.strictEqual(previews.settings('survival_trial').mode, 'test');
  previews.updateSettings('survival', { mode: 'off' }); assert.strictEqual(S.applyOpening(), null); assert.strictEqual(S.playerView(other), null);
  previews.updateSettings('survival', { mode: 'public', go: 'GO', note: 'test 245' });
  assert.ok(!JSON.stringify(audit.EXCEPTIONS).includes('survival'));
});

test('règles : PV, recharge et usages conservés ; un choix toutes les 3 vagues ; bouclier de choix valable une vague ; gardien toutes les 5', () => {
  const R = Core.RULES, me = Core.fighter({ stats: STATS, level: 4, ability: { id: 'x', cooldown: 6, uses: 2, heal: 25 } });
  assert.strictEqual(me.hp, Math.round(80 * 1.09)); assert.strictEqual(me.def, STATS.def);
  let run = Core.begin(me); const seen = [];
  for (let i = 0; i < 500 && run.phase !== 'over' && run.cleared < 6; i++) {
    if (run.phase === 'fight') {
      const was = run, r = Core.act(run, Core.reads(run.combat, me, run.foe), me); run = r.run;
      if (r.won) { seen.push(run.phase); assert.strictEqual(run.cleared, was.wave); assert.strictEqual(run.wave, was.wave); }
    } else {
      const c0 = run.combat, wanted = run.phase === 'choice';
      assert.throws(() => Core.next(run, wanted ? null : 'heal', me));
      const n = Core.next(run, wanted ? 'shield' : null, me), b = Core.boons(me);
      assert.strictEqual(n.combat.hp, c0.hp, 'aucun soin caché'); assert.strictEqual(n.combat.cooldown, c0.cooldown, 'recharge conservée'); assert.deepStrictEqual(n.combat.uses, c0.uses, 'usages conservés');
      assert.strictEqual(n.combat.shield, c0.shield + (wanted ? b.shield : 0)); assert.ok(n.combat.shield <= n.own + b.shield);
      if (wanted) { const h = Core.next(run, 'heal', me); assert.strictEqual(h.combat.hp, Math.min(me.hp, c0.hp + b.heal)); }
      run = n;
    }
  }
  assert.strictEqual(seen[2], 'choice'); assert.deepStrictEqual(seen.slice(0, 2), ['next', 'next']);
  assert.ok(Core.isBoss(5) && Core.isBoss(10) && !Core.isBoss(6)); assert.ok(Core.foeOf(5).hp > Core.foeOf(6).hp);
  for (let w = 1; w < 60; w++) if (!Core.isBoss(w) && !Core.isBoss(w + 1)) for (const k of Core.STATS) assert.ok(Core.foeOf(w + 1)[k] >= Core.foeOf(w)[k], `${k} ${w}`);
  for (let w = 1; w < 30; w++) assert.notStrictEqual(Core.foeOf(w, R, FAUNA).speciesId, Core.foeOf(w + 1, R, FAUNA).speciesId);
});

test('calibrage : un débutant voit la vague 3, un Digling de niveau 10 va plus loin, personne ne joue sans fin', () => {
  const far = (stats, level, action) => { const me = Core.fighter({ stats, level }); let run = Core.begin(me), turns = 0; while (run.phase !== 'over') { assert.ok(++turns < 2000); run = run.phase === 'fight' ? Core.act(run, action(run, me), me).run : Core.next(run, run.phase === 'choice' ? 'heal' : null, me); } return run.cleared; };
  const read = (r, me) => Core.reads(r.combat, me, r.foe), mash = () => 'attack';
  const low = far(STATS, 1, read), high = far(STATS, 10, read);
  assert.ok(low >= 4 && low <= 12, `niveau 1 : ${low}`); assert.ok(high > low, `${high} > ${low}`); assert.ok(far(STATS, 1, mash) <= low); assert.ok(far(STRONG, 10, read) < 100, 'même un Digling hors norme finit par tomber');
});

test('épreuve : stamina une fois, clé rejouée, une seule à la fois, tour ou vague périmés, reprise exacte', () => {
  const u = newUser(), d = digling(u), d2 = digling(u, { speciesId: 'karsto' }), key = rid();
  err(() => S.start(u, { creatureUuid: d, requestId: '!' }), 'bad_request_id'); err(() => S.start(u, { creatureUuid: digling(other), requestId: rid() }), 'not_found');
  const v = begin(u, d, key), sta = c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(d).stamina; assert.strictEqual(sta, 85);
  assert.strictEqual(S.start(u, { creatureUuid: d, requestId: key }).duplicate, true); err(() => S.start(u, { creatureUuid: d2, requestId: rid() }), 'run_active');
  assert.strictEqual(c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(d).stamina, 85); assert.strictEqual(c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(d2).stamina, 100);
  const go = { runUuid: v.uuid, wave: 1, turn: v.battle.turn, action: 'attack' };
  err(() => S.turn(other, go), 'no_run'); err(() => S.turn(u, { ...go, action: 'fuir' }), 'bad_action'); err(() => S.turn(u, { ...go, wave: 2 }), 'stale'); err(() => S.next(u, { runUuid: v.uuid, wave: 1 }), 'stale');
  S.turn(u, go); err(() => S.turn(u, go), 'stale');                                       // double clic, second appareil
  assert.deepStrictEqual(S.playerView(u).run, S.playerView(u).run); const kept = S.playerView(u).run; clock += 26 * 3600_000;
  assert.deepStrictEqual(S.playerView(u).run, kept, 'suspendue sans limite ni pénalité'); assert.strictEqual(c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(d).stamina, 85);
  while (JSON.parse(row(u).state).phase === 'fight' && row(u).status === 'active') { const r = row(u), x = JSON.parse(r.state); S.turn(u, { runUuid: r.uuid, wave: x.wave, turn: x.combat.turn, action: x.combat.cooldown ? 'attack' : 'skill' }); }
  const m = S.playerView(u).run; assert.strictEqual(m.phase, 'next'); assert.strictEqual(m.cleared, 1); assert.strictEqual(m.battle, null); assert.ok(m.danger >= 1 && m.danger <= 4);
  err(() => S.next(u, { runUuid: m.uuid, wave: 1, choice: 'heal' }), 'bad_choice'); S.next(u, { runUuid: m.uuid, wave: 1 }); err(() => S.next(u, { runUuid: m.uuid, wave: 1 }), 'stale');
  assert.strictEqual(S.playerView(u).run.me.left, m.me.left); S.end(u, { runUuid: m.uuid }); err(() => S.end(u, { runUuid: m.uuid }), 'stale'); assert.strictEqual(S.playerView(u).last.end, 'left');
  assert.throws(() => c().prepare('UPDATE survival_runs SET waves = 50 WHERE uuid = ?').run(m.uuid)); assert.throws(() => c().prepare('DELETE FROM survival_runs').run());
});

test('compétence en recharge refusée sans rien jouer', () => {
  const u = newUser(), v = begin(u, digling(u, { stats: { ...STRONG, atk: 5 } })), x = row(u); assert.ok(v.battle.cooldown > 0);
  err(() => S.turn(u, { runUuid: v.uuid, wave: 1, turn: JSON.parse(x.state).combat.turn, action: 'skill' }), 'cooldown'); assert.deepStrictEqual(row(u), x);
});

test('occupation : ni expédition, ni grotte, ni camp, ni sceau pendant l\'épreuve ; libéré ensuite, ou dès que le mode est fermé', () => {
  const u = newUser(), d = digling(u); assert.strictEqual(explore.restOf(d, 15, clock).state, 'ready'); begin(u, d);
  assert.strictEqual(explore.inCave(d), true); assert.strictEqual(explore.restOf(d, 15, clock).state, 'fighting'); err(() => explore.spendForCave(d, 5, clock), 'in_cave');
  assert.strictEqual(S.playerView(u).fighters[0].state, 'fighting');
  previews.updateSettings('survival', { mode: 'off' }); assert.strictEqual(explore.inCave(d), false); assert.strictEqual(row(u).status, 'active', 'épreuve conservée');
  previews.updateSettings('survival', { mode: 'public', go: 'GO', note: 'test 245' }); assert.strictEqual(explore.inCave(d), true);
  S.end(u, { runUuid: row(u).uuid }); assert.strictEqual(explore.inCave(d), false); assert.strictEqual(S.playerView(u).fighters.length, 1, 'aucun Digling perdu');
  c().prepare('UPDATE creatures SET stamina = 10, stamina_ms = ? WHERE uuid = ?').run(clock, d); assert.throws(() => S.start(u, { creatureUuid: d, requestId: rid() })); assert.strictEqual(S.playerView(u).run, null);
  const u2 = newUser(), d2 = digling(u2); begin(u2, d2); assert.strictEqual(S.cancelFor(d2), 1); assert.strictEqual(row(u2).status, 'cancelled'); assert.strictEqual(S.playerView(u2).run, null);
});

test('seuils du jour : XP et ressources une fois par compte et par jour de Bruxelles, quel que soit le Digling ; historique « Survie — vague N »', () => {
  const u = newUser(), d = digling(u, { stats: STRONG }), e = digling(u, { stats: STRONG, speciesId: 'karsto' }), save = db.getUserSave(u).data; clock = Date.parse('2026-12-30T21:00:00Z');
  const a = reach(u, d, 5); assert.deepStrictEqual(a.tiers, [3, 5]); assert.strictEqual(a.gain.xp, 5); assert.strictEqual(a.isRecord, true); assert.strictEqual(stock(u, 'bois'), 2); assert.strictEqual(stock(u, 'herbes'), 2);
  const b = reach(u, e, 6); assert.deepStrictEqual(b.tiers, []); assert.strictEqual(b.gain, null); assert.deepStrictEqual(b.items, []); assert.strictEqual(b.record, 6); assert.strictEqual(stock(u, 'bois'), 2);
  const h = reach(u, e, 10); assert.deepStrictEqual(h.tiers, [10]); assert.strictEqual(h.gain.xp, 4);
  clock = Date.parse('2026-12-30T22:59:00Z'); assert.deepStrictEqual(reach(u, d, 3).tiers, [], 'encore le 30 à Bruxelles'); clock = Date.parse('2026-12-30T23:01:00Z');
  const n = reach(u, d, 3); assert.deepStrictEqual(n.tiers, [3], 'nouveau jour'); assert.strictEqual(n.isRecord, false); assert.strictEqual(S.playerView(u).best.waves, 10); assert.strictEqual(S.playerView(u).history.length, 5);
  assert.strictEqual(c().prepare("SELECT COALESCE(SUM(xp), 0) n FROM creature_xp_log WHERE creature_uuid IN (?, ?)").get(d, e).n, 11);
  const hist = JSON.stringify(training.history(u, d)); assert.match(hist, /Survie — vague 5/); assert.match(hist, /Survival — wave 3/);
  assert.strictEqual(db.getUserSave(u).data, save, 'ni pièce, ni gemme'); assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ?').get(u).n, 2, 'aucun œuf');
  assert.throws(() => c().prepare('DELETE FROM survival_tiers').run());
});

test('transaction : si le versement échoue, rien n\'est écrit et l\'épreuve continue', () => {
  const u = newUser(), d = digling(u, { stats: STRONG }), real = monuments.adjustStock; begin(u, d); while (row(u).waves < 3) step(u);
  const was = row(u); monuments.adjustStock = () => { throw new Error('panne'); };
  try { assert.throws(() => S.end(u, { runUuid: was.uuid }), /panne/); } finally { monuments.adjustStock = real; }
  assert.deepStrictEqual(row(u), was); assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM survival_tiers WHERE user_id = ?').get(u).n, 0);
  S.end(u, { runUuid: was.uuid }); assert.deepStrictEqual(S.playerView(u).last.tiers, [3]);
});

test('premières victoires : un sceau par palier et par compte, sur preuve du record ; sceaux fermés = lot dû, versé une fois à la réouverture', () => {
  const owned = u => c().prepare("SELECT COUNT(*) n FROM seal_ledger WHERE user_id = ? AND kind = 'survival'").get(u).n;
  const u = newUser(), d = digling(u, { stats: STRONG }); clock += 3600_000;
  assert.deepStrictEqual(reach(u, d, 4).seals, []); assert.deepStrictEqual(reach(u, d, 5).seals.map(s => [s.wave, s.sealId, s.rarity]), [[5, 'frappe_fissurante', 'commun']]); assert.deepStrictEqual(reach(u, d, 5).seals, []);
  previews.updateSettings('seals', { mode: 'off' }); assert.deepStrictEqual(reach(u, d, 10).seals, []); assert.strictEqual(S.playerView(u).firsts[1].done, false);
  previews.updateSettings('seals', { mode: 'public', go: 'GO', note: 'test 245' }); begin(u, d); assert.strictEqual(S.playerView(u).firsts[1].done, true); S.end(u, { runUuid: row(u).uuid });
  assert.strictEqual(owned(u), 2); assert.throws(() => c().prepare('DELETE FROM survival_firsts').run());
});

test('réglages : bornes, séries croissantes, versions ; une épreuve en cours garde son barème', () => {
  for (const bad of [{ staminaCost: -1 }, { rules: { zzz: 1 } }, { rules: { foe: { hp: [30, 0] } } }, { rules: { boss: { hp: 9 } } }, { tiers: [{ wave: 5, xp: 1 }, { wave: 5, xp: 1 }] }, { tiers: [{ wave: 3, xp: 1, items: { gemmes: 5 } }] }, { tiers: [{ wave: 3, xp: 999 }] }, { firsts: [{ wave: 5, sealId: 'zzz' }] }]) err(() => S.updateSettings(bad), 'bad_setting');
  assert.strictEqual(S.updateSettings({}).changed, false); const u = newUser(), v = begin(u, digling(u)), hp = v.battle.foe.hp, ver = S.settings().version;
  assert.strictEqual(S.updateSettings({ staminaCost: 10, rules: { foe: { hp: [60, 5] } } }).changed, true); assert.strictEqual(S.settings().version, ver + 1); assert.strictEqual(S.playerView(u).run.battle.foe.hp, hp);
  S.end(u, { runUuid: v.uuid }); assert.strictEqual(begin(u, digling(u)).battle.foe.hp, 60); S.updateSettings(DEFAULTS); assert.deepStrictEqual(S.settings().tiers, DEFAULTS.tiers);
  const a = S.adminView(); assert.ok(a.stats.runs > 5 && a.recent.length && a.seals.length === 24);
});

test('grottes inchangées : même moteur, mêmes forces, aucun bonus de niveau de la Survie', () => {
  const u = newUser(), d = digling(u, { level: 9 }); assert.deepStrictEqual(caves.fighterOf(d).stats, Stats.effective({ birth: STATS, level: 9, sp: creatures.speciesView('mousselin', true) }), 'formule commune (#254), sans levelPct');
  const run = begin(u, digling(u, { level: 9 })); assert.strictEqual(run.battle.me.hp, caves.fighterOf(d).stats.hp, 'Survie : pas de double progression'); S.end(u, { runUuid: run.uuid });
  const foe = { hp: 40, atk: 9, def: 8, shield: 0, speed: 8, pattern: ['strike', 'gather', 'smash'] }, me = { ...STATS, typeId: null };
  assert.strictEqual(Combat.begin(me, foe).hp, 80); assert.strictEqual(S.settings().staminaCost, 15); assert.ok(!('levelPct' in Combat));
});

const run = (a, u, body = {}) => T.trial.run(a, u, { requestId: rid(), ...body });
test('essai : Digling prêté, vagues, choix, défaite, record et récompense simulée, rejouer ; base entière inchangée (compte standard et lody)', () => {
  for (const u of [other, lody]) {
    run('reset', u); const before = fingerprint(); let turns = 0, choices = 0; run('start', u); assert.throws(() => run('start', u));
    const v0 = T.view(u).run; assert.throws(() => run('turn', u, { runUuid: v0.uuid, wave: 3, turn: 1, action: 'attack' }));
    while (T.view(u).run) {
      const r = T.view(u).run, k = { runUuid: r.uuid, wave: r.wave };
      if (r.phase !== 'fight') { choices += r.phase === 'choice'; run('next', u, { ...k, choice: r.phase === 'choice' ? 'heal' : null }); } else { assert.ok(++turns < 60); run('turn', u, { ...k, turn: r.battle.turn, action: r.battle.forecast.intent === 'smash' ? 'guard' : r.battle.cooldown ? 'attack' : 'skill' }); }
    }
    const v = T.view(u); assert.strictEqual(v.last.end, 'lost'); assert.ok(v.last.waves >= 3 && choices >= 1 && v.last.isRecord && v.last.gain.xp > 0 && v.best.waves === v.last.waves);
    run('start', u); run('end', u, { runUuid: T.view(u).run.uuid, wave: 1 }); assert.deepStrictEqual(T.view(u).last.tiers, []); assert.strictEqual(T.view(u).best.waves, v.best.waves);
    assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écrans : mêmes textes dans les cinq langues, aucun mot de bêta, image du décor, script chargé', () => {
  const X = DigSurvival._txt, keys = Object.keys(X.fr);
  for (const l of ['en', 'nl', 'es', 'it']) assert.deepStrictEqual(Object.keys(X[l]), keys, l);
  for (const l of Object.keys(X)) for (const k of keys) { assert.ok(!/\bb[êe]ta\b|pilote/i.test(X[l][k]), k); assert.deepStrictEqual((X[l][k].match(/\{\w+\}/g) || []).sort(), (X.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); }
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.indexOf('js/survival.js') > html.indexOf('js/challenges.js')); assert.ok(fs.statSync(path.join(PUB, 'assets/creatures/caves/v4/profondeurs.webp')).size < 80_000);
});
