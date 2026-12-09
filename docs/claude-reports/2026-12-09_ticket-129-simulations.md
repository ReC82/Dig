# Ticket #129 — annexe : simulations chiffrées (09/12/2026)

Produit par `node tools/balance/rebalance-129-sim.js` (vrai code du jeu, catalogue de blocs publié, tables de coffres publiées v2, réglages admin de production, pioche 5 000 / 10 s). Médianes sur **100 joueurs** par cas (section 3 : **20 joueurs**, simulation coup par coup ; section 7 : **300 joueurs**). Saison de 7 jours, nouveau joueur sauf mention. Aucun bonus de souvenirs (#81), bonus du jour (#68), trophées (#100) ni Early Access (#119) : ces bonus augmentent encore les pièces réelles.

Reproduire : `node tools/balance/rebalance-129-sim.js --runs 100 --only 1,2,4,5,6,8` (≈ 3 min) · `--runs 20 --only 3` (≈ 35 s) · `--runs 300 --only 7` (≈ 40 s).

## 1. Rendement de référence par profondeur (calcul exact, catalogue publié)

Bloc ordinaire = hors coffres, Chance 0, sans Sac ni boost. PV et nature sont tirés séparément (#32) : un bloc commun peut porter les PV d'une gemme.

| Profondeur | Pièces moy. d'un bloc (base) | ×4,6 (Sac 12) | PV moyens | Pièces / 100 PV | vs 25 m | P(bloc ≤ 10 pièces de base avec PV de minerai rare / gemme) |
|---|---|---|---|---|---|---|
| 10 m | 7 | 32 | 20 | 35,4 | — | 0 % |
| 25 m | 30 | 139 | 91 | 33,3 | +0 % | 0 % |
| 50 m | 111 | 509 | 193 | 57,2 | +71,9 % | 3 % |
| 100 m | 280 | 1 288 | 385 | 72,8 | +118,8 % | 4 % |
| 150 m | 546 | 2 513 | 611 | 89,4 | +168,6 % | 3 % |
| 200 m | 688 | 3 164 | 854 | 80,5 | +142 % | 3 % |
| 300 m | 1 102 | 5 068 | 1 333 | 82,7 | +148,4 % | 4 % |
| 400 m | 1 877 | 8 635 | 1 825 | 102,9 | +209,1 % | 5 % |
| 500 m | 2 570 | 11 823 | 2 377 | 108,1 | +224,9 % | 5 % |

Lecture : les PV croissent de +12 %/m et les pièces de +5 %/m, mais les blocs profonds (minerais de l'étape B, gemmes) rapportent beaucoup plus : **en moyenne, 100 PV rapportent 2 à 3 fois plus à 300–500 m qu'à 25 m**. Le cas observé (≈ 10 000 PV pour ≈ 640 pièces : une pierre tirée avec les PV d'un diamant vers 230 m, Sac 12 et bonus ×2) est la variance voulue par #32 (nature et PV tirés séparément) : 3 à 5 % des blocs au-delà de 50 m.

### Recharges de la pioche : rentables dès ≈ 200–300 m

Joueur équipé comme les joueurs observés (Pioche = min(15, 1 + prof/20), Sac = min(12, prof/25), sans relique). Prix actuel d'une charge = 3 × (1 + 5 %/m).

| Profondeur | Dégâts | Sac | Pièces par coup à pleine puissance | Prix d'une charge | Rendement de la recharge |
|---|---|---|---|---|---|
| 50 m | 3 | 2 | 2,7 | 10,4 | ×0,3 |
| 100 m | 6 | 4 | 9,6 | 17,9 | ×0,5 |
| 200 m | 11 | 8 | 30,1 | 32,9 | ×0,9 |
| 300 m | 15 | 12 | 57 | 47,9 | ×1,2 |
| 500 m | 15 | 12 | 74,6 | 77,9 | ×1 |

Au-delà de ≈ 200–300 m, une charge achetée rapporte autant ou plus de pièces qu'elle n'en coûte (×2 de plus pendant un bonus) : les pièces se transforment en blocs au clic, donc en classement, presque sans limite. Toute hausse des revenus en pièces profite d'abord aux joueurs qui rechargent (assidus, bots).
## 2. Situation actuelle par profil (saison de 7 jours, nouveau joueur, pioche 5 000 / 10 s)

| Profil | Heures jouées | Profondeur | Blocs au clic | Pièces gagnées | Pièces restantes en fin de saison | Pioche niv. 15 (h ; part) | Tout au max (h ; part) | Pièces des coffres minés | Recharges payées |
|---|---|---|---|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | 1 | 286 m | 285 | 1 665 409 | 144 834 | — ; 0 % | — ; 0 % | 0 % | 0 |
| Casual quotidien (3 × 10 min/j, bonus pub) | 3,5 | 624 m | 623 | 14 316 228 | 11 223 758 | 1,3 ; 100 % | 1,3 ; 100 % | 0 % | 0 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | 14 | 682 m | 629 | 15 755 074 | 12 662 604 | 4,4 ; 100 % | 4,4 ; 100 % | 0 % | 0 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | 49 | 1 727 m | 1 603 | 134 236 686 | 68 512 809 | 7,1 ; 100 % | 7,1 ; 100 % | 0 % | 62 751 619 |
| Bot nocturne (8 clics/s, 8 h, 7/7) | 56 | 2 668 m | 2 667 | 251 723 343 | 554 235 | 6,9 ; 100 % | 6,9 ; 100 % | 0 % | 248 091 523 |
## 3. Réserve de la pioche réduite (hypothèses 500 / 750 / 1 000)

Mesure : blocs détruits au clic (classement #73) et part des coups à pleine puissance. Recharge en pièces : seulement pour l'assidu et le bot (50 % à chaque panne), comme les joueurs observés.

#### Occasionnel (2 × 6 min/j, 5 j/7)

| Réserve | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pannes / saison | Pièces en recharges |
|---|---|---|---|---|---|---|
| Actuel 5 000 / 10 s | 277 | +0 % | 278 m | 100 % | 0 | 0 |
| 2 500 / 10 s | 277 | +0 % | 278 m | 100 % | 0 | 0 |
| 1 000 / 10 s | 223 | -19,7 % | 224 m | 48 % | 10 | 0 |
| 750 / 10 s | 193 | -30,5 % | 194 m | 37 % | 10 | 0 |
| 500 / 10 s | 170 | -38,8 % | 171 m | 25 % | 10 | 0 |
| 1 000 / 3 s (même débit/jour ×3,3) | 224 | -19,1 % | 225 m | 51 % | 10 | 0 |
| 500 / 1,5 s | 186 | -32,9 % | 187 m | 38 % | 34 | 0 |

#### Casual quotidien (3 × 10 min/j, bonus pub)

| Réserve | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pannes / saison | Pièces en recharges |
|---|---|---|---|---|---|---|
| Actuel 5 000 / 10 s | 618 | +0 % | 619 m | 67 % | 18 | 0 |
| 2 500 / 10 s | 574 | -7 % | 575 m | 57 % | 21 | 0 |
| 1 000 / 10 s | 400 | -35,3 % | 401 m | 24 % | 21 | 0 |
| 750 / 10 s | 362 | -41,5 % | 363 m | 18 % | 22 | 0 |
| 500 / 10 s | 327 | -47,1 % | 328 m | 14 % | 42 | 0 |
| 1 000 / 3 s (même débit/jour ×3,3) | 420 | -32,1 % | 421 m | 29 % | 44 | 0 |
| 500 / 1,5 s | 383 | -38,1 % | 384 m | 23 % | 150 | 0 |

#### Régulier (1 h/j + 1 h onglet, bonus pub)

| Réserve | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pannes / saison | Pièces en recharges |
|---|---|---|---|---|---|---|
| Actuel 5 000 / 10 s | 628 | +0 % | 680 m | 44 % | 14 | 0 |
| 2 500 / 10 s | 503 | -19,9 % | 563 m | 26 % | 14 | 0 |
| 1 000 / 10 s | 393 | -37,4 % | 465 m | 12 % | 29 | 0 |
| 750 / 10 s | 378 | -39,9 % | 449 m | 10 % | 42 | 0 |
| 500 / 10 s | 352 | -43,9 % | 433 m | 7 % | 57 | 0 |
| 1 000 / 3 s (même débit/jour ×3,3) | 424 | -32,5 % | 491 m | 17 % | 75 | 0 |
| 500 / 1,5 s | 444 | -29,4 % | 509 m | 18 % | 292 | 0 |

#### Assidu (3 h/j + 4 h onglet, recharges en pièces)

| Réserve | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pannes / saison | Pièces en recharges |
|---|---|---|---|---|---|---|
| Actuel 5 000 / 10 s | 1 614 | +0 % | 1 741 m | 91 % | 144 | 63 808 547 |
| 2 500 / 10 s | 1 633 | +1,2 % | 1 749 m | 92 % | 300 | 66 159 690 |
| 1 000 / 10 s | 1 635 | +1,3 % | 1 751 m | 90 % | 780 | 68 479 696 |
| 750 / 10 s | 1 624 | +0,7 % | 1 743 m | 91 % | 1 064 | 70 235 523 |
| 500 / 10 s | 1 621 | +0,5 % | 1 749 m | 91 % | 1 609 | 69 645 101 |
| 1 000 / 3 s (même débit/jour ×3,3) | 1 655 | +2,5 % | 1 772 m | 92 % | 779 | 67 359 361 |
| 500 / 1,5 s | 1 672 | +3,6 % | 1 782 m | 95 % | 1 548 | 67 709 110 |

#### Bot nocturne (8 clics/s, 8 h, 7/7)

| Réserve | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pannes / saison | Pièces en recharges |
|---|---|---|---|---|---|---|
| Actuel 5 000 / 10 s | 2 677 | +0 % | 2 678 m | 61 % | 384 | 248 691 887 |
| 2 500 / 10 s | 2 653 | -0,9 % | 2 654 m | 58 % | 760 | 241 568 685 |
| 1 000 / 10 s | 2 635 | -1,6 % | 2 636 m | 58 % | 1 905 | 238 438 510 |
| 750 / 10 s | 2 597 | -3 % | 2 598 m | 58 % | 2 510 | 230 946 930 |
| 500 / 10 s | 2 604 | -2,7 % | 2 605 m | 57 % | 3 804 | 234 850 824 |
| 1 000 / 3 s (même débit/jour ×3,3) | 2 730 | +2 % | 2 731 m | 64 % | 2 168 | 259 252 093 |
| 500 / 1,5 s | 2 833 | +5,8 % | 2 834 m | 71 % | 4 828 | 281 984 903 |
## 4. Coûts progressifs des améliorations en pièces (Pioche, Sac, Chance)

Multiplicateur appliqué au barème actuel (≈ 1,95 M + 0,62 M + 0,52 M = 3,1 M pièces pour tout acheter). Équivalent admin : `upgrade_cost_multiplier` (global) ou nouveau barème par arbre.

#### Occasionnel (2 × 6 min/j, 5 j/7)

| Coûts | Profondeur | Blocs au clic | Écart classement | Pioche finale | Sac / Chance | Pioche 15 (h ; part) | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|---|
| Actuel | 286 m | 285 | +0 % | 12 | 12 / 12 | — ; 0 % | — ; 0 % | 144 834 |
| ×2 partout | 266 m | 265 | -7,2 % | 10 | 10 / 10 | — ; 0 % | — ; 0 % | 122 548 |
| ×3 partout | 253 m | 252 | -11,8 % | 9 | 9 / 9 | — ; 0 % | — ; 0 % | 88 547 |
| Pioche ×4, Sac ×3, Chance ×2 | 240 m | 239 | -16,1 % | 9 | 8 / 10 | — ; 0 % | — ; 0 % | 96 710 |
| ×5 partout | 235 m | 234 | -17,9 % | 9 | 7 / 8 | — ; 0 % | — ; 0 % | 75 752 |
| Niveaux hauts ×5 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 278 m | 277 | -2,8 % | 10 | 9 / 10 | — ; 0 % | — ; 0 % | 264 117 |
| Niveaux hauts ×10 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 278 m | 277 | -2,8 % | 10 | 8 / 9 | — ; 0 % | — ; 0 % | 326 745 |

#### Casual quotidien (3 × 10 min/j, bonus pub)

| Coûts | Profondeur | Blocs au clic | Écart classement | Pioche finale | Sac / Chance | Pioche 15 (h ; part) | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|---|
| Actuel | 624 m | 623 | +0 % | 15 | 12 / 12 | 1,3 ; 100 % | 1,3 ; 100 % | 11 223 758 |
| ×2 partout | 595 m | 594 | -4,6 % | 15 | 12 / 12 | 2,3 ; 100 % | 2,3 ; 100 % | 5 911 060 |
| ×3 partout | 564 m | 563 | -9,6 % | 15 | 12 / 12 | 3,2 ; 68 % | 3,2 ; 68 % | 1 635 453 |
| Pioche ×4, Sac ×3, Chance ×2 | 553 m | 552 | -11,3 % | 14 | 12 / 12 | 3,3 ; 31 % | 3,3 ; 31 % | 1 582 369 |
| ×5 partout | 531 m | 530 | -14,9 % | 12 | 11 / 12 | — ; 0 % | — ; 0 % | 721 454 |
| Niveaux hauts ×5 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 568 m | 567 | -8,9 % | 13 | 12 / 12 | 3,3 ; 5 % | 3,3 ; 5 % | 1 165 913 |
| Niveaux hauts ×10 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 551 m | 550 | -11,6 % | 11 | 11 / 11 | — ; 0 % | — ; 0 % | 922 292 |

#### Régulier (1 h/j + 1 h onglet, bonus pub)

| Coûts | Profondeur | Blocs au clic | Écart classement | Pioche finale | Sac / Chance | Pioche 15 (h ; part) | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|---|
| Actuel | 682 m | 629 | +0 % | 15 | 12 / 12 | 4,4 ; 100 % | 4,4 ; 100 % | 12 662 604 |
| ×2 partout | 656 m | 598 | -4,9 % | 15 | 12 / 12 | 9 ; 100 % | 9 ; 100 % | 7 156 987 |
| ×3 partout | 633 m | 574 | -8,8 % | 15 | 12 / 12 | 12 ; 86 % | 12 ; 86 % | 1 997 699 |
| Pioche ×4, Sac ×3, Chance ×2 | 622 m | 560 | -11 % | 15 | 12 / 12 | 12,2 ; 58 % | 12,2 ; 58 % | 1 626 204 |
| ×5 partout | 601 m | 537 | -14,6 % | 12 | 12 / 12 | — ; 0 % | — ; 0 % | 764 072 |
| Niveaux hauts ×5 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 634 m | 578 | -8 % | 14 | 12 / 12 | 13 ; 10 % | 13 ; 10 % | 1 389 214 |
| Niveaux hauts ×10 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 618 m | 558 | -11,2 % | 11 | 11 / 12 | — ; 0 % | — ; 0 % | 764 664 |

#### Assidu (3 h/j + 4 h onglet, recharges en pièces)

| Coûts | Profondeur | Blocs au clic | Écart classement | Pioche finale | Sac / Chance | Pioche 15 (h ; part) | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|---|
| Actuel | 1 727 m | 1 603 | +0 % | 15 | 12 / 12 | 7,1 ; 100 % | 7,1 ; 100 % | 68 512 809 |
| ×2 partout | 1 654 m | 1 523 | -5 % | 15 | 12 / 12 | 12,3 ; 100 % | 12,3 ; 100 % | 59 413 479 |
| ×3 partout | 1 596 m | 1 459 | -9 % | 15 | 12 / 12 | 16,8 ; 100 % | 16,8 ; 100 % | 52 067 206 |
| Pioche ×4, Sac ×3, Chance ×2 | 1 594 m | 1 452 | -9,4 % | 15 | 12 / 12 | 18,8 ; 100 % | 18,8 ; 100 % | 49 299 800 |
| ×5 partout | 1 503 m | 1 352 | -15,6 % | 15 | 12 / 12 | 26,1 ; 100 % | 26,1 ; 100 % | 37 821 419 |
| Niveaux hauts ×5 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 1 655 m | 1 535 | -4,2 % | 15 | 12 / 12 | 17,2 ; 100 % | 17,2 ; 100 % | 48 924 122 |
| Niveaux hauts ×10 (Pioche 10→11 et +, Sac/Chance 8→9 et +) | 1 575 m | 1 451 | -9,5 % | 15 | 12 / 12 | 30,6 ; 96 % | 30,6 ; 96 % | 26 096 743 |
## 5. Coffres de la mine : pièces indexées sur la progression saisonnière

Formule : pièces = U(min, max) blocs de référence × valeur moyenne d'un bloc ordinaire au palier de 25 m de la **profondeur maximale de la saison** × (Sac + Cœur doré) une seule fois ; plancher = minimum actuel, plafond 250 000. Jamais selon le solde, jamais × boost ni bonus du jour. Seules les lignes « pièces » changent (boosts et fragments : poids inchangés).

### Exemples (fourchette en pièces)

| Barème | Profondeur · Sac | Vieille caisse | Coffre en bois | Coffre en fer |
|---|---|---|---|---|
| Actuel (v2 publiée) | toutes | 80–400 | 300–600 | 600–1 200 |
| Proposé | 25 m · Sac 3 | 172–343 | 300–572 | 600–1 145 |
| Proposé | 100 m · Sac 8 | 2 856–5 713 | 4 761–9 521 | 9 521–19 042 |
| Proposé | 200 m · Sac 12 | 9 491–18 982 | 15 819–31 637 | 31 637–63 275 |
| Proposé | 300 m · Sac 12 | 15 203–30 407 | 25 339–50 678 | 50 678–101 355 |
| Proposé | 500 m · Sac 12 | 35 468–70 936 | 59 114–118 227 | 118 227–236 455 |
| Généreux | 25 m · Sac 3 | 286–572 | 572–1 145 | 1 431–2 862 |
| Généreux | 100 m · Sac 8 | 4 761–9 521 | 9 521–19 042 | 23 803–47 605 |
| Généreux | 200 m · Sac 12 | 15 819–31 637 | 31 637–63 275 | 79 094–158 187 |
| Généreux | 300 m · Sac 12 | 25 339–50 678 | 50 678–101 355 | 126 694–250 000 |
| Généreux | 500 m · Sac 12 | 59 114–118 227 | 118 227–236 455 | 295 568–250 000 |

### Effet sur une saison (médianes)

#### Occasionnel (2 × 6 min/j, 5 j/7)

| Coffres | Pièces gagnées | Inflation | Part des coffres minés | Profondeur | Blocs au clic | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|
| Actuel | 1 665 409 | +0 % | 0 % | 286 m | 285 | — ; 0 % | 144 834 |
| Proposé | 2 040 347 | +22,5 % | 12 % | 288 m | 287 | 1 ; 4 % | 190 962 |
| Généreux | 2 507 669 | +50,6 % | 24 % | 291 m | 290 | 0,9 ; 20 % | 277 934 |

#### Casual quotidien (3 × 10 min/j, bonus pub)

| Coffres | Pièces gagnées | Inflation | Part des coffres minés | Profondeur | Blocs au clic | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|
| Actuel | 14 316 228 | +0 % | 0 % | 624 m | 623 | 1,3 ; 100 % | 11 223 758 |
| Proposé | 16 438 187 | +14,8 % | 12 % | 625 m | 624 | 1,1 ; 100 % | 13 345 717 |
| Généreux | 18 428 922 | +28,7 % | 20 % | 630 m | 629 | 1 ; 100 % | 15 336 452 |

#### Régulier (1 h/j + 1 h onglet, bonus pub)

| Coffres | Pièces gagnées | Inflation | Part des coffres minés | Profondeur | Blocs au clic | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|
| Actuel | 15 755 074 | +0 % | 0 % | 682 m | 629 | 4,4 ; 100 % | 12 662 604 |
| Proposé | 18 050 353 | +14,6 % | 14 % | 686 m | 630 | 4,1 ; 100 % | 14 957 883 |
| Généreux | 20 260 326 | +28,6 % | 21 % | 692 m | 636 | 3,2 ; 100 % | 17 167 856 |

#### Assidu (3 h/j + 4 h onglet, recharges en pièces)

| Coffres | Pièces gagnées | Inflation | Part des coffres minés | Profondeur | Blocs au clic | Tout au max (h ; part) | Pièces restantes |
|---|---|---|---|---|---|---|---|
| Actuel | 134 236 686 | +0 % | 0 % | 1 727 m | 1 603 | 7,1 ; 100 % | 68 512 809 |
| Proposé | 152 610 355 | +13,7 % | 10 % | 1 744 m | 1 630 | 5 ; 100 % | 83 659 561 |
| Généreux | 160 701 853 | +19,7 % | 12 % | 1 778 m | 1 663 | 3,2 ; 100 % | 90 467 191 |
## 6. Bloc « dur mais pauvre » : prime de résistance

Récompense de base = max(récompense de la nature, α × récompense du bloc dont les PV ont été tirés). La nature (et donc la Chance) reste le seul tirage qui décide de l'apparence, des gemmes et des coffres ; les PV ne changent pas (aucun effet sur la descente).

| Profil | Réglage | Pièces gagnées | Inflation | Profondeur | Tout au max (h) |
|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | Actuel | 1 665 409 | +0 % | 286 m | — |
| Occasionnel (2 × 6 min/j, 5 j/7) | α = 0,5 | 2 083 703 | +25,1 % | 292 m | 0,9 |
| Occasionnel (2 × 6 min/j, 5 j/7) | α = 1 (récompense = la plus haute des deux) | 2 564 752 | +54 % | 300 m | 0,9 |
| Casual quotidien (3 × 10 min/j, bonus pub) | Actuel | 14 316 228 | +0 % | 624 m | 1,3 |
| Casual quotidien (3 × 10 min/j, bonus pub) | α = 0,5 | 16 328 240 | +14,1 % | 628 m | 1,1 |
| Casual quotidien (3 × 10 min/j, bonus pub) | α = 1 (récompense = la plus haute des deux) | 19 204 638 | +34,1 % | 635 m | 0,9 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | Actuel | 15 755 074 | +0 % | 682 m | 4,4 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | α = 0,5 | 18 066 044 | +14,7 % | 689 m | 4 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | α = 1 (récompense = la plus haute des deux) | 21 161 755 | +34,3 % | 693 m | 3,2 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | Actuel | 134 236 686 | +0 % | 1 727 m | 7,1 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | α = 0,5 | 156 509 505 | +16,6 % | 1 753 m | 4,9 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | α = 1 (récompense = la plus haute des deux) | 190 109 415 | +41,6 % | 1 788 m | 2,7 |
## 7. Collection de la semaine : à quel moment la série est-elle complète ?

Moteur de #39 (collection-drop-sim.js), saison 1 = compte neuf, saison 4 = joueur installé. La série démarre le lundi (J1) : « fin J2 » = mardi soir.

- **ACTUEL** : Barème publié S50 (communs 4 %, peu communs 2 %, rare 2 % + 0,1 pt, légendaire 3 % + 0,3 pt)
- **MODERE** : Modéré (communs 2 %, peu communs 1 % dès 30 m, rare 0,8 % + 0,05 pt dès 60 m, légendaire 1,5 % + 0,1 pt dès 100 m)
- **ACTUEL_2J** : Barème publié + quota 2 objets par jour écoulé (cumulatif : 2 lundi, 4 mardi… rattrapage possible)
- **MODERE_2J** : Modéré + quota 2 objets par jour écoulé (cumulatif)
- **DUR** : Dur (communs 1,5 %, peu communs 0,6 % dès 40 m, rare 0,4 % + 0,02 pt dès 80 m, légendaire 0,6 % + 0,04 pt dès 150 m)

| Profil | Saison | Barème | 7/7 fin J2 (mardi) | fin J3 | fin J5 | fin J7 | Légendaire en 7 j |
|---|---|---|---|---|---|---|---|
| Lent / occasionnel (20 min/j, 4 j/7) | 1 | ACTUEL | 0 % | 13 % | 30 % | 43 % | 44 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 1 | MODERE | 0 % | 2 % | 5 % | 11 % | 19 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 1 | ACTUEL_2J | 0 % | 0 % | 19 % | 33 % | 43 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 1 | MODERE_2J | 0 % | 0 % | 1 % | 7 % | 18 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 1 | DUR | 0 % | 0 % | 0 % | 0 % | 4 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 4 | ACTUEL | 4 % | 25 % | 45 % | 63 % | 64 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 4 | MODERE | 1 % | 7 % | 16 % | 34 % | 41 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 4 | ACTUEL_2J | 0 % | 0 % | 24 % | 47 % | 55 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 4 | MODERE_2J | 0 % | 0 % | 6 % | 13 % | 27 % |
| Lent / occasionnel (20 min/j, 4 j/7) | 4 | DUR | 0 % | 0 % | 2 % | 6 % | 15 % |
| Nouvel entrant (1 h/j, arrive le vendredi : 3 j/7) | 1 | ACTUEL | 0 % | 0 % | 45 % | 92 % | 92 % |
| Nouvel entrant (1 h/j, arrive le vendredi : 3 j/7) | 1 | MODERE | 0 % | 0 % | 16 % | 67 % | 70 % |
| Nouvel entrant (1 h/j, arrive le vendredi : 3 j/7) | 1 | ACTUEL_2J | 0 % | 0 % | 44 % | 94 % | 94 % |
| Nouvel entrant (1 h/j, arrive le vendredi : 3 j/7) | 1 | MODERE_2J | 0 % | 0 % | 13 % | 65 % | 65 % |
| Nouvel entrant (1 h/j, arrive le vendredi : 3 j/7) | 1 | DUR | 0 % | 0 % | 2 % | 22 % | 29 % |
| Régulier (1 h/j, 7 j/7) | 1 | ACTUEL | 77 % | 92 % | 99 % | 100 % | 100 % |
| Régulier (1 h/j, 7 j/7) | 1 | MODERE | 46 % | 67 % | 87 % | 96 % | 96 % |
| Régulier (1 h/j, 7 j/7) | 1 | ACTUEL_2J | 0 % | 0 % | 79 % | 96 % | 96 % |
| Régulier (1 h/j, 7 j/7) | 1 | MODERE_2J | 0 % | 0 % | 46 % | 82 % | 83 % |
| Régulier (1 h/j, 7 j/7) | 1 | DUR | 12 % | 22 % | 49 % | 66 % | 69 % |
| Régulier (1 h/j, 7 j/7) | 4 | ACTUEL | 99 % | 100 % | 100 % | 100 % | 100 % |
| Régulier (1 h/j, 7 j/7) | 4 | MODERE | 87 % | 96 % | 99 % | 100 % | 100 % |
| Régulier (1 h/j, 7 j/7) | 4 | ACTUEL_2J | 0 % | 0 % | 95 % | 100 % | 100 % |
| Régulier (1 h/j, 7 j/7) | 4 | MODERE_2J | 0 % | 0 % | 75 % | 97 % | 98 % |
| Régulier (1 h/j, 7 j/7) | 4 | DUR | 47 % | 65 % | 86 % | 95 % | 96 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 1 | ACTUEL | 99 % | 100 % | 100 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 1 | MODERE | 93 % | 99 % | 100 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 1 | ACTUEL_2J | 0 % | 0 % | 99 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 1 | MODERE_2J | 0 % | 0 % | 92 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 1 | DUR | 59 % | 84 % | 99 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 4 | ACTUEL | 100 % | 100 % | 100 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 4 | MODERE | 100 % | 100 % | 100 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 4 | ACTUEL_2J | 0 % | 0 % | 100 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 4 | MODERE_2J | 0 % | 0 % | 100 % | 100 % | 100 % |
| Assidu (3 h/j + 4 h onglet ouvert) | 4 | DUR | 100 % | 100 % | 100 % | 100 % | 100 % |

section 7 : 44.4 s
## 8. Combinaison recommandée (pioche 5 000 / 10 s inchangée)

| Profil | Combinaison | Profondeur | Blocs au clic | Écart classement | Pièces gagnées | Pioche finale | Tout au max (h ; part) | Pièces restantes | Part coffres |
|---|---|---|---|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | Actuel | 286 m | 285 | +0 % | 1 665 409 | 12 | — ; 0 % | 144 834 | 0 % |
| Occasionnel (2 × 6 min/j, 5 j/7) | Niveaux hauts ×5 | 278 m | 277 | -2,8 % | 1 360 367 | 10 | — ; 0 % | 264 117 | 1 % |
| Occasionnel (2 × 6 min/j, 5 j/7) | Niveaux hauts ×5 + coffres indexés (proposé) | 277 m | 276 | -3,2 % | 1 641 597 | 10 | — ; 0 % | 299 994 | 12 % |
| Occasionnel (2 × 6 min/j, 5 j/7) | Niveaux hauts ×5 + coffres indexés + prime α 0,5 | 282 m | 281 | -1,4 % | 1 902 528 | 10 | — ; 0 % | 301 876 | 11 % |
| Casual quotidien (3 × 10 min/j, bonus pub) | Actuel | 624 m | 623 | +0 % | 14 316 228 | 15 | 1,3 ; 100 % | 11 223 758 | 0 % |
| Casual quotidien (3 × 10 min/j, bonus pub) | Niveaux hauts ×5 | 568 m | 567 | -8,9 % | 10 328 862 | 13 | 3,3 ; 5 % | 1 165 913 | 0 % |
| Casual quotidien (3 × 10 min/j, bonus pub) | Niveaux hauts ×5 + coffres indexés (proposé) | 573 m | 572 | -8,1 % | 12 056 250 | 14 | 3,2 ; 16 % | 1 431 260 | 12 % |
| Casual quotidien (3 × 10 min/j, bonus pub) | Niveaux hauts ×5 + coffres indexés + prime α 0,5 | 582 m | 581 | -6,7 % | 14 400 068 | 15 | 3,3 ; 50 % | 1 921 243 | 11 % |
| Régulier (1 h/j + 1 h onglet, bonus pub) | Actuel | 682 m | 629 | +0 % | 15 755 074 | 15 | 4,4 ; 100 % | 12 662 604 | 0 % |
| Régulier (1 h/j + 1 h onglet, bonus pub) | Niveaux hauts ×5 | 634 m | 578 | -8 % | 11 527 735 | 14 | 13 ; 10 % | 1 389 214 | 0 % |
| Régulier (1 h/j + 1 h onglet, bonus pub) | Niveaux hauts ×5 + coffres indexés (proposé) | 644 m | 588 | -6,4 % | 14 130 323 | 14 | 12,2 ; 45 % | 2 023 803 | 14 % |
| Régulier (1 h/j + 1 h onglet, bonus pub) | Niveaux hauts ×5 + coffres indexés + prime α 0,5 | 653 m | 596 | -5,3 % | 16 681 931 | 15 | 12 ; 79 % | 2 724 892 | 12 % |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | Actuel | 1 727 m | 1 603 | +0 % | 134 236 686 | 15 | 7,1 ; 100 % | 68 512 809 | 0 % |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | Niveaux hauts ×5 | 1 655 m | 1 535 | -4,2 % | 119 580 629 | 15 | 17,2 ; 100 % | 48 924 122 | 0 % |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | Niveaux hauts ×5 + coffres indexés (proposé) | 1 698 m | 1 585 | -1,1 % | 138 040 407 | 15 | 14,5 ; 100 % | 65 467 709 | 10 % |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | Niveaux hauts ×5 + coffres indexés + prime α 0,5 | 1 728 m | 1 625 | +1,4 % | 168 696 334 | 15 | 11 ; 100 % | 88 841 311 | 9 % |
| Bot nocturne (8 clics/s, 8 h, 7/7) | Actuel | 2 668 m | 2 667 | +0 % | 251 723 343 | 15 | 6,9 ; 100 % | 554 235 | 0 % |
| Bot nocturne (8 clics/s, 8 h, 7/7) | Niveaux hauts ×5 | 2 430 m | 2 429 | -8,9 % | 201 926 024 | 15 | 18,6 ; 100 % | 618 663 | 0 % |
| Bot nocturne (8 clics/s, 8 h, 7/7) | Niveaux hauts ×5 + coffres indexés (proposé) | 2 726 m | 2 725 | +2,2 % | 290 407 721 | 15 | 10,1 ; 100 % | 697 236 | 10 % |
| Bot nocturne (8 clics/s, 8 h, 7/7) | Niveaux hauts ×5 + coffres indexés + prime α 0,5 | 3 163 m | 3 162 | +18,6 % | 463 706 605 | 15 | 6,8 ; 100 % | 1 027 551 | 8 % |
