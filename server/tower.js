'use strict';
/**
 * tower.js — « Tour des mineurs » (#246, GO du propriétaire du 29/12/2026) : défis de frappes en solo, mode `tower` des Épreuves (challenges.js).
 *
 *   - SIX ÉTAGES : un nombre de frappes à atteindre dans une durée. Chacun s'ouvre par la réussite du précédent, puis se rejoue pour le record (meilleur temps). La partie s'arrête à l'objectif.
 *   - DÉFI DU JOUR (Europe/Brussels), dès l'étage 2 réussi : la cadence d'un étage déjà réussi, sur 30 à 60 s. Figé au premier départ du joueur.
 *   - ESSAI : l'heure de départ, les règles et la récompense sont figées par le serveur ; le navigateur joue hors ligne et envoie son journal de frappes,
 *     recompté par la règle des duels (towerCore.judge). Un seul essai à la fois par compte ; envoi unique et idempotent, possible pendant 2 h.
 *   - RÉCOMPENSE : une fois par compte et par étage, une fois par jour pour le défi (clé primaire de `tower_clears`, même transaction que le stock).
 *   - Chaque départ est une partie : une gratuite par jour, puis en gemmes (#260, challengePlays.js). Un essai raté ne sanctionne rien. Aucun aléa ni bonus de pioche ; aucun effet sur le minage, les duels,
 *     le classement, les missions, l'XP ou la sauvegarde.
 *   - DRAPEAU `tower` (#131) : OFF = mode absent des Épreuves ; réussites et records conservés. Privé/pilote : RÉEL pour les comptes listés.
 */
const crypto   = require('crypto');
const db       = require('./db');
const previews = require('./previews');
const pvp      = require('./pvpDuels');
const Core     = require('./towerCore');
const filons   = require('./filons');
const plays    = require('./challengePlays');
const { REWARD_ITEMS, MAX_QTY } = require('./filonData');

