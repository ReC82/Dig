/**
 * server/weeklyCollectionsAuto.js — Collections de la semaine publiées automatiquement (#48, décision du
 * propriétaire du 05/12/2026, issuecomment-7437490317) : « il ne doit plus y avoir de semaine vide
 * simplement parce que le propriétaire n'a pas cliqué sur Publier ».
 *
 * Chaîne complète, sans intervention humaine, sans IA, sans dépense :
 *   1. préparation : un pack hebdomadaire rédigé à l'avance est livré avec le code
 *      (`server/content/weekly-collections/<année>-w<NN>-<sujet>.json` : 7 objets, un ancrage réel par
 *      jour du lundi au dimanche, textes FR/EN/NL/ES, contexte et source https, emoji) ;
 *   2. contrôles (`checkPack`) : 7 objets, 7 jours exacts de la semaine, 4 langues, sources, gabarit de
 *      raretés des semaines validées (S49/S50 : 1 légendaire, 1 rare, au moins 2 communs et 2 peu
 *      communs, aucun épique), identifiants libres, une seule série par semaine. Un pack non conforme
 *      n'est JAMAIS publié : il est signalé (journal + calendrier admin Ligues & Saisons) ;
 *   3. publication ciblée auditée de CETTE série seulement (même chemin que les décisions écrites :
 *      collectionDecisions → catalog.publishSeries, journal `collection_catalog_audit`), barème
 *      « chance croissante » du 04/11 (aucune nouvelle chance inventée), au plus `HORIZON_DAYS` jours
 *      avant le lundi de la semaine. Les autres brouillons restent en brouillon ;
 *   4. activation : la série est rattachée à sa semaine ISO (`seasonWeek`) — invisible et sans drop
 *      jusqu'à la création de la saison de cette semaine par la rotation (lundi 00:00 UTC = 01:00 ou
 *      02:00 à Bruxelles, calcul en UTC donc insensible au changement d'heure), puis trouvable toute la
 *      semaine, et en archives après la fin (comportement du catalogue #39) ;
 *   5. traçabilité : une ligne `admin_config_decisions` par semaine publiée (`auto48-weekly-<semaine>`),
 *      jamais rejouée — un retrait ou un retour arrière depuis le panel reste acquis.
 *
 * Idempotent et résistant aux redémarrages : tout l'état est en base, passe au démarrage puis au plus
 * toutes les `MIN_INTERVAL_MS` depuis le planificateur des saisons. Rien n'est supprimé (objets,
 * inventaires, versions). Une série déjà publiée pour la semaine (par l'admin ou une décision écrite,
 * ex. S49/S50) n'est jamais doublée. Désactivation d'urgence : DIG_WEEKLY_AUTO=0.
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const db   = require('./db');
const catalog = require('./collectionCatalog');
const decisions = require('./collectionDecisions');

const conn = () => db.getDb();
const DAY = 864e5;
const HORIZON_DAYS = 21;               // publication au plus 3 semaines avant le lundi de la semaine
const MIN_INTERVAL_MS = 10 * 60_000;   // passe du planificateur : au plus une lecture des packs / 10 min
const FILE_RE = /^(\d{4})-w(\d{2})-[a-z0-9-]{2,60}\.json$/;
const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;
const SOURCE_RE = /^https:\/\/[^\s<>"']{4,300}$/;
const ITEMS = 7;
/** Gabarit des semaines validées (#39 : S49 et S50) — nombre exact, ou minimum pour communs/peu communs. */
const TEMPLATE = { legendaire: { exact: 1 }, rare: { exact: 1 }, epique: { exact: 0 }, commun: { min: 2 }, 'peu-commun': { min: 2 } };
const PRESET = 'croissant';
const NOTE = 'Publication automatique #48 (gabarit validé, décision du propriétaire du 05/12/2026, issuecomment-7437490317)';

const decisionId = week => `auto48-weekly-${week}`;
const enabled = () => process.env.DIG_WEEKLY_AUTO !== '0';

function defaultDir() {
  // Contenu préparé / décisions désactivés (serveurs de test, urgence) : aucun pack lu
  if (['DIG_WEEKLY_AUTO', 'DIG_PREPARED_COLLECTIONS', 'DIG_COLLECTION_DECISIONS'].some(k => process.env[k] === '0')) return null;
  if (process.env.DIG_WEEKLY_PACKS_DIR) return process.env.DIG_WEEKLY_PACKS_DIR;
  return process.env.NODE_ENV === 'test' ? null : decisions.CONTENT_DIR;   // tests : dossier explicite seulement
}

/** Packs du dossier (fichier, contenu ou erreur de lecture), triés par nom. */
function listPacks(dir = defaultDir()) {
  if (!dir) return [];
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); } catch { return []; }
  return files.map(file => {
    try { return { file, pack: JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) }; }
    catch (err) { return { file, pack: null, error: `JSON illisible : ${err.message}` }; }
  });
}

const _txt = v => typeof v === 'string' && v.trim().length > 0 && !/[<>]/.test(v);

