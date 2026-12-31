/**
 * #225 — œufs cachés (peu commun, rare, épique) et couverture du bestiaire : données, décision unique, aucune donnée existante modifiée, vraie source
 * d'Opalisse, tirage serveur (blocs ordinaires seulement, garantie, une fois par compte, reports, anti-bot), panel, couverture des 45 cases.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-hidden-225-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const forage    = require('../server/creatureForage');
const facing    = require('../server/creatureFacing');
const H         = require('../server/hiddenEggs225');

const c = () => db.getDb(), DEC = creatures.OWNER_DECISIONS.filter(d => d.kind === 'hidden225'), NEW = H.SPECIES_225.map(s => s.id);
const sum = s => Object.values(s.stats).reduce((a, b) => a + b, 0);
let seq = 0;
const newUser = (name = `u225_${++seq}`) => Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
const season = () => c().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
/** Joueur simulé : `mine(n, …)` ajoute n blocs manuels validés et finis à la main, puis sauvegarde. */
function miner({ depth = 0 } = {}) {
  const u = newUser(), st = { u, manual: 0, depth, hand: { terre: 0 }, sid: season() };
  st.sync = () => c().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth, manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(st.sid, u, st.depth, st.manual, st.manual);
  st.save = (rand = () => 0.999999) => { st.sync(); return creatures.processHidden(u, { seasonStats: { handFinalByType: st.hand }, rand }); };
  st.mine = (n, { rand, type = 'terre', manual = n, hand = n, depth: dd = n } = {}) => { st.manual += manual; st.hand[type] = (st.hand[type] || 0) + hand; st.depth += dd; return st.save(rand); };
  st.pity = () => JSON.parse(c().prepare('SELECT pity FROM creature_hidden_cursors WHERE user_id = ?').get(u).pity);
  assert.strictEqual(st.save(() => 0), null, 'premier passage : point de départ, aucun rétro-tirage');
  return st;
}
const eggs = u => c().prepare("SELECT * FROM creature_eggs WHERE owner_id = ? AND channel = 'hidden'").all(u);
let before;

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); require('../server/iconStudio').init(); creatures.init(); explore.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  newUser('lody');
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 225' });
  for (const r of creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind !== 'hidden225'))) assert.ok(!r.error, JSON.stringify(r));
  db.runTransaction(() => creatures.publishCaves184({ id: 'test-225', note: 'test 225' }));
});

test('fiches : rareté, régimes variés, noms internationaux, statistiques entre communs et légendaires, compétences uniques, visuels versionnés', () => {
  const all = creatures.DEFAULT_SPECIES, avg = r => { const l = all.filter(s => s.rarity === r).map(sum); return l.reduce((a, b) => a + b, 0) / l.length; };
  assert.strictEqual(new Set(all.map(s => s.id)).size, all.length); assert.strictEqual(new Set(all.map(s => s.names.fr)).size, all.length, 'aucun nom en double');
  assert.strictEqual(new Set(H.SPECIES_225.map(s => `${s.typeId}/${s.rarity}/${s.cell ?? 1}`)).size, NEW.length, 'une place par espèce');
  assert.ok(H.SPECIES_225.filter(s => s.diet === 'carnivore' && !s.dietDetail).length >= 2, 'plusieurs carnivores généralistes');
  assert.ok(avg('commun') < avg('peu-commun') && avg('peu-commun') < avg('rare') && avg('rare') < avg('legendaire'));
  const skills = all.flatMap(s => [...s.skills.active, ...s.skills.passive].map(k => k.id));
  for (const s of H.SPECIES_225) {
    assert.ok(H.TIERS.includes(s.rarity)); assert.ok(sum(s) >= 145 && sum(s) <= 185, `${s.id} : ${sum(s)}`);
    assert.strictEqual(new Set(Object.values(s.names)).size, 1); assert.match(s.names.fr, /^[A-Z][a-z]{3,7}$/);
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(s.descriptions[l].length > 40);
    for (const k of [...s.skills.active, ...s.skills.passive]) assert.strictEqual(skills.filter(x => x === k.id).length, 1, k.id);
    const files = fs.readdirSync(path.join(__dirname, '..', 'art/creatures', s.id)), cre = files.find(f => /^creature-[0-9a-f]{16}\.webp$/.test(f));
    assert.ok(cre && files.some(f => /^oeuf-[0-9a-f]{16}\.webp$/.test(f)) && Object.hasOwn(facing.FACING, cre.slice(9, 25)), s.id);
  }
  assert.deepStrictEqual(H.EDITIONS_225.map(e => e.id).sort(), Object.values(H.LOTS_225).flat().sort(), 'chaque édition a son lot');
});

