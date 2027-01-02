/**
 * server/news.js — Centre d'actualités Dig (#50, demande du propriétaire du 02/11/2026).
 *
 * Distinct de l'historique personnel des notifications (#26, local au navigateur) : ici, des
 * annonces publiques, les mêmes pour tous, servies par le serveur.
 *
 *   - Annonces (`news_items`) : titre, résumé, texte FR/EN/NL/ES, catégorie, icône, lien https
 *     facultatif, date d'événement facultative (« À venir » tant qu'elle est future), date de
 *     publication (programmation) et d'expiration. États : brouillon, publiée (programmée tant
 *     que la date de publication est future), archivée. Rien n'est jamais supprimé ; chaque action
 *     est inscrite au journal `news_log`.
 *   - Admin : création manuelle ou « Mise en forme avec l'IA » depuis un texte brut. La consigne IA
 *     interdit d'ajouter un fait absent du texte (date, chiffre, récompense…) et fait lister ce qui
 *     manque ; une annonce issue de l'IA est TOUJOURS enregistrée en brouillon, la publication est
 *     une action séparée de l'admin. Infrastructure IA de #37 (blockAi.guardedJson : clé côté
 *     serveur, un appel à la fois, quota, plafond, journal ; appel en arrière-plan).
 *   - Lu / non lu par compte : `news_reads.seen_at` (dernière ouverture du panneau). Invités : le jeu
 *     garde la même date dans le navigateur.
 *   - Annonces automatiques de saison (#48), réglage `news_auto_seasons` (activé) : saison suivante
 *     dès l'annonce J-1 du thème, début de saison, fin de saison (après le classement figé #29,
 *     chiffres agrégés uniquement, et seulement à partir de 3 classés). Clé `auto_key` unique : jamais de doublon, rejouable après un
 *     redémarrage. Seuls les événements des 48 dernières heures sont annoncés (pas de rattrapage
 *     de l'historique au déploiement).
 *   - Faits joueurs, réglage `news_player_events` (DÉSACTIVÉ par défaut) : profondeur validée par le
 *     serveur (paliers configurables, 200 m) et classement final (top N du classement figé, éligibles
 *     seulement). Uniquement pour les joueurs qui ont accepté d'être cités (opt-in `news_prefs`,
 *     retirable : leurs annonces disparaissent aussitôt), pseudonyme public seulement, joueur à
 *     risque anti-bot ≥ 2 jamais cité, plafond quotidien d'annonces joueurs.
 *   - Discord : le lien est celui de la configuration de la bêta (#57), jamais inventé.
 *   - « Bientôt / Soon » (#121, demande du propriétaire du 07/12) : catégorie `soon` = fonctionnalité à
 *     venir annoncée À LA MAIN par le propriétaire (jamais d'import des tickets). Mêmes brouillon /
 *     publication / archivage ; ordre d'affichage (`sort_order`, croissant) et image facultative
 *     (`image_url`). Servies à part (`soon`), jamais dans « À venir » / « Dernières », jamais
 *     comptées dans la pastille (pas de notification intrusive), sans date affichée. Une fois livrée,
 *     « Livré → Nouveautés » (`deliverItem`) la transforme en nouveauté ✨ du changelog (#102).
 *
 * Aucune influence sur le jeu : une panne ici est tracée et ignorée par l'appelant.
 */

'use strict';

const db = require('./db');

