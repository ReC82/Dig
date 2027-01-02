'use strict';
/**
 * discovery.js — Points « nouveau » sur les fonctionnalités jamais consultées (#164, GO du propriétaire du 24/12/2026).
 *
 * Un point rouge signale une fonctionnalité RÉELLEMENT ouverte à ce compte et jamais consultée. Le client le propage à
 * tous les menus parents (ex. Collection › Inventaire › Monuments) et ne le retire qu'à la consultation effective de la
 * destination (POST /api/discover/seen). L'état est gardé côté serveur, par compte : il suit le joueur sur tous ses
 * appareils.
 *
 * Règles :
 * - **Jamais** pour une fonction fermée, en bac à sable / avant-première, pilote ou admin : seul l'accès PUBLIC (même
 *   décision serveur que la fonctionnalité elle-même) allume un point. Les invités n'en ont aucun.
 * - **Joueurs existants** : on ne prétend pas connaître les visites passées, qui n'étaient pas tracées. À la première
 *   lecture, seules les PREUVES en base (village fondé, Forge construite, don à un monument, échange, duel…) marquent une
 *   fonctionnalité comme déjà vue (`source = 'evidence'`) ; le reste garde son point jusqu'à la première visite.
 * - **Nouveaux joueurs** : déblocage progressif. Chaque fonctionnalité a un palier de blocs détruits (`minBlocks`,
 *   vérifié par le client sur sa partie) : un débutant ne reçoit pas tous les points dès la première minute.
 * - **Distinct** des actions à réclamer (pastilles existantes) et des notifications : forme et position différentes
 *   côté client, aucune incidence sur le jeu (affichage seulement, aucune règle de gameplay).
 * - Admin : 📰 Actualités → « Points nouveau » : interrupteur global et par fonctionnalité, compteurs vus / total.
 *
 * Ajouter une fonctionnalité (cycle de livraison #139) : une entrée dans FEATURES ici + son chemin dans
 * public/js/discover.js (NODES), puis la livraison réellement active. Une clé inconnue est refusée.
 */
const db = require('./db');

/**
 * Registre. `since` : mise en service publique réelle (UTC, information admin). `minBlocks` : palier de blocs détruits
 * avant d'afficher le point. `gate(uid)` : vrai seulement si la fonctionnalité est PUBLIQUE pour ce compte.
 * `evidence` : requête SQL (paramètres répétés = uid) qui prouve une consultation passée.
 */