test('décision unique : lot ouvert, espèces, éditions, quotas et œufs existants inchangés ; Opalisse garde son identité et ses exemplaires d\'essai', () => {
  const lody = 1, testEgg = creatures.mintEgg({ scope: 'real', userId: lody, editionId: 'recette', channel: 'admin', synthetic: true, test: true });
  const snap = () => JSON.stringify([c().prepare(`SELECT * FROM creature_species WHERE id NOT IN (${NEW.map(() => '?')}) AND id != 'opalisse' ORDER BY id`).all(...NEW), creatures.editions().filter(e => !H.EDITIONS_225.some(x => x.id === e.id)),
    c().prepare('SELECT * FROM creature_eggs ORDER BY uuid').all(), creatures.settings().drop]);
  before = snap(); const o0 = creatures.species().find(s => s.id === 'opalisse');
  assert.strictEqual(creatures.hiddenView(lody), null, 'fermé avant la décision');
  const r = creatures.applyOwnerDecisions(DEC); assert.strictEqual(r.length, DEC.length); for (const x of r) { assert.ok(!x.error, x.error); assert.ok(Object.values(x.done.editions).every(v => v === 'active')); }
  assert.deepStrictEqual(creatures.applyOwnerDecisions(DEC), [], 'jamais rejouée'); assert.strictEqual(snap(), before);
  const o1 = creatures.species().find(s => s.id === 'opalisse');
  for (const k of ['names', 'image', 'eggImage', 'rarity', 'typeId', 'diet', 'dietDetail', 'stats', 'skills', 'variants', 'incubation']) assert.deepStrictEqual(o1[k], o0[k], k);
  assert.ok(!/recette/.test(o1.published.descriptions.fr)); assert.strictEqual(creatures.species().filter(s => s.names.fr === o1.names.fr).length, 1);
  assert.strictEqual(c().prepare('SELECT test FROM creature_eggs WHERE uuid = ?').get(testEgg.uuid).test, 1);
  const b = creatures.bestiary(lody).species.filter(x => x.origin === 'hidden');
  assert.strictEqual(b.length, H.EDITIONS_225.length); assert.ok(b.every(x => !x.discovered && x.silhouette && x.sources.length === 1 && x.sources[0].kind === 'hidden'));
  assert.ok(!new RegExp([...NEW, 'opalisse'].join('|'), 'i').test(JSON.stringify([b, creatures.hiddenView(lody)])), 'noms secrets');
});

