'use strict';
/**
 * souvenirEffects.js — Micro-bonus EN JEU des souvenirs d'événements mensuels (#81).
 *
 * Décision ferme du propriétaire du 04/12/2026 (issuecomment-7415481547, précisée par -7415764104) :
 * chaque TYPE de souvenir d'un événement mensuel PUBLIC possédé donne un petit bonus permanent ou
 * calendaire, actif dès maintenant en bêta, sans nouvelle approbation ; rééquilibrage ensuite si besoin.
 *
 * Règles (toutes vérifiées par test/souvenir-effects-81.test.js) :
 *   - un bonus par TYPE possédé (première découverte OU exemplaire reçu, #93) : ×1, ×2 ou ×20 donnent
 *     le même bonus ; jamais de bonus pour un objet non possédé, ni pour un événement « test », ni
 *     pour les collections hebdomadaires (autre système, décision distincte) ;
 *   - deux effets seulement, tous deux déjà gérés par le moteur et bornés :
 *       damage_flat : dégâts ajoutés à un coup MANUEL (pas l'Auto-Dig, pas la pioche émoussée #71) ;
 *       coins_pct   : % de pièces des blocs détruits (fractions reportées, jamais d'arrondi gonflé) ;
 *     aucun effet sur les gemmes, fragments, coffres, chances de souvenirs, CAPTCHA, suspensions,
 *     classement direct ou achats ; jamais consommable ni « 15 minutes » ;
 *   - AUCUN plafond de cumul (décision du propriétaire du 05/12/2026, issuecomment-7445082106, qui
 *     remplace les plafonds +0,02 dégât / +2 % de pièces / 3 % de charges) : chaque TYPE distinct possédé
 *     donne la totalité de son effet, à vie, et les types distincts s'additionnent d'un mois à l'autre
 *     (+0,5 pierre en novembre + 0,2 pierre en décembre = +0,7 contre la pierre). Seules les bornes
 *     techniques MicroBonus.SAFETY_BOUNDS (inatteignables) et la borne mathématique de 100 % de la
 *     pioche économe subsistent. Aucun nerf automatique : diagnostics en lecture seule (diagnostics()) ;
 *   - barème DÉTERMINISTE par rareté (BAREME), attaché à l'identifiant stable du souvenir et figé
 *     à la première attribution (table souvenir_effects, ajout seul) : ajouter un objet ou un
 *     événement ne change jamais l'effet d'un souvenir déjà attribué ; les futurs mois reçoivent
 *     automatiquement leurs effets au démarrage (sync) ;
 *   - interrupteur global `souvenir_bonus_mode` (admin_config, on/off) : arrêt d'urgence immédiat
 *     depuis l'admin (✨ Micro-bonus), journalisé ; les brouillons ✨ restent des brouillons.
 * Le serveur ne fait que calculer et transmettre la liste ; le jeu applique (main.js). Les contrôles
 * serveur (budget de dégâts antibot, pioche économe #71) utilisent la somme RÉELLE des effets possédés
 * par le joueur (playerTotals) : un gain légitime n'est jamais pris pour de la triche.
 */

const db = require('./db');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
const VERSION = 'v1-2026-12-04';
/** Barème v2 (05/12/2026) : second effet « pioche économe » AJOUTÉ aux souvenirs rares et plus (aucun effet v1 retiré). */
const VERSION_V2 = 'v2-2026-12-05';
/** Bornes transmises au jeu : techniques seulement (aucun plafond de collection depuis le 05/12). */
const CAPS = MicroBonus.SAFETY_BOUNDS;
const STACKING = 'uncapped';
const MODE_KEY = 'souvenir_bonus_mode';
const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

const all = { type: 'all' };
const cat = id => ({ type: 'category', id });
const D = (value, target = all, schedule = {}) => ({ kind: 'damage_flat', value, target, schedule });
const C = (value, target = all, schedule = {}) => ({ kind: 'coins_pct', value, target, schedule });
const WE = { weekdays: [6, 7] };
const day = n => ({ weekdays: [n] });   // 1 = lundi … 7 = dimanche (heure de Bruxelles)

/**
 * Barème v1 (04/12/2026). Pour chaque rareté, une liste d'effets DISTINCTS attribués dans l'ordre aux
 * souvenirs de cette rareté d'un événement (ordre d'affichage, puis identifiant). Plus la rareté
 * est haute, plus l'effet est fort ou large (chaque effet s'ajoute en entier, sans plafond de cumul) :
 *   commun     : pièces +0,2 à +0,5 % (souvent ciblées ou le week-end) ;
 *   peu-commun : pièces +0,3 à +0,8 % ou +0,01 dégât sur une famille de blocs ;
 *   rare       : +0,02 dégât sur tous les blocs un jour par semaine, ou pièces +0,5 à +1 % ;
 *   épique     : +0,01 dégât permanent, +0,02 le week-end ou sur les minerais, ou pièces +0,8 à +1,5 % ;
 *   légendaire : +0,02 dégât permanent (le plafond à lui seul) ou pièces +1 à +1,2 %.
 */
