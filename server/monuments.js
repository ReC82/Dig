'use strict';
/**
 * monuments.js — Inventaire permanent des matériaux et monuments communautaires (#132, GO du propriétaire du
 * 09/12/2026, précision impérative du même jour : AUCUN transfert automatique vers les monuments).
 *
 * Inventaire
 *   - Source unique : les blocs détruits VALIDÉS par le serveur, par type (`badge_player_stats` « blocks:<id> »,
 *     crédités par badges.processSave et bornés par la profondeur retenue, #38/#73/#118). Manuel, Auto-Dig et
 *     mixte comptent pareil : un bloc validé = 1 matériau, une seule fois, quel que soit le classement. Un simple
 *     coup sans bloc détruit ne crédite rien. L'arène PvP (#126) ne fait pas avancer la profondeur retenue :
 *     elle ne crédite donc jamais l'inventaire.
 *   - Curseur par (portée, compte) : au premier passage, il est posé sur les compteurs actuels SANS rien créditer
 *     (pas de rétro-crédit sans décision du propriétaire) ; ensuite seul l'écart est crédité.
 *   - Matériaux = types du catalogue publié, sauf coffres (catégorie `coffre`) et blocs festifs (#103).
 *   - Permanent entre saisons (les compteurs par type ne sont jamais remis à zéro), sans limite de stock.
 *
 * Deux drapeaux indépendants (#131, séparés le 16/12/2026 à la demande du propriétaire) :
 *   - `inventory` décide de la collecte et de l'affichage de l'inventaire ;
 *   - `monuments` décide des dons ; il exige AUSSI l'accès à l'inventaire. Les dons sont RÉELS seulement si les
 *     deux sont publics pour ce compte ; sinon ce sont des dons de TEST (aucun transfert bac à sable → réel).
 *
 * Portées (décision serveur, previews.access de #131, à chaque route et à chaque sauvegarde)
 *   - fonctionnalité OFF : rien n'est crédité ni affiché (404 identique pour tous) ;
 *   - privé / pilote : comptes listés seulement, portée `sandbox` : stock dans preview_sandbox_stock (injection
 *     admin possible), dons dans monument_contributions(scope='sandbox'), réinitialisables par le panel ;
 *   - public (GO + note du propriétaire) : tous les comptes inscrits, portée `real` : inventory_stock +
 *     inventory_ledger (ajout seul) + monument_contributions(scope='real') (ajout seul, triggers).
 *
 * Monuments : définis dans le panel (ajout, dates, recette, visibilité, état, récompense affichée, image IA
 * validée). Le joueur choisit EXPLICITEMENT monument, matériau et quantité ; la transaction serveur débite le
 * stock, crédite le monument et journalise le don, ou refuse tout (stock ou besoin restant dépassé, monument
 * fermé, doublon). Clé de requête obligatoire : un renvoi rend le même résultat sans second débit. Aucune
 * récompense économique : classement des contributeurs séparé et galerie permanente seulement.
 */

const fs           = require('fs');
const path         = require('path');
const crypto       = require('crypto');
const db           = require('./db');
const viewCache = require('./viewCache');
const previews     = require('./previews');
const origins      = require('./resourceOrigins');   // #226 : provenances possibles, affichage seulement
const blockCatalog = require('./blockCatalog');
const Parts        = require('./monumentParts');   // #210 : monuments à participations

const conn = () => db.getDb();
const INV_KEY = 'inventory';
const MON_KEY = 'monuments';
const LANGS = ['fr', 'en', 'nl', 'es'];
const STATUSES = ['draft', 'active', 'archived'];
const VISIBILITY = ['preview', 'public'];
const MAX_RECIPE = 8;
const MAX_NEED = 1_000_000;
const MAX_GIVE = 1_000_000;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
const STAGE_MAX = 10;
const STAGE_ASSET_RE = /^[a-z0-9][a-z0-9-]{1,80}$/;
const SHA_RE = /^[a-f0-9]{16}$/;
const STAGE_ASSET_DIR = path.join(__dirname, '..', 'public', 'assets', 'monuments', 'v1');
const STAGE_SIZES = { big: 640, thumb: 320 };
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