test('lot suivant : ouvert seul sur une base où les lots précédents sont déjà en ligne, réglages et OFF du panel respectés, œufs trouvés conservés', () => {
  // État « lots précédents seuls » reconstitué : éditions du DERNIER lot en brouillon, décision retirée, tirage coupé au panel.
  const LAST = Math.max(...Object.keys(H.LOTS_225)), last = H.LOTS_225[LAST], q = last.map(() => '?').join(), own = DEC.filter(d => d.lot === LAST); assert.strictEqual(own.length, 1);
  c().prepare(`UPDATE creature_editions SET status = 'draft' WHERE id IN (${q})`).run(...last); c().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(own[0].id);
  assert.strictEqual(creatures.hiddenView(1).list.length, H.EDITIONS_225.length - last.length);
  creatures.updateSettings({ hidden: { enabled: false, rare: { chancePerMillion: 4000 } } }, { actor: 'admin' });
  const others = () => JSON.stringify([creatures.editions().filter(e => !last.includes(e.id)), c().prepare('SELECT * FROM creature_eggs ORDER BY uuid').all(), creatures.settings().hidden]), b = others();
  const r = creatures.applyOwnerDecisions(DEC); assert.deepStrictEqual([r.length, r[0].error, r[0].done.enabled], [1, undefined, false], 'OFF du panel jamais rouvert');
  assert.strictEqual(others(), b); assert.ok(last.every(id => creatures.editions().find(e => e.id === id).status === 'active'));
  creatures.updateSettings({ hidden: { enabled: true, rare: { chancePerMillion: H.DEFAULT_HIDDEN.rare.chancePerMillion } } }, { actor: 'admin' });
  assert.strictEqual(creatures.hiddenView(1).list.length, H.EDITIONS_225.length);
});

test('tirage pur : un jet par bloc, la plus haute rareté d\'abord, garantie exacte, une rareté sans édition n\'avance pas', () => {
  const cfg = { 'peu-commun': { chancePerMillion: 0, guaranteeBlocks: 10 }, rare: { chancePerMillion: 0, guaranteeBlocks: 10 }, epique: { chancePerMillion: 100_000, guaranteeBlocks: 99 } };
  let calls = 0; const rnd = () => { calls++; return 0.5; };
  let r = H.roll(cfg, { 'peu-commun': ['a'], rare: ['b'] }, {}, 9, rnd); assert.deepStrictEqual([r.tier, r.pity, calls], [null, { 'peu-commun': 9, rare: 9, epique: 0 }, 9]);
  r = H.roll(cfg, { 'peu-commun': ['a'], rare: ['b'] }, r.pity, 5, rnd); assert.deepStrictEqual([r.tier, r.edition, r.at, r.pity], ['rare', 'b', 1, { 'peu-commun': 10, rare: 0, epique: 0 }]);
  r = H.roll(cfg, { 'peu-commun': ['a'] }, r.pity, 5, rnd); assert.deepStrictEqual([r.tier, r.at], ['peu-commun', 1], 'garantie due servie au bloc suivant');
  assert.strictEqual(H.roll(cfg, { epique: ['e'] }, {}, 1, () => 0.09).tier, 'epique'); assert.strictEqual(H.roll(cfg, { epique: ['e'] }, {}, 1, () => 0.1).tier, null);
  assert.strictEqual(H.roll(cfg, {}, {}, 5, () => 0).tier, null);
  // Taux observé = barème (graine fixe)
  let s = 7; const lcg = () => (s = (s * 48271) % 2147483647) / 2147483647; let n = 0;
  for (let i = 0; i < 200_000; i++) if (H.roll(H.DEFAULT_HIDDEN, { 'peu-commun': ['a'], rare: ['b'], epique: ['c'] }, {}, 1, lcg).tier) n++;
  assert.ok(Math.abs(n / 200_000 - 0.014) < 0.001, String(n / 200_000));
});

