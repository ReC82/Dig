/**
 * server/collectionDecisions.js — Décisions écrites du propriétaire sur les collections de la semaine
 * (#39), appliquées UNE fois au démarrage par le chemin audité habituel (brouillon → publication ciblée
 * `publishSeries`, journal `collection_catalog_audit`), puis consignées dans `admin_config_decisions`
 * (jamais rejouées : un retrait ou un retour arrière depuis le panel reste acquis).
 *
 * Même principe que souvenirInventory.OWNER_DECISIONS. Une décision n'est appliquée que :
 *   - avant la fin de sa semaine (sinon consignée « skipped ») ;
 *   - si sa série n'est pas déjà publiée (sinon « skipped ») ;
 *   - si le brouillon part de la version en vigueur (sinon rien n'est écrit et la décision est
 *     retentée au prochain démarrage) — la publication ciblée laisse les AUTRES séries du brouillon
 *     en brouillon, inchangées.
 * Le contenu (7 objets, textes FR/EN/NL/ES, jour de référence, source) est livré avec le code
 * (`server/content/weekly-collections/*.json`). Image : celle préparée hors ligne (#48, 25/12) si elle existe,
 * sinon l'emoji s'affiche.
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const db   = require('./db');
const catalog = require('./collectionCatalog');

const conn = () => db.getDb();
const CONTENT_DIR = path.join(__dirname, 'content', 'weekly-collections');

/** Sources, profondeur et chance de départ par rareté (mêmes valeurs que collectionAi.DEFAULT_DROPS). */
const BASE_DROPS = {
  'commun':     { from: ['terre', 'pierre'], minDepth: 5, chance: 0.03 },
  'peu-commun': { from: ['pierre', 'minerai'], minDepth: 20, chance: 0.02 },
  'rare':       { from: ['minerai'], minDepth: 40, chance: 0.015 },
  'epique':     { from: ['coffre'], minDepth: 60, chance: 0.08 },
  'legendaire': { from: ['gemme'], minDepth: 100, chance: 0.05 },
};

const OWNER_DECISIONS = [
  // #39, commentaire du propriétaire du 04/12/2026 (issuecomment-7415482495) : « ce commentaire autorise
  // explicitement la création, vérification, programmation et PUBLICATION du catalogue de la S50 » —
  // 7 objets « Grottes et dés », un ancrage daté du 07/12 au 13/12, tous trouvables toute la semaine,
  // emojis provisoires, barème « chance croissante » choisi le 04/11 (communs 4 %, peu communs 2 %, rare
  // 2 % + 0,1 point par échec, légendaire 3 % + 0,3 point par échec). Simulation : rapport #39 du 04/12.
  // Entrée en vigueur automatique : la série est rattachée à la semaine 2026-W50 ; invisible et sans drop
  // jusqu'à la création de la saison (lundi 07/12 00:00 UTC), puis en jeu jusqu'à sa fin, archives ensuite.
  {
    id: 'issue39-s50-grottes-des-publish-2026-12-04',
    file: '2026-w50-grottes-des.json',
    preset: 'croissant',
    note: 'Décision du propriétaire #39 (04/12/2026, issuecomment-7415482495) : collection de la semaine S50 « Grottes et dés », 7 objets, chance croissante',
  },
  // #39, commentaire du propriétaire du 05/12/2026 (issuecomment-7437489895) : « publier/activer réellement
  // les 7 objets [du Chemin de Saint-Nicolas] pour la durée RESTANTE de S49 […] sans nécessiter un clic ou
  // une nouvelle approbation » ; « l'absence d'images ne constitue jamais un blocage ». Les 6 objets
  // préparés le 23/11 restent tels quels dans le brouillon (textes et illustrations appliquées le 04/12
  // conservés, ni supprimés ni recréés) ; seuls s'y ajoutent le jour de référence, le contexte, la source,
  // le barème « chance croissante » et « trouvable ». 7e objet ajouté : lampe_sainte_barbe (4 décembre).
  // La série reste rattachée à la saison 49 déjà en cours (fin habituelle dimanche 06/12 23:59:59 UTC) :
  // drops dès la publication, rien d'antidaté (curseur de chance croissante recalé sans tirage).
  {
    id: 'issue39-s49-saint-nicolas-publish-2026-12-05',
    file: '2026-w49-saint-nicolas.json',
    preset: 'croissant',
    note: 'Décision du propriétaire #39 (05/12/2026, issuecomment-7437489895) : collection de la semaine S49 « Chemin de Saint-Nicolas », 7 objets, chance croissante, durée restante de la semaine',
  },
];

function loadPack(file, dir = CONTENT_DIR) {
  return JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
}

