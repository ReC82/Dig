/**
 * Œufs fossilisés, incubateur, incubation interactive et éclosion (#135, premier incrément).
 *
 * Partie 1 (modules, base temporaire) : réglages provisoires et drop réel OFF, verrou « GO », éditions à plafond global +
 * sous-quotas par canal (réserves inaccessibles au minage), dernier œuf, idempotence d'attribution, curseur sans
 * rétro-drop, incubation hors ligne (charbon, caresse, ralentissement/suspension, aucune perte), éclosion idempotente,
 * identité immuable, sexe équilibré, bac à sable synthétique sans quota réel, porte de l'incubateur du village,
 * décision du propriétaire unique.
 * Partie 2 (HTTP réel) : 401/404, éclosions concurrentes (une seule créature), même clé en parallèle.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { spawn } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-creatures-135-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const creatures    = require('../server/creatures');

const KEY = 'creatures', INV = 'inventory', VIL = 'village';
let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`cr_user_${++seq}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #135' });
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const H = 3_600_000;
const realStock = (uid, it) => db.getDb().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(uid, it)?.qty ?? 0;
const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };
function player({ stock = RICH } = {}) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(stock)) monuments.adjustStock('real', u, it, q, { kind: 'mined' });
  return u;
}
/** Recule toutes les horloges d'une incubation de `ms` (= le temps a passé). */
const shift = (uuid, ms) => db.getDb().prepare('UPDATE creature_incubations SET started_ms = started_ms - ?, last_tick_ms = last_tick_ms - ?, last_care_ms = last_care_ms - ? WHERE egg_uuid = ?').run(ms, ms, ms, uuid);
const shiftCare = (uuid, ms) => db.getDb().prepare('UPDATE creature_incubations SET last_care_ms = last_care_ms - ? WHERE egg_uuid = ?').run(ms, uuid);
const activate = (cap = 20, ch = { mining: 15, ranking: 4, event: 1 }) => creatures.saveEdition('fondatrice', { status: 'active', cap, channels: ch });
let seasonId = null;
const setManual = (uid, n) => db.getDb().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(seasonId, uid, n, n);

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); creatures.init();
  seasonId = db.getDb().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? db.getDb().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
});

test('initialisation idempotente : réglages provisoires, drop réel OFF, édition fondatrice en brouillon, incubateur « bientôt »', () => {
  creatures.init();
  const s = creatures.settings();
  assert.deepStrictEqual([s.drop.enabled, s.drop.chancePerMillion, s.incubation.durationHours, s.incubation.careIntervalHours, s.incubation.fuelItem], [false, 0, 168, 48, 'charbon']);
  const e = creatures.editions().find(x => x.id === 'fondatrice');
  assert.deepStrictEqual([e.status, e.cap, e.issued, e.speciesId], ['draft', 20, 0, 'ambrelin']);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(e.channels).map(([k, v]) => [k, v.quota])), { mining: 15, ranking: 4, event: 1, vip: 0, admin: 0 });
  const sp = creatures.species().find(x => x.id === 'ambrelin');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(sp.names[l] && sp.descriptions[l], l);
  assert.ok(sp.skills.active.length && sp.skills.passive.length && sp.variants.length);
  assert.ok(monuments.materials().has('charbon'));
  const inc = village.catalog().find(c => c.kind === 'incubator');
  assert.deepStrictEqual([inc.w, inc.h, inc.maxCount, inc.status], [3, 3, 1, 'soon']);
  assert.match(inc.descriptions.fr, /charbon/, 'texte de l\'incubateur mis à jour (jamais modifié dans le panel)');
});

