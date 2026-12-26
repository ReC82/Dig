# #134 — barèmes accessibles : simulation (2026-12-26, 60 joueurs simulés par profil)

## 1. Garde-fous anti-boucle

| Barème | Violations |
|---|---|
| Actuel | invendable (revente > plafond du jour) : fer_meteorique ; invendable (revente > plafond du jour) : cristal_ancien ; achat non croissant : rang 6 ; revente non croissant : rang 6 |
| A — accessible | aucune |
| B — prudent | aucune |
| Recommandé (A, bombes B) | aucune |

Prix des matériaux (achat / revente, pièces) :

| Matériau | Actuel | A — accessible | B — prudent |
|---|---|---|---|
| terre meuble | 450 / 180 | 200 / 100 | 300 / 120 |
| argile | 500 / 200 | 250 / 125 | 400 / 160 |
| pierre | 1 000 / 400 | 600 / 300 | 800 / 320 |
| grès | 1 300 / 520 | 750 / 375 | 1 000 / 400 |
| granite | 2 500 / 1 000 | 1 200 / 600 | 1 700 / 680 |
| charbon | 3 100 / 1 240 | 1 500 / 750 | 2 200 / 880 |
| obsidienne | 2 500 / 1 000 | 2 000 / 1 000 | 2 400 / 960 |
| minerai de fer | 4 700 / 1 880 | 2 500 / 1 250 | 3 500 / 1 400 |
| quartz | 5 600 / 2 240 | 3 000 / 1 500 | 4 200 / 1 680 |
| minerai d'or | 14 000 / 5 600 | 7 500 / 3 000 | 10 000 / 4 000 |
| minerai d'argent | 15 000 / 6 000 | 10 000 / 4 000 | 13 000 / 5 200 |
| minerai de platine | 15 000 / 6 000 | 15 000 / 6 000 | 15 000 / 6 000 |
| rubis | 51 000 / 20 400 | 25 000 / 10 000 | 35 000 / 14 000 |
| émeraude | 60 000 / 24 000 | 35 000 / 14 000 | 45 000 / 18 000 |
| saphir | 60 000 / 24 000 | 40 000 / 16 000 | 50 000 / 20 000 |
| améthyste | 60 000 / 24 000 | 50 000 / 20 000 | 55 000 / 22 000 |
| diamant | 60 000 / 24 000 | 60 000 / 24 000 | 60 000 / 24 000 |
| fer météorique | 150 000 / 60 000 | 75 000 / 30 000 | 100 000 / 40 000 |
| cristal ancien | 190 000 / 76 000 | 100 000 / 40 000 | 125 000 / 50 000 |

## 2. Revenus du minage à la main (pièces par minute de jeu actif), par profondeur

| Profil | 1–30 m | 30–80 m | 80–200 m | 200–400 m | 400–700 m | 700–1200 m |
|---|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | 450 | 3 047 | 17 665 | 23 623 | — | — |
| Casual quotidien (3 × 10 min/j, bonus pub) | 859 | 4 377 | 26 591 | 50 404 | 85 490 | — |
| Régulier (1 h/j + 1 h onglet, bonus pub) | 714 | 3 387 | 14 138 | 23 359 | 44 613 | 64 784 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | 859 | 4 324 | 9 698 | 25 020 | 87 708 | 121 087 |

Revente de tout ce qui est miné (pièces/min, avant plafond de 50 000 par jour) — profil occasionnel puis régulier :

| Barème | occa. 1–30 m | occa. 30–80 m | occa. 80–200 m | occa. 200–400 m | occa. 400–700 m | regu. 1–30 m | regu. 30–80 m | regu. 80–200 m | regu. 200–400 m | regu. 400–700 m |
|---|---|---|---|---|---|---|---|---|---|---|
| Actuel | 5 639 | 9 614 | 11 704 | 8 679 | — | 6 173 | 8 780 | 6 787 | 4 501 | 4 030 |
| A — accessible | 3 744 | 5 560 | 7 031 | 5 424 | — | 4 100 | 5 101 | 4 084 | 2 822 | 2 671 |
| B — prudent | 4 210 | 6 886 | 8 660 | 6 577 | — | 4 610 | 6 297 | 5 023 | 3 452 | 3 211 |

## 3. Effort : temps de minage pour UN achat (minage seul, sans revente ni autre dépense)