const BAREME = {
  commun: [C(0.2), C(0.3, cat('terre')), C(0.3, cat('pierre')), C(0.4, all, WE), C(0.3, cat('minerai')), C(0.5, cat('coffre')), C(0.5, all, day(3))],
  'peu-commun': [C(0.3), D(0.01, cat('terre')), C(0.6, all, day(1)), D(0.01, cat('pierre')), C(0.5, cat('minerai')),
    C(0.6, all, day(5)), D(0.01, cat('minerai')), C(0.8, cat('gemme')), C(0.6, all, day(2)), C(0.4, cat('pierre'))],
  rare: [D(0.02, all, day(1)), C(0.5), D(0.02, all, day(3)), D(0.02, all, day(4)), C(1, all, WE),
    D(0.02, all, day(5)), C(0.8, cat('minerai')), D(0.02, all, day(7)), D(0.02, all, day(6)), D(0.02, all, day(2))],
  epique: [D(0.01), C(0.8), D(0.02, all, WE), C(1.5, all, WE), D(0.02, cat('minerai'))],
  legendaire: [D(0.02), C(1), C(1.2)],
};

/**
 * Barème v2 (demande du propriétaire du 05/12/2026, issuecomment-7437680359 et -7437708323) : diversifier
 * l'intérêt de collectionner SANS déposséder personne. Chaque souvenir garde son effet v1 (figé) et les
 * souvenirs rares, épiques et légendaires reçoivent EN PLUS un second effet d'une nouvelle famille,
 * « pioche économe » (MicroBonus `charge_save_pct`, #71) : une part des coups manuels à pleine puissance
 * ne consomme pas de charge. Permanent (pas de calendrier), tous les blocs, déterministe (1 coup sur
 * 100/x, report sauvegardé), cumul SANS plafond de collection (05/12 soir), borné à 100 % (tous gratuits). Distinctif selon la rareté
 * sans être 10× plus fort : rare 0,5 %, épique 1 %, légendaire 2 %. Communs et peu communs : rien de plus
 * (leurs effets v1 de pièces / dégâts ciblés restent). Mêmes règles : un par TYPE possédé, figé à
 * l'attribution (table souvenir_effect_extras, ajout seul), futurs mois couverts par sync().
 */
const S = value => ({ kind: 'charge_save_pct', value, target: all, schedule: {} });
const BAREME_V2_EXTRAS = { rare: [S(0.5)], epique: [S(1)], legendaire: [S(2)] };

class EffectError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function init(c = conn()) {
  c.exec(`
    CREATE TABLE IF NOT EXISTS souvenir_effects (
      event_id    TEXT NOT NULL,
      item_id     TEXT NOT NULL,
      rarity      TEXT NOT NULL,
      effect      TEXT NOT NULL,
      version     TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      PRIMARY KEY (event_id, item_id)
    );
    CREATE TABLE IF NOT EXISTS souvenir_effect_extras (
      event_id    TEXT NOT NULL,
      item_id     TEXT NOT NULL,
      slot        INTEGER NOT NULL,
      effect      TEXT NOT NULL,
      version     TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      PRIMARY KEY (event_id, item_id, slot)
    );
    CREATE TABLE IF NOT EXISTS souvenir_effect_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      action      TEXT NOT NULL,
      details     TEXT,
      created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
  `);
}

const _json = (s, d) => { try { return JSON.parse(s); } catch (_) { return d; } };
const _log = (action, details) => conn().prepare('INSERT INTO souvenir_effect_log (action, details) VALUES (?, ?)')
  .run(action, details == null ? null : JSON.stringify(details));

// ── Interrupteur global ───────────────────────────────────────────────────────

function mode() {
  try { return conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(MODE_KEY)?.value === 'on' ? 'on' : 'off'; }
  catch (_) { return 'off'; }
}

function setMode(value, { actor = 'admin' } = {}) {
  if (value !== 'on' && value !== 'off') throw new EffectError(400, 'Mode : « on » ou « off ».');
  const old = mode();
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO admin_config (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(MODE_KEY, value);
    _log('mode', { from: old, to: value, actor });
  });
  return mode();
}

// ── Attribution des effets (barème figé par souvenir) ─────────────────────────

/** Événements mensuels concernés : PUBLICS (jamais « test »), quel que soit leur statut (souvenirs à vie). */
function _publicEvents() {
  return conn().prepare("SELECT id, names, icon, starts_at, ends_at, status FROM monthly_events WHERE audience = 'public' ORDER BY starts_at, id").all();
}

function _items(eventId) {
  return conn().prepare('SELECT id, sort, icon, names, rarity, chance_pct, enabled, proposal FROM monthly_event_items WHERE event_id = ? ORDER BY sort, id').all(eventId);
}

/**
 * Attribue (une seule fois) un effet à chaque souvenir activé d'un événement public. Le rang d'un
 * nouvel objet = nombre d'effets déjà attribués à sa rareté dans l'événement : append-only, stable.
 * @returns {number} effets ajoutés
 */