const LANGS = [...require('./languages').CONTENT_LANGS];
const LANG_LABELS = require('./languages').ENGLISH_NAMES;
const CATEGORIES = ['news', 'season', 'event', 'update', 'maintenance', 'community', 'player', 'soon'];
const SOON = 'soon';
const STATUSES = ['draft', 'published', 'archived'];
// Nouveautés au retour (#102) : une annonce « changelog joueur » porte un type (nouveauté ou correction),
// une importance, une date de disponibilité réelle, un lien interne et un public.
const KINDS = ['feature', 'fix'];
const IMPORTANCES = ['critical', 'major', 'minor'];
const APP_LINKS = ['dig', 'upgrades', 'collection', 'daily', 'shop', 'season', 'profile', 'settings', 'help', 'news', 'village', 'chests'];   // chests : Boutique → 📦 Coffres (#155)
// #164 : liens directs vers un sous-écran de Collection (bouton « Voir … » des nouveautés)
APP_LINKS.push('inventory', 'monuments', 'eggs', 'creatures', 'trades', 'grimoire', 'skills');
const AUDIENCES = ['all', 'registered'];
const CHANGELOG_PREFIX = 'changelog:';
const MAX = { title: 90, summary: 280, body: 2000, url: 300, label: 40, raw: 4000 };
const AUTO_WINDOW_MS = 48 * 3_600_000;
const PUBLIC_LIMIT = 30;
const END_MIN_RANKED = 3;   // fin de saison : chiffres agrégés seulement à partir de 3 classés
const URL_RE = /^https:\/\/[^\s<>"']{3,290}$/;
// Image facultative d'une annonce (vignette du fil, #121) : https ou fichier du jeu (/assets/…, /media/icons/…), jamais javascript:/data:
const IMAGE_RE = /^(?:https:\/\/[^\s<>"'()]{3,290}|\/[A-Za-z0-9_\-./]{1,200}\.(?:png|jpe?g|webp|gif|svg))$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?Z?$/;

const DEFAULTS = {
  news_auto_seasons: 'true', news_player_events: 'false',
  news_depth_milestones: '200', news_rank_top: '3', news_player_daily_max: '5',
  // Récapitulatif « Quoi de neuf ? » (#102)
  news_recap_auto: 'true', news_recap_absence_days: '3', news_recap_snooze_days: '3', news_changelog_confirm_minutes: '10',
};
const CONFIG_RULES = {
  news_auto_seasons:     ['true ou false attendu', v => v === 'true' || v === 'false'],
  news_player_events:    ['true ou false attendu', v => v === 'true' || v === 'false'],
  news_depth_milestones: ['liste de profondeurs en mètres séparées par des virgules (50 à 100000, 10 au plus), vide = aucune',
    v => v === '' || (v.split(',').length <= 10 && v.split(',').every(x => /^\d+$/.test(x.trim()) && +x >= 50 && +x <= 100000))],
  news_rank_top:         ['entier de 0 à 10 attendu (0 = aucun classement cité)', v => /^\d+$/.test(v) && +v <= 10],
  news_player_daily_max: ['entier de 0 à 50 attendu', v => /^\d+$/.test(v) && +v <= 50],
  news_recap_auto:         ['true ou false attendu', v => v === 'true' || v === 'false'],
  news_recap_absence_days: ['entier de 1 à 60 attendu', v => /^\d+$/.test(v) && +v >= 1 && +v <= 60],
  news_recap_snooze_days:  ['entier de 1 à 30 attendu', v => /^\d+$/.test(v) && +v >= 1 && +v <= 30],
  news_changelog_confirm_minutes: ['entier de 1 à 120 attendu', v => /^\d+$/.test(v) && +v >= 1 && +v <= 120],
};

const INTERRUPTED = 'Mise en forme interrompue (serveur redémarré pendant l\'appel) : relancez-la.';

class NewsError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

let _initFor = null;
const conn = () => { const c = db.getDb(); if (_initFor !== c) { _initFor = c; init(c); } return c; };

function init(c = db.getDb()) {
  _initFor = c;
  c.exec(`
    CREATE TABLE IF NOT EXISTS news_items (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      status          TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
      source          TEXT    NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai', 'auto')),
      category        TEXT    NOT NULL DEFAULT 'news',
      icon            TEXT    NOT NULL DEFAULT '📰',
      titles          TEXT    NOT NULL,
      summaries       TEXT    NOT NULL DEFAULT '{}',
      bodies          TEXT    NOT NULL DEFAULT '{}',
      link_url        TEXT,
      link_labels     TEXT    NOT NULL DEFAULT '{}',
      event_at        TEXT,
      publish_at      TEXT,
      expires_at      TEXT,
      auto_key        TEXT    UNIQUE,
      subject_user_id INTEGER,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_news_public ON news_items (status, publish_at);
    CREATE TABLE IF NOT EXISTS news_log (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      news_id  INTEGER,
      action   TEXT    NOT NULL,
      details  TEXT,
      at       TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS news_reads (
      user_id  INTEGER PRIMARY KEY,
      seen_at  TEXT    NOT NULL
    );
    CREATE TABLE IF NOT EXISTS news_prefs (
      user_id         INTEGER PRIMARY KEY,
      public_mentions INTEGER NOT NULL DEFAULT 0,
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS news_ai_proposals (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      raw_text    TEXT    NOT NULL,
      status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'open', 'error', 'used', 'discarded')),
      data        TEXT,
      error       TEXT,
      news_id     INTEGER,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // #102 : colonnes AJOUTÉES (idempotent, jamais de recréation de table)
  const cols = new Set(c.prepare('PRAGMA table_info(news_items)').all().map(r => r.name));
  const add = [
    ['kind', 'TEXT'],                                   // NULL = annonce ordinaire ; feature | fix = changelog joueur
    ['importance', "TEXT NOT NULL DEFAULT 'minor'"],    // critical | major | minor
    ['available_at', 'TEXT'],                           // mise en service réelle (date montrée au joueur)
    ['app_link', 'TEXT'],                               // écran du jeu à ouvrir (liste fermée APP_LINKS)
    ['audience', "TEXT NOT NULL DEFAULT 'all'"],        // all | registered
    ['auto_publish_at', 'TEXT'],                        // changelog livré : publication après confirmation du service
    ['changelog_hash', 'TEXT'],                         // empreinte du fichier du dépôt (correction de contenu)
    ['sort_order', 'INTEGER'],                          // #121 Bientôt : ordre d'affichage (croissant, NULL = à la fin)
    ['image_url', 'TEXT'],                              // #121 Bientôt : image facultative
  ];
  for (const [name, type] of add) if (!cols.has(name)) c.exec(`ALTER TABLE news_items ADD COLUMN ${name} ${type}`);
  c.exec(`
    CREATE TABLE IF NOT EXISTS news_item_states (
      user_id    INTEGER NOT NULL,
      news_id    INTEGER NOT NULL,
      viewed_at  TEXT,
      read_at    TEXT,
      PRIMARY KEY (user_id, news_id)
    );
    CREATE TABLE IF NOT EXISTS news_recap (
      user_id         INTEGER PRIMARY KEY,
      later_at        TEXT,
      auto_opened_at  TEXT,
      last_check_at   TEXT,
      updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

// ── Dates (UTC, format SQLite « YYYY-MM-DD HH:MM:SS ») ────────────────────────

const fmt = d => d.toISOString().slice(0, 19).replace('T', ' ');
function parse(v) {
  if (!v) return null;
  const s = String(v).trim();
  if (!DATE_RE.test(s)) return null;
  const d = new Date(s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z'));
  return Number.isNaN(d.getTime()) ? null : d;
}
const iso = v => { const d = parse(v); return d ? d.toISOString().replace('.000Z', 'Z') : null; };

// ── Réglages ──────────────────────────────────────────────────────────────────

function validateConfigValue(key, raw) {
  const rule = CONFIG_RULES[key];
  if (!rule) return null;
  const v = String(raw ?? '').trim();
  return rule[1](v) ? { value: v } : { error: `${key} : ${rule[0]}` };
}

function settings(config = db.getAdminConfig()) {
  const get = k => config[k] ?? DEFAULTS[k];
  return {
    autoSeasons: get('news_auto_seasons') === 'true',
    playerEvents: get('news_player_events') === 'true',
    depthMilestones: String(get('news_depth_milestones')).split(',').map(x => +x.trim()).filter(x => x >= 50).sort((a, b) => a - b),
    rankTop: +get('news_rank_top') || 0,
    playerDailyMax: +get('news_player_daily_max') || 0,
    recapAuto: get('news_recap_auto') === 'true',
    recapAbsenceDays: +get('news_recap_absence_days') || 3,
    recapSnoozeDays: +get('news_recap_snooze_days') || 3,
    changelogConfirmMinutes: +get('news_changelog_confirm_minutes') || 10,
  };
}

function updateSettings(input = {}) {
  const map = { autoSeasons: 'news_auto_seasons', playerEvents: 'news_player_events', depthMilestones: 'news_depth_milestones',
    rankTop: 'news_rank_top', playerDailyMax: 'news_player_daily_max',
    recapAuto: 'news_recap_auto', recapAbsenceDays: 'news_recap_absence_days', recapSnoozeDays: 'news_recap_snooze_days',
    changelogConfirmMinutes: 'news_changelog_confirm_minutes' };
  const out = [];
  for (const [k, key] of Object.entries(map)) {
    if (input[k] === undefined) continue;
    const raw = Array.isArray(input[k]) ? input[k].join(',') : String(input[k]);
    const r = validateConfigValue(key, raw);
    if (r.error) throw new NewsError(400, r.error);
    out.push([key, r.value]);
  }
  for (const [key, v] of out) db.setAdminConfig(key, v);
  if (out.length) _log(null, 'settings', Object.fromEntries(out));
  return settings();
}

// ── Normalisation ─────────────────────────────────────────────────────────────

const _clean = (v, max) => String(v ?? '').replace(/[<>\u0000-\u0008\u000b-\u001f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const _line = (v, max) => _clean(v, max).replace(/\s*\n\s*/g, ' ');

function _texts(t, max, multiline = false) {
  const out = {};
  for (const l of LANGS) out[l] = multiline ? _clean(t?.[l], max) : _line(t?.[l], max);
  return out;
}

function _emoji(v, d) {
  const e = String(v ?? '').trim();
  return e && [...e].length <= 4 && !/[<>&"'\s\w]/.test(e) ? e : d;
}

/** Champs d'une annonce (saisie admin ou proposition IA). Lève NewsError si invalide. */
function normalizeInput(input = {}, { partial = null } = {}) {
  const src = partial ? { ...partial, ...input } : input;
  const errors = [];
  const item = {
    category: CATEGORIES.includes(src.category) ? src.category : 'news',
    icon: _emoji(src.icon, '📰'),
    titles: _texts(src.titles, MAX.title),
    summaries: _texts(src.summaries, MAX.summary),
    bodies: _texts(src.bodies, MAX.body, true),
    linkUrl: _line(src.linkUrl, MAX.url) || null,
    linkLabels: _texts(src.linkLabels, MAX.label),
    eventAt: null, publishAt: null, expiresAt: null, availableAt: null,
    kind: KINDS.includes(src.kind) ? src.kind : null,
    importance: IMPORTANCES.includes(src.importance) ? src.importance : 'minor',
    appLink: APP_LINKS.includes(src.appLink) ? src.appLink : null,
    audience: AUDIENCES.includes(src.audience) ? src.audience : 'all',
    sortOrder: null,
    imageUrl: _line(src.imageUrl, MAX.url) || null,
  };
  if (src.sortOrder !== null && src.sortOrder !== undefined && src.sortOrder !== '') {
    const n = Number(src.sortOrder);
    if (!Number.isInteger(n) || n < 0 || n > 9999) errors.push('Ordre invalide : entier de 0 à 9999 attendu.');
    else item.sortOrder = n;
  }
  if (item.imageUrl && !IMAGE_RE.test(item.imageUrl)) errors.push('Image invalide : adresse https://… ou fichier du jeu (/assets/….webp, /media/icons/….webp) attendu.');
  // Bientôt (#121) : une fonctionnalité à venir n'est jamais une entrée du changelog (« Livré → Nouveautés » le fait)
  if (item.category === SOON && item.kind) errors.push('Une annonce « Bientôt » n\'a pas de Type : une fois livrée, utilise « Livré → Nouveautés ».');
  if (!item.titles.fr) errors.push('Titre français obligatoire.');
  if (src.kind && !item.kind) errors.push('Type invalide : feature (nouveauté) ou fix (correction).');
  if (item.linkUrl && !URL_RE.test(item.linkUrl)) errors.push('Lien invalide : adresse https://… complète attendue.');
  for (const k of ['eventAt', 'publishAt', 'expiresAt', 'availableAt']) {
    const raw = src[k];
    if (raw === null || raw === undefined || raw === '') continue;
    const d = parse(raw);
    if (!d) errors.push(`Date ${k} invalide (UTC attendu, ex. 2026-11-05T18:00:00Z).`);
    else item[k] = fmt(d);
  }
  if (item.publishAt && item.expiresAt && item.expiresAt <= item.publishAt) errors.push('La date d\'expiration doit suivre la publication.');
  if (errors.length) throw new NewsError(400, errors[0], errors);
  return item;
}

function _warnings(item) {
  const w = [];
  const miss = LANGS.filter(l => l !== 'fr' && !item.titles[l]);
  if (miss.length) w.push(`Titre manquant en ${miss.join(', ').toUpperCase()} : le français sera affiché.`);
  if (!item.summaries.fr && !item.bodies.fr) w.push('Ni résumé ni texte : seul le titre sera affiché.');
  return w;
}

// ── Lignes ────────────────────────────────────────────────────────────────────

const J = (s, d = {}) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

function _row(r) {
  if (!r) return null;
  return {
    id: r.id, status: r.status, source: r.source, category: r.category, icon: r.icon,
    titles: J(r.titles), summaries: J(r.summaries), bodies: J(r.bodies),
    linkUrl: r.link_url, linkLabels: J(r.link_labels),
    eventAt: iso(r.event_at), publishAt: iso(r.publish_at), expiresAt: iso(r.expires_at),
    autoKey: r.auto_key, subjectUserId: r.subject_user_id, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
    kind: r.kind ?? null, importance: r.importance || 'minor', availableAt: iso(r.available_at), appLink: r.app_link ?? null,
    audience: r.audience || 'all', autoPublishAt: iso(r.auto_publish_at),
    changelog: !!(r.auto_key && r.auto_key.startsWith(CHANGELOG_PREFIX)),
    sortOrder: r.sort_order ?? null, imageUrl: r.image_url ?? null,
  };
}

function _log(newsId, action, details = null) {
  conn().prepare('INSERT INTO news_log (news_id, action, details) VALUES (?, ?, ?)')
    .run(newsId, action, details == null ? null : JSON.stringify(details).slice(0, 1000));
}

const getItem = id => _row(conn().prepare('SELECT * FROM news_items WHERE id = ?').get(id));

function _insert(item, { status = 'draft', source = 'manual', autoKey = null, subjectUserId = null }) {
  return conn().prepare(`INSERT INTO news_items (status, source, category, icon, titles, summaries, bodies, link_url, link_labels,
      event_at, publish_at, expires_at, auto_key, subject_user_id, kind, importance, available_at, app_link, audience, sort_order, image_url)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(status, source, item.category, item.icon, JSON.stringify(item.titles), JSON.stringify(item.summaries),
      JSON.stringify(item.bodies), item.linkUrl, JSON.stringify(item.linkLabels), item.eventAt, item.publishAt,
      item.expiresAt, autoKey, subjectUserId, item.kind ?? null, item.importance || 'minor', item.availableAt ?? null,
      item.appLink ?? null, item.audience || 'all', item.sortOrder ?? null, item.imageUrl ?? null).lastInsertRowid;
}

// ── Vue joueur ────────────────────────────────────────────────────────────────

/** Annonces visibles maintenant ; les faits joueurs dont l'auteur a retiré son accord sont exclus. */
function _visible(now, { registered = false } = {}) {
  const n = fmt(now);
  return conn().prepare(`SELECT i.* FROM news_items i
      LEFT JOIN news_prefs p ON p.user_id = i.subject_user_id
     WHERE i.status = 'published' AND i.publish_at IS NOT NULL AND i.publish_at <= ?
       AND (i.expires_at IS NULL OR i.expires_at > ?)
       AND (i.subject_user_id IS NULL OR p.public_mentions = 1)
       AND (i.audience IS NULL OR i.audience = 'all' OR ?)
     ORDER BY i.publish_at DESC, i.id DESC LIMIT 200`).all(n, n, registered ? 1 : 0);
}

const _public = r => ({
  id: r.id, category: r.category, icon: r.icon, titles: J(r.titles), summaries: J(r.summaries), bodies: J(r.bodies),
  link: r.link_url ? { url: r.link_url, labels: J(r.link_labels) } : null,
  eventAt: iso(r.event_at), publishAt: iso(r.publish_at),
  ...(r.image_url ? { imageUrl: r.image_url } : {}),   // vignette facultative du fil (#121, 19/12)
  ...(r.kind ? { kind: r.kind, importance: r.importance || 'minor', availableAt: iso(r.available_at || r.publish_at), appLink: r.app_link ?? null } : {}),
});

/** Bientôt (#121) : titre, texte, image facultative ; jamais de date (aucune promesse de calendrier). */
const _soon = r => ({
  id: r.id, icon: r.icon, titles: J(r.titles), summaries: J(r.summaries), bodies: J(r.bodies),
  link: r.link_url ? { url: r.link_url, labels: J(r.link_labels) } : null,
  ...(r.image_url ? { imageUrl: r.image_url } : {}),
});
const _soonSort = (a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || b.publish_at.localeCompare(a.publish_at) || b.id - a.id;

function _discordUrl() {
  try { return require('./beta').publicConfig().discordUrl || null; } catch (_) { return null; }
}

/** GET /api/news : « À venir » (date d'événement future) et « Dernières actualités ». */
function publicView(userId = null, now = new Date()) {
  const all = _visible(now, { registered: !!userId });
  // Changelog joueur (#102) : servi à part (« Quoi de neuf ? »), jamais en double dans « Dernières ».
  // Bientôt (#121) : servi à part aussi, et jamais compté dans la pastille.
  const rows = all.filter(r => !r.kind && r.category !== SOON);
  const n = fmt(now);
  const upcoming = rows.filter(r => r.event_at && r.event_at > n).sort((a, b) => a.event_at.localeCompare(b.event_at)).map(_public);
  const latest = rows.filter(r => !(r.event_at && r.event_at > n)).slice(0, PUBLIC_LIMIT).map(_public);
  const soon = all.filter(r => !r.kind && r.category === SOON).sort(_soonSort).map(_soon);
  const out = { upcoming, latest, soon, discordUrl: _discordUrl(), mentions: settings().playerEvents, serverTime: iso(n) };
  const wn = require('./whatsNew');
  Object.assign(out, wn.changesView(userId, now, { rows: all }));
  if (userId) {
    const seen = conn().prepare('SELECT seen_at FROM news_reads WHERE user_id = ?').get(userId)?.seen_at ?? null;
    out.seenAt = iso(seen);
    out.unreadNews = rows.filter(r => !seen || r.publish_at > seen).length;
    // #191 : avis PERSONNELS du compte (œuf prêt à éclore), jamais enregistrés comme annonces ; une panne n'empêche pas les actualités
    let own = { items: [], nextMs: null };
    try { own = require('./creatures').readyNotices(userId, now.getTime()); } catch (err) { console.error('[news] avis personnels', err.message); }
    try { own.items = [...own.items, ...require('./friends').notices(userId)]; } catch (err) { console.error('[news] avis amis', err.message); }   // #247
    try { own.items = [...own.items, ...require('./brotherhoods').notices(userId)]; } catch (err) { console.error('[news] avis confréries', err.message); }   // #248
    out.notices = own.items; out.noticeNextMs = own.nextMs;
    out.unreadNotices = own.items.filter(i => !i.read).length;
    out.unread = out.unreadNews + out.changes.unread + out.unreadNotices;   // une seule pastille (cloche) : annonces + nouveautés + avis non lus
    out.prefs = getPrefs(userId);
  }
  return out;
}

/** Panneau ouvert : tout ce qui est publié jusqu'ici est lu (jamais de recul) ; `notices` = avis personnels affichés (#191). */
function markSeen(userId, now = new Date(), { notices = [] } = {}) {
  const v = fmt(now);
  if (Array.isArray(notices) && notices.length) {
    try { require('./creatures').markReadyRead(userId, notices, now.getTime()); } catch (err) { console.error('[news] avis lus', err.message); }
    try { require('./friends').markNotices(userId, notices.slice(0, 20)); } catch (err) { console.error('[news] avis amis lus', err.message); }
    try { require('./brotherhoods').markNotices(userId, notices.slice(0, 20)); } catch (err) { console.error('[news] avis confréries lus', err.message); }
  }
  conn().prepare(`INSERT INTO news_reads (user_id, seen_at) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET seen_at = MAX(seen_at, excluded.seen_at)`).run(userId, v);
  return { seenAt: iso(v) };
}

function getPrefs(userId) {
  const r = conn().prepare('SELECT public_mentions FROM news_prefs WHERE user_id = ?').get(userId);
  return { publicMentions: r?.public_mentions === 1 };
}

function setPrefs(userId, input = {}) {
  if (typeof input.publicMentions !== 'boolean') throw new NewsError(400, 'Champ publicMentions (booléen) attendu.');
  conn().prepare(`INSERT INTO news_prefs (user_id, public_mentions, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET public_mentions = excluded.public_mentions, updated_at = excluded.updated_at`)
    .run(userId, input.publicMentions ? 1 : 0);
  return getPrefs(userId);
}

// ── Admin : annonces ──────────────────────────────────────────────────────────

function listAdmin({ status = 'all', category = null, now = new Date() } = {}) {
  const conds = [], args = [];
  if (STATUSES.includes(status)) { conds.push('status = ?'); args.push(status); }
  if (CATEGORIES.includes(category)) { conds.push('category = ?'); args.push(category); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  // Filtre Bientôt (#121) : dans l'ordre d'affichage du jeu
  const order = category === SOON ? 'COALESCE(sort_order, 1000000000), COALESCE(publish_at, created_at) DESC, id DESC'
    : 'COALESCE(publish_at, created_at) DESC, id DESC';
  const rows = conn().prepare(`SELECT * FROM news_items ${where} ORDER BY ${order} LIMIT 300`).all(...args);
  const n = fmt(now);
  const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
  for (const r of conn().prepare('SELECT status, COUNT(*) AS c FROM news_items GROUP BY status').all()) counts[r.status] = r.c;
  const items = rows.map(r => {
    const it = _row(r);
    it.state = r.status !== 'published' ? r.status
      : r.publish_at > n ? 'scheduled' : (r.expires_at && r.expires_at <= n) ? 'expired' : 'live';
    if (r.subject_user_id) it.subject = conn().prepare('SELECT username FROM users WHERE id = ?').get(r.subject_user_id)?.username ?? null;
    it.warnings = _warnings(it);
    return it;
  });
  return { items, counts, settings: settings(), discordUrl: _discordUrl(), categories: CATEGORIES,
    kinds: KINDS, importances: IMPORTANCES, appLinks: APP_LINKS, audiences: AUDIENCES,
    log: conn().prepare('SELECT * FROM news_log ORDER BY id DESC LIMIT 40').all().map(l => ({ ...l, at: iso(l.at), details: J(l.details, null) })) };
}

/** Création : toujours un brouillon (la publication est une action séparée). */
function createItem(input = {}) {
  const item = normalizeInput(input);
  let source = 'manual';
  const pid = input.aiProposalId != null ? Number(input.aiProposalId) : null;
  if (pid) {
    const p = getProposal(pid);
    if (!p || p.status !== 'open') throw new NewsError(409, 'Proposition IA introuvable ou déjà utilisée.');
    source = 'ai';
  }
  const id = db.runTransaction(() => {
    const nid = _insert(item, { status: 'draft', source });
    if (pid) conn().prepare("UPDATE news_ai_proposals SET status = 'used', news_id = ?, updated_at = datetime('now') WHERE id = ?").run(nid, pid);
    _log(nid, 'create', { source, ...(pid ? { aiProposalId: pid } : {}) });
    return nid;
  });
  return getItem(id);
}

function _get(id) {
  const it = getItem(id);
  if (!it) throw new NewsError(404, 'Annonce introuvable.');
  return it;
}

function updateItem(id, input = {}) {
  const cur = _get(id);
  // Changelog joueur (#102) : corrigible même publié ; l'état de lecture des joueurs n'est pas touché.
  if (cur.source === 'auto' && cur.status !== 'draft' && !cur.changelog) throw new NewsError(409, 'Annonce automatique : archivez-la plutôt que de la modifier.');
  const item = normalizeInput(input, { partial: cur });
  conn().prepare(`UPDATE news_items SET category = ?, icon = ?, titles = ?, summaries = ?, bodies = ?, link_url = ?, link_labels = ?,
      event_at = ?, publish_at = ?, expires_at = ?, kind = ?, importance = ?, available_at = ?, app_link = ?, audience = ?,
      sort_order = ?, image_url = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(item.category, item.icon, JSON.stringify(item.titles), JSON.stringify(item.summaries), JSON.stringify(item.bodies),
      item.linkUrl, JSON.stringify(item.linkLabels), item.eventAt, item.publishAt, item.expiresAt,
      item.kind, item.importance, item.availableAt, item.appLink, item.audience, item.sortOrder, item.imageUrl, id);
  _log(id, 'update', { fields: Object.keys(input).filter(k => k !== 'aiProposalId').slice(0, 12) });
  return getItem(id);
}

/** Publie maintenant ou à une date future (programmée). */
function publishItem(id, { at = null, now = new Date() } = {}) {
  const cur = _get(id);
  if (cur.status === 'archived') throw new NewsError(409, 'Annonce archivée : restaurez-la en brouillon d\'abord.');
  let when = now;
  if (at) { when = parse(at); if (!when) throw new NewsError(400, 'Date de publication invalide (UTC attendu).'); }
  if (when < now) when = now;
  if (cur.expiresAt && parse(cur.expiresAt) <= when) throw new NewsError(400, 'L\'annonce expirerait avant sa publication : corrigez l\'expiration.');
  conn().prepare("UPDATE news_items SET status = 'published', publish_at = ?, updated_at = datetime('now') WHERE id = ?").run(fmt(when), id);
  _log(id, when > now ? 'schedule' : 'publish', { at: iso(fmt(when)) });
  return getItem(id);
}

function unpublishItem(id) {
  _get(id);
  // Retrait explicite : une nouveauté livrée n'est plus republiée automatiquement (#102)
  conn().prepare("UPDATE news_items SET status = 'draft', auto_publish_at = NULL, updated_at = datetime('now') WHERE id = ?").run(id);
  _log(id, 'unpublish');
  return getItem(id);
}

function archiveItem(id) {
  _get(id);
  conn().prepare("UPDATE news_items SET status = 'archived', updated_at = datetime('now') WHERE id = ?").run(id);
  _log(id, 'archive');
  return getItem(id);
}

/**
 * Bientôt (#121) : la fonctionnalité annoncée est livrée → l'annonce devient une nouveauté ✨ du
 * changelog (#102, onglet Nouveautés), disponible maintenant. Publiée : elle reste publiée (repart
 * « nouvelle » pour les joueurs) ; brouillon : elle reste un brouillon à publier.
 */
function deliverItem(id, { now = new Date(), appLink = null } = {}) {
  const cur = _get(id);
  if (cur.category !== SOON) throw new NewsError(409, 'Seule une annonce « Bientôt » peut être déplacée vers les nouveautés.');
  if (cur.status === 'archived') throw new NewsError(409, 'Annonce archivée : restaurez-la en brouillon d\'abord.');
  const n = fmt(now);
  conn().prepare(`UPDATE news_items SET category = 'update', kind = 'feature', available_at = ?, event_at = NULL,
      app_link = COALESCE(?, app_link), publish_at = CASE WHEN status = 'published' THEN ? ELSE publish_at END,
      updated_at = datetime('now') WHERE id = ?`).run(n, APP_LINKS.includes(appLink) ? appLink : null, n, id);
  _log(id, 'deliver', { from: SOON, to: 'feature' });
  return getItem(id);
}

// ── Admin : mise en forme IA ──────────────────────────────────────────────────

function _schema() {
  const str = { type: 'string' };
  const texts = { type: 'object', additionalProperties: false, required: LANGS, properties: Object.fromEntries(LANGS.map(l => [l, str])) };
  return {
    type: 'object', additionalProperties: false,
    required: ['category', 'icon', 'titles', 'summaries', 'bodies', 'eventAt', 'linkUrl', 'linkLabels', 'missing', 'doubts', 'suggestions'],
    properties: {
      category: { type: 'string', enum: CATEGORIES }, icon: str,
      titles: texts, summaries: texts, bodies: texts,
      eventAt: str, linkUrl: str, linkLabels: texts,
      missing: { type: 'array', items: str }, doubts: { type: 'array', items: str }, suggestions: { type: 'array', items: str },
    },
  };
}

function _messages(raw, nowIso) {
  const langs = LANGS.map(l => `${l} (${LANG_LABELS[l]})`).join(', ');
  const system = [
    'You format announcements for DIG!, an idle clicker mining game for all ages, shown in an in-game news panel.',
    'The game admin gives you RAW NOTES. Turn them into one clear, friendly announcement.',
    'STRICT RULE: use ONLY facts present in the notes. NEVER invent or guess a date, time, number, reward, prize, feature, price, URL or name.',
    'If something is absent, do not fill it in. Classify your remarks (short French sentences) in three lists:',
    '- "missing": ONLY information without which players would be misled or could not act (e.g. a maintenance or event announced without its date or time). At most 3 items. For a short general announcement this list is usually EMPTY: do not list nice-to-have details there.',
    '- "doubts": ONLY statements that are contradictory or risky (promise of real prizes or money, collection of personal data). At most 2 items, usually empty.',
    '- "suggestions": optional ideas that could enrich the announcement (duration, criteria, contact…). At most 4 items. They are shown folded.',
    'Address the player consistently in the same informal singular register as the game, in every sentence of a language: French "tu", Dutch "je/jij", European Spanish "tú" (never "vosotros", "vuestro" or "usted"), English plain "you". Never mix registers within one text.',
    `Write every text natively and idiomatically in ${langs}. titles: max 80 chars. summaries: one sentence, max 200 chars. bodies: 1-3 short paragraphs separated by a blank line, max 1200 chars, plain text (no markdown, no HTML).`,
    `category: one of ${CATEGORIES.join(', ')} ("player" is reserved for automatic player facts: do not use it).`,
    'icon: exactly one emoji fitting the topic.',
    `eventAt: if the notes give an explicit date AND time of an upcoming event, the UTC ISO time (like 2026-12-24T18:00:00Z, Belgian time is UTC+1 in winter, UTC+2 in summer); otherwise "". Current date (UTC): ${nowIso}.`,
    'linkUrl: an https URL copied verbatim from the notes, otherwise "". linkLabels: short button label per language if linkUrl is set, otherwise "".',
  ];
  return [{ role: 'system', content: system.join('\n') }, { role: 'user', content: `Raw notes from the admin:\n${raw}` }];
}

function _fake(raw) {
  return {
    category: 'news', icon: '📣',
    titles: { fr: 'Annonce de test', en: 'Test announcement', nl: 'Testaankondiging', es: 'Anuncio de prueba' },
    summaries: { fr: String(raw).slice(0, 120), en: 'Test summary.', nl: 'Testsamenvatting.', es: 'Resumen de prueba.' },
    bodies: { fr: String(raw).slice(0, 400), en: 'Test body.', nl: 'Testtekst.', es: 'Texto de prueba.' },
    eventAt: '', linkUrl: '', linkLabels: { fr: '', en: '', nl: '', es: '' },
    missing: ['Proposition de test : aucune IA appelée.'], doubts: [], suggestions: ['Suggestion de test.'],
  };
}

const _notes = (list, max) => (Array.isArray(list) ? list : []).map(x => _line(x, 200)).filter(Boolean).slice(0, max);

/** Proposition normalisée. Un lien absent du texte brut est retiré (jamais d'adresse inventée). */
function _normalizeProposal(out, raw) {
  const r = out ?? {};
  const linkUrl = _line(r.linkUrl, MAX.url);
  const keepLink = linkUrl && URL_RE.test(linkUrl) && raw.includes(linkUrl);
  const eventAt = iso(r.eventAt);
  const missing = _notes(r.missing, 4);
  if (linkUrl && !keepLink) missing.push('Lien proposé par l\'IA absent du texte brut : retiré.');
  return {
    item: {
      category: CATEGORIES.includes(r.category) && r.category !== 'player' ? r.category : 'news',
      icon: _emoji(r.icon, '📰'),
      titles: _texts(r.titles, MAX.title), summaries: _texts(r.summaries, MAX.summary), bodies: _texts(r.bodies, MAX.body, true),
      linkUrl: keepLink ? linkUrl : null, linkLabels: keepLink ? _texts(r.linkLabels, MAX.label) : _texts({}, 1),
      eventAt, publishAt: null, expiresAt: null,
    },
    missing,
    doubts: _notes(r.doubts, 3),
    suggestions: _notes(r.suggestions, 6),
  };
}

const _jobs = new Map();

function _proposalRow(r) {
  if (!r) return null;
  let status = r.status, error = r.error;
  if (status === 'pending' && !_jobs.has(r.id)) { status = 'error'; error = INTERRUPTED; }
  return { id: r.id, rawText: r.raw_text, status, error, newsId: r.news_id, data: J(r.data, null), createdAt: iso(r.created_at) };
}

function getProposal(id) {
  return _proposalRow(conn().prepare('SELECT * FROM news_ai_proposals WHERE id = ?').get(id));
}

function listProposals(limit = 10) {
  return conn().prepare("SELECT * FROM news_ai_proposals WHERE status IN ('pending', 'open', 'error') ORDER BY id DESC LIMIT ?").all(limit).map(_proposalRow);
}

function startProposal({ text, nowMs = Date.now() } = {}) {
  const raw = _clean(text, MAX.raw);
  if (raw.length < 10) throw new NewsError(400, 'Collez le texte brut de l\'annonce (10 à 4000 caractères).');
  const blockAi = require('./blockAi');
  try { blockAi.precheckText(); } catch (err) { throw new NewsError(err.status ?? 503, err.message); }
  const id = conn().prepare('INSERT INTO news_ai_proposals (raw_text) VALUES (?)').run(raw).lastInsertRowid;
  const job = (async () => {
    try {
      const out = await blockAi.guardedJson({ kind: 'news-text', source: 'admin-news', name: 'dig_news',
        schema: _schema(), messages: _messages(raw, new Date(nowMs).toISOString().slice(0, 16) + 'Z'), fake: () => _fake(raw) });
      const data = _normalizeProposal(out.data, raw);
      conn().prepare("UPDATE news_ai_proposals SET status = 'open', data = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(data), id);
    } catch (err) {
      conn().prepare("UPDATE news_ai_proposals SET status = 'error', error = ?, updated_at = datetime('now') WHERE id = ?")
        .run(String(err.message || err).slice(0, 400), id);
      throw err;
    } finally {
      _jobs.delete(id);
    }
  })();
  _jobs.set(id, job);
  job.catch(() => { /* état « error » enregistré */ });
  return { proposal: getProposal(id), job };
}

function discardProposal(id) {
  const p = getProposal(id);
  if (!p) throw new NewsError(404, 'Proposition introuvable.');
  if (p.status === 'pending') throw new NewsError(409, 'Mise en forme en cours : patientez.');
  conn().prepare("UPDATE news_ai_proposals SET status = 'discarded', updated_at = datetime('now') WHERE id = ?").run(id);
}

// ── Annonces automatiques ─────────────────────────────────────────────────────

const T = {
  next_title:   { fr: 'Prochaine saison : {name}', en: 'Next season: {name}', nl: 'Volgend seizoen: {name}', es: 'Próxima temporada: {name}' },
  next_coll:    { fr: 'Nouvelle collection : {name} ({n} objets à trouver).', en: 'New collection: {name} ({n} items to find).',
                  nl: 'Nieuwe collectie: {name} ({n} voorwerpen te vinden).', es: 'Nueva colección: {name} ({n} objetos por encontrar).' },
  next_body:    { fr: 'La nouvelle saison commence bientôt : le classement repart de zéro.', en: 'The new season starts soon: the leaderboard starts from scratch.',
                  nl: 'Het nieuwe seizoen begint binnenkort: het klassement begint opnieuw.', es: 'La nueva temporada empieza pronto: la clasificación vuelve a cero.' },
  start_title:  { fr: 'La saison {name} a commencé', en: 'Season {name} has begun', nl: 'Seizoen {name} is begonnen', es: 'Ha empezado la temporada {name}' },
  start_sum:    { fr: 'Nouveau classement : à toi de creuser !', en: 'Fresh leaderboard: time to dig!', nl: 'Nieuw klassement: graven maar!', es: 'Clasificación nueva: ¡a excavar!' },
  end_title:    { fr: 'Fin de la saison {name}', en: 'Season {name} is over', nl: 'Seizoen {name} is afgelopen', es: 'Fin de la temporada {name}' },
  end_sum:      { fr: '{n} mineurs classés · record de la saison : {d} m.', en: '{n} ranked miners · season record: {d} m.',
                  nl: '{n} mijnwerkers in het klassement · seizoensrecord: {d} m.', es: '{n} mineros clasificados · récord de la temporada: {d} m.' },
  end_few:      { fr: 'Le classement final est consultable dans la page Saison.', en: 'The final ranking is available on the Season page.',
                  nl: 'Het eindklassement staat op de pagina Seizoen.', es: 'La clasificación final está en la página Temporada.' },
  depth_title:  { fr: '{user} a atteint {d} m', en: '{user} reached {d} m', nl: '{user} bereikte {d} m', es: '{user} ha llegado a {d} m' },
  depth_sum:    { fr: 'Profondeur validée par le serveur pendant la saison {name}.', en: 'Depth validated by the server during season {name}.',
                  nl: 'Diepte bevestigd door de server tijdens seizoen {name}.', es: 'Profundidad validada por el servidor durante la temporada {name}.' },
  rank_title:   { fr: '{user} a fini {pos} de la saison {name}', en: '{user} finished {pos} in season {name}',
                  nl: '{user} eindigde als {pos} in seizoen {name}', es: '{user} terminó {pos} en la temporada {name}' },
  rank_sum:     { fr: 'Classement figé de fin de saison : {d} m.', en: 'Frozen end-of-season ranking: {d} m.',
                  nl: 'Vastgelegd eindklassement: {d} m.', es: 'Clasificación final congelada: {d} m.' },
  rank_sum_blocks: { fr: 'Classement figé de fin de saison : {b} blocs détruits manuellement.', en: 'Frozen end-of-season ranking: {b} blocks destroyed by hand.',
                  nl: 'Vastgelegd eindklassement: {b} blokken met de hand gebroken.', es: 'Clasificación final congelada: {b} bloques destruidos a mano.' },
};

// Événements mensuels (#56)
Object.assign(T, {
  event_next_title:  { fr: 'Bientôt : {name}', en: 'Coming soon: {name}', nl: 'Binnenkort: {name}', es: 'Muy pronto: {name}' },
  event_start_title: { fr: 'L\'événement {name} a commencé', en: 'The {name} event has begun', nl: 'Het evenement {name} is begonnen', es: 'Ha empezado el evento {name}' },
  event_sum:         { fr: '{n} objets exclusifs à déterrer jusqu\'au {end}.', en: '{n} exclusive items to dig up until {end}.',
                       nl: '{n} exclusieve voorwerpen op te graven tot {end}.', es: '{n} objetos exclusivos por desenterrar hasta el {end}.' },
});

const ORD = {
  fr: n => (n === 1 ? '1er' : `${n}e`),
  en: n => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')}`,
  nl: n => `${n}e`, es: n => `${n}.º`,
};

function _tpl(key, vars = {}) {
  const out = {};
  for (const l of LANGS) {
    out[l] = T[key][l].replace(/\{(\w+)\}/g, (_, k) => {
      const v = typeof vars[k] === 'function' ? vars[k](l) : vars[k];
      return v && typeof v === 'object' ? (v[l] || v.fr || '') : String(v ?? '');
    });
  }
  return out;
}

const _empty = () => ({ fr: '', en: '', nl: '', es: '' });

/** Nom public d'une saison : thème (#48) dans chaque langue, sinon le nom technique. */
function _seasonNames(season) {
  try {
    const th = require('./seasonThemes').themeForSeason(season.id);
    if (th?.names?.fr) return th.names;
  } catch (_) { /* thèmes indisponibles */ }
  const n = String(season.name).replace(/^saison\s+/i, '');   // « Saison 44-2026 » → « la saison 44-2026 »
  return { fr: n, en: n, nl: n, es: n };
}

/** Crée une annonce automatique publiée si la clé n'existe pas encore (rejouable). */
function _auto(key, fields, { publishAt, subjectUserId = null, status = 'published' }) {
  if (conn().prepare('SELECT 1 FROM news_items WHERE auto_key = ?').get(key)) return false;
  const item = { category: 'season', icon: '📰', titles: _empty(), summaries: _empty(), bodies: _empty(),
    linkUrl: null, linkLabels: _empty(), eventAt: null, expiresAt: null, ...fields, publishAt };
  const r = conn().prepare('INSERT OR IGNORE INTO news_items (status, source, category, icon, titles, summaries, bodies, link_url, link_labels, event_at, publish_at, expires_at, auto_key, subject_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(status, 'auto', item.category, item.icon, JSON.stringify(item.titles), JSON.stringify(item.summaries), JSON.stringify(item.bodies),
      item.linkUrl, JSON.stringify(item.linkLabels), item.eventAt, item.publishAt, item.expiresAt, key, subjectUserId);
  if (r.changes) _log(r.lastInsertRowid, status === 'published' ? 'auto' : 'auto_skipped', { key });
  return r.changes > 0;
}

const _recent = (d, now) => d && d <= now && now - d < AUTO_WINDOW_MS;

function _seasonAnnouncements(now) {
  let created = 0;
  const active = db.getActiveSeason();
  const themes = require('./seasonThemes');
  if (active) {
    const start = parse(active.start_at);
    // Prochaine saison : dès que le thème est annoncé (J-1) dans la vue publique #48
    const pv = themes.publicView(active, now);
    if (pv.next?.theme?.names?.fr) {
      const nextStart = parse(pv.next.startAt);
      const coll = pv.next.collection;
      created += _auto(`season_next:${fmt(nextStart)}`, {
        icon: pv.next.theme.icon || '🗓️', titles: _tpl('next_title', { name: pv.next.theme.names }),
        summaries: coll ? _tpl('next_coll', { name: coll.names, n: coll.count }) : _texts(pv.next.theme.taglines, MAX.summary),
        bodies: _tpl('next_body'), eventAt: fmt(nextStart), expiresAt: fmt(nextStart),
      }, { publishAt: fmt(now) });
    }
    if (_recent(start, now)) {
      const th = themes.themeForSeason(active.id);
      created += _auto(`season_start:${active.id}`, {
        icon: th?.icon || '⛏️', titles: _tpl('start_title', { name: _seasonNames(active) }),
        summaries: th?.taglines?.fr ? _texts(th.taglines, MAX.summary) : _tpl('start_sum'),
        expiresAt: fmt(new Date(start.getTime() + 7 * 86_400_000)),
      }, { publishAt: fmt(start) });
    }
  }
  // Fin de saison : seulement après le classement figé (#29), chiffres agrégés
  const closed = conn().prepare(`SELECT s.* FROM seasons s JOIN season_snapshots p ON p.season_id = s.id
    WHERE s.status != 'active' ORDER BY s.end_at DESC LIMIT 3`).all();
  for (const s of closed) {
    const end = parse(s.end_at);
    if (!_recent(end, now)) continue;
    const agg = conn().prepare('SELECT COUNT(*) AS n, MAX(max_depth) AS d FROM season_standings WHERE season_id = ? AND eligible = 1').get(s.id);
    if (!agg.n) continue;
    created += _auto(`season_end:${s.id}`, {
      icon: '🏁', titles: _tpl('end_title', { name: _seasonNames(s) }),
      // Moins de 3 classés : un agrégat révélerait le résultat d'un joueur sans son accord
      summaries: agg.n >= END_MIN_RANKED ? _tpl('end_sum', { n: agg.n, d: agg.d }) : _tpl('end_few'),
      expiresAt: fmt(new Date(end.getTime() + 7 * 86_400_000)),
    }, { publishAt: fmt(now) });
  }
  return created;
}

/**
 * Événements mensuels publics planifiés (#56) : « Bientôt » dès J-7, « a commencé » au début.
 * Événement repassé en brouillon : ses annonces automatiques sont archivées (rien n'est supprimé).
 */
function _eventAnnouncements(now) {
  let created = 0;
  const ev = require('./monthlyEvents');
  const DAY_FMT = { fr: 'fr-BE', en: 'en-GB', nl: 'nl-BE', es: 'es-ES' };
  const endFmt = e => l => new Date(e.endsAt).toLocaleDateString(DAY_FMT[l], { day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });
  for (const e of ev.listEvents(now.getTime())) {
    const key = `event_next:${e.id}`, keyStart = `event_start:${e.id}`;
    if (e.audience !== 'public' || e.status !== 'scheduled') {
      const rows = conn().prepare("SELECT id FROM news_items WHERE auto_key IN (?, ?) AND status = 'published'").all(key, keyStart);
      for (const r of rows) { conn().prepare("UPDATE news_items SET status = 'archived', updated_at = datetime('now') WHERE id = ?").run(r.id); _log(r.id, 'auto_archived', { reason: 'event_unscheduled', eventId: e.id }); }
      continue;
    }
    const start = parse(e.startsAt), end = parse(e.endsAt);
    const n = e.items.filter(i => i.enabled).length;
    const fields = { category: 'event', icon: e.icon, summaries: _tpl('event_sum', { n, end: endFmt(e) }), bodies: _texts(e.taglines, MAX.body, true), expiresAt: fmt(end) };
    if (now < start && start - now <= 7 * 86_400_000) {
      created += _auto(key, { ...fields, titles: _tpl('event_next_title', { name: e.names }), eventAt: fmt(start), expiresAt: fmt(start) }, { publishAt: fmt(now) });
    }
    if (now >= start && now < end) created += _auto(keyStart, { ...fields, titles: _tpl('event_start_title', { name: e.names }) }, { publishAt: fmt(start) });
  }
  return created;
}

/** Fait joueur : accord donné, pas de risque anti-bot, plafond quotidien. Rend true si publié. */
function _playerFact(key, userId, seasonId, fields, s, now) {
  if (!getPrefs(userId).publicMentions) return false;
  if (conn().prepare('SELECT 1 FROM news_items WHERE auto_key = ?').get(key)) return false;
  try { if (require('./antibot').getRisk(userId, seasonId, now.getTime()).level >= 2) return false; } catch (_) { /* anti-bot indisponible : prudence */ return false; }
  const today = fmt(now).slice(0, 10);
  const n = conn().prepare("SELECT COUNT(*) AS c FROM news_items WHERE source = 'auto' AND subject_user_id IS NOT NULL AND status = 'published' AND substr(publish_at, 1, 10) = ?").get(today).c;
  const status = n >= s.playerDailyMax ? 'archived' : 'published';   // plafond : tracé, jamais publié plus tard
  return _auto(key, { category: 'player', expiresAt: fmt(new Date(now.getTime() + 7 * 86_400_000)), ...fields },
    { publishAt: fmt(now), subjectUserId: userId, status }) && status === 'published';
}

function _username(userId) {
  return conn().prepare('SELECT username FROM users WHERE id = ?').get(userId)?.username ?? null;
}

function _rankFacts(s, now) {
  if (!s.playerEvents || !s.rankTop) return 0;
  let created = 0;
  const closed = conn().prepare(`SELECT s.*, p.algorithm AS snapshot_algorithm FROM seasons s JOIN season_snapshots p ON p.season_id = s.id
    WHERE s.status != 'active' ORDER BY s.end_at DESC LIMIT 1`).all();
  for (const season of closed) {
    if (!_recent(parse(season.end_at), now)) continue;
    const rows = conn().prepare('SELECT user_id, rank, max_depth, MIN(effective_manual_blocks, manual_blocks) AS blocks FROM season_standings WHERE season_id = ? AND eligible = 1 AND rank <= ? ORDER BY rank').all(season.id, s.rankTop);
    // Critère du classement figé : profondeur avant #73 (« merit-v1 »), blocs manuels validés ensuite
    const v1 = season.snapshot_algorithm === 'merit-v1';
    for (const r of rows) {
      const user = _username(r.user_id);
      if (!user) continue;
      if (_playerFact(`rank:${season.id}:${r.user_id}`, r.user_id, season.id, {
        icon: r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : '🏆',
        titles: _tpl('rank_title', { user, pos: l => ORD[l](r.rank), name: _seasonNames(season) }),
        summaries: v1 ? _tpl('rank_sum', { d: r.max_depth }) : _tpl('rank_sum_blocks', { b: r.blocks }),
      }, s, now)) created++;
    }
  }
  return created;
}

/**
 * Passe du planificateur (chaque minute, idempotente) : annonces de saison et classements finaux.
 * Ne lève jamais : rend { created } ou { error }.
 */
function sync(now = new Date()) {
  try {
    const s = settings();
    let created = 0;
    if (s.autoSeasons) created += _seasonAnnouncements(now);
    if (s.autoSeasons) {
      try { created += _eventAnnouncements(now); } catch (err) { console.error('[news] événements', err.message); }
    }
    created += _rankFacts(s, now);
    try { created += require('./whatsNew').publishPending(now); } catch (err) { console.error('[news] changelog', err.message); }
    return { created };
  } catch (err) {
    console.error('[news] sync', err.message);
    return { error: err.message };
  }
}

/** Après une sauvegarde : palier de profondeur VALIDÉE par le serveur (jamais la valeur déclarée). */
function onSave(userId, now = new Date()) {
  const s = settings();
  if (!s.playerEvents || !s.depthMilestones.length || require('./qaAccount').isQa(userId)) return 0;   // #270 : compte de recette jamais annoncé
  const season = db.getActiveSeason();
  const t = db.getDepthTracking(userId);
  if (!season || !t || t.season_id !== season.id) return 0;
  const reached = s.depthMilestones.filter(m => t.accepted_depth >= m);
  if (!reached.length) return 0;
  const m = reached[reached.length - 1];   // seulement le palier le plus haut atteint : jamais une rafale
  const user = _username(userId);
  if (!user) return 0;
  return _playerFact(`depth:${season.id}:${userId}:${m}`, userId, season.id, {
    icon: '⛏️', titles: _tpl('depth_title', { user, d: m }), summaries: _tpl('depth_sum', { name: _seasonNames(season) }),
  }, s, now) ? 1 : 0;
}

// ── Bientôt : annonces demandées par écrit par le propriétaire (#121) ───────────
// Appliquées UNE fois au démarrage (consignées dans `admin_config_decisions`) : créées et publiées
// comme une annonce manuelle (modifiable, dépubliable, archivable dans le panel) ; jamais recréées
// ensuite, même archivées. Aucune date, règle de récolte ni bonus promis.
const SOON_DECISIONS = [
  // #121, commentaire du propriétaire du 07/12/2026 11:13 UTC : « Mettre en première position dans
  // Bientôt/Soon : Inventaire et monuments historiques » ; inventaire = première étape, monuments = projet
  // futur ; sans date, règle de récolte ni bonus (références #52, #82). Texte du propriétaire, au tutoiement du jeu.
  {
    id: 'issue121-soon-inventaire-monuments-2026-12-07',
    item: {
      category: SOON, icon: '🏛️', sortOrder: 0,
      titles: { fr: 'Inventaire et monuments historiques', en: 'Inventory and historic monuments',
        nl: 'Inventaris en historische monumenten', es: 'Inventario y monumentos históricos' },
      summaries: { fr: 'Les matériaux que tu mines auront bientôt une nouvelle utilité !', en: 'The materials you mine will soon have a new use!',
        nl: 'De materialen die je delft, krijgen binnenkort een nieuw nut!', es: '¡Los materiales que extraes pronto tendrán una nueva utilidad!' },
      bodies: {
        fr: 'Première étape : constitue ton inventaire de ressources.\n\nÀ terme, tu pourras participer avec la communauté à la construction de monuments historiques.',
        en: 'First step: build up your own inventory of resources.\n\nLater on, you\'ll be able to help the community build historic monuments.',
        nl: 'Eerste stap: bouw je eigen inventaris van grondstoffen op.\n\nLater kun je samen met de community historische monumenten bouwen.',
        es: 'Primer paso: reúne tu propio inventario de recursos.\n\nMás adelante podrás participar con la comunidad en la construcción de monumentos históricos.',
      },
    },
  },
  // #126, ticket du propriétaire du 08/12/2026 20:24 UTC : annonce Bientôt séparée des duels PvP, sans date
  // promise, publiée seule (le code PvP n'est PAS en production : feature flag OFF, GO du propriétaire requis).
  // Texte du propriétaire, au tutoiement du jeu (comme #121). Ordre 1 : après « Inventaire et monuments ».
  {
    id: 'issue126-soon-duels-pvp-2026-12-08',
    item: {
      category: SOON, icon: '⚔️', sortOrder: 1,
      titles: { fr: 'Duels PvP', en: 'PvP duels', nl: 'PvP-duels', es: 'Duelos PvP' },
      summaries: { fr: 'Les duels PvP arrivent !', en: 'PvP duels are coming!', nl: 'PvP-duels komen eraan!', es: '¡Llegan los duelos PvP!' },
      bodies: {
        fr: 'Défie un autre joueur, participe à trois combats quotidiens de 1, 2 et 3 minutes et remporte jusqu\u2019à 6 fragments par jour.',
        en: 'Challenge another player, take part in three daily fights of 1, 2 and 3 minutes and win up to 6 fragments a day.',
        nl: 'Daag een andere speler uit, doe mee aan drie dagelijkse gevechten van 1, 2 en 3 minuten en win tot 6 fragmenten per dag.',
        es: 'Desafía a otro jugador, participa en tres combates diarios de 1, 2 y 3 minutos y gana hasta 6 fragmentos al día.',
      },
    },
  },
  // #121, commentaire du propriétaire du 17/12/2026 16:38 UTC : « utiliser systématiquement la rubrique Bientôt pour
  // annoncer aux testeurs les fonctionnalités en cours de développement autorisées » : cartes à collectionner (#137),
  // boutique de ressources (#134), runes (#144), bombes (#146), œufs/créatures et incubateur (#135), évolutions du
  // village (#136). Textes courts, sans date promise, sans montant, sans nom provisoire ni spoiler (ni espèce, ni
  // profondeur, ni quota). Chaque annonce porte une `soonKey` (auto_key `soon:<clé>`) : l'entrée du changelog joueur
  // qui livre la fonctionnalité déclare `"replacesSoon": "<clé>"` et l'annonce Bientôt est archivée à la publication
  // de la nouveauté (whatsNew.publishPending), jamais avant. Ordres 10+ : après les anciennes annonces (archivées).
  {
    id: 'issue121-soon-cartes-collection-2026-12-17', soonKey: 'cartes-collection',
    item: {
      category: SOON, icon: '🃏', sortOrder: 10,
      titles: { fr: 'Tes objets en cartes à collectionner', en: 'Your items as collectible cards',
        nl: 'Je voorwerpen als verzamelkaarten', es: 'Tus objetos en cartas coleccionables' },
      summaries: { fr: 'Les fiches de tes objets de collection deviennent de vraies cartes Dig.',
        en: 'Your collection item sheets are turning into real Dig cards.',
        nl: 'De fiches van je verzamelvoorwerpen worden echte Dig-kaarten.',
        es: 'Las fichas de tus objetos de colección se convierten en auténticas cartas Dig.' },
      bodies: {
        fr: 'Mêmes collections, mêmes objets : seule la présentation change. Chaque carte montrera l’illustration, la rareté, l’histoire et les effets de l’objet.',
        en: 'Same collections, same items: only the look changes. Each card will show the item’s artwork, rarity, story and effects.',
        nl: 'Dezelfde collecties, dezelfde voorwerpen: alleen de weergave verandert. Elke kaart toont de afbeelding, de zeldzaamheid, het verhaal en de effecten van het voorwerp.',
        es: 'Mismas colecciones, mismos objetos: solo cambia la presentación. Cada carta mostrará la ilustración, la rareza, la historia y los efectos del objeto.',
      },
    },
  },
  {
    id: 'issue121-soon-boutique-ressources-2026-12-17', soonKey: 'boutique-ressources',
    item: {
      category: SOON, icon: '🛒', sortOrder: 11,
      titles: { fr: 'Une boutique plus complète', en: 'A fuller shop', nl: 'Een uitgebreidere winkel', es: 'Una tienda más completa' },
      summaries: { fr: 'La boutique s’organise en rayons, avec des ressources pour compléter ton inventaire.',
        en: 'The shop is getting sections, with resources to top up your inventory.',
        nl: 'De winkel krijgt afdelingen, met grondstoffen om je inventaris aan te vullen.',
        es: 'La tienda se organiza por secciones, con recursos para completar tu inventario.' },
      bodies: {
        fr: 'Pratique quand il te manque quelques matériaux pour construire. Tu y trouveras aussi les nouveaux objets à utiliser pendant le minage.',
        en: 'Handy when you’re a few materials short of a build. You’ll also find the new items to use while mining there.',
        nl: 'Handig als je nog een paar materialen tekortkomt om te bouwen. Je vindt er ook de nieuwe voorwerpen om tijdens het delven te gebruiken.',
        es: 'Muy útil cuando te faltan algunos materiales para construir. También encontrarás allí los nuevos objetos para usar mientras excavas.',
      },
    },
  },
  {
    id: 'issue121-soon-runes-2026-12-17', soonKey: 'runes',
    item: {
      category: SOON, icon: '🔮', sortOrder: 12,
      titles: { fr: 'Des runes pour orienter ton minage', en: 'Runes to steer your mining', nl: 'Runen om je delven te sturen', es: 'Runas para orientar tu minería' },
      summaries: { fr: 'Active une rune et les prochains blocs que tu mines deviendront le matériau de ton choix.',
        en: 'Activate a rune and the next blocks you mine will turn into the material of your choice.',
        nl: 'Activeer een rune en de volgende blokken die je delft, worden het materiaal van jouw keuze.',
        es: 'Activa una runa y los próximos bloques que excaves se convertirán en el material que elijas.' },
      bodies: {
        fr: 'Idéal pour réunir le matériau qui te manque. Tu choisiras quand utiliser chaque rune.',
        en: 'Ideal for gathering the material you’re missing. You decide when to use each rune.',
        nl: 'Ideaal om het materiaal te verzamelen dat je mist. Jij kiest wanneer je elke rune gebruikt.',
        es: 'Ideal para reunir el material que te falta. Tú decides cuándo usar cada runa.',
      },
    },
  },
  {
    id: 'issue121-soon-bombes-2026-12-17', soonKey: 'bombes-specialisees',
    item: {
      category: SOON, icon: '💣', sortOrder: 13,
      titles: { fr: 'Bombes spécialisées', en: 'Specialised bombs', nl: 'Gespecialiseerde bommen', es: 'Bombas especializadas' },
      summaries: { fr: 'De nouvelles bombes, à acheter avec tes pièces, feront sauter d’un coup le bloc qui te résiste.',
        en: 'New bombs, bought with your coins, will blow up the block that’s holding you back in one go.',
        nl: 'Nieuwe bommen, te koop met je munten, blazen in één keer het blok op dat je tegenhoudt.',
        es: 'Nuevas bombas, que comprarás con tus monedas, harán saltar de golpe el bloque que se te resiste.' },
      bodies: {
        fr: 'Chaque bombe aura ses matériaux de prédilection : choisis la bonne. Tes bombes actuelles restent comme elles sont.',
        en: 'Each bomb will have its favourite materials: pick the right one. Your current bombs stay as they are.',
        nl: 'Elke bom heeft zijn eigen materialen: kies de juiste. Je huidige bommen blijven zoals ze zijn.',
        es: 'Cada bomba tendrá sus materiales preferidos: elige la adecuada. Tus bombas actuales siguen igual.',
      },
    },
  },
  {
    id: 'issue121-soon-oeufs-creatures-2026-12-17', soonKey: 'oeufs-creatures',
    item: {
      category: SOON, icon: '🥚', sortOrder: 14,
      titles: { fr: 'Œufs fossilisés et créatures anciennes', en: 'Fossil eggs and ancient creatures',
        nl: 'Fossiele eieren en oeroude wezens', es: 'Huevos fosilizados y criaturas antiguas' },
      summaries: { fr: 'En creusant, tu pourrais un jour tomber sur un œuf très ancien, préservé dans l’ambre…',
        en: 'While digging, you might one day come across a very old egg, preserved in amber…',
        nl: 'Tijdens het graven stuit je misschien ooit op een heel oud ei, bewaard in barnsteen…',
        es: 'Excavando, quizá algún día encuentres un huevo muy antiguo, conservado en ámbar…' },
      bodies: {
        fr: 'Il faudra un incubateur et un peu de patience pour découvrir ce qui s’y cache.',
        en: 'You’ll need an incubator and a little patience to find out what’s inside.',
        nl: 'Je hebt een broedmachine en wat geduld nodig om te ontdekken wat erin zit.',
        es: 'Necesitarás una incubadora y un poco de paciencia para descubrir lo que esconde.',
      },
    },
  },
  {
    id: 'issue121-soon-village-evolutions-2026-12-17', soonKey: 'village-evolutions',
    item: {
      category: SOON, icon: '🏘️', sortOrder: 15,
      titles: { fr: 'Ton village va grandir', en: 'Your village will grow', nl: 'Je dorp gaat groeien', es: 'Tu aldea va a crecer' },
      summaries: { fr: 'De nouveaux bâtiments se préparent pour ton village.',
        en: 'New buildings are on the way for your village.',
        nl: 'Er komen nieuwe gebouwen voor je dorp.',
        es: 'Se preparan nuevos edificios para tu aldea.' },
      bodies: {
        fr: 'Ton terrain accueillera de nouvelles constructions au fil des mises à jour, chacune avec son utilité.',
        en: 'Your land will welcome new constructions with each update, each with its own use.',
        nl: 'Je terrein krijgt bij elke update nieuwe bouwwerken, elk met een eigen nut.',
        es: 'Tu terreno acogerá nuevas construcciones con cada actualización, cada una con su utilidad.',
      },
    },
  },
  {
    // #136 (GO du propriétaire du 19/12) : Forge du village en développement, barème à arbitrer avant activation
    id: 'issue136-soon-forge-pioche-2026-12-20', soonKey: 'forge-pioche',
    item: {
      category: SOON, icon: '⚒️', sortOrder: 16,
      titles: { fr: 'La Forge de ton village', en: 'Your village Forge', nl: 'De smidse van je dorp', es: 'La forja de tu aldea' },
      summaries: { fr: 'Bientôt, ta Forge renforcera ta pioche, matériau par matériau.',
        en: 'Soon, your Forge will strengthen your pickaxe, one material at a time.',
        nl: 'Binnenkort versterkt je smidse je houweel, materiaal per materiaal.',
        es: 'Pronto, tu forja reforzará tu pico, material a material.' },
      bodies: {
        fr: 'Construis ta Forge au village et lance des améliorations permanentes de ta pioche pour un matériau choisi, en commençant par la Pierre et le Charbon. Les travaux continuent même quand tu ne joues pas.',
        en: 'Build your Forge in the village and start permanent pickaxe upgrades for a chosen material, starting with Stone and Coal. Works keep going even when you are not playing.',
        nl: 'Bouw je smidse in het dorp en start blijvende verbeteringen van je houweel voor een gekozen materiaal, te beginnen met Steen en Steenkool. De werken gaan door, ook als je niet speelt.',
        es: 'Construye tu forja en la aldea y lanza mejoras permanentes de tu pico para un material elegido, empezando por la Piedra y el Carbón. Las obras siguen aunque no juegues.',
      },
    },
  },
  {
    // #147 (GO du propriétaire du 19/12) : coffres de la mine indexés (après la phase 1 de #129) et consommables rares
    // réclamés au serveur — en chantier ; la boutique (phase 1) a sa propre nouveauté du changelog.
    id: 'issue147-soon-coffres-mine-2026-12-20', soonKey: 'coffres-mine',
    item: {
      category: SOON, icon: '📦', sortOrder: 17,
      titles: { fr: 'Des coffres de mine plus généreux', en: 'More generous mine chests', nl: 'Gulere mijnkisten', es: 'Cofres de mina más generosos' },
      summaries: { fr: 'Bientôt, les coffres trouvés en minant suivront ta progression.',
        en: 'Soon, the chests you find while mining will grow with your progress.',
        nl: 'Binnenkort groeien de kisten die je vindt tijdens het graven mee met je vooruitgang.',
        es: 'Pronto, los cofres que encuentras al cavar crecerán con tu progreso.' },
      bodies: {
        fr: 'Les pièces des coffres de la mine grandiront avec ta profondeur et ton Sac, et ces coffres pourront parfois contenir une bombe ou une rune rare.',
        en: 'Mine chest coins will grow with your depth and your Bag, and these chests will sometimes hold a rare bomb or rune.',
        nl: 'De munten uit mijnkisten groeien mee met je diepte en je Zak, en soms zit er een zeldzame bom of rune in.',
        es: 'Las monedas de los cofres de mina crecerán con tu profundidad y tu Saco, y a veces tendrán una bomba o runa rara.',
      },
    },
  },
  {
    // #147 (GO du 19/12) : consommables rares des coffres de la mine, autorisés et pas encore livrés. « Trésors » (28/12) remplace
    // l'annonce « coffres-mine » ci-dessus par le changelog.
    id: 'issue147-soon-coffres-mine-objets-2026-12-28', soonKey: 'coffres-mine-objets',
    item: {
      category: SOON, icon: '📦', sortOrder: 17,
      titles: { fr: 'Des surprises dans les coffres de la mine', en: 'Surprises in mine chests', nl: 'Verrassingen in mijnkisten', es: 'Sorpresas en los cofres de mina' },
      summaries: { fr: 'Bientôt, un coffre trouvé en minant pourra parfois contenir une bombe ou une rune.',
        en: 'Soon, a chest found while mining will sometimes hold a bomb or a rune.',
        nl: 'Binnenkort zit er in een kist die je tijdens het graven vindt soms een bom of een rune.',
        es: 'Pronto, un cofre encontrado al minar podrá contener a veces una bomba o una runa.' },
      bodies: {
        fr: 'Ce sera rare, et le reste du contenu des coffres ne changera pas.',
        en: 'It will be rare, and the rest of what chests contain will not change.',
        nl: 'Dat zal zeldzaam zijn, en de rest van de inhoud van de kisten verandert niet.',
        es: 'Será poco frecuente, y el resto del contenido de los cofres no cambiará.',
      },
    },
  },
  {
    // #129 (GO du propriétaire du 21/12) : Auto-Dig barème D, actif au reset du lundi 28/12 ; la nouveauté du
    // changelog (replacesSoon « autodig-accessible ») archive cette annonce à sa publication.
    id: 'issue129-soon-autodig-2026-12-21', soonKey: 'autodig-accessible',
    item: {
      category: SOON, icon: '🤖', sortOrder: 18,
      titles: { fr: 'Un Auto-Dig plus accessible', en: 'A more accessible Auto-Dig', nl: 'Een toegankelijkere Auto-graven', es: 'Un Auto-Dig más accesible' },
      summaries: { fr: 'Bientôt, les niveaux hauts de l\'Auto-Dig coûteront moins de gemmes, ou des pièces si tu préfères.',
        en: 'Soon, the top Auto-Dig levels will cost fewer gems, or coins if you prefer.',
        nl: 'Binnenkort kosten de hoge niveaus van Auto-graven minder edelstenen, of munten als je dat liever hebt.',
        es: 'Pronto, los niveles altos del Auto-Dig costarán menos gemas, o monedas si lo prefieres.' },
      bodies: {
        fr: 'Tu pourras choisir pour chaque niveau : payer en gemmes ou en pièces. L\'Auto-Dig reste remis à zéro au début de chaque saison, comme les autres améliorations.',
        en: 'For each level you will choose: pay with gems or with coins. Auto-Dig still resets at the start of each season, like the other upgrades.',
        nl: 'Per niveau kies je: betalen met edelstenen of met munten. Auto-graven wordt nog steeds gereset aan het begin van elk seizoen, net als de andere verbeteringen.',
        es: 'En cada nivel elegirás: pagar con gemas o con monedas. El Auto-Dig se sigue reiniciando al inicio de cada temporada, como las demás mejoras.',
      },
    },
  },
  {
    // #158 (GO de préparation du propriétaire du 21/12) : exploration des créatures en chantier (recette du propriétaire
    // d'abord). La nouveauté du changelog (replacesSoon « exploration-creatures ») l'archivera à l'ouverture publique.
    id: 'issue158-soon-exploration-creatures-2026-12-21', soonKey: 'exploration-creatures',
    item: {
      category: SOON, icon: '🧭', sortOrder: 19,
      titles: { fr: 'Tes créatures partent explorer', en: 'Your creatures go exploring', nl: 'Je wezens gaan op verkenning', es: 'Tus criaturas salen a explorar' },
      summaries: { fr: 'Une créature éclose pourra partir explorer les bois ou une vieille carrière et te rapporter des matériaux.',
        en: 'A hatched creature will be able to explore the woods or an old quarry and bring you back materials.',
        nl: 'Een uitgekomen wezen kan het bos of een oude groeve verkennen en materialen voor je meebrengen.',
        es: 'Una criatura nacida podrá explorar el bosque o una vieja cantera y traerte materiales.' },
      bodies: {
        fr: 'Choisis une zone, laisse-la partir un moment, puis récupère son butin à son retour. Elle se repose à la maison entre deux sorties.',
        en: 'Pick a zone, let it go for a while, then collect its loot when it returns. It rests at home between trips.',
        nl: 'Kies een zone, laat het een tijdje gaan en haal de buit op bij terugkeer. Tussen twee tochten rust het thuis uit.',
        es: 'Elige una zona, déjala ir un rato y recoge su botín cuando vuelva. Descansa en casa entre dos salidas.',
      },
    },
  },
  {
    // #166 (GO de développement du propriétaire du 24/12) : mode Rage + potions en recette du propriétaire, ouverture
    // publique après validation du barème. La nouveauté du changelog (replacesSoon « mode-rage ») l'archivera alors.
    id: 'issue166-soon-mode-rage-2026-12-25', soonKey: 'mode-rage',
    item: {
      category: SOON, icon: '🔥', sortOrder: 20,
      titles: { fr: 'Le mode Rage', en: 'Rage mode', nl: 'De Woedemodus', es: 'El modo Furia' },
      summaries: { fr: 'Remplis ta jauge en minant à la main, puis déchaîne ta Rage pour pulvériser les blocs.',
        en: 'Fill your gauge by mining by hand, then unleash your Rage to smash blocks.',
        nl: 'Vul je meter door met de hand te hakken en ontketen dan je Woede om blokken te verpulveren.',
        es: 'Llena tu barra picando a mano y desata tu Furia para pulverizar los bloques.' },
      bodies: {
        fr: 'Pendant la Rage, maintiens le doigt sur un bloc pour le briser d\'un coup. Des potions de Rage t\'attendront aussi au fil de ta descente.',
        en: 'During Rage, hold your finger on a block to break it in one go. Rage potions will also await you as you dig deeper.',
        nl: 'Houd tijdens de Woede je vinger op een blok om het in één keer te breken. Onderweg naar beneden wachten ook woededranken op je.',
        es: 'Durante la Furia, mantén el dedo sobre un bloque para romperlo de golpe. También te esperarán pociones de Furia a medida que bajes.',
      },
    },
  },
  {
    // #180 (demande du propriétaire du 25/12) : niveaux du bâtiment Forge et recettes de spécialisation allégées, en
    // développement ; barème à valider avant activation. La nouveauté du changelog (replacesSoon « forge-niveaux »)
    // l'archivera à l'ouverture.
    id: 'issue180-soon-forge-niveaux-2026-12-26', soonKey: 'forge-niveaux',
    item: {
      category: SOON, icon: '⚒️', sortOrder: 21,
      titles: { fr: 'Ta Forge va monter en niveau', en: 'Your Forge will level up', nl: 'Je smidse gaat een niveau omhoog', es: 'Tu forja subirá de nivel' },
      summaries: { fr: 'Améliore ta Forge pour renforcer ta pioche sur des matériaux de plus en plus rares.',
        en: 'Upgrade your Forge to strengthen your pickaxe on rarer and rarer materials.',
        nl: 'Verbeter je smidse om je houweel te versterken op steeds zeldzamere materialen.',
        es: 'Mejora tu forja para reforzar tu pico en materiales cada vez más raros.' },
      bodies: {
        fr: 'Chaque niveau de ta Forge ouvre de nouveaux matériaux à travailler, des plus communs aux légendaires. Les améliorations demanderont aussi beaucoup moins du matériau visé.',
        en: 'Each Forge level opens new materials to work on, from the most common to legendary ones. Upgrades will also need much less of the target material.',
        nl: 'Elk niveau van je smidse opent nieuwe materialen om te bewerken, van de gewoonste tot de legendarische. Verbeteringen vragen ook veel minder van het gekozen materiaal.',
        es: 'Cada nivel de tu forja abre nuevos materiales para trabajar, de los más comunes a los legendarios. Las mejoras pedirán también mucho menos del material elegido.',
      },
    },
  },
  {
    // #170 (ticket du propriétaire du 25/12) : butins naturels selon le régime, en recette du propriétaire ; ouverture publique
    // après sa recette. L'entrée du changelog (replacesSoon « expeditions-naturelles ») l'archivera alors.
    id: 'issue170-soon-expeditions-naturelles-2026-12-26', soonKey: 'expeditions-naturelles',
    item: {
      category: SOON, icon: '🌿', sortOrder: 22,
      titles: { fr: 'De nouvelles trouvailles en expédition', en: 'New finds on expeditions', nl: 'Nieuwe vondsten op expeditie', es: 'Nuevos hallazgos en expedición' },
      summaries: { fr: 'Chaque espèce de Digling rapportera des trouvailles naturelles liées à son régime alimentaire.',
        en: 'Each Digling species will bring back natural finds that match its diet.',
        nl: 'Elke Digling-soort brengt natuurlijke vondsten mee die bij zijn dieet passen.',
        es: 'Cada especie de Digling traerá hallazgos naturales según su dieta.' },
      bodies: {
        fr: 'Un herbivore et un carnivore ne reviendront pas du même lieu avec le même butin. Avec de la chance, certains dénicheront même une graine rare.',
        en: 'A herbivore and a carnivore won\'t come back from the same place with the same loot. With some luck, a few will even dig up a rare seed.',
        nl: 'Een herbivoor en een carnivoor komen niet met dezelfde buit van dezelfde plek terug. Met wat geluk vinden sommige zelfs een zeldzaam zaadje.',
        es: 'Un herbívoro y un carnívoro no volverán del mismo lugar con el mismo botín. Con suerte, algunos encontrarán incluso una semilla rara.',
      },
    },
  },
  {
    // #171 (ticket du propriétaire du 25/12) : cultures du village en recette du propriétaire ; ouverture publique après
    // validation de la boucle graines-eau-cultures. L'entrée du changelog (replacesSoon « cultures-village ») l'archivera alors.
    id: 'issue171-soon-cultures-village-2026-12-26', soonKey: 'cultures-village',
    item: {
      category: SOON, icon: '🌾', sortOrder: 23,
      titles: { fr: 'Des cultures dans ton village', en: 'Crops in your village', nl: 'Gewassen in je dorp', es: 'Cultivos en tu aldea' },
      summaries: { fr: 'Plante des graines rares sur tes parcelles libres, puis récolte quand c\'est mûr.',
        en: 'Plant rare seeds on your free plots, then harvest when they are ripe.',
        nl: 'Plant zeldzame zaden op je vrije percelen en oogst zodra ze rijp zijn.',
        es: 'Planta semillas raras en tus parcelas libres y cosecha cuando estén maduras.' },
      bodies: {
        fr: 'Tes cultures pousseront même quand tu n\'es pas là, et une récolte mûre t\'attendra sans jamais se perdre.',
        en: 'Your crops will grow even while you are away, and a ripe harvest will wait for you without ever being lost.',
        nl: 'Je gewassen groeien ook als je er niet bent, en een rijpe oogst blijft op je wachten zonder ooit verloren te gaan.',
        es: 'Tus cultivos crecerán aunque no estés, y una cosecha madura te esperará sin perderse nunca.',
      },
    },
  },
  {
    // #172 (ticket du propriétaire du 25/12) : puits manuel, en recette avec les cultures ; même ouverture que « cultures-village ».
    id: 'issue172-soon-puits-village-2026-12-26', soonKey: 'puits-village',
    item: {
      category: SOON, icon: '🪣', sortOrder: 24,
      titles: { fr: 'Un puits dans ton village', en: 'A well in your village', nl: 'Een waterput in je dorp', es: 'Un pozo en tu aldea' },
      summaries: { fr: 'Descends le seau, puis remonte l\'eau pour arroser tes cultures.',
        en: 'Lower the bucket, then pull up water for your crops.',
        nl: 'Laat de emmer zakken en haal water op voor je gewassen.',
        es: 'Baja el cubo y sube agua para regar tus cultivos.' },
      bodies: {
        fr: 'Le seau se remplira même quand tu n\'es pas là, et l\'eau t\'attendra sans jamais se perdre.',
        en: 'The bucket will fill even while you are away, and the water will wait for you without ever being lost.',
        nl: 'De emmer vult zich ook als je er niet bent, en het water blijft op je wachten zonder ooit verloren te gaan.',
        es: 'El cubo se llenará aunque no estés, y el agua te esperará sin perderse nunca.',
      },
    },
  },
  {
    // #181 (ticket du propriétaire du 25/12) : fonte de la Forge en recette privée ; publique après validation du barème.
    // L'entrée du changelog (replacesSoon « forge-fonte ») l'archivera alors.
    id: 'issue181-soon-forge-fonte-2026-12-26', soonKey: 'forge-fonte',
    item: {
      category: SOON, icon: '🔥', sortOrder: 25,
      titles: { fr: 'Ta Forge va fondre du métal', en: 'Your Forge will smelt metal', nl: 'Je smidse gaat metaal smelten', es: 'Tu forja fundirá metal' },
      summaries: { fr: 'Transforme ton minerai de fer et ton charbon en lingots de fer.',
        en: 'Turn your iron ore and coal into iron ingots.',
        nl: 'Maak van je ijzererts en steenkool ijzerstaven.',
        es: 'Convierte tu mineral de hierro y tu carbón en lingotes de hierro.' },
      bodies: {
        fr: 'Choisis une quantité, allume le fourneau et reviens chercher tes lingots. La fonte continuera même quand tu ne joues pas.',
        en: 'Pick a quantity, light the furnace and come back for your ingots. Smelting will continue even while you are not playing.',
        nl: 'Kies een hoeveelheid, steek de oven aan en kom je staven ophalen. Het smelten gaat door, ook als je niet speelt.',
        es: 'Elige una cantidad, enciende el horno y vuelve a por tus lingotes. La fundición seguirá aunque no estés jugando.',
      },
    },
  },
  {
    // #182 (ticket du propriétaire du 25/12) : clés de coffre en recette privée ; publiques après validation du barème et du classement.
    // L'entrée du changelog (replacesSoon « cles-coffres ») l'archivera alors.
    id: 'issue182-soon-cles-coffres-2026-12-26', soonKey: 'cles-coffres',
    item: {
      category: SOON, icon: '🗝️', sortOrder: 26,
      titles: { fr: 'Des clés pour les coffres de la mine', en: 'Keys for the mine\'s chests', nl: 'Sleutels voor de kisten in de mijn', es: 'Llaves para los cofres de la mina' },
      summaries: { fr: 'Fabrique une clé dans ton village et ouvre un coffre de la mine d\'un seul coup.',
        en: 'Craft a key in your village and open a chest in the mine in one go.',
        nl: 'Maak een sleutel in je dorp en open een kist in de mijn in één keer.',
        es: 'Fabrica una llave en tu aldea y abre de golpe un cofre de la mina.' },
      bodies: {
        fr: 'Un nouvel atelier transformera tes lingots en clés. Chaque coffre de la mine aura la sienne.',
        en: 'A new workshop will turn your ingots into keys. Each chest in the mine will have its own.',
        nl: 'Een nieuwe werkplaats maakt sleutels van je staven. Elke kist in de mijn krijgt haar eigen sleutel.',
        es: 'Un nuevo taller convertirá tus lingotes en llaves. Cada cofre de la mina tendrá la suya.',
      },
    },
  },
  {
    // #183 (ticket du propriétaire du 25/12) : pierres d'affinité en recette privée ; publiques après validation du barème avec #180.
    // L'entrée du changelog (replacesSoon « sanctuaire-lithomancie ») l'archivera alors.
    id: 'issue183-soon-sanctuaire-lithomancie-2026-12-26', soonKey: 'sanctuaire-lithomancie',
    item: {
      category: SOON, icon: '💠', sortOrder: 27,
      titles: { fr: 'Le maître des pierres arrive', en: 'The stone master is coming', nl: 'De steenmeester komt eraan', es: 'Llega el maestro de las piedras' },
      summaries: { fr: 'Un sanctuaire où tes matériaux deviennent des pierres d\'affinité.',
        en: 'A sanctuary where your materials become affinity stones.',
        nl: 'Een heiligdom waar je materialen affiniteitsstenen worden.',
        es: 'Un santuario donde tus materiales se convierten en piedras de afinidad.' },
      bodies: {
        fr: 'Confie-lui quelques matériaux et lance une incantation : même quand tu ne joues pas, elle continue.',
        en: 'Hand over a few materials and start an incantation: it keeps going even while you\'re away.',
        nl: 'Geef hem een paar materialen en start een bezwering: ze loopt door, ook als je niet speelt.',
        es: 'Entrégale unos materiales y lanza un conjuro: continúa incluso cuando no juegas.',
      },
    },
  },
  {
    // #184 (ticket du propriétaire du 25/12) : annonce publiée pendant la recette privée. Archivée par la nouveauté
    // « 2026-12-26-essai-grottes » (replacesSoon) : les grottes sont jouables par tous en TEST gratuit depuis le 26/12.
    id: 'issue184-soon-grottes-sauvages-2026-12-26', soonKey: 'grottes-sauvages',
    item: {
      category: SOON, icon: '🕳️', sortOrder: 28,
      titles: { fr: 'Des grottes sauvages à conquérir', en: 'Wild caves to conquer', nl: 'Wilde grotten om te veroveren', es: 'Cuevas salvajes por conquistar' },
      summaries: { fr: 'Entre avec ta créature et fais tes preuves, jour après jour.',
        en: 'Enter with your creature and prove yourself, day after day.',
        nl: 'Ga met je wezen naar binnen en bewijs jezelf, dag na dag.',
        es: 'Entra con tu criatura y demuestra lo que vales, día tras día.' },
      bodies: {
        fr: 'Une colonie veille au fond de la roche. Observe ses gestes, choisis le bon moment et avance étape par étape.',
        en: 'A colony keeps watch deep in the rock. Read its moves, pick your moment and advance stage by stage.',
        nl: 'Diep in de rots houdt een kolonie de wacht. Lees haar bewegingen, kies je moment en vorder etappe per etappe.',
        es: 'Una colonia vigila en lo profundo de la roca. Observa sus gestos, elige el momento y avanza etapa a etapa.',
      },
    },
  },
  {
    // #210 (ticket du propriétaire du 27/12) : moteur livré, premier chantier en brouillon. À passer en « ✅ Livré » quand le propriétaire l'ouvre
    // dans le panel (l'ouverture fige les règles et crée des bonus permanents).
    id: 'issue210-soon-monuments-participations-2026-12-28', soonKey: 'monuments-participations',
    item: {
      category: SOON, icon: '🗿', sortOrder: 29,
      titles: { fr: 'Des monuments à bâtir petit à petit', en: 'Monuments built little by little', nl: 'Monumenten, beetje bij beetje gebouwd', es: 'Monumentos construidos poco a poco' },
      summaries: { fr: 'De petites participations, et un monument rien qu\'à toi dans ton village.',
        en: 'Small contributions, and a monument of your own in your village.',
        nl: 'Kleine bijdragen, en een eigen monument in je dorp.',
        es: 'Pequeñas participaciones y un monumento propio en tu aldea.' },
      bodies: {
        fr: 'Apporte quelques matériaux, un petit lot à la fois. Une fois le monument terminé, chaque participant pourra en placer un dans son village et récolter un peu plus.',
        en: 'Bring a few materials, one small batch at a time. Once the monument is finished, everyone who took part can place one in their village and harvest a little more.',
        nl: 'Breng een paar materialen, telkens een klein pakket. Als het monument af is, kan iedereen die meedeed er een in het eigen dorp zetten en iets meer oogsten.',
        es: 'Aporta unos pocos materiales, un pequeño lote cada vez. Cuando el monumento esté terminado, cada participante podrá colocar uno en su aldea y cosechar un poco más.',
      },
    },
  },
  {
    // #266 (GO du propriétaire du 30/12) : appliqué au début d'une saison (server/miningRules.js) ; la nouveauté du changelog l'archive ce jour-là.
    id: 'issue266-soon-minage-profond-2026-12-30', soonKey: 'minage-profond',
    item: {
      category: SOON, icon: '⛏️', sortOrder: 28,
      titles: { fr: 'Creuser profond, sans blocs interminables', en: 'Dig deep, without endless blocks', nl: 'Diep graven, zonder eindeloze blokken', es: 'Cavar hondo, sin bloques interminables' },
      summaries: { fr: 'Des blocs plus réguliers en profondeur, et plus de pierre et de charbon.',
        en: 'More even blocks deep down, and more stone and coal.',
        nl: 'Gelijkmatigere blokken in de diepte, en meer steen en steenkool.',
        es: 'Bloques más regulares en lo profundo, y más piedra y carbón.' },
      bodies: {
        fr: 'Au début d\'une prochaine saison, les blocs très résistants deviendront plus rapides à casser en profondeur. Pierre, grès, granite, charbon et fer se récolteront par deux.',
        en: 'At the start of an upcoming season, very tough blocks will become quicker to break deep down. Stone, sandstone, granite, coal and iron will come in pairs.',
        nl: 'Aan het begin van een volgend seizoen breek je zeer harde blokken in de diepte sneller. Steen, zandsteen, graniet, steenkool en ijzer krijg je dan per twee.',
        es: 'Al comienzo de una próxima temporada, los bloques muy resistentes se romperán más rápido en lo profundo. Piedra, arenisca, granito, carbón y hierro se recogerán de dos en dos.',
      },
    },
  },
  {
    // #288 (GO du propriétaire du 31/12) : appliqué à la saison `material_yield_from` (server/materialBalance.js) ; la nouveauté du changelog l'archive ce jour-là.
    id: 'issue288-soon-materiaux-profonds-2026-12-31', soonKey: 'materiaux-en-profondeur',
    item: {
      category: SOON, icon: '🧱', sortOrder: 29,
      titles: { fr: 'Plus de matériaux en creusant profond', en: 'More materials when you dig deep', nl: 'Meer materialen als je diep graaft', es: 'Más materiales al cavar hondo' },
      summaries: { fr: 'Granite, fer, pierre, grès et charbon plus généreux en profondeur.', en: 'More granite, iron, stone, sandstone and coal deep down.',
        nl: 'Meer graniet, ijzer, steen, zandsteen en steenkool in de diepte.', es: 'Más granito, hierro, piedra, arenisca y carbón en lo profundo.' },
      bodies: {
        fr: 'Au début d\'une prochaine saison, les blocs profonds te donneront davantage de matériaux pour construire ton village. La solidité des blocs et le classement ne changeront pas.',
        en: 'At the start of an upcoming season, deep blocks will give you more materials to build your village. Block toughness and the ranking won\'t change.',
        nl: 'Aan het begin van een volgend seizoen geven diepe blokken je meer materialen om je dorp te bouwen. De hardheid van de blokken en het klassement veranderen niet.',
        es: 'Al comienzo de una próxima temporada, los bloques profundos te darán más materiales para construir tu aldea. La resistencia de los bloques y la clasificación no cambiarán.',
      },
    },
  },
  {
    // #276 (GO du propriétaire du 30/12) : appliqué à la date `village_costs_from` (server/advancedCosts.js) ; la nouveauté du changelog l'archive ce jour-là.
    id: 'issue276-soon-niveaux-avances-2026-12-30', soonKey: 'niveaux-avances-pieces',
    item: {
      category: SOON, icon: '🪙', sortOrder: 30,
      titles: { fr: 'Des niveaux avancés payés surtout en pièces', en: 'Advanced levels paid mostly in coins', nl: 'Hoge niveaus vooral met munten betaald', es: 'Niveles avanzados pagados sobre todo con monedas' },
      summaries: { fr: 'Au village, plus de pièces et moins de matériaux pour les niveaux 3 à 5.',
        en: 'In the village, more coins and fewer materials for levels 3 to 5.',
        nl: 'In het dorp: meer munten en minder materialen voor niveaus 3 tot 5.',
        es: 'En la aldea, más monedas y menos materiales para los niveles 3 a 5.' },
      bodies: {
        fr: 'Au début d\'une prochaine saison, les niveaux 3 à 5 de six bâtiments coûteront plus de pièces, et souvent moins de pierre, de charbon ou de granite. Un chantier lancé avant garde le prix payé. Le terrain, la maison et les premiers niveaux ne changent pas.',
        en: 'At the start of an upcoming season, levels 3 to 5 of six buildings will cost more coins, and often less stone, coal or granite. Works started before keep the price paid. Land, house and first levels stay the same.',
        nl: 'Aan het begin van een volgend seizoen kosten niveaus 3 tot 5 van zes gebouwen meer munten, en vaak minder steen, steenkool of graniet. Eerder gestarte werken behouden de betaalde prijs. Terrein, huis en eerste niveaus blijven gelijk.',
        es: 'Al comienzo de una próxima temporada, los niveles 3 a 5 de seis edificios costarán más monedas, y a menudo menos piedra, carbón o granito. Las obras iniciadas antes conservan el precio pagado. El terreno, la casa y los primeros niveles no cambian.',
      },
    },
  },
  {
    // #263 (GO du propriétaire du 29/12) : prototype réel chez le propriétaire, essai gratuit déjà ouvert à tous ; ouverture réelle après sa recette.
    id: 'issue263-soon-magie-du-mineur-2026-12-31', soonKey: 'magie-du-mineur',
    item: {
      category: SOON, icon: '✨', sortOrder: 31,
      titles: { fr: 'La magie du mineur', en: 'Miner\'s magic', nl: 'Mijnwerkersmagie', es: 'La magia del minero' },
      summaries: { fr: 'Fabrique du mana au village et trace un symbole pour frapper un bloc.', en: 'Make mana in the village and draw a symbol to strike a block.',
        nl: 'Maak mana in het dorp en teken een symbool om een blok te raken.', es: 'Fabrica maná en la aldea y traza un símbolo para golpear un bloque.' },
      bodies: {
        fr: 'Un premier sort est en préparation : tu fabriqueras du mana avec les matériaux de la mine, puis tu traceras un symbole au doigt ou à la souris. Tu peux déjà l\'essayer gratuitement dans Paramètres → Bêta → Essais rapides.',
        en: 'A first spell is in the works: you\'ll make mana from mine materials, then draw a symbol with your finger or mouse. You can already try it for free in Settings → Beta → Quick trials.',
        nl: 'Er komt een eerste spreuk aan: je maakt mana met materialen uit de mijn en tekent dan een symbool met je vinger of muis. Je kunt ze nu al gratis uitproberen via Instellingen → Bèta → Snel uitproberen.',
        es: 'Estamos preparando un primer hechizo: fabricarás maná con materiales de la mina y luego trazarás un símbolo con el dedo o el ratón. Ya puedes probarlo gratis en Ajustes → Beta → Pruebas rápidas.',
      },
    },
  },
  // Annonce « Nouvelles missions quotidiennes » (#121, demande initiale) : NON créée. #68 est activé pour
  // tous à partir du 08/12/2026 00:00 (GO du propriétaire du 07/12) et a sa propre nouveauté du changelog :
  // la consigne est de ne pas annoncer comme future une fonctionnalité active.
];

const SOON_KEY_PREFIX = 'soon:';
const SOON_KEY_RE = /^[a-z0-9][a-z0-9-]{1,59}$/;
/** Clés `soonKey` connues (annonces Bientôt du propriétaire), référencées par `replacesSoon` du changelog joueur. */
const soonKeys = () => SOON_DECISIONS.filter(d => d.soonKey).map(d => d.soonKey);

/** Clés Bientôt déjà livrées : une nouveauté publiée du changelog déclare `replacesSoon`. */
function _deliveredSoonKeys(dir) {
  const out = new Set();
  try {
    const { entries } = require('./whatsNew').loadEntries(dir);
    const published = new Set(conn().prepare(`SELECT auto_key FROM news_items WHERE status = 'published' AND auto_key LIKE 'changelog:%'`)
      .all().map(r => r.auto_key.slice(CHANGELOG_PREFIX.length)));
    for (const e of entries) if (published.has(e.key)) for (const k of e.replacesSoon || []) out.add(k);
  } catch (_) { /* changelog illisible : aucune clé livrée */ }
  return out;
}

/**
 * La fonctionnalité annoncée dans Bientôt est réellement active (sa nouveauté du changelog vient d'être
 * publiée) : l'annonce Bientôt `soon:<clé>` est archivée (jamais supprimée), journalisée. Rend le nombre archivé.
 */
function retireSoon(soonKey, details = {}) {
  const rows = conn().prepare("SELECT id FROM news_items WHERE auto_key = ? AND category = ? AND status != 'archived'").all(SOON_KEY_PREFIX + soonKey, SOON);
  for (const r of rows) {
    conn().prepare("UPDATE news_items SET status = 'archived', updated_at = datetime('now') WHERE id = ?").run(r.id);
    _log(r.id, 'soon_delivered', { soonKey, ...details });
  }
  return rows.length;
}

function applySoonDecisions(list = SOON_DECISIONS, { now = new Date(), changelogDir } = {}) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch { return []; }
  const out = [];
  let delivered = null;
  for (const d of list) {
    try {
      if (d.soonKey && !delivered && !c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) delivered = _deliveredSoonKeys(changelogDir);
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const autoKey = d.soonKey ? SOON_KEY_PREFIX + d.soonKey : null;
        // Déjà livrée (nouveauté publiée) ou déjà présente : jamais annoncée comme future
        const skip = autoKey && (delivered?.has(d.soonKey) ? 'déjà livrée' : c.prepare('SELECT 1 FROM news_items WHERE auto_key = ?').get(autoKey) ? 'déjà présente' : null);
        if (skip) {
          c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
            .run(d.id, 'news_soon', null, JSON.stringify({ skipped: skip }), 'skipped');
          return { id: d.id, outcome: 'skipped', reason: skip };
        }
        const item = normalizeInput(d.item);
        const id = _insert(item, { status: 'published', source: 'manual', autoKey });
        c.prepare('UPDATE news_items SET publish_at = ? WHERE id = ?').run(fmt(now), id);
        _log(id, 'publish', { decision: d.id });
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'news_soon', null, JSON.stringify({ newsId: id }), 'applied');
        return { id: d.id, outcome: 'applied', newsId: id };
      });
      if (r?.outcome === 'applied') { console.log(`[news] Décision ${r.id} : annonce Bientôt n° ${r.newsId} publiée`); out.push(r); }
      else if (r) { console.log(`[news] Décision ${r.id} : annonce Bientôt non publiée (${r.reason})`); out.push(r); }
    } catch (err) {
      console.warn(`[news] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, outcome: 'error', error: err.message });
    }
  }
  return out;
}

// Vignettes des annonces Bientôt déjà publiées (#121, recette du propriétaire du 19/12 : « vignette illustrée par
// annonce importante, réutiliser les assets village/œuf/forge si disponibles »). Une fois (admin_config_decisions) ;
// jamais si l'admin a déjà choisi une image ; annonce absente ou archivée : rien.
const SOON_IMAGE_DECISIONS = [
  { id: 'issue121-soon-image-village-2026-12-19', soonKey: 'village-evolutions', image: '/assets/village/v1/house-1-256.webp' },
  { id: 'issue180-soon-image-forge-niveaux-2026-12-26', soonKey: 'forge-niveaux', image: '/assets/village/v1/forge-1-256.webp' },
  { id: 'issue170-soon-image-expeditions-naturelles-2026-12-26', soonKey: 'expeditions-naturelles', image: '/assets/creatures/zones/v1/rives_lac-320.webp' },
  { id: 'issue171-soon-image-cultures-village-2026-12-26', soonKey: 'cultures-village', image: '/assets/village/v1/crop-ble-ripe-256.webp' },
  { id: 'issue172-soon-image-puits-village-2026-12-26', soonKey: 'puits-village', image: '/assets/village/v1/well-1-256.webp' },
  { id: 'issue181-soon-image-forge-fonte-2026-12-26', soonKey: 'forge-fonte', image: '/assets/village/v1/furnace-on-256.webp' },
  { id: 'issue182-soon-image-cles-coffres-2026-12-26', soonKey: 'cles-coffres', image: '/assets/village/v1/crafting-1-256.webp' },
  { id: 'issue183-soon-image-sanctuaire-lithomancie-2026-12-26', soonKey: 'sanctuaire-lithomancie', image: '/assets/village/v1/sanctuary-1-256.webp' },
  // #158 : vignette de l'annonce Bientôt de l'exploration (illustration de la zone « lisière », générée pour le ticket)
  { id: 'issue158-soon-image-exploration-2026-12-21', soonKey: 'exploration-creatures', image: '/assets/creatures/zones/v1/lisiere-320.webp' },
];

// Textes des annonces Bientôt déjà publiées (#163, GO du propriétaire du 24/12 : nom collectif « Diglings ») : une fois
// (admin_config_decisions) ; seulement si l'annonce est encore publiée ET que son titre FR est resté celui d'origine
// (jamais d'écrasement d'un texte retouché dans le panel). Aucune nouvelle annonce, aucune date.
const SOON_TEXT_DECISIONS = [
  { id: 'issue163-soon-text-diglings-exploration-2026-12-24', soonKey: 'exploration-creatures', ifTitleFr: 'Tes créatures partent explorer',
    titles: { fr: 'Tes Diglings partent explorer', en: 'Your Diglings go exploring', nl: 'Je Diglings gaan op verkenning', es: 'Tus Diglings salen a explorar' },
    summaries: { fr: 'Un Digling éclos pourra partir explorer les bois ou une vieille carrière et te rapporter des matériaux.',
      en: 'A hatched Digling will be able to explore the woods or an old quarry and bring you back materials.',
      nl: 'Een uitgekomen Digling kan het bos of een oude groeve verkennen en materialen voor je meebrengen.',
      es: 'Un Digling nacido podrá explorar el bosque o una vieja cantera y traerte materiales.' } },
];

function applySoonTextDecisions(list = SOON_TEXT_DECISIONS) {
  const c = conn();
  const out = [];
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch { return out; }
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const row = c.prepare("SELECT id, titles, summaries FROM news_items WHERE auto_key = ? AND category = ? AND status = 'published'").get(SOON_KEY_PREFIX + d.soonKey, SOON);
        let cur = null;
        try { cur = row ? JSON.parse(row.titles) : null; } catch (_) { cur = null; }
        const outcome = row && cur && cur.fr === d.ifTitleFr ? 'applied' : 'skipped';
        if (outcome === 'applied') {
          c.prepare("UPDATE news_items SET titles = ?, summaries = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(d.titles), JSON.stringify(d.summaries), row.id);
          _log(row.id, 'text', { decision: d.id });
        }
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'news_soon_text', row ? JSON.stringify({ titles: cur, summaries: row.summaries }) : null, JSON.stringify({ newsId: row?.id ?? null, titles: d.titles }), outcome);
        return { id: d.id, outcome, newsId: row?.id ?? null };
      });
      if (r) { console.log(`[news] Décision ${r.id} : textes ${r.outcome === 'applied' ? `mis à jour sur l'annonce n° ${r.newsId}` : 'inchangés (annonce absente, archivée ou retouchée)'}`); out.push(r); }
    } catch (err) {
      console.warn(`[news] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, outcome: 'error', error: err.message });
    }
  }
  return out;
}

function applySoonImageDecisions(list = SOON_IMAGE_DECISIONS) {
  const c = conn();
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const row = c.prepare("SELECT id, image_url FROM news_items WHERE auto_key = ? AND category = ? AND status != 'archived'").get(SOON_KEY_PREFIX + d.soonKey, SOON);
        const outcome = row && !row.image_url ? 'applied' : 'skipped';
        if (outcome === 'applied') {
          c.prepare("UPDATE news_items SET image_url = ?, updated_at = datetime('now') WHERE id = ?").run(d.image, row.id);
          _log(row.id, 'image', { decision: d.id, image: d.image });
        }
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'news_soon_image', row?.image_url ?? null, JSON.stringify({ newsId: row?.id ?? null, image: d.image }), outcome);
        return { id: d.id, outcome, newsId: row?.id ?? null };
      });
      if (r) { console.log(`[news] Décision ${r.id} : vignette ${r.outcome === 'applied' ? `posée sur l'annonce n° ${r.newsId}` : 'non posée (annonce absente ou image déjà choisie)'}`); out.push(r); }
    } catch (err) {
      console.warn(`[news] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, outcome: 'error', error: err.message });
    }
  }
  return out;
}

function waitJob(id) { return _jobs.get(id) ?? Promise.resolve(); }

module.exports = {
  KINDS, IMPORTANCES, APP_LINKS, AUDIENCES, CHANGELOG_PREFIX,
  _internal: { conn, fmt, parse, iso, J, _row, _public, _visible, _log, _texts, _line, _emoji, MAX },
  NewsError, LANGS, CATEGORIES, DEFAULTS, init, settings, updateSettings, validateConfigValue, normalizeInput,
  publicView, markSeen, getPrefs, setPrefs, listAdmin, getItem, createItem, updateItem, publishItem, unpublishItem,
  archiveItem, deliverItem, startProposal, SOON, SOON_DECISIONS, SOON_KEY_PREFIX, SOON_KEY_RE, soonKeys, retireSoon, applySoonDecisions, SOON_IMAGE_DECISIONS, applySoonImageDecisions, SOON_TEXT_DECISIONS, applySoonTextDecisions, getProposal, listProposals, discardProposal, sync, onSave, waitJob,
};