test('profondeur : rien avant 100 m, accès progressif ; œuf au premier bloc gagnant, jamais deux fois la même espèce, jamais plus d\'un œuf par sauvegarde', () => {
  const m = miner({ depth: 0 }), yes = () => 0;
  assert.strictEqual(m.mine(100, { rand: yes }), null, 'blocs 0 à 99 m'); assert.deepStrictEqual(eggs(m.u), []);
  const e = m.mine(5, { rand: yes }); assert.ok(e.hidden && e.rarity === 'peu-commun'); assert.strictEqual(eggs(m.u).length, 1);
  assert.ok(['cache_nature_2', 'cache_roche_2'].includes(e.editionId), e.editionId);
  assert.strictEqual(m.save(yes), null, 'même sauvegarde rejouée'); m.mine(5, { rand: yes }); assert.strictEqual(m.mine(5, { rand: yes }), null, 'les deux espèces de 100 m sont trouvées : rien avant 150 m');
  m.mine(150, { rand: yes });
  while (m.depth <= Math.max(...H.EDITIONS_225.map(e => e.minDepth)) + 3 * H.EDITIONS_225.length) m.mine(3, { rand: yes });
  const mine = eggs(m.u).map(x => x.edition_id); assert.strictEqual(new Set(mine).size, mine.length); assert.strictEqual(mine.length, H.EDITIONS_225.length, 'toutes trouvées, puis plus rien');
  const v = creatures.hiddenView(m.u); assert.strictEqual(v.owned, v.list.length);
  const p = JSON.parse(eggs(m.u)[0].provenance); assert.strictEqual(p.source, 'hidden');
  // Éclosion : jamais de Résonance rare pour cette source
  assert.ok(!Object.values(require('../server/resonance').SOURCES).flat().includes('hidden'));
});

test('exclusions : Auto-Dig, bombes et runes (compteur à la main), blocs fossiles, surplus déclaré, invité ; bloc pas encore validé reporté', () => {
  const m = miner({ depth: 400 }), yes = () => 0;
  assert.strictEqual(m.mine(50, { rand: yes, hand: 0 }), null, 'aucun bloc fini à la main');
  const fossils = creatures.dropMaterials({ materialId: 'diamant', materialRarity: 'legendaire' });
  assert.ok(fossils.includes('diamant')); for (const id of fossils) assert.strictEqual(m.mine(4, { rand: yes, type: id }), null, `${id} : jamais un second jet`);
  assert.strictEqual(m.mine(0, { rand: yes, hand: 30, depth: 30 }), null, 'déclaré sans bloc validé');
  assert.deepStrictEqual(eggs(m.u), []); assert.deepStrictEqual(m.pity(), {}, 'aucun bloc compté');
  assert.ok(m.mine(1, { rand: yes, hand: 0, depth: 0 }), 'le bloc manuel est validé à la sauvegarde suivante : tiré une fois');
  const w = miner({ depth: 400 }); w.hand.diamant = 1; assert.strictEqual(w.mine(3, { hand: 3, manual: 1, rand: yes }), null, 'un bloc validé, déjà compté pour le fossile');
  assert.strictEqual(creatures.processHidden(null, {}), null); assert.strictEqual(creatures.processHidden(999999, {}), null, 'compte inconnu');
  const old = newUser(); assert.strictEqual(creatures.processHidden(old, {}), null, 'ancien client sans compteur');
});

test('garantie : œuf peu commun au plus tard au 200e bloc éligible, rare au 600e, sans chance ; compteur gardé d\'une saison à l\'autre', () => {
  const m = miner({ depth: 300 }); let first = null;
  for (let i = 1; i <= 40 && !first; i++) first = m.mine(5) && i * 5;
  assert.strictEqual(first, 200); assert.deepStrictEqual([m.pity()['peu-commun'], m.pity().rare], [0, 200]);
  c().prepare("UPDATE seasons SET status = 'closed' WHERE status = 'active'").run(); c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S2', datetime('now'), datetime('now', '+7 day'), 'active')").run();
  m.sid = season(); const total = m.manual; m.manual = 0; m.depth = 0; m.hand = { terre: 0 };
  assert.ok(total > 0); m.mine(300); assert.ok(m.pity().rare >= 390, JSON.stringify(m.pity()));
  assert.strictEqual(eggs(m.u).length, 2, 'une seule attribution par sauvegarde');
});

