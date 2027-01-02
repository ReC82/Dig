/**
 * DIG! — compte de recette LODYNOOB (#270, GO écrit du propriétaire du 29/12/2026).
 *
 * Un seul compte, reconnu par son identité stable (empreinte de identifiant | pseudo | date d'inscription), peut remettre SA partie à
 * zéro depuis Paramètres, autant de fois qu'il le veut. Le droit vit dans `qa_accounts`, inscrit une seule fois au démarrage ; un compte
 * recréé sous le même pseudo a un autre identifiant et une autre date : il n'hérite de rien. Aucun pouvoir admin.
 *
 * Contrepartie : ce compte est HORS CLASSEMENT et ne peut rien envoyer aux autres joueurs (voir `SOCIAL_WRITES`, `db.NOT_QA`,
 * œufs numérotés à part dans creatures.mintEgg, stock commun de la boutique jamais modifié). Le reste du jeu est celui d'un joueur neuf.
 *
 * La remise à zéro elle-même est celle de testRuns.js (#75) : instantané restaurable par l'admin, transaction unique, garde contre les
 * anciennes pages. Ce module dit seulement QUELLES tables elle couvre.
 *
 * NOUVELLE TABLE liée à un joueur ? La ranger ici : progression → rien à faire si elle a une colonne `user_id` et n'est pas citée dans
 * KEEP ; sinon KEEP (compte, sécurité, preuves, données d'autres joueurs), CUSTOM (autre colonne) ou SHARED (lien avec un tiers).
 * `test/qa-reset-270.test.js` échoue tant qu'une nouvelle table du schéma n'est pas dans sa liste de contrôle `REVIEWED`.
 */

'use strict';

const crypto = require('crypto');
const db = require('./db');

const conn = () => db.getDb();
const DECISION = 'issue270-qa-account-2026-12-30';
/** Compte vérifié en production le 30/12/2026 : pseudo unique, créé le 29/12 juste avant la demande. */
const IDENTITY = '8b0be97167117f71436e4eae0bf34339124545190af9e9d79d68ca2a141ea25e';

const identityOf = u => crypto.createHash('sha256').update(`${u.id}|${u.username}|${u.created_at}`).digest('hex');

/** Inscrit le compte vérifié, une seule fois. Aucun compte correspondant → rien, et rien n'est consigné. */
function applyOwnerDecision(identity = IDENTITY) {
  return db.runTransaction(() => {
    if (conn().prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(DECISION)) return null;
    const hit = conn().prepare('SELECT id, username, created_at FROM users').all().filter(u => identityOf(u) === identity);
    if (hit.length !== 1) return null;
    conn().prepare('INSERT OR IGNORE INTO qa_accounts (user_id, identity) VALUES (?, ?)').run(hit[0].id, identity);
    conn().prepare("INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?, 'qa_account', NULL, ?, 'applied')").run(DECISION, String(hit[0].id));
    return { userId: hit[0].id };
  });
}

/** Compte de recette ? Relu en base à chaque appel ; l'identité doit encore correspondre. */
function isQa(userId) {
  if (!Number.isSafeInteger(userId) || userId <= 0) return false;
  const r = conn().prepare('SELECT q.identity, u.id, u.username, u.created_at FROM qa_accounts q JOIN users u ON u.id = q.user_id WHERE q.user_id = ?').get(userId);
  return !!r && r.identity === identityOf(r);
}

// ── Actions tournées vers d'autres joueurs ou vers une vraie remise ──────────────

/** Refusées au compte de recette. Quitter, refuser ou annuler reste toujours possible. */
const SOCIAL_WRITES = [
  /^\/api\/companies(\/(invite|invite-link|join|exclude))?\/?$/i,
  /^\/api\/friends\/(?!(remove|decline|cancel|unblock|visits|prefs|seen)\b)/i,
  /^\/api\/brotherhood\/(?!(leave|dissolve|unready|decline|cancel|prefs|seen)\b)/i,
  /^\/api\/souvenirs\/trades(?!\/(notices\/seen|[^/]+\/(decline|cancel))\/?$)/i,
  /^\/api\/monuments\/[^/]+\/(contribute|participate)\/?$/i,
  /^\/api\/pvp\/(challenges|duels)\b/i,
  /^\/api\/shop\/orders\/?$/i,
  /^\/api\/fragment-pack\/checkout\/?$/i,
  /^\/api\/discord\/link\/start\/?$/i,
];
function guard(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || !SOCIAL_WRITES.some(re => re.test(req.path))) return next();
  if (!isQa(req.session?.userId)) return next();
  return res.status(403).json({ code: 'qa_account',
    error: 'Compte de recette : cette action toucherait d\'autres joueurs ou une vraie remise. Elle est désactivée pour ce compte.' });
}

