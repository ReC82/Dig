# Ticket #266 — [P1][Minage/Équilibrage] Courbe de PV adoucie et matériaux ×2 au reset du 04/01

- Ticket : https://github.com/ReC82/Dig/issues/266
- Branches : `feature/266-bascule-0401` (cette livraison), `feature/266-minage-profond` (audit et essai)

# Mise à jour du 30/12/2026 (soir) — bascule programmée

## État réel

**Le code est EN LIGNE (`a4b833c`, 30/12/2026 19:34). La nouvelle règle, elle, n'est PAS ENCORE ACTIVE : elle s'active seule au reset du lundi 04/01/2027 à 01:00.** L'essai comparatif reste EN LIGNE — TEST GRATUIT (tous).

Déjà livré : l'audit et l'essai « actuel / proposé » → Cette session : la vraie règle, prête et programmée pour le reset.

**Date d'effet : lundi 04/01/2027 à 01:00 (Bruxelles).** D'ici là, la mine ne change pas. Tes décisions A / oui / prochaine saison sont appliquées telles quelles.

## Ce qui change au reset

- **PV** : écart resserré et pente de 0,08 après 250 m, pour tous les matériaux. Rien ne change avant 100 m.
- **Matériaux** : chaque bloc de pierre, grès, granite, charbon ou fer donne 2 unités dès 250 m. Le Rendement de la Forge et les monuments s'ajoutent ensuite (exemple : 2 + 0,3).
- **Pas touché** : tirage des blocs, Chance, gemmes, œufs, pièces par bloc, lots de coffres (#274), classement passé.

**Ton exemple du 30/12** (charbon à 762 m, 16 618 PV) : la même résistance donnera 5 794 PV. À 24,56 dégâts : 677 → 236 coups. À 29,56 : 563 → 197.

À la main seule, sans Auto-Dig, Rage ni relique :

| Profondeur | Dégâts | Coups avant : médiane / P90 / pire | Coups après : médiane / P90 / pire | Pire bloc à 5,5 coups/s |
|---|---|---|---|---|
| 762 m | 9 (débutant) | 288 / 975 / 3 591 | 306 / 499 / 840 | 653 s → 153 s |
| 762 m | 24,56 | 106 / 358 / 1 316 | 113 / 183 / 308 | 239 s → 56 s |
| 762 m | 29,56 | 88 / 297 / 1 094 | 94 / 152 / 256 | 199 s → 47 s |
| 1 000 m | 24,56 | 138 / 468 / 1 723 | 144 / 234 / 395 | 313 s → 72 s |
| 1 500 m | 24,56 | 207 / 700 / 2 578 | 207 / 337 / 568 | 469 s → 103 s |
| 2 000 m | 24,56 | 275 / 932 / 3 433 | 270 / 440 / 741 | 624 s → 135 s |

Le bloc médian demande quelques coups de plus jusque vers 1 500 m : ce sont les blocs interminables qui disparaissent, pas la difficulté.

## Matériaux et pièces attendus (simulation)

Par heure à la main, joueur expérimenté (24,56 dégâts, Chance 12, Rendement niveau 3), lots de coffres compris :

| Profondeur | Blocs | Pierre | Charbon | Pièces de base (milliers) |
|---|---|---|---|---|
| 250 m | 507 → 508 | 390 → 509 | 142 → 186 | 790 → 791 |
| 500 m | 233 → 278 | 159 → 248 | 58 → 91 | 1 047 → 1 248 |
| 762 m | 149 → 190 | 100 → 166 | 36 → 61 | 1 436 → 1 835 |
| 1 000 m | 112 → 149 | 75 → 129 | 27 → 47 | 1 638 → 2 172 |

Débutant (pioche 9) à 500 m : pierre 31 → 53, charbon 12 → 21.

Par saison complète (12 joueurs simulés par case, médianes, sans Forge) :

| Joueur | Profondeur | Pièces (M) | Pierre | Charbon |
|---|---|---|---|---|
| Débutant, 1re saison | 310 → 314 | 1,2 → 1,3 | 204 → 220 | 81 → 86 |
| Régulier, 1re saison | 990 → 1 097 | 44,7 → 56,4 | 628 → 869 | 257 → 352 |
| Régulier, 6e saison | 1 497 → 1 885 | 269 → 487 | 1 047 → 1 585 | 422 → 637 |

**Attention aux pièces** : un joueur régulier en 6e saison en gagnerait environ 80 % de plus. Cela aggrave l'excès que tu as constaté. Comme demandé, #266 ne touche pas aux gains ; les débouchés relèvent de #276, à livrer de préférence avant ou peu après le 04/01.

## Fonctionnement

- La règle dépend de la **date de début de la saison** (`server/miningRules.js`). Tout le monde change au même reset et repart de 1 m, là où les deux courbes sont identiques. Le panel refuse un réglage qui toucherait la saison en cours.
- Une seule formule (`public/js/miningCurve.js`) sert au jeu et à l'anti-triche. Un bloc déjà commencé garde ses PV.
- Le deuxième matériau est compté par le serveur, avec la profondeur qu'il a lui-même retenue. Une sauvegarde rejouée ne donne rien de plus.
- Une ancienne page jamais rechargée garde les anciens PV jusqu'au rechargement, sans être pénalisée, et reçoit quand même les 2 matériaux.

**Choix faits seul**
- Les 2 unités valent pour tout bloc cassé dès 250 m, donc aussi par bombe, rune ou Auto-Dig, même hors ligne : c'est la récolte de base du bloc. Les bonus Forge et monuments restent réservés au minage à la main.
- L'essai comparatif reste ouvert ; après le 04/01, ses colonnes s'appelleront « Avant » et « Maintenant ».

## Vérifications

- **Tests locaux** : profil CRITIQUE, suite complète, 376/376 fichiers, 2997/2997 verts en 20 min 09 s (arbre `8f41ef8bd24a`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : branche `e9d257f` [success](https://github.com/ReC82/Dig/actions/runs/52810144398) · dates simulées 04/01 et 11/01 [success](https://github.com/ReC82/Dig/actions/runs/52810142058) · develop `a4b833c` [success](https://github.com/ReC82/Dig/actions/runs/52813743993) · main `a4b833c` [success](https://github.com/ReC82/Dig/actions/runs/52814272332).
- Le premier commit de la branche avait échoué sur GitHub ([CI](https://github.com/ReC82/Dig/actions/runs/52808628962), [dates simulées](https://github.com/ReC82/Dig/actions/runs/52808626783)) : la fiche du bloc plantait quand elle était chargée seule. Corrigé avant l'intégration.
- **Version servie** : `1.0.0+a4b833c`, les deux domaines répondent en 200.

**Couvert par les tests** : reset simulé le 04/01 à 00:00:30 UTC · retour arrière le 11/01 · PV identiques jeu/serveur de 1 à 3 000 m · parties honnêtes de 70 min au-delà de 250 m sans aucun mètre perdu (page à jour, ancienne page, page qui apprend la règle en cours de partie) · passage exact à 250 m · addition avec le Rendement · Auto-Dig hors ligne.

**Joué dans Chromium** (serveur de test, 320 FR et PC EN) : page restée ouverte pendant le changement de saison, 5 blocs cassés à 300 m, 10 pierres reçues, bloc identique après rechargement, aucun signal anti-triche.

**Non vérifié** : vrai téléphone ; effet réel sur les joueurs, mesurable seulement après le 04/01.

## Déploiement et retour arrière

- **En ligne** : `a4b833c` depuis le 30/12 19:34 (avant : `c324866`). Sauvegarde vérifiée : `dig-20261230-193434-pre-deploy-a4b833c.sqlite`.
- **Données** : essai préalable sur une copie de la base, puis production : comptes, parties, classements, saisons, ligues et suivi des clics identiques avant et après. Base saine, aucune erreur au démarrage.
- **Réglages lus en production** : `mining_curve_from` = `2027-01-04`, `mining_curve_until` = `jamais`. La saison 53 en cours garde l'ancienne règle.

- **Annuler avant le 04/01** : Config → Saisons et ligues → « première saison adoucie » = `jamais`, puis archiver l'annonce programmée dans 📰 Actualités.
- **Revenir en arrière après** : même écran → « retour à l'ancienne règle » = date du lundi suivant (ex. `2027-01-11`). Effet à ce reset, sans redéploiement.
- Ne pas remettre l'ancien code pendant une saison adoucie : les PV changeraient en pleine saison.

## À essayer par le propriétaire

1. **Dans le vrai jeu, à partir du lundi 04/01 à 01:00** : creuse normalement. Dès 250 m, touche la barre du bloc sur une Pierre ou un Charbon : la fiche indique 2 par bloc (plus tes bonus), et le stock monte d'autant dans l'Inventaire.
2. **Facultatif, dès maintenant (2 min)** : Paramètres → Bêta → Essais rapides → Minage profond. Le côté « Proposé » est exactement la règle du 04/01.

## Suivi après la bascule

`node tools/balance/deep-mining-266-watch.js --db <base>` compare les dernières saisons, sans nom. Référence S53 en cours : 2 joueurs actifs, 319 blocs/h à la main dès 250 m (moins de 3 joueurs), 575 matériaux de base minés, dont 273 pierres et 122 charbons au total, aucun signal PV. À relancer vers le 06/01 et le 11/01 : aucune session n'est programmée automatiquement pour cela. Avec si peu de joueurs, ces chiffres donneront une tendance, pas une preuve.

## Divers

- **API IA** : aucun appel IA.
- **Recette UX** : aucun nouvel écran. Une ligne existante de la fiche du bloc affiche la récolte à jour ; capture 320 revue, rien de coupé. U13 et U14 sans objet.
- **Changelog joueur** : `2027-01-04-minage-profond` (nouveauté majeure), programmée le 04/01 à 01:05. **Bientôt** : annonce `minage-profond` ajoutée, archivée automatiquement par cette nouveauté.
- **Drapeaux** : aucun changé. Réglages : `mining_curve_from` absent → `2027-01-04` ; `mining_curve_until` = `jamais`.
- **Décisions demandées** : aucune décision utilisateur nécessaire.
- Classement : **Après lancement**.

## Nettoyage

**Nettoyage fin de ticket #266** : 3 élément(s) supprimé(s) (360.2 Mo) · libre 18.51 Go → 18.86 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-266-1MdswP (928 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-266/server/data/test-trial-hub-269-4085375.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-a4b833c (358.4 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-266 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après la publication de ce rapport.

---

# Session du 30/12/2026 (nuit) — audit et essai

- Ticket : https://github.com/ReC82/Dig/issues/266
- Branche : `feature/266-minage-profond`

## 1. État réel

**EN LIGNE — TEST GRATUIT (tous), SHA servi `58d5122` (30/12/2026 05:44). Changement réel des PV : NON EN LIGNE, décision attendue.**

Déjà livré : rien sur ce sujet → Cette session : audit sur les vraies parties, simulations, et essai « actuel / proposé » dans Paramètres → Bêta. **La vraie mine n'a pas changé** : ni PV, ni butin, ni classement.

## 2. Réponse courte

1. **Les légendaires ne sont pas plus rares par bloc.** Sur tes trois dernières saisons : 57 légendaires sur 2 195 blocs, soit 2,6 %. Le catalogue prévoit 2,4 à 2,6 %. Aucune régression trouvée, donc aucun correctif.
2. **Ils sont plus rares par heure**, car chaque bloc demande plus de coups en descendant. À équipement égal, le calcul donne environ 14 légendaires par heure à 250 m et 6 à 500 m.
3. **Les PV d'une Pierre varient beaucoup trop.** À 530 m, une même Pierre peut avoir de 194 à 22 568 PV : la résistance est tirée sans regarder le matériau (#32).
4. **Proposition** : resserrer cet écart, adoucir la montée des PV après 250 m, et donner 2 matériaux de base par bloc dès 250 m. À décider après l'essai.

## 3. Audit des données réelles (lecture seule)

Outil : `node tools/balance/deep-mining-266-audit.js --db <base> --backups <dossier>` (218 copies de la base, du 16 au 30/12 ; sortie sans nom ni identifiant).

**Catalogue publié.** Poids, PV, raretés et profondeurs des blocs tirables sont identiques de la v3 (30/10) à la v8 (28/12). Les versions 4 à 8 n'ont changé que des images et ajouté les blocs festifs, hors tirage ordinaire. #177, #225 et le reset du 28/12 n'ont donc rien changé au tirage.

| Compte propriétaire | Blocs cassés | Légendaires | Observé | IC 95 % | Attendu |
|---|---|---|---|---|---|
| S51 | 654 | 16 | 2,45 % | 1,4–4,0 % | 2,56–2,63 % |
| S52 | 879 | 27 | 3,07 % | 2,0–4,5 % | 2,51–2,69 % |
| S53 (en cours) | 662 | 14 | 2,11 % | 1,2–3,5 % | 2,32–2,40 % |
| Avant le 26/12 (#177) | 1 420 | 40 | 2,82 % | 2,0–3,8 % | 2,44–2,58 % |
| Depuis le 26/12 | 775 | 17 | 2,19 % | 1,3–3,5 % | 2,52–2,59 % |

La S53 est un peu sous la moyenne et la S52 un peu au-dessus : c'est compatible avec le hasard, mais l'échantillon ne permettrait pas de voir un petit écart. Les autres joueurs réunis : 2 légendaires sur 269 blocs, trop peu pour conclure.

**Rythme réel du compte propriétaire** (échantillons de sauvegarde, minutes avec des clics) :

| Profondeur | S52 : blocs/h · clics/bloc | S53 : blocs/h · clics/bloc |
|---|---|---|
| 0–99 m | 1 379 · 9 | 1 402 · 9 |
| 100–249 m | 696 · 30 | 609 · 27 |
| 250–349 m | 565 · 48 | 476 · 38 |
| 350–499 m | 335 · 61 | 342 · 62 |
| 500–699 m | 224 · 69 | 293 · 75 |

Contrôles du code : les œufs sont tirés après la destruction et n'influencent pas le bloc ; seul un bloc festif peut remplacer le tirage ; une rune change l'apparence, pas la nature comptée. La Chance garde son effet (+10 % de poids par niveau).

**Légendaires par bloc tiré** (100 000 tirages du vrai jeu par case, IC 95 % ; valeur exacte entre parenthèses) :

| Profondeur | Chance 0 | Chance 6 | Chance 12 | Chance 12 + Lentille 2 | Chance 12 + Lentille 5 |
|---|---|---|---|---|---|
| 100 m | 0,98 ± 0,06 % (1,02) | 1,43 ± 0,07 % (1,52) | 1,89 ± 0,08 % (1,96) | 2,15 ± 0,09 % (2,23) | 2,73 ± 0,10 % (2,76) |
| 250 m | 1,35 ± 0,07 % (1,32) | 2,04 ± 0,09 % (1,98) | 2,60 ± 0,10 % (2,58) | 2,99 ± 0,11 % (2,93) | 3,72 ± 0,12 % (3,65) |
| 350 m | 1,25 ± 0,07 % (1,27) | 1,85 ± 0,08 % (1,87) | 2,42 ± 0,10 % (2,38) | 2,71 ± 0,10 % (2,68) | 3,28 ± 0,11 % (3,27) |
| 500 m | 1,25 ± 0,07 % (1,24) | 1,82 ± 0,08 % (1,81) | 2,34 ± 0,09 % (2,29) | 2,66 ± 0,10 % (2,57) | 3,21 ± 0,11 % (3,10) |
| 530 m | 1,26 ± 0,07 % (1,23) | 1,77 ± 0,08 % (1,79) | 2,35 ± 0,09 % (2,26) | 2,53 ± 0,10 % (2,53) | 3,09 ± 0,11 % (3,04) |
| 700 m | 1,68 ± 0,08 % (1,63) | 2,37 ± 0,09 % (2,37) | 3,03 ± 0,11 % (2,99) | 3,37 ± 0,11 % (3,34) | 4,06 ± 0,12 % (4,01) |
| 900 m | 1,87 ± 0,08 % (1,87) | 2,73 ± 0,10 % (2,72) | 3,42 ± 0,11 % (3,42) | 3,87 ± 0,12 % (3,82) | 4,54 ± 0,13 % (4,59) |
| 1200 m | 1,87 ± 0,08 % (1,87) | 2,73 ± 0,10 % (2,72) | 3,42 ± 0,11 % (3,42) | 3,87 ± 0,12 % (3,82) | 4,54 ± 0,13 % (4,59) |
| 2000 m | 1,87 ± 0,08 % (1,87) | 2,73 ± 0,10 % (2,72) | 3,42 ± 0,11 % (3,42) | 3,87 ± 0,12 % (3,82) | 4,54 ± 0,13 % (4,59) |

Sans Chance, on retrouve les chiffres de #177 : 1,32 % à 250 m, 1,24 % à 500 m, 1,63 % à 700 m, 1,87 % à 900 m.

## 4. PV et coups par bloc

Les chiffres valent pour **tous** les matériaux, puisque la résistance ne dépend pas du matériau. PV sans relique ; coups pour un ancien joueur (23,58 dégâts, relique −10 % de PV, Auto-Dig 8/s).

**Actuel**

| Profondeur | Min | P10 | Médiane | P90 | P99 | Max | Coups médiane / P90 / max |
|---|---|---|---|---|---|---|---|
| 20 m | 10 | 20 | 40 | 92 | 181 | 181 | 2 / 4 / 7 |
| 100 m | 39 | 155 | 258 | 709 | 2 576 | 2 576 | 10 / 26 / 93 |
| 250 m | 93 | 371 | 618 | 1 853 | 6 176 | 10 808 | 23 / 67 / 389 |
| 350 m | 129 | 515 | 1 201 | 3 860 | 8 576 | 15 008 | 44 / 139 / 540 |
| 500 m | 183 | 731 | 1 705 | 5 480 | 12 176 | 21 308 | 62 / 198 / 767 |
| 530 m | 194 | 774 | 1 806 | 5 804 | 12 896 | 22 568 | 65 / 209 / 812 |
| 700 m | 255 | 1 019 | 2 377 | 8 064 | 16 976 | 29 708 | 86 / 290 / 1 069 |
| 900 m | 327 | 1 307 | 3 049 | 10 344 | 23 954 | 38 108 | 110 / 372 / 1 371 |
| 1200 m | 435 | 1 739 | 4 057 | 13 764 | 31 874 | 50 708 | 146 / 495 / 1 824 |
| 2000 m | 723 | 2 891 | 6 745 | 22 884 | 52 994 | 84 308 | 243 / 823 / 3 031 |

**Proposé (A 0,08)**

| Profondeur | Min | P10 | Médiane | P90 | P99 | Max | Coups médiane / P90 / max |
|---|---|---|---|---|---|---|---|
| 20 m | 10 | 20 | 40 | 92 | 181 | 181 | 2 / 4 / 7 |
| 100 m | 39 | 155 | 258 | 709 | 2 576 | 2 576 | 10 / 26 / 93 |
| 250 m | 430 | 749 | 919 | 1 425 | 2 306 | 2 885 | 34 / 52 / 104 |
| 350 m | 573 | 997 | 1 400 | 2 233 | 3 072 | 3 843 | 51 / 81 / 139 |
| 500 m | 773 | 1 345 | 1 887 | 3 010 | 4 142 | 5 182 | 68 / 109 / 187 |
| 530 m | 825 | 1 436 | 2 015 | 3 213 | 4 422 | 5 532 | 73 / 116 / 199 |
| 700 m | 1 049 | 1 826 | 2 563 | 4 178 | 5 626 | 7 038 | 93 / 151 / 254 |
| 900 m | 1 316 | 2 290 | 3 214 | 5 239 | 7 330 | 8 826 | 116 / 189 / 318 |
| 1200 m | 1 696 | 2 953 | 4 144 | 6 756 | 9 452 | 11 382 | 149 / 243 / 410 |
| 2000 m | 2 712 | 4 721 | 6 626 | 10 801 | 15 112 | 18 197 | 239 / 389 / 655 |

« Proposé » = pente 0,08 après 250 m et écart resserré. La moyenne des PV à une profondeur donnée ne bouge pas avec le seul resserrement ; seule la pente la fait baisser. Rien ne change avant 100 m.

**À savoir** : on échange les extrêmes contre de la régularité. À 530 m, le bloc médian demande un peu plus de coups (65 → 73) et les blocs très faciles disparaissent ; le P90 passe de 209 à 116 coups et le pire bloc de 812 à 199.

## 5. Scénarios comparés

- **A** : résistance resserrée autour de sa moyenne, toujours tirée sans Chance ni matériau ; pente de 0,08, 0,06 ou 0,04 après 250 m (0,12 aujourd'hui).
- **B** : plafond de résistance pour les matériaux courants. Écarté : à Chance 12, la descente devient 6 à 8 % plus lente qu'à Chance 0 au-delà de 350 m. C'est l'erreur corrigée par #32.

Mètres par heure active, à équipement figé :

**Casual (pioche 9)**

| Scénario | 100 m | 250 m | 350 m | 500 m | 530 m | 700 m | 900 m | 1200 m | 2000 m |
|---|---|---|---|---|---|---|---|---|---|
| Actuel | 339 | 127 | 84 | 57 | 53 | 39 | 30 | 23 | 14 |
| Pente 0,04 seule | 339 | 127 | 104 | 85 | 80 | 68 | 58 | 48 | 33 |
| Écart resserré seul | 339 | 127 | 85 | 57 | 53 | 39 | 30 | 23 | 14 |
| A 0,08 | 339 | 127 | 93 | 68 | 63 | 50 | 40 | 31 | 19 |
| A 0,06 | 339 | 127 | 98 | 76 | 71 | 57 | 47 | 37 | 24 |
| A 0,04 | 339 | 127 | 103 | 85 | 80 | 68 | 58 | 48 | 33 |
| B plafond + 0,06 | 336 | 125 | 95 | 73 | 68 | 55 | 45 | 36 | 23 |

**Pioche max, 1re saison**

| Scénario | 100 m | 250 m | 350 m | 500 m | 530 m | 700 m | 900 m | 1200 m | 2000 m |
|---|---|---|---|---|---|---|---|---|---|
| Actuel | 747 | 290 | 194 | 132 | 121 | 91 | 70 | 53 | 32 |
| Pente 0,04 seule | 747 | 290 | 237 | 195 | 184 | 156 | 133 | 110 | 75 |
| Écart resserré seul | 747 | 290 | 194 | 132 | 121 | 91 | 70 | 53 | 32 |
| A 0,08 | 747 | 290 | 214 | 157 | 146 | 115 | 92 | 71 | 45 |
| A 0,06 | 747 | 290 | 225 | 174 | 163 | 133 | 108 | 86 | 56 |
| A 0,04 | 747 | 290 | 237 | 195 | 184 | 157 | 133 | 110 | 75 |
| B plafond + 0,06 | 726 | 276 | 210 | 161 | 150 | 121 | 99 | 79 | 51 |

**Ancien (23,6 dégâts)**

| Scénario | 100 m | 250 m | 350 m | 500 m | 530 m | 700 m | 900 m | 1200 m | 2000 m |
|---|---|---|---|---|---|---|---|---|---|
| Actuel | 1 222 | 486 | 330 | 225 | 207 | 156 | 120 | 91 | 55 |
| Pente 0,04 seule | 1 222 | 486 | 400 | 331 | 313 | 266 | 227 | 188 | 130 |
| Écart resserré seul | 1 222 | 489 | 330 | 225 | 208 | 156 | 120 | 91 | 55 |
| A 0,08 | 1 222 | 489 | 364 | 268 | 250 | 197 | 157 | 122 | 77 |
| A 0,06 | 1 222 | 489 | 381 | 296 | 278 | 227 | 185 | 148 | 97 |
| A 0,04 | 1 222 | 489 | 400 | 332 | 314 | 267 | 227 | 188 | 130 |
| B plafond + 0,06 | 1 166 | 458 | 352 | 268 | 250 | 202 | 166 | 132 | 86 |

**Par heure active, ancien joueur** — légendaires · pièces de base (milliers) · matériaux de base (1 par bloc → 2 par bloc dès 250 m) :

| Scénario | 250 m | 500 m | 700 m | 900 m |
|---|---|---|---|---|
| Actuel | 14,3 · 845 · 302 → 604 | 5,8 · 1 120 · 122 → 245 | 5,2 · 1 533 · 83 → 165 | 4,6 · 1 752 · 63 → 127 |
| Écart resserré seul | 14,4 · 850 · 304 → 607 | 5,8 · 1 121 · 123 → 245 | 5,2 · 1 532 · 82 → 165 | 4,6 · 1 751 · 63 → 127 |
| A 0,08 | 14,4 · 850 · 304 → 607 | 6,9 · 1 333 · 146 → 291 | 6,6 · 1 936 · 104 → 208 | 6,0 · 2 291 · 83 → 166 |
| A 0,06 | 14,4 · 850 · 304 → 607 | 7,6 · 1 473 · 161 → 322 | 7,6 · 2 230 · 120 → 240 | 7,1 · 2 703 · 98 → 196 |
| A 0,04 | 14,4 · 850 · 304 → 607 | 8,5 · 1 651 · 180 → 361 | 8,9 · 2 628 · 142 → 283 | 8,7 · 3 307 · 120 → 239 |

Saison complète de 7 jours (60 joueurs simulés par case, médiane et P10–P90) :

**Casual (30 min/j) — première saison**

| Scénario | Profondeur | Écart | Pièces (M) | Gemmes | Légendaires |
|---|---|---|---|---|---|
| Actuel | 660 (637–684) | +0 % | 13,4 | 46 | 12 |
| Écart resserré seul | 654 (639–670) | -1 % | 13,3 | 46 | 12 |
| A 0,08 | 704 (683–722) | +7 % | 15,9 | 48 | 15 |
| A 0,06 | 738 (720–758) | +12 % | 17,9 | 51 | 16 |
| A 0,04 | 787 (761–805) | +19 % | 21,0 | 54 | 17 |

**Casual (30 min/j) — 6e saison (reliques gardées)**

| Scénario | Profondeur | Écart | Pièces (M) | Gemmes | Légendaires |
|---|---|---|---|---|---|
| Actuel | 899 (867–918) | +0 % | 54,6 | 67 | 26 |
| Écart resserré seul | 891 (860–909) | -1 % | 53,8 | 65 | 26 |
| A 0,08 | 1 000 (977–1 057) | +11 % | 74,9 | 73 | 29 |
| A 0,06 | 1 087 (1 050–1 151) | +21 % | 98,8 | 78 | 34 |
| A 0,04 | 1 247 (1 169–1 276) | +39 % | 136,8 | 90 | 40 |

**Régulier (1 h/j, 7 j/7, bonus pub) — première saison**

| Scénario | Profondeur | Écart | Pièces (M) | Gemmes | Légendaires |
|---|---|---|---|---|---|
| Actuel | 990 (952–1 021) | +0 % | 45,6 | 65 | 24 |
| Écart resserré seul | 983 (965–999) | -1 % | 44,3 | 66 | 24 |
| A 0,08 | 1 096 (1 075–1 115) | +11 % | 59,2 | 71 | 28 |
| A 0,06 | 1 182 (1 166–1 206) | +19 % | 70,1 | 75 | 32 |
| A 0,04 | 1 314 (1 285–1 351) | +33 % | 93,1 | 81 | 36 |

**Régulier (1 h/j, 7 j/7, bonus pub) — 6e saison (reliques gardées)**

| Scénario | Profondeur | Écart | Pièces (M) | Gemmes | Légendaires |
|---|---|---|---|---|---|
| Actuel | 1 476 (1 419–1 560) | +0 % | 269,4 | 109 | 53 |
| Écart resserré seul | 1 498 (1 422–1 556) | +1 % | 277,9 | 110 | 55 |
| A 0,08 | 1 864 (1 751–2 001) | +26 % | 480,9 | 141 | 73 |
| A 0,06 | 2 186 (2 032–2 253) | +48 % | 689,6 | 166 | 87 |
| A 0,04 | 2 577 (2 557–2 598) | +75 % | 1 007,0 | 195 | 107 |

**Assidu (3 h/j + 4 h onglet ouvert) — première saison**

| Scénario | Profondeur | Écart | Pièces (M) | Gemmes | Légendaires |
|---|---|---|---|---|---|
| Actuel | 2 028 (1 960–2 088) | +0 % | 232,3 | 120 | 61 |
| Écart resserré seul | 2 002 (1 951–2 064) | -1 % | 219,5 | 120 | 61 |
| A 0,08 | 2 380 (2 319–2 437) | +17 % | 333,4 | 139 | 73 |
| A 0,06 | 2 684 (2 614–2 760) | +32 % | 438,6 | 157 | 85 |
| A 0,04 | 3 182 (3 077–3 248) | +57 % | 663,9 | 185 | 105 |

**Automatique (15 min/j + 8 h onglet) — première saison**

| Scénario | Profondeur | Écart | Pièces (M) | Gemmes | Légendaires |
|---|---|---|---|---|---|
| Actuel | 695 (666–718) | +0 % | 13,6 | 49 | 15 |
| Écart resserré seul | 683 (660–700) | -2 % | 12,7 | 48 | 14 |
| A 0,08 | 740 (713–761) | +6 % | 15,9 | 51 | 16 |
| A 0,06 | 777 (747–798) | +12 % | 17,4 | 53 | 16 |
| A 0,04 | 826 (791–853) | +19 % | 19,6 | 57 | 18 |

Lecture :
- Le resserrement seul ne change ni la progression ni l'économie. C'est le changement le moins risqué.
- La pente profite surtout aux gros joueurs : avec 0,04, un régulier en 6e saison gagne presque 4 fois plus de pièces. C'est trop.
- Avec 0,08, un nouveau joueur casual descend de 7 % de plus et un régulier en 6e saison de 26 % de plus.
- Gemmes et légendaires montent parce qu'on casse plus de blocs ; aucune chance n'est modifiée. Les œufs fossiles (10 % sur un légendaire éligible) suivent les légendaires par heure, dans les quotas actuels.
- Chaque point de dégât garde sa valeur : les PV ne dépendent jamais de la puissance du joueur.

**Limites** : rythme de clic constant ; bombes, potions, runes et bonus de monuments hors modèle. La Rage détruit les blocs sans dépendre des PV : elle n'est pas affectée. Les stocks de matériaux sont estimés par heure, pas sur une saison entière.

## 6. L'essai en ligne

**Paramètres → Bêta → ⛏ Comparer le minage profond (2 min)**, pour tous les inscrits, même sans village.

- 250, 530 ou 900 m ; pioche prêtée de première saison (15 dégâts) ou d'ancien joueur (23,5).
- La même suite de blocs, 40 s avec les PV actuels puis 40 s avec les PV proposés.
- Résultat : blocs cassés, coups par bloc, matériaux, et détail bloc par bloc.
- Le côté « Actuel » donne exactement les blocs et PV du vrai jeu (testé). Le serveur refuse un résultat impossible.
- Aucun bloc, matériau, œuf, statistique ni classement réels.

Fichiers : `server/miningCurve.js` (courbe, non branchée), `server/miningTrial.js`, `public/js/miningTrial.js`, `tools/balance/deep-mining-266-audit.js`, `tools/balance/deep-mining-266-sim.js`, drapeau `mining_trial` (mode test, bascule en réel verrouillée).

## 7. Vérifications

- **Tests locaux** : profil CRITIQUE, 363/363 fichiers, 2885/2885 verts en 20 min 19 s (arbre `a28b9f82c305`) ; preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : branche `e54aac6` : success (https://github.com/ReC82/Dig/actions/runs/52678519044). Puis `58d5122` :
  - main · 58d5122 · push · success · https://github.com/ReC82/Dig/actions/runs/52681248820
  - develop · 58d5122 · push · success · https://github.com/ReC82/Dig/actions/runs/52681206433
- **Version servie** : `1.0.0+58d5122` sur les deux domaines.
- **Vérifié automatiquement** (`test/deep-mining-266.test.js`, 7 tests) : moyenne conservée, aucun saut, Chance neutre, vraie mine non branchée, côté « Actuel » identique au jeu, base entière inchangée après un essai (compte standard et `lody`).
- **Recette accélérée jouée** dans Chromium (serveur de test) : 320 FR, 390 NL et PC EN, 81 à 82 s par parcours, partie réelle inchangée.
- **Non vérifié** : vrai téléphone ; essai joué sur le site en ligne (seuls le fichier et l'accès fermé aux invités y ont été contrôlés).

**À rejouer** : `node --test test/deep-mining-266.test.js` · `node tools/balance/deep-mining-266-sim.js --runs 60`.

## 8. Déploiement

- `d22f4cc` → `58d5122`, sans `npm ci`. Sauvegarde vérifiée : `dig-20261230-054426-pre-deploy-58d5122.sqlite`.
- Copie de la base démarrée avant la mise en ligne : empreintes des 6 tables joueurs identiques. Après la mise en ligne : identiques à la sauvegarde, `quick_check` ok, aucune erreur au journal.
- **Retour arrière** : couper `mining_trial` dans le panel suffit. Pour le code : `git -C /home/ubuntu/Dig reset --keep d22f4cc`, puis `sudo systemctl restart dig`.

## 9. Essai à faire par le propriétaire (2 minutes)

1. Paramètres → Bêta → ⛏ Comparer le minage profond.
2. Garde 530 m et « Ancien · 23,5 », puis touche **Creuser 40 s** côté Actuel et frappe le bloc.
3. Fais de même côté Proposé.
4. Compare « Coups par bloc », puis ouvre « Bloc par bloc ». Attendu : plus de bloc interminable côté Proposé, sans que tout casse trop vite.

Un essai aussi court ne prouve rien sur la fréquence des légendaires : seuls les tableaux ci-dessus le font.

## 10. Choix faits seul

- Pente 0,08 plutôt que 0,04 (l'exemple du ticket) : tu demandais de ne pas rendre le minage trop facile, et 0,04 fait exploser les gains des gros joueurs.
- Matériaux ×2 dès 250 m, sans palier ×3 : à 500 m, cela rend environ le rendement horaire de 250 m aujourd'hui (291 contre 302). Pierre, grès, granite, charbon et fer seulement.
- Pas d'annonce « Bientôt » : la bascule n'est pas décidée.
- Pistes hors MVP : les « filons de récolte » semblent peu utiles si le ×2 est retenu ; à revoir après la bascule. Après une collection 7/7, préférer des défis facultatifs. Rien n'a été développé.

## 11. Décisions demandées au propriétaire

1. **PV en profondeur** : (a) écart resserré + pente 0,08, **recommandé** ; (b) écart resserré seul ; (c) ne rien changer.
2. **Matériaux de base ×2 dès 250 m** : oui, **recommandé**, ou non.
3. **Date** : au début d'une saison pour garder un classement équitable. Le prochain reset est le lundi 04/01/2027 à 01:00 (Bruxelles) ; **recommandé** si tu réponds avant le week-end, sinon le 11/01.

## 12. Reste à faire après la décision

Brancher la courbe à la fois dans le jeu et dans le contrôle anti-triche (`server/blockHp.js`, budget de dégâts), activer à une date de saison, garder les PV du bloc déjà commencé, et additionner le ×2 avec le Rendement de la Forge (#204) et les monuments (#210) dans `server/yield.js`. Retour arrière prévu : remettre l'ancienne courbe au changement de saison.

Classement : **Après lancement**.

## API IA · Recette UX · Annonces

- **API IA** : aucun appel IA.
- **Recette UX** : captures 320 / 390 / PC revues par contrôle automatique (débordement, texte coupé, boutons d'au moins 44 px), et à l'œil en 320 et 390. Action visible sans défiler, une phrase d'essai, détails repliés. U13 tenu (images de blocs existantes), U14 tenu (réaction au coup, mouvement réduit respecté).
- **Changelog joueur** : `2026-12-30-essai-minage-profond` (nouveauté mineure). **Bientôt** : aucune annonce, bascule non décidée.
- **Drapeaux** : `mining_trial` absent → test gratuit. Aucun autre drapeau changé.

## Nettoyage de fin de ticket

**Nettoyage fin de ticket #266** : 2 élément(s) supprimé(s) (354.0 Mo) · libre 19.41 Go → 19.76 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-266-b8o2nJ (1.2 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-266 (352.8 Mo)
- supprimé aussi : worktree de release `release-58d5122`
