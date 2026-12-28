/**
 * #153 — ouverture de la découverte de l'Édition fondatrice (20 œufs, minage manuel, diamant ≥ 250 m, 1 par joueur).
 *
 * Décision unique du propriétaire (quotas 20 minage seulement sans attribution, talents, visuels importés dans l'atelier,
 * publication, édition active, drop activé une seule fois, jamais rejoué après un OFF), règle du matériau ciblé (blocs
 * naturels finis à la main ET validés par le serveur : ni rune, ni bombe, ni Auto-Dig), quota/plafond atomiques, unicité par
 * joueur, persistance des œufs entre saisons, talents (bonus de minage additif pur, ressource exclusive au catalogue),
 * branchements client/panel et entrée du changelog joueur.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-creatures-153-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const creatures    = require('../server/creatures');

const D = creatures.FOUNDING_153;
let seq = 0, seasonId = null;
const conn = () => db.getDb();
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`c153_${++seq}`, 'x').lastInsertRowid;
const setManual = (uid, n, depth) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(seasonId, uid, n, n, depth);
const setValid = (uid, mat, n) => conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
  ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value`).run(uid, `blocks:${mat}`, n);
/**
 * Sauvegarde simulée : blocs manuels validés, profondeur validée, compteur client des coups finaux manuels, compteur client
 * par matériau (blocs NATURELS finis à la main) et blocs de diamant validés par le serveur (badges).
 */
function save(uid, { manual, depth = 400, hand = manual, dHand = 0, dValid = dHand }, opts = {}) {
  setManual(uid, manual, depth);
  setValid(uid, 'diamant', dValid);
  return creatures.processSave(uid, { seasonStats: { handFinalBlocks: hand, handFinalByType: { diamant: dHand, pierre: 3 } }, ...opts });
}

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); village.init();
  require('../server/collectionCatalog').init(); require('../server/iconStudio').init();
  creatures.init();
  seasonId = conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
});

test('audit : le diamant est un matériau naturel publié, accessible dès le palier de 250 m', () => {
  const m = monuments.materials().get('diamant');
  assert.ok(m, 'diamant au catalogue des matériaux');
  assert.strictEqual(m.rarity, 'legendaire');
  assert.ok(m.minDepth <= 250, `apparaît avant le palier (${m.minDepth} m)`);
  assert.deepStrictEqual([D.drop.materialId, D.drop.chancePerMillion, D.drop.maxPerPlayerPerEdition, D.cap, D.channels.mining], ['diamant', 100_000, 1, 20, 20]);
});

test('règle du matériau ciblé : le plus petit de (éligibles, finis à la main, validés serveur)', () => {
  const E = o => creatures.eligibleMaterialBlocks({ eligible: 10, matHandDelta: 1, matValidDelta: 1, ...o });
  assert.strictEqual(E({}), 1);
  assert.strictEqual(E({ matHandDelta: 0 }), 0, 'diamant détruit par une bombe, une rune ou l\'Auto-Dig : absent du compteur manuel');
  assert.strictEqual(E({ matValidDelta: 0 }), 0, 'diamant déclaré mais non validé par le serveur');
  assert.strictEqual(E({ eligible: 0, matHandDelta: 3, matValidDelta: 3 }), 0, 'sous le palier ou sans bloc manuel validé');
  assert.strictEqual(E({ matHandDelta: 5, matValidDelta: 2 }), 2);
});