function sync() {
  let added = 0;
  db.runTransaction(() => {
    const has = conn().prepare('SELECT 1 FROM souvenir_effects WHERE event_id = ? AND item_id = ?');
    const count = conn().prepare('SELECT COUNT(*) AS n FROM souvenir_effects WHERE event_id = ? AND rarity = ?');
    const ins = conn().prepare('INSERT INTO souvenir_effects (event_id, item_id, rarity, effect, version) VALUES (?, ?, ?, ?, ?)');
    for (const ev of _publicEvents()) {
      for (const it of _items(ev.id)) {
        if (!it.enabled || has.get(ev.id, it.id)) continue;
        const list = BAREME[it.rarity] || BAREME.commun;
        const rank = count.get(ev.id, it.rarity).n;
        const effect = MicroBonus.normalize(list[rank % list.length]);
        ins.run(ev.id, it.id, it.rarity, JSON.stringify(effect), VERSION);
        added++;
      }
    }
    if (added) _log('sync', { added, version: VERSION });
    // v2 : second effet des rares/épiques/légendaires (ajout seul : un souvenir déjà doté n'est jamais modifié)
    const hasX = conn().prepare('SELECT 1 FROM souvenir_effect_extras WHERE event_id = ? AND item_id = ? AND slot = 1');
    const insX = conn().prepare('INSERT INTO souvenir_effect_extras (event_id, item_id, slot, effect, version) VALUES (?, ?, 1, ?, ?)');
    let extras = 0;
    for (const r of conn().prepare('SELECT event_id, item_id, rarity FROM souvenir_effects ORDER BY event_id, item_id').all()) {
      const list = BAREME_V2_EXTRAS[r.rarity];
      if (!list || hasX.get(r.event_id, r.item_id)) continue;
      insX.run(r.event_id, r.item_id, JSON.stringify(MicroBonus.normalize(list[0])), VERSION_V2);
      extras++;
    }
    if (extras) _log('sync_v2', { added: extras, version: VERSION_V2, kind: 'charge_save_pct' });
    added += extras;
  });
  return added;
}

/**
 * Map 'événement/objet' → effet attribué (événements publics seulement). Un second effet v2 éventuel est
 * joint dans `extras` (même source) : la fiche et la fenêtre de découverte décrivent les deux.
 */
function effectMap() {
  const m = new Map();
  let pub, rows, xrows = [];
  try {
    pub = new Set(_publicEvents().map(e => e.id));
    rows = conn().prepare('SELECT event_id, item_id, effect FROM souvenir_effects').all();
  } catch (_) { return m; }   // tables absentes (module non initialisé : scripts, tests isolés) → aucun effet
  try { xrows = conn().prepare('SELECT event_id, item_id, effect FROM souvenir_effect_extras ORDER BY slot').all(); } catch (_) { xrows = []; }
  for (const r of rows) {
    if (!pub.has(r.event_id)) continue;
    const e = _json(r.effect, null);
    if (e && MicroBonus.KINDS.includes(e.kind)) m.set(`${r.event_id}/${r.item_id}`, { ...e, source: { eventId: r.event_id, itemId: r.item_id } });
  }
  for (const r of xrows) {
    const base = m.get(`${r.event_id}/${r.item_id}`);
    const e = _json(r.effect, null);
    if (!base || !e || !MicroBonus.KINDS.includes(e.kind)) continue;
    (base.extras ??= []).push({ kind: e.kind, value: e.value, target: e.target, schedule: e.schedule });
  }
  return m;
}

/** Vue d'un effet pour le joueur ou l'admin (sans la source), second effet v2 compris. */
const _view = e => ({ kind: e.kind, value: e.value, target: e.target, schedule: e.schedule, ...(e.extras?.length ? { extras: e.extras } : {}) });

/** Liste à plat (moteur du jeu) : l'effet principal puis ses effets v2, chacun avec sa source. */
const _flat = e => [e, ...(e.extras || []).map(x => ({ ...x, source: e.source }))].map(b => { const { extras, ...rest } = b; return rest; });

/** Types possédés (quantité > 0), #93 compris : découverte ou exemplaire reçu. */
function ownedTypes(userId) {
  const q = require('./souvenirInventory').quantities(userId);
  return new Set(Object.entries(q).filter(([, n]) => n > 0).map(([k]) => k));
}

/**
 * Bonus transmis au jeu : un effet par TYPE possédé, quel que soit le nombre d'exemplaires. Mode OFF,
 * invité ou aucun souvenir : liste vide (le jeu retombe exactement sur les dégâts et pièces de base).
 */
function forPlayer(userId) {
  const on = mode() === 'on';
  // Trophées de collection hebdomadaire complète (#100) : même moteur, AJOUTÉS sans plafond (décision du 05/12),
  // interrupteur propre (weekly_trophy_mode) ; source { trophy: <série> } — jamais confondus avec un souvenir.
  // Statut Pionnier de l'Early Access (#119) : +0,5 dégât par coup manuel, interrupteur propre (early_access_bonus),
  // source { pioneer: true } — jamais confondu avec un souvenir, indépendant du mode des souvenirs
  // Forge du village (#136) : source { forge: <branche> }, interrupteur propre (mode de la Forge), jamais un souvenir
  const trophies = [..._trophyBonuses(userId), ..._pioneerBonuses(userId), ..._forgeBonuses(userId)];
  if (!userId || !on) return { enabled: on, version: VERSION, caps: CAPS, stacking: STACKING, bonuses: trophies };
  const effects = effectMap();
  const bonuses = [];
  for (const k of ownedTypes(userId)) if (effects.has(k)) bonuses.push(..._flat(effects.get(k)));
  bonuses.sort((a, b) => (`${a.source.eventId}/${a.source.itemId}` < `${b.source.eventId}/${b.source.itemId}` ? -1 : 1));
  bonuses.push(...trophies);
  return { enabled: true, version: VERSION, versionV2: VERSION_V2, caps: CAPS, stacking: STACKING, bonuses };
}

