/**
 * #56-P — décisions du propriétaire du 05/12/2026 :
 *   (1) rareté visible sur TOUTES les cases de l'événement mensuel, même « ? » (couleur + libellé,
 *       légende et compte « trouvés / total » par rareté sur les objets publiés réellement disponibles) ;
 *       rien d'autre n'est révélé avant découverte ;
 *   (2) la fenêtre de première découverte affiche le bonus #81 réel (même source que la fiche Collection :
 *       souvenirEffects), avec « Bonus déjà débloqué — … ne multiplie pas l'effet » pour un double #93.
 * Aucune modification du contenu, des taux, des raretés ni de l'inventaire.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dir = makeTmpDir('dig-56p-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const ev           = require('../server/monthlyEvents');
const drafts       = require('../server/microBonusDrafts');
const se           = require('../server/souvenirEffects');
const RarityUi     = require('../public/js/rarityUi.js');
const MicroBonus   = require('../public/js/microBonus');

const NOEL = JSON.parse(read('server/content/events/noel-2026.json'));
const conn = () => db.getDb();
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  ev.init();
  drafts.init();
  se.init();
  ev.createEvent({ ...NOEL, startsAt: iso(Date.now() - 3_600_000), endsAt: iso(Date.now() + 86_400_000) });
  conn().prepare("UPDATE monthly_events SET audience = 'public', status = 'scheduled' WHERE id = ?").run(NOEL.id);
  se.sync();
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('vue joueur : un « ? » ne porte que sa rareté ; compte par rareté sur les objets publiés disponibles', () => {
  const uid = 5601;
  const view = ev.publicView(uid);
  const noel = view.active.find(e => e.id === NOEL.id);
  assert.ok(noel, 'événement actif');
  const avail = NOEL.items.filter(i => i.enabled !== false && !i.proposal);
  assert.strictEqual(noel.items.length, avail.length);
  for (const it of noel.items) {
    assert.deepStrictEqual(Object.keys(it).sort(), ['found', 'id', 'rarity'], 'aucun nom, image, description, chance ni condition');
    assert.ok(RarityUi.ORDER.includes(it.rarity));
  }
  // Totaux issus du catalogue réel, pas d'un barème codé en dur
  const expected = RarityUi.ORDER.map(r => avail.filter(i => (i.rarity || 'commun') === r).length);
  assert.deepStrictEqual(RarityUi.counts(noel.items.map(i => ({ rarity: i.rarity, found: i.found }))).map(c => c.total), expected);

  // Trouvé + doubles : un seul TYPE compté ; objet trouvé puis retiré du tirage → affiché mais marqué « retired »
  const [a, b] = noel.items;
  conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)').run(uid, NOEL.id, a.id, '2026-12-02T10:00:00Z');
  conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)').run(uid, NOEL.id, b.id, '2026-12-03T10:00:00Z');
  const ins = conn().prepare(`INSERT INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since)
    VALUES (?, ?, ?, 'duplicate', ?, ?, '2026-12-04T10:00:00Z', '2026-12-04T10:00:00Z')`);
  for (let k = 0; k < 2; k++) ins.run(NOEL.id, a.id, uid, `p56-${k}`, uid);
  conn().prepare('UPDATE monthly_event_items SET enabled = 0 WHERE event_id = ? AND id = ?').run(NOEL.id, b.id);
  const v2 = ev.publicView(uid).active.find(e => e.id === NOEL.id);
  const ia = v2.items.find(i => i.id === a.id), ib = v2.items.find(i => i.id === b.id);
  assert.strictEqual(ia.found, true); assert.ok(ia.qty >= 2); assert.ok(!ia.retired);
  assert.strictEqual(ib.retired, true);
  const counted = v2.items.filter(i => !i.retired).map(i => ({ rarity: i.rarity, found: !!i.found }));
  assert.strictEqual(counted.length, avail.length - 1);
  assert.strictEqual(RarityUi.counts(counted).reduce((n, c) => n + c.found, 0), 1, 'doubles et objet retiré hors du compte');
  conn().prepare('UPDATE monthly_event_items SET enabled = 1 WHERE event_id = ? AND id = ?').run(NOEL.id, b.id);
});

test('fenêtre de découverte : bonus réel (même source que la fiche), double signalé, rien en mode OFF', () => {
  const uid = 5602;
  const [a, b] = NOEL.items;
  const ins = conn().prepare('INSERT INTO monthly_event_discoveries (user_id, event_id, item_id, duplicate, qty, created_at) VALUES (?,?,?,?,?,?)');
  ins.run(uid, NOEL.id, a.id, 0, 1, '2026-12-05T10:00:00Z');
  ins.run(uid, NOEL.id, b.id, 1, 3, '2026-12-05T10:01:00Z');
  const list = ev.pendingDiscoveries(uid);
  assert.strictEqual(list.length, 2);
  assert.deepStrictEqual(list[0].bonus, se.effectForItem(NOEL.id, a.id));
  assert.ok(list[0].bonus && MicroBonus.KINDS.includes(list[0].bonus.kind));
  assert.ok(!list[0].duplicate);
  assert.deepStrictEqual(list[1].bonus, se.effectForItem(NOEL.id, b.id));
  assert.strictEqual(list[1].duplicate, true); assert.strictEqual(list[1].qty, 3);
  // Arrêt d'urgence #81 : la fenêtre ne promet aucun bonus
  se.setMode('off', { actor: 'test-56p' });
  assert.ok(ev.pendingDiscoveries(uid).every(d => !('bonus' in d)));
  se.setMode('on', { actor: 'test-56p' });
});

test('tirage réel (processSave) : la découverte renvoyée au jeu porte le bonus du souvenir', () => {
  const season = db.getActiveSeason();
  assert.ok(season);
  const uid = conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('p56_miner', 'x').lastInsertRowid;
  const mine = (depth, minedByType) => {
    db.upsertDepthTracking(uid, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
      accepted_depth: depth, last_gap: 0, updated_ms: Date.now(), dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
    badges.processSave(uid, { stats: { minedByType } });
  };
  mine(10, { pierre: 10 });
  assert.deepStrictEqual(ev.processSave(uid, { rand: () => 0 }), [], 'premier passage = référence');
  mine(20, { pierre: 20 });
  const got = ev.processSave(uid, { rand: () => 0 });
  const first = got.filter(d => d.eventId === NOEL.id && !d.duplicate);
  assert.ok(first.length > 0, 'au moins une découverte');
  for (const d of first) assert.deepStrictEqual(d.bonus, se.effectForItem(NOEL.id, d.itemId), d.itemId);
});

test('jeu : cases et fiche « ? » avec rareté seulement, résumé par rareté, popup bonus (FR/EN/NL/ES/IT)', () => {
  const main = read('public/js/main.js');
  const render = main.slice(main.indexOf('function _eventCardHtml('), main.indexOf('function _souvenirBonusSummary('));   // #114
  assert.match(render, /RarityUi\.cardClass\(it\.rarity\)/);
  assert.match(render, /class="find-rar"/);
  assert.match(render, /RarityUi\.cardLabel\(/);
  assert.match(render, /RarityUi\.summaryHtml\(ev\.items\.filter\(i => !i\.retired\)/);
  // Le « ? » n'affiche ni nom, ni image, ni bonus
  assert.match(render, /it\.found \? \(it\.image/);
  assert.match(render, /it\.found && it\.bonus/);
  const sheet = main.slice(main.indexOf('function showEventItemSheet('), main.indexOf('function _renderLore('));
  assert.match(sheet, /rarity: RarityUi\.normalize\(it\.rarity\)/);
  assert.match(sheet, /story: it\.found \?/);
  assert.match(sheet, /lore: it\.found \?/);
  const disc = main.slice(main.indexOf('function _showNextDiscovery('), main.indexOf('function _closeDiscovery('));
  assert.match(disc, /MicroBonus\.describe\(\{ \.\.\.d\.bonus, extras: null \}, lang\)/);
  assert.match(disc, /MicroBonus\.stateAt\(d\.bonus/);
  assert.match(disc, /events\.disc_bonus_dup/);
  assert.match(read('public/index.html'), /id="discovery-bonus"/);

  const ctx = vm.createContext({ console, Intl, localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'fr-BE', languages: ['fr-BE'] }, location: { search: '' }, document: { documentElement: {}, querySelectorAll: () => [] } });
  ctx.window = ctx;
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(read('public/js/i18n.js') + '\nthis.I18n = I18n;', ctx);
  vm.runInContext(read('public/js/locales/it.js'), ctx);
  const I18n = ctx.I18n;
  for (const lang of ['fr', 'en', 'nl', 'es', 'it']) {
    I18n.setLang(lang);
    for (const k of ['events.disc_bonus', 'events.disc_bonus_dup', 'events.disc_dup_short']) {
      const s = I18n.t(k, { n: 3 });
      assert.ok(s && s !== k, `${lang} ${k}`);
      if (lang !== 'fr') { I18n.setLang('fr'); assert.notStrictEqual(I18n.t(k, { n: 3 }), s, `${lang} ${k} traduit`); I18n.setLang(lang); }
    }
    assert.match(I18n.t('events.disc_dup_short', { n: 3 }), /3/);
  }
});