class MonumentError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS inventory_stock (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty >= 0),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, item)
    );
    CREATE TABLE IF NOT EXISTS inventory_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      kind       TEXT    NOT NULL,
      item       TEXT    NOT NULL,
      delta      INTEGER NOT NULL,
      qty_after  INTEGER NOT NULL,
      ref        TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_inventory_ledger_user ON inventory_ledger (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_inventory_ledger_no_update BEFORE UPDATE ON inventory_ledger
      BEGIN SELECT RAISE(ABORT, 'inventory_ledger est en ajout seul (#132)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_inventory_ledger_no_delete BEFORE DELETE ON inventory_ledger
      BEGIN SELECT RAISE(ABORT, 'inventory_ledger est en ajout seul (#132)'); END;
    CREATE TABLE IF NOT EXISTS inventory_cursors (
      scope      TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      user_id    INTEGER NOT NULL,
      counts     TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope, user_id)
    );
    CREATE TABLE IF NOT EXISTS monuments (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      slug          TEXT    NOT NULL UNIQUE,
      event_key     TEXT,
      names         TEXT    NOT NULL,
      descriptions  TEXT    NOT NULL DEFAULT '{}',
      reward_note   TEXT    NOT NULL DEFAULT '{}',
      recipe        TEXT    NOT NULL,
      starts_at     TEXT    NOT NULL,
      ends_at       TEXT    NOT NULL,
      status        TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
      visibility    TEXT    NOT NULL DEFAULT 'preview' CHECK (visibility IN ('preview', 'public')),
      icon          TEXT    NOT NULL DEFAULT '🎅',
      sort_order    INTEGER NOT NULL DEFAULT 0,
      image_sha     TEXT,
      image_candidate_sha TEXT,
      image_state   TEXT,
      image_prompt  TEXT,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by    TEXT
    );
    CREATE TABLE IF NOT EXISTS monument_contributions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      scope       TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      monument_id INTEGER NOT NULL,
      user_id     INTEGER NOT NULL,
      item        TEXT    NOT NULL,
      qty         INTEGER NOT NULL CHECK (qty > 0),
      request_id  TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_monument_contrib_req ON monument_contributions (scope, user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_monument_contrib_m ON monument_contributions (scope, monument_id, item);
    CREATE TRIGGER IF NOT EXISTS trg_monument_contrib_no_update BEFORE UPDATE ON monument_contributions
      BEGIN SELECT RAISE(ABORT, 'monument_contributions est en ajout seul (#132)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_monument_contrib_real_no_delete BEFORE DELETE ON monument_contributions
      WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Dons réels en ajout seul (#132) : seul le bac à sable se réinitialise'); END;
    CREATE TABLE IF NOT EXISTS monument_audit (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      monument_id INTEGER,
      action      TEXT NOT NULL,
      details     TEXT,
      actor       TEXT
    );
    CREATE TRIGGER IF NOT EXISTS trg_monument_audit_no_update BEFORE UPDATE ON monument_audit
      BEGIN SELECT RAISE(ABORT, 'monument_audit est en ajout seul (#132)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_monument_audit_no_delete BEFORE DELETE ON monument_audit
      BEGIN SELECT RAISE(ABORT, 'monument_audit est en ajout seul (#132)'); END;
    -- Instantané figé des contributeurs au moment où un monument est achevé (précision du propriétaire du 16/12 :
    -- « prévoir attribution ultérieure traçable aux contributeurs éligibles des monuments achevés en bêta »).
    -- Aucune récompense n'en découle aujourd'hui : c'est la liste de référence pour une attribution future.
    CREATE TABLE IF NOT EXISTS monument_completions (
      scope        TEXT    NOT NULL CHECK (scope IN ('sandbox', 'real')),
      monument_id  INTEGER NOT NULL,
      completed_at TEXT    NOT NULL DEFAULT (datetime('now')),
      last_contribution_id INTEGER,
      need         INTEGER NOT NULL,
      contributors TEXT    NOT NULL,
      PRIMARY KEY (scope, monument_id)
    );
    CREATE TRIGGER IF NOT EXISTS trg_monument_completions_no_update BEFORE UPDATE ON monument_completions
      BEGIN SELECT RAISE(ABORT, 'monument_completions est figé (#132)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_monument_completions_real_no_delete BEFORE DELETE ON monument_completions
      WHEN old.scope = 'real'
      BEGIN SELECT RAISE(ABORT, 'Achèvements réels figés (#132) : seul le bac à sable se réinitialise'); END;
    -- Dons rendus aux joueurs d'un chantier retiré (#261) : au plus UNE restitution par don. Le don d'origine reste intact ; le compte
    -- se lit dans monument_contributions, jamais recopié ici.
    CREATE TABLE IF NOT EXISTS monument_refunds (
      contribution_id  INTEGER PRIMARY KEY,
      debit_ledger_id  INTEGER NOT NULL UNIQUE,
      credit_ledger_id INTEGER NOT NULL UNIQUE,
      item             TEXT    NOT NULL,
      qty              INTEGER NOT NULL CHECK (qty > 0),
      reason           TEXT    NOT NULL,
      created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TRIGGER IF NOT EXISTS trg_monument_refunds_no_update BEFORE UPDATE ON monument_refunds
      BEGIN SELECT RAISE(ABORT, 'monument_refunds est en ajout seul (#261)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_monument_refunds_no_delete BEFORE DELETE ON monument_refunds
      BEGIN SELECT RAISE(ABORT, 'monument_refunds est en ajout seul (#261)'); END;
  `);
  // Stades illustrés (#132, GO du propriétaire du 19/12) : colonne AJOUTÉE, nulle = pas de stade (image de repli)
  if (!conn().prepare('PRAGMA table_info(monuments)').all().some(c => c.name === 'stages')) conn().exec('ALTER TABLE monuments ADD COLUMN stages TEXT');
  _seedNoel2026();
  Parts.init();
  require('./harvest').init();
  require('./miningRules').init();
  _backfillCompletions();
  // Réinitialisation d'un bac à sable « monuments » (#131) : efface aussi les dons de TEST de ce compte (ou tous, compte 0)
  previews.registerSandboxHook(MON_KEY, {
    count: uid => (uid === previews.SHARED
      ? conn().prepare("SELECT COUNT(*) n FROM monument_contributions WHERE scope = 'sandbox'").get().n
      : conn().prepare("SELECT COUNT(*) n FROM monument_contributions WHERE scope = 'sandbox' AND user_id = ?").get(uid).n),
    reset: uid => (uid === previews.SHARED
      ? (conn().prepare("DELETE FROM monument_completions WHERE scope = 'sandbox'").run(),
        conn().prepare("DELETE FROM monument_contributions WHERE scope = 'sandbox'").run().changes)
      : _resetSandboxUser(uid)),
  });
}

/** Bac à sable d'un compte : ses dons de test, et les achèvements de test qui les comptaient (recalculables). */
function _resetSandboxUser(uid) {
  const mids = conn().prepare("SELECT DISTINCT monument_id m FROM monument_contributions WHERE scope = 'sandbox' AND user_id = ?").all(uid).map(r => r.m);
  for (const m of mids) conn().prepare("DELETE FROM monument_completions WHERE scope = 'sandbox' AND monument_id = ?").run(m);
  return conn().prepare("DELETE FROM monument_contributions WHERE scope = 'sandbox' AND user_id = ?").run(uid).changes;
}

function _audit(monumentId, action, details, actor) {
  conn().prepare('INSERT INTO monument_audit (monument_id, action, details, actor) VALUES (?, ?, ?, ?)')
    .run(monumentId ?? null, action, details == null ? null : JSON.stringify(details), actor ?? null);
}

/**
 * Trois Pères Noël de l'événement de décembre 2026, créés UNE fois (par slug) en visibilité « avant-première » :
 * invisibles tant que la fonctionnalité est OFF, jamais publics sans changement explicite dans le panel.
 * Recettes v2 (précision du propriétaire du 16/12/2026 16:53 UTC : objectifs communautaires longs, ≥ 7 jours par
 * monument à activité normale, sans verrou temporel) calibrées par tools/balance/monument-sim.js : débit réel de
 * la communauté (≈ 125 blocs validés/jour sur S49–S50, 4–5 joueurs actifs), mélange réel des matériaux, taux de
 * dons 40/60/80 %, les 3 monuments ouverts en même temps (dons répartis). Scénario central (125 blocs/j, 60 %
 * donnés) : ≈ 10, 13 et 13 jours ; joueurs très engagés (80 %) : ≈ 7,5, 10 et 10 jours. Pas de cuivre ni de
 * bronze au catalogue réel : le 2e monument est en FER (décision demandée).
 */
const NOEL_2026_RECIPES_V1 = {
  'noel-2026-pere-noel-pierre': [{ item: 'pierre', qty: 140 }, { item: 'gres', qty: 30 }, { item: 'charbon', qty: 10 }],
  'noel-2026-pere-noel-fer': [{ item: 'minerai_fer', qty: 70 }, { item: 'granite', qty: 30 }, { item: 'charbon', qty: 30 }],
  'noel-2026-pere-noel-or': [{ item: 'minerai_or', qty: 90 }, { item: 'rubis', qty: 10 }, { item: 'pierre', qty: 60 }],
};
const NOEL_2026 = [
  { slug: 'noel-2026-pere-noel-pierre', icon: '🪨', sort: 1,
    names: { fr: 'Père Noël de pierre', en: 'Stone Santa', nl: 'Stenen Kerstman', es: 'Papá Noel de piedra' },
    descriptions: { fr: 'Le premier Père Noël de la mine, taillé dans la pierre par toute la communauté.',
      en: 'The mine\'s first Santa, carved out of stone by the whole community.',
      nl: 'De eerste Kerstman van de mijn, door de hele gemeenschap uit steen gehouwen.',
      es: 'El primer Papá Noel de la mina, tallado en piedra por toda la comunidad.' },
    recipe: [{ item: 'pierre', qty: 140 }, { item: 'gres', qty: 120 }, { item: 'charbon', qty: 30 }] },
  { slug: 'noel-2026-pere-noel-fer', icon: '⚙️', sort: 2,
    names: { fr: 'Père Noël de fer', en: 'Iron Santa', nl: 'IJzeren Kerstman', es: 'Papá Noel de hierro' },
    descriptions: { fr: 'Un Père Noël plus solide, forgé avec le minerai de fer des galeries.',
      en: 'A sturdier Santa, forged from the iron ore of the tunnels.',
      nl: 'Een stevigere Kerstman, gesmeed uit het ijzererts van de gangen.',
      es: 'Un Papá Noel más robusto, forjado con el mineral de hierro de las galerías.' },
    recipe: [{ item: 'minerai_fer', qty: 70 }, { item: 'granite', qty: 90 }, { item: 'charbon', qty: 40 }] },
  { slug: 'noel-2026-pere-noel-or', icon: '🥇', sort: 3,
    names: { fr: 'Père Noël d\'or', en: 'Golden Santa', nl: 'Gouden Kerstman', es: 'Papá Noel de oro' },
    descriptions: { fr: 'Le défi final de décembre : un Père Noël en or massif, orné de rubis.',
      en: 'December\'s final challenge: a solid gold Santa, adorned with rubies.',
      nl: 'De laatste uitdaging van december: een Kerstman van massief goud, versierd met robijnen.',
      es: 'El desafío final de diciembre: un Papá Noel de oro macizo, adornado con rubíes.' },
    recipe: [{ item: 'minerai_or', qty: 50 }, { item: 'rubis', qty: 20 }, { item: 'pierre', qty: 70 }] },
];
const NOEL_REWARD = {
  fr: 'Pas de bonus de jeu : ton nom dans les contributeurs et le monument dans la galerie permanente.',
  en: 'No game bonus: your name among the contributors and the monument in the permanent gallery.',
  nl: 'Geen spelbonus: je naam bij de bijdragers en het monument in de permanente galerij.',
  es: 'Sin bonificación de juego: tu nombre entre los contribuyentes y el monumento en la galería permanente.',
};
// Fenêtre de l'événement de décembre (#103) : jusqu'au 1er janvier 2027 00:00 Bruxelles
const NOEL_START = '2026-12-01T00:00:00Z';
const NOEL_END = '2026-12-31T23:00:00Z';

function _seedNoel2026() {
  const ins = conn().prepare(`INSERT OR IGNORE INTO monuments (slug, event_key, names, descriptions, reward_note, recipe, starts_at, ends_at,
      status, visibility, icon, sort_order, updated_by) VALUES (?, 'noel-2026', ?, ?, ?, ?, ?, ?, 'active', 'preview', ?, ?, 'seed #132')`);
  for (const m of NOEL_2026) {
    const r = ins.run(m.slug, JSON.stringify(m.names), JSON.stringify(m.descriptions), JSON.stringify(NOEL_REWARD), JSON.stringify(m.recipe),
      NOEL_START, NOEL_END, m.icon, m.sort);
    if (r.changes) _audit(r.lastInsertRowid, 'seed', { slug: m.slug, recipe: m.recipe }, 'seed #132');
  }
}

/**
 * Décisions écrites du propriétaire, appliquées UNE fois au démarrage (consignées dans admin_config_decisions,
 * jamais rejouées). Chaque réglage n'est changé que s'il est encore à sa valeur d'origine : un choix fait
 * entre-temps dans le panel (🧪 Avant-premières, 🎅 Monuments) l'emporte toujours.
 */
const OWNER_DECISIONS = [
  // #132, commentaires du propriétaire du 16/12/2026 16:40 et 16:49 UTC : « autorisation explicite de publier
  // inventaire ET monuments pour tous les joueurs bêta après tests verts » ; drapeaux séparés ; collecte réelle
  // sans rétro-crédit ; aucun transfert bac à sable → réel ; récompenses honorifiques uniquement.
  { id: 'issue132-public-inventory-monuments-2026-12-16',
    note: 'GO public du propriétaire du 16/12/2026 (#132) : inventaire et monuments ouverts à tous les joueurs inscrits',
    features: [INV_KEY, MON_KEY], monuments: NOEL_2026.map(m => m.slug),
    // L'annonce 🔜 Bientôt « Inventaire et monuments historiques » (#121) est retirée (archivée, restaurable dans le
    // panel) : la fonctionnalité est disponible, la nouveauté du changelog joueur prend le relais.
    archiveSoon: 'issue121-soon-inventaire-monuments-2026-12-07' },
  // #132, précision du propriétaire du 16/12/2026 16:53 UTC : « recalibrer recettes actuelles […], viser >= 7 jours
  // par monument selon population active et taux de dons réaliste, sans verrou temporel artificiel ». Recette
  // remplacée seulement si elle est encore celle du seed (jamais un choix du panel) et jamais sous le déjà-donné.
  { id: 'issue132-monument-recipes-v2-2026-12-16', configKey: 'monuments_recipes',
    note: 'Recalibrage des recettes des Pères Noël (#132, ≥ 7 jours par monument à activité normale)',
    features: [], monuments: [],
    recipes: Object.fromEntries(NOEL_2026.map(m => [m.slug, { from: NOEL_2026_RECIPES_V1[m.slug], to: m.recipe }])) },
  // #132, GO du propriétaire du 19/12/2026 13:23 UTC (refonte des monuments, API images autorisée par #154) : illustrations
  // par stade 0/25/50/75/100 des 3 Pères Noël, posées seulement si le monument n'a encore AUCUN stade (un choix du
  // panel l'emporte). Ni recette ni contribution touchées.
  { id: 'issue132-monument-stages-2026-12-19', configKey: 'monuments_stages',
    note: 'Illustrations par stade des Pères Noël (#132, GO du propriétaire du 19/12/2026)',
    features: [], monuments: [],
    stages: Object.fromEntries(NOEL_2026.map(m => [m.slug, [0, 25, 50, 75, 100].map(at => ({ at, image: `asset:${m.slug}-${at}` }))])) },
  // #261, GO du propriétaire du 29/12/2026 : les 3 Pères Noël (et eux seuls) sont retirés des chantiers, sans rien supprimer ; les dons
  // réels dont le débit est prouvé dans inventory_ledger sont rendus, une fois chacun. Monument achevé : intouché.
  { id: 'issue261-retire-noel-2026-2026-12-31', configKey: 'monuments_retired',
    note: 'Retrait des trois chantiers de Noël et restitution des dons réels (#261, GO du propriétaire du 29/12/2026)',
    features: [], monuments: [], retire: NOEL_2026.map(m => m.slug) },
];

/**
 * Rend les dons RÉELS d'un chantier retiré et inachevé (#261) : exactement la quantité débitée, une fois par don. Un don n'est rendu que
 * si son débit est retrouvé sans ambiguïté (même compte, même clé, même matériau, même quantité, une seule ligne) et que le compte existe
 * encore ; sinon il est laissé tel quel et listé dans `unclear`. À appeler dans une transaction.
 */
function _refundRetired(m, reason) {
  const c = conn(), out = { gifts: 0, units: 0, already: 0, unclear: [] };
  for (const g of c.prepare("SELECT * FROM monument_contributions WHERE scope = 'real' AND monument_id = ? ORDER BY id").all(m.id)) {
    if (c.prepare('SELECT 1 FROM monument_refunds WHERE contribution_id = ?').get(g.id)) { out.already++; continue; }
    const debits = c.prepare("SELECT id, delta FROM inventory_ledger WHERE user_id = ? AND kind = 'contribute' AND ref = ? AND item = ?").all(g.user_id, g.request_id, g.item);
    if (debits.length !== 1 || debits[0].delta !== -g.qty || !c.prepare('SELECT 1 FROM users WHERE id = ?').get(g.user_id)) { out.unclear.push(g.id); continue; }
    const ref = `monument_refund:${g.id}`;
    _adjust('real', g.user_id, g.item, g.qty, { kind: 'monument_refund', ref });
    const credit = c.prepare("SELECT id FROM inventory_ledger WHERE user_id = ? AND kind = 'monument_refund' AND ref = ?").get(g.user_id, ref).id;
    c.prepare('INSERT INTO monument_refunds (contribution_id, debit_ledger_id, credit_ledger_id, item, qty, reason) VALUES (?, ?, ?, ?, ?, ?)')
      .run(g.id, debits[0].id, credit, g.item, g.qty, reason);
    out.gifts++; out.units += g.qty;
  }
  if (out.gifts || out.unclear.length) _audit(m.id, 'refund', out, reason);
  return out;
}

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const done = { features: {}, monuments: {} };
        for (const k of d.features ?? []) {
          const s = previews.settings(k);
          // Jamais touché dans le panel (aucune ligne) → public ; sinon le choix du panel est conservé
          if (s.updatedAt == null && s.mode === 'off') {
            previews.updateSettings(k, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
            done.features[k] = 'public';
          } else done.features[k] = `inchangé (${s.mode})`;
        }
        for (const [slug, r] of Object.entries(d.recipes ?? {})) {
          const m = c.prepare('SELECT id, recipe FROM monuments WHERE slug = ?').get(slug);
          if (!m) { (done.recipes ??= {})[slug] = 'absent'; continue; }
          if (m.recipe === JSON.stringify(r.from)) {
            saveMonument(m.id, { recipe: r.to }, { actor: `décision ${d.id}` });
            (done.recipes ??= {})[slug] = r.to.map(x => `${x.qty} ${x.item}`).join(' + ');
          } else (done.recipes ??= {})[slug] = 'inchangée (modifiée dans le panel)';
        }
        for (const [slug, list] of Object.entries(d.stages ?? {})) {
          const m = c.prepare('SELECT id, stages FROM monuments WHERE slug = ?').get(slug);
          if (!m) { (done.stages ??= {})[slug] = 'absent'; continue; }
          if (_json(m.stages, []).length) { (done.stages ??= {})[slug] = 'inchangés (déjà choisis dans le panel)'; continue; }
          saveMonument(m.id, { stages: list }, { actor: `décision ${d.id}` });   // illustration manquante → erreur, retentée au prochain démarrage
          (done.stages ??= {})[slug] = list.map(x => x.at).join('/');
        }
        for (const slug of d.retire ?? []) {
          const m = getMonument(c.prepare('SELECT id FROM monuments WHERE slug = ?').get(slug)?.id);
          if (!m) { (done.retired ??= {})[slug] = 'absent'; continue; }
          if (m.parts || _progressOf('real', m).complete || c.prepare("SELECT 1 FROM monument_completions WHERE scope = 'real' AND monument_id = ?").get(m.id)) {
            (done.retired ??= {})[slug] = m.parts ? 'inchangé (participations)' : 'inchangé (achevé)'; continue;
          }
          if (m.status !== 'archived') saveMonument(m.id, { status: 'archived' }, { actor: `décision ${d.id}` });
          (done.retired ??= {})[slug] = _refundRetired(m, `décision ${d.id}`);
        }
        for (const slug of d.monuments ?? []) {
          const m = c.prepare('SELECT id, visibility, updated_by FROM monuments WHERE slug = ?').get(slug);
          if (m && m.visibility === 'preview' && m.updated_by === 'seed #132') {
            saveMonument(m.id, { visibility: 'public', go: 'GO' }, { actor: `décision ${d.id}` });
            done.monuments[slug] = 'public';
          } else done.monuments[slug] = m ? `inchangé (${m.visibility})` : 'absent';
        }
        if (d.archiveSoon) {
          const row = c.prepare('SELECT new_value FROM admin_config_decisions WHERE id = ?').get(d.archiveSoon);
          const newsId = row ? _json(row.new_value, {}).newsId : null;
          const item = newsId ? c.prepare('SELECT id, status, category FROM news_items WHERE id = ?').get(newsId) : null;
          if (item && item.category === 'soon' && item.status === 'published') {
            require('./news').archiveItem(item.id);
            done.soon = `annonce ${item.id} archivée`;
          } else done.soon = item ? `inchangée (${item.status})` : 'absente';
        }
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, d.configKey ?? 'previews_inventory_monuments', null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[monuments] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[monuments] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

// ── Matériaux ────────────────────────────────────────────────────────────────────

let _matCache = null, _matAt = 0;
/** Matériaux éligibles : catalogue publié, hors coffres et blocs festifs. id → { names, category, rarity, icon, image, minDepth }. */
function materials() {
  if (!_matCache || Date.now() - _matAt > 60_000) {
    const map = new Map();
    for (const t of blockCatalog.getPublished().types ?? []) {
      if (!t || t.category === 'coffre' || t.festive || String(t.id).startsWith('festif_')) continue;
      map.set(t.id, { id: t.id, names: t.names ?? null, category: t.category, rarity: t.rarity, icon: t.icon ?? null, image: t.image ?? null,
        color: t.color ?? null, minDepth: t.minDepth ?? 0, reward: Number(t.reward) || 0 });
    }
    _matCache = map; _matAt = Date.now();
  }
  return _matCache;
}
const _isMaterial = id => materials().has(id);

/**
 * Ressources NON minières (#136, vision du propriétaire du 18/12 : bois d'arbre, fer raffiné de la forge, pièces
 * d'atelier…). Aucune enum : chaque SOURCE enregistre une fonction qui renvoie ses descripteurs
 * ({ id, names: {fr,en,nl,es}, category?, rarity?, icon?, image?, color? }). L'inventaire (`inventory_stock`) accepte
 * déjà n'importe quel identifiant. `materials()` reste le minage SEUL (runes, bombes, revente, Auto-Dig hors ligne,
 * monuments) : une ressource ajoutée ici n'entre jamais dans ces mécaniques sans décision explicite.
 * Source enregistrée : « smelting » (#181, lingots), vide tant que la fonte n'est pas publique.
 */
const RESOURCE_ID_RE = /^[a-z][a-z0-9_]{1,47}$/;
const _resourceSources = new Map();
function registerResourceSource(source, fn) {
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(String(source)) || source === 'mining' || typeof fn !== 'function') {
    throw new Error(`registerResourceSource : source invalide (${source})`);
  }
  _resourceSources.set(source, fn);
}
/** Catalogue commun des ressources : minage d'abord (prioritaire en cas de doublon d'identifiant), puis les sources. */
const resources = () => viewCache.once('monuments.resources', _readResources);   // #252
function _readResources() {
  const out = new Map();
  for (const [id, m] of materials()) out.set(id, { ...m, source: 'mining' });
  for (const [source, fn] of _resourceSources) {
    let list = [];
    try { list = fn() || []; } catch (err) { console.warn(`[monuments] Source de ressources ${source} illisible : ${err.message}`); list = []; }
    for (const r of list) {
      if (!r || !RESOURCE_ID_RE.test(String(r.id)) || out.has(r.id)) continue;
      out.set(r.id, { id: r.id, names: r.names ?? null, category: r.category ?? 'resource', rarity: r.rarity ?? null, icon: r.icon ?? null,
        image: r.image ?? null, color: r.color ?? null, minDepth: null, reward: 0, source });
    }
  }
  return out;
}

// ── Portée et stock ─────────────────────────────────────────────────────────────

/** Portée de l'INVENTAIRE du compte ; 404 identique pour « fermé », « pas pour toi » et invité (aucune énumération). */
function scopeFor(userId) {
  const a = previews.access(INV_KEY, userId);
  if (!a.allowed) throw new MonumentError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a.sandbox ? 'sandbox' : 'real';
}

/**
 * Accès aux MONUMENTS : exige les deux drapeaux. Portée réelle seulement si les deux sont publics pour ce
 * compte ; sinon bac à sable, avec le stock de TEST de l'inventaire (s'il est en bac à sable) ou celui des
 * monuments (inventaire réel, monuments en avant-première : stock de test injecté par l'admin, jamais le réel).
 * null si le compte n'y a pas accès.
 */
function monAccess(userId) {
  const inv = previews.access(INV_KEY, userId);
  const mon = previews.access(MON_KEY, userId);
  if (!inv.allowed || !mon.allowed) return null;
  const sandbox = inv.sandbox || mon.sandbox;
  return { scope: sandbox ? 'sandbox' : 'real', stockKey: sandbox ? (inv.sandbox ? INV_KEY : MON_KEY) : null };
}
function _monMust(userId) {
  const a = monAccess(userId);
  if (!a) throw new MonumentError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return a;
}

/** Ce que ce compte voit (aucune erreur : sert à afficher ou non l'onglet). */
function accessInfo(userId) {
  const inv = previews.access(INV_KEY, userId);
  const mon = inv.allowed ? monAccess(userId) : null;
  return { inventory: inv.allowed, monuments: !!mon, sandbox: inv.allowed && (inv.sandbox || mon?.scope === 'sandbox') };
}

function stockOf(scope, userId, key = INV_KEY) {
  const out = {};
  if (scope === 'sandbox') { for (const r of previews.stock(key, userId)) out[r.item] = r.qty; return out; }
  for (const r of conn().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ? AND qty > 0').all(userId)) out[r.item] = r.qty;
  return out;
}

function _adjust(scope, userId, item, delta, { kind, ref = null, key = INV_KEY }) {
  if (scope === 'sandbox') return previews.adjustStock(key, userId, item, delta, { kind, idem: ref ? `${kind}:${ref}` : null }).qty;
  const cur = conn().prepare('SELECT qty FROM inventory_stock WHERE user_id = ? AND item = ?').get(userId, item)?.qty ?? 0;
  const qty = cur + delta;
  if (qty < 0) throw new MonumentError(409, 'Stock insuffisant.', 'insufficient_stock');
  conn().prepare(`INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, ?, ?)
    ON CONFLICT(user_id, item) DO UPDATE SET qty = excluded.qty, updated_at = datetime('now')`).run(userId, item, qty);
  conn().prepare('INSERT INTO inventory_ledger (user_id, kind, item, delta, qty_after, ref) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId, kind, item, delta, qty, ref);
  return qty;
}

function _validatedCounts(userId) {
  const out = {};
  for (const r of conn().prepare("SELECT stat, value FROM badge_player_stats WHERE user_id = ? AND stat LIKE 'blocks:%'").all(userId)) {
    if (r.value > 0) out[r.stat.slice(7)] = r.value;
  }
  return out;
}

/**
 * Après chaque sauvegarde acceptée (APRÈS badges.processSave) : crédite l'écart des blocs validés par type.
 * Ne fait rien si la fonctionnalité n'est pas ouverte à ce compte. Retourne { scope, credited } ou null.
 */
function processSave(userId) {
  const a = previews.access(INV_KEY, userId);
  if (!a.allowed) return null;
  const scope = a.sandbox ? 'sandbox' : 'real';
  return db.runTransaction(() => {
    const counts = _validatedCounts(userId);
    const cur = conn().prepare('SELECT counts FROM inventory_cursors WHERE scope = ? AND user_id = ?').get(scope, userId);
    conn().prepare(`INSERT INTO inventory_cursors (scope, user_id, counts) VALUES (?, ?, ?)
      ON CONFLICT(scope, user_id) DO UPDATE SET counts = excluded.counts, updated_at = datetime('now')`).run(scope, userId, JSON.stringify(counts));
    if (!cur) return { scope, credited: {}, started: true };   // premier passage : aucun rétro-crédit
    let prev = {};
    try { prev = JSON.parse(cur.counts) || {}; } catch (_) { prev = {}; }
    let deltas = {};
    for (const [id, n] of Object.entries(counts)) {
      const d = n - (prev[id] ?? 0);
      if (d > 0 && _isMaterial(id)) deltas[id] = d;
    }
    // Runes de transmutation (#144) : un effet actif remplace des blocs ordinaires par le matériau choisi, dans CETTE
    // transaction (point de sauvegarde : une erreur de rune n'empêche jamais le crédit ordinaire).
    let rune = null;
    if (Object.keys(deltas).length) {
      try { rune = db.runTransaction(() => require('./runes').convertCredits(scope, userId, deltas)); }
      catch (err) { console.error('[inventaire] runes', err.message); rune = null; }
      if (rune) deltas = rune.deltas;
    }
    const credited = {};
    for (const [id, d] of Object.entries(deltas)) { _adjust(scope, userId, id, d, { kind: 'mined' }); credited[id] = d; }
    if (rune && rune.credit) {
      _adjust(scope, userId, rune.credit.item, rune.credit.qty, { kind: 'rune', ref: rune.credit.ref });
      credited[rune.credit.item] = (credited[rune.credit.item] ?? 0) + rune.credit.qty;
    }
    // Récolte de base ×2 dès 250 m (#266) : même bloc, donc aussi pour une rune ou l'Auto-Dig ; les bonus à la main s'ajoutent ensuite (harvest.js)
    for (const [id, n] of Object.entries(require('./miningRules').deepExtra(userId, credited))) { _adjust(scope, userId, id, n, { kind: 'mined_deep' }); credited[id] += n; }
    return { scope, credited, ...(rune && rune.effectId ? { rune: { effectId: rune.effectId, item: rune.credit?.item ?? null, qty: rune.credit?.qty ?? 0, remaining: rune.remaining } } : {}) };
  });
}

// ── Monuments ───────────────────────────────────────────────────────────────────

const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
function _row(r) {
  return r && { id: r.id, slug: r.slug, eventKey: r.event_key, names: _json(r.names, {}), descriptions: _json(r.descriptions, {}),
    rewardNote: _json(r.reward_note, {}), recipe: _json(r.recipe, []), startsAt: r.starts_at, endsAt: r.ends_at, status: r.status,
    visibility: r.visibility, icon: r.icon, sortOrder: r.sort_order, imageSha: r.image_sha, imageCandidateSha: r.image_candidate_sha,
    imageState: _json(r.image_state, null), imagePrompt: r.image_prompt, stages: _json(r.stages, []), parts: _json(r.parts, null), createdAt: r.created_at, updatedAt: r.updated_at, updatedBy: r.updated_by };
}
const getMonument = id => _row(conn().prepare('SELECT * FROM monuments WHERE id = ?').get(Number(id)));
const allMonuments = () => conn().prepare('SELECT * FROM monuments ORDER BY sort_order, id').all().map(_row);

/** Chantier à dons libres archivé avant d'être achevé (#261) : retiré, donc absent des écrans joueur. Achevé, il reste dans la galerie. */
const _retired = (m, scope) => !!m && !m.parts && m.status === 'archived' && !_progressOf(scope, m).complete;

function _visibleIn(m, scope) {
  if (!m || m.status === 'draft' || _retired(m, scope)) return false;
  if (m.parts) return scope === 'real' && m.visibility === 'public' && !!m.parts.lockedAt;   // #210 : jamais de part de TEST
  return scope === 'sandbox' ? VISIBILITY.includes(m.visibility) : m.visibility === 'public';
}

// Un don rendu (#261) reste au journal mais ne compte plus : ni progression, ni contributeurs, même si le chantier est rouvert un jour.
const NOT_REFUNDED = 'id NOT IN (SELECT contribution_id FROM monument_refunds)';
function _given(scope, monumentId) {
  const out = {};
  for (const r of conn().prepare(`SELECT item, SUM(qty) q FROM monument_contributions WHERE scope = ? AND monument_id = ? AND ${NOT_REFUNDED} GROUP BY item`).all(scope, monumentId)) out[r.item] = r.q;
  return out;
}

function _progress(m, given) {
  let need = 0, done = 0;
  const items = m.recipe.map(x => {
    const g = Math.min(given[x.item] ?? 0, x.qty);
    need += x.qty; done += g;
    return { item: x.item, need: x.qty, given: g, remaining: x.qty - g };
  });
  return { items, need, done, percent: need ? Math.floor((done / need) * 1000) / 10 : 0, complete: need > 0 && done >= need };
}

/** Progression d'un monument, quel que soit son type : matériaux donnés (#132) ou parts (#210). */
const _progressOf = (scope, m) => (m.parts ? Parts.progress(m, scope) : _progress(m, _given(scope, m.id)));

function _phase(m, prog, nowMs) {
  if (prog.complete) return 'completed';
  if (m.status === 'archived' || nowMs >= Date.parse(m.endsAt)) return 'ended';
  if (nowMs < Date.parse(m.startsAt)) return 'upcoming';
  return 'open';
}

const _uname = id => db.getUserById(id)?.username ?? `#${id}`;

/** Classement des contributeurs : part du besoin total apportée (en points de %), puis unités, puis ancienneté. */
function _contributors(scope, m, limit = 10) {
  if (m.parts) {
    const all = scope === 'real' ? Parts.contributors(m).map(e => ({ ...e, username: _uname(e.userId) })) : [];
    return { top: all.slice(0, limit), all, count: all.length };
  }
  const need = Object.fromEntries(m.recipe.map(x => [x.item, x.qty]));
  const rows = conn().prepare(`SELECT user_id, item, SUM(qty) q, MIN(id) first FROM monument_contributions
      WHERE scope = ? AND monument_id = ? AND user_id > 0 AND ${NOT_REFUNDED} AND ${db.NOT_QA('user_id')} GROUP BY user_id, item`).all(scope, m.id);
  const by = new Map();
  const total = Object.values(need).reduce((a, b) => a + b, 0) || 1;
  for (const r of rows) {
    const e = by.get(r.user_id) ?? { userId: r.user_id, units: 0, share: 0, first: r.first };
    e.units += r.q; e.share += r.q / total * 100; e.first = Math.min(e.first, r.first);
    by.set(r.user_id, e);
  }
  const all = [...by.values()].sort((a, b) => b.share - a.share || b.units - a.units || a.first - b.first)
    .map((e, i) => ({ rank: i + 1, userId: e.userId, username: _uname(e.userId), units: e.units, share: Math.round(e.share * 10) / 10 }));
  return { top: all.slice(0, limit), all, count: all.length };
}

function _imageUrl(sha) { return sha ? `/media/blocks/${sha}.webp` : null; }

// ── Stades illustrés (#132, GO du propriétaire du 19/12/2026) ───────────────────
// Un monument porte une liste de stades { at: seuil 0–100 (%), image: 'asset:<nom>' | 'sha:<16 hex>' }. Le stade
// affiché est décidé ICI, par le serveur : le plus haut seuil atteint par la progression réelle (ou de test) du
// monument ; le stade 100 n'est montré QUE si le monument est achevé (tous les matériaux complets), jamais à 99,9 %.
// Aucun stade configuré ou aucun stade atteint → null : le client retombe sur l'image unique ou le pictogramme.
// Bibliothèque d'illustrations livrées avec le jeu : public/assets/monuments/v1/<nom>-640.webp (+ -320 vignette),
// produites hors ligne par tools/monuments/ (une image par appel) ; ou une image IA du panel (block_ai_images).

let _assetCache = null, _assetAt = 0;
/** Illustrations livrées : nom → { version } (version = empreinte courte des deux fichiers, pour le cache immuable). */
function stageAssets() {
  if (_assetCache && Date.now() - _assetAt < 60_000) return _assetCache;
  const out = new Map();
  try {
    for (const f of fs.readdirSync(STAGE_ASSET_DIR).sort()) {
      const m = /^(.+)-640\.webp$/.exec(f);
      if (!m || !STAGE_ASSET_RE.test(m[1]) || !fs.existsSync(path.join(STAGE_ASSET_DIR, `${m[1]}-320.webp`))) continue;
      const h = crypto.createHash('sha256');
      for (const n of [f, `${m[1]}-320.webp`]) h.update(fs.readFileSync(path.join(STAGE_ASSET_DIR, n)));
      out.set(m[1], { version: h.digest('hex').slice(0, 10) });
    }
  } catch (_) { /* dossier absent : aucune illustration livrée */ }
  _assetCache = out; _assetAt = Date.now();
  return out;
}

/** URLs d'une image de stade : { big, thumb } ou null si la source a disparu (repli côté client). */
function stageImage(ref) {
  const s = String(ref ?? '');
  if (s.startsWith('asset:')) {
    const name = s.slice(6), a = stageAssets().get(name);
    if (!a) return null;
    const u = n => `/assets/monuments/v1/${name}-${n}.webp?v=${a.version}`;
    return { big: u(STAGE_SIZES.big), thumb: u(STAGE_SIZES.thumb) };
  }
  if (s.startsWith('sha:') && SHA_RE.test(s.slice(4))) { const u = _imageUrl(s.slice(4)); return { big: u, thumb: u }; }
  return null;
}

/** Validation d'une liste de stades venue du panel (ou d'une décision). Rend la liste triée par seuil. */
function _stages(v) {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > STAGE_MAX) throw new MonumentError(400, `Stades : au plus ${STAGE_MAX}.`, 'bad_stages');
  const seen = new Set();
  const out = v.map(x => {
    const at = Number(x?.at);
    const image = String(x?.image ?? '').trim();
    if (!Number.isInteger(at) || at < 0 || at > 100) throw new MonumentError(400, 'Stade : seuil entier entre 0 et 100 %.', 'bad_stages');
    if (seen.has(at)) throw new MonumentError(400, `Stade ${at} % en double.`, 'bad_stages');
    seen.add(at);
    if (image.startsWith('asset:')) {
      if (!stageAssets().has(image.slice(6))) throw new MonumentError(400, `Stade ${at} % : illustration « ${image.slice(6, 60)} » introuvable.`, 'bad_stage_image');
    } else if (image.startsWith('sha:')) {
      const sha = image.slice(4);
      let found = false;
      try { found = SHA_RE.test(sha) && !!require('./blockAi').getImage(sha); } catch (_) { found = false; }
      if (!found) throw new MonumentError(400, `Stade ${at} % : image IA « ${sha.slice(0, 20)} » introuvable.`, 'bad_stage_image');
    } else throw new MonumentError(400, `Stade ${at} % : image « asset:… » ou « sha:… » attendue.`, 'bad_stage_image');
    return { at, image };
  });
  return out.sort((a, b) => a.at - b.at);
}

/** Stade atteint (décision serveur) : { at, big, thumb } ; 100 seulement si achevé. Et le prochain seuil, s'il existe. */
function stageOf(m, prog) {
  const list = (m.stages ?? []).filter(s => Number.isInteger(s.at));
  if (!list.length) return { stage: null, nextAt: null };
  let cur = null;
  for (const s of list) {
    const reached = s.at >= 100 ? prog.complete : (prog.complete || (prog.need > 0 && prog.done * 100 >= s.at * prog.need));
    if (reached && (!cur || s.at > cur.at)) cur = s;
  }
  const next = list.slice().sort((a, b) => a.at - b.at).find(s => s.at > (cur ? cur.at : -1));
  const img = cur ? stageImage(cur.image) : null;
  return { stage: cur && img ? { at: cur.at, ...img } : null, nextAt: prog.complete ? null : (next ? next.at : null) };
}

function _playerMonument(scope, m, userId, nowMs, stock = null) {
  const prog = _progressOf(scope, m);
  const c = _contributors(scope, m);
  const mine = c.all.find(x => x.userId === userId) ?? null;
  const myItems = {};
  for (const r of conn().prepare(`SELECT item, SUM(qty) q FROM monument_contributions WHERE scope = ? AND monument_id = ? AND user_id = ? AND ${NOT_REFUNDED} GROUP BY item`)
    .all(scope, m.id, userId)) myItems[r.item] = r.q;
  return {
    id: m.id, slug: m.slug, eventKey: m.eventKey, names: m.names, descriptions: m.descriptions, rewardNote: m.rewardNote, icon: m.icon,
    image: _imageUrl(m.imageSha), startsAt: m.startsAt, endsAt: m.endsAt, phase: _phase(m, prog, nowMs),
    ...(({ stage, nextAt }) => ({ stage, nextStageAt: nextAt }))(stageOf(m, prog)),
    progress: prog, contributors: c.top.map(({ userId: _u, ...x }) => ({ ...x, me: _u === userId })), contributorCount: c.count,
    mine: mine ? { rank: mine.rank, units: mine.units, share: mine.share, items: myItems } : null,
    ...(m.parts ? { parts: Parts.playerInfo(m, userId, _phase(m, prog, nowMs), stock ?? stockOf('real', userId), nowMs), brought: _given('real', m.id) } : {}),
  };
}

/** Vue joueur : stock, matériaux, monuments visibles dans sa portée (ouverts, à venir, terminés, galerie). */
const RARITY_RANK = { commun: 0, 'peu-commun': 1, rare: 2, epique: 3, legendaire: 4 };

/**
 * Vue joueur : inventaire (sa portée) et, si le drapeau « monuments » l'autorise, monuments visibles dans la
 * portée des dons (ouverts, à venir, terminés, galerie) avec le stock utilisable pour donner.
 * Tri par défaut demandé par le propriétaire (16/12) : rareté décroissante, puis quantité, puis identifiant.
 */
function playerView(userId, { nowMs = Date.now() } = {}) {
  const scope = scopeFor(userId);
  const stock = stockOf(scope, userId);
  const mats = resources(), from = origins.all(mats), harvest = require('./harvest'), rests = scope === 'real' ? harvest.restOf(userId) : {};
  const items = Object.entries({ ...Object.fromEntries(Object.keys(rests).map(id => [id, 0])), ...stock }).filter(([id, q]) => q > 0 || rests[id] > 0).map(([id, qty]) => {
    const t = mats.get(id);
    // #168 : ressource NON minière (source enregistrée) → nom et visuel du serveur (le client ne la connaît pas par le catalogue de blocs)
    const rest = rests[id] ? { rest: rests[id] } : {};   // #210 : centièmes de bonus en attente
    const extra = t && t.source && t.source !== 'mining' ? { names: t.names ?? null, image: t.image ?? null, source: t.source } : {};
    return { item: id, qty, origins: from.get(id) ?? [], category: t?.category ?? null, rarity: t?.rarity ?? null, icon: t?.icon ?? null, minDepth: t?.minDepth ?? 0, ...rest, ...extra };
  }).sort((a, b) => (RARITY_RANK[b.rarity] ?? -1) - (RARITY_RANK[a.rarity] ?? -1) || b.qty - a.qty || a.item.localeCompare(b.item));
  const cur = conn().prepare('SELECT created_at FROM inventory_cursors WHERE scope = ? AND user_id = ?').get(scope, userId);
  const ma = monAccess(userId);
  let monuments = [], monumentStock = {};
  if (ma) {
    monumentStock = ma.scope === scope && (ma.stockKey ?? INV_KEY) === INV_KEY ? stock : stockOf(ma.scope, userId, ma.stockKey);
    monuments = allMonuments().filter(m => _visibleIn(m, ma.scope)).map(m => _playerMonument(ma.scope, m, userId, nowMs, monumentStock));
  }
  return { scope, sandbox: scope === 'sandbox', collectingSince: cur?.created_at ?? null, stock: items,
    totalUnits: items.reduce((a, b) => a + b.qty, 0),
    crafted: scope === 'real' ? origins.owned(userId).map(x => ({ ...x, origins: from.get(x.item) ?? [] })) : [],   // #226 : clés et sacoches, lecture seule
    monumentsEnabled: !!ma, monumentsSandbox: ma?.scope === 'sandbox', monumentStock, monuments,
    harvest: scope === 'real' ? harvest.totalsOf(userId) : {},
    myMonuments: ma?.scope === 'real' ? Parts.rewards(userId) : [] };
}

/** Ancien lien ou page restée ouverte (#261) : dit que le chantier est retiré (410), seulement s'il était public ; sinon 404 habituel. */
function _refuseRetired(m, scope) {
  if (_retired(m, scope) && (scope === 'sandbox' || m.visibility === 'public')) throw new MonumentError(410, 'Ce chantier a été retiré.', 'retired');
}

/** Journal du joueur (portée courante) : dons faits, plus derniers dons de tous sur un monument. */
function history(userId, { monumentId = null, limit = 30 } = {}) {
  const { scope } = _monMust(userId);
  const n = Math.max(1, Math.min(100, Number(limit) || 30));
  const mine = conn().prepare(`SELECT c.id, c.monument_id, c.item, c.qty, c.created_at FROM monument_contributions c
      WHERE c.scope = ? AND c.user_id = ? ORDER BY c.id DESC LIMIT ?`).all(scope, userId, n)
    .map(r => ({ id: r.id, monumentId: r.monument_id, item: r.item, qty: r.qty, at: r.created_at }));
  let recent = [];
  if (monumentId != null) {
    const m = getMonument(monumentId);
    _refuseRetired(m, scope);
    if (!_visibleIn(m, scope)) throw new MonumentError(404, 'Monument introuvable.', 'not_found');
    recent = conn().prepare(`SELECT id, user_id, item, qty, created_at FROM monument_contributions WHERE scope = ? AND monument_id = ?
        ORDER BY id DESC LIMIT ?`).all(scope, m.id, n)
      .map(r => ({ id: r.id, username: _uname(r.user_id), me: r.user_id === userId, item: r.item, qty: r.qty, at: r.created_at }));
  }
  return { scope, mine, recent };
}

/**
 * Don volontaire : `qty` de `item` du stock du joueur vers le monument `monumentId`. Une seule transaction :
 * contrôles (portée, monument visible et ouvert, matériau de la recette, besoin restant, stock), débit, crédit,
 * journal. `requestId` obligatoire (8–64 caractères) : un renvoi rend le don déjà enregistré, sans second débit.
 */
function contribute(userId, monumentId, { item, qty, requestId } = {}, { nowMs = Date.now() } = {}) {
  const { scope, stockKey } = _monMust(userId);
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new MonumentError(400, 'Clé de requête invalide.', 'bad_request_id');
  const it = String(item ?? '');
  const n = Number(qty);
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_GIVE) throw new MonumentError(400, 'Quantité invalide.', 'bad_qty');
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT * FROM monument_contributions WHERE scope = ? AND user_id = ? AND request_id = ?').get(scope, userId, req);
    if (dup) {
      if (dup.monument_id !== Number(monumentId) || dup.item !== it || dup.qty !== n) throw new MonumentError(409, 'Clé de requête déjà utilisée pour un autre don.', 'request_reused');
      return { duplicate: true, contribution: { id: dup.id, item: dup.item, qty: dup.qty }, stockLeft: stockOf(scope, userId, stockKey ?? INV_KEY)[it] ?? 0 };
    }
    const m = getMonument(monumentId);
    _refuseRetired(m, scope);
    if (!_visibleIn(m, scope)) throw new MonumentError(404, 'Monument introuvable.', 'not_found');
    if (m.parts) throw new MonumentError(409, 'Ce monument se construit par participations.', 'parts_only');
    const line = m.recipe.find(x => x.item === it);
    if (!line) throw new MonumentError(400, 'Ce matériau n\'entre pas dans ce monument.', 'not_in_recipe');
    const prog = _progress(m, _given(scope, m.id));
    const phase = _phase(m, prog, nowMs);
    if (phase === 'completed') throw new MonumentError(409, 'Monument déjà terminé.', 'completed');
    if (phase !== 'open') throw new MonumentError(409, phase === 'upcoming' ? 'Monument pas encore ouvert.' : 'Monument fermé.', phase);
    const remaining = prog.items.find(x => x.item === it).remaining;
    if (remaining <= 0) throw new MonumentError(409, 'Ce matériau est déjà complet pour ce monument.', 'item_complete');
    if (n > remaining) throw new MonumentError(409, `Il ne manque que ${remaining} pour ce matériau.`, 'over_need');
    const have = stockOf(scope, userId, stockKey ?? INV_KEY)[it] ?? 0;
    if (n > have) throw new MonumentError(409, 'Stock insuffisant.', 'insufficient_stock');
    const left = _adjust(scope, userId, it, -n, { kind: 'contribute', ref: req, key: stockKey ?? INV_KEY });
    const id = conn().prepare('INSERT INTO monument_contributions (scope, monument_id, user_id, item, qty, request_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(scope, m.id, userId, it, n, req).lastInsertRowid;
    const after = _progress(m, _given(scope, m.id));
    if (after.complete) _snapshotCompletion(scope, m, Number(id));
    return { duplicate: false, contribution: { id, item: it, qty: n }, stockLeft: left, remaining: remaining - n, completed: after.complete,
      monument: _playerMonument(scope, m, userId, nowMs) };
  });
}

// ── Administration ──────────────────────────────────────────────────────────────

function _texts(v, label, max, { required = false } = {}) {
  const src = v && typeof v === 'object' ? v : {};
  const out = {};
  for (const l of LANGS) {
    const t = String(src[l] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    if (t) out[l] = t;
  }
  if (required && !out.fr) throw new MonumentError(400, `${label} : le français est obligatoire.`, 'bad_text');
  return out;
}

function _recipe(v) {
  if (!Array.isArray(v) || !v.length || v.length > MAX_RECIPE) throw new MonumentError(400, `Recette : 1 à ${MAX_RECIPE} matériaux.`, 'bad_recipe');
  const seen = new Set();
  return v.map(x => {
    const item = String(x?.item ?? '').trim();
    const qty = Number(x?.qty);
    if (!_isMaterial(item)) throw new MonumentError(400, `Recette : « ${item.slice(0, 40)} » n'est pas un matériau du catalogue (coffres et blocs festifs exclus).`, 'bad_item');
    if (seen.has(item)) throw new MonumentError(400, `Recette : « ${item} » en double.`, 'bad_recipe');
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > MAX_NEED) throw new MonumentError(400, `Recette : quantité de « ${item} » entre 1 et ${MAX_NEED}.`, 'bad_qty');
    seen.add(item);
    return { item, qty };
  });
}

function _date(v, label) {
  const s = String(v ?? '').trim();
  if (!ISO_RE.test(s) || !Number.isFinite(Date.parse(s))) throw new MonumentError(400, `${label} : date ISO UTC attendue (ex. 2026-12-31T23:00:00Z).`, 'bad_date');
  return new Date(Date.parse(s)).toISOString().replace('.000Z', 'Z');
}

/**
 * Achèvement : fige UNE fois la liste complète des contributeurs (unités, part du besoin, rang, détail par
 * matériau, premier et dernier don). Sert de référence pour une attribution future traçable ; n'attribue rien.
 */
function _snapshotCompletion(scope, m, lastId) {
  if (conn().prepare('SELECT 1 FROM monument_completions WHERE scope = ? AND monument_id = ?').get(scope, m.id)) return false;
  const c = _contributors(scope, m, 0);
  const detail = conn().prepare(`SELECT user_id, item, SUM(qty) q, MIN(created_at) first_at, MAX(created_at) last_at FROM monument_contributions
      WHERE scope = ? AND monument_id = ? GROUP BY user_id, item`).all(scope, m.id);
  const list = c.all.map(x => {
    const rows = detail.filter(r => r.user_id === x.userId);
    return { rank: x.rank, userId: x.userId, units: x.units, share: x.share,
      items: Object.fromEntries(rows.map(r => [r.item, r.q])),
      firstAt: rows.map(r => r.first_at).sort()[0] ?? null, lastAt: rows.map(r => r.last_at).sort().pop() ?? null };
  });
  const need = m.parts ? m.parts.total : m.recipe.reduce((a, x) => a + x.qty, 0);
  conn().prepare('INSERT INTO monument_completions (scope, monument_id, last_contribution_id, need, contributors) VALUES (?, ?, ?, ?, ?)')
    .run(scope, m.id, lastId ?? null, need, JSON.stringify(list));
  if (scope === 'real') _audit(m.id, 'complete', { need, contributors: list.length, recipe: m.recipe }, 'serveur');
  return true;
}

/** Monument déjà achevé sans instantané (achevé avant l'ajout de la table) : figé au démarrage, une fois. */
function _backfillCompletions() {
  for (const m of allMonuments()) {
    for (const scope of ['real', 'sandbox']) {
      if (!_progressOf(scope, m).complete) continue;
      const last = conn().prepare('SELECT MAX(id) id FROM monument_contributions WHERE scope = ? AND monument_id = ?').get(scope, m.id).id;
      _snapshotCompletion(scope, m, last);
    }
  }
}

/** Achèvements figés (réels par défaut), avec pseudos actuels pour l'affichage admin. */
function completions(scope = 'real') {
  return conn().prepare('SELECT * FROM monument_completions WHERE scope = ? ORDER BY completed_at, monument_id').all(scope).map(r => ({
    scope: r.scope, monumentId: r.monument_id, completedAt: r.completed_at, lastContributionId: r.last_contribution_id, need: r.need,
    contributors: _json(r.contributors, []).map(x => ({ ...x, username: _uname(x.userId) })),
  }));
}

const _refundsOf = id => conn().prepare(`SELECT COUNT(*) gifts, COALESCE(SUM(r.qty), 0) units FROM monument_refunds r
  JOIN monument_contributions g ON g.id = r.contribution_id WHERE g.monument_id = ?`).get(id);
function _realGiven(id) { return conn().prepare("SELECT COUNT(*) n FROM monument_contributions WHERE scope = 'real' AND monument_id = ?").get(id).n; }

/** Création (bouton « Ajouter ») ou mise à jour. Une recette ne peut pas descendre sous ce qui est déjà donné en réel. */
function saveMonument(id, input = {}, { actor = 'admin', nowMs = Date.now() } = {}) {
  const before = id == null ? null : getMonument(id);
  if (id != null && !before) throw new MonumentError(404, 'Monument introuvable.', 'not_found');
  const b = { ...(before ?? {}) };
  if (id == null || input.slug !== undefined) {
    const slug = String(input.slug ?? '').trim().toLowerCase();
    if (!SLUG_RE.test(slug)) throw new MonumentError(400, 'Identifiant : 2 à 49 caractères a-z, 0-9, tiret.', 'bad_slug');
    if (before && before.slug !== slug) throw new MonumentError(400, 'L\'identifiant d\'un monument existant ne change pas.', 'slug_locked');
    b.slug = slug;
  }
  if (id == null || input.names !== undefined) b.names = _texts(input.names, 'Nom', 60, { required: true });
  if (input.descriptions !== undefined) b.descriptions = _texts(input.descriptions, 'Description', 280);
  if (input.rewardNote !== undefined) b.rewardNote = _texts(input.rewardNote, 'Récompense', 200);
  if (input.parts !== undefined) b.parts = input.parts;
  if (!b.parts && (id == null || input.recipe !== undefined)) b.recipe = _recipe(input.recipe);
  if (id == null || input.startsAt !== undefined) b.startsAt = _date(input.startsAt, 'Début');
  if (id == null || input.endsAt !== undefined) b.endsAt = _date(input.endsAt, 'Fin');
  if (Date.parse(b.endsAt) <= Date.parse(b.startsAt)) throw new MonumentError(400, 'La fin doit être après le début.', 'bad_dates');
  if (input.status !== undefined) { if (!STATUSES.includes(input.status)) throw new MonumentError(400, 'État : draft, active ou archived.', 'bad_status'); b.status = input.status; }
  if (input.visibility !== undefined) { if (!VISIBILITY.includes(input.visibility)) throw new MonumentError(400, 'Visibilité : preview ou public.', 'bad_visibility'); b.visibility = input.visibility; }
  if (input.stages !== undefined) b.stages = _stages(input.stages);
  if (input.eventKey !== undefined) b.eventKey = String(input.eventKey ?? '').trim().slice(0, 40) || null;
  if (input.icon !== undefined) b.icon = String(input.icon ?? '').trim().slice(0, 8) || '🎅';
  if (input.sortOrder !== undefined) { const s = Number(input.sortOrder); if (!Number.isSafeInteger(s) || Math.abs(s) > 9999) throw new MonumentError(400, 'Ordre invalide.', 'bad_order'); b.sortOrder = s; }
  b.status = b.status ?? 'draft'; b.visibility = b.visibility ?? 'preview';
  if (before && b.visibility === 'public' && before.visibility !== 'public' && input.go !== 'GO') {
    throw new MonumentError(400, 'Visibilité publique : tape « GO » (décision du propriétaire).', 'go_required');
  }
  const parts = Parts.guard(before, b, input, nowMs);   // #210 : null = dons libres
  if (parts) b.recipe = [];
  b.parts = parts;
  if (before && !parts) {
    const real = _given('real', before.id);
    for (const [it, q] of Object.entries(real)) {
      const line = b.recipe.find(x => x.item === it);
      if (!line || line.qty < q) throw new MonumentError(409, `Recette : ${q} « ${it} » déjà donnés par les joueurs, impossible de descendre en dessous.`, 'below_given');
    }
  }
  return db.runTransaction(() => {
    let mid = before?.id;
    const vals = [JSON.stringify(b.names), JSON.stringify(b.descriptions ?? {}), JSON.stringify(b.rewardNote ?? {}), JSON.stringify(b.recipe),
      b.startsAt, b.endsAt, b.status, b.visibility, b.icon ?? '🎅', b.sortOrder ?? 0, b.eventKey ?? null,
      b.stages && b.stages.length ? JSON.stringify(b.stages) : null, parts ? JSON.stringify(parts) : null, actor];
    if (!before) {
      if (conn().prepare('SELECT 1 FROM monuments WHERE slug = ?').get(b.slug)) throw new MonumentError(409, 'Identifiant déjà utilisé.', 'slug_taken');
      mid = conn().prepare(`INSERT INTO monuments (names, descriptions, reward_note, recipe, starts_at, ends_at, status, visibility, icon, sort_order, event_key, stages, parts, updated_by, slug)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...vals, b.slug).lastInsertRowid;
      _audit(mid, 'create', { slug: b.slug, recipe: b.recipe, status: b.status, visibility: b.visibility }, actor);
    } else {
      conn().prepare(`UPDATE monuments SET names = ?, descriptions = ?, reward_note = ?, recipe = ?, starts_at = ?, ends_at = ?, status = ?, visibility = ?,
        icon = ?, sort_order = ?, event_key = ?, stages = ?, parts = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`).run(...vals, before.id);
      const changes = {};
      for (const f of ['names', 'descriptions', 'rewardNote', 'recipe', 'startsAt', 'endsAt', 'status', 'visibility', 'icon', 'sortOrder', 'eventKey', 'stages', 'parts']) {
        if (JSON.stringify(before[f]) !== JSON.stringify(b[f] ?? before[f])) changes[f] = { from: before[f], to: b[f] };
      }
      _audit(before.id, 'update', changes, actor);
    }
    return getMonument(mid);
  });
}

/** Suppression : seulement sans aucun don réel (les dons de test de ce monument sont effacés avec lui). */
function deleteMonument(id, { actor = 'admin' } = {}) {
  const m = getMonument(id);
  if (!m) throw new MonumentError(404, 'Monument introuvable.', 'not_found');
  if (_realGiven(m.id)) throw new MonumentError(409, 'Des joueurs ont déjà donné : archive-le plutôt (la galerie et l\'historique restent).', 'has_real');
  return db.runTransaction(() => {
    const sb = conn().prepare("DELETE FROM monument_contributions WHERE scope = 'sandbox' AND monument_id = ?").run(m.id).changes;
    conn().prepare('DELETE FROM monuments WHERE id = ?').run(m.id);
    _audit(m.id, 'delete', { slug: m.slug, sandboxContributions: sb }, actor);
    return { deleted: true };
  });
}

function setImageState(id, patch) {
  const m = getMonument(id);
  if (!m) throw new MonumentError(404, 'Monument introuvable.', 'not_found');
  const sets = ['image_state = ?'], args = [JSON.stringify(patch.state ?? null)];
  if (patch.candidateSha !== undefined) { sets.push('image_candidate_sha = ?'); args.push(patch.candidateSha); }
  if (patch.prompt !== undefined) { sets.push('image_prompt = ?'); args.push(patch.prompt); }
  conn().prepare(`UPDATE monuments SET ${sets.join(', ')} WHERE id = ?`).run(...args, m.id);
}

/** Valide l'image candidate (elle devient l'image du monument) ou retire l'image. */
function validateImage(id, { action = 'validate', actor = 'admin' } = {}) {
  const m = getMonument(id);
  if (!m) throw new MonumentError(404, 'Monument introuvable.', 'not_found');
  if (action === 'validate') {
    if (!m.imageCandidateSha) throw new MonumentError(409, 'Aucune image candidate à valider.', 'no_candidate');
    conn().prepare('UPDATE monuments SET image_sha = image_candidate_sha, image_candidate_sha = NULL WHERE id = ?').run(m.id);
    _audit(m.id, 'image_validate', { sha: m.imageCandidateSha, previous: m.imageSha }, actor);
  } else if (action === 'discard') {
    conn().prepare('UPDATE monuments SET image_candidate_sha = NULL WHERE id = ?').run(m.id);
    _audit(m.id, 'image_discard', { sha: m.imageCandidateSha }, actor);
  } else if (action === 'remove') {
    conn().prepare('UPDATE monuments SET image_sha = NULL WHERE id = ?').run(m.id);
    _audit(m.id, 'image_remove', { sha: m.imageSha }, actor);
  } else throw new MonumentError(400, 'Action : validate, discard ou remove.', 'bad_action');
  return getMonument(m.id);
}

/**
 * Télémétrie de participation (portée réelle seulement, aucune donnée de test) demandée par le propriétaire le
 * 16/12 : combien de joueurs collectent, combien donnent, volumes sur 24 h / 7 j, par monument.
 */
function telemetry({ nowMs = Date.now() } = {}) {
  const c = conn();
  const since = h => new Date(nowMs - h * 3600_000).toISOString().replace('T', ' ').slice(0, 19);
  const d1 = since(24), d7 = since(24 * 7);
  const collectors = c.prepare("SELECT COUNT(*) n FROM inventory_cursors WHERE scope = 'real'").get().n;
  const holders = c.prepare('SELECT COUNT(DISTINCT user_id) n, COALESCE(SUM(qty), 0) units FROM inventory_stock WHERE qty > 0').get();
  const mined = h => c.prepare("SELECT COUNT(DISTINCT user_id) players, COALESCE(SUM(delta), 0) units FROM inventory_ledger WHERE kind IN ('mined', 'autodig_offline') AND created_at >= ?").get(h);
  const given = h => c.prepare("SELECT COUNT(DISTINCT user_id) players, COUNT(*) gifts, COALESCE(SUM(qty), 0) units FROM monument_contributions WHERE scope = 'real' AND created_at >= ?").get(h);
  const allGiven = c.prepare("SELECT COUNT(DISTINCT user_id) players, COUNT(*) gifts, COALESCE(SUM(qty), 0) units FROM monument_contributions WHERE scope = 'real'").get();
  const byMonument = c.prepare(`SELECT monument_id, COUNT(DISTINCT user_id) players, COUNT(*) gifts, SUM(qty) units FROM monument_contributions
      WHERE scope = 'real' GROUP BY monument_id`).all().map(r => ({ monumentId: r.monument_id, players: r.players, gifts: r.gifts, units: r.units }));
  return {
    inventory: { collectors, holders: holders.n, unitsHeld: holders.units, mined24h: mined(d1), mined7d: mined(d7) },
    monuments: { contributors: allGiven.players, gifts: allGiven.gifts, units: allGiven.units, last24h: given(d1), last7d: given(d7),
      participationPct: collectors ? Math.round(allGiven.players / collectors * 1000) / 10 : 0, byMonument },
  };
}

function adminView({ nowMs = Date.now() } = {}) {
  const inv = previews.settings(INV_KEY), mon = previews.settings(MON_KEY);
  const mons = allMonuments().map(m => {
    const scopes = {};
    for (const scope of ['sandbox', 'real']) {
      const prog = _progressOf(scope, m);
      const c = _contributors(scope, m, 20);
      scopes[scope] = { progress: prog, phase: _phase(m, prog, nowMs), contributors: c.top, contributorCount: c.count, stage: stageOf(m, prog).stage };
    }
    return { ...m, image: _imageUrl(m.imageSha), imageCandidate: _imageUrl(m.imageCandidateSha), realContributions: _realGiven(m.id), refunds: _refundsOf(m.id), scopes,
      stagesResolved: (m.stages ?? []).map(x => ({ ...x, url: stageImage(x.image)?.thumb ?? null })) };
  });
  const realStock = conn().prepare('SELECT COUNT(DISTINCT user_id) players, COALESCE(SUM(qty), 0) units FROM inventory_stock').get();
  const audit = conn().prepare('SELECT * FROM monument_audit ORDER BY id DESC LIMIT 60').all()
    .map(r => ({ id: r.id, createdAt: r.created_at, monumentId: r.monument_id, action: r.action, actor: r.actor, details: _json(r.details, null) }));
  return {
    feature: { inventory: inv.mode, monuments: mon.mode },
    telemetry: telemetry({ nowMs }),
    materials: [...materials().values()].map(t => ({ id: t.id, name: t.names?.fr ?? t.id, category: t.category, rarity: t.rarity, icon: t.icon, minDepth: t.minDepth })),
    stageAssets: [...stageAssets().entries()].map(([name, a]) => ({ name, url: `/assets/monuments/v1/${name}-${STAGE_SIZES.thumb}.webp?v=${a.version}` })),
    harvestOn: require('./harvest').enabled(), monuments: mons, realInventory: realStock, completions: completions('real'), audit, langs: LANGS, statuses: STATUSES, visibility: VISIBILITY,
  };
}

module.exports = {
  INV_KEY, MON_KEY, LANGS, MonumentError, NOEL_2026, OWNER_DECISIONS, init, applyOwnerDecisions, materials, resources, registerResourceSource, scopeFor, monAccess, accessInfo,
  stockOf, processSave, telemetry, adjustStock: _adjust, completions, NOEL_2026_RECIPES_V1,
  stageAssets, stageImage, stageOf, phaseOf: _phase, progressOf: _progressOf, snapshotCompletion: _snapshotCompletion,
  getMonument, allMonuments, playerView, history, contribute, saveMonument, deleteMonument, setImageState, validateImage, adminView,
};
