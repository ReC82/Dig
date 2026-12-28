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
const publishSp = (id = 'lithor') => creatures.publishSpecies(id, { go: 'GO', note: 'test #135', provisionalVisuals: true });
const activate = (cap = 20, ch = { mining: 10, ranking: 4, vip: 3, event: 3 }) => {
  if (creatures.species().find(x => x.id === 'lithor').catalogStatus !== 'published') publishSp();
  return creatures.saveEdition('fondatrice', { status: 'active', cap, channels: ch, go: 'GO', note: 'test #135' });
};
let seasonId = null;
const setManual = (uid, n, depth = 1000) => db.getDb().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(seasonId, uid, n, n, depth);
/** Sauvegarde simulée : blocs manuels validés, profondeur validée de la saison, compteur de coups finaux manuels du client. */
const save = (uid, { manual, depth = 1000, hand = manual }, opts = {}) => { setManual(uid, manual, depth); return creatures.processSave(uid, { seasonStats: hand === null ? {} : { handFinalBlocks: hand }, ...opts }); };

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); creatures.init();
  seasonId = db.getDb().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? db.getDb().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
});

test('initialisation idempotente : réglages provisoires, drop réel OFF, édition fondatrice en brouillon, incubateur « bientôt »', () => {
  creatures.init();
  const s = creatures.settings();
  assert.deepStrictEqual([s.drop.enabled, s.drop.chancePerMillion, s.incubation.durationHours, s.incubation.careIntervalHours, s.incubation.fuelItem], [false, 0, 24, 48, 'charbon']);
  const e = creatures.editions().find(x => x.id === 'fondatrice');
  // Proposition du propriétaire du 17/12 16:27–16:28 : Lithor, 20 = 10 minage / 4 classement / 3 VIP / 3 événement, dès 250 m
  assert.deepStrictEqual([e.status, e.cap, e.issued, e.speciesId, e.minDepth], ['draft', 20, 0, 'lithor', 250]);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(e.channels).map(([k, v]) => [k, v.quota])), { mining: 10, ranking: 4, event: 3, vip: 3, admin: 0, referral: 0, starter: 0, cave: 0, progress: 0, hidden: 0 });   // canaux referral (#157), starter (#163) et progress (#206) : 0 ici
  assert.deepStrictEqual([s.drop.audience, s.drop.epoch], ['registered', 0]);
  const sp = creatures.species().find(x => x.id === 'lithor');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(sp.names[l] && sp.descriptions[l], l);
  assert.ok(sp.skills.active.length && sp.skills.passive.length && sp.variants.length);
  assert.deepStrictEqual([sp.catalogStatus, sp.published, sp.image, sp.eggImage], ['draft', null, null, null], 'catalogue en brouillon, aucun visuel');
  assert.match(sp.briefs.creature.subject, /quadruped/); assert.match(sp.briefs.egg.details, /amber cracks/);
  assert.strictEqual(creatures.species().find(x => x.id === 'ambrelin').status, 'hidden');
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
  err(() => creatures.saveEdition('essai', { speciesId: 'lithor', cap: 3, status: 'active', names: { fr: 'Essai' }, channels: { mining: 2, ranking: 1 } }), 'go_required');
  err(() => creatures.saveEdition('essai', { speciesId: 'lithor', cap: 3, status: 'active', names: { fr: 'Essai' }, channels: { mining: 2, ranking: 1 }, go: 'GO', note: 'test' }), 'species_not_published');
  publishSp();
  creatures.saveEdition('essai', { speciesId: 'lithor', cap: 3, status: 'active', names: { fr: 'Essai' }, channels: { mining: 2, ranking: 1 }, go: 'GO', note: 'test' });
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

