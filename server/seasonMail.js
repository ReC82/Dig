/**
 * server/seasonMail.js — E-mails automatiques de début et de fin de saison au propriétaire (#94).
 *
 * Deux e-mails par saison hebdomadaire, au SEUL destinataire administrateur déjà configuré :
 *   - « start » : la saison vient d'être activée par la rotation (#16/#48) — nom, thème, dates,
 *     état de la collection de 7 objets et rappel des images manquantes (lien vers l'atelier) ;
 *   - « end »   : la saison est close ET son classement est figé (#29, snapshot immuable) —
 *     classement INTÉGRAL (tous les participants, aucun top tronqué), critère #73 (blocs détruits
 *     manuellement et validés par le serveur, Auto-Dig exclu), ligue et rang en ligue, départage,
 *     profondeur pour information, promotions, comptes sans participation listés à part sans rang.
 *     Tableau HTML + texte brut + CSV joint.
 *
 * Déclenchement : passe du planificateur des saisons (chaque minute, après la rotation et le figement)
 * — jamais un cron indépendant : l'e-mail de fin ne part qu'après la clôture réelle et le snapshot.
 *
 * Fiabilité :
 *   - file d'envoi persistée (`season_mail_outbox`) ; clé unique `end:<saison>` / `start:<saison>` →
 *     un seul e-mail de chaque type par saison, même après redémarrage ou passes concurrentes ;
 *   - contenu construit UNE fois à la mise en file (figé : un réessai renvoie exactement le même) ;
 *   - réservation atomique avant envoi ; réessais à délai croissant (30 au plus), puis « failed » ;
 *     une réservation orpheline (arrêt pendant l'envoi) est reprise après 10 min ;
 *   - mise en service : `since` = premier passage. Les saisons closes/ouvertes AVANT ne génèrent
 *     aucun e-mail (pas de rattrapage de 48 saisons au déploiement).
 *
 * Transport (aucun secret dans le code, les tickets ni le journal) : le fichier SMTP EXISTANT déjà
 * utilisé pour les e-mails administrateur (PlugAdmin / DIGORCH : HOST, PORT, USERNAME, PASSWORD,
 * FROM, TO, SMTPS), lu sur place à chaque envoi, jamais copié ni affiché. Le destinataire est son TO.
 * Actif seulement en production sur la base réelle (`dig.sqlite`) : un serveur de test ou une copie
 * de la base ne peut jamais envoyer. Variables :
 *   DIG_SEASON_MAIL=0           arrêt complet (aucune mise en file, aucun envoi)
 *   SEASON_MAIL_TRANSPORT       auto (défaut) | off | file (tests, refusé en production)
 *   SEASON_MAIL_SMTP_ENV        chemin du fichier SMTP (défaut ~/.config/plugadmin/smtp.env)
 *   SEASON_MAIL_OUTBOX_DIR      dossier des messages en mode file
 */

'use strict';

const fs   = require('fs');
const os   = require('os');
const path = require('path');
const db   = require('./db');
const cal  = require('./seasonCalendar');
const sharedSmtp = require('./sharedSmtp');
const { assertRealMailAllowed } = require('./testMailGuard');
const { sharedSmtpPath } = sharedSmtp;

const conn = () => db.getDb();

const MAX_ATTEMPTS = 30;
const STALE_CLAIM_MS = 10 * 60_000;
const TEST_MIN_INTERVAL_MS = 5 * 60_000;
const BACKOFF_MIN = [1, 2, 5, 10, 15, 30, 60];
const KINDS = ['start', 'end', 'test'];

const enabled = (env = process.env) => env.DIG_SEASON_MAIL !== '0';

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init(c = conn()) {
  c.exec(`
    CREATE TABLE IF NOT EXISTS season_mail_outbox (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      dedupe_key       TEXT    NOT NULL UNIQUE,
      kind             TEXT    NOT NULL,
      season_id        INTEGER,
      status           TEXT    NOT NULL DEFAULT 'pending',
      subject          TEXT    NOT NULL,
      body_text        TEXT    NOT NULL,
      body_html        TEXT,
      attachment_name  TEXT,
      attachment       TEXT,
      players_included INTEGER,
      snapshot_hash    TEXT,
      attempts         INTEGER NOT NULL DEFAULT 0,
      next_try_at      TEXT,
      claimed_at       TEXT,
      sent_at          TEXT,
      smtp_response    TEXT,
      message_id       TEXT,
      last_error       TEXT,
      created_at       TEXT    NOT NULL,
      updated_at       TEXT    NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_season_mail_status ON season_mail_outbox (status, next_try_at);
    CREATE TABLE IF NOT EXISTS season_mail_meta (
      key        TEXT PRIMARY KEY,
      value      TEXT,
      updated_at TEXT NOT NULL
    );
  `);
}