const KEY = 'tower', TowerError = filons.FilonError, { dayOf, dayEnd } = filons;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/, STAGE_RE = /^e([1-9])$/, DAY_RE = /^j-(\d{4}-\d{2}-\d{2})$/;
const INPUTS = ['touch', 'mouse', 'key'];
/** Barème raisonnable et réversible : mêmes repères que les Filons (#159). Toute la Tour vaut une douzaine d'expéditions, une fois ; le défi du jour, une. */
const DEFAULTS = {
  rewards: [{ bois: 2, pierre: 5 }, { bois: 3, herbes: 1 }, { bois: 4, pierre: 10, herbes: 2 }, { bois: 5, herbes: 3 }, { bois: 6, herbes: 3, baies: 2 }, { bois: 8, herbes: 4, rune: 1 }],
  daily: { enabled: true, reward: { bois: 1, pierre: 5, herbes: 1 } },
};
const conn = () => db.getDb();
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS tower_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS tower_attempts (
      id          TEXT    PRIMARY KEY,
      user_id     INTEGER NOT NULL,
      slot        TEXT    NOT NULL,
      version     INTEGER NOT NULL,
      rules       TEXT    NOT NULL,
      request_id  TEXT    NOT NULL,
      started_ms  INTEGER NOT NULL,
      ended_ms    INTEGER,
      status      TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost', 'invalid', 'left')),
      input       TEXT,
      raw         INTEGER,
      score       INTEGER,
      reached_ms  INTEGER,
      flags       TEXT,
      hash        TEXT,
      result      TEXT,
      UNIQUE (user_id, request_id)
    );
    CREATE INDEX IF NOT EXISTS idx_tower_attempts_user ON tower_attempts (user_id, status);
    CREATE INDEX IF NOT EXISTS idx_tower_attempts_slot ON tower_attempts (slot);
    CREATE TABLE IF NOT EXISTS tower_clears (
      user_id    INTEGER NOT NULL,
      slot       TEXT    NOT NULL,
      attempt_id TEXT    NOT NULL,
      reward     TEXT    NOT NULL,
      first_ms   INTEGER NOT NULL,
      PRIMARY KEY (user_id, slot)
    );
    CREATE TRIGGER IF NOT EXISTS trg_tower_clears_no_delete BEFORE DELETE ON tower_clears BEGIN SELECT RAISE(ABORT, 'Réussite définitive (#246)'); END;
    CREATE TABLE IF NOT EXISTS tower_records (
      user_id    INTEGER NOT NULL,
      slot       TEXT    NOT NULL,
      rule       TEXT    NOT NULL,
      best_score INTEGER NOT NULL,
      best_ms    INTEGER,
      last_score INTEGER NOT NULL,
      PRIMARY KEY (user_id, slot, rule)
    );
    CREATE TABLE IF NOT EXISTS tower_days (
      user_id    INTEGER NOT NULL,
      day        TEXT    NOT NULL,
      stage      INTEGER NOT NULL,
      target     INTEGER NOT NULL,
      seconds    INTEGER NOT NULL,
      PRIMARY KEY (user_id, day)
    );
  `);
  if (!conn().prepare('PRAGMA table_info(tower_records)').all().some(x => x.name === 'last_ms')) conn().exec('ALTER TABLE tower_records ADD COLUMN last_ms INTEGER');   // temps du dernier essai réussi
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

/** Ouvert à ce compte : drapeau ET inventaire réel (les récompenses y vont). */
function open(userId) {
  try { const inv = previews.access('inventory', userId); return previews.access(KEY, userId).allowed === true && inv.allowed && !inv.sandbox; } catch (_) { return false; }
}
const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function _must(userId) { if (!open(userId)) throw new TowerError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM tower_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return { stages: Core.STAGES.map((s, i) => ({ ...s, reward: DEFAULTS.rewards[i], ...d.stages?.[i] })), daily: { ...DEFAULTS.daily, ...d.daily }, version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
function _int(v, [lo, hi], label) { if (!Number.isInteger(v) || v < lo || v > hi) throw new TowerError(400, `${label} : entier entre ${lo} et ${hi}.`, 'bad_setting'); return v; }
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const was = settings(), next = { stages: was.stages, daily: { ...was.daily } };
  if (input.stages !== undefined) {
    if (!Array.isArray(input.stages) || input.stages.length !== Core.STAGES.length) throw new TowerError(400, `Étages : ${Core.STAGES.length} lignes attendues.`, 'bad_setting');
    next.stages = input.stages.map((x, i) => {
      const n = `Étage ${i + 1}`, target = _int(x?.target, Core.LIMITS.target, `${n}, frappes`), seconds = _int(x?.seconds, Core.LIMITS.seconds, `${n}, secondes`);
      if (target / seconds > Core.LIMITS.pace) throw new TowerError(400, `${n} : ${Core.LIMITS.pace} frappes par seconde au plus, pour rester accessible à tous.`, 'bad_setting');
      return { target, seconds, reward: filons.checkReward(x.reward, n) };
    });
  }
  if (input.daily?.enabled !== undefined) {
    if (typeof input.daily.enabled !== 'boolean') throw new TowerError(400, 'Défi du jour : oui ou non.', 'bad_setting');
    next.daily.enabled = input.daily.enabled;
  }
  if (input.daily?.reward !== undefined) next.daily.reward = filons.checkReward(input.daily.reward, 'Défi du jour');
  const data = JSON.stringify(next);
  if (data === JSON.stringify({ stages: was.stages, daily: was.daily })) return { changed: false };
  conn().prepare(`INSERT INTO tower_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(data, actor);
  console.log(`[tour] Barème modifié par ${actor} : ${data}`);
  return { changed: true };
}

// ── Étages, défi du jour, essais ─────────────────────────────────────────────────

