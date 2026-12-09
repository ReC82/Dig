/**
 * « Quoi de neuf ? » (#102) : récapitulatif unique au retour, états par annonce, « Lire plus tard »,
 * changelog joueur du dépôt (import, publication après confirmation, correction, retrait).
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-whatsnew-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db       = require('../server/db');
const news     = require('../server/news');
const whatsNew = require('../server/whatsNew');

db.initDb();
news.init();
const conn = () => db.getDb();

const DAY = 86_400_000;
const T4 = (fr, en = '', nl = '', es = '') => ({ fr, en, nl, es });
const sql = d => d.toISOString().slice(0, 19).replace('T', ' ');
let seq = 0;
function newUser(createdAt) {
  return conn().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
    .run(`wn_user_${++seq}`, 'x', sql(createdAt)).lastInsertRowid;
}
function reset() {
  conn().exec('DELETE FROM news_items; DELETE FROM news_item_states; DELETE FROM news_recap; DELETE FROM news_reads; DELETE FROM news_log;');
}
/** Annonce changelog publiée à `at` (disponible au même moment sauf indication). */
function change(at, { kind = 'feature', importance = 'minor', title = 'Nouveauté', availableAt = null, audience = 'all' } = {}) {
  const it = news.createItem({ titles: T4(title, 'New'), summaries: T4('Résumé simple.'), kind, importance, audience,
    availableAt: availableAt ? availableAt.toISOString() : null });
  news.publishItem(it.id, { now: at });
  return it.id;
}

test('migration : colonnes et tables AJOUTÉES seulement, rejouable', () => {
  news.init(conn());
  news.init(conn());
  const cols = conn().prepare('PRAGMA table_info(news_items)').all().map(c => c.name);
  for (const c of ['kind', 'importance', 'available_at', 'app_link', 'audience', 'auto_publish_at', 'changelog_hash']) assert.ok(cols.includes(c), c);
  assert.ok(conn().prepare("SELECT 1 FROM sqlite_master WHERE name = 'news_item_states'").get());
  assert.ok(conn().prepare("SELECT 1 FROM sqlite_master WHERE name = 'news_recap'").get());
});

test('0 annonce : aucun récapitulatif, aucune ouverture', () => {
  reset();
  const u = newUser(new Date(Date.now() - 30 * DAY));
  const r = whatsNew.recap(u, { check: true });
  assert.strictEqual(r.total, 0);
  assert.strictEqual(r.auto, false);
  assert.deepStrictEqual(r.counts, { feature: 0, fix: 0 });
});

test('18 annonces → UN seul récapitulatif, importantes d\'abord, nouveautés et corrections comptées à part', () => {
  reset();
  const now = new Date();
  const u = newUser(new Date(now - 40 * DAY));
  const ids = [];
  for (let i = 0; i < 18; i++) {
    ids.push(change(new Date(now - (20 - i) * DAY), { kind: i % 3 === 0 ? 'fix' : 'feature', importance: i === 4 ? 'major' : 'minor', title: `N${i}` }));
  }
  const r = whatsNew.recap(u, { now, check: true });
  assert.strictEqual(r.total, 18);
  assert.strictEqual(r.items.length, 18);
  assert.deepStrictEqual(r.counts, { feature: 12, fix: 6 });
  assert.strictEqual(r.items[0].titles.fr, 'N4', 'importante en tête');
  assert.strictEqual(r.items[1].titles.fr, 'N17', 'puis la plus récente');
  assert.strictEqual(r.auto, true, 'nouveauté importante jamais montrée');
  assert.strictEqual(r.reason, 'important');
  // le jeu signale l'ouverture : un rechargement ne rouvre pas
  whatsNew.shown(u, now);
  assert.strictEqual(whatsNew.recap(u, { now: new Date(+now + 5000), check: true }).auto, false, 'pas de popup à chaque F5');
  // vue de la cloche : changelog à part des « Dernières actualités »
  const v = news.publicView(u, now);
  assert.strictEqual(v.latest.length, 0);
  assert.strictEqual(v.changes.total, 18);
  assert.strictEqual(v.changes.unread, 18);
  assert.strictEqual(v.unread, 18);
});