const nowUtc = (now = new Date()) => cal.fmtUtc(now);
const local  = v => { const d = v instanceof Date ? v : cal.parseUtc(v); return d ? cal.fmtLocal(d) : '—'; };
const localShort = v => { const d = v instanceof Date ? v : cal.parseUtc(v); return d ? cal.fmtLocal(d).replace(/:\d\d \(/, ' (') : '—'; };

function meta(key) {
  return conn().prepare('SELECT value FROM season_mail_meta WHERE key = ?').get(key)?.value ?? null;
}
function setMeta(key, value, now = new Date()) {
  conn().prepare(`INSERT INTO season_mail_meta (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(key, value, nowUtc(now));
}

/** Instant de mise en service (premier passage) : rien n'est envoyé pour les saisons antérieures. */
function since(now = new Date()) {
  let v = meta('since');
  if (!v) {
    conn().prepare('INSERT OR IGNORE INTO season_mail_meta (key, value, updated_at) VALUES (?, ?, ?)').run('since', nowUtc(now), nowUtc(now));
    v = meta('since');
    console.log(`[season-mail] mise en service : e-mails pour les saisons ouvertes ou closes à partir de ${v} UTC (${local(v)})`);
  }
  return v;
}

// ── Transport ────────────────────────────────────────────────────────────────────

function defaultSmtpEnvPath(env = process.env) {
  return sharedSmtpPath(env, 'SEASON_MAIL_SMTP_ENV');
}

/** Lit le fichier SMTP existant (valeurs jamais renvoyées hors du transport) — server/sharedSmtp.js (#43). */
const readSmtpEnv = file => sharedSmtp.readSmtpEnv(file);

/** Adresse masquée pour l'affichage admin (« l***@g***.com »). */
function maskAddress(addr) {
  const m = /<?([^<>\s@]+)@([^<>\s@]+)>?\s*$/.exec(String(addr || ''));
  if (!m) return null;
  const [dom, ...tld] = m[2].split('.');
  return `${m[1][0]}***@${dom[0]}***.${tld.join('.') || '?'}`;
}

/** Résumé d'erreur SMTP sans texte libre du serveur (qui peut citer l'identifiant). */
function errorSummary(err) {
  const parts = [];
  if (err?.code) parts.push(String(err.code).replace(/[^A-Z0-9_]/gi, ''));
  if (err?.responseCode) parts.push(String(err.responseCode).replace(/\D/g, ''));
  if (err?.code === 'ECONFIG') return String(err.message).slice(0, 120);
  return parts.length ? parts.join(' ') : 'erreur inconnue';
}

/**
 * Transport effectif. { mode, available, reason, send(msg) → { response, messageId, accepted } }.
 * `auto` : fichier SMTP existant, seulement en production sur la base réelle.
 */
function resolveTransport(env = process.env) {
  const off = reason => ({ mode: 'off', available: false, reason, recipient: null, send: async () => { throw new Error(reason); } });
  if (!enabled(env)) return off('désactivé (DIG_SEASON_MAIL=0)');
  const mode = (env.SEASON_MAIL_TRANSPORT || 'auto').trim().toLowerCase();
  if (mode === 'off') return off('désactivé (SEASON_MAIL_TRANSPORT=off)');
  if (mode === 'file') {
    if (env.NODE_ENV === 'production') return off('mode file refusé en production');
    const dir = (env.SEASON_MAIL_OUTBOX_DIR || '').trim();
    if (!dir) return off('SEASON_MAIL_OUTBOX_DIR manquant');
    let n = 0;
    return {
      mode: 'file', available: true, reason: null, recipient: 'admin@test.invalid',
      send: async msg => {
        fs.mkdirSync(dir, { recursive: true });
        const name = `${Date.now()}-${process.pid}-${++n}.json`;
        const tmp = path.join(dir, `.${name}.tmp`);
        fs.writeFileSync(tmp, JSON.stringify({ ...msg, to: 'admin@test.invalid', from: 'dig@test.invalid' }));
        fs.renameSync(tmp, path.join(dir, name));
        return { response: '250 file', messageId: name, accepted: 1 };
      },
    };
  }
  if (mode !== 'auto' && mode !== 'smtp-env') return off(`SEASON_MAIL_TRANSPORT=${mode} inconnu`);
  const realDb = (env.DB_FILE || 'dig.sqlite') === 'dig.sqlite';
  if (mode === 'auto' && !(env.NODE_ENV === 'production' && realDb)) {
    return off('serveur hors production ou base de test : aucun envoi réel');
  }
  const file = defaultSmtpEnvPath(env);
  let recipient = null;
  let reason = null;
  try { recipient = maskAddress(readSmtpEnv(file).TO); }
  catch (err) { reason = err.code === 'ENOENT' ? 'fichier SMTP administrateur absent' : err.code === 'EACCES' ? 'fichier SMTP administrateur illisible' : errorSummary(err); }
  return {
    mode: 'smtp-env', available: !reason, reason, recipient,
    send: async msg => {
      const cfg = readSmtpEnv(file);          // relu à chaque envoi : une rotation du mot de passe s'applique seule
      assertRealMailAllowed(cfg.HOST, env);   // #190 : jamais le SMTP administrateur réel depuis un test
      const nodemailer = require('nodemailer');
      const port = parseInt(cfg.PORT, 10) || 465;
      const transport = nodemailer.createTransport({
        host: cfg.HOST, port, secure: port !== 587 && port !== 25,   // même transport que l'existant (SMTPS)
        auth: { user: cfg.USERNAME, pass: cfg.PASSWORD },
        disableFileAccess: true, disableUrlAccess: true,
        connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
      });
      try {
        const info = await transport.sendMail({ from: cfg.FROM, to: cfg.TO, ...msg });
        if (!info.accepted?.length) throw Object.assign(new Error('destinataire refusé'), { code: 'EREFUSED' });
        return { response: String(info.response || '').replace(/[^\x20-\x7e]/g, '').slice(0, 120), messageId: info.messageId ?? null, accepted: info.accepted.length };
      } finally { transport.close(); }
    },
  };
}

let _transport = null;
const transport = () => (_transport ??= resolveTransport());
/** Tests : transport injecté (ou null pour revenir au transport résolu). */
function _setTransport(t) { _transport = t; }

// ── Rendu ────────────────────────────────────────────────────────────────────────

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csvCell = v => { const s = String(v ?? ''); return /[",;\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
const num = n => (n == null ? '—' : Number(n).toLocaleString('fr-BE').replace(/ | /g, ' '));

function baseUrl(env = process.env) {
  return require('./mailer').resolvePublicBaseUrl(env);
}

function _theme(seasonId) {
  try {
    const t = require('./seasonThemes').themeForSeason(seasonId);
    return t ? { name: t.names?.fr ?? null, icon: t.icon ?? '' } : null;
  } catch (_) { return null; }
}

function seasonTitle(season) {
  const t = _theme(season.id);
  return t?.name ? `${season.name} « ${t.icon ? `${t.icon} ` : ''}${t.name} »` : season.name;
}

const EXCLUSION = { account_deleted: 'compte supprimé', no_validated_blocks: 'aucun bloc manuel validé par le serveur' };

/**
 * Lignes du classement : snapshot figé (fin réelle) ou calcul identique en lecture seule (aperçu TEST).
 * @returns {{ rows, snapshot, live }}
 */
function standingsRows(seasonId, { live = false } = {}) {
  const standings = require('./standings');
  const leagueMap = Object.fromEntries(db.getAllLeagues().map(l => [l.id, l]));
  let raw, snap = null;
  if (live) {
    raw = standings.computeStandings(db.getSeasonParticipantsRanked(seasonId));
  } else {
    snap = standings.getSnapshot(seasonId);
    if (!snap) return null;
    raw = conn().prepare('SELECT * FROM season_standings WHERE season_id = ? ORDER BY position').all(seasonId);
  }
  const ids = [...new Set(raw.map(r => r.user_id))];
  const names = new Map(ids.length
    ? conn().prepare(`SELECT id, username FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids).map(u => [u.id, u.username])
    : []);
  const rows = raw.map(r => {
    const lg = r.league_id ? leagueMap[r.league_id] : null;
    return {
      position: r.position, rank: r.rank, rankInLeague: r.rank_in_league, userId: r.user_id,
      username: names.get(r.user_id) ?? '(compte supprimé)',
      league: lg ? `${lg.icon ?? ''} ${lg.name}`.trim() : '—',
      blocks: Math.min(r.effective_manual_blocks ?? 0, r.manual_blocks ?? 0),
      reachedAt: r.manual_blocks_reached_at ?? null,
      depth: r.max_depth ?? 0,
      eligible: !!r.eligible,
      exclusion: r.exclusion_reason ? (EXCLUSION[r.exclusion_reason] ?? r.exclusion_reason) : null,
    };
  });
  // Départage affiché seulement quand il a servi : même total de blocs qu'un voisin classé
  const counts = new Map();
  for (const r of rows) if (r.eligible) counts.set(r.blocks, (counts.get(r.blocks) ?? 0) + 1);
  for (const r of rows) r.tie = r.eligible && counts.get(r.blocks) > 1;
  return { rows, snapshot: snap, live };
}

