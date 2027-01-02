'use strict';
/**
 * weeklyTrophies.js — Trophée de collection hebdomadaire complète (#100, demande du propriétaire du 05/12/2026).
 *
 * Règles (vérifiées par test/weekly-trophies-100.test.js) :
 *   - déclencheur : compte INSCRIT (session) détenant TOUS les types distincts publiés et actifs d'une
 *     collection hebdomadaire (série rattachée à une saison, 7 objets). Une copie ne compte jamais (#39/#93 :
 *     un seul exemplaire par objet hebdomadaire ; `collection` est un ensemble) ; un objet noté trouvé pendant
 *     une AUTRE saison que celle de la série ne compte pas ; les objets « serveur seul » (chance croissante)
 *     ne sont reconnus que s'ils ont été tirés par le serveur (collectionPity.mergeInto strip) ;
 *   - UNE attribution par compte et par série (= par saison) : clé primaire (user_id, series_id), INSERT OR
 *     IGNORE dans une transaction. Rejeu de sauvegarde, F5, onglets multiples, deux appareils, archivage
 *     de la saison : aucune seconde attribution, aucun second fragment ;
 *   - récompense : un 8e objet SÉPARÉ « Trophée » (jamais une case à miner, jamais compté dans x/7, jamais
 *     dans `collection`), un micro-bonus permanent (moteur #81, MicroBonus) figé à l'attribution, et
 *     `weekly_trophy_fragments` fragments (1 par défaut, 0 à 2) versés UNE fois dans la sauvegarde par
 *     POST /api/me/weekly-trophies/collect (même parcours atomique que Discord #104 / parrainage #99).
 *     Ce n'est PAS la « consolation » des coffres de boutique (#49) : aucun code partagé ;
 *   - bonus PERMANENT et ADDITIF entre saisons, SANS plafond (décision du propriétaire du 05/12 20:45) : chaque
 *     trophée ajoute son effet aux souvenirs mensuels #81 ; seules les bornes techniques MicroBonus.SAFETY_BOUNDS
 *     subsistent. Les contrôles serveur (budget antibot, pioche économe) l'incluent via souvenirEffects.playerTotals ;
 *   - secret jusqu'au 7/7 : aucune API publique ne décrit la récompense ; GET /api/me/weekly-trophies ne
 *     renvoie que les trophées OBTENUS par le joueur connecté ;
 *   - rétroactivité contrôlée : audit des sauvegardes au démarrage (retroAudit), mêmes contrôles, source
 *     « retro » ; rien n'est inventé (un joueur à 6/7 n'a rien) ;
 *   - arrêt d'urgence : `weekly_trophy_mode` = off (admin_config) → plus aucune attribution ni bonus appliqué ;
 *     un trophée acquis reste acquis. Journal `weekly_trophy_log` en ajout seul.
 */

const db = require('./db');
const MicroBonus = require('../public/js/microBonus');

const conn = () => db.getDb();
const MODE_KEY = 'weekly_trophy_mode';
const FRAGMENTS_KEY = 'weekly_trophy_fragments';
const DEFAULT_FRAGMENTS = 1;
const MAX_FRAGMENTS = 2;
const VERSION = 'v1-2026-12-06';
/**
 * Effet v1 du trophée : +1 % de pièces sur tous les blocs, permanent (la force d'un souvenir mensuel légendaire
 * v1). Famille déjà opérationnelle (coins_pct, fractions reportées dans microCarry) ; aucun effet direct sur les
 * blocs classés (#73), les dégâts, les gemmes, les fragments ni les chances de collection.
 */
const EFFECT_V1 = Object.freeze({ kind: 'coins_pct', value: 1, target: { type: 'all' }, schedule: {} });

const TROPHY_NAMES = {
  fr: n => `Trophée « ${n} »`,
  en: n => `“${n}” trophy`,
  nl: n => `Trofee „${n}”`,
  es: n => `Trofeo «${n}»`,
};
const TROPHY_DESCS = {
  fr: n => `Remis une seule fois à qui a trouvé les 7 objets de la collection « ${n} ». Ce trophée ne se trouve pas en creusant : il récompense la collection complète et reste à toi pour toujours.`,
  en: n => `Awarded only once to whoever found all 7 items of the “${n}” collection. It can't be found by digging: it rewards the complete collection and stays yours forever.`,
  nl: n => `Slechts één keer uitgereikt aan wie alle 7 voorwerpen van de collectie „${n}” vond. Je vindt hem niet door te graven: hij beloont de volledige collectie en blijft voor altijd van jou.`,
  es: n => `Se entrega una sola vez a quien encontró los 7 objetos de la colección «${n}». No se encuentra cavando: premia la colección completa y es tuyo para siempre.`,
};

