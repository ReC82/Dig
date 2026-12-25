'use strict';
// #48-J (propriétaire 25/12/2026, issuecomment-8069663446) : la relance de l'horizon des collections de la semaine
// ouvre un ticket que DIGORCH prend en file — labels agent:auto/P1/priority:P1 + « statut: à faire », un seul ticket
// ouvert à la fois, simulation sans création, workflow déclenchable (planifié + manuel) sur `main`.
// `gh` est remplacé par un faux exécutable qui journalise ses arguments : aucun appel réseau, aucun ticket réel.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'tools', 'collections', 'horizon-ticket.sh');
const WORKFLOW = path.join(ROOT, '.github', 'workflows', 'weekly-collections-horizon.yml');

function sandbox(openIssues) {
  const dir = makeTmpDir('dig-48j-');
  const log = path.join(dir, 'gh.log');
  // Faux gh : `issue list` renvoie la sortie jq attendue (numéros), `issue create` est journalisé.
  fs.writeFileSync(path.join(dir, 'gh'), `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "${log}"
if [ "$1 $2" = "issue list" ]; then printf '%s' "${openIssues}"; fi
if [ "$1 $2" = "issue create" ]; then
  while [ $# -gt 0 ]; do if [ "$1" = "--body-file" ]; then cp "$2" "${dir}/body.md"; fi; shift; done
  echo "https://github.com/ReC82/Dig/issues/999"
fi
`, { mode: 0o755 });
  const horizon = { problems: {}, horizon: { ready: 5, target: 4, refill: 6, refillNeeded: true,
    missing: ['2027-W09', '2027-W10', '2027-W11'] } };
  fs.writeFileSync(path.join(dir, 'horizon.json'), JSON.stringify(horizon));
  return { dir, log };
}

function run(sb, env = {}) {
  return spawnSync('bash', [SCRIPT, path.join(sb.dir, 'horizon.json')], { encoding: 'utf8',
    env: { ...process.env, PATH: `${sb.dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'ReC82/Dig', DRY_RUN: '', ...env } });
}

test('#48-J sous le seuil, aucun ticket ouvert : un ticket créé avec les 4 labels de la file DIGORCH', () => {
  const sb = sandbox('');
  try {
    const r = run(sb);
    assert.strictEqual(r.status, 0, r.stderr);
    const calls = fs.readFileSync(sb.log, 'utf8').trim().split('\n');
    assert.strictEqual(calls.length, 2);
    assert.match(calls[0], /^issue list .*--state open --label agent:auto/);
    const create = calls[1];
    assert.match(create, /^issue create --repo ReC82\/Dig --title \[P1\]\[Auto\] Collections de la semaine — préparer 2027-W09 et suivantes/);
    for (const l of ['agent:auto', 'P1', 'priority:P1', 'statut: à faire']) assert.ok(create.includes(`--label ${l}`), l);
    const body = fs.readFileSync(path.join(sb.dir, 'body.md'), 'utf8');
    assert.match(body, /issuecomment-8067443497/);
    assert.match(body, /2027-W09, 2027-W10, 2027-W11/);
    assert.match(body, /5 semaine\(s\) suivante\(s\) prête\(s\)/);
    // Le corps ne doit pas déclarer de dépendance au sens de DIGORCH (« dépend de #48 » bloquerait le ticket).
    assert.doesNotMatch(body, /(d[ée]pend(ance)?s?\s+(de|du|des|d'|on)|bloqu[ée]e?\s+par|blocked\s+by|pr[ée]requis|requires)\s*:?\s*#\d/i);
  } finally { fs.rmSync(sb.dir, { recursive: true, force: true }); }
});

test('#48-J ticket de préparation déjà ouvert : aucune création (pas de doublon)', () => {
  const sb = sandbox('201\n');
  try {
    const r = run(sb);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /déjà ouvert \(#201\)/);
    assert.doesNotMatch(fs.readFileSync(sb.log, 'utf8'), /issue create/);
  } finally { fs.rmSync(sb.dir, { recursive: true, force: true }); }
});

test('#48-J simulation (DRY_RUN=1) : le ticket est affiché, jamais créé', () => {
  const sb = sandbox('');
  try {
    const r = run(sb, { DRY_RUN: '1' });
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /SIMULATION/);
    assert.match(r.stdout, /statut:\\ à\\ faire|'statut: à faire'/);
    assert.doesNotMatch(fs.readFileSync(sb.log, 'utf8'), /issue create/);
  } finally { fs.rmSync(sb.dir, { recursive: true, force: true }); }
});

test('#48-J workflow : planifié + manuel sur main, script appelé, simulation forcée pour une date simulée', () => {
  const y = fs.readFileSync(WORKFLOW, 'utf8');
  assert.match(y, /schedule:\s*\n\s*- cron: '17 6 \* \* \*'/);
  assert.match(y, /workflow_dispatch:/);
  assert.match(y, /ref: main/);
  assert.match(y, /issues: write/);
  assert.match(y, /bash tools\/collections\/horizon-ticket\.sh horizon\.json/);
  assert.match(y, /github\.event\.inputs\.now != ''/);
  assert.match(y, /--now "\$SIM_NOW"/);
  // Plus aucune création inline (un seul chemin de création, celui testé ci-dessus).
  assert.doesNotMatch(y, /gh issue create/);
});
