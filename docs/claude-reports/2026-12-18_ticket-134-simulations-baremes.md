# Ticket #134 — annexe : étude des barèmes d'achat et de revente des matériaux (18/12/2026)

GO d'étude du propriétaire (18/12, 09:22 UTC) : « revoir économie des matériaux (achat ET revente) […] étudier barèmes
substantiellement supérieurs avec #129, rendement Auto-Dig, profondeur, runes/bombes, stock communautaire, inflation et
arbitrage intersaison […] simuler avant décision, ne pas appliquer ces valeurs sans GO ». **Rien n'est appliqué** : les
prix en jeu restent ceux du 17/12 (revente 2 %, achat 50 % de la récompense de base).

Reproduire : `node tools/balance/material-price-134-sim.js <copie de la base>` (vrai code serveur sur une copie
temporaire supprimée ensuite ; jamais la base de production). Données réelles agrégées et anonymes (copie du 18/12) :
8 sauvegardes, 4 actives sur 7 jours ; plus gros solde ≈ 11,3 M pièces à 659 m ; solde médian actif ≈ 22 000 pièces
à 209 m ; un seul compte détient des matériaux (223) ; **aucune vente ni aucun achat réel**, stock commun vide.

## Ce qu'il faut retenir (lecture)

1. **Pourquoi les prix actuels sont « dérisoires »** : la revente et l'achat sont indexés sur la récompense de base
   à 1 m, alors que le même bloc rapporte × (1 + 5 %/m) × Sac (jusqu'à × 4,6) quand on le casse. Une pierre cassée à
   650 m rapporte ≈ 770 pièces ; elle se revend 0,10 et s'achète 2,50.
2. **Les exemples du propriétaire (B) déclencheraient les garde-fous automatiques** déjà dans le code : une rune coûte
   toujours au moins 10 × la revente + 1, une bombe au moins la revente la plus chère de ses matériaux + 1. Avec
   pierre 2 500 / diamant 300 000 en revente : **toutes les runes et les 4 bombes montent d'office** (charge à gemmes
   60 000 → 300 000, rune de diamant 1,1 M → 3 M, rune de pierre 10 000 → 25 000). Le diamant à 300 000 dépasse en
   outre le plafond de saisie actuel de la revente (100 000 pièces par unité) : il serait refusé par le panel.
3. **Inflation (B)** : revendre les matériaux d'une saison rapporterait 169 % des pièces gagnées par un joueur
   occasionnel, ≈ 55 % pour un joueur quotidien ; 4 h d'Auto-Dig hors ligne vers 100 m vaudraient 2 à 7 M pièces.
   La revente deviendrait la principale source de pièces, avant le minage.
4. **Barème D « ancré » (recommandé pour la bêta)** : revente = 40 % du plus petit de (rune ÷ 10 ; bombe la moins
   chère qui détruit ce matériau), achat = 2,5 × revente. Aucun prix de rune ni de bombe ne bouge ; c'est ×375 (diamant) à
   ×9 000 (terre meuble) la revente actuelle (pierre 0,10 → 400 ; grès 0,16 → 520 ; diamant 64 → 24 000) ; revente d'une saison =
   3 à 8 % des pièces gagnées pour les joueurs actifs, ≈ 27 % pour l'occasionnel (qui en profite le plus).
   Limite : les gemmes sont plafonnées par la charge à gemmes (60 000) → émeraude, diamant, saphir et améthyste au
   même prix (24 000 / 60 000). Si le propriétaire veut des gemmes plus chères, il faut d'abord relever la charge à
   gemmes (ou la scinder par gemme).
5. **Report intersaison** : pièces, profondeur et améliorations repartent de zéro, l'inventaire est permanent. Un
   joueur peut convertir ses pièces de fin de saison en matériaux (achat) et les revendre au début de la suivante.
   Le montant reporté = pièces × (revente ÷ achat), limité par le stock commun — **il ne dépend PAS du niveau des
   prix**. Avec 11,3 M pièces en fin de saison et un rapport 0,4 : 4,5 M reportés (Pioche 1 → 5 = 2 450). Le seul
   garde-fou efficace est un **plafond quotidien de revente en pièces** (déjà prévu, éteint) et/ou la **limite
   d'achat sur 24 h** (prête, éteinte), à activer AVANT de relever les prix.
