#!/usr/bin/env node
/**
 * scripts/beta-flags-audit.js — inventaire des drapeaux et listes d'accès restreintes (#139).
 *
 *   node scripts/beta-flags-audit.js [--db <chemin.sqlite>] [--json] [--strict]
 *
 * Politique bêta du propriétaire (17/12/2026, #139) : une fonctionnalité de jeu terminée, autorisée et testée est
 * activée pour TOUS les comptes inscrits ; plus d'avant-première de gameplay réservée au seul compte `lody`. Restent
 * restreints seulement : outils admin, bac à sable technique, interrupteurs d'urgence, fonctionnalités inachevées et
 * EXCEPTIONS explicitement non autorisées (monétisation, NFT, PvP sous GO spécifique, drop réel non arbitré…).
 *
 * Ce script ouvre la base en LECTURE SEULE (jamais d'écriture, même sur une copie) et liste :
 *   - les drapeaux d'avant-première (`preview_features`, #131) ;
 *   - les modes avec liste de pilotes/testeurs (PvP #126, missions graduées #68, pioche à charges #71, Compagnies #82) ;
 *   - les événements mensuels réservés aux testeurs encore en cours ou à venir (#56) ;
 *   - le drop réel des œufs (#135).
 * Chaque ligne porte le statut des rapports (LABELS) : `public` = BÊTA RÉELLE, `test` = TEST GRATUIT, `off`, `restreint` (privé/pilote/testeurs ;
 * « lody seul » si la liste vaut [1]).
 * Une restriction sans exception (EXCEPTIONS) ni ouverture décidée (FOLLOWUPS) est signalée « ⚠ à examiner ». `--strict` : code 1 dans ce cas.
 * Sans `--db` : `server/data/$DB_FILE` (défaut dig.sqlite) du dossier courant du dépôt.
 */
'use strict';

const path = require('path');
const Database = require('better-sqlite3');

const ROOT = path.join(__dirname, '..');
const OWNER_ID = 1; // compte du propriétaire `lody` en production (#131)

/**
 * Exceptions documentées : restrictions VOULUES (ne pas activer sans décision spécifique du propriétaire).
 * Clé = identifiant de ligne de l'inventaire. Mettre à jour ici ET dans le rapport du ticket concerné.
 */
const EXCEPTIONS = {
  'preview:vip_pass': 'Monétisation (#130) : architecture seulement, 8 décisions du propriétaire en attente.',
  'preview:creatures': 'Incubation publique (#135/#157) : OUVERTE à tous les inscrits le 24/12 (GO du propriétaire après l\'éclosion de recette, '
    + 'décision issue157-public-incubation-2026-12-24) ; un OFF du panel (urgence) est respecté et jamais rejoué. Exploration, combats et '
    + 'reproduction publics restent fermés (#158, décisions séparées).',
  'preview:mining_magic': 'Magie du mineur (#263) : prototype réel limité par écrit au propriétaire et aux testeurs autorisés (« jamais de publication globale sans revue de la recette ») ; '
    + 'l\'essai gratuit magic_trial est ouvert à tous.',
  'creatures:drop': 'Drop réel des œufs (#135/#153) : ouvert le 19/12 (GO du propriétaire #153) ; un OFF du panel est respecté et jamais rejoué.',
};

/**
 * Restrictions TEMPORAIRES (#139, décision du propriétaire du 26/12/2026) : gameplay encore limité à des comptes listés, dont l'ouverture
 * à tous est décidée et portée par un ticket. `target` : 'beta' (progression réelle) ou 'test' (essai gratuit isolé). La ligne est retirée
 * par le ticket qui ouvre. Aucun gameplay ne peut rester réservé au propriétaire sans figurer ici ou dans EXCEPTIONS.
 */
const FOLLOWUPS = {
};
const TARGETS = { beta: 'BÊTA RÉELLE', test: 'TEST GRATUIT' };
/** Libellés imposés dans tous les rapports (#139). */
const LABELS = { public: 'EN LIGNE — BÊTA RÉELLE (tous)', test: 'EN LIGNE — TEST GRATUIT (tous)', off: 'NON EN LIGNE', restreint: 'NON EN LIGNE / en développement' };

function parseArgs(argv) {
  const out = { db: null, json: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--db') out.db = argv[++i];
    else if (argv[i] === '--json') out.json = true;
    else if (argv[i] === '--strict') out.strict = true;
    else if (argv[i] === '--help' || argv[i] === '-h') out.help = true;
    else throw new Error(`Option inconnue : ${argv[i]}`);
  }
  return out;
}