/** Comptes existants à la fin de la saison et absents du classement (aucun rang attribué). */
function nonParticipants(seasonId, rows, endAt) {
  const inRanking = new Set(rows.map(r => r.userId));
  const users = conn().prepare('SELECT id, username, created_at FROM users WHERE created_at <= ? ORDER BY username').all(endAt);
  const sr = new Map(conn().prepare('SELECT user_id, manual_blocks, auto_blocks, is_active FROM season_rankings WHERE season_id = ?')
    .all(seasonId).map(r => [r.user_id, r]));
  return users.filter(u => !inRanking.has(u.id)).map(u => {
    const r = sr.get(u.id);
    const why = !r ? 'aucune activité enregistrée cette saison'
      : r.manual_blocks > 0 ? 'blocs manuels non retenus (inactif)'
        : r.auto_blocks > 0 ? 'Auto-Dig seulement (exclu du classement)' : 'aucun bloc manuel';
    return { username: u.username, why };
  });
}

function _promotions(season) {
  let cfg = {};
  try { cfg = JSON.parse(season.config || '{}'); } catch (_) { /* rapport illisible */ }
  const lines = (cfg.report ?? []).map(r => r.skipped
    ? `${r.leagueName} : ${r.activePlayers} joueur(s) actif(s), pas de promotion (${r.reason === 'not_enough_players' ? 'pas assez de joueurs' : r.reason === 'promotion_pause' ? 'promotions suspendues pour cette clôture, chacun reste dans sa ligue (#98)' : r.reason === 'single_league' ? 'ligue unique de la bêta, promotions suspendues (#152)' : r.reason})`
    : `${r.leagueName} → ${r.nextLeagueName} : ${r.promoted}/${r.activePlayers} promu(s)${r.promotedUsers?.length ? ` (${r.promotedUsers.map(u => u.username).filter(Boolean).join(', ')})` : ''}`);
  const sl = cfg.singleLeague;
  if (sl) {
    const moved = sl.moved ?? [];
    lines.push(`Ligue unique (#152) : tous les comptes commencent la saison suivante en ${sl.baseLeagueName ?? 'ligue de base'}`
      + (moved.length ? ` — ${moved.length} compte(s) regroupé(s) (${moved.map(m => `${m.username} ← ${m.fromLeagueName ?? 'sans ligue'}`).join(', ')})` : ' — aucun compte à déplacer'));
  }
  return lines;
}