test('100 annonces : liste bornée, historique paginé, filtre par type', () => {
  reset();
  const now = new Date();
  const u = newUser(new Date(now - 200 * DAY));
  for (let i = 0; i < 100; i++) change(new Date(now - (150 - i) * 3_600_000), { kind: i % 4 ? 'feature' : 'fix' });
  const v = news.publicView(u, now);
  assert.strictEqual(v.changes.items.length, 50);
  assert.strictEqual(v.changes.total, 100);
  const p1 = whatsNew.history(u, { offset: 0, limit: 20, now });
  const p2 = whatsNew.history(u, { offset: 20, limit: 20, now });
  assert.strictEqual(p1.items.length, 20);
  assert.notStrictEqual(p1.items[0].id, p2.items[0].id);
  assert.strictEqual(whatsNew.history(u, { kind: 'fix', limit: 50, now }).total, 25);
  assert.strictEqual(whatsNew.recap(u, { now }).total, 100);
});

test('nouveau joueur : rien de « manqué », historique consultable ; ancien joueur : tout est non lu', () => {
  reset();
  const now = new Date();
  change(new Date(now - 5 * DAY), { importance: 'major', availableAt: new Date(now - 5 * DAY) });
  const fresh = newUser(new Date(now - DAY));
  const old = newUser(new Date(now - 30 * DAY));
  const rf = whatsNew.recap(fresh, { now, check: true });
  assert.strictEqual(rf.total, 0);
  assert.strictEqual(rf.auto, false);
  const vf = news.publicView(fresh, now);
  assert.strictEqual(vf.changes.total, 1, 'consultable');
  assert.strictEqual(vf.changes.items[0].state, 'read');
  assert.strictEqual(vf.changes.unread, 0);
  assert.strictEqual(whatsNew.recap(old, { now }).total, 1);
  // la date de disponibilité réelle compte, pas la date de publication (rattrapage)
  const late = change(now, { availableAt: new Date(now - 10 * DAY) });
  assert.ok(!whatsNew.recap(fresh, { now }).items.some(i => i.id === late));
});

test('états : consultée ≠ lue, « Tout marquer comme lu » explicite et idempotent, autres appareils', () => {
  reset();
  const now = new Date();
  const u = newUser(new Date(now - 30 * DAY));
  const a = change(new Date(now - 2 * DAY), { importance: 'major' });
  const b = change(new Date(now - DAY), { kind: 'fix' });
  whatsNew.markViewed(u, [a], now);
  let r = whatsNew.recap(u, { now });
  assert.strictEqual(r.total, 2, 'consulter ne vaut pas lire');
  assert.strictEqual(r.items.find(i => i.id === a).state, 'viewed');
  // identifiants invalides ignorés
  assert.strictEqual(whatsNew.markRead(u, [999999, 'x', -1], now).read, 0);
  assert.throws(() => whatsNew.markRead(u, 'nope', now), /identifiants/);
  assert.strictEqual(whatsNew.markRead(u, [b], now).unread, 1);
  assert.strictEqual(whatsNew.markRead(u, 'all', now).unread, 0);
  assert.strictEqual(whatsNew.markRead(u, 'all', now).read, 0, 'idempotent');
  // « autre appareil » = même compte : l'état est serveur
  assert.strictEqual(news.publicView(u, now).changes.unread, 0);
  // une correction de contenu par l'admin ne remet pas en non lu
  news.updateItem(a, { titles: T4('Titre corrigé') });
  assert.strictEqual(whatsNew.recap(u, { now }).total, 0);
});

test('« Lire plus tard » : rien n\'est lu, pas de réouverture, sauf nouveauté importante plus récente', () => {
  reset();
  const now = new Date();
  const u = newUser(new Date(now - 30 * DAY));
  change(new Date(now - DAY), { importance: 'major' });
  assert.strictEqual(whatsNew.recap(u, { now, check: true }).auto, true);
  whatsNew.shown(u, now);
  whatsNew.later(u, new Date(+now + 1000));
  const t1 = new Date(+now + 60_000);
  let r = whatsNew.recap(u, { now: t1, check: true });
  assert.strictEqual(r.total, 1, 'toujours non lue');
  assert.strictEqual(r.auto, false);
  // mineure plus récente : pastille seulement
  change(new Date(+now + 120_000), { importance: 'minor' });
  assert.strictEqual(whatsNew.recap(u, { now: new Date(+now + 180_000) }).auto, false);
  // importante plus récente : une ouverture
  change(new Date(+now + 240_000), { importance: 'critical' });
  r = whatsNew.recap(u, { now: new Date(+now + 300_000) });
  assert.strictEqual(r.auto, true);
  assert.strictEqual(r.items[0].importance, 'critical');
});

