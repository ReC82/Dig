/**
 * #168 — Œuf exclusif Niviko offert à la connexion (Noël 2026), incubation obligatoire et expéditions hivernales.
 *
 * Modules sur base temporaire : décision unique (fiche publiée avec ses visuels IA, édition Noël 2026 active, cadeau activé,
 * jamais rejouée) ; fenêtre Europe/Brussels 25/12 00:00 → 01/01 00:00 (bornes exactes) ; une seule attribution par compte
 * (clé unique, cache vidé, fenêtre déplacée) ; invité/compte inconnu exclus ; interrupteur OFF sans retrait ; réconciliation
 * rétroactive seulement avec une trace serveur DANS la fenêtre ; œuf secret jusqu'à l'éclosion, incubation #157 (48 h,
 * soin 24 h), éclosion + numéro public, bestiaire daté ; expéditions « givre » réservées à Niviko éclos (2 destinations,
 * 1 unité, 2 par jour de Bruxelles, une à la fois, butin réel unique, OFF sans perte) ; ressources exclusives (ni revente,
 * ni zones normales) et visibles dans l'inventaire.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-holiday-168-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');

const H = 3_600_000, MIN = 60_000;
const START = Date.parse('2026-12-24T23:00:00.000Z'), END = Date.parse('2026-12-31T23:00:00.000Z');
const IN = START + 10 * H;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realStock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };
const realNow = Date.now;
let offset = 0;
const setNow = ms => { offset = ms - realNow(); Date.now = () => realNow() + offset; };
let seq = 0;
function newUser(name = `hol168_${++seq}`) {
  return Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
}
function withSave(u) {
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
const holidayEggs = uid => db.getDb().prepare("SELECT * FROM creature_eggs WHERE scope = 'real' AND owner_id = ? AND edition_id = 'noel_2026'").all(uid);
const grant = (uid, nowMs = IN, extra = {}) => creatures.processHoliday(uid, { nowMs, trigger: 'test', ...extra });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init();
  assert.strictEqual(newUser('lody'), 1);
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #168' });
  creatures.applyIncubator157();
});
test.after(() => { Date.now = realNow; });

test('avant la décision : espèce et édition en brouillon, cadeau OFF, rien n\'est donné', () => {
  const e = creatures.editions().find(x => x.id === 'noel_2026');
  assert.deepStrictEqual([e.speciesId, e.status, e.channels.event.quota, e.channels.mining.quota, e.minDepth], ['givrelutin', 'draft', 1_000_000, 0, 0]);
  const sp = creatures.species().find(x => x.id === 'givrelutin');
  assert.deepStrictEqual([sp.typeId, sp.rarity, sp.catalogStatus, sp.incubation.durationHours, sp.incubation.careIntervalHours], ['cristal', 'epique', 'draft', 2, 24]);   // #168 (25/12) : 2 h
  assert.strictEqual(creatures.settings().holiday.enabled, false);
  assert.strictEqual(grant(newUser()), null);
});

test('fenêtre par défaut = 25/12/2026 00:00 → 01/01/2027 00:00 à Bruxelles (31/12 entier)', () => {
  const s = creatures.settings().holiday;
  const fmt = ms => new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  assert.strictEqual(fmt(Date.parse(s.startsAt)), fmt(Date.UTC(2026, 11, 24, 23, 0)));
  assert.match(fmt(Date.parse(s.startsAt)), /25\/12\/2026.*00:00/);
  assert.match(fmt(Date.parse(s.endsAt)), /01\/01\/2027.*00:00/);
  assert.match(fmt(Date.parse(s.endsAt) - 1), /31\/12\/2026.*23:59/);
});

test('décision #168 unique : visuels IA importés, fiche publiée, édition active, cadeau ON ; jamais rejouée', () => {
  const others = Object.fromEntries(creatures.editions().filter(e => e.id !== 'noel_2026').map(e => [e.id, [e.status, e.issued]]));
  const r = creatures.applyHoliday168();
  assert.ok(r && r.id === creatures.HOLIDAY_168.id, JSON.stringify(r));
  assert.strictEqual(r.done.species, 'publiée (visuels définitifs)');
  const sp = creatures.species().find(x => x.id === 'givrelutin');
  assert.match(sp.published.image, /^\/media\/icons\/edba2ebba5479b83\.webp$/);
  assert.match(sp.published.eggImage, /^\/media\/icons\/5f6208d3d005ab9b\.webp$/);
  assert.strictEqual(sp.published.talents.exploration.id, 'expedition_hivernale');
  assert.strictEqual(creatures.editions().find(x => x.id === 'noel_2026').status, 'active');
  assert.strictEqual(creatures.settings().holiday.enabled, true);
  assert.deepStrictEqual(Object.fromEntries(creatures.editions().filter(e => e.id !== 'noel_2026').map(e => [e.id, [e.status, e.issued]])), others, 'autres éditions intactes');
  assert.strictEqual(creatures.applyHoliday168(), null, 'déjà appliquée');
});

test('bornes : 24/12 23:59:59 (Bruxelles) refusé, 25/12 00:00 accepté, 31/12 23:59:59 accepté, 01/01 00:00 refusé', () => {
  const a = newUser(), b = newUser(), c = newUser(), d = newUser();
  assert.strictEqual(grant(a, START - 1000), null);
  assert.ok(grant(b, START));
  assert.ok(grant(c, END - 1000));
  assert.strictEqual(grant(d, END), null);
  assert.strictEqual(grant(d, END + 3 * 24 * H), null, 'après la clôture : plus aucune attribution');
  assert.deepStrictEqual([a, b, c, d].map(u => holidayEggs(u).length), [0, 1, 1, 0]);
  assert.ok(grant(a, IN), 'pas de pénalité : le même compte reçoit son œuf en revenant pendant la fenêtre');
});

test('une seule attribution par compte : multi-appareils, cache vidé, redémarrage, fenêtre déplacée', () => {
  const u = newUser();
  const g = grant(u);
  assert.ok(g && g.holiday && g.editionId === 'noel_2026');
  assert.strictEqual(grant(u), null);
  creatures._resetHolidayCache();
  assert.strictEqual(grant(u), null, 'redémarrage : la base fait foi');
  const again = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'noel_2026', channel: 'event', mintKey: `holiday2026:${u}` });
  assert.deepStrictEqual([again.duplicate, again.uuid], [true, g.uuid], 'clé d\'émission unique : même œuf rendu');
  creatures.updateSettings({ holiday: { startsAt: '2026-12-20T00:00:00Z', endsAt: '2027-01-05T00:00:00Z' } });
  creatures._resetHolidayCache();
  assert.strictEqual(grant(u), null, 'fenêtre déplacée : jamais un second œuf');
  creatures.updateSettings({ holiday: { startsAt: '2026-12-24T23:00:00.000Z', endsAt: '2026-12-31T23:00:00.000Z' } });
  const eggs = holidayEggs(u);
  assert.strictEqual(eggs.length, 1);
  assert.strictEqual(eggs[0].mint_key, `holiday2026:${u}`);
  assert.strictEqual(eggs[0].channel, 'event');
  assert.strictEqual(eggs[0].status, 'stored', 'un ŒUF (jamais le Digling directement)');
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM creatures WHERE owner_id = ?").get(u).n, 0);
  // Numéros d'œuf propres à l'édition, uniques et croissants
  const serials = db.getDb().prepare("SELECT serial FROM creature_eggs WHERE edition_id = 'noel_2026' ORDER BY serial").all().map(r => r.serial);
  assert.deepStrictEqual(serials, serials.map((_, i) => i + 1));
});

test('aucun crédit pour un invité ou un compte inconnu ; aucun prérequis (maison, profondeur, incubateur)', () => {
  assert.strictEqual(grant(987654), null);
  assert.strictEqual(grant(0), null);
  assert.strictEqual(grant(null), null);
  const u = newUser();   // compte neuf : ni sauvegarde, ni village, ni profondeur
  assert.ok(grant(u));
});

test('interrupteur d\'urgence OFF : plus d\'attribution, œufs déjà donnés conservés ; réactivation', () => {
  const kept = newUser();
  assert.ok(grant(kept));
  creatures.updateSettings({ holiday: { enabled: false } });
  const u = newUser();
  assert.strictEqual(grant(u), null);
  assert.strictEqual(creatures.reconcileHoliday({ nowMs: IN }).reason, 'off');
  assert.strictEqual(holidayEggs(kept).length, 1);
  assert.strictEqual(holidayEggs(kept)[0].retired_at, null);
  err(() => creatures.updateSettings({ holiday: { endsAt: '2026-12-01T00:00:00Z' } }), 'bad_setting');
  creatures.updateSettings({ holiday: { enabled: true } });
  assert.ok(grant(u));
  // La décision n'est jamais rejouée après un réglage du panel
  assert.strictEqual(creatures.applyHoliday168(), null);
});

test('rétroactivité : seulement avec une trace serveur DANS la fenêtre (sauvegarde, journal, connexion du jour)', () => {
  const sql = db.getDb();
  const bySave = newUser(), byEvent = newUser(), byDaily = newUser(), before = newUser(), none = newUser();
  sql.prepare("INSERT INTO user_saves (user_id, data, saved_at) VALUES (?, '{}', '2026-12-25 08:30:00')").run(bySave);
  sql.prepare("INSERT INTO user_saves (user_id, data, saved_at) VALUES (?, '{}', '2026-12-24 22:59:00')").run(before);   // 23:59 le 24 à Bruxelles
  sql.prepare("INSERT INTO user_events (user_id, event_type, created_at) VALUES (?, 'rage_milestone', '2026-12-25 09:32:39')").run(byEvent);
  try { require('../server/dailyLogin').init(); } catch (_) { /* table créée ailleurs */ }
  sql.prepare("INSERT INTO daily_login_claims (user_id, claim_date, streak_day, cycle, scale) VALUES (?, '2026-12-25', 1, 1, 'x')").run(byDaily);
  const r = creatures.reconcileHoliday({ nowMs: IN + H });
  assert.ok(r.granted >= 3, JSON.stringify(r));
  for (const u of [bySave, byEvent, byDaily]) {
    const e = holidayEggs(u);
    assert.strictEqual(e.length, 1, `compte ${u}`);
    const p = JSON.parse(e[0].provenance);
    assert.strictEqual(p.trigger, 'retro');
    assert.ok(Date.parse(p.evidence.at) >= START && Date.parse(p.evidence.at) < END, JSON.stringify(p.evidence));
  }
  assert.strictEqual(holidayEggs(before).length, 0, 'activité AVANT la fenêtre : rien');
  assert.strictEqual(holidayEggs(none).length, 0, 'aucune trace : rien (jamais « tous les comptes »)');
  assert.strictEqual(creatures.reconcileHoliday({ nowMs: IN + H }).granted, 0, 'idempotente');
  // Après la clôture : une éligibilité démontrée PENDANT la fenêtre reste réconciliable, une activité postérieure non
  const late = newUser(), after = newUser();
  sql.prepare("INSERT INTO user_saves (user_id, data, saved_at) VALUES (?, '{}', '2026-12-31 22:00:00')").run(late);
  sql.prepare("INSERT INTO user_saves (user_id, data, saved_at) VALUES (?, '{}', '2027-01-01 10:00:00')").run(after);
  creatures.reconcileHoliday({ nowMs: END + 2 * 24 * H });
  assert.strictEqual(holidayEggs(late).length, 1);
  assert.strictEqual(holidayEggs(after).length, 0);
  assert.ok(creatures.holidayStats().retro >= 4);
});