/**
 * Noms et icônes des souvenirs POSSÉDÉS qui portent un effet (#108, fiche « Ta pioche ») : clé
 * 'événement/objet' → { icon, names, eventIcon, eventNames }. Seuls les types déjà détenus par le joueur
 * sont décrits (aucun souvenir inconnu révélé) ; jamais d'image de brouillon ni de donnée d'administration.
 */
function labelsFor(bonuses) {
  const keys = new Set((bonuses || []).filter(b => b && b.source && b.source.eventId).map(b => `${b.source.eventId}/${b.source.itemId}`));
  const out = {};
  if (!keys.size) return out;
  try {
    for (const ev of _publicEvents()) {
      let evNames = null;
      for (const it of _items(ev.id)) {
        const k = `${ev.id}/${it.id}`;
        if (!keys.has(k)) continue;
        evNames ??= _json(ev.names, {});
        out[k] = { icon: String(it.icon || '🎁').slice(0, 16), names: _json(it.names, {}), eventIcon: String(ev.icon || '🎉').slice(0, 16), eventNames: evNames,
          // #133 : mois de l'événement (AAAA-MM, date de début) et image PUBLIÉE de l'objet (jamais celle du brouillon)
          month: _eventMonth(ev.starts_at),
          image: _publishedImage(ev.id, it.id) };
      }
    }
  } catch (_) { /* tables absentes : la fiche retombe sur la description de l'effet */ }
  return out;
}

/** Mois civil d'un événement à Bruxelles (AAAA-MM) : 2026-11-30T23:01Z → 2026-12 ; null si date illisible. */
function _eventMonth(startsAt) {
  const ms = Date.parse(String(startsAt || ''));
  if (!Number.isFinite(ms)) return null;
  try { return MicroBonus.brusselsDay(ms).ymd.slice(0, 7); } catch (_) { return null; }
}

/** Image publiée d'un souvenir (#65, table monthly_event_item_images) : chemin du site, ou null (emoji). */
const _IMG_RE = /^\/(api\/collections\/images\/[0-9a-f]{64}\.(png|jpg|webp)|media\/icons\/[a-f0-9]{16}\.webp)$/;
function _publishedImage(eventId, itemId) {
  try {
    const r = conn().prepare('SELECT image FROM monthly_event_item_images WHERE event_id = ? AND item_id = ?').get(eventId, itemId);
    return r && typeof r.image === 'string' && _IMG_RE.test(r.image) ? r.image : null;
  } catch (_) { return null; }
}

function _pioneerBonuses(userId) {
  if (!userId) return [];
  try { return require('./earlyAccess').bonuses(userId); } catch (_) { return []; }
}

/** Forge du village (#136, GO du 19/12) : +N dégâts par coup manuel sur le matériau de chaque branche achevée. */
function _forgeBonuses(userId) {
  if (!userId) return [];
  try { return require('./village').forgeBonuses(userId); } catch (_) { return []; }
}

function _trophyBonuses(userId) {
  if (!userId) return [];
  try { return require('./weeklyTrophies').bonuses(userId); } catch (_) { return []; }
}

/**
 * Sommes des effets POSSÉDÉS par un joueur (un par type), pour les contrôles serveur : borne haute
 * (tous calendriers et toutes cibles confondus, mode ON ou OFF — un client peut garder quelques
 * minutes une liste reçue avant un arrêt). Jamais de plafond de collection : le budget de dégâts
 * (antibot) et la pioche économe (#71) admettent exactement ce que le joueur détient.
 * @returns {{ types: number, damage: number, coinsPct: number, chargeSavePct: number }}
 */
function playerTotals(userId) {
  const zero = { types: 0, damage: 0, coinsPct: 0, chargeSavePct: 0 };
  if (!userId) return zero;
  // Trophées hebdomadaires possédés (#100) : comptés dans la borne haute, comme un souvenir (mode ON ou OFF)
  let trophies = [];
  try { trophies = require('./weeklyTrophies').ownedEffects(userId); } catch (_) { trophies = []; }
  // Statut Pionnier (#119) : +0,5 dégât compté dans la borne haute, interrupteur ON ou OFF
  try { trophies = [...trophies, ...require('./earlyAccess').ownedEffects(userId)]; } catch (_) { /* module absent */ }
  // Forge du village (#136) : le plus fort bonus de branche possédé (un coup ne vise qu'un matériau), mode ON ou OFF
  let forge = 0;
  try { forge = require('./village').forgeOwnedMax(userId); } catch (_) { forge = 0; }
  if (forge > 0) trophies = [...trophies, { kind: 'damage_flat', value: forge, target: { type: 'all' }, schedule: {}, source: { forge: 'max' } }];
  let owned;
  try { owned = ownedTypes(userId); } catch (_) { owned = new Set(); }
  if (!owned.size && !trophies.length) return zero;
  const effects = effectMap();
  const list = [...trophies];
  let types = 0;
  for (const k of owned) if (effects.has(k)) { types++; list.push(..._flat(effects.get(k))); }
  const r = rawSums(list);
  return { types, damage: Math.min(r.damage, CAPS.damage), coinsPct: Math.min(r.coinsPct, CAPS.coinsPct),
    chargeSavePct: Math.min(r.chargeSavePct, CAPS.chargeSavePct) };
}