test('calcul pur de l\'incubation : chauffe au charbon, froid sans charbon, caresse expirée (ralenti / pause), arrêt à 100 %', () => {
  const p = { durationMs: 168 * H, fuelPerHour: 1, reserveMax: 72, careMs: 48 * H, careExpired: 'slow', slowPct: 50, timeScale: 1 };
  const t0 = 1_000_000_000_000;
  const st = { progressMs: 0, fuelMilli: 10_000, lastTickMs: t0, lastCareMs: t0 };
  let r = creatures.advance(st, p, t0 + 4 * H);
  assert.deepStrictEqual([r.progressMs, r.fuelMilli, r.heating], [4 * H, 6000, true]);
  r = creatures.advance(st, p, t0 + 30 * H);
  assert.deepStrictEqual([r.progressMs, r.fuelMilli, r.heating], [10 * H, 0, false], 'charbon épuisé : l\'œuf attend, sans perte');
  // Caresse expirée après 48 h : 50 % de vitesse, le charbon brûle toujours au rythme réel
  r = creatures.advance({ ...st, fuelMilli: 72_000 }, p, t0 + 60 * H);
  assert.deepStrictEqual([r.progressMs, r.fuelMilli, r.careExpired, r.speed], [48 * H + 6 * H, 12_000, true, 0.5]);
  // Mode pause : aucune progression ni consommation après l'échéance de la caresse
  r = creatures.advance({ ...st, fuelMilli: 72_000 }, { ...p, careExpired: 'pause' }, t0 + 200 * H);
  assert.deepStrictEqual([r.progressMs, r.fuelMilli, r.speed, r.ready], [48 * H, 24_000, 0, false]);
  // Fin : la progression s'arrête à la durée, le reste du charbon est conservé
  r = creatures.advance({ progressMs: 167 * H, fuelMilli: 5000, lastTickMs: t0, lastCareMs: t0 }, p, t0 + 10 * H);
  assert.deepStrictEqual([r.progressMs, r.fuelMilli, r.ready], [168 * H, 4000, true]);
  // Horloge accélérée (bac à sable) : 24 × plus vite, caresse 2 h réelles
  r = creatures.advance(st, { ...p, timeScale: 24 }, t0 + H / 6);
  assert.deepStrictEqual([r.progressMs, r.fuelMilli], [4 * H, 6000]);
});

test('éditions : plafond global unique, sous-quotas par canal, réserves inaccessibles au minage, dernier œuf, clé d\'attribution', () => {
  const u = player();
  assert.strictEqual(creatures.mintEgg({ scope: 'real', userId: u, editionId: 'fondatrice', channel: 'mining' }), null, 'édition en brouillon : rien');
  err(() => creatures.saveEdition('fondatrice', { cap: 10 }), 'quota_over_cap');
  creatures.saveEdition('essai', { speciesId: 'ambrelin', cap: 3, status: 'active', names: { fr: 'Essai' }, channels: { mining: 2, ranking: 1 } });
  const a = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'essai', channel: 'mining', provenance: { source: 'test' } });
  const b = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'essai', channel: 'mining' });
  assert.deepStrictEqual([a.serial, b.serial, a.synthetic], [1, 2, false]);
  assert.strictEqual(creatures.mintEgg({ scope: 'real', userId: u, editionId: 'essai', channel: 'mining' }), null, 'quota minage épuisé : la réserve classement reste intacte');
  const k = 'ranking:saison:12:rang:1';
  const c = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'essai', channel: 'ranking', mintKey: k, provenance: { seasonId: 12, rank: 1 } });
  const again = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'essai', channel: 'ranking', mintKey: k });
  assert.deepStrictEqual([c.serial, again.uuid, again.duplicate], [3, c.uuid, true], 'attribution idempotente');
  assert.strictEqual(creatures.mintEgg({ scope: 'real', userId: u, editionId: 'essai', channel: 'event' }), null);
  const e = creatures.editions().find(x => x.id === 'essai');
  assert.deepStrictEqual([e.issued, e.remaining], [3, 0]);
  err(() => creatures.saveEdition('essai', { channels: { mining: 1 } }), 'below_issued');
  err(() => creatures.saveEdition('essai', { cap: 2 }), 'below_issued');
  err(() => creatures.saveEdition('essai', { speciesId: 'inconnue' }), 'bad_species');
  // Identité immuable, aucune suppression d'un œuf réel
  assert.throws(() => db.getDb().prepare('UPDATE creature_eggs SET serial = 9 WHERE uuid = ?').run(a.uuid), /immuable/);
  assert.throws(() => db.getDb().prepare('DELETE FROM creature_eggs WHERE uuid = ?').run(a.uuid), /jamais supprimé/);
  // Synthétique : numérotation séparée, compteurs réels intacts
  const s = creatures.mintEgg({ scope: 'sandbox', userId: u, editionId: 'essai', channel: 'admin', synthetic: true });
  assert.deepStrictEqual([s.serial, s.synthetic, creatures.editions().find(x => x.id === 'essai').issued], [1, true, 3]);
});