/**
 * Contrôles du gabarit (sans écriture). Retourne la liste des problèmes (vide = conforme).
 * `others` : autres packs du dossier (doublons de semaine, de série ou d'objet entre fichiers).
 */
function checkPack(pack, { file = '', others = [], published = catalog.getPublished(), draft = catalog.getDraft() } = {}) {
  const p = [];
  if (!pack || typeof pack !== 'object') return ['contenu illisible'];
  const monday = catalog.weekMonday(pack.week);
  if (!monday) p.push(`semaine invalide « ${pack.week} » (format 2026-W51)`);
  const fm = FILE_RE.exec(file);
  if (file && (!fm || `${fm[1]}-W${fm[2]}` !== pack.week)) p.push(`nom de fichier « ${file} » : attendu « ${String(pack.week ?? '').toLowerCase()}-<sujet>.json »`);
  const s = pack.series ?? {};
  if (!ID_RE.test(String(s.id ?? ''))) p.push('identifiant de série invalide');
  if (s.id === 'origines') p.push('série « origines » réservée');
  if (!_txt(s.icon)) p.push('icône (emoji) de la série manquante');
  for (const l of catalog.LANGS) if (!_txt(s.names?.[l])) p.push(`nom de la série manquant en ${l.toUpperCase()}`);
  const items = Array.isArray(pack.items) ? pack.items : [];
  if (items.length !== ITEMS) p.push(`${items.length} objet(s) : exactement ${ITEMS} attendus (un par jour)`);
  const ids = items.map(i => i?.id);
  if (new Set(ids).size !== ids.length) p.push('identifiants d\'objets en double');
  if (monday) {
    const days = Array.from({ length: ITEMS }, (_, k) => new Date(monday.getTime() + k * DAY).toISOString().slice(0, 10));
    const refs = items.map(i => i?.refDate).sort();
    if (JSON.stringify(refs) !== JSON.stringify(days)) p.push(`jours de référence : un objet par jour du ${days[0]} au ${days[6]} attendu`);
  }
  const count = {};
  for (const i of items) {
    const where = `objet « ${i?.id ?? '?'} »`;
    if (!ID_RE.test(String(i?.id ?? ''))) p.push(`${where} : identifiant invalide`);
    if (!_txt(i?.icon)) p.push(`${where} : emoji manquant`);
    if (!TEMPLATE[i?.rarity]) p.push(`${where} : rareté « ${i?.rarity} » inconnue`);
    count[i?.rarity] = (count[i?.rarity] ?? 0) + 1;
    for (const l of catalog.LANGS) {
      for (const f of ['names', 'stories', 'context']) if (!_txt(i?.[f]?.[l])) p.push(`${where} : ${f} manquant ou invalide en ${l.toUpperCase()}`);
    }
    if (!SOURCE_RE.test(String(i?.sourceUrl ?? ''))) p.push(`${where} : source https manquante`);
    if (!_txt(i?.sourceTitle)) p.push(`${where} : titre de la source manquant`);
  }
  for (const [r, rule] of Object.entries(TEMPLATE)) {
    const n = count[r] ?? 0;
    if (rule.exact != null && n !== rule.exact) p.push(`gabarit : ${rule.exact} « ${r} » attendu(s), ${n} trouvé(s)`);
    if (rule.min != null && n < rule.min) p.push(`gabarit : au moins ${rule.min} « ${r} », ${n} trouvé(s)`);
  }
  if (!p.length) {
    // Normalisation du catalogue (longueurs, champs) avec le barème validé — sans écriture
    try { decisions.packItems(pack, PRESET); } catch (err) { p.push(`refusé par le catalogue : ${err.message}`); }
  }
  // Identifiants déjà pris par une AUTRE série (publiée, brouillon ou autre pack)
  const owner = new Map();
  for (const i of [...(draft?.items ?? []), ...published.items]) if (!owner.has(i.id)) owner.set(i.id, i.seriesId);
  for (const id of ids) if (owner.has(id) && owner.get(id) !== s.id) p.push(`objet « ${id} » : identifiant déjà utilisé par la série ${owner.get(id)}`);
  for (const o of others) {
    if (!o.pack || o.file === file) continue;
    if (o.pack.week === pack.week) p.push(`deux packs pour la semaine ${pack.week} (${o.file})`);
    if (o.pack.series?.id === s.id) p.push(`série « ${s.id} » aussi définie dans ${o.file}`);
    const dup = (o.pack.items ?? []).map(i => i.id).filter(id => ids.includes(id));
    if (dup.length) p.push(`objet(s) ${dup.join(', ')} aussi dans ${o.file}`);
  }
  return [...new Set(p)];
}

/** Série publiée (autre que les origines) déjà active pour cette semaine ISO, s'il y en a une. */
function _weekPublishedSeries(week, published) {
  const sid = catalog.weekSeasonId(week);
  return published.series.find(x => x.id !== 'origines' && x.active !== false
    && ((x.seasonId == null && x.seasonWeek === week) || (sid != null && x.seasonId === sid))) ?? null;
}

