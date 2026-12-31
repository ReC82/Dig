/**
 * #177 — Collection fossile multi-types : 9 types, une espèce fossile par type (Lithor + 8 nouvelles), éditions de 20 œufs,
 * 1 par joueur et par édition, UN SEUL jet de 10 % par bloc légendaire éligible ≥ 250 m pour tout le pool, type tiré
 * uniformément parmi les éditions accessibles (épuisée / déjà détenue = exclue sans nouveau jet), Rage naturelle incluse
 * (potions, extension VIP, runes exclues), décision unique jamais rejouée, sources réservées intactes, vue joueur sans
 * divulgation du Digling.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-fossil-177-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const rage         = require('../server/rage');
const creatures    = require('../server/creatures');
const FOSSIL       = require('../server/fossilCollection177');

let seq = 0, seasonId = null;
const conn = () => db.getDb();
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`f177_${++seq}`, 'x').lastInsertRowid;
const setManual = (uid, n, depth) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(seasonId, uid, n, n, depth);
const setValid = (uid, mat, n) => conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
  ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value`).run(uid, `blocks:${mat}`, n);
function save(uid, { manual, depth = 400, hand = manual, dHand = 0, dValid = dHand }, opts = {}) {
  setManual(uid, manual, depth);
  setValid(uid, 'diamant', dValid);
  return creatures.processSave(uid, { seasonStats: { handFinalBlocks: hand, handFinalByType: { diamant: dHand, pierre: 3 } }, ...opts });
}
/** Tirage scripté : renvoie les valeurs dans l'ordre et compte les appels. */
function seqRand(values) { const r = () => { r.calls++; return values.length ? values.shift() : 0.99; }; r.calls = 0; return r; }
/** Joueur prêt à tirer : curseur posé (premier passage), puis `k` diamants éligibles par appel de go(). */
function player() {
  const u = newUser();
  let m = 100, d = 0;
  save(u, { manual: m, depth: 300, dHand: d }, { rand: () => 0 });
  return { u, go(rand, k = 1) { m += 10; d += k; return save(u, { manual: m, depth: 300 + m, dHand: d }, { rand }); } };
}
const POOL = () => creatures.dropPool();

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); village.init(); rage.init();
  require('../server/collectionCatalog').init(); require('../server/iconStudio').init();
  creatures.init();
  seasonId = conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
  // État de production avant #177 : Édition fondatrice ouverte (#153) avec les matériaux légendaires (24/12)
  for (const d of [{ id: creatures.FOUNDING_153.id, kind: 'founding153' }, { id: creatures.LEGENDARY_153.id, kind: 'legendary153' }]) {
    const r = creatures.applyOwnerDecisions([d]);
    assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
  }
});