/** Fiche du compte connecté (null pour tout autre joueur) : date et nombre de remises à zéro, pour purger les autres appareils. */
function describe(userId) {
  if (!isQa(userId)) return null;
  const r = conn().prepare("SELECT COUNT(*) n, MAX(id) last FROM player_test_runs WHERE user_id = ? AND end_kind IN ('qa_reset', 'test_reset', 'restore')").get(userId);
  return { resetId: r.last ?? 0, resets: r.n };
}

/**
 * Routes du compte de recette. Aucune ne prend de joueur cible : seul le compte de la session est concerné, et tout autre compte
 * reçoit la même réponse 404 qu'une adresse inconnue.
 */
function registerRoutes(app, { limit, afterReset = () => {} }) {
  const bcrypt = require('./passwords');
  const playSession = require('./playSession');
  const testRuns = require('./testRuns');
  const NONE = { error: 'Introuvable.' };

  app.get('/api/me/qa-reset', (req, res) => {
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.' });
    const qa = describe(uid);
    if (!qa) return res.status(404).json(NONE);
    res.json({ ...qa, username: db.getUserAuth(uid).username, revision: db.getUserSave(uid)?.version ?? null, links: activeLinks(uid) });
  });

  app.post('/api/me/qa-reset', limit.qaReset, async (req, res) => {
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.' });
    if (!isQa(uid)) return res.status(404).json(NONE);
    // CSRF : cookie SameSite=Lax, plus JSON obligatoire et même origine (un formulaire d'un autre site échoue sur les trois)
    let foreign = false;
    try { foreign = !!req.headers.origin && new URL(req.headers.origin).host !== req.headers.host; } catch (_) { foreign = true; }
    if (!req.is('application/json') || foreign) return res.status(403).json({ error: 'Requête refusée.', code: 'origin' });
    try {
      const { password, controllerId, confirmUsername, expectedRevision, requestId } = req.body ?? {};
      const user = db.getUserAuth(uid);
      if (typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(403).json({ error: 'Mot de passe incorrect.', code: 'password' });
      }
      // La vérification du mot de passe rend la main : la session a pu être fermée entre-temps (mot de passe changé ailleurs)
      if (db.getUserAuthVersion(uid) !== (req.session.authVersion ?? 0)) return res.status(401).json({ error: 'Non connecté.' });
      const again = conn().prepare('SELECT 1 FROM player_test_runs WHERE request_id = ? AND user_id = ?').get(String(requestId), uid);
      if (!again && (!playSession.isValidControllerId(controllerId) || !playSession.mayWrite(uid, controllerId))) {
        return res.status(409).json({ error: 'Partie ouverte sur un autre appareil.', notController: true });
      }
      const out = testRuns.resetPlayer(uid, { confirmUsername, expectedRevision, requestId }, { actor: 'joueur (compte de recette)', self: true });
      if (!out.replayed) afterReset(uid);   // mêmes attributions qu'à l'inscription
      res.json({ ok: true, replayed: out.replayed, revision: out.revision, ...describe(uid) });
    } catch (err) {
      if (err instanceof testRuns.TestRunError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[POST /api/me/qa-reset]', err);
      res.status(500).json({ error: 'Erreur serveur : rien n\'a été modifié.' });
    }
  });
}

// ── Inventaire des tables ────────────────────────────────────────────────────────

/** Jamais touchées par la remise à zéro, avec la raison. */
const KEEP = {
  // Compte, connexion, droit de recette
  user_identities: 'connexion', user_x_links: 'connexion', discord_links: 'connexion', auth_tokens: 'connexion', admin_reset_links: 'connexion',
  beta_invite_uses: 'accès', qa_accounts: 'droit de recette', test_accounts: 'marque admin',
  // Ancienne API anonyme (table `players`), jamais liée à un compte
  player_saves: 'anonyme', save_events: 'anonyme',
  // Sauvegarde et session de jeu : réécrites par testRuns.js, pas effacées
  user_saves: 'réécrite', gem_accounts: 'réécrite', play_controllers: 'réécrite', play_displaced: 'pages évincées', player_reset_guards: 'garde',
  // Preuves de sécurité et historique
  anticheat_logs: 'preuve', security_events: 'preuve', antibot_save_samples: 'preuve', antibot_activity: 'preuve', antibot_challenges: 'preuve',
  antibot_suspensions: 'preuve', user_events: 'preuve', gem_ledger: 'preuve', gem_anomalies: 'preuve', pickaxe_charge_anomalies: 'preuve',
  player_test_runs: 'instantanés', player_test_run_audit: 'journal', account_deletions: 'journal', early_access_log: 'journal', festive_log: 'journal',
  weekly_trophy_log: 'journal', pvp_log: 'journal', preview_audit: 'journal', bug_reports: 'retours envoyés', shop_audit: 'journal', vip_audit: 'journal',
  company_log: 'journal', friend_log: 'journal', brotherhood_log: 'journal', souvenir_copy_log: 'journal', contest_audit: 'journal',
  // Classements figés, remises et paiements
  season_standings: 'figé', season_snapshots: 'figé', reward_point_awards: 'figé', reward_point_ledger: 'figé', reward_point_wallets: 'figé',
  contest_winners: 'remise', contest_exclusions: 'remise', shop_orders: 'remise', fragment_pack_orders: 'paiement', x_reward_claims: 'anti-abus',
  x_link_history: 'anti-abus', discord_link_attempts: 'anti-abus', discord_link_history: 'anti-abus', discord_link_rewards: 'anti-abus', vip_grants: 'droit',
  first_day_egg_grants: 'anti-doublon',   // #286 : un seul œuf du premier du mois, même après une remise à zéro
  grimoire_rites: 'anti-doublon',   // #292 : un seul œuf du Grimoire, même après une remise à zéro ; la page reste accomplie
  // Données communes à plusieurs joueurs
  material_pool_ledger: 'stock commun', news_items: 'annonces', referral_codes: 'parrainage', referral_blocks: 'parrainage', referrals: 'parrainage',
  referral_egg_qualifications: 'parrainage', vip_referral_rewards: 'parrainage', companies: 'groupe', brotherhoods: 'groupe', beta_invites: 'accès',
  company_invites: 'groupe', company_members: 'groupe', company_contrib: 'groupe', brotherhood_invites: 'groupe', brotherhood_members: 'groupe',
  friend_requests: 'groupe', friend_links: 'groupe', friend_helps: 'groupe', pvp_matches: 'duel', pvp_rounds: 'duel', souvenir_trades: 'échange',
};
/** Tables de progression dont le propriétaire n'est pas `user_id`. Ordre sans importance (clés étrangères différées). */
const CREATURES = 'creature_uuid IN (SELECT uuid FROM creatures WHERE owner_id = @uid)';
const CUSTOM = {
  creatures: 'owner_id = @uid', creature_eggs: 'owner_id = @uid',
  seal_active: CREATURES, seal_slots: CREATURES,
};
/** Dons anciens aux monuments : le chantier commun garde ses parts, sous un numéro anonyme (jamais un compte). */
const ANONYMIZE = ['monument_contributions', 'monument_parts', 'monument_rewards'];
/** Lien encore actif avec un autre joueur : la remise à zéro attend qu'il soit défait (rien n'est modifié chez un tiers). */
const SHARED = [
  ['friend_links', 'user_id = @uid OR friend_id = @uid', 'un ami'],
  ['friend_requests', "user_id = @uid AND status = 'pending'", 'une demande d\'ami envoyée'],
  ['company_members', 'user_id = @uid AND left_ms IS NULL', 'une compagnie'],
  ['brotherhood_members', 'user_id = @uid AND left_ms IS NULL', 'une confrérie'],
  ['souvenir_trades', "from_user = @uid AND status = 'pending'", 'un échange proposé'],
  ['pvp_matches', "(creator_id = @uid OR opponent_id = @uid) AND status NOT IN ('expired', 'finished')", 'un duel en cours'],
];

const _names = () => conn().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
const _cols = t => conn().prepare(`PRAGMA table_info("${t}")`).all().map(c => c.name);
/** Colonne qui désigne un joueur, une créature ou un œuf : la table doit être rangée dans cet inventaire. */
const OWNER_COL = /^(owner|user|from_user|to_user|(.*_)?(user|owner|friend|creator|opponent|winner|inviter|invitee|founder|chief|referrer|referee|from|to|player|account)_id|creature_uuid|egg_uuid|gear_id)$/;

/** Tables remises à zéro pour ce compte : [{ name, where }], instantané et restauration compris. */
function progressTables() {
  const out = [];
  for (const name of _names()) {
    if (Object.hasOwn(KEEP, name) || ANONYMIZE.includes(name)) continue;
    if (Object.hasOwn(CUSTOM, name)) out.push({ name, where: CUSTOM[name] });
    else if (_cols(name).includes('user_id')) out.push({ name, where: 'user_id = @uid' });
  }
  // Tables rattachées aux créatures d'abord : leur condition relit `creatures`
  return out.sort((a, b) => (b.where === CREATURES) - (a.where === CREATURES));
}

/** Tables liées à un joueur mais rangées nulle part (contrôle automatique des tests). */
function unclassified() {
  return _names().filter(t => {
    if (t === 'users' || Object.hasOwn(KEEP, t) || Object.hasOwn(CUSTOM, t) || ANONYMIZE.includes(t)) return false;
    const cols = _cols(t);
    return !cols.includes('user_id') && cols.some(c => OWNER_COL.test(c));
  });
}

function activeLinks(userId) {
  const have = new Set(_names());
  return SHARED.filter(([t, where]) => have.has(t) && conn().prepare(`SELECT 1 FROM ${t} WHERE ${where} LIMIT 1`).get({ uid: userId })).map(x => x[2]);
}

/**
 * Efface la progression, DANS la transaction de l'appelant. Les tables « en ajout seul » protègent le jeu courant : leurs verrous
 * concernés sont levés puis remis à l'identique (contrôlé) ; le contenu effacé est déjà dans l'instantané archivé.
 */
function wipe(userId, runNo) {
  const c = conn();
  c.pragma('defer_foreign_keys = ON');
  const triggers = () => c.prepare("SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all();
  const before = triggers(), have = new Set(_names()), lifted = [];
  const lift = (t, kind) => {
    for (const x of before) if (x.tbl_name === t && !lifted.includes(x) && new RegExp(`\\b${kind}\\b[\\s\\S]*?\\bON\\b`, 'i').test(x.sql.split(/\bBEGIN\b/i)[0])) { c.exec(`DROP TRIGGER "${x.name}"`); lifted.push(x); }
  };
  const counts = {};
  for (const { name, where } of progressTables()) {
    if (!c.prepare(`SELECT 1 FROM "${name}" WHERE ${where} LIMIT 1`).get({ uid: userId })) continue;
    lift(name, 'DELETE');
    counts[name] = c.prepare(`DELETE FROM "${name}" WHERE ${where}`).run({ uid: userId }).changes;
  }
  for (const t of ANONYMIZE) {
    if (!have.has(t) || !c.prepare(`SELECT 1 FROM ${t} WHERE user_id = ? LIMIT 1`).get(userId)) continue;
    lift(t, 'UPDATE');
    c.prepare(`UPDATE ${t} SET user_id = ? WHERE user_id = ?`).run(-userId, userId);
  }
  // Registre de gemmes : l'historique reste, mais ses clés du jour ne bloquent pas une récompense de la nouvelle partie
  if (have.has('gem_ledger')) {
    lift('gem_ledger', 'UPDATE');
    c.prepare("UPDATE gem_ledger SET op_key = ? || op_key WHERE user_id = ? AND op_key NOT LIKE 'essai%:%'").run(`essai${runNo}:`, userId);
  }
  for (const x of lifted) c.exec(x.sql);
  if (JSON.stringify(triggers()) !== JSON.stringify(before)) throw new Error('protections non rétablies à l\'identique');
  return counts;
}

const tableNames = () => progressTables().map(t => t.name);

module.exports = { registerRoutes, describe, applyOwnerDecision, isQa, identityOf, guard, progressTables, tableNames, unclassified, activeLinks, wipe,
  DECISION, IDENTITY, KEEP, CUSTOM, ANONYMIZE, SHARED, SOCIAL_WRITES };