const _json = (raw, fallback) => { try { const v = JSON.parse(raw); return v ?? fallback; } catch (_) { return fallback; } };
const _ids = v => (Array.isArray(v) ? v.map(x => (x && typeof x === 'object' ? Number(x.id) : Number(x))).filter(Number.isSafeInteger) : []);

function _hasTable(conn, name) {
  return !!conn.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}
function _cfg(conn, key) {
  if (!_hasTable(conn, 'admin_config')) return null;
  return conn.prepare('SELECT value FROM admin_config WHERE key = ?').get(key)?.value ?? null;
}

/** Ligne d'inventaire : id, source, état (public/test/off/restreint), comptes listés, lody seul, exception, à examiner. */
function _row(id, label, state, ids = [], detail = '') {
  const lodyOnly = state === 'restreint' && ids.length > 0 && ids.every(x => x === OWNER_ID);
  const exception = EXCEPTIONS[id] ?? null;
  const followup = state === 'restreint' ? FOLLOWUPS[id] ?? null : null;
  return { id, label, state, status: LABELS[state], ids, lodyOnly, detail, exception, followup, review: state === 'restreint' && !exception && !followup };
}

/**
 * Inventaire complet à partir d'une connexion better-sqlite3 (lecture seule).
 * `features` : catalogue FEATURES de server/previews.js (injectable pour les tests).
 */