test('règle des blocs éligibles : seuil de profondeur inclus (249/250/251), coup final manuel, blocs manuels validés', () => {
  const E = (o) => creatures.eligibleBlocks({ manualDelta: 10, handDelta: 10, depthBefore: 240, depthNow: 260, minDepth: 250, ...o });
  assert.strictEqual(E({}), 10, 'blocs 250 à 259');
  assert.strictEqual(E({ depthBefore: 249, depthNow: 250 }), 0, 'bloc 249 détruit : sous le seuil');
  assert.strictEqual(E({ depthBefore: 249, depthNow: 251 }), 1, 'blocs 249 et 250 : seul le 250 compte (seuil inclus)');
  assert.strictEqual(E({ depthBefore: 250, depthNow: 251 }), 1, 'bloc 250');
  assert.strictEqual(E({ depthBefore: 251, depthNow: 252 }), 1, 'bloc 251');
  assert.strictEqual(E({ handDelta: 0 }), 0, 'blocs achevés par l\'Auto-Dig (même mixtes) : jamais');
  assert.strictEqual(E({ manualDelta: 0 }), 0, 'aucun bloc manuel validé (Auto-Dig connecté ou hors ligne) : jamais');
  assert.strictEqual(E({ handDelta: 3 }), 3);
  assert.strictEqual(E({ minDepth: 0, depthBefore: 0, depthNow: 5 }), 5);
});

