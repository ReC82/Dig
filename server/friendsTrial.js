'use strict';
/**
 * friendsTrial.js — essai gratuit des coups de main (#247, règle #219) : aider le chantier d'un ami simulé, puis en recevoir trois sur son propre chantier d'essai.
 * Mêmes règles que le vrai jeu (friendCore.js, réglages du panel) appliquées aux VRAIES durées ; seul l'affichage du temps est divisé par `SPEED`. Amis simulés,
 * étiquetés comme tels : aucun vrai joueur, ami, chantier, quota ni journal n'est lu ou modifié. Tout l'état est dans `preview_sandbox_state`.
 */
const Quick = require('./quickTrial');
const Core  = require('./friendCore');
const { settings } = require('./friends');
const { VillageError } = require('./village');

/** 6 h réelles = 2 minutes. */
const SPEED = 180, PLANNED = 6 * 3_600_000, FRIENDS = ['Lumi', 'Kobi', 'Tessa', 'Orin'];
const WHY = { site_done: 'Ce chantier vient de se terminer.', pair_today: 'Un seul coup de main par jour entre vous deux.', given_max: 'Tu as donné tous tes coups de main du jour.', received_max: 'Tous les coups de main du jour sont reçus.', site_max: 'Ce chantier a reçu toute l\'aide possible.' };
const site = now => ({ startedAt: now, endsAt: now + PLANNED / SPEED, helpers: [] });
const left = (x, now) => Math.max(0, x.endsAt - now) * SPEED;

/** Une aide de `who` sur le chantier `x` : même calcul, mêmes limites, temps réel. */
function give(s, x, who, now, given) {
  const st = settings(), l = left(x, now);
  const why = Core.limit({ left: l, site: x.helpers.length, received: x.helpers.length, given, pair: x.helpers.includes(who) }, st);
  if (why) throw new VillageError(409, WHY[why], why);
  const saved = Core.gain(PLANNED, l, st);
  x.endsAt -= saved / SPEED; x.helpers.push(who);
  return { who, savedMs: saved, beforeMs: l, afterMs: l - saved };
}

const trial = Quick.create({
  key: 'friends_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, step: 'visit', theirs: null, mine: null, last: null }),
  actions: {
    /** Village de l'ami simulé : son chantier démarre à la visite, pour qu'il reste toujours du temps à gagner. */
    visit(s, now) { if (s.step !== 'visit' || s.theirs) throw Quick.stale(); s.theirs = site(now); return {}; },
    help(s, now) { if (!s.theirs) throw Quick.stale(); s.last = give(s, s.theirs, FRIENDS[0], now, s.theirs.helpers.length); return { helped: s.last }; },
    start(s, now) { if (!s.theirs?.helpers.length || s.mine) throw Quick.stale(); s.step = 'mine'; s.mine = site(now); s.last = null; return {}; },
    receive(s, now, body) {
      if (!s.mine) throw Quick.stale();
      if (!FRIENDS.includes(body.who)) throw new VillageError(404, 'Ami inconnu.', 'unknown_user');
      s.last = give(s, s.mine, body.who, now, 0); return { helped: s.last };
    },
  },
});

function view(userId) {
  const s = trial.read(userId), now = trial.now(), st = settings();
  const show = x => x && { startedAt: x.startedAt, endsAt: x.endsAt, helpers: x.helpers, leftMs: left(x, now), gainMs: Core.gain(PLANNED, left(x, now), st) };
  return { mode: trial.mode(userId), now, stock: s.stock, job: null, step: s.step, theirs: show(s.theirs), mine: show(s.mine), last: s.last, friends: FRIENDS, speed: SPEED, plannedMs: PLANNED,
    done: !!s.mine && (left(s.mine, now) === 0 || s.mine.helpers.length >= Math.min(st.perSite, st.receivedPerDay)), rules: { pct: st.pct, capMin: st.capMin, perSite: st.perSite, receivedPerDay: st.receivedPerDay, givenPerDay: st.givenPerDay } };
}

const OPENING = { id: 'issue247-friends-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#247) : essai public isolé et accéléré des coups de main, amis simulés, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/friends', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, SPEED, PLANNED, FRIENDS, OPENING, applyOpening, register };