let gifted = null, giftedEgg = null;
test('vue joueur : œuf de Noël secret (libellé dédié, visuel publié), bestiaire avec source datée', () => {
  gifted = withSave(newUser('noel_joueur'));
  setNow(IN);
  const g = grant(gifted, IN);
  giftedEgg = g.uuid;
  const v = creatures.playerView(gifted, { nowMs: IN });
  const e = v.eggs.find(x => x.uuid === g.uuid);
  assert.ok(e && e.holiday && !e.seen && e.canIncubate, JSON.stringify(e));
  assert.deepStrictEqual(e.species, { id: null, icon: '🥚', hidden: true }, 'espèce secrète avant l\'éclosion');
  assert.match(e.eggImage, /5f6208d3d005ab9b/);
  assert.strictEqual(e.edition.cap, null, 'édition ouverte : numéro seul');
  assert.strictEqual(e.rules.durationHours, 2);
  assert.deepStrictEqual([v.holiday.live, v.holiday.received, v.holiday.eggUuid], [true, true, g.uuid]);
  const b = v.bestiary.species.find(x => x.sources.some(s => s.kind === 'holiday'));
  assert.ok(b && !b.discovered && !b.names && b.eggsHeld === 1, JSON.stringify(b));
  const src = b.sources.find(s => s.kind === 'holiday');
  assert.deepStrictEqual([src.startsAt, src.endsAt], ['2026-12-24T23:00:00.000Z', '2026-12-31T23:00:00.000Z']);
  assert.strictEqual(JSON.stringify(v.bestiary).includes('givrelutin'), false, 'aucune fuite de l\'espèce');
  assert.deepStrictEqual(creatures.markSeen(gifted, { eggUuid: g.uuid }), { seen: true, changed: true });
});