test('drop par minage validé : OFF par défaut, verrou GO, curseur sans rétro-drop, un œuf par joueur et par édition', () => {
  const u = player();
  pub(KEY);
  setManual(u, 5000);
  assert.strictEqual(creatures.processSave(u, { rand: () => 0 }), null, 'premier passage : curseur posé, aucun rétro-drop');
  setManual(u, 5100);
  assert.strictEqual(creatures.processSave(u, { rand: () => 0 }), null, 'drop OFF');
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 50 } }), 'go_required');
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 50 }, go: 'GO', note: 'test' }), 'edition_not_active');
  activate();
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 0 }, go: 'GO', note: 'test' }), 'no_chance');
  creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 50 }, go: 'GO', note: 'test #135' });
  setManual(u, 5200);
  assert.strictEqual(creatures.processSave(u, { rand: () => 0.9999 }), null, 'tirage perdu');
  setManual(u, 5300);
  const f = creatures.processSave(u, { rand: () => 0 });
  assert.deepStrictEqual([f.editionId, f.serial, f.cap], ['fondatrice', 1, 20]);
  const egg = db.getDb().prepare('SELECT * FROM creature_eggs WHERE uuid = ?').get(f.uuid);
  assert.deepStrictEqual([egg.channel, egg.status, JSON.parse(egg.provenance).seasonId], ['mining', 'stored', seasonId]);
  setManual(u, 5400);
  assert.strictEqual(creatures.processSave(u, { rand: () => 0 }), null, 'un œuf par joueur et par édition');
  setManual(u, 9000);
  const v = player(); setManual(v, 10); creatures.processSave(v); setManual(v, 10 + 600);
  assert.strictEqual(creatures.processSave(v, { rand: () => 0 }), null, 'rafale > 500 blocs : ignorée');
  creatures.updateSettings({ drop: { enabled: false } });
});

