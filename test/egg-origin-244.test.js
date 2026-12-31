/**
 * #244 — provenance vérifiée d'un œuf : bloc affiché seulement s'il est le seul possible et validé par le serveur, profondeur exacte ou dite approchée,
 * œufs anciens « non enregistré », aucune fuite (éditions du tirage, espèce), tirages et curseurs inchangés, journal sans doublon, cinq langues.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-origin-244-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const proof     = require('../server/blockProof');

const c = () => db.getDb(), NEVER = () => 0.999999, ALWAYS = () => 0;
let seq = 0;
const season = () => c().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
const newUser = (name = `u244_${++seq}`) => Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
const prov = uuid => JSON.parse(c().prepare('SELECT provenance FROM creature_eggs WHERE uuid = ?').get(uuid).provenance);
/** Joueur simulé : blocs manuels validés, coups finaux par type, statistiques du serveur (badges) et profondeur. */
function miner(depth = 300) {
  const u = newUser(), st = { u, manual: 0, depth, hand: { pierre: 1 }, valid: {} };
  st.sync = () => {
    c().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth, manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(season(), u, st.depth, st.manual, st.manual);
    for (const [id, n] of Object.entries(st.valid)) c().prepare('INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?) ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value').run(u, `blocks:${id}`, n);
  };
  const stats = () => ({ handFinalBlocks: Object.values(st.hand).reduce((a, b) => a + b, 0), handFinalByType: { ...st.hand }, maxDepth: st.depth });
  st.hidden = (rand = NEVER) => { st.sync(); return creatures.processHidden(u, { seasonStats: stats(), rand }); };
  st.fossil = (rand = NEVER) => { st.sync(); return creatures.processSave(u, { seasonStats: stats(), rand }); };
  st.dig = (types, { down = types.length, valid = types } = {}) => { for (const t of types) st.hand[t] = (st.hand[t] ?? 0) + 1; for (const t of valid) st.valid[t] = (st.valid[t] ?? 0) + 1; st.manual += types.length; st.depth += down; return st; };
  return st;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); require('../server/iconStudio').init(); creatures.init(); require('../server/creatureExplore').init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  newUser('lody');
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 244' });
  for (const r of creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS)) assert.ok(!r.error, JSON.stringify(r));
});

test('œuf caché : bloc épique ordinaire seul possible → matériau et profondeur exacts', () => {
  const m = miner(529); m.hidden();
  const f = m.dig(['rubis']).hidden(ALWAYS); assert.ok(f && f.hidden);
  assert.deepStrictEqual([f.from.kind, f.from.blockState, f.from.block, f.from.depth, f.from.depthExact], ['hidden', 'proven', { id: 'rubis', rarity: 'epique' }, 529, true]);
  assert.strictEqual(f.from.rarity, f.rarity); assert.ok(f.from.type.names.fr);
  assert.deepStrictEqual(prov(f.uuid).block, { id: 'rubis', rarity: 'epique' });
});

test('plusieurs blocs dans la sauvegarde : même type → nommé, profondeur approchée ; types différents → indéterminé', () => {
  const a = miner(300); a.hidden(); const f = a.dig(['gres', 'gres']).hidden(ALWAYS);
  assert.deepStrictEqual([f.from.blockState, f.from.block.id, f.from.depthExact], ['proven', 'gres', false]);
  const b = miner(300); b.hidden(); const g = b.dig(['gres', 'rubis']).hidden(ALWAYS);
  assert.deepStrictEqual([g.from.blockState, g.from.block], ['several', null]);
  const d = miner(300); d.hidden(); const h = d.dig(['gres'], { down: 4 }).hidden(ALWAYS);   // Auto-Dig entre-temps : bloc sûr, mètre inconnu
  assert.deepStrictEqual([h.from.block.id, h.from.depthExact], ['gres', false]);
});

test('jamais prouvé : type non validé par le serveur, inconnu, hors de portée, ou relevé absent', () => {
  const a = miner(300); a.hidden(); assert.strictEqual(a.dig(['rubis'], { valid: [] }).hidden(ALWAYS).from.blockState, 'several', 'déclaré par le client seulement');
  const b = miner(300); b.hidden(); assert.strictEqual(b.dig(['bloc_invente']).hidden(ALWAYS).from.block, null);
  const d = miner(299); d.hidden(); assert.strictEqual(d.dig(['cristal_ancien', 'saphir']).hidden(ALWAYS)?.from.block ?? null, null, 'saphir : pas avant 330 m');
  const e = miner(300); e.hidden(); c().prepare('UPDATE creature_hidden_cursors SET last_types = NULL WHERE user_id = ?').run(e.u);
  const f = e.dig(['rubis']).hidden(ALWAYS); assert.strictEqual(f.from.blockState, 'unrecorded', 'premier passage après la mise en service');
});