6. Ordre recommandé : (a) activer un plafond quotidien de revente (proposition : 50 000 pièces/jour/joueur) ;
   (b) appliquer le barème D dans le panel (prix propres par matériau, aucune ligne de code) ; (c) observer une
   semaine (panel 💰 Revente : ventes, stock commun, achats) ; (d) relever ensuite gemmes/bombes si voulu.

---

Courbe B (extrapolation des 3 exemples, non validée) : revente ≈ 785,68 × base^0,74 ; achat = 2 × revente.

## 1. Prix unitaires (pièces) et repères

Valeur de minage = pièces que donne CE bloc cassé à cette profondeur avec Sac 12 (récompense × (1 + 5 %/m) × 4,6). Rune/u = prix actuel d'une rune ÷ 10 blocs.

| Matériau | Rareté | Base | Minage à 300 m | Minage à 650 m | Rune/u | Bombe min. | A actuel (revente / achat) | B exemples (revente / achat) | C ×20 base (revente / achat) | C ×100 base (revente / achat) | D ancré (revente / achat) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| terre_meuble | commun | 1 | 73 | 154 | 450 | 500 | 0,02 / 0,5 | 785,68 / 1 571,36 | 20 / 50 | 100 / 250 | 180 / 450 |
| argile | commun | 2 | 147 | 308 | 630 | 500 | 0,04 / 1 | 1 309,38 / 2 618,76 | 40 / 100 | 200 / 500 | 200 / 500 |
| pierre | commun | 5 | 367 | 769 | 1 000 | 2 500 | 0,1 / 2,5 | 2 500 / 5 000 ★ | 100 / 250 | 500 / 1 250 | 400 / 1 000 |
| charbon | peu-commun | 22 | 1 614 | 3 385 | 3 100 | 15 000 | 0,44 / 11 | 7 663,69 / 15 327,38 | 440 / 1 100 | 2 200 / 5 500 | 1 240 / 3 100 |
| gres | commun | 8 | 587 | 1 231 | 1 300 | 2 500 | 0,16 / 4 | 3 750 / 7 500 ★ | 160 / 400 | 800 / 2 000 | 520 / 1 300 |
| minerai_fer | peu-commun | 50 | 3 668 | 7 694 | 4 700 | 15 000 | 1 / 25 | 14 033,55 / 28 067,1 | 1 000 / 2 500 | 5 000 / 12 500 | 1 880 / 4 700 |
| granite | peu-commun | 16 | 1 174 | 2 462 | 2 700 | 2 500 | 0,32 / 8 | 6 060,75 / 12 121,51 | 320 / 800 | 1 600 / 4 000 | 1 000 / 2 500 |
| rubis | epique | 650 | 47 690 | 100 016 | 51 000 | 60 000 | 13 / 325 | 92 896,84 / 185 793,68 | 13 000 / 32 500 | 65 000 / 162 500 | 20 400 / 51 000 |
| minerai_or | rare | 110 | 8 071 | 16 926 | 14 000 | 15 000 | 2,2 / 55 | 25 089,34 / 50 178,67 | 2 200 / 5 500 | 11 000 / 27 500 | 5 600 / 14 000 |
| emeraude | legendaire | 1400 | 102 718 | 215 418 | 75 000 | 60 000 | 28 / 700 | 163 507,4 / 327 014,79 | 28 000 / 70 000 | 140 000 / 350 000 | 24 000 / 60 000 |
| diamant | legendaire | 3200 | 234 784 | 492 384 | 110 000 | 60 000 | 64 / 1 600 | 300 000 / 600 000 ★ | 64 000 / 160 000 | 320 000 / 800 000 | 24 000 / 60 000 |
| quartz | peu-commun | 70 | 5 136 | 10 771 | 5 600 | 15 000 | 1,4 / 35 | 17 982,3 / 35 964,6 | 1 400 / 3 500 | 7 000 / 17 500 | 2 240 / 5 600 |
| obsidienne | peu-commun | 40 | 2 935 | 6 155 | 4 200 | 2 500 | 0,8 / 20 | 11 905,77 / 23 811,53 | 800 / 2 000 | 4 000 / 10 000 | 1 000 / 2 500 |
| minerai_argent | rare | 260 | 19 076 | 40 006 | 22 000 | 15 000 | 5,2 / 130 | 47 290,1 / 94 580,19 | 5 200 / 13 000 | 26 000 / 65 000 | 6 000 / 15 000 |
| saphir | epique | 1900 | 152 513 | 292 353 | 88 000 | 60 000 | 38 / 950 | 204 769,58 / 409 539,15 | 38 000 / 95 000 | 190 000 / 475 000 | 24 000 / 60 000 |
| minerai_platine | rare | 520 | 52 504 | 80 012 | 31 000 | 15 000 | 10,4 / 260 | 78 811,7 / 157 623,4 | 10 400 / 26 000 | 52 000 / 130 000 | 6 000 / 15 000 |
| amethyste | epique | 2600 | 322 322 | 400 062 | 100 000 | 60 000 | 52 / 1 300 | 258 013,19 / 516 026,38 | 52 000 / 130 000 | 260 000 / 650 000 | 24 000 / 60 000 |
| fer_meteorique | legendaire | 5200 | 800 124 | 800 124 | 150 000 | — | 104 / 2 600 | 429 994 / 859 988 | 104 000 / 260 000 | 520 000 / 1 300 000 | 60 000 / 150 000 |
| cristal_ancien | legendaire | 9000 | 1 695 330 | 1 695 330 | 190 000 | — | 180 / 4 500 | 644 190,18 / 1 288 380,36 | 180 000 / 450 000 | 900 000 / 2 250 000 | 76 000 / 190 000 |

