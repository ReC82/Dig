/**
 * server/whatsNew.js — « Quoi de neuf ? » : nouveautés au retour et changelog joueur (#102).
 *
 * S'appuie sur le centre d'actualités (#50, server/news.js) : une annonce dont `kind` vaut
 * `feature` (✨ nouveauté ou contenu) ou `fix` (🛠️ correction) est une entrée du changelog joueur.
 * Elle a une importance (critical | major | minor), une date de disponibilité réelle
 * (`available_at`), un écran du jeu à ouvrir (`app_link`) et un public (`all` | `registered`).
 *
 *   - État par compte ET par annonce (`news_item_states`) : non lue (aucune ligne), consultée
 *     (`viewed_at` : fiche dépliée ou lien suivi), lue (`read_at` : « Tout marquer comme lu »).
 *     Avoir vu le récapitulatif n'est PAS une lecture. Accusés idempotents, jamais de recul.
 *   - Pertinence : seule une nouveauté disponible APRÈS la création du compte peut avoir été
 *     « manquée » ; un nouveau compte voit l'historique sans rien de non lu.
 *   - Récapitulatif unique (`recap`) : toutes les nouveautés non lues dans UNE seule fenêtre,
 *     importantes d'abord. Ouverture automatique (`auto`) seulement si une nouveauté importante
 *     est arrivée depuis la dernière ouverture / « Lire plus tard », ou après une absence de
 *     plusieurs jours ; jamais à chaque rechargement (`news_recap`).
 *   - Changelog du dépôt (`server/content/changelog/*.json`, une entrée par fichier, rédigée avec
 *     la livraison) : importé au démarrage en brouillon, puis publié par le planificateur
 *     seulement quand le serveur qui le contient tourne depuis `news_changelog_confirm_minutes`
 *     (santé confirmée, pas de retour arrière du déploiement) et pas avant sa date de
 *     disponibilité. Rejouable sans doublon (`auto_key = changelog:<clé>`). Une entrée absente de la
 *     version en service (retour arrière) est retirée (repassée en brouillon, journalisée).
 *     Une correction du fichier met à jour le texte sans toucher aux états de lecture.
 *
 * Aucune influence sur le jeu ; aucune IA appelée.
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('./db');
const news = require('./news');

const { conn, fmt, parse, iso, J, _public, _visible, _log, _texts, _line, _emoji, MAX } = news._internal;
const LANGS = news.LANGS;
const DIR = path.join(__dirname, 'content', 'changelog');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const IMAGE_LOCAL_RE = /^\/assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:webp|png)$/i;
const KEY_RE = /^[a-z0-9][a-z0-9-]{2,80}$/;
const DAY = 86_400_000;
const RANK = { critical: 0, major: 1, minor: 2 };
const LIST_LIMIT = 50;
const IDS_MAX = 200;
// Jamais dans un texte joueur : numéros de ticket, SHA, adresses, jargon de livraison.
const FORBIDDEN = [
  [/#\d+/, 'numéro de ticket (#…)'],
  [/\b[0-9a-f]{7,40}\b/, 'SHA de commit'],
  [/https?:\/\//i, 'adresse web (utiliser le champ link)'],
  [/@/, 'arobase / adresse e-mail'],
  [/\b(SHA|commit|merge|deploy|déploi\w*|PR|pull request|DIGORCH|Claude|SQLite|API|endpoint|migration)\b/i, 'jargon technique'],
];

class ChangelogError extends Error {}

// ── Vue joueur ────────────────────────────────────────────────────────────────

const _created = userId => conn().prepare('SELECT created_at FROM users WHERE id = ?').get(userId)?.created_at ?? null;
const _avail = r => r.available_at || r.publish_at;
const _sort = (a, b) => (RANK[a.importance] ?? 2) - (RANK[b.importance] ?? 2) || _avail(b).localeCompare(_avail(a)) || b.id - a.id;

function _states(userId, ids) {
  if (!ids.length) return new Map();
  const rows = conn().prepare(`SELECT news_id, viewed_at, read_at FROM news_item_states WHERE user_id = ? AND news_id IN (${ids.map(() => '?').join(',')})`)
    .all(userId, ...ids);
  return new Map(rows.map(r => [r.news_id, r]));
}

/** Changelog visible pour ce joueur (ou un invité), avec l'état de chaque entrée. */
function _changes(userId, now, rows = null) {
  const all = (rows ?? _visible(now, { registered: !!userId })).filter(r => r.kind);
  if (!userId) return all.map(r => ({ row: r, state: null, relevant: false }));
  const created = _created(userId);
  const st = _states(userId, all.map(r => r.id));
  return all.map(r => {
    const s = st.get(r.id);
    const relevant = !created || _avail(r) > created;   // disponible après la création du compte
    const state = s?.read_at ? 'read' : s?.viewed_at ? 'viewed' : 'unread';
    return { row: r, state: relevant ? state : 'read', relevant };
  });
}