test('bloc déclaré avant sa validation : gardé jusqu\'à la sauvegarde qui le valide', () => {
  const m = miner(400); m.hidden();
  m.dig(['granite']); m.manual--; assert.strictEqual(m.hidden(ALWAYS), null, 'pas encore validé : curseur en attente');
  m.manual++; const f = m.hidden(ALWAYS); assert.deepStrictEqual([f.from.block.id, f.from.depth, f.from.depthExact], ['granite', 400, true]);
});

test('bloc festif : ordinaire selon les règles actuelles, nommé comme tel', () => {
  const fest = require('../server/blockCatalog').getPublished().types.find(t => String(t.id).startsWith('festif_')); if (!fest) return;
  const m = miner(300); m.hidden(); const f = m.dig([fest.id]).hidden(ALWAYS); assert.strictEqual(f.from.block.id, fest.id);
});

test('fossile : légendaire nommé ; bloc ordinaire de la même sauvegarde sans effet ; deux légendaires → indéterminé ; Rage : ligne du serveur', () => {
  const m = miner(300); m.fossil(); const f = m.dig(['pierre', 'emeraude']).fossil(ALWAYS); assert.ok(f, 'œuf fossile');
  assert.deepStrictEqual([f.from.kind, f.from.block, f.from.depthExact], ['fossil', { id: 'emeraude', rarity: 'legendaire' }, false]); assert.ok(!('rarity' in f.from));
  const n = miner(300); n.fossil(); assert.strictEqual(n.dig(['emeraude', 'diamant']).fossil(ALWAYS).from.blockState, 'several');
  const r = proof.view({ provenance: { source: 'rage', rageBlock: { depth: 612, blockId: 'diamant' }, depth: 640 } }); assert.deepStrictEqual([r.rage, r.block.id, r.depth, r.depthExact], [true, 'diamant', 612, true]);
});

test('étiquette sans effet : mêmes tirages, garanties et curseurs avec ou sans relevé ; une sauvegarde renvoyée ne redonne rien', () => {
  const run = wipe => {
    const m = miner(300), out = []; let k = 11; const rnd = () => { k = (k * 48271) % 2147483647; return k / 2147483647; };
    m.hidden(); for (let i = 0; i < 400; i++) { if (wipe) c().prepare('UPDATE creature_hidden_cursors SET last_types = NULL WHERE user_id = ?').run(m.u); const f = m.dig([['rubis', 'gres', 'pierre'][i % 3]]).hidden(rnd); if (f) out.push([i, f.editionId]); }
    const { last_types, user_id, updated_at, ...cur } = c().prepare('SELECT * FROM creature_hidden_cursors WHERE user_id = ?').get(m.u); return JSON.stringify([out, cur.pity, cur.blocks, cur.last_ordinary]);
  };
  const a = run(false); assert.strictEqual(a, run(true)); assert.ok(JSON.parse(a)[0].length > 1);
  const m = miner(300); m.hidden(); assert.ok(m.dig(['rubis']).hidden(ALWAYS)); assert.strictEqual(m.hidden(ALWAYS), null);
});

test('autres sources et œufs anciens : aucun bloc inventé', () => {
  const v = (source, more = {}, egg = {}) => proof.view({ foundAt: '2026-12-29 11:23:30', provenance: { source, ...more }, ...egg });
  const old = v('hidden', { depth: 530, blocks: 1, pool: ['cache_x'] }); assert.deepStrictEqual([old.blockState, old.block, old.depth, old.depthExact, 'pool' in old], ['unrecorded', null, 530, false, false]);
  assert.deepStrictEqual([v('progress', { step: 50, record: 835 }).depth, v('wild_cave', { level: 2 }).level, v('starter', { blocks: 63 }).kind, v('holiday').kind, v('referral').kind], [50, 2, 'starter', 'holiday', 'referral']);
  for (const s of ['progress', 'wild_cave', 'starter', 'holiday', 'referral']) assert.ok(!('block' in v(s)) && !('blockState' in v(s)), s);
  assert.strictEqual(proof.view({ provenance: null }).kind, 'unknown'); assert.strictEqual(v('admin_test_157', {}, { test: true }).kind, 'test');
});

