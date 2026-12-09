# Ticket #128 — Nettoyer les répertoires temporaires des tests Dig

Lien : https://github.com/ReC82/Dig/issues/128 — session DIGORCH du 09/12/2026.

## 1. État réel

**Déployé en production (SHA 56b8ad0)** — changement d'outillage de tests uniquement, rien
de visible en jeu. Aucune recette en jeu nécessaire ; contrôle proposé ci-dessous (côté serveur).

## 2. Problème mesuré

Le serveur partagé accumulait des dossiers `/tmp/dig-*` (≈ 4 000 dossiers / 10,5 Go supprimés le
08/12 par l'audit disque ReC82/knovelys#126, puis 146 nouveaux / 190 Mo le 08/12 au soir).

Mesure sur `develop` avant correction (suite complète, `TMPDIR` dédié) : **1 422 tests verts, mais
25 dossiers `dig-*` (≈ 36 Mo) laissés à chaque `npm test`**, venant de 25 fichiers de test qui
créaient leur base SQLite / dossier de sessions dans `os.tmpdir()` sans jamais les supprimer :

`admin-layout` (dig-62), `antibot-global-enforce-timer`, `badge-ai`, `beta-manage`,
`admin-block-sheet`, `collection-ai`, `decimal-damage-81`, `discord-access-50`, `event-images`,
`icon-studio-manual-quota-110`, `leagues-audit`, `micro-bonus-sim-81b`,
`missions-double-claim-83`, `missions-graded-68`, `missions-live`, `missions-recalibration-68`,
`mission-catalog`, `promotion-pause-98`, `admin-player-suggest`, `admin-players-90`,
`relic-catalog`, `news-soon-pvp-126`, `ui-icons`, `upgrade-catalog`, `whats-new`
(+ `news-soon-121` lors d'un arrêt en cours de test, + `dig-pvp-test` de la branche PvP #127).

Les autres fichiers nettoyaient dans `after()`, mais rien ne garantissait le nettoyage en cas
d'échec ou d'interruption.

## 3. Changements réalisés

- **`scripts/run-tests.js`** (désormais `npm test`) : crée **un dossier privé par exécution**
  (`$TMPDIR/dig-testrun-XXXXXX`, nom unique → sessions concurrentes isolées), y fait pointer
  `TMPDIR`/`TMP`/`TEMP` pour les tests et les serveurs de test qu'ils démarrent, et le **supprime à
  la fin : réussite, échec, Ctrl-C/SIGTERM/SIGHUP** (signal relayé, puis nettoyage ; SIGKILL du
  processus de test au bout de 10 s s'il ne s'arrête pas). Il ne supprime jamais que son propre
  dossier (préfixe vérifié). Code de sortie de `node --test` conservé.
  `npm test -- test/x.test.js` pour quelques fichiers ; `DIG_TEST_KEEP_TMP=1` conserve le dossier
  pour un diagnostic.
- **`test/helpers/tmp-dir.js`** : `makeTmpDir(prefix)` remplace
  `fs.mkdtempSync(path.join(os.tmpdir(), prefix))` ; le dossier est supprimé à la sortie du
  processus (réussite ou échec), y compris quand un fichier est lancé seul avec `node --test`
  (usage fréquent des sessions Claude). **134 fichiers de test convertis** mécaniquement.
- **`test/test-tmp-hygiene-128.test.js`** (11 tests) + fixtures `test/fixtures/tmp-128/` :
  succès sans résidu ; échec → code ≠ 0 et sans résidu ; interruption SIGTERM sans résidu ;
  3 exécutions concurrentes dans le même `/tmp` simulé → toutes propres, le dossier d'une autre
  session active et un dossier étranger restent intacts ; `DIG_TEST_KEEP_TMP` ; refus de supprimer
  un chemin étranger ; helper supprimé même en échec ; `npm test` passe bien par le lanceur ;
  garde-fous statiques (aucun `/tmp` en dur, aucun `mkdtempSync(os.tmpdir())` hors helper).
- **`docs/OPERATIONS.md`** § Tests : fonctionnement, options, consigne pour les scripts e2e.

**Nettoyage des résidus existants** : 146 dossiers `/tmp/dig-*` supprimés le 09/12 vers 12 h 20
(190 Mo), après vérification : propriétaire `ubuntu`, préfixes exclusivement ceux des tests
ci-dessus, dernière modification le 08/12 entre 21 h 31 et 22 h 53 (> 13 h), aucun fichier ouvert
par un processus (`/proc/*/fd` et `cwd`), aucun `node --test` d'une autre session en cours.
`/tmp/dig-deploy.lock` (verrou de `scripts/deploy.sh`) conservé. Aucun autre chemin touché.
Disque `/` : 71 % utilisés après.

## 4. SHA, branche, procédure de test

- Branche `fix/128-nettoyage-tmp-tests` (2d12347), **`develop` = 56b8ad0** (fusion).
- Rejouer :
  ```bash
  ls -d /tmp/dig-* | wc -l          # avant
  npm test                          # 1 433 tests
  ls -d /tmp/dig-* | wc -l          # après : identique (aucun nouveau dossier)
  node --test test/test-tmp-hygiene-128.test.js
  ```

## 5. Vérifications

- Suite complète sur la branche, sans fichier de clé IA (`HOME` vide) et `TMPDIR` surveillé :
  **1 433/1 433**, code 0, **0 dossier `dig-*` restant** (seul `node-compile-cache`, cache de
  compilation unique et réutilisé de npm/Node, pas un résidu Dig — il existe déjà en
  `/tmp/node-compile-cache` depuis octobre).
- Exécution directe `node --test` de 3 anciens fichiers fautifs : 27/27, 0 résidu.
- Release 56b8ad0 : `npm ci` + `npm test` dans le worktree de release : **1 433/1 433**, code 0 ; `ls -d /tmp/dig-*` = 1 avant et 1 après (`dig-deploy.lock` seul) — preuve en conditions réelles, sur le vrai `/tmp`.
- GitHub Actions : branche 2d12347 **success**, `develop` 56b8ad0 **success** (https://github.com/ReC82/Dig/actions/runs/48290646375), `main` 56b8ad0 : run https://github.com/ReC82/Dig/actions/runs/48293485144 (lancé au déploiement, même SHA que `develop` déjà vert).
- Limites : un `SIGKILL` du lanceur lui-même (kill -9, OOM) ne peut pas nettoyer — le dossier
  `dig-testrun-*` reste alors ; c'est exactement le cas que couvre le nettoyage quotidien de secours
  de knovelys#126 (> 24 h, non ouvert). Les scripts manuels `test/e2e/*.e2e.js` (hors `npm test`)
  écrivent des captures dans `OUT`/`SHOTS` (défaut `/tmp`) : non modifiés, consigne documentée.
- **Données joueurs** : aucune. Aucun fichier du serveur de jeu modifié.

## 6. Déploiement

- **SHA déployé : 56b8ad0** (`main` avancé en avance rapide 128a7a0 → 56b8ad0, 4 commits dont
  le rapport #126 ; `npm ci` non nécessaire, lock inchangé), le 09/12/2026 à 12 h 38.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261209-123847-pre-deploy-56b8ad0.sqlite`.
- Copie de la base de production démarrée sur le port 3122 (`NODE_ENV=production`) : `/health`
  ok, `/api/version` = `1.0.0+56b8ad0`, empreintes (lignes + hachage) de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ;
  copie supprimée.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` =
  `1.0.0+56b8ad0` ; journal `dig` sans erreur ; `pragma quick_check` = ok ; comptes joueurs
  inchangés (8 / 8 / 17 / 7).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 128a7a0` + `sudo systemctl restart dig`
  (aucune migration, aucun changement de base).

**Test proposé au propriétaire** (facultatif, côté serveur, pas en jeu) : après la prochaine
session Claude qui lance `npm test`, `ls -d /tmp/dig-* | wc -l` doit afficher 1
(`dig-deploy.lock`) — au lieu d'environ 25 dossiers de plus par exécution.

Classement : **Après lancement** (hygiène du serveur, pas visible par les joueurs ; prévient le
remplissage du disque partagé).

## 7. Choix techniques faits seul

- Double filet : dossier privé par exécution (garantit le nettoyage de TOUT ce qu'écrivent les
  tests et les serveurs qu'ils lancent, même les fichiers futurs qui oublieraient le helper) +
  helper par fichier (couvre les lancements directs `node --test`).
- Conversion mécanique des 134 fichiers plutôt que des 25 seuls fautifs : une seule règle à suivre
  et un garde-fou statique qui l'impose aux futurs tests.
- Pas de second script de nettoyage périodique côté Dig : le nettoyage quotidien de secours est
  confié à knovelys#126 (autorisation du propriétaire du 09/12) ; ses critères (dossiers
  `/tmp/dig-*` > 24 h, non ouverts, sans liens symboliques) restent compatibles. À exclure
  explicitement : `/tmp/dig-deploy.lock`. Nouveau préfixe possible après un SIGKILL :
  `/tmp/dig-testrun-XXXXXX`.
- Changelog joueur : aucun (outillage de tests uniquement).

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Restant / suites proposées

- Branche PvP #127 : elle contient `news-soon-pvp`/`pvp` tests créés avant ce ticket ; à sa
  prochaine mise à jour depuis `develop`, convertir ses éventuels nouveaux `mkdtempSync` en
  `makeTmpDir` (le garde-fou le signalera).
- (Après lancement) Scripts e2e : dossier de captures dédié par défaut.
