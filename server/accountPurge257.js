/**
 * DIG! — purge définitive de deux comptes de test (#257, GO écrit du propriétaire du 29/12/2026).
 *
 * Intervention de production à usage unique, limitée à deux identités : ce n'est PAS un contournement général des
 * verrous de playerAdmin.js (#90), qui restent inchangés pour tous les autres comptes. Appliquée au démarrage, une
 * transaction par compte (tout ou rien), consignée dans `admin_config_decisions` : jamais rejouée.
 *
 * Identité : pseudo exact ET empreinte de (identifiant | pseudo | date d'inscription). Un compte recréé plus tard sous
 * le même pseudo a une autre empreinte : il n'est jamais touché, même si une ancienne sauvegarde est restaurée.
 *
 * Effacé : tout ce qui appartient au compte, journaux personnels compris. Conservé, sans pseudo ni adresse, sous
 * l'ancien numéro interne (jamais réattribué) : la ligne du classement figé, l'attribution de points de cette saison et
 * son mouvement de registre — les changer casserait l'empreinte chaînée (#29) et les contrôles (#33) des autres joueurs.
 * Refus (rien n'est modifié) si le compte porte un paiement, un gain, un lien avec un tiers ou une référence inconnue.
 */

'use strict';

const crypto = require('crypto');
const db = require('./db');

const conn = () => db.getDb();
const ANON = 'compte supprimé';

const TARGETS = [
  { id: 'issue257-purge-1-2026-12-29', username: 'testeur', identity: 'ec2ba4caf1b88092b3a6285f249c32caf0a33d5142b19a528c3044fdbddd6835' },
  { id: 'issue257-purge-2-2026-12-29', username: 'test10', identity: '86893fc94b38fa4906dc25f38a69a5d3614a0602b3d98e28be112304cbff7572' },
];

/** Lignes gardées telles quelles (identifiant orphelin) : nécessaires aux classements figés des autres joueurs. */
const KEEP = { season_standings: '1', reward_point_awards: '1', reward_point_ledger: "kind = 'season_award'" };
/** Une seule ligne ici et la purge est refusée : paiement, gain, ou donnée partagée avec un autre joueur. */
const REFUSE = /^(fragment_pack_orders|contest_winners|x_reward_claims|x_link_history|discord_link_history|discord_link_rewards|vip_|referral|company|companies|pvp_|souvenir_trade|monument_)/;
/** Tables traitées à part (colonne d'appartenance différente ou texte à rendre anonyme). */
const OWNED = { creatures: ['owner_id', 'original_owner_id'], creature_eggs: ['owner_id', 'original_owner_id'] };
const USER_REF = /^(user_id|owner_id|original_owner_id|(.*_)?user_id|(.*_)?(player|account|owner|sender|recipient|inviter|invitee|referrer|referred|friend|seller|buyer|challenger|opponent|winner|loser)_id|user_[ab]|player_[ab])$/;

class PurgeRefused extends Error {}