| Objet | Prix actuel | A | B | Débutant (actuel) | Régulier (actuel) | Avancé (actuel) | Débutant (A) | Régulier (A) | Avancé (A) | Débutant (B) | Régulier (B) | Avancé (B) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rune terre meuble | 45 000 | 45 000 | 45 000 | 15 min | 2 min | 22 s | 15 min | 2 min | 22 s | 15 min | 2 min | 22 s |
| Rune argile | 63 000 | 63 000 | 63 000 | 21 min | 3 min | 31 s | 21 min | 3 min | 31 s | 21 min | 3 min | 31 s |
| Rune pierre | 100 000 | 12 000 | 20 000 | 33 min | 4 min | 50 s | 4 min | 31 s | 6 s | 7 min | 51 s | 10 s |
| Rune grès | 130 000 | 18 000 | 28 000 | 43 min | 6 min | 1 min | 6 min | 46 s | 9 s | 9 min | 1 min | 14 s |
| Rune granite | 270 000 | 30 000 | 50 000 | 89 min | 12 min | 2 min | 10 min | 1 min | 15 s | 16 min | 2 min | 25 s |
| Rune charbon | 310 000 | 40 000 | 65 000 | 1,7 h | 13 min | 3 min | 13 min | 2 min | 20 s | 21 min | 3 min | 32 s |
| Rune obsidienne | 420 000 | 55 000 | 90 000 | 2,3 h | 18 min | 3 min | 18 min | 2 min | 27 s | 30 min | 4 min | 45 s |
| Rune minerai de fer | 470 000 | 70 000 | 110 000 | 2,6 h | 20 min | 4 min | 23 min | 3 min | 35 s | 36 min | 5 min | 55 s |
| Rune quartz | 560 000 | 90 000 | 140 000 | 3,1 h | 24 min | 5 min | 30 min | 4 min | 45 s | 46 min | 6 min | 1 min |
| Rune minerai d'or | 1 400 000 | 250 000 | 400 000 | 7,7 h | 60 min | 12 min | 82 min | 11 min | 2 min | 2,2 h | 17 min | 3 min |
| Rune minerai d'argent | 2 200 000 | 400 000 | 650 000 | 12 h | 1,6 h | 18 min | 2,2 h | 17 min | 3 min | 3,6 h | 28 min | 5 min |
| Rune minerai de platine | 3 100 000 | 600 000 | 1 000 000 | 17 h | 2,2 h | 26 min | 3,3 h | 26 min | 5 min | 5,5 h | 43 min | 8 min |
| Rune rubis | 5 100 000 | 1 200 000 | 2 000 000 | 27,9 h | 3,6 h | 42 min | 6,6 h | 51 min | 10 min | 10,9 h | 86 min | 17 min |
| Rune émeraude | 7 500 000 | 1 600 000 | 2 800 000 | 41 h | 5,4 h | 62 min | 8,8 h | 68 min | 13 min | 15,3 h | 2 h | 23 min |
| Rune saphir | 8 800 000 | 2 000 000 | 3 300 000 | 48,1 h | 6,3 h | 73 min | 10,9 h | 86 min | 17 min | 18 h | 2,4 h | 27 min |
| Rune améthyste | 10 000 000 | 2 500 000 | 4 000 000 | 54,7 h | 7,1 h | 83 min | 13,7 h | 1,8 h | 21 min | 21,9 h | 2,9 h | 33 min |
| Rune diamant | 11 000 000 | 3 000 000 | 5 000 000 | 60,2 h | 7,8 h | 1,5 h | 16,4 h | 2,1 h | 25 min | 27,3 h | 3,6 h | 41 min |
| Pétard de terrassier | 5 000 | 2 500 | 3 500 | 2 min | 13 s | 2 s | 49 s | 6 s | 1 s | 1 min | 9 s | 2 s |
| Bombe de roche | 25 000 | 12 000 | 18 000 | 8 min | 1 min | 12 s | 4 min | 31 s | 6 s | 6 min | 46 s | 9 s |
| Charge à minerai | 150 000 | 90 000 | 120 000 | 49 min | 6 min | 1 min | 30 min | 4 min | 45 s | 39 min | 5 min | 59 s |
| Charge à gemmes | 600 000 | 400 000 | 500 000 | 3,3 h | 26 min | 5 min | 2,2 h | 17 min | 3 min | 2,7 h | 21 min | 4 min |

