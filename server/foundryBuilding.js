'use strict';
/**
 * foundryBuilding.js — Vraie Fonderie du village (#203, GO complet du propriétaire du 28/12/2026).
 *
 *   - BÂTIMENT `fonderie` (type « foundry », 2×2) du catalogue du village : placement, niveaux et chantiers du moteur commun. La fonte elle-même
 *     (recette, file unitaire, stock de sortie) est dans server/smelting.js ; tant que la Fonderie n'est pas posée, elle reste ouverte à la Forge.
 *   - DROIT GRATUIT : avoir une Forge offre UNE Fonderie, posée quand et où le joueur veut. Le droit se lit dans l'état du village et dans le journal
 *     en ajout seul (aucune table à tenir à jour) : il disparaît dès qu'une Fonderie a été posée, offerte OU payée. Sans Forge : prix du catalogue.
 *   - DRAPEAU `foundry_building` (#131), distinct de l'essai accéléré `foundry` : OFF = plus de nouvelle pose (« bientôt ») ; Fonderies posées,
 *     niveaux, stocks et lots en cours continuent, la fonte reste accessible.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');

const conn = () => db.getDb();
const KEY = 'foundry_building', TYPE = 'fonderie', KIND = 'foundry';

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Constructible par ce compte : drapeau ET fonte réelle (une Fonderie sans fonte ne servirait à rien). */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real' && require('./smelting').scopeOf(userId, 'real') === 'real'; } catch (_) { return false; }
}
/** Une Fonderie a-t-elle déjà été posée par ce compte ? Le journal garde la trace même si le bâtiment disparaît. */
const _everBuilt = uid => !!conn().prepare("SELECT 1 FROM village_ops WHERE scope = 'real' AND user_id = ? AND kind = 'build' AND json_extract(payload, '$.type') = ? LIMIT 1").get(uid, TYPE);
function offer({ scope, userId, state }) {
  if (scope !== 'real' || !open(userId)) return null;
  if (!state.buildings.some(b => b.kind === 'forge' && !b.test) || state.buildings.some(b => b.type === TYPE)) return null;
  return _everBuilt(userId) ? null : 'forge';
}

function init() {
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  village.registerBuildOffer(KIND, offer);
}

const OWNER_DECISIONS = [
  { id: 'issue203-foundry-building-public-2026-12-28',
    note: 'GO complet du propriétaire du 28/12/2026 (#203 : séparation réelle Forge / Fonderie, pose gratuite pour qui a une Forge, production unitaire, sans autre validation intermédiaire) + politique bêta #139 : Fonderie ouverte à tous les inscrits' },
];
/** Ouverture publique, une seule fois, et seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. */
function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
        if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
        c.prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, done }), actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, 'previews_foundry_building', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[fonderie] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[fonderie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, offer };