/** Effet d'un souvenir (fiche joueur), seulement s'il est possédé et le mode actif. */
function effectForItem(eventId, itemId) {
  if (mode() !== 'on') return null;
  const e = effectMap().get(`${eventId}/${itemId}`);
  return e ? _view(e) : null;
}

// ── Simulation (moteur réel : simulateur #81 audité, PV et nature tirés séparément #32) ──

const { _internals: SIM } = require('./microBonusDrafts');
const PROFILES = [
  { key: 'debutant', label: 'Débutant', depth: 15, base: 1, luck: 0 },
  { key: 'moyen', label: 'Moyen', depth: 60, base: 3, luck: 3 },
  { key: 'haut', label: 'Haut niveau', depth: 150, base: 10, luck: 8 },
  { key: 'pire', label: 'Pire cas (pioche 1 à 100 m)', depth: 100, base: 1, luck: 0 },
];
const COUNTS = [1, 10, 30, 61, 100];
const MONDAY = Date.parse('2026-12-07T12:00:00Z');   // lundi : MONDAY + k jours = jour k+1 (1 = lundi … 7 = dimanche)

/**
 * Effet d'un ensemble de bonus sur un profil : % de blocs détruits à la main en plus à nombre de coups
 * égal (classement #73) et % de pièces en plus, jour par jour de la semaine, puis moyenne et maximum.
 */
function profileGain(bonuses, { depth, base, luck = 0 }, { caps = CAPS, types = SIM.types() } = {}) {
  const pool = SIM.pool(types, depth, 1 + luck * SIM.LUCK_PER_LEVEL);
  const W = pool.reduce((s, e) => s + e.w, 0) || 1;
  const WL = pool.reduce((s, e) => s + e.wl, 0) || 1;
  const rewardScale = 1 + (depth - 1) * 0.05;
  const e0 = pool.reduce((s, e) => s + (e.w / W) * SIM.hits(e.hp, base), 0);
  const days = [];
  for (let k = 0; k < 7; k++) {
    const nowMs = MONDAY + k * 86_400_000;
    let e1 = 0, coins0 = 0, coins1 = 0;
    for (const n of pool) {   // nature du bloc (avec Chance) : c'est elle que vise le bonus
      const q = n.wl / WL;
      const block = { id: n.t.id, category: n.t.category };
      const dmg = MicroBonus.clickDamage(base, bonuses, { block, nowMs, cap: caps.damage });
      const eh = pool.reduce((s, h) => s + (h.w / W) * SIM.hits(h.hp, dmg), 0);   // PV tirés à part (#32)
      e1 += q * eh;
      const r = Math.ceil(n.t.reward * rewardScale);
      coins0 += q * r;
      coins1 += q * r * (MicroBonus.coinsPct(bonuses, { block, nowMs, cap: caps.coinsPct }) / 100);
    }
    days.push({ blocksPct: (e0 / e1 - 1) * 100, coinsPct: coins0 > 0 ? (coins1 / coins0) * 100 : 0 });
  }
  const avg = f => days.reduce((s, d) => s + d[f], 0) / 7;
  const max = f => Math.max(...days.map(d => d[f]));
  const r2 = v => Math.round(v * 100) / 100;
  return { blocksAvg: r2(avg('blocksPct')), blocksMax: r2(max('blocksPct')), coinsAvg: r2(avg('coinsPct')), coinsMax: r2(max('coinsPct')) };
}

/** Somme brute (sans plafond) d'un ensemble, pour montrer ce que le plafond retient. */
function rawSums(bonuses) {
  let damage = 0, coins = 0, save = 0;
  for (const b of bonuses) {
    const c = Math.round(b.value * 100);
    if (b.kind === 'damage_flat') damage += c; else if (b.kind === 'coins_pct') coins += c; else if (b.kind === 'charge_save_pct') save += c;
  }
  return { damage: damage / 100, coinsPct: coins / 100, chargeSavePct: save / 100 };
}

/**
 * Pioche économe (#71 × #81 v2) : effet réel sur une séance de minage manuel. Coups à `cps` par seconde
 * pendant `minutes`, réserve pleine au départ (capacité `capacity`, 1 charge toutes les `regenSeconds` s,
 * reprise des bonus à `resume` de la réserve). Renvoie la part des coups à pleine puissance et les blocs
 * détruits en plus (dégâts pleins `damage` contre 1 émoussé), avec et sans `savePct` % de coups gratuits.
 * Simulation pas à pas, déterministe (même règle que le jeu : 1 coup gratuit sur 100/x).
 */
