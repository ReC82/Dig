/**
 * #163 — Premier œuf accessible, types de créatures, compatibilité des incubateurs, bestiaire et numéro public individuel
 * (demande du propriétaire du 24/12/2026).
 *
 * Partie 1 (modules, base temporaire) : décision unique (types posés, fiche Mousselin publiée, édition Premiers pas active,
 * premier œuf activé, drapeau `creatures` et quotas Lithor/Parrains intacts, jamais rejouée après un OFF) ; premier œuf
 * (comptes existants éligibles sans attribution automatique, blocs manuels validés ET finis à la main, Auto-Dig exclu,
 * chance progressive, garantie, une seule fois par compte, aucun quota Lithor ni parrainage consommé, invité exclu, retenue
 * anti-bot) ; types (ajout, validation) ; compatibilité des incubateurs (actuel universel, réglage spécialisé appliqué) ;
 * numéro public (#0001…, série publique seulement, jamais réutilisé, migration idempotente, immuable) ; bestiaire
 * (silhouette, sources publiques, espèce de recette absente, découverte après éclosion, collection personnelle).
 * Partie 2 (HTTP réel) : droits admin, vue joueur avec bestiaire, silhouette servie sans l'image d'origine.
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
const dir = makeTmpDir('dig-creatures-163-');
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
const referral     = require('../server/referral');
const referralEgg  = require('../server/referralEgg');

const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #163' });
let seq = 0, seasonId = null;
function newUser(name = `cr163_${++seq}`) {
  return Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', '2026-01-01 00:00:00').lastInsertRowid);
}
const rank = (uid, manual, depth = 50) => db.getDb().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(seasonId, uid, manual, manual, depth);
/** Une « sauvegarde » : `manual` blocs manuels validés au total, `hand` blocs finis d'un coup manuel (compteur de saison). */
const save = (uid, manual, hand, opts = {}) => { rank(uid, manual); return creatures.processStarter(uid, { seasonStats: { handFinalBlocks: hand }, ...opts }); };
const never = () => 0.999999, always = () => 0;
const issued = id => creatures.editions().find(e => e.id === id).issued;

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init();
  referral.init(); referralEgg.init();
  seasonId = db.getDb().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? db.getDb().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
  assert.strictEqual(newUser('lody'), 1);
  pub('inventory'); pub('village');
  // Situation de la production : #153 et #157 déjà appliquées
  creatures.applyFoundingOpening(); creatures.applyIncubator157();
});

test('types initiaux, édition Premiers pas et canal « starter » distincts de Lithor et du parrainage', () => {
  // #177 : Glace, Foudre, Air ajoutés APRÈS les 6 types initiaux (ordre et identifiants conservés)
  assert.deepStrictEqual(creatures.types().map(t => t.id), ['roche', 'feu', 'nature', 'eau', 'cristal', 'terre', 'glace', 'foudre', 'air', 'esprit']);
  const e = creatures.editions().find(x => x.id === 'premiers_pas');
  assert.deepStrictEqual([e.speciesId, e.status, e.channels.starter.quota, e.channels.mining.quota, e.minDepth], ['mousselin', 'draft', 1_000_000, 0, 0]);
  assert.strictEqual(creatures.editions().find(x => x.id === 'fondatrice').channels.starter.quota, 0);
  assert.strictEqual(creatures.settings().starter.enabled, false, 'OFF avant la décision');
  assert.strictEqual(creatures.processStarter(1, { seasonStats: { handFinalBlocks: 10 } }), null);
});