Première partie de la saison : minutes de jeu actif avant que le TOTAL gagné (améliorations comprises) atteigne le prix (médiane).

| Premier achat | Actuel · occasionnel | Actuel · regulier | A · occasionnel | A · regulier | B · occasionnel | B · regulier |
|---|---|---|---|---|---|---|
| Rune Pierre | 18 min | 17 min | 8 min | 8 min | 11 min | 10 min |
| Rune Grès | 19 min | 24 min | 10 min | 9 min | 12 min | 11 min |
| Rune Charbon | 29 min | 34 min | 14 min | 12 min | 16 min | 16 min |
| Pétard | 6 min | 5 min | 4 min | 3 min | 5 min | 4 min |
| Bombe de roche | 11 min | 11 min | 8 min | 8 min | 10 min | 9 min |
| Charge à minerai | 21 min | 29 min | 17 min | 17 min | 19 min | 22 min |

## 4. Une rune : prix, revente des 10 matériaux, achat des 10 en boutique

| Rune | Actuel : prix | perte si revente | × le prix boutique | A — accessible : prix | perte si revente | × le prix boutique | B — prudent : prix | perte si revente | × le prix boutique |
|---|---|---|---|---|---|---|---|---|---|
| terre meuble | 45 000 | 96 % | 10 | 45 000 | 98 % | 22,5 | 45 000 | 97 % | 15 |
| argile | 63 000 | 97 % | 12,6 | 63 000 | 98 % | 25,2 | 63 000 | 97 % | 15,8 |
| pierre | 100 000 | 96 % | 10 | 12 000 | 75 % | 2 | 20 000 | 84 % | 2,5 |
| grès | 130 000 | 96 % | 10 | 18 000 | 79 % | 2,4 | 28 000 | 86 % | 2,8 |
| granite | 270 000 | 96 % | 10,8 | 30 000 | 80 % | 2,5 | 50 000 | 86 % | 2,9 |
| charbon | 310 000 | 96 % | 10 | 40 000 | 81 % | 2,7 | 65 000 | 86 % | 3 |
| obsidienne | 420 000 | 98 % | 16,8 | 55 000 | 82 % | 2,8 | 90 000 | 89 % | 3,8 |
| minerai de fer | 470 000 | 96 % | 10 | 70 000 | 82 % | 2,8 | 110 000 | 87 % | 3,1 |
| quartz | 560 000 | 96 % | 10 | 90 000 | 83 % | 3 | 140 000 | 88 % | 3,3 |
| minerai d'or | 1 400 000 | 96 % | 10 | 250 000 | 88 % | 3,3 | 400 000 | 90 % | 4 |
| minerai d'argent | 2 200 000 | 97 % | 14,7 | 400 000 | 90 % | 4 | 650 000 | 92 % | 5 |
| minerai de platine | 3 100 000 | 98 % | 20,7 | 600 000 | 90 % | 4 | 1 000 000 | 94 % | 6,7 |
| rubis | 5 100 000 | 96 % | 10 | 1 200 000 | 92 % | 4,8 | 2 000 000 | 93 % | 5,7 |
| émeraude | 7 500 000 | 97 % | 12,5 | 1 600 000 | 91 % | 4,6 | 2 800 000 | 94 % | 6,2 |
| saphir | 8 800 000 | 97 % | 14,7 | 2 000 000 | 92 % | 5 | 3 300 000 | 94 % | 6,6 |
| améthyste | 10 000 000 | 98 % | 16,7 | 2 500 000 | 92 % | 5 | 4 000 000 | 95 % | 7,3 |
| diamant | 11 000 000 | 98 % | 18,3 | 3 000 000 | 92 % | 5 | 5 000 000 | 95 % | 8,3 |

## 5. Bombes : gain net MAXIMAL en pièces/min d'un joueur qui choisit parfaitement (2,5 s par bombe) — et part des blocs bombardés

« Meilleure rune + bombe » : une rune active en continu (payée sur CHAQUE bloc ordinaire) change l'apparence des blocs, donc la bombe qui suffit. Entre parenthèses : part des blocs bombardés, ou rune utilisée.