function chargeSession({ capacity = 10000, regenSeconds = 2, resume = 0.1, cps = 5, minutes = 60, damage = 3, savePct = 0 } = {}) {
  const run = pct => {
    let charges = capacity, depleted = false, carry = 0, full = 0, dmg = 0, saved = 0;
    const hits = Math.round(cps * minutes * 60);
    const regenPerHit = 1 / cps / regenSeconds;
    for (let i = 0; i < hits; i++) {
      charges = Math.min(capacity, charges + regenPerHit);
      if (depleted && charges >= Math.max(1, Math.ceil(resume * capacity))) depleted = false;
      if (!depleted && charges >= 1) {
        const st = MicroBonus.chargeSaveStep(carry, pct);
        carry = st.carry;
        if (st.free) saved++; else charges -= 1;
        if (charges < 1) depleted = true;
        full++; dmg += damage;
      } else dmg += 1;
    }
    return { hits, full, saved, dmg };
  };
  const a = run(0), b = run(Math.min(savePct, CAPS.chargeSavePct));   // 100 % au plus : chaque coup gratuit
  const r2 = v => Math.round(v * 100) / 100;
  return { hits: a.hits, fullPct0: r2(a.full / a.hits * 100), fullPct1: r2(b.full / b.hits * 100), saved: b.saved,
    moreDamagePct: r2((b.dmg / a.dmg - 1) * 100) };
}

/** Catalogue complet : un effet par souvenir des événements publics, avec gain réel en chiffres. */
function catalog({ withGain = true } = {}) {
  const effects = effectMap();
  const owners = new Map();
  try {
    for (const r of conn().prepare(`SELECT event_id, item_id, COUNT(DISTINCT user_id) AS n FROM (
        SELECT user_id, event_id, item_id FROM monthly_event_finds
        UNION SELECT user_id, event_id, item_id FROM souvenir_copies) GROUP BY event_id, item_id`).all()) owners.set(`${r.event_id}/${r.item_id}`, r.n);
  } catch (_) {
    for (const r of conn().prepare('SELECT event_id, item_id, COUNT(*) AS n FROM monthly_event_finds GROUP BY event_id, item_id').all()) owners.set(`${r.event_id}/${r.item_id}`, r.n);
  }
  const types = SIM.types();
  const ref = [PROFILES[0], PROFILES[1], PROFILES[3]];
  const out = [];
  for (const ev of _publicEvents()) {
    const evNames = _json(ev.names, {});
    const items = [];
    for (const it of _items(ev.id)) {
      const k = `${ev.id}/${it.id}`;
      const e = effects.get(k) || null;
      const names = _json(it.names, {});
      const row = { eventId: ev.id, itemId: it.id, icon: it.icon, name: names.fr || it.id, rarity: it.rarity, chancePct: it.chance_pct,
        enabled: !!it.enabled, proposal: !!it.proposal, owners: owners.get(k) || 0,
        effect: e ? _view(e) : null,
        texts: e ? Object.fromEntries(['fr', 'en', 'nl', 'es'].map(l => [l, MicroBonus.describe(e, l, { categories: CAT_NAMES[l] })])) : null };
      if (e && withGain) row.gain = ref.map(p => ({ profile: p.key, ...profileGain(_flat(e), p, { types }) }));
      items.push(row);
    }
    out.push({ id: ev.id, icon: ev.icon, name: evNames.fr || ev.id, status: ev.status, startsAt: ev.starts_at, endsAt: ev.ends_at, items });
  }
  return out;
}

const CAT_NAMES = {
  fr: { terre: 'Terre', pierre: 'Pierre', minerai: 'Minerai', coffre: 'Coffre', gemme: 'Gemme' },
  en: { terre: 'Dirt', pierre: 'Stone', minerai: 'Ore', coffre: 'Chest', gemme: 'Gem' },
  nl: { terre: 'Aarde', pierre: 'Steen', minerai: 'Erts', coffre: 'Kist', gemme: 'Edelsteen' },
  es: { terre: 'Tierra', pierre: 'Piedra', minerai: 'Mineral', coffre: 'Cofre', gemme: 'Gema' },
};

/**
 * Simulation comparative (lecture seule, pour OBSERVER — jamais de nerf automatique) : profils × nombre de
 * types de souvenirs possédés (1, 10, 30, 61, 100), pour deux ordres d'acquisition — « typique » (les plus
 * fréquents d'abord) et « le plus fort » (légendaires d'abord). Sans plafond de cumul (05/12). Au-delà des
 * souvenirs existants (61 aujourd'hui), PROJECTION : les mois futurs reçoivent le même barème (mêmes
 * raretés, mêmes effets), la liste est donc reprise depuis le début (`projected: true`).
 */