test('décision du propriétaire #153 : appliquée une fois — quotas 20 minage, talents, visuels définitifs, publication, édition active, drop diamant 10 %', () => {
  assert.strictEqual(creatures.settings().drop.enabled, false, 'OFF avant la décision');
  const r = creatures.applyOwnerDecisions([{ id: D.id, kind: 'founding153' }]);
  assert.strictEqual(r.length, 1, JSON.stringify(r));
  assert.ok(!r[0].error, r[0].error);
  const e = creatures.editions().find(x => x.id === 'fondatrice');
  assert.deepStrictEqual([e.status, e.cap, e.minDepth, e.speciesId], ['active', 20, 250, 'lithor']);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(e.channels).map(([k, v]) => [k, v.quota])), { mining: 20, ranking: 0, event: 0, vip: 0, admin: 0, referral: 0, starter: 0, cave: 0, progress: 0, hidden: 0 });   // canaux referral (#157), starter (#163) et progress (#206) : 0 ici
  const sp = creatures.species().find(x => x.id === 'lithor');
  assert.strictEqual(sp.catalogStatus, 'published');
  assert.strictEqual(sp.image, `/media/icons/${D.visuals.creature.sha}.webp`);
  assert.strictEqual(sp.eggImage, `/media/icons/${D.visuals.egg.sha}.webp`);
  assert.strictEqual(sp.published.eggImage, sp.eggImage, 'visuels définitifs dans la fiche publiée');
  assert.strictEqual(sp.published.talents.mining.materialId, 'pierre');
  // Atelier : images servies par /media/icons, appels facturés journalisés, créature puis œuf (référence = créature)
  const studio = require('../server/iconStudio');
  assert.ok(studio.getImage(D.visuals.creature.sha) && studio.getImage(D.visuals.egg.sha));
  const calls = conn().prepare("SELECT target, cost_usd FROM icon_studio_calls WHERE target LIKE 'creature:lithor%' ORDER BY id").all();
  assert.deepStrictEqual(calls.map(c => c.target), ['creature:lithor', 'creature:lithor/oeuf'], 'deux appels, un par image');
  assert.ok(calls.every(c => c.cost_usd > 0));
  const eggMeta = JSON.parse(conn().prepare('SELECT meta FROM icon_studio_assets WHERE sha = ?').get(D.visuals.egg.sha).meta);
  assert.strictEqual(eggMeta.reference, `creature:lithor@${D.visuals.creature.sha}`);
  const s = creatures.settings().drop;
  assert.deepStrictEqual([s.enabled, s.materialId, s.chancePerMillion, s.maxPerPlayerPerEdition, s.audience, s.editionId, s.epoch],
    [true, 'diamant', 100_000, 1, 'registered', 'fondatrice', 1]);
  assert.ok(conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(D.id));
  // Idempotente ; un OFF du panel n'est jamais rejoué
  assert.deepStrictEqual(creatures.applyOwnerDecisions([{ id: D.id, kind: 'founding153' }]), []);
  creatures.updateSettings({ drop: { enabled: false } });
  assert.deepStrictEqual(creatures.applyOwnerDecisions([{ id: D.id, kind: 'founding153' }]), []);
  assert.strictEqual(creatures.settings().drop.enabled, false);
  // Même décision sur une base où un œuf existe déjà et où le drop a été coupé : quotas et drop inchangés
  conn().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(D.id);
  const done = creatures.applyFoundingOpening({ id: D.id }).done;
  assert.match(String(done.drop), /inchangé/);
  assert.strictEqual(done.species, 'déjà publiée');
  creatures.updateSettings({ drop: { enabled: true }, go: 'GO', note: 'test #153 réactivation' });
});

test('drop ciblé : seul un diamant naturel fini à la main et validé ≥ 250 m compte ; pas de rétro-drop ; 1 par joueur', () => {
  const u = newUser();
  assert.strictEqual(save(u, { manual: 100, depth: 300, dHand: 5 }, { rand: () => 0 }), null, 'premier passage : curseur, aucun rétro-drop');
  assert.strictEqual(save(u, { manual: 110, depth: 310, dHand: 5 }, { rand: () => 0 }), null, 'aucun nouveau diamant : rien, même avec un tirage gagnant');
  assert.strictEqual(save(u, { manual: 120, depth: 320, dHand: 5, dValid: 6 }, { rand: () => 0 }), null, 'diamant validé mais pas fini à la main (bombe, rune, Auto-Dig)');
  assert.strictEqual(save(u, { manual: 130, depth: 330, dHand: 6, dValid: 6 }, { rand: () => 0 }), null, 'diamant fini à la main mais pas validé par le serveur');
  assert.strictEqual(save(u, { manual: 140, depth: 340, dHand: 7, dValid: 7 }, { rand: () => 0.1 }), null, 'tirage à 10 % perdu (0,1 ≥ 0,1)');
  const f = save(u, { manual: 150, depth: 350, dHand: 8, dValid: 8 }, { rand: () => 0.0999 });
  assert.ok(f, 'tirage gagnant sur un diamant éligible');
  const egg = conn().prepare('SELECT * FROM creature_eggs WHERE uuid = ?').get(f.uuid);
  const prov = JSON.parse(egg.provenance);
  assert.deepStrictEqual([egg.channel, egg.scope, prov.materialId, prov.eligibleBlocks, prov.minDepth], ['mining', 'real', 'diamant', 1, 250]);
  assert.strictEqual(save(u, { manual: 160, depth: 360, dHand: 9, dValid: 9 }, { rand: () => 0 }), null, 'max 1 par joueur et par édition');
  // Sous le palier : un diamant à 200 m ne compte pas
  const b = newUser();
  save(b, { manual: 10, depth: 190 });
  assert.strictEqual(save(b, { manual: 20, depth: 200, dHand: 1 }, { rand: () => 0 }), null, 'diamant sous 250 m');
  assert.ok(save(b, { manual: 80, depth: 260, dHand: 2 }, { rand: () => 0 }), 'palier 250 m inclus');
  // Œuf conservé d'une saison à l'autre (jamais supprimé, triggers)
  assert.throws(() => conn().prepare('DELETE FROM creature_eggs WHERE uuid = ?').run(f.uuid), /jamais supprimé/);
});