test('mineures seulement : pastille ; retour après plusieurs jours : récapitulatif', () => {
  reset();
  const now = new Date();
  const u = newUser(new Date(now - 60 * DAY));
  change(new Date(now - 10 * DAY));
  assert.strictEqual(whatsNew.recap(u, { now: new Date(now - 9 * DAY), check: true }).auto, false, 'première visite : mineure → pastille');
  const r = whatsNew.recap(u, { now, check: true });   // 9 jours plus tard
  assert.strictEqual(r.auto, true);
  assert.strictEqual(r.reason, 'absence');
  whatsNew.shown(u, now);
  assert.strictEqual(whatsNew.recap(u, { now: new Date(+now + 3_600_000), check: true }).auto, false);
  // réglage : ouverture automatique coupée
  db.setAdminConfig('news_recap_auto', 'false');
  change(now, { importance: 'critical' });
  assert.strictEqual(whatsNew.recap(u, { now: new Date(+now + 7_200_000) }).auto, false);
  db.setAdminConfig('news_recap_auto', 'true');
});

test('public « inscrits » : jamais servi à un invité', () => {
  reset();
  const now = new Date();
  change(new Date(now - 1000), { audience: 'registered', title: 'Inscrits' });
  change(new Date(now - 1000), { title: 'Tous' });
  const guest = news.publicView(null, now);
  assert.deepStrictEqual(guest.changes.items.map(i => i.titles.fr), ['Tous']);
  assert.strictEqual(guest.changes.unread, null, 'aucun état serveur fictif pour un invité');
  const u = newUser(new Date(now - DAY * 3));
  assert.strictEqual(news.publicView(u, now).changes.total, 2);
});

test('validation du changelog : champs, traductions manquantes = avertissement, jargon interdit', () => {
  const ok = { key: 'test-entree', kind: 'fix', importance: 'minor', link: 'collection',
    titles: T4('Le problème est corrigé'), summaries: T4('Le bouton répond de nouveau.') };
  let r = whatsNew.validateEntry(ok, 'test-entree.json');
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.length >= 1, 'traductions manquantes signalées sans bloquer');
  r = whatsNew.validateEntry({ ...ok, summaries: T4('Corrigé dans #102 (commit 677e0f8).') }, 'test-entree.json');
  assert.ok(r.errors.some(e => /ticket/.test(e)) && r.errors.some(e => /SHA/.test(e)));
  r = whatsNew.validateEntry({ ...ok, kind: 'other', link: 'https://x', key: 'Bad Key' }, 'x.json');
  assert.ok(r.errors.length >= 3);
  assert.ok(!whatsNew.validateEntry({ ...ok, titles: T4('<b>x</b>') }, 'test-entree.json').entry);
});

test('changelog du dépôt : toutes les entrées sont valides', () => {
  const { entries, problems } = whatsNew.loadEntries();
  const bad = problems.filter(p => p.errors.length);
  assert.deepStrictEqual(bad, [], JSON.stringify(bad));
  assert.ok(entries.length >= 1);
  for (const e of entries) for (const l of news.LANGS) assert.ok(e.titles[l] && e.summaries[l], `${e.key} : ${l}`);
});

