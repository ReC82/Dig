'use strict';
/**
 * diglingNames.js — convention des NOMS DE DIGLINGS (#243, décision permanente du propriétaire du 29/12/2026).
 *
 * Calculs purs, partagés par le panel (saveSpecies), l'outil `scripts/digling-names.js`, la génération de visuels et la CI. Aucune écriture, aucun
 * renommage. La référence est TOUJOURS le catalogue réel (toutes les espèces, masquées et brouillons compris) : aucune liste de noms à tenir ici.
 *   - `exact` : même nom une fois la casse, les accents, les espaces et la ponctuation retirés → refusé pour un nom nouveau ;
 *   - `close` : nom trop proche à l'œil ou à l'oreille → alerte, revue humaine ;
 *   - diversité des finales d'un lot → alerte seulement, jamais un blocage.
 * Une édition n'a pas de nom d'espèce à elle : plusieurs éditions d'une même espèce ne sont jamais un doublon.
 * Guide de création : docs/DIGLING-NAMES.md. Ces fonctions ne sont exposées qu'aux routes admin (espèces secrètes).
 */

/** Espèces d'avant la convention (figé au 29/12/2026, ne grandit JAMAIS) : noms conservés, exclus des contrôles de forme de la CI. */
const LEGACY_IDS = new Set(('lithor ambrelin taupyre opalisse mousselin givrelutin cendrako fougerol nacrelle prismalo glaisor frimal fulgaro aerolo karsto hexlo '
  + 'pebbo tuftik embrik ripplo clayto glinto sleeto wafto rumblo kraggo thornik marsho delvo sootik hushlo flurro zinglo beryllo ruggo maplo plungo dustik '
  + 'kindlo swirlo berglo boltaro mossaro loambo tidalo tuskino nimbato joltelo').split(' '));
/** Anciens noms publics d'une espèce renommée : jamais recyclés. */
const FORMER_NAMES = { givrelutin: ['Givrelutin', 'Frostkin', 'Escarchín'] };
const NAME_RE = /^[A-Z][a-z]{3,9}$/;
const MAX_SHARE = 1 / 3, DOMINANT_SHARE = 0.1;

/** Forme comparée : minuscules, sans accent, espace ni ponctuation. */
const normalize = s => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/[^\p{L}\p{N}]/gu, '');
/** Forme sonore approchée, commune à FR/EN/NL/ES/IT. */
function soundKey(s) {
  return normalize(s).replace(/ph/g, 'f').replace(/th/g, 't').replace(/sch|sh|ch/g, 'x').replace(/ck|qu|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/z/g, 's').replace(/w/g, 'v').replace(/y/g, 'i').replace(/h/g, '').replace(/ou|oo/g, 'u').replace(/au|eau/g, 'o').replace(/ee/g, 'i')
    .replace(/(.)\1+/g, '$1').replace(/(?<=[^aeiou])e$/, '');
}
/** Finale sonore : dernière voyelle et ce qui la suit (« Nacrelle » → el, « Dustik » → ik, « Karsto » → o). */
const ending = s => (/[aeiou]+[^aeiou]*$/.exec(soundKey(s)) || [soundKey(s)])[0];

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** Lien entre deux noms : 'exact', 'close' ou null, avec la raison en clair. */
function compare(a, b) {
  const x = normalize(a), y = normalize(b);
  if (!x || !y) return null;
  if (x === y) return { level: 'exact', reason: 'même nom' };
  const short = Math.min(x.length, y.length), long = Math.max(x.length, y.length);
  if (short < 4) return null;
  if (soundKey(a) === soundKey(b)) return { level: 'close', reason: 'même prononciation' };
  const d = distance(x, y);
  if (d === 1 || (d === 2 && long >= 7)) return { level: 'close', reason: `${d} lettre${d > 1 ? 's' : ''} d'écart` };
  if (x.slice(0, 4) === y.slice(0, 4) && ending(a) === ending(b)) return { level: 'close', reason: 'même début et même finale' };
  if (x.startsWith(y) || y.startsWith(x)) return { level: 'close', reason: 'un nom contient l\'autre' };
  return null;
}

const _langs = o => Object.values(o && typeof o === 'object' ? o : {}).filter(v => typeof v === 'string' && v.trim());
/**
 * Inventaire : une entrée par espèce, avec son nom et tous ses autres noms (langues, nom publié, anciens noms, identifiant).
 * `species` = `creatures.species()` (catalogue réel) ou `DEFAULT_SPECIES` (fiches du code) : { id, names, published?, status?, catalogStatus? }.
 */