const _out = c => ({ ..._public(c.row), ...(c.state ? { state: c.state } : {}) });

/** Partie « changes » de GET /api/news : les 50 plus récentes (historique paginé à part). */
function changesView(userId, now = new Date(), { rows = null } = {}) {
  const list = _changes(userId, now, rows).sort((a, b) => _avail(b.row).localeCompare(_avail(a.row)) || b.row.id - a.row.id);
  const unread = userId ? list.filter(c => c.state !== 'read').length : null;
  return { changes: { items: list.slice(0, LIST_LIMIT).map(_out), total: list.length, unread } };
}

/** Historique paginé (offset/limit, filtre feature|fix). */
function history(userId, { offset = 0, limit = 20, kind = null, now = new Date() } = {}) {
  let list = _changes(userId, now).sort((a, b) => _avail(b.row).localeCompare(_avail(a.row)) || b.row.id - a.row.id);
  if (news.KINDS.includes(kind)) list = list.filter(c => c.row.kind === kind);
  const o = Math.max(0, Math.min(10_000, offset | 0)), l = Math.max(1, Math.min(50, limit | 0 || 20));
  return { items: list.slice(o, o + l).map(_out), total: list.length, offset: o, limit: l };
}

function _recapRow(userId) {
  return conn().prepare('SELECT * FROM news_recap WHERE user_id = ?').get(userId) ?? null;
}

function _touch(userId, field, now) {
  const v = fmt(now);
  conn().prepare(`INSERT INTO news_recap (user_id, ${field}, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET ${field} = excluded.${field}, updated_at = excluded.updated_at`).run(userId, v);
  return v;
}

/**
 * Récapitulatif « depuis ta dernière visite » : nouveautés NON LUES et pertinentes, importantes
 * d'abord, et décision d'ouverture automatique. `check: true` (ouverture du jeu) mémorise la visite.
 */
function recap(userId, { now = new Date(), check = false } = {}) {
  const s = news.settings();
  const cl = _changes(userId, now).filter(c => c.relevant && c.state !== 'read').sort((x, y) => _sort(x.row, y.row));
  const list = cl.map(c => c.row);
  const counts = { feature: list.filter(r => r.kind === 'feature').length, fix: list.filter(r => r.kind === 'fix').length };
  const rec = _recapRow(userId);
  const ref = [rec?.later_at, rec?.auto_opened_at].filter(Boolean).sort().pop() ?? null;
  let auto = false, reason = null;
  if (s.recapAuto && list.length) {
    // Nouveauté importante arrivée depuis la dernière ouverture automatique ou « Lire plus tard »
    if (list.some(r => r.importance !== 'minor' && (!ref || r.publish_at > ref))) { auto = true; reason = 'important'; }
    // Retour après plusieurs jours d'absence, avec des nouveautés non lues (même mineures)
    else {
      const last = parse(rec?.last_check_at);
      const quiet = !ref || now - parse(ref) >= s.recapAbsenceDays * DAY;
      if (last && now - last >= s.recapAbsenceDays * DAY && quiet) { auto = true; reason = 'absence'; }
    }
    // « Lire plus tard » récent : seule une nouveauté importante plus récente rouvre la fenêtre
    if (auto && reason === 'absence' && rec?.later_at && now - parse(rec.later_at) < s.recapSnoozeDays * DAY) { auto = false; reason = null; }
  }
  if (check) _touch(userId, 'last_check_at', now);
  return {
    items: cl.slice(0, IDS_MAX).map(_out),
    counts, total: list.length, auto, reason, laterAt: iso(rec?.later_at), serverTime: iso(fmt(now)),
  };
}

/** Identifiants reçus du client → seulement des entrées du changelog visibles pour ce joueur. */
function _validIds(userId, ids, now) {
  if (ids === 'all') return _changes(userId, now).filter(c => c.relevant && c.state !== 'read').map(c => c.row.id);
  if (!Array.isArray(ids)) throw new news.NewsError(400, 'Liste d\'identifiants attendue (ou "all").');
  const want = new Set(ids.slice(0, IDS_MAX).map(Number).filter(n => Number.isSafeInteger(n) && n > 0));
  return _changes(userId, now).filter(c => want.has(c.row.id)).map(c => c.row.id);
}