class TrophyError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function init(c = conn()) {
  c.exec(`
    CREATE TABLE IF NOT EXISTS weekly_trophies (
      user_id        INTEGER NOT NULL,
      series_id      TEXT NOT NULL,
      season_id      INTEGER,
      trophy         TEXT NOT NULL,
      effect         TEXT NOT NULL,
      version        TEXT NOT NULL,
      items          TEXT NOT NULL,
      source         TEXT NOT NULL DEFAULT 'live',
      fragments      INTEGER NOT NULL DEFAULT 0,
      fragments_status TEXT NOT NULL DEFAULT 'none',
      delivered_at   TEXT,
      earned_at      TEXT NOT NULL,
      seen_at        TEXT,
      PRIMARY KEY (user_id, series_id)
    );
    CREATE INDEX IF NOT EXISTS idx_weekly_trophies_series ON weekly_trophies(series_id);
    CREATE TABLE IF NOT EXISTS weekly_trophy_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      action      TEXT NOT NULL,
      user_id     INTEGER,
      series_id   TEXT,
      details     TEXT,
      actor       TEXT,
      created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
  `);
}

const _json = (s, d) => { try { return JSON.parse(s); } catch (_) { return d; } };
const _iso = (d = new Date()) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z');
function _log(action, { userId = null, seriesId = null, details = null, actor = null } = {}) {
  conn().prepare('INSERT INTO weekly_trophy_log (action, user_id, series_id, details, actor) VALUES (?, ?, ?, ?, ?)')
    .run(action, userId, seriesId, details == null ? null : JSON.stringify(details), actor);
}

// ── Réglages (admin_config, journalisés) ──────────────────────────────────────

