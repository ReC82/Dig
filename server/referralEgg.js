'use strict';
/**
 * server/referralEgg.js — Récompense de parrainage en œuf de créature (#157, GO du propriétaire du 21/12/2026).
 *
 * Règle : un parrain reçoit UN œuf de l'Édition des Parrains (Taupyre) quand `referees` filleuls DISTINCTS (5 par défaut)
 * ont réellement atteint `depth` m (100 par défaut) VALIDÉS par le serveur. Seuils réglables dans le panel (Créatures).
 *
 *   - qualification d'un filleul PERSISTANTE toutes saisons : table en ajout seul `referral_egg_qualifications` (une ligne
 *     par filleul, jamais réécrite ni supprimée) ; la profondeur retenue est le maximum de `season_rankings.max_depth`
 *     (profondeur validée du classement, #9/#25/#77) sur TOUTES les saisons → un changement de saison n'efface rien ;
 *   - filleul légitime : rattachement #99 (seulement à la création d'un NOUVEAU compte, autoparrainage refusé), parrainage
 *     non révoqué, parrain et filleul non bloqués, au moins `minManualBlocks` blocs MANUELS validés (anti Auto-Dig / bot),
 *     compte âgé d'au moins `minAccountAgeHours`, aucune retenue anti-bot en cours. Aucune décision ne repose sur l'IP ;
 *     l'admin garde « révoquer » et « bloquer » (#99) — un filleul révoqué ne compte plus ;
 *   - attribution ATOMIQUE et IDEMPOTENTE, une seule fois par parrain : `creatures.mintEgg` avec la clé d'émission
 *     `referral:<édition>:<parrain>` (index unique) dans la même transaction que le comptage, canal « referral » de l'édition
 *     (quota + plafond vérifiés par mises à jour conditionnelles) ;
 *   - rétroactivité : au démarrage et depuis le panel, tous les parrainages existants sont réexaminés (mêmes règles) ;
 *   - n'agit sur AUCUNE autre récompense (le fragment #99 et le parrainage VIP #130 restent inchangés).
 */
const db = require('./db');
const creatures = require('./creatures');