test('épique : rien avant la première profondeur épique, garanti au plus tard au 2 000e bloc éligible, puis compteur remis à zéro', () => {
  const epics = H.EDITIONS_225.filter(e => e.id.endsWith('_4')), min = Math.min(...epics.map(e => e.minDepth)), cfg = H.DEFAULT_HIDDEN.epique;
  assert.strictEqual(epics.length, 9, 'un épique par type'); assert.ok(min >= 350, 'plus profond que le premier rare');
  const near = miner({ depth: min - 50 }); near.mine(40); assert.ok(!near.pity().epique, 'compteur épique arrêté avant la profondeur');
  const m = miner({ depth: 700 }), drawn = () => c().prepare('SELECT blocks FROM creature_hidden_cursors WHERE user_id = ?').get(m.u).blocks; let won = null;
  for (let i = 0; i < 300 && !won; i++) if (m.mine(10)?.rarity === 'epique') won = drawn();   // blocs réellement tirés : la fin d'une sauvegarde qui donne un œuf ne compte pas
  assert.strictEqual(won, cfg.guaranteeBlocks); assert.strictEqual(m.pity().epique, 0);
  const got = eggs(m.u).filter(e => e.edition_id.endsWith('_4')); assert.strictEqual(got.length, 1);
  assert.ok(!new RegExp(NEW.join('|'), 'i').test(JSON.stringify(creatures.hiddenView(m.u))), 'nom secret');
});

test('panel : OFF sans perte ni rattrapage, valeurs contrôlées ; tirage fossile sur tous les blocs → aucun double jet', () => {
  const m = miner({ depth: 400 }), yes = () => 0, set = h => creatures.updateSettings({ hidden: h }, { actor: 'admin' });
  set({ enabled: false }); assert.strictEqual(m.mine(10, { rand: yes }), null); assert.strictEqual(creatures.hiddenView(m.u), null);
  set({ enabled: true }); assert.strictEqual(m.mine(10, { rand: yes }), null, 'nouveau point de départ'); assert.ok(m.mine(2, { rand: yes }));
  for (const bad of [{ rare: { chancePerMillion: -1 } }, { rare: { guaranteeBlocks: 0 } }, { rare: 3 }, { rare: { chancePerMillion: 600_000 }, epique: { chancePerMillion: 600_000 } }]) assert.throws(() => set(bad), e => e.code === 'bad_setting');
  assert.deepStrictEqual(creatures.applyOwnerDecisions(DEC), []);
  const d = JSON.parse(c().prepare('SELECT data FROM creature_settings').get().data), keep = JSON.stringify(d);
  d.drop.materialId = null; d.drop.materialRarity = null; c().prepare('UPDATE creature_settings SET data = ?').run(JSON.stringify(d));
  assert.strictEqual(m.mine(5, { rand: yes }), null); c().prepare('UPDATE creature_settings SET data = ?').run(keep);
});

test('couverture : 45 cases, communs et légendaires complets, états exacts, épuisement visible ; régimes : viande et cuir réellement accessibles', () => {
  const v = creatures.coverage(), cell = (t, r) => v.cells.find(x => x.typeId === t && x.rarity === r);
  assert.strictEqual(v.total, 50);   // #292 : Esprit, sans obligation de remplir ses cinq raretés
  for (const r of ['commun', 'legendaire']) assert.ok(v.cells.filter(x => x.rarity === r && x.typeId !== 'esprit').every(x => x.covered), r);
  assert.deepStrictEqual(v.cells.filter(x => !x.covered && x.typeId !== 'esprit').map(x => `${x.typeId}/${x.rarity}`), []);
  // #286 : l'espèce du premier du mois partage cette case ; son état dépend de la date (contrôlé dans first-day-egg-286)
  assert.deepStrictEqual(cell('cristal', 'rare').species.filter(s => s.id !== 'avelyr').map(s => [s.id, s.state, s.kinds]), [['opalisse', 'live', ['hidden']]]);
  assert.ok(!v.cells.some(x => x.species.some(s => s.id === 'ambrelin')), 'espèce masquée non comptée');
  c().prepare("UPDATE creature_edition_channels SET issued = quota WHERE edition_id = 'fossile_air' AND channel = 'mining'").run();
  assert.strictEqual(creatures.coverage().cells.find(x => x.typeId === 'air' && x.rarity === 'legendaire').species[0].state, 'sold_out');
  const cfg = forage.publicCfg(explore.settings().forage), items = id => forage.preview(cfg, 'lisiere', forage.dietKey(creatures.speciesDiet(id))).items.map(x => x.item);
  for (const s of H.SPECIES_225) assert.strictEqual(['viande', 'cuir', 'croc', 'corne'].every(k => items(s.id).includes(k)), s.diet === 'carnivore' && !s.dietDetail, s.id);
  assert.ok(creatures.adminView().coverage && creatures.adminView().hiddenStats.editions.length);
});

