'use strict';
/**
 * farm.js — Ferme du village (#227, GO du propriétaire du 28/12/2026).
 *
 *   - BÂTIMENT `ferme` (type « farm », 2×2) : placement, niveaux et chantiers du moteur commun (server/village.js). Aucune parcelle, graine ni
 *     récolte ici : les cultures restent celles de server/crops.js, sur les parcelles libres du terrain. Sans lien avec l'ancien `champ` (#218).
 *   - EFFET unique et passif : `seedBonus` points ajoutés à la chance de retrouver la graine à la récolte, jamais au-delà du plafond de la plante
 *     (crops.seedChance). Ni rendement, ni durée, ni eau, ni graine produite. La chance est figée à la plantation : une amélioration ne change
 *     jamais une culture déjà semée. Pendant un chantier, le niveau acquis continue de compter.
 *   - DRAPEAU `farm` (#131) : OFF = plus de construction et plus de bonus pour les NOUVELLES plantations ; fermes et niveaux conservés.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');

const conn = () => db.getDb();
const KEY = 'farm', TYPE = 'ferme', KIND = 'farm';

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Constructible par ce compte : drapeau ET vraies cultures (une Ferme sans culture ne servirait à rien). */
function open(userId) {
  try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real' && require('./crops').scopeOf(userId, 'real') === 'real'; } catch (_) { return false; }
}
/** Points de chance donnés par un niveau de Ferme (table du panel). */
const bonusAt = level => (level > 0 ? village.effectsAt(TYPE, level)?.seedBonus ?? 0 : 0);
/** Points de chance de ce compte, d'après les bâtiments posés ; 0 sans Ferme ou drapeau fermé. */
function bonusOf(userId, buildings) {
  const b = (buildings || []).find(x => x.type === TYPE);
  return b && open(userId) ? bonusAt(b.level) : 0;
}

function init() { village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic())); }

const OWNER_DECISIONS = [
  { id: 'issue227-farm-beta-public-2026-12-29',
    note: 'GO du propriétaire du 28/12/2026 (#227, lot 2 : Ferme améliorable, +5 points de chance par niveau, 85 % au plus, bêta réelle après contrôles) + politique bêta #139 : Ferme ouverte à tous les inscrits' },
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
          .run(d.id, 'previews_farm', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[ferme] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[ferme] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, TYPE, KIND, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, bonusAt, bonusOf };
