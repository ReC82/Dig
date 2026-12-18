# Ticket #138 — Hygiène permanente du stockage et nettoyage obligatoire après chaque ticket

Lien : https://github.com/ReC82/Dig/issues/138 — session DIGORCH du 18/12/2026.

## 1. État réel

**Déployé en production (SHA `0e0c865`) — en attente de recette.** Nettoyage initial effectué : 382 résidus Dig supprimés de `/tmp` (345,6 Mo), 0 échec.

Rien n'est visible en jeu : c'est de l'outillage d'exploitation (pas d'entrée de changelog joueur,
pas d'annonce Bientôt).

## 2. Résultat

- **Consigne permanente** dans `CLAUDE.md` (fichier versionné que Claude Code charge au début de chaque
  session lancée dans `/home/ubuntu/Dig`, donc active pour toutes les sessions DIGORCH après le
  déploiement) : section « Hygiène du stockage et nettoyage obligatoire en fin de ticket (#138) ».
  Elle impose un dossier temporaire par session, l'étape `end-ticket` à la fin de chaque ticket
  (succès, échec ou blocage), le bilan compact dans le rapport, et liste les interdits (`git clean`,
  `reset --hard`, `--force`, `rm -rf` avec joker, liens suivis) et ce qui n'est jamais touché.
- **Outil** `scripts/storage-hygiene.js` (sans dépendance) :
  - `audit` (lecture seule) : `/tmp` classé élément par élément, worktrees, branches locales intégrées,
    sauvegardes, fichiers inattendus de `server/data` en production, état digorch, cache Playwright ;
  - `clean` (simulation) / `clean --apply` ;
  - `scratch <n>` : crée `/tmp/dig-session-<n>-XXXXXX` ;
  - `end-ticket <n> [--apply] [--remove-worktree]` : dossiers de session du ticket, bases de test du
    worktree, worktrees de release intégrés, worktree du ticket s'il est propre et intégré ; signale les
    serveurs de test encore lancés ; affiche le bilan compact.
- **Règles de suppression** (toutes nécessaires) : enfant direct de `/tmp`, à l'utilisateur courant, ni
  lien symbolique, ni nom caché ou protégé (`dig-deploy.lock`, `claude-*`, `tmux-*`, `systemd-*`,
  `digorch*`…) ; **propriété Dig** = nom `dig…` ou chemin écrit dans une *commande* d'une session Claude
  Dig, jamais cité par un autre projet, et modifié après cette commande ; **inutilité** = rien modifié
  depuis 24 h, aucun fichier ouvert ni répertoire courant de processus dedans, plus cité par une
  session Dig depuis 7 jours (protège les outils réutilisés, ex. `/tmp/pw121`, copie de
  playwright-core utilisée par les e2e). Worktrees : propres, intégrés, non verrouillés, jamais
  `develop` ni la production, `git worktree remove` **sans** `--force`. Aucune branche, sauvegarde,
  rapport, configuration ou fichier de production supprimé. Revérification juste avant chaque
  suppression, interruption propre entre deux éléments, relance idempotente.
- `docs/OPERATIONS.md` : section « Hygiène du stockage (ticket #138) » + consigne e2e (`OUT=$D`).
- `test/test-storage-hygiene-138.test.js` : 9 tests (classement de chaque cas, simulation, `--apply`
  + lien et cible intacts + relance idempotente, dossier utilisé par un processus, SIGTERM puis
  relance, garde-fous de chemin, worktrees sur un vrai dépôt git, fin de ticket limitée au ticket,
  présence de la consigne dans CLAUDE.md).

## 3. Audit initial (lecture seule, 18/12 06:15) et nettoyage effectué

Disque `/` : 96 Go, 71 Go utilisés, 25,46 Go libres.

| Zone | Constat | Action |
|---|---|---|
| `/tmp` (utilisateur ubuntu, 1 492 entrées hors `claude-1000`) | 382 résidus Dig établis (345,6 Mo : journaux de tests/release, captures e2e, copies d'empreintes, scripts ponctuels, bases de test, copies de playwright-core obsolètes) | **supprimés** (0 échec) |
| `/tmp`, Dig mais récents/réutilisés | 17 éléments (≈ 52 Mo) cités par une session Dig depuis moins de 7 j (dont `/tmp/pw121`) + fichiers de la session en cours | conservés |
| `/tmp`, propriété non établie | 1 072 éléments (323,6 Mo) : noms ambigus, cités aussi par un autre projet, ou seulement lus par Dig. Exemple : `/tmp/deploy-test-*` (≈ 145 Mo) ressemble aux tests de déploiement Dig mais contient un projet Python d'un autre projet ; `/tmp/pw22` (playwright-core 1.64.1 cité dans la mémoire des sessions) | **non touchés** (signalés) |
| `/tmp/claude-1000` (1,1 Go) | cache partagé de Claude Code (toutes les sessions, tous projets) | non touché |
| Worktrees `~/dig-worktrees` | `develop` (intégration, conservé) ; `ticket-22` : images candidates non commitées dans `art/icons/v1/candidates/` | conservés (`ticket-22` : contenu non sauvegardé) |
| Branches locales | 142 déjà intégrées dans `develop` | conservées (références légères ; aucune suppression de branche) |
| Sauvegardes `~/backups/dig` | 99 bases, 775 Mo, du 04/12 au 18/12 : la rétention 14 j de `backup-db.js` fonctionne. Hors rétention : 3 dossiers du 29–30/10 (`precaution`, `predeploy-20261030-004122`, `release-prep-20261030`, ≈ 40 Mo) et `-wal`/`-shm` orphelins du 30/10 | conservés — décision 1 |
| `server/data` de production | fichier vide nommé littéralement `*.db` (29/10) | signalé seulement (on n'écrit pas dans la production) — décision 3 |
| État digorch `~/.local/state/dig-orch` | 530 Mo, dont 509 Mo de journaux de sessions (792 fichiers) sans rotation | signalé — décision 2 |
| Journal systemd | 1,7 Go (toutes unités, réglage système) | hors périmètre, signalé |
| Cache Playwright `~/.cache/ms-playwright` | 1,31 Go (navigateurs des e2e, partagé) | conservé |

Après nettoyage : 25,80 Go libres (+ 345,6 Mo supprimés par l'outil).

## 4. SHA, branche, procédure de test

- Branche `feature/138-hygiene-stockage` ; SHA sur `develop` : `0e0c865` (code) ; rapport intégré ensuite dans `develop`.
- Test :
  ```bash
  node scripts/storage-hygiene.js audit           # rien n'est modifié
  node scripts/storage-hygiene.js clean           # simulation : 0 ou quelques éléments (plus de 24 h)
  node scripts/storage-hygiene.js end-ticket 138  # simulation du bilan de fin de ticket
  npm test -- test/test-storage-hygiene-138.test.js
  ```

## 5. Vérifications et limites

- Tests locaux : nouveau fichier 9/9 (3 passages) ; `npm test` complet sur `develop` `0e0c865` **sans fichier de clé IA** (`HOME=$(mktemp -d)`) : **1632/1632** ; sur la release (SHA exact) : **1632/1632**. Un premier passage de branche avait révélé 2 défauts de mon propre test (attente d'`exit` attachée trop tard, littéral `/tmp/` refusé par le garde-fou #128) : corrigés (`d8239fe` sur la branche) avant intégration.
- GitHub Actions : `develop` 0e0c865 **success** (https://github.com/ReC82/Dig/actions/runs/50234491078) ; `main` 0e0c865 **success** (https://github.com/ReC82/Dig/actions/runs/50236194466) ; branche `d8239fe` **success** (https://github.com/ReC82/Dig/actions/runs/50232989103). Le premier commit de branche `edfcf77` contenait les 2 défauts de test ci-dessus (run remplacé).
- Version servie : `/api/version` = `1.0.0+0e0c865` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- Simulation (`clean`) relue élément par élément avant `--apply` ; contrôle qu'aucun résidu n'est cité comme élément à conserver dans les rapports, la mémoire des sessions ou `docs/` (seul `/tmp/pw45` y apparaissait : copie obsolète de playwright-core 1.56.1 décrite comme ne fonctionnant plus).

Limites :
- L'attribution par transcription dépend des fichiers `~/.claude/projects/-home-ubuntu-Dig*/` : un
  résidu Dig dont la session n'est plus conservée reste « propriété non établie » (prudence voulue).
- Les éléments cités à la fois par Dig et par un autre projet (souvent parce qu'un audit de knovelys
  a listé `/tmp`) ne sont jamais supprimés.
- Le superviseur (`/opt/dig-orch`, hors périmètre) n'appelle pas lui-même `end-ticket` : la consigne
  passe par `CLAUDE.md`. Un contrôle côté superviseur (ex. refuser un statut sans bilan) serait une
  évolution de digorch, à décider (décision 4).
- Aucun timer installé (unités systemd interdites) : l'audit hebdomadaire est proposé (décision 4).

Impact sur les données des joueurs : aucun (aucun code serveur modifié).

## 6. Déploiement

- SHA déployé : **`0e0c865`** (18/12 06:57, `3e3f6ca` → `0e0c865`, `npm ci` non nécessaire), par `scripts/deploy.sh` de la release.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261218-065752-pre-deploy-0e0c865.sqlite`.
- Copie de la base de production démarrée en `NODE_ENV=production` sur le port 3122 : `/health` ok, version `1.0.0+0e0c865`, empreintes (`users` 8, `user_saves` 8, `season_rankings` 20, `seasons` 14, `leagues` 2, `player_click_tracking` 7 ; lignes + hachage de toutes les colonnes) identiques avant/après démarrage ; copie supprimée.
- Après déploiement : 2 domaines 200, `quick_check` ok, journal `dig` sans erreur, empreintes de la production identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 3e3f6ca` + `sudo systemctl restart dig` (aucune migration, aucun changement serveur).

**Test à faire par le propriétaire (côté serveur, rien en jeu, 2 min)** : après la prochaine session
DIGORCH, vérifier que son rapport contient la ligne « **Nettoyage fin de ticket #N** : … » ; et
`node /home/ubuntu/Dig/scripts/storage-hygiene.js audit` doit afficher peu de « résidus Dig
supprimables ». Classement : **Après lancement** (hygiène d'exploitation).

## 7. Choix techniques faits seul

- **Propriété par les transcriptions** plutôt que par le nom : `/tmp` est partagé et les noms courts
  (`t115`, `s114`, `deploy-test-*`) sont ambigus — l'exemple `deploy-test-*` (projet Python) montre
  que le nom seul aurait supprimé le travail d'un autre projet.
- Seules les **commandes** (pas les résultats) comptent : un `find /tmp` dans une session Dig ne rend
  pas Dig propriétaire de ce qu'il liste ; et la date de modification doit suivre la commande.
- Usage récent sur **7 jours** hors session courante : un outil réutilisé (lu, pas modifié) n'est pas
  « inutile ».
- Pas de suppression de branche (même intégrée) ni de sauvegarde : réversibilité et règle « garder la
  branche ».
- Le script ne tue jamais un processus : il signale les serveurs de test encore à l'écoute.

## 8. Décisions demandées au propriétaire

1. **Vieux dossiers de sauvegarde du 29–30/10** (`precaution`, `predeploy-20261030-004122`,
   `release-prep-20261030`, ≈ 40 Mo, + 2 fichiers `-wal`/`-shm` orphelins) : (a) les garder ;
   (b) les supprimer après une dernière vérification. Recommandation : (b) — les sauvegardes
   quotidiennes vérifiées couvrent les 14 derniers jours.
2. **Journaux de sessions digorch** (509 Mo, sans rotation) : (a) rien ; (b) compresser/archiver
   au-delà de 30 jours dans digorch (évolution du superviseur). Recommandation : (b).
3. **Fichier vide `server/data/*.db`** en production (résidu du 29/10, 0 octet) : le supprimer lors
   d'une prochaine intervention manuelle ? Recommandation : oui (aucun risque, mais rien n'écrit dans
   la production hors `deploy.sh`).
4. **Audit hebdomadaire** : (a) une session digorch hebdomadaire lance `audit` puis `clean --apply`
   et joint le bilan au mail ; (b) rien de plus que l'étape de fin de ticket. Recommandation : (a),
   sans nouveau timer (le nettoyage quotidien de secours knovelys#126 reste le seul timer).
5. **Rotation `deploy.log`** (78 Ko) et rétention des sauvegardes (14 j, ≈ 775 Mo avec les
   pré-déploiements fréquents) : aucune modification nécessaire aujourd'hui.

## 9. Restant

Décisions ci-dessus ; intégration éventuelle d'un contrôle du bilan dans digorch (hors dépôt).

## 10. Bilan de nettoyage de cette session

**Nettoyage fin de ticket #138** : 2 élément(s) supprimé(s) (128.8 Mo) · libre 25.67 Go → 25.79 Go · conservés 4 · échecs 0
- supprimé : dossier de session /tmp/dig-session-138-2ZDwJD (60 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-0e0c865 (128.7 Mo)
- conservé : /tmp/dig-session-138-npmtest-dev.log — pas un dossier ordinaire
- conservé : /tmp/dig-session-138-npmtest-rel.log — pas un dossier ordinaire
- conservé : /tmp/dig-session-138-npmtest.log — pas un dossier ordinaire
- conservé : /home/ubuntu/dig-worktrees/ticket-138 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- Remarque : 3 journaux de tests de cette session avaient été écrits à la racine de `/tmp`
  (`dig-session-138-*.log`) au lieu du dossier de session ; l'outil les a refusés (seuls les
  *dossiers* de session sont supprimés automatiquement) et ils ont été supprimés nommément. Fichiers
  d'audit de `~/.cache/a138-*` supprimés. Aucun serveur de test lancé. Le worktree `ticket-138` est
  supprimé après intégration de ce rapport (`end-ticket 138 --apply --remove-worktree`).
