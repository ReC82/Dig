'use strict';
/**
 * creatureExplore.js — Exploration des créatures écloses (#158, préparation pour la recette du propriétaire).
 *
 * GO de préparation du propriétaire du 21/12/2026 (ticket #158, dépendance #157) :
 *   - une créature éclose part explorer une ZONE pendant une durée configurable (30 min pour la recette), calculée par le
 *     serveur (hors ligne compris) : départ → exploration → retour → butin à récupérer ;
 *   - butin = ressources HORS MINE seulement (bois ; décision ferme du 25/12/2026 : jamais pierre, charbon, minerais ni
 *     aucune ressource obtenable au minage), quantités modestes et réglables ; jamais de pièces, de rang, d'œuf ni de gemme ;
 *   - stamina réglable : coût au départ, récupération lente à la maison, AUCUNE pénalité d'absence (rien ne baisse quand le
 *     joueur ne vient pas) ;
 *   - une seule exploration à la fois par créature (index unique), départ et récupération atomiques et idempotents (clé de
 *     requête, journal `creature_ops` en ajout seul) : aucun double butin après F5, double clic ou second appareil ;
 *   - recette répétable : remise à zéro ciblée depuis le panel (rien n'est supprimé) ;
 *   - BUTIN DE RECETTE ISOLÉ : une créature de recette (marquée test, #157) rapporte un butin inscrit dans un registre à part
 *     (`creature_explore_loot`, test = 1) — JAMAIS crédité dans l'inventaire réel (ni revente, ni monuments, ni village) :
 *     aucun effet économique, l'inventaire réel est préservé ;
 *   - ACTIVATION : l'exploration de recette reste FERMÉE (réglage `test.enabled` OFF) tant que le propriétaire n'a pas confirmé
 *     l'éclosion (#157) ; l'ouvrir exige « GO » + une note dans le panel. Éclosion validée le 24/12 : ouverte une fois par la
 *     décision `issue158-explore-test-open-2026-12-24` (applyOwnerDecisions).
 *   - EXPÉDITIONS PUBLIQUES (GO conditionnel du 25/12/2026, commentaire 8075943383) : 2 h, ⚡40, +20/h, toute créature réelle
 *     éclose hors recette (Niviko compris depuis #229) ; butin réel crédité UNE fois dans l'inventaire
 *     (transition away → claimed conditionnelle + index unique exploration × objet). Ouvertes par la décision unique
 *     `issue158-public-open-2026-12-25` ; interrupteur d'urgence `normal.enabled` dans le panel (OFF : plus de départ, un butin
 *     déjà en route reste récupérable).
 *   - BUTINS NATURELS SELON LE RÉGIME (#170) : catalogue et tirage dans creatureForage.js. Recette : mode `test`, jamais crédité.
 *     Public : mode `normal`, crédité une fois dans l'inventaire réel, FERMÉ jusqu'à openPublicForage() (décision conjointe
 *     #170/#171/#172). Jamais dans une sortie d'un monde exclusif.
 *   - MONDES EXCLUSIFS (#229) : une espèce événementielle fait tout ce que font les autres ET atteint les lieux de son monde (creatureWorlds.js).
 *     C'est le lieu choisi, jamais l'espèce, qui décide de la nature de la sortie.
 *   - LIEUX DÉCOUVERTS (#188) : une aventure (adventures.js) est une ligne `kind = 'adventure'` de la même table, donc soumise aux mêmes règles
 *     (une sortie à la fois, stamina, camp, grottes, récupération unique). Les lieux découverts s'ajoutent aux destinations du compte.
 *   - RÉCOLTE LONGUE (#281) : départ ordinaire avec une carriole (sawmill.js). `rounds` récoltes ordinaires tirées à la suite, chacune avec ses propres bonus de
 *     sacoche et de niveau ; UN seul jet de graine, une seule chance de trouvaille rare, un seul retour compté pour la garantie. Jamais un multiplicateur.
 *   - RÉCOLTE DE 30 MIN (#205, 27/12/2026) : bois garanti dans tous les lieux et un matériau de construction par sortie réelle (DEFAULT_HARVEST).
 */

const crypto   = require('crypto');
const db       = require('./db');
const viewCache = require('./viewCache');
const monuments = require('./monuments');
const forage    = require('./creatureForage');
const { PLACES, UNKNOWN } = require('./adventureData');
const worlds    = require('./creatureWorlds');
const weather   = require('./climateEffects');   // #283

const conn = () => db.getDb();
const HOUR = 3_600_000, MIN = 60_000;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZONE_RE = /^[a-z][a-z0-9_]{1,31}$/;
const LANGS = ['fr', 'en', 'nl', 'es'];
const N = (fr, en, nl, es) => ({ fr, en, nl, es });
// ÉTIQUETTES du trajet (#186) : « en chemin », « explore » autour de la mi-parcours (45–55 %), « sur le retour », puis
// « rentrée ». Aucune incidence sur la durée, le butin ou la stamina, ni sur la place du Digling : la scène montre un
// aller-retour continu, demi-tour à 50 % du temps. Envoyées au client (`trip`) pour partager les mêmes bornes.
const PHASE_DEPART = 0.45, PHASE_RETURN = 0.55;

class ExploreError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

/** Ressource NON minière apportée par l'exploration (catalogue commun des ressources #136/#142, source « exploration »). */
const WOOD = { id: 'bois', icon: '🪵', rarity: 'commun', color: '#9a6b3f', category: 'resource', image: '/assets/creatures/resources/v1/bois-128.webp',   // icône IA #158 (25/12)
  names: N('Bois', 'Wood', 'Hout', 'Madera'),
  descriptions: N('Bûches rapportées de la lisière des bois par tes créatures.', 'Logs brought back from the woodland edge by your creatures.',
    'Houtblokken die je wezens van de bosrand meebrengen.', 'Troncos que tus criaturas traen del linde del bosque.') };

/**
 * #158 — DÉCISION FERME du propriétaire du 25/12/2026 (commentaire 8068279053) : aucun Digling ne rapporte une ressource
 * déjà obtenable au minage (pierre, charbon, minerais, gemmes… = `monuments.materials()`, source « mining ») — les runes
 * ciblent déjà les matériaux. Les explorations ne rapportent que des ressources EXCLUSIVES hors mine (bois ; Glace antique
 * et Éclat d'étoile de Noël de Niviko #168). Garde-fous : refus à l'enregistrement d'une zone (`mining_item`), et filtrage
 * à la lecture des réglages (une ancienne configuration enregistrée ne peut ni tirer ni afficher une ressource minière ;
 * une zone sans récompense autorisée disparaît). « Vieille carrière » (pierre + charbon) retirée. Les explorations déjà
 * engagées gardent leur butin figé au départ (rien de rétroactif ; butin de recette toujours isolé, non crédité).
 */
const LISIERE_TEXT = N('Des sous-bois calmes où ramasser du bois mort.', 'Quiet undergrowth to gather dead wood.',
  'Rustig kreupelhout om dood hout te verzamelen.', 'Sotobosque tranquilo para recoger leña.');

/**
 * Zones proposées (barème raisonnable et réversible, #139) — quantités par exploration, tirées au départ (uniforme entier
 * min–max, inclus). Ordre de grandeur : une exploration de 30 min ≈ ce que rapportent quelques minutes de minage à la main ;
 * le butin de recette n'est de toute façon jamais crédité.
 */
const DEFAULT_ZONES = [
  { id: 'lisiere', status: 'active', order: 1, icon: '🌲', image: '/assets/creatures/zones/v1/lisiere-640.webp', thumb: '/assets/creatures/zones/v1/lisiere-320.webp',
    names: N('Lisière des bois', 'Woodland edge', 'Bosrand', 'Linde del bosque'),
    descriptions: LISIERE_TEXT,
    rewards: [{ item: 'bois', min: 3, max: 6 }] },
];
/** Quantités de bois de la Lisière pour une sortie de 2 h (#158, 25/12) : 4–8 (≈ 6 en moyenne), au lieu de 3–6 (recette 30 min). */
const LISIERE_PUBLIC_REWARDS = [{ item: 'bois', min: 4, max: 8 }];

/**
 * #205 (demande du propriétaire du 27/12/2026) — récolte des sorties RÉELLES : bois GARANTI dans tous les lieux (Niviko compris, en plus de
 * sa ressource) et UN matériau de construction courant par sortie ordinaire. Exception ciblée à la règle « rien de minable » (#158) :
 * liste fermée BUILD_ITEMS, jamais charbon, minerai, gemme, fragment ni objet fabriqué ; jamais pour Niviko ni pour la recette isolée.
 * `activeAt` est écrit par la décision `issue205-…` ; avant elle, les anciennes tables s'appliquent. `build.enabled` : arrêt d'urgence.
 */
const BUILD_ITEMS = new Set(['pierre', 'gres', 'argile', 'granite']);
const DEFAULT_HARVEST = {
  activeAt: null, wood: { min: 2, max: 4 }, givreWood: { min: 1, max: 2 },
  build: { enabled: true, chancePct: 100, tables: {
    lisiere: [{ item: 'pierre', min: 1, max: 2 }, { item: 'granite', min: 1, max: 2 }],
    rives_lac: [{ item: 'argile', min: 1, max: 2 }, { item: 'gres', min: 1, max: 2 }],
    ...Object.fromEntries(PLACES.map(p => [p.id, p.build])),   // #188
  } },
};
/** Version du barème figée dans chaque départ (params.rev) : 1 = sorties d'avant #205 (champ absent), 2 = avant les tables par lieu (#253). */
const HARVEST_REV = 3;

/**
 * Réglages. `test` : recette du propriétaire (créature de recette #157) — durée 30 min, coût 30 stamina sur 100, récupération
 * 60 / h (≈ 30 min de repos pour repartir : recette répétable dans la soirée). `normal` : PROPOSITION inactive pour
 * l'exploration publique future (4 h, 40 stamina, 10 / h ≈ 4 h de repos) — non branchée tant que le propriétaire n'a pas
 * décidé l'ouverture publique après la recette.
 */