★ = exemple donné par le propriétaire (non validé).

## 2. Boucles et planchers (code actuel : rune ≥ 10 × revente + 1 ; bombe ≥ revente max. de ses matériaux + 1)

| Barème | Runes dont le prix monterait d'office | Bombes dont le prix monterait d'office | Revente > plafond de saisie actuel (100 000 / u) | Aller-retour achat → revente |
|---|---|---|---|---|
| A actuel | aucune | aucune | non | perte ≥ 96 % |
| B exemples | terre_meuble 4 500 → 7 857 · argile 6 300 → 13 094 · pierre 10 000 → 25 000 · charbon 31 000 → 76 637 · gres 13 000 → 37 500 · minerai_fer 47 000 → 140 336 · granite 27 000 → 60 608 · rubis 510 000 → 928 968 · minerai_or 140 000 → 250 893 · emeraude 750 000 → 1 635 074 · diamant 1 100 000 → 3 000 000 · quartz 56 000 → 179 823 · obsidienne 42 000 → 119 058 · minerai_argent 220 000 → 472 901 · saphir 880 000 → 2 047 696 · minerai_platine 310 000 → 788 117 · amethyste 1 000 000 → 2 580 132 · fer_meteorique 1 500 000 → 4 299 940 · cristal_ancien 1 900 000 → 6 441 902 | petard_terre 500 → 1 309 · bombe_roche 2 500 → 11 906 · charge_minerai 15 000 → 78 812 · charge_gemmes 60 000 → 300 000 | emeraude, diamant, saphir, amethyste, fer_meteorique, cristal_ancien | perte ≥ 50 % |
| C ×20 base | aucune | charge_gemmes 60 000 → 64 000 | fer_meteorique, cristal_ancien | perte ≥ 60 % |
| C ×100 base | minerai_fer 47 000 → 50 000 · rubis 510 000 → 650 000 · emeraude 750 000 → 1 400 000 · diamant 1 100 000 → 3 200 000 · quartz 56 000 → 70 000 · minerai_argent 220 000 → 260 000 · saphir 880 000 → 1 900 000 · minerai_platine 310 000 → 520 000 · amethyste 1 000 000 → 2 600 000 · fer_meteorique 1 500 000 → 5 200 000 · cristal_ancien 1 900 000 → 9 000 000 | bombe_roche 2 500 → 4 000 · charge_minerai 15 000 → 52 000 · charge_gemmes 60 000 → 320 000 | emeraude, diamant, saphir, amethyste, fer_meteorique, cristal_ancien | perte ≥ 60 % |
| D ancré | aucune | aucune | non | perte ≥ 60 % |

