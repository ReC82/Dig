'use strict';
// #197 — vue du propriétaire : déjà livré → maintenant → à essayer, à partir de l'état du superviseur (lecture seule).
const { test, before } = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { makeTmpDir } = require('./helpers/tmp-dir');
const path = require('node:path');
const S = require('../scripts/owner-status');

let state;
const sqlite = (q) => execFileSync('sqlite3', [path.join(state, 'state.db'), q]);
const servedCheck = (sha) => ({ aaaaaaa: true, bbbbbbb: false }[sha] ?? null);
const view = () => S.collect({ state, served: 'aaaaaaa', servedCheck, phase: () => '' });

before(() => {
  state = makeTmpDir('dig-owner-status-');
  sqlite(`CREATE TABLE tasks(issue INTEGER PRIMARY KEY, title TEXT, status TEXT, priority INTEGER DEFAULT 20, commit_sha TEXT DEFAULT '',
      summary TEXT DEFAULT '', blockers TEXT DEFAULT '', next_action TEXT DEFAULT '', questions TEXT DEFAULT '[]', last_activity TEXT DEFAULT '', updated_at TEXT DEFAULT '', gh_labels TEXT DEFAULT '[]');
    CREATE TABLE sessions(id TEXT, issue INTEGER, pid INTEGER, started_at TEXT, ended_at TEXT);
    INSERT INTO sessions VALUES('orpheline', 9, 999999999, '2026-12-01T00:00:00Z', NULL);`);
  for (let i = 1; i <= 7; i++) {
    sqlite(`INSERT INTO tasks(issue,title,status,commit_sha,summary,next_action,last_activity) VALUES(${i},'[P2][UX] Écran ${i}','WAITING_OWNER','aaaaaaa',
      'EN LIGNE — BÊTA RÉELLE (tous), aaaaaaa (26/12 23:51). Nouveauté ${i}.','Recette du propriétaire : ouvrir l''écran ${i}','2026-12-2${i}T10:00:00Z')`);
  }
  sqlite(`INSERT INTO tasks(issue,title,status,commit_sha,summary,next_action,blockers) VALUES
    (20,'[P1] Pas en ligne','WAITING_OWNER','bbbbbbb','Prêt','Recette : essayer',''),
    (21,'[P1] Outil','WAITING_OWNER','aaaaaaa','Outil livré','Aucune',''),
    (22,'[P1] Inconnu','WAITING_OWNER','','','Recette : essayer',''),
    (30,'[P1] Bloqué','BLOCKED','','','','clé absente'),
    (40,'[P3] Reprise','READY','aaaaaaa','','',''),(41,'[P3] Neuf','READY','','','',''),
    (50,'[P1] Fini','DONE','aaaaaaa','','',''),(51,'[CONCEPT] Idée','SUSPENDED','','','','')`);
});

test('sans session vivante : dit « aucune session active », même avec une ligne orpheline', () => {
  assert.match(S.render(view()), /^EN COURS : aucune session active\./);
});

test('états distincts : à essayer, pas en ligne, non vérifiable, bloqué, prévu ; terminé et idée absents', () => {
  const v = view();
  assert.deepEqual(v.tests.map((t) => t.issue), [7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual([v.undeployed, v.unknown, v.delivered, v.blocked, v.planned].map((r) => r.map((t) => t.issue)), [[20], [22], [21], [30], [40, 41]]);
  const out = S.render(v);
  assert.match(out, /5 plus récents sur 7/);
  assert.match(out, /1\. #7 Écran 7\n {5}essai : ouvrir l'écran 7\n {5}nouveau : Nouveauté 7\./);
  assert.match(out, /Plus anciens, ouverts jusqu'à ta clôture : #2, #1/);
  assert.match(out, /#40 Reprise\n {5}reprise ; déjà livré : version aaaaaaa/);
  assert.match(out, /#41 Neuf \(nouveau\)/);
  assert.doesNotMatch(out, /#50|#51/);
});

test('session active : déjà livré → maintenant → phase, depuis la fiche de CETTE session', () => {
  sqlite(`INSERT INTO sessions VALUES('s', 40, ${process.pid}, '2026-12-26T10:00:00Z', NULL)`);
  try {
    S.writeBrief(['--brief', '40', '--before', 'exploration en ligne', '--now', 'retrait des minerais', '--phase', 'développement'], state);
    let out = S.render(view(), { embed: true });
    assert.match(out, /^EN COURS : #40 Reprise\n {2}déjà livré : exploration en ligne\n {2}maintenant : retrait des minerais\n {2}phase : développement\n/);
    // Fiche laissée par une session précédente : son travail n'est pas présenté comme l'actuel.
    const f = path.join(state, 'briefs', '40.json');
    fs.writeFileSync(f, JSON.stringify({ ...S.readBrief(40, state), updatedAt: '2026-12-25T00:00:00Z' }));
    out = S.render(view());
    assert.match(out, /déjà livré : exploration en ligne\n {2}maintenant : non précisé par la session/);
    assert.doesNotMatch(out, /retrait des minerais|phase :/);
  } finally { sqlite("DELETE FROM sessions WHERE id='s'"); }
});

test('fiche : ticket technique sans test en jeu, remplacement mutuel, options contrôlées', () => {
  S.writeBrief(['--brief', '7', '--no-game-test', 'CI de nuit'], state);
  assert.ok(!view().tests.some((t) => t.issue === 7));
  assert.match(S.render(view()), /#7 pas de test en jeu ; contrôle automatique restant : CI de nuit/);
  assert.equal(S.writeBrief(['--brief', '7', '--test', 'miner un bloc'], state).noGameTest, '');
  assert.equal(view().tests[0].test, 'miner un bloc');
  for (const bad of [['--brief', '../x', '--now', 'a'], ['--brief', '7'], ['--brief', '7', '--nimporte', 'a'], ['--brief', '7', '--now'], ['--brief', '7', '--now', '--test', 'a']]) {
    assert.throws(() => S.writeBrief(bad, state));
  }
});

test('la vue ne modifie pas l\'état du superviseur', () => {
  const read = () => fs.readFileSync(path.join(state, 'state.db'));
  const a = read(); view(); assert.ok(a.equals(read()));
});

test('#268 : ticket remis « à faire » sur GitHub mais resté en attente dans la file → signalé, avec la relance', () => {
  assert.doesNotMatch(S.render(view()), /IGNORÉ PAR LA FILE/);
  sqlite(`UPDATE tasks SET gh_labels='["P2", "statut: \\u00e0 faire"]' WHERE issue IN (3, 30, 41, 50)`); // 41 READY et 50 terminé : cas normaux
  sqlite("UPDATE tasks SET gh_labels='illisible' WHERE issue=4");
  try {
    assert.deepEqual(view().ignored.map((t) => t.issue), [3, 30]);
    for (const embed of [true, false]) assert.match(S.render(view(), { embed }), /IGNORÉ PAR LA FILE \(2\) : #3, #30\n.*un commentaire sur le ticket/);
  } finally { sqlite("UPDATE tasks SET gh_labels='[]'"); }
});