let creature = null;
test('incubation obligatoire (incubateur ÉVÉNEMENTIEL, charbon, soins 24 h, 2 h) puis éclosion et numéro public', () => {
  err(() => creatures.incubate(gifted, { eggUuid: giftedEgg, requestId: rid() }), 'event_incubator_required');
  village.buyLand(gifted, { requestId: rid() });
  village.build(gifted, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(gifted, { px: 4, py: 3, requestId: rid() });
  village.build(gifted, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  err(() => creatures.incubate(gifted, { eggUuid: giftedEgg, requestId: rid() }), 'event_incubator_required');   // #168 : ordinaire refusé
  village.buyParcel(gifted, { px: 2, py: 3, requestId: rid() });
  village.build(gifted, { type: 'incubateur_evenement', x: 8, y: 12, requestId: rid() });
  creatures.incubate(gifted, { eggUuid: giftedEgg, requestId: rid() });
  const inc = db.getDb().prepare("SELECT params FROM creature_incubations WHERE egg_uuid = ? AND status = 'active'").get(giftedEgg);
  const p = JSON.parse(inc.params);
  assert.deepStrictEqual([p.durationMs, p.careMs, p.careExpired, p.timeScale], [2 * H, 24 * H, 'pause', 1], 'paramètres normaux de l\'espèce, sans accélération');
  err(() => creatures.hatch(gifted, { eggUuid: giftedEgg, requestId: rid() }), 'not_ready');
  creatures.fuel(gifted, { eggUuid: giftedEgg, qty: 3, requestId: rid() });
  // Exploration impossible avant l'éclosion : aucune créature
  assert.strictEqual(creatures.playerView(gifted).creatures.length, 0);
  db.getDb().prepare("UPDATE creature_incubations SET progress_ms = ? WHERE egg_uuid = ? AND status = 'active'").run(2 * H, giftedEgg);
  const before = db.getDb().prepare('SELECT last FROM creature_public_counter WHERE id = 1').get().last;
  creature = creatures.hatch(gifted, { eggUuid: giftedEgg, requestId: rid() }).result.creature;
  assert.deepStrictEqual([creature.speciesId, creature.editionId, creature.rarity], ['givrelutin', 'noel_2026', 'epique']);
  assert.strictEqual(creature.publicNo, before + 1);
  const b = creatures.bestiary(gifted).species.find(x => x.id === 'givrelutin');
  assert.ok(b && b.discovered && b.mine.length === 1);
});

test('expéditions hivernales : fermées avant la décision, puis Niviko seul, 2 destinations, 1 unité, 2 par jour', () => {
  const card = () => creatures.playerView(gifted).creatures.find(c => c.uuid === creature.uuid);
  assert.strictEqual(explore.settings().givre.enabled, false);
  assert.strictEqual(card().exploration, null);
  err(() => explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: rid() }), 'givre_off');
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(d => d.kind === 'openGivre'));
  assert.deepStrictEqual(r[0].done, { 'givre.enabled': 'false → true' });
  assert.strictEqual(explore.settings().test.enabled, false, 'recette #158 inchangée');
  const day0 = Date.parse('2026-12-26T09:00:00Z');   // 10:00 à Bruxelles
  setNow(day0);
  let x = card().exploration;
  assert.deepStrictEqual([x.mode, x.zones, x.world.zones.map(z => z.id), x.world.rules.durationMinutes, x.world.rules.staminaCost, x.world.daily.used, x.world.daily.max],
    ['world', [], ['grotte_givre', 'clairiere_etoiles'], 15, 30, 0, 2]);
  err(() => explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'lisiere', requestId: rid() }), 'explore_soon');   // expéditions ordinaires fermées dans ce test
  const k = rid();
  explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: k });
  assert.strictEqual(explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: k }).duplicate, true, 'F5 : même départ');
  err(() => explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'clairiere_etoiles', requestId: rid() }), 'already_away');
  err(() => explore.claim(gifted, { creatureUuid: creature.uuid, requestId: rid() }), 'not_back');
  setNow(day0 + 16 * MIN);
  const before = realStock(gifted, 'glace_antique');
  const ck = rid();
  const c1 = explore.claim(gifted, { creatureUuid: creature.uuid, requestId: ck });
  assert.deepStrictEqual([c1.result.loot, c1.result.credited], [{ glace_antique: 1 }, true]);
  assert.strictEqual(explore.claim(gifted, { creatureUuid: creature.uuid, requestId: ck }).duplicate, true);
  err(() => explore.claim(gifted, { creatureUuid: creature.uuid, requestId: rid() }), 'nothing_to_claim');
  assert.strictEqual(realStock(gifted, 'glace_antique'), before + 1, 'un seul butin réel');
  // Repos : ⚡70 → départ possible (coût 30) ; 2e sortie puis quota atteint
  explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'clairiere_etoiles', requestId: rid() });
  setNow(day0 + 33 * MIN);
  explore.claim(gifted, { creatureUuid: creature.uuid, requestId: rid() });
  assert.strictEqual(realStock(gifted, 'eclat_etoile_noel'), 1);
  x = card().exploration;
  assert.deepStrictEqual([x.world.daily.used, x.world.daily.max], [2, 2]);
  err(() => explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: rid() }), 'daily_limit');
  // Lendemain (après minuit à Bruxelles = 23:00 UTC) : quota remis à zéro
  setNow(Date.parse('2026-12-26T22:59:00Z'));
  err(() => explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: rid() }), 'daily_limit');
  setNow(Date.parse('2026-12-26T23:00:30Z'));
  assert.strictEqual(card().exploration.world.daily.used, 0);
  explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: rid() });
  // OFF d'urgence : plus de départ, le butin en route reste récupérable (rien n'est retiré)
  explore.updateSettings({ givre: { enabled: false } });
  setNow(Date.parse('2026-12-26T23:20:00Z'));
  explore.claim(gifted, { creatureUuid: creature.uuid, requestId: rid() });
  assert.strictEqual(realStock(gifted, 'glace_antique'), before + 2);
  err(() => explore.depart(gifted, { creatureUuid: creature.uuid, zoneId: 'grotte_givre', requestId: rid() }), 'givre_off');
  explore.updateSettings({ givre: { enabled: true } });
  assert.strictEqual(explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(d => d.kind === 'openGivre')).length, 0, 'jamais rejouée');
  // Après la fin des fêtes : le Digling et son talent restent utilisables
  setNow(Date.parse('2027-02-10T12:00:00Z'));
  assert.strictEqual(card().exploration.world.id, 'givre');
});

