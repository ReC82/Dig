/**
 * daily.js
 * Récompense quotidienne et série de connexion sur 7 jours.
 * Dépend de : GameState
 */
const Daily = {

  // ── Récompenses (jour 1 → 7) ─────────────────────────────────────────────
  REWARDS: [
    { day: 1, coins:  50, gems: 0, boost: null,                    icon: '💰' },
    { day: 2, coins: 150, gems: 0, boost: null,                    icon: '💰' },
    { day: 3, coins:   0, gems: 1, boost: null,                    icon: '💎' },
    { day: 4, coins: 400, gems: 0, boost: null,                    icon: '💰' },
    { day: 5, coins:   0, gems: 2, boost: null,                    icon: '💎' },
    { day: 6, coins: 100, gems: 0, boost: { mult: 2, minutes: 5 }, icon: '⚡' },
    { day: 7, coins: 600, gems: 4, boost: null,                    icon: '🎁' },
  ],

  // ── Dates ─────────────────────────────────────────────────────────────────

  getToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  getYesterday() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  // ── État ──────────────────────────────────────────────────────────────────

  isAvailable() {
    return GameState.daily.lastClaimDate !== this.getToday();
  },

  /**
   * Retourne le numéro du jour qui sera réclamé au prochain claim (1–7).
   * - Jamais réclamé           → 1
   * - Déjà réclamé aujourd'hui → jour déjà réclamé (inchangé)
   * - Réclamé hier             → jour suivant (cycle 1–7)
   * - Série brisée             → 1 (repart du début)
   */
  getNextDay() {
    const last = GameState.daily.lastClaimDate;
    if (!last)                       return 1;
    if (last === this.getToday())    return GameState.daily.streakDay;
    if (last === this.getYesterday()) return (GameState.daily.streakDay % 7) + 1;
    return 1;
  },

  // ── Réclamation ───────────────────────────────────────────────────────────

  claim() {
    if (!this.isAvailable()) return null;

    const day    = this.getNextDay();
    const reward = this.REWARDS[day - 1];

    if (reward.coins > 0) GameState.addCoins(reward.coins);
    if (reward.gems  > 0) GameState.gems += reward.gems;
    if (reward.boost) GameState.setCoinBoost(reward.boost.mult, reward.boost.minutes * 60_000);

    GameState.daily.lastClaimDate = this.getToday();
    GameState.daily.streakDay     = day;
    this.record({ date: GameState.daily.lastClaimDate, day, reward });

    return { reward, day };
  },

  // ── Reçus (#116) ──────────────────────────────────────────────────────────
  // Reçus gardés dans la sauvegarde (synchronisée sur le compte) : date, jour et montant réellement
  // crédité par claim() ci-dessus. Aucun reçu n'est fabriqué pour une réclamation d'avant #116.

  HISTORY_MAX: 30,

  record({ date, day, reward }) {
    const list = Array.isArray(GameState.daily.history) ? GameState.daily.history : [];
    if (list.some(h => h.date === date)) return;   // un seul reçu par date (rejeu impossible)
    list.unshift({
      date, day,
      coins: reward.coins > 0 ? reward.coins : 0,
      gems:  reward.gems  > 0 ? reward.gems  : 0,
      boost: reward.boost ? { mult: reward.boost.mult, minutes: reward.boost.minutes } : null,
    });
    GameState.daily.history = list.slice(0, this.HISTORY_MAX);
  },

  /** Reçus valides (sauvegarde lue telle quelle, entrées invalides ignorées), plus récents d'abord. */
  sanitizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (const h of raw) {
      if (!h || typeof h !== 'object' || typeof h.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(h.date) || seen.has(h.date)) continue;
      const day = Number(h.day);
      if (!Number.isInteger(day) || day < 1 || day > 7) continue;
      const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
      const b = h.boost && typeof h.boost === 'object' && Number(h.boost.mult) > 1 && Number(h.boost.minutes) > 0
        ? { mult: Number(h.boost.mult), minutes: Number(h.boost.minutes) } : null;
      seen.add(h.date);
      out.push({ date: h.date, day, coins: num(h.coins), gems: Math.trunc(num(h.gems)), boost: b });
    }
    out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return out.slice(0, this.HISTORY_MAX);
  },

  /** Reçu d'une date précise (ou null). */
  receiptFor(date) {
    const list = Array.isArray(GameState.daily.history) ? GameState.daily.history : [];
    return list.find(h => h.date === date) ?? null;
  },

  /** Date (AAAA-MM-JJ) décalée de `delta` jours depuis `iso` (calendrier civil, sans fuseau). */
  shiftDate(iso, delta) {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  },

  /**
   * État des 7 cases de la série en cours (#116) : pour chaque jour, statut et date.
   *   - received  : réclamé dans la série en cours (date = jour de réclamation) ;
   *   - available : à réclamer aujourd'hui ;
   *   - upcoming  : à venir (date prévue si la série continue).
   * Même logique que l'affichage existant (série continue si réclamé hier ou aujourd'hui).
   */
  cells() {
    const today = this.getToday();
    const last = GameState.daily.lastClaimDate;
    const lastDay = GameState.daily.streakDay;
    const claimedToday = last === today;
    const continues = last === this.getYesterday();
    const nextDay = this.getNextDay();
    const out = [];
    for (let i = 1; i <= 7; i++) {
      let state, date;
      if (claimedToday) {
        state = i <= lastDay ? 'received' : 'upcoming';
        date = this.shiftDate(today, i - lastDay);
      } else if (continues && i < nextDay) {
        state = 'received';
        date = this.shiftDate(last, i - lastDay);
      } else {
        state = i === nextDay ? 'available' : 'upcoming';
        date = this.shiftDate(today, i - nextDay);
      }
      out.push({ day: i, state, date, reward: this.REWARDS[i - 1], receipt: state === 'received' ? this.receiptFor(date) : null });
    }
    return out;
  },

  // ── Boost ─────────────────────────────────────────────────────────────────

  getBoostRemainingMs() {
    const exp = GameState.coinBoost.expiresAt;
    return exp > Date.now() ? exp - Date.now() : 0;
  },
};
