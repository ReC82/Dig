#!/usr/bin/env node
'use strict';
/**
 * Contrôle de syntaxe de tous les fichiers JavaScript suivis (#190) — même verdict que
 * `node --check` fichier par fichier (ancien `npm run check`), mais en UN seul processus : ~600 démarrages
 * de Node en moins (≈ 25 s → ≈ 2 s sur la machine partagée).
 *
 * Chaque fichier est compilé comme Node le ferait avec `node --check` : module CommonJS enveloppé
 * (fichiers .js, pas de `"type": "module"` dans package.json), ligne `#!` initiale tolérée. Rien n'est
 * exécuté. Fichiers .mjs, et tout fichier refusé par la compilation rapide → `node --check` (verdict de Node).
 *
 *   node scripts/check-syntax.js [fichiers…]   (défaut : git ls-files '*.js')
 * Code retour 1 et liste des fichiers en erreur si une syntaxe est invalide.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

function files(argv) {
  if (argv.length) return argv;
  return execFileSync('git', ['ls-files', '-z', '*.js', '*.mjs', '*.cjs'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
}

function checkOne(file) {
  const abs = path.resolve(ROOT, file);
  if (file.endsWith('.mjs')) {
    try { execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' }); return null; } catch (e) { return String(e.stderr || e.message); }
  }
  let src = fs.readFileSync(abs, 'utf8');
  if (src.startsWith('#!')) src = `//${src.slice(2)}`;
  try {
    vm.compileFunction(src, ['exports', 'require', 'module', '__filename', '__dirname'], { filename: abs });
    return null;
  } catch (e) {
    // Verdict final de Node lui-même (détection automatique ESM de Node 22, cas limites) : le contrôle
    // rapide ne peut donc jamais être plus permissif ni plus strict que `node --check`.
    try { execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' }); return null; } catch (e2) {
      return `${abs}: ${e.name}: ${e.message}`;
    }
  }
}

function main(argv) {
  const list = files(argv);
  const errors = [];
  for (const f of list) { const err = checkOne(f); if (err) errors.push(err); }
  if (errors.length) {
    for (const e of errors) process.stderr.write(`${e}\n`);
    process.stderr.write(`${errors.length} fichier(s) en erreur de syntaxe sur ${list.length}\n`);
    process.exit(1);
  }
  process.stdout.write(`syntaxe OK : ${list.length} fichiers JavaScript\n`);
}

module.exports = { checkOne };
if (require.main === module) main(process.argv.slice(2));