function _cfg(key) {
  try { return conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(key)?.value ?? null; } catch (_) { return null; }
}
function _setCfg(key, value) {
  conn().prepare(`INSERT INTO admin_config (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(key, String(value));
}

/** Actif par défaut (récompense autorisée par le propriétaire le 05/12) ; « off » = arrêt d'urgence. */
function mode() { return _cfg(MODE_KEY) === 'off' ? 'off' : 'on'; }

function setMode(value, { actor = 'admin' } = {}) {
  if (value !== 'on' && value !== 'off') throw new TrophyError(400, 'Mode : « on » ou « off ».');
  const old = mode();
  db.runTransaction(() => { _setCfg(MODE_KEY, value); _log('mode', { details: { from: old, to: value }, actor }); });
  return mode();
}

/** Fragments par collection complétée : 1 par défaut, 0 à 2 (2 seulement après simulation, décision #100). */
function fragmentsSetting() {
  const n = Number(_cfg(FRAGMENTS_KEY));
  return _cfg(FRAGMENTS_KEY) != null && Number.isInteger(n) && n >= 0 && n <= MAX_FRAGMENTS ? n : DEFAULT_FRAGMENTS;
}

function setFragments(value, { actor = 'admin' } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > MAX_FRAGMENTS) throw new TrophyError(400, `Fragments par collection complète : 0 à ${MAX_FRAGMENTS}.`);
  const old = fragmentsSetting();
  db.runTransaction(() => { _setCfg(FRAGMENTS_KEY, n); _log('fragments_setting', { details: { from: old, to: n }, actor }); });
  return fragmentsSetting();
}

// ── Collections hebdomadaires concernées ──────────────────────────────────────

/**
 * Séries publiées rattachées à une saison (résolue), avec leurs objets publiés actifs. La série « origines »
 * (permanente) et une série en attente de sa saison future sont exclues.
 */
function weeklySeries() {
  const catalog = require('./collectionCatalog');
  const p = catalog.readPublished();
  const only = catalog.serverOnlyIds();   // objets qui n'ont jamais été tirables par le jeu (chance croissante)
  const out = [];
  for (const s of p.series) {
    const eff = catalog.effectiveSeason(s);
    if (eff.pending || eff.seasonId == null) continue;
    const items = p.items.filter(i => i.seriesId === s.id && i.active !== false);
    if (items.length < 2) continue;
    out.push({ series: s, seasonId: eff.seasonId, items, serverOnly: new Set(items.filter(i => only.has(i.id)).map(i => i.id)) });
  }
  return out;
}

/** Trophée d'une série : objet honorifique distinct des 7 objets (emoji, textes FR/EN/NL/ES dérivés du thème). */
function trophyFor(series) {
  const names = series.names || {};
  const name = l => names[l] || names.fr || series.id;
  return {
    id: `trophy_${series.id}`,
    icon: '🏆',
    seriesIcon: series.icon || '📦',
    names: Object.fromEntries(Object.entries(TROPHY_NAMES).map(([l, f]) => [l, f(name(l))])),
    descs: Object.fromEntries(Object.entries(TROPHY_DESCS).map(([l, f]) => [l, f(name(l))])),
  };
}

/**
 * Types légitimement possédés d'une série. `data` = sauvegarde déjà passée par collectionPity.mergeInto(strip)
 * (objets « serveur seul » falsifiés retirés). Objet noté trouvé pendant une autre saison : non compté.
 */
function _ownedLegit(w, data, serverFound) {
  const coll = new Set(Array.isArray(data?.collection) ? data.collection : []);
  const meta = data?.collectionMeta && typeof data.collectionMeta === 'object' ? data.collectionMeta : {};
  const ok = [];
  for (const it of w.items) {
    if (w.serverOnly.has(it.id)) { if (serverFound.has(it.id)) ok.push(it.id); continue; }
    if (!coll.has(it.id) && !serverFound.has(it.id)) continue;
    const m = meta[it.id];
    if (m && typeof m === 'object' && m.season != null && Number(m.season) !== Number(w.seasonId)) continue;
    ok.push(it.id);
  }
  return ok;
}

/**
 * Évalue la sauvegarde d'un compte inscrit : attribue (une seule fois) le trophée de chaque collection
 * hebdomadaire complète. À appeler APRÈS l'écriture de la sauvegarde et le tirage serveur (collectionPity).
 * @returns {Array<object>} trophées NOUVELLEMENT attribués (vue joueur)
 */
function evaluate(userId, data, { source = 'live', now = new Date() } = {}) {
  if (!userId || mode() !== 'on' || !data || typeof data !== 'object') return [];
  const series = weeklySeries();
  if (!series.length) return [];
  const have = new Set(conn().prepare('SELECT series_id FROM weekly_trophies WHERE user_id = ?').all(userId).map(r => r.series_id));
  const todo = series.filter(w => !have.has(w.series.id));
  if (!todo.length) return [];
  const serverFound = new Set(require('./collectionPity').serverFinds(userId).map(f => f.item_id));
  const complete = todo.filter(w => _ownedLegit(w, data, serverFound).length === w.items.length);
  if (!complete.length) return [];
  const frags = fragmentsSetting();
  const out = [];
  db.runTransaction(() => {
    const ins = conn().prepare(`INSERT OR IGNORE INTO weekly_trophies (user_id, series_id, season_id, trophy, effect, version, items, source,
        fragments, fragments_status, earned_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const w of complete) {
      const trophy = trophyFor(w.series);
      const effect = MicroBonus.normalize(EFFECT_V1);
      const at = _iso(now);
      const r = ins.run(userId, w.series.id, w.seasonId, JSON.stringify(trophy), JSON.stringify(effect), VERSION,
        JSON.stringify(w.items.map(i => i.id)), source, frags, frags > 0 ? 'pending' : 'none', at);
      if (!r.changes) continue;   // déjà attribué (requête concurrente) : rien de plus
      _log('awarded', { userId, seriesId: w.series.id, details: { seasonId: w.seasonId, source, fragments: frags, effect, version: VERSION } });
      db.logUserEvent(userId, 'weekly_trophy_awarded', { seriesId: w.series.id, seasonId: w.seasonId, source, fragments: frags });
      out.push(_view(conn().prepare('SELECT * FROM weekly_trophies WHERE user_id = ? AND series_id = ?').get(userId, w.series.id)));
    }
  });
  return out;
}

/** Vue joueur d'un trophée obtenu (le seul endroit où la récompense est décrite). */
function _view(r) {
  const tr = _json(r.trophy, {});
  return {
    seriesId: r.series_id, seasonId: r.season_id, id: tr.id, icon: tr.icon || '🏆', seriesIcon: tr.seriesIcon || null,
    names: tr.names || {}, descs: tr.descs || {}, effect: _json(r.effect, null), at: r.earned_at,
    fragments: r.fragments, fragmentsDelivered: r.fragments_status === 'delivered', seen: !!r.seen_at, source: r.source,
  };
}