function inventory(conn, { features = require(path.join(ROOT, 'server', 'previews.js')).FEATURES, nowMs = Date.now() } = {}) {
  const rows = [];

  // 1. Avant-premières (#131) : toute fonctionnalité déclarée, même sans ligne en base (= off).
  const stored = new Map();
  if (_hasTable(conn, 'preview_features')) {
    for (const r of conn.prepare('SELECT * FROM preview_features').all()) stored.set(r.feature_key, r);
  }
  for (const key of new Set([...Object.keys(features), ...stored.keys()])) {
    const r = stored.get(key);
    const mode = r?.mode === 'pilot' && r.test_open ? 'test' : r?.mode ?? 'off';   // #139 : voir previews.init
    const ids = mode === 'private' ? _ids(_json(r.private_ids, []))
      : mode === 'pilot' ? [...new Set([..._ids(_json(r.private_ids, [])), ..._ids(_json(r.pilot_ids, []))])] : [];
    const state = mode === 'public' || mode === 'test' || mode === 'off' ? mode : 'restreint';
    const ticket = features[key]?.ticket ? ` (#${features[key].ticket})` : ' (non déclarée dans FEATURES)';
    rows.push(_row(`preview:${key}`, `Avant-première ${key}${ticket}`, state, ids, `mode ${mode}`));
  }

  // 2. Modes off / pilot / on avec liste de pilotes.
  const pvpMode = _cfg(conn, 'pvp_mode') ?? 'off';
  rows.push(_row('pvp', 'Duels PvP (#126)', pvpMode === 'on' ? 'public' : pvpMode === 'pilot' ? 'restreint' : 'off',
    pvpMode === 'pilot' ? _ids(_json(_cfg(conn, 'pvp_pilots'), [])) : [], `pvp_mode ${pvpMode}`));
  const coMode = _cfg(conn, 'companies_mode') ?? 'off';
  rows.push(_row('companies', 'Compagnies / duos (#82)', coMode === 'on' ? 'public' : 'off', [], `companies_mode ${coMode}`));

  if (_hasTable(conn, 'souvenir_settings')) {
    const on = conn.prepare("SELECT value FROM souvenir_settings WHERE key = 'trades_enabled'").get()?.value === '1';
    rows.push(_row('souvenir_trades', 'Échanges de souvenirs ouverts à tous (#93)', on ? 'public' : 'off', [], `trades_enabled ${on ? 1 : 0}`));
  }
  if (_hasTable(conn, 'mission_live_settings')) {
    const m = Object.fromEntries(conn.prepare('SELECT key, value FROM mission_live_settings').all().map(r => [r.key, r.value]));
    const mode = m.mode ?? 'off';
    rows.push(_row('missions_live', 'Missions graduées (#68)', mode === 'on' ? 'public' : mode === 'pilot' ? 'restreint' : 'off',
      mode === 'pilot' ? _ids(_json(m.pilots, [])) : [], `mode ${mode}`));
  }
  if (_hasTable(conn, 'pickaxe_charge_settings')) {
    const c = _json(conn.prepare("SELECT value FROM pickaxe_charge_settings WHERE key = 'config'").get()?.value, {});
    const mode = c.mode ?? 'off';
    rows.push(_row('pickaxe_charges', 'Pioche à charges (#71)', mode === 'on' ? 'public' : mode === 'testers' ? 'restreint' : 'off',
      mode === 'testers' ? _ids(c.testers) : [], `mode ${mode}`));
  }

  if (_hasTable(conn, 'village_settings')) {   // #180 : paliers de la Forge (le mode « pilote » suit levels_pilots)
    const v = conn.prepare('SELECT * FROM village_settings WHERE id = 1').get() ?? {}, mode = v.forge_tiers_mode ?? 'off';
    rows.push(_row('forge_tiers', 'Paliers de la Forge (#180)', mode === 'on' ? 'public' : mode === 'pilot' ? 'restreint' : 'off',
      mode === 'pilot' ? _ids(_json(v.levels_pilots, [])) : [], `forge_tiers_mode ${mode}`));
  }

  // 3. Événements mensuels réservés aux testeurs, pas encore terminés (un événement de test expiré n'est plus visible).
  if (_hasTable(conn, 'monthly_events')) {
    for (const e of conn.prepare("SELECT id, status, testers, ends_at FROM monthly_events WHERE audience = 'test'").all()) {
      const end = Date.parse(e.ends_at);
      if (e.status === 'draft' || e.status === 'archived' || (Number.isFinite(end) && end <= nowMs)) continue;
      rows.push(_row(`event:${e.id}`, `Événement réservé aux testeurs ${e.id} (#56)`, 'restreint', _ids(_json(e.testers, [])), `statut ${e.status}`));
    }
  }

  // 4. Drop réel des œufs (#135) : verrou propre, public « tous les inscrits » ou « comptes du drapeau creatures ».
  if (_hasTable(conn, 'creature_settings')) {
    const d = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).drop ?? {};
    const audience = d.audience ?? 'registered';
    const state = !d.enabled ? 'off' : audience === 'registered' ? 'public' : 'restreint';
    rows.push(_row('creatures:drop', 'Drop réel des œufs (#135)', state, [], `drop ${d.enabled ? 'ON' : 'OFF'}, public ${audience}${Array.isArray(d.editionIds) && d.editionIds.length > 1 ? `, pool fossile ${d.editionIds.length} éditions (#177, jet unique)` : ''}`));
    // #163 — premier œuf : tous les inscrits quand il est actif (aucune liste de comptes)
    const st = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).starter ?? {};
    rows.push(_row('creatures:starter', 'Premier œuf (#163)', st.enabled ? 'public' : 'off', [], `premier œuf ${st.enabled ? 'ON' : 'OFF'}, tous les inscrits`));
    // #206 — œufs de progression : tous les inscrits (paliers de profondeur validée)
    const pg = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).progress ?? {};
    let steps = '?';   // paliers ouverts (#206, #224) ; base partielle : inconnu
    try { steps = conn.prepare("SELECT COUNT(*) n FROM creature_edition_channels c JOIN creature_editions e ON e.id = c.edition_id WHERE c.channel = 'progress' AND c.quota > 0 AND e.status = 'active'").get().n; } catch (_) { /* tables absentes */ }
    rows.push(_row('creatures:progress', 'Œufs de progression (#206)', pg.enabled ? 'public' : 'off', [], `${steps} paliers garantis ${pg.enabled ? 'ON' : 'OFF'}, tous les inscrits`));
    // #225 — œufs cachés : tous les inscrits (blocs ordinaires finis à la main)
    const hd = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).hidden ?? {};
    let hidden = '?';
    try { hidden = conn.prepare("SELECT COUNT(*) n FROM creature_edition_channels c JOIN creature_editions e ON e.id = c.edition_id WHERE c.channel = 'hidden' AND c.quota > 0 AND e.status = 'active'").get().n; } catch (_) { /* tables absentes */ }
    rows.push(_row('creatures:hidden', 'Œufs cachés (#225)', hd.enabled ? 'public' : 'off', [], `${hidden} éditions, tirage ${hd.enabled ? 'ON' : 'OFF'}, tous les inscrits`));
    // #215 — Résonances : cosmétiques, tirées à l'éclosion pour tous les inscrits
    const rz = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).resonance ?? {};
    rows.push(_row('creatures:resonance', 'Résonances des Diglings (#215)', rz.enabled ? 'public' : 'off', [], `tirage à l'éclosion ${rz.enabled ? 'ON' : 'OFF'}, cosmétique seulement`));
    // #185 — Diglings animés : démonstration visuelle pour tous les inscrits (défaut « test » tant que rien n'est enregistré)
    const an = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).anim?.mode ?? 'test';
    rows.push(_row('creatures:anim', 'Diglings animés (#185)', an, [], an === 'test' ? 'démonstration visuelle, sans possession ni écriture ; les autres Diglings restent fixes jusqu\'à la décision qualité' : `mode ${an}`));
    // #168 — œuf de Noël : tous les inscrits actifs pendant la fenêtre (aucune liste de comptes)
    const ho = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).holiday ?? {};
    rows.push(_row('creatures:holiday', 'Œuf de Noël Niviko (#168)', ho.enabled ? 'public' : 'off', [], `cadeau ${ho.enabled ? 'ON' : 'OFF'}, ${ho.startsAt || '?'} → ${ho.endsAt || '?'}, tous les inscrits`));
    // #286 — œuf des missions du premier du mois : tous les inscrits qui terminent leurs missions ce jour-là (aucune liste de comptes)
    const fd = _json(conn.prepare('SELECT data FROM creature_settings WHERE id = 1').get()?.data, {}).firstDay ?? {};
    rows.push(_row('creatures:firstDay', 'Œuf des missions du premier du mois (#286)', fd.enabled ? 'public' : 'off', [], `depuis ${fd.firstDate || '?'}, ${fd.recurring === false ? 'une seule journée' : 'chaque 1er du mois'}, tous les inscrits`));
  }
  // #168 — expéditions hivernales : tout Niviko éclos (aucune liste de comptes) ; recette #158 non listée (bac à sable)
  if (_hasTable(conn, 'creature_explore_settings')) {
    const xs = _json(conn.prepare('SELECT data FROM creature_explore_settings WHERE id = 1').get()?.data, {});
    const gv = xs.givre ?? {}, fp = xs.forage?.public ?? {};
    rows.push(_row('creatures:givre', 'Expéditions hivernales Niviko (#168)', gv.enabled ? 'public' : 'off', [], `givre ${gv.enabled ? 'ON' : 'OFF'}, Niviko éclos seulement`));
    // #170 — butins naturels publics : ouverts par la décision conjointe #170/#171/#172 seulement
    rows.push(_row('creatures:forage', 'Butins naturels d\'expédition (#170)', fp.enabled ? 'public' : 'off', [], fp.openedAt ? `ouverts le ${fp.openedAt.slice(0, 10)}, ${fp.enabled ? 'ON' : 'OFF'}` : 'prêts, ouverture avec #171/#172'));
    const hv = xs.harvest ?? {}, nm = xs.normal ?? {};   // #205 : sorties ordinaires, bois garanti, matériau de construction
    rows.push(_row('creatures:harvest', 'Expéditions de récolte (#158, #205)', nm.enabled ? 'public' : 'off', [], `${nm.durationMinutes} min, ⚡${nm.staminaCost} ; bois garanti ${hv.activeAt ? 'ON' : 'OFF'}, matériau de construction ${hv.activeAt && hv.build?.enabled ? 'ON' : 'OFF'}`));
  }
  return rows;
}