test('catalogue : 9 types, 8 espèces fossiles originales (noms identiques dans les 4 langues), régimes 3/3/2 + Lithor proposé omnivore', () => {
  const ids = creatures.types().map(t => t.id);
  for (const t of ['roche', 'feu', 'nature', 'eau', 'cristal', 'terre', 'glace', 'foudre', 'air']) assert.ok(ids.includes(t), `type ${t}`);
  assert.strictEqual(FOSSIL.FOSSIL_SPECIES_177.length, 8);
  const covered = new Set(['roche', ...FOSSIL.FOSSIL_SPECIES_177.map(s => s.typeId)]);
  assert.strictEqual(covered.size, 9, 'un type par espèce fossile, Roche couvert par Lithor');
  const reserved = ['lithor', 'ambrelin', 'taupyre', 'opalisse', 'mousselin', 'givrelutin'];
  for (const s of FOSSIL.FOSSIL_SPECIES_177) {
    assert.ok(!reserved.includes(s.id));
    assert.strictEqual(new Set(Object.values(s.names)).size, 1, `${s.id} : même nom partout`);
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(s.descriptions[l] && s.descriptions[l].length > 40, `${s.id} description ${l}`);
    const row = creatures.species().find(x => x.id === s.id);
    assert.strictEqual(row.typeId, s.typeId);
    assert.strictEqual(row.diet, s.diet, 'régime conservé comme métadonnée');
    assert.deepStrictEqual(row.incubation, { durationHours: 24, fuelPerHour: 1, reserveMax: 24, careIntervalHours: 48, careExpired: 'slow', slowPct: 50 }, 'durées normales (Lithor)');
  }
  const diets = FOSSIL.FOSSIL_SPECIES_177.reduce((a, s) => ({ ...a, [s.diet]: (a[s.diet] || 0) + 1 }), {});
  assert.deepStrictEqual(diets, { carnivore: 3, herbivore: 3, omnivore: 2 });
  assert.strictEqual(FOSSIL.LITHOR_DIET_PROPOSAL, 'omnivore');
  assert.strictEqual(creatures.species().find(x => x.id === 'lithor').diet, null, 'Lithor non modifié (#170 tranchera)');
  for (const e of FOSSIL.FOSSIL_EDITIONS_177) {
    assert.deepStrictEqual([e.cap, e.channels.mining, e.minDepth], [20, 20, 250]);
    const reservedEd = creatures.editions().filter(x => ['parrains', 'recette', 'premiers_pas', 'noel_2026'].includes(x.id)).map(x => x.speciesId);
    assert.ok(!reservedEd.includes(e.speciesId));
  }
});

test('audit des raretés : légendaire au-dessus d\'épique ; pool = légendaires + diamant, épiques exclus', () => {
  const R = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
  assert.ok(R.indexOf('legendaire') > R.indexOf('epique'));
  const mats = creatures.dropMaterials();
  assert.ok(mats.includes('diamant'));
  for (const id of mats) assert.strictEqual(monuments.materials().get(id).rarity, 'legendaire', id);
  for (const m of monuments.materials().values()) if (m.rarity === 'epique') assert.ok(!mats.includes(m.id), `${m.id} épique exclu`);
});

test('décision #177 : publiée une fois (visuels définitifs), éditions actives, pool fondatrice + 8, drop ni activé ni modifié, sources réservées intactes', () => {
  const before = creatures.settings().drop;
  const reservedBefore = creatures.editions().filter(e => ['parrains', 'recette', 'premiers_pas', 'noel_2026'].includes(e.id)).map(e => [e.id, e.status, e.cap]);
  const r = creatures.applyOwnerDecisions([{ id: creatures.FOSSIL_177.id, kind: 'fossil177' }]);
  assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
  for (const s of FOSSIL.FOSSIL_SPECIES_177) {
    const sp = creatures.species().find(x => x.id === s.id);
    assert.strictEqual(sp.catalogStatus, 'published', `${s.id} publiée`);
    assert.match(sp.image, /^\/media\/icons\/[0-9a-f]{16}\.webp$/);
    assert.match(sp.eggImage, /^\/media\/icons\/[0-9a-f]{16}\.webp$/);
    assert.notStrictEqual(sp.image, sp.eggImage);
    assert.strictEqual(creatures.editions().find(e => e.id === `fossile_${s.typeId}`).status, 'active');
  }
  assert.deepStrictEqual(POOL(), ['fondatrice', ...FOSSIL.FOSSIL_EDITIONS_177.map(e => e.id)]);
  const after = creatures.settings().drop;
  for (const k of ['enabled', 'chancePerMillion', 'maxPerPlayerPerEdition', 'editionId', 'epoch', 'materialId', 'materialRarity']) assert.deepStrictEqual(after[k], before[k], k);
  assert.deepStrictEqual(creatures.editions().filter(e => ['parrains', 'recette', 'premiers_pas', 'noel_2026'].includes(e.id)).map(e => [e.id, e.status, e.cap]), reservedBefore);
  const f = creatures.editions().find(e => e.id === 'fondatrice');
  assert.deepStrictEqual([f.cap, f.channels.mining.quota, f.minDepth, f.speciesId], [20, 20, 250, 'lithor'], 'fondatrice inchangée');
  assert.deepStrictEqual(creatures.applyOwnerDecisions([{ id: creatures.FOSSIL_177.id, kind: 'fossil177' }]), [], 'jamais rejouée');
  // visuels importés dans l'atelier avec leur coût
  const calls = conn().prepare("SELECT COUNT(*) n FROM icon_studio_calls WHERE target LIKE 'creature:%' AND target NOT LIKE 'creature:lithor%'").get().n;
  assert.ok(calls >= 16, `16 appels journalisés (${calls})`);
});

