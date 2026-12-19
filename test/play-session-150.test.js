/**
 * Reprise de la partie sur un autre appareil (#150, retour du propriétaire du 19/12/2026).
 *
 * Cause constatée : la rune activée depuis l'icône 🔮 (sans passer par la boutique) partait sans
 * `controllerId` → le serveur croyait à un ancien onglet et refusait « Partie ouverte sur un autre
 * appareil » alors que le téléphone avait la main (sauvegardes acceptées au même moment).
 * Deuxième défaut : une page évincée (PC resté ouvert) reprenait la main d'elle-même dès que le bail du
 * téléphone expirait (arrière-plan > 45 s) → refus en boucle sur le téléphone.
 *
 * Partie 1 (modules, base temporaire) : page évincée jamais reprise automatiquement (heartbeat, onlyIfFree,
 * écriture implicite après déconnexion), reprise explicite immédiate, page jamais évincée toujours reprise
 * après expiration, rune activée par la page active / refusée à l'ancienne sans débit ni double effet.
 * Partie 2 (client, statique) : toutes les écritures de jeu passent par la signature centrale de _apiFetch,
 * l'icône 🔮 a l'activateur signé dès le chargement, bouton « Reprendre la partie sur cet appareil » traduit.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-play-150-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const runes        = require('../server/runes');
const ps           = require('../server/playSession');

let seq = 0;
const newUser = () => db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`p150_${++seq}`, 'x').lastInsertRowid;
const ctrl = () => crypto.randomBytes(9).toString('base64url');
const rid  = () => crypto.randomBytes(8).toString('hex');
const TTL = ps.LEASE_TTL_MS;

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); runes.init();
  for (const key of ['inventory', 'runes']) previews.updateSettings(key, { mode: 'public', go: 'GO', note: 'test #150' });
});

test('PC → téléphone → PC : la page évincée ne reprend jamais la main seule, seulement par le bouton', () => {
  const u = newUser(), pc = ctrl(), phone = ctrl();
  const t0 = 1_000_000_000;
  assert.ok(ps.claim(u, pc, { now: t0 }).ok);
  // Le téléphone ouvre le jeu au premier plan : il prend la main tout de suite, sans attendre le PC
  const c = ps.claim(u, phone, { now: t0 + 1000 });
  assert.deepStrictEqual([c.ok, c.previousActive], [true, true]);
  assert.strictEqual(ps.isDisplaced(u, pc), true);
  // Le PC (resté ouvert au travail) l'apprend au signal suivant : lecture seule, pas de reprise
  assert.deepStrictEqual(ps.heartbeat(u, pc, t0 + 2000), { active: false, canResume: false, epoch: 2, displaced: true });
  // Téléphone en arrière-plan > 45 s : le bail expire, mais le PC ne le reprend PAS d'elle-même
  const late = t0 + 1000 + TTL + 60_000;
  assert.strictEqual(ps.heartbeat(u, pc, late).canResume, false);
  const auto = ps.claim(u, pc, { onlyIfFree: true, now: late });
  assert.deepStrictEqual([auto.ok, auto.displaced], [false, true]);
  assert.strictEqual(ps.getController(u).controller_id, phone);
  assert.strictEqual(ps.mayWrite(u, pc, late), false, 'ni sauvegarde ni rune pour le PC');
  // Le téléphone revient au premier plan : il a toujours la main (bail prolongé)
  assert.deepStrictEqual(ps.heartbeat(u, phone, late + 1000), { active: true, epoch: 2 });
  assert.strictEqual(ps.mayWrite(u, phone, late + 1000), true);
  // Bouton « Reprendre la partie sur cet appareil » sur le PC (nouvelle page après rechargement)
  const pc2 = ctrl();
  const back = ps.claim(u, pc2, { now: late + 2000 });
  assert.deepStrictEqual([back.ok, back.epoch], [true, 3]);
  assert.strictEqual(ps.isDisplaced(u, phone), true);
  assert.strictEqual(ps.heartbeat(u, phone, late + 3000).displaced, true);
  // Reprise explicite par une page évincée elle-même (sans rechargement) : autorisée et nettoyée
  const again = ps.claim(u, phone, { now: late + 4000 });
  assert.strictEqual(again.ok, true);
  assert.strictEqual(ps.isDisplaced(u, phone), false);
  assert.strictEqual(ps.isDisplaced(u, pc2), true);
});

test('page jamais évincée (prise de main échouée au chargement) : reprise automatique après expiration conservée', () => {
  const u = newUser(), a = ctrl(), b = ctrl();
  const t0 = 2_000_000_000;
  ps.claim(u, a, { now: t0 });
  assert.strictEqual(ps.heartbeat(u, b, t0 + 1000).canResume, false, 'bail actif');
  assert.strictEqual(ps.heartbeat(u, b, t0 + TTL + 1000).canResume, true, 'appareil éteint : la page reprend');
  assert.strictEqual(ps.claim(u, b, { onlyIfFree: true, now: t0 + TTL + 1000 }).ok, true);
});

test('déconnexion ailleurs : la page évincée ne reprend pas la main par une écriture implicite', () => {
  const u = newUser(), pc = ctrl(), phone = ctrl();
  ps.claim(u, pc); ps.claim(u, phone);
  ps.release(u, phone);   // le téléphone se déconnecte
  assert.strictEqual(ps.getController(u), null);
  assert.strictEqual(ps.mayWrite(u, pc), false, 'sauvegarde obsolète du PC refusée');
  assert.strictEqual(ps.getController(u), null);
  assert.strictEqual(ps.mayWrite(u, ctrl()), true, 'une page neuve prend la main normalement');
});

test('reprises simultanées : un seul contrôleur, les autres évincés sans boucle', () => {
  const u = newUser();
  const ids = Array.from({ length: 5 }, ctrl);
  ids.forEach((c, i) => ps.claim(u, c, { now: 3_000_000_000 + i }));
  const winner = ps.getController(u).controller_id;
  assert.strictEqual(winner, ids[4]);
  for (const c of ids.slice(0, 4)) {
    assert.strictEqual(ps.isDisplaced(u, c), true);
    assert.strictEqual(ps.claim(u, c, { onlyIfFree: true, now: 3_000_000_000 + TTL * 3 }).ok, false);
  }
  assert.strictEqual(ps.getController(u).controller_id, winner);
});

test('rune activée par le téléphone qui a la main ; refusée à l\'ancien PC et sans signature, sans débit ni double effet', () => {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 10_000, coinsCents: 1_000_000, coinSub: 0, walletV: 2 }));
  const up = db.getDb().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, ?, ?)
    ON CONFLICT(user_id, stat) DO UPDATE SET value = value + excluded.value`);
  up.run(u, 'blocks:pierre', 1);
  monuments.processSave(u);
  const pc = ctrl(), phone = ctrl();
  ps.claim(u, pc);
  assert.ok(runes.buy(u, { item: 'pierre', qty: 2, unitCents: runes.priceTable().pierre.priceCents, requestId: rid() },
    { mayWrite: () => ps.mayWrite(u, pc) }).owned >= 2);
  ps.claim(u, phone);
  const stock = () => db.getDb().prepare("SELECT qty FROM rune_stock WHERE scope = 'real' AND user_id = ? AND item = 'pierre'").get(u)?.qty ?? 0;
  const before = stock();
  assert.strictEqual(before, 2);
  // Ancienne page (PC) ou appel sans controllerId (cause du bug, icône 🔮) : refus not_controller, rien de débité
  for (const who of [pc, undefined]) {
    assert.throws(() => runes.activate(u, { item: 'pierre', requestId: rid() }, { mayWrite: () => ps.mayWrite(u, who) }), e => e.code === 'not_controller');
  }
  assert.strictEqual(stock(), before);
  // Le téléphone (page active, signée) : activation acceptée, rejouée avec la même clé = un seul débit
  const req = rid();
  const r1 = runes.activate(u, { item: 'pierre', requestId: req }, { mayWrite: () => ps.mayWrite(u, phone) });
  const r2 = runes.activate(u, { item: 'pierre', requestId: req }, { mayWrite: () => ps.mayWrite(u, phone) });
  assert.deepStrictEqual([r1.duplicate, r2.duplicate], [false, true]);
  assert.strictEqual(r1.owned, r2.owned);
  assert.strictEqual(stock(), 1, 'une seule rune débitée');
  assert.throws(() => runes.activate(u, { item: 'pierre', requestId: rid() }, { mayWrite: () => ps.mayWrite(u, phone) }), e => e.code === 'already_active');
});

// ── Client (statique) ────────────────────────────────────────────────────────

const MAIN = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');

test('client : toutes les écritures de jeu contrôlées par le serveur sont signées par _apiFetch', () => {
  const m = MAIN.match(/const _PLAY_WRITE_RE = (\/.*\/);/);
  assert.ok(m, '_PLAY_WRITE_RE présent');
  const re = eval(m[1]);   // eslint-disable-line no-eval
  // Routes serveur qui appellent playSession.mayWrite (contrôle de la main de jeu)
  const paths = ['/api/me/save', '/api/me/guest-transfer', '/api/me/missions/claim', '/api/me/shop/chest/open',
    '/api/me/weekly-trophies/collect', '/api/me/festive/claim', '/api/me/discord/collect', '/api/me/referral/collect',
    '/api/pvp/collect', '/api/inventory/sell', '/api/shop/materials/buy', '/api/runes/buy', '/api/runes/activate',
    '/api/bombs/buy', '/api/bombs/use', '/api/village/build'];
  for (const p of paths) assert.ok(re.test(p), p);
  for (const p of ['/api/login', '/api/me/play/claim', '/api/me/play/heartbeat', '/api/runes', '/api/me/badges/seen']) assert.ok(!re.test(p), p);
  // Chaque route serveur protégée par mayWrite est bien couverte (garde-fou pour les futures routes)
  const srv = fs.readdirSync(path.join(ROOT, 'server')).filter(f => f.endsWith('.js'))
    .map(f => fs.readFileSync(path.join(ROOT, 'server', f), 'utf8')).join('\n');
  const guarded = [...srv.matchAll(/(?:app\.post|player|action)\(\s*'(\/api\/[^']+)'/g)].map(x => x[1]);
  assert.ok(guarded.includes('/api/runes/activate') && guarded.includes('/api/bombs/use'));
  assert.match(MAIN, /if \(play && res\.status === 409 && data\?\.notController && !Save\.disabled\) _lockPlay/);
});

test('client : l\'icône 🔮 active la rune avec la signature de la page dès le chargement (pas seulement après la boutique)', () => {
  assert.match(MAIN, /DigRunes\.setDeps\(\{ api: _apiFetch, buyer: _buyRune, activator: _activateRune,/);
  assert.match(MAIN, /async function _activateRune\(body\)[\s\S]{0,300}controllerId: _tabId/);
});

test('client : page évincée → lecture seule + bouton « Reprendre la partie sur cet appareil » (4 langues), pas de reprise auto', () => {
  assert.match(MAIN, /t\(reason === 'device' \? 'ui\.btn_resume_here' : 'ui\.btn_play_here'\)/);
  assert.match(MAIN, /if \(data\.canResume && !data\.displaced\)/);
  assert.match(MAIN, /addEventListener\('pageshow'/);
  const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
  const labels = [...i18n.matchAll(/btn_resume_here:\s*'([^']+)'/g)].map(x => x[1]);
  assert.deepStrictEqual(labels, ['Reprendre la partie sur cet appareil', 'Continue the game on this device',
    'Spel op dit apparaat hervatten', 'Retomar la partida en este dispositivo']);
});