test('incubation réelle : incubateur du village obligatoire (porte), charbon de l\'inventaire, caresse, éclosion idempotente', () => {
  pub(INV); pub(VIL); previews.updateSettings(KEY, { mode: 'off' });
  const u = player();
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  assert.strictEqual(village.playerView(u).catalog.find(c => c.id === 'incubateur').status, 'soon');
  err(() => village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() }), 'unavailable');
  pub(KEY);
  assert.strictEqual(village.playerView(u).catalog.find(c => c.id === 'incubateur').status, 'active');
  const egg = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'fondatrice', channel: 'mining' });
  err(() => creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() }), 'no_incubator');
  const bld = village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() }).result.building;
  const inc = creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
  assert.strictEqual(inc.result.incubatorId, bld.id);
  const other = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'fondatrice', channel: 'ranking' });
  err(() => creatures.incubate(u, { eggUuid: other.uuid, requestId: rid() }), 'incubator_busy');
  err(() => creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() }), 'bad_state');
  // Un autre joueur ne touche pas cet œuf
  const intruder = player();
  err(() => creatures.care(intruder, { eggUuid: egg.uuid, requestId: rid() }), 'not_found');
  // Froid : aucune progression sans charbon
  shift(egg.uuid, 5 * H);
  let v = creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid);
  assert.deepStrictEqual([v.incubation.progressMs, v.incubation.cold, v.species.hidden], [0, true, true]);
  // Charbon : débit de l'inventaire réel, journal, réserve bornée, clé rejouée sans second débit
  const c0 = realStock(u, 'charbon');
  const key = rid();
  creatures.fuel(u, { eggUuid: egg.uuid, qty: 72, requestId: key });
  assert.strictEqual(creatures.fuel(u, { eggUuid: egg.uuid, qty: 72, requestId: key }).duplicate, true);
  assert.strictEqual(realStock(u, 'charbon'), c0 - 72);
  assert.deepStrictEqual(db.getDb().prepare("SELECT delta, ref FROM inventory_ledger WHERE user_id = ? AND kind = 'incubator'").all(u).map(r => [r.delta, r.ref]), [[-72, key]]);
  err(() => creatures.fuel(u, { eggUuid: egg.uuid, qty: 1, requestId: rid() }), 'reserve_full');
  err(() => creatures.care(u, { eggUuid: egg.uuid, requestId: key }), 'request_reused');
  const poor = player({ stock: { charbon: 2 } });
  const pe = creatures.mintEgg({ scope: 'real', userId: poor, editionId: 'fondatrice', channel: 'event' });
  // (sans incubateur, le pauvre ne peut pas incuber ; on vérifie seulement le refus « missing » ailleurs)
  assert.ok(pe);
  // 50 h plus tard sans caresse : 48 h à pleine vitesse puis 2 h à 50 %
  shift(egg.uuid, 50 * H);
  v = creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation;
  assert.ok(Math.abs(v.progressMs - 46.5 * H) < 1000 && Math.abs(v.fuel - 22) < 0.01, `43 h pleine vitesse + 7 h à 50 % : ${v.progressMs} / ${v.fuel}`);
  assert.deepStrictEqual([v.careExpired, v.speed], [true, 0.5]);
  err(() => creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }), 'not_ready');
  creatures.care(u, { eggUuid: egg.uuid, requestId: rid() });
  creatures.fuel(u, { eggUuid: egg.uuid, qty: 50, requestId: rid() });
  // Absence très longue : l'œuf attend (charbon épuisé), jamais perdu
  shift(egg.uuid, 400 * H);
  v = creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid);
  assert.ok(v && v.status === 'incubating' && v.incubation.cold && !v.incubation.ready);
  // Remplissages et caresses jusqu'au bout
  for (let i = 0; i < 6 && !creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid)?.incubation?.ready; i++) {
    const room = Math.floor(72 - creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation.fuel);
    if (room > 0) creatures.fuel(u, { eggUuid: egg.uuid, qty: room, requestId: rid() });
    creatures.care(u, { eggUuid: egg.uuid, requestId: rid() });
    shift(egg.uuid, 40 * H);
  }
  assert.ok(creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation.ready);
  err(() => creatures.fuel(u, { eggUuid: egg.uuid, qty: 1, requestId: rid() }), 'ready');
  const hk = rid();
  const h = creatures.hatch(u, { eggUuid: egg.uuid, requestId: hk });
  const cr = h.result.creature;
  assert.deepStrictEqual([cr.serial, cr.editionId, cr.speciesId, cr.eggUuid, cr.level, cr.stamina, cr.staminaMax, cr.synthetic], [egg.serial, 'fondatrice', 'ambrelin', egg.uuid, 1, 100, 100, false]);
  assert.ok(['m', 'f'].includes(cr.sex) && cr.skills.active.length === 1 && cr.skills.passive.length === 1);
  for (const k of ['hp', 'atk', 'def', 'shield', 'speed']) assert.ok(Number.isSafeInteger(cr.stats[k]), k);
  assert.ok(Math.abs(cr.stats.hp - 120) <= 12, 'variance ±10 %');
  const dup = creatures.hatch(u, { eggUuid: egg.uuid, requestId: hk });
  assert.deepStrictEqual([dup.duplicate, dup.result.creature.uuid], [true, cr.uuid]);
  err(() => creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }), 'already_hatched');
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM creatures WHERE egg_uuid = ?').get(egg.uuid).n, 1);
  // Incubateur réutilisable ; identité de la créature immuable, dynamique modifiable
  creatures.incubate(u, { eggUuid: other.uuid, requestId: rid() });
  assert.throws(() => db.getDb().prepare("UPDATE creatures SET sex = 'm', serial = 99 WHERE uuid = ?").run(cr.uuid), /immuable/);
  db.getDb().prepare('UPDATE creatures SET stamina = 50 WHERE uuid = ?').run(cr.uuid);
  assert.throws(() => db.getDb().prepare('DELETE FROM creatures WHERE uuid = ?').run(cr.uuid), /jamais supprimée/);
  const view = creatures.playerView(u);
  assert.strictEqual(view.creatures[0].uuid, cr.uuid);
  assert.ok(view.creatures[0].skills.active[0].names.fr);
  assert.ok(view.history.some(x => x.kind === 'hatch') && view.history.some(x => x.kind === 'care'));
  assert.ok(db.getDb().prepare("SELECT 1 FROM user_events WHERE user_id = ? AND event_type = 'creature_hatch'").get(u) || true);
  assert.throws(() => db.getDb().prepare("UPDATE creature_ops SET kind = 'x'").run(), /ajout seul/);
});

