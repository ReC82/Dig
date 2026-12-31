'use strict';
/**
 * autodigOffline.js — Matériaux de l'Auto-Dig pendant l'absence (#132, GO du propriétaire du 17/12/2026 17:12).
 *
 * Règle validée : « Auto-Dig doit créditer les matériaux ordinaires à rendement normal (1 par bloc validé), sans
 * double attribution, pièces conservées ; aucun œuf via Auto-Dig connecté ou hors ligne ; pas de modification des
 * limites Auto-Dig. »
 *
 * Constat de l'audit (17-18/12) :
 *   - Auto-Dig CONNECTÉ : chaque bloc qu'il finit passe par handleBlockDestroyed (stats.minedByType) puis par la
 *     validation serveur (badges.processSave, borne de profondeur avec les jetons Auto-Dig) → monuments.processSave :
 *     il crédite déjà 1 matériau par bloc validé. Rien à corriger.
 *   - Auto-Dig HORS LIGNE : le jeu ne casse AUCUN bloc pendant l'absence ; il verse seulement des pièces
 *     (computeOfflineGains, client : dégâts/s × multiplicateur × 30 par minute, 1 min à 4 h). Aucun matériau.
 *     C'est ce module qui comble l'écart.
 *
 * Calcul (serveur seul, une fois par absence) — appelé quand une NOUVELLE page prend la main (POST /api/me/play/claim) :
 *   - absence = maintenant − max(dernière sauvegarde acceptée par le serveur, dernier signe de vie de l'ancienne page,
 *     fin de la dernière absence déjà créditée). Rien sous 1 min ; plafond 4 h (mêmes bornes que les pièces hors
 *     ligne, limites Auto-Dig inchangées). Rien si une autre page jouait encore (bail actif) : elle était connectée.
 *   - dégâts/s = niveau d'Auto-Dig de la sauvegarde (borné au barème publié, 0 si ses effets sont suspendus #69)
 *     + bonus « auto-dig » des reliques publiées (borné à 14, plafond anti-bot #25) — comme Upgrades.getAutoDigDamage.
 *   - blocs = absence (s) ÷ secondes moyennes par bloc à la profondeur retenue par le serveur : l'Auto-Dig frappe
 *     une fois par seconde et finit au plus un bloc par coup, donc un bloc de PV p coûte ceil(p / dégâts) secondes ;
 *     moyenne pondérée sur le tirage neutre du catalogue publié à cette profondeur (PV × (1 + 0,12 (prof. − 1)),
 *     sans réduction de PV des reliques : estimation prudente). La profondeur ne change pas (comme aujourd'hui).
 *   - chaque bloc tire sa nature dans ce même tirage ; seuls les matériaux de l'inventaire (#132 : ni coffre, ni
 *     bloc festif) sont crédités, 1 par bloc (2 matériaux de base dès 250 m avec la courbe #266). Aucune pièce de plus, aucun coffre, gemme, fragment, objet de
 *     collection, souvenir, œuf, rune, badge, mission, profondeur ni classement : rien d'autre ne bouge.
 *   - crédit dans la portée de l'inventaire (réel ou bac à sable #131), journal `autodig_offline`, rapport gardé
 *     dans autodig_offline_credits (ajout seul) et renvoyé à la page pour la fenêtre « Pendant ton absence ».
 */

const db           = require('./db');
const previews     = require('./previews');
const blockCatalog = require('./blockCatalog');

const conn = () => db.getDb();

