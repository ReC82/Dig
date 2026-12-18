'use strict';
/**
 * collectionCards.js — Fiches de collection au format « carte à collectionner Dig » (#137).
 *
 * Simple interrupteur d'AFFICHAGE porté par les avant-premières (#131, clé `collection_cards`) : aucun drop, bonus,
 * possession ni économie n'est lu ou modifié ici. Off (panel 🧪 Avant-premières) = retour immédiat à l'ancienne fiche.
 *
 * Décision du propriétaire du 17/12/2026 (commentaire #137, 11:41 UTC) : après les tests, déployer ET activer pour tous
 * les testeurs inscrits. Appliquée UNE fois au démarrage (admin_config_decisions), jamais par-dessus un choix du panel.
 */

const db = require('./db');
const previews = require('./previews');

const KEY = 'collection_cards';
const conn = () => db.getDb();

/** Le compte voit-il les cartes ? Invité : non (ancienne fiche). */
function access(userId) {
  const a = previews.access(KEY, userId);
  return { enabled: !!a.allowed, mode: previews.settings(KEY).mode };
}

const OWNER_DECISIONS = [
  { id: 'issue137-public-collection-cards-2026-12-17',
    note: 'GO du propriétaire du 17/12/2026 (#137) : cartes de collection activées pour tous les inscrits après tests, affichage seul, réversible (OFF)' },
];

function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  const out = [];
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY);
        let done;
        if (s.updatedAt == null && s.mode === 'off') {
          previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
          done = { [KEY]: 'public' };
        } else done = { [KEY]: `inchangé (${s.mode})` };
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
          .run(d.id, `previews_${KEY}`, null, JSON.stringify(done), 'applied');
        return { id: d.id, done };
      });
      if (r) { console.log(`[cartes] Décision ${r.id} appliquée : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[cartes] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

/** GET /api/collection/cards → { enabled, mode } (invité : enabled false). */
function register(app, { limit }) {
  app.get('/api/collection/cards', limit.profile, (req, res) => {
    try { res.set('Cache-Control', 'no-store'); res.json(access(req.session.userId || null)); }
    catch (err) { console.error('[GET /api/collection/cards]', err); res.status(500).json({ error: 'Erreur serveur.' }); }
  });
}

module.exports = { KEY, OWNER_DECISIONS, access, applyOwnerDecisions, register };
