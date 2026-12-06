# Ticket #111 — Emails GitHub Actions « failed » malgré les livraisons, et sécurité de S50

Ticket : [#111 — [P0][CI] Diagnostiquer les emails GitHub Actions « failed » malgré les livraisons Claude et sécuriser S50](https://github.com/ReC82/Dig/issues/111)

## 06/12/2026 — diagnostic, correction, CI verte

### État réel

**Déployé en production (SHA `20de8eb`) — en attente de recette.** (Voir « Déploiement » pour le détail.)
Classement : **Bloquant MVP public** (fiabilité CI + arrêt du serveur), aucun changement visible en jeu.

### 1. Ce que GitHub Actions disait vraiment (04–06/12)

Un seul workflow (`.github/workflows/ci.yml`, job « Tests (Node 22) »), lancé à chaque push sur **toutes les
branches** (ticket, `develop`, `main`). Chaque livraison pousse 3 fois (branche → `develop` → `main`) : un
échec intermittent produit donc beaucoup d'e-mails. Les SHA déployés n'étaient pas toujours rouges : le même SHA
était parfois vert sur `develop` et rouge sur `main` (ex. `4925d13`).
(Le filtre par SHA de l'assistant n'avait rien trouvé ; `gh run list` / l'API `actions/runs?head_sha=` retrouvent
bien ces runs.)

| Cause | Runs « failure » (exemples) | Nature |
|---|---|---|
| **A. Test #110 dépendant de la machine** : « appels texte (blockAi) : quota de 40 / 24 h inchangé » — `Missing expected rejection` | [develop 4a8de3b](https://github.com/ReC82/Dig/actions/runs/47656020064), [main ea38134](https://github.com/ReC82/Dig/actions/runs/47655976468), [develop ea38134](https://github.com/ReC82/Dig/actions/runs/47654912268), branche #110 ×2 | Défaut du **test** (pas du jeu) : rouge à chaque run sur GitHub, vert sur le serveur |
| **B. Fichier de test bloqué 120 s** : `ranking-depth`, `fragment-pack-85`, `xss` « test timed out after 120000ms » | [main 4925d13](https://github.com/ReC82/Dig/actions/runs/47636975608), [main 0664467](https://github.com/ReC82/Dig/actions/runs/47577514885)…, develop 6e45385, 0664467, 433b9ba, 360e699, 109efaa, 1b16df6 ; branches #97, #104, #102, #101 ×2, #95, #56, #48, #81 | **Vraie anomalie du serveur** (arrêt), intermittente : ~5 % des arrêts |
| C. Échecs sur une branche, corrigés par le commit suivant de la même branche | #108 `3be2d4e` (i18n), #48 `6170243` (packs de saison) | Normal : la session a corrigé avant de livrer |
| D. Un cas isolé : `security.test.js` « production : en-têtes… » (session lue juste après l'inscription) | [main 0664467](https://github.com/ReC82/Dig/actions/runs/47577514885) | Non reproduit (1 fois sur ~60 runs) — à surveiller |
| `cancelled` | develop 130e55b, a39450f, … | Normal : un push plus récent sur la même branche annule l'ancien run (`cancel-in-progress`) |

Aucune erreur de permissions, de secret manquant, de statut requis ni de déploiement bloqué.

### 2. Causes exactes et corrections

**A — test #110.** Le test lisait `blockAi.status().callsToday` AVANT de poser son transport factice. Sur le
serveur Dig, `~/.config/dig/openai.env` existe : le statut est « configuré » et le compteur est lu. Sur le runner
GitHub (pas de fichier), `status()` répond `{ configured: false }` sans `callsToday` : la boucle n'insérait aucun
appel, le quota n'était donc jamais atteint. Reproduit localement avec `HOME=$(mktemp -d)`.
Correction (`test/icon-studio-manual-quota-110.test.js`) : transport factice d'abord, puis contrôle explicite
que le compteur vaut bien 40 avant d'attendre le refus. Le code du jeu (quota texte) était correct.

**B — serveur qui ignore parfois SIGTERM.** `session-file-store` écrit chaque session avec `write-file-atomic`,
qui pose un gestionnaire SIGTERM (`signal-exit`) **le temps de l'écriture** puis le retire. Un SIGTERM reçu dans
cette fenêtre est perdu : le processus continue de tourner. Dans les tests, le serveur lancé par le fichier restait
vivant → le fichier ne se terminait jamais → « timed out after 120000ms ». Mesure sur `develop` avant correction :
**5 arrêts manqués sur 100** (SIGTERM pendant une rafale de requêtes authentifiées) ; après : **0 sur 100**.
En production, le même défaut pouvait faire durer un `systemctl restart dig` (déploiement) jusqu'à 90 s avant
SIGKILL ; le journal de `dig.service` ne montre aucun cas sur 55 arrêts depuis le 25/10.
Correction (`server/index.js`) : gestionnaire SIGTERM/SIGINT **permanent** — journalise « [arrêt] SIGTERM reçu »,
ferme la base SQLite (WAL vidé proprement), sort avec le code 0. Il s'exécute entre deux tâches, jamais au milieu
d'une transaction synchrone.

**Anti-régression** : `test/shutdown-signal-111.test.js` — (1) SIGTERM → sortie code 0 + base fermée (échoue de
façon déterministe sans la correction) ; (2) 12 arrêts pendant des écritures de session, chacun doit finir en < 5 s
(SIGKILL de secours : le test ne peut plus bloquer la CI).

**Mise en cohérence DIGORCH ↔ GitHub** (point 4) :
- `scripts/ci-status.js` : `node scripts/ci-status.js [sha…]` (défaut `origin/develop` + `origin/main`) ou
  `--since <date>` → une ligne par run (branche, SHA, conclusion, URL, test en échec) ; code 0 vert / 1 rouge / 2 en
  cours ou illisible. Lecture seule via `gh`.
- `CLAUDE.md` (consignes durables lues par chaque session) : citer **séparément** tests locaux · GitHub Actions
  (URL, conclusion) · version servie ; ne jamais écrire « terminé / tout vert » avec un run distant rouge ; tester
  aussi avec `HOME=$(mktemp -d) npm test` ; un run historique rouge sur un SHA remplacé ne bloque pas une version
  saine déjà déployée. (Le superviseur `/opt/dig-orch` n'a pas été modifié : hors périmètre autorisé.)

Rien n'a été masqué : aucun `continue-on-error`, aucun workflow désactivé, aucun test supprimé ou affaibli.

### 3. Fichiers

`server/index.js` (gestionnaire d'arrêt), `test/icon-studio-manual-quota-110.test.js`,
`test/shutdown-signal-111.test.js` (nouveau), `scripts/ci-status.js` (nouveau), `CLAUDE.md`.
Aucune migration, aucune donnée touchée. Changelog joueur : **aucun** (correctif technique, rien de visible en jeu ;
ligne `Changelog-joueur: aucun (…)` dans les commits).

### 4. SHA, branche, procédure de test

- Branche `fix/111-ci-rouge`, commit `49021f7` — **GitHub Actions vert** :
  [run 47661523666](https://github.com/ReC82/Dig/actions/runs/47661523666).
- `develop` = `20de8eb` (merge, arbre identique à `49021f7`) — **GitHub Actions vert** :
  [run 47662468133](https://github.com/ReC82/Dig/actions/runs/47662468133).
- `main` = `20de8eb` — **GitHub Actions vert** : [run 47663585970](https://github.com/ReC82/Dig/actions/runs/47663585970).
- Rejouer : `HOME=$(mktemp -d) npm test` (comme le runner GitHub) ; `node --test test/shutdown-signal-111.test.js` ;
  `node scripts/ci-status.js` → doit sortir 0 sur `develop` et `main` une fois les runs terminés.

### 5. Vérifications

- Tests locaux **sans** fichier de clé IA (`HOME` temporaire) : `npm run check` OK ; `npm test` 1319/1319 sur `49021f7`.
- Reproduction avant/après : test #110 (échec puis succès hors clé) ; arrêt sur SIGTERM 5/100 manqués → 0/100.
- **S50 (lundi 07/12 01:00 Bruxelles = 00:00 UTC) — répétition sur une copie de la base de production**
  (copie `.backup`, serveur NODE_ENV=production sur port 3123, horloge JS du processus avancée au
  07/12 00:00:20 UTC, base non nommée `dig.sqlite` → aucun e-mail envoyé) :
  - S49 (id 12) clôturée, **pause #98 appliquée** (« Mimosa — 3 joueurs actifs, promotions suspendues », 0 promu) ;
  - Saison 50-2026 (id 13) ouverte 07/12 00:00 → 13/12 23:59:59 ; thème « Grottes et dés » (W50) **actif**,
    W49 archivé, W51 « La Saison des Explorateurs » préparé ;
  - trophée 7/7 S49 (#100) conservé ; e-mails #94 `end:12` et `start:13` mis en file ;
  - empreintes `users`, `user_saves`, `season_rankings`, `leagues`, `player_click_tracking`, `weekly_trophies`
    et ligues des joueurs **identiques** ; seuls ajouts : 1 saison, 3 lignes de classement figé S49 ;
  - copie supprimée. Limite : l'horloge SQLite (`datetime('now')`) n'était pas décalée (horodatages internes).
  - Aucune image générée, aucun thème/objet/pack modifié ou publié (consigne du ticket).
- Non vérifié : le cas D (`security.test.js`, une seule occurrence) n'a pas été reproduit.

### 6. Déploiement

- **SHA déployé : `20de8eb`** (06/12 15:54 Bruxelles), précédent `ea38134`.
- Release : `npm ci` + `npm test` 1319/1319 sur le SHA exact ; copie de la base de production démarrée
  (NODE_ENV=production, port 3122) : `/health` OK, `/api/version` = `1.0.0+20de8eb`, arrêt par SIGTERM journalisé
  « [arrêt] SIGTERM reçu », empreintes des 6 tables joueurs identiques avant/après ; copie supprimée.
- `main` avancé par avance rapide ; `scripts/deploy.sh` (de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261206-155358-pre-deploy-20de8eb.sqlite`, santé + version OK.
- Après : les deux domaines → 200 et `1.0.0+20de8eb` ; journal sans erreur ; `quick_check` ok ; empreintes
  `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques à la sauvegarde.
- **Trois états distincts** : tests locaux 1319/1319 · GitHub Actions vert sur la branche, `develop` et `main`
  (`20de8eb`) · version servie `1.0.0+20de8eb`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep ea38134` + `sudo systemctl restart dig` (aucune migration).

**Test à faire par le propriétaire (≈ 2 min)** :
1. Dans les e-mails GitHub : plus aucun « Run failed » pour les pushes à partir de `20de8eb` (les anciens restent
   rouges dans l'historique, ils concernent des SHA remplacés).
2. Ouvrir https://github.com/ReC82/Dig/actions : la dernière ligne `main` (`20de8eb`) est verte.
3. Lundi 07/12 après 01:00 : le jeu affiche « Saison 50-2026 — Grottes et dés », tu es resté dans ta ligue (pause
   #98), le trophée S49 est toujours dans ta collection, et tu reçois les 2 e-mails de fin S49 / début S50.

### 7. Choix techniques faits seul

- Corriger la cause (arrêt du serveur) plutôt qu'augmenter le délai de 120 s ou tuer les serveurs de test au SIGKILL :
  le défaut existe aussi en production (redémarrages de déploiement).
- Sortie code 0 après fermeture de la base : `systemd` traite l'arrêt comme réussi (comme avant), WAL vidé.
- Ne pas toucher au superviseur DIGORCH (interdit) : la règle de rapport passe par `CLAUDE.md` + `scripts/ci-status.js`.

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.
(Option, après lancement : réduire les e-mails en ne lançant la CI que sur `develop`/`main` et les PR, et non à
chaque push de branche de ticket — non fait, car cela retirerait un filet de sécurité ; à décider si les e-mails
de branches restent gênants.)

### 9. Reste à réaliser

- Surveiller le cas D (`security.test.js`, session lue juste après l'inscription) avec `node scripts/ci-status.js --since …`.
- Vérifier lundi matin la rotation réelle S49→S50 (saison 13 active, mails `end:12` / `start:13`).
- #101 (statuts DIGORCH) reste bloqué : il pourrait afficher l'état GitHub Actions dans les mails du superviseur.
