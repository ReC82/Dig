#!/usr/bin/env node
/**
 * scripts/digling-names.js — contrôle des noms de Diglings (#243), LECTURE SEULE. Guide : docs/DIGLING-NAMES.md.
 *
 *   node scripts/digling-names.js check Nom1 Nom2 …   avis sur un lot proposé (code 1 si un nom est pris ou trop proche)
 *   node scripts/digling-names.js audit [--full]      fréquences, collisions et proximités du bestiaire
 *   Option commune : --db <base.sqlite> (défaut : la base réelle si elle est lisible, sinon les fiches du code).
 *
 * La sortie nomme des espèces secrètes : elle va dans le rapport privé du propriétaire, jamais dans un commentaire, un rapport du dépôt (public) ni le jeu.
 */
'use strict';
const fs = require('fs');
const N = require('../server/diglingNames');

const PROD = '/home/ubuntu/Dig/server/data/dig.sqlite';
const parse = v => { try { return JSON.parse(v); } catch (_) { return null; } };

/** Catalogue réel (toutes les fiches, sans filtre) complété par les fiches du code pas encore en base. */
function load(file) {
  const code = require('../server/creatures').DEFAULT_SPECIES;
  if (!file) return { source: 'fiches du code', species: code };
  const Database = require('better-sqlite3'), db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const rows = db.prepare('SELECT id, status, catalog_status, names, published FROM creature_species ORDER BY id').all()
      .map(r => ({ id: r.id, status: r.status, catalogStatus: r.catalog_status, names: parse(r.names) ?? {}, published: parse(r.published) }));
    const known = new Set(rows.map(r => r.id)), extra = code.filter(s => !known.has(s.id));
    return { source: `${file} (${rows.length} fiches) + ${extra.length} fiche(s) du code pas encore en base`, species: [...rows, ...extra] };
  } finally { db.close(); }
}

const pct = x => `${Math.round(x * 100)} %`;
const line = (label, list, prefix = '') => console.log(`${label} : ${list.map(e => `${prefix}${e.key} ${e.n} (${pct(e.share)})`).join(' · ')}`);

function audit(species, full) {
  const inv = N.inventory(species), names = inv.map(e => e.name), f = N.frequencies(names);
  console.log(`${f.total} espèces`);
  line('Finales sonores', f.endings, '-'); line('Dernière lettre', f.lastLetters); line('Deux dernières lettres', f.lastTwo, '-'); line('Initiales', f.firstLetters); line('Longueurs', f.lengths);
  const pairs = [];
  inv.forEach((e, i) => { for (const n of e.names) for (const x of N.collisions(n, inv.slice(i + 1))) if (!pairs.some(p => p.a === e.id && p.b === x.id)) pairs.push({ a: e.id, b: x.id, level: x.level, text: `${n} / ${x.other} : ${x.reason}` }); });
  console.log(`Doublons entre espèces : ${pairs.filter(p => p.level === 'exact').length} · noms proches : ${pairs.filter(p => p.level === 'close').length}`);
  for (const p of pairs) console.log(`  ${p.level === 'exact' ? '✗' : '~'} ${p.text}`);
  const multi = species.filter(s => N.formIssues(s.names).length);
  console.log(`Noms différents selon la langue ou accentués : ${multi.length}${multi.length ? ` (${multi.map(s => s.names.fr ?? s.id).join(', ')})` : ''}`);
  if (full) for (const e of inv) console.log(`  ${e.id} · ${e.names.join(' / ')} · -${N.ending(e.name)} · ${[e.status, e.catalogStatus].filter(Boolean).join(', ')}`);
}

function check(lot, species) {
  let bad = 0;
  const inv = N.inventory(species);
  lot.forEach((name, i) => {
    const hits = [...N.collisions(name, inv), ...N.collisions(name, lot.slice(0, i).map((n, k) => ({ id: `lot ${k + 1}`, name: n, names: [n] })))], form = N.formIssues({ fr: name });
    if (hits.length || form.length) bad++;
    console.log(`${hits.length || form.length ? '✗' : '✓'} ${name} (finale -${N.ending(name)})${[...hits.map(x => ` · ${x.level === 'exact' ? 'déjà pris' : 'trop proche'} : ${x.other} [${x.id}], ${x.reason}`), ...form.map(x => ` · ${x}`)].join('')}`);
  });
  const d = N.diversity(lot, inv.map(e => e.name));
  console.log(d.length ? `Diversité, à revoir ou à justifier :\n${d.map(x => `  ~ ${x}`).join('\n')}` : 'Diversité des finales : correcte');
  console.log('Reste à la main : recherche web (franchises, marques, sens fâcheux FR/EN/NL/ES/IT) et noms propres déjà employés dans le jeu.');
  return bad ? 1 : 0;
}

if (require.main === module) {
  const args = process.argv.slice(2), i = args.indexOf('--db'), given = i >= 0 ? args.splice(i, 2)[1] : null, full = args.includes('--full');
  const [cmd, ...rest] = args.filter(a => a !== '--full');
  if (!['audit', 'check'].includes(cmd) || (cmd === 'check' && !rest.length) || (i >= 0 && !given)) { console.error('usage : digling-names.js audit [--full] | check <Nom> [<Nom>…]   [--db <base.sqlite>]'); process.exit(2); }
  const { source, species } = load(given ?? (fs.existsSync(PROD) ? PROD : null));
  console.log(`Source : ${source}`);
  if (cmd === 'audit') audit(species, full); else process.exitCode = check(rest, species);
}
module.exports = { load };
