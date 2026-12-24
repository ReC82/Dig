/**
 * Tests du ticket #165 — « Janvier, la mine remonte le temps » : 31 souvenirs historiques préparés en brouillon.
 *   - contenu : 31 objets, un par date du 01 au 31/01, 4 langues, raretés 11/10/5/3/2, barème de novembre (publié),
 *     mois civil complet (01/01 00:01 → 01/02 00:00 Bruxelles), aucun statut dans le fichier ;
 *   - « Pourquoi cet objet ? » : 31 explications vérifiées, date historique = date de référence, année citée dans les
 *     4 langues, source https directe (pas de page de recherche), aucun doublon avec les faits déjà utilisés
 *     (novembre, Noël, collection hebdomadaire du passage à 2027) ;
 *   - import : brouillon unique, jamais d'écrasement, aucun drop ni rien de visible tant que rien n'est planifié ;
 *   - illustrations préparées (art/events) : rangées dans la FICHE (pas publiées), empreinte vérifiée, une seule fois,
 *     jamais par-dessus une image existante ni après un retrait dans le panel ; les fichiers livrés sont tous valides.
 * Base temporaire hors server/data/.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-jan165-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const studio       = require('../server/iconStudio');
const ev           = require('../server/monthlyEvents');

const FILE = path.join(ROOT, 'server/content/events/janvier-histoire-2027.json');
const LORE_FILE = path.join(ROOT, 'server/content/event-lore/janvier_histoire_2027.json');
const ART = path.join(ROOT, 'art/events/janvier_histoire_2027');
const JAN = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const LORE = JSON.parse(fs.readFileSync(LORE_FILE, 'utf8'));
const LANGS = ['fr', 'en', 'nl', 'es'];
const ID = 'janvier_histoire_2027';
const MONTHS = { fr: 'janvier', en: 'January', nl: 'januari', es: 'enero' };
let season;

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  studio.init();
  ev.init();
  season = db.getActiveSeason();
});

test.after(() => { db.getDb().close(); });

test('contenu : 31 souvenirs distincts, un par date du 01 au 31/01, 4 langues, raretés 11/10/5/3/2, barème de novembre', () => {
  assert.strictEqual(JAN.id, ID);
  assert.strictEqual(JAN.status, undefined, 'aucun statut dans le fichier : import toujours en brouillon');
  assert.strictEqual(JAN.audience, 'public');
  assert.strictEqual(JAN.itemTarget, 31, 'objectif éditorial : 31 souvenirs');
  const e = ev.normalizeEvent(JAN);
  assert.strictEqual(e.items.length, 31);
  assert.deepStrictEqual(e.items.map(i => i.refDate), Array.from({ length: 31 }, (_, k) => `01-${String(k + 1).padStart(2, '0')}`));
  for (const key of ['id', 'icon', 'brief']) assert.strictEqual(new Set(e.items.map(i => i[key])).size, 31, `${key} distinct par objet`);
  for (const l of LANGS) assert.strictEqual(new Set(e.items.map(i => i.names[l])).size, 31, `noms ${l} distincts`);
  const RATE = { commun: [0.25, 0], 'peu-commun': [0.15, 0], rare: [0.08, 0], epique: [0.05, 10], legendaire: [0.03, 20] };
  for (const [k, it] of e.items.entries()) {
    const raw = JAN.items[k];
    for (const l of LANGS) {
      assert.ok(it.names[l] && it.descs[l] && JAN.names[l] && JAN.taglines[l], `${it.id} : texte ${l}`);
      assert.strictEqual(it.names[l], raw.names[l], `${it.id} : nom ${l} non tronqué`);
      assert.strictEqual(it.descs[l], raw.descs[l], `${it.id} : description ${l} non tronquée`);
    }
    assert.ok(new RegExp(`^jan27_${it.refDate.slice(3)}_[a-z0-9_]+$`).test(it.id), `${it.id} : identifiant stable lisible par date`);
    assert.strictEqual(it.inspiration, raw.inspiration);
    assert.ok(it.inspiration.length > 20 && it.brief.length > 40);
    assert.ok(!/\b(logo|flag|slogan|caption|lettering|inscription|portrait)\b/i.test(it.brief), `${it.id} : consigne d'image sans emblème ni personne réelle`);
    assert.ok(!/\btext\b/i.test(it.brief.replace(/\b(no|without)( any| readable)? text\b|no letters or text/gi, '')), `${it.id} : aucun texte demandé`);
    assert.deepStrictEqual(it.dropFrom, [], 'trouvable sur tous les blocs, tout le mois');
    assert.strictEqual(it.enabled, true);
    assert.deepStrictEqual([it.chancePct, it.minDepth], RATE[it.rarity], `${it.id} : barème de la rareté (novembre)`);
  }
  const count = r => e.items.filter(i => i.rarity === r).length;
  assert.deepStrictEqual(ev.RARITIES.map(count), [11, 10, 5, 3, 2], 'répartition indicative du ticket (commun → légendaire)');
  assert.deepStrictEqual(ev.readiness({ ...e, testers: [] }).blocking, [], 'aucun texte manquant');
  // Exemples du propriétaire repris
  const by = Object.fromEntries(e.items.map(i => [i.refDate, i]));
  assert.strictEqual(by['01-10'].names.fr, 'Le ticket du métro souterrain');
  assert.strictEqual(by['01-24'].names.fr, 'La pépite de Marshall');
  assert.strictEqual(by['01-24'].rarity, 'legendaire');
  assert.strictEqual(by['01-09'].names.fr, 'La lampe de Davy');
});

test('période : mois civil complet de janvier 2027, heure de Bruxelles (00:01 inclus → 01/02 00:00 exclu)', () => {
  const e = ev.normalizeEvent(JAN);
  assert.strictEqual(e.startsAt, '2026-12-31T23:01:00Z', '01/01/2027 00:01 Bruxelles');
  assert.strictEqual(e.endsAt, '2027-01-31T23:00:00Z', '01/02/2027 00:00 Bruxelles exclu = 31/01 23:59 inclus');
  assert.ok(ev.isFullMonth(e));
  const b = ev.monthBounds(2027, 1);
  assert.deepStrictEqual([e.startsAt, e.endsAt], [b.startsAt, b.endsAt]);
  // Aucun chevauchement avec Noël (fin 01/01 00:00) : une minute sans événement, comme entre novembre et décembre
  const noel = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/events/noel-2026.json'), 'utf8'));
  assert.ok(Date.parse(ev.normalizeEvent(noel).endsAt) <= Date.parse(e.startsAt));
});

test('« Pourquoi cet objet ? » : 31 explications vérifiées, date exacte, source https directe, aucun fait déjà utilisé', () => {
  assert.strictEqual(LORE.eventId, ID);
  assert.strictEqual(LORE.loreKind, undefined, 'objets inspirés du fait : titre « Pourquoi cet objet ? »');
  const ids = JAN.items.map(i => i.id);
  assert.deepStrictEqual(Object.keys(LORE.items).sort(), [...ids].sort());
  const otherUrls = new Set();
  for (const f of fs.readdirSync(path.join(ROOT, 'server/content/event-lore')).filter(x => x.endsWith('.json') && !x.startsWith(ID))) {
    for (const l of Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/event-lore', f), 'utf8')).items ?? {})) otherUrls.add(l.sourceUrl);
  }
  const weekly = fs.readFileSync(path.join(ROOT, 'server/content/weekly-collections/2026-w53-passage.json'), 'utf8');
  const hosts = new Set();
  for (const it of JAN.items) {
    const raw = LORE.items[it.id];
    const l = ev.normalizeLore(raw, it.id);
    assert.strictEqual(l.verified, true, `${it.id} vérifiée`);
    assert.strictEqual(raw.refDate, it.refDate);
    assert.match(l.historicDate, /^\d{4}-01-\d{2}$/, `${it.id} : jour/mois/année exacts`);
    assert.strictEqual(l.historicDate.slice(5), it.refDate, `${it.id} : fait historique du même jour`);
    const year = l.historicDate.slice(0, 4), day = String(Number(l.historicDate.slice(8)));
    assert.ok(it.inspiration.startsWith(`${year} :`), `${it.id} : inspiration admin cohérente`);
    for (const lang of LANGS) {
      const t = l.explains[lang];
      assert.ok(t && t.length <= 420, `${it.id} ${lang}`);
      assert.ok(t.includes(year) && t.includes(MONTHS[lang]), `${it.id} ${lang} : année et mois cités`);
      assert.ok(new RegExp(`\\b${day}(er)? ${lang === 'es' ? 'de ' : ''}${MONTHS[lang]}`).test(t), `${it.id} ${lang} : jour cité`);
      const sentences = t.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖÉ«"])/).filter(Boolean).length;
      assert.ok(sentences >= 1 && sentences <= 3, `${it.id} ${lang} : 1 à 3 phrases (${sentences})`);
    }
    assert.strictEqual(ev.safeSourceUrl(l.sourceUrl), l.sourceUrl);
    assert.ok(/^https:\/\//.test(l.sourceUrl) && !/[?&](q|search|query)=|\/search\b|Special:Search/i.test(l.sourceUrl), `${it.id} : lien direct, pas une recherche`);
    assert.ok(l.sourceTitle.length > 5);
    assert.ok(!otherUrls.has(l.sourceUrl), `${it.id} : source déjà utilisée par un autre événement`);
    hosts.add(new URL(l.sourceUrl).hostname);
  }
  assert.ok(hosts.size >= 8, 'sources variées (institutions, brevets, encyclopédies)');
  // Doublons évités avec la collection hebdomadaire du passage à 2027 (Cérès, Luna 1, Tolkien les 01–03/01)
  assert.match(weekly, /Piazzi/);
  const all = JSON.stringify([JAN, LORE]);
  for (const w of ['Cérès', 'Ceres', 'Luna 1', 'Tolkien', 'Piazzi']) assert.ok(!all.includes(w), `aucun doublon avec la collection hebdomadaire : ${w}`);
});

test('import au démarrage : brouillon public, une seule fois, jamais d\'écrasement ; explications importées', () => {
  const tmp = fs.mkdtempSync(path.join(dir, 'prep-'));
  fs.copyFileSync(FILE, path.join(tmp, 'janvier-histoire-2027.json'));
  assert.deepStrictEqual(ev.importPrepared(tmp), [ID]);
  assert.deepStrictEqual(ev.importPrepared(tmp), [], 'jamais réimporté');
  const jan = ev.getEvent(ID);
  assert.strictEqual(jan.status, 'draft');
  assert.strictEqual(jan.state, 'draft');
  assert.strictEqual(jan.items.length, 31);
  assert.ok(jan.items.every(i => i.image === null && i.publishedImage === null));
  const tmpLore = fs.mkdtempSync(path.join(dir, 'lore-'));
  fs.copyFileSync(LORE_FILE, path.join(tmpLore, `${ID}.json`));
  assert.strictEqual(ev.importLore(tmpLore), 31);
  assert.strictEqual(ev.importLore(tmpLore), 0, 'jamais réimporté ni écrasé');
  assert.deepStrictEqual(ev.loreReadiness(ev.getEvent(ID)), { verified: 31, total: 31, missing: [] });
  // Un événement de même identifiant modifié par l'admin n'est jamais écrasé par le fichier
  ev.updateEvent(ID, { ...JAN, names: { ...JAN.names, fr: 'Titre modifié' } });
  db.getDb().prepare("DELETE FROM monthly_event_meta WHERE key = 'prepared:janvier-histoire-2027.json'").run();
  assert.deepStrictEqual(ev.importPrepared(tmp), [ID]);
  assert.strictEqual(ev.getEvent(ID).names.fr, 'Titre modifié', 'existant conservé');
  ev.updateEvent(ID, JAN);
});

test('brouillon : aucun drop le 15/01, rien de visible, ni date de référence ni inspiration envoyées au joueur', () => {
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('jan165_joueur', 'x').lastInsertRowid;
  db.upsertDepthTracking(uid, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: 80, last_gap: 0, updated_ms: Date.now(), dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
  badges.processSave(uid, { stats: { minedByType: { terre: 500, pierre: 500 } } });
  const mid = Date.parse('2027-01-15T12:00:00Z');
  assert.deepStrictEqual(ev.activeFor(uid, mid).filter(e => e.id === ID), []);
  assert.deepStrictEqual(ev.processSave(uid, { nowMs: mid, rand: () => 0 }), [], 'brouillon : aucun souvenir, même avec un tirage forcé');
  const view = JSON.stringify(ev.publicView(uid, mid));
  assert.ok(!view.includes(ID) && !view.includes('Marshall'), 'invisible du joueur');
  // Un objet trouvé (cas futur) n'expose ni la date de référence ni l'inspiration, mais montre l'explication vérifiée
  db.getDb().prepare(`INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, '${ID}', 'jan27_24_pepite_marshall', '2027-01-24T10:00:00Z')`).run(uid);
  const sv = ev.publicView(uid, mid).souvenirs.find(s => s.id === ID);
  assert.ok(sv && sv.items.length === 1);
  assert.strictEqual(sv.items[0].refDate, undefined);
  assert.strictEqual(sv.items[0].inspiration, undefined);
  assert.strictEqual(sv.items[0].lore?.historicDate, '1848-01-24');
  assert.match(sv.items[0].lore.sourceUrl, /^https:\/\/www\.nps\.gov\//);
  db.getDb().prepare('DELETE FROM monthly_event_finds WHERE user_id = ?').run(uid);
});

/** Petit dossier art/events synthétique : une image (octets quelconques) et sa provenance. */
function fakeArt(itemId, seed) {
  const base = fs.mkdtempSync(path.join(dir, 'art-'));
  const sub = path.join(base, ID);
  fs.mkdirSync(sub);
  const bytes = crypto.createHash('sha512').update(`img-${seed}`).digest();
  const sha = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const file = `${itemId}-${sha}.webp`;
  fs.writeFileSync(path.join(sub, file), bytes);
  const target = `event:${ID}/${itemId}`;
  fs.writeFileSync(path.join(sub, 'provenance.json'), JSON.stringify({ ticket: 165, eventId: ID, assets: { [itemId]: { target, sha, file, meta: { kind: 'event' } } },
    calls: [{ target, sha, model: 'test-model', cost_usd: 0.08, cost_basis: 'test' }] }));
  return { base, sub, sha, file, target, url: `/media/icons/${sha}.webp` };
}