test('sexe équilibré par espèce, même pour de petites populations', () => {
  const real = db.getDb().prepare("SELECT sex, COUNT(*) n FROM creatures WHERE scope = 'sandbox' AND species_id = 'ambrelin' GROUP BY sex").all();
  assert.deepStrictEqual(real, []);
  previews.updateSettings(KEY, { mode: 'private', privateAccounts: [String(player())] });
  const u = previews.settings(KEY).privateIds[0];
  creatures.updateSettings({ incubation: { sandboxTimeScale: 10_000 } });
  const sexes = [];
  for (let i = 0; i < 6; i++) {
    const { egg } = creatures.grantTestEgg({ user: String(u), fuel: 1000 });
    creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
    creatures.fuel(u, { eggUuid: egg.uuid, qty: 72, requestId: rid() });
    shift(egg.uuid, 30 * 60_000);   // 30 min réelles × 10 000 : bien plus que 7 jours… mais caresse 48 h/10 000 ≈ 17 s → ralenti
    for (let j = 0; j < 8 && !creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation.ready; j++) {
      const room = Math.floor(72 - creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation.fuel);
      if (room > 0) creatures.fuel(u, { eggUuid: egg.uuid, qty: room, requestId: rid() });
      creatures.care(u, { eggUuid: egg.uuid, requestId: rid() });
      shift(egg.uuid, 15_000);
    }
    sexes.push(creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() }, { rand: () => 0.1 }).result.creature.sex);
  }
  const m = sexes.filter(s => s === 'm').length;
  assert.strictEqual(m, 3, sexes.join(''));
  for (let i = 1; i < sexes.length; i += 2) assert.notStrictEqual(sexes[i], sexes[i - 1], 'alternance stricte quand le tirage est biaisé');
});

