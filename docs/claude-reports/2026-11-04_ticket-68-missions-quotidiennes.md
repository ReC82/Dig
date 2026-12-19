# Ticket #68 — Admin : catalogue de missions quotidiennes dynamiques, adaptées à la progression

Lien : https://github.com/ReC82/Dig/issues/68

## Session du 19/12/2026, soir (DIGORCH) — recette mobile du 19/12 : bonus du jour prouvé, mission « améliorations » toujours faisable, Quotidien compact

**Ticket** : #68 — [P1] Admin — catalogue de missions quotidiennes dynamiques, adaptées à la progression — https://github.com/ReC82/Dig/issues/68
**Réponse à** : commentaire du propriétaire du 19/12 à 14:26 (issuecomment-7867877826).

### État réel

**Déployé en production (SHA `f82927e`) — en attente de recette.** Classement : **Après lancement** (amélioration d'une fonction déjà active ; la correction de la mission impossible protège le 🎁 Bonus du jour).

### Ce qui a été demandé et ce qui est fait

| Demande du 19/12 | Fait |
|---|---|
| Test automatisé du moteur +10 % / 24 h : attribution, expiration, cumul, affichage dans le détail du calcul de minage | ✅ nouveau test `test/missions-day-bonus-chain-68.test.js` (chaîne complète, vrai code serveur + vrai code du jeu) |
| UX mobile-first : cartes moins hautes, progression/récompense lisibles, « Réclamer » seulement si prêt, bonus final près du compteur, contraste, historique replié | ✅ déployé |
| Mission « acheter une amélioration » quand tout l'achetable est au maximum : audit puis remplacement faisable sans pénaliser | ✅ audit + correction déployée (détail ci-dessous) |
| Récompense de connexion 400 pièces face à un solde de 14 M : audit #129, aucun changement sans GO | ⏸ rien changé, constat transmis à #129 |

#### 1. Le +10 % est-il vraiment appliqué ? Oui, prouvé de bout en bout

Le test rejoue la chaîne entière, sans recopier aucune formule :
1. toutes les missions réclamées → le serveur enregistre le boost (+10 %, fin = dernière réclamation + 24 h) ;
2. la valeur envoyée au jeu (même fonction que `GET /api/me/souvenir-bonuses`, rechargée toutes les 10 min, et que la réponse de réclamation) passe par JSON puis `GameState.setDayBoost` ;
3. destruction réelle d'un bloc (code `_blockCoins` extrait de `main.js`) : crédit = ⌈154 × multiplicateurs × 1,1⌉, strictement plus que sans boost ;
4. fiche « Détail du bloc » : ligne « 🎁 Bonus du jour (encore …) × 1,1 » active, et son « Crédit final » est **égal au centime** au crédit réel ; fiche Pièces : ligne 🎁 ;
5. cumul : boost ×2 d'un coffre → les deux facteurs se multiplient (× 2 × 1,1) ; missions du lendemain finies pendant le boost → durée prolongée (plafond 48 h), **+10 % et pas +20 %** (× 1,1, jamais × 1,21) ; aucune seconde attribution au rejeu ;
6. expiration : 1 ms avant la fin, crédit encore +10 % ; à l'échéance, crédit normal, ligne « 🎁 Bonus du jour : aucun » grisée, serveur sans boost.

Les tests existants (`missions-graded-68`, `block-trace-133`) couvraient déjà chaque étape séparément ; celui-ci les relie.

#### 2. Mission « Acheter des améliorations » impossible — audit et correction

**Cause (constatée sur ton compte, copie de la base)** : le serveur comptait les niveaux restants avec des maxima écrits en dur (15/12/12/6/10), sans tenir compte des **suspensions du panel** ni des **gemmes**. Ton compte : Pioche 15, Chance 12, Sac 12 (max), Auto-Dig 5/6 (le niveau 6 coûte **35 💎**, tu en as 15), Boutique de fragments **masquée** dans le panel depuis le 05/11 (et le reroll aussi). Le serveur voyait « 11 niveaux restants » alors qu'aucun n'était achetable → « Acheter 1 amélioration » le 18/12 et le **19/12** (encore attribuée aujourd'hui) → impossible de finir la journée, donc pas de 🎁 Bonus du jour. Sur la base, seul ton compte est concerné aujourd'hui (les 7 autres ont de 7 à 41 niveaux réellement achetables).

**Correction (aucune règle économique changée : mêmes missions, mêmes paliers, mêmes récompenses)** : à l'attribution, le profil du joueur compte les niveaux **réellement achetables** : barème publié (#69), améliorations dont l'achat est suspendu ou masqué exclues, niveaux payés en gemmes comptés seulement si le joueur possède déjà ces gemmes (cumulées dans l'ordre). Les pièces ne sont pas comptées (elles se gagnent dans la journée), comme avant. S'il ne reste rien, la mission n'est plus tirée : le tirage gradué existant prend **une autre mission du même palier** (même nombre de missions). La valeur est enregistrée dans le profil du jour (visible dans l'inspection admin, champ `upgradeRoom`). Vérifié sur la copie de production : ton compte → 0 niveau achetable → plus de mission « améliorations » à partir du **20/12** ; dès que tu auras 35 💎, elle peut revenir avec l'objectif 1.

**Limite** : les missions déjà attribuées ne changent jamais en cours de journée (règle d'origine) ; ta mission du 19/12 reste donc impossible aujourd'hui. Je n'ai pas inventé de remplacement rétroactif (ce serait une nouvelle règle).

#### 3. Quotidien compact, mobile-first

- **Cartes d'une ligne** : icône | objectif + palier, barre fine avec « 0 / 5 » | récompense en or à droite. Hauteur mesurée : **53 à 69 px** (avant ~110 px) à 390 et 320 px, aucun défilement horizontal.
- **« Réclamer » seulement si la mission est terminée** : bouton or avec la récompense dessous ; sinon la récompense seule, plus de bouton grisé ; carte terminée surlignée en or.
- **🎁 Bonus du jour sur une ligne juste sous le compteur « Missions : x / N »** : « 🔒 🎁 Bonus du jour +10 % de pièces · 24 h — encore 3 », puis « 🎁 Bonus du jour +10 % actif · 23 h 12 ». Phrase complète en infobulle et pour les lecteurs d'écran.
- **Repère 🎁 sur le compteur Pièces** du bandeau tant que le bonus est actif (infobulle : pourcentage et temps restant ; détail dans sa fiche).
- **Contrastes** : textes secondaires éclaircis (#c7ccd6), barres plus visibles, paliers Intermédiaire/Difficile/Défi plus clairs.
- **Historique replié** : les missions réclamées sont regroupées dans « ✓ Réclamées (n) ▾ », fermé par défaut (état gardé pendant la visite).
- Textes FR/EN/NL/ES (+ italien d'essai, sans appel d'IA).

### Fichiers

`server/missionsLive.js` (`upgradeRoom`, profil), `server/missionCatalog.js` (`_remainingUpgrades` lit `upgradeRoom`), `public/js/main.js` (cartes, bonus, historique, repère HUD), `public/css/style.css`, `public/index.html`, `public/js/i18n.js`, `i18n/it.json` + `public/js/locales/it.js`, `test/missions-day-bonus-chain-68.test.js` (nouveau), `test/e2e/missions-live.e2e.js` (historique replié), 2 entrées de changelog.

### SHA, tests, CI

- Branche `feature/68-missions-quotidiennes` : `31b4e1e` ; **develop : `f82927e`** (arbre identique à la branche testée).
- **Tests locaux** : `npm test` **1717/1717** (branche) ; release `f82927e` **1717/1717 sans fichier de clé IA** (`HOME` temporaire).
- **E2E Chromium** (base de test, port 3101) : `missions-graded` OK (FR 1280/390/320, EN/NL/ES 390 : verrouillé → réclamations → bonus actif → fiche Pièces 🎁 → F5 sans seconde attribution) ; `missions-live` : tous les pas joueur OK (#83 : aucun double crédit) ; seul échec : erreur de la **page admin** `Identifier '_co' has already been declared` (préexistante, voir « signalé »). Captures « en cours » : aucune carte avec bouton, 53–69 px.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/50518805247 **success** ; develop https://github.com/ReC82/Dig/actions/runs/50518805172 **success** ; main : voir commentaire du ticket.
- **Version servie** : `/api/version` = `1.0.0+f82927e` sur dig.lodygames.com et dig.lodylands.com.

### Déploiement

- Copie de la base de production : démarrage `f82927e` OK, `/health` OK, empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; copie supprimée.
- `main` avancé de `de19ae2` à `f82927e` (avance rapide) ; `deploy.sh` : sauvegarde vérifiée `~/backups/dig/dig-20261219-185630-pre-deploy-f82927e.sqlite`, santé + version OK, `npm ci` inutile.
- Après : 200 sur les deux domaines, journal sans erreur, `quick_check` ok, empreintes identiques à la sauvegarde ; essai invité en production (390 px) : « Missions : 0 / 3 », cartes compactes sans bouton, aucune erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep de19ae2` + redémarrage (aucune migration, aucune donnée modifiée).
- Aucun drapeau touché (audit bêta inutile). Aucune donnée joueur modifiée.

### Test à faire en jeu (téléphone)

1. **Quotidien** : les missions tiennent chacune sur une ligne courte ; une mission non finie montre sa récompense en or, **sans bouton** ; une mission finie montre « Réclamer » avec le montant.
2. Juste sous « Missions : x / N » : la ligne « 🔒 🎁 Bonus du jour … — encore n ».
3. Réclame tout : la ligne devient « 🎁 Bonus du jour +10 % actif · 23 h … » ; un petit **🎁 apparaît en haut à droite du compteur Pièces**.
4. Mine un bloc, touche-le (Détail du bloc) : ligne « 🎁 Bonus du jour × 1,1 » et le crédit correspond.
5. « ✓ Réclamées (n) » est fermé ; un appui l'ouvre.
6. **Demain 20/12** : tu ne dois plus recevoir « Acheter 1 amélioration » (tant que l'Auto-Dig 6 à 35 💎 reste hors de portée et la Boutique de fragments masquée).

### Changelog joueur et Bientôt

- `2026-12-19-missions-amelioration-impossible.json` (🛠️ fix, minor, inscrits, écran Quotidien) ;
- `2026-12-19-missions-compactes.json` (✨ feature, minor, inscrits, écran Quotidien).
- Bientôt : aucune annonce (les missions sont déjà actives ; rien à archiver).

### Choix faits seul

- Gemmes : un niveau en gemmes n'est compté que si le joueur a **déjà** les gemmes (elles sont rares, contrairement aux pièces). Pièces non comptées (comportement d'avant).
- Missions du jour jamais modifiées après attribution (règle de stabilité existante) : correction effective au prochain reset.
- Bonus près du compteur : interprété des deux façons (sous « Missions x/N » ET repère 🎁 sur le compteur Pièces).

### Signalé (hors périmètre, non corrigé)

- **Panel admin, #82 Compagnies** : `public/admin/companies-admin.js` et `public/admin/admin.js` déclarent tous deux `let _co` au niveau global → `SyntaxError` au chargement : **le script d'administration des Compagnies ne s'exécute pas** (le reste du panel fonctionne). Correction triviale (renommer la variable) à faire dans #82.
- **#129** : récompense de connexion fixe (50/150/400/600 pièces, `public/js/daily.js`) alors que les missions sont indexées sur la profondeur (≈ 726 pièces à 120 m, ≈ 95 000 à 704 m). Piste pour #129 : indexer la connexion comme les missions. Aucun changement sans GO.

### Décisions demandées au propriétaire

1. (Inchangée, 07/12) Récompenses des missions : garder la part actuelle (recommandé en phase de test) ou la relever à ~0,09 dans l'admin ?

Aucune autre décision nécessaire.

### Reste à faire

- Ta recette mobile ; vérifier le 20/12 l'absence de la mission « améliorations » impossible.
- #82 : correction `_co` du panel ; #129 : barème de connexion.

## Session du 07/12/2026, après-midi (DIGORCH) — recalibrage « 30 min », publication et mise en service pour TOUS au prochain reset

**État réel : Déployé en production (SHA `bf86ae0`) — catalogue v2 publié, mode « Tous » programmé pour le 08/12/2026 à 00:00 (Bruxelles) ; en attente de recette.** Aujourd'hui, les joueurs gardent leurs missions du jour ; demain, les comptes inscrits reçoivent les missions graduées et le 🎁 Bonus du jour.

### Origine
[Décision du propriétaire du 07/12 à 12:11](https://github.com/ReC82/Dig/issues/68#issuecomment-7480156857) — « GO activation Early Access » :
- principe validé : 5 à 7 missions graduées et adaptatives, bonus final **+10 % de pièces minées pendant 24 h** ;
- publication et activation **pour tous** autorisées après tests, sans nouvelle validation intermédiaire ;
- **réserve** : 15 % de chance de tout finir pour un joueur avancé qui joue 30 min, c'est trop peu. Recalibrer d'abord pour que **30 min de jeu manuel normal** suffisent (cible de travail 70–80 %), sans rendre les missions triviales ni dépendantes de drops rares, objectifs contrôlables ;
- garder 24 h à partir de l'obtention, l'idempotence et les cumuls ; aucun nouveau type de bonus, aucun changement de classement ;
- **préserver les missions déjà attribuées jusqu'au reset** ; non-régression #83, simulation et smoke-test ; coordonner #121.

### Hypothèses (télémétrie de production, échantillons de sauvegarde anti-bot, lecture seule sur une copie)
- **Blocs par 30 min de jeu actif** : environ 60 (1–50 m), 100 à 200 (50–250 m), environ 100 (250–400 m). **Référence retenue : 60 blocs**, c'est-à-dire le bas de la fourchette.
- **Blocs cassés à la main** quand l'Auto-Dig travaille : 40 à 50 % des blocs à 250 m et plus. La simulation retient 40 blocs à la main sur 60 (ou 60 sur 60 sans Auto-Dig).
- **Coffres, gemmes, minerais** : chances réelles du catalogue de blocs publié, à la profondeur et avec la Chance du joueur. Simulation Monte Carlo, bloc par bloc, sur 28 jours × 300 tirages par profil.

### Changements (moteur des missions graduées)
| Réglage | Avant (06/12) | Après (07/12) |
|---|---|---|
| Référence | journée de 60 blocs (débutant) / 100 blocs | **séance de 30 min = 60 blocs**, pour toutes les tranches |
| Paliers (part de la référence) | 15 / 35 / 60 / 90 % | 15 / 35 / **55 / 75 %** → Défi « blocs / mètres » = **45** |
| Coffres, gemmes, minerais | objectif réussi 3 fois sur 4 au stade du palier | objectif **atteint une fois sur deux au stade du palier ET dans 97 % des cas en fin de séance** ; **jamais en Défi** ; **3 au plus par jour** |
| Blocs à la main | 100 % du travail du palier | **60 %** quand l'Auto-Dig travaille (100 % sinon) |
| Récompenses | 5 % des pièces du travail demandé | **inchangé** (même règle, donc plus petites puisque le travail demandé est plus court) |
| Bonus du jour | +10 % / 24 h, cumul #47 | **inchangé** |

Autres changements :
- Descriptions néerlandaises manquantes complétées (« Ouvrir des coffres », « Acheter des améliorations », « Trouver des gemmes »). Elles n'étaient remplies que si elles étaient vides ; avant, le jeu affichait le français.
- Le simulateur admin a un profil **« Avancé, 30 min »** (439 m, niveau 15, 60 blocs). Il compte aussi les blocs à la main avec l'Auto-Dig.

### Chiffres avant / après — chance de TOUT finir en 30 min (60 blocs, dont 40 à la main avec Auto-Dig)
| Profil | Missions par jour (avant → après) | Chance de tout finir (avant → après) | Récompenses par jour (avant → après) |
|---|---|---|---|
| Débutant, premier jour (5 m) | 5 → 5 | 96 % → **99 %** | 331 → 246 💰 |
| Débutant (20 m) | 5 → 5 | 96 % → **99 %** | 796 → 645 💰 |
| Régulier (100 m) | 5,8 → 6 | 11 % → **99 %** | 18 738 → 8 749 💰 |
| Avancé (250 m) | 5,8 → 5 | 7 % → **97 %** | 124 353 → 60 906 💰 |
| **Niv. 15, 439 m (réserve du propriétaire)** | 6,4 → 6 | **5 % → 100 %** | 294 045 → 152 578 💰 (≈ 13 % des pièces de la séance) |
| Très avancé (600 m) | 5,7 → 5 | 2 % → **99 %** | 471 379 → 234 093 💰 |

- **Joueur plus lent** (48 blocs en 30 min, soit 80 % de la référence) : 93 à 98 %. À 42 blocs (70 %), le Défi de 45 blocs n'est plus atteint (18 à 50 %) : c'est voulu, sinon le Défi deviendrait trivial pour un joueur normal.
- Le « 15 % » du 06/12 comptait tous les blocs comme manuels. Avec l'Auto-Dig, l'ancienne proposition tombait à 2–11 % pour les joueurs à 100 m et plus.
- **Ce n'est pas trivial** :
  - le Défi demande 45 blocs ou mètres (ou 490 000 💰 à 439 m) ;
  - un joueur typique (≈ 100 blocs par 30 min) finit en 15 à 25 min ;
  - un joueur lent (60 blocs) a besoin des 30 min.
- **Profils réels** (7 sauvegardes de la saison en cours, copie de la production) : 5 à 6 missions par jour, chance de tout finir en 30 min ≥ 98 %, récompenses ≈ 5 à 10 % des pièces d'une séance, aucune gemme imposée.
- Exemple pour un joueur de niveau 15 à 439 m :
  - Facile : acheter 1 amélioration ;
  - Intermédiaire : creuser 20 m, ouvrir 1 coffre ;
  - Difficile : miner 11 minerais, gagner 490 000 pièces ;
  - **Défi** : casser 45 blocs.
- **Nombre de missions** : 5 à 6 par jour. Le 7e emplacement reste vide quand un joueur a toutes ses améliorations au maximum. On n'ajoute pas de doublon déguisé (une 3e mission « blocs ») ni de 4e tirage aléatoire, pour ne pas faire baisser la chance de tout finir.

### Mise en service (décision écrite, appliquée une seule fois)
- `server/missionsLive.js` → `OWNER_DECISIONS` (`issue68-graded-all-2026-12-07`) est appliqué au démarrage si l'état est bien : version 1 en vigueur, mode Désactivé, brouillon basé sur la v1. Il fait trois choses :
  1. il charge la proposition recalibrée **dans le brouillon existant**, ce qui garde les 6 images de missions appliquées le 05–06/11 ;
  2. il **publie la version 2** avec la note de décision ;
  3. il met le mode sur **« Tous » à partir du prochain jour de Bruxelles** (nouveau réglage `on_from`, ajout d'une clé dans `mission_live_settings`).
- **Aujourd'hui, rien ne change pour les joueurs** : chacun garde ses 3 missions du navigateur et ce qu'il a déjà réclamé. À **minuit (Bruxelles)**, les comptes inscrits reçoivent les missions graduées du serveur et la tuile 🎁. Les invités gardent les missions du navigateur, comme avant.
- La décision est consignée dans `admin_config_decisions` et dans le journal d'activation. Elle n'est **jamais rejouée** : un retour en Désactivé ou un retour à la version 1 depuis le panel reste acquis.
- Un changement de mode depuis le panel s'applique tout de suite et efface la programmation.
- L'admin affiche : « actif pour tous à partir du 08/12/2026 à 00:00 (Bruxelles) ; d'ici là, chacun garde ses missions du jour ».
- Pilote (compte 2) inchangé. Bonus « trois missions » toujours désactivé.

### Tests
- **Unitaires** : nouveau `test/missions-recalibration-68.test.js` (5 tests).
  - ≥ 80 % de chances de tout finir en 60 blocs pour 5 profils ; Défi entre 40 et 45 blocs ; aucun tirage aléatoire en Défi ; 3 tirages aléatoires au plus.
  - Blocs à la main avec l'Auto-Dig ; objectif aléatoire sûr à 97 %.
  - Décision : publication avec images conservées ; « Tous » programmé ; aujourd'hui rien n'est attribué ni modifié pour un joueur qui a déjà ses missions du navigateur ; après minuit, missions graduées + 🎁 ; jamais rejouée ; ignorée si l'état a changé ; un réglage du panel efface la programmation.
  - Textes NL complétés sans rien écraser.
  - `test/mission-catalog.test.js` adapté (nouveau profil du simulateur, textes vides complétés).
- **Suite complète** : `npm test` **1404/1404** sur la branche (`0a38ec2`) et sur `develop` (`bf86ae0`). Sans fichier de clé IA : **1404/1404** sur la release `bf86ae0`.
- **Navigateur** (Chromium, base jetable, port 3101) :
  - `missions-graded.e2e.js` **OK** : FR en 1280, 390 et 320 (6 missions graduées, tuile verrouillée → dernière réclamation → « encore 24 h 00 », ligne 🎁 de la fiche Pièces, « 💰 185 × 🎁 1,1 = 💰 204 », F5 sans seconde attribution) ; EN/NL/ES en 390.
  - **#83** `missions-live.e2e.js` : plusieurs passages complets OK (pilote → réclamation → F5 → rejeu sans crédit → Désactivé → « Réclamé » → ancienne page refusée 409, solde inchangé). **Aucun double crédit constaté.** Certains passages ont échoué sur des **attentes de l'outil d'essai** : un message « Enregistré » resté de l'étape précédente, le menu admin en 390 px pas encore ouvert, un bouton redessiné pendant le clic. Les deux premières sont corrigées (`missions-live.e2e.js`, `_admin-nav.js`) ; la troisième reste une instabilité connue de l'essai. Sur `develop` sans ce ticket : 4/4.
- **Répétition sur une copie de la production** (`NODE_ENV=production`, port 3122) : journal `[missions] Décision issue68-graded-all-2026-12-07 : {"publishedVersion":1,"mode":"off","draftBasedOn":1} → {"publishedVersion":2,"mode":"on","onFrom":"2026-12-08"}`. La v2 a 8 missions, dont les 6 avec leurs images ; la rotation est graduée sur 60 blocs ; le bonus est 10 % / 24 h ; le brouillon est vidé. Empreintes **identiques** avant et après pour `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `daily_mission_days`, `daily_mission_claims` et `daily_mission_bonus`.

### Déploiement
- **Release** `bf86ae0` (`develop`) : `npm test` **1404/1404** sur le SHA exact.
- **Avant** : répétition sur copie de la base de production depuis la release (`NODE_ENV=production`, port 3122) : `/health` ok, version `1.0.0+bf86ae0`, décision appliquée, empreintes identiques, copie supprimée. Aucune génération IA en cours (dernière à 13:28 UTC, déploiement à 13:38 UTC).
- `main` avancé de `b942079` à `bf86ae0`, puis `scripts/deploy.sh` de la release. Sauvegarde vérifiée : `~/backups/dig/dig-20261207-143803-pre-deploy-bf86ae0.sqlite`.
- **Après** :
  - les deux domaines répondent 200 avec `/api/version` = `1.0.0+bf86ae0` ;
  - le journal affiche la décision appliquée, sans erreur ; `quick_check` ok ;
  - les comptes de lignes des tables joueurs sont identiques à la sauvegarde ;
  - `mission_live_settings` : mode `on`, `on_from` = `2026-12-08`, pilotes `[2]` ;
  - catalogue v2 : 8 missions dont 6 avec image, bonus 10 % / 24 h, séance de 60 blocs ; brouillon vidé.
- **Essai Chromium en invité, en production** (390 et 1280) : « Missions : 0 / 3 », 3 cartes, aucune erreur de page. Aujourd'hui, le jeu est donc inchangé.
- **Retour arrière** :
  - sans redéploiement : admin 🎯 Missions → Activation → **Désactivé** (immédiat), et si besoin « Retour à la version 1 » ;
  - code : `git -C /home/ubuntu/Dig reset --keep b942079` puis redémarrage. Dans ce cas, le réglage `on_from` est ignoré par l'ancien code : le mode `on` s'appliquerait **tout de suite**. Il faut donc d'abord repasser en Désactivé depuis le panel.
- **Tests sans fichier de clé IA** sur la release (`HOME=$(mktemp -d) npm test`) : **1404/1404**.
- **CI GitHub Actions** (#111) : toutes **success**.
  - branche `0a38ec2` : https://github.com/ReC82/Dig/actions/runs/47828671233
  - `develop` `bf86ae0` : https://github.com/ReC82/Dig/actions/runs/47830466992
  - `main` `bf86ae0` : https://github.com/ReC82/Dig/actions/runs/47832695654

### Changelog joueur
`server/content/changelog/2026-12-08-missions-graduees-bonus-du-jour.json` : « Missions du jour : de Facile à Défi, et un 🎁 Bonus du jour » (feature, major, comptes inscrits, onglet Quotidien, FR/EN/NL/ES).
- `availableAt` = **2026-12-07T23:00:00Z** (minuit à Bruxelles) : l'annonce ne paraît qu'à la mise en service réelle.
- Si le mode est remis sur Désactivé avant minuit, il faut aussi **dépublier** l'annonce (📰 Actualités).

### #121 (« Bientôt ») — coordination
#121 n'est pas encore livré : il n'existe aucune annonce « Bientôt ». **Les missions graduées et le 🎁 Bonus du jour ne doivent pas y figurer** : ils sont actifs dès le 08/12.

### Test fonctionnel à faire par le propriétaire (après minuit, 10 min)
1. **Aujourd'hui** : /admin/ → 🎯 Missions.
   - Version **2** en vigueur.
   - Activation : « actif pour tous à partir du 08/12/2026 à 00:00 ».
   - Côté jeu, l'onglet Quotidien est inchangé (3 missions).
2. **Après minuit** (Ctrl+F5) → Quotidien.
   - Attendu : « Missions : 0 / 5 » à « 0 / 6 », avec pastilles Facile → Défi, et la tuile 🎁 verrouillée.
   - Sur ton compte (≈ 439 m), le Défi demande environ 45 blocs ou mètres.
3. Joue environ 30 min normalement, puis réclame tout.
   - Attendu : la tuile 🎁 affiche « +10 % … encore 24 h », la récompense d'un bloc montre « × 🎁 1,1 » et la fiche Pièces a la ligne 🎁.
   - F5 : aucune seconde attribution.
4. Cloche → « Quoi de neuf ? » : l'annonce des missions graduées est visible à partir de minuit.
5. **Arrêt d'urgence** :
   - 🎯 Missions → Activation → **Désactivé** : effet immédiat ; les bonus déjà obtenus vont à leur terme ;
   - et/ou « Retour à la version 1 ».

**Classement : Après lancement** (engagement quotidien ; ne bloque pas le MVP).

### Décisions demandées au propriétaire
Aucune décision n'est nécessaire pour la mise en service. Réglages ouverts, à ajuster plus tard dans l'admin si tu le souhaites :
1. **Récompenses** : elles ont baissé d'environ 25 à 50 %, car elles suivent toujours la règle « 5 % des pièces du travail demandé » et le travail est plus court. Pour retrouver les montants du 06/12, passe la part de récompense de 0,05 à environ 0,09 (🎯 Missions → Rotation → Paliers). Recommandation : garder 0,05 pendant la phase de test.
2. **Variété des bonus** (puissance de pioche, etc.) : rien n'est prévu dans le code au-delà du réglage `dayBoost` versionné. À spécifier le moment venu.

### Reste à faire
- Recette après minuit.
- Mesurer en production la complétion réelle (inspection d'un joueur, table `daily_mission_bonus`) après quelques jours et ajuster les paliers si besoin.
- Les blocs « événement » ne comptent toujours pas dans « minerais ».

## Session du 06/12/2026, soir (DIGORCH) — missions graduées 5 à 7 par jour + 🎁 Bonus du jour (capacité livrée, chiffres proposés, rien d'activé)

**État réel : Déployé en production (SHA `a8c7206`), en attente de décision du propriétaire.** Le moteur serveur des missions reste en mode **Désactivé** (pilote : compte 2). Le catalogue publié reste la **v1** (3 missions par jour). Les missions graduées et le bonus du jour sont **prêts mais pas actifs** : ils n'existent que dans « Charger la proposition ». Aucun joueur n'a reçu de bonus (table `daily_mission_bonus` vide). Seul l'**affichage compact** de l'onglet Quotidien est visible par tous dès maintenant.

### Origine
[Commentaire du propriétaire du 06/12 à 14:45](https://github.com/ReC82/Dig/issues/68#issuecomment-7459258702). Demande, sur le moteur #68 existant :
- 5 à 7 missions graduées (Facile → Intermédiaire → Difficile → Défi), réalistes et chiffrées par simulation ;
- un en-tête « x/N » et des missions réclamées sur une ligne ;
- un « 🎁 Bonus du jour » (+10 % de pièces en minant pendant 24 h, une fois par compte et par date de Bruxelles), visible dans le gain et dans la fiche Pièces ;
- l'idempotence ;
- #68-I/J/K et #83 intacts ;
- les chiffres à proposer sans les activer.

### Audit du moteur existant (point 1)
- **Modes OFF / Pilote / Tous** : inchangés et testés. En OFF, le navigateur garde ses 3 missions. En Pilote, seuls les comptes pilotes passent par le serveur. En Tous, tout le monde y passe. Un changement de mode ne crée ni ne supprime aucune carte.
- **Compteurs** : instantané au début de la journée, puis progression = valeur actuelle − instantané. Deux nouveaux compteurs serveur :
  - « blocs cassés à la main » : blocs manuels confirmés du classement #73, `MIN(effective_manual_blocks, manual_blocks)`, donc sans autoclic ;
  - « minerais minés » : compteurs de blocs par type des badges, catégorie minerai du catalogue des blocs publié.
- **Rotation et paiement** :
  - la sélection du jour est stable (graine = compte + date de Bruxelles) ;
  - une réclamation est enregistrée une seule fois (clé compte + jour + case) ; un rejeu renvoie le même montant sans crédit ;
  - #83 : une mission payée par le serveur reste « Réclamée » après un retour en OFF, et la sauvegarde d'une ancienne page qui la réclame est refusée (409).
  - Aucune carte supprimée, dupliquée ou recréditée dans les essais.

### Changements
- **Catalogue** (`server/missionCatalog.js`)
  - Paliers `easy / mid / hard / challenge`.
  - Rotation « graduée » par tranches de profondeur :
    - 1 m : F F I D Défi, journée de référence de 60 blocs ;
    - 100 m : F F I I D Défi ;
    - 250 m : F F I I D D Défi.
  - Journée de référence globale : 100 blocs. 1 à 7 missions par jour.
  - Cibles calculées par palier à partir de la journée de référence :
    - part de la journée : 15 %, 35 %, 60 % et 90 % ;
    - pour les tirages aléatoires (coffres, gemmes, minerais), quantile de Poisson réussi dans ≥ 75 % des cas ;
    - améliorations seulement en Facile/Intermédiaire et dans la limite des niveaux restants.
  - Récompense = 5 % des pièces de la journée de référence (minimum 10). Les gemmes suivent la règle propre à chaque mission.
  - Au plus 2 missions « de blocs » par jour.
  - Exclusions par ancienneté du compte, par profondeur et par catégorie de blocs disponible.
  - Réglage **`dayBoost`** versionné comme le reste (brouillon, publication, retour arrière, journal d'audit).
  - Deux nouvelles missions dans la proposition : ✋ « À la main » et 🪙 « Prospecteur » (FR/EN/NL/ES).
- **Moteur serveur** (`server/missionsLive.js`)
  - Nouvelle table additive `daily_mission_bonus` : clé primaire compte + jour, et un déclencheur qui interdit toute modification.
  - Le bonus est accordé dans la transaction de la **dernière** réclamation du jour. Les missions réclamées par le navigateur avant un passage en Pilote comptent.
  - Cumul selon #47 : la durée s'ajoute au temps restant (plafond 2 × la durée) et on garde le pourcentage le plus fort. Un bonus en cours n'est jamais raccourci.
  - Coupe-circuit : le bonus n'est accordé que si la version du jour **et** la version publiée l'activent. Republier sans bonus l'arrête pour les nouvelles attributions ; les bonus déjà accordés vont à leur terme.
- **Jeu** (`main.js`, `gameState.js`, `upgrades.js`, `hudSheets.js`, `dailyMissions.js`, `style.css`)
  - Multiplicateur « 🎁 » appliqué aux pièces minées. Il apparaît dans le détail de la récompense du bloc (« 💰 185 × 🎁 1,1 = 💰 204 ») et sur une ligne de la fiche Pièces (#108/#113) avec le temps restant.
  - Aucun effet sur les blocs manuels du classement #73, sur les gemmes ni sur la boutique.
  - En-tête « Missions : x / N » avec barre et « Nouvelles dans … ».
  - Cartes compactes avec pastille de palier ; missions réclamées sur une ligne avec le montant reçu.
  - Tuile 🎁 en trois états : verrouillée (« Encore N mission(s)… »), active (« encore 23 h 40 ») ou obtenue.
  - Textes en FR/EN/NL/ES, plus l'aperçu IT.
- **Admin → 🎯 Missions**
  - Carte et fenêtre « 🎁 Bonus du jour » : activé, %, heures, « Valeurs proposées », enregistrement dans le brouillon.
  - Le diff du brouillon montre le bonus.
  - Aperçu des cibles et récompenses par palier.
  - Simulateur avec pastille de palier, chance de réussite et bloc 🎁 (jours complets, valeur du bonus en % du minage).
  - L'inspection d'un joueur affiche le palier et le bonus.

### Proposition chiffrée (point 2) — simulation sur la télémétrie réelle, 28 jours
Télémétrie des sauvegardes de production :
- les joueurs actifs cassent 107 à 170 blocs par jour joué ;
- environ 6,5 à 8,7 % des blocs sont des coffres et 3 à 4,6 % des gemmes.

| Profil | Missions/jour | Jours complets | Chance moyenne « tout fini » | Récompenses/jour (en % du minage) |
|---|---|---|---|---|
| Débutant J1 (5 m, 60 blocs) | 5 | 28/28 | 97 % | 331 💰 (6,4 %) |
| Régulier (100 m, 120 blocs) | 5,8 | 28/28 | 97 % | 18 738 💰 (8,1 %) + 0,82 💎 |
| Avancé (340 m, 150 blocs) | 6,5 | — | 99 % | 8,7 % |
| Niv. 15 à 439 m (110 blocs) | 6,5 | — | 96 % | 295 532 💰 (12,5 %) + 1,21 💎 |
| Avancé, 30 min seulement (60 blocs) | 6,5 | 5/28 | 15 % | — |

Exemple de journée à 439 m :
- Acheter 1 amélioration
- Casser 15 blocs à la main
- Ouvrir 2 coffres
- Miner 9 minerais
- Trouver 2 gemmes (+1 💎)
- Gagner 930 000 pièces
- **Défi** « Creuser 90 m » (≈ 30 à 40 min)

Le bonus vaut au plus +10 % des pièces minées pendant 24 h. Aucun objectif ne demande de dépenser des gemmes ou de l'argent, aucun ne dépend d'un drop improbable, et aucun ne se fait en autoclic : les blocs manuels sont ceux confirmés par #73.

### Simulations et essais (point 7)
- **Tests locaux** : `npm test` **1329/1329** sur la branche (`4665c5a`) et sur `develop` (`a8c7206`). Même résultat sans fichier de clé IA (`HOME=$(mktemp -d) npm test`).
  - Nouveau `test/missions-graded-68.test.js` : validation, rotation graduée, simulateur, attribution du bonus, cumul, OFF, changement de jour, coupe-circuit par publication, multiplicateur client et fiche Pièces.
- **Navigateur** (`test/e2e/missions-graded.e2e.js`, base de test, port 3101) :
  - FR en PC 1280, mobile 390 et petit 320 : 6 missions graduées, tuile verrouillée, dernière réclamation → bonus actif « encore 24 h 00 », ligne 🎁 dans la fiche Pièces, F5 → bonus toujours actif et rejeu sans seconde attribution ;
  - EN/NL/ES en 390 seulement : 6 missions et tuile verrouillée traduite ;
  - captures admin.
- **#83** (`test/e2e/missions-live.e2e.js`, adapté à l'affichage compact) : **OK 3 fois sur 3** en PC et mobile.
  - Correction de l'essai lui-même : il attend désormais que la page ait envoyé ses missions au serveur. Sans cela, il copiait parfois une sauvegarde sans date et le cas 409 n'était pas vraiment testé. Ce n'était pas un défaut du jeu.
- **Cas couverts** :
  - débutant, régulier et avancé ;
  - 0/N ;
  - double réclamation (F5, autre client → rejeu) ;
  - OFF, Pilote et Tous ;
  - changement de jour ;
  - bonus et reconnexion ;
  - invité → inscrit, par la même règle serveur (bonus lié au compte et au jour).
- **Captures** dans `docs/claude-reports/img/2026-12-06_ticket-68-*.png` (14 fichiers).
- **GitHub Actions** (#111) : tous **success**.
  - Branche `4665c5a` : https://github.com/ReC82/Dig/actions/runs/47677868799
  - `develop` `a8c7206` : https://github.com/ReC82/Dig/actions/runs/47679034389
  - `main` `a8c7206` : https://github.com/ReC82/Dig/actions/runs/47679360383

### Déploiement
- **Version servie** : `/api/version` = `1.0.0+a8c7206` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- **Avant le déploiement** :
  - copie de la base de production (`.backup`) démarrée avec la release en `NODE_ENV=production` sur le port 3122 : `/health` ok, version `1.0.0+a8c7206` ;
  - seul changement : création de la table `daily_mission_bonus`, de son index et de son déclencheur ;
  - empreintes identiques avant et après pour `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `daily_mission_days`, `daily_mission_claims`, `mission_catalog_versions` et `mission_live_settings`. Copie supprimée.
- Aucune génération IA en cours (dernière activité de l'atelier d'icônes à 12:07 UTC).
- **Déploiement** : `main` avancé de `4769c5f` à `a8c7206`, puis `scripts/deploy.sh` depuis la release. Sauvegarde vérifiée : `~/backups/dig/dig-20261206-182854-pre-deploy-a8c7206.sqlite`.
- **Après le déploiement** :
  - journal sans erreur, `quick_check` ok ;
  - empreintes identiques à la sauvegarde, en dehors de la nouvelle table vide ;
  - mode des missions toujours `off`, pilotes `[2]` ;
  - essai Chromium invité en production (390 et 1280) : « Missions : 0 / 3 », 3 cartes compactes, aucune erreur de page, tuile 🎁 absente comme prévu en mode Désactivé.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 4769c5f`, puis redémarrage. La table vide resterait, sans effet. Les bonus éventuellement accordés d'ici là iraient à leur terme : ils sont figés.

### Changelog joueur
Entrée ajoutée : `server/content/changelog/2026-12-06-missions-du-jour-compactes.json` (« Missions du jour plus lisibles », feature, minor).

Les missions graduées et le Bonus du jour ne sont **pas annoncés**, car ils ne sont pas actifs. Ils s'annonceront depuis le panel (📰 Actualités) au moment de leur publication.

### Test fonctionnel à faire par le propriétaire (10 min)
1. Jeu (**Ctrl+F5**) → Quotidien. Attendu : « Missions : x / 3 » en haut ; après une réclamation, la mission tient sur une ligne avec le montant reçu.
2. /admin/ → 🎯 Missions → **Charger la proposition** (rien n'est publié), puis le simulateur :
   - les 5 à 7 missions par jour et leur palier ;
   - les chances de réussite ;
   - le bloc 🎁.
   Ensuite, carte « 🎁 Bonus du jour » : 10 % / 24 h.
3. Si les chiffres conviennent : **Publier**, mettre **Pilote** sur votre compte, puis jouer la journée jusqu'à 6/6 ou 7/7. Attendu :
   - la tuile 🎁 passe à « +10 % … encore 24 h » ;
   - la récompense d'un bloc montre « × 🎁 1,1 » ;
   - la fiche Pièces affiche la ligne 🎁 ;
   - après F5, le bonus est toujours là, sans seconde attribution.

**Classement : Après lancement.**

### Décisions demandées
1. **Chiffres** : bonus +10 % / 24 h, récompenses à 5 % de la journée de référence, paliers 15/35/60/90 %, journées de référence de 60 blocs (débutant) et 100 blocs. À valider ou à ajuster dans l'admin.
2. **Publication** de la proposition graduée, puis essai en **Pilote** sur votre compte.
3. Ensuite, passage en **Tous**. C'est seulement à ce moment-là que l'annonce joueur sera faite.

### Reste à faire
- Recette et décisions ci-dessus.
- Captures EN/NL/ES en 320 et 1280 non faites (seulement en 390).
- Les blocs « événement » ne comptent pas dans « minerais ».

## Session du 06/11/2026, début d'après-midi (DIGORCH) — recette #68-F/#68-G : inspection en cartes, bouton « Réclamer », coche unique

**État réel : Déployé en production (SHA `3684330`) — en attente de recette.** Présentation seule : aucun calcul, barème, bonus, tirage, mission déjà attribuée ni état du drapeau modifié (il est toujours sur **Désactivé**). Aucune migration.

### Origine
- [#68-F](https://github.com/ReC82/Dig/issues/68#issuecomment-6682677762) : attribution serveur **validée** ; l'inspection « Voir les missions d'un joueur » est une liste technique brute. Demande : en-tête lisible, trois cartes avec le **nom vu dans le jeu** (« Bricoleur », « Accumulateur », « Explorateur du jour »), objectif, barre de progression, récompense et statut ; identifiants en petit ; métadonnées dans « Détails » repliable. Recherche de joueur par saisie partielle.
- [#68-G](https://github.com/ReC82/Dig/issues/68#issuecomment-6682782170) : réclamation et « ✓ Réclamé » après F5 **validés** ; deux défauts d'affichage : bouton « 500"> Réclamer » et « ✓ ✓ Récompense réclamée ! ».
- [#68-H](https://github.com/ReC82/Dig/issues/68#issuecomment-6682886049) (réclamation reproposée après Pilote → Désactivé) : traité dans le ticket dédié **#83**, déployé `b8cf434`. Non retouché ici.

### Diagnostic #68-G (reproduit sur base de test avec les pictogrammes réellement appliqués en production)
- **« 500"> Réclamer »** : le libellé accessible du bouton (`aria-label`) recevait le HTML du pictogramme des pièces. Depuis que l'image « pièces » est appliquée en production (`<img … alt="">`), ses guillemets fermaient l'attribut et la fin (`500">`) s'affichait dans le bouton. Invisible tant que le pictogramme était l'emoji 💰, donc absent des essais précédents.
- **Double coche** : la pastille verte `✓` était suivie du texte traduit qui commence déjà par « ✓ » (FR/EN/NL/ES/IT).

### Changements
- **Jeu → Quotidien** (`public/js/main.js`, `public/css/style.css`)
  - Bouton de mission : « **Réclamer** » seul, la récompense restant affichée à gauche (« Récompense : 💰 500 »), sans doublon. Libellé accessible en texte simple et échappé (« Réclamer 💰 500 »).
  - « ✓ Récompense réclamée ! » : une seule coche (la coche de début du texte traduit est retirée à l'affichage ; traductions inchangées).
  - « ✓ Réclamé » reste lisible sur une carte atténuée (il était presque transparent).
- **Admin → 🎯 Missions → 🚦 Activation en jeu → Voir les missions d'un joueur** (`public/admin/admin.js`, `admin.css`, `server/missionsLive.js`)
  - En-tête : **pseudo** en grand, pastille « **Missions serveur · Pilote** » (ou « Tous les joueurs », ou « Missions du navigateur · standard »), « Journée du … (Bruxelles) · catalogue vN · X m à l'attribution », puis la source et sa raison en petit.
  - **Trois cartes** : icône ou image du catalogue, **nom et objectif exactement comme dans le jeu** (textes FR du catalogue de la version attribuée, ceux que lit le joueur en français ; rien n'est codé en dur), barre de progression, « 0/4 », récompense « 💰 320 », statut coloré (« En cours », « Terminée — à réclamer », « ✓ Réclamée le … »), puis « ID buy_upgrades » en petite police.
  - **Détails** (replié) : pseudo et ID, heures d'attribution et de lecture de la progression, profil (profondeur, ancienneté), missions au format `id:objectif`, historique 7 jours avec les noms et les identifiants.
  - La recherche par saisie partielle avec suggestions (livrée en #68-E, `9d44664`) est conservée : 2 lettres, liste filtrée, ↑ ↓ Entrée, « Aucun pseudo ne contient … », pseudo et ID seulement (jamais d'e-mail), inspection par ID. Les comptes pilotes se choisissent dans les mêmes suggestions.
  - Serveur : `inspectPlayer` ajoute `text` (objectif rempli), `icon`, `image` et `history[].items` (noms). Toujours en lecture seule : aucune attribution créée (testé).

### SHA, tests
- Branche `feature/68-missions-quotidiennes` : `c129c78`. `develop` : `3684330` (arbre identique à la branche testée), **déployé**.
- `npm test` **831/831** sur la branche et sur la release `3684330`. Nouveaux tests : #68-F (noms, objectifs et icônes de l'inspection identiques à la vue du jeu, historique nommé avec identifiants conservés, aucune attribution créée) ; #68-G (libellé accessible échappé sans HTML de pictogramme, une seule coche).
- Navigateur (Chromium, base de test, port 3101), avec les pictogrammes de production servis à l'identique : avant correctif, texte des boutons « 500"> Réclamer » et « ✓✓ Récompense réclamée ! » reproduits ; après, « Réclamer » et « ✓ Récompense réclamée ! » en FR et NL, PC 1280, mobile 390 et 320, sans défilement horizontal. Admin PC 1280 et 320 : en-tête, 3 cartes, Détails, « aucun résultat ». `test/e2e/missions-live.e2e.js` passe sur PC et mobile (pilote choisi dans les suggestions, réclamation unique, F5, inspection « Réclamée », retour à Désactivé, cas #83).

### Déploiement
- Copie de la base de production démarrée en `NODE_ENV=production` (port 3122) : `/health` ok, version `1.0.0+3684330`, empreintes des six tables joueurs identiques avant et après.
- Aucune génération IA en cours au moment du déploiement (dernière terminée et appliquée à 11:54 UTC).
- `main` avancé `b8cf434 → 3684330`, `scripts/deploy.sh` : sauvegarde vérifiée `~/backups/dig/dig-20261106-130108-pre-deploy-3684330.sqlite`, santé et version OK.
- Après déploiement : les 2 domaines en 200 avec `1.0.0+3684330`, journal sans erreur, `quick_check` ok, empreintes joueurs identiques à la sauvegarde, `admin.js?v=1.0.0+3684330` servi, drapeau des missions toujours sur **Désactivé**.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep b8cf434` + redémarrage (présentation seule, aucune donnée touchée).

### Test fonctionnel à faire par le propriétaire (3 min)
1. Jeu (**Ctrl+F5**) → Quotidien, avec n'importe quel compte. Attendu : boutons « **Réclamer** » propres (plus de « 500"> »), et après la récompense de connexion « **✓ Récompense réclamée !** » avec une seule coche. Une mission réclamée affiche « ✓ Réclamé » lisible.
2. /admin/ (**Ctrl+F5**) → 🎯 Missions → 🚦 Activation en jeu → « Voir les missions d'un joueur » : tapez « tes » et choisissez **testeur** dans la liste. Attendu : en-tête « testeur » + pastille, journée de Bruxelles, et **trois cartes** « Bricoleur / Accumulateur / Explorateur du jour » (ou les missions du jour) avec barre, récompense et statut. Les identifiants techniques sont en petit et dans « Détails ».
3. Tapez « zzqx » : attendu « Aucun pseudo ne contient « zzqx » ».

**Classement : Après lancement** pour l'inspection admin. Le bouton « Réclamer » et la coche unique touchent tous les joueurs (le pictogramme des pièces est appliqué) : correctif visible, déjà en ligne.

### Choix techniques
- Libellé accessible construit en texte (emoji) plutôt qu'en retirant les balises du HTML : plus simple et sûr, et échappé.
- Coche retirée à l'affichage plutôt que dans les traductions : les textes FR/EN/NL/ES et l'italien suivi par empreinte (#59) ne changent pas.
- Les noms des cartes admin viennent de la **version du catalogue attribuée ce jour-là** (comme le jeu), pas du brouillon ni d'un dictionnaire séparé. L'admin est en français, donc textes FR.

### Décisions demandées
Aucune nouvelle décision pour cette correction. Les questions déjà posées restent ouvertes : barème du bonus trois missions, remplacement du bonus fixe #49, branchement du bonus dans le moteur, barème des objectifs, ordre d'activation Pilote puis Tous.

### Reste à faire
Recette ci-dessus ; validation économique et arbitrages (questions ouvertes) ; activation Pilote → Tous à la décision du propriétaire. Réserves antérieures « fiche Mission » et « simulateur » corrigées en `7af04f9` (à confirmer par le propriétaire).

## Session du 06/11/2026, midi (DIGORCH) — recette #68-E : recherche de joueur, source des missions, repère pilote

**État réel : Déployé en production (SHA `9d44664`) — en attente de recette.** Aucun calcul, barème, bonus, catalogue ni état du drapeau modifié. Aucune migration.

### Origine
Recette du propriétaire du 06/11 ([#68-E, 1](https://github.com/ReC82/Dig/issues/68#issuecomment-6682377693), [#68-E, 2](https://github.com/ReC82/Dig/issues/68#issuecomment-6682539471)) : « ça fonctionne mais pas la recherche d'utilisateur » et « je ne sais pas différencier avec un joueur standard ». Les validations #68-C (quatre paliers du bonus affichés) et #68-D (contrôles d'activation) ne demandaient rien.

**Diagnostic** : le champ « Voir les missions d'un joueur » faisait une recherche **exacte** du pseudo (`/api/admin/missions/live/player?username=`) ; un pseudo partiel ou mal orthographié donnait seulement « Joueur inconnu ». La route fonctionnait. La liste des pilotes était aussi un champ texte libre.

### Changements
- **Admin → 🎯 Missions → 🚦 Activation en jeu**
  - **Voir les missions d'un joueur** : saisie partielle avec suggestions (2 lettres ou plus, clavier ↑ ↓ Entrée), via l'API admin déjà en place `/api/admin/players/suggest` (pseudo et ID seulement, jamais d'e-mail). Le joueur choisi est inspecté par son ID stable. Cette recherche est indépendante de la liste des pilotes.
  - Encadré **« Source des missions : Serveur (Pilote) / Serveur (tous les joueurs) / Navigateur (standard) »**, avec pseudo et ID, la raison (« activation désactivée », « joueur non autorisé au pilote », « compte listé dans le pilote », « actif pour tous ») et la journée de référence (minuit Europe/Bruxelles).
  - Si une attribution existe : version du catalogue, date et heure d'attribution, dernière lecture de progression, profil à l'attribution, puis par mission le nom, la progression, la récompense et l'état (« en cours », « terminée, à réclamer », « réclamée le … »).
  - Des messages distincts pour **compte inexistant** (404), **aucune attribution encore** (pilote qui n'a pas encore ouvert l'écran Missions), **missions calculées par le navigateur** et **erreur de l'API** (code affiché).
  - **Comptes pilotes** : pastilles choisies dans les mêmes suggestions et retirables (✕). L'enregistrement se fait par ID. L'API accepte encore les pseudos exacts (ancien format).
  - L'inspection est en **lecture seule** et ne crée aucune attribution (vérifié par test).
- **Jeu** : sous les missions du jour, une petite ligne grise « 🧪 Mode test : missions du serveur » (FR/EN/NL/ES/IT). Elle n'apparaît que pour un compte listé en mode Pilote, jamais en mode Tous les joueurs ni pour un compte standard. `/api/me/missions` renvoie `pilot: true` seulement à ces comptes, qui sont les seuls à recevoir `live: true` en mode pilote. Aucune information sur les autres comptes n'est exposée.
- Fichiers : `server/missionsLive.js` (`sourceFor`, `inspectPlayer` par ID ou pseudo, pilotes `{ id }`, `pilotAccounts`, `pilot`), `server/index.js` (route d'inspection `userId`), `public/admin/{index.html,admin.js,admin.css}` (le sélecteur `evTesterPicker` de #56-B est rendu paramétrable et réutilisé), `public/js/main.js`, `public/js/i18n.js`, `i18n/it.json` + `public/js/locales/it.js`, `public/css/style.css`, tests `test/missions-live.test.js` et `test/e2e/missions-live.e2e.js`.

### SHA, tests
- Branche `feature/68-missions-quotidiennes` : `c8cdf71` (code). `develop` : `9d44664` (déployé), puis un commit de test e2e et de rapport (non redéployé : sans effet sur le jeu).
- `npm test` **823/823** sur la branche, sur `develop` et sur la release `9d44664`. Nouveau test unitaire #68-E : source et raison pour les quatre cas, pilote par ID (ID inconnu refusé, pas de doublon entre pseudo et ID), inspection sans attribution, compte inexistant, ID invalide, saisie vide, `pilot: true` pour le seul compte pilote, F5 = mêmes missions avec une seule attribution, `pilot: false` en mode Tous. Test HTTP : inspection par `userId`, source serveur, `claimedAt` renseigné, 404 pour un compte inexistant, 401 sans session admin, suggestions partielles sans e-mail, pilote enregistré par ID.
- Navigateur (Chromium, base neuve, port 3101) : PC 1280, mobile 390 et 320. Les suggestions apparaissent sur « eur », l'inspection affiche Navigateur puis Serveur (Pilote) après l'enregistrement, « joueur non autorisé au pilote » pour l'autre compte, le message « Compte inexistant » s'affiche, aucun défilement horizontal. Dans le jeu, le compte pilote voit le repère et un compte standard ne voit rien. `test/e2e/missions-live.e2e.js` passe sur PC et mobile (pilote choisi dans les suggestions, réclamation unique, F5, inspection « réclamée » avec « Source des missions : Serveur (Pilote) », retour à Désactivé).

### Déploiement
- Copie de la base de production, démarrage `NODE_ENV=production` : `/health` ok, version `1.0.0+9d44664`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` et tables de missions **identiques**. Copie supprimée.
- `main` avancé en avance rapide `7af04f9 → 9d44664`, puis `scripts/deploy.sh` de la release. Sauvegarde vérifiée : `dig-20261106-120149-pre-deploy-9d44664.sqlite`.
- Après le déploiement : les 2 domaines répondent 200 avec `1.0.0+9d44664`, journal sans erreur, `quick_check` ok, empreintes **identiques** à la sauvegarde. Le drapeau était sur **Désactivé** avant le déploiement : le propriétaire l'a remis lui-même après son essai, et je n'y ai pas touché.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 7af04f9` + `sudo systemctl restart dig` (aucune migration, lock inchangé).

### Test fonctionnel à faire par le propriétaire (5 min, base réelle, vous restez maître du drapeau)
1. /admin/ (**Ctrl+F5**) → 🎯 Missions → 🚦 Activation en jeu → « Voir les missions d'un joueur » : tapez **2 ou 3 lettres** de votre compte testeur et choisissez-le dans la liste. Attendu : « Source des missions : Navigateur (standard) — activation désactivée… » (le drapeau est sur Désactivé).
2. Tapez un pseudo qui n'existe pas, puis **Afficher** : attendu « Compte inexistant… ».
3. *(Facultatif, seulement si vous le décidez)* Mode **Pilote**, « Comptes pilotes » : tapez quelques lettres, choisissez votre testeur (pastille), **Enregistrer…**. Réinspectez-le : attendu « Serveur (Pilote) — compte listé dans le pilote ». Inspectez un autre compte : attendu « joueur non autorisé au pilote ».
4. Dans le jeu avec le compte testeur → Quotidien : sous les missions, la petite ligne « 🧪 Mode test : missions du serveur ». Avec un autre compte, elle n'apparaît pas. Réclamez une mission terminée, faites F5 : elle reste « réclamée » sans nouveau gain. Dans l'admin, l'inspection indique « réclamée le … ».
5. Remettez **Désactivé** si vous le souhaitez.

**Classement : Après lancement** (le jeu standard est inchangé tant que le drapeau est sur Désactivé).

### Choix techniques
- J'ai réutilisé l'API `/api/admin/players/suggest` et le sélecteur à pastilles de #56-B plutôt que d'en créer d'autres : la même ergonomie, sans e-mail.
- L'inspection se fait par ID une fois le joueur choisi, ce qui évite toute ambiguïté sur le pseudo. La saisie exacte reste possible avec Entrée ou Afficher.
- Le repère du jeu est réservé au mode pilote et calculé par le serveur (`pilot`), et il n'est jamais affiché à un compte standard. Pas de badge en mode Tous, pour ne pas encombrer l'interface normale.

### Décisions demandées
Aucune nouvelle décision pour cette correction. Les questions déjà posées restent ouvertes : barème du bonus trois missions, remplacement du bonus fixe #49, branchement du bonus dans le moteur, barème des objectifs, ordre d'activation Pilote puis Tous.

### Reste à faire
La recette #68-E par le propriétaire (étapes ci-dessus), puis ses arbitrages sur le barème et l'activation.

## Session du 06/11/2026, matin (DIGORCH) — réserves UX de la recette : fiche Mission compacte et simulateur lisible

**État réel : Déployé en production (SHA `7af04f9`) — en attente de recette.** Présentation seule : aucun calcul, objectif, barème, coût, nombre de gemmes, état de publication ni d'activation modifié.

### Origine
Recette du propriétaire du 06/11 : #68-A conforme et #68-B réussi, avec deux réserves UX ([commentaire 1](https://github.com/ReC82/Dig/issues/68#issuecomment-6681717834), [commentaire 2](https://github.com/ReC82/Dig/issues/68#issuecomment-6681792405)) : « beaucoup d'info sur une seule fenêtre » pour la fiche, « il faut simplifier l'affichage » pour le simulateur.

### Changements (fichiers `public/admin/index.html`, `admin.js`, `admin.css`, essais `test/e2e/missions-catalog.e2e.js`, `missions-bonus.e2e.js`)
**Fiche Mission (Admin → 🎯 Missions → clic sur une mission)**
- En haut, toujours visible : visuel, nom FR, texte FR, case « Active », puis deux résumés en lecture seule, **Objectifs** (tranches) et **Récompense**.
- **Aperçu par profil** (ouvert) : une ligne par profondeur, par exemple « 20 m · indisponible · gemmes inaccessibles (aucun bloc gemme à cette profondeur) » ou « 100 m · disponible · objectifs 1 / 2 / 3 ». Un clic sur la ligne déplie les récompenses par objectif, la tranche utilisée, le plafond et la raison technique.
- **Repliées**, chacune avec un résumé dans son en-tête : Objectifs par tranche de profondeur, Détail de la récompense, Visuel (bouton atelier d'icônes), Traductions (EN/NL/ES côte à côte, ● complet / ◐ nom seul / ○ vide), **Paramètres avancés** (identifiant, type, catégorie, poids, ancienneté, aide du compteur).
- Une nouvelle mission ou une copie ouvre d'office « Paramètres avancés » et « Objectifs », qu'il faut remplir. Après une erreur d'enregistrement, toutes les sections s'ouvrent pour montrer le champ en cause. Au retour de l'atelier d'icônes, « Visuel » est ouvert. Replier une section ne perd aucune saisie, et la garde « modifications non enregistrées » (#61) reste active.
- Enregistrer / Dupliquer / Fermer restent dans le pied fixe de la fenêtre. Aucune fiche ne s'ouvre au chargement.

**Simulateur de rotation**
- Bandeau « 🧪 Simulation uniquement — rien ne change en jeu ».
- Le bloc replié « Comment lire ces résultats ? » explique en français courant : ✓ atteignable, ✗ non atteignable, activité estimée (1 bloc = 1 m), reprise de la veille, journées différentes, écartée, 100 % atteignable. Il donne aussi les paramètres de la source.
- Par profil, d'abord **4 cartes** : journées différentes (2/2), missions atteignables (6/6), répétitions de la veille, récompenses des missions (total sur la période et ≈ par jour).
- **Bonus trois missions à part**, encadré en pointillés avec le badge « Simulation uniquement — bonus désactivé ». Il affiche les journées complètes, le montant hypothétique, puis « sans bonus : … · avec bonus : … ». Les totaux normaux ne l'incluent jamais.
- **Une carte repliable par journée** (ouvertes d'office jusqu'à 3 jours). Chaque mission y figure avec son icône, son nom, son objectif, sa récompense, un badge ✓/✗ et le badge « reprise de la veille ». Quand une mission n'est pas atteignable, l'activité estimée est comparée à l'objectif. Une ligne « bonus hypothétique, non compté ci-dessus » s'ajoute sur les journées complètes.
- **« Détails / Pourquoi ? »** est replié et regroupe l'activité estimée, les missions écartées (raison en clair et raison technique), le nombre de tirages par mission et la part du bonus dans le minage. Partout, les **noms** des missions remplacent les identifiants techniques (`find_gems`, `buy_upgrades`).
- Milliers au format fr-BE, aucun défilement horizontal à 320, 390 et 1280 px, zones cliquables d'au moins 40 px, gris des textes secondaires éclairci pour le contraste.

### SHA et branche
Branche `feature/68-missions-quotidiennes` (commit `2695267`), `develop` = **`7af04f9`** (fusion), déployé `7af04f9`.

### Procédure de test (technique)
`npm test` (822/822). Essais navigateur sur base de test, serveur `PORT=3101 DB_FILE=test-68.sqlite NODE_ENV=test ADMIN_SECRET=…` :
- `CHROME=…/chrome-headless-shell PW=…/playwright-core BASE=http://127.0.0.1:3101 ADMIN=… node test/e2e/missions-catalog.e2e.js` passe en PC 1280×900, mobile 390×844 et **320×640**. Il vérifie les sections repliées par défaut, la saisie conservée après repli, l'absence de défilement horizontal, le simulateur sans identifiant technique, les détails repliés et l'absence d'écriture.
- `missions-bonus.e2e.js` passe en PC et en mobile.
- `missions-live.e2e.js` passe en PC et en mobile sur base neuve. Un premier passage sur une base déjà utilisée par les autres essais avait échoué sur mobile à l'ouverture du menu, avant toute étape liée à ce changement.

### Vérifications et déploiement
- Release au SHA exact : `npm ci` puis `npm test`, 822/822.
- Copie de la base de production démarrée en `NODE_ENV=production` : `/health` ok, version `1.0.0+7af04f9`. Empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking`, et liste des tables : identiques avant et après (aucune migration). Copie supprimée.
- Aucune génération IA en cours avant le déploiement. `main` avancé en avance rapide, puis `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261106-112306-pre-deploy-7af04f9.sqlite`, santé et version OK.
- Après déploiement : les 2 domaines répondent 200 avec `1.0.0+7af04f9`, et `admin.js?v=1.0.0+7af04f9` est servi. Journal sans erreur, `quick_check` ok. Mêmes nombres de lignes que la sauvegarde. Les seuls écarts viennent d'une partie en cours (sauvegarde d'un joueur 4872 → 4873), donc une progression, pas une perte.
- **Brouillon de missions de production (image « Briseur ») intact** : même empreinte avant et après. **Mode d'activation inchangé** : « Pilote », réglé par le propriétaire à 11:07 le 06/11, compte pilote inchangé.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep ba083e0` puis `sudo systemctl restart dig` (aucune migration, base inchangée).

### Test fonctionnel à faire par le propriétaire (5 min, ne rien publier)
1. /admin/ (**Ctrl+F5**, l'onglet admin ouvert avant 11:23 garde l'ancienne version) → 🎯 Missions → **Gemmologue** :
   - en haut : visuel, nom, texte, Active, « Objectifs : dès 1 m : 1, 2, 3 », « Récompense : 200 💰 par unité +1 💎 » ;
   - l'aperçu montre « 20 m · indisponible · gemmes inaccessibles… » et « 100 m · disponible · objectifs 1 / 2 / 3 » ; un clic sur une ligne déplie le détail ;
   - les autres sections sont repliées ; ouvrir « Traductions », modifier un mot, replier puis rouvrir : la saisie est toujours là ; « Fermer » demande confirmation, choisir de ne pas enregistrer.
2. Simulateur : Proposition adaptative, 06/11/2026, 2 jours, Débutant et Avancé → **Simuler**. Résultat attendu : **mêmes missions qu'au test du matin**. Débutant J1 : coffres, 30 m, 1 amélioration ; J2 : 40 blocs, 30 m, 1 000 pièces. Avancé J1 : 3 coffres, 75 m, 1 gemme ; J2 : 75 blocs, 75 m, 60 000 pièces. Chaque profil commence par ses cartes « 2/2 journées différentes », « 6/6 missions atteignables », « 1 répétition de la veille ». Le bonus est à part, avec le badge « Simulation uniquement — bonus désactivé ». « Détails / Pourquoi ? » est replié et indique « Gemmologue — trop peu profond (à partir de 35 m) » pour le débutant.
3. Même chose sur téléphone : aucun défilement horizontal.

**Classement : Après lancement** (outil d'administration, rien ne change pour les joueurs).

### Choix techniques faits seul
- Mise en page reprise des fiches de blocs (#76, `bk-acc`) : sections dépliables avec un résumé dans l'en-tête, pour la cohérence de l'admin.
- Traductions affichées côte à côte dans leur section, sans bouton de langue : le FR, obligatoire, est en haut.
- Raisons d'écart traduites en clair dans le navigateur, la raison technique du serveur restant visible dans le détail : la réponse du serveur n'est pas touchée.
- Pied de fenêtre mobile inchangé (boutons pleine largeur, identique aux autres fiches).

### Décisions demandées au propriétaire
Aucune nouvelle décision pour cette correction. Les questions déjà posées restent ouvertes (barème du bonus, remplacement du bonus fixe #49, branchement dans le moteur, barème des objectifs, ordre d'activation).

### Restant à réaliser
Recette de cette présentation ; suite selon vos décisions sur le barème et l'activation (rien n'est publié ni étendu à tous les joueurs).

## Session du 05/11/2026, soir (DIGORCH) — bonus « trois missions » : barème chiffré, brouillon et simulateur, désactivé

Suite à l'arbitrage du propriétaire du 05/11 (17:31 Bruxelles) : accord de principe sur un **bonus pour les
3 missions du jour réussies**, pour **tous les joueurs** (débutants compris), **adapté à la profondeur**,
sans boule de neige ni pay-to-win. Il demande un **barème chiffré et simulé avec #49** avant validation, la
mécanique **en brouillon ou derrière un drapeau OFF**, aucune activation, et une recette courte pour plus tard.

### 1. État réel

**Déployé en production (SHA d9a96a0) — en attente de recette, rien d'activé.** Les joueurs ne voient
**aucun changement** : les fichiers du jeu sont identiques à la version précédente, le moteur de missions reste
sur « Désactivé » et le bonus n'est lu ni par le jeu ni par le moteur serveur. Le pilote n'a pas été activé.

### 2. Résultat et changements

- **Catalogue** (`server/missionCatalog.js`) : nouveau réglage **« Bonus trois missions »**, versionné avec le
  catalogue (brouillon → publication → retour arrière, journal).
  - Forme : `{ enabled, bands: [{ fromDepth, coins, gems }] }`. Les versions publiées avant ce réglage valent
    « aucun bonus, désactivé ».
  - Garde-fous (validation) : premier palier **à 1 m** (accessible à tous), paliers strictement croissants,
    **gemmes de 0 à 3** par palier, pièces de 0 à 1 000 000, 6 paliers au plus. Les montants sont **fixes par
    palier**, jamais un pourcentage des revenus : pas de boule de neige.
  - Le palier appliqué est celui de la profondeur du joueur au début de la journée.
  - Même publié et marqué « activé », le bonus n'a **aucun effet** : un avertissement le rappelle à la publication.
- **Proposition de barème** (désactivée), chargée avec « Charger la proposition adaptative » ou
  « Remplir avec le barème proposé » :

  | Profondeur | Pièces | Gemmes |
  |---|---|---|
  | dès 1 m | 300 | 1 |
  | dès 50 m | 2 000 | 1 |
  | dès 150 m | 10 000 | 1 |
  | dès 300 m | 40 000 | 2 |

- **Simulateur des missions** : pour chaque profil, journées complètes, bonus gagné (« si activé » quand il est
  désactivé), part des pièces et des gemmes du minage. Les missions tirées sont strictement les mêmes avec ou
  sans bonus.
- **Simulateur économique #49** (`tools/balance/economy-sim.js`) : prise en charge des paliers
  (`missionSetBands`), pour chiffrer l'effet sur une saison avec les profils de #49.
- **Admin → 🎯 Missions** : carte **« 🎁 Bonus trois missions »** (état, paliers, origine brouillon/version) et
  fenêtre « Modifier le bonus… » (paliers, « ＋ Palier », « Remplir avec le barème proposé », protégée contre la
  perte de saisie). Les écarts apparaissent dans le brouillon. Route :
  `PUT /api/admin/missions/draft/set-bonus` (admin seulement).
- **Tests** : 1 test catalogue (validation, brouillon, publication, retour arrière, simulation, moteur non
  concerné), 1 test du simulateur économique, essai navigateur `test/e2e/missions-bonus.e2e.js`.

### 3. Chiffres du barème proposé

**a) Simulateur des missions** — 28 jours depuis le 09/11, source « Proposition » (objectifs adaptés à la
profondeur), profils du catalogue :

| Profil | Journées complètes | Bonus en pièces (part des pièces du minage) | Bonus en gemmes (part des gemmes trouvées en minant) |
|---|---|---|---|
| Débutant 20 m | 28/28 | 8 400 (2,8 %) | 28 💎 (97 % : environ le double) |
| Régulier 100 m | 26/28 | 52 000 (0,8 %) | 26 💎 (18 %) |
| Avancé 250 m | 28/28 | 280 000 (0,5 %) | 28 💎 (10 %) |
| Très avancé 500 m | 28/28 | 1 120 000 (0,9 %) | 56 💎 (24 %) |

Avec la proposition, un débutant ne gagne plus de gemmes par les missions elles-mêmes (aucune gemme avant 35 m).
Avec la v1, il en gagnait 15 en 28 jours. Le bonus remplace donc ces gemmes (28 si tout est fait).

**b) Simulateur économique #49** — 300 joueurs par profil, mêmes graines. Les missions y sont celles du jeu actuel
(objectifs fixes), ce qui donne moins de journées complètes : ces chiffres sont donc une **borne basse**.

Une saison (7 jours), règles actuelles → règles actuelles + bonus :

| Profil #49 | 💎 gagnées | 💎 perdues au plafond | Pièces | Profondeur médiane |
|---|---|---|---|---|
| Débutant (20 min/j, 4 j/7) | 17,9 → 20,7 (+16 %) | 0 → 0 | +2,6 % | 309 → 310 m |
| Régulier (1 h/j) | 94,6 → 100,3 (+6 %) | 0 → 0 | ≈ 0 % | 1 341 → 1 347 m |
| Assidu (3 h/j + 4 h) | 224,4 → 229,5 (+2 %) | 59,4 → 64,5 | ≈ 0 % | 3 207 → 3 207 m |
| Automatique (15 min/j + 8 h) | 61,3 → 67,8 (+11 %) | 0 → 0 | +7,7 % | 859 → 879 m (+2 %) |

Saison 4 (effet à long terme) : profondeur inchangée (débutant 482 → 485 m, régulier 1 779 → 1 779 m,
assidu 3 385 → 3 385 m, automatique 1 633 → 1 635 m). Le surplus de gemmes des joueurs assidus finit
surtout **perdu au plafond** (régulier 75 → 86, assidu 187 → 198, automatique 65 → 76 💎 perdues par saison).

Avec le **barème A de #49**, son bonus fixe de +1 💎 comparé aux paliers proposés donne : débutant 28,2 → 28,2 ;
régulier 212,3 → 213,3 ; assidu 574,4 → 576,5 ; automatique 128,5 → 131,2 💎. Les deux sont presque
équivalents : les paliers ajoutent surtout des pièces, et une deuxième gemme seulement à partir de 300 m.

**Lecture** :

- **Coût en pièces : négligeable** (moins de 3 % des pièces du minage), et il ne grandit pas avec les revenus.
- **Rareté des gemmes** : le bonus profite surtout aux **débutants** (+16 % par saison, jusqu'au double par jour
  si les missions sont adaptées). Pour les joueurs avancés, l'effet est faible (+2 à +6 %) et le surplus bute
  sur le plafond de saison. Cela renforce le besoin d'un débouché (boutique en gemmes, #49).
- **Boule de neige** : seul le profil automatique avance un peu plus vite (+2 % de profondeur la première
  saison), parce qu'il achète l'Auto-Dig plus tôt. L'effet disparaît ensuite. Aucun effet sur le classement
  (il ne compte que les blocs cassés à la main, #73).
- **Pay-to-win** : non. Le bonus ne s'achète pas et ne dépend ni d'achats ni de publicités. Il est crédité
  sans multiplicateur de boost.

### 4. SHA, branche, procédure de test

- Branche : `feature/68-missions-quotidiennes` (commit `f85f959`). SHA sur `develop` : **`d9a96a0`**.
- `npm test` : **795/795** sur la branche, sur `develop` et sur la release au SHA exact.
- Tests ciblés : `node --test test/mission-catalog.test.js test/economy-sim.test.js`.
- Essai navigateur, uniquement sur une base de test : `PORT=3101 DB_FILE=test-68.sqlite NODE_ENV=test
  ADMIN_SECRET=… node server/index.js`, puis `PW=… CHROME=… BASE=http://127.0.0.1:3101 ADMIN=…
  node test/e2e/missions-bonus.e2e.js`.

### 5. Vérifications effectuées

- Validation : refus d'un premier palier au-delà de 1 m, de plus de 3 gemmes, de paliers non croissants, de
  montants négatifs, d'un bonus activé sans récompense, de plus de 6 paliers.
- Brouillon : écart visible, rien de publié. Un retour à « aucun palier » supprime le brouillon redevenu
  identique. La proposition reste désactivée. Publication avec avertissement, puis retour arrière (bonus
  retiré). Journal `draft_set_bonus`.
- Simulateur : bonus = palier × journées complètes. Missions, objectifs et récompenses identiques avec ou sans
  bonus. Le moteur serveur (`missionsLive.js`) ne lit pas le réglage (test).
- Navigateur (Chromium, PC 1280×900 et mobile 390×844, base de test) : carte « Aucun bonus », barème proposé
  rempli (4 paliers, désactivé), enregistré dans le brouillon, écart affiché, simulateur avec les lignes 🎁
  (débutant palier 1 m, très avancé palier 300 m). Aucune publication, aucune erreur JavaScript. La fenêtre a
  été corrigée pour le mobile (colonnes lisibles, aucun défilement horizontal).
- Le simulateur économique reproduit exactement les valeurs de référence de #49 (17,9 / 94,6 / 224,4 / 61,3 💎).

**Impact sur les données joueurs : aucun.** Pas de nouvelle table, pas de migration. Le réglage est rangé
dans le contenu (JSON) des versions et du brouillon du catalogue. Votre brouillon de missions en production
(image « Briseur ») est lu sans changement.

### 6. Déploiement

- SHA déployé : **`d9a96a0`** le 05/11 à 18:23 (Bruxelles). `main` a avancé en avance rapide depuis `b4d6ae4`
  (inclut aussi les commits de rapport de #78), puis `scripts/deploy.sh` de la release a été exécuté.
- **Avant** : `npm ci` + `npm test` sur le SHA exact : 795/795. Une copie de la base de production a été
  démarrée en `NODE_ENV=production` (port 3122) : `/health` et `/api/version` OK. Les empreintes (lignes et
  hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` sont
  **identiques**, la liste des tables est **identique**. Copie supprimée.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261105-182258-pre-deploy-d9a96a0.sqlite`.
- **Après** : dig.lodygames.com et dig.lodylands.com renvoient 200 et `/api/version` = `1.0.0+d9a96a0` ;
  journal sans erreur ; `quick_check` ok ; empreintes identiques à la sauvegarde ; drapeau du moteur absent
  (donc OFF) ; brouillon du catalogue toujours présent ; page admin servie avec la nouvelle carte.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep b4d6ae4` puis `sudo systemctl restart dig`.
  Aucune dépendance modifiée, aucun schéma modifié.

**Recette courte (5 min, quand vous serez disponible ; rien n'est activé pour les joueurs)** :

1. Admin → 🎯 Missions → carte **« 🎁 Bonus trois missions »** : « Aucun bonus (jeu actuel) ».
2. Simulateur : source **« Proposition adaptative »**, 7 jours, les 4 profils, « Simuler ». Sous chaque
   journée complète, une ligne « 🎁 bonus trois missions (si activé) » apparaît. Sous chaque profil, le total
   s'affiche avec la part des pièces et des gemmes du minage (rien n'est écrit).
3. Facultatif : « Modifier le bonus… » → « Remplir avec le barème proposé » → ajustez → « Enregistrer dans le
   brouillon ». Simulez ensuite avec la source « Brouillon ». Pour retirer le bonus du brouillon : supprimez
   tous les paliers (✕), puis « Enregistrer dans le brouillon ».
   ⚠️ N'utilisez pas « Abandonner le brouillon » : vous perdriez aussi votre image « Briseur ».

Classement : **Après lancement.**

### 7. Choix techniques faits seul

- **Montants fixes par palier, pas un pourcentage** : la demande « plus élevé pour un joueur avancé, sans boule
  de neige » est tenue par 4 paliers fixes. Le bonus reste inférieur à 3 % des pièces du minage à toute
  profondeur, et le plafond de 3 gemmes est vérifié à l'enregistrement.
- **Réglage du catalogue plutôt que de #49** : le bonus dépend des missions du jour (même version, même
  publication, même retour arrière). Le réglage `missionSetBonus` de #49 reste une référence, et le barème A
  n'est pas approuvé (question 2 ci-dessous).
- **Pas de branchement dans le moteur** : le propriétaire demande « brouillon ou drapeau OFF » et aucun changement
  effectif. Le moteur serveur ne lit donc pas le réglage, même publié. Le branchement (réclamation unique du
  bonus en une transaction, registre de gemmes #49) se fera après votre validation du barème.
- **Simulation #49 sur les missions actuelles** : le simulateur de saison de #49 tire les missions du jeu
  actuel. Ses chiffres sont une borne basse. Le simulateur du catalogue donne la borne haute, avec les
  objectifs adaptés.

### 8. Décisions demandées au propriétaire

1. **Barème du bonus** : a) adopter les paliers proposés (1 💎 pour tous, 2 💎 dès 300 m ; 300 / 2 000 /
   10 000 / 40 000 pièces) ; b) 1 💎 pour tous sans deuxième gemme, avec les paliers de pièces ; c) l'ajuster
   dans la fenêtre. *Recommandation : a)* (au plus +7 💎 par semaine, surtout absorbés par le plafond chez les
   assidus).
2. **Lien avec #49** : le bonus des missions **remplace** le « bonus trois missions » fixe du barème A (pas de
   cumul) ? *Recommandation : oui, remplacer.*
3. **Ensuite** : autorisez-vous le branchement dans le moteur serveur, derrière le drapeau OFF, une fois 1 et 2
   tranchés ? Il suivrait la recette en Pilote sur votre compte testeur. *Recommandation : oui.*

Les questions précédentes restent ouvertes et inchangées : barème des objectifs par profondeur, gemmes des
débutants (le bonus est l'option « c », désormais chiffrée), rotation par joueur et minuit Bruxelles, ordre
d'activation.

### 9. Restant à réaliser

- Branchement du bonus dans le moteur serveur et le jeu, après validation (question 3). **Après lancement.**
- Activation Pilote puis « Tous les joueurs », sur votre décision. **Après lancement.**
- Restants des sessions précédentes : nouveaux compteurs (blocs cassés à la main, coffres achetés, fragments,
  #71), aide IA pour les textes. **Après lancement.**

---

## Session du 05/11/2026, après-midi (DIGORCH) — étape B technique : attribution et réclamation côté serveur, drapeau OFF

Suite au commentaire du propriétaire du 05/11 (15:59 Bruxelles) : « étape B technique en autonomie, derrière un
drapeau OFF, dans des bases de test ; pas d'activation pour les joueurs, ni de nouveau barème ou
récompense ; ne pas refaire le catalogue/simulateur ; recette courte de l'étape A ; récapitulatif des
décisions économiques pour l'activation ; coordonner #49 ».

### 1. État réel

**Déployé en production (SHA 8bd26c6), drapeau sur « Désactivé ». En attente de recette.**
Les joueurs ne voient **aucun changement**. Vérifié en production : missions d'origine, PC et mobile.
L'étape A (catalogue, simulateur) n'a pas été refaite. Aucun barème, aucune récompense, aucune rotation
de production n'a été modifié.

### 2. Résultat et changements

**Moteur côté serveur** (`server/missionsLive.js`, nouveau) :

- **Drapeau à 3 positions**, enregistré en base et journalisé en ajout seul. La valeur par défaut est
  `off` (aucune ligne de réglage en production).
  - `off` : jeu inchangé.
  - `pilot` : seuls les comptes listés reçoivent les missions du serveur (recette sur un compte testeur).
  - `on` : tous les joueurs connectés ; une note est obligatoire (votre décision).
- **Attribution** : une fois par joueur et par jour. Le jour change à **minuit Europe/Bruxelles**.
  - Les missions sont tirées dans la **version publiée** du catalogue, avec la rotation qui y est
    définie (origine ou adaptative).
  - Le profil vient de la sauvegarde serveur : profondeur, améliorations, ancienneté du compte.
  - L'anti-répétition s'appuie sur les jours précédents du joueur.
  - Clé primaire joueur + jour : un F5, un autre onglet ou un autre appareil donnent les mêmes missions.
  - **Publier une nouvelle version ne change pas les missions déjà attribuées.**
  - Avec la v1 en vigueur, la rotation d'origine donne exactement les missions actuelles du jeu (test).
- **Progression** : elle est lue dans la **sauvegarde serveur** à chaque sauvegarde acceptée, jamais dans
  une valeur envoyée à part.
  - Elle se cumule : une hausse s'ajoute, une baisse (fin de saison, réinitialisation, autre appareil)
    ne retire rien.
  - Un gain de blocs ou de mètres supérieur aux blocs validés par le serveur (#38) est **noté**, sans
    jamais bloquer (même politique que le mode observation).
- **Réclamation** : tout se fait en **une seule transaction**.
  - Contrôles : appareil qui a la main (#35), mission terminée, journée en cours.
  - Une ligne de réclamation (joueur + jour + emplacement) est écrite en ajout seul.
  - Les pièces et gemmes sont créditées dans la sauvegarde, avec une nouvelle révision.
  - Une deuxième réclamation (double clic, F5, deux appareils, requêtes simultanées) renvoie la première
    **sans recréditer**.
  - Si le registre de gemmes #49 est actif, les gemmes de mission y sont créditées comme gain serveur
    (idempotent) et ne consomment plus l'allocation quotidienne « déclarée ».

**Routes** :

- `GET /api/me/missions` : renvoie `{ live:false }` quand le drapeau est OFF.
- `POST /api/me/missions/claim`.
- Admin : `GET/PUT /api/admin/missions/live` et `GET /api/admin/missions/live/player?username=` (lecture
  seule).

**Jeu** (`public/js/dailyMissions.js`, `main.js`) :

- Le jeu n'utilise les missions du serveur que si celui-ci répond `live:true` pour ce compte.
- Dans ce cas, l'affichage montre les noms, textes, emojis ou images du catalogue (texte échappé). La
  barre de progression combine la progression serveur et le gain local pas encore sauvegardé.
- Le bouton « Réclamer » envoie d'abord la sauvegarde, puis demande la réclamation au serveur.
- Dans tous les autres cas (invité, OFF, réseau en panne), le code d'origine s'exécute sans changement.

**Admin → 🎯 Missions** : nouvelle carte **« 🚦 Activation en jeu (étape B) »** :

- état actuel ;
- choix du mode ;
- comptes pilotes ;
- « Enregistrer… » avec une confirmation Dig (« Tous les joueurs » demande une note) ;
- « Voir les missions d'un joueur » : missions du jour, progression, réclamée ou non, 7 derniers jours ;
- journal.

**Tables ajoutées** (aucune table existante modifiée) : `mission_live_settings`, `mission_live_audit`,
`daily_mission_days`, `daily_mission_claims`.

**Tests** :

- `test/missions-live.test.js` : 6 tests.
- `test/e2e/missions-live.e2e.js` : essai navigateur.
- `test/ui-icons.test.js` : ajusté au nouveau nom de variable du rendu.

### 3. SHA, branche, procédure de test

- Branche : `feature/68-missions-quotidiennes` (commit `b9cac60`). SHA sur `develop` : **`8bd26c6`**.
- `npm test` ; tests ciblés : `node --test test/missions-live.test.js test/mission-catalog.test.js`.
- Essai navigateur, uniquement sur un serveur et une base de test :
  1. Démarrer le serveur : `PORT=3101 DB_FILE=test-68.sqlite NODE_ENV=test ADMIN_SECRET=… RATE_SAVE_MAX=1000 node server/index.js`.
  2. Lancer l'essai : `CHROME=…/chrome-headless-shell PW=…/playwright-core BASE=http://127.0.0.1:3101 ADMIN=… node test/e2e/missions-live.e2e.js`.

### 4. Vérifications effectuées

- **Drapeau OFF** : aucune ligne écrite et vue `{ live:false }`. La réclamation serveur est refusée
  (`not_live`). Le manifeste d'icônes n'est pas modifié. Dans le navigateur, un joueur connecté garde
  exactement les missions de `_generate(date)`.
- **Pilote** : seuls les comptes listés sont concernés. Nom inconnu et mode inconnu refusés. « on » sans
  note refusé. Journal protégé contre la modification et la suppression.
- **Attribution** : une seule ligne par jour. 23:30 à Bruxelles = même jour ; 00:30 = jour suivant. Le
  résultat est identique au jeu pour la v1. Une publication ne change pas les missions du jour.
- **Progression et réclamation** :
  - refusée tant que la mission n'est pas terminée ;
  - la baisse de profondeur ne retire rien ;
  - refusée hors contrôleur de partie, sans rien écrire ;
  - crédit exact et révision +1 ;
  - un rejeu ne recrédite pas ;
  - réclamations protégées contre la modification ;
  - le lendemain, une réclamation de la veille est refusée et de nouvelles missions sont attribuées.
- **Rotation adaptative** (proposition publiée dans une base de test uniquement) : le débutant à 20 m
  n'a jamais de mission « gemmes » ; l'avancé à 250 m n'a jamais « améliorations » ; les journées
  diffèrent.
- **HTTP** :
  - routes admin en 401 sans session ;
  - le téléphone sans la main est refusé (409) ;
  - **3 réclamations simultanées → un seul crédit** ;
  - une sauvegarde d'ancienne révision après la réclamation est refusée (409), le crédit n'est pas écrasé.
- **Navigateur** (Chromium, PC 1280×900 et mobile 390×844, base de test) :
  - carte « désactivé » ;
  - passage en Pilote pour un compte ;
  - jeu : 3 missions du serveur terminées ;
  - « Réclamer » : +80 pièces et carte « réclamée » ;
  - après F5 : toujours réclamée, rejeu sans crédit ;
  - inspection admin, puis retour à « Désactivé », qui rend `live:false` ;
  - aucune erreur JavaScript.
- **Suite complète** : `npm test` **788/788** sur la branche, sur `develop` et sur la release (SHA exact
  8bd26c6).

**Impact sur les données joueurs : aucun.** Quatre tables nouvelles, vides en production. Aucune
sauvegarde, aucun solde ni aucun classement n'a été touché.

### 5. Déploiement

- SHA déployé : **`8bd26c6`**, le 05/11 à 17:10 (Bruxelles). `main` a avancé en avance rapide depuis
  `922e21d`, puis `scripts/deploy.sh` de la release a été exécuté. GitHub a d'abord renvoyé une erreur
  temporaire (« commit_refs_rules ») ; la poussée a réussi au 3ᵉ essai, sans forcer.
- **Avant le déploiement** :
  - `npm ci` puis `npm test` sur le SHA exact : 788/788.
  - Copie de la base de production démarrée en `NODE_ENV=production` sur le port 3122 : `/health` et
    `/api/version` OK.
  - Empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
    `player_click_tracking` **identiques** après démarrage. Seules les 4 tables ci-dessus sont ajoutées,
    vides. Copie supprimée.
  - Contrôle qu'aucune génération IA de l'atelier n'était en cours (dernière à 16:50, plus aucune
    requête depuis 16:51).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261105-171011-pre-deploy-8bd26c6.sqlite`.
- **Après le déploiement** :
  - dig.lodygames.com et dig.lodylands.com renvoient 200 et `/api/version` = `1.0.0+8bd26c6` ;
  - journal sans erreur ; `quick_check` ok ;
  - empreintes identiques à la sauvegarde ;
  - drapeau absent (donc OFF) ;
  - votre brouillon de missions du 05/11 (image « Briseur ») est intact ;
  - jeu chargé en production sur PC et mobile : missions d'origine, aucune erreur.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 922e21d` puis `sudo systemctl restart dig`.
  Aucune dépendance n'a changé, et l'ancien code ignore les tables ajoutées.

**Recette courte (environ 10 min, rien n'est activé pour les joueurs)** :

*Étape A, déjà livrée :*

1. Admin → 🎯 Missions : 6 missions, aucune fiche ouverte.
2. Ouvrir « Gemmologue » : l'aperçu indique « non » à 20 m et « oui » à 100 m.
3. Simulateur : source « Proposition adaptative », 2 jours, Débutant + Avancé, puis « Simuler ». Les
   objectifs sont plus hauts à 250 m, le débutant n'a pas de gemmes, et les deux journées diffèrent.

*Étape B, nouvelle :*

4. Carte « 🚦 Activation en jeu » : l'état indique « désactivé — jeu inchangé ».
5. Mode **Pilote**, saisir **votre compte testeur**, puis « Enregistrer… » et confirmer. Seul ce compte
   est concerné.
6. Dans le jeu, avec ce compte, ouvrir l'onglet Quotidien. Vous voyez les missions du serveur (avec la
   v1 en vigueur, ce sont les 3 missions habituelles du jour). Jouez jusqu'à en terminer une, puis
   « Réclamer ». Le crédit apparaît une seule fois. Après F5 ou sur un deuxième appareil, la mission
   reste « réclamée » et le bouton ne recrédite pas.
7. Admin : « Voir les missions d'un joueur » avec ce compte affiche progression et « réclamée ».
8. Remettre le mode sur **Désactivé**. Le jeu revient aux missions calculées par le navigateur. Les
   réclamations faites restent acquises.

Classement : **Après lancement** (le jeu actuel fonctionne ; l'étape B prépare la variété et la
sécurité des missions).

### 6. Choix techniques faits seul

- **Mode pilote en plus de OFF/ON** : il permet de recetter en production sur un seul compte, sans
  activer quoi que ce soit pour les joueurs. Le manifeste d'icônes (images des missions pour tous)
  n'est concerné qu'en mode `on`.
- **Jour serveur = minuit Europe/Bruxelles** : le serveur ne connaît pas le fuseau du navigateur. Le
  réglage « minuit du navigateur » du catalogue reste valable pour le jeu actuel seulement (question 3
  ci-dessous).
- **Progression = sauvegarde serveur cumulée** : ce sont les mêmes compteurs que le moteur, sans
  nouvelle règle de validation bloquante. Le contrôle par les blocs validés (#38) reste en observation,
  comme pour #77.
- **Récompense figée à l'attribution** : c'est celle de la version publiée au moment du tirage. Une
  publication en cours de journée ne change rien pour le jour même.
- **Mission gemmes et registre #49** : crédit serveur idempotent (`mission:<jour>:<emplacement>`)
  lorsque le registre est actif. L'allocation de 8 💎/jour de #49 pourrait alors être abaissée, mais
  cela relève de #49 et n'a pas été modifié.
- **Ancien onglet ouvert au moment d'une activation** : une page chargée avant le déploiement garde les
  missions du navigateur jusqu'à son rechargement. Activer de préférence quelques minutes après un
  déploiement, ou après avoir rechargé.

### 7. Récapitulatif des décisions économiques avant activation (avec #49)

L'activation « Tous les joueurs » est techniquement prête. Elle attend seulement vos choix :

1. **Barème des objectifs par profondeur.** Options : publier la proposition (simulateur, source
   « Proposition »), l'ajuster, ou garder la v1 (objectifs fixes, 33 % des missions d'un débutant à 20 m
   impossibles). *Recommandation : publier la proposition.*
2. **Gemmes des débutants sous 35 m** : a) accepter qu'ils n'en gagnent pas par les missions ;
   b) +1 💎 aux coffres dès 3 ; c) bonus « trois missions » (`missionSetBonus`, à 1 dans le barème A
   de #49, en brouillon). *Recommandation : a) ou c), à trancher avec le barème A de #49.*
3. **Rotation par joueur et changement de jour à minuit Bruxelles.** *Recommandation : oui aux deux.*
   C'est déjà le cas côté serveur pour le jour ; « par joueur » fait partie de la proposition.
4. **Ordre d'activation.** Proposé : Pilote sur votre compte testeur (recette ci-dessus), puis « Tous
   les joueurs » une fois 1 à 3 tranchés.

Aucune de ces options ne rend la progression achetable : les récompenses des missions ne s'achètent
pas et ne dépendent ni d'achats ni de publicités. Il n'y a donc pas de pay-to-win.

### 8. Décisions demandées au propriétaire

Les questions 1 à 4 du § 7. Aucune n'empêche la recette en mode Pilote.

### 9. Restant à réaliser

- Activation « Tous les joueurs » après vos décisions (une note dans la carte suffit). **Après lancement.**
- Nouveaux compteurs pour les types indisponibles : blocs cassés à la main, coffres achetés, fragments,
  pioche à charges (#71). Ils apporteraient plus de variété. **Après lancement.**
- Aide IA pour les textes des missions (sur demande). **Après lancement.**

---

## Session du 04/11/2026, soir (DIGORCH) — étape A : catalogue, rotation adaptative simulée, atelier d'icônes

### 1. État réel

**Déployé en production (SHA 6a359bd) — en attente de recette.** Étape A uniquement : outil d'administration et simulateur.

Le jeu n'est **pas** modifié : les joueurs gardent les six missions actuelles, calculées par leur
navigateur (`public/js/dailyMissions.js`, inchangé). Le nouveau catalogue sert à préparer, illustrer
et simuler les missions. Son activation en jeu (étape B) attend vos arbitrages de barème (§ 8),
comme le demande le ticket (« remonte les arbitrages de barème avant activation »).

### 2. Résultat visible

Nouvel onglet **Admin → 🎯 Missions** :

- **Liste d'abord** (aucun formulaire ouvert) : visuel, nom, identifiant et texte d'exemple, type,
  catégorie, objectifs par tranche de profondeur, récompense, poids, état. Recherche, filtres par
  type et par état (actives, archivées, modifiées dans le brouillon). Bandeau permanent : « le jeu
  n'utilise pas encore ce catalogue ».
- **« ＋ Ajouter une mission »** et clic sur une ligne → **fiche** en 6 sections : textes FR/EN/NL/ES
  (avec `{t}` = objectif et `{s}` = pluriel, aides ⓘ), identifiant stable, active/archivée ; visuel
  (emoji de repli, image de l'atelier) ; type, catégorie, poids de tirage, ancienneté min./max. ;
  objectifs par tranche de profondeur (« à partir de X m : 20, 40, 60 », tranches ajoutables) ;
  récompense (pièces par unité, gemmes, seuil des gemmes) ; **aperçu pour un joueur à 20, 100, 250
  et 500 m** (tirable ou non, avec la raison, objectifs possibles et récompense de chacun) et
  comparaison avec la version en vigueur. Boutons : Enregistrer dans le brouillon, **Dupliquer**,
  Annuler les modifications de cette mission, Retirer du brouillon (jamais publiée). Fiches protégées
  contre la perte de saisie (#61).
- **Brouillon → Publier… → versions → Revenir à cette version** et **journal** en ajout seul (comme
  les reliques #64). Une mission publiée ne se supprime pas : elle s'archive.
- **Rotation** : réglages affichés et modifiables dans le brouillon (mode origine/adaptatif, missions
  par jour, au plus N par catégorie, anti-répétition sur N jours avec un poids, rotation par joueur,
  journée de référence pour plafonner les objectifs, changement de jour navigateur ou Bruxelles).
  Bouton « Charger la proposition adaptative dans le brouillon… » (rien n'est publié).
- **Simulateur** (aucune écriture) : source version en vigueur / brouillon / proposition, date de
  départ, nombre de jours, profils Débutant 20 m, Régulier 100 m, Avancé 250 m, Très avancé 500 m.
  Pour chaque journée : les missions, ✓ si atteignables avec l'activité du profil, « déjà hier », et
  les missions écartées avec la raison ; puis taux d'atteinte, nombre de journées différentes,
  reprises de la veille, récompenses si tout est fait, fréquence par mission.
- **Atelier d'icônes** : nouvelle famille « Mission quotidienne », cible stable `mission:<id>`
  (distincte des pictogrammes d'interface #67). Depuis la fiche : « 🎨 Créer / refaire l'image dans
  Icônes » ouvre la fiche de l'atelier avec une consigne préremplie par type (ex. coffre ouvert pour
  « Chercheur de trésors ») ; génération **une par clic** ou téléversement ; « Conserver » place
  l'image dans le brouillon des missions ; « ← Retour à la fiche de la mission ».

Types proposés = **compteurs réellement tenus par le moteur**, chacun documenté (événement suivi,
validation, limite) : casser des blocs, gagner des pièces, ouvrir des coffres **minés**, acheter des
améliorations, trouver des gemmes, descendre de X mètres. Les demandes sans compteur (blocs cassés à
la main seulement, coffres achetés, fragments collectés, pioche à charges #71) sont affichées comme
« non disponibles » avec la raison.

### 3. Fichiers

- `server/missionCatalog.js` (nouveau) : tables `mission_catalog_versions` / `_draft` / `_audit`
  (ajout seul, déclencheurs anti-modification), version 1 = conversion à l'identique relue dans
  `public/js/dailyMissions.js` et `public/js/i18n.js`, validation, brouillon/publication/retour
  arrière, rotation d'origine (même hash et même générateur que le jeu), rotation adaptative,
  estimation d'activité (catalogue de blocs publié), aperçu et simulateur.
- `server/index.js` : 12 routes `/api/admin/missions…` (toutes protégées par `requireAdmin`), init.
- `server/iconStudio.js` : famille `mission`.
- `public/admin/index.html`, `admin.js`, `admin.css` : onglet, fiche, rotation, simulateur, retour
  depuis l'atelier.
- `test/mission-catalog.test.js` (10 tests), `test/e2e/missions-catalog.e2e.js` (essai navigateur).

### 4. SHA, branche et procédure de test

- Branche : `feature/68-missions-quotidiennes` ; SHA sur `develop` : **`6a359bd`** (fusion de `d605b89`).
- `npm test` (tout) ; ciblé : `node --test test/mission-catalog.test.js`.
- Essai navigateur : serveur de test (`PORT=3141 DB_FILE=test-68.sqlite NODE_ENV=test
  ADMIN_SECRET=… node server/index.js`), puis
  `PW=…/playwright-core BASE=http://127.0.0.1:3141 ADMIN=… node test/e2e/missions-catalog.e2e.js`.

### 5. Vérifications effectuées

- **Rotation d'origine identique au jeu** : pour 400 dates consécutives, le catalogue v1 donne
  exactement les mêmes 3 missions, objectifs et récompenses que `DailyMissions._generate` (test).
- Récompenses de la v1 identiques pour chaque objectif ; noms et textes FR/EN/NL/ES identiques.
- Validation (types, bornes, `{t}`, suppression refusée, archivage), brouillon, publication, version
  périmée refusée, retour arrière, tables en ajout seul (tests).
- Rotation adaptative : reproductible ; débutant 20 m sans mission « gemmes » (aucune gemme avant
  35 m) ; avancé 250 m sans « acheter des améliorations » (toutes au maximum) ; objectifs de la bonne
  tranche ; plafond à la journée de référence ; anti-répétition stricte sans reprise de la veille ;
  rotation par joueur différente d'un joueur à l'autre (tests).
- Atelier : cible `mission:open_chests`, image téléversée conservée dans le **brouillon** seulement,
  retour à l'emoji supprime le brouillon redevenu identique (test, sans génération payante).
- Routes : 401 sans session admin, aperçu, simulateur sans écriture (test HTTP, port 3194).
- Essai navigateur (Chromium, ordinateur 1280×900 et smartphone 390×844) : liste, « ＋ Ajouter »
  fermé sans rien créer, fiche + aperçu, atelier sans génération + retour, simulateur débutant/avancé
  sur 2 jours ; aucune erreur JavaScript ; aucune écriture.
- Non vérifié : génération réelle d'une image (payante, non lancée, une par clic si vous la faites).

**Impact données joueurs : aucun.** Trois tables nouvelles (ajout seul), aucune colonne ni ligne
existante modifiée ; sauvegardes et missions en cours intactes.

### 6. Déploiement

- SHA déployé : **`6a359bd`** (`main` avancé en avance rapide depuis `7a5eb04`), le 04/11 à 21:18
  (Bruxelles), par `scripts/deploy.sh` de la release.
- Avant : `npm ci` + `npm test` complet sur le SHA exact : **667/667 réussis** ; copie de la base de
  production démarrée en `NODE_ENV=production` (port 3122) : `/health` et `/api/version` OK, empreintes
  (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques** après démarrage ; seules les tables `mission_catalog_*`
  sont ajoutées (version 1 = origine, aucun brouillon) ; copie supprimée.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261104-211855-pre-deploy-6a359bd.sqlite`.
- Après : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+6a359bd` ; journal
  sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde ; jeu chargé
  dans Chromium (1280×900 et 390×844) sans erreur, missions du jeu inchangées (6 missions d'origine).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 7a5eb04` puis `sudo systemctl restart dig`
  (aucune dépendance modifiée ; les tables ajoutées sont simplement ignorées par l'ancien code).

**Test fonctionnel à faire par le propriétaire (sans rien créer ni publier) :**

1. Admin → **🎯 Missions** : la liste des six missions s'affiche, aucun formulaire ouvert.
2. « ＋ Ajouter une mission » : la fiche vide s'ouvre avec l'aperçu 20/100/250/500 m ; « Fermer ».
3. Cliquer « Gemmologue » : section 6, « Débutant — 20 m » = **non — aucun bloc « gemme » à 20 m** ;
   à 100 m = oui. Fermer sans enregistrer.
4. « Chercheur de trésors » → « 🎨 Créer / refaire l'image dans Icônes » : fiche « Mission
   quotidienne » avec une consigne de coffre ouvert ; ne rien générer (ou une image si vous le
   souhaitez : elle ira seulement dans le brouillon) ; « ← Retour à la fiche de la mission ».
5. Simulateur : source **Proposition adaptative**, 2 jours, Débutant + Avancé → « Simuler ».
   Attendu : objectifs plus élevés à 250 m (ex. « Gagner 100000 pièces »), débutant sans gemmes,
   avancé sans « Acheter des améliorations », journées différentes. Recommencer avec la source
   **Version en vigueur** pour voir le jeu actuel (missions ✗ inatteignables chez le débutant).
6. Vérifier dans « Versions publiées » qu'il n'y a toujours que la version 1 et aucun brouillon.

Classement : **Après lancement** (le jeu actuel fonctionne ; l'adaptation améliore la rétention).

### 7. Choix techniques faits seul

- **Étape A sans activation** : le ticket interdit de modifier missions, récompenses ou rotation en
  production sans votre approbation après simulations ; le catalogue est donc préparé, versionné et
  simulé, mais le jeu ne le lit pas (`isLive() = false`). L'activation est l'étape B.
- **Même modèle que reliques/blocs** (brouillon unique, versions et journal en ajout seul, archivage
  au lieu de suppression) : comportement déjà connu dans le panel.
- **Récompense = pièces par unité d'objectif + gemmes à partir d'un seuil** : seule forme qui
  reproduit exactement les six formules actuelles (ex. coffres : 120 pièces/coffre, +1 💎 dès 4).
- **Rotation reproductible** : graine = date (+ identifiant du joueur si « par joueur »), historique
  des jours précédents pour l'anti-répétition (dégressif : la veille × poids, plus ancien : moins).
- **Journée de référence = 100 blocs** dans la proposition : le rapport #49 mesure 130 à 200 m/h de
  jeu actif (1 bloc = 1 m) ; 100 blocs ≈ 30 à 45 min. Les profils du simulateur : 60, 120, 170 et
  160 blocs/jour.
- **« Acheter des améliorations »** : le compteur du moteur inclut les achats de fragments et les
  relances de bloc ; la rotation adaptative ne compte que les niveaux réellement restants (pioche,
  Chance, Sac, Auto-Dig, fragments) et écarte la mission quand tout est au maximum.
- Aide IA pour les textes : non faite à cette étape (texte uniquement sur demande dans le ticket) ;
  la fiche est entièrement manuelle et traduisible.

### 8. Décisions demandées au propriétaire (avant activation, étape B)

Simulation sur 14 jours (5→18/11), même graine :

| Profil | Jeu actuel : atteignables | Proposition : atteignables | Récompenses si tout fait (actuel → proposition) |
|---|---|---|---|
| Débutant 20 m | 67 % | 100 % | 5 795 💰 + 5 💎 → 8 660 💰 + 0 💎 |
| Régulier 100 m | 86 % | 93 % | 9 295 💰 + 9 💎 → 29 740 💰 + 11 💎 |
| Avancé 250 m | 83 % | 100 % | 10 015 💰 + 9 💎 → 118 360 💰 + 14 💎 |
| Très avancé 500 m | 83 % | 100 % | 10 015 💰 + 9 💎 → 413 360 💰 + 14 💎 |

1. **Barème des objectifs par profondeur** (proposition visible dans le simulateur) : l'accepter tel
   quel, l'ajuster, ou garder les objectifs fixes actuels ? *Recommandation : accepter, les pièces
   en profondeur restant négligeables face aux revenus (≈ 2 M de pièces/jour à 250 m).*
2. **Gemmes des missions** : avec la proposition, un débutant sous 35 m ne gagne plus de gemmes par
   les missions (aujourd'hui « Trouver 2 gemmes » lui est demandé alors qu'il ne peut pas en
   trouver ; « Ouvrir 4 coffres » lui donnait +1 💎). Options : a) accepter ; b) donner +1 💎 aux
   coffres dès 3 ; c) ajouter un bonus « trois missions » (réglage `missionSetBonus` de #49).
   *Recommandation : a) ou c), à trancher avec #49.*
3. **Rotation** : par joueur (recommandé) ou la même pour tous ; changement de jour à minuit
   **Europe/Bruxelles** (recommandé, aligné sur le registre des gemmes) ou à minuit du navigateur.
4. **Activation (étape B)** : une fois 1 à 3 tranchés, autorisez-vous l'étape B — missions calculées
   et réclamées côté serveur (anti double réclamation F5/multi-appareils, historique par joueur),
   catalogue lu par le jeu derrière un drapeau, missions déjà attribuées du jour conservées ?

### 9. Restant à réaliser

- Étape B (après décisions) : attribution et réclamation côté serveur, historique par joueur,
  drapeau d'activation, affichage joueur des images du catalogue. **Après lancement.**
- Nouveaux compteurs pour les types indisponibles (blocs manuels, coffres achetés, fragments,
  pioche à charges #71). **Après lancement.**
- Aide IA pour les textes et variantes (sur demande). **Après lancement.**