function inventory(species) {
  return species.map(s => {
    const all = [..._langs(s.names), ..._langs(s.published?.names), ...(Object.hasOwn(FORMER_NAMES, s.id) ? FORMER_NAMES[s.id] : []), s.id], seen = new Set();
    return { id: s.id, name: s.names?.fr ?? s.id, status: s.status ?? null, catalogStatus: s.catalogStatus ?? null,
      names: all.filter(n => { const k = normalize(n); return k && !seen.has(k) && seen.add(k); }) };
  });
}
/** Collisions d'un nom avec les AUTRES espèces (`id` = l'espèce qui porte ce nom), exactes d'abord. */
function collisions(name, inv, { id = null } = {}) {
  const out = [];
  for (const e of inv) {
    if (e.id === id) continue;
    let best = null;
    for (const other of e.names) {
      const r = compare(name, other);
      if (r && (!best || (r.level === 'exact' && best.level !== 'exact'))) best = { ...r, id: e.id, name: e.name, other };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'exact' ? -1 : 1));
}
/** Forme d'un nouveau nom : identique partout, 4 à 10 lettres sans accent. Rend la liste des écarts (vide = conforme). */
function formIssues(names) {
  const l = _langs(names), out = [];
  if (new Set(l).size > 1) out.push('le nom doit être identique dans toutes les langues');
  if (l.some(n => !NAME_RE.test(n))) out.push('une majuscule puis 3 à 9 lettres, sans accent, espace ni chiffre');
  return out;
}

const _count = list => [...list.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].map(([key, n]) => ({ key, n, share: n / list.length })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
function frequencies(names) {
  return { total: names.length, endings: _count(names.map(ending)), lastLetters: _count(names.map(n => normalize(n).slice(-1))), lastTwo: _count(names.map(n => normalize(n).slice(-2))),
    firstLetters: _count(names.map(n => normalize(n)[0])), lengths: _count(names.map(n => String(normalize(n).length))) };
}
/** Alertes de diversité d'un lot (jamais bloquantes) : finales variées dans le lot, et finale peu présente au bestiaire pour un ajout seul. */
function diversity(lot, existing = []) {
  const f = frequencies(lot), out = [];
  if (lot.length >= 3) {
    if (f.endings.length < 3) out.push(`seulement ${f.endings.length} finale(s) sonore(s) différente(s), 3 attendues`);
    for (const e of f.endings) if (e.n > Math.ceil(lot.length * MAX_SHARE)) out.push(`finale -${e.key} sur ${e.n} noms du lot sur ${lot.length} (un tiers au plus)`);
    for (const e of f.firstLetters) if (e.n > Math.ceil(lot.length / 2)) out.push(`initiale ${e.key.toUpperCase()} sur ${e.n} noms du lot sur ${lot.length}`);
  }
  if (existing.length >= 10) {
    const dominant = new Map(frequencies(existing).endings.filter(e => e.share >= DOMINANT_SHARE).map(e => [e.key, e]));
    for (const n of lot) { const e = dominant.get(ending(n)); if (e) out.push(`${n} : finale -${e.key} déjà portée par ${e.n} espèces sur ${existing.length}`); }
  }
  return out;
}
/** Avis complet sur des noms proposés (panel, outil) : collisions, forme, diversité. `names` = textes par langue d'UNE espèce. */
function review(names, species, { id = null } = {}) {
  const inv = inventory(species), found = new Map();
  for (const n of new Set(_langs(names))) for (const x of collisions(n, inv, { id })) if (!found.has(x.id) || (x.level === 'exact' && found.get(x.id).level !== 'exact')) found.set(x.id, { ...x, proposed: n });
  const legacy = LEGACY_IDS.has(id), all = [...found.values()], name = names?.fr;
  return { exact: all.filter(x => x.level === 'exact'), close: all.filter(x => x.level === 'close'), form: legacy ? [] : formIssues(names),
    diversity: legacy || !name ? [] : diversity([name], inv.filter(e => e.id !== id).map(e => e.name)) };
}
/** Avis en phrases courtes pour le panel. */
const messages = r => [...r.exact.map(x => `« ${x.proposed} » est déjà pris par ${x.name} (${x.id})`), ...r.close.map(x => `« ${x.proposed} » est trop proche de ${x.other} (${x.id}) : ${x.reason}`), ...r.form, ...r.diversity];

module.exports = { LEGACY_IDS, FORMER_NAMES, normalize, soundKey, ending, compare, inventory, collisions, formIssues, frequencies, diversity, review, messages };