function simulate({ counts = COUNTS, profiles = PROFILES } = {}) {
  const effects = effectMap();
  const rows = [];
  for (const ev of _publicEvents()) {
    for (const it of _items(ev.id)) {
      const e = effects.get(`${ev.id}/${it.id}`);
      if (e && it.enabled) rows.push({ e, chance: it.chance_pct, rank: RARITIES.indexOf(it.rarity) });
    }
  }
  const strength = r => (r.e.kind === 'damage_flat' ? r.e.value * 100 : r.e.value) * (r.e.schedule?.weekdays ? r.e.schedule.weekdays.length / 7 : 1)
    * (r.e.target?.type === 'all' ? 1 : 0.4);
  const orders = {
    typique: [...rows].sort((a, b) => b.chance - a.chance || a.rank - b.rank),
    fort: [...rows].sort((a, b) => b.rank - a.rank || strength(b) - strength(a)),
  };
  const types = SIM.types();
  const table = [];
  for (const n of counts) {
    for (const [order, list] of Object.entries(orders)) {
      if (!list.length) continue;
      const pick = Array.from({ length: n }, (_, i) => list[i % list.length]);
      const set = pick.flatMap(r => _flat(r.e));
      const res = { count: n, projected: n > list.length, order, raw: rawSums(set), profiles: {} };
      for (const p of profiles) res.profiles[p.key] = profileGain(set, p, { types });
      table.push(res);
    }
  }
  const worst = table.length ? Math.max(...table.filter(r => !r.projected).map(r => Math.max(...Object.values(r.profiles).map(p => p.blocksMax))), 0) : 0;
  return { profiles, counts, total: rows.length, table, worstBlocksPct: worst };
}

/**
 * Familles d'effets (diagnostic) : clé lisible « dégâts · tous les blocs · toujours », « pièces · Pierre ·
 * le week-end »… Les contributions homogènes s'additionnent ; dégâts absolus et pourcentages ne se mélangent pas.
 */
function familyOf(b) {
  const t = b.target || all;
  const where = t.type === 'all' ? 'tous les blocs' : t.type === 'category' ? (CAT_NAMES.fr[t.id] || t.id) : `bloc ${t.id}`;
  const when = Object.keys(b.schedule || {}).length ? MicroBonus.describeSchedule(b.schedule, 'fr') : 'toujours';
  return `${{ damage_flat: 'Dégâts', coins_pct: 'Pièces %', charge_save_pct: 'Pioche économe %' }[b.kind] || b.kind} · ${where} · ${when}`;
}

/**
 * Diagnostics LECTURE SEULE (#81, décision du 05/12/2026 point 4) : gains réels des joueurs, cumuls par
 * famille, extrêmes et évolution par semaine, pour étudier un éventuel rééquilibrage futur. Ne modifie
 * rien, n'est lu par aucun calcul du jeu. Identifiants internes des comptes seulement (pas de pseudo).
 */
function diagnostics({ nowMs = Date.now(), weeks = 8 } = {}) {
  const effects = effectMap();
  let finds = [];
  try {
    finds = conn().prepare(`SELECT user_id, event_id, item_id, MIN(at) AS at FROM (
        SELECT user_id, event_id, item_id, found_at AS at FROM monthly_event_finds
        UNION ALL SELECT user_id, event_id, item_id, owner_since AS at FROM souvenir_copies) GROUP BY user_id, event_id, item_id`).all();
  } catch (_) {
    try { finds = conn().prepare('SELECT user_id, event_id, item_id, found_at AS at FROM monthly_event_finds').all(); } catch (__) { finds = []; }
  }
  const byUser = new Map();
  for (const f of finds) {
    const k = `${f.event_id}/${f.item_id}`;
    if (!effects.has(k)) continue;
    if (!byUser.has(f.user_id)) byUser.set(f.user_id, []);
    byUser.get(f.user_id).push({ k, at: f.at });
  }
  const r2 = v => Math.round(v * 100) / 100;
  const players = [];
  const families = new Map();
  for (const [uid, list] of byUser) {
    const set = list.flatMap(x => _flat(effects.get(x.k)));
    const sums = rawSums(set);
    // Dégâts permanents sur tous les blocs (ce qui compte à chaque coup, quel que soit le jour)
    const dmgAlways = set.filter(b => b.kind === 'damage_flat' && (b.target?.type || 'all') === 'all' && !Object.keys(b.schedule || {}).length)
      .reduce((t, b) => t + Math.round(b.value * 100), 0) / 100;
    const scheduled = set.filter(b => Object.keys(b.schedule || {}).length).length;
    players.push({ userId: uid, types: list.length, ...sums, dmgAlways, scheduled,
      chargeSaveEffective: Math.min(sums.chargeSavePct, 100) });
    for (const b of set) {
      const f = familyOf(b);
      const cur = families.get(f) || { family: f, kind: b.kind, effects: 0, total: 0, owners: new Set() };
      cur.effects++; cur.total += Math.round(b.value * 100); cur.owners.add(uid);
      families.set(f, cur);
    }
  }
  players.sort((a, b) => b.types - a.types || b.damage - a.damage);
  const fam = [...families.values()].map(f => ({ family: f.family, kind: f.kind, effects: f.effects, owners: f.owners.size,
    total: f.total / 100, avgPerOwner: r2(f.total / 100 / (f.owners.size || 1)) })).sort((a, b) => a.family < b.family ? -1 : 1);
  const stat = key => {
    const v = players.map(p => p[key]).sort((a, b) => a - b);
    if (!v.length) return { min: 0, median: 0, max: 0 };
    return { min: r2(v[0]), median: r2(v[Math.floor((v.length - 1) / 2)]), max: r2(v[v.length - 1]) };
  };
  // Évolution : fin de chaque semaine (lundi 00:00 UTC suivant), types possédés et sommes à cette date
  const evolution = [];
  const day = 86_400_000;
  const monday = (() => { const d = new Date(nowMs); const wd = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - wd * day; })();
  for (let w = weeks - 1; w >= 0; w--) {
    const end = monday - w * 7 * day + 7 * day;
    const iso = new Date(end).toISOString();
    const per = [];
    for (const [, list] of byUser) {
      const owned = list.filter(x => String(x.at) < iso);
      if (!owned.length) continue;
      const sums = rawSums(owned.flatMap(x => _flat(effects.get(x.k))));
      per.push({ types: owned.length, ...sums });
    }
    const mx = k => r2(Math.max(0, ...per.map(p => p[k])));
    evolution.push({ weekEnding: new Date(end - day).toISOString().slice(0, 10), players: per.length,
      maxTypes: Math.max(0, ...per.map(p => p.types)), maxDamage: mx('damage'), maxCoinsPct: mx('coinsPct'), maxChargeSavePct: mx('chargeSavePct') });
  }
  return {
    readOnly: true, stacking: STACKING, players: players.length,
    stats: { types: stat('types'), damage: stat('damage'), dmgAlways: stat('dmgAlways'), coinsPct: stat('coinsPct'), chargeSavePct: stat('chargeSavePct') },
    top: players.slice(0, 10), families: fam, evolution,
    note: 'Lecture seule : aucune valeur n\'est plafonnée ni réduite automatiquement. Toute correction future = décision distincte du propriétaire, mesure avant/après, annonce joueurs et compensation.',
  };
}