const FEATURES = [
  { key: 'village', since: '2026-12-17', minBlocks: 100, label: 'Mon village',
    gate: uid => _villageReal(uid),
    evidence: "SELECT 1 FROM village_plots WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  { key: 'forge', since: '2026-12-21', minBlocks: 300, label: 'Village › Forge',
    gate: uid => _villageReal(uid) && _building('forge', uid),
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'forge' LIMIT 1" },
  { key: 'incubator', since: '2026-12-24', minBlocks: 150, label: 'Village › Incubateur',
    gate: uid => _villageReal(uid) && _building('incubateur', uid),
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'incubateur' LIMIT 1" },
  // #168 (25/12) : incubateur événementiel (œufs d'événement, dont l'œuf de Noël)
  { key: 'event_incubator', since: '2026-12-25', minBlocks: 100, label: 'Village › Incubateur événementiel',
    gate: uid => _villageReal(uid) && _building('incubateur_evenement', uid),
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'incubateur_evenement' LIMIT 1" },
  // #169 (26/12) : atelier d'alchimie (catalyseurs d'éclosion), seulement si le drapeau est PUBLIC
  { key: 'alchemy', since: '2026-12-26', minBlocks: 200, label: 'Village › Atelier d\'alchimie',
    gate: uid => { try { return require('./alchemy').isPublic() && _villageReal(uid) && _building('alchimie', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'alchimie' LIMIT 1" },
  // #183/#180 (26/12) : sanctuaire de lithomancie (pierres d'affinité de la Forge), seulement si le drapeau est PUBLIC
  { key: 'sanctuary', since: '2026-12-26', minBlocks: 300, label: 'Village › Sanctuaire de lithomancie',
    gate: uid => { try { return require('./lithomancy').isPublic() && _villageReal(uid) && _building('sanctuaire', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'sanctuaire' AND state IS NULL LIMIT 1" },
  // #213 (28/12) : maroquinerie (sacoches des Diglings)
  { key: 'leather_workshop', since: '2026-12-28', minBlocks: 300, label: 'Village › Maroquinerie',
    gate: uid => { try { return require('./leather').isPublic() && _villageReal(uid) && _building('maroquinerie', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'maroquinerie' AND state IS NULL LIMIT 1" },
  // #214 (28/12) : camp d'entraînement (niveaux des Diglings)
  { key: 'training_camp', since: '2026-12-28', minBlocks: 300, label: 'Village › Camp d\'entraînement',
    gate: uid => { try { return require('./training').isPublic() && _villageReal(uid) && _building('camp_entrainement', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'camp_entrainement' AND state IS NULL LIMIT 1" },
  // #203 (28/12) : Fonderie (offerte à qui a une Forge)
  { key: 'foundry', since: '2026-12-28', minBlocks: 300, label: 'Village › Fonderie',
    gate: uid => { try { return require('./foundryBuilding').isPublic() && _villageReal(uid) && _building('fonderie', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'fonderie' AND state IS NULL LIMIT 1" },
  // #227 (29/12) : Ferme (graines retrouvées à la récolte)
  { key: 'farm', since: '2026-12-29', minBlocks: 300, label: 'Village › Ferme',
    gate: uid => { try { return require('./farm').isPublic() && _villageReal(uid) && _building('ferme', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'ferme' AND state IS NULL LIMIT 1" },
  // #279 (31/12) : Pharmacie (remèdes des Diglings malades)
  { key: 'pharmacy', since: '2026-12-31', minBlocks: 300, label: 'Village › Pharmacie',
    gate: uid => { try { return require('./climate').isPublic() && _villageReal(uid) && _building('pharmacie', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'pharmacie' LIMIT 1" },
  // #281 (31/12) : Scierie (planches et carriole de récolte)
  { key: 'sawmill', since: '2026-12-31', minBlocks: 300, label: 'Village › Scierie',
    gate: uid => { try { return require('./sawmill').isPublic() && _villageReal(uid) && _building('scierie', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'scierie' LIMIT 1" },
  // #296 (02/01/2027) : Four à charbon, page de la Scierie ; montré à qui a déjà la Scierie
  { key: 'charcoal', since: '2027-01-02', minBlocks: 300, label: 'Village › Scierie › Four à charbon',
    gate: uid => { try { return require('./charcoal').isPublic() && _villageReal(uid) && require('./charcoal').villageView(uid)?.open === true && !!db.getDb().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'scierie' LIMIT 1").get(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM charcoal_batches WHERE user_id = ? LIMIT 1' },
  // #287 (31/12) : Atelier de mécanique (engrenage, ressort, axe)
  { key: 'mechanics', since: '2026-12-31', minBlocks: 300, label: 'Village › Atelier de mécanique',
    gate: uid => { try { return require('./mechanics').isPublic() && _villageReal(uid) && _building('mecanique', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'mecanique' LIMIT 1" },
  // #295 (01/01/2027) : Autel du bois, montré à qui a déjà une Scierie
  { key: 'altars', since: '2027-01-01', minBlocks: 300, label: 'Village › Autel du bois',
    gate: uid => { try { return require('./altars').isPublic() && _villageReal(uid) && _building('autel_bois', uid) && !!require('./sawmill').villageView(uid) && !!db.getDb().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'scierie' LIMIT 1").get(uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'autel_bois' LIMIT 1" },
  // #239 (30/12) : Composteur (engrais pour une culture)
  { key: 'compost', since: '2026-12-30', minBlocks: 300, label: 'Village › Composteur',
    gate: uid => { try { return require('./compost').isPublic() && _villageReal(uid) && _building('composteur', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'composteur' LIMIT 1" },
  // #241 (30/12) : Verger, une fois une première graine trouvée (aucun indice avant)
  { key: 'orchard', since: '2026-12-30', minBlocks: 300, label: 'Village › Verger',
    gate: uid => { try { const o = require('./orchard'); return o.isPublic() && _villageReal(uid) && o.known(uid).length > 0; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM village_orchards WHERE user_id = ? LIMIT 1' },
  // #238 (30/12) : Citerne, bâtiment constructible dont la fonction viendra plus tard
  { key: 'cistern', since: '2026-12-30', minBlocks: 300, label: 'Village › Citerne',
    gate: uid => _villageReal(uid) && _building('citerne', uid),
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'citerne' LIMIT 1" },
  // #181/#182 (26/12) : atelier d'artisanat (clés de coffre) et onglet Fonte de la Forge, seulement si leurs drapeaux sont PUBLICS
  { key: 'craft_workshop', since: '2026-12-26', minBlocks: 300, label: 'Village › Atelier d\'artisanat',
    gate: uid => { try { return require('./chestKeys').isPublic() && _villageReal(uid) && _building('artisanat', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'artisanat' AND state IS NULL LIMIT 1" },
  { key: 'smelting', since: '2026-12-26', minBlocks: 300, label: 'Village › Fonte',
    gate: uid => { try { return require('./smelting').isPublic() && _villageReal(uid) && _hasSmelter(uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_smelts WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  // #204 (30/12) : Rendement, dans la Forge déjà construite
  { key: 'forge_yield', since: '2026-12-30', minBlocks: 300, label: 'Village › Forge › Rendement',
    gate: uid => { try { return require('./harvestYield').open(uid) && require('./harvestYield').isPublic() && !!db.getDb().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'forge' LIMIT 1").get(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM village_yields WHERE user_id = ? LIMIT 1' },
  // #228 (29/12) : onglet Potions de Rage, pour qui a déjà l'atelier d'alchimie (sans atelier : point « alchemy » du catalogue)
  { key: 'rage_potions', since: '2026-12-29', minBlocks: 300, label: 'Village › Alchimie › Potions de Rage',
    gate: uid => { try { return require('./ragePotionCraft').isPublic() && _villageReal(uid) && !!db.getDb().prepare("SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'alchimie' LIMIT 1").get(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM potion_crafts WHERE user_id = ? LIMIT 1' },
  // #171/#172 (26/12) : cultures (bouton de la carte, une fois la maison posée) et puits, seulement si le drapeau est PUBLIC
  { key: 'crops', since: '2026-12-26', minBlocks: 200, label: 'Village › Cultures',
    gate: uid => { try { return require('./crops').isPublic() && _villageReal(uid) && _building('puits', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_crops WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  { key: 'well', since: '2026-12-26', minBlocks: 200, label: 'Village › Puits',
    gate: uid => { try { return require('./crops').isPublic() && _villageReal(uid) && _building('puits', uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM village_buildings WHERE scope = 'real' AND user_id = ? AND type = 'puits' AND state IS NULL LIMIT 1" },
  { key: 'inventory', since: '2026-12-16', minBlocks: 30, label: 'Collection › Inventaire',
    gate: uid => { const a = _monAccess(uid); return !!a && a.inventory && !a.sandbox; },
    evidence: "SELECT 1 FROM monument_contributions WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  { key: 'monuments', since: '2026-12-16', minBlocks: 50, label: 'Village › Monuments',
    gate: uid => { const a = _monAccess(uid); return !!a && a.monuments && !a.sandbox; },
    evidence: "SELECT 1 FROM monument_contributions WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  { key: 'eggs', since: '2026-12-19', minBlocks: 150, label: 'Collection › Inventaire › Objets spéciaux',
    gate: uid => _creaturesReal(uid),
    evidence: "SELECT 1 FROM creature_incubations WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  { key: 'creatures', since: '2026-12-24', minBlocks: 150, label: 'Collection › Diglings et bestiaire',
    gate: uid => _creaturesReal(uid),
    evidence: null },
  // #184 (28/12) : grottes sauvages, seulement en progression réelle et pour qui a un Digling à y envoyer
  { key: 'wild_caves', since: '2026-12-28', minBlocks: 150, label: 'Collection › Diglings › Grottes sauvages',
    gate: uid => { try { return require('./wildCave').isPublic() && _creaturesReal(uid) && !!db.getDb().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND test = 0 AND retired_at IS NULL LIMIT 1").get(uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM wild_cave_battles WHERE scope = 'real' AND user_id = ? LIMIT 1" },
  // #245 (29/12) : Épreuve des profondeurs, pour qui a un Digling à y engager
  { key: 'survival', since: '2026-12-29', minBlocks: 150, label: 'Collection › Diglings › Épreuve des profondeurs',
    gate: uid => { try { const s = require('./survival'); return s.isPublic() && s.open(uid) && s.summary(uid).eligible; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM survival_runs WHERE user_id = ? LIMIT 1' },
  // #188 (28/12) : aventures de découverte, pour qui a un Digling à y envoyer
  { key: 'adventures', since: '2026-12-28', minBlocks: 150, label: 'Collection › Diglings › Aventures',
    gate: uid => { try { return require('./previews').settings('adventures').mode === 'public' && _creaturesReal(uid) && !!db.getDb().prepare("SELECT 1 FROM creatures WHERE scope = 'real' AND owner_id = ? AND test = 0 AND retired_at IS NULL LIMIT 1").get(uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM creature_explorations WHERE kind = 'adventure' AND user_id = ? LIMIT 1" },
  // #232 (29/12) : sceaux de maîtrise, dès le premier sceau trouvé
  { key: 'seals', since: '2026-12-29', minBlocks: 50, label: 'Collection › Diglings › Sceaux de maîtrise',
    gate: uid => { try { return require('./seals').isPublic() && _creaturesReal(uid) && !!db.getDb().prepare('SELECT 1 FROM seal_discoveries WHERE user_id = ? LIMIT 1').get(uid); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM seal_ops WHERE user_id = ? LIMIT 1" },
  // #247 (29/12) : amis, visites et coups de main
  { key: 'friends', since: '2026-12-29', minBlocks: 100, label: 'Village › Amis',
    gate: uid => { try { return require('./friends').isPublic() && _villageReal(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM friend_requests WHERE user_id = ? LIMIT 1' },
  // #248 (29/12) : confréries et chantier hebdomadaire, dans le Profil
  { key: 'brotherhoods', since: '2026-12-29', minBlocks: 60, label: 'Profil › Ma confrérie',
    gate: () => { try { return require('./brotherhoods').isPublic(); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM brotherhood_plays WHERE user_id = ? UNION SELECT 1 FROM brotherhood_members WHERE user_id = ? LIMIT 1' },
  // #160 (02/01) : niveau du joueur et compétences, dans le Profil
  { key: 'player_skills', since: '2027-01-02', minBlocks: 30, label: 'Profil › Compétences',
    gate: () => { try { return require('./playerXp').isPublic(); } catch (_) { return false; } },
    evidence: "SELECT 1 FROM player_skill_log WHERE user_id = ? AND kind = 'learn' LIMIT 1" },
  // #292 (31/12) : Grimoire des voiles, onglet de Collection
  { key: 'grimoire', since: '2026-12-31', minBlocks: 50, label: 'Collection › Grimoire',
    gate: () => { try { return require('./grimoire').isPublic(); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM grimoire_pieces WHERE user_id = ? AND seen_ms IS NOT NULL LIMIT 1' },
  // #159 (29/12) : page Épreuves, dès l'inscription
  { key: 'challenges', since: '2026-12-29', minBlocks: 15, label: 'Mine › Épreuves',
    gate: uid => { try { return require('./filons').isPublic() && require('./filons').open(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM filon_drafts WHERE user_id = ? UNION SELECT 1 FROM filon_solves WHERE user_id = ? LIMIT 1' },
  // #251 (29/12) : Les Galeries oubliées, dans la page Épreuves
  { key: 'galleries', since: '2026-12-29', minBlocks: 15, label: 'Mine › Épreuves › Les Galeries oubliées',
    gate: uid => { try { return require('./galleries').isPublic() && require('./galleries').open(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM gallery_drafts WHERE user_id = ? UNION SELECT 1 FROM gallery_solves WHERE user_id = ? LIMIT 1' },
  // #246 (29/12) : Tour des mineurs, dans la page Épreuves
  { key: 'tower', since: '2026-12-29', minBlocks: 15, label: 'Mine › Épreuves › Tour des mineurs',
    gate: uid => { try { return require('./tower').isPublic() && require('./tower').open(uid); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM tower_attempts WHERE user_id = ? LIMIT 1' },
  // #250 (31/12) : palmarès par activité, à côté de la saison officielle
  { key: 'palmares', since: '2026-12-31', minBlocks: 50, label: 'Trophée › Palmarès',
    gate: () => { try { return require('./palmares').isPublic(); } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM palmares_prefs WHERE user_id = ? LIMIT 1' },
  { key: 'trades', since: '2026-12-17', minBlocks: 100, label: 'Collection › Échanges',
    gate: uid => { try { return require('./souvenirInventory').tradeAccess(uid).public === true; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM souvenir_trades WHERE from_user = ? OR to_user = ? LIMIT 1' },
  { key: 'companies', since: '2026-12-18', minBlocks: 200, label: 'Saison › Duo (Compagnies)',
    gate: uid => { try { return require('./companies').accessFor(uid).allowed === true; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM company_members WHERE user_id = ? LIMIT 1' },
  { key: 'duels', since: '2026-12-16', minBlocks: 200, label: 'Mine › Duels',
    gate: uid => { try { const a = require('./pvpDuels').accessFor(uid); return a.allowed === true && a.reason !== 'pilot'; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM pvp_matches WHERE creator_id = ? OR opponent_id = ? LIMIT 1' },
  // #217 (28/12) : onglet Semaine du Quotidien, seulement si les missions du serveur sont ouvertes à tous et la semaine publiée
  { key: 'weekly_missions', since: '2026-12-28', minBlocks: 30, label: 'Quotidien › Semaine',
    gate: () => { try { return require('./missionsLive').onForAll() && require('./missionCatalog').getPublished().weekly.enabled; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM weekly_mission_claims WHERE user_id = ? LIMIT 1' },
  // #267 (31/12) : onglet Épreuves du Quotidien, dès qu'une épreuve est ouverte à tous
  { key: 'daily_challenges', since: '2026-12-31', minBlocks: 15, label: 'Quotidien › Épreuves',
    gate: uid => ['filons', 'galleries', 'tower', 'survival'].some(k => { try { const m = require(`./${k}`); return m.isPublic() && m.open(uid); } catch (_) { return false; } }) },
  // #209 (27/12) : notifications du téléphone (Paramètres), seulement si elles sont ouvertes à tous
  { key: 'phone_notifs', since: '2026-12-27', minBlocks: 100, label: 'Profil › Paramètres › Notifications du téléphone',
    gate: () => { try { return require('./push').settings().enabled; } catch (_) { return false; } },
    evidence: 'SELECT 1 FROM push_prefs WHERE user_id = ? LIMIT 1' },
];
const KEYS = FEATURES.map(f => f.key);
const BY_KEY = new Map(FEATURES.map(f => [f.key, f]));

function _villageReal(uid) {
  try { const a = require('./village').access(uid); return !!a && a.scope === 'real'; } catch (_) { return false; }
}
/** Bâtiment constructible pour de vrai ET maison déjà posée (sinon le bouton « Construire » n'existe pas : pas de point fantôme). */
function _building(type, uid) {
  try {
    if (!require('./village').buildingActive(type, uid)) return false;
    return !!conn().prepare(`SELECT 1 FROM village_buildings b JOIN village_catalog c ON c.id = b.type
      WHERE b.scope = 'real' AND b.user_id = ? AND c.kind = 'house' LIMIT 1`).get(uid);
  } catch (_) { return false; }
}
/** Forge ou Fonderie déjà construite : l'écran Fonte existe (sinon pas de point fantôme). */
const _hasSmelter = uid => !!conn().prepare("SELECT 1 FROM village_buildings b JOIN village_catalog c ON c.id = b.type WHERE b.scope = 'real' AND b.user_id = ? AND c.kind IN ('forge', 'foundry') LIMIT 1").get(uid);
function _monAccess(uid) {
  try { return require('./monuments').accessInfo(uid); } catch (_) { return null; }
}
function _creaturesReal(uid) {
  try { return require('./creatures').realAccess(uid); } catch (_) { return false; }
}

// ── Schéma (ajout seul, idempotent) ──────────────────────────────────────────────

let _initFor = null;
const conn = () => { const c = db.getDb(); if (_initFor !== c) { _initFor = c; init(c); } return c; };

function init(c = db.getDb()) {
  _initFor = c;
  c.exec(`
    CREATE TABLE IF NOT EXISTS player_discoveries (
      user_id     INTEGER NOT NULL,
      feature_key TEXT    NOT NULL,
      seen_at     TEXT    NOT NULL DEFAULT (datetime('now')),
      source      TEXT    NOT NULL DEFAULT 'visit' CHECK (source IN ('visit', 'evidence')),
      PRIMARY KEY (user_id, feature_key)
    );
    CREATE TABLE IF NOT EXISTS player_discovery_init (
      user_id  INTEGER PRIMARY KEY,
      init_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      keys     TEXT    NOT NULL DEFAULT ''
    );
  `);
}

// ── Réglages (admin_config, panel 📰 Actualités) ──────────────────────────────────

function settings(config = db.getAdminConfig()) {
  const off = String(config.discover_off_keys ?? '').split(',').map(x => x.trim()).filter(k => BY_KEY.has(k));
  return { enabled: (config.discover_enabled ?? 'true') === 'true', off };
}

class DiscoveryError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function updateSettings(input = {}) {
  if (input.enabled !== undefined) {
    if (typeof input.enabled !== 'boolean') throw new DiscoveryError(400, 'enabled : true ou false attendu.');
    db.setAdminConfig('discover_enabled', input.enabled ? 'true' : 'false');
  }
  if (input.off !== undefined) {
    if (!Array.isArray(input.off) || input.off.some(k => !BY_KEY.has(k))) throw new DiscoveryError(400, `off : liste de clés parmi ${KEYS.join(', ')}.`);
    db.setAdminConfig('discover_off_keys', [...new Set(input.off)].join(','));
  }
  return settings();
}

// ── Joueur ─────────────────────────────────────────────────────────────────────

const _uid = v => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };

/**
 * Première lecture d'un compte : seules les preuves en base marquent « déjà vu » (jamais de visite supposée).
 * Une clé ajoutée plus tard au registre est examinée à la lecture suivante (liste `keys` mémorisée).
 */
function _ensureInit(uid) {
  const c = conn();
  const row = c.prepare('SELECT keys FROM player_discovery_init WHERE user_id = ?').get(uid);
  const done = new Set(String(row?.keys ?? '').split(',').filter(Boolean));
  const todo = FEATURES.filter(f => !done.has(f.key));
  if (!todo.length) return;
  const ins = c.prepare("INSERT OR IGNORE INTO player_discoveries (user_id, feature_key, source) VALUES (?, ?, 'evidence')");
  c.transaction(() => {
    for (const f of todo) {
      if (!f.evidence) continue;
      let hit = false;
      try { const n = (f.evidence.match(/\?/g) || []).length; hit = !!c.prepare(f.evidence).get(...Array(n).fill(uid)); } catch (_) { hit = false; }   // table absente : pas de preuve
      if (hit) ins.run(uid, f.key);
    }
    c.prepare(`INSERT INTO player_discovery_init (user_id, keys) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET keys = excluded.keys`).run(uid, KEYS.join(','));
  })();
}

/** GET /api/discover : fonctionnalités publiques pour ce compte et jamais consultées. Invité : rien. */
function playerView(userId) {
  const uid = _uid(userId);
  const s = settings();
  if (!uid || !s.enabled) return { enabled: s.enabled && !!uid, features: [] };
  _ensureInit(uid);
  const seen = new Set(conn().prepare('SELECT feature_key FROM player_discoveries WHERE user_id = ?').all(uid).map(r => r.feature_key));
  const features = [];
  for (const f of FEATURES) {
    if (seen.has(f.key) || s.off.includes(f.key)) continue;
    let ok = false;
    try { ok = !!f.gate(uid); } catch (_) { ok = false; }
    if (ok) features.push({ key: f.key, minBlocks: f.minBlocks });
  }
  return { enabled: true, features };
}

/** POST /api/discover/seen : destination consultée. Idempotent ; clés inconnues refusées. */
function markSeen(userId, keys) {
  const uid = _uid(userId);
  if (!uid) throw new DiscoveryError(401, 'Connexion requise.');
  if (!Array.isArray(keys) || !keys.length || keys.length > KEYS.length || keys.some(k => !BY_KEY.has(k))) {
    throw new DiscoveryError(400, 'Clés de fonctionnalités invalides.');
  }
  const c = conn();
  const ins = c.prepare("INSERT OR IGNORE INTO player_discoveries (user_id, feature_key, source) VALUES (?, ?, 'visit')");
  let added = 0;
  c.transaction(() => { for (const k of new Set(keys)) added += ins.run(uid, k).changes; })();
  return { ok: true, added };
}

/** Panel : registre, réglages et compteurs (vus par visite / par preuve, comptes examinés). Aucune donnée personnelle. */
function adminView() {
  const c = conn();
  const s = settings();
  const counts = new Map(c.prepare('SELECT feature_key, source, COUNT(*) n FROM player_discoveries GROUP BY feature_key, source').all()
    .map(r => [`${r.feature_key}:${r.source}`, r.n]));
  const players = c.prepare('SELECT COUNT(*) n FROM player_discovery_init').get().n;
  return {
    settings: s, players,
    features: FEATURES.map(f => ({ key: f.key, label: f.label, since: f.since, minBlocks: f.minBlocks, active: !s.off.includes(f.key),
      visits: counts.get(`${f.key}:visit`) || 0, evidence: counts.get(`${f.key}:evidence`) || 0 })),
  };
}

module.exports = { FEATURES, KEYS, DiscoveryError, init, settings, updateSettings, playerView, markSeen, adminView };