function rows(userId) {
  try { return conn().prepare('SELECT * FROM weekly_trophies WHERE user_id = ? ORDER BY earned_at, series_id').all(userId); }
  catch (_) { return []; }   // table absente (module non initialisé) → aucun trophée
}

/** Trophées du joueur connecté, fragments en attente et état du bonus (mode). */
function forPlayer(userId) {
  if (!userId) return { enabled: mode() === 'on', trophies: {}, pendingFragments: 0 };
  const trophies = {};
  for (const r of rows(userId)) trophies[r.series_id] = _view(r);
  return { enabled: mode() === 'on', trophies, pendingFragments: pendingDelivery(userId) };
}

/** Bonus appliqués par le jeu (liste à plat MicroBonus, source { trophy }). Mode OFF → aucun. */
function bonuses(userId) {
  if (!userId || mode() !== 'on') return [];
  const out = [];
  for (const r of rows(userId)) {
    const e = _json(r.effect, null);
    if (e && MicroBonus.KINDS.includes(e.kind)) out.push({ kind: e.kind, value: e.value, target: e.target, schedule: e.schedule || {}, source: { trophy: r.series_id } });
  }
  return out;
}

/** Effets POSSÉDÉS (borne haute des contrôles serveur, mode ON ou OFF — même règle que les souvenirs #81). */
function ownedEffects(userId) {
  const out = [];
  for (const r of rows(userId)) {
    const e = _json(r.effect, null);
    if (e && MicroBonus.KINDS.includes(e.kind)) out.push(e);
  }
  return out;
}

function pendingDelivery(userId) {
  try {
    return conn().prepare(`SELECT COALESCE(SUM(fragments), 0) AS n FROM weekly_trophies
      WHERE user_id = ? AND fragments_status = 'pending' AND fragments > 0`).get(userId).n;
  } catch (_) { return 0; }
}

/**
 * Verse les fragments en attente dans la sauvegarde `data` (modifiée sur place). À appeler DANS la
 * transaction qui écrit la sauvegarde. @returns {{ fragments: number, series: string[] }}
 */
function deliverInto(userId, data, now = new Date()) {
  const list = conn().prepare(`SELECT series_id, fragments FROM weekly_trophies
      WHERE user_id = ? AND fragments_status = 'pending' AND fragments > 0 ORDER BY earned_at`).all(userId);
  if (!list.length) return { fragments: 0, series: [] };
  let total = 0;
  const upd = conn().prepare(`UPDATE weekly_trophies SET fragments_status = 'delivered', delivered_at = ?
      WHERE user_id = ? AND series_id = ? AND fragments_status = 'pending'`);
  for (const r of list) {
    if (!upd.run(_iso(now), userId, r.series_id).changes) throw new Error('Versement de trophée concurrent.');
    total += r.fragments;
  }
  const cur = Number.isSafeInteger(data.relicFragments) && data.relicFragments >= 0 ? data.relicFragments : 0;
  data.relicFragments = cur + total;
  _log('fragments_delivered', { userId, details: { fragments: total, series: list.map(r => r.series_id) } });
  return { fragments: total, series: list.map(r => r.series_id) };
}

/** Popup « Collection terminée ! » montrée une seule fois (tous appareils). @returns {boolean} */
function markSeen(userId, seriesId) {
  return conn().prepare("UPDATE weekly_trophies SET seen_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE user_id = ? AND series_id = ? AND seen_at IS NULL")
    .run(userId, String(seriesId)).changes > 0;
}

// ── Rétroactivité contrôlée ───────────────────────────────────────────────────

/**
 * Audit des sauvegardes existantes : mêmes contrôles que le jeu (objets serveur réellement tirés, saison de
 * découverte cohérente), attribution unique (source « retro »). `dryRun` : rien n'est écrit.
 * @returns {{ scanned: number, awarded: Array<{userId, seriesId}>, partial: Array<{userId, seriesId, owned, total}> }}
 */