const identityOf = u => crypto.createHash('sha256').update(`${u.id}|${u.username}|${u.created_at}`).digest('hex');
const _tables = () => conn().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
const _triggers = () => conn().prepare("SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all();
const _count = (t, where, ...args) => conn().prepare(`SELECT COUNT(*) AS n FROM "${t}" WHERE ${where}`).get(...args).n;

/** Colonnes qui désignent un joueur : clé étrangère vers users, ou nom usuel. */
function _userRefs(tables) {
  const out = [];
  for (const t of tables) {
    if (t === 'users' || t === 'account_deletions') continue;
    const fks = new Set(conn().prepare(`PRAGMA foreign_key_list("${t}")`).all().filter(f => f.table === 'users').map(f => f.from));
    for (const { name } of conn().prepare(`PRAGMA table_info("${t}")`).all()) if (fks.has(name) || USER_REF.test(name)) out.push({ t, col: name });
  }
  return out;
}

/** Empreinte des lignes gardées et de tous les autres comptes : identique avant et après, sinon annulation. */
function _witness(userId) {
  const h = crypto.createHash('sha256');
  const add = rows => { for (const r of rows) h.update(JSON.stringify(r)); };
  add(conn().prepare('SELECT * FROM users WHERE id <> ? ORDER BY id').all(userId));
  for (const t of ['season_standings', 'season_snapshots', 'reward_point_awards', 'reward_point_runs']) add(conn().prepare(`SELECT * FROM ${t} ORDER BY 1, 2, 3`).all());
  add(conn().prepare('SELECT * FROM reward_point_ledger WHERE user_id <> ? OR kind = \'season_award\' ORDER BY id').all(userId));
  for (const t of ['user_saves', 'reward_point_wallets', 'season_rankings']) add(conn().prepare(`SELECT * FROM ${t} WHERE user_id <> ? ORDER BY 1, 2`).all(userId));
  return h.digest('hex');
}

function _purge(target, user) {
  const c = conn(), uid = user.id, tables = _tables(), has = t => tables.includes(t), refs = _userRefs(tables);
  const counts = {}, anonymized = {}, lifted = new Map();
  const triggersBefore = JSON.stringify(_triggers()), witness = _witness(uid);
  const fkBefore = c.prepare('PRAGMA foreign_key_check').all().length;

  // 1. Refus : rien n'a encore été écrit
  for (const { t, col } of refs) {
    const n = _count(t, `"${col}" = ?`, uid);
    if (!n) continue;
    if (REFUSE.test(t)) throw new PurgeRefused(`${t}.${col} : ${n} ligne(s) protégée(s)`);
    if (col !== 'user_id' && !OWNED[t]?.includes(col)) throw new PurgeRefused(`${t}.${col} : référence inattendue (${n})`);
  }
  for (const t of Object.keys(OWNED)) if (has(t) && _count(t, '(owner_id = ?) <> (original_owner_id = ?)', uid, uid)) throw new PurgeRefused(`${t} : objet échangé avec un autre joueur`);
  if (has('shop_orders') && _count('shop_orders', "user_id = ? AND (kind <> 'virtual' OR status <> 'cancelled')", uid)) throw new PurgeRefused('shop_orders : commande réelle ou non annulée');

  // 2. Protections levées table par table, dans cette transaction seulement, puis recréées à l'identique
  const lift = t => {
    if (lifted.has(t)) return;
    const trg = _triggers().filter(x => x.tbl_name === t);
    for (const x of trg) c.exec(`DROP TRIGGER "${x.name}"`);
    lifted.set(t, trg);
  };
  const del = (t, where, ...args) => {
    if (!has(t) || !_count(t, where, ...args)) return;
    lift(t);
    counts[t] = (counts[t] ?? 0) + c.prepare(`DELETE FROM "${t}" WHERE ${where}`).run(...args).changes;
  };
  const edit = (t, sql, ...args) => {
    lift(t);
    const n = c.prepare(sql).run(...args).changes;
    if (n) anonymized[t] = (anonymized[t] ?? 0) + n;
  };
  // Pseudo entier seulement : « testeurs » (nom commun) n'est pas touché
  const re = new RegExp(`(?<![\\p{L}\\p{N}_-])${user.username}(?![\\p{L}\\p{N}_-])`, 'giu');
  const scrub = (t, cols) => {
    if (!has(t)) return;
    for (const r of c.prepare(`SELECT rowid AS _r, ${cols.join(', ')} FROM ${t}`).all()) {
      const next = cols.map(k => (typeof r[k] === 'string' ? r[k].replace(re, ANON) : r[k]));
      if (next.some((v, i) => v !== r[cols[i]])) edit(t, `UPDATE ${t} SET ${cols.map(k => `${k} = ?`).join(', ')} WHERE rowid = ?`, ...next, r._r);
    }
  };

  c.pragma('defer_foreign_keys = ON');

  // 3. Traces citées ailleurs
  if (has('creature_audit')) {
    const eggs = has('creature_eggs') ? c.prepare('SELECT uuid FROM creature_eggs WHERE owner_id = ?').all(uid).map(e => e.uuid) : [];
    del('creature_audit', "json_valid(details) AND (json_extract(details, '$.userId') = ? OR json_extract(details, '$.uuid') IN (SELECT value FROM json_each(?)))", uid, JSON.stringify(eggs));
  }
  if (has('bug_reports')) {
    scrub('bug_reports', ['step', 'expected', 'observed', 'admin_note']);
    if (_count('bug_reports', 'user_id = ?', uid)) edit('bug_reports', "UPDATE bug_reports SET user_id = NULL, device = '', diagnostics = NULL WHERE user_id = ?", uid);
  }
  scrub('season_mail_outbox', ['body_text', 'body_html', 'attachment']);   // copies d'e-mails de saison déjà envoyés
  scrub('mission_live_audit', ['details']);
  scrub('beta_invites', ['label']);
  // Ancienne suppression (#90) d'un compte de même pseudo : la trace reste, sans le pseudo ni les journaux copiés
  if (has('account_deletions')) {
    edit('account_deletions', "UPDATE account_deletions SET username = 'compte-supprime-' || user_id, created_at = NULL, archive = '{}', archive_sha = ? WHERE username = ?",
      crypto.createHash('sha256').update('{}').digest('hex'), user.username);
  }

  // 4. Données du compte
  for (const [t, cols] of Object.entries(OWNED)) del(t, cols.map(k => `${k} = @uid`).join(' OR '), { uid });
  for (const { t, col } of refs) if (col === 'user_id' && t !== 'bug_reports') del(t, `user_id = ?${KEEP[t] ? ` AND NOT (${KEEP[t]})` : ''}`, uid);
  if (c.prepare('DELETE FROM users WHERE id = ? AND username = ?').run(uid, user.username).changes !== 1) throw new Error('compte non supprimé');

  // 5. Protections rétablies, puis contrôles : au moindre écart, tout est annulé
  for (const trg of lifted.values()) for (const x of trg) c.exec(x.sql);
  if (JSON.stringify(_triggers()) !== triggersBefore) throw new Error('protections non rétablies à l\'identique');
  if (_witness(uid) !== witness) throw new Error('une donnée d\'un autre joueur ou un classement figé a changé');
  if (c.prepare('PRAGMA foreign_key_check').all().length > fkBefore) throw new Error('référence cassée');
  const kept = {};
  for (const { t, col } of refs) {
    const n = _count(t, `"${col}" = ?`, uid);
    if (n && !KEEP[t]) throw new Error(`${t} : reste ${n} ligne(s)`);
    if (n) kept[t] = n;
  }

  // 6. Trace minimale : ni pseudo, ni adresse, ni journal
  if (has('account_deletions')) {
    c.prepare(`INSERT INTO account_deletions (request_id, user_id, username, created_at, actor, reason, counts, archive, archive_sha) VALUES (?, ?, ?, NULL, ?, ?, ?, '{}', ?)`)
      .run(target.id, uid, `compte-supprime-${uid}`, 'décision du propriétaire', 'Purge définitive demandée par le propriétaire (#257)', JSON.stringify(counts), crypto.createHash('sha256').update('{}').digest('hex'));
  }
  const done = { deleted: counts, anonymized, kept };
  c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?, ?, NULL, ?, ?)').run(target.id, 'account_purge_257', JSON.stringify(done), 'applied');
  return done;
}

/** Applique la décision. Un échec sur un compte n'empêche ni l'autre compte, ni le démarrage ; nouvel essai au suivant. */
function apply(targets = TARGETS) {
  const c = conn(), out = [];
  const secure = c.pragma('secure_delete', { simple: true });
  c.pragma('secure_delete = ON');   // le contenu effacé est remplacé par des zéros dans le fichier
  try {
    for (const target of targets) {
      try {
        const done = c.transaction(() => {
          if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(target.id)) return null;
          const user = c.prepare('SELECT id, username, created_at FROM users WHERE username = ?').get(target.username);
          if (!user || identityOf(user) !== target.identity) return null;
          return _purge(target, user);
        }).immediate();
        if (done) out.push({ id: target.id, ok: true, done });
      } catch (err) {
        out.push({ id: target.id, ok: false, refused: err instanceof PurgeRefused, error: err.message });
      }
    }
  } finally { c.pragma(`secure_delete = ${secure}`); }
  return out;
}

module.exports = { apply, identityOf, TARGETS };