test('décision #163 unique : types posés, Mousselin publié, édition active, premier œuf ON, incubation publique et quotas intacts', () => {
  const flag = previews.settings('creatures').mode;
  const lithor = issued('fondatrice'), parr = issued('parrains');
  db.getDb().prepare("UPDATE creature_species SET type_id = NULL WHERE id IN ('lithor', 'taupyre')").run();   // base de prod : colonne neuve
  const r = creatures.applyStarter163();
  assert.ok(r && r.id === creatures.STARTER_163.id, JSON.stringify(r));
  const sp = id => creatures.species().find(x => x.id === id);
  assert.deepStrictEqual([sp('lithor').typeId, sp('taupyre').typeId, sp('opalisse').typeId, sp('mousselin').typeId], ['roche', 'feu', 'cristal', 'nature']);
  assert.strictEqual(sp('mousselin').catalogStatus, 'published');
  assert.strictEqual(sp('mousselin').published.image, '/media/icons/8bdab4a562d29c63.webp', 'visuel créature définitif importé');
  assert.strictEqual(sp('mousselin').published.eggImage, '/media/icons/aa153d3bf339de6c.webp', 'visuel œuf définitif importé');
  assert.strictEqual(r.done.species, 'publiée (visuels définitifs)');
  assert.strictEqual(creatures.editions().find(x => x.id === 'premiers_pas').status, 'active');
  const s = creatures.settings().starter;
  assert.deepStrictEqual([s.enabled, s.epoch, s.editionId, s.guaranteeBlocks], [true, 1, 'premiers_pas', 150]);
  assert.strictEqual(previews.settings('creatures').mode, flag, 'incubation publique : drapeau inchangé');
  assert.deepStrictEqual([issued('fondatrice'), issued('parrains')], [lithor, parr]);
  // Jamais rejouée, même après un OFF du panel ; un type choisi au panel n'est jamais écrasé
  creatures.updateSettings({ starter: { enabled: false } });
  assert.strictEqual(creatures.applyStarter163(), null);
  assert.strictEqual(creatures.settings().starter.enabled, false);
  creatures.updateSettings({ starter: { enabled: true } });
  assert.strictEqual(creatures.settings().starter.epoch, 2, 'réactivation = nouveau point de départ');
});

test('chance progressive et garantie (barème par défaut)', () => {
  const s = creatures.settings().starter;
  assert.strictEqual(creatures.starterChance(1, s), 0.003);
  assert.ok(Math.abs(creatures.starterChance(101, s) - 0.033) < 1e-12);
  assert.strictEqual(creatures.starterChance(150, s), 1);
  const p = n => creatures.starterWindowChance(0, n, s);
  assert.ok(p(50) > 0.3 && p(50) < 0.5, `50 blocs : ${p(50)}`);
  assert.ok(p(100) > 0.75 && p(100) < 0.9, `100 blocs : ${p(100)}`);
  assert.strictEqual(p(150), 1);
  assert.ok(creatures.starterWindowChance(100, 120, s) > creatures.starterWindowChance(0, 20, s), 'chance croissante');
});