| Situation | Sans bombe | Actuel | meilleure rune + bombe | A — accessible | meilleure rune + bombe | B — prudent | meilleure rune + bombe | Recommandé (A, bombes B) | meilleure rune + bombe |
|---|---|---|---|---|---|---|---|---|---|
| Début — 30 m | 344 | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | à perte (terre meuble) |
| Début — 30 m · pioche émoussée | 136 | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | à perte (terre meuble) |
| Capture 02/11 — 122 m | 10 889 | +0 % (0 %) | à perte (terre meuble) | +1 % (1 %) | −61 % (pierre) | +0 % (0 %) | à perte (terre meuble) | +0 % (0 %) | −61 % (pierre) |
| Capture 02/11 — 122 m · pioche émoussée | 1 745 | +0 % (0 %) | à perte (terre meuble) | +2 % (1 %) | −61 % (pierre) | +1 % (0 %) | à perte (terre meuble) | +1 % (0 %) | −61 % (pierre) |
| Milieu — 300 m | 27 057 | +3 % (1 %) | −54 % (terre meuble) | +9 % (6 %) | −9 % (pierre) | +4 % (2 %) | −23 % (pierre) | +4 % (2 %) | −12 % (pierre) |
| Milieu — 300 m · pioche émoussée | 3 542 | +3 % (1 %) | −53 % (terre meuble) | +10 % (9 %) | −7 % (pierre) | +5 % (5 %) | −23 % (pierre) | +5 % (5 %) | −12 % (pierre) |
| Confirmé — 500 m | 57 009 | +19 % (17 %) | +82 % (terre meuble) | +43 % (35 %) | +109 % (terre meuble) | +29 % (24 %) | +98 % (terre meuble) | +29 % (24 %) | +98 % (terre meuble) |
| Confirmé — 500 m · pioche émoussée | 6 319 | +23 % (22 %) | +144 % (terre meuble) | +54 % (38 %) | +192 % (terre meuble) | +36 % (28 %) | +172 % (terre meuble) | +36 % (28 %) | +172 % (terre meuble) |
| Avancé — 800 m | 258 646 | +66 % (48 %) | +164 % (terre meuble) | +98 % (58 %) | +172 % (terre meuble) | +80 % (54 %) | +168 % (terre meuble) | +80 % (54 %) | +168 % (terre meuble) |
| Avancé — 800 m · pioche émoussée | 36 031 | +91 % (54 %) | +282 % (terre meuble) | +144 % (63 %) | +295 % (terre meuble) | +114 % (58 %) | +290 % (terre meuble) | +114 % (58 %) | +290 % (terre meuble) |

## 5 bis. Bombe liée au matériau d'origine : TOUTES les runes × toutes les bombes (barème appliqué)

Écart de revenu maximal face aux bombes SEULES (négatif = la rune fait perdre des pièces). « Revente » : tout matériau obtenu revendu sans aucun plafond, majorant volontaire.

| Situation | Bombes seules (pièces/min) | terre 3 000 / argile 6 000 : ancienne règle | nouvelle règle | terre 4 000 / argile 8 000 : ancienne règle | nouvelle règle | terre 5 000 / argile 9 000 : ancienne règle | nouvelle règle | terre 45 000 / argile 63 000 : ancienne règle | nouvelle règle | 4 000 / 8 000 + revente sans plafond |
|---|---|---|---|---|---|---|---|---|---|---|
| Début — 30 m | 344 | à perte | à perte | à perte | à perte | à perte | à perte | à perte | à perte | à perte |
| Début — 30 m · pioche émoussée | 136 | à perte | à perte | à perte | à perte | à perte | à perte | à perte | à perte | à perte |
| Capture 02/11 — 122 m | 10 920 | −7 % | −15 % | −14 % | −20 % | −20 % | −25 % | −42 % | −42 % | −51 % |
| Capture 02/11 — 122 m · pioche émoussée | 1 754 | −5 % | −15 % | −12 % | −20 % | −18 % | −25 % | −42 % | −42 % | −51 % |
| Milieu — 300 m | 28 124 | +54 % | −4 % | +51 % | −5 % | +48 % | −7 % | −11 % | −12 % | −22 % |
| Milieu — 300 m · pioche émoussée | 3 709 | +99 % | −4 % | +94 % | −6 % | +88 % | −7 % | −12 % | −13 % | −22 % |
| Confirmé — 500 m | 73 739 | +102 % | −2 % | +101 % | −2 % | +100 % | −3 % | +53 % | −5 % | −11 % |
| Confirmé — 500 m · pioche émoussée | 8 588 | +175 % | −2 % | +173 % | −2 % | +171 % | −3 % | +101 % | −6 % | −12 % |
| Avancé — 800 m | 465 326 | +58 % | −0 % | +58 % | −1 % | +58 % | −1 % | +49 % | −2 % | −5 % |
| Avancé — 800 m · pioche émoussée | 77 195 | +94 % | −0 % | +94 % | −1 % | +93 % | −1 % | +82 % | −2 % | −6 % |