test('illustrations préparées : rangées dans la fiche (non publiées), une seule fois, jamais par-dessus une image ni après un retrait', () => {
  const c = db.getDb();
  const a = fakeArt('jan27_07_billes_galilee', 1);
  assert.strictEqual(ev.importPreparedImages(a.base), 1);
  let it = ev.getEvent(ID).items.find(i => i.id === 'jan27_07_billes_galilee');
  assert.strictEqual(it.image, a.url, 'image dans la fiche (brouillon)');
  assert.strictEqual(it.publishedImage, null, 'jamais publiée ici : les joueurs ne la voient pas');
  assert.ok(c.prepare('SELECT 1 FROM icon_studio_assets WHERE sha = ? AND target = ?').get(a.sha, a.target), 'rangée dans l\'atelier');
  assert.strictEqual(c.prepare('SELECT COUNT(*) n FROM icon_studio_calls WHERE target = ?').get(a.target).n, 1, 'coût journalisé une fois');
  assert.deepStrictEqual(c.prepare('SELECT action FROM icon_studio_events WHERE target = ? ORDER BY id').all(a.target).map(r => r.action), ['generated', 'validated', 'applied']);
  // Idempotent
  assert.strictEqual(ev.importPreparedImages(a.base), 0);
  assert.strictEqual(c.prepare('SELECT COUNT(*) n FROM icon_studio_calls WHERE target = ?').get(a.target).n, 1);
  // Retrait dans le panel (retour à l'emoji) : jamais remise au redémarrage suivant
  ev.setItemImage(ID, 'jan27_07_billes_galilee', null);
  assert.strictEqual(ev.importPreparedImages(a.base), 0);
  assert.strictEqual(ev.getEvent(ID).items.find(i => i.id === 'jan27_07_billes_galilee').image, null);
  // Une fiche qui a déjà une image (choisie dans le panel) n'est jamais modifiée ; l'image reste disponible dans l'atelier
  const other = fakeArt('jan27_08_carte_perforee', 2);
  const chosen = fakeArt('jan27_08_carte_perforee', 3);
  c.prepare("INSERT INTO icon_studio_assets (sha, target, source, mime, bytes, meta) VALUES (?, ?, 'upload', 'image/webp', ?, '{}')").run(chosen.sha, chosen.target, Buffer.from('x'));
  ev.setItemImage(ID, 'jan27_08_carte_perforee', chosen.url);
  assert.strictEqual(ev.importPreparedImages(other.base), 0);
  assert.strictEqual(ev.getEvent(ID).items.find(i => i.id === 'jan27_08_carte_perforee').image, chosen.url);
  assert.ok(c.prepare('SELECT 1 FROM icon_studio_assets WHERE sha = ?').get(other.sha));
  // Empreinte falsifiée : ignorée
  const bad = fakeArt('jan27_12_cailloux_poucet', 4);
  fs.writeFileSync(path.join(bad.sub, bad.file), Buffer.from('autre contenu'));
  assert.strictEqual(ev.importPreparedImages(bad.base), 0);
  assert.strictEqual(ev.getEvent(ID).items.find(i => i.id === 'jan27_12_cailloux_poucet').image, null);
  assert.ok(!c.prepare('SELECT 1 FROM icon_studio_assets WHERE sha = ?').get(bad.sha));
  // Dossier absent : rien
  assert.strictEqual(ev.importPreparedImages(path.join(dir, 'absent')), 0);
});