test('pool réglable au panel : éditions inconnues ou sans quota minage refusées, ordre conservé', () => {
  assert.throws(() => creatures.updateSettings({ drop: { editionIds: ['fondatrice', 'inconnue'] } }), /inconnue/);
  assert.throws(() => creatures.updateSettings({ drop: { editionIds: ['fondatrice', 'premiers_pas'] } }), /quota minage/);
  const keep = POOL();
  creatures.updateSettings({ drop: { editionIds: [...keep, 'fondatrice'] } });
  assert.deepStrictEqual(POOL(), keep, 'doublon retiré');
});

test('UN seul jet par bloc pour tout le pool (10 %), type uniforme parmi les accessibles ; palier 249/250/251', () => {
  const p = player();
  let r = seqRand([0.1]);
  assert.strictEqual(p.go(r), null, '0,1 ≥ 10 % : perdu');
  assert.strictEqual(r.calls, 1, 'un seul jet pour 9 éditions actives (jamais 9 jets indépendants)');
  r = seqRand([0.0999, (4 + 0.5) / 9]);
  const f = p.go(r);
  assert.ok(f, 'gagné');
  assert.strictEqual(r.calls, 2, 'jet + choix du type');
  assert.strictEqual(f.editionId, POOL()[4], 'choix uniforme : 5e édition accessible');
  assert.strictEqual(f.count, 1);
  // 3 blocs dans un même envoi : 3 jets (au plus un œuf par bloc), types distincts
  r = seqRand([0.01, 0.0, 0.5, 0.01, 0.0]);
  const g = p.go(r, 3);
  assert.strictEqual(r.calls, 5, '3 jets + 2 choix (le 2e bloc perd)');
  assert.strictEqual(g.count, 2);
  const mine = conn().prepare("SELECT edition_id FROM creature_eggs WHERE scope = 'real' AND original_owner_id = ?").all(p.u).map(x => x.edition_id);
  assert.strictEqual(new Set(mine).size, mine.length, 'jamais deux œufs de la même édition');
  // palier : profondeur validée 249 → 250 (bloc 249) : rien ; 250 → 251 (bloc 250) : éligible
  const u = newUser();
  setValid(u, 'diamant', 0);
  creatures.processSave(u, { seasonStats: { handFinalBlocks: 10, handFinalByType: { diamant: 0 } } });
  setManual(u, 10, 249);
  creatures.processSave(u, { seasonStats: { handFinalBlocks: 10, handFinalByType: { diamant: 0 } }, rand: () => 0 });
  setManual(u, 11, 250); setValid(u, 'diamant', 1);
  assert.strictEqual(creatures.processSave(u, { seasonStats: { handFinalBlocks: 11, handFinalByType: { diamant: 1 } }, rand: () => 0 }), null, 'bloc à 249 m : sous le palier');
  setManual(u, 12, 251); setValid(u, 'diamant', 2);
  assert.ok(creatures.processSave(u, { seasonStats: { handFinalBlocks: 12, handFinalByType: { diamant: 2 } }, rand: () => 0 }), 'bloc à 250 m : palier inclus');
});