Combinaisons rune × situation testées : 340 ; rune rentable avec la nouvelle règle : 0.

| Rune | Prix | Revente des 10 | Achat des 10 en boutique | Débutant (30–80 m, occasionnel) | Régulier (200–400 m, 1 h/j) | Avancé (700–1 200 m, assidu) |
|---|---|---|---|---|---|---|
| terre meuble | 4 000 | 1 000 | 2 000 | 1 min | 10 s | 2 s |
| argile | 8 000 | 1 250 | 2 500 | 3 min | 21 s | 4 s |
| pierre | 12 000 | 3 000 | 6 000 | 4 min | 31 s | 6 s |

Saison (7 jours × 3 h, politique parfaite en continu), pièces : barème d'avant, puis barème appliqué, puis avec la meilleure rune en plus.

| Situation | Sans bombe | Bombes, ancien barème | Ancien barème + meilleure rune (ancienne règle) | Bombes, barème appliqué | Barème appliqué + meilleure rune |
|---|---|---|---|---|---|
| Début — 30 m | 433 425 | 433 425 | 0 | 433 425 | 0 |
| Capture 02/11 — 122 m | 13 719 589 | 13 736 668 | 0 | 13 758 887 | 10 973 414 |
| Milieu — 300 m | 34 092 160 | 35 031 914 | 15 998 913 | 35 436 004 | 33 556 662 |
| Confirmé — 500 m | 71 831 563 | 85 531 809 | 130 847 341 | 92 910 653 | 91 018 180 |
| Avancé — 800 m | 325 893 683 | 539 595 823 | 860 246 813 | 586 310 156 | 583 018 788 |

## 6. Coût des recettes si TOUS les matériaux étaient achetés en boutique (pièces, hors pièces de la recette)