const DEFAULT_SETTINGS = {
  test: { enabled: false, durationMinutes: 30, staminaCost: 30, staminaRegenPerHour: 60 },
  // #158 — expéditions PUBLIQUES (GO conditionnel du propriétaire du 25/12/2026, commentaire 8075943383 : 2 h validées).
  // Barème raisonnable et réversible (#139) : ⚡40 sur 100, +20/h au repos (≈ 2 h de repos après 2 h de sortie). Fermées par
  // défaut ; ouvertes une fois par la décision `issue158-public-open-2026-12-25` (interrupteur d'urgence dans le panel).
  normal: { enabled: false, durationMinutes: 120, staminaCost: 40, staminaRegenPerHour: 20 },
  zones: DEFAULT_ZONES,
  // #168/#229 — un groupe par monde exclusif (creatureWorlds.js) : durée, stamina, quota par compte et par jour de Bruxelles. `enabled` = interrupteur
  // d'urgence (OFF : plus de départ ; un butin déjà en route reste récupérable, rien n'est retiré). Repos : celui de tous les Diglings (`normal`).
  ...Object.fromEntries(worlds.WORLDS.map(w => [w.id, { ...w.defaults, speciesId: w.speciesId }])),
  harvest: DEFAULT_HARVEST,   // #205 — bois garanti et matériau de construction
  forage: forage.DEFAULT_FORAGE,   // #170 — butins naturels selon le régime : recette, et barème public (fermé)
};

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS creature_explore_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS creature_explorations (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid          TEXT    NOT NULL UNIQUE,
      user_id       INTEGER NOT NULL,
      creature_uuid TEXT    NOT NULL,
      test          INTEGER NOT NULL DEFAULT 0,
      zone_id       TEXT    NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'away' CHECK (status IN ('away', 'claimed', 'cancelled')),
      started_ms    INTEGER NOT NULL,
      ends_ms       INTEGER NOT NULL,
      stamina_cost  INTEGER NOT NULL,
      loot          TEXT    NOT NULL,
      params        TEXT    NOT NULL,
      claimed_ms    INTEGER,
      cancelled_by  TEXT,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_expl_one ON creature_explorations (creature_uuid) WHERE status = 'away';
    CREATE INDEX IF NOT EXISTS idx_creature_expl_user ON creature_explorations (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_creature_expl_no_delete BEFORE DELETE ON creature_explorations
      BEGIN SELECT RAISE(ABORT, 'Explorations en ajout seul (#158)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_expl_frozen BEFORE UPDATE OF uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params ON creature_explorations
      BEGIN SELECT RAISE(ABORT, 'Exploration figée au départ (#158)'); END;
    CREATE TABLE IF NOT EXISTS creature_explore_loot (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id        INTEGER NOT NULL,
      exploration_id INTEGER NOT NULL,
      item           TEXT    NOT NULL,
      qty            INTEGER NOT NULL CHECK (qty > 0),
      test           INTEGER NOT NULL,
      credited       INTEGER NOT NULL DEFAULT 0,
      created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_expl_loot ON creature_explore_loot (exploration_id, item);
    CREATE TRIGGER IF NOT EXISTS trg_creature_expl_loot_no_update BEFORE UPDATE ON creature_explore_loot
      BEGIN SELECT RAISE(ABORT, 'Butin d''exploration en ajout seul (#158)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_creature_expl_loot_no_delete BEFORE DELETE ON creature_explore_loot
      BEGIN SELECT RAISE(ABORT, 'Butin d''exploration en ajout seul (#158)'); END;
  `);
  // Stamina : instant à partir duquel la récupération court (ajout de colonne, idempotent ; null = « maintenant »)
  if (!conn().prepare('PRAGMA table_info(creatures)').all().some(c => c.name === 'stamina_ms')) conn().exec('ALTER TABLE creatures ADD COLUMN stamina_ms INTEGER');
  // #188 : nature de la sortie, et un lieu inconnu réservé par une seule aventure à la fois pour un compte
  if (!conn().prepare('PRAGMA table_info(creature_explorations)').all().some(c => c.name === 'kind')) conn().exec("ALTER TABLE creature_explorations ADD COLUMN kind TEXT NOT NULL DEFAULT 'expedition'");
  // #227 : graine garantie remise au retour (le butin tiré au départ reste figé, à part) et série de retours sans graine, par compte
  if (!conn().prepare('PRAGMA table_info(creature_explorations)').all().some(c => c.name === 'seed_gift')) conn().exec('ALTER TABLE creature_explorations ADD COLUMN seed_gift TEXT');
  conn().exec(`CREATE TABLE IF NOT EXISTS creature_seed_streaks (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    streak     INTEGER NOT NULL CHECK (streak >= 0),
    given      INTEGER NOT NULL DEFAULT 0,
    updated_ms INTEGER NOT NULL
  )`);
  conn().exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_creature_expl_reserved ON creature_explorations (user_id, zone_id) WHERE status = 'away' AND kind = 'adventure'");
  conn().prepare('INSERT OR IGNORE INTO creature_explore_settings (id, data, updated_by) VALUES (1, ?, ?)').run(JSON.stringify(DEFAULT_SETTINGS), 'réglages initiaux #158');
  try { monuments.registerResourceSource('exploration', () => [WOOD]); } catch (_) { /* déjà enregistrée */ }
  for (const w of worlds.WORLDS) try { monuments.registerResourceSource(w.resourceSource, () => w.resources); } catch (_) { /* déjà enregistrée */ }   // #168
  try { monuments.registerResourceSource('nature', _circulatingNatural); } catch (_) { /* déjà enregistrée */ }   // #170
  require('./resourceOrigins').register('expedition', 'expedition', producedItems);   // #226
  require('./tripHistory').init();   // #259
  require('./climate').init();   // #279 : l'état malade est lu à chaque départ
}

/**
 * #170 — ressources naturelles au catalogue commun : aucune avant l'ouverture publique ; ensuite toutes, et un OFF d'urgence ne
 * masque jamais ce qu'un joueur possède. Lecture directe du réglage (settings() relit lui-même le catalogue).
 */
function _circulatingNatural() {
  const p = _json(conn().prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, {}).forage?.public;
  return p?.openedAt ? forage.RESOURCES : [];
}

/**
 * #226 — identifiants qu'une expédition ou une aventure peut rapporter : lieux, hiver, bois, matériau de construction et butins naturels des
 * réglages en cours. Les butins naturels d'origine restent comptés si le panel les retire : le stock d'un joueur garde sa provenance.
 */
function producedItems() {
  const s = settings(), ids = new Set([WOOD.id, ...worlds.RESOURCE_IDS]);
  const add = tables => { for (const list of Object.values(tables)) for (const e of list) ids.add(e.item); };
  for (const z of s.zones) for (const r of z.rewards) ids.add(r.item);
  if (s.harvest.activeAt && s.harvest.build.enabled) add(s.harvest.build.tables);
  add(forage.DEFAULT_PUBLIC.tables); add(s.forage.public.tables);
  return ids;
}

const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
function _audit(action, details, actor) {
  try { conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, details == null ? null : JSON.stringify(details), actor ?? null); }
  catch (_) { /* table du module créatures absente (bases de test partielles) */ }
}

// ── Réglages ───────────────────────────────────────────────────────────────────

const settings = () => viewCache.once('explore.settings', _readSettings);   // #252
function _readSettings() {
  const r = conn().prepare('SELECT * FROM creature_explore_settings WHERE id = 1').get();
  const d = _json(r?.data, {});
  return {
    test: { ...DEFAULT_SETTINGS.test, ...(d.test ?? {}) },
    normal: { ...DEFAULT_SETTINGS.normal, ...(d.normal ?? {}) },
    ...Object.fromEntries(worlds.WORLDS.map(w => {
      const { staminaRegenPerHour: _old, ...g } = { ...DEFAULT_SETTINGS[w.id], ...(d[w.id] ?? {}) };   // repos propre à Niviko avant #229
      return [w.id, { ...g, speciesId: w.speciesId, zones: w.zones }];
    })),
    forage: forage.normalize(d.forage),
    harvest: { ...DEFAULT_HARVEST, ...(d.harvest ?? {}), build: { ...DEFAULT_HARVEST.build, ...(d.harvest?.build ?? {}),
      tables: { ...DEFAULT_HARVEST.build.tables, ...(d.harvest?.build?.tables ?? {}) } } },   // un lieu absent de l'ancien réglage garde son défaut (#188)
    zones: _sanitizeZones(Array.isArray(d.zones) && d.zones.length ? d.zones : DEFAULT_ZONES),
    updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null,
  };
}

/** Objets que l'exploration peut rapporter : matériaux de minage publiés + ressources enregistrées (bois). */
const _knownItem = id => { try { return monuments.resources().has(id); } catch (_) { return false; } };
/** Ressource du minage (catalogue des blocs) : jamais rapportée par un Digling (#158, décision du 25/12/2026). */
// Inconnu = refusé ; catalogue des blocs illisible : seules les ressources hors mine de ce module restent admises (bois, #168).
const _OWN_NON_MINING = new Set([WOOD.id, ...worlds.RESOURCE_IDS]);
function _isMiningItem(id) {
  try {
    if (monuments.materials().has(id)) return true;
    if (forage.isNatural(id)) return false;   // #170
    const r = monuments.resources().get(id);
    if (r?.source === 'lithomancy') return true;   // #183 : pierre d'affinité = fabrication seulement
    return r ? r.source === 'mining' : true;
  } catch (_) { return !_OWN_NON_MINING.has(id); }
}

/** Filtre de lecture : retire toute récompense minière ; une zone sans récompense autorisée (> 0) est retirée. */
function _sanitizeZones(list) {
  const out = [];
  for (const z of list) {
    if (!z || !Array.isArray(z.rewards)) continue;
    const rewards = z.rewards.filter(r => r && !_isMiningItem(String(r.item ?? '')));
    if (!rewards.some(r => Number(r.max) > 0)) continue;
    out.push(rewards.length === z.rewards.length ? z : { ...z, rewards });
  }
  return out;
}

function _checkZones(list, old) {
  if (!Array.isArray(list) || !list.length || list.length > 12) throw new ExploreError(400, 'Zones : 1 à 12 zones.', 'bad_zones');
  const seen = new Set();
  return list.map(z => {
    if (!z || typeof z !== 'object') throw new ExploreError(400, 'Zone invalide.', 'bad_zones');
    const id = String(z.id ?? '');
    if (!ZONE_RE.test(id) || seen.has(id)) throw new ExploreError(400, `Zone : identifiant invalide ou en double (${id}).`, 'bad_zones');
    seen.add(id);
    const prev = old.find(x => x.id === id) ?? {};
    const names = {}, descriptions = {};
    for (const l of LANGS) {
      const n = String(z.names?.[l] ?? prev.names?.[l] ?? '').trim(), d = String(z.descriptions?.[l] ?? prev.descriptions?.[l] ?? '').trim();
      if (n.length > 40 || d.length > 200) throw new ExploreError(400, `Zone ${id} : texte ${l} trop long.`, 'bad_text');
      if (n) names[l] = n; if (d) descriptions[l] = d;
    }
    if (!names.fr) throw new ExploreError(400, `Zone ${id} : nom français obligatoire.`, 'bad_text');
    const status = z.status ?? prev.status ?? 'active';
    if (!['active', 'hidden'].includes(status)) throw new ExploreError(400, `Zone ${id} : statut active ou hidden.`, 'bad_zones');
    const rewards = Array.isArray(z.rewards) ? z.rewards : prev.rewards ?? [];
    if (!rewards.length || rewards.length > 4) throw new ExploreError(400, `Zone ${id} : 1 à 4 récompenses.`, 'bad_rewards');
    const items = new Set();
    const rw = rewards.map(r => {
      const item = String(r?.item ?? '');
      if (forage.isNatural(item)) throw new ExploreError(400, `Zone ${id} : ${item} est un butin naturel : il se règle dans « Butins naturels », selon le régime.`, 'recipe_only');   // #170
      if (!_knownItem(item) || items.has(item)) throw new ExploreError(400, `Zone ${id} : matériau inconnu ou en double (${item}).`, 'bad_material');
      if (_isMiningItem(item)) throw new ExploreError(400, `Zone ${id} : ${item} s'obtient au minage ou par fabrication — les Diglings ne rapportent que des ressources hors mine.`, 'mining_item');   // #158 (25/12)
      if (worlds.RESOURCE_IDS.has(item)) throw new ExploreError(400, `Zone ${id} : ${item} est exclusif au monde d'un Digling événementiel.`, 'exclusive_item');   // #168
      items.add(item);
      const min = Number(r.min), max = Number(r.max);
      // Quantités MODESTES (ticket) : 0 à 50 par exploration, jamais de pièces / gemmes / œufs (seuls des matériaux sont acceptés)
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max > 50 || min > max) throw new ExploreError(400, `Zone ${id} : quantités entières 0 ≤ min ≤ max ≤ 50 (${item}).`, 'bad_rewards');
      return { item, min, max };
    });
    if (!rw.some(r => r.max > 0)) throw new ExploreError(400, `Zone ${id} : au moins une récompense > 0.`, 'bad_rewards');
    const order = Number.isSafeInteger(Number(z.order ?? prev.order)) ? Number(z.order ?? prev.order) : 99;
    const icon = String(z.icon ?? prev.icon ?? '🧭').slice(0, 8);
    const img = v => (v == null || v === '' ? null : /^\/(assets|media)\/[A-Za-z0-9/_.-]{1,160}$/.test(String(v)) ? String(v) : (() => { throw new ExploreError(400, `Zone ${id} : image locale (/assets/… ou /media/…).`, 'bad_image'); })());
    return { id, status, order, icon, image: img(z.image !== undefined ? z.image : prev.image), thumb: img(z.thumb !== undefined ? z.thumb : prev.thumb), names, descriptions, rewards: rw };
  }).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** #205 — saisie du panel pour la récolte : bois toujours ≥ 1 (garanti), matériaux de la liste fermée seulement. */
function _checkHarvest(input, before, zoneIds) {
  const bad = (m, code = 'bad_setting') => { throw new ExploreError(400, m, code); };
  const int = (v, min, max, label) => { const n = Number(v); if (v == null || v === '' || !Number.isSafeInteger(n) || n < min || n > max) bad(`${label} : entier entre ${min} et ${max}.`); return n; };
  const range = (r, label) => { const x = { min: int(r?.min, 1, 20, `${label} min`), max: int(r?.max, 1, 20, `${label} max`) }; if (x.min > x.max) bad(`${label} : min ≤ max.`); return x; };
  const next = { ...before, build: { ...before.build } };
  if (input.wood !== undefined) next.wood = range(input.wood, 'Bois garanti');
  if (input.givreWood !== undefined) next.givreWood = range(input.givreWood, 'Bois de Niviko');
  const b = input.build;
  if (b === undefined) return next;
  if (!b || typeof b !== 'object' || Array.isArray(b)) bad('Matériaux de construction : réglages invalides.');
  if (b.enabled !== undefined) next.build.enabled = b.enabled === true;
  if (b.chancePct !== undefined) next.build.chancePct = int(b.chancePct, 0, 100, 'Chance de matériau (%)');
  if (b.tables !== undefined) {
    if (!b.tables || typeof b.tables !== 'object' || Array.isArray(b.tables)) bad('Matériaux de construction : objet { lieu: [entrées] }.');
    next.build.tables = Object.fromEntries(Object.entries(b.tables).map(([z, list]) => {
      if (!zoneIds.has(z)) bad(`Matériaux de construction : lieu inconnu (${z}).`, 'bad_zones');
      if (!Array.isArray(list)) bad(`Matériaux de construction ${z} : liste attendue.`);
      const seen = new Set();
      return [z, list.map(e => {
        const item = String(e?.item ?? '');
        if (!BUILD_ITEMS.has(item) || seen.has(item)) bad(`Matériaux de construction ${z} : ${item || '?'} refusé (seulement ${[...BUILD_ITEMS].join(', ')}, sans doublon).`, 'bad_material');
        seen.add(item);
        return { item, ...range(e, `${z}/${item}`) };
      })];
    }));
  }
  return next;
}