test('autres espèces et recette : jamais d\'expédition hivernale', () => {
  const u = withSave(newUser());
  const e = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'parrains', channel: 'referral', mintKey: `t168:${u}` });
  const cu = crypto.randomUUID();
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max)
    VALUES (?, 'real', 0, ?, 'parrains', 'taupyre', 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100)`).run(cu, e.uuid, u, u);
  err(() => explore.depart(u, { creatureUuid: cu, zoneId: 'grotte_givre', requestId: rid() }), 'explore_soon');
  // Créature de recette (#158, recette ouverte) : zones normales seulement
  const tu = crypto.randomUUID(), te = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'recette', channel: 'admin', synthetic: true, test: true, mintKey: `t168test:${u}` });
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 1, ?, 'recette', 'opalisse', 1, ?, ?, 'f', 'rare', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 1)`).run(tu, te.uuid, u, u);
  explore.updateSettings({ test: { enabled: true }, go: 'GO', note: 'test #168' });
  err(() => explore.depart(u, { creatureUuid: tu, zoneId: 'grotte_givre', requestId: rid() }), 'bad_zone');
});

test('ressources exclusives : inventaire seulement (ni minage, ni revente, ni zones normales), nom et visuel servis', () => {
  assert.strictEqual(monuments.materials().has('glace_antique'), false);
  assert.strictEqual(monuments.materials().has('eclat_etoile_noel'), false);
  const res = monuments.resources();
  assert.strictEqual(res.get('glace_antique').source, 'givrelutin');
  err(() => explore.updateSettings({ zones: [{ id: 'lisiere', names: { fr: 'L' }, rewards: [{ item: 'glace_antique', min: 1, max: 1 }] }] }), 'exclusive_item');
  const inv = monuments.playerView(gifted);
  const row = inv.stock.find(r => r.item === 'glace_antique');
  assert.ok(row && row.names.fr === 'Glace antique' && /glace_antique-128\.webp$/.test(row.image), JSON.stringify(row));
  const pierre = inv.stock.find(r => r.item === 'pierre');
  assert.strictEqual(pierre.names, undefined, 'matériaux de minage inchangés');
  const sale = require('../server/materialSale');
  sale.init();
  assert.ok(!Object.keys(sale.priceTable ? sale.priceTable() : {}).includes('glace_antique'), 'non vendable');
});

