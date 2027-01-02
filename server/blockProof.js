'use strict';
/**
 * blockProof.js — quel bloc a donné cette trouvaille ? (#244, demande du propriétaire du 29/12/2026)
 *
 * Étiquette seulement : AUCUN tirage, curseur, garantie ni quota n'en dépend. Une sauvegarde peut regrouper plusieurs blocs, sans leur ordre : le
 * matériau n'est donc retenu que s'il est le SEUL possible. À chaque passage, l'appelant garde un relevé par type ({ h, v }) à côté de son curseur ;
 * au passage suivant, le bloc est « prouvé » si, depuis ce relevé :
 *   - un seul type tirable a augmenté parmi les blocs naturels finis à la main (seasonStats.handFinalByType) ;
 *   - le serveur a lui-même validé au moins un bloc de ce type (badges #38 : borné par les mètres retenus, la preuve qui crédite l'inventaire) ;
 *   - ce type est publié et existe à cette profondeur.
 * Sinon : « several » (plusieurs blocs possibles) ; sans relevé précédent : « unrecorded ». Jamais de déduction ni de rattrapage.
 */
const db = require('./db');

const conn = () => db.getDb();
const OTHER = '?';   // types inconnus du catalogue : jamais nommés, mais ils empêchent toute conclusion

const _published = () => new Map((require('./blockCatalog').readPublished().types ?? []).map(t => [t.id, t]));
const _int = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
const _parse = s => { try { const o = JSON.parse(s); return o && o.h && o.v ? o : null; } catch (_) { return null; } };

/** Relevé actuel : { h: blocs finis à la main par type (saison), v: blocs du type validés par le serveur (toutes saisons) } ; null si la table manque. */
function snapshot(userId, seasonStats) {
  const m = seasonStats?.handFinalByType;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const pub = _published(), h = {}, v = {};
  for (const [id, n] of Object.entries(m)) { const k = pub.has(id) ? id : OTHER, x = _int(n); if (x) h[k] = (h[k] ?? 0) + x; }
  try {
    for (const r of conn().prepare("SELECT stat, value FROM badge_player_stats WHERE user_id = ? AND stat LIKE 'blocks:%'").all(userId)) { const id = r.stat.slice(7); if (pub.has(id) && r.value > 0) v[id] = r.value; }
  } catch (_) { return null; }   // statistiques absentes (base de test partielle)
  return { h, v };
}

/**
 * @param {string|null} prev   relevé JSON du passage précédent
 * @param {object|null} now    snapshot() de ce passage
 * @param {(id: string) => boolean} keep  types tirables par ce jet
 * @param {object} [spent]     blocs validés à ne pas compter, par type (Rage : détruits sans coup final)
 * @returns {{ blockState: 'proven'|'several'|'unrecorded', block?: { id, rarity }, blockDepth: number, depthExact: boolean }}
 *   `blockDepth` : la profondeur validée suit le bloc en cours, le bloc détruit est donc un mètre plus haut ; exacte seulement si un seul mètre
 *   a été descendu depuis le passage précédent et que la profondeur déclarée est entièrement validée.
 */
function prove({ prev, now, keep, sameSeason, depthBefore, depthNow, reportedDepth, spent = {} }) {
  const out = { blockState: 'unrecorded', blockDepth: Math.max(1, depthNow - 1), depthExact: !!sameSeason && depthNow - depthBefore === 1 && Number(reportedDepth) === depthNow };
  const old = _parse(prev);
  if (!old || !now) return out;
  const before = sameSeason ? old.h : {}, grown = Object.keys(now.h).filter(id => (id === OTHER || keep(id)) && now.h[id] > (before[id] ?? 0));
  out.blockState = 'several';
  if (grown.length !== 1 || grown[0] === OTHER) return out;
  const id = grown[0], type = _published().get(id);
  if (!type || type.minDepth > depthNow || (now.v[id] ?? 0) - (old.v[id] ?? 0) - (spent[id] ?? 0) < 1) return out;
  return { ...out, blockState: 'proven', block: { id, rarity: type.rarity ?? null } };
}

/** Bloc désigné par une ligne du serveur (destruction de Rage #177 : bloc et profondeur enregistrés un par un). */
function fromRow({ blockId, depth }) {
  const type = _published().get(blockId);
  return { blockState: type ? 'proven' : 'several', ...(type ? { block: { id: blockId, rarity: type.rarity ?? null } } : {}), blockDepth: depth, depthExact: true };
}

/**
 * Provenance montrée au propriétaire de l'œuf, lue dans la provenance écrite par le serveur à l'émission. Jamais les éditions du tirage (`pool`), ni une
 * espèce, ni une donnée technique. Œuf d'avant #244 : ce qui manque est dit « unrecorded », jamais deviné.
 */
function view(egg) {
  const p = egg?.provenance ?? {}, src = p.source ?? null, out = { at: p.at ?? egg?.foundAt ?? null };
  const mined = kind => ({ ...out, kind, depth: p.blockDepth ?? p.depth ?? null, depthExact: p.depthExact === true, blockState: p.blockState ?? 'unrecorded', block: p.blockState === 'proven' && p.block ? { id: p.block.id, rarity: p.block.rarity ?? null } : null });
  if (src === 'hidden') return mined('hidden');
  if (src === 'mining') return mined('fossil');
  if (src === 'rage') return { ...(p.blockState ? mined('fossil') : { ...mined('fossil'), ...(p.rageBlock ? _old(p.rageBlock) : {}) }), rage: true };
  if (src === 'starter') return { ...out, kind: 'starter', blocks: p.blocks ?? null };
  if (src === 'progress') return { ...out, kind: 'progress', depth: p.step ?? null };
  if (src === 'wild_cave') return { ...out, kind: 'cave', level: p.level ?? null };
  if (src === 'holiday') return { ...out, kind: 'holiday' };
  if (src === 'first_day') return { ...out, kind: 'first_day' };   // #286
  if (src === 'ritual') return { ...out, kind: 'ritual' };   // #292
  if (src === 'referral') return { ...out, kind: 'referral' };
  return { ...out, kind: egg?.test || String(src ?? '').startsWith('admin') ? 'test' : 'unknown' };
}
/** Œuf de Rage d'avant #244 : son bloc exact était déjà enregistré par le serveur. */
function _old(row) { const r = fromRow(row); return { depth: r.blockDepth, depthExact: true, blockState: r.blockState, block: r.block ?? null }; }

module.exports = { snapshot, prove, fromRow, view };