test('premier diamant fini à la main compté même si la table du client ne contenait pas encore le diamant (constat 20/12)', () => {
  const u = newUser();
  const raw = (manual, depth, byType, dValid, rand) => { setManual(u, manual, depth); setValid(u, 'diamant', dValid);
    return creatures.processSave(u, { seasonStats: { handFinalBlocks: manual, handFinalByType: byType }, rand }); };
  assert.strictEqual(raw(100, 300, { pierre: 4 }, 0, () => 0), null, 'premier passage : curseur posé (diamant absent = 0)');
  assert.strictEqual(conn().prepare('SELECT last_mat_hand FROM creature_cursors WHERE user_id = ?').get(u).last_mat_hand, 0);
  const f = raw(110, 310, { pierre: 4, diamant: 1 }, 1, () => 0);
  assert.ok(f, 'le tout premier diamant fini à la main et validé est éligible');
  // Ancien client sans table : rien n'est compté
  const o = newUser();
  setManual(o, 100, 300); setValid(o, 'diamant', 0); creatures.processSave(o, { seasonStats: { handFinalBlocks: 100 }, rand: () => 0 });
  setManual(o, 110, 310); setValid(o, 'diamant', 1);
  assert.strictEqual(creatures.processSave(o, { seasonStats: { handFinalBlocks: 110 }, rand: () => 0 }), null);
});

test('quota atomique : 20 œufs au plus, le 21e joueur ne trouve rien ; matériau changé = nouveau point de départ', () => {
  let found = conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND edition_id = 'fondatrice'").get().n;
  const users = [];
  while (found < 20) {
    const u = newUser(); users.push(u);
    save(u, { manual: 100, depth: 300 });
    assert.ok(save(u, { manual: 101, depth: 301, dHand: 1 }, { rand: () => 0 }), `œuf n° ${found + 1}`);
    found++;
  }
  const late = newUser();
  save(late, { manual: 100, depth: 300 });
  assert.strictEqual(save(late, { manual: 101, depth: 301, dHand: 1 }, { rand: () => 0 }), null, '21e joueur : édition épuisée');
  const e = creatures.editions().find(x => x.id === 'fondatrice');
  assert.deepStrictEqual([e.issued, e.channels.mining.issued, e.remaining], [20, 20, 0]);
  const serials = conn().prepare("SELECT serial FROM creature_eggs WHERE scope = 'real' AND edition_id = 'fondatrice' ORDER BY serial").all().map(r => r.serial);
  assert.deepStrictEqual(serials, Array.from({ length: 20 }, (_, i) => i + 1), 'numéros 1 à 20 uniques');
  const owners = conn().prepare("SELECT original_owner_id, COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND edition_id = 'fondatrice' GROUP BY original_owner_id HAVING n > 1").all();
  assert.deepStrictEqual(owners, [], 'un seul œuf par joueur');
  // Vue joueur : règle publique de la chasse (palier, matériau, restants), sans la probabilité
  const v = creatures.playerView(late);
  assert.deepStrictEqual([v.discovery.live, v.discovery.materialId, v.discovery.minDepth, v.discovery.edition.remaining, v.discovery.perPlayer], [true, 'diamant', 250, 0, 1]);
  assert.ok(!JSON.stringify(v.discovery).includes('100000'), 'probabilité jamais exposée');
  err(() => creatures.updateSettings({ drop: { materialId: 'inconnu' } }), 'bad_material');
  creatures.updateSettings({ drop: { materialId: 'emeraude' } });
  assert.strictEqual(creatures.settings().drop.materialId, 'emeraude');
  creatures.updateSettings({ drop: { materialId: 'diamant' } });
});