test('#262 : 30 œufs cachés, 9 épiques permanents, identifiants d\'avant inchangés, nouvelles profondeurs dans les plages existantes', () => {
  const eds = H.EDITIONS_225, rar = id => H.SPECIES_225.find(s => s.id === id)?.rarity ?? 'rare', by = (lots, r) => eds.filter(e => lots.some(l => H.LOTS_225[l].includes(e.id)) && rar(e.speciesId) === r);
  assert.deepStrictEqual([eds.length, new Set(eds.map(e => e.id)).size, new Set(eds.map(e => e.speciesId)).size], [30, 30, 30]);
  assert.deepStrictEqual(H.TIERS.map(t => by([1, 2, 3, 4, 5], t).length), [10, 11, 9]);
  // Empreinte des 24 premiers (espèce, édition, profondeur) : figée
  const old = [1, 2, 3, 4].flatMap(l => H.LOTS_225[l]).map(id => { const e = eds.find(x => x.id === id); return `${e.id}:${e.speciesId}:${e.minDepth}`; });
  assert.strictEqual(old.length, 24); assert.strictEqual(crypto.createHash('sha256').update(old.join()).digest('hex').slice(0, 16), '8398987b23ffef1e');
  // Aucune rareté ne s'ouvre plus tôt qu'avant : la chance globale à chaque profondeur est la même
  for (const t of H.TIERS) assert.ok(Math.min(...by([5], t).map(e => e.minDepth)) >= Math.min(...by([1, 2, 3, 4], t).map(e => e.minDepth)), t);
  assert.ok(eds.every(e => !e.id.includes(e.speciesId)), 'identifiant neutre');
  const five = H.SPECIES_225.slice(-6); assert.ok(five.filter(s => s.diet === 'carnivore' && !s.dietDetail).length >= 2); assert.ok(new Set(five.map(s => s.dietDetail ?? s.diet)).size >= 4);
});

test('#262 : 24 ou 30 espèces, même nombre d\'œufs par rareté (graine fixe) ; dans une rareté, chaque espèce a la même chance', () => {
  const lcg = seed => { let s = seed; return () => (s = (s * 48271) % 2147483647) / 2147483647; }, ids = (n, k) => Array.from({ length: n }, (_, i) => `${k}${i}`);
  const run = sizes => { const pools = Object.fromEntries(H.TIERS.map((t, i) => [t, ids(sizes[i], t)])), rand = lcg(11), n = {}, per = {}; let pity = {};
    for (let i = 0; i < 300_000; i++) { const r = H.roll(H.DEFAULT_HIDDEN, pools, pity, 1, rand); pity = r.pity; if (r.tier) { n[r.tier] = (n[r.tier] || 0) + 1; per[r.edition] = (per[r.edition] || 0) + 1; } } return { n, per }; };
  const a = run([9, 9, 6]), b = run([10, 11, 9]); assert.deepStrictEqual(b.n, a.n);
  const u = ids(10, 'peu-commun').map(k => b.per[k]); assert.ok(Math.max(...u) / Math.min(...u) < 1.4, u.join());
});
