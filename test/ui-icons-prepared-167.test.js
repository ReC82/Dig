/**
 * Rattrapage graphique #167 — pictogrammes d'interface préparés hors ligne (art/ui-icons) :
 * - provenance : chaque image du lot existe, empreinte = sha, cible du registre, WebP 256 transparent ;
 * - import au démarrage : rangée dans l'atelier (générée + validée, coût journalisé), appliquée UNE fois,
 *   servie par GET /api/ui-icons (uiIconMap) ; second démarrage sans effet ;
 * - un choix du panel (image ou retour à l'emoji) n'est jamais écrasé ; empreinte modifiée → ignorée ;
 * - jeu : raccordement village (nav), runes (icône ronde), objets spéciaux (onglet de l'inventaire), repli emoji.
 * Aucun appel IA. Lancer : npm test
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const ART = path.join(ROOT, 'art', 'ui-icons');
const LOT = ['village', 'runes', 'objets_speciaux', 'duel',   // duel : #195
  'medaille_argent', 'medaille_bronze', 'construire',   // lot 2
  'pioche_reserve', 'pioche_vitesse', 'pioche_recharge',   // rayon Pioche : #208
  'fragments', 'upgrade_block_reroll', 'missions_jour', 'points_recompense', 'pioche_entretien', 'evenements'];   // lot 3
const dir = makeTmpDir('dig-ui-prepared-167-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db = require('../server/db');
db.initDb();
const studio = require('../server/iconStudio');
studio.init();
const { UI_TARGETS } = require('../server/uiIcons');
const conn = () => db.getDb();
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const prov = JSON.parse(fs.readFileSync(path.join(ART, 'provenance.json'), 'utf8'));

test('provenance du lot 1 : fichiers présents, empreintes exactes, cibles du registre, coûts journalisés', async () => {
  const sharp = require('sharp');
  assert.strictEqual(prov.ticket, 167);
  for (const id of LOT) {
    const a = prov.assets[id];
    assert.ok(a, `image préparée : ${id}`);
    assert.strictEqual(a.target, `ui:${id}`);
    const u = UI_TARGETS.find(x => x.id === id);
    assert.ok(u && u.deployable, `cible déployable du registre : ${id}`);
    const bytes = fs.readFileSync(path.join(ART, a.file));
    assert.strictEqual(crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16), a.sha);
    const m = await sharp(bytes).metadata();
    assert.deepStrictEqual([m.format, m.width, m.height, m.hasAlpha], ['webp', 256, 256, true]);
    assert.ok(bytes.length < 40000, `image web légère : ${id}`);
    assert.ok(prov.calls.some(c => c.target === a.target && c.sha === a.sha && c.cost_usd > 0), `coût journalisé : ${id}`);
  }
});

test('import : rangé et appliqué une seule fois, servi au jeu ; second démarrage sans effet', () => {
  // Choix du panel déjà fait pour les runes (retour à l'emoji) : ne doit jamais être écrasé
  conn().prepare("INSERT INTO icon_studio_events (target, action, asset_sha, details) VALUES ('ui:runes', 'reverted_to_emoji', NULL, NULL)").run();
  const r = studio.importPreparedUiIcons();
  assert.strictEqual(r.stored, LOT.length);
  assert.deepStrictEqual(r.applied.sort(), LOT.filter(id => id !== 'runes').sort());
  const icons = studio.uiIconMap().icons;
  assert.strictEqual(icons.village, `/media/icons/${prov.assets.village.sha}.webp`);
  assert.strictEqual(icons.objets_speciaux, `/media/icons/${prov.assets.objets_speciaux.sha}.webp`);
  assert.strictEqual(icons.runes, undefined, 'retour à l\'emoji du panel respecté');
  for (const id of LOT) {
    const acts = conn().prepare('SELECT action FROM icon_studio_events WHERE target = ? AND asset_sha = ? ORDER BY id').all(`ui:${id}`, prov.assets[id].sha).map(e => e.action);
    assert.deepStrictEqual(acts.slice(0, 2), ['generated', 'validated']);
    assert.ok(studio.getImage(prov.assets[id].sha), `image servie : ${id}`);
  }
  const calls = conn().prepare("SELECT COUNT(*) n FROM icon_studio_calls WHERE target IN ('ui:village','ui:runes','ui:objets_speciaux')").get().n;
  assert.ok(calls >= 3);
  // Panel : le propriétaire ramène le village à l'emoji → le redémarrage suivant ne le réapplique pas
  conn().prepare("INSERT INTO icon_studio_events (target, action, asset_sha, details) VALUES ('ui:village', 'reverted_to_emoji', NULL, NULL)").run();
  const again = studio.importPreparedUiIcons();
  assert.deepStrictEqual(again, { stored: 0, applied: [], reused: [] });
  assert.strictEqual(conn().prepare("SELECT COUNT(*) n FROM icon_studio_calls WHERE target IN ('ui:village','ui:runes','ui:objets_speciaux')").get().n, calls, 'coûts non dupliqués');
});

test('empreinte modifiée ou cible inconnue : ignorée', () => {
  const alt = makeTmpDir('dig-ui-prepared-167-alt-');
  fs.writeFileSync(path.join(alt, 'x.webp'), Buffer.from('pas une image'));
  fs.writeFileSync(path.join(alt, 'provenance.json'), JSON.stringify({ ticket: 167, assets: {
    saison: { target: 'ui:saison', sha: '0123456789abcdef', file: 'x.webp' },
    inconnu: { target: 'ui:inconnu', sha: crypto.createHash('sha256').update(Buffer.from('pas une image')).digest('hex').slice(0, 16), file: 'x.webp' },
    logo: { target: 'ui:logo', sha: crypto.createHash('sha256').update(Buffer.from('pas une image')).digest('hex').slice(0, 16), file: 'x.webp' },
  } }));
  assert.deepStrictEqual(studio.importPreparedUiIcons(alt), { stored: 0, applied: [], reused: [] });
  assert.deepStrictEqual(studio.importPreparedUiIcons(path.join(alt, 'absent')), { stored: 0, applied: [] });
});

test('jeu : village, runes et objets spéciaux raccordés, emoji d\'origine en repli', () => {
  const html = read('public/index.html');
  assert.match(html, /data-view="village"[\s\S]{0,200}<span class="nav-icon" data-ui-icon="village">🏡<\/span>/);
  const runes = read('public/js/runes.js');
  assert.match(runes, /el\('span', 'rune-quick-ico', '🔮'\)[\s\S]{0,120}uiIcon = 'runes'/);
  assert.match(runes, /UiIcons\.decorate\(qBtn\)/);
  const mon = read('public/js/monuments.js');
  assert.match(mon, /k === 'egg'\) b\.dataset\.uiLead = 'objets_speciaux'/);
  assert.match(mon, /UiIcons\.decorate\(nav\)/);
  assert.match(read('server/index.js'), /iconStudio\.importPreparedUiIcons\(\)/);
});

test('réutilisation sans appel : image de la source en jeu, jamais par-dessus un choix du panel, une seule fois', () => {
  const alt = makeTmpDir('dig-ui-prepared-167-reuse-');
  fs.writeFileSync(path.join(alt, 'provenance.json'), JSON.stringify({ ticket: 167, assets: {}, reuse: { reliques: 'objets_speciaux', evenements: 'gemmes', badges: 'inconnu', quete_coins100: 'objets_speciaux', runes: 'objets_speciaux' } }));
  assert.deepStrictEqual(studio.importPreparedUiIcons(alt).reused, ['reliques'], 'source sans image, inconnue, cible retirée (#217) ou déjà choisie : ignorées');
  assert.strictEqual(studio.uiIconMap().icons.reliques, `/media/icons/${prov.assets.objets_speciaux.sha}.webp`);
  conn().prepare("INSERT INTO icon_studio_events (target, action, asset_sha, details) VALUES ('ui:reliques', 'reverted_to_emoji', NULL, NULL)").run();
  assert.deepStrictEqual(studio.importPreparedUiIcons(alt).reused, []);
  assert.deepStrictEqual(prov.reuse, { quete_coins100: 'pieces', quete_find_gem: 'gemmes', upgrade_fragment_shop: 'fragments', coffres: 'chest:simple' });
});

test('lot 3 : un coffre de la boutique peut servir de source ; sans image en jeu, rien n\'est appliqué', () => {
  const alt = makeTmpDir('dig-ui-prepared-167-chest-');
  fs.writeFileSync(path.join(alt, 'provenance.json'), JSON.stringify({ ticket: 167, assets: {}, reuse: { coffres: 'chest:simple' } }));
  assert.deepStrictEqual(studio.importPreparedUiIcons(alt).reused, [], 'coffre sans image : emoji conservé');
  const sha = prov.assets.fragments.sha;
  conn().prepare("INSERT INTO icon_studio_events (target, action, asset_sha, details) VALUES ('chest:simple', 'applied', ?, NULL)").run(sha);
  studio.importPreparedUiIcons(path.join(alt));   // premier passage après l'application du coffre
  assert.strictEqual(studio.uiIconMap().icons.coffres, `/media/icons/${sha}.webp`);
  const e = conn().prepare("SELECT details FROM icon_studio_events WHERE target = 'ui:coffres' AND action = 'applied'").all();
  assert.strictEqual(e.length, 1);
  assert.strictEqual(JSON.parse(e[0].details).reusedFrom, 'chest:simple');
  assert.deepStrictEqual(studio.importPreparedUiIcons(alt).reused, [], 'jamais appliqué deux fois');
});

test('lot 3 : rayon Runes, reliques du détail et monnaies du village réutilisent les images en jeu, emoji en repli', () => {
  assert.match(read('public/js/main.js'), /UiIcons\.lead\('runes', `🔮 /);
  assert.match(read('public/js/hudSheets.js'), /UiIcons\.html\('reliques', '🔮'\) : '🔮'/);
  const v = read('public/js/village.js');
  const ids = /RES_UI = \{ coins: '(\w+)', gems: '(\w+)', fragments: '(\w+)' \}/.exec(v).slice(1);
  for (const id of ids) assert.ok(UI_TARGETS.some(u => u.id === id && u.deployable), id);
  assert.match(v, /el\('span', cls, RES_ICON\[k\]\); s\.dataset\.uiIcon = RES_UI\[k\]/);
});