function err(fn, code) { assert.throws(fn, e => e.code === code, code); }

test('talents de Lithor : bonus de minage additif +1 sur Pierre après éclosion seulement, ressource exclusive au catalogue', () => {
  const sp = creatures.species().find(x => x.id === 'lithor');
  const t = sp.published.talents;
  assert.deepStrictEqual([t.mining.materialId, t.mining.flatDamage, t.mining.manualOnly, t.mining.active], ['pierre', 1, true, false]);
  assert.deepStrictEqual([t.production.resourceId, t.production.active], ['ambre_lithique', false]);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(t.mining.names[l] && t.production.descriptions[l] && t.production.resource.names[l], l);
  const B = o => creatures.miningTalentBonus(t, { blockId: 'pierre', manual: true, hatched: true, ...o });
  assert.strictEqual(B({}), 1, '+1 additif par coup manuel sur Pierre');
  assert.strictEqual(B({ hatched: false }), 0, 'jamais avant éclosion');
  assert.strictEqual(B({ manual: false }), 0, 'jamais pour l\'Auto-Dig');
  assert.strictEqual(B({ blockId: 'granite' }), 0, 'aucun autre matériau');
  // Ressource exclusive : catalogue générique des ressources (source « creatures »), jamais un matériau de minage
  const r = monuments.resources().get('ambre_lithique');
  assert.deepStrictEqual([r?.source, monuments.materials().has('ambre_lithique')], ['creatures', false]);
  // Matériau réglable dans le catalogue ; dégât additif borné ; le panel ne peut pas forcer l'activation
  const s2 = creatures.saveSpecies('lithor', { talents: { mining: { materialId: 'granite', flatDamage: 1, active: true } } });
  assert.deepStrictEqual([s2.talents.mining.materialId, s2.talents.mining.active], ['granite', false]);
  err(() => creatures.saveSpecies('lithor', { talents: { mining: { flatDamage: 9 } } }), 'bad_talents');
  err(() => creatures.saveSpecies('lithor', { talents: { mining: { materialId: 'ambre_lithique' } } }), 'bad_material');
  creatures.saveSpecies('lithor', { talents: { mining: { materialId: 'pierre' } } });
  assert.strictEqual(creatures.species().find(x => x.id === 'lithor').published.talents.mining.materialId, 'pierre', 'fiche publiée figée');
});

test('client et panel : compteur par matériau naturel (ni rune ni bombe), règle de la chasse affichée, matériau ciblé réglable', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const hit = main.slice(main.indexOf('const handNatural'), main.indexOf('const handNatural') + 900);
  assert.match(hit, /!suspicious/);
  assert.match(hit, /runeId/, 'bloc transmuté par une rune exclu');
  assert.match(hit, /handFinalByType/);
  const bomb = main.slice(main.indexOf('function _bombDestroy'), main.indexOf('function _bombDestroy') + 1500);
  assert.ok(!bomb.includes('handFinalByType') && !bomb.includes('handFinalBlocks'), 'une bombe ne compte jamais comme coup final manuel');
  assert.match(fs.readFileSync(path.join(ROOT, 'public/js/save.js'), 'utf8'), /handFinalByType/);
  const cj = fs.readFileSync(path.join(ROOT, 'public/js/creatures.js'), 'utf8');
  assert.strictEqual((cj.match(/\bhunt: '/g) || []).length, 4, 'règle de la chasse FR/EN/NL/ES');
  assert.strictEqual((cj.match(/\btalent_soon: '/g) || []).length, 4);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8'), /id="cre-drop-mat"/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/admin/creatures-admin.js'), 'utf8'), /materialId: _creEl\('cre-drop-mat'\)/);
});

test('changelog joueur : nouveauté livrée, remplace l\'annonce Bientôt des œufs', () => {
  const dirC = path.join(ROOT, 'server/content/changelog');
  const entry = fs.readdirSync(dirC).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dirC, f), 'utf8'))).find(x => x.ticket === 153);
  assert.ok(entry, 'entrée #153');
  assert.deepStrictEqual([entry.kind, entry.replacesSoon, entry.audience], ['feature', 'oeufs-creatures', 'registered']);
  for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(entry.titles[l] && entry.summaries[l], l);
});
