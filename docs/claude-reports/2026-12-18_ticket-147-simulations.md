<!-- Généré par : node tools/balance/chest-audit-147.js --runs 100 (18/12/2026). Étude seulement, rien n'est appliqué en jeu. -->
# #147 — Audit des coffres (simulation, lecture seule)

## 1. Exemple réel : « coffre de 154 pièces pour ~4 M »

Profil réel le plus avancé (arrondi) : Max réel (600 m, Sac 12, Cœur d'or 2), multiplicateur permanent ×5,98.

| Élément | Valeur |
|---|---|
| Bloc ordinaire moyen à 600 m (Chance 12, × Sac × Cœur) | 38 984 pièces |
| Vieille caisse : ligne 80–180 (50/81) ou 200–400 (30/81), aucun multiplicateur | 80 à 400 pièces (moyenne 191) |
| Coffre en bois / en fer (moyenne pièces) | 290 / 458 pièces |
| « 154 pièces » exprimé en blocs ordinaires | 0 bloc |
| Part des coffres parmi les blocs à 600 m | 8,5 % (caisse 1,7 %, bois 4,5 %, fer 2,3 %) |
| Part des pièces venant des coffres miné(e)s | 0,1 % |

Conclusion : 154 est un tirage normal de la vieille caisse (ligne 80–180). Le montant est fixe, indépendant de la profondeur, du Sac, du Cœur d'or et des boosts, alors qu'un bloc ordinaire est multiplié par tous ces facteurs. Ce n'est pas un bug ; c'est un barème figé depuis la création du jeu.

## 2. Valeur d'un coffre de la mine par profil et par option (calcul exact)

Moyenne des pièces d'UN coffre (lignes boosts et fragments incluses à 0 pièce, poids inchangés) ; « blocs » = ce montant divisé par la valeur d'un bloc ordinaire du même joueur au même endroit. Option B : sans boost actif (avec un boost ×3 de coffre de fer, tout est ×3).

### Débutant (10 m, Sac 0) — bloc ordinaire ≈ 7 pièces, coffres = 5,3 % des blocs

| Option | Vieille caisse | Coffre en bois | Coffre en fer | Pièces / 100 blocs | Inflation | Part des coffres |
|---|---|---|---|---|---|---|
| A. Actuel (montants fixes) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |
| B. Multiplicateur complet (Sac × Cœur × boost × bonus du jour ; ici sans boost actif) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |
| B′. idem pendant un boost ×3 et un bonus du jour +25 % | 718 (103,3 bl.) | 1 089 (156,7 bl.) | 1 716 (247 bl.) | — | — | — |
| C. Multiplicateur permanent (Sac × Cœur) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |
| C½. Multiplicateur partiel (moitié du bonus permanent) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |
| D. Indexé #129 (3–6 / 5–10 / 10–20 blocs × Sac × Cœur) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |
| D′. Indexé modéré (1–2 / 2–4 / 4–8 blocs × Sac × Cœur) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |
| E. Barème par coffre et palier, sans multiplicateur (9–18 / 15–30 / 30–60 blocs) | 191 (27,5 bl.) | 290 (41,8 bl.) | 458 (65,9 bl.) | 1 956 | +0 % | 66,3 % |

### Intermédiaire (75 m, Sac 6) — bloc ordinaire ≈ 852 pièces, coffres = 9,2 % des blocs

| Option | Vieille caisse | Coffre en bois | Coffre en fer | Pièces / 100 blocs | Inflation | Part des coffres |
|---|---|---|---|---|---|---|
| A. Actuel (montants fixes) | 191 (0,2 bl.) | 290 (0,3 bl.) | 458 (0,5 bl.) | 80 157 | +0 % | 3,5 % |
| B. Multiplicateur complet (Sac × Cœur × boost × bonus du jour ; ici sans boost actif) | 536 (0,6 bl.) | 813 (1 bl.) | 1 281 (1,5 bl.) | 85 243 | +6,3 % | 9,3 % |
| B′. idem pendant un boost ×3 et un bonus du jour +25 % | 2 009 (2,4 bl.) | 3 048 (3,6 bl.) | 4 805 (5,6 bl.) | — | — | — |
| C. Multiplicateur permanent (Sac × Cœur) | 536 (0,6 bl.) | 813 (1 bl.) | 1 281 (1,5 bl.) | 85 243 | +6,3 % | 9,3 % |
| C½. Multiplicateur partiel (moitié du bonus permanent) | 364 (0,4 bl.) | 552 (0,6 bl.) | 869 (1 bl.) | 82 700 | +3,2 % | 6,5 % |
| D. Indexé #129 (3–6 / 5–10 / 10–20 blocs × Sac × Cœur) | 2 753 (3,2 bl.) | 2 997 (3,5 bl.) | 4 724 (5,5 bl.) | 108 346 | +35,2 % | 28,6 % |
| D′. Indexé modéré (1–2 / 2–4 / 4–8 blocs × Sac × Cœur) | 918 (1,1 bl.) | 1 199 (1,4 bl.) | 1 890 (2,2 bl.) | 89 301 | +11,4 % | 13,4 % |
| E. Barème par coffre et palier, sans multiplicateur (9–18 / 15–30 / 30–60 blocs) | 2 949 (3,5 bl.) | 3 211 (3,8 bl.) | 5 061 (5,9 bl.) | 110 562 | +37,9 % | 30,1 % |

### Avancé (250 m, Sac 10) — bloc ordinaire ≈ 5 390 pièces, coffres = 9,1 % des blocs

| Option | Vieille caisse | Coffre en bois | Coffre en fer | Pièces / 100 blocs | Inflation | Part des coffres |
|---|---|---|---|---|---|---|
| A. Actuel (montants fixes) | 191 (0 bl.) | 290 (0,1 bl.) | 458 (0,1 bl.) | 492 542 | +0 % | 0,6 % |
| B. Multiplicateur complet (Sac × Cœur × boost × bonus du jour ; ici sans boost actif) | 765 (0,1 bl.) | 1 161 (0,2 bl.) | 1 831 (0,3 bl.) | 501 116 | +1,7 % | 2,3 % |
| B′. idem pendant un boost ×3 et un bonus du jour +25 % | 2 870 (0,5 bl.) | 4 355 (0,8 bl.) | 6 864 (1,3 bl.) | — | — | — |
| C. Multiplicateur permanent (Sac × Cœur) | 765 (0,1 bl.) | 1 161 (0,2 bl.) | 1 831 (0,3 bl.) | 501 116 | +1,7 % | 2,3 % |
| C½. Multiplicateur partiel (moitié du bonus permanent) | 478 (0,1 bl.) | 726 (0,1 bl.) | 1 144 (0,2 bl.) | 496 829 | +0,9 % | 1,4 % |
| D. Indexé #129 (3–6 / 5–10 / 10–20 blocs × Sac × Cœur) | 15 019 (2,8 bl.) | 16 351 (3 bl.) | 25 773 (4,8 bl.) | 659 079 | +33,8 % | 25,7 % |
| D′. Indexé modéré (1–2 / 2–4 / 4–8 blocs × Sac × Cœur) | 5 006 (0,9 bl.) | 6 540 (1,2 bl.) | 10 309 (1,9 bl.) | 555 451 | +12,8 % | 11,8 % |
| E. Barème par coffre et palier, sans multiplicateur (9–18 / 15–30 / 30–60 blocs) | 11 264 (2,1 bl.) | 12 263 (2,3 bl.) | 19 330 (3,6 bl.) | 616 730 | +25,2 % | 20,6 % |

### Max réel (600 m, Sac 12, Cœur d'or 2) — bloc ordinaire ≈ 38 984 pièces, coffres = 8,5 % des blocs

| Option | Vieille caisse | Coffre en bois | Coffre en fer | Pièces / 100 blocs | Inflation | Part des coffres |
|---|---|---|---|---|---|---|
| A. Actuel (montants fixes) | 191 (0 bl.) | 290 (0 bl.) | 458 (0 bl.) | 3 570 598 | +0 % | 0,1 % |
| B. Multiplicateur complet (Sac × Cœur × boost × bonus du jour ; ici sans boost actif) | 1 144 (0 bl.) | 1 736 (0 bl.) | 2 737 (0,1 bl.) | 3 583 892 | +0,4 % | 0,4 % |
| B′. idem pendant un boost ×3 et un bonus du jour +25 % | 4 291 (0,1 bl.) | 6 510 (0,2 bl.) | 10 262 (0,3 bl.) | — | — | — |
| C. Multiplicateur permanent (Sac × Cœur) | 1 144 (0 bl.) | 1 736 (0 bl.) | 2 737 (0,1 bl.) | 3 583 892 | +0,4 % | 0,4 % |
| C½. Multiplicateur partiel (moitié du bonus permanent) | 668 (0 bl.) | 1 013 (0 bl.) | 1 597 (0 bl.) | 3 577 245 | +0,2 % | 0,3 % |
| D. Indexé #129 (3–6 / 5–10 / 10–20 blocs × Sac × Cœur) | 99 364 (2,5 bl.) | 108 178 (2,8 bl.) | 126 324 (3,2 bl.) | 4 510 849 | +26,3 % | 20,9 % |
| D′. Indexé modéré (1–2 / 2–4 / 4–8 blocs × Sac × Cœur) | 33 121 (0,8 bl.) | 43 271 (1,1 bl.) | 68 207 (1,7 bl.) | 3 973 657 | +11,3 % | 10,2 % |
| E. Barème par coffre et palier, sans multiplicateur (9–18 / 15–30 / 30–60 blocs) | 49 848 (1,3 bl.) | 54 270 (1,4 bl.) | 85 544 (2,2 bl.) | 4 090 984 | +14,6 % | 12,8 % |

### Max théorique (600 m, Sac 12, Cœur d'or 5) — bloc ordinaire ≈ 59 975 pièces, coffres = 8,5 % des blocs

| Option | Vieille caisse | Coffre en bois | Coffre en fer | Pièces / 100 blocs | Inflation | Part des coffres |
|---|---|---|---|---|---|---|
| A. Actuel (montants fixes) | 191 (0 bl.) | 290 (0 bl.) | 458 (0 bl.) | 5 491 791 | +0 % | 0 % |
| B. Multiplicateur complet (Sac × Cœur × boost × bonus du jour ; ici sans boost actif) | 1 760 (0 bl.) | 2 671 (0 bl.) | 4 210 (0,1 bl.) | 5 513 680 | +0,4 % | 0,4 % |
| B′. idem pendant un boost ×3 et un bonus du jour +25 % | 6 602 (0,1 bl.) | 10 016 (0,2 bl.) | 15 788 (0,3 bl.) | — | — | — |
| C. Multiplicateur permanent (Sac × Cœur) | 1 760 (0 bl.) | 2 671 (0 bl.) | 4 210 (0,1 bl.) | 5 513 680 | +0,4 % | 0,4 % |
| C½. Multiplicateur partiel (moitié du bonus permanent) | 976 (0 bl.) | 1 481 (0 bl.) | 2 334 (0 bl.) | 5 502 736 | +0,2 % | 0,2 % |
| D. Indexé #129 (3–6 / 5–10 / 10–20 blocs × Sac × Cœur) | 152 867 (2,5 bl.) | 149 871 (2,5 bl.) | 127 119 (2,1 bl.) | 6 713 398 | +22,2 % | 18,2 % |
| D′. Indexé modéré (1–2 / 2–4 / 4–8 blocs × Sac × Cœur) | 50 956 (0,8 bl.) | 66 571 (1,1 bl.) | 103 764 (1,7 bl.) | 6 110 679 | +11,3 % | 10,2 % |
| E. Barème par coffre et palier, sans multiplicateur (9–18 / 15–30 / 30–60 blocs) | 49 848 (0,8 bl.) | 54 270 (0,9 bl.) | 85 544 (1,4 bl.) | 6 012 177 | +9,5 % | 8,7 % |

## 3. Saison simulée (7 jours, nouveau joueur, vrai code du jeu, médianes)

100 joueurs par cas, mêmes graines. Options indexées : palier de 25 m de la profondeur max de la saison, plancher = tirage actuel (même nombre aléatoire), plafond 250 000. Option B : × boost actif au moment du coffre (pub, coffres), sans le bonus du jour (non simulé).

#### Occasionnel (2 × 6 min/j, 5 j/7)

| Option | Pièces gagnées | Inflation | Part des coffres minés | Profondeur max | Pièces restantes fin de saison |
|---|---|---|---|---|---|
| A. Actuel | 1 665 409 | +0 % | 0,4 % | 286 m | 144 834 |
| B. Multiplicateur complet | 1 747 134 | +4,9 % | 2 % | 289 m | 154 891 |
| C. Multiplicateur permanent | 1 713 913 | +2,9 % | 1,4 % | 288 m | 155 718 |
| C½. Multiplicateur partiel | 1 680 732 | +0,9 % | 0,9 % | 287 m | 140 395 |
| D. Indexé #129 | 2 038 936 | +22,4 % | 12,3 % | 289 m | 192 178 |
| D′. Indexé modéré | 1 794 387 | +7,7 % | 5,5 % | 287 m | 149 573 |
| E. Barème par coffre et palier, sans multiplicateur | 1 999 670 | +20,1 % | 10 % | 289 m | 164 880 |

#### Casual quotidien (3 × 10 min/j, bonus pub)

| Option | Pièces gagnées | Inflation | Part des coffres minés | Profondeur max | Pièces restantes fin de saison |
|---|---|---|---|---|---|
| A. Actuel | 14 316 228 | +0 % | 0,1 % | 624 m | 11 223 758 |
| B. Multiplicateur complet | 14 190 994 | -0,9 % | 0,9 % | 626 m | 11 098 524 |
| C. Multiplicateur permanent | 14 269 275 | -0,3 % | 0,5 % | 624 m | 11 176 805 |
| C½. Multiplicateur partiel | 14 161 376 | -1,1 % | 0,3 % | 624 m | 11 068 906 |
| D. Indexé #129 | 16 434 656 | +14,8 % | 12 % | 628 m | 13 342 186 |
| D′. Indexé modéré | 15 010 090 | +4,8 % | 5,2 % | 626 m | 11 917 620 |
| E. Barème par coffre et palier, sans multiplicateur | 15 871 797 | +10,9 % | 8,4 % | 627 m | 12 779 327 |

#### Régulier (1 h/j + 1 h onglet, bonus pub)

| Option | Pièces gagnées | Inflation | Part des coffres minés | Profondeur max | Pièces restantes fin de saison |
|---|---|---|---|---|---|
| A. Actuel | 15 755 074 | +0 % | 0,1 % | 682 m | 12 662 604 |
| B. Multiplicateur complet | 16 132 386 | +2,4 % | 0,8 % | 687 m | 13 039 916 |
| C. Multiplicateur permanent | 15 951 131 | +1,2 % | 0,5 % | 684 m | 12 858 661 |
| C½. Multiplicateur partiel | 15 596 219 | -1 % | 0,3 % | 683 m | 12 503 749 |
| D. Indexé #129 | 18 220 372 | +15,6 % | 13,8 % | 687 m | 15 127 902 |
| D′. Indexé modéré | 16 826 598 | +6,8 % | 5,8 % | 685 m | 13 734 128 |
| E. Barème par coffre et palier, sans multiplicateur | 17 770 208 | +12,8 % | 9,7 % | 688 m | 14 677 738 |

#### Assidu (3 h/j + 4 h onglet, recharges en pièces)

| Option | Pièces gagnées | Inflation | Part des coffres minés | Profondeur max | Pièces restantes fin de saison |
|---|---|---|---|---|---|
| A. Actuel | 134 236 686 | +0 % | 0 % | 1 727 m | 68 512 809 |
| B. Multiplicateur complet | 135 029 740 | +0,6 % | 0,2 % | 1 735 m | 68 523 474 |
| C. Multiplicateur permanent | 133 109 258 | -0,8 % | 0,1 % | 1 726 m | 67 065 695 |
| C½. Multiplicateur partiel | 134 011 464 | -0,2 % | 0,1 % | 1 735 m | 69 682 942 |
| D. Indexé #129 | 155 125 977 | +15,6 % | 10,2 % | 1 752 m | 85 186 556 |
| D′. Indexé modéré | 143 975 217 | +7,3 % | 6,1 % | 1 734 m | 76 633 332 |
| E. Barème par coffre et palier, sans multiplicateur | 150 477 278 | +12,1 % | 8,6 % | 1 753 m | 82 607 273 |

## 4. Coffres de la boutique (tables v2 publiées, prix 800 / 15 000 / 80 000)

| Coffre | Prix | Pièces rendues (moy.) | Part du prix | Fragments (moy.) | Boost (min moy.) |
|---|---|---|---|---|---|
| simple | 800 | 736 | 92 % | 0,01 | 1,1 |
| rare | 15 000 | 4 706 | 31,4 % | 0,15 | 1,8 |
| antique | 80 000 | 11 458 | 14,3 % | 0,64 | 2,1 |

### Prix en « blocs équivalents » par profil, et indexation proposée (prix ET pièces × F)

F = [Réf(palier de la profondeur max) × Sac × Cœur] ÷ [Réf(25 m) × Sac 3], au moins 1 : le coffre coûte toujours le même nombre de blocs de référence qu'un joueur de départ. La part du prix rendue en pièces ne change pas.

| Profil | Bloc moyen | Simple : prix actuel en blocs | F | Simple / Rare / Antique indexés |
|---|---|---|---|---|
| Débutant (10 m, Sac 0) | 7 | 115,1 | 1 | 800 / 15 000 / 80 000 |
| Intermédiaire (75 m, Sac 6) | 852 | 0,9 | 10,8 | 8 656 / 162 300 / 865 602 |
| Avancé (250 m, Sac 10) | 5 390 | 0,1 | 59 | 47 227 / 885 497 / 4 722 653 |
| Max réel (600 m, Sac 12, Cœur d'or 2) | 38 984 | 0 | 390,6 | 312 454 / 5 858 503 / 31 245 351 |
| Max théorique (600 m, Sac 12, Cœur d'or 5) | 59 975 | 0 | 600,9 | 480 698 / 9 013 082 / 48 069 771 |

## 5. Runes et bombes dans les coffres (proposition, aucune activée)

Prix boutique relevés : bombes petard_terre 500, bombe_roche 2 500, charge_minerai 15 000, charge_gemmes 60 000 ; rune moyenne par palier : commun 8 450, peu-commun 40 600, rare 223 333.
Le poids des nouvelles lignes est pris sur la ligne « pièces » principale : fragments, boosts, objets de collection et gros lots gardent leur probabilité exacte.

| Coffre | Lignes ajoutées | P(au moins 1 consommable) | Pièces moy. avant → après | Valeur consommables (prix boutique) | Valeur totale / prix |
|---|---|---|---|---|---|
| mine commun | petard_terre 0,5 % | 0,5 % | 191 → 191 | 3 | — (gratuit) |
| mine rare | petard_terre 1 %, bombe_roche 0,3 %, rune commun 0,2 % | 1,5 % | 290 → 284 | 29 | — (gratuit) |
| mine epique | bombe_roche 1 %, charge_minerai 0,3 %, rune peu-commun 0,2 %, charge_gemmes 0,05 % | 1,5 % | 458 → 444 | 181 | — (gratuit) |
| boutique simple | petard_terre 1 %, bombe_roche 0,2 % | 1,2 % | 736 → 729 | 10 | 92,4 % |
| boutique rare | bombe_roche 1 %, charge_minerai 0,3 %, rune commun 0,3 % | 1,6 % | 4 706 → 4 594 | 95 | 31,3 % |
| boutique antique | charge_minerai 1 %, rune peu-commun 0,5 %, charge_gemmes 0,2 %, rune rare 0,1 % | 1,8 % | 11 458 → 10 873 | 696 | 14,5 % |

### Consommables attendus par saison (coffres de la mine seulement)

| Profil | Coffres / 100 blocs (caisse · bois · fer) | Pour 1 000 blocs : bombes | runes |
|---|---|---|---|
| Débutant (10 m, Sac 0) | 2,4 · 2,9 · 0 | 0,5 | 0,06 |
| Intermédiaire (75 m, Sac 6) | 2,4 · 4,6 · 2,3 | 1,02 | 0,14 |
| Avancé (250 m, Sac 10) | 2 · 4,8 · 2,4 | 1,04 | 0,14 |
| Max réel (600 m, Sac 12, Cœur d'or 2) | 1,7 · 4,5 · 2,3 | 0,98 | 0,14 |