const STYLE_TABLE = 'border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px';
const STYLE_TH = 'border:1px solid #bbb;background:#f0e6d2;padding:4px 6px;text-align:left';
const STYLE_TD = 'border:1px solid #ccc;padding:4px 6px';

/**
 * E-mail de fin : classement intégral. `live` = aperçu TEST de la saison active (non figé).
 * @returns {object|null} null si la saison n'est pas figée (fin réelle)
 */
function buildEndMail(seasonId, { live = false, test = false, now = new Date() } = {}) {
  const season = db.getSeasonById(seasonId);
  if (!season) return null;
  const st = standingsRows(seasonId, { live });
  if (!st) return null;
  const { rows, snapshot } = st;
  const ranked = rows.filter(r => r.eligible);
  const excluded = rows.filter(r => !r.eligible);
  const endAt = live ? nowUtc(now) : season.end_at;
  const absent = nonParticipants(seasonId, rows, endAt);
  const title = seasonTitle(season);
  const promotions = live ? [] : _promotions(season);
  const totalBlocks = ranked.reduce((s, r) => s + r.blocks, 0);
  const prefix = test ? '[TEST - pas la clôture] ' : '';
  const subject = `${prefix}[DIG!] Fin de saison — ${title} — classement intégral (${ranked.length} joueur${ranked.length > 1 ? 's' : ''} classé${ranked.length > 1 ? 's' : ''})`;

  const head = [
    test ? '*** TEST — CE N\'EST PAS LA CLÔTURE. Classement PROVISOIRE calculé en direct (non figé), pour vérifier le format et la réception. Merci de confirmer seulement la réception. ***' : null,
    `Saison : ${title}`,
    `Période : du ${local(season.start_at)} au ${local(season.end_at)} (heure de Bruxelles)`,
    live ? `Calculé le : ${local(now)} (saison encore en cours)` : `Clôturée le : ${local(season.closed_at)} · classement figé le ${local(snapshot.created_at)}`,
    'Critère officiel (#73) : blocs détruits MANUELLEMENT et validés par le serveur. Auto-Dig exclu. Départage : premier à avoir atteint ce total. La profondeur est donnée pour information, sans effet sur le rang.',
    `Joueurs classés : ${ranked.length} · participants non classés : ${excluded.length} · comptes sans participation : ${absent.length} · blocs manuels validés (total) : ${num(totalBlocks)}`,
    snapshot ? `Snapshot serveur : ${snapshot.algorithm}, empreinte ${snapshot.snapshot_hash.slice(0, 16)}…, ${snapshot.participants} ligne(s)` : 'Snapshot serveur : aucun (aperçu en direct)',
  ].filter(Boolean);

  const cols = ['Rang', 'Pseudo', 'Blocs manuels validés', 'Ligue', 'Rang en ligue', 'Départage (total atteint le)', 'Profondeur (info)'];
  const line = r => [r.rank ?? '—', r.username, num(r.blocks), r.league, r.rankInLeague ?? '—', r.tie ? localShort(r.reachedAt) : '', num(r.depth)];

  const text = [
    ...head, '',
    `CLASSEMENT INTÉGRAL (${ranked.length})`,
    ranked.length ? ranked.map(r => `${String(r.rank).padStart(4)}. ${r.username} — ${num(r.blocks)} bloc(s) — ${r.league}${r.rankInLeague ? ` #${r.rankInLeague}` : ''}${r.tie ? ` — départage : ${localShort(r.reachedAt)}` : ''} — profondeur ${num(r.depth)}`).join('\n') : '  (aucun joueur classé)',
    ...(excluded.length ? ['', `PARTICIPANTS NON CLASSÉS (${excluded.length}, sans rang)`, ...excluded.map(r => `  - ${r.username} — ${num(r.blocks)} bloc(s) — motif : ${r.exclusion}`)] : []),
    '', `COMPTES SANS PARTICIPATION (${absent.length}, sans rang)`,
    absent.length ? absent.map(a => `  - ${a.username} — ${a.why}`).join('\n') : '  (aucun)',
    ...(promotions.length ? ['', 'PROMOTIONS DE LIGUE À LA CLÔTURE', ...promotions.map(p => `  - ${p}`)] : []),
    '', 'Le fichier CSV joint contient les mêmes lignes.', '— DIG! (e-mail automatique, #94)',
  ].join('\n');

  const table = (title2, head2, body) => `<h3 style="font-family:Arial,sans-serif">${esc(title2)}</h3>`
    + `<table style="${STYLE_TABLE}"><thead><tr>${head2.map(h => `<th style="${STYLE_TH}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px;color:#222">`
    + (test ? '<p style="background:#ffe08a;padding:8px;font-weight:bold">TEST — ce n\'est pas la clôture. Classement PROVISOIRE calculé en direct (non figé). Merci de confirmer seulement la réception.</p>' : '')
    + `<h2>Fin de saison — ${esc(title)}</h2>`
    + head.slice(test ? 1 : 0).map(h => `<p style="margin:2px 0">${esc(h)}</p>`).join('')
    + table(`Classement intégral (${ranked.length})`, cols, ranked.length
      ? ranked.map(r => `<tr>${line(r).map((v, i) => `<td style="${STYLE_TD}${i === 2 || i === 6 ? ';text-align:right' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${cols.length}" style="${STYLE_TD}">Aucun joueur classé.</td></tr>`)
    + (excluded.length ? table(`Participants non classés (${excluded.length}, sans rang)`, ['Pseudo', 'Blocs', 'Motif'],
      excluded.map(r => `<tr><td style="${STYLE_TD}">${esc(r.username)}</td><td style="${STYLE_TD}">${esc(num(r.blocks))}</td><td style="${STYLE_TD}">${esc(r.exclusion)}</td></tr>`).join('')) : '')
    + table(`Comptes sans participation (${absent.length}, sans rang)`, ['Pseudo', 'Situation'], absent.length
      ? absent.map(a => `<tr><td style="${STYLE_TD}">${esc(a.username)}</td><td style="${STYLE_TD}">${esc(a.why)}</td></tr>`).join('')
      : `<tr><td colspan="2" style="${STYLE_TD}">Aucun.</td></tr>`)
    + (promotions.length ? `<h3>Promotions de ligue à la clôture</h3><ul>${promotions.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '')
    + '<p style="color:#666">Le fichier CSV joint contient les mêmes lignes. — DIG! (e-mail automatique, #94)</p></body></html>';

  const csv = '﻿' + [
    ['statut', 'rang', 'pseudo', 'blocs_manuels_valides', 'ligue', 'rang_en_ligue', 'total_atteint_le_utc', 'profondeur_info', 'motif'].join(';'),
    ...ranked.map(r => ['classé', r.rank, r.username, r.blocks, r.league, r.rankInLeague ?? '', r.reachedAt ?? '', r.depth, ''].map(csvCell).join(';')),
    ...excluded.map(r => ['non classé', '', r.username, r.blocks, r.league, '', r.reachedAt ?? '', r.depth, r.exclusion].map(csvCell).join(';')),
    ...absent.map(a => ['sans participation', '', a.username, 0, '', '', '', '', a.why].map(csvCell).join(';')),
  ].join('\r\n') + '\r\n';

  return {
    kind: 'end', seasonId, subject, text, html,
    attachmentName: `dig-classement-${season.name.replace(/[^A-Za-z0-9-]+/g, '-')}${test ? '-TEST' : ''}.csv`, attachment: csv,
    playersIncluded: rows.length + absent.length, ranked: ranked.length, excluded: excluded.length, absent: absent.length,
    snapshotHash: snapshot?.snapshot_hash ?? null,
  };
}

/** État de la collection de la semaine d'une saison (catalogue publié, lecture seule). */
function collectionState(season, now = new Date()) {
  const themes = require('./seasonThemes');
  const catalog = require('./collectionCatalog');
  let row = null;
  try { row = themes.preparationCalendar(now, { weeks: 1 }).find(w => w.seasonId === season.id) ?? null; }
  catch (err) { console.warn(`[season-mail] calendrier : ${err.message}`); }
  const target = catalog.WEEK_ITEMS_MAX ?? 7;
  const s = row?.series ?? null;
  if (!s) return { state: 'none', target, items: [], missing: [], series: null, alert: row?.alert?.text ?? null };
  const pub = catalog.getPublished();
  const draft = catalog.getDraft();
  const src = s.published ? pub : draft;
  const items = (src?.items ?? []).filter(i => i.seriesId === s.id && i.active !== false).map(i => ({
    name: i.names?.fr ?? i.id, icon: i.icon ?? '', rarity: i.rarity ?? '', image: !!i.image, drop: !!i.dropEnabled,
  }));
  let toGenerate = null;
  try { toGenerate = require('./iconStudio').seriesPlan(s.id).todo; } catch (_) { /* atelier indisponible */ }
  return {
    state: row.state, target, series: { id: s.id, name: s.names?.fr ?? s.id, icon: s.icon ?? '', published: s.published },
    findable: s.findable, items, missing: items.filter(i => !i.image), toGenerate, alert: row.alert?.text ?? null,
  };
}

const STATE_LABEL = {
  ready: 'PUBLIÉE et active (7/7 trouvables)', partial: 'publiée mais incomplète',
  draft: 'NON publiée (brouillon) : aucun objet trouvable', none: 'AUCUNE collection pour cette semaine',
};

/** E-mail de début : saison activée, collection, rappel des images. */
function buildStartMail(seasonId, { test = false, now = new Date() } = {}) {
  const season = db.getSeasonById(seasonId);
  if (!season) return null;
  const title = seasonTitle(season);
  const col = collectionState(season, now);
  const url = baseUrl();
  const iconsLink = `${url}/admin/#icons`;
  const colLink = `${url}/admin/#collections`;
  const prefix = test ? '[TEST - pas la clôture] ' : '';
  const nMissing = col.missing.length;
  const subject = `${prefix}[DIG!] Début de saison — ${title}${nMissing ? ` — ${nMissing} image${nMissing > 1 ? 's' : ''} à générer` : ''}`;
  const lines = [
    test ? '*** TEST — CE N\'EST PAS LA CLÔTURE NI UN VRAI DÉBUT DE SAISON. Aperçu du format, sur la saison en cours. Merci de confirmer seulement la réception. ***' : null,
    `La nouvelle saison a commencé : ${title}.`,
    `Période : du ${local(season.start_at)} au ${local(season.end_at)} (heure de Bruxelles)`,
    col.series
      ? `Collection de la semaine : ${col.series.icon} ${col.series.name} — ${STATE_LABEL[col.state] ?? col.state} — ${col.findable ?? 0}/${col.target} objets trouvables, ${col.items.length - nMissing}/${col.items.length} avec image définitive`
      : `Collection de la semaine : ${STATE_LABEL.none}${col.alert ? ` (${col.alert})` : ''}`,
    col.series ? 'Sans image, les objets restent trouvables avec leur emoji (#39/#48) : la génération des images n\'est pas un préalable.' : null,
    nMissing ? `À FAIRE : générer ${nMissing} image${nMissing > 1 ? 's' : ''}${col.toGenerate != null ? ` (atelier : ${col.toGenerate} à générer)` : ''} → ${iconsLink}` : (col.series ? 'Toutes les images sont présentes : rien à générer.' : null),
  ].filter(Boolean);
  const text = [
    ...lines, '',
    ...(col.items.length ? ['OBJETS DE LA COLLECTION', ...col.items.map(i => `  - ${i.icon} ${i.name} (${i.rarity || '?'}) — ${i.image ? 'image OK' : 'IMAGE À GÉNÉRER'}${i.drop ? '' : ' — non trouvable'}`), ''] : []),
    `Atelier d'images : ${iconsLink}`, `Collections : ${colLink}`, '', '— DIG! (e-mail automatique, #94)',
  ].join('\n');
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px;color:#222">`
    + (test ? '<p style="background:#ffe08a;padding:8px;font-weight:bold">TEST — ce n\'est ni la clôture ni un vrai début de saison. Merci de confirmer seulement la réception.</p>' : '')
    + `<h2>Début de saison — ${esc(title)}</h2>`
    + lines.slice(test ? 1 : 0).map(l => `<p style="margin:4px 0${/^À FAIRE/.test(l) ? ';font-weight:bold;color:#a33' : ''}">${esc(l)}</p>`).join('')
    + (col.items.length ? `<table style="${STYLE_TABLE}"><thead><tr>${['', 'Objet', 'Rareté', 'Image', 'Trouvable'].map(h => `<th style="${STYLE_TH}">${h}</th>`).join('')}</tr></thead><tbody>`
      + col.items.map(i => `<tr><td style="${STYLE_TD}">${esc(i.icon)}</td><td style="${STYLE_TD}">${esc(i.name)}</td><td style="${STYLE_TD}">${esc(i.rarity)}</td>`
        + `<td style="${STYLE_TD}${i.image ? '' : ';color:#a33;font-weight:bold'}">${i.image ? 'OK' : 'à générer'}</td><td style="${STYLE_TD}">${i.drop ? 'oui' : 'non'}</td></tr>`).join('')
      + '</tbody></table>' : '')
    + `<p><a href="${esc(iconsLink)}">Ouvrir l'atelier d'images</a> · <a href="${esc(colLink)}">Collections</a></p>`
    + '<p style="color:#666">— DIG! (e-mail automatique, #94)</p></body></html>';
  return { kind: 'start', seasonId, subject, text, html, playersIncluded: null, collection: { state: col.state, items: col.items.length, missing: nMissing } };
}

// ── File d'envoi ─────────────────────────────────────────────────────────────────

function enqueue(key, mail, now = new Date()) {
  const r = conn().prepare(`INSERT OR IGNORE INTO season_mail_outbox
    (dedupe_key, kind, season_id, status, subject, body_text, body_html, attachment_name, attachment, players_included,
     snapshot_hash, next_try_at, created_at, updated_at)
    VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(key, mail.kind, mail.seasonId ?? null, mail.subject, mail.text, mail.html ?? null, mail.attachmentName ?? null,
      mail.attachment ?? null, mail.playersIncluded ?? null, mail.snapshotHash ?? null, nowUtc(now), nowUtc(now), nowUtc(now));
  if (r.changes) console.log(`[season-mail] en file : ${key} — « ${mail.subject.slice(0, 120)} »${mail.playersIncluded != null ? ` (${mail.playersIncluded} compte(s) inclus)` : ''}`);
  return r.changes === 1;
}

/** Met en file les e-mails dus (idempotent). Renvoie les clés ajoutées. */
function enqueueDue(now = new Date()) {
  const from = since(now);
  const added = [];
  // Fin : saisons closes après la mise en service ET figées (snapshot immuable)
  const closed = conn().prepare(`SELECT s.id FROM seasons s JOIN season_snapshots p ON p.season_id = s.id
    LEFT JOIN season_mail_outbox o ON o.dedupe_key = 'end:' || s.id
    WHERE s.status IN ('closed', 'archived') AND s.closed_at IS NOT NULL AND s.closed_at >= ? AND o.id IS NULL
    ORDER BY s.end_at, s.id`).all(from);
  for (const { id } of closed) {
    try { const m = buildEndMail(id, { now }); if (m && enqueue(`end:${id}`, m, now)) added.push(`end:${id}`); }
    catch (err) { console.error(`[season-mail] e-mail de fin de la saison ${id} non préparé : ${err.message}`); }
  }
  // Début : saison active ouverte après la mise en service (jamais avant son début réel)
  const active = db.getActiveSeason();
  const start = active ? cal.parseUtc(active.start_at) : null;
  if (active && start && start <= now && active.start_at >= from
      && !conn().prepare('SELECT 1 FROM season_mail_outbox WHERE dedupe_key = ?').get(`start:${active.id}`)) {
    try { const m = buildStartMail(active.id, { now }); if (m && enqueue(`start:${active.id}`, m, now)) added.push(`start:${active.id}`); }
    catch (err) { console.error(`[season-mail] e-mail de début de la saison ${active.id} non préparé : ${err.message}`); }
  }
  return added;
}

/** E-mail de TEST (admin ou script) : aperçu fin + début de la saison active, marqué TEST. */
function enqueueTest(now = new Date(), { force = false } = {}) {
  const last = conn().prepare("SELECT created_at FROM season_mail_outbox WHERE kind = 'test' ORDER BY id DESC LIMIT 1").get();
  if (!force && last && now.getTime() - cal.parseUtc(last.created_at).getTime() < TEST_MIN_INTERVAL_MS) {
    throw Object.assign(new Error('Un e-mail de test a déjà été demandé il y a moins de 5 minutes.'), { status: 429 });
  }
  const active = db.getActiveSeason();
  if (!active) throw Object.assign(new Error('Aucune saison active.'), { status: 409 });
  const end = buildEndMail(active.id, { live: true, test: true, now });
  const st = buildStartMail(active.id, { test: true, now });
  const mail = {
    kind: 'test', seasonId: active.id, subject: end.subject,
    text: `${end.text}\n\n==================== APERÇU DE L'E-MAIL DE DÉBUT ====================\n${st.subject}\n\n${st.text}`,
    html: end.html.replace('</body></html>', `<hr><h2>Aperçu de l'e-mail de début</h2><p><b>${esc(st.subject)}</b></p>${st.html.replace(/^.*?<body[^>]*>/s, '').replace('</body></html>', '')}</body></html>`),
    attachmentName: end.attachmentName, attachment: end.attachment, playersIncluded: end.playersIncluded,
  };
  const key = `test:${now.getTime()}`;
  enqueue(key, mail, now);
  return key;
}

function _backoff(attempts) {
  return BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60_000;
}

let _flushing = null;

/** Envoie ce qui est dû (une passe à la fois). Ne lève jamais. */
function flush(now = new Date()) {
  if (_flushing) return _flushing;
  _flushing = (async () => {
    const t = transport();
    const c = conn();
    // Réservations orphelines (arrêt pendant un envoi) : reprises
    c.prepare(`UPDATE season_mail_outbox SET status = 'pending', claimed_at = NULL, updated_at = ?
      WHERE status = 'sending' AND claimed_at < ?`).run(nowUtc(now), nowUtc(new Date(now.getTime() - STALE_CLAIM_MS)));
    if (!t.available) return { sent: 0, reason: t.reason };
    const due = c.prepare(`SELECT id FROM season_mail_outbox WHERE status = 'pending' AND attempts < ?
      AND (next_try_at IS NULL OR next_try_at <= ?) ORDER BY id`).all(MAX_ATTEMPTS, nowUtc(now));
    let sent = 0;
    for (const { id } of due) {
      const claim = c.prepare(`UPDATE season_mail_outbox SET status = 'sending', claimed_at = ?, attempts = attempts + 1, updated_at = ?
        WHERE id = ? AND status = 'pending'`).run(nowUtc(), nowUtc(), id);
      if (claim.changes !== 1) continue;
      const row = c.prepare('SELECT * FROM season_mail_outbox WHERE id = ?').get(id);
      try {
        const msg = { subject: row.subject, text: row.body_text };
        if (row.body_html) msg.html = row.body_html;
        if (row.attachment_name) msg.attachments = [{ filename: row.attachment_name, content: row.attachment, contentType: 'text/csv; charset=utf-8' }];
        const info = await t.send(msg);
        c.prepare(`UPDATE season_mail_outbox SET status = 'sent', sent_at = ?, smtp_response = ?, message_id = ?, last_error = NULL,
          claimed_at = NULL, updated_at = ? WHERE id = ?`).run(nowUtc(), info.response ?? null, info.messageId ?? null, nowUtc(), id);
        console.log(`[season-mail] ENVOYÉ ${row.dedupe_key} (essai ${row.attempts}) : ${info.response ?? 'ok'}`);
        sent++;
      } catch (err) {
        const final = row.attempts >= MAX_ATTEMPTS;
        const summary = errorSummary(err);
        c.prepare(`UPDATE season_mail_outbox SET status = ?, last_error = ?, next_try_at = ?, claimed_at = NULL, updated_at = ? WHERE id = ?`)
          .run(final ? 'failed' : 'pending', summary, nowUtc(new Date(Date.now() + _backoff(row.attempts))), nowUtc(), id);
        console.error(`[season-mail] ÉCHEC ${row.dedupe_key} (essai ${row.attempts}/${MAX_ATTEMPTS}) : ${summary}${final ? ' — abandon (réessai possible depuis l\'admin)' : ''}`);
      }
    }
    return { sent };
  })().catch(err => { console.error(`[season-mail] file : ${err.message}`); return { sent: 0, error: err.message }; })
    .finally(() => { _flushing = null; });
  return _flushing;
}

/** Passe du planificateur : mise en file puis envoi asynchrone. Ne lève jamais. */
function tick(now = new Date()) {
  if (!enabled()) return;
  try { init(); enqueueDue(now); }
  catch (err) { console.error(`[season-mail] mise en file : ${err.message}`); }
  flush(now);
}

// ── Admin ────────────────────────────────────────────────────────────────────────

function adminView() {
  const t = transport();
  const rows = conn().prepare(`SELECT id, dedupe_key, kind, season_id, status, subject, players_included, snapshot_hash, attempts,
    next_try_at, sent_at, smtp_response, last_error, created_at, updated_at FROM season_mail_outbox ORDER BY id DESC LIMIT 60`).all();
  const names = new Map(conn().prepare('SELECT id, name FROM seasons').all().map(s => [s.id, s.name]));
  return {
    enabled: enabled(),
    transport: { mode: t.mode, available: t.available, reason: t.reason, recipient: t.recipient },
    since: meta('since'),
    mails: rows.map(r => ({
      id: r.id, key: r.dedupe_key, kind: r.kind, seasonId: r.season_id, seasonName: names.get(r.season_id) ?? null,
      status: r.status, subject: r.subject, playersIncluded: r.players_included,
      snapshotHash: r.snapshot_hash ? r.snapshot_hash.slice(0, 16) : null, attempts: r.attempts,
      nextTryAt: r.status === 'pending' ? r.next_try_at : null, sentAt: r.sent_at, smtpResponse: r.smtp_response,
      lastError: r.last_error, createdAt: r.created_at, createdLocal: local(r.created_at), sentLocal: r.sent_at ? local(r.sent_at) : null,
    })),
  };
}

/** Réessai manuel d'un e-mail abandonné ou en attente (jamais d'un e-mail envoyé). */
function retry(id, now = new Date()) {
  const r = conn().prepare(`UPDATE season_mail_outbox SET status = 'pending', attempts = 0, next_try_at = ?, updated_at = ?
    WHERE id = ? AND status IN ('failed', 'pending')`).run(nowUtc(now), nowUtc(now), id);
  if (r.changes !== 1) throw Object.assign(new Error('E-mail introuvable ou déjà envoyé.'), { status: 409 });
  flush(now);
  return true;
}

module.exports = {
  KINDS, MAX_ATTEMPTS, init, tick, enqueueDue, enqueueTest, flush, retry, adminView, since,
  buildEndMail, buildStartMail, collectionState, standingsRows, resolveTransport, readSmtpEnv, maskAddress, errorSummary,
  _setTransport,
};