test('illustrations livrées (art/events) : fichiers présents, empreintes exactes, WebP, provenance et coût journalisés', () => {
  if (!fs.existsSync(path.join(ART, 'provenance.json'))) return;   // contenu facultatif : emoji provisoire sans fichier
  const prov = JSON.parse(fs.readFileSync(path.join(ART, 'provenance.json'), 'utf8'));
  assert.strictEqual(prov.eventId, ID);
  assert.match(prov.authorization, /#154/);
  const ids = new Set(JAN.items.map(i => i.id));
  for (const [itemId, a] of Object.entries(prov.assets)) {
    assert.ok(ids.has(itemId), itemId);
    assert.strictEqual(a.target, `event:${ID}/${itemId}`);
    const bytes = fs.readFileSync(path.join(ART, a.file));
    assert.strictEqual(crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16), a.sha, `${itemId} : empreinte`);
    assert.strictEqual(bytes.subarray(0, 4).toString(), 'RIFF');
    assert.strictEqual(bytes.subarray(8, 12).toString(), 'WEBP');
    assert.ok(bytes.length > 2000 && bytes.length < 200_000, `${itemId} : taille ${bytes.length}`);
    assert.ok(prov.calls.some(x => x.target === a.target && x.sha === a.sha && Number(x.cost_usd) > 0), `${itemId} : coût journalisé`);
  }
});

