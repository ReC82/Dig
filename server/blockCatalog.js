/**
 * server/blockCatalog.js — Catalogue de blocs administrable (#37, étape A).
 *
 * Principes :
 *   - le catalogue publié est versionné : chaque publication (ou retour arrière) ajoute une
 *     version complète à `block_catalog_versions` (ajout seul) ; la version en vigueur est la
 *     plus récente. La version 1 est la conversion à l'identique des 14 blocs d'origine, relus
 *     directement dans public/js/blocks.js (aucune probabilité modifiée) ;
 *   - l'admin travaille sur un brouillon unique (`block_catalog_draft`), validé côté serveur,
 *     simulé (10 000 / 100 000 tirages) puis publié atomiquement ; journal `block_catalog_audit`
 *     en ajout seul ;
 *   - un type n'est jamais supprimé une fois publié (les sauvegardes y font référence) : il se
 *     désactive. Aucune profondeur maximale (#22, règle du propriétaire du 30/10/2026) : une
 *     ancienne borne (`maxDepth`, versions 1-2) est convertie en atténuation à la validation
 *     (retour arrière compris) et refusée à la saisie ;
 *   - le budget de dégâts anti-bot (#25) suit le catalogue : PV minimum par profondeur calculés
 *     sur TOUTES les versions publiées (jamais plus strict que l'origine, cf. antibot.js).
 *
 * Étape B (décision du propriétaire du 30/10/2026) :
 *   - aucune borne maximale : un type actif reste tirable à toute profondeur ≥ `minDepth`. Pour ne
 *     pas inonder la profondeur de blocs de surface, un type peut être atténué : au-delà de
 *     `fadeFrom` m son poids devient `fadeWeight` (> 0, donc probabilité strictement positive).
 *     Terre meuble et argile passent de « jusqu'à 12 / 22 m » à « atténuées au-delà de 12 / 22 m » ;
 *   - `gemReward: false` : bloc de catégorie gemme qui ne rapporte PAS de gemme (monnaie premium,
 *     étape D / #20 : aucune nouvelle distribution sans validation du propriétaire) ;
 *   - migrations de contenu (`CONTENT_MIGRATIONS`) : publiées une seule fois, par-dessus la
 *     version en vigueur, tracées dans le journal ; annulables par « Revenir à vN » ;
 *   - le catalogue public garde une projection compatible pour les clients non rechargés
 *     (`format` absent : jamais de borne — type atténué au poids normal —, gemme sans gemme → minerai).
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const db      = require('./db');
const antibot = require('./antibot');
const blockHp = require('./blockHp');
const miningCurve = require('./miningCurve');

const CATEGORIES = ['terre', 'pierre', 'minerai', 'coffre', 'gemme'];
const RARITIES   = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
const BOOSTED    = new Set(['rare', 'epique', 'legendaire']);
const LANGS      = [...require('./languages').CONTENT_LANGS];
const MAX_TYPES  = 200;
/** Mêmes constantes que public/js/blocks.js (Chance #32, PV et récompense par mètre). */
const LUCK_PER_LEVEL = 0.10;
const HP_SCALE_PER_M = 0.12;
const REWARD_SCALE_PER_M = 0.05;