function retroAudit({ dryRun = false, now = new Date() } = {}) {
  const res = { scanned: 0, awarded: [], partial: [] };
  if (mode() !== 'on') return res;
  const series = weeklySeries();
  if (!series.length) return res;
  const pity = require('./collectionPity');
  for (const s of conn().prepare('SELECT user_id, data FROM user_saves').all()) {
    let data;
    try { data = JSON.parse(s.data); } catch (_) { continue; }
    res.scanned++;
    const copy = { collection: Array.isArray(data.collection) ? [...data.collection] : [], collectionMeta: { ...(data.collectionMeta || {}) } };
    pity.mergeInto(s.user_id, copy, { strip: true });   // copie : la sauvegarde n'est jamais réécrite ici
    const serverFound = new Set(pity.serverFinds(s.user_id).map(f => f.item_id));
    const have = new Set(conn().prepare('SELECT series_id FROM weekly_trophies WHERE user_id = ?').all(s.user_id).map(r => r.series_id));
    for (const w of series) {
      if (have.has(w.series.id)) continue;
      const n = _ownedLegit(w, copy, serverFound).length;
      if (n === w.items.length) {
        if (dryRun) { res.awarded.push({ userId: s.user_id, seriesId: w.series.id }); continue; }
      } else if (n >= w.items.length - 1) res.partial.push({ userId: s.user_id, seriesId: w.series.id, owned: n, total: w.items.length });
    }
    if (!dryRun) for (const t of evaluate(s.user_id, copy, { source: 'retro', now })) res.awarded.push({ userId: s.user_id, seriesId: t.seriesId });
  }
  if (!dryRun) _log('retro_audit', { details: { scanned: res.scanned, awarded: res.awarded.length, partial: res.partial.length } });
  return res;
}

// ── Simulation et vue admin ───────────────────────────────────────────────────

/**
 * Cumul de 1 / 5 / 20 / 52 trophées (effet v1, sans plafond) sur les profils du simulateur #81 : % de pièces,
 * % de blocs détruits à la main (0 : l'effet ne touche pas les dégâts) et fragments versés.
 */
function simulate({ counts = [1, 5, 20, 52] } = {}) {
  const se = require('./souvenirEffects');
  const frags = fragmentsSetting();
  return counts.map(n => {
    const set = Array.from({ length: n }, () => ({ ...EFFECT_V1 }));
    const profiles = {};
    for (const p of se.PROFILES) profiles[p.key] = se.profileGain(set, p);
    return { trophies: n, coinsPct: se.rawSums(set).coinsPct, fragments: n * frags, profiles };
  });
}

function adminView() {
  const c = conn();
  const totals = c.prepare(`SELECT COUNT(*) AS trophies, COUNT(DISTINCT user_id) AS players,
      COALESCE(SUM(fragments), 0) AS fragments, COALESCE(SUM(CASE WHEN fragments_status = 'delivered' THEN fragments ELSE 0 END), 0) AS delivered,
      COALESCE(SUM(CASE WHEN fragments_status = 'pending' THEN fragments ELSE 0 END), 0) AS pending FROM weekly_trophies`).get();
  const bySeries = c.prepare(`SELECT series_id AS seriesId, season_id AS seasonId, COUNT(*) AS n, SUM(source = 'retro') AS retro
      FROM weekly_trophies GROUP BY series_id ORDER BY MIN(earned_at) DESC`).all();
  const recent = c.prepare(`SELECT t.user_id AS userId, u.username, t.series_id AS seriesId, t.season_id AS seasonId, t.source,
      t.fragments, t.fragments_status AS fragmentsStatus, t.earned_at AS earnedAt, t.delivered_at AS deliveredAt, t.seen_at AS seenAt
      FROM weekly_trophies t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.earned_at DESC LIMIT 100`).all();
  const log = c.prepare('SELECT id, action, user_id AS userId, series_id AS seriesId, details, actor, created_at AS createdAt FROM weekly_trophy_log ORDER BY id DESC LIMIT 50').all()
    .map(r => ({ ...r, details: _json(r.details, null) }));
  return {
    mode: mode(), fragments: fragmentsSetting(), maxFragments: MAX_FRAGMENTS, version: VERSION, effect: EFFECT_V1,
    effectText: MicroBonus.describe(EFFECT_V1, 'fr'), stacking: 'uncapped',
    series: weeklySeries().map(w => ({ id: w.series.id, icon: w.series.icon, name: (w.series.names || {}).fr || w.series.id, seasonId: w.seasonId, items: w.items.length })),
    totals, bySeries, recent, log, simulation: simulate(),
  };
}

module.exports = {
  init, mode, setMode, fragmentsSetting, setFragments, weeklySeries, trophyFor, evaluate, ownedLegit: _ownedLegit, forPlayer, bonuses, ownedEffects,
  pendingDelivery, deliverInto, markSeen, retroAudit, simulate, adminView, TrophyError,
  MODE_KEY, FRAGMENTS_KEY, DEFAULT_FRAGMENTS, MAX_FRAGMENTS, VERSION, EFFECT_V1,
};