test('1 par édition et par joueur : type détenu exclu sans nouveau jet ; tous détenus = aucun jet', () => {
  const p = player();
  const n = POOL().length;
  for (let i = 0; i < n; i++) {
    const r = seqRand([0, 0]);
    const f = p.go(r);
    assert.ok(f, `œuf ${i + 1}`);
  }
  const owned = conn().prepare("SELECT edition_id FROM creature_eggs WHERE scope = 'real' AND original_owner_id = ? ORDER BY edition_id").all(p.u).map(x => x.edition_id);
  assert.deepStrictEqual(owned, [...POOL()].sort(), 'un œuf de chaque édition');
  const r = seqRand([0, 0]);
  assert.strictEqual(p.go(r), null);
  assert.strictEqual(r.calls, 0, 'aucune édition accessible : aucun jet');
  const v = creatures.playerView(p.u).discovery;
  assert.ok(v.pool.every(x => x.state === 'owned'));
  assert.strictEqual(v.poolOpenForMe, 0);
});

test('quotas : 20 par édition, épuisée = exclue (jamais de 21e), le joueur suivant tire seulement parmi les restantes', () => {
  const left = () => creatures.editions().filter(e => POOL().includes(e.id)).reduce((a, e) => a + (e.channels.mining.quota - e.channels.mining.issued), 0);
  let guard = 0;
  while (left() > 0 && guard++ < 400) player().go(seqRand([0, Math.random()]));
  for (const e of creatures.editions().filter(x => POOL().includes(x.id))) {
    assert.strictEqual(e.channels.mining.issued, 20, `${e.id} : 20 émis`);
    const serials = conn().prepare("SELECT serial FROM creature_eggs WHERE scope = 'real' AND synthetic = 0 AND edition_id = ? ORDER BY serial").all(e.id).map(x => x.serial);
    assert.deepStrictEqual(serials, Array.from({ length: 20 }, (_, i) => i + 1), `${e.id} : numéros 1–20 uniques`);
  }
  const r = seqRand([0, 0]);
  assert.strictEqual(player().go(r), null, 'tout épuisé');
  assert.strictEqual(r.calls, 0);
  const v = creatures.playerView(newUser()).discovery;
  assert.ok(v.pool.every(x => x.state === 'sold_out' && x.remaining === 0));
});

test('Rage naturelle (décision 25/12 15:26) : jauge classée d\'un bloc naturel compte ; potion, VIP non classée, rune et ligne non créditée exclues', () => {
  // Pool neuf pour ce test : une édition fraîche (les autres sont épuisées)
  creatures.saveSpecies('t_rage', { names: { fr: 'T' }, rarity: 'rare' });
  creatures.setSpeciesImage('t_rage', 'creature', '/media/icons/0000000000000001.webp');
  creatures.setSpeciesImage('t_rage', 'egg', '/media/icons/0000000000000002.webp');
  creatures.publishSpecies('t_rage', { go: 'GO', note: 'test #177' });
  creatures.saveEdition('t_rage_ed', { speciesId: 't_rage', cap: 5, minDepth: 250, names: { fr: 'T' }, channels: { mining: 5 } });
  creatures.saveEdition('t_rage_ed', { status: 'active', go: 'GO', note: 'test #177' });
  creatures.updateSettings({ drop: { editionIds: [...POOL(), 't_rage_ed'] } });
  const u = newUser();
  const ins = (o) => conn().prepare(`INSERT INTO rage_breaks (user_id, session_id, source, ranked, block_id, seed, seq, depth, min_hp, season_id, hold_ms, request_id, natural, applied_ms, rank_applied_ms)
    VALUES (?, 1, ?, ?, ?, 7, ?, ?, 0, ?, 3000, ?, ?, ?, ?)`).run(u, o.source ?? 'gauge', o.ranked ?? 1, o.block ?? 'diamant', o.seq, o.depth ?? 300, seasonId, `r${o.seq}`, o.natural ?? 1, o.applied === false ? null : 1, o.applied === false ? null : 1);
  ins({ seq: 1 });   // antérieure à l'activation : jamais de rétro-drop
  setManual(u, 50, 300); setValid(u, 'diamant', 0);
  creatures.processSave(u, { seasonStats: { handFinalBlocks: 50, handFinalByType: {} }, rand: () => 0 });
  // exclusions : potion, portion VIP non classée, bloc transmuté par une rune, sous le palier
  ins({ seq: 2, source: 'potion' }); ins({ seq: 3, ranked: 0 }); ins({ seq: 4, natural: 0 }); ins({ seq: 5, depth: 200 }); ins({ seq: 6, block: 'saphir' });
  setManual(u, 55, 310); setValid(u, 'diamant', 5);
  assert.strictEqual(creatures.processSave(u, { seasonStats: { handFinalBlocks: 50, handFinalByType: {} }, rand: () => 0 }), null, 'aucune destruction éligible');
  // ligne pas encore créditée par l'anti-triche : attend (curseur arrêté), puis comptée une seule fois
  ins({ seq: 7, applied: false });
  setManual(u, 56, 320); setValid(u, 'diamant', 6);
  assert.strictEqual(creatures.processSave(u, { seasonStats: { handFinalBlocks: 50, handFinalByType: {} }, rand: () => 0 }), null, 'en attente du crédit');
  conn().prepare('UPDATE rage_breaks SET applied_ms = 1, rank_applied_ms = 1 WHERE user_id = ? AND seq = 7').run(u);
  setManual(u, 57, 330); setValid(u, 'diamant', 7);
  const f = creatures.processSave(u, { seasonStats: { handFinalBlocks: 50, handFinalByType: {} }, rand: () => 0 });
  assert.ok(f, 'destruction de Rage naturelle validée : un jet, gagné');
  assert.strictEqual(f.editionId, 't_rage_ed');
  const prov = JSON.parse(conn().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(f.uuid).provenance);
  assert.strictEqual(prov.source, 'rage');
  setManual(u, 58, 340); setValid(u, 'diamant', 8);
  assert.strictEqual(creatures.processSave(u, { seasonStats: { handFinalBlocks: 50, handFinalByType: {} }, rand: () => 0 }), null, 'jamais comptée deux fois');
});