const conn = () => db.getDb();

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS referral_egg_qualifications (
      referee_id    INTEGER PRIMARY KEY,
      referrer_id   INTEGER NOT NULL,
      referral_id   INTEGER NOT NULL,
      depth         INTEGER NOT NULL,
      manual_blocks INTEGER NOT NULL,
      season_id     INTEGER,
      qualified_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_referral_egg_q_referrer ON referral_egg_qualifications (referrer_id);
    CREATE TRIGGER IF NOT EXISTS trg_referral_egg_q_no_update BEFORE UPDATE ON referral_egg_qualifications
      BEGIN SELECT RAISE(ABORT, 'referral_egg_qualifications est en ajout seul (#157)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_referral_egg_q_no_delete BEFORE DELETE ON referral_egg_qualifications
      BEGIN SELECT RAISE(ABORT, 'referral_egg_qualifications est en ajout seul (#157)'); END;
  `);
}

const rules = () => creatures.settings().referral;
const _blocked = uid => { try { return !!conn().prepare('SELECT 1 FROM referral_blocks WHERE user_id = ?').get(uid); } catch (_) { return false; } };

/** Progression VALIDÉE du filleul, toutes saisons : profondeur max retenue et blocs manuels validés. */
function progressOf(userId) {
  const r = conn().prepare(`SELECT COALESCE(MAX(max_depth), 0) depth, COALESCE(SUM(MIN(effective_manual_blocks, manual_blocks)), 0) manual
    FROM season_rankings WHERE user_id = ?`).get(userId);
  const best = conn().prepare('SELECT season_id FROM season_rankings WHERE user_id = ? ORDER BY max_depth DESC, season_id DESC LIMIT 1').get(userId);
  return { depth: Math.max(0, r.depth | 0), manual: Math.max(0, r.manual | 0), seasonId: best?.season_id ?? null };
}

function _ageHours(userId, nowMs) {
  const c = db.getUserById(userId)?.created_at;
  if (!c) return 0;
  const t = Date.parse(String(c).includes('T') ? c : `${String(c).replace(' ', 'T')}Z`);
  return Number.isFinite(t) ? (nowMs - t) / 3_600_000 : 0;
}
function _antibotHold(userId, nowMs) { try { return require('./festive').antibotHold(userId, nowMs); } catch (_) { return null; } }

/** Filleuls qualifiés d'un parrain (parrainage NON révoqué au moment du comptage). */
function qualifiedCount(referrerId) {
  return conn().prepare(`SELECT COUNT(*) n FROM referral_egg_qualifications q JOIN referrals r ON r.id = q.referral_id
    WHERE q.referrer_id = ? AND r.status <> 'revoked' AND r.revoked_at IS NULL`).get(referrerId).n;
}
const _mintKey = (editionId, referrerId) => `referral:${editionId}:${referrerId}`;
function _awarded(referrerId, editionId) {
  const r = conn().prepare("SELECT uuid, serial, found_at FROM creature_eggs WHERE scope = 'real' AND mint_key = ?").get(_mintKey(editionId, referrerId));
  return r ? { uuid: r.uuid, serial: r.serial, foundAt: r.found_at } : null;
}

/**
 * Qualifie le filleul s'il remplit les règles (rien sinon ; réessayé à sa prochaine sauvegarde), puis attribue l'œuf au
 * parrain dès que le seuil est atteint. Rend { qualified, awarded } (objets ou null).
 */
function checkReferee(refereeId, { nowMs = Date.now() } = {}) {
  const s = rules();
  if (!s.enabled) return { qualified: null, awarded: null };
  const ref = conn().prepare("SELECT * FROM referrals WHERE referee_id = ? AND status <> 'revoked' AND revoked_at IS NULL").get(refereeId);
  if (!ref) return { qualified: null, awarded: null };
  let qualified = null;
  if (!conn().prepare('SELECT 1 FROM referral_egg_qualifications WHERE referee_id = ?').get(refereeId)) {
    const p = progressOf(refereeId);
    if (p.depth < s.depth || p.manual < s.minManualBlocks) return { qualified: null, awarded: null };
    if (_blocked(refereeId) || _blocked(ref.referrer_id)) return { qualified: null, awarded: null };
    if (_ageHours(refereeId, nowMs) < s.minAccountAgeHours) return { qualified: null, awarded: null };
    if (_antibotHold(refereeId, nowMs)) return { qualified: null, awarded: null };
    const ins = conn().prepare(`INSERT OR IGNORE INTO referral_egg_qualifications (referee_id, referrer_id, referral_id, depth, manual_blocks, season_id)
      VALUES (?, ?, ?, ?, ?, ?)`).run(refereeId, ref.referrer_id, ref.id, p.depth, p.manual, p.seasonId);
    if (ins.changes === 1) {
      qualified = { refereeId, depth: p.depth };
      conn().prepare('INSERT INTO referral_audit (action, actor, details) VALUES (?, ?, ?)')
        .run('egg_qualified', 'serveur #157', JSON.stringify({ referralId: ref.id, depth: p.depth, manual: p.manual, rule: { depth: s.depth, minManualBlocks: s.minManualBlocks } }));
    }
  }
  return { qualified, awarded: awardIfDue(ref.referrer_id, { nowMs }) };
}

/** Attribution atomique et idempotente (une fois par parrain) si le seuil est atteint. */
function awardIfDue(referrerId, { nowMs = Date.now() } = {}) {
  const s = rules();
  if (!s.enabled || _blocked(referrerId)) return null;
  if (!db.getUserById(referrerId)) return null;
  return db.runTransaction(() => {
    if (_awarded(referrerId, s.editionId)) return null;
    const n = qualifiedCount(referrerId);
    if (n < s.referees) return null;
    const egg = creatures.mintEgg({ scope: 'real', userId: referrerId, editionId: s.editionId, channel: 'referral', mintKey: _mintKey(s.editionId, referrerId),
      provenance: { source: 'referral', referees: n, rule: { referees: s.referees, depth: s.depth }, at: new Date(nowMs).toISOString() } });
    if (!egg) return null;   // édition fermée ou stock du canal épuisé : rien (réessayé plus tard)
    conn().prepare('INSERT INTO referral_audit (action, actor, details) VALUES (?, ?, ?)')
      .run('egg_awarded', 'serveur #157', JSON.stringify({ referrerId, egg: egg.uuid, serial: egg.serial, referees: n }));
    return { uuid: egg.uuid, serial: egg.serial };
  });
}

/** Réexamen de tous les parrainages existants (rétroactivité : démarrage et bouton du panel). */
function scanAll({ nowMs = Date.now() } = {}) {
  if (!rules().enabled) return { checked: 0, qualified: 0, awarded: 0 };
  const ids = conn().prepare("SELECT referee_id FROM referrals WHERE status <> 'revoked' AND revoked_at IS NULL ORDER BY id").all().map(r => r.referee_id);
  let q = 0, a = 0;
  for (const id of ids) {
    try { const r = checkReferee(id, { nowMs }); if (r.qualified) q++; if (r.awarded) a++; }
    catch (err) { console.warn(`[referral-egg] filleul ${id} : ${err.message}`); }
  }
  return { checked: ids.length, qualified: q, awarded: a };
}

/** Vue du parrain (compteurs agrégés seulement, aucun pseudo de filleul). */
function playerView(referrerId) {
  const s = rules();
  const e = creatures.editions().find(x => x.id === s.editionId);
  const sp = e ? creatures.species().find(x => x.id === e.speciesId) : null;
  const pub = sp?.published ?? null;
  return { enabled: !!s.enabled && e?.status === 'active', goal: s.referees, depth: s.depth, minManualBlocks: s.minManualBlocks,
    qualified: Math.min(qualifiedCount(referrerId), s.referees), awarded: _awarded(referrerId, s.editionId),
    eggImage: pub?.eggImage ?? null, editionNames: e?.names ?? null };
}

function adminSummary() {
  const s = rules();
  const q = conn().prepare('SELECT COUNT(*) n, COUNT(DISTINCT referrer_id) r FROM referral_egg_qualifications').get();
  const awarded = conn().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE scope = 'real' AND channel = 'referral'").get().n;
  const top = conn().prepare(`SELECT q.referrer_id userId, u.username, COUNT(*) qualified FROM referral_egg_qualifications q JOIN users u ON u.id = q.referrer_id
    GROUP BY q.referrer_id ORDER BY qualified DESC LIMIT 20`).all();
  return { rules: s, qualifications: q.n, referrers: q.r, awarded, top };
}

module.exports = { init, progressOf, checkReferee, awardIfDue, scanAll, playerView, adminSummary, qualifiedCount };
