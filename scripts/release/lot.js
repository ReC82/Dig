#!/usr/bin/env node
'use strict';
/**
 * Contenu exact d'une version proposée à la PROD (#140) : tous les tickets présents entre la version en PROD et le commit proposé.
 * La liste validée doit être EXHAUSTIVE : un ticket présent mais non annoncé, ou annoncé mais absent, refuse la version.
 *
 *   node scripts/release/lot.js --base <commit en PROD> --head <commit proposé>                 affiche le lot
 *   node scripts/release/lot.js --base … --head … --tickets "295 297"                           contrôle (code 1 si différent)
 *   node scripts/release/lot.js --base … --head origin/develop --pick "297"                     fusions à reprendre pour ne livrer que ces tickets
 *
 * Un commit sans numéro de ticket qui touche autre chose que de la documentation bloque aussi la version.
 */
const { execFileSync } = require('child_process');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6 }).trim();
const DOC = /^(docs\/|[^/]+\.md$)/;
/** Numéros cités par un sujet de commit : « (#12) », « (#12, #15) », « #12 : … ». */
const ticketsOf = s => [...new Set([...s.matchAll(/#(\d{1,6})\b/g)].map(m => Number(m[1])))];

function lot(base, head) {
  if (git('merge-base', base, head) !== git('rev-parse', `${base}^{commit}`)) throw new Error('la version proposée ne contient pas la version en PROD : elle ferait disparaître des corrections');
  const commits = git('log', '--no-merges', '--format=%H%x09%s', `${base}..${head}`).split('\n').filter(Boolean).map(l => {
    const [sha, subject] = l.split('\t');
    const files = git('show', '--format=', '--name-only', sha).split('\n').filter(Boolean);
    return { sha, subject, tickets: ticketsOf(subject), doc: files.every(f => DOC.test(f)) };
  });
  const code = commits.filter(c => !c.doc);
  return { commits: commits.length, tickets: [...new Set(code.flatMap(c => c.tickets))].sort((a, b) => a - b), orphans: code.filter(c => !c.tickets.length) };
}

function compare(found, declared) {
  return { missing: found.tickets.filter(t => !declared.includes(t)), absent: declared.filter(t => !found.tickets.includes(t)), orphans: found.orphans };
}

function main(argv) {
  const opt = k => { const i = argv.indexOf(`--${k}`); return i < 0 ? null : argv[i + 1]; };
  const base = opt('base'), head = opt('head'), nums = s => [...new Set((s || '').split(/[\s,#]+/).filter(Boolean).map(Number))];
  if (!base || !head) { console.error('usage : lot.js --base <commit> --head <commit> [--tickets "…"] [--pick "…"]'); return 2; }
  if (opt('pick') !== null) {
    const want = nums(opt('pick'));
    const merges = git('log', '--first-parent', '--reverse', '--format=%H%x09%P%x09%s', `${base}..${head}`).split('\n').filter(Boolean).map(l => l.split('\t'))
      .map(([sha, parents, subject]) => ({ sha, merge: parents.includes(' '), subject, tickets: ticketsOf(subject) })).filter(m => m.tickets.some(t => want.includes(t)));
    console.log(`git switch -c release/<date> ${base}`);
    for (const m of merges) console.log(`git cherry-pick -x ${m.merge ? '-m 1 ' : ''}${m.sha.slice(0, 10)}   # ${m.subject}`);
    return 0;
  }
  const l = lot(base, head);
  console.log(`${l.commits} commit(s), tickets : ${l.tickets.map(t => `#${t}`).join(' ') || 'aucun'}`);
  for (const o of l.orphans) console.log(`sans ticket : ${o.sha.slice(0, 7)} ${o.subject}`);
  if (opt('tickets') === null) return 0;
  const c = compare(l, nums(opt('tickets')));
  if (c.missing.length) console.error(`NON VALIDÉS mais présents : ${c.missing.map(t => `#${t}`).join(' ')}`);
  if (c.absent.length) console.error(`annoncés mais absents : ${c.absent.map(t => `#${t}`).join(' ')}`);
  if (c.orphans.length) console.error('du code sans numéro de ticket est présent');
  return c.missing.length || c.absent.length || c.orphans.length ? 1 : 0;
}
module.exports = { ticketsOf, lot, compare };
if (require.main === module) { try { process.exitCode = main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exitCode = 1; } }
