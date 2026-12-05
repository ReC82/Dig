#!/usr/bin/env node
/**
 * scripts/check-player-changelog.js — changelog joueur obligatoire (#102).
 *
 *   node scripts/check-player-changelog.js [--base <réf>]
 *
 * 1. Valide toutes les entrées de server/content/changelog/*.json (erreur = code 1 ; traduction
 *    manquante = simple avertissement : un correctif critique n'est jamais bloqué par une traduction).
 * 2. Si la branche modifie ce que voient les joueurs (public/ hors admin, i18n/, contenus de jeu
 *    server/content/ hors changelog) sans ajouter ni modifier d'entrée de changelog, échoue — sauf si
 *    un message de commit de la branche contient « Changelog-joueur: aucun (raison) » (changement
 *    purement technique, invisible, essai non public…).
 * Base de comparaison : --base, sinon $CHANGELOG_BASE, sinon merge-base avec origin/develop.
 */
'use strict';

const { execFileSync } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const args = process.argv.slice(2);
const baseArg = args.includes('--base') ? args[args.indexOf('--base') + 1] : process.env.CHANGELOG_BASE;

const PLAYER_RE = [/^public\/(?!admin\/)/, /^i18n\//, /^server\/content\/(?!changelog\/)/];
const CHANGELOG_RE = /^server\/content\/changelog\/[^/]+\.json$/;
const OPT_OUT_RE = /^Changelog-joueur:\s*aucun\b/im;

let failed = false;

// 1. Validation des entrées
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
const { loadEntries } = require(path.join(ROOT, 'server', 'whatsNew.js'));
const { entries, problems } = loadEntries();
for (const p of problems) {
  for (const e of p.errors) { console.error(`✗ ${p.file} : ${e}`); failed = true; }
  for (const w of p.warnings) console.warn(`⚠ ${p.file} : ${w}`);
}
console.log(`Changelog joueur : ${entries.length} entrée(s) valide(s).`);

// 2. Changement visible sans entrée
let base = baseArg;
if (!base) {
  for (const ref of ['origin/develop', 'develop']) { try { base = git('merge-base', 'HEAD', ref); break; } catch (_) { /* réf. absente */ } }
}
if (!base) {
  console.log('Pas de base de comparaison (origin/develop absent) : contrôle du diff ignoré.');
} else {
  const files = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
  const player = files.filter(f => PLAYER_RE.some(re => re.test(f)));
  const changelog = files.filter(f => CHANGELOG_RE.test(f));
  const log = git('log', '--format=%B', `${base}..HEAD`);
  if (player.length && !changelog.length) {
    if (OPT_OUT_RE.test(log)) console.log(`Changement visible (${player.length} fichier(s)) déclaré sans changelog : « Changelog-joueur: aucun ».`);
    else {
      console.error([
        `✗ ${player.length} fichier(s) visibles des joueurs modifiés sans entrée de changelog joueur :`,
        ...player.slice(0, 10).map(f => `    ${f}`),
        '  → ajoute server/content/changelog/<clé>.json (voir server/content/changelog/README.md),',
        '    ou, si rien ne change réellement pour les joueurs, une ligne « Changelog-joueur: aucun (raison) » dans un message de commit.',
      ].join('\n'));
      failed = true;
    }
  } else if (changelog.length) console.log(`Entrée(s) de changelog dans cette branche : ${changelog.join(', ')}`);
}
process.exit(failed ? 1 : 0);