test('graine du verger (#241) : même preuve, bloc et mètre identiques à l\'œuf', () => {
  const snap = proof.snapshot, m = miner(200); m.sync(); const stats = () => ({ handFinalByType: { ...m.hand }, maxDepth: m.depth });
  const cur = { last_types: JSON.stringify(snap(m.u, stats())), last_depth: 200, season_id: season() }; m.dig(['obsidienne']); m.sync();
  const f = creatures.ordinaryProof(stats(), cur, { season: season(), depth: m.depth }, snap(m.u, stats())); assert.deepStrictEqual([f.block.id, f.blockDepth, f.depthExact], ['obsidienne', 200, true]);
});

test('vue du joueur : provenance de l\'œuf puis du Digling éclos, sans édition du tirage ni espèce', () => {
  const m = miner(529); m.hidden(); const f = m.dig(['rubis']).hidden(ALWAYS), e = creatures.playerView(m.u).eggs.find(x => x.uuid === f.uuid);
  assert.deepStrictEqual(e.from, f.from); assert.strictEqual(e.species.hidden, true);
  const sp = c().prepare('SELECT species_id FROM creature_eggs WHERE uuid = ?').get(f.uuid).species_id, txt = JSON.stringify(e.from);
  assert.ok(!txt.includes(sp) && !txt.includes('cache_') && !txt.includes('pool'), txt);
  assert.strictEqual(creatures.playerView(newUser()).eggs.length, 0, 'visible par son propriétaire seulement');
});

test('textes : cinq langues, journal précis et sans doublon, aide avec les taux du serveur', () => {
  global.Blocks = { byId: id => ({ id }), displayName: t => ({ rubis: 'Rubis' }[t.id] ?? t.id) };
  let lang = 'fr'; global.I18n = { getCurrent: () => lang, t: k => ({ 'rarity.epique': 'Épique', 'rarity.rare': 'Rare' }[k] ?? k) };
  const UI = require('../public/js/creatures.js'), from = { kind: 'hidden', depth: 529, depthExact: true, blockState: 'proven', block: { id: 'rubis', rarity: 'epique' }, rarity: 'rare', type: { icon: '🪨', names: { fr: 'Roche', en: 'Rock' } } };
  assert.strictEqual(UI.fromLine(from), 'Œuf caché · Rubis (Épique) · 529 m');
  assert.strictEqual(UI.foundLog({ hidden: true, from }), 'Tu as trouvé un œuf caché ! 🥚 🪨 Roche · Rare · Rubis (Épique) · 529 m');
  assert.strictEqual(UI.fromLine({ ...from, depthExact: false, blockState: 'several', block: null }), 'Œuf caché · vers 529 m · bloc exact indéterminé');
  assert.strictEqual(UI.fromLine({ ...from, depthExact: false, blockState: 'unrecorded', block: null }), 'Œuf caché · vers 529 m · bloc non enregistré');
  const sh = UI.discoverySheet({ channel: 'hidden', edition: { names: {}, type: from.type, rarity: 'rare' }, serial: 1, foundAt: '2026-12-31 00:00:00', from }); assert.match(sh.context, /Roche.*Rubis \(Épique\) · 529 m$/);
  assert.strictEqual(UI.fromLine(null), ''); assert.strictEqual(UI.foundLog({ hidden: true }), 'Tu as trouvé un œuf caché ! 🥚', 'ancien serveur');
  for (lang of ['en', 'nl', 'es', 'it']) for (const kind of ['hidden', 'fossil', 'starter', 'progress', 'cave', 'holiday', 'referral', 'test', 'unknown']) {
    const s = UI.fromLine({ ...from, kind, level: 1, blockState: 'several', block: null }); assert.ok(s && !/fr_|undefined|\{|caché|indéterminé/.test(s), `${lang} ${kind} ${s}`);
  }
  lang = 'fr';
  const at = Date.now(), iso = new Date(at).toISOString(), list = [{ uuid: 'a', real: true, channel: 'hidden', serial: 1, foundAt: iso, from }, { uuid: 'b', real: true, channel: 'progress', foundAt: iso }, { uuid: 'c', real: true, channel: 'mining', foundAt: '2026-01-01 00:00:00', from }];
  const missed = UI.missedLogs(list, at + 1000); assert.deepStrictEqual(missed.map(x => x.key), ['creature-find:a']); assert.strictEqual(missed[0].text, UI.foundLog({ hidden: true, from }));
  const store = {}, ctx = require('vm').createContext({ localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } });
  require('vm').runInContext(require('fs').readFileSync(path.join(__dirname, '../public/js/notifLog.js'), 'utf8'), ctx);
  const NL = ctx.NotifLog, add = x => NL.add({ icon: '🥚', type: 'success', cat: 'mine', ev: 'egg', ...x });
  assert.strictEqual(add(missed[0]), true); assert.strictEqual(add(missed[0]), false, 'F5 ou annonce déjà notée : une seule ligne');
});