const _clears = userId => new Set(conn().prepare('SELECT slot FROM tower_clears WHERE user_id = ?').all(userId).map(r => r.slot));
/** Défi du jour de ce compte : celui figé à son premier départ, sinon celui que donneraient ses étages réussis. */
function _daily(userId, day, s, clears) {
  const kept = conn().prepare('SELECT stage, target, seconds FROM tower_days WHERE user_id = ? AND day = ?').get(userId, day);
  return kept ?? Core.dailyFor(day, s.stages.map((_, i) => i + 1).filter(n => clears.has(`e${n}`)), s.stages);
}
/** Emplacement jouable maintenant : { slot, target, seconds, reward } ; refus sinon. */
function _slot(userId, raw) {
  const slot = String(raw ?? ''), st = STAGE_RE.exec(slot), dj = DAY_RE.exec(slot), s = settings(), clears = _clears(userId);
  if (st && s.stages[st[1] - 1]) {
    if (st[1] > 1 && !clears.has(`e${st[1] - 1}`)) throw new TowerError(409, 'Réussis d\'abord l\'étage précédent.', 'locked');
    return { slot, version: s.version, ...s.stages[st[1] - 1] };
  }
  if (dj && s.daily.enabled) {
    const day = dayOf(_now());
    if (dj[1] !== day) throw new TowerError(409, 'Ce défi du jour est passé.', 'day_over');
    const d = _daily(userId, day, s, clears);
    if (!d) throw new TowerError(409, 'Réussis d\'abord l\'étage 2.', 'locked');
    conn().prepare('INSERT OR IGNORE INTO tower_days (user_id, day, stage, target, seconds) VALUES (?, ?, ?, ?, ?)').run(userId, day, d.stage, d.target, d.seconds);
    return { slot, version: s.version, target: d.target, seconds: d.seconds, reward: s.daily.reward };
  }
  throw new TowerError(404, 'Étage inconnu.', 'bad_slot');
}

const _attempt = (userId, id) => conn().prepare('SELECT * FROM tower_attempts WHERE id = ? AND user_id = ?').get(String(id ?? ''), userId) ?? null;
/** Essai dont la fenêtre de jeu n'est pas finie : il occupe le compte, sur tous ses appareils. */
function _active(userId) {
  const a = conn().prepare("SELECT * FROM tower_attempts WHERE user_id = ? AND status = 'open' ORDER BY started_ms DESC LIMIT 1").get(userId);
  return a && _now() < Core.endOf(a.started_ms, JSON.parse(a.rules).seconds) + 1000 ? a : null;
}
const _card = a => { const r = JSON.parse(a.rules); return { id: a.id, slot: a.slot, target: r.target, seconds: r.seconds, startedMs: a.started_ms, countdownMs: Core.COUNTDOWN_MS, minIntervalMs: Core.MIN_INTERVAL_MS }; };
const _held = userId => { if (pvp.antibotHold(userId, _now())) throw new TowerError(423, 'Une vérification est en cours : termine-la dans la mine, puis reviens.', 'antibot'); };