test('vue joueur : taux global, palier, puces par TYPE sans nom ni image du Digling ; source du bestiaire avec jet commun', () => {
  const u = newUser();
  const v = creatures.playerView(u);
  const d = v.discovery;
  assert.strictEqual(d.chancePct, 10);
  assert.strictEqual(d.minDepth, 250);
  assert.ok(d.pool.length >= 9);
  const json = JSON.stringify(d.pool);
  for (const s of FOSSIL.FOSSIL_SPECIES_177) assert.ok(!json.includes(s.names.fr), `${s.id} jamais nommé avant éclosion`);
  assert.ok(d.pool.every(x => !('image' in x) && !('speciesId' in x)));
  const sp = v.bestiary.species.find(x => !x.discovered && x.type && x.type.id === 'glace');
  assert.ok(sp && sp.silhouette && !sp.names, 'silhouette secrète du type Glace');
  assert.ok(sp.sources.some(x => x.kind === 'mining' && x.poolSize >= 9 && x.chancePct === 10));
});

test('client, panel, changelog : textes FR/EN/NL/ES, carte compacte, pool réglable, entrée joueur', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/js/creatures.js'), 'utf8');
  for (const k of ['fp_title', 'fp_line', 'fp_help', 'fp_rage', 'fp_done', 'disc_story_fossil', 'src_pool']) {
    assert.strictEqual(js.split(`${k}: '`).length - 1, k === 'src_pool' || k === 'fp_rage' ? 5 : 4, `${k} dans les 4 langues`);   // #220 : bestiaire aussi en italien ; #244 : aide sur la provenance
  }
  assert.match(js, /function _fossilCard\(dsc\)/);
  const adm = fs.readFileSync(path.join(ROOT, 'public/admin/creatures-admin.js'), 'utf8');
  assert.match(adm, /editionIds:/);
  const cl = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-25-collection-fossile.json'), 'utf8'));
  assert.strictEqual(cl.kind, 'feature');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(cl.titles[l] && cl.summaries[l], l);
});
