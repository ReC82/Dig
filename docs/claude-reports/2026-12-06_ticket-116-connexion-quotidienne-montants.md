# Ticket #116 — Connexion quotidienne : montants, reçus par jour et historique sans double réclamation

Lien : https://github.com/ReC82/Dig/issues/116

## 06/12/2026 — livraison

### 1. État réel

**Déployé en production (SHA `8b67d25`) — en attente de recette** du propriétaire.

### 2. Résultat et changements

**Vue 📅 Quotidien** (`public/js/main.js`, `public/css/style.css`) :

- Les **7 cases** de la série sont des boutons (tactile, clavier, libellé accessible avec montant et statut).
  Toucher une case ouvre une **fiche** : « Jour N sur 7 », quantité exacte (pièces, gemmes, boost ×2 des pièces
  5 min avec explication), statut :
  - « Reçu le samedi 6 décembre » + « Reçu : +400 pièces » (reçu enregistré) ;
  - « Réclamé le … » + « Prévu par le barème : 50 pièces » + note « réclamé avant l'enregistrement des reçus :
    c'est le montant prévu, pas un reçu enregistré » (jours réclamés avant cette version — rien n'est inventé) ;
  - « À réclamer aujourd'hui » ; « À venir : lundi 7 décembre si tu reviens chaque jour » (+ rappel : un jour manqué
    = retour au jour 1).
  La fiche n'a **aucun** bouton de réclamation.
- Petite ligne d'aide : « Touche un jour pour voir sa récompense exacte. »
- **Après réclamation** : le grand message « ✓ Récompense réclamée ! » est remplacé par **une seule ligne**
  « ✓ Aujourd'hui : +400 pièces » (touchable → fiche du jour), puis « Reviens demain… ». Le montant n'apparaît
  qu'à cet endroit (+ la notification de gain #106 existante, inchangée).
- **Historique des récompenses** replié (`<details>`) : compte connecté → journal du serveur (+ la réclamation
  de ce navigateur pas encore envoyée) ; invité → reçus de ce navigateur. Liste « sam. 6 déc. · Jour 4 · +400 pièces »,
  note sur la période couverte (depuis décembre 2026, réclamations antérieures non listées).