/**
 * Réglages du panel. Ouvrir l'exploration de RECETTE exige « GO » + une note (confirmation de l'éclosion par le propriétaire,
 * ticket #158 : « ne pas activer exploration même test avant GO éclosion »). Une exploration en cours garde ses paramètres
 * (figés au départ).
 */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const before = settings();
  const next = { test: { ...before.test }, normal: { ...before.normal }, ...Object.fromEntries(worlds.WORLDS.map(w => [w.id, { ...before[w.id] }])), forage: before.forage, harvest: before.harvest, zones: before.zones };
  const num = (obj, k, src, min, max) => {
    if (src?.[k] === undefined) return;
    const v = Number(src[k]);
    if (!Number.isSafeInteger(v) || v < min || v > max) throw new ExploreError(400, `${k} : entier entre ${min} et ${max}.`, 'bad_setting');
    obj[k] = v;
  };
  const grp = (v, label) => { if (v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v))) throw new ExploreError(400, `${label} : réglages invalides.`, 'bad_setting'); return v; };
  const t = grp(input.test, 'Recette'), n = grp(input.normal, 'Barème normal');
  if (t) {
    num(next.test, 'durationMinutes', t, 1, 24 * 60);
    num(next.test, 'staminaCost', t, 0, 1000);
    num(next.test, 'staminaRegenPerHour', t, 1, 10_000);
    if (t.enabled !== undefined) next.test.enabled = t.enabled === true;
  }
  if (n) {
    num(next.normal, 'durationMinutes', n, 5, 7 * 24 * 60);
    num(next.normal, 'staminaCost', n, 0, 1000);
    num(next.normal, 'staminaRegenPerHour', n, 1, 10_000);
    if (n.enabled !== undefined) next.normal.enabled = n.enabled === true;
  }
  for (const w of worlds.WORLDS) {   // #168/#229 — barème réversible d'un monde exclusif (espèce, zones et ressources fixes, non réglables)
    const g = grp(input[w.id], w.names.fr);
    if (!g) continue;
    num(next[w.id], 'durationMinutes', g, 1, 24 * 60);
    num(next[w.id], 'staminaCost', g, 0, 1000);
    num(next[w.id], 'dailyMax', g, 0, 20);
    if (g.enabled !== undefined) next[w.id].enabled = g.enabled === true;
  }
  const fo = grp(input.forage, 'Butins naturels');
  if (fo) next.forage = forage.check(fo, before.forage, (message, code) => { throw new ExploreError(400, message, code); });
  if (input.zones !== undefined) next.zones = _checkZones(input.zones, before.zones);
  const hv = grp(input.harvest, 'Récolte');
  if (hv) next.harvest = _checkHarvest(hv, before.harvest, new Set([...next.zones, ...forage.TEST_ZONES, ...PLACES].map(z => z.id)));
  const note = String(input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (next.test.enabled && !before.test.enabled) {
    if (input.go !== 'GO') throw new ExploreError(400, 'Exploration de recette : tape « GO » (après la confirmation de l\'éclosion par le propriétaire).', 'go_required');
    if (note.length < 3) throw new ExploreError(400, 'Exploration de recette : note obligatoire (référence de la confirmation du propriétaire).', 'note_required');
  }
  if (next.normal.enabled && !before.normal.enabled) {   // #158 : ouverture publique = « GO » + note (autorisation du propriétaire)
    if (input.go !== 'GO') throw new ExploreError(400, 'Expéditions publiques : tape « GO » (autorisation du propriétaire).', 'go_required');
    if (note.length < 3) throw new ExploreError(400, 'Expéditions publiques : note obligatoire (référence de l\'autorisation du propriétaire).', 'note_required');
  }
  const changes = {};
  for (const g of ['test', 'normal', ...worlds.WORLDS.map(w => w.id), 'forage', 'harvest']) for (const k of Object.keys(next[g])) {
    if (k === 'zones') continue;
    if (JSON.stringify(next[g][k]) !== JSON.stringify(before[g][k])) changes[`${g}.${k}`] = { from: before[g][k], to: next[g][k] };
  }
  if (JSON.stringify(next.zones) !== JSON.stringify(before.zones)) changes.zones = { from: before.zones.map(z => z.id), to: next.zones.map(z => ({ id: z.id, status: z.status, rewards: z.rewards })) };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      const stored = Object.fromEntries(worlds.WORLDS.map(w => { const { zones: _z, ...g } = next[w.id]; return [w.id, g]; }));
      conn().prepare("UPDATE creature_explore_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify({ ...next, ...stored }), actor);
      _audit('explore_settings', { ...changes, ...(note ? { note } : {}) }, actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Stamina (calcul pur) ───────────────────────────────────────────────────────

/**
 * Stamina effective à `nowMs` : la valeur stockée + la récupération depuis `staminaMs` (jamais avant : pendant une
 * exploration, `staminaMs` = heure du retour), plafonnée au maximum. Aucune baisse avec le temps : l'absence du joueur ne
 * coûte rien. Rend aussi l'instant d'ancrage pour ne perdre aucune fraction de récupération.
 */
function staminaAt({ stamina, staminaMax, staminaMs }, regenPerHour, nowMs) {
  const max = Math.max(0, Number(staminaMax) || 0);
  const cur = Math.max(0, Math.min(max, Number(stamina) || 0));
  const from = staminaMs == null ? nowMs : Number(staminaMs);
  if (cur >= max || !(regenPerHour > 0) || nowMs <= from) return { value: cur, anchorMs: cur >= max ? Math.max(nowMs, from) : from, fullInMs: cur >= max ? 0 : Math.ceil(((max - cur) / Math.max(1e-9, regenPerHour)) * HOUR) + Math.max(0, from - nowMs) };
  const msPer = HOUR / regenPerHour;
  const gained = Math.floor((nowMs - from) / msPer);
  const value = Math.min(max, cur + gained);
  const anchorMs = value >= max ? nowMs : from + gained * msPer;
  return { value, anchorMs, fullInMs: value >= max ? 0 : Math.ceil((max - value) * msPer - (nowMs - anchorMs)) };
}

// ── Accès ──────────────────────────────────────────────────────────────────────

function _creatureRow(uuid) {
  return conn().prepare('SELECT uuid, scope, owner_id, egg_uuid, test, retired_at, stamina, stamina_max, stamina_ms, species_id, level FROM creatures WHERE uuid = ?').get(uuid);
}
/** Mode des sorties ORDINAIRES d'une créature : 'test' (recette) ou 'normal', sinon null avec la raison. La même règle pour toutes les espèces (#229). */
function _mode(row, s = settings()) {
  if (!row || row.scope !== 'real' || row.retired_at) return { mode: null, reason: 'not_found' };
  if (row.test) return s.test.enabled ? { mode: 'test', params: s.test } : { mode: null, reason: 'explore_closed' };
  return s.normal.enabled ? { mode: 'normal', params: s.normal } : { mode: null, reason: 'explore_soon' };
}

/** #229 — monde exclusif de cette créature (réelle, bonne espèce), ouvert ou non : { id, names, icon, zones, …, params }, sinon null. */
function _worldOf(row, s) {
  const w = row && row.scope === 'real' && !row.retired_at && !row.test ? worlds.ofSpecies(row.species_id) : null;
  return w && { ...w, params: s[w.id] };
}
/** #170 — barème de butins naturels d'un mode (recette ou public) ; null = aucun (fermé, ou monde exclusif). */
const _forageOf = (mode, s) => (mode === 'test' && s.forage.enabled ? s.forage : mode === 'normal' && s.forage.public.enabled ? forage.publicCfg(s.forage) : null);
const _zonesOf = (mode, s = settings(), userId = null) => (_forageOf(mode, s)
  ? [...s.zones, ...forage.TEST_ZONES.filter(z => !s.zones.some(x => x.id === z.id)), ...(mode === 'normal' ? _discovered(userId) : [])] : s.zones);
/** #188 — lieux découverts en aventure et ouverts, pour ce compte seulement. */
function _discovered(userId) { try { return userId == null ? [] : require('./adventures').openPlaces(userId); } catch (_) { return []; } }
/** Tout lieu connu, même fermé ou masqué depuis : nommer une sortie passée (#222). */
const zoneById = (id, s = settings()) => [...s.zones, ...forage.TEST_ZONES, ...PLACES, ...worlds.WORLDS.flatMap(w => w.zones), ...DEFAULT_ZONES].find(z => z.id === id) ?? null;
/** #188 — lieux connus de tous dès le départ (sans découverte). */
const startZones = (s = settings()) => _zonesOf('normal', s).filter(z => z.status === 'active');
/** #213 — lieux d'expédition ordinaire ouverts à ce joueur où une ressource naturelle se trouve, avec les régimes principaux qui la rapportent. */
function sourcesOf(item, userId, s = settings()) {
  const cfg = s.normal.enabled ? _forageOf('normal', s) : null;
  if (!cfg) return [];
  return _zonesOf('normal', s, userId).filter(z => z.status === 'active')
    .map(z => ({ id: z.id, names: z.names, ...(forage.CARRIED.has(item) || forage.resource(item)?.seed ? { all: true } : {}), diets: Object.entries(forage.DIETS).filter(([k]) => forage.compatible(cfg, z.id, k).finds.some(x => x.item === item)).map(([id, d]) => ({ id, icon: d.icon, names: d.names })) }))
    .filter(z => z.diets.length);
}
/** #170 — régime de l'espèce (ou régime simulé par le panel, créature de recette seulement). */
function _dietKey(row, s) {
  if (row.test && s.forage.simulateDiet) return s.forage.simulateDiet;
  try { return forage.dietKey(require('./creatures').speciesDiet(row.species_id)); } catch (_) { return null; }
}
/**
 * #205 — ce qu'un lieu rapporte dans un mode : { rewards, build }. Réel ordinaire : bois garanti partout (il remplace celui de la zone, réglage
 * gardé pour la recette isolée) + un matériau de construction ; monde exclusif : sa ressource + du bois. Recette, ou avant la décision : la zone telle quelle.
 */
function _harvestOf(mode, zone, s) {
  const h = s.harvest;
  if (!h.activeAt || mode === 'test') return { rewards: zone.rewards, build: null };
  const w = worlds.byId(mode);
  if (w) return { rewards: [...zone.rewards, ...(h[w.woodKey] ? [{ item: WOOD.id, ...h[w.woodKey] }] : [])], build: null };
  const items = h.build.enabled && h.build.chancePct > 0 ? (h.build.tables[zone.id] ?? []).filter(e => BUILD_ITEMS.has(e.item) && _knownItem(e.item)) : [];
  return { rewards: [{ item: WOOD.id, ...h.wood }, ...zone.rewards.filter(r => r.item !== WOOD.id)], build: items.length ? { chancePct: h.build.chancePct, items } : null };
}
/** Au plus UN matériau de construction par sortie. */
function _rollBuild(build, rand) {
  if (!build || (build.chancePct < 100 && rand(100) >= build.chancePct)) return {};
  const e = build.items[rand(build.items.length)];
  return { [e.item]: e.min + rand(e.max - e.min + 1) };
}
/**
 * #205 — contrat de rendement (niveau du Digling #214, sacoches #213). Une source = { id, pct, items? } : `pct` % de quantité en plus, sur `items`
 * seulement s'il est donné. Les sources s'ADDITIONNENT avant un seul arrondi, dont le reste est tiré au sort (+10 % sur 2 bois = 20 % de chance
 * d'en avoir un de plus). `flat` = quantités garanties en plus ({ item: n }), ajoutées APRÈS les pourcentages, donc jamais multipliées.
 * #256 : une sacoche dit d'abord ce qu'elle VISE (`items`, `qty`) ; `leather.resolve` fixe son `flat` après le tirage du butin, sans jamais toucher au tirage.
 * Calculé au départ, figé dans `params.yield`. Sources : sacoche portée (server/leather.js, #213) et niveau (server/training.js, #214), expéditions ordinaires de récolte seulement.
 */
const yieldSources = (row, mode, s) => (mode === 'normal' && s.harvest.activeAt ? [...require('./leather').yieldFor(row), ...require('./training').yieldFor(row.uuid)] : []);   // #214 : niveau
/**
 * #227 — le niveau du Digling ajoute quelques points à la chance de graine d'une sortie réelle ordinaire (server/training.js). Toujours UN seul jet : ni la
 * sacoche ni un combat n'y touchent. Compris dans la table figée au départ.
 */
const _seedBonus = (row, mode, s) => (mode === 'normal' && s.harvest.activeAt ? require('./training').seedBonus(row.uuid) : 0);
const _withSeed = (fc, pts) => (fc && pts > 0 ? { ...fc, seedBonus: pts } : fc);   // ajouté à la base du lieu (#253)
function applyYield(loot, sources, rand = _rand) {
  if (!sources.length) return loot;
  if (new Set(sources.map(x => x.id)).size !== sources.length || sources.some(x => !x.id || !Number.isSafeInteger(x.pct) || x.pct < 0 || Object.values(x.flat ?? {}).some(q => !Number.isSafeInteger(q) || q < 1))) throw new RangeError('rendement : source invalide ou en double');
  const out = Object.fromEntries(Object.entries(loot).map(([item, q]) => {
    const extra = q * sources.reduce((a, x) => a + (!x.items || x.items.includes(item) ? x.pct : 0), 0), rest = extra % 100;
    return [item, q + Math.floor(extra / 100) + (rest && rand(100) < rest ? 1 : 0)];
  }));
  for (const x of sources) for (const [item, q] of Object.entries(x.flat ?? {})) out[item] = (out[item] ?? 0) + q;
  return out;
}
function _zone(id, s = settings(), mode = 'test', userId = null) { return _zonesOf(mode, s, userId).find(z => z.id === id && z.status === 'active') ?? null; }

// Jour de Bruxelles (quota des mondes exclusifs) : minuit local en ms UTC, et minuit suivant
const TZ = 'Europe/Brussels';
function _tzOffset(ms) {
  const p = {};
  for (const x of require('./dateFormat')('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
function brusselsDay(nowMs = Date.now()) {
  const local = new Date(nowMs + _tzOffset(nowMs));
  const midnightUtc = d => { const t = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d); return t - _tzOffset(t - _tzOffset(t)); };
  return { startMs: midnightUtc(0), resetMs: midnightUtc(1) };
}
/** Sorties de ce compte dans un monde exclusif depuis minuit (Bruxelles), toutes destinations et créatures, annulations exclues. */
function worldUsedToday(userId, worldId, nowMs = Date.now()) {
  const { startMs, resetMs } = brusselsDay(nowMs);
  const used = conn().prepare(`SELECT COUNT(*) n FROM creature_explorations WHERE user_id = ? AND test = 0 AND status != 'cancelled'
    AND started_ms >= ? AND started_ms < ? AND json_extract(params, '$.mode') = ?`).get(userId, startMs, resetMs, worldId).n;
  return { used, startMs, resetMs };
}

function _phase(e, nowMs) {
  if (e.status !== 'away') return e.status;
  if (nowMs >= e.ends_ms) return 'back';
  const f = (nowMs - e.started_ms) / Math.max(1, e.ends_ms - e.started_ms);
  return f < PHASE_DEPART ? 'depart' : f < PHASE_RETURN ? 'explore' : 'return';
}

function _rand(n) { return crypto.randomInt(0, n); }
function rollLoot(zone, rand = _rand) {
  const out = {};
  for (const r of zone.rewards) {
    const q = r.min + rand(r.max - r.min + 1);
    if (q > 0) out[r.item] = q;
  }
  return out;
}

// ── Grottes sauvages (#184) : même stamina, jamais les deux à la fois ───────────

/** #214 — temps restant d'une séance au camp d'entraînement (0 = libre). */
function _campMs(uuid, nowMs) { try { return require('./training').busyMs(uuid, nowMs); } catch (_) { return 0; } }
/** #279 — temps restant d'une maladie (0 = en forme). */
function _sickMs(uuid, nowMs) { try { return require('./climate').sickMs(uuid, nowMs); } catch (_) { return 0; } }
/** Au combat : grotte (#184) ou Épreuve des profondeurs (#245). */
function _inCave(uuid) {
  try { if (require('./wildCave').isFighting(uuid)) return true; } catch (_) { /* grottes absentes */ }
  try { return require('./survival').isFighting(uuid); } catch (_) { return false; }
}
const _regenOf = (row, s = settings()) => (row.test ? s.test : s.normal).staminaRegenPerHour;
/** Repos d'une créature pour un effort de `cost` : { stamina, staminaMax, state: ready | tired | away | fighting | sick, readyInMs }. */
function restOf(uuid, cost, nowMs = Date.now()) {
  const row = _creatureRow(uuid), regen = _regenOf(row);
  const st = staminaAt({ stamina: row.stamina, staminaMax: row.stamina_max, staminaMs: row.stamina_ms }, regen, nowMs);
  const camp = _campMs(uuid, nowMs), away = conn().prepare("SELECT ends_ms FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(uuid) ?? (camp ? { ends_ms: nowMs + camp } : null);   // #214
  const fight = !away && _inCave(uuid), sick = away || fight ? 0 : _sickMs(uuid, nowMs);   // #279
  return { stamina: st.value, staminaMax: row.stamina_max, camp: camp > 0, state: away ? 'away' : fight ? 'fighting' : sick ? 'sick' : st.value < cost ? 'tired' : 'ready',
    readyInMs: away ? Math.max(0, away.ends_ms - nowMs) : sick ? sick : st.value < cost ? Math.max(0, Math.ceil((cost - st.value) * HOUR / regen) - (nowMs - st.anchorMs)) : 0 };
}
/** Débite la stamina d'un combat, DANS la transaction de l'appelant. */
function spendForCave(uuid, cost, nowMs) {
  const r = restOf(uuid, cost, nowMs), row = _creatureRow(uuid);
  if (_campMs(uuid, nowMs)) throw new ExploreError(409, 'Cette créature s\'entraîne au camp.', 'in_training');   // #214
  if (r.state === 'away') throw new ExploreError(409, 'Cette créature est en exploration.', 'already_away');
  if (r.state === 'fighting') throw new ExploreError(409, 'Cette créature est déjà au combat.', 'in_cave');   // #245
  assertHealthy(uuid, nowMs);   // #279
  if (r.state === 'tired') throw new ExploreError(409, 'Ta créature est trop fatiguée : laisse-la se reposer.', 'tired', { stamina: r.stamina, need: cost, readyInMs: r.readyInMs });
  const st = staminaAt({ stamina: row.stamina, staminaMax: row.stamina_max, staminaMs: row.stamina_ms }, _regenOf(row), nowMs);
  conn().prepare('UPDATE creatures SET stamina = ?, stamina_ms = ? WHERE uuid = ?').run(st.value - cost, st.anchorMs, uuid);
}

// ── Opérations joueur (atomiques, idempotentes) ────────────────────────────────

function _op(userId, kind, body, fn) {
  const req = String(body?.requestId ?? '');
  if (!REQ_RE.test(req)) throw new ExploreError(400, 'Clé de requête invalide.', 'bad_request_id');
  const cu = String(body?.creatureUuid ?? '');
  if (!UUID_RE.test(cu)) throw new ExploreError(400, 'Créature invalide.', 'bad_creature');
  return db.runTransaction(() => {
    const row = _creatureRow(cu);
    if (!row || row.owner_id !== userId || row.scope !== 'real' || row.retired_at) throw new ExploreError(404, 'Créature introuvable.', 'not_found');
    // Même clé déjà traitée (F5, renvoi après coupure, second appareil) : même réponse, rien n'est rejoué
    const dup = conn().prepare("SELECT kind, egg_uuid, result FROM creature_ops WHERE scope = 'real' AND user_id = ? AND request_id = ?").get(userId, req);
    if (dup) {
      if (dup.kind !== kind || dup.egg_uuid !== row.egg_uuid) throw new ExploreError(409, 'Clé de requête déjà utilisée pour une autre action.', 'request_reused');
      return { duplicate: true, kind, result: _json(dup.result, null) };
    }
    const nowMs = Date.now();
    const { payload, result } = fn({ row, nowMs, req });
    conn().prepare('INSERT INTO creature_ops (scope, user_id, kind, request_id, egg_uuid, payload, result) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('real', userId, kind, req, row.egg_uuid, JSON.stringify({ creature: row.uuid, ...payload }), JSON.stringify(result));
    try { db.logUserEvent(userId, `creature_${kind}`, { creature: row.uuid, ...payload }); } catch (_) { /* journal joueur facultatif */ }
    return { duplicate: false, kind, result };
  });
}

/** Débite la stamina d'une sortie ; la récupération ne court qu'à partir du retour. Dans la transaction de l'appelant, après assertFree. */
function spendForTrip(row, cost, nowMs, endsMs, regen = _regenOf(row)) {
  const st = staminaAt({ stamina: row.stamina, staminaMax: row.stamina_max, staminaMs: row.stamina_ms }, regen, nowMs);
  if (st.value < cost) throw new ExploreError(409, 'Ta créature est trop fatiguée : laisse-la se reposer.', 'tired', { stamina: st.value, need: cost, readyInMs: Math.max(0, Math.ceil((cost - st.value) * HOUR / regen) - (nowMs - st.anchorMs)) });
  conn().prepare('UPDATE creatures SET stamina = ?, stamina_ms = ? WHERE uuid = ?').run(st.value - cost, endsMs, row.uuid);
  return st.value;
}
/** Une activité à la fois : ni sortie (expédition ou aventure), ni grotte, ni camp. */
function assertFree(uuid, nowMs) {
  if (conn().prepare("SELECT 1 FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(uuid)) throw new ExploreError(409, 'Cette créature est déjà en exploration.', 'already_away');
  if (_inCave(uuid)) throw new ExploreError(409, 'Cette créature est au combat.', 'in_cave');   // #184
  const camp = _campMs(uuid, nowMs);
  if (camp) throw new ExploreError(409, 'Cette créature s\'entraîne au camp.', 'in_training', { readyInMs: camp });   // #214
  assertHealthy(uuid, nowMs);
}
/** #279 — malade : ni départ, ni combat, ni séance ; guérit seul, ou avec un remède. */
function assertHealthy(uuid, nowMs) { const ms = _sickMs(uuid, nowMs); if (ms) throw new ExploreError(409, 'Ce Digling est malade : il guérit tout seul, ou plus vite avec un remède.', 'sick', { readyInMs: ms }); }
/** Vitesse d'expédition d'un Digling (%, #254) : récoltes ordinaires seulement, jamais une recette, un monde exclusif ni une aventure. */
const _speedOf = (row, mode) => (mode === 'normal' && isOrdinary(row) ? require('./diglingStats').speedAt(require('./creatures').speciesView(row.species_id, false), row.level) : 0);
/** Durée d'une expédition pour CE Digling, du départ comme de l'affichage : formule unique de diglingStats.tripMs (charge des sacoches #256 : `load`). */
/** Ce que feraient ses sacoches à la prochaine sortie : { gear, load }, même forme qu'une sortie en cours. Bois seul connu d'avance. */
function _nextGear(row, mode, s) {
  const L = require('./leather'), bags = mode === 'normal' && s.harvest.activeAt ? L.yieldFor(row) : [];
  return bags.length ? _gearOf({ yield: L.resolve(bags, { [WOOD.id]: 1 }, () => 0), load: L.loadOf(bags) }) : {};
}
const BY_LOAD = Array.from({ length: 13 }, (_, i) => i);   // durée pour chaque charge possible (0…12 %, plafond de leather.LIMITS) : l'écran ne recalcule rien
const tripMs = (row, params, mode, load = 0, nowMs = Date.now()) => tripTime(row, params, mode, load, nowMs).ms;
/** Même durée, détaillée : `plainMs` = sans le climat du jour, `pct` = son effet (#283, récoltes ordinaires seulement). */
function tripTime(row, params, mode, load = 0, nowMs = Date.now()) {
  const base = params.durationMinutes * MIN, ms = require('./diglingStats').tripMs(base, _speedOf(row, mode), load);
  return mode === 'normal' && isOrdinary(row) ? weather.trip(row.owner_id, 'harvest', _typeOf(row), ms, base, nowMs) : { ms, plainMs: ms, pct: 0 };
}
const _typeOf = row => require('./creatures').speciesView(row.species_id, false).typeId;
/** Durée sans climat, seulement si elle diffère : l'écran dit alors « x au lieu de y ». */
const _plain = t => (t.pct ? { plainMs: t.plainMs, weatherPct: t.pct } : {});
/**
 * Butin complet d'une sortie, tiré au départ : lieu, matériau de construction, trouvailles du régime (#170), puis rendement. N'écrit rien.
 * `rounds` > 1 (#281) : récoltes suivantes tirées de la même façon, sans graine ni trouvaille rare (retirées du tirage, donc sans rendre le reste plus fréquent).
 * `extra` = ce qu'elles ont ajouté, hors bonus.
 */
function _rollTrip(mode, zone, s, dietOf, bonus, rand, seedPts = 0, rounds = 1) {
  const { rewards, build } = _harvestOf(mode, zone, s);
  const loot = { ...rollLoot({ rewards }, rand), ..._rollBuild(build, rand) };
  const fc = _withSeed(_forageOf(mode, s), seedPts), natural = fc ? { diet: dietOf() } : null;
  if (natural) {
    Object.assign(natural, forage.preview(fc, zone.id, natural.diet));
    if (!rewards.length && !natural.items.length && !natural.seeds.length) throw new ExploreError(409, 'Rien pour son régime dans ce lieu.', 'nothing_here');   // jamais de sortie payée pour rien
    for (const [item, q] of Object.entries(forage.roll(fc, zone.id, natural.diet, rand))) loot[item] = (loot[item] ?? 0) + q;
  }
  const bags = l => (bonus.some(x => x.items && x.gear !== undefined) ? require('./leather').resolve(bonus, l, rand) : bonus);   // #256
  let done = bags(loot); const out = applyYield(loot, done, rand), extra = {};
  const plus = (into, l) => { for (const [item, q] of Object.entries(l)) if (q > 0) into[item] = (into[item] ?? 0) + q; };
  const once = new Set((natural?.items ?? []).filter(x => x.rarity === 'rare').map(x => x.item));
  for (let i = 1; i < rounds; i++) {   // #281
    const l = { ...rollLoot({ rewards }, rand), ..._rollBuild(build, rand) };
    if (natural) for (const [item, q] of Object.entries(forage.roll(fc, zone.id, natural.diet, rand))) if (!once.has(item) && !forage.isSeed(item)) l[item] = (l[item] ?? 0) + q;
    const d = bags(l); plus(extra, l); plus(out, applyYield(l, d, rand));
    done = done.map((x, k) => { if (!d[k].flat) return x; const flat = { ...x.flat }; plus(flat, d[k].flat); return { ...x, flat }; });
  }
  const pity = natural && mode === 'normal' ? forage.pityOf(fc, zone.id, rand) : null;   // #227
  if (pity) natural.pity = pity;
  return { loot: out, rewards, build, natural, bonus: done, extra };
}
/** Essais rapides (#219) : la même sortie ordinaire que `depart`, pour une espèce prêtée. Lecture seule : aucune créature, stamina ni ligne touchées. */
const _trialZone = (s, zoneId) => { const l = [...startZones(s), ...PLACES]; return (zoneId && l.find(z => z.id === zoneId)) || l[0]; };
/** Trouvailles possibles d'une espèce dans un lieu, selon son régime (#224 : essai du carnivore) ; [] si le lieu ou les butins naturels sont fermés. */
function trialFinds(speciesId, zoneId) {
  const s = settings(), zone = _trialZone(s, zoneId), fc = zone && _forageOf('normal', s);
  return fc ? forage.preview(fc, zone.id, _dietKey({ species_id: speciesId }, s)).items.map(x => x.item) : [];
}
/** #253 — ce qu'une espèce prêtée peut rapporter d'un lieu, avec les vraies chances. Lecture seule. */
function trialLoot(speciesId, zoneId, seedPts = 0) {
  const s = settings(), zone = _trialZone(s, zoneId), fc = zone && _forageOf('normal', s);
  return zone ? { ..._harvestView('normal', zone, s), forage: fc ? forage.preview({ ...fc, seedBonus: seedPts }, zone.id, _dietKey({ species_id: speciesId }, s)) : null } : null;
}
function trialTrip(speciesId, bonus, rand = _rand, zoneId = null, seedPts = 0, rounds = 1) {
  const s = settings(), zone = _trialZone(s, zoneId);
  if (!zone) throw new ExploreError(409, 'Les explorations sont en pause.', 'explore_closed');
  const r = _rollTrip('normal', zone, s, () => _dietKey({ species_id: speciesId }, s), bonus, rand, seedPts, rounds);
  return { zone: _zonePublic(zone), durationSec: s.normal.durationMinutes * 60, loot: r.loot, extra: r.extra, bonus: r.bonus, forage: r.natural };
}
/** #229 — la même sortie dans un monde exclusif, pour l'essai rapide ; null = lieu inconnu. Lecture seule. */
function trialWorldTrip(worldId, zoneId, rand = _rand) {
  const s = settings(), w = worlds.byId(worldId), zone = w?.zones.find(z => z.id === zoneId);
  return zone ? { zone: _zonePublic(zone), durationSec: s[w.id].durationMinutes * 60, loot: _rollTrip(w.id, zone, s, () => null, [], rand).loot } : null;
}
/** Envoie la créature explorer une zone : stamina débitée, butin tiré et FIGÉ au départ (caché jusqu'au retour). `long: true` : récolte longue avec carriole (#281). */
function depart(userId, body = {}, { rand = _rand } = {}) {
  return _op(userId, 'explore', body, ({ row, nowMs, req }) => {
    const s = settings(), long = body.long === true;
    // #229 : le LIEU choisi décide — un lieu de son monde exclusif (quota du jour), sinon une sortie ordinaire comme tout Digling
    const w = _worldOf(row, s), special = w?.zones.find(z => z.id === String(body.zoneId ?? '')) ?? null;
    if (special && !w.params.enabled) throw new ExploreError(409, 'Ces sorties spéciales sont en pause.', 'givre_off');
    const m = special ? { mode: w.id, params: w.params } : _mode(row, s);
    if (!m.mode) throw new ExploreError(409, m.reason === 'explore_closed' ? 'L\'exploration de recette n\'est pas encore ouverte.' : 'Les explorations arrivent bientôt.', m.reason);
    const zone = special ?? _zone(String(body.zoneId ?? ''), s, m.mode, userId);
    if (!zone) throw new ExploreError(404, 'Zone inconnue.', 'bad_zone');
    if (long && m.mode !== 'normal') throw new ExploreError(409, 'Pas de récolte longue dans ce lieu.', 'cart_zone');
    assertFree(row.uuid, nowMs);
    if (m.mode === 'normal' && weather.stale(userId, body.climate, nowMs)) throw new ExploreError(409, ...weather.STALE);   // #283
    const cart = long ? require('./sawmill').harness(row, req) : null, p = cart ? { ...m.params, durationMinutes: cart.durationMinutes, staminaCost: cart.staminaCost } : m.params, regen = _regenOf(row, s);
    if (special) {   // #168 : une seule expédition spéciale en cours par compte, et quota journalier (Bruxelles), dans la transaction
      if (conn().prepare("SELECT 1 FROM creature_explorations WHERE user_id = ? AND status = 'away' AND test = 0 AND json_extract(params, '$.mode') = ?").get(userId, w.id)) throw new ExploreError(409, 'Une sortie spéciale est déjà en cours.', 'already_away');
      const d = worldUsedToday(userId, w.id, nowMs);
      if (d.used >= p.dailyMax) throw new ExploreError(409, 'Plus de sortie spéciale aujourd\'hui : reviens demain.', 'daily_limit', { used: d.used, max: p.dailyMax, resetInMs: d.resetMs - nowMs });
    }
    const speed = _speedOf(row, m.mode), sources = yieldSources(row, m.mode, s), load = require('./leather').loadOf(sources), time = tripTime(row, p, m.mode, load, nowMs), durationMs = time.ms;
    const endsMs = nowMs + durationMs;
    const before = spendForTrip(row, p.staminaCost, nowMs, endsMs, regen);
    const { loot, rewards, build, natural, bonus, extra } = _rollTrip(m.mode, zone, s, () => _dietKey(row, s), sources, rand, _seedBonus(row, m.mode, s), cart?.rounds);
    const xp = m.mode !== 'test' && s.harvest.activeAt ? require('./training').expeditionXp(row.uuid, special ? w.xpKey : 'expedition', cart?.xpTimes) : 0;   // #214/#229 : figée, comptée à la récupération
    const uuid = crypto.randomUUID();
    const params = { mode: m.mode, durationMinutes: p.durationMinutes, staminaCost: p.staminaCost, staminaRegenPerHour: regen, rewards,
      ...(s.harvest.activeAt && m.mode !== 'test' ? { rev: HARVEST_REV, level: row.level, ...(build ? { build } : {}), yield: bonus, ...(xp ? { xp } : {}) } : {}),
      ...(speed || load || time.pct ? { ...(speed ? { speed } : {}), ...(load ? { load } : {}), ...weather.stamp(time), durationMs } : {}), ...(special ? { dailyMax: p.dailyMax } : {}), ...(natural ? { forage: natural } : {}), ...(cart ? { cart: { item: cart.item, gear: cart.gear, rounds: cart.rounds, extra } } : {}),
      ...(m.mode === 'normal' ? require('./climate').freeze(row, nowMs) : {}) };   // #279 : climat et risque du départ, récolte ordinaire seulement
    const id = Number(conn().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(uuid, userId, row.uuid, row.test ? 1 : 0, zone.id, nowMs, endsMs, p.staminaCost, JSON.stringify(loot), JSON.stringify(params)).lastInsertRowid);
    return { payload: { exploration: uuid, zone: zone.id, mode: m.mode, ...(cart ? { cart: cart.gear } : {}), durationMinutes: p.durationMinutes, staminaCost: p.staminaCost, staminaBefore: before },
      result: { exploration: uuid, id, endsAt: new Date(endsMs).toISOString() } };
  });
}

/**
 * #253 — plusieurs Diglings vers le même lieu : chacun passe par `depart` (sa propre transaction, clé dérivée de la demande et du Digling), donc jamais deux
 * débits et un résultat dit pour chacun. Un refus (fatigue, déjà parti…) n'empêche pas les autres.
 */
const DEPART_MANY_MAX = 60;
function departMany(userId, body = {}, opts = {}) {
  const req = String(body?.requestId ?? ''), zoneId = String(body?.zoneId ?? ''), long = body?.long === true, ids = Array.isArray(body?.creatureUuids) ? [...new Set(body.creatureUuids.map(String))] : [];
  if (!REQ_RE.test(req)) throw new ExploreError(400, 'Clé de requête invalide.', 'bad_request_id');
  if (!ids.length || ids.length > DEPART_MANY_MAX || !ids.every(x => UUID_RE.test(x))) throw new ExploreError(400, `Diglings : 1 à ${DEPART_MANY_MAX}.`, 'bad_creature');
  const sent = [], refused = [];
  for (const id of ids) {
    try { sent.push({ creatureUuid: id, ...depart(userId, { creatureUuid: id, zoneId, long, climate: body.climate, requestId: crypto.createHash('sha256').update(`${req}:${zoneId}:${id}${long ? ':long' : ''}`).digest('hex').slice(0, 40) }, opts).result }); }
    catch (err) { if (!(err instanceof ExploreError) || err.status >= 500) throw err; refused.push({ creatureUuid: id, code: err.code, error: err.message }); }
  }
  if (!sent.length) throw new ExploreError(409, refused[0].error, refused[0].code, { refused });
  return { result: { zone: zoneId, sent, refused } };
}

/** Butin complet d'une sortie récupérée : tiré au départ, plus la graine garantie du retour (#227). */
const _lootOf = e => { const l = _json(e.loot, {}); return e.seed_gift ? { ...l, [e.seed_gift]: (l[e.seed_gift] ?? 0) + 1 } : l; };
/**
 * #227 — retours de suite sans graine d'un compte. Tant qu'aucun retour n'a été compté, la série se lit dans l'historique (tables et butins figés, donc exacts) :
 * les retours d'avant la garantie comptent, sans rien créditer après coup.
 */
function _streakOf(userId, exceptId = 0) {
  const r = conn().prepare('SELECT streak FROM creature_seed_streaks WHERE user_id = ?').get(userId);
  if (r) return r.streak;
  let n = 0;
  for (const e of conn().prepare("SELECT loot, params FROM creature_explorations WHERE user_id = ? AND id != ? AND status = 'claimed' AND test = 0 AND kind = 'expedition' ORDER BY claimed_ms, id").iterate(userId, exceptId)) n = forage.pityStep(n, { ..._json(e.params, {}).forage, pity: null }, _json(e.loot, {})).streak;
  return n;
}
/** Compte un retour ordinaire réel, dans la transaction de `claim` ; rend la graine garantie, ou null. */
function _countSeed(userId, e, params, loot, nowMs) {
  if (params.mode !== 'normal' || !forage.pityCounts(params.forage)) return null;
  const r = forage.pityStep(_streakOf(userId, e.id), params.forage, loot);
  conn().prepare(`INSERT INTO creature_seed_streaks (user_id, streak, given, updated_ms) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET streak = excluded.streak, given = given + excluded.given, updated_ms = excluded.updated_ms`).run(userId, r.streak, r.gift ? 1 : 0, nowMs);
  if (r.gift) conn().prepare('UPDATE creature_explorations SET seed_gift = ? WHERE id = ?').run(r.gift, e.id);
  return r.gift;
}
/** Série affichée au joueur : { n, max }, `n` retours sans graine sur `max` ; null = garantie coupée ou butins fermés. */
function seedSeries(userId, s = settings()) {
  const p = s.forage.public, max = p.seedGuarantee;
  return s.normal.enabled && p.enabled && max > 0 ? { n: Math.min(max - 1, _streakOf(userId)), max } : null;
}

/**
 * Récupère le butin d'une exploration RENTRÉE. Atomique : la transition away → claimed est conditionnelle (une seule réussit,
 * même avec deux appareils) ; le butin est inscrit une seule fois (index unique exploration × objet). Recette : registre
 * isolé, jamais l'inventaire réel.
 */
function claim(userId, body = {}) {
  return _op(userId, 'explore_claim', body, ({ row, nowMs }) => {
    const e = conn().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(row.uuid);
    if (!e) throw new ExploreError(409, 'Aucun butin à récupérer.', 'nothing_to_claim');
    if (nowMs < e.ends_ms) throw new ExploreError(409, 'Ta créature n\'est pas encore rentrée.', 'not_back', { backInMs: e.ends_ms - nowMs });
    const r = conn().prepare("UPDATE creature_explorations SET status = 'claimed', claimed_ms = ? WHERE id = ? AND status = 'away'").run(nowMs, e.id);
    if (r.changes !== 1) throw new ExploreError(409, 'Aucun butin à récupérer.', 'nothing_to_claim');
    if (!e.test) require('./brotherhoods').credit(userId, 'trip', nowMs);   // #248 : chantier de confrérie
    if (!e.test) require('./grimoire').act(userId, e.kind === 'adventure' ? 'discovery' : 'trip', nowMs);   // #292 : morceau de page
    require('./tripHistory').credited(userId, e, nowMs);   // #259 : fiche de retour à lire
    const sick = require('./climate').onReturn(userId, e, _json(e.params, {}), nowMs);   // #279 : tirage unique, sans effet sur le butin ni l'XP
    if (e.kind === 'adventure') {   // #188 : le lieu réservé au départ devient connu, une seule fois ; aucun butin ni XP
      const place = require('./adventures').discover(userId, e, nowMs);
      return { payload: { exploration: e.uuid, adventure: true, place: e.zone_id, ...(sick ? { sick: sick.climate } : {}) }, result: { exploration: e.uuid, adventure: true, place, loot: {}, credited: false, ...(sick ? { sick } : {}) } };
    }
    const frozen = _json(e.loot, {});
    const params = _json(e.params, {});
    const test = !!e.test, natural = !!params.forage;   // #170 : sortie partie avec le barème naturel
    const built = _buildIds(params);   // #205 : matériaux de construction figés au départ par le barème, et eux seuls
    // #158 (25/12) : garde-fou final — une ressource du minage n'entre JAMAIS dans l'inventaire réel, même figée par une
    // ancienne configuration ; le butin de recette (registre isolé, jamais crédité) reste tel qu'il a été figé au départ.
    const loot = {}, seedSure = test ? null : _countSeed(userId, e, params, frozen, nowMs);   // #227
    for (const [item, qty] of Object.entries(seedSure ? { ...frozen, [seedSure]: 1 } : frozen)) {
      if (!(qty > 0)) continue;
      if (!test && ((_isMiningItem(item) && !built.has(item)) || (forage.isNatural(item) && !natural))) continue;   // #170 : butin naturel réel = tiré par le barème public seulement
      loot[item] = qty;
      // Butin réel (expéditions publiques) : inventaire réel ; butin de RECETTE : registre isolé seulement
      if (!test) monuments.adjustStock('real', userId, item, qty, { kind: 'exploration', ref: `explore:${e.uuid}` });
      conn().prepare('INSERT INTO creature_explore_loot (user_id, exploration_id, item, qty, test, credited) VALUES (?, ?, ?, ?, ?, ?)').run(userId, e.id, item, qty, test ? 1 : 0, test ? 0 : 1);
    }
    // #171 : les graines de recette alimentent aussi le stock de TEST des cultures (compte en recette seulement)
    if (test) try { require('./crops').onTestLoot(userId, loot, e.uuid); } catch (err) { console.warn(`[crops] graines de recette non reportées : ${err.message}`); }
    const gain = !test && params.xp > 0 ? require('./training').grant(row.uuid, 'expedition', e.uuid, params.xp) : null;   // #214
    return { payload: { exploration: e.uuid, zone: e.zone_id, loot, test, ...(seedSure ? { seedSure } : {}), ...(gain ? { gain } : {}), ...(sick ? { sick: sick.climate } : {}) },
      result: { exploration: e.uuid, zone: e.zone_id, loot, test, credited: !test, ...(seedSure ? { seedSure } : {}), ..._gearOf(params, true), ...(gain ? { gain } : {}), ...(sick ? { sick } : {}) } };
  });
}

/**
 * #252 — « Tout récupérer » : chaque expédition rentrée passe par `claim` (sa propre transaction, clé dérivée de la demande et de la sortie), donc
 * jamais deux fois et jamais à moitié. `zoneId` : seulement ce lieu (#253). Les aventures restent à part : leur découverte se lit une par une.
 */
const CLAIM_ALL_MAX = 60;
function claimAll(userId, body = {}) {
  const req = String(body?.requestId ?? '');
  if (!REQ_RE.test(req)) throw new ExploreError(400, 'Clé de requête invalide.', 'bad_request_id');
  const zone = body.zoneId == null ? null : String(body.zoneId);
  const due = conn().prepare(`SELECT e.uuid, e.creature_uuid FROM creature_explorations e JOIN creatures c ON c.uuid = e.creature_uuid
    WHERE e.user_id = ? AND e.status = 'away' AND e.kind = 'expedition' AND e.test = 0 AND e.ends_ms <= ? AND (? IS NULL OR e.zone_id = ?) AND c.owner_id = e.user_id AND c.retired_at IS NULL ORDER BY e.ends_ms, e.id`).all(userId, Date.now(), zone, zone);
  const loot = {}, trips = [], sure = [];
  for (const e of due.slice(0, CLAIM_ALL_MAX)) {
    let r = null;
    try { r = claim(userId, { creatureUuid: e.creature_uuid, requestId: crypto.createHash('sha256').update(`${req}:${e.uuid}`).digest('hex').slice(0, 40) }).result; }
    catch (err) { if (err instanceof ExploreError && err.status === 409) continue; throw err; }   // récupérée entre-temps sur un autre appareil
    for (const [item, qty] of Object.entries(r.loot)) loot[item] = (loot[item] ?? 0) + qty;
    if (r.seedSure) sure.push(r.seedSure);
    trips.push({ creatureUuid: e.creature_uuid, exploration: r.exploration, ...(r.gain ? { gain: r.gain } : {}) });
  }
  if (!trips.length) throw new ExploreError(409, 'Aucun butin à récupérer.', 'nothing_to_claim');
  return { duplicate: false, kind: 'explore_claim_all', result: { all: true, count: trips.length, left: Math.max(0, due.length - CLAIM_ALL_MAX), loot, ...(sure.length ? { seedSure: sure[0] } : {}), xp: trips.reduce((n, t) => n + (t.gain?.xp ?? 0), 0), levels: trips.filter(t => t.gain && t.gain.level > t.gain.from).map(t => ({ creatureUuid: t.creatureUuid, level: t.gain.level })), credited: true } };
}

/** #205 — matériaux de construction qu'une sortie avait le droit de rapporter (liste fermée, table figée au départ). */
const _buildIds = params => new Set((params?.build?.items ?? []).map(x => x.item).filter(i => BUILD_ITEMS.has(i)));

/**
 * #213/#214 — équipement et niveau qui ont compté dans une sortie, figés au départ : { gear: [{ item, bonus }], levelBonus: { level, bonus } }, ou rien. Compris dans
 * le butin, jamais en plus. #256 : tant que le butin est caché (`done` faux), une sacoche dit ce qu'elle vise (`wait`), pas ce qu'elle a trouvé ; le bois, garanti, est
 * dit tout de suite. Au retour, `bonus` vide = sans effet cette fois.
 */
function _gearOf(params, done = false) {
  const all = Array.isArray(params?.yield) ? params.yield : [], lv = all.find(x => x.level && x.flat), wait = x => !done && !!x.items && !x.items.includes(WOOD.id);
  const g = all.filter(x => x.gear && (x.flat || x.items)).map(x => ({ item: x.id, bonus: (!wait(x) && x.flat) || {}, ...(wait(x) ? { wait: true } : {}) }));
  return { ...(g.length ? { gear: g } : {}), ...(params?.load ? { load: params.load } : {}), ...(lv ? { levelBonus: { level: lv.level, bonus: lv.flat } } : {}), ...(params?.cart ? { cart: { item: params.cart.item, rounds: params.cart.rounds, ...(done ? { bonus: params.cart.extra ?? {} } : {}) } } : {}) };   // #281 : apport de la carriole, dit au retour
}
/** Expéditions ordinaires de récolte ouvertes à tous (#205) : condition pour vendre un effet de récolte. */
const harvestOpen = (s = settings()) => s.normal.enabled && !!s.harvest.activeAt;
/** #256 — au moins une de ces ressources peut-elle revenir d'une expédition ordinaire ouverte ? */
const harvests = (items, s = settings()) => harvestOpen(s) && items.some(i => i === WOOD.id || (BUILD_ITEMS.has(i) ? s.harvest.build.enabled && s.harvest.build.chancePct > 0 : !!_forageOf('normal', s)));
/** Vrai Digling, qui progresse et part comme les autres : toutes les espèces, événementielles comprises (#229), sauf la recette. Indépendant des drapeaux. */
function isOrdinary(c) {
  const row = typeof c === 'string' ? _creatureRow(c) : c;
  return !!row && row.scope === 'real' && !row.retired_at && !row.test;
}
/** Occupé : sortie en cours, combat ou séance au camp (#281). */
const isBusy = (uuid, nowMs = Date.now()) => isAway(uuid, nowMs) || _inCave(uuid) || _campMs(uuid, nowMs) > 0;
/** Sortie en cours et pas encore rentrée. */
const isAway = (uuid, nowMs = Date.now()) => !!conn().prepare("SELECT 1 FROM creature_explorations WHERE creature_uuid = ? AND status = 'away' AND ends_ms > ?").get(uuid, nowMs);

// ── Vues ───────────────────────────────────────────────────────────────────────

const _zonePublic = z => ({ id: z.id, icon: z.icon, image: z.image, thumb: z.thumb, names: z.names, descriptions: z.descriptions, rewards: z.rewards });
const _harvestView = (mode, z, s) => { const h = _harvestOf(mode, z, s); return { rewards: h.rewards, ...(h.build ? { build: h.build } : {}) }; };
function _expView(e, nowMs) {
  if (!e) return null;
  const phase = _phase(e, nowMs), adventure = e.kind === 'adventure';   // #188 : une aventure ne dit jamais où elle va
  return { uuid: e.uuid, zoneId: adventure ? null : e.zone_id, ...(adventure ? { kind: 'adventure', image: UNKNOWN.image } : {}), status: e.status, phase, test: !!e.test, startedAt: new Date(e.started_ms).toISOString(), endsAt: new Date(e.ends_ms).toISOString(),
    trip: { out: PHASE_DEPART, back: PHASE_RETURN },
    durationMs: e.ends_ms - e.started_ms, leftMs: Math.max(0, e.ends_ms - nowMs), progress: Math.max(0, Math.min(1, (nowMs - e.started_ms) / Math.max(1, e.ends_ms - e.started_ms))),
    ..._gearOf(_json(e.params, {}), e.status === 'claimed'), ...(e.status === 'away' && _json(e.params, {}).xp ? { xp: _json(e.params, {}).xp } : {}),   // #214
    // Le butin reste secret jusqu'à la récupération
    ...(e.status === 'claimed' ? { loot: _lootOf(e), ...(e.seed_gift ? { seedSure: e.seed_gift } : {}) } : {}) };
}

/** Totaux du registre de butin (recette = test, jamais crédité). */
function lootTotals(userId, { test = true } = {}) {
  const out = {};
  for (const r of conn().prepare('SELECT item, SUM(qty) n FROM creature_explore_loot WHERE user_id = ? AND test = ? GROUP BY item ORDER BY item').all(userId, test ? 1 : 0)) out[r.item] = r.n;
  return out;
}
/**
 * #158 (retour de recette du 25/12, commentaire 8075943383) : cumul de recette séparé en deux — ressources encore
 * rapportées (bois) et ANCIENNES ressources de mine (pierre, charbon… tirées avant la correction du 25/12, jamais
 * créditées, plus jamais rapportées). Lecture seule : journaux et registre inchangés.
 */
function splitLegacy(totals) {
  const current = {}, legacy = {};
  for (const [item, n] of Object.entries(totals || {})) (_isMiningItem(item) ? legacy : current)[item] = n;
  return { current, legacy };
}

/**
 * État d'exploration d'une créature pour la fiche du joueur (null si l'exploration ne la concerne pas encore : la fiche
 * garde alors sa mention « bientôt »).
 */
function creatureState(creature, userId, { nowMs = Date.now(), s = settings() } = {}) {
  const row = _creatureRow(creature.uuid);
  const m = _mode(row, s), w = _worldOf(row, s), open = !!w?.params.enabled;
  if (!m.mode && !open) return null;
  const p = m.params ?? w.params, regen = _regenOf(row, s);   // expéditions ordinaires en pause : mode « world », son monde exclusif seul
  const st = staminaAt({ stamina: row.stamina, staminaMax: row.stamina_max, staminaMs: row.stamina_ms }, regen, nowMs);
  // Délai avant de pouvoir repartir (ancrage éventuellement dans le futur : retour d'une exploration en cours)
  const readyIn = cost => (st.value >= cost ? 0 : Math.max(0, Math.ceil((cost - st.value) * HOUR / regen) - (nowMs - st.anchorMs)));
  const cur = conn().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(row.uuid);
  // Dernier butin récupéré : affiché aussi pendant une nouvelle sortie (distinction « dernier butin » / « cumul », #158)
  const last = conn().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? AND status = 'claimed' AND kind = 'expedition' ORDER BY id DESC LIMIT 1").get(row.uuid);
  const tl = m.mode === 'test' ? splitLegacy(lootTotals(userId, { test: true })) : null;
  const pts = _seedBonus(row, m.mode, s), fc = _withSeed(_forageOf(m.mode, s), pts), dk = fc ? _dietKey(row, s) : null;
  const next = _nextGear(row, m.mode, s), lastView = _expView(last, nowMs), time = m.mode ? tripTime(row, p, m.mode, next.load ?? 0, nowMs) : null;
  if (lastView && lastView.loot) { const b = _buildIds(_json(last.params, {})); lastView.legacy = Object.keys(splitLegacy(lastView.loot).legacy).filter(i => !b.has(i)); }
  return {
    mode: m.mode ?? 'world', stamina: st.value, staminaMax: row.stamina_max, staminaFullInMs: st.fullInMs,
    staminaReadyInMs: readyIn(p.staminaCost),
    rules: { durationMinutes: p.durationMinutes, durationMs: time ? time.ms : p.durationMinutes * MIN, ...(time ? _plain(time) : {}), ...(m.mode === 'normal' ? { byLoad: BY_LOAD.map(n => tripMs(row, p, m.mode, n, nowMs)) } : {}), staminaCost: p.staminaCost, staminaRegenPerHour: regen },
    zones: !m.mode ? [] : _zonesOf(m.mode, s, userId).filter(z => z.status === 'active').map(z => ({ ..._zonePublic(z), ..._harvestView(m.mode, z, s), ...(fc ? { forage: forage.preview(fc, z.id, dk) } : {}) })),
    ...(fc ? { forage: { diet: forage.dietView(forage.diet(dk) && { diet: forage.diet(dk).id, dietDetail: forage.diet(dk).detail }), simulated: !!row.test && !!s.forage.simulateDiet } } : {}),
    ...(open ? { world: _worldView(w, row, userId, nowMs, s, readyIn) } : {}),
    ...(m.mode === 'normal' ? _longState(row, s, next.load ?? 0, readyIn) : {}), ...(next.gear ? { next } : {}), current: _expView(cur, nowMs), last: lastView,
    testLoot: tl ? tl.current : null, testLootLegacy: tl && Object.keys(tl.legacy).length ? tl.legacy : null,
  };
}

/** #281 — récolte longue de CE Digling : sa carriole (`item`, null = aucune), sa durée, son énergie et son repos ; rien si la Scierie est fermée. */
function _longState(row, s, load, readyIn = null) {
  const S = require('./sawmill'); if (!S.open(row.owner_id)) return {};
  const item = S.wornBy(row.uuid)?.item ?? null, r = S.longOf(item ?? S.CARTS[0].id), time = tripTime(row, r, 'normal', load);
  return { long: { item, rounds: r.rounds, staminaCost: r.staminaCost, durationMs: time.ms, ..._plain(time), xp: s.harvest.activeAt ? require('./training').expeditionXp(row.uuid, 'expedition', r.xpTimes) : 0, ...(readyIn ? { readyInMs: readyIn(r.staminaCost) } : {}) } };
}

/** #229 — monde exclusif d'un Digling événementiel : destinations, règles, quota du jour du compte et XP du retour. */
function _worldView(w, row, userId, nowMs, s, readyIn) {
  const p = w.params, d = worldUsedToday(userId, w.id, nowMs);
  return { id: w.id, icon: w.icon, names: w.names, rules: { durationMinutes: p.durationMinutes, staminaCost: p.staminaCost }, staminaReadyInMs: readyIn(p.staminaCost),
    zones: w.zones.map(z => ({ ..._zonePublic(z), ..._harvestView(w.id, z, s) })), xp: s.harvest.activeAt ? require('./training').expeditionXp(row.uuid, w.xpKey) : 0,
    daily: { used: d.used, max: p.dailyMax, resetInMs: Math.max(0, d.resetMs - nowMs) } };
}

/**
 * #253 — un lieu connu, vu sans choisir de Digling : bois garanti, matériau de construction, trouvailles avec les régimes qui les rapportent et leurs vraies
 * chances, graines à la chance du lieu. Mêmes tables que le tirage (`_harvestOf`, `forage`). null = expéditions ordinaires fermées.
 */
function placeTable(zone, s = settings()) {
  if (!s.normal.enabled) return null;
  const fc = _forageOf('normal', s);
  return { ..._harvestView('normal', zone, s), ...(fc ? { forage: forage.place(fc, zone.id) } : {}) };
}
/** #253 — ce qui compte pour choisir un Digling : durée de SA sortie, bonus garanti déjà compris dans son butin (niveau, sacoches à bois), sacoches qui visent une trouvaille, charge et XP du retour. */
function tripFacts(uuid, s = settings()) {
  const row = _creatureRow(uuid), bonus = {}, leather = require('./leather'), sources = yieldSources(row, 'normal', s), load = leather.loadOf(sources), bags = sources.filter(x => x.items && x.gear !== undefined);
  // Le bois est toujours là ; le reste dépend du lieu et du tirage
  for (const x of leather.resolve(sources, { [WOOD.id]: 1 }, () => 0)) for (const [item, q] of Object.entries(x.flat ?? {})) bonus[item] = (bonus[item] ?? 0) + q;
  const time = tripTime(row, s.normal, 'normal', load);
  return { ms: time.ms, ..._plain(time), bonus, ...(bags.length ? { gear: { load, bags: bags.map(({ id, items, qty, chance }) => ({ item: id, items, qty, ...(chance ? { chance } : {}) })) } } : {}), xp: s.harvest.activeAt ? require('./training').expeditionXp(uuid, 'expedition') : 0, ..._longState(row, s, load) };
}

/** Noms et icônes des objets que les zones peuvent rapporter (affichage du joueur). */
function itemInfo({ natural = false } = {}) {
  const res = monuments.resources();
  const out = {};
  const s = settings();
  for (const z of [...s.zones, ...worlds.WORLDS.flatMap(w => w.zones), ...(s.harvest.activeAt ? [{ rewards: [{ item: WOOD.id }] }] : [])]) for (const r of z.rewards) {
    const x = res.get(r.item);
    out[r.item] = { names: x?.names ?? { fr: r.item }, icon: x?.icon ?? null, image: x?.image ?? null };
  }
  if (natural || s.forage.public.openedAt) for (const r of forage.RESOURCES) out[r.id] = { names: r.names, icon: r.icon, image: r.image, rarity: r.rarity };   // #170 : recette, ou public dès l'ouverture
  return out;
}

// ── Administration ─────────────────────────────────────────────────────────────

/**
 * Remise à zéro CIBLÉE de l'exploration de recette (« RESET ») : explorations en cours des créatures de recette annulées
 * SANS butin (statut `cancelled`, rien n'est supprimé), stamina remise au maximum. Rien d'autre n'est touché.
 */
function resetTest({ confirm } = {}, { actor = 'admin' } = {}) {
  if (confirm !== 'RESET') throw new ExploreError(400, 'Remise à zéro : tape « RESET ».', 'confirm_required');
  return db.runTransaction(() => {
    const crs = conn().prepare("SELECT uuid, owner_id, egg_uuid, stamina_max FROM creatures WHERE scope = 'real' AND test = 1 AND retired_at IS NULL").all();
    const out = { cancelled: 0, creatures: 0 };
    const nowMs = Date.now();
    for (const c of crs) {
      out.cancelled += conn().prepare("UPDATE creature_explorations SET status = 'cancelled', cancelled_by = ? WHERE creature_uuid = ? AND status = 'away'").run(actor, c.uuid).changes;
      conn().prepare('UPDATE creatures SET stamina = stamina_max, stamina_ms = ? WHERE uuid = ?').run(nowMs, c.uuid);
      conn().prepare('INSERT INTO creature_ops (scope, user_id, kind, request_id, egg_uuid, payload) VALUES (?, ?, ?, ?, ?, ?)')
        .run('real', c.owner_id, 'explore_reset', `xreset-${nowMs}-${c.uuid.slice(0, 8)}`, c.egg_uuid, JSON.stringify({ creature: c.uuid, actor }));
      out.creatures++;
    }
    _audit('explore_test_reset', out, actor);
    return out;
  });
}

/** Retire les explorations en cours d'une créature retirée (remise à zéro de la recette #157) : annulées, sans butin. */
function retireForCreature(creatureUuid, actor = 'admin') {
  try { require('./leather').release(creatureUuid); } catch (_) { /* maroquinerie absente (bases de test partielles) */ }   // #213 : la sacoche revient à l'inventaire
  try { require('./sawmill').release(creatureUuid); } catch (_) { /* scierie absente (bases de test partielles) */ }   // #281
  try { require('./training').cancelFor(creatureUuid); } catch (_) { /* camp absent (bases de test partielles) */ }   // #214
  try { require('./wildCave').cancelFor(creatureUuid); } catch (_) { /* grottes absentes (bases de test partielles) */ }   // #184
  try { require('./survival').cancelFor(creatureUuid); } catch (_) { /* survie absente (bases de test partielles) */ }   // #245
  return conn().prepare("UPDATE creature_explorations SET status = 'cancelled', cancelled_by = ? WHERE creature_uuid = ? AND status = 'away'").run(actor, creatureUuid).changes;
}

/**
 * #227 — graines réellement rapportées, tous comptes confondus et sans aucun nom : par lieu et par règle de départ, retours admissibles, graines tirées, garanties,
 * et nombre attendu d'après les chances figées ; séries en cours. Les 5 000 derniers retours.
 */
function seedStats() {
  const by = new Map();
  for (const e of conn().prepare("SELECT zone_id, loot, params, seed_gift FROM creature_explorations WHERE status = 'claimed' AND test = 0 AND kind = 'expedition' ORDER BY id DESC LIMIT 5000").iterate()) {
    const f = _json(e.params, {}).forage; if (!f || !(f.seedChancePct > 0) || !f.seeds?.length) continue;
    const k = `${e.zone_id}|${f.seedChancePct - (f.seedBonus ?? 0)}`, r = by.get(k) ?? { zone: e.zone_id, name: zoneById(e.zone_id)?.names?.fr ?? e.zone_id, base: f.seedChancePct - (f.seedBonus ?? 0), returns: 0, found: 0, sure: 0, expected: 0 };
    r.returns++; r.expected += f.seedChancePct / 100; if (e.seed_gift) r.sure++; else if (Object.keys(_json(e.loot, {})).some(forage.isSeed)) r.found++;
    by.set(k, r);
  }
  const st = conn().prepare('SELECT COUNT(*) players, COALESCE(MAX(streak), 0) longest, COALESCE(SUM(given), 0) given FROM creature_seed_streaks').get();
  return { rows: [...by.values()].map(r => ({ ...r, expected: Math.round(r.expected * 100) / 100 })).sort((a, b) => b.returns - a.returns), ...st };
}

function adminView({ nowMs = Date.now() } = {}) {
  const s = settings();
  const name = id => { try { return db.getUserById(id)?.username ?? `#${id}`; } catch (_) { return `#${id}`; } };
  const recent = conn().prepare('SELECT * FROM creature_explorations ORDER BY id DESC LIMIT 20').all()
    .map(e => ({ uuid: e.uuid, username: name(e.user_id), test: !!e.test, kind: e.kind, zone: e.zone_id, status: e.status, phase: _phase(e, nowMs), startedAt: new Date(e.started_ms).toISOString(),
      endsAt: new Date(e.ends_ms).toISOString(), staminaCost: e.stamina_cost, loot: _lootOf(e), claimedAt: e.claimed_ms ? new Date(e.claimed_ms).toISOString() : null }));
  const testCreatures = conn().prepare("SELECT uuid, owner_id, species_id, stamina, stamina_max, stamina_ms FROM creatures WHERE scope = 'real' AND test = 1 AND retired_at IS NULL").all()
    .map(c => ({ uuid: c.uuid, username: name(c.owner_id), speciesId: c.species_id,
      stamina: staminaAt({ stamina: c.stamina, staminaMax: c.stamina_max, staminaMs: c.stamina_ms }, s.test.staminaRegenPerHour, nowMs).value, staminaMax: c.stamina_max }));
  const totals = conn().prepare('SELECT test, item, SUM(qty) n FROM creature_explore_loot GROUP BY test, item ORDER BY test DESC, item').all();
  const items = [...monuments.resources().values()].map(r => ({ id: r.id, name: r.names?.fr ?? r.id, source: r.source }));
  // #170 — catalogue, régimes proposés et butins par espèce et par lieu (aperçu calculé, lecture seule)
  let dietRows = [];
  try {
    dietRows = require('./creatures').species().map(sp => {
      const key = forage.dietKey(sp), d = forage.diet(key);
      return { id: sp.id, name: sp.names?.fr ?? sp.id, icon: sp.icon, catalogStatus: sp.catalogStatus, key: d?.key ?? null, diet: d?.names?.fr ?? null,
        zones: Object.fromEntries(Object.keys(s.forage.tables).map(z => [z, forage.preview(s.forage, z, key)])),
        publicZones: Object.fromEntries(Object.keys(s.forage.public.tables).map(z => [z, forage.preview(forage.publicCfg(s.forage), z, key)])) };
    });
  } catch (_) { dietRows = []; }
  const forageView = { contract: forage.CONTRACT_VERSION, places: Object.fromEntries(Object.keys(s.forage.public.tables).map(z => [z, { name: zoneById(z, s)?.names?.fr ?? z, base: forage.seedPct({ ...forage.publicCfg(s.forage) }, z), own: s.forage.public.seedZones[z] ?? null, ...forage.place(forage.publicCfg(s.forage), z) }])), dietKeys: forage.DIET_KEYS.map(k => ({ key: k, name: forage.diet(k).names.fr })), species: dietRows,
    resources: forage.RESOURCES.map(r => ({ id: r.id, name: r.names.fr, food: r.food, rarity: r.rarity, seed: r.seed ?? null })) };
  return { settings: s, recent, testCreatures, totals, items, forage: forageView, seedStats: seedStats(),
    counts: conn().prepare("SELECT COUNT(*) n, SUM(status = 'away') away, SUM(status = 'claimed') claimed, SUM(status = 'cancelled') cancelled FROM creature_explorations").get() };
}

/**
 * #170 — ouvre les butins naturels PUBLICS. Point d'entrée unique de la décision conjointe #170/#171/#172 (GO du propriétaire du
 * 26/12/2026, commentaires 8092899636 et 8092900080), à appeler DANS sa transaction après avoir ouvert `crops` au public : sans
 * cultures réelles, une graine ne servirait à rien. Ne rouvre jamais après un OFF fait au panel. Le butin de recette reste isolé.
 */
function openPublicForage({ note, actor } = {}) {
  if (require('./previews').settings('crops').mode !== 'public') throw new ExploreError(409, 'Butins naturels publics : les cultures (#171) doivent être publiques.', 'crops_required');
  if (String(note ?? '').trim().length < 3) throw new ExploreError(400, 'Butins naturels publics : note obligatoire (autorisation du propriétaire).', 'note_required');
  const f = settings().forage;
  if (f.public.openedAt) return { changed: false, enabled: f.public.enabled };
  return db.runTransaction(() => {
    const data = _json(conn().prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, {});
    data.forage = { ...f, public: { ...f.public, enabled: true, openedAt: new Date().toISOString() } };
    conn().prepare("UPDATE creature_explore_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify(data), actor ?? 'admin');
    _audit('explore_settings', { 'forage.public.enabled': { from: false, to: true }, note }, actor);
    return { changed: true, enabled: true };
  });
}

/**
 * Décisions du propriétaire appliquées UNE fois au démarrage (admin_config_decisions, #139) ; jamais rejouées, et jamais
 * appliquées si le panel a déjà touché les réglages (un OFF manuel est respecté).
 *
 * #158 — GO du propriétaire du 24/12/2026 (commentaires 8035052225 et 8035413595) : éclosion #157 validée → ouverture de
 * l'exploration de RECETTE uniquement (créature de recette, 30 min, ⚡30, butin isolé jamais crédité). Aucun reset, aucune
 * réattribution d'œuf, exploration PUBLIQUE non ouverte (avant la recette du propriétaire).
 */
const OWNER_DECISIONS = [
  { id: 'issue158-explore-test-open-2026-12-24', kind: 'openTest',
    note: 'GO du propriétaire du 24/12/2026 (#158, commentaires 8035052225 et 8035413595) : éclosion #157 validée — exploration de recette ouverte (30 min, ⚡30, butin isolé non crédité) ; exploration publique non ouverte avant recette' },
  // #168 — GO du propriétaire du 25/12/2026 : expéditions hivernales de Niviko éclos (seulement), activées une fois ;
  // jamais rejouée après un réglage « givre » fait dans le panel. Recette #158 et exploration publique : inchangées.
  { id: 'issue168-givre-expeditions-2026-12-25', kind: 'openGivre',
    note: 'GO du propriétaire du 25/12/2026 (#168) : expéditions hivernales exclusives de Niviko éclos — 15 min, 1 unité, 2 par jour (Bruxelles) ; zones normales et autres espèces fermées' },
  // #158 — décision ferme du propriétaire du 25/12/2026 (commentaire 8068279053) : plus aucune ressource minière dans les
  // zones ENREGISTRÉES (pierre retirée de la Lisière, Vieille carrière retirée). Restriction de sécurité : appliquée même si
  // le panel a touché les réglages (elle n'ouvre rien). Explorations engagées, journaux et butins existants : inchangés.
  { id: 'issue158-no-mining-loot-2026-12-25', kind: 'noMiningLoot',
    note: 'Décision du propriétaire du 25/12/2026 (#158, commentaire 8068279053) : aucun Digling ne rapporte de ressource obtenable au minage — Lisière = bois seul, Vieille carrière retirée ; sorties engagées et butins existants inchangés' },
  // #158 — GO conditionnel du propriétaire du 25/12/2026 (commentaire 8075943383) : expéditions PUBLIQUES de 2 h ouvertes à
  // toute créature éclose (hors recette et hors Niviko #168), butin réel (bois) crédité une fois dans l'inventaire. Conditions
  // remplies dans la même livraison : ressources sans mine vérifiées + cumul de recette clarifié. Appliquée une fois ; jamais
  // rejouée, et sans effet si le panel a déjà réglé l'ouverture publique (un OFF manuel est respecté).
  { id: 'issue158-public-open-2026-12-25', kind: 'openPublic',
    note: 'GO conditionnel du propriétaire du 25/12/2026 (#158, commentaire 8075943383) : expéditions publiques 2 h (120 min), ⚡40, +20/h, Lisière bois 4–8 crédité dans l\'inventaire ; recette Opalisse 30 min isolée et Niviko #168 inchangés' },
  // #170 — « développement et test isolé autorisés » : butins naturels ouverts à la créature de RECETTE seulement. Aucun crédit
  // réel, aucune zone publique. Jamais rejouée ni appliquée si le panel a déjà touché l'interrupteur.
  { id: 'issue170-forage-test-open-2026-12-26', kind: 'openForage',
    note: 'Ticket #170 du propriétaire (25/12/2026) : test isolé autorisé — butins naturels selon le régime pour la créature de recette (inventaire de recette, non crédité) ; expéditions publiques et Niviko inchangés' },
  // #205 — demande du propriétaire du 27/12/2026 : sorties ordinaires de 30 min, bois garanti partout (Niviko compris), un matériau de
  // construction par sortie. La durée est une décision ferme ; coût, trouvailles et graines ne changent que s'ils ont encore la valeur
  // livrée avant (un réglage du panel est gardé). N'ouvre ni ne ferme rien. Sorties en cours, recette isolée et cycle de Niviko : inchangés.
  { id: 'issue205-harvest-30min-2026-12-27', kind: 'harvest205',
    note: 'Demande du propriétaire du 27/12/2026 (#205) : expéditions de récolte 2 h → 30 min, ⚡40 → 10, bois 2–4 garanti dans tous les lieux (Niviko +1–2), 1 matériau courant 1–2, 1 à 2 trouvailles, graine 25 % → 6,25 %' },
  // #228 — croc et corne des carnivores généralistes. Les tables enregistrées par une décision ou au panel priment sur celles du code : les deux
  // entrées y sont ajoutées une fois, sans toucher aux autres. Même nombre de trouvailles ; retirer une entrée au panel est ensuite respecté.
  { id: 'issue228-fang-horn-loot-2026-12-29', kind: 'loot228',
    note: 'GO du propriétaire du 28/12/2026 (#228, lot 1) : croc et corne parmi les trouvailles des carnivores généralistes, sans trouvaille supplémentaire' },
  // #253 — chance de graine par lieu. Seulement si le taux commun est resté celui de #205 : un réglage du panel est gardé.
  { id: 'issue253-seed-by-place-2026-12-30', kind: 'seeds253',
    note: 'GO du propriétaire du 29/12/2026 (#253 et #227) : chance de graine par lieu, 12,5 % de base pour les graines ordinaires (au lieu de 6,25 %), graines rares inchangées ; bonus de niveau et jet unique inchangés' },
  // #227 — garantie anti-série noire : au plus 10 retours admissibles de suite sans graine, par compte. Nouveaux départs seulement.
  { id: 'issue227-seed-guarantee-2026-12-30', kind: 'seedSure227',
    note: 'GO du propriétaire du 29/12/2026 (#227) : au plus 10 retours ordinaires de suite sans graine par compte, le dixième rapporte une graine ordinaire du lieu ; départs suivants seulement, chances et autres butins inchangés' },
  // #240 — six graines de plus, chacune dans son lieu. La chance du lieu monte pour qu'aucune graine déjà là ne devienne plus rare, à aucun niveau ; un lieu réglé à 0 % le reste.
  { id: 'issue240-new-seeds-2026-12-30', kind: 'seeds240',
    note: 'GO du propriétaire du 29/12/2026 (#240) : six plantes propres à DIG!, une graine par lieu adapté, jet unique inchangé, aucune graine existante moins fréquente, à aucun niveau' },
];

/** #240 — ajoute les nouvelles graines aux lieux ; une graine retirée ensuite au panel ne revient pas. */
function _applySeeds240(d) {
  const { tables, seedZones, added } = forage.withSeeds(settings().forage.public, forage.SEEDS_240);
  if (added.length) updateSettings({ forage: { public: { tables, seedZones } }, note: d.note }, { actor: `décision ${d.id}` });
  return { added, seedZones };
}
/** #228 — ajoute croc et corne aux tables publiques ENREGISTRÉES qui ne les ont pas encore ; un lieu non enregistré suit déjà le code. */
function _applyLoot228(c, d) {
  const data = _json(c.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, null);
  if (!data) throw new Error('réglages d\'exploration illisibles');
  const tables = data.forage?.public?.tables ?? {}, done = {};
  for (const [zone, list] of Object.entries(tables)) {
    const add = (forage.DEFAULT_PUBLIC.tables[zone] ?? []).filter(e => ['croc', 'corne'].includes(e.item) && Array.isArray(list) && !list.some(x => x.item === e.item));
    if (add.length) { tables[zone] = [...list, ...add]; done[zone] = add.map(e => e.item); }
  }
  if (!Object.keys(done).length) return { loot: 'tables du code' };
  c.prepare("UPDATE creature_explore_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify(data), `décision ${d.id}`);
  _audit('explore_settings', { loot228: done, note: d.note }, `décision ${d.id}`);
  return { loot: done };
}

/** #227 — met la garantie en service, sauf si le panel l'a déjà réglée. */
function _applySeedSure227(c, d) {
  const data = _json(c.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, {}), was = data.forage?.public?.seedGuarantee ?? 0;
  if (was !== 0) return { seedGuarantee: `gardé (${was})` };
  updateSettings({ forage: { public: { seedGuarantee: 10 } }, note: d.note }, { actor: `décision ${d.id}` });
  return { seedGuarantee: 10 };
}
/** #253 — écrit la chance de graine de chaque lieu ; le taux commun reste celui des lieux qui n'en ont pas. */
function _applySeeds253(c, d) {
  const data = _json(c.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, null), p = settings().forage.public;
  if (!data) throw new Error('réglages d\'exploration illisibles');
  if (p.seedChancePct !== 6.25 || Object.keys(p.seedZones).length) return { seedZones: `gardé (${p.seedChancePct} %, réglé dans le panel)` };
  data.forage = { ...(data.forage ?? {}), public: { ...(data.forage?.public ?? {}), seedZones: { ...forage.SEED_ZONES } } };
  c.prepare("UPDATE creature_explore_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify(data), `décision ${d.id}`);
  _audit('explore_settings', { 'forage.public.seedZones': { from: {}, to: forage.SEED_ZONES }, note: d.note }, `décision ${d.id}`);
  return { seedZones: forage.SEED_ZONES };
}

/** #205 — écrit le barème de 30 min ; renvoie ce qui a changé. */
function _applyHarvest205(c, d) {
  const data = _json(c.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, null), s = settings();
  if (!data) throw new Error('réglages d\'exploration illisibles');
  if (s.harvest.activeAt) return { harvest: 'déjà actif' };
  const p = s.forage.public, done = { durationMinutes: `${s.normal.durationMinutes} → 30` };
  const normal = { ...s.normal, durationMinutes: 30 }, pub = { ...p };
  const swap = (obj, k, from, to) => { if (obj[k] === from) { obj[k] = to; done[k] = `${from} → ${to}`; } else done[k] = `gardé (${obj[k]})`; };
  swap(normal, 'staminaCost', 40, 10);
  swap(pub, 'finds', 3, 2);
  if (pub.finds === 2 && pub.findsMin == null) pub.findsMin = 1;
  swap(pub, 'seedChancePct', 25, 6.25);
  const next = { ...data, normal, forage: { ...s.forage, public: pub }, harvest: { ...s.harvest, activeAt: new Date().toISOString() } };
  c.prepare("UPDATE creature_explore_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify(next), `décision ${d.id}`);
  _audit('explore_settings', { harvest205: done, note: d.note }, `décision ${d.id}`);
  return { ...done, wood: next.harvest.wood, givreWood: next.harvest.givreWood, build: next.harvest.build.tables };
}

const _OLD_LISIERE_FR = 'Des sous-bois calmes où ramasser du bois mort et quelques pierres.';
/** Zones enregistrées sans ressource minière (et texte de la Lisière mis à jour s'il citait encore les pierres). */
function _stripMiningFromStored(c, d) {
  const r = c.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get();
  const data = _json(r?.data, null);
  if (!data || !Array.isArray(data.zones) || !data.zones.length) return { zones: 'défauts (bois seul)' };
  const before = data.zones.map(z => ({ id: z.id, rewards: (z.rewards ?? []).map(x => x.item) }));
  const zones = _sanitizeZones(data.zones).map(z => (z.id === 'lisiere' && z.descriptions?.fr === _OLD_LISIERE_FR ? { ...z, descriptions: LISIERE_TEXT } : z));
  // Catalogue illisible au démarrage (tout serait jugé « minier ») : ne rien écrire, décision retentée au prochain démarrage
  if (!zones.length || !_knownItem('pierre') || _isMiningItem('bois')) throw new Error('catalogue des ressources indisponible');
  if (JSON.stringify(zones) === JSON.stringify(data.zones)) return { zones: 'inchangées (aucune ressource minière)' };
  c.prepare("UPDATE creature_explore_settings SET data = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1").run(JSON.stringify({ ...data, zones }), `décision ${d.id}`);
  _audit('explore_settings', { zones: { from: before, to: zones.map(z => ({ id: z.id, rewards: z.rewards })) }, note: d.note }, `décision ${d.id}`);
  return { zones: { from: before, to: zones.map(z => ({ id: z.id, rewards: z.rewards.map(x => x.item) })) } };
}

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = settings();
        const untouched = s.updatedBy === 'réglages initiaux #158' || String(s.updatedBy ?? '').startsWith('décision ');
        let done;
        if (d.kind === 'noMiningLoot') {
          done = _stripMiningFromStored(c, d);
        } else if (d.kind === 'harvest205') {
          done = _applyHarvest205(c, d);
        } else if (d.kind === 'loot228') {
          done = _applyLoot228(c, d);
        } else if (d.kind === 'seeds253') {
          done = _applySeeds253(c, d);
        } else if (d.kind === 'seedSure227') {
          done = _applySeedSure227(c, d);
        } else if (d.kind === 'seeds240') {
          done = _applySeeds240(d);
        } else if (d.kind === 'openPublic') {
          const pubTouched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'explore_settings' AND details LIKE '%\"normal.enabled\"%' LIMIT 1").get();
          if (!s.normal.enabled && !pubTouched) {
            // Lisière : 3–6 (recette 30 min) → 4–8 pour 2 h, seulement si la table enregistrée est restée celle d'origine
            const lis = s.zones.find(z => z.id === 'lisiere');
            const zones = lis && JSON.stringify(lis.rewards) === JSON.stringify([{ item: 'bois', min: 3, max: 6 }])
              ? s.zones.map(z => (z.id === 'lisiere' ? { ...z, rewards: LISIERE_PUBLIC_REWARDS } : z)) : undefined;
            updateSettings({ normal: { enabled: true, durationMinutes: 120, staminaCost: 40, staminaRegenPerHour: 20 }, ...(zones ? { zones } : {}), go: 'GO', note: d.note },
              { actor: `décision ${d.id}` });
            done = { 'normal.enabled': 'false → true', normal: '120 min, ⚡40, +20/h', lisiere: zones ? 'bois 3–6 → 4–8' : 'inchangée (réglée dans le panel)' };
          } else done = { 'normal.enabled': `inchangé (${s.normal.enabled}${pubTouched ? ', réglé dans le panel' : ''})` };
        } else if (d.kind === 'openForage') {
          const touched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'explore_settings' AND details LIKE '%\"forage.enabled\"%' LIMIT 1").get();
          if (!s.forage.enabled && !touched) {
            updateSettings({ forage: { enabled: true }, note: d.note }, { actor: `décision ${d.id}` });
            done = { 'forage.enabled': 'false → true (recette)' };
          } else done = { 'forage.enabled': `inchangé (${s.forage.enabled}${touched ? ', réglé dans le panel' : ''})` };
        } else if (d.kind === 'openGivre') {
          const givreTouched = c.prepare("SELECT 1 FROM creature_audit WHERE action = 'explore_settings' AND details LIKE '%\"givre.%' LIMIT 1").get();
          if (!s.givre.enabled && !givreTouched) {
            updateSettings({ givre: { enabled: true }, note: d.note }, { actor: `décision ${d.id}` });
            done = { 'givre.enabled': 'false → true' };
          } else done = { 'givre.enabled': `inchangé (${s.givre.enabled}${givreTouched ? ', réglé dans le panel' : ''})` };
        } else if (d.kind === 'openTest' && !s.test.enabled && untouched) {
          updateSettings({ test: { enabled: true }, go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
          done = { 'test.enabled': 'false → true' };
        } else done = { 'test.enabled': `inchangé (${s.test.enabled}${untouched ? '' : ', réglé dans le panel'})` };
        _audit('owner_decision', { id: d.id, done }, `décision ${d.id}`);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, d.kind === 'openGivre' ? 'creature_explore_givre' : d.kind === 'noMiningLoot' ? 'creature_explore_zones' : d.kind === 'openPublic' ? 'creature_explore_normal' : d.kind === 'openForage' || d.kind === 'loot228' || d.kind === 'seeds253' || d.kind === 'seedSure227' || d.kind === 'seeds240' ? 'creature_explore_forage' : d.kind === 'harvest205' ? 'creature_explore_harvest' : 'creature_explore_test',
            JSON.stringify(d.kind === 'harvest205' ? { normal: s.normal, findsMin: s.forage.public.findsMin, finds: s.forage.public.finds, seedChancePct: s.forage.public.seedChancePct, updatedBy: s.updatedBy } : d.kind === 'noMiningLoot' ? { updatedBy: s.updatedBy } : d.kind === 'openPublic' ? { normal: s.normal, updatedBy: s.updatedBy } : d.kind === 'openForage' ? { enabled: s.forage.enabled, updatedBy: s.updatedBy }
              : { enabled: d.kind === 'openGivre' ? s.givre.enabled : s.test.enabled, updatedBy: s.updatedBy }), JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[explore] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[explore] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = {
  openPublicForage, ExploreError, DEFAULT_SETTINGS, DEFAULT_ZONES, WOOD, init, settings, updateSettings, staminaAt, rollLoot,
  creatureOp: _op, harvestOpen, harvests, sourcesOf, isOrdinary, isAway, isBusy, inCave: _inCave, trialTrip, trialFinds, trialLoot, depart, departMany, placeTable, tripFacts, seedSeries, seedStats, claim, claimAll, creatureState, itemInfo, lootTotals, splitLegacy, LISIERE_PUBLIC_REWARDS, resetTest, retireForCreature, adminView, OWNER_DECISIONS, applyOwnerDecisions,
  BUILD_ITEMS, DEFAULT_HARVEST, applyYield, WORLDS: worlds.WORLDS, trialWorldTrip, brusselsDay, worldUsedToday, restOf, spendForCave,
  startZones, zoneById, assertFree, assertHealthy, spendForTrip, modeOf: _mode, creatureRow: _creatureRow,
};