test('import → brouillon invisible → publication après confirmation du service → correction → retrait', () => {
  reset();
  const cdir = fs.mkdtempSync(path.join(dir, 'cl-'));
  const write = (e) => fs.writeFileSync(path.join(cdir, `${e.key}.json`), JSON.stringify(e));
  const now = new Date();
  const base = { kind: 'feature', importance: 'major', titles: T4('Nouvelle mine', 'New mine', 'Nieuwe mijn', 'Mina nueva'),
    summaries: T4('Une mine.', 'A mine.', 'Een mijn.', 'Una mina.') };
  write({ ...base, key: 'nouvelle-mine' });
  write({ ...base, key: 'programmee', availableAt: new Date(+now + 2 * DAY).toISOString() });
  let r = whatsNew.importChangelog({ dir: cdir, now, version: 'test' });
  assert.strictEqual(r.imported, 2);
  assert.strictEqual(whatsNew.importChangelog({ dir: cdir, now }).imported, 0, 'rejouable sans doublon');
  assert.strictEqual(news.publicView(null, now).changes.total, 0, 'jamais visible à l\'import');
  // service trop récent : rien
  assert.strictEqual(whatsNew.publishPending(now, { uptimeMs: 60_000 }), 0);
  // service confirmé : publié (pas la programmée)
  assert.strictEqual(whatsNew.publishPending(now, { uptimeMs: 11 * 60_000 }), 1);
  assert.strictEqual(whatsNew.publishPending(now, { uptimeMs: 11 * 60_000 }), 0, 'idempotent');
  let v = news.publicView(null, new Date(+now + 1000));
  assert.deepStrictEqual(v.changes.items.map(i => i.titles.fr), ['Nouvelle mine']);
  assert.ok(v.changes.items[0].availableAt, 'date de disponibilité = mise en service');
  // la programmée sort à sa date
  assert.strictEqual(whatsNew.publishPending(new Date(+now + 3 * DAY), { uptimeMs: 11 * 60_000 }), 1);
  // correction du fichier : texte mis à jour, états de lecture intacts
  const u = newUser(new Date(now - DAY));
  const id = v.changes.items[0].id;
  whatsNew.markRead(u, [id], new Date(+now + 2000));
  write({ ...base, key: 'nouvelle-mine', titles: T4('Nouvelle mine (corrigé)', 'New mine', 'Nieuwe mijn', 'Mina nueva') });
  assert.strictEqual(whatsNew.importChangelog({ dir: cdir, now }).updated, 1);
  v = news.publicView(u, new Date(+now + 3000));
  assert.strictEqual(v.changes.items.find(i => i.id === id).titles.fr, 'Nouvelle mine (corrigé)');
  assert.strictEqual(v.changes.items.find(i => i.id === id).state, 'read');
  // retour arrière : l'entrée disparaît de la version en service → retirée (brouillon), jamais supprimée
  fs.unlinkSync(path.join(cdir, 'nouvelle-mine.json'));
  r = whatsNew.importChangelog({ dir: cdir, now });
  assert.strictEqual(r.withdrawn, 1);
  assert.strictEqual(news.getItem(id).status, 'draft');
  assert.ok(conn().prepare("SELECT 1 FROM news_log WHERE action = 'changelog_withdrawn' AND news_id = ?").get(id));
  // dossier absent : on ne retire rien
  assert.strictEqual(whatsNew.importChangelog({ dir: path.join(cdir, 'absent'), now }).withdrawn, 0);
  // retrait explicite par l'admin : jamais republiée automatiquement
  write({ ...base, key: 'nouvelle-mine' });
  whatsNew.importChangelog({ dir: cdir, now });
  news.unpublishItem(id);
  assert.strictEqual(whatsNew.publishPending(new Date(+now + 4 * DAY), { uptimeMs: 11 * 60_000 }), 0);
  // une annonce changelog publiée reste corrigible depuis le panel
  const sched = news.listAdmin().items.find(i => i.autoKey === 'changelog:programmee');
  assert.strictEqual(sched.changelog, true);
  assert.strictEqual(news.updateItem(sched.id, { titles: T4('Programmée corrigée') }).titles.fr, 'Programmée corrigée');
});

test('règle durable et contrôle CI présents ; interface : une seule fenêtre, états explicites', () => {
  const ROOT = path.join(__dirname, '..');
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const md = read('CLAUDE.md');
  assert.match(md, /server\/content\/changelog/);
  assert.match(md, /"kind": "feature"/);
  assert.match(md, /"kind": "fix"/);
  assert.match(md, /Changelog-joueur: aucun/);
  assert.match(read('.github/workflows/ci.yml'), /check-player-changelog\.js/);
  const js = read('public/js/news.js');
  assert.match(js, /id = 'whatsnew-recap'/);
  assert.match(js, /\/api\/news\/later/);
  assert.match(js, /\/api\/news\/read/);
  assert.match(js, /RECAP_SESSION_KEY/, 'au plus une ouverture automatique par onglet');
  assert.ok(!/innerHTML\s*=\s*[^']*_txt/.test(js), 'textes serveur jamais injectés en HTML');
  const main = read('public/js/main.js');
  assert.match(main, /function _whatsNewCanShow/);
  assert.match(main, /DigInstall\.isOpen\(\)/);
});