- Missions du jour réclamées : leurs montants restaient déjà visibles dans les lignes « ✓ » (#68, 06/12) —
  vérifié, rien à changer.

**Reçus côté jeu** (`public/js/daily.js`, `gameState.js`, `save.js`) : `Daily.claim()` (inchangé dans ses
crédits) ajoute un reçu `{ date, day, coins, gems, boost }` dans `daily.history` (30 max, **un seul par date**),
sauvegardé avec la partie et relu au F5 / sur un autre appareil (entrées invalides ignorées). `Daily.cells()`
calcule l'état des 7 cases avec la même logique que l'affichage précédent.

**Journal serveur** (`server/dailyLogin.js`, `server/index.js`) : table **ajoutée** `daily_login_claims`
(UNIQUE joueur + date), alimentée dans la transaction d'une sauvegarde **acceptée** quand `daily.lastClaimDate`
avance (sauvegarde refusée 409 = rien ; F5, rejeu, retour en arrière = rien). Montant = barème servi au
navigateur (`public/js/daily.js` lu tel quel) = exactement ce que le jeu crédite ; pièces en centimes (#113),
gemmes entières, boost, numéro de cycle, empreinte du barème (une modification future du barème se lit
dans le journal), révision de sauvegarde. Lecture : `GET /api/me/daily/history` (60 lignes, lecture seule, 401 invité).

**Inchangés** : barème (test de non-régression des 7 valeurs), dates de réinitialisation, mécanique des
7 jours, soldes, chances, paiements. Le journal n'écrit jamais dans la sauvegarde.

Textes FR/EN/NL/ES + pilote IT (fichier publié régénéré). Changelog joueur :
`server/content/changelog/2026-12-06-connexion-quotidienne-montants.json` (feature, minor, lien `daily`, tous).

### 3. SHA, branche, procédure de test

- Branche `feature/116-connexion-quotidienne-montants` (f2bce94 + 1d989a5) ; **develop = `8b67d25`**.
- Tests automatisés : `node --test test/daily-login-116.test.js` (7 tests : barème inchangé et identique
  serveur/jeu ; J1–J3 réclamés / J4–J7 à venir avec dates ; 2e réclamation refusée ; jour 3 = 0 pièce / 1 gemme ;
  semaine bouclée ; série brisée ; boost jour 6 ; reçus uniques, plafond, entrées invalides ; journal : une ligne
  par date, rejeu/F5/retour arrière sans 2e ligne, cycles, centimes ; HTTP réel : sauvegarde acceptée → reçu,
  409 d'un 2e appareil → rien, F5 → rien, invité 401, sauvegarde non modifiée ; textes 4 langues + pluriels).
- Parcours Chromium : `test/e2e/daily-login-116.e2e.js` (serveur de test seulement) — 390×844 FR, 320×640 NL,
  1280×900 ES : **42/42 OK** (fiches, crédit exact 400 pièces = 40000 centimes, ligne « Aujourd'hui », historique,
  F5 sans bouton ni double crédit, journal 1 ligne, aucune erreur console, pas de défilement horizontal).
- `test/missions-live.test.js` #68-G adapté : la « coche unique » est maintenant vérifiée sur la nouvelle ligne.

### 4. Vérifications, limites, données joueurs

- `npm test` complet : branche 1373/1374 (seul échec : #68-G, assertion sur l'ancien message remplacé → test adapté, commit 1d989a5) ; release exacte `8b67d25` **1374/1374** sans fichier de clé IA (`HOME=$(mktemp -d) npm test`). GitHub Actions develop `8b67d25` : **success** (https://github.com/ReC82/Dig/actions/runs/47708034524). Version servie : `1.0.0+8b67d25` sur les deux domaines.
- Limites :
  - la réclamation reste **calculée par le navigateur** (comme avant) ; le journal observe les sauvegardes
    acceptées. La protection contre la double réclamation sur 2 appareils reste celle des révisions (#18) et de
    la session de jeu unique (#35) ; le journal garantit au plus un reçu par date ;
  - un joueur qui remet sa partie à zéro puis réclame de nouveau le même jour : un seul reçu serveur pour cette
    date (le 2e crédit éventuel n'est pas journalisé) — cas marginal, comportement de jeu inchangé ;
  - la date est celle du navigateur (fuseau local), comme le reset existant ;
  - les réclamations d'invité transférées au compte (#95) restent visibles dans les reçus du navigateur, pas dans
    le journal serveur.
- Données joueurs : **aucune** écriture dans les sauvegardes, aucun solde touché ; migration = `CREATE TABLE IF NOT
  EXISTS` + index (ajout seul, idempotent).

### 5. Déploiement

- SHA déployé : **`8b67d25`** (précédent `f1bbfcd`), 06/12 23:18 Bruxelles, `scripts/deploy.sh` de la release.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-231830-pre-deploy-8b67d25.sqlite`.
- Copie de la base de production démarrée avec `8b67d25` (port 3122) : santé OK, empreintes de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; seule la table
  `daily_login_claims` ajoutée (vide). Copie supprimée.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+8b67d25` ; journal
  `dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde ; essai Chromium
  invité 390×844 en production (vue Quotidien seulement, aucune réclamation) : 7 cases, fiche J7 « 600 pièces · 4 gemmes », 0 erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep f1bbfcd` + `sudo systemctl restart dig` (la table ajoutée est inerte pour l'ancien code).

**Test fonctionnel à faire par le propriétaire (téléphone)** :
1. Onglet 📅 Quotidien. Toucher chaque case J1…J7 : chaque fiche donne la quantité exacte et un statut.
   Les jours déjà réclamés avant la mise à jour affichent « Réclamé le … » + « Prévu par le barème » (pas « Reçu »).
2. Réclamer la récompense du jour (si disponible) : la grande zone devient une ligne « ✓ Aujourd'hui : +X … » ;
   la toucher → fiche « Reçu le <aujourd'hui> ». Le solde augmente exactement du montant affiché.
3. Ouvrir « Historique des récompenses » : la réclamation du jour y figure. F5 : toujours aucun bouton
   « Réclamer », reçu toujours là, solde identique. Ouvrir Dig sur un 2e appareil : même reçu, pas de 2e réclamation.
4. Les jours suivants : les cases déjà réclamées passent en « Reçu le … » avec leur date.

Classement : **Après lancement** (confort / transparence, P1 expérience joueur ; ne bloque pas le MVP).

### 6. Choix techniques faits seul

- **Pas de réclamation côté serveur** : le ticket interdit de changer la mécanique ; le serveur journalise les
  sauvegardes acceptées au lieu de créditer lui-même (aucun risque de double crédit nouveau).
- Montant du journal = barème servi (même fichier que le jeu) plutôt qu'un montant déclaré par le client.
- Reçus aussi dans la sauvegarde : affichage immédiat, invités, hors ligne ; le serveur fait foi pour les comptes.
- Réutilisation de la fiche existante (`_openItemSheet` : focus piégé, Échap, retour du focus).

### 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 8. Reste à faire

- (Après lancement, proposition) vue admin du journal `daily_login_claims` dans la fiche joueur ;
  éventuelle réclamation serveur si l'économie passe un jour au registre `enforce` (#49).