test('simulateur de janvier : 31 objets, 31 jours, effets #81 attribués à chaque souvenir', () => {
  const sim = require('../tools/balance/january-event-sim');
  const nov = require('../tools/balance/november-event-sim');
  const a = nov.run(sim.PROFILES.regulier, { runs: 4, seed: 165, items: JAN.items, totalDays: 31, checkDays: [1, 15, 31] });
  const b = nov.run(sim.PROFILES.regulier, { runs: 4, seed: 165, items: JAN.items, totalDays: 31, checkDays: [1, 15, 31] });
  assert.deepStrictEqual(a, b, 'graine fixe');
  assert.strictEqual(a.count, 31);
  assert.strictEqual(a.days, 31);
  for (let k = 1; k < a.byDay.length; k++) assert.ok(a.byDay[k].mean >= a.byDay[k - 1].mean);
  // Novembre inchangé par l'option ajoutée (30 jours par défaut)
  assert.strictEqual(nov.run(nov.PROFILES.regulier, { runs: 1 }).days, 30);
});

test('fiche joueur : la date de fin affichée est le dernier jour inclus (31 janvier), pas la borne exclue du 1er février', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const start = main.indexOf('function showEventItemSheet(');
  const body = main.slice(start, main.indexOf('\n}\n', start));
  assert.match(body, /const last = new Date\(Date\.parse\(ev\.endsAt\) - 1\)\.toISOString\(\);/);
  assert.match(body, /events\.until', \{ date: fmt\(last\) \}/);
  assert.match(body, /avail_ended', \{ date: fmt\(last\) \}/);
  assert.ok(!/fmt\(ev\.endsAt\)/.test(body), 'plus aucune borne exclue affichée telle quelle');
  const fmt = iso => new Date(iso).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
  const e = ev.normalizeEvent(JAN);
  assert.strictEqual(fmt(new Date(Date.parse(e.endsAt) - 1).toISOString()), '31 janvier 2027');
});