/** Objets d'un pack hebdomadaire, prêts pour le brouillon : drop de base de la rareté + modèle choisi, trouvables. */
function packItems(pack, presetId) {
  const items = pack.items.map(i => ({
    id: i.id, seriesId: pack.series.id, names: i.names, stories: i.stories, rarity: i.rarity, icon: i.icon, image: i.image ?? null,
    drop: { ...BASE_DROPS[i.rarity], from: [...BASE_DROPS[i.rarity].from] }, dropEnabled: true, active: true,
    refDate: i.refDate, context: i.context, sourceUrl: i.sourceUrl, sourceTitle: i.sourceTitle,
  }));
  return (presetId ? catalog.presetItems(items, presetId) : items).map(catalog.normalizeItem);
}

function _record(d, outcome, oldValue, newValue) {
  conn().prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
    .run(d.id, 'collection_catalog', oldValue == null ? null : JSON.stringify(oldValue), JSON.stringify(newValue), outcome);
}

/**
 * Applique une décision : série + 7 objets dans le brouillon (objets déjà présents : textes et images
 * conservés, seuls barème et « trouvable » sont posés), puis publication ciblée de CETTE série.
 */
function _apply(d, pack) {
  const sid = pack.series.id;
  const published = catalog.getPublished();
  if (published.series.some(s => s.id === sid)) {
    _record(d, 'skipped', { version: published.version }, { reason: 'série déjà publiée', seriesId: sid });
    return { id: d.id, outcome: 'skipped', reason: 'already_published' };
  }
  const draft = catalog.getDraft();
  if (draft && draft.basedOn !== published.version) {
    throw new Error(`brouillon basé sur la version ${draft.basedOn}, version en vigueur ${published.version}`);
  }
  const existing = draft?.series.find(s => s.id === sid);
  // Saison déjà rattachée dans le brouillon (ex. S49, saison en cours) : conservée ; sinon semaine du pack
  catalog.upsertDraftSeries({ ...(existing ?? { names: pack.series.names, icon: pack.series.icon, active: true }),
    id: sid, ...(existing?.seasonId != null ? { seasonId: existing.seasonId } : { seasonId: null, seasonWeek: pack.week }) });
  const inDraft = new Map((draft?.items ?? []).map(i => [i.id, i]));
  for (const it of packItems(pack, d.preset)) {
    const cur = inDraft.get(it.id);
    if (cur && cur.seriesId !== sid) throw new Error(`identifiant « ${it.id} » déjà utilisé par la série ${cur.seriesId}`);
    // Objet déjà au brouillon : textes et illustration conservés ; ancrage éditorial ajouté s'il manque
    catalog.upsertDraftItem(cur ? { ...cur, image: cur.image ?? it.image ?? null, drop: it.drop, dropEnabled: true, active: true,
      refDate: cur.refDate ?? it.refDate, context: cur.context ?? it.context,
      sourceUrl: cur.sourceUrl ?? it.sourceUrl, sourceTitle: cur.sourceUrl ? cur.sourceTitle : it.sourceTitle } : it);
  }
  const r = catalog.publishSeries(sid, { note: d.note, expectedBasedOn: published.version, confirmDrops: true });
  // Thème #48 de la semaine : désormais porteur de cette série (affichage admin Ligues & Saisons)
  try {
    conn().prepare(`UPDATE season_themes SET series_id = ?, updated_at = datetime('now')
      WHERE week_key = ? AND series_id IS NULL AND status IN ('prepared', 'active')`).run(sid, pack.week);
  } catch (_) { /* table des thèmes absente (bases de test) */ }
  _record(d, 'applied', { version: published.version },
    { version: r.version, seriesId: sid, week: pack.week, items: r.drops.map(x => ({ id: x.id, drop: x.drop })) });
  return { id: d.id, outcome: 'applied', version: r.version, seriesId: sid };
}

function applyOwnerDecisions(list = OWNER_DECISIONS, { now = new Date(), dir = CONTENT_DIR } = {}) {
  try { conn().prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch { return []; }
  const out = [];
  for (const d of list) {
    if (conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) continue;
    let pack;
    try { pack = loadPack(d.file, dir); } catch (err) { console.warn(`[collections] Décision ${d.id} : contenu illisible (${err.message})`); continue; }
    const monday = catalog.weekMonday(pack.week);
    if (!monday) { console.warn(`[collections] Décision ${d.id} : semaine invalide ${pack.week}`); continue; }
    try {
      const r = conn().transaction(() => {
        if (conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        if (now.getTime() >= monday.getTime() + 7 * 864e5) {
          _record(d, 'skipped', null, { reason: `semaine ${pack.week} terminée` });
          return { id: d.id, outcome: 'skipped', reason: 'week_over' };
        }
        return _apply(d, pack);
      })();
      if (!r) continue;
      console.log(`[collections] Décision ${d.id} : ${r.outcome}${r.version ? ` (version ${r.version}, série ${r.seriesId})` : ` (${r.reason})`}`);
      out.push(r);
    } catch (err) {
      catalog.invalidateCache();   // version éventuellement lue pendant la transaction annulée
      console.warn(`[collections] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, outcome: 'error', error: err.message });
    }
  }
  return out;
}

module.exports = { OWNER_DECISIONS, BASE_DROPS, CONTENT_DIR, loadPack, packItems, applyOwnerDecisions, applyPackDecision: _apply };
