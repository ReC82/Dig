/**
 * Canal d'œufs réservé VIP (#130, complément du propriétaire du 17/12) — prêt mais OFF, aucune route :
 *  - OFF par défaut, activation = GO + note + avant-première vip_pass publique ;
 *  - éligibilité relue côté serveur (registre VIP), refus non-VIP / VIP expiré / droit de TEST pour un œuf réel ;
 *  - sous-quota « vip » dans le plafond global de l'édition, jamais le quota minage ; 1 œuf par joueur et par édition ;
 *  - provenance tracée ; possession conservée après expiration ; édition 100 % VIP inaccessible au drop minage ;
 *  - bac à sable : œuf synthétique, compteurs réels intacts.
 * Base temporaire, jamais la production. Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-vip-eggs-130-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const creatures    = require('../server/creatures');
const vip          = require('../server/vip');

const DAY = 86_400_000;
let seq = 0;
const newUser = () => Number(db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`vipegg_${++seq}`, 'x').lastInsertRowid);
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const pub = key => previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #130' });
const edition = id => creatures.editions().find(x => x.id === id);
const grant = (u, days = 7, now = new Date()) => vip.adminGrant({ userId: u, days, note: 'test #130', go: 'GO' }, { now });

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); creatures.init(); vip.init();
});

test('OFF par défaut : canal fermé, avantages d\'étude non branchés, verrou GO + note + avant-première publique', () => {
  const s = vip.getSettings();
  assert.deepStrictEqual([s.eggChannelEnabled, s.eggPerEdition], [false, 1]);
  for (const k of ['vip_egg_channel', 'vip_editions', 'exclusive_activities', 'cosmetic_variants']) {
    const b = vip.BENEFITS.find(x => x.key === k);
    assert.ok(b, k);
    assert.deepStrictEqual([b.wired, b.competitive], [false, false], k);
  }
  err(() => creatures.claimVipEgg(newUser(), 'fondatrice'), 'vip_channel_off');
  err(() => vip.updateSettings({ eggChannelEnabled: true }), 'go_required');
  err(() => vip.updateSettings({ eggChannelEnabled: true, go: 'GO' }), 'note_required');
  err(() => vip.updateSettings({ eggChannelEnabled: true, go: 'GO', note: 'test' }), 'feature_not_public');
  err(() => vip.updateSettings({ eggPerEdition: 9 }), 'bad_value');
  assert.strictEqual(vip.getSettings().eggChannelEnabled, false);
});

test('réel : éligibilité serveur, sous-quota VIP dans le plafond, provenance, unicité par joueur, possession après expiration', () => {
  pub(creatures.KEY); pub(vip.FEATURE);
  creatures.publishSpecies('lithor', { go: 'GO', note: 'test #130', provisionalVisuals: true });
  creatures.saveEdition('fondatrice', { status: 'active', cap: 20, channels: { mining: 12, ranking: 4, vip: 3, event: 1 }, go: 'GO', note: 'test #130' });
  vip.updateSettings({ eggChannelEnabled: true, go: 'GO', note: 'test #130' });
  assert.strictEqual(vip.getSettings().eggChannelEnabled, true);

  const free = newUser();
  err(() => creatures.claimVipEgg(free, 'fondatrice'), 'not_vip');

  const now = new Date();
  const u = newUser();
  const g = grant(u, 7, now);
  const el = vip.eligibility(u, now);
  assert.deepStrictEqual([el.eligible, el.sandbox, el.grantId], [true, false, g.id]);
  const r = creatures.claimVipEgg(u, 'fondatrice', { now });
  assert.strictEqual(r.reason, null);
  assert.deepStrictEqual([r.egg.scope, r.egg.synthetic, r.egg.channel, r.egg.ownerId, r.egg.serial], ['real', false, 'vip', u, 1]);
  assert.deepStrictEqual([r.egg.provenance.channel, r.egg.provenance.vipGrantId, r.egg.provenance.vipTest], ['vip', g.id, false]);
  assert.deepStrictEqual(creatures.claimVipEgg(u, 'fondatrice', { now }), { egg: null, reason: 'already_claimed' });
  let e = edition('fondatrice');
  assert.deepStrictEqual([e.channels.vip.issued, e.channels.mining.issued, e.issued], [1, 0, 1]);

  // Le VIP ne donne pas un œuf de plus que le gratuit : limite par joueur et par édition du drop, tous canaux
  vip.updateSettings({ eggPerEdition: 2 });
  assert.deepStrictEqual(creatures.claimVipEgg(u, 'fondatrice', { now }), { egg: null, reason: 'player_limit' });
  const miner = newUser();
  creatures.mintEgg({ scope: 'real', userId: miner, editionId: 'fondatrice', channel: 'mining', mintKey: 'test-130-mining' });
  grant(miner, 7, now);
  assert.deepStrictEqual(creatures.claimVipEgg(miner, 'fondatrice', { now }), { egg: null, reason: 'player_limit' });
  creatures.updateSettings({ drop: { maxPerPlayerPerEdition: 2 } });
  // VIP expiré : plus éligible, mais l'œuf reste au joueur (rien ne le reprend)
  const later = new Date(now.getTime() + 8 * DAY);
  assert.deepStrictEqual([vip.eligibility(u, later).eligible, vip.eligibility(u, later).reason], [false, 'not_vip']);
  err(() => creatures.claimVipEgg(u, 'fondatrice', { now: later }), 'not_vip');
  assert.strictEqual(db.getDb().prepare('SELECT owner_id FROM creature_eggs WHERE uuid = ?').get(r.egg.uuid).owner_id, u);
  vip.updateSettings({ eggPerEdition: 1 }); creatures.updateSettings({ drop: { maxPerPlayerPerEdition: 1 } });

  // Sous-quota épuisé : 3 œufs VIP au plus, quels que soient les autres canaux
  const got = [];
  for (let i = 0; i < 3; i++) { const v = newUser(); grant(v, 7, now); got.push(creatures.claimVipEgg(v, 'fondatrice', { now })); }
  assert.deepStrictEqual(got.map(x => x.reason), [null, null, 'sold_out']);
  e = edition('fondatrice');
  assert.deepStrictEqual([e.channels.vip.issued, e.channels.vip.quota, e.channels.mining.issued, e.issued, e.remaining], [3, 3, 1, 4, 16]);
});

test('édition 100 % VIP : tout le plafond sur le canal vip, jamais accessible au drop minage', () => {
  creatures.saveEdition('vip100', { speciesId: 'lithor', cap: 1, channels: { vip: 1 }, names: { fr: 'Test VIP', en: 'VIP test', nl: 'VIP test', es: 'Prueba VIP' }, status: 'active', go: 'GO', note: 'test #130' });
  err(() => creatures.updateSettings({ drop: { enabled: true, chancePerMillion: 1, editionId: 'vip100' }, go: 'GO', note: 'test' }), 'no_quota');
  const a = newUser(), b = newUser();
  grant(a); grant(b);
  assert.strictEqual(creatures.claimVipEgg(a, 'vip100').egg.serial, 1);
  assert.strictEqual(creatures.claimVipEgg(b, 'vip100').reason, 'sold_out');
  assert.deepStrictEqual([edition('vip100').issued, edition('vip100').cap], [1, 1]);
});

test('droit VIP de TEST : jamais d\'œuf réel ; bac à sable œufs : œuf synthétique, compteurs réels intacts', () => {
  const t = newUser();
  previews.updateSettings(vip.FEATURE, { mode: 'private', privateAccounts: [String(t)] });
  vip.adminGrant({ userId: t, days: 3, note: 'test #130' });
  assert.deepStrictEqual([vip.eligibility(t).eligible, vip.eligibility(t).sandbox], [true, true]);
  err(() => creatures.claimVipEgg(t, 'fondatrice'), 'vip_test_only');

  const before = edition('fondatrice').issued;
  previews.updateSettings(creatures.KEY, { mode: 'private', privateAccounts: [String(t)] });
  const r = creatures.claimVipEgg(t, 'fondatrice');
  assert.deepStrictEqual([r.egg.scope, r.egg.synthetic, r.egg.channel, r.egg.provenance.vipTest], ['sandbox', true, 'vip', true]);
  assert.strictEqual(edition('fondatrice').issued, before, 'quota réel intact');
  // Un compte hors des deux avant-premières n'a rien
  err(() => creatures.claimVipEgg(newUser(), 'fondatrice'), 'preview_off');
});
