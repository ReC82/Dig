/**
 * #188 — Aventures de découverte : TEST gratuit ouvert à tous une fois et isolé (base ENTIÈRE comparée, compte standard, lody et joueur sans
 * Digling) ; deux lieux connus au départ ; aventure de 2 h hors ligne, découverte unique ; dernier lieu réservé ; refus sans débit ; 11e lieu ;
 * lieu fermé ; une sortie par Digling ; expédition en lieu connu selon le régime ; Niviko et catalogue réel intacts ; réglages, langues, visuels.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-adventures-188-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const forage    = require('../server/creatureForage');
const adv       = require('../server/adventures');
const D         = require('../server/adventureData');
const audit     = require('../scripts/beta-flags-audit');
const PUB = path.join(__dirname, '..', 'public');
const MIN = 60_000, HOUR = 60 * MIN;
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), copy = u => `essai:${u}`;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.now(), lody, other, novice, winter, opal, moss, voisin, niviko;

const newUser = name => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
function hatched(uid, speciesId, isTest = false) {
  const uuid = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(uuid, crypto.randomUUID(), speciesId, uid, uid, isTest ? 1 : 0);
  return uuid;
}
const view = u => adv.playerView(u), dig = (u, id) => view(u).diglings.find(d => d.id === id);
const go = (u, id, requestId = rid(), rand) => adv.depart(u, { kind: 'adventure', diglingId: id, requestId }, rand ? { rand } : {});
const expe = (u, id, placeId, requestId = rid()) => adv.depart(u, { kind: 'expedition', diglingId: id, placeId, requestId });
const rest = u => c().prepare('DELETE FROM adventure_diglings WHERE user_id = ?').run(u);
const reset = u => previews.resetSandbox('adventures', u, { confirm: 'adventures' });
/** Aventures à la suite jusqu'à épuisement ; renvoie les lieux découverts, dans l'ordre. */
function discoverAll(u, id) { const out = []; while (!view(u).blocked) { rest(u); const before = new Set(view(u).places.map(p => p.id)); go(u, id); clock += 2 * HOUR; out.push(view(u).places.find(p => !before.has(p.id)).id); } rest(u); return out; }
/** Empreinte de chaque table de la base, sauf celles de l'essai. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('adventure_runs', 'adventure_places', 'adventure_diglings')").all()) {
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/village').init(); creatures.init(); explore.init(); adv.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  creatures.applyDiets170(creatures.OWNER_DECISIONS.find(d => d.kind === 'diets170'));
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 188' });
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true }, givre: { enabled: true }, go: 'GO', note: 'test 188' });
  adv._setNow(() => clock);
  lody = newUser('lody'); other = newUser('voisin'); novice = newUser('novice'); winter = newUser('hiver');
  opal = hatched(lody, 'opalisse', true); moss = hatched(lody, 'mousselin'); voisin = hatched(other, 'lithor'); niviko = hatched(winter, 'givrelutin');
});
test.after(() => adv._setNow(null));

test('ouverture : fermé, puis TEST pour tous une seule fois ; OFF du panel respecté ; réel verrouillé', () => {
  err(() => view(lody), 'preview_off'); err(() => go(lody, copy(opal)), 'preview_off'); assert.strictEqual(adv.summary(lody), null); assert.strictEqual(creatures.playerView(lody).adventures, null);
  assert.deepStrictEqual(adv.applyTrialOpening().done, { adventures: 'test' }); assert.strictEqual(adv.applyTrialOpening(), null);
  previews.updateSettings('adventures', { mode: 'off' }); assert.strictEqual(adv.applyTrialOpening(), null);
  assert.strictEqual(adv.applyTrialOpening({ ...adv.TRIAL_OPENING, id: 'essai-off' }).done.adventures, 'inchangé (off)'); err(() => view(other), 'preview_off');
  previews.updateSettings('adventures', { mode: 'test', note: 'test 188' });
  err(() => previews.updateSettings('adventures', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
  for (const guest of [0, null, undefined]) err(() => view(guest), 'preview_off');
  for (const u of [lody, other, novice, winter]) assert.deepStrictEqual([view(u).mode, creatures.playerView(u).adventures.known, creatures.playerView(u).adventures.total], ['test', 2, 10]);
  assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:adventures').status, 'EN LIGNE — TEST GRATUIT (tous)');
});

test('catalogue : dix lieux ordinaires, butin propre et graine, rien de minable, rien de Niviko, rien dans le catalogue réel', () => {
  assert.deepStrictEqual([D.PLACES.length, new Set(D.PLACES.map(p => p.id)).size, D.PLACES.filter(p => p.start).map(p => p.id)], [10, 10, ['lisiere', 'rives_lac']]);
  const real = monuments.resources(), mats = monuments.materials(), winterIds = [...explore.HOLIDAY_RESOURCES.map(r => r.id), ...explore.GIVRE_ZONES.map(z => z.id)];
  for (const p of D.PLACES) {
    for (const o of [p.names, p.descriptions]) for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(o[l], `${p.id} ${l}`);
    for (const f of [p.image, p.thumb]) assert.ok(fs.existsSync(path.join(PUB, f)), f);
    assert.ok(!winterIds.includes(p.id)); assert.ok(p.table.some(e => D.resource(e.item).food === 'seed'), `${p.id} : une graine`);
    for (const e of [...p.table, ...p.rewards]) { const r = D.resource(e.item); assert.ok(r, e.item); assert.ok(!mats.has(e.item) && !winterIds.includes(e.item), e.item); assert.ok(fs.existsSync(path.join(PUB, r.image)), r.image); }
    const mine = p.table.map(e => e.item); if (!p.start) assert.ok(mine.some(i => D.PLACES.every(q => q === p || !q.table.some(e => e.item === i))), `${p.id} : un butin propre au lieu`);
    if (!p.start) for (const diet of ['herbivore', 'carnivore', 'omnivore', 'carnivore/insectivore']) if (!(p.id === 'hautes_terres' && diet === 'carnivore/insectivore')) {
      const f = forage.preview({ finds: 2, seedChancePct: 5, rarityWeights: forage.DEFAULT_FORAGE.rarityWeights, catalog: D.CATALOG, tables: { [p.id]: p.table } }, p.id, diet); assert.ok(f.items.length, `${p.id} ${diet}`);
    }
  }
  for (const r of D.RESOURCES) {
    assert.ok(!real.has(r.id) && !forage.isNatural(r.id), `${r.id} absent du réel`); for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(r.names[l]);
    if (r.seed) assert.ok(D.resource(r.seed.harvest) && D.PLACES.find(p => p.id === r.seed.zoneId).table.some(e => e.item === r.id), r.id);
  }
});

test('départ : copies de ses Diglings ou prêté, jamais ceux d\'un autre ; Niviko garde ses expéditions d\'hiver', () => {
  assert.deepStrictEqual(view(lody).diglings.map(d => d.id).sort(), [opal, moss].map(copy).sort());
  assert.deepStrictEqual(view(novice).diglings.map(d => [d.id, d.loan, d.names.fr]), [['essai:pret', true, 'Mousselin']]);
  assert.deepStrictEqual(view(winter).diglings.map(d => [d.id, d.winter]), [['essai:pret', false], [copy(niviko), true]]);
  err(() => go(winter, copy(niviko)), 'winter_only'); err(() => expe(winter, copy(niviko), 'lisiere'), 'winter_only');
  err(() => go(other, copy(opal)), 'not_found'); err(() => go(lody, 'essai:pret'), 'not_found'); err(() => go(lody, opal), 'not_found');
  err(() => go(lody, copy(opal), 'x'), 'bad_request_id'); err(() => adv.depart(lody, { kind: 'combat', diglingId: copy(opal), requestId: rid() }), 'bad_kind');
});

test('aventure : 2 h, énergie débitée une fois, destination secrète, retour hors ligne, découverte unique pour tout le compte', () => {
  const key = rid(), a = go(lody, copy(opal), key), b = go(lody, copy(opal), key);
  assert.deepStrictEqual([b.duplicate, b.run, dig(lody, copy(opal)).stamina], [true, a.run, 40]);
  err(() => go(lody, copy(moss), key), 'request_reused');
  const target = c().prepare('SELECT place_id FROM adventure_runs WHERE uuid = ?').get(a.run).place_id;
  assert.deepStrictEqual([view(lody).runs[0].placeId, view(lody).runs[0].leftMs, view(lody).known], [null, 2 * HOUR, 2]);
  assert.ok(!JSON.stringify([view(lody), adv.summary(lody)]).includes(target), 'rien ne révèle le lieu visé');
  for (const p of D.PLACES.filter(x => !x.start)) assert.ok(!JSON.stringify(view(lody)).includes(p.id), p.id);
  // Une seule sortie par Digling, dans les deux sens ; un autre Digling reste libre
  err(() => go(lody, copy(opal)), 'already_away'); err(() => expe(lody, copy(opal), 'lisiere'), 'already_away'); expe(lody, copy(moss), 'lisiere'); err(() => go(lody, copy(moss)), 'already_away');
  err(() => expe(lody, copy(opal), target), 'already_away');
  clock += 2 * HOUR - 1; assert.strictEqual(view(lody).known, 2); clock += 1 + 40 * HOUR;
  const v = view(lody), p = v.places.find(x => x.id === target);
  assert.deepStrictEqual([v.known, p.isNew, p.discoveredMs, adv.summary(lody).found, v.runs.length], [3, true, clock - 40 * HOUR, 1, 1]);
  assert.deepStrictEqual([view(lody).known, c().prepare('SELECT COUNT(*) n FROM adventure_places WHERE user_id = ?').get(lody).n], [3, 1], 'relire ne redécouvre rien');
  assert.strictEqual(dig(lody, copy(opal)).stamina, 100, 'repos depuis le retour');
  assert.strictEqual(c().prepare('SELECT loot FROM adventure_runs WHERE uuid = ?').get(a.run).loot, '{}', 'aucun butin d\'aventure');
  assert.deepStrictEqual([adv.seen(lody, { placeId: target }).seen, adv.seen(lody, { placeId: target }).seen, view(lody).places.some(x => x.isNew)], [true, false, false]);
  assert.strictEqual(view(other).known, 2, 'découverte propre au compte'); err(() => expe(other, copy(voisin), target), 'unknown_place');
  assert.ok(view(lody).diglings.every(d => view(lody).finds[d.diet][target]), 'ouverte à tous ses Diglings');
  reset(lody);
});

test('énergie : refus sans débit, récupération seulement après le retour', () => {
  go(lody, copy(opal)); clock += 2 * HOUR; view(lody);
  const before = dig(lody, copy(opal)); assert.deepStrictEqual([before.stamina, before.adventureInMs, before.expeditionInMs], [40, 20 * MIN, 0]);
  err(() => go(lody, copy(opal)), 'tired'); assert.strictEqual(dig(lody, copy(opal)).stamina, 40); assert.strictEqual(view(lody).runs.length, 0);
  clock += 20 * MIN; go(lody, copy(opal)); reset(lody);
});

test('dernier lieu : réservé par la première aventure, seconde refusée sans débit ; puis tout est découvert ; un 11e lieu rouvre', () => {
  while (view(lody).known < 9) { rest(lody); go(lody, copy(opal)); clock += 2 * HOUR; }
  rest(lody); go(lody, copy(opal));
  assert.strictEqual(view(lody).blocked, 'all_reserved'); err(() => go(lody, copy(moss)), 'all_reserved'); assert.strictEqual(dig(lody, copy(moss)).stamina, 100);
  assert.throws(() => c().prepare("INSERT INTO adventure_runs (uuid, scope, user_id, kind, digling_id, place_id, request_id, started_ms, ends_ms, stamina_cost, params) SELECT 'x', scope, user_id, kind, 'autre', place_id, 'autre-cle', started_ms, ends_ms, 0, '{}' FROM adventure_runs WHERE status = 'away'").run(), /UNIQUE/);
  assert.strictEqual(view(other).blocked, null, 'réservation propre au compte');
  clock += 2 * HOUR; const v = view(lody); assert.deepStrictEqual([v.known, v.total, v.blocked, adv.summary(lody).blocked], [10, 10, 'all_discovered', 'all_discovered']);
  rest(lody); err(() => go(lody, copy(opal)), 'all_discovered'); assert.deepStrictEqual([dig(lody, copy(opal)).stamina, view(lody).runs.length], [100, 0]);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n, COUNT(DISTINCT place_id) d FROM adventure_runs WHERE user_id = ? AND kind = 'adventure'").get(lody).d, 8);
  D.PLACES.push({ ...D.PLACES[2], id: 'onzieme' });
  try {
    assert.deepStrictEqual([view(lody).known, view(lody).total, view(lody).blocked], [10, 11, null]);
    go(lody, copy(opal)); clock += 2 * HOUR; assert.ok(view(lody).places.some(p => p.id === 'onzieme'));
  } finally { D.PLACES.pop(); }
  assert.deepStrictEqual([view(lody).known, view(lody).blocked], [10, 'all_discovered'], 'lieu retiré du catalogue : rien ne casse');
});

test('lieu fermé dans le panel : découverte conservée, expédition suspendue, plus visé ; rouvert, il redevient découvrable', () => {
  adv.updateSettings({ closed: ['verger_oublie'] });
  assert.deepStrictEqual([view(lody).known, view(lody).places.find(p => p.id === 'verger_oublie').closed], [10, true]); err(() => expe(lody, copy(opal), 'verger_oublie'), 'place_closed');
  assert.deepStrictEqual([view(other).total, discoverAll(other, copy(voisin)).includes('verger_oublie'), view(other).blocked], [9, false, 'all_discovered']);
  adv.updateSettings({ closed: [] }); assert.deepStrictEqual([view(other).blocked, discoverAll(other, copy(voisin))], [null, ['verger_oublie']]);
  reset(other); err(() => adv.updateSettings({ closed: ['lisiere', 'rives_lac'] }), 'no_start_place'); err(() => adv.updateSettings({ closed: ['grotte_givre'] }), 'bad_place');
});

test('expédition : lieu connu seulement, 30 min, butin figé selon lieu et régime, récupéré une fois, jamais dans l\'inventaire', () => {
  rest(lody); const insect = view(lody).finds['carnivore/insectivore'], herb = view(lody).finds.herbivore;
  assert.deepStrictEqual(insect.vallon_lucioles.list.map(x => x.item), ['luciole', 'soie']); assert.deepStrictEqual(herb.vallon_lucioles.list.map(x => x.item), ['herbes', 'graine_lampiole']);
  assert.ok(insect.hautes_terres.none); err(() => expe(lody, copy(opal), 'hautes_terres'), 'nothing_here'); assert.strictEqual(dig(lody, copy(opal)).stamina, 100);
  err(() => expe(lody, copy(opal), 'grotte_givre'), 'unknown_place');
  const { run } = expe(lody, copy(opal), 'vallon_lucioles'); assert.deepStrictEqual([view(lody).runs[0].leftMs, dig(lody, copy(opal)).stamina], [30 * MIN, 70]);
  err(() => adv.claim(lody, { run }), 'not_back'); err(() => adv.claim(other, { run }), 'not_found'); clock += 30 * MIN;
  assert.strictEqual(adv.summary(lody).back, 1); err(() => go(lody, copy(opal)), 'already_away'); err(() => expe(lody, copy(opal), 'lisiere'), 'already_away');
  const a = adv.claim(lody, { run }), b = adv.claim(lody, { run });
  assert.deepStrictEqual([a.duplicate, b.duplicate, b.loot], [false, true, a.loot]); assert.ok(Object.keys(a.loot).length && Object.keys(a.loot).every(i => ['luciole', 'soie'].includes(i)));
  assert.deepStrictEqual(view(lody).bag, a.loot); assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM inventory_stock WHERE user_id = ?').get(lody).n, 0);
});

test('isolation : un parcours complet ne change AUCUNE autre table, et le vrai Digling reste libre', () => {
  const before = fingerprint();
  for (const [u, id] of [[lody, copy(moss)], [other, copy(voisin)], [novice, 'essai:pret']]) {
    reset(u);
    assert.strictEqual(new Set(discoverAll(u, id)).size, 8);
    for (const p of view(u).places) { adv.seen(u, { placeId: p.id }); if (view(u).finds[dig(u, id).diet][p.id].none) continue; rest(u); const { run } = expe(u, id, p.id); clock += 30 * MIN; adv.claim(u, { run }); }
    assert.ok(Object.keys(view(u).bag).length > 3); creatures.playerView(u);
  }
  const after = fingerprint(); delete before.preview_audit; delete after.preview_audit;   // remise à zéro du test, journalisée par previews.js
  assert.deepStrictEqual(after, before);
});

test('indépendance : la vraie expédition part pendant l\'essai, barèmes réels et Niviko inchangés ; prêté gardé jusqu\'au retour', () => {
  reset(lody); go(lody, copy(moss)); explore.depart(lody, { creatureUuid: moss, zoneId: 'lisiere', requestId: rid() });
  assert.strictEqual(dig(lody, copy(moss)).stamina, 40); assert.strictEqual(c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(moss).stamina, 60);
  const s = explore.settings(); assert.deepStrictEqual([s.normal.durationMinutes, s.normal.staminaCost, s.givre.durationMinutes, s.givre.dailyMax, s.givre.zones.map(z => z.id)], [120, 40, 15, 2, ['grotte_givre', 'clairiere_etoiles']]);
  for (const u of [moss, niviko]) for (const z of explore.creatureState({ uuid: u }, 1).zones) assert.ok(!D.PLACES.some(p => !p.start && p.id === z.id), 'lieux d\'essai absents du réel');
  const late = newUser('tardif'); expe(late, 'essai:pret', 'lisiere'); hatched(late, 'mousselin'); assert.strictEqual(view(late).diglings.length, 2, 'prêté encore dehors');
  clock += 30 * MIN; adv.claim(late, { run: view(late).runs[0].uuid }); assert.strictEqual(view(late).diglings.length, 1);
});

test('réglages : bornés, versionnés, figés au départ ; durée allongée par découverte ; retour immédiat au panel ; remise à zéro', () => {
  for (const bad of [{ adventureMinutes: 0 }, { adventureCost: 101 }, { finds: 9 }, { seedChancePct: 1.5 }, { regenPerHour: '60' }]) err(() => adv.updateSettings(bad), 'bad_setting');
  reset(other); go(other, copy(voisin)); assert.deepStrictEqual([adv.updateSettings({ adventureMinutes: 180, extraMinutesPerPlace: 30 }).changed, adv.updateSettings({ adventureMinutes: 180 }).changed], [true, false]);
  assert.strictEqual(view(other).runs[0].leftMs, 2 * HOUR); clock += 2 * HOUR; assert.strictEqual(view(other).rules.adventureMs, 210 * MIN);
  rest(other); go(other, copy(voisin)); err(() => adv.finish(999999), 'not_sandbox'); assert.strictEqual(adv.finish(other).finished, 1); assert.strictEqual(view(other).known, 4);
  const a = adv.adminView(); assert.deepStrictEqual([a.places.length, a.accounts.find(x => x.id === other).known], [10, 4]);
  adv.updateSettings({ adventureMinutes: 120, extraMinutesPerPlace: 0 }); reset(other); assert.strictEqual(view(other).known, 2);
});

test('écran : mêmes textes dans les quatre langues, erreurs traduites, TEST annoncé, scène commune', () => {
  const ui = require('../public/js/adventures.js')._txt, src = fs.readFileSync(path.join(PUB, 'js/adventures.js'), 'utf8');
  for (const l of ['en', 'nl', 'es']) { assert.deepStrictEqual(Object.keys(ui[l]), Object.keys(ui.fr)); for (const k of Object.keys(ui.fr)) assert.deepStrictEqual((ui[l][k].match(/\{\w+\}/g) || []).sort(), (ui.fr[k].match(/\{\w+\}/g) || []).sort(), `${l} ${k}`); }
  for (const k of ['all_discovered', 'all_reserved', 'winter_only', 'tired', 'already_away']) assert.ok(ui.fr[k]);
  assert.match(src, /DigCreatures\.scene\(/); assert.match(src, /DigModeBadge\.node\(data\.mode/); assert.doesNotMatch(src, /innerHTML/);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.includes('css/adventures.css') && html.includes('js/adventures.js'));
});