/** Départ volontaire : règles, récompense et heure figées. Une demande renvoyée rend le même essai. */
function start(userId, body = {}, { mayWrite } = {}) {
  _must(userId);
  const req = String(body.requestId ?? '');
  if (!REQ_RE.test(req)) throw new TowerError(400, 'Clé de requête invalide.', 'bad_request_id');
  return db.runTransaction(() => {
    const done = conn().prepare('SELECT * FROM tower_attempts WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (done) return { duplicate: true, paid: plays.receipt(userId, KEY, req), started: { ..._card(done), agoMs: _now() - done.started_ms } };
    _held(userId);
    if (_active(userId)) throw new TowerError(409, 'Un essai est déjà en cours.', 'busy');
    const p = _slot(userId, body.slot), id = crypto.randomBytes(12).toString('hex');
    const paid = plays.begin(userId, KEY, { requestId: req, quote: body.quote, slot: p.slot, mayWrite, now: _now() });
    conn().prepare('INSERT INTO tower_attempts (id, user_id, slot, version, rules, request_id, started_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, userId, p.slot, p.version, JSON.stringify({ target: p.target, seconds: p.seconds, reward: p.reward, ...Core.guard() }), req, _now());
    return { paid, started: { ..._card(_attempt(userId, id)), agoMs: 0 } };
  });
}

/** Envoi unique du journal de frappes. Le même envoi rend le même résultat ; un autre journal pour le même essai est refusé. */
function submit(userId, body = {}) {
  _must(userId);
  return db.runTransaction(() => {
    const a = _attempt(userId, body.id), now = _now();
    if (!a) throw new TowerError(404, 'Essai introuvable.', 'not_found');
    const taps = Array.isArray(body.taps) ? body.taps : null, hash = crypto.createHash('sha256').update(JSON.stringify(taps)).digest('hex');
    if (a.status !== 'open') {
      if (a.hash === hash) return { duplicate: true, ended: _json(a.result, null) };
      throw new TowerError(409, 'Cet essai est déjà terminé.', 'already_submitted');
    }
    const rules = JSON.parse(a.rules);
    if (now > Core.endOf(a.started_ms, rules.seconds) + Core.SUBMIT_MS) throw new TowerError(410, 'Le délai d\'envoi est dépassé.', 'too_late');
    _held(userId);
    const r = Core.judge(taps, rules, a.started_ms, now);
    if (r.early) throw new TowerError(425, 'L\'essai n\'est pas terminé.', 'too_early');
    const out = { id: a.id, slot: a.slot, target: rules.target, seconds: rules.seconds, status: r.status, score: r.score, reachedMs: r.reachedMs, record: null, isRecord: false, first: false, reward: [] };
    if (r.status !== 'invalid') {
      const key = [userId, a.slot, `${rules.target}/${rules.seconds}`], was = conn().prepare('SELECT best_score score, best_ms ms FROM tower_records WHERE user_id = ? AND slot = ? AND rule = ?').get(...key);
      Object.assign(out, Core.bestOf(was, r));
      conn().prepare(`INSERT INTO tower_records (user_id, slot, rule, best_score, best_ms, last_score, last_ms) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, slot, rule) DO UPDATE SET best_score = excluded.best_score, best_ms = excluded.best_ms, last_score = excluded.last_score, last_ms = excluded.last_ms`).run(...key, out.record.score, out.record.ms, r.score, r.reachedMs);
    }
    if (r.status === 'won' && !conn().prepare('SELECT 1 FROM tower_clears WHERE user_id = ? AND slot = ?').get(userId, a.slot)) {
      out.first = true; out.reward = filons.pay(userId, rules.reward, `tower:${userId}:${a.slot}`, KEY);
      conn().prepare('INSERT INTO tower_clears (user_id, slot, attempt_id, reward, first_ms) VALUES (?, ?, ?, ?, ?)').run(userId, a.slot, a.id, JSON.stringify(out.reward), now);
      require('./brotherhoods').credit(userId, 'challenge', now);   // #248 : chantier de confrérie
      require('./grimoire').act(userId, 'challenge', now);   // #292 : morceau de page
      try { db.logUserEvent(userId, 'tower_cleared', { slot: a.slot, reward: out.reward }); } catch (_) { /* journal facultatif */ }
    }
    conn().prepare('UPDATE tower_attempts SET status = ?, ended_ms = ?, input = ?, raw = ?, score = ?, reached_ms = ?, flags = ?, hash = ?, result = ? WHERE id = ?')
      .run(r.status, now, INPUTS.includes(body.input) ? body.input : null, r.raw, r.score, r.reachedMs, r.flags.length ? JSON.stringify(r.flags) : null, hash, JSON.stringify(out), a.id);
    return { ended: out };
  });
}

/** Abandon : l'essai se ferme sans score ni pénalité ; un autre peut partir aussitôt. */
function quit(userId, body = {}) {
  _must(userId);
  conn().prepare("UPDATE tower_attempts SET status = 'left', ended_ms = ? WHERE id = ? AND user_id = ? AND status = 'open'").run(_now(), String(body.id ?? ''), userId);
  return { left: true };
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Vue complète du joueur ; null = fermé. */
function playerView(userId) {
  if (!open(userId)) return null;
  const now = _now(), s = settings(), clears = _clears(userId);
  const recs = new Map(conn().prepare("SELECT slot || ' ' || rule k, best_score score, best_ms ms, last_score last, last_ms lastMs FROM tower_records WHERE user_id = ?").all(userId).map(({ k, ...r }) => [k, r]));
  const sheet = (slot, p, extra) => ({ slot, target: p.target, seconds: p.seconds, reward: filons.rewardFor(userId, p.reward), cleared: clears.has(slot), record: recs.get(`${slot} ${p.target}/${p.seconds}`) ?? null, ...extra });
  const stages = s.stages.map((p, i) => sheet(`e${i + 1}`, p, { n: i + 1, unlocked: !i || clears.has(`e${i}`) }));
  let daily = null;
  if (s.daily.enabled) { const day = dayOf(now), d = _daily(userId, day, s, clears); daily = d ? sheet(`j-${day}`, { ...d, reward: s.daily.reward }, { stage: d.stage, leftMs: dayEnd(now) - now }) : { locked: true }; }
  const a = _active(userId), p = plays.view(userId, KEY, now);
  return { now, ...(p ? { plays: p } : {}), stages, daily, done: stages.filter(x => x.cleared).length, total: stages.length, active: a ? { ..._card(a), leftMs: Core.endOf(a.started_ms, JSON.parse(a.rules).seconds) - now } : null, items: filons.itemsView([...s.stages.map(x => x.reward), s.daily.reward, { bois: 1 }]) };
}

/** Résumé pour la page Épreuves et toute autre entrée (salles enfouies #249). */
function summary(userId) {
  const s = settings(), clears = _clears(userId);
  return { done: s.stages.filter((_, i) => clears.has(`e${i + 1}`)).length, total: s.stages.length, daily: s.daily.enabled && clears.has('e2') ? (clears.has(`j-${dayOf(_now())}`) ? 'done' : 'open') : null };
}

/** Panel : barème et mesures par étage, pour calibrer les objectifs sur les vraies cadences. */
function adminView() {
  const c = conn(), SLOT = "CASE WHEN slot LIKE 'j-%' THEN 'jour' ELSE slot END";
  const stats = {};
  for (const r of c.prepare(`SELECT ${SLOT} slot, COUNT(*) attempts, COUNT(DISTINCT user_id) players, SUM(status = 'won') won, SUM(status = 'lost') lost, SUM(status = 'invalid') invalid, SUM(status IN ('open', 'left')) dropped,
      ROUND(AVG(CASE status WHEN 'won' THEN 1000.0 * json_extract(rules, '$.target') / NULLIF(reached_ms, 0) WHEN 'lost' THEN 1.0 * score / json_extract(rules, '$.seconds') END), 2) pace FROM tower_attempts GROUP BY 1`).all()) stats[r.slot] = r;
  const inputs = c.prepare(`SELECT COALESCE(input, '?') input, COUNT(*) attempts, SUM(status = 'won') won, SUM(status = 'invalid') invalid FROM tower_attempts WHERE status IN ('won', 'lost', 'invalid') GROUP BY 1 ORDER BY 2 DESC`).all();
  const recent = c.prepare(`SELECT a.started_ms startedAt, u.username, a.slot, a.status, a.score, a.reached_ms reachedMs, a.input, a.flags, a.version, a.rules FROM tower_attempts a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.started_ms DESC LIMIT 30`).all()
    .map(({ rules, flags, ...r }) => ({ ...r, flags: _json(flags, []), target: JSON.parse(rules).target, seconds: JSON.parse(rules).seconds }));
  return { feature: previews.settings(KEY).mode, settings: settings(), limits: Core.LIMITS, rewardItems: REWARD_ITEMS, maxQty: MAX_QTY, stats, inputs, recent, players: c.prepare('SELECT COUNT(DISTINCT user_id) n FROM tower_attempts').get().n };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OPENING = { id: 'issue246-tower-beta-public-2026-12-29',
  note: 'GO écrit du propriétaire du 29/12/2026 (#246) : Tour des mineurs livrée directement en bêta réelle après contrôles et rapport, sans nouveau GO intermédiaire' };
/** Ouvre en bêta réelle une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor: `décision ${d.id}` });
      const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_tower', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[tour] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[tour] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, OPENING, DEFAULTS, init, applyOpening, isPublic, open, settings, updateSettings, start, submit, quit, playerView, summary, adminView, _setNow };