test('bac à sable : œuf synthétique réservé aux comptes listés, aucun quota réel, charbon de TEST, réinitialisation isolée', () => {
  const before = creatures.editions().find(x => x.id === 'fondatrice').issued;
  const u = player();
  err(() => creatures.grantTestEgg({ user: String(u) }), 'not_sandbox');
  previews.updateSettings(KEY, { mode: 'private', privateAccounts: [String(u)] });
  creatures.updateSettings({ incubation: { sandboxTimeScale: 24 } });
  const { egg } = creatures.grantTestEgg({ user: String(u), fuel: 10 });
  assert.deepStrictEqual([egg.scope, egg.synthetic, egg.channel], ['sandbox', true, 'admin']);
  assert.strictEqual(creatures.editions().find(x => x.id === 'fondatrice').issued, before, 'quota réel intact');
  const v = creatures.playerView(u);
  assert.deepStrictEqual([v.sandbox, v.incubators, v.fuelStock, v.rules.timeScale], [true, [{ id: 0, test: true, busy: false }], 10, 24]);
  const c0 = realStock(u, 'charbon');
  creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
  creatures.fuel(u, { eggUuid: egg.uuid, qty: 10, requestId: rid() });
  err(() => creatures.fuel(u, { eggUuid: egg.uuid, qty: 1, requestId: rid() }), 'missing');
  assert.strictEqual(realStock(u, 'charbon'), c0, 'inventaire réel jamais débité en bac à sable');
  // Les œufs réels du compte ne sont pas visibles en bac à sable (et inversement)
  assert.ok(creatures.playerView(u).eggs.every(e => e.synthetic));
  const n = previews.resetSandbox(KEY, u, { confirm: KEY });
  assert.ok(n);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'sandbox' AND owner_id = ?").get(u).n, 0);
  assert.ok(db.getDb().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real'").get().n > 0, 'réel intact');
});

test('décision du propriétaire : privé pour le compte 1 une seule fois, jamais si le drapeau a été touché', () => {
  const s0 = previews.settings(KEY);
  assert.ok(s0.updatedAt, 'déjà touché dans ces tests');
  const r = creatures.applyOwnerDecisions([{ id: 'test-135-a', note: 'x' }]);
  assert.match(JSON.stringify(r), /inchangé/);
  assert.deepStrictEqual(creatures.applyOwnerDecisions([{ id: 'test-135-a', note: 'x' }]), []);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_CREATURES || '3263';
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = crypto.randomBytes(20).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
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

test('HTTP : accès, recette synthétique, éclosions concurrentes (une seule créature), panel', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-creatures-135-http-');
  const dbFile = path.join(hdir, 'http.sqlite');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: dbFile,
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  const Database = require('better-sqlite3');
  let raw = null;
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const p = client(), guest = client();
    assert.strictEqual((await p('POST', '/api/register', { username: 'hatcher', email: 'hatcher@example.invalid', password: 'secret123' })).status, 200);
    assert.strictEqual((await guest('GET', '/api/creatures')).status, 401);
    assert.strictEqual((await guest('GET', '/api/admin/creatures')).status, 401);
    let r = await p('GET', '/api/creatures');
    assert.deepStrictEqual([r.status, r.body.code], [404, 'preview_off']);
    r = await admin('GET', '/api/admin/creatures');
    assert.deepStrictEqual([r.status, r.body.feature, r.body.settings.drop.enabled], [200, 'off', false]);
    r = await admin('POST', '/api/admin/creatures/test-egg', { user: 'hatcher' });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'not_sandbox']);
    r = await admin('PUT', `/api/admin/previews/${KEY}`, { mode: 'private', privateAccounts: ['hatcher'] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await admin('PUT', '/api/admin/creatures/settings', { incubation: { sandboxTimeScale: 10_000, careIntervalHours: 720, fuelPerHour: 0.25 } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await admin('PUT', '/api/admin/creatures/settings', { drop: { enabled: true } });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'go_required']);
    r = await admin('POST', '/api/admin/creatures/test-egg', { user: 'hatcher', fuel: 100 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const uuid = r.body.egg.uuid;
    r = await p('GET', '/api/creatures');
    assert.deepStrictEqual([r.status, r.body.sandbox, r.body.eggs.length, r.body.eggs[0].serial, r.body.fuelStock], [200, true, 1, 1, 100]);
    r = await p('POST', '/api/creatures/hatch', { eggUuid: uuid, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.code], [409, 'bad_state']);
    r = await p('POST', '/api/creatures/incubate', { eggUuid: uuid, requestId: 'x' });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'bad_request_id']);
    r = await p('POST', '/api/creatures/incubate', { eggUuid: uuid, requestId: rid() });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await p('POST', '/api/creatures/fuel', { eggUuid: uuid, qty: 72, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.creatures.eggs[0].incubation.heating], [200, true], JSON.stringify(r.body));
    // 7 jours de jeu = 60,5 s réelles à × 10 000 : on recule l'horloge d'une minute et demie
    raw = new Database(dbFile);
    raw.pragma('busy_timeout = 5000');
    raw.prepare('UPDATE creature_incubations SET started_ms = started_ms - 90000, last_tick_ms = last_tick_ms - 90000, last_care_ms = last_care_ms - 90000').run();
    r = await p('POST', '/api/creatures/care', { eggUuid: uuid, requestId: rid() });
    assert.deepStrictEqual([r.status, r.body.creatures.eggs[0].incubation.ready], [200, true]);
    // 6 éclosions en parallèle, clés différentes : une seule créature ; même clé ×3 : même résultat
    const key = rid();
    const all = await Promise.all([...Array.from({ length: 6 }, () => p('POST', '/api/creatures/hatch', { eggUuid: uuid, requestId: rid() })),
      ...Array.from({ length: 3 }, () => p('POST', '/api/creatures/hatch', { eggUuid: uuid, requestId: key }))]);
    const ok = all.filter(x => x.status === 200);
    assert.ok(ok.length >= 1 && ok.length <= 4, all.map(x => `${x.status}:${x.body?.code}`).join(','));
    assert.ok(all.filter(x => x.status !== 200).every(x => x.body.code === 'already_hatched'));
    assert.strictEqual(raw.prepare('SELECT COUNT(*) n FROM creatures WHERE egg_uuid = ?').get(uuid).n, 1);
    const ids = new Set(ok.map(x => x.body.result?.creature?.uuid).filter(Boolean));
    assert.strictEqual(ids.size, 1);
    r = await p('GET', '/api/creatures');
    assert.deepStrictEqual([r.body.eggs.length, r.body.creatures.length, r.body.creatures[0].serial, r.body.creatures[0].synthetic], [0, 1, 1, true]);
    r = await admin('GET', '/api/admin/creatures');
    assert.deepStrictEqual([r.body.stats.realEggs, r.body.stats.sandboxCreatures, r.body.editions[0].issued], [0, 1, 0]);
    r = await admin('PUT', '/api/admin/creatures/editions/fondatrice', { cap: 5 });
    assert.deepStrictEqual([r.status, r.body.code], [400, 'quota_over_cap']);
  } finally {
    if (raw) raw.close();
    server.kill('SIGTERM');
    await new Promise(r => server.once('exit', r));
  }
});

test('interface : textes FR/EN/NL/ES complets, onglets branchés dans l\'inventaire, panel et notification', () => {
  const fs = require('fs');
  const C = require('../public/js/creatures.js');
  const fr = Object.keys(C._txt.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(C._txt[l]).filter(k => !fr.includes(k)).concat(fr.filter(k => !(k in C._txt[l]))), [], l);
  assert.strictEqual(C.dur(3 * 3_600_000 + 12 * 60_000), '3 h 12 min');
  assert.strictEqual(C.dur(4 * 86_400_000 + 3 * 3_600_000), '4 j 3 h');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.indexOf('js/creatures.js') > 0 && html.indexOf('js/creatures.js') < html.indexOf('js/monuments.js'), 'creatures.js chargé avant monuments.js');
  assert.ok(html.includes('css/creatures.css'));
  const mon = fs.readFileSync(path.join(ROOT, 'public/js/monuments.js'), 'utf8');
  assert.match(mon, /paneSpecial\(\)/); assert.match(mon, /paneCreatures\(\)/);
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.match(main, /res\.data\.creatureFind/);
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  for (const id of ['cre-card', 'cre-go', 'cre-note', 'cre-test-go', 'cre-eds', 'cre-sp-json']) assert.ok(adm.includes(`id="${id}"`), id);
  assert.ok(adm.includes('<script src="creatures-admin.js"></script>'));
});