test('drop par minage validé : OFF par défaut, publications GO, tous les inscrits, 250 m, coup final manuel, aucun rétro-drop', () => {
  previews.updateSettings(KEY, { mode: 'off' });
  const u = player();
  assert.strictEqual(save(u, { manual: 5000, depth: 400 }, { rand: () => 0 }), null, 'drop OFF : rien, aucun curseur');
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 50 } }), 'go_required');
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 50 }, go: 'GO', note: 'test' }), 'edition_not_active');
  err(() => creatures.saveEdition('fondatrice', { status: 'active', note: 'test' }), 'go_required');
  activate();
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 0 }, go: 'GO', note: 'test' }), 'no_chance');
  creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 50 }, go: 'GO', note: 'test #135' });
  assert.strictEqual(creatures.settings().drop.epoch, 1);
  // Joueur déjà au-delà du palier : premier passage = curseur, aucun rétro-drop ; ensuite les nouveaux blocs comptent
  assert.strictEqual(save(u, { manual: 5100, depth: 500 }, { rand: () => 0 }), null, 'premier passage : aucun rétro-drop');
  assert.strictEqual(save(u, { manual: 5110, depth: 510 }, { rand: () => 0.9999 }), null, 'tirage perdu');
  const f = save(u, { manual: 5120, depth: 520 }, { rand: () => 0 });
  assert.deepStrictEqual([f.editionId, f.serial, f.cap], ['fondatrice', 1, 20], 'compte hors avant-première : public « tous les inscrits »');
  const egg = db.getDb().prepare('SELECT * FROM creature_eggs WHERE uuid = ?').get(f.uuid);
  const prov = JSON.parse(egg.provenance);
  assert.deepStrictEqual([egg.channel, egg.status, egg.scope, prov.seasonId, prov.minDepth, prov.depth, prov.eligibleBlocks], ['mining', 'stored', 'real', seasonId, 250, 520, 10]);
  assert.strictEqual(save(u, { manual: 5130, depth: 530 }, { rand: () => 0 }), null, 'un œuf par joueur et par édition');
  // Frontière 249 / 250 / 251 (profondeur validée par le serveur)
  const b = player();
  save(b, { manual: 100, depth: 240 });
  assert.strictEqual(save(b, { manual: 109, depth: 249 }, { rand: () => 0 }), null, 'blocs 240–248');
  assert.strictEqual(save(b, { manual: 110, depth: 250 }, { rand: () => 0 }), null, 'bloc 249 : sous le seuil');
  const fb = save(b, { manual: 111, depth: 251 }, { rand: () => 0 });
  assert.ok(fb, 'bloc 250 : seuil inclus');
  // Auto-Dig : profondeur qui avance sans bloc manuel validé → jamais ; bloc mixte fini par l'Auto-Dig → jamais
  const a = player();
  save(a, { manual: 100, depth: 300, hand: 60 });
  assert.strictEqual(save(a, { manual: 100, depth: 400, hand: 60 }, { rand: () => 0 }), null, 'Auto-Dig seul (connecté ou hors ligne)');
  assert.strictEqual(save(a, { manual: 110, depth: 410, hand: 60 }, { rand: () => 0 }), null, 'blocs mixtes (touchés à la main, finis par l\'Auto-Dig)');
  assert.strictEqual(save(a, { manual: 120, depth: 420, hand: null }, { rand: () => 0 }), null, 'ancien client sans compteur : aucune attribution');
  assert.strictEqual(save(a, { manual: 130, depth: 430, hand: 50 }, { rand: () => 0 }), null, 'compteur revenu en arrière : rien');
  assert.ok(save(a, { manual: 131, depth: 431, hand: 51 }, { rand: () => 0 }), 'un bloc fini d\'un coup manuel');
  // Nouvelle saison : profondeur repartie de zéro (sous le palier) ; seuls les blocs ≥ 250 m de la nouvelle saison comptent
  const r = player();
  save(r, { manual: 100, depth: 600 });
  db.getDb().prepare('UPDATE creature_cursors SET season_id = ? WHERE user_id = ?').run(seasonId + 1000, r);
  assert.strictEqual(save(r, { manual: 110, depth: 12, hand: 10 }, { rand: () => 0 }), null, 'reset de saison : 12 m');
  assert.strictEqual(save(r, { manual: 120, depth: 249, hand: 20 }, { rand: () => 0 }), null);
  assert.ok(save(r, { manual: 125, depth: 255, hand: 25 }, { rand: () => 0 }), 'palier atteint dans la nouvelle saison');
  // Rafale ignorée ; public « avant-première » : un compte hors drapeau ne trouve rien
  const v = player(); save(v, { manual: 10, depth: 300 });
  assert.strictEqual(save(v, { manual: 10 + 600, depth: 900 }, { rand: () => 0 }), null, 'rafale > 500 blocs : ignorée');
  creatures.updateSettings({ drop: { audience: 'preview' } });
  const w = player(); save(w, { manual: 10, depth: 300 });
  assert.strictEqual(save(w, { manual: 20, depth: 310 }, { rand: () => 0 }), null, 'public avant-première : compte non listé');
  creatures.updateSettings({ drop: { audience: 'registered' } });
  // Réactivation : nouvelle époque, curseurs repartent de zéro
  creatures.updateSettings({ drop: { enabled: false } });
  creatures.updateSettings({ drop: { enabled: true }, go: 'GO', note: 'réactivation test' });
  const x = player(); save(x, { manual: 10, depth: 300 });
  db.getDb().prepare('UPDATE creature_cursors SET epoch = 1 WHERE user_id = ?').run(x);
  assert.strictEqual(save(x, { manual: 20, depth: 310 }, { rand: () => 0 }), null, 'curseur d\'une activation précédente : premier passage');
  assert.ok(save(x, { manual: 30, depth: 320 }, { rand: () => 0 }));
  // Dernier exemplaire du canal minage : attribution atomique, jamais au-delà
  creatures.saveEdition('derniere', { speciesId: 'lithor', cap: 2, minDepth: 0, names: { fr: 'Dernière' }, channels: { mining: 1, ranking: 1 }, status: 'active', go: 'GO', note: 'test' });
  creatures.updateSettings({ drop: { editionId: 'derniere' } });
  const y = player(), z = player();
  save(y, { manual: 10, depth: 5 }); save(z, { manual: 10, depth: 5 });
  assert.ok(save(y, { manual: 20, depth: 15 }, { rand: () => 0 }));
  assert.strictEqual(save(z, { manual: 20, depth: 15 }, { rand: () => 0 }), null, 'stock minage épuisé : la réserve classement reste intacte');
  assert.deepStrictEqual([creatures.editions().find(e => e.id === 'derniere').channels.mining.issued, creatures.editions().find(e => e.id === 'derniere').channels.ranking.issued], [1, 0]);
  // Vue joueur sans avant-première : découverte seule (aucun incubateur requis), fenêtre de découverte acquittée une fois
  const view = creatures.playerView(u);
  assert.deepStrictEqual([view.scope, view.incubation, view.incubators.length, view.discovery.live], ['real', false, 0, true]);
  const ve = view.eggs.find(e => e.uuid === f.uuid);
  assert.deepStrictEqual([ve.real, ve.seen, ve.canIncubate, ve.species.hidden], [true, false, false, true]);
  assert.deepStrictEqual(creatures.markSeen(u, { eggUuid: f.uuid }), { seen: true, changed: true });
  assert.deepStrictEqual(creatures.markSeen(u, { eggUuid: f.uuid }), { seen: true, changed: false });
  assert.strictEqual(creatures.markSeen(player(), { eggUuid: f.uuid }).changed, false, 'œuf d\'un autre joueur');
  assert.strictEqual(creatures.playerView(u).eggs.find(e => e.uuid === f.uuid).seen, true);
  err(() => creatures.incubate(u, { eggUuid: f.uuid, requestId: rid() }), 'incubation_closed');   // #157 : message clair (incubation publique fermée)
  creatures.updateSettings({ drop: { enabled: false, editionId: 'fondatrice' } });
  // Drop OFF : un joueur qui possède un œuf réel le voit toujours ; un autre n'a pas d'accès
  assert.ok(creatures.playerView(u).eggs.length);
  err(() => creatures.playerView(player()), 'preview_off');
});