function format(rows) {
  const icon = { public: '✅', test: '🧪', off: '⏸', restreint: '🔒' };
  const lines = rows.map((r) => {
    const who = r.state === 'restreint' ? ` — comptes [${r.ids.join(', ')}]${r.lodyOnly ? ' (lody seul)' : ''}` : '';
    const tag = r.followup ? `  → ${TARGETS[r.followup.target]} par #${r.followup.ticket} : ${r.followup.why}` : r.review ? '  ⚠ à examiner (aucune exception documentée)' : r.exception && r.state !== 'public' && r.state !== 'test' ? `  · exception : ${r.exception}` : '';
    return `${icon[r.state]} ${r.status} · ${r.label} [${r.detail}]${who}${tag}`;
  });
  const n = rows.filter(r => r.review).length;
  const lody = rows.filter(r => r.lodyOnly).length;
  lines.push('', `${rows.length} ligne(s) · ${rows.filter(r => r.state === 'restreint').length} restreinte(s) dont ${lody} « lody seul » · ${rows.filter(r => r.followup).length} ouverture(s) décidée(s), portée(s) par un ticket · ${n} à examiner`);
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log('Usage : node scripts/beta-flags-audit.js [--db <chemin.sqlite>] [--json] [--strict]'); return 0; }
  const file = opts.db ?? path.join(process.cwd(), 'server', 'data', process.env.DB_FILE || 'dig.sqlite');
  const conn = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const rows = inventory(conn);
    console.log(opts.json ? JSON.stringify(rows, null, 2) : format(rows));
    return opts.strict && rows.some(r => r.review) ? 1 : 0;
  } finally { conn.close(); }
}

if (require.main === module) {
  try { process.exitCode = main(); } catch (e) { console.error(`✗ ${e.message}`); process.exitCode = 2; }
}

module.exports = { inventory, format, EXCEPTIONS, FOLLOWUPS, LABELS, OWNER_ID };