/** Consultée : fiche dépliée ou lien suivi (idempotent, ne vaut pas lecture). */
function markViewed(userId, ids, now = new Date()) {
  const v = fmt(now);
  const ok = _validIds(userId, ids, now);
  const st = conn().prepare(`INSERT INTO news_item_states (user_id, news_id, viewed_at) VALUES (?, ?, ?)
    ON CONFLICT(user_id, news_id) DO UPDATE SET viewed_at = COALESCE(viewed_at, excluded.viewed_at)`);
  db.runTransaction(() => { for (const id of ok) st.run(userId, id, v); });
  return { viewed: ok.length };
}

/** Lue : action explicite (« Tout marquer comme lu » ou « Marquer comme lu ») ; idempotent. */
function markRead(userId, ids, now = new Date()) {
  const v = fmt(now);
  const ok = _validIds(userId, ids, now);
  const st = conn().prepare(`INSERT INTO news_item_states (user_id, news_id, viewed_at, read_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, news_id) DO UPDATE SET viewed_at = COALESCE(viewed_at, excluded.viewed_at), read_at = COALESCE(read_at, excluded.read_at)`);
  db.runTransaction(() => { for (const id of ok) st.run(userId, id, v, v); });
  return { read: ok.length, unread: recap(userId, { now }).total };
}

/** « Lire plus tard » (ou fermeture) : rien n'est lu, la fenêtre ne se rouvre pas seule tout de suite. */
function later(userId, now = new Date()) { return { laterAt: iso(_touch(userId, 'later_at', now)) }; }

/** Le jeu a ouvert le récapitulatif de lui-même : une seule fois, jusqu'à une nouveauté importante. */
function shown(userId, now = new Date()) { return { autoOpenedAt: iso(_touch(userId, 'auto_opened_at', now)) }; }

// ── Changelog du dépôt ────────────────────────────────────────────────────────

/** Valide une entrée de `server/content/changelog/*.json`. Rend { entry, errors, warnings }. */
function validateEntry(raw, file = '') {
  const errors = [], warnings = [];
  const e = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const key = String(e.key ?? '');
  if (!KEY_RE.test(key)) errors.push('key : minuscules, chiffres et tirets (3 à 81 caractères)');
  if (file && key && path.basename(file, '.json') !== key) errors.push(`key « ${key} » différente du nom du fichier`);
  if (!news.KINDS.includes(e.kind)) errors.push('kind : "feature" (nouveauté/contenu) ou "fix" (correction)');
  if (!news.IMPORTANCES.includes(e.importance)) errors.push('importance : "critical", "major" ou "minor"');
  if (e.category !== undefined && (!news.CATEGORIES.includes(e.category) || e.category === 'player')) errors.push('category invalide');
  if (e.link != null && !news.APP_LINKS.includes(e.link)) errors.push(`link : un écran du jeu parmi ${news.APP_LINKS.join(', ')}`);
  if (e.audience !== undefined && !news.AUDIENCES.includes(e.audience)) errors.push('audience : "all" ou "registered"');
  if (e.availableAt != null && !parse(e.availableAt)) errors.push('availableAt : date UTC ISO (ex. 2026-12-07T00:00:00Z)');
  if (e.ticket !== undefined && !Number.isSafeInteger(e.ticket)) errors.push('ticket : numéro entier (interne, jamais affiché)');
  for (const f of ['titles', 'summaries']) {
    const t = e[f] && typeof e[f] === 'object' ? e[f] : {};
    if (!String(t.fr ?? '').trim()) errors.push(`${f}.fr obligatoire`);
    const miss = LANGS.filter(l => l !== 'fr' && !String(t[l] ?? '').trim());
    if (miss.length) warnings.push(`${f} : traduction manquante (${miss.join(', ')}) — le français sera affiché`);
    for (const l of LANGS) {
      const v = String(t[l] ?? '');
      if (v.length > (f === 'titles' ? MAX.title : MAX.summary)) errors.push(`${f}.${l} trop long`);
      if (/[<>]/.test(v)) errors.push(`${f}.${l} : pas de HTML`);
      for (const [re, what] of FORBIDDEN) if (re.test(v)) errors.push(`${f}.${l} : ${what} interdit dans un texte joueur`);
    }
  }
  // Bientôt (#121) : la nouveauté livre une fonctionnalité annoncée dans l'onglet Bientôt → archivée à la publication
  let replacesSoon = null;
  if (e.replacesSoon !== undefined) {
    const list = Array.isArray(e.replacesSoon) ? e.replacesSoon : [e.replacesSoon];
    const known = news.soonKeys();
    replacesSoon = [];
    for (const k of list) {
      if (typeof k !== 'string' || !news.SOON_KEY_RE.test(k)) errors.push('replacesSoon : clé Bientôt (minuscules, chiffres, tirets)');
      else if (!known.includes(k)) errors.push(`replacesSoon : clé Bientôt inconnue « ${k} » (connues : ${known.join(', ')})`);
      else replacesSoon.push(k);
    }
    if (e.kind !== 'feature') errors.push('replacesSoon : seulement pour une nouveauté (kind "feature")');
  }
  // Vignette du fil (#121, 19/12) : fichier du jeu publié avec la version (jamais une adresse externe ni générée au déploiement)
  let image = null;
  if (e.image !== undefined && e.image !== null) {
    if (typeof e.image !== 'string' || !IMAGE_LOCAL_RE.test(e.image)) errors.push('image : chemin d\'un fichier du jeu (/assets/….webp|png)');
    else if (!fs.existsSync(path.join(PUBLIC_DIR, e.image))) errors.push(`image : fichier absent de public/ (${e.image})`);
    else image = e.image;
  }
  const entry = errors.length ? null : {
    key, ticket: e.ticket ?? null, kind: e.kind, importance: e.importance,
    category: e.category || 'update', icon: _emoji(e.icon, e.kind === 'fix' ? '🛠️' : '✨'),
    titles: _texts(e.titles, MAX.title), summaries: _texts(e.summaries, MAX.summary), bodies: _texts(e.bodies, MAX.body, true),
    appLink: e.link ?? null, audience: e.audience || 'all',
    availableAt: e.availableAt ? fmt(parse(e.availableAt)) : null,
    ...(replacesSoon ? { replacesSoon } : {}),   // absent = empreinte des entrées existantes inchangée
    ...(image ? { image } : {}),                 // idem
  };
  return { entry, errors, warnings };
}