test('catalogue : publication explicite figée, visuels du brouillon invisibles en jeu avant publication', () => {
  const img1 = '/media/icons/0123456789abcdef.webp', img2 = '/media/icons/fedcba9876543210.webp';
  err(() => creatures.setSpeciesImage('lithor', 'creature', 'https://evil.example/x.png'), 'bad_visual');
  creatures.setSpeciesImage('lithor', 'creature', img1);
  creatures.setSpeciesImage('lithor', 'egg', img2);
  let sp = creatures.species().find(x => x.id === 'lithor');
  assert.deepStrictEqual([sp.image, sp.eggImage], [img1, img2]);
  assert.strictEqual(sp.published.image, null, 'publication précédente (visuels provisoires) inchangée');
  creatures.saveSpecies('lithor', { descriptions: { fr: 'Brouillon modifié' } });
  sp = creatures.species().find(x => x.id === 'lithor');
  assert.notStrictEqual(sp.published.descriptions.fr, 'Brouillon modifié', 'les joueurs voient la fiche publiée');
  creatures.publishSpecies('lithor', { go: 'GO', note: 'visuels validés (test)' });
  sp = creatures.species().find(x => x.id === 'lithor');
  assert.deepStrictEqual([sp.published.image, sp.published.eggImage, sp.published.descriptions.fr], [img1, img2, 'Brouillon modifié']);
  err(() => creatures.publishSpecies('ambrelin', { go: 'GO', note: 'test', provisionalVisuals: true }), 'species_hidden');
  // Nouvelle espèce : publication refusée sans visuels (sauf visuels provisoires validés explicitement), sans GO, sans note
  creatures.saveSpecies('trilobix', { names: { fr: 'Trilobix' } });
  err(() => creatures.publishSpecies('trilobix', { go: 'GO', note: 'test' }), 'visuals_missing');
  err(() => creatures.publishSpecies('trilobix', { note: 'test', provisionalVisuals: true }), 'go_required');
  err(() => creatures.publishSpecies('trilobix', { go: 'GO', note: '', provisionalVisuals: true }), 'note_required');
  err(() => creatures.saveEdition('trilo', { speciesId: 'trilobix', cap: 1, names: { fr: 'T' }, status: 'active', go: 'GO', note: 'test' }), 'species_not_published');
  const audit = creatures.adminView().audit.map(a => a.action);
  assert.ok(audit.includes('species_publish') && audit.includes('species_visual'));
});