/**
 * État de chaque pack (lecture seule) :
 *   published (déjà en jeu ou programmé) · taken (autre série déjà publiée pour la semaine) ·
 *   due (conforme, publication à la prochaine passe) · waiting (conforme, publié à J-HORIZON) ·
 *   invalid (problems) · over (semaine terminée) · withdrawn (publié automatiquement puis retiré).
 */
function status(now = new Date(), { dir = defaultDir() } = {}) {
  const all = listPacks(dir);
  const published = catalog.getPublished(), draft = catalog.getDraft();
  return all.map(({ file, pack, error }) => {
    const week = pack?.week ?? null, seriesId = pack?.series?.id ?? null;
    const base = { file, week, seriesId, name: pack?.series?.names?.fr ?? null, icon: pack?.series?.icon ?? null, problems: [] };
    if (!pack) return { ...base, state: 'invalid', problems: [error] };
    const monday = catalog.weekMonday(week);
    const publishAt = monday ? new Date(monday.getTime() - HORIZON_DAYS * DAY) : null;
    const out = { ...base, publishAt: publishAt?.toISOString() ?? null };
    if (monday && now.getTime() >= monday.getTime() + 7 * DAY) return { ...out, state: 'over' };
    if (published.series.some(x => x.id === seriesId)) return { ...out, state: 'published' };
    if (monday && conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(decisionId(week))) return { ...out, state: 'withdrawn' };
    const taken = monday ? _weekPublishedSeries(week, published) : null;
    if (taken) return { ...out, state: 'taken', takenBy: taken.id };
    const problems = checkPack(pack, { file, others: all, published, draft });
    if (problems.length) return { ...out, state: 'invalid', problems };
    return { ...out, state: now.getTime() >= publishAt.getTime() ? 'due' : 'waiting' };
  });
}

/** Thème #48 de la semaine (préparé ou actif, sans série) : porteur de la série publiée (annonce joueur). */
function _linkThemes(published = catalog.getPublished()) {
  let linked = 0;
  try {
    const rows = conn().prepare("SELECT id, week_key FROM season_themes WHERE series_id IS NULL AND status IN ('prepared', 'active')").all();
    for (const r of rows) {
      const s = _weekPublishedSeries(r.week_key, published);
      if (!s) continue;
      linked += conn().prepare("UPDATE season_themes SET series_id = ?, updated_at = datetime('now') WHERE id = ? AND series_id IS NULL").run(s.id, r.id).changes;
    }
  } catch (_) { /* table des thèmes absente (bases de test) */ }
  return linked;
}

const _warned = new Map();
function _warnOnce(key, msg) {
  if (_warned.get(key) === msg) return;
  _warned.set(key, msg);
  console.warn(msg);
}

/**
 * Passe de publication (idempotente). Publie chaque pack « due ». Une erreur (brouillon périmé…) ne
 * publie rien, n'écrit rien et est retentée à la passe suivante.
 */
function run(now = new Date(), { dir = defaultDir() } = {}) {
  if (!enabled()) return { disabled: true, results: [] };
  try { conn().prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch { return { results: [] }; }
  const results = [];
  for (const st of status(now, { dir })) {
    if (st.state === 'invalid') {
      _warnOnce(st.file, `[weekly-auto] ${st.file} NON publié (contrôles) : ${st.problems.join(' ; ')}`);
      results.push({ file: st.file, week: st.week, outcome: 'invalid', problems: st.problems });
      continue;
    }
    if (st.state !== 'due') continue;
    const d = { id: decisionId(st.week), file: st.file, preset: PRESET, note: `${NOTE} : ${st.week} « ${st.name} »` };
    try {
      const r = conn().transaction(() => {
        if (conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        // Relecture sous transaction : rien à faire si une série a été publiée entre-temps pour la semaine
        const fresh = status(now, { dir }).find(x => x.file === st.file);
        if (fresh?.state !== 'due') return null;
        return decisions.applyPackDecision(d, decisions.loadPack(st.file, dir));
      })();
      if (!r) continue;
      console.log(`[weekly-auto] ${st.week} « ${st.name} » : ${r.outcome}${r.version ? ` (version ${r.version})` : ''}`);
      results.push({ file: st.file, week: st.week, seriesId: st.seriesId, ...r });
    } catch (err) {
      catalog.invalidateCache?.();
      _warnOnce(st.file, `[weekly-auto] ${st.week} non publié (retenté) : ${err.message}`);
      results.push({ file: st.file, week: st.week, outcome: 'error', error: err.message });
    }
  }
  const linked = _linkThemes();
  return { results, linked };
}

let _last = 0;
/** Appel du planificateur (chaque minute) : au plus une passe toutes les MIN_INTERVAL_MS. */
function tick(now = new Date(), opts = {}) {
  if (now.getTime() - _last < MIN_INTERVAL_MS) return null;
  _last = now.getTime();
  return run(now, opts);
}

/** Vue admin : état des packs (sans écriture) et réglages. */
function adminStatus(now = new Date()) {
  return { enabled: enabled(), horizonDays: HORIZON_DAYS, packs: status(now) };
}

module.exports = { HORIZON_DAYS, TEMPLATE, decisionId, listPacks, checkPack, status, run, tick, adminStatus, _linkThemes };
