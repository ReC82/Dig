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
 *   - cumul de tous les souvenirs plafonné (MicroBonus.SOUVENIR_CAPS : +0,02 dégât, +2 % de pièces),
 *     pour tous les mois futurs compris : la puissance ne croît pas sans fin avec les événements ;
 *   - barème DÉTERMINISTE par rareté (BAREME), attaché à l'identifiant stable du souvenir et figé
 *     à la première attribution (table souvenir_effects, ajout seul) : ajouter un objet ou un
 *     événement ne change jamais l'effet d'un souvenir déjà attribué ; les futurs mois reçoivent
 *     automatiquement leurs effets au démarrage (sync) ;
 *   - interrupteur global `souvenir_bonus_mode` (admin_config, on/off) : arrêt d'urgence immédiat
 *     depuis l'admin (✨ Micro-bonus), journalisé ; les brouillons ✨ restent des brouillons.
 * Le serveur ne fait que calculer et transmettre la liste ; le jeu applique (main.js), la borne
 * anti-bot MAX_CLICK_DAMAGE inclut le plafond de dégâts.
 */

const db = require('./db');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
const VERSION = 'v1-2026-12-04';
/** Barème v2 (05/12/2026) : second effet « pioche économe » AJOUTÉ aux souvenirs rares et plus (aucun effet v1 retiré). */
const VERSION_V2 = 'v2-2026-12-05';
const CAPS = MicroBonus.SOUVENIR_CAPS;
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
 * est haute, plus l'effet est fort ou large, sans jamais dépasser seul le plafond global :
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
 * 100/x, report sauvegardé), cumul plafonné à SOUVENIR_CAPS.chargeSavePct (3 %). Distinctif selon la rareté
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
  if (!userId || !on) return { enabled: on, version: VERSION, caps: CAPS, bonuses: [] };
  const effects = effectMap();
  const bonuses = [];
  for (const k of ownedTypes(userId)) if (effects.has(k)) bonuses.push(..._flat(effects.get(k)));
  bonuses.sort((a, b) => (`${a.source.eventId}/${a.source.itemId}` < `${b.source.eventId}/${b.source.itemId}` ? -1 : 1));
  return { enabled: true, version: VERSION, versionV2: VERSION_V2, caps: CAPS, bonuses };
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
const COUNTS = [1, 5, 10, 30, 61];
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
  const a = run(0), b = run(Math.min(savePct, CAPS.chargeSavePct));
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
 * Simulation comparative : profils × nombre de souvenirs possédés (1, 5, 10, 30, 61), pour deux ordres
 * d'acquisition — « typique » (les plus fréquents d'abord) et « le plus fort » (légendaires d'abord).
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
      const set = list.slice(0, n).flatMap(r => _flat(r.e));
      const raw = rawSums(set);
      const res = { count: Math.min(n, list.length), order, raw, profiles: {} };
      for (const p of profiles) res.profiles[p.key] = { capped: profileGain(set, p, { types }), uncapped: profileGain(set, p, { types, caps: { damage: 1, coinsPct: 5 } }) };
      table.push(res);
    }
  }
  const worst = Math.max(...table.map(r => Math.max(...Object.values(r.profiles).map(p => p.capped.blocksMax))));
  return { profiles, counts, total: rows.length, table, worstBlocksPct: worst };
}

/** Séances repères de la pioche économe (#71 réglages réels) : 0,5 / 1 / 2 / 3 % (plafond). */
function chargeSaveTable() {
  let cfg = { capacity: 10000, regenSeconds: 2, resumeThreshold: 0.1 };
  try { const s = require('./pickaxeCharges').getSettings(); cfg = { capacity: s.capacity, regenSeconds: s.regenSeconds, resumeThreshold: s.resumeThreshold }; } catch (_) { /* défauts */ }
  const sessions = [
    { key: 'calme', label: 'Joueur calme (2 coups/s, 30 min)', cps: 2, minutes: 30 },
    { key: 'actif', label: 'Joueur actif (5 coups/s, 1 h)', cps: 5, minutes: 60 },
    { key: 'intensif', label: 'Séance intensive (8 coups/s, 2 h)', cps: 8, minutes: 120 },
  ];
  return { config: cfg, rows: sessions.map(s => ({ ...s, cells: [0.5, 1, 2, 3].map(savePct => ({ savePct,
    ...chargeSession({ capacity: cfg.capacity, regenSeconds: cfg.regenSeconds, resume: cfg.resumeThreshold, cps: s.cps, minutes: s.minutes, damage: 3, savePct }) })) })) };
}

function adminView() {
  return {
    mode: mode(), version: VERSION, versionV2: VERSION_V2, caps: CAPS, bareme: BAREME, baremeV2: BAREME_V2_EXTRAS, chargeSave: chargeSaveTable(),
    catalog: catalog(), simulation: simulate(),
    log: conn().prepare('SELECT * FROM souvenir_effect_log ORDER BY id DESC LIMIT 20').all(),
  };
}

module.exports = { init, sync, mode, setMode, forPlayer, effectForItem, effectMap, catalog, simulate, profileGain, adminView,
  EffectError, BAREME, BAREME_V2_EXTRAS, VERSION, VERSION_V2, CAPS, MODE_KEY, PROFILES, CAT_NAMES, chargeSession, chargeSaveTable, rawSums };