/** Séances repères de la pioche économe (#71 réglages réels) : 0,5 / 1 / 3 / 5 / 10 % (sans plafond de collection). */
function chargeSaveTable() {
  let cfg = { capacity: 10000, regenSeconds: 2, resumeThreshold: 0.1 };
  try { const s = require('./pickaxeCharges').getSettings(); cfg = { capacity: s.capacity, regenSeconds: s.regenSeconds, resumeThreshold: s.resumeThreshold }; } catch (_) { /* défauts */ }
  const sessions = [
    { key: 'calme', label: 'Joueur calme (2 coups/s, 30 min)', cps: 2, minutes: 30 },
    { key: 'actif', label: 'Joueur actif (5 coups/s, 1 h)', cps: 5, minutes: 60 },
    { key: 'intensif', label: 'Séance intensive (8 coups/s, 2 h)', cps: 8, minutes: 120 },
  ];
  return { config: cfg, rows: sessions.map(s => ({ ...s, cells: [0.5, 1, 3, 5, 10].map(savePct => ({ savePct,
    ...chargeSession({ capacity: cfg.capacity, regenSeconds: cfg.regenSeconds, resume: cfg.resumeThreshold, cps: s.cps, minutes: s.minutes, damage: 3, savePct }) })) })) };
}

/**
 * Souvenirs dont l'effet a une CONDITION CALENDAIRE intrinsèque (jour de la semaine, week-end) — point 4 de la
 * décision du 05/12/2026 : la possession et l'effet sont permanents (rien n'expire avec l'événement), mais
 * l'effet ne s'applique que les jours indiqués sur la fiche. Liste en lecture seule pour la décision du
 * propriétaire ; aucun texte ni effet n'est modifié ici.
 */
function calendarEffects() {
  const effects = effectMap();
  const out = [];
  for (const ev of _publicEvents()) {
    for (const it of _items(ev.id)) {
      const e = effects.get(`${ev.id}/${it.id}`);
      if (!e || !it.enabled) continue;
      for (const b of _flat(e)) {
        if (!Object.keys(b.schedule || {}).length) continue;
        out.push({ eventId: ev.id, itemId: it.id, name: _json(it.names, {}).fr || it.id, rarity: it.rarity, kind: b.kind, value: b.value,
          condition: MicroBonus.describeSchedule(b.schedule, 'fr'), text: MicroBonus.describe(b, 'fr'),
          daysPerWeek: b.schedule.weekdays ? b.schedule.weekdays.length : 7 });
      }
    }
  }
  return out;
}

function adminView() {
  return {
    mode: mode(), version: VERSION, versionV2: VERSION_V2, caps: CAPS, stacking: STACKING, bareme: BAREME, baremeV2: BAREME_V2_EXTRAS, chargeSave: chargeSaveTable(),
    catalog: catalog(), simulation: simulate(), diagnostics: diagnostics(), calendarEffects: calendarEffects(),
    log: conn().prepare('SELECT * FROM souvenir_effect_log ORDER BY id DESC LIMIT 20').all(),
  };
}

module.exports = { init, sync, mode, setMode, forPlayer, labelsFor, playerTotals, diagnostics, calendarEffects, familyOf, STACKING, effectForItem, effectMap, catalog, simulate, profileGain, adminView,
  EffectError, BAREME, BAREME_V2_EXTRAS, VERSION, VERSION_V2, CAPS, MODE_KEY, PROFILES, CAT_NAMES, chargeSession, chargeSaveTable, rawSums };
