'use strict';
/**
 * roomsTrial.js — essai gratuit des salles enfouies (#249, règle #219) : trois blocs, une porte, six coups, puis l'essai isolé de la Tour des mineurs (#246).
 * Tout l'état est dans `preview_sandbox_state` : aucun bloc, porte, classement, compteur ni récompense réels.
 */
const Quick = require('./quickTrial');
const rooms = require('./rooms');
const { VillageError } = require('./village');

const BLOCKS = 3;
const trial = Quick.create({
  key: 'buried_rooms_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, blocks: 0, need: rooms.DEFAULTS.taps, hits: 0, visited: false }),
  actions: {
    mine(s) { if (s.blocks >= BLOCKS) throw Quick.stale(); s.blocks += 1; return {}; },
    dig(s, now, body) {
      if (s.blocks < BLOCKS) throw Quick.stale();
      const { from, to } = body;
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > s.need) throw new VillageError(400, 'Coups invalides.', 'bad_hits');
      if (to <= s.hits) return {};
      if (from !== s.hits) throw Quick.stale();
      s.hits = to; return {};
    },
    enter(s) { if (s.hits < s.need) throw Quick.stale(); s.visited = true; return {}; },
  },
});

function view(userId) {
  const s = trial.read(userId), found = s.blocks >= BLOCKS, open = s.hits >= s.need;
  let game = false;
  try { game = require('./towerTrial').trial.allowed(userId); } catch (_) { game = false; }
  return { trial: true, mode: trial.mode(userId), now: trial.now(), job: null, blocks: s.blocks, of: BLOCKS, visited: s.visited, game,
    door: found ? { id: 'essai', depth: 12, need: s.need, hits: s.hits, isNew: false, ...(open ? { room: 'echoes', mode: 'tower' } : {}) } : null };
}

const OPENING = { id: 'issue249-buried-rooms-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#249) : essai accéléré isolé des salles enfouies en 1 à 3 minutes, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/rooms', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, BLOCKS, OPENING, applyOpening, register };