const MIN_MS = 60_000;                 // comme computeOfflineGains (client)
const MAX_MS = 4 * 60 * 60 * 1000;     // comme computeOfflineGains (client) : limites Auto-Dig inchangées
const RELIC_AUTODIG_MAX = 14;          // relicCatalog.EFFECTS.autodig_bonus.totalMax (plafond anti-bot #25)
const Curve = require('./miningCurve');  // PV et matériaux par bloc selon la profondeur (#266)
const MAX_DRAWS = 20_000;              // ≥ 4 h × 1 bloc/s : borne de sécurité

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS autodig_offline_credits (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      scope      TEXT    NOT NULL,
      from_ms    INTEGER NOT NULL,
      until_ms   INTEGER NOT NULL,
      secs       INTEGER NOT NULL,
      dps        REAL    NOT NULL,
      depth      INTEGER NOT NULL,
      blocks     INTEGER NOT NULL,
      items      TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_autodig_offline_user ON autodig_offline_credits (user_id, until_ms);
    CREATE TRIGGER IF NOT EXISTS trg_autodig_offline_no_update BEFORE UPDATE ON autodig_offline_credits
      BEGIN SELECT RAISE(ABORT, 'autodig_offline_credits est en ajout seul (#132)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_autodig_offline_no_delete BEFORE DELETE ON autodig_offline_credits
      BEGIN SELECT RAISE(ABORT, 'autodig_offline_credits est en ajout seul (#132)'); END;
  `);
}

const _int = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.floor(Number(v)))) : lo);
const _sqlMs = s => { const t = s ? Date.parse(`${String(s).replace(' ', 'T')}Z`) : NaN; return Number.isFinite(t) ? t : null; };

/** Dégâts/s de l'Auto-Dig d'après la sauvegarde, bornés par les barèmes publiés (miroir de Upgrades.getAutoDigDamage). */
function dpsOf(save) {
  const upgradeCatalog = require('./upgradeCatalog');
  const relicCatalog   = require('./relicCatalog');
  const def = (upgradeCatalog.getPublished().upgrades ?? []).find(u => u.id === 'autodig');
  const maxLevel = Number.isInteger(def?.maxLevel) ? def.maxLevel : 0;
  const suspended = !!upgradeCatalog.getControls()?.autodig?.effects;
  const level = suspended ? 0 : _int(save?.upgrades?.autodig, 0, maxLevel);
  let bonus = 0;
  const owned = save?.relics && typeof save.relics === 'object' ? save.relics : {};
  for (const r of relicCatalog.getPublished().relics ?? []) {
    if (!r || r.effect !== 'autodig_bonus' || r.active === false) continue;
    const lvl = _int(owned[r.id], 0, Array.isArray(r.values) ? r.values.length : 0);
    if (lvl < 1) continue;
    const v = Number(r.values[lvl - 1]);
    if (Number.isFinite(v) && v > 0) bonus += v;
  }
  return level + Math.min(bonus, RELIC_AUTODIG_MAX);
}

/** Tirage neutre (Chance 1) du catalogue publié à la profondeur `depth` : [{ id, w, hpBase }]. */
function poolAt(depth, types = blockCatalog.getPublished().types ?? []) {
  const out = [];
  for (const t of types) {
    if (!t || t.active === false || !(depth >= (Number(t.minDepth) || 1))) continue;
    const fade = t.fadeFrom != null && Number(t.fadeWeight) > 0 && depth > t.fadeFrom;
    const w = Number(fade ? t.fadeWeight : t.weight) || 0;
    const hpBase = Number(t.hpBase);
    if (w > 0 && Number.isFinite(hpBase) && hpBase >= 1) out.push({ id: t.id, w, hpBase });
  }
  return out;
}

/** Secondes moyennes pour finir un bloc à cette profondeur avec `dps` dégâts par coup (1 coup/s). */
function secsPerBlock(pool, depth, dps, curve = null) {
  const total = pool.reduce((s, e) => s + e.w, 0), odds = pool.map(e => ({ hpBase: e.hpBase, p: e.w / total }));
  const hpOf = e => (curve ? Curve.hpProposed(odds, e.hpBase, depth, 0, curve) : Curve.hpNow(e.hpBase, depth));
  let tot = 0, wsum = 0;
  for (const e of pool) { tot += e.w * Math.max(1, Math.ceil(hpOf(e) / dps)); wsum += e.w; }
  return wsum > 0 ? tot / wsum : Infinity;
}

/**
 * Estimation pure (tests, outil d'étude) : blocs cassés et matériaux tirés pour `secs` secondes d'Auto-Dig.
 * @returns {{ blocks, items: { id: n }, total, secsPerBlock }}
 */
function estimate({ secs, dps, depth, isMaterial, types, rand = Math.random, curve = null, yields = null }) {
  const pool = poolAt(depth, types);
  if (!(dps > 0) || !pool.length || !(secs > 0)) return { blocks: 0, items: {}, total: 0, secsPerBlock: null };
  const spb = secsPerBlock(pool, depth, dps, curve);
  const blocks = Math.min(MAX_DRAWS, Math.floor(secs / spb));
  const wsum = pool.reduce((s, e) => s + e.w, 0);
  const items = {};
  let total = 0;
  for (let i = 0; i < blocks; i++) {
    let r = rand() * wsum, pick = pool[pool.length - 1];
    for (const e of pool) { r -= e.w; if (r <= 0) { pick = e; break; } }
    if (!isMaterial(pick.id)) continue;   // coffre ou bloc festif : aucun matériau (et rien d'autre)
    const n = curve ? Curve.yieldOf(pick.id, depth, curve, yields) : 1;
    items[pick.id] = (items[pick.id] ?? 0) + n;
    total += n;
  }
  return { blocks, items, total, secsPerBlock: Math.round(spb * 100) / 100 };
}

/**
 * Une NOUVELLE page prend la main : crédite une seule fois les matériaux de l'Auto-Dig pendant l'absence.
 * `prev` = ligne play_controllers lue AVANT playSession.claim (signe de vie de l'ancienne page). Ne lève jamais.
 * @returns {null | { secs, cappedSecs, dps, depth, blocks, items, total, sandbox }}
 */
function onClaim(userId, controllerId, { prev = null, nowMs = Date.now(), rand = Math.random } = {}) {
  try {
    const a = previews.access('inventory', userId);
    if (!a.allowed) return null;
    const scope = a.sandbox ? 'sandbox' : 'real';
    const monuments = require('./monuments');
    const playSession = require('./playSession');
    return db.runTransaction(() => {
      const ctl = prev;
      if (ctl && ctl.controller_id === controllerId) return null;                              // même page : pas une reprise
      if (ctl && nowMs - ctl.heartbeat_ms <= playSession.LEASE_TTL_MS) return null;           // une autre page jouait encore
      const row = conn().prepare('SELECT data, saved_at FROM user_saves WHERE user_id = ?').get(userId);
      if (!row) return null;
      let save = null;
      try { save = JSON.parse(row.data); } catch (_) { return null; }
      const last = conn().prepare('SELECT MAX(until_ms) m FROM autodig_offline_credits WHERE user_id = ?').get(userId).m ?? 0;
      const from = Math.max(_sqlMs(row.saved_at) ?? nowMs, ctl ? ctl.heartbeat_ms : 0, last);
      const elapsed = nowMs - from;
      if (elapsed < MIN_MS) return null;
      const capped = Math.min(elapsed, MAX_MS);
      const dps = dpsOf(save);
      if (!(dps > 0)) return null;
      const season = db.getActiveSeason();
      const t = db.getDepthTracking(userId);
      const depth = season && t && t.season_id === season.id ? t.accepted_depth : 0;
      if (!(depth >= 1)) return null;
      const est = estimate({ secs: Math.floor(capped / 1000), dps, depth, isMaterial: id => monuments.materials().has(id), rand, curve: Curve.of(require('./miningRules').versionOf(season)), yields: require('./miningRules').yieldsOf(season) });
      for (const [id, n] of Object.entries(est.items)) monuments.adjustStock(scope, userId, id, n, { kind: 'autodig_offline', ref: `${userId}:${nowMs}:${id}` });
      conn().prepare(`INSERT INTO autodig_offline_credits (user_id, scope, from_ms, until_ms, secs, dps, depth, blocks, items)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(userId, scope, from, nowMs, Math.floor(capped / 1000), dps, depth, est.blocks, JSON.stringify(est.items));
      if (!est.total) return null;
      return { secs: Math.floor(elapsed / 1000), cappedSecs: Math.floor(capped / 1000), dps, depth, blocks: est.blocks,
        items: est.items, total: est.total, sandbox: scope === 'sandbox' };
    });
  } catch (err) {
    console.error('[autodig hors ligne]', err.message);
    return null;
  }
}

/** Derniers crédits (panel / diagnostic). */
function history(userId, limit = 20) {
  return conn().prepare('SELECT * FROM autodig_offline_credits WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, Math.min(100, limit))
    .map(r => ({ at: r.until_ms, fromMs: r.from_ms, secs: r.secs, dps: r.dps, depth: r.depth, blocks: r.blocks, items: JSON.parse(r.items), scope: r.scope }));
}

module.exports = { MIN_MS, MAX_MS, init, dpsOf, poolAt, secsPerBlock, estimate, onClaim, history };