## 3. Revente de TOUS les matériaux d'une saison (blocs au clic seulement, #129) — part des pièces gagnées dans la saison

| Profil | Profondeur | Matériaux | A actuel | B exemples | C ×20 base | C ×100 base | D ancré |
|---|---|---|---|---|---|---|---|
| Occasionnel | 286 m | 285 | 288 (0,02 %) | 2 809 578 (169 %) | 288 131 (17 %) | 1 440 654 (87 %) | 446 469 (27 %) |
| Casual quotidien | 624 m | 623 | 962 (0,01 %) | 8 276 313 (58 %) | 961 908 (7 %) | 4 809 539 (34 %) | 1 193 323 (8 %) |
| Régulier | 682 m | 629 | 1 018 (0,01 %) | 8 606 361 (55 %) | 1 017 998 (6 %) | 5 089 988 (32 %) | 1 230 356 (8 %) |
| Assidu | 1727 m | 1 603 | 4 163 (0,00 %) | 29 526 795 (22 %) | 4 162 882 (3 %) | 20 814 410 (16 %) | 3 960 216 (3 %) |
| Bot nocturne | 2668 m | 2 667 | 7 592 (0,00 %) | 52 287 686 (21 %) | 7 591 634 (3 %) | 37 958 169 (15 %) | 6 941 457 (3 %) |

## 4. Auto-Dig hors ligne : 4 h d'absence (plafond), tirage neutre du catalogue publié — matériaux et revente

| Profondeur | Dégâts Auto-Dig/s | Blocs | A actuel | B exemples | C ×20 base | C ×100 base | D ancré |
|---|---|---|---|---|---|---|---|
| 100 m | 6 | 223 | 210 | 2 140 824 | 209 905 | 1 049 524 | 370 743 |
| 100 m | 20 | 734 | 691 | 7 046 480 | 690 897 | 3 454 487 | 1 220 295 |
| 300 m | 6 | 64 | 88 | 820 087 | 88 411 | 442 057 | 120 971 |
| 300 m | 20 | 214 | 296 | 2 742 166 | 295 626 | 1 478 129 | 404 496 |
| 650 m | 6 | 26 | 74 | 526 509 | 74 250 | 371 248 | 69 201 |
| 650 m | 20 | 89 | 254 | 1 802 281 | 254 162 | 1 270 810 | 236 879 |

## 5. Report intersaison : pièces de fin de saison (remises à 0) converties en matériaux, revendues au début de la suivante

Les pièces, la profondeur et les améliorations repartent de zéro chaque saison ; l'inventaire est permanent. Pièces reportées = pièces dépensées × (revente ÷ achat), limitées par le stock commun. Repère : Pioche 1 → 5 = 2 450 pièces.

| Pièces en fin de saison | A actuel (pierre) | B exemples (pierre) | C ×20 base (pierre) | C ×100 base (pierre) | D ancré (pierre) |
|---|---|---|---|---|---|
| 22 000 | 880 (8 800 u.) | 10 000 (4 u.) | 8 800 (88 u.) | 8 500 (17 u.) | 8 800 (22 u.) |
| 1 000 000 | 40 000 (400 000 u.) | 500 000 (200 u.) | 400 000 (4 000 u.) | 400 000 (800 u.) | 400 000 (1 000 u.) |
| 11 300 000 | 452 000 (4 520 000 u.) | 5 650 000 (2 260 u.) | 4 520 000 (45 200 u.) | 4 520 000 (9 040 u.) | 4 520 000 (11 300 u.) |

Sans plafond, le report ne dépend que du rapport revente/achat et du stock commun, PAS du niveau des prix : un plafond quotidien de revente (en pièces) ou une limite d'achat sur 24 h est le vrai garde-fou.

## 6. Inventaire réel actuel (1 compte(s) détenteur(s), 223 matériaux)

| A actuel | B exemples | C ×20 base | C ×100 base | D ancré |
|---|---|---|---|---|
| 1 275 | 8 404 547 | 1 274 520 | 6 372 600 | 1 180 300 |