test('nom public Niviko (précision du propriétaire du 25/12) : identique dans toutes les langues, identifiants inchangés', () => {
  const sp = creatures.species().find(x => x.id === 'givrelutin');
  assert.deepStrictEqual(sp.names, { fr: 'Niviko', en: 'Niviko', nl: 'Niviko', es: 'Niviko' });
  // Production : fiche enregistrée avec l'ancien nom de travail avant la précision → décision unique de renommage
  const c = db.getDb();
  const row = c.prepare('SELECT names, def, published FROM creature_species WHERE id = ?').get('givrelutin');
  const OLD = { fr: 'Givrelutin', en: 'Frostkin', nl: 'Givrelutin', es: 'Escarchín' };
  const back = t => t && t.split('Seul Niviko sait').join('Seul le Givrelutin sait').split('Only Niviko can').join('Only Frostkin can')
    .split('Alleen Niviko vindt').join('Alleen Givrelutin vindt').split('Solo Niviko sabe').join('Solo Escarchín sabe');
  const pub = row.published ? JSON.parse(back(row.published)) : null;
  if (pub) pub.names = OLD;
  c.prepare('UPDATE creature_species SET names = ?, def = ?, published = ? WHERE id = ?').run(JSON.stringify(OLD), back(row.def), pub ? JSON.stringify(pub) : null, 'givrelutin');
  assert.match(JSON.stringify(c.prepare('SELECT * FROM creature_species WHERE id = ?').get('givrelutin')), /Frostkin/);
  const eggsBefore = c.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE species_id = 'givrelutin'").get().n;
  const r = creatures.applyNiviko168();
  assert.ok(r && r.done.names === 'Niviko', JSON.stringify(r));
  const after = c.prepare('SELECT names, def, published FROM creature_species WHERE id = ?').get('givrelutin');
  const txt = after.names + after.def + (after.published || '');
  assert.ok(!/Givrelutin|Frostkin|Escarchín/.test(txt), txt);
  assert.match(after.def, /Seul Niviko sait/);
  assert.deepStrictEqual(creatures.species().find(x => x.id === 'givrelutin').names, { fr: 'Niviko', en: 'Niviko', nl: 'Niviko', es: 'Niviko' });
  if (after.published) assert.deepStrictEqual(JSON.parse(after.published).names.es, 'Niviko');
  assert.strictEqual(c.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE species_id = 'givrelutin'").get().n, eggsBefore, 'aucun œuf touché');
  assert.ok(c.prepare("SELECT 1 FROM creature_editions WHERE id = 'noel_2026' AND species_id = 'givrelutin'").get(), 'identifiants conservés');
  assert.strictEqual(creatures.applyNiviko168(), null, 'jamais rejouée');
  // un nom choisi ensuite au panel n'est jamais réécrasé
  c.prepare('UPDATE creature_species SET names = ? WHERE id = ?').run(JSON.stringify({ ...OLD }), 'givrelutin');
  assert.strictEqual(creatures.applyNiviko168(), null);
  c.prepare('UPDATE creature_species SET names = ? WHERE id = ?').run(after.names, 'givrelutin');
});