const ID_RE     = /^[a-z][a-z0-9_]{1,39}$/;
const HEX_RE    = /^#[0-9a-fA-F]{3,8}$/;
const COLOR_RE  = /^(#[0-9a-fA-F]{3,8}|linear-gradient\(\d{1,3}deg,\s?#[0-9a-fA-F]{3,8},\s?#[0-9a-fA-F]{3,8}\))$/;
const IMAGE_RE  = /^(\/assets\/[A-Za-z0-9_\-/.]+\.(webp|png|svg)|\/media\/(blocks|icons)\/[a-f0-9]{16}\.webp)$/;

class CatalogError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

const conn = () => db.getDb();

// ── Catalogue d'origine ───────────────────────────────────────────────────────

let _origin = null;

/** Les 14 blocs d'origine, lus dans public/js/blocks.js (source unique), au format catalogue. */
function originTypes() {
  if (_origin) return _origin.map(t => ({ ...t }));
  const code = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'blocks.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${code}\n;this.Blocks = Blocks;`, ctx);
  _origin = ctx.Blocks.TYPES.map(t => ({
    id: String(t.name).replace(/^block\./, ''),
    names: null,
    category: t.category,
    icon: t.icon,
    image: null,
    rarity: t.rarityKey,
    color: t.color,
    accent: t.accent,
    hpBase: t.hpBase,
    reward: t.reward,
    minDepth: t.minDepth,
    maxDepth: null,
    weight: t.weight,
    ...(t.fadeFrom != null ? { fadeFrom: t.fadeFrom, fadeWeight: t.fadeWeight } : {}),
    active: true,
  }));
  return _origin.map(t => ({ ...t }));
}

// ── Schéma et migration ───────────────────────────────────────────────────────

/**
 * Tables (ajout seul), version 1 = catalogue d'origine, puis migrations de contenu. Idempotent.
 * `contentMigrations: false` : s'arrêter à la version 1 (tests de l'étape A).
 */
function init({ contentMigrations = true } = {}) {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS block_catalog_versions (
      version     INTEGER PRIMARY KEY,
      types       TEXT    NOT NULL,
      source      TEXT    NOT NULL CHECK (source IN ('origin', 'publish', 'rollback')),
      note        TEXT,
      from_version INTEGER,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS block_catalog_draft (
      id          INTEGER PRIMARY KEY CHECK (id = 1),
      types       TEXT    NOT NULL,
      based_on    INTEGER NOT NULL,
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS block_catalog_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      action      TEXT    NOT NULL,
      version     INTEGER,
      details     TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_block_catalog_versions_no_update BEFORE UPDATE ON block_catalog_versions
      BEGIN SELECT RAISE(ABORT, 'block_catalog_versions est en ajout seul (#37)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_block_catalog_versions_no_delete BEFORE DELETE ON block_catalog_versions
      BEGIN SELECT RAISE(ABORT, 'block_catalog_versions est en ajout seul (#37)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_block_catalog_audit_no_update BEFORE UPDATE ON block_catalog_audit
      BEGIN SELECT RAISE(ABORT, 'block_catalog_audit est en ajout seul (#37)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_block_catalog_audit_no_delete BEFORE DELETE ON block_catalog_audit
      BEGIN SELECT RAISE(ABORT, 'block_catalog_audit est en ajout seul (#37)'); END;
  `);
  conn().transaction(() => {
    if (conn().prepare('SELECT 1 FROM block_catalog_versions LIMIT 1').get()) return;
    conn().prepare("INSERT INTO block_catalog_versions (version, types, source, note) VALUES (1, ?, 'origin', ?)")
      .run(JSON.stringify(originTypes()), 'Conversion à l\'identique des 14 blocs d\'origine (#37)');
    _audit('migrate', 1, { types: originTypes().length });
  })();
  _invalidate();
  if (contentMigrations) _runContentMigrations();
  _invalidate();
  refreshAntibot();
}

// ── Migrations de contenu (étape B) ──────────────────────────────────────────

const _ore = (id, names, category, rarity, icon, color, accent, hpBase, reward, minDepth, weight, extra = {}) => ({
  id, names, category, icon, image: null, rarity, color, accent, hpBase, reward, minDepth, maxDepth: null, weight,
  active: true, ...extra,
});

/** Huit minerais de l'étape B (tableau du rapport #37, validé par le propriétaire le 30/10/2026). */
const STEP_B_TYPES = [
  _ore('quartz', { fr: 'Quartz', en: 'Quartz', nl: 'Kwarts' }, 'minerai', 'peu-commun', '🔹',
    'linear-gradient(145deg,#e2e8f0,#94a3b8)', '#f8fafc', 45, 70, 150, 14),
  _ore('obsidienne', { fr: 'Obsidienne', en: 'Obsidian', nl: 'Obsidiaan' }, 'pierre', 'peu-commun', '🌑',
    'linear-gradient(145deg,#312e81,#0f0a1e)', '#818cf8', 60, 40, 200, 16),
  _ore('minerai_argent', { fr: "Minerai d'argent", en: 'Silver ore', nl: 'Zilvererts' }, 'minerai', 'rare', '⚪',
    'linear-gradient(145deg,#cbd5e1,#64748b)', '#e2e8f0', 95, 260, 260, 7),
  _ore('saphir', { fr: 'Saphir', en: 'Sapphire', nl: 'Saffier' }, 'gemme', 'epique', '🔷',
    'linear-gradient(145deg,#2563eb,#1e3a8a)', '#93c5fd', 150, 1900, 330, 2.5, { gemReward: false }),
  _ore('minerai_platine', { fr: 'Minerai de platine', en: 'Platinum ore', nl: 'Platinaerts' }, 'minerai', 'rare', '⬜',
    'linear-gradient(145deg,#d6d3d1,#78716c)', '#f5f5f4', 120, 520, 420, 5),
  _ore('amethyste', { fr: 'Améthyste', en: 'Amethyst', nl: 'Amethist' }, 'gemme', 'epique', '🟣',
    'linear-gradient(145deg,#9333ea,#4c1d95)', '#d8b4fe', 170, 2600, 520, 2, { gemReward: false }),
  _ore('fer_meteorique', { fr: 'Fer météorique', en: 'Meteoric iron', nl: 'Meteorietijzer' }, 'minerai', 'legendaire', '☄',
    'linear-gradient(145deg,#57534e,#1c1917)', '#fb923c', 220, 5200, 650, 1),
  _ore('cristal_ancien', { fr: 'Cristal ancien', en: 'Ancient crystal', nl: 'Oeroud kristal' }, 'gemme', 'legendaire', '🔮',
    'linear-gradient(145deg,#06b6d4,#164e63)', '#a5f3fc', 300, 9000, 800, 0.6, { gemReward: false }),
];

/** Poids résiduel des deux blocs de surface au-delà de leur ancienne borne (≈ 2 % à eux deux en profondeur). */
const SURFACE_FADE = { terre_meuble: { fadeFrom: 12, fadeWeight: 2.1 }, argile: { fadeFrom: 22, fadeWeight: 1.35 } };

/** Part du poids gardée au-delà d'une ancienne borne inconnue (même ordre que terre/argile : 3 %). */
const LEGACY_FADE_SHARE = 0.03;

/**
 * Aucune profondeur maximale (#22, règle du propriétaire du 30/10/2026). Une ancienne borne
 * `maxDepth` (versions 1-2, brouillon antérieur) devient une atténuation au-delà de cette
 * profondeur : le bloc reste possible partout après son seuil.
 */
function liftLegacyBound(t) {
  if (!t || typeof t !== 'object' || t.maxDepth === null || t.maxDepth === undefined || t.maxDepth === '') return t;
  const { maxDepth, ...rest } = t;
  const from = Number(maxDepth);
  if (rest.fadeFrom != null || !Number.isFinite(from)) return { ...rest, maxDepth: null };
  const known = SURFACE_FADE[t.id];
  const fadeWeight = known && known.fadeFrom === from ? known.fadeWeight
    : Math.max(0.001, Math.round(Number(t.weight) * LEGACY_FADE_SHARE * 1000) / 1000);
  return { ...rest, maxDepth: null, fadeFrom: from, fadeWeight };
}

/**
 * Migrations de contenu, appliquées une seule fois dans l'ordre (marqueur : action `content:<key>`
 * du journal). Chacune transforme la version en vigueur ; sans changement, rien n'est publié.
 */
const CONTENT_MIGRATIONS = [
  {
    key: 'step-b-ores',
    note: "Étape B (#37) : 8 nouveaux minerais de 150 à 800 m (décision du propriétaire du 30/10/2026)",
    apply: types => {
      const ids = new Set(types.map(t => t.id));
      return [...types, ...STEP_B_TYPES.filter(t => !ids.has(t.id)).map(t => ({ ...t, names: { ...t.names } }))];
    },
  },
  {
    key: 'surface-fade',
    note: 'Terre meuble et argile sans borne maximale, atténuées au-delà de 12 / 22 m (décision du propriétaire du 30/10/2026)',
    apply: types => types.map(t => {
      const f = SURFACE_FADE[t.id];
      // Uniquement si la borne d'origine est intacte (une modification de l'admin n'est pas écrasée)
      if (!f || t.maxDepth !== f.fadeFrom || t.fadeFrom != null) return t;
      return { ...t, maxDepth: null, ...f };
      // Depuis #22, validateCatalog convertit de toute façon une borne restante (liftLegacyBound).
    }),
  },
];

// Décembre festif (#103) : 6 blocs festifs ajoutés au catalogue, inactifs pour le tirage ordinaire
CONTENT_MIGRATIONS.push({
  key: 'festive-december-2026',
  note: 'Décembre festif (#103) : 6 blocs festifs (apparition décidée par le serveur, 1 fragment garanti), hors tirage ordinaire',
  rebaseDraft: true,   // brouillon admin en cours (ex. images du 05/12) : mêmes ajouts, gardé publiable
  apply: types => {
    const ids = new Set(types.map(t => t.id));
    const festive = require('./festive').FESTIVE_TYPES;
    return [...types, ...festive.filter(t => !ids.has(t.id)).map(t => ({ ...t, names: { ...t.names } }))];
  },
});

function _runContentMigrations() {
  for (const m of CONTENT_MIGRATIONS) {
    conn().transaction(() => {
      if (conn().prepare('SELECT 1 FROM block_catalog_audit WHERE action = ?').get(`content:${m.key}`)) return;
      const current = getPublished();
      const v = validateCatalog(m.apply(current.types.map(t => ({ ...t }))));
      if (v.errors.length) throw new Error(`Migration de contenu ${m.key} invalide : ${v.errors.join(' ; ')}`);
      const changes = diff(current.types, v.types);
      let version = null;
      if (changes.length) {
        version = current.version + 1;
        conn().prepare("INSERT INTO block_catalog_versions (version, types, source, note, from_version) VALUES (?, ?, 'publish', ?, ?)")
          .run(version, JSON.stringify(v.types), m.note, current.version);
        _invalidate();
      }
      _audit(`content:${m.key}`, version, { changes });
      // Brouillon de l'admin parti de la version précédente : mêmes ajouts, base avancée (ses saisies sont gardées,
      // sinon il ne serait plus publiable : « rechargez »). Uniquement pour une migration qui ne fait qu'ajouter.
      const draft = version && m.rebaseDraft ? getDraft() : null;
      if (draft && draft.basedOn === current.version) {
        const dv = validateCatalog(m.apply(draft.types.map(t => ({ ...t }))));
        if (!dv.errors.length) {
          _saveDraft(dv.types, version);
          _audit('draft_rebase', version, { from: current.version, added: diff(draft.types, dv.types).map(c => c.id) });
        }
      }
    })();
  }
}

// ── Images choisies dans l'atelier, restées au brouillon (#167) ─────────────

/**
 * Illustrations IA appliquées par le propriétaire dans l'atelier le 17/12/2026 : l'atelier n'écrit que le BROUILLON du
 * catalogue de blocs, qui n'a jamais été publié ensuite → les joueurs voyaient toujours l'emoji (retour du 25/12/2026
 * sur le Fer météorique ; GO de publication écrit dans #167, issuecomment-8068180805).
 */
const CHOSEN_IMAGES_167 = {
  key: 'issue167-chosen-block-images',
  note: 'Rattrapage graphique (#167) : illustrations choisies dans l\'atelier le 17/12 et restées au brouillon (GO du propriétaire du 25/12/2026)',
  images: {
    fer_meteorique: 'aea003b6f1fae59a', cristal_ancien: '086deccedeb044bc',
    festif_boule_neige: '03892c480176c3d5', festif_paquet_cadeau: '74c6afa6ea61664c',
    festif_bonnet_noel: 'c2fa7cffe60bca26', festif_bouchon_champagne: 'ab7a9591c3ad241d',
  },
};

/**
 * Publie UNE fois ces images, et rien d'autre : seulement si le brouillon porte encore exactement ce choix, si le bloc
 * publié n'a pas d'image et si le fichier existe (`hasImage`). Tout autre changement du brouillon y reste, non publié.
 * Retour arrière : panel → catalogue de blocs → version précédente (jamais rejoué ensuite).
 */
function publishChosenImages(decision = CHOSEN_IMAGES_167, { hasImage }) {
  const action = `decision:${decision.key}`;
  return conn().transaction(() => {
    if (conn().prepare('SELECT 1 FROM block_catalog_audit WHERE action = ?').get(action)) return { published: [] };
    const current = getPublished();
    const draft = getDraft();
    const drafted = new Map((draft?.types ?? []).map(t => [t.id, t.image ?? null]));
    const published = [];
    const types = current.types.map(t => {
      const sha = decision.images[t.id], url = sha ? `/media/icons/${sha}.webp` : null;
      if (!url || t.image || drafted.get(t.id) !== url || !hasImage(sha)) return t;
      published.push(t.id);
      return { ...t, image: url };
    });
    if (!published.length) { _audit(action, null, { changes: [] }); return { published }; }
    const v = validateCatalog(types);
    if (v.errors.length) throw new Error(`Images de blocs ${decision.key} : ${v.errors.join(' ; ')}`);
    const version = current.version + 1;
    conn().prepare("INSERT INTO block_catalog_versions (version, types, source, note, from_version) VALUES (?, ?, 'publish', ?, ?)")
      .run(version, JSON.stringify(v.types), decision.note, current.version);
    _invalidate();
    _audit(action, version, { changes: diff(current.types, v.types) });
    // Brouillon parti de la version précédente : base avancée (ses autres saisies gardées), supprimé s'il ne reste aucun écart
    if (draft.basedOn === current.version) { _saveDraft(draft.types, version); _dropIfClean(); }
    return { published, version };
  })();
}

/**
 * Met en jeu UNE fois des illustrations préparées hors ligne (#223), et rien d'autre : un bloc n'est touché que si son
 * image publiée ET celle du brouillon sont encore l'une de celles que le lot remplace (`replaces`, null = emoji) ; un autre
 * choix fait dans le panel est gardé. Le brouillon en cours reçoit la même image, ses autres saisies restent non publiées.
 * Retour arrière : panel → catalogue de blocs → version précédente (jamais rejoué ensuite).
 */
function publishPreparedImages(decision, { hasImage }) {
  const action = `decision:${decision.key}`;
  const urlOf = sha => (sha ? `/media/icons/${sha}.webp` : null);
  return conn().transaction(() => {
    if (conn().prepare('SELECT 1 FROM block_catalog_audit WHERE action = ?').get(action)) return { published: [] };
    const current = getPublished();
    const draft = getDraft();
    const drafted = new Map((draft?.types ?? current.types).map(t => [t.id, t]));
    const published = [];
    const apply = t => (published.includes(t.id) ? { ...t, image: urlOf(decision.images[t.id].sha) } : t);
    for (const t of current.types) {
      const img = decision.images[t.id];
      if (!img || !drafted.has(t.id) || !hasImage(img.sha)) continue;
      const known = img.replaces.map(urlOf);
      if (known.includes(t.image ?? null) && known.includes(drafted.get(t.id).image ?? null)) published.push(t.id);
    }
    if (!published.length) { _audit(action, null, { changes: [] }); return { published }; }
    const v = validateCatalog(current.types.map(apply));
    if (v.errors.length) throw new Error(`Images de blocs ${decision.key} : ${v.errors.join(' ; ')}`);
    const version = current.version + 1;
    conn().prepare("INSERT INTO block_catalog_versions (version, types, source, note, from_version) VALUES (?, ?, 'publish', ?, ?)")
      .run(version, JSON.stringify(v.types), decision.note, current.version);
    _invalidate();
    _audit(action, version, { changes: diff(current.types, v.types) });
    if (draft && draft.basedOn === current.version) { _saveDraft(draft.types.map(apply), version); _dropIfClean(); }
    return { published, version };
  })();
}

function _audit(action, version, details) {
  conn().prepare('INSERT INTO block_catalog_audit (action, version, details) VALUES (?, ?, ?)')
    .run(action, version ?? null, details ? JSON.stringify(details) : null);
}

// ── Lecture ───────────────────────────────────────────────────────────────────

let _publishedCache = null;
function _invalidate() { _publishedCache = null; }

function _row(r) {
  return r && { version: r.version, types: JSON.parse(r.types), source: r.source, note: r.note,
    fromVersion: r.from_version, createdAt: r.created_at };
}

/** Version en vigueur { version, types, … }. */
function getPublished() {
  if (!_publishedCache) {
    _publishedCache = _row(conn().prepare('SELECT * FROM block_catalog_versions ORDER BY version DESC LIMIT 1').get());
  }
  return structuredClone(_publishedCache);
}

/**
 * Version en vigueur en LECTURE SEULE, partagée et gelée (#140) : `getPublished` recopie tout le catalogue à chaque appel, plusieurs fois par sauvegarde.
 * À réserver aux calculs qui ne font que lire ; la modifier lève une erreur.
 */
function readPublished() {
  if (!_publishedCache) getPublished();
  if (_publishedCache && !Object.isFrozen(_publishedCache)) _freeze(_publishedCache);
  return _publishedCache;
}
const _freeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') _freeze(v); return Object.freeze(o); };

function getVersion(version) {
  return _row(conn().prepare('SELECT * FROM block_catalog_versions WHERE version = ?').get(version));
}

function listVersions(limit = 50) {
  return conn().prepare('SELECT version, source, note, from_version, created_at, types FROM block_catalog_versions ORDER BY version DESC LIMIT ?')
    .all(limit).map(r => {
      const types = JSON.parse(r.types);
      return { version: r.version, source: r.source, note: r.note, fromVersion: r.from_version, createdAt: r.created_at,
        types: types.length, active: types.filter(t => t.active).length };
    });
}

function getDraft() {
  const r = conn().prepare('SELECT * FROM block_catalog_draft WHERE id = 1').get();
  return r ? { types: JSON.parse(r.types), basedOn: r.based_on, updatedAt: r.updated_at } : null;
}

/**
 * Catalogue public (jeu) : version en vigueur, types inactifs compris (reprise du bloc #35).
 * `format` 2 : champs de l'étape B (atténuation, gemReward). Sans format (client pas encore
 * rechargé, qui ignorerait ces champs) : projection pour lui — jamais de borne maximale (#22 : un
 * type atténué garde son poids normal chez ce client) et une gemme sans gemme est présentée comme
 * minerai (aucune gemme distribuée).
 */
function publicCatalog({ format = 1 } = {}) {
  const p = getPublished();
  if (format >= 2) return { version: p.version, format: 2, types: p.types };
  return { version: p.version, types: p.types.map(t => {
    const { fadeFrom, fadeWeight, gemReward, ...rest } = t;
    rest.maxDepth = null;
    if (t.category === 'gemme' && gemReward === false) rest.category = 'minerai';
    return rest;
  }) };
}

/** Identifiants présents dans au moins une version publiée (jamais supprimables). */
function publishedIds() {
  const ids = new Set();
  for (const r of conn().prepare('SELECT types FROM block_catalog_versions').all()) {
    for (const t of JSON.parse(r.types)) ids.add(t.id);
  }
  return ids;
}

// ── Validation ────────────────────────────────────────────────────────────────

const _int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Normalise un type saisi (types et longueurs) ; lève CatalogError si un champ est invalide. */
function normalizeType(input, { legacyIds = new Set(originTypes().map(t => t.id)) } = {}) {
  if (!input || typeof input !== 'object') throw new CatalogError(400, 'Type de bloc manquant.');
  const id = String(input.id ?? '').trim();
  const where = `« ${id || '?'} »`;
  if (!ID_RE.test(id)) throw new CatalogError(400, `Identifiant ${where} invalide : 2 à 40 caractères a-z, 0-9, _, commençant par une lettre.`);

  let names = null;
  if (input.names && typeof input.names === 'object') {
    names = {};
    for (const l of LANGS) {
      const v = String(input.names[l] ?? '').trim().slice(0, 40);
      if (/[<>]/.test(v)) throw new CatalogError(400, `${where} : nom ${l} invalide.`);
      if (v) names[l] = v;
    }
    if (!Object.keys(names).length) names = null;
  }
  if (!legacyIds.has(id) && !names?.fr) throw new CatalogError(400, `${where} : nom FR obligatoire pour un nouveau bloc.`);

  const category = String(input.category ?? '');
  if (!CATEGORIES.includes(category)) throw new CatalogError(400, `${where} : catégorie invalide (${CATEGORIES.join(', ')}).`);
  const rarity = String(input.rarity ?? '');
  if (!RARITIES.includes(rarity)) throw new CatalogError(400, `${where} : rareté invalide (${RARITIES.join(', ')}).`);
  const icon = String(input.icon ?? '').trim();
  if (!icon || [...icon].length > 4 || /[<>&"'\s]/.test(icon)) throw new CatalogError(400, `${where} : icône (emoji, 1 à 4 caractères) invalide.`);
  const image = input.image ? String(input.image).trim() : null;
  if (image && (!IMAGE_RE.test(image) || image.includes('..'))) throw new CatalogError(400, `${where} : image attendue sous /assets/… (.webp, .png ou .svg) ou /media/blocks/… /media/icons/… (création IA, atelier d'icônes).`);
  const color = String(input.color ?? '').trim();
  if (!COLOR_RE.test(color)) throw new CatalogError(400, `${where} : couleur invalide (#rrggbb ou linear-gradient(145deg,#…,#…)).`);
  const accent = String(input.accent ?? '').trim();
  if (!HEX_RE.test(accent)) throw new CatalogError(400, `${where} : couleur d'accent invalide (#rrggbb).`);

  const hpBase = Number(input.hpBase), reward = Number(input.reward), minDepth = Number(input.minDepth), weight = Number(input.weight);
  if (!_int(hpBase, 1, 1e6)) throw new CatalogError(400, `${where} : PV de base entier de 1 à 1 000 000.`);
  if (!_int(reward, 0, 1e9)) throw new CatalogError(400, `${where} : récompense entière de 0 à 1 000 000 000.`);
  if (!_int(minDepth, 1, 1e6)) throw new CatalogError(400, `${where} : profondeur minimale (dès X m) entière ≥ 1.`);
  if (!(Number.isFinite(weight) && weight > 0 && weight <= 1e6)) throw new CatalogError(400, `${where} : poids d'apparition > 0 requis (pour retirer un bloc, le désactiver).`);
  const _opt = v => (v === null || v === undefined || v === '' ? null : Number(v));
  if (_opt(input.maxDepth) !== null) {
    throw new CatalogError(400, `${where} : aucune profondeur maximale (un bloc débloqué reste possible à toute profondeur) — utilisez « atténué au-delà de ».`);
  }
  const maxDepth = null;
  const fadeFrom = _opt(input.fadeFrom);
  let fadeWeight = null;
  if (fadeFrom !== null) {
    if (!_int(fadeFrom, minDepth, 1e6)) throw new CatalogError(400, `${where} : « atténué au-delà de » entier ≥ profondeur minimale.`);
    fadeWeight = _opt(input.fadeWeight);
    if (!(Number.isFinite(fadeWeight) && fadeWeight > 0 && fadeWeight < weight)) {
      throw new CatalogError(400, `${where} : poids atténué > 0 et inférieur au poids (un bloc débloqué reste toujours possible).`);
    }
    fadeWeight = Math.round(fadeWeight * 1000) / 1000;
    if (!(fadeWeight > 0)) throw new CatalogError(400, `${where} : poids atténué trop petit (minimum 0,001).`);
  }
  const t = { id, names, category, icon, image, rarity, color, accent, hpBase, reward, minDepth, maxDepth,
    weight: Math.round(weight * 1000) / 1000, active: input.active !== false };
  // Champs de l'étape B présents seulement s'ils servent (écarts lisibles avec les versions précédentes)
  if (fadeFrom !== null) Object.assign(t, { fadeFrom, fadeWeight });
  if (category === 'gemme' && input.gemReward === false) t.gemReward = false;
  // Bloc festif (#103) : jamais dans le tirage ordinaire (toujours inactif) ; apparition décidée par le serveur
  if (input.festive === true) { t.festive = true; t.active = false; }
  return t;
}

/** Points de rupture : profondeurs où le pool change. */
function _breakpoints(types) {
  const cuts = new Set([1]);
  for (const t of types) {
    cuts.add(t.minDepth);
    if (t.fadeFrom != null) cuts.add(t.fadeFrom + 1);
  }
  return [...cuts].sort((a, b) => a - b);
}

/** Tirable à la profondeur d : actif et `dès minDepth` (aucune profondeur maximale, #22). */
const _available = (t, d) => t.active && d >= t.minDepth;
/** Poids à la profondeur d (atténuation éventuelle au-delà de `fadeFrom`). */
const weightAt = (t, d) => (t.fadeFrom != null && d > t.fadeFrom ? t.fadeWeight : t.weight);

/**
 * Valide un catalogue complet (brouillon avant publication).
 * @returns {{ errors: string[], warnings: string[], types: object[] }}
 */
function validateCatalog(rawTypes, { requiredIds = publishedIds() } = {}) {
  const errors = [], warnings = [];
  if (!Array.isArray(rawTypes) || !rawTypes.length) return { errors: ['Catalogue vide.'], warnings, types: [] };
  if (rawTypes.length > MAX_TYPES) errors.push(`Au plus ${MAX_TYPES} types de blocs.`);
  const types = [];
  const seen = new Set();
  for (const raw of rawTypes) {
    try {
      const lifted = liftLegacyBound(raw);
      if (lifted !== raw && lifted?.fadeFrom != null && raw.fadeFrom == null) {
        warnings.push(`« ${raw.id} » : ancienne borne de ${raw.maxDepth} m convertie en atténuation (poids ${lifted.fadeWeight}), aucune profondeur maximale.`);
      }
      const t = normalizeType(lifted);
      if (seen.has(t.id)) { errors.push(`Identifiant « ${t.id} » en double.`); continue; }
      seen.add(t.id);
      types.push(t);
    } catch (err) {
      if (!(err instanceof CatalogError)) throw err;
      errors.push(err.message);
    }
  }
  for (const id of requiredIds) {
    if (!seen.has(id)) errors.push(`« ${id} » est déjà publié (sauvegardes) : il ne peut pas être supprimé, seulement désactivé.`);
  }
  for (const d of _breakpoints(types)) {
    if (!types.some(t => _available(t, d))) errors.push(`Aucun bloc actif à ${d} m : chaque profondeur doit avoir au moins un bloc.`);
  }
  for (const t of types) {
    if (t.fadeFrom != null) warnings.push(`« ${t.id} » est atténué au-delà de ${t.fadeFrom} m (poids ${t.weight} → ${t.fadeWeight}).`);
    if (t.category === 'gemme' && t.gemReward === false) warnings.push(`« ${t.id} » : catégorie gemme sans gain de gemme (étape D / #20).`);
    if (!t.active) warnings.push(`« ${t.id} » est désactivé : il n'apparaît plus (les blocs en cours restent valides).`);
  }
  return { errors, warnings, types };
}

// ── Probabilités et simulation ────────────────────────────────────────────────

function _pool(types, depth, luckLevel) {
  const mult = 1 + Math.max(0, luckLevel) * LUCK_PER_LEVEL;
  return types.filter(t => _available(t, depth)).map(t => ({ t, w: weightAt(t, depth) * (BOOSTED.has(t.rarity) ? mult : 1) }));
}

/** Probabilités normalisées à une profondeur (Chance du joueur `luckLevel`). */
function odds(types, depth, luckLevel = 0) {
  const pool = _pool(types, depth, luckLevel);
  const total = pool.reduce((s, e) => s + e.w, 0);
  return pool.map(e => ({ id: e.t.id, p: total > 0 ? e.w / total : 0 }));
}

/** Générateur déterministe (mulberry32) : simulations reproductibles. */
function _rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simule `n` tirages par profondeur (même algorithme que le client) et compare aux probabilités
 * théoriques. Retourne, par profondeur : PV moyens, récompense moyenne et détail par type.
 */
function simulate(types, { depths = [1, 10, 25, 50, 100, 150, 250], n = 10000, luckLevel = 0, seed = 37, curve = null } = {}) {
  if (![10000, 100000].includes(n)) throw new CatalogError(400, 'Simulation : 10 000 ou 100 000 tirages.');
  if (!Array.isArray(depths) || !depths.length || depths.length > 12 || !depths.every(d => _int(d, 1, 1e6))) {
    throw new CatalogError(400, 'Simulation : 1 à 12 profondeurs entières ≥ 1.');
  }
  if (!_int(luckLevel, 0, 100)) throw new CatalogError(400, 'Simulation : niveau de Chance entier de 0 à 100.');
  const rand = _rng(seed);
  return depths.map(depth => {
    const pool = _pool(types, depth, luckLevel);
    const total = pool.reduce((s, e) => s + e.w, 0);
    const counts = new Map(pool.map(e => [e.t.id, 0]));
    for (let i = 0; i < n && total > 0; i++) {
      let r = rand() * total;
      let pick = pool[pool.length - 1].t;
      for (const e of pool) { r -= e.w; if (r <= 0) { pick = e.t; break; } }
      counts.set(pick.id, counts.get(pick.id) + 1);
    }
    const neutral = _pool(types, depth, 0);
    const neutralTotal = neutral.reduce((s, e) => s + e.w, 0);
    const hpScale = 1 + (depth - 1) * HP_SCALE_PER_M;
    const odds = neutral.map(e => ({ hpBase: e.t.hpBase, p: e.w / neutralTotal }));
    const hpOf = hpBase => (curve ? miningCurve.hpProposed(odds, hpBase, depth, 0, curve) : Math.ceil(hpBase * hpScale));   // #266
    return {
      depth,
      avgHp: neutralTotal > 0 ? neutral.reduce((s, e) => s + (e.w / neutralTotal) * hpOf(e.t.hpBase), 0) : 0,
      avgReward: total > 0 ? pool.reduce((s, e) => s + (e.w / total) * Math.ceil(e.t.reward * (1 + (depth - 1) * REWARD_SCALE_PER_M)), 0) : 0,
      types: pool.map(e => ({ id: e.t.id, rarity: e.t.rarity, p: e.w / total, observed: counts.get(e.t.id) / n }))
        .sort((a, b) => b.p - a.p),
    };
  });
}

/** Écarts brouillon ↔ version publiée, champ par champ (aperçu avant publication). */
function diff(fromTypes, toTypes) {
  const before = new Map(fromTypes.map(t => [t.id, t]));
  const changes = [];
  for (const t of toTypes) {
    const b = before.get(t.id);
    if (!b) { changes.push({ id: t.id, kind: 'added' }); continue; }
    const fields = Object.keys(t).filter(k => JSON.stringify(t[k] ?? null) !== JSON.stringify(b[k] ?? null))
      .map(k => ({ field: k, before: b[k] ?? null, after: t[k] ?? null }));
    if (fields.length) changes.push({ id: t.id, kind: 'changed', fields });
  }
  return changes;
}

// ── Anti-bot (#25) ────────────────────────────────────────────────────────────

/**
 * Segments de PV minimum sur toutes les versions publiées → budget de dégâts.
 * La part atténuée d'un type (au-delà de `fadeFrom`, ≈ 1 % des blocs) n'abaisse pas le minimum :
 * le budget suppose déjà que CHAQUE mètre est le bloc le plus faible, ce qu'un joueur honnête ne
 * peut pas approcher avec des blocs aussi rares ; sans cela, la terre meuble (3 PV) relâcherait
 * le budget de 8 à 3 PV à toutes les profondeurs.
 */
function minHpSegments() {
  const all = [];
  for (const r of conn().prepare('SELECT types FROM block_catalog_versions').all()) all.push(...JSON.parse(r.types).filter(t => t.active).map(liftLegacyBound));
  const cuts = _breakpoints(all);
  const segs = [];
  for (let i = 0; i < cuts.length; i++) {
    const from = cuts[i];
    const to = i + 1 < cuts.length ? cuts[i + 1] - 1 : Infinity;
    const avail = all.filter(t => _available(t, from) && !(t.fadeFrom != null && from > t.fadeFrom));
    if (!avail.length) continue;
    const hpBase = Math.min(...avail.map(t => t.hpBase));
    const last = segs[segs.length - 1];
    if (last && last.hpBase === hpBase && last.to === from - 1) last.to = to; else segs.push({ from, to, hpBase });
  }
  return segs;
}

function refreshAntibot() {
  // PV réels (#77) : catalogue intégré au jeu + toutes les versions publiées
  blockHp.setCatalogs(originTypes(), conn().prepare('SELECT version, types FROM block_catalog_versions').all()
    .map(r => ({ version: r.version, types: JSON.parse(r.types) })));
  return antibot.setMinHpSegments(minHpSegments());
}

// ── Brouillon, publication, retour arrière ────────────────────────────────────

function _saveDraft(types, basedOn) {
  conn().prepare(`INSERT INTO block_catalog_draft (id, types, based_on, updated_at) VALUES (1, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET types = excluded.types, based_on = excluded.based_on, updated_at = excluded.updated_at`)
    .run(JSON.stringify(types), basedOn);
}

/** Ajoute ou modifie un type dans le brouillon (créé depuis la version en vigueur si absent). */
function upsertDraftType(input) {
  const t = normalizeType(input);
  return conn().transaction(() => {
    const draft = getDraft() ?? { types: getPublished().types, basedOn: getPublished().version };
    const i = draft.types.findIndex(x => x.id === t.id);
    if (i < 0 && draft.types.length >= MAX_TYPES) throw new CatalogError(400, `Au plus ${MAX_TYPES} types de blocs.`);
    const before = i >= 0 ? draft.types[i] : null;
    if (i >= 0) draft.types[i] = t; else draft.types.push(t);
    _saveDraft(draft.types, draft.basedOn);
    _audit(i >= 0 ? 'draft_update' : 'draft_add', null, { id: t.id, changes: before ? diff([before], [t])[0]?.fields ?? [] : null });
    _dropIfClean();
    return t;
  })();
}

/**
 * Brouillon identique à la version en vigueur (même base, aucun écart) : supprimé, pour qu'il ne
 * soit pas présenté comme un changement en attente (recette du 02/11). Rend true s'il l'a été.
 */
function _dropIfClean() {
  const draft = getDraft();
  const current = getPublished();
  if (!draft || draft.basedOn !== current.version || draft.types.length !== current.types.length) return false;
  if (diff(current.types, draft.types).length) return false;
  conn().prepare('DELETE FROM block_catalog_draft WHERE id = 1').run();
  _audit('draft_clean', null, null);
  return true;
}

/**
 * Annule les modifications d'UN bloc publié : il reprend dans le brouillon son contenu de la
 * version en vigueur ; les autres blocs du brouillon ne bougent pas, rien n'est publié. Un bloc
 * jamais publié se retire avec removeDraftType. Rend { type, draftDropped }.
 */
function revertDraftType(id) {
  return conn().transaction(() => {
    const draft = getDraft();
    const pub = getPublished().types.find(t => t.id === id);
    if (!pub) throw new CatalogError(409, `« ${id} » n'est pas dans la version en vigueur : retirez-le du brouillon.`);
    const i = draft ? draft.types.findIndex(t => t.id === id) : -1;
    if (i < 0 || !diff([pub], [draft.types[i]]).length) throw new CatalogError(409, `« ${id} » n'a aucune modification dans le brouillon.`);
    const before = draft.types[i];
    draft.types[i] = pub;
    _saveDraft(draft.types, draft.basedOn);
    _audit('draft_revert', null, { id, changes: diff([before], [pub])[0]?.fields ?? [] });
    return { type: pub, draftDropped: _dropIfClean() };
  })();
}

/** Retire du brouillon un type jamais publié. */
function removeDraftType(id) {
  return conn().transaction(() => {
    if (publishedIds().has(id)) throw new CatalogError(409, `« ${id} » est déjà publié : désactivez-le au lieu de le supprimer.`);
    const draft = getDraft();
    if (!draft || !draft.types.some(t => t.id === id)) throw new CatalogError(404, 'Type absent du brouillon.');
    _saveDraft(draft.types.filter(t => t.id !== id), draft.basedOn);
    _audit('draft_remove', null, { id });
    _dropIfClean();
  })();
}

function discardDraft() {
  const r = conn().prepare('DELETE FROM block_catalog_draft WHERE id = 1').run();
  if (r.changes) _audit('draft_discard', null, null);
  return r.changes > 0;
}

/** Publication atomique du brouillon (refusée si invalide ou si la version a changé entre-temps). */
function publishDraft({ note, expectedBasedOn } = {}) {
  const result = conn().transaction(() => {
    const draft = getDraft();
    if (!draft) throw new CatalogError(409, 'Aucun brouillon à publier.');
    const current = getPublished();
    if (draft.basedOn !== current.version || (expectedBasedOn != null && expectedBasedOn !== current.version)) {
      throw new CatalogError(409, `Le brouillon part de la version ${draft.basedOn}, la version en vigueur est la ${current.version} : rechargez.`);
    }
    const v = validateCatalog(draft.types);
    if (v.errors.length) throw new CatalogError(400, 'Brouillon invalide.', v.errors);
    const changes = diff(current.types, v.types);
    if (!changes.length) throw new CatalogError(409, 'Aucun changement par rapport à la version en vigueur.');
    const version = current.version + 1;
    conn().prepare("INSERT INTO block_catalog_versions (version, types, source, note, from_version) VALUES (?, ?, 'publish', ?, ?)")
      .run(version, JSON.stringify(v.types), String(note ?? '').trim().slice(0, 300) || null, current.version);
    conn().prepare('DELETE FROM block_catalog_draft WHERE id = 1').run();
    _audit('publish', version, { changes });
    return { version, changes, warnings: v.warnings };
  })();
  _invalidate();
  refreshAntibot();
  return result;
}

/**
 * Retour arrière : publie une NOUVELLE version reprenant le contenu d'une version antérieure.
 * Les types ajoutés depuis sont conservés mais désactivés (sauvegardes compatibles).
 */
function rollbackTo(target, { note } = {}) {
  const result = conn().transaction(() => {
    const old = getVersion(target);
    if (!old) throw new CatalogError(404, 'Version introuvable.');
    const current = getPublished();
    if (old.version === current.version) throw new CatalogError(409, 'Cette version est déjà en vigueur.');
    const ids = new Set(old.types.map(t => t.id));
    const types = [...old.types, ...current.types.filter(t => !ids.has(t.id)).map(t => ({ ...t, active: false }))];
    const v = validateCatalog(types);
    if (v.errors.length) throw new CatalogError(400, 'Retour arrière impossible.', v.errors);
    const version = current.version + 1;
    conn().prepare("INSERT INTO block_catalog_versions (version, types, source, note, from_version) VALUES (?, ?, 'rollback', ?, ?)")
      .run(version, JSON.stringify(v.types), String(note ?? '').trim().slice(0, 300) || `Retour à la version ${old.version}`, old.version);
    _audit('rollback', version, { to: old.version, changes: diff(current.types, v.types) });
    return { version, restored: old.version };
  })();
  _invalidate();
  refreshAntibot();
  return result;
}

function listAudit(limit = 100) {
  return conn().prepare('SELECT * FROM block_catalog_audit ORDER BY id DESC LIMIT ?').all(limit)
    .map(a => ({ ...a, details: a.details ? JSON.parse(a.details) : null }));
}

/** Vue admin : version en vigueur, brouillon validé, écarts, versions, segments anti-bot. */
function buildAdminView() {
  const published = getPublished();
  const draft = getDraft();
  const validation = draft ? validateCatalog(draft.types) : null;
  const changes = draft ? diff(published.types, validation.types) : [];
  // Brouillon identique à la version en vigueur (ex. valeur remise à la main avant ce correctif) :
  // présenté comme « aucun brouillon », sans écriture lors d'une simple consultation.
  const pending = draft && (changes.length || draft.basedOn !== published.version || draft.types.length !== published.types.length);
  return {
    published,
    draft: pending ? { ...draft, errors: validation.errors, warnings: validation.warnings, changes } : null,
    publishedIds: [...publishedIds()],
    legacyIds: originTypes().map(t => t.id),
    versions: listVersions(),
    antibotSegments: antibot.getMinHpSegments().map(s => ({ ...s, to: s.to === Infinity ? null : s.to })),
    categories: CATEGORIES,
    rarities: RARITIES,
  };
}

module.exports = {
  CatalogError, CATEGORIES, RARITIES, LANGS,
  init, originTypes, liftLegacyBound, getPublished, readPublished, getVersion, getDraft, listVersions, publicCatalog, publishedIds,
  STEP_B_TYPES, SURFACE_FADE, CONTENT_MIGRATIONS,
  normalizeType, validateCatalog, odds, weightAt, simulate, diff, minHpSegments, refreshAntibot,
  CHOSEN_IMAGES_167, publishChosenImages, publishPreparedImages,
  upsertDraftType, revertDraftType, removeDraftType, discardDraft, publishDraft, rollbackTo, listAudit, buildAdminView,
};