test('premier œuf : comptes existants sans attribution automatique, blocs manuels finis à la main, garantie, une seule fois', () => {
  const u = newUser();
  // Compte existant avec beaucoup de blocs passés : rien n'est attribué au premier passage (point de départ)
  rank(u, 5000);
  assert.strictEqual(creatures.processStarter(u, { seasonStats: { handFinalBlocks: 5000 }, rand: always }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 0);
  // Blocs manuels validés mais achevés par l'Auto-Dig (compteur « à la main » immobile) : rien n'est compté
  assert.strictEqual(save(u, 5040, 5000, { rand: always }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 0);
  // Ancien client sans compteur : rien
  rank(u, 5060); assert.strictEqual(creatures.processStarter(u, { seasonStats: {}, rand: always }), null);
  // Blocs finis à la main, sans chance : la progression monte
  assert.strictEqual(save(u, 5100, 5040, { rand: never }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 40);
  // Le compteur client ne peut pas dépasser les blocs validés par le serveur
  assert.strictEqual(save(u, 5110, 5400, { rand: never }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 50);
  // Saut aberrant (> 500 blocs en une sauvegarde) : ignoré
  assert.strictEqual(save(u, 6000, 6000, { rand: never }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 50);
  // Garantie : même avec un tirage défavorable, l'œuf arrive au bloc 150
  assert.strictEqual(save(u, 6099, 6099, { rand: never }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 149);
  const lithor = issued('fondatrice'), parr = issued('parrains');
  const f = save(u, 6100, 6100, { rand: never });
  assert.ok(f && f.starter && f.serial === 1 && f.cap === null, JSON.stringify(f));
  assert.deepStrictEqual([issued('fondatrice'), issued('parrains'), issued('premiers_pas')], [lithor, parr, 1], 'aucun quota Lithor / Parrains consommé');
  // Une seule fois par compte
  assert.strictEqual(save(u, 6200, 6200, { rand: always }), null);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'starter' AND owner_id = ?").get(u).n, 1);
  const sp = creatures.starterProgress(u);
  assert.deepStrictEqual([sp.live, sp.found, sp.blocks, sp.guarantee], [true, true, 150, 150]);
  assert.ok(sp.eggImage === null || /^\//.test(sp.eggImage), 'visuel publié de l\'œuf (ou rien), jamais l\'espèce');
  // Vue joueur : œuf réel conservé, édition sans plafond affiché, incubation publique fermée
  const v = creatures.playerView(u);
  const egg = v.eggs.find(e => e.uuid === f.uuid);
  assert.deepStrictEqual([egg.channel, egg.edition.cap, egg.canIncubate, v.publicIncubation], ['starter', null, false, false]);
  err(() => creatures.incubate(u, { eggUuid: f.uuid, requestId: rid() }), 'incubation_closed');
});

test('premier œuf : tirage chanceux avant la garantie, invité et retenue anti-bot exclus, concurrence sans doublon', () => {
  const u = newUser();
  save(u, 10, 10);                                           // point de départ
  const f = save(u, 30, 30, { rand: always });
  assert.ok(f && f.starter, 'tirage favorable');
  assert.strictEqual(JSON.parse(db.getDb().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(f.uuid).provenance).blocks, 20);
  // Invité (compte inexistant) : rien, aucun compteur
  assert.strictEqual(creatures.processStarter(999_999, { seasonStats: { handFinalBlocks: 100 }, rand: always }), null);
  assert.strictEqual(db.getDb().prepare('SELECT COUNT(*) n FROM creature_starter_cursors WHERE user_id = 999999').get().n, 0);
  // Double émission impossible (clé unique) même par un appel direct
  const again = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'premiers_pas', channel: 'starter', mintKey: `starter:${u}` });
  assert.strictEqual(again.duplicate, true);
  assert.strictEqual(db.getDb().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'starter' AND owner_id = ?").get(u).n, 1);
  // OFF du panel : plus rien n'est compté ni attribué
  const w = newUser();
  save(w, 0, 0);
  creatures.updateSettings({ starter: { enabled: false } });
  assert.strictEqual(save(w, 200, 200, { rand: always }), null);
  creatures.updateSettings({ starter: { enabled: true } });
  save(w, 210, 210);                                          // nouvelle activation : nouveau point de départ
  assert.strictEqual(creatures.starterProgress(w).blocks, 0);
});

test('premier œuf (recette du 24/12) : coup sur un bloc non fini, bombes et charges ne comptent ni ne tirent ; gagnant avant 150', () => {
  const u = newUser();
  save(u, 100, 40);                                          // point de départ
  // Coups sur un bloc encore debout : aucun bloc validé ni fini à la main → aucun tirage, même avec un tirage gagnant
  assert.strictEqual(save(u, 100, 40, { rand: always }), null);
  // Bombes / charges à minerai (#146) : le client n'incrémente ni manualBlocks ni handFinalBlocks ; si seul le compteur
  // « à la main » restait immobile (Auto-Dig, bombe), rien n'est compté
  assert.strictEqual(save(u, 105, 40, { rand: always }), null);
  assert.strictEqual(creatures.starterProgress(u).blocks, 0);
  // Les blocs manuels validés finis à la main comptent : premier bloc éligible, tirage gagnant → œuf au bloc 1
  const f = save(u, 106, 41, { rand: always });
  assert.ok(f && f.starter, 'œuf gagné bien avant la garantie');
  assert.strictEqual(JSON.parse(db.getDb().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(f.uuid).provenance).blocks, 1);
  // Fenêtre de découverte : l'œuf n'est pas « vu » tant que le joueur n'a pas fermé la fenêtre (seen_at NULL)
  assert.strictEqual(creatures.playerView(u).eggs.find(e => e.uuid === f.uuid).seen, false);
  assert.strictEqual(creatures.markSeen(u, { eggUuid: f.uuid }).changed, true);
  assert.strictEqual(creatures.markSeen(u, { eggUuid: f.uuid }).changed, false, 'acquittement idempotent');
  assert.strictEqual(creatures.playerView(u).eggs.find(e => e.uuid === f.uuid).seen, true);
});

test('nom collectif « Digling / Diglings » : défaut, vue joueur, réglage du panel validé (4 langues), sans toucher aux espèces', () => {
  const nm = creatures.settings().naming;
  assert.deepStrictEqual([nm.singular.fr, nm.plural.fr, nm.singular.es, nm.plural.nl], ['Digling', 'Diglings', 'Digling', 'Diglings']);
  const u = newUser();
  assert.deepStrictEqual(creatures.playerView(u).naming, nm);
  const species = JSON.stringify(creatures.species().map(s => [s.id, s.names]));
  creatures.updateSettings({ naming: { plural: { en: 'Diglets' } } });
  assert.strictEqual(creatures.settings().naming.plural.en, 'Diglets');
  assert.strictEqual(creatures.settings().naming.plural.fr, 'Diglings', 'autres langues inchangées');
  err(() => creatures.updateSettings({ naming: { singular: { fr: '' } } }), 'bad_naming');
  err(() => creatures.updateSettings({ naming: { singular: { fr: '<b>x</b>' } } }), 'bad_naming');
  err(() => creatures.updateSettings({ naming: { singular: { fr: 'x'.repeat(30) } } }), 'bad_naming');
  creatures.updateSettings({ naming: { plural: { en: 'Diglings' } } });
  assert.strictEqual(JSON.stringify(creatures.species().map(s => [s.id, s.names])), species, 'espèces et identifiants intacts');
});

test('réglages du premier œuf bornés ; types ajoutés et validés ; espèce typée', () => {
  err(() => creatures.updateSettings({ starter: { guaranteeBlocks: 0 } }), 'bad_setting');
  err(() => creatures.updateSettings({ starter: { baseChancePerMillion: -1 } }), 'bad_setting');
  err(() => creatures.updateSettings({ starter: { editionId: 'nope' } }), 'bad_edition');
  creatures.updateSettings({ starter: { guaranteeBlocks: 200, stepPerMillion: 100 } });
  assert.deepStrictEqual([creatures.settings().starter.guaranteeBlocks, creatures.settings().starter.stepPerMillion], [200, 100]);
  creatures.updateSettings({ starter: { guaranteeBlocks: 150, stepPerMillion: 300 } });
  err(() => creatures.saveType('Bad Id', { names: { fr: 'x' } }), 'bad_id');
  err(() => creatures.saveType('glace', { names: { en: 'Ice' } }), 'bad_text');
  const t = creatures.saveType('glace', { names: { fr: 'Glace', en: 'Ice' }, icon: '❄️', color: '#9fd8ff', sort: 70 });
  assert.deepStrictEqual([t.id, t.status, t.names.fr], ['glace', 'active', 'Glace']);
  creatures.saveType('glace', { status: 'hidden' });
  assert.strictEqual(creatures.types().find(x => x.id === 'glace').status, 'hidden');
  err(() => creatures.saveSpecies('mousselin', { typeId: 'inconnu' }), 'bad_type');
  err(() => creatures.saveSpecies('mousselin', { bestiary: 'peut-etre' }), 'bad_bestiary');
  assert.strictEqual(creatures.saveSpecies('mousselin', { typeId: 'nature' }).typeId, 'nature');
});

test('compatibilité des incubateurs : actuel universel, réglage spécialisé appliqué au placement', () => {
  assert.deepStrictEqual(creatures.settings().compat, { incubateur: ['*'] });
  for (const t of ['roche', 'feu', 'nature', null]) assert.strictEqual(creatures.incubatorAccepts('incubateur', t), true);
  assert.strictEqual(creatures.incubatorAccepts('futur_incubateur_inconnu', 'feu'), true, 'sans réglage : universel');
  err(() => creatures.updateSettings({ compat: { inconnu: ['*'] } }), 'bad_incubator');
  err(() => creatures.updateSettings({ compat: { incubateur: ['plasma'] } }), 'bad_type');
  err(() => creatures.updateSettings({ compat: { incubateur: [] } }), 'bad_setting');
  creatures.updateSettings({ compat: { incubateur: ['roche'] } });
  assert.deepStrictEqual([creatures.incubatorAccepts('incubateur', 'roche'), creatures.incubatorAccepts('incubateur', 'nature')], [true, false]);
  // Œuf de recette (Opalisse, cristal) refusé par un incubateur réglé « roche » ; accepté de nouveau en universel
  const RICH = { pierre: 1000, gres: 1000, charbon: 1000, granite: 1000, minerai_fer: 1000, quartz: 50, obsidienne: 50 };
  db.upsertUserSave(1, JSON.stringify({ coins: 1_000_000, coinsCents: 100_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const [it, q] of Object.entries(RICH)) monuments.adjustStock('real', 1, it, q, { kind: 'mined' });
  village.buyLand(1, { requestId: rid() });
  village.build(1, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(1, { px: 4, py: 3, requestId: rid() });
  village.build(1, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  const g = creatures.grantOwnerTestEgg({ username: 'lody', confirm: 'GO', attempt: 0 });
  err(() => creatures.incubate(1, { eggUuid: g.egg.uuid, requestId: rid() }), 'incubator_incompatible');
  creatures.updateSettings({ compat: { incubateur: ['*'] } });
  assert.strictEqual(creatures.incubate(1, { eggUuid: g.egg.uuid, requestId: rid() }).duplicate, false);
});

test('numéro public : série publique seulement, attribué à l\'éclosion, jamais réutilisé, migration idempotente et immuable', () => {
  const c = db.getDb();
  const mk = (uid, { synthetic = 0, test = 0, scope = 'real' } = {}) => {
    const egg = crypto.randomUUID(), uuid = crypto.randomUUID();
    c.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, ?, ?, ?, 'premiers_pas', 'mousselin', 1, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(uuid, scope, synthetic, egg, uid, uid, test);
    return uuid;
  };
  const before = c.prepare('SELECT last FROM creature_public_counter').get().last;
  // Créatures « existantes » sans numéro (avant #163) : la migration les numérote dans l'ordre, une seule fois
  const u = newUser();
  const a = mk(u), b = mk(u), t = mk(u, { test: 1 }), sy = mk(u, { synthetic: 1 }), sb = mk(u, { scope: 'sandbox', synthetic: 1 });
  creatures.init(); creatures.init();
  const no = id => c.prepare('SELECT public_no FROM creatures WHERE uuid = ?').get(id).public_no;
  assert.deepStrictEqual([no(a), no(b)], [before + 1, before + 2]);
  assert.deepStrictEqual([no(t), no(sy), no(sb)], [null, null, null], 'recette et données synthétiques hors série publique');
  assert.strictEqual(creatures.publicId(1), '#0001');
  assert.strictEqual(creatures.publicId(12345), '#12345');
  // Immuable, jamais réutilisé
  assert.throws(() => c.prepare('UPDATE creatures SET public_no = 99 WHERE uuid = ?').run(a), /immuable/);
  assert.throws(() => c.prepare('UPDATE creature_public_counter SET last = 0').run(), /réutilisé/);
  assert.throws(() => c.prepare('INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, public_no) VALUES (?, \'real\', 0, ?, \'x\', \'x\', 1, 1, 1, \'m\', \'commun\', \'normal\', \'{}\', \'{}\', 1, 1, ?)').run(crypto.randomUUID(), crypto.randomUUID(), no(a)), /UNIQUE/);
});

test('éclosion réelle publique : numéro attribué dans la transaction (série publique) ; œuf de recette sans numéro', () => {
  const c = db.getDb();
  // Œuf public réel incubé via l'avant-première (bac à sable fermé ici : incubation directe en base, comme une incubation finie)
  const u = newUser();
  const egg = creatures.mintEgg({ scope: 'real', userId: u, editionId: 'premiers_pas', channel: 'starter', mintKey: `starter:${u}` });
  c.prepare("UPDATE creature_eggs SET status = 'incubating' WHERE uuid = ?").run(egg.uuid);
  const p = { durationMs: 1000, fuelPerHour: 0, reserveMax: 1, careMs: 3_600_000, careExpired: 'pause', slowPct: 0, fuelItem: 'charbon', timeScale: 1 };
  c.prepare(`INSERT INTO creature_incubations (scope, user_id, egg_uuid, building_id, started_ms, last_tick_ms, last_care_ms, progress_ms, params) VALUES ('real', ?, ?, 999, ?, ?, ?, 1000, ?)`)
    .run(u, egg.uuid, Date.now(), Date.now(), Date.now(), JSON.stringify(p));
  pub('creatures');                                         // incubation publique ouverte POUR CE TEST seulement
  try {
    const last = c.prepare('SELECT last FROM creature_public_counter').get().last;
    const h = creatures.hatch(u, { eggUuid: egg.uuid, requestId: rid() });
    assert.strictEqual(h.result.creature.publicNo, last + 1);
    assert.strictEqual(h.result.creature.publicId, creatures.publicId(last + 1));
    // Éclosion rejouée (même clé) : même créature, aucun numéro de plus
    const b = creatures.bestiary(u);
    const ms = b.species.find(x => x.id === 'mousselin');
    assert.ok(ms && ms.discovered && ms.mine.length === 1 && ms.mine[0].publicId === h.result.creature.publicId, JSON.stringify(ms));
    assert.strictEqual(c.prepare('SELECT last FROM creature_public_counter').get().last, last + 1);
  } finally { previews.updateSettings('creatures', { mode: 'off' }); }
});

test('bestiaire : silhouettes, sources publiques, recette absente, aucune donnée d\'un autre joueur', () => {
  const u = newUser();
  const b = creatures.bestiary(u);
  const keys = b.species.map(x => x.key);
  assert.ok(b.total >= 3, JSON.stringify(keys));
  assert.strictEqual(b.discovered, 0);
  for (const x of b.species) {
    assert.strictEqual(x.discovered, false);
    assert.strictEqual(x.names, undefined, 'nom caché tant que non découvert');
    assert.strictEqual(x.descriptions, undefined);
    assert.ok(!/lithor|taupyre|mousselin|opalisse/.test(JSON.stringify(x)), `aucun indice nominatif : ${JSON.stringify(x)}`);
    assert.ok(x.type && x.rarity, 'type et rareté visibles');
  }
  const kinds = b.species.flatMap(x => x.sources.map(s => s.kind)).sort();
  assert.deepStrictEqual(kinds, ['mining', 'referral', 'starter']);
  const mining = b.species.flatMap(x => x.sources).find(s => s.kind === 'mining');
  assert.strictEqual(mining.chancePerMillion, undefined, 'jamais la probabilité');
  assert.deepStrictEqual([mining.materialId, mining.minDepth], ['diamant', 250]);
  // Espèce de recette (Opalisse) : jamais listée, même pour le compte de recette qui en a un œuf
  assert.ok(!creatures.bestiary(1).species.some(x => x.type?.id === 'cristal'));
  // Masquée au panel : disparaît ; affichée de force : visible
  creatures.saveSpecies('taupyre', { bestiary: 'hidden' });
  assert.strictEqual(creatures.bestiary(u).total, b.total - 1);
  creatures.saveSpecies('taupyre', { bestiary: 'auto' });
  // Vue joueur complète : bestiaire + progression du premier œuf, sans l'œuf des autres
  const v = creatures.playerView(u);
  assert.ok(v.bestiary && v.starter && v.types.length >= 6);
  assert.strictEqual(v.eggs.length, 0);
});

test('silhouette mystère : image noircie (alpha conservé), clé opaque, inconnue → null', async () => {
  const sharp = require('sharp');
  const b = creatures.bestiary(newUser());
  const x = b.species.find(s => s.silhouette);
  assert.ok(x, 'au moins une espèce publiée avec image (Lithor / Taupyre)');
  const key = /\/([0-9a-f]{16})\.webp$/.exec(x.silhouette)[1];
  const bytes = await creatures.silhouette(key);
  assert.ok(Buffer.isBuffer(bytes) && bytes.length > 50);
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let opaque = 0, bright = 0;
  for (let i = 0; i < data.length; i += info.channels) { if (data[i + 3] > 128) { opaque++; if (data[i] > 80 || data[i + 1] > 80 || data[i + 2] > 90) bright++; } }
  assert.ok(opaque > 100 && bright / opaque < 0.02, `silhouette sombre (${bright}/${opaque})`);
  assert.strictEqual(await creatures.silhouette('0123456789abcdef'), null);
  assert.strictEqual(await creatures.silhouette('../x'), null);
});

// ── Partie 2 : HTTP réel ───────────────────────────────────────────────────────

const PORT = process.env.DIG_TEST_PORT_CREATURES_163 || '3296';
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
    const type = res.headers.get('content-type') || '';
    return { status: res.status, type, body: type.includes('json') ? await res.json().catch(() => null) : Buffer.from(await res.arrayBuffer()) };
  };
}

test('HTTP : droits admin, activation du premier œuf au panel, bestiaire joueur, silhouette', { timeout: 120_000 }, async () => {
  const hdir = makeTmpDir('dig-creatures-163-http-');
  const env = { ...process.env, NODE_ENV: 'test', PORT, RATE_LIMIT: 'off', SESSIONS_DIR: path.join(hdir, 'sessions'), DB_FILE: path.join(hdir, 'http.sqlite'),
    ADMIN_SECRET: ADMIN, SESSION_SECRET: crypto.randomBytes(16).toString('hex'), DIG_AI_FAKE: '1' };
  const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  try {
    let up = false;
    for (let i = 0; i < 150 && !up; i++) { try { await fetch(`${BASE}/api/version`); up = true; } catch (_) { await sleep(100); } }
    assert.ok(up, log);
    const admin = (m, u, b) => client()(m, u, b, { Authorization: `Bearer ${ADMIN}` });
    const p1 = client(), guest = client();
    assert.strictEqual((await p1('POST', '/api/register', { username: 'mineur163', email: 'm163@example.invalid', password: 'secret123' })).status, 200);
    // Avant activation : aucune vue créatures (404), invité 401
    assert.strictEqual((await p1('GET', '/api/creatures')).status, 404);
    assert.strictEqual((await guest('GET', '/api/creatures')).status, 401);
    for (const c of [guest, p1]) {
      const r = await c('PUT', '/api/admin/creatures/types/glace', { names: { fr: 'Glace' } });
      assert.ok([401, 403].includes(r.status), String(r.status));
    }
    // Activation au panel (même parcours que la décision) : fiche, édition, premier œuf
    let r = await admin('POST', '/api/admin/creatures/species/mousselin/publish', { go: 'GO', note: 'test #163', provisionalVisuals: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await admin('PUT', '/api/admin/creatures/editions/premiers_pas', { status: 'active', go: 'GO', note: 'test #163' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    r = await admin('PUT', '/api/admin/creatures/settings', { starter: { enabled: true } });
    assert.deepStrictEqual([r.status, r.body.settings.starter.enabled, r.body.starterStats.eggs], [200, true, 0]);
    r = await admin('PUT', '/api/admin/creatures/types/glace', { names: { fr: 'Glace', en: 'Ice' }, icon: '❄️', color: '#9fd8ff' });
    assert.deepStrictEqual([r.status, r.body.item.id, r.body.types.some(t => t.id === 'glace')], [200, 'glace', true]);
    r = await admin('PUT', '/api/admin/creatures/settings', { compat: { incubateur: ['*'] } });
    assert.strictEqual(r.status, 200);
    // Joueur : bestiaire visible, progression du premier œuf
    r = await p1('GET', '/api/creatures');
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.deepStrictEqual([r.body.starter.live, r.body.starter.blocks, r.body.starter.guarantee], [true, 0, 150]);
    const ms = r.body.bestiary.species.find(x => x.sources.some(s => s.kind === 'starter'));
    assert.ok(ms && !ms.discovered && ms.type.id === 'nature', JSON.stringify(r.body.bestiary));
    // Silhouette : clé inconnue → 404 ; l'URL ne contient jamais l'empreinte de l'image d'origine
    assert.strictEqual((await p1('GET', '/media/creatures/silhouette/0123456789abcdef.webp')).status, 404);
    assert.strictEqual((await p1('GET', '/media/creatures/silhouette/../../x')).status, 404);
    const sil = r.body.bestiary.species.find(x => x.silhouette);
    if (sil) {
      const img = await guest('GET', sil.silhouette);
      assert.deepStrictEqual([img.status, img.type], [200, 'image/webp']);
      assert.ok(img.body.length > 50);
      const pubs = (await admin('GET', '/api/admin/creatures')).body.species.map(s => s.published?.image).filter(Boolean);
      for (const u of pubs) assert.ok(!sil.silhouette.includes(u.slice(13, 29)), 'empreinte d\'origine absente');
    }
  } finally {
    server.kill('SIGTERM');
    await new Promise(res => server.once('exit', res));
  }
});
