/**
 * #148 — Skills GameDev Craft intégrés dans .claude/skills (contenu externe audité, épinglé).
 *  - chaque skill retenu est une copie exacte du SHA upstream audité (empreinte SHA-256),
 *    à la seule exception documentée de `disable-model-invocation: true` sur l'audit global ;
 *  - un dossier = un seul SKILL.md (aucun script, hook ni fichier exécutable) ;
 *  - aucune clé de frontmatter qui élargirait les permissions (allowed-tools, hooks…) ;
 *  - la liste installée = la liste retenue dans docs/GAMEDEV-CRAFT.md (pas d'ajout silencieux) ;
 *  - provenance (SHA upstream) et licence MIT conservées.
 * Lancer : npm test
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SKILLS_DIR = path.join(ROOT, '.claude', 'skills');
const TP = path.join(ROOT, 'third_party', 'gamedev-craft');
const UPSTREAM_SHA = '3657dd668099efae6ab61447f7cbbc8040020cee';
const RETAINED = [
  'gamedev-craft-audit', 'gamedev-craft-controls', 'gamedev-craft-feedback', 'gamedev-craft-loading',
  'gamedev-craft-loot', 'gamedev-craft-onboarding', 'gamedev-craft-playtesting',
  'gamedev-craft-vertical-slice', 'gamedev-craft-visual-readability',
];
// Seul écart local autorisé : l'audit global n'est invocable que sur demande explicite (/gamedev-craft-audit).
const LOCAL_PATCH = { 'gamedev-craft-audit': 'disable-model-invocation: true\n' };

function upstreamHashes() {
  const out = {};
  for (const line of fs.readFileSync(path.join(TP, 'upstream-sha256.txt'), 'utf8').trim().split('\n')) {
    const [hash, file] = line.trim().split(/\s+/);
    out[file.split('/')[1]] = hash;
  }
  return out;
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

test('#148 : la liste installée correspond exactement aux skills retenus', () => {
  const installed = fs.readdirSync(SKILLS_DIR).filter((n) => n.startsWith('gamedev-craft-')).sort();
  assert.deepStrictEqual(installed, [...RETAINED].sort());
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'GAMEDEV-CRAFT.md'), 'utf8');
  for (const name of RETAINED) assert.match(doc, new RegExp('`' + name + '`'), `${name} documenté`);
  assert.ok(doc.includes(UPSTREAM_SHA), 'SHA upstream cité dans la doc');
});

test('#148 : chaque skill est la copie exacte du SHA audité (sauf écart documenté)', () => {
  const hashes = upstreamHashes();
  assert.strictEqual(Object.keys(hashes).length, 19, '19 skills upstream inventoriés');
  for (const name of RETAINED) {
    const dir = path.join(SKILLS_DIR, name);
    const entries = fs.readdirSync(dir);
    assert.deepStrictEqual(entries, ['SKILL.md'], `${name} : un seul SKILL.md`);
    const st = fs.lstatSync(path.join(dir, 'SKILL.md'));
    assert.ok(st.isFile() && !st.isSymbolicLink(), `${name} : fichier ordinaire`);
    assert.strictEqual(st.mode & 0o111, 0, `${name} : non exécutable`);
    let text = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
    if (LOCAL_PATCH[name]) {
      assert.ok(text.includes(LOCAL_PATCH[name]), `${name} : écart local présent`);
      text = text.replace(LOCAL_PATCH[name], '');
    }
    assert.strictEqual(sha256(Buffer.from(text, 'utf8')), hashes[name], `${name} : contenu identique à upstream`);
  }
});

test('#148 : frontmatter sans permission supplémentaire, nom = dossier', () => {
  for (const name of RETAINED) {
    const text = fs.readFileSync(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
    const m = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(m, `${name} : frontmatter`);
    const keys = m[1].split('\n').map((l) => l.split(':')[0].trim()).filter(Boolean);
    const allowed = new Set(['name', 'description', 'disable-model-invocation']);
    for (const k of keys) assert.ok(allowed.has(k), `${name} : clé ${k} non autorisée`);
    assert.match(m[1], new RegExp('^name: ' + name + '$', 'm'));
    assert.doesNotMatch(text, /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/, `${name} : aucun caractère invisible`);
  }
});

test('#148 : licence et provenance conservées', () => {
  assert.match(fs.readFileSync(path.join(TP, 'LICENSE'), 'utf8'), /MIT License[\s\S]*Nemanja Dragun/);
  const prov = fs.readFileSync(path.join(TP, 'PROVENANCE.md'), 'utf8');
  assert.ok(prov.includes(UPSTREAM_SHA));
  assert.match(prov, /github\.com\/ndragun92\/gamedev-craft/);
});
