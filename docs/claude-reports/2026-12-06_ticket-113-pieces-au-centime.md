# Ticket #113 — Pièces réellement décimales (2 chiffres), solde exact au clic et compteur HUD compact K/M

Lien : https://github.com/ReC82/Dig/issues/113 · branche `feature/113-pieces-centimes`

## Session du 06/12/2026 (soir)

### 1. État réel

**Déployé en production (SHA `045a62a`) — en attente de recette.** SHA sur `develop` : `045a62a`
(fusion de `feature/113-pieces-centimes`, commits `6a71836` + `36ce285`).

Classement : **Après lancement** (amélioration de confort et de justesse du portefeuille ; aucune perte de
données avant ce ticket : l'ancien reliquat était déjà conservé).

### 2. Audit avant de coder (règle 3 du ticket)

- Le solde est **côté client** (`GameState.coins`, dans le JSON de `user_saves.data`) ; le serveur ne le
  modifie que dans 4 transactions : coffre de boutique (`chestShop.rollChest`), mission réclamée
  (`missionsLive.claim`), reset saisonnier partiel admin, nouveau personnage (essais #75).
- L'ancien reliquat (#81) est `microCarry.coins` (< 1 pièce) **dans la même sauvegarde** que `coins` :
  directement créditable (c'est la part % des souvenirs/trophées pas encore arrivée à 1 pièce). Aucun autre
  reliquat de pièces n'existe (ni table, ni profil invité séparé : l'invité garde la même structure en
  localStorage, transférée telle quelle par #95).
- Copie de la base de production (lecture seule, supprimée ensuite) : **7 sauvegardes**, toutes avec
  `coins` entier, **4 avec un reliquat** (entre 0,05 et 0,35 pièce), aucune au nouveau format.
- Bug latent trouvé et corrigé : `missionsLive.claim` faisait `Math.floor(coins)` avant d'ajouter la
  récompense — avec des pièces décimales, réclamer une mission aurait **effacé les centimes**.

### 3. Ce qui a changé (comportement visible)

- **Solde au centime réel** : `10 pièces + 1 %` (trophée hebdomadaire) donne **10,10** tout de suite dans
  le solde ; `1 + 1 % = 1,01`. Plus de « réserve en attente » de pièces entières.
- **Fractions < 0,01** : gardées (`coinSub`, en millionièmes de pièce), sauvegardées (F5, autre
  appareil) et ajoutées dès qu'elles atteignent 0,01 (0,001 × 10 = 0,01 ; × 100 = 0,10).
- **Barre du haut** : `68 245,37 → 68K`, `1 680 245,37 → 1,68M`, `2 450 124,85 → 2,45M`,
  `999 999,99 → 999K` (troncature, jamais 1M avant d'y être), `< 1 000 → 999,99` exact. Milliards :
  FR « Md », EN « B », NL « mld », ES « MM », IT « Mld ». Survol : montant exact.
- **Fiche Pièces (#108)** (clic sur le compteur) : « **Solde exact** 1 680 245,37 » ; exemple du bloc
  actuel « Crédité pour ce bloc 10,10 » (même calcul que le moteur) ; la fraction < 0,01 en cours
  n'apparaît que dans une aide « ? » repliée, uniquement si elle existe.
- **Étiquette pendant le minage** : « ✨ +0,10 💰 » (montant réellement crédité) ou « ✨ < 0,01 » ; jamais
  « +0 ».
- **Achats** (améliorations, coffres, recharges de pioche, reroll) : comparés et débités en centimes
  entiers — 9,99 ne paie jamais 10 ; 10,10 − 10 = 0,10.
- Inchangés : prix, gains de base (toujours `ceil(base × Sac × reliques × boosts × bonus du jour)`),
  probabilités, barèmes, bonus ; gemmes, fragments, blocs classés et statistique « pièces gagnées »
  restent entiers.
- Admin : fiche joueur « Pièces » avec 2 décimales ; résumé admin `coins` exact + `coinsCents`.

### 4. Choix techniques (faits seul)

1. **Représentation** : `coinsCents` (entier, fait foi) + `coinSub` (0 … 9 999 millionièmes de pièce) +
   `walletV: 2` ; `coins = coinsCents / 100` reste écrit pour les anciens lecteurs (admin, anciens
   onglets encore ouverts). Aucun `float` accumulé ni `toFixed` dans les calculs ; `GameState.coins` n'est
   plus qu'une vue (getter/setter au centime).
2. **Une seule fonction de lecture** pour le jeu et le serveur : `GameState.walletFromSave`
   (`public/js/gameState.js`, exportée en CommonJS) ; `server/wallet.js` (read/write/credit/debit/normalize).
3. **Migration paresseuse, sans réécriture en masse** (pas de migration destructive) : l'ancien format est
   converti à la lecture (`coinsCents = 100·N + ⌊100·r⌋`, reste de `r` → `coinSub`), puis la sauvegarde
   est écrite au format 2 avec `microCarry` à 0 à sa prochaine écriture normale. Fonction pure : rejouée,
   elle donne le même résultat ; le reliquat ne peut pas être crédité deux fois. Si un ancien outil ne
   modifie que `coins` d'une sauvegarde au format 2, `coins` fait foi (au centime).
4. **Audit** : premier passage d'un compte au format 2 → événement `wallet_cents_migrated` dans
   `user_events` (ancien solde, ancien reliquat, centimes attendus, centimes reçus).
5. **Ancien onglet encore ouvert** (jeu d'avant le déploiement) : sa sauvegarde est convertie par le
   serveur (même formule) ; ses pièces + son reliquat valent exactement ce qu'il a, rien de plus.
6. Statistique « pièces gagnées » (missions « gagner N pièces ») : reste entière ; les centimes des bonus %
   s'y ajoutent par pièce complète (`stats.earnedCentsCarry`) — même total qu'avant.
7. Reset saisonnier admin : pièces à 0 ; la fraction < 0,01 est gardée (comme l'ancien reliquat l'était).
8. Format court : troncature (jamais d'arrondi vers le seuil), 2 décimales sous 10 unités, aucune au-delà
   (68K comme demandé, 1,68M) ; zéros inutiles retirés (1,5K, 1M).

### 5. Fichiers

`public/js/gameState.js`, `public/js/save.js`, `public/js/main.js`, `public/js/numFmt.js`,
`public/js/hudSheets.js`, `public/js/upgrades.js`, `public/js/pickaxeCharges.js`,
`public/js/guestProgress.js`, `public/js/i18n.js` (FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js`
(régénéré par l'outil), `public/admin/admin.js`, `server/wallet.js` (nouveau), `server/chestShop.js`,
`server/missionsLive.js`, `server/index.js`, `server/guestTransfer.js`, `server/testRuns.js`,
`server/content/changelog/2026-12-06-pieces-au-centime.json`, `test/wallet-cents-113.test.js` (nouveau),
tests #81/#108/#104 adaptés (ils décrivaient l'ancienne « réserve » de pièces entières).

### 6. Tests

- Tests locaux : `npm test` complet **1354/1354** sur le SHA exact `045a62a` (worktree `develop` puis
  release), lancés avec `HOME=$(mktemp -d)` (sans fichier de clé IA, comme la CI).
- Nouveau `test/wallet-cents-113.test.js` (14 tests) : 10 + 1 % = 10,10 ; 1 + 1 % = 1,01 ; 0,001 × 10 =
  0,01 et × 100 = 0,10 ; cumul de 4 bonus (trophées + souvenirs, sans plafond) sur 100 blocs = exact ;
  10,10 − 10 = 0,10 ; 9,99 ne paie pas 10 (aussi via l'achat du Sac) ; migration 100·N + ⌊100·r⌋ ; 1, 5 et 20
  anciens joueurs (valeur totale conservée au millionième) ; migration rejouée ; sauvegarde → F5
  identique ; HUD FR/EN/NL/ES ; fiche #108 = moteur ; gemmes/compteurs entiers ; serveur HTTP : coffre
  refusé à 1 999,99, accepté à 2 000,10 (reste 0,10 + gain), journal d'audit unique, ancien onglet converti
  sans double reliquat, F5 exact.
- Tests adaptés à la nouvelle règle : #81 (souvenir-effects, v2), #108 (fiche pièces), #104 (la sauvegarde
  est écrite au format 2 : mêmes pièces + champs exacts).
- Navigateur (Chromium headless, 1280×900 et 390×844) : sauvegarde ancienne `1 680 245` + reliquat
  `0,3742` → HUD « 1,68M », fiche « Solde exact 1 680 245,37 », aide « ? » de la fraction 0,0042, sauvegarde
  réécrite `coinsCents 168024537 / coinSub 4200 / microCarry 0`, aucune erreur JS — en local puis **en
  production** (navigateur invité éphémère, rien envoyé au serveur).
- GitHub Actions : `045a62a` **success** sur `main` (https://github.com/ReC82/Dig/actions/runs/47692660742) et
  sur `develop` (https://github.com/ReC82/Dig/actions/runs/47691432239) ; branche : `36ce285` success,
  `6a71836` failure (test « pilote italien » : deux étiquettes identiques au français, corrigé par
  `36ce285`, SHA remplacé).

### 7. Déploiement

- Copie de la base de production : démarrage `NODE_ENV=production` sur la copie, `/health` ok, version
  `1.0.0+045a62a`, **empreintes identiques** avant/après (users 7, user_saves 7, season_rankings 12, seasons
  12, leagues 1, player_click_tracking 6) — aucune migration de schéma dans ce ticket. Conversion simulée des
  7 sauvegardes réelles : valeur exacte conservée pour chacune (4 reliquats convertis en centimes +
  fraction). Copie supprimée.
- Aucune génération IA en cours avant le déploiement (dernier appel atelier 12:07 UTC).
- `main` avancé `2edd9e0 → 045a62a` (avance rapide) ; `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `~/backups/dig/dig-20261206-203813-pre-deploy-045a62a.sqlite`, santé + version OK.
- Après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` =
  `1.0.0+045a62a` ; journal sans erreur ; `pragma quick_check` = ok ; empreintes identiques à la sauvegarde
  pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 2edd9e0` + `sudo systemctl restart dig` (pas de
  `npm ci` : lock inchangé). Les sauvegardes déjà écrites au format 2 restent lisibles par l'ancien code
  (`coins` = solde exact en pièces, décimal ; l'ancien code ignore `coinsCents`/`coinSub` : seule une
  fraction < 0,01 pièce en cours serait oubliée).
- Changelog joueur : `server/content/changelog/2026-12-06-pieces-au-centime.json` (✨ feature, major,
  tous publics, lien « dig »), publié automatiquement après 10 min de service.

### 8. Test fonctionnel à faire par le propriétaire (en jeu)

1. Ouvrir https://dig.lodygames.com (F5 pour charger la nouvelle version). Le compteur « Pièces » en haut
   affiche un format court si le solde ≥ 1 000 (ex. « 2,6M ») ; **toucher le compteur** → la fiche indique
   « Solde exact » au centime (ex. « 2 602 059,05 ») : c'est l'ancien solde + l'ancienne réserve convertie.
2. Avec un trophée hebdomadaire ou un souvenir « % de pièces » : casser des blocs → l'étiquette
   « ✨ +0,xx 💰 » apparaît et le solde exact (fiche) augmente des mêmes centimes à chaque bloc.
3. Acheter une amélioration : le solde exact baisse exactement du prix (les centimes restent).
4. Recharger (F5) puis ouvrir sur un 2ᵉ appareil : même solde exact au centime.
Résultat attendu : aucun « Réserve en attente », aucune pièce perdue ni ajoutée.

### 9. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire (principe validé dans le ticket). Points de goût modifiables sur
simple demande : nombre de décimales en K (aujourd'hui « 68K », pourrait être « 68,2K ») et suffixe
milliard par langue.

### 10. Limites et reste à faire

- Un onglet ouvert AVANT le déploiement affiche encore l'ancien compteur jusqu'à son rechargement (sa
  sauvegarde est convertie correctement par le serveur).
- Les récompenses de coffres, missions, quêtes et connexion restent des montants entiers (barèmes
  inchangés, comme demandé) ; seul le bonus % est fractionnaire aujourd'hui.
- Hors périmètre (signalé, non fait) : gains hors ligne et pub restent entiers.