/** Lit toutes les entrées du dossier. Rend { entries, problems } (une entrée invalide est ignorée). */
function loadEntries(dir = DIR) {
  const entries = [], problems = [];
  let files;
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); } catch (_) { return { entries, problems, missing: true }; }
  for (const f of files) {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (err) { problems.push({ file: f, errors: [`JSON illisible : ${err.message}`], warnings: [] }); continue; }
    const r = validateEntry(raw, f);
    if (r.entry) entries.push(r.entry);
    if (r.errors.length || r.warnings.length) problems.push({ file: f, errors: r.errors, warnings: r.warnings });
  }
  return { entries, problems, missing: false };
}

const _hash = e => crypto.createHash('sha256').update(JSON.stringify(e)).digest('hex').slice(0, 16);

/**
 * Démarrage : entrées du dépôt → annonces en brouillon à publier (jamais visibles tout de suite).
 * Rejouable ; une entrée modifiée dans le dépôt corrige le texte ; une entrée disparue (retour
 * arrière) est retirée. Ne lève jamais.
 */
function importChangelog({ dir = DIR, now = new Date(), version = null } = {}) {
  const out = { imported: 0, updated: 0, withdrawn: 0, invalid: 0 };
  try {
    const { entries, problems, missing } = loadEntries(dir);
    out.invalid = problems.filter(p => p.errors.length).length;
    for (const p of problems) if (p.errors.length) console.error('[changelog]', p.file, p.errors.join(' ; '));
    const keys = new Set();
    for (const e of entries) {
      keys.add(e.key);
      const autoKey = news.CHANGELOG_PREFIX + e.key;
      const h = _hash(e);
      const cur = conn().prepare('SELECT * FROM news_items WHERE auto_key = ?').get(autoKey);
      const fields = [e.category, e.icon, JSON.stringify(e.titles), JSON.stringify(e.summaries), JSON.stringify(e.bodies),
        e.kind, e.importance, e.availableAt, e.appLink, e.audience, h];
      if (!cur) {
        const pub = e.availableAt && e.availableAt > fmt(now) ? e.availableAt : fmt(now);
        const r = conn().prepare(`INSERT OR IGNORE INTO news_items (status, source, category, icon, titles, summaries, bodies,
            kind, importance, available_at, app_link, audience, changelog_hash, auto_key, auto_publish_at, image_url)
            VALUES ('draft', 'auto', ?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...fields, autoKey, pub, e.image ?? null);
        if (r.changes) { out.imported++; _log(r.lastInsertRowid, 'changelog_import', { key: e.key, version, publishAfter: iso(pub) }); }
      } else if (cur.changelog_hash !== h) {
        conn().prepare(`UPDATE news_items SET category = ?, icon = ?, titles = ?, summaries = ?, bodies = ?, kind = ?, importance = ?,
            available_at = COALESCE(?, available_at), app_link = ?, audience = ?, changelog_hash = ?,
            image_url = COALESCE(?, image_url), updated_at = datetime('now') WHERE id = ?`)
          .run(...fields, e.image ?? null, cur.id);   // image retirée du fichier : celle du panel (ou l'ancienne) reste
        // Date de disponibilité repoussée avant publication : la programmation suit
        if (cur.status === 'draft' && cur.auto_publish_at && e.availableAt && e.availableAt > cur.auto_publish_at) {
          conn().prepare('UPDATE news_items SET auto_publish_at = ? WHERE id = ?').run(e.availableAt, cur.id);
        }
        out.updated++;
        _log(cur.id, 'changelog_update', { key: e.key, version });
      }
    }
    // Retour arrière : une nouveauté publiée absente de la version en service est retirée (jamais supprimée)
    if (!missing && entries.length) {
      const pub = conn().prepare(`SELECT id, auto_key FROM news_items WHERE status = 'published' AND auto_key LIKE 'changelog:%'`).all();
      for (const r of pub) {
        if (keys.has(r.auto_key.slice(news.CHANGELOG_PREFIX.length))) continue;
        if (problems.some(p => path.basename(p.file, '.json') === r.auto_key.slice(news.CHANGELOG_PREFIX.length))) continue;   // fichier présent mais invalide : on ne retire pas
        conn().prepare("UPDATE news_items SET status = 'draft', updated_at = datetime('now') WHERE id = ?").run(r.id);
        out.withdrawn++;
        _log(r.id, 'changelog_withdrawn', { key: r.auto_key, version, reason: 'absente de la version en service' });
      }
    }
  } catch (err) {
    console.error('[changelog] import', err.message);
    out.error = err.message;
  }
  return out;
}

/**
 * Planificateur (chaque minute) : publie les nouveautés livrées une fois le service confirmé
 * (en marche depuis `news_changelog_confirm_minutes`) et leur date de disponibilité atteinte.
 */
function publishPending(now = new Date(), opts = {}) {
  const { uptimeMs = process.uptime() * 1000 } = opts;
  const s = news.settings();
  if (uptimeMs < s.changelogConfirmMinutes * 60_000) return 0;
  const n = fmt(now);
  const rows = conn().prepare(`SELECT id, auto_key, available_at FROM news_items
     WHERE status = 'draft' AND auto_key LIKE 'changelog:%' AND auto_publish_at IS NOT NULL AND auto_publish_at <= ?`).all(n);
  for (const r of rows) {
    conn().prepare(`UPDATE news_items SET status = 'published', publish_at = ?, available_at = COALESCE(available_at, ?),
        updated_at = datetime('now') WHERE id = ? AND status = 'draft'`).run(n, n, r.id);
    _log(r.id, 'changelog_publish', { key: r.auto_key, uptimeMin: Math.floor(uptimeMs / 60_000) });
  }
  if (rows.length) _retireSoon(rows, opts.dir);
  return rows.length;
}

/** Bientôt (#121) : nouveautés publiées qui déclarent `replacesSoon` → annonces Bientôt correspondantes archivées. */
function _retireSoon(rows, dir = DIR) {
  try {
    const byKey = new Map(loadEntries(dir).entries.map(e => [news.CHANGELOG_PREFIX + e.key, e]));
    for (const r of rows) {
      const e = byKey.get(r.auto_key);
      for (const k of e?.replacesSoon || []) {
        const n = news.retireSoon(k, { changelog: e.key, newsId: r.id });
        if (n) console.log(`[changelog] ${e.key} publiée : annonce Bientôt « ${k} » archivée`);
      }
    }
  } catch (err) { console.error('[changelog] Bientôt', err.message); }
}

module.exports = {
  DIR, ChangelogError, changesView, history, recap, markViewed, markRead, later, shown,
  validateEntry, loadEntries, importChangelog, publishPending,
};