| Recette | Matériaux | Actuel | A — accessible | B — prudent | Écart A |
|---|---|---|---|---|---|
| Forge Pierre +1, barème actif | 150 pierre + 30 charbon + 10 minerai de fer | 290 000 | 160 000 | 221 000 | -45 % |
| Forge Pierre +1, v3 (pierre d'affinité comprise) | 5 pierre + 10 charbon + 4 minerai de fer | 54 800 | 28 000 | 40 000 | -49 % |
| Forge Pierre +1 à +5, v3 | 75 pierre + 138 charbon + 54 minerai de fer | 756 600 | 387 000 | 552 600 | -49 % |
| 1 pierre d'affinité Pierre | 5 pierre + 2 charbon | 11 200 | 6 000 | 8 400 | -46 % |
| 1 pierre d'affinité Diamant | 1 diamant + 6 charbon | 78 600 | 69 000 | 73 200 | -12 % |
| 1 lingot de fer | 3 minerai de fer + 1 charbon | 17 200 | 9 000 | 12 700 | -48 % |
| Clé de vieille caisse | 3 minerai de fer + 1 charbon + 5 pierre | 22 200 | 12 000 | 16 700 | -46 % |
| Clé de coffre en bois | 6 minerai de fer + 2 charbon + 5 granite | 46 900 | 24 000 | 33 900 | -49 % |
| Clé de coffre en fer | 9 minerai de fer + 3 charbon + 2 minerai d'or | 79 600 | 42 000 | 58 100 | -47 % |
| Bâtiment Forge | 40 granite + 30 minerai de fer + 30 charbon | 334 000 | 168 000 | 239 000 | -50 % |
| Terrain du village | 40 pierre + 25 grès + 10 charbon | 103 500 | 57 750 | 79 000 | -44 % |
| Monument « Père Noël de pierre » (toute la communauté) | 140 pierre + 120 grès + 30 charbon | 389 000 | 219 000 | 298 000 | -44 % |
| Monument « Père Noël de fer » (toute la communauté) | 70 minerai de fer + 90 granite + 40 charbon | 678 000 | 343 000 | 486 000 | -49 % |
| Monument « Père Noël d'or » (toute la communauté) | 50 minerai d'or + 20 rubis + 70 pierre | 1 790 000 | 917 000 | 1 256 000 | -49 % |

## 7. Offre réelle : stock commun et production des 7 derniers jours (tous joueurs, anonyme)

| Matériau | Stock commun | Miné à la main | Auto-Dig absent | Consommé (village, dons, incubateur) | Détenu par les joueurs |
|---|---|---|---|---|---|
| terre meuble | 0 | 28 | 15 | 10 | 37 |
| argile | 0 | 20 | 10 | 5 | 40 |
| pierre | 12 | 226 | 461 | 598 | 111 |
| grès | 0 | 135 | 336 | 245 | 246 |
| granite | 0 | 93 | 220 | 279 | 70 |
| charbon | 0 | 93 | 181 | 126 | 170 |
| obsidienne | 0 | 27 | 13 | 10 | 46 |
| minerai de fer | 0 | 61 | 107 | 50 | 130 |
| quartz | 0 | 41 | 7 | 10 | 70 |
| minerai d'or | 0 | 51 | 57 | 0 | 127 |
| minerai d'argent | 0 | 32 | 2 | 0 | 48 |
| minerai de platine | 0 | 20 | 3 | 0 | 31 |
| rubis | 0 | 26 | 24 | 0 | 68 |
| émeraude | 0 | 14 | 8 | 0 | 32 |
| saphir | 0 | 8 | 3 | 0 | 17 |
| améthyste | 0 | 5 | 1 | 0 | 7 |
| diamant | 0 | 9 | 0 | 0 | 14 |
| fer météorique | 0 | 4 | 0 | 0 | 5 |
| cristal ancien | 0 | 0 | 0 | 0 | 0 |

Matériaux ramassés à la main par heure de jeu, profil régulier puis assidu, selon la profondeur :

| Profil · profondeur | Blocs/h | pierre | grès | charbon | granite | minerai de fer | minerai d'or |
|---|---|---|---|---|---|---|---|
| regulier · 1–30 m | 816 | 226,9 | 117,2 | 76,4 | 18,8 | 25,8 | 0 |
| regulier · 30–80 m | 374 | 110,3 | 76 | 45,1 | 51,2 | 26,5 | 15,2 |
| regulier · 80–200 m | 188 | 50,3 | 35,4 | 19 | 22,5 | 13,3 | 12,3 |
| regulier · 200–400 m | 104 | 23,2 | 16,4 | 8,6 | 11,5 | 6,1 | 6,9 |
| regulier · 400–700 m | 69 | 14,7 | 10,2 | 5,2 | 6,7 | 3,6 | 4,4 |
| regulier · 700–1200 m | 48 | 9,1 | 6,2 | 3,4 | 6,2 | 5,1 | 2,3 |
| assidu · 1–30 m | 962 | 267,7 | 138,3 | 90,1 | 22,1 | 30,4 | 0 |
| assidu · 30–80 m | 442 | 130,7 | 89,7 | 53,4 | 60,8 | 31,6 | 17,8 |
| assidu · 80–200 m | 128 | 34,7 | 23,6 | 12,9 | 15,8 | 8,9 | 8 |
| assidu · 200–400 m | 103 | 23 | 16,1 | 8,5 | 11,2 | 5,8 | 7,1 |
| assidu · 400–700 m | 122 | 25,3 | 17,3 | 8,8 | 11,9 | 6,3 | 7,4 |
| assidu · 700–1200 m | 77 | 15,4 | 10,6 | 6,1 | 7,5 | 4,2 | 4,6 |

## 8. Report d'une saison à l'autre (acheter en fin de saison, revendre ensuite), plafond 50 000 pièces/jour

| Barème | Perte à l'aller-retour (pierre) | Pièces à dépenser pour revendre 1 jour plein | Pierres nécessaires | Maximum revendu sur 7 jours |
|---|---|---|---|---|
| Actuel | 60 % | 125 000 | 125 | 350 000 |
| A — accessible | 50 % | 99 600 | 166 | 348 600 |
| B — prudent | 60 % | 124 800 | 156 | 349 440 |