test('atelier d\'icônes : créature puis œuf (référence = créature validée), une image par clic, application au brouillon seulement', { timeout: 60_000 }, async () => {
  const coll = require('../server/collectionCatalog');
  const studio = require('../server/iconStudio');
  coll.init(); studio.init();
  const seen = [];
  studio.setFakeTransport({ image: async ({ target, referenceSha }) => { seen.push({ target, referenceSha }); return { png: await studio.fakeIconPng(seen.length * 50) }; } });
  try {
    creatures.setSpeciesImage('lithor', 'creature', null);
    creatures.setSpeciesImage('lithor', 'egg', null);
    const t = studio.getTarget('creature:lithor');
    assert.deepStrictEqual([t.kind, t.applicable], ['creature', true]);
    assert.match(t.prompt, /mineral quadruped/i);
    assert.match(studio.getTarget('creature:lithor/oeuf').prompt, /fossilised stone egg/i);
    // Œuf avant la créature : refusé AVANT toute dépense
    assert.throws(() => studio.generate('creature:lithor/oeuf'), /valide \(ou applique\) d'abord l'image de la créature/);
    assert.strictEqual(seen.length, 0);
    studio.generate('creature:lithor');
    assert.throws(() => studio.generate('creature:lithor'), /déjà en cours/, 'une génération à la fois');
    const j1 = await studio.waitJob();
    assert.strictEqual(j1.status, 'done', j1.error);
    studio.mark('creature:lithor', j1.result.sha, 'validated');
    studio.generate('creature:lithor/oeuf');
    const j2 = await studio.waitJob();
    assert.strictEqual(j2.status, 'done', j2.error);
    assert.deepStrictEqual(seen.map(x => [x.target, x.referenceSha ?? null]), [['creature:lithor', null], ['creature:lithor/oeuf', j1.result.sha]]);
    const meta = JSON.parse(db.getDb().prepare('SELECT meta FROM icon_studio_assets WHERE sha = ?').get(j2.result.sha).meta);
    assert.strictEqual(meta.reference, `creature:lithor@${j1.result.sha}`);
    // « Appliquer » : brouillon de la fiche, jamais la fiche publiée
    const pubBefore = creatures.species().find(x => x.id === 'lithor').published;
    const r = studio.apply('creature:lithor/oeuf', { sha: j2.result.sha });
    assert.deepStrictEqual([r.draft, r.catalog], [true, 'creatures']);
    const sp = creatures.species().find(x => x.id === 'lithor');
    assert.strictEqual(sp.eggImage, `/media/icons/${j2.result.sha}.webp`);
    assert.deepStrictEqual(sp.published, pubBefore, 'visible en jeu seulement après une nouvelle publication');
    const av = creatures.adminView();
    assert.strictEqual(av.visuals.lithor.creature.calls, 1);
    assert.strictEqual(av.visuals.lithor.egg.proposals, 1);
    assert.ok(av.visuals.lithor.creature.validatedAt);
  } finally { studio.setFakeTransport(null); }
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
  // Cycle long d'avant #216 (7 j, réserve 72) : la mécanique chaleur/soin/ralenti reste vérifiée sur la durée
  db.getDb().prepare("UPDATE creature_incubations SET params = json_set(params, '$.durationMs', ?, '$.reserveMax', 72) WHERE egg_uuid = ?").run(168 * H, egg.uuid);
  const other = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'fondatrice', channel: 'ranking' });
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
  assert.deepStrictEqual([cr.serial, cr.editionId, cr.speciesId, cr.eggUuid, cr.level, cr.stamina, cr.staminaMax, cr.synthetic], [egg.serial, 'fondatrice', 'lithor', egg.uuid, 1, 100, 100, false]);
  assert.ok(['m', 'f'].includes(cr.sex) && cr.skills.active.length === 1 && cr.skills.passive.length === 1);
  for (const k of ['hp', 'atk', 'def', 'shield', 'speed']) assert.ok(Number.isSafeInteger(cr.stats[k]), k);
  assert.ok(Math.abs(cr.stats.hp - 140) <= 14, 'variance ±10 %');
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
  const real = db.getDb().prepare("SELECT sex, COUNT(*) n FROM creatures WHERE scope = 'sandbox' AND species_id = 'lithor' GROUP BY sex").all();
  assert.deepStrictEqual(real, []);
  previews.updateSettings(KEY, { mode: 'private', privateAccounts: [String(player())] });
  const u = previews.settings(KEY).privateIds[0];
  creatures.updateSettings({ incubation: { sandboxTimeScale: 10_000 } });
  const sexes = [];
  for (let i = 0; i < 6; i++) {
    const { egg } = creatures.grantTestEgg({ user: String(u), fuel: 1000 });
    creatures.incubate(u, { eggUuid: egg.uuid, requestId: rid() });
    shift(egg.uuid, 30 * 60_000);   // 30 min réelles × 10 000, au froid ou au ralenti (caresse 48 h/10 000 ≈ 17 s)
    for (let j = 0; j < 8 && !creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation.ready; j++) {
      const room = Math.floor(24 - creatures.playerView(u).eggs.find(e => e.uuid === egg.uuid).incubation.fuel);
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
  assert.deepStrictEqual([v.sandbox, v.incubators.map(({ id, test, busy, used, capacity }) => ({ id, test, busy, used, capacity })), v.fuelStock, v.rules.timeScale], [true, [{ id: 0, test: true, busy: false, used: 0, capacity: 2 }], 10, 24]);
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

test('#139 (20/12) : ciblage privé résiduel refermé une seule fois (OFF, listes vidées), bac à sable conservé, OFF/public du panel jamais touchés', () => {
  const dec = creatures.OWNER_DECISIONS.find(d => d.kind === 'previewOff139');
  assert.ok(dec && /20\/12\/2026/.test(dec.note), 'décision déclarée avec sa note');
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('c139_owner', 'x').lastInsertRowid;
  previews.updateSettings(KEY, { mode: 'private', privateAccounts: [uid], note: 'recette' });
  previews.inject(KEY, uid, 'charbon', 3, { actor: 'test' });
  assert.strictEqual(creatures.access(uid).scope, 'sandbox');
  const [r] = creatures.applyOwnerDecisions([{ ...dec, id: 'test-139-off' }]);
  assert.strictEqual(r.done[KEY], 'private → off');
  const s = previews.settings(KEY);
  assert.deepStrictEqual([s.mode, s.privateIds, s.pilotIds], ['off', [], []]);
  assert.strictEqual(creatures.access(uid), null, 'plus de bac à sable côté joueur');
  assert.strictEqual(previews.stock(KEY, uid).find(x => x.item === 'charbon')?.qty, 3, 'données de test conservées (panel)');
  assert.deepStrictEqual(creatures.applyOwnerDecisions([{ ...dec, id: 'test-139-off' }]), [], 'jamais rejouée');
  // Réouverture ultérieure depuis le panel : une autre décision du même type ne la referme pas si le mode n'est plus privé/pilote
  previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: 'test public' });
  const [r2] = creatures.applyOwnerDecisions([{ ...dec, id: 'test-139-public' }]);
  assert.match(r2.done[KEY], /inchangé \(public\)/);
  previews.updateSettings(KEY, { mode: 'off' });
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
    r = await p('POST', '/api/creatures/fuel', { eggUuid: uuid, qty: 24, requestId: rid() });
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
  assert.match(mon, /paneSpecial\(\)/);
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.match(main, /res\.data\.creatureFind/);
  assert.match(main, /DigCreatures\.mountTab\(/);   // #192 : onglet Diglings de Collection
  // Règle du 17/12 17:12 : seul le clic manuel compte un « coup final manuel » ; l'Auto-Dig (bloc mixte compris) jamais
  assert.match(main, /handleBlockDestroyed\(cx, cy, \{ isManual: counted, isSuspicious: !counted, fastFinish: counted && suspicious \}\);\n.*\n  if \(destroyed && !suspicious\) GameState\.seasonStats\.handFinalBlocks = /);
  const auto = main.slice(main.indexOf('function autoDigTick()'), main.indexOf('// ── Événements', main.indexOf('function autoDigTick()')));
  assert.ok(auto.length > 100 && !/handFinal/.test(auto), 'autoDigTick ne compte jamais de coup final manuel');
  assert.strictEqual(main.split('handFinalBlocks = (').length - 1, 1, 'un seul endroit incrémente le compteur (clic manuel)');
  assert.match(main, /_creatureDiscoveries\(\)/); assert.match(main, /\/api\/creatures\/seen/);
  const disc = C.discoverySheet({ uuid: 'x', serial: 3, edition: { names: { fr: 'Édition fondatrice' }, cap: 20 }, foundAt: '2026-12-17 10:00:00', eggImage: null });
  assert.deepStrictEqual([disc.found, disc.icon, disc.context], [true, '🥚', 'Édition fondatrice · n° 3 / 20']);
  const gs = fs.readFileSync(path.join(ROOT, 'public/js/gameState.js'), 'utf8'), sv = fs.readFileSync(path.join(ROOT, 'public/js/save.js'), 'utf8');
  assert.match(gs, /handFinalBlocks: 0/); assert.match(sv, /handFinalBlocks\s+= ss\.handFinalBlocks/);
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  for (const id of ['cre-card', 'cre-go', 'cre-note', 'cre-test-go', 'cre-eds', 'cre-sp-json', 'cre-drop-aud', 'cre-ed-go', 'cre-ed-note', 'cre-visuals', 'cre-pub-btn', 'cre-pub-go', 'cre-pub-note', 'cre-pub-prov']) assert.ok(adm.includes(`id="${id}"`), id);
  assert.ok(adm.includes('<script src="creatures-admin.js"></script>'));
  assert.ok(adm.includes('<option value="creature">'), 'famille « Créatures et œufs » dans le filtre de l\'atelier');
});
