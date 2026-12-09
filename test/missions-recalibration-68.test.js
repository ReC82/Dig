/**
 * Missions graduées — recalibrage « 30 min » et mise en service pour tous, ticket #68 (décision du propriétaire
 * du 07/12/2026, « GO activation Early Access ») :
 * - simulateur : un joueur avancé (niv. 15, 439 m) qui ne joue que 30 min (60 blocs) a au moins 80 % de chances
 *   de TOUT finir ; idem débutant, régulier et avancé à 60 blocs ; objectifs non triviaux (Défi ≥ 40 blocs) ;
 * - règles : tirages aléatoires (coffres, gemmes, minerais) jamais en Défi et au plus 3 par jour ; blocs à la main
 *   réduits quand l'Auto-Dig travaille ; Défi ≤ 75 % de la séance ;
 * - décision écrite (OWNER_DECISIONS) : publication de la proposition SUR le brouillon (images conservées), mode
 *   « Tous » programmé au prochain jour de Bruxelles (missions du jour préservées), appliquée une seule fois,
 *   ignorée si l'état a changé ; un changement depuis le panel efface la programmation.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-missions-recal-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db      = require('../server/db');
const blocks  = require('../server/blockCatalog');
const catalog = require('../server/missionCatalog');
const live    = require('../server/missionsLive');

db.initDb();
blocks.init();
catalog.init();
live.init();
require('../server/badges').init();

const H = 3_600_000;
const T0 = Date.parse('2026-12-07T13:00:00Z');   // lundi 14:00 à Bruxelles
const conn = () => db.getDb();
const save = (userId, data) => db.upsertUserSave(userId, JSON.stringify(data));
let n = 0;
const newUser = () => { n++; return db.createUser(`recal${n}`, `recal${n}@example.invalid`, 'x').id; };
const RANDOM = ['open_chests', 'find_gems', 'mine_ores'];

test('simulateur : 30 min de jeu (60 blocs) suffisent à tout finir dans ≥ 80 % des cas, avancés compris', () => {
  const profiles = [
    { id: 'avance_30min' },
    { id: 'debutant', blocksPerDay: 60 },
    { id: 'regulier', blocksPerDay: 60 },
    { id: 'avance', blocksPerDay: 60 },
    { id: 'tres_avance', blocksPerDay: 60 },
  ];
  const sim = catalog.simulate({ source: 'proposal', days: 28, start: '2026-12-08', profiles });
  assert.strictEqual(catalog.getDraft(), null, 'aucune écriture');
  for (const p of sim.profiles) {
    assert.strictEqual(p.profile.blocksPerDay, 60);
    assert.ok(p.stats.dayBoost.avgChanceAllDone >= 0.8, `${p.profile.label} : ${p.stats.dayBoost.avgChanceAllDone}`);
    for (const d of p.plan) {
      assert.ok(d.missions.length >= 5 && d.missions.length <= 7, `${p.profile.label} ${d.date} : ${d.missions.length} missions`);
      const ch = d.missions.find(m => m.tier === 'challenge');
      assert.ok(ch, 'toujours un Défi');
      assert.ok(!RANDOM.includes(ch.type), 'jamais de tirage aléatoire en Défi');
      assert.ok(d.missions.filter(m => RANDOM.includes(m.type)).length <= 3, 'au plus 3 tirages aléatoires');
      // Pas trivial : le Défi « blocs / mètres » demande au moins 40 blocs, et au plus 75 % de la séance
      if (['break_blocks', 'depth_gain'].includes(ch.type)) assert.ok(ch.target >= 40 && ch.target <= 45, `Défi ${ch.type} = ${ch.target}`);
    }
  }
  // Avant / après : l'ancienne proposition (Défi 90 % de 100 blocs) n'était pas faisable en 60 blocs
  const adv = sim.profiles[0];
  assert.ok(adv.stats.completionRate >= 0.9, `missions réussies en 30 min : ${adv.stats.completionRate}`);
});

test('règles : blocs à la main réduits avec l\'Auto-Dig, aucune mission aléatoire en Défi', () => {
  const p = { depth: 439, accountDays: 40, upgrades: { pickaxe: 15, luck: 12, bag: 12, autodig: 4, fragment_shop: 0 } };
  const noAuto = { ...p, upgrades: { ...p.upgrades, autodig: 0 } };
  const exp = catalog.expectedPerDay(p, 45);
  assert.strictEqual(catalog.gradedTarget('break_manual', 'challenge', p, exp), 25, '60 % de 45 blocs = 27, arrondi lisible 25');
  assert.strictEqual(catalog.gradedTarget('break_manual', 'challenge', noAuto, exp), 45);
  // Objectif aléatoire : médian au stade du palier ET sûr à 97 % en fin de séance
  const session = catalog.expectedPerDay(p, 60);
  const ores = catalog.gradedTarget('mine_ores', 'hard', p, catalog.expectedPerDay(p, 33), session);
  assert.ok(ores >= 1);
  const lambda = session.ores;
  let cdf = 0, term = Math.exp(-lambda);
  for (let i = 0; i < ores; i++) { cdf += term; term *= lambda / (i + 1); }
  assert.ok(1 - cdf >= 0.97, `P(minerais ≥ ${ores}) en 60 blocs = ${1 - cdf}`);
  assert.strictEqual(catalog.TIERS.challenge.share, 0.75);
  assert.strictEqual(catalog.PROPOSAL.rotation.dayBlocks, 60);
});

test('décision du propriétaire : publication (images conservées) puis « Tous » au prochain reset, une seule fois', () => {
  // État de production : v1 en vigueur, brouillon v1 + images appliquées depuis l'atelier, mode OFF, pilote listé
  const v1 = catalog.getPublished();
  assert.strictEqual(v1.version, 1);
  const img = '/media/icons/0123456789abcdef.webp';
  catalog.upsertDraftMission({ ...v1.missions.find(m => m.id === 'break_blocks'), image: img });
  const pilot = newUser();
  live.setSettings({ mode: 'pilot', pilots: [db.getUserById(pilot).username] });
  live.setSettings({ mode: 'off' });
  // Un joueur a déjà ses missions du navigateur aujourd'hui (une réclamée)
  const u = newUser();
  const day0 = live.today(T0);
  save(u, { coins: 100, gems: 0, depth: 120, pickaxeLevel: 8, upgrades: {}, stats: { blocksDestroyed: 50 },
    dailyMissions: { date: day0, missions: [{ id: 'earn_coins', target: 500, claimed: true }, { id: 'open_chests', target: 2, claimed: false }] } });

  const out = live.applyOwnerDecisions(undefined, { nowMs: T0 });
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].outcome, 'applied');
  const pub = catalog.getPublished();
  assert.strictEqual(pub.version, 2);
  assert.strictEqual(pub.rotation.mode, 'adaptive');
  assert.strictEqual(pub.rotation.dayBlocks, 60);
  assert.ok(pub.rotation.graded && pub.rotation.graded.bands.length === 3);
  assert.deepStrictEqual(pub.dayBoost, { enabled: true, coinsPct: 10, hours: 24 });
  assert.strictEqual(pub.setBonus.enabled, false, 'bonus trois missions toujours désactivé');
  assert.strictEqual(pub.missions.find(m => m.id === 'break_blocks').image, img, 'image du brouillon conservée');
  assert.ok(pub.missions.some(m => m.id === 'break_manual') && pub.missions.some(m => m.id === 'mine_ores'));
  assert.strictEqual(catalog.getDraft(), null);

  const st = live.adminSettings(T0 + H);   // horloge du test (et non l'horloge réelle : bombe de date au 08/12)
  const day1 = live.nextDay(T0);
  assert.notStrictEqual(day1, day0);
  assert.deepStrictEqual([st.mode, st.onFrom, st.scheduled], ['on', day1, true]);
  assert.deepStrictEqual(st.pilots, [db.getUserById(pilot).username], 'liste des pilotes inchangée');

  // Aujourd'hui : rien ne change (missions du navigateur préservées jusqu'au reset)
  assert.strictEqual(live.isLiveFor(u, T0 + H), false);
  assert.strictEqual(live.playerView(u, { nowMs: T0 + H }).live, false);
  assert.strictEqual(live.observeSave(u, {}, { nowMs: T0 + H }), null);
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS c FROM daily_mission_days WHERE user_id = ?').get(u).c, 0);
  assert.strictEqual(live.sourceFor(u, T0 + H).reason, 'scheduled');
  assert.strictEqual(catalog.isLive(T0 + H), false, 'icônes du catalogue : seulement à la mise en service');
  // Minuit de Bruxelles : missions graduées attribuées par le serveur, bonus du jour verrouillé
  const T1 = Date.parse(`${day1}T08:00:00Z`);
  assert.strictEqual(live.isLiveFor(u, T1), true);
  const view = live.playerView(u, { nowMs: T1 });
  assert.strictEqual(view.live, true);
  assert.strictEqual(view.pilot, false);
  assert.ok(view.missions.length >= 5 && view.missions.length <= 7);
  assert.ok(view.missions.every(m => catalog.TIERS[m.tier]));
  assert.deepStrictEqual([view.dayBonus.enabled, view.dayBonus.coinsPct, view.dayBonus.hours, view.dayBonus.earned], [true, 10, 24, false]);
  assert.strictEqual(view.catalogVersion, 2);

  // Jamais rejouée (même après un retour en Désactivé depuis le panel)
  live.setSettings({ mode: 'off' });
  assert.deepStrictEqual(live.applyOwnerDecisions(undefined, { nowMs: T1 }), []);
  assert.strictEqual(live.getMode(), 'off');
  assert.strictEqual(catalog.getPublished().version, 2);
  const row = conn().prepare("SELECT * FROM admin_config_decisions WHERE id = 'issue68-graded-all-2026-12-07'").get();
  assert.strictEqual(row.outcome, 'applied');
  assert.deepStrictEqual(JSON.parse(row.new_value), { publishedVersion: 2, mode: 'on', onFrom: day1 });
  const audit = live.listAudit(5).find(a => a.details?.onFrom);
  assert.ok(audit && /Décision du propriétaire #68/.test(audit.details.note));
});

test('décision ignorée si l\'état a changé ; un réglage du panel s\'applique tout de suite (programmation effacée)', () => {
  // État différent (version publiée ≠ 1) : rien n'est appliqué, la ligne de décision le consigne
  const list = [{ ...live.OWNER_DECISIONS[0], id: 'test-skip-68' }];
  const out = live.applyOwnerDecisions(list, { nowMs: T0 });
  assert.deepStrictEqual(out.map(o => o.outcome), ['skipped']);
  assert.strictEqual(live.getMode(), 'off');
  // Programmation puis choix « Tous » depuis le panel : immédiat
  live.setSettings({ mode: 'on', note: 'essai programmation', onFrom: live.nextDay(T0) });
  assert.strictEqual(live.onForAll(T0), false);
  live.setSettings({ mode: 'on', note: 'immédiat depuis le panel' });
  assert.strictEqual(live.adminSettings().onFrom, null);
  assert.strictEqual(live.onForAll(T0), true);
  live.setSettings({ mode: 'off' });
});

test('proposition : descriptions néerlandaises manquantes complétées, jamais écrasées', () => {
  const pub = catalog.getPublished();
  for (const id of ['open_chests', 'buy_upgrades', 'find_gems']) {
    const m = pub.missions.find(x => x.id === id);
    assert.ok(m.descs.nl && m.descs.nl.includes('{t}'), `${id} : ${m.descs.nl}`);
  }
  assert.strictEqual(pub.missions.find(x => x.id === 'break_blocks').descs.nl, '{t} blokken breken');
});
