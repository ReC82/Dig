# Audit Auto-Dig et gemmes (#129, 19/12/2026) — annexe chiffrée

Généré par `node tools/balance/autodig-gems-129-sim.js --runs 60 --seasons 4`. Lecture seule, aucune valeur du jeu modifiée.

## 1. Coûts cumulés par branche (barème publié v1 = code du jeu)

| Branche | Remise à 0 | Niveaux | Coût total | Coût des 3 derniers niveaux | Effet au max |
|---|---|---|---|---|---|
| ⛏ Pioche | chaque saison | 1→15 | 1 946 450 🪙 | 1 500 000 🪙 | 15 dégâts/clic |
| 🍀 Chance | chaque saison | 0→12 | 520 050 🪙 | 413 000 🪙 | poids rares ×2,2 |
| 🎒 Sac | chaque saison | 0→12 | 622 170 🪙 | 490 000 🪙 | pièces ×4,6 |
| ⚙ Auto-Dig | chaque saison | 0→6 | 3 800 🪙 + 65 💎 | 61 💎 | 6 dégâts/s (+ reliques, ≤ 20) |
| 🔋 Capacité pioche | jamais | 0→7 | 605 💎 | 530 💎 | réserve ×15 |
| ⚡ Vitesse pioche | jamais | 0→7 | 605 💎 | 530 💎 | recharge ×0,3 |

Auto-Dig niveau par niveau :

| Niveau | Prix | Cumul 💎 | Dégâts/s ajoutés | 💎 par dégât/s |
|---|---|---|---|---|
| 0→1 | 800 🪙 | 0 | +1 | — |
| 1→2 | 3 000 🪙 | 0 | +1 | — |
| 2→3 | 4 💎 | 4 | +1 | 4 |
| 3→4 | 8 💎 | 12 | +1 | 8 |
| 4→5 | 18 💎 | 30 | +1 | 18 |
| 5→6 | 35 💎 | 65 | +1 | 35 |

Lecture : la pioche, la Chance et le Sac se paient en pièces, qui deviennent surabondantes en fin de saison ; l'Auto-Dig 3→6 coûte 65 💎 **chaque semaine**, et le dernier niveau (35 💎) coûte 54 % du total pour +1 dégât/s.

## 1 bis. Gemmes par bloc selon la profondeur (calcul exact, catalogue publié)

| Profondeur | 💎 par bloc (Chance 0) | 💎 par bloc (Chance 12) | Blocs pour 58 💎 (65 − série complète 7), Chance 12 | Blocs pour 21 💎 (barème D 28 − 7), Chance 12 |
|---|---|---|---|---|
| 35 m | 2,1 % | 4,4 % | 1 332 | 482 |
| 70 m | 3,1 % | 5,9 % | 984 | 356 |
| 120 m | 3,5 % | 6,8 % | 852 | 309 |
| 200 m | 3,1 % | 6 % | 965 | 349 |
| 300 m | 3 % | 5,7 % | 1 023 | 370 |
| 500 m | 2,9 % | 5,3 % | 1 085 | 393 |
| 700 m | 2,9 % | 5,2 % | 1 110 | 402 |
| 1000 m | 2,9 % | 5,2 % | 1 115 | 404 |

Lecture : au-delà de 120 m, un bloc donne une gemme environ 1 fois sur 18 avec la Chance au maximum. Maximiser l'Auto-Dig chaque semaine demande ≈ 1 000 à 1 100 blocs au-delà de 120 m ; en bêta, les joueurs les plus actifs détruisent 250 à 500 blocs par semaine (classements S50–S51).

## 2. Gemmes gagnées et Auto-Dig atteint — barème actuel

Nouveau joueur, 4 saisons de 7 jours consécutives, 60 joueurs par profil (médianes). Les gemmes non dépensées passent à la saison suivante (plafond 100). Le joueur achète l'Auto-Dig dès que ses gemmes suffisent (aucun autre achat en gemmes).

| Profil | Saison | 💎 gagnées (blocs / série / missions / objectif) | Profondeur max | Auto-Dig fin | Part des joueurs à 6 | Heure de jeu du niveau 6 | 💎 restantes |
|---|---|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | S1 | 18 (14 / 0 / 4 / 1) | 306 m | 4 | 0 % | — | 6 |
| Occasionnel (2 × 6 min/j, 5 j/7) | S2 | 21 (16 / 1 / 4 / 0) | 337 m | 4 | 0 % | — | 10 |
| Occasionnel (2 × 6 min/j, 5 j/7) | S3 | 20 (15 / 1 / 4 / 0) | 351 m | 4 | 0 % | — | 9 |
| Occasionnel (2 × 6 min/j, 5 j/7) | S4 | 22 (19 / 1 / 3 / 0) | 363 m | 5 | 0 % | — | 6 |
| Casual quotidien (3 × 10 min/j) | S1 | 48 (33 / 7 / 6 / 1) | 672 m | 5 | 2 % | 2,8 h | 18 |
| Casual quotidien (3 × 10 min/j) | S2 | 49 (36 / 7 / 6 / 0) | 720 m | 6 | 62 % | 3 h | 15 |
| Casual quotidien (3 × 10 min/j) | S3 | 55 (43 / 7 / 5 / 0) | 792 m | 6 | 67 % | 2,5 h | 21 |
| Casual quotidien (3 × 10 min/j) | S4 | 61 (47 / 7 / 7 / 0) | 821 m | 6 | 82 % | 2 h | 20 |
| Régulier (1 h/j + 1 h onglet) | S1 | 50 (36 / 7 / 7 / 1) | 733 m | 5 | 2 % | 10,1 h | 20 |
| Régulier (1 h/j + 1 h onglet) | S2 | 55 (42 / 7 / 6 / 0) | 784 m | 6 | 87 % | 10,1 h | 12 |
| Régulier (1 h/j + 1 h onglet) | S3 | 60 (48 / 7 / 5 / 0) | 858 m | 6 | 80 % | 10,7 h | 13 |
| Régulier (1 h/j + 1 h onglet) | S4 | 64 (50 / 7 / 7 / 0) | 903 m | 6 | 87 % | 8,2 h | 21 |
| Assidu (3 h/j + 4 h onglet) | S1 | 117 (102 / 7 / 7 / 1) | 1 934 m | 6 | 100 % | 21,3 h | 52 |
| Assidu (3 h/j + 4 h onglet) | S2 | 145 (132 / 7 / 6 / 0) | 2 334 m | 6 | 100 % | 0,3 h | 100 |
| Assidu (3 h/j + 4 h onglet) | S3 | 184 (172 / 7 / 5 / 0) | 2 699 m | 6 | 100 % | 0 h | 100 |
| Assidu (3 h/j + 4 h onglet) | S4 | 237 (223 / 7 / 7 / 0) | 3 275 m | 6 | 100 % | 0 h | 100 |

Lecture : les gemmes viennent surtout des blocs de gemmes (rubis ≥ 35 m, émeraude ≥ 70 m, diamant ≥ 120 m, 1 💎 chacun ; saphir, améthyste et cristal n'en donnent pas) et de la série quotidienne (7 💎/semaine si elle est complète). Les missions du simulateur suivent l'ancien tirage du navigateur : en production, les missions graduées (#68) n'ont versé **aucune** gemme du 08/12 au 19/12.

## 3. Barèmes comparés (Auto-Dig 3→6)

Médianes ; « S1 » = première semaine d'un nouveau joueur, « S4 » = quatrième semaine (gemmes reportées).

| Barème | Profil | Part à 6 en S1 | Part à 6 en S4 | Heure du niveau 6 (S4) | Auto-Dig moyen sur la saison (S4) | 💎 restantes fin S4 | 💎 dépensées en Auto-Dig (S4) |
|---|---|---|---|---|---|---|---|
| Actuel : 4 / 8 / 18 / 35 💎 (65), remis à 0 chaque saison | Occasionnel | 0 % | 0 % | — | 3,8 | 6 | 30 |
| Actuel : 4 / 8 / 18 / 35 💎 (65), remis à 0 chaque saison | Casual quotidien | 2 % | 82 % | 2 h | 5,2 | 20 | 65 |
| Actuel : 4 / 8 / 18 / 35 💎 (65), remis à 0 chaque saison | Régulier | 2 % | 87 % | 8,2 h | 5,3 | 21 | 65 |
| Actuel : 4 / 8 / 18 / 35 💎 (65), remis à 0 chaque saison | Assidu | 100 % | 100 % | 0 h | 6 | 100 | 65 |
| A. Courbe réduite : 3 / 5 / 8 / 12 💎 (28), remis à 0 | Occasionnel | 2 % | 53 % | 0,8 h | 4,5 | 6 | 28 |
| A. Courbe réduite : 3 / 5 / 8 / 12 💎 (28), remis à 0 | Casual quotidien | 100 % | 100 % | 0 h | 6 | 100 | 28 |
| A. Courbe réduite : 3 / 5 / 8 / 12 💎 (28), remis à 0 | Régulier | 100 % | 100 % | 0 h | 6 | 100 | 28 |
| A. Courbe réduite : 3 / 5 / 8 / 12 💎 (28), remis à 0 | Assidu | 100 % | 100 % | 0 h | 6 | 100 | 28 |
| B. Mixte : 4 / 8 / 18 / 35 💎 OU 150 k / 400 k / 1 M / 2,5 M 🪙 | Occasionnel | 2 % | 2 % | 0,9 h | 3,8 | 8 | 30 |
| B. Mixte : 4 / 8 / 18 / 35 💎 OU 150 k / 400 k / 1 M / 2,5 M 🪙 | Casual quotidien | 100 % | 100 % | 0,5 h | 5,8 | 57 | 65 |
| B. Mixte : 4 / 8 / 18 / 35 💎 OU 150 k / 400 k / 1 M / 2,5 M 🪙 | Régulier | 100 % | 100 % | 0,2 h | 6 | 62 | 65 |
| B. Mixte : 4 / 8 / 18 / 35 💎 OU 150 k / 400 k / 1 M / 2,5 M 🪙 | Assidu | 100 % | 100 % | 0 h | 6 | 100 | 65 |
| C. Permanent : 4 / 8 / 18 / 35 💎, niveau conservé entre saisons | Occasionnel | 0 % | 98 % | 0,1 h | 5,9 | 22 | 35 |
| C. Permanent : 4 / 8 / 18 / 35 💎, niveau conservé entre saisons | Casual quotidien | 2 % | 100 % | 0 h | 6 | 100 | 0 |
| C. Permanent : 4 / 8 / 18 / 35 💎, niveau conservé entre saisons | Régulier | 2 % | 100 % | 0 h | 6 | 100 | 0 |
| C. Permanent : 4 / 8 / 18 / 35 💎, niveau conservé entre saisons | Assidu | 100 % | 100 % | 0 h | 6 | 100 | 0 |
| D. Recommandé : 3 / 5 / 8 / 12 💎 OU 100 k / 300 k / 800 k / 2 M 🪙, remis à 0 | Occasionnel | 2 % | 55 % | 0,8 h | 4,5 | 6 | 28 |
| D. Recommandé : 3 / 5 / 8 / 12 💎 OU 100 k / 300 k / 800 k / 2 M 🪙, remis à 0 | Casual quotidien | 100 % | 100 % | 0 h | 6 | 100 | 28 |
| D. Recommandé : 3 / 5 / 8 / 12 💎 OU 100 k / 300 k / 800 k / 2 M 🪙, remis à 0 | Régulier | 100 % | 100 % | 0 h | 6 | 100 | 28 |
| D. Recommandé : 3 / 5 / 8 / 12 💎 OU 100 k / 300 k / 800 k / 2 M 🪙, remis à 0 | Assidu | 100 % | 100 % | 0 h | 6 | 100 | 28 |

Lecture : « Heure du niveau 6 » = heures de jeu (actif + onglet ouvert) depuis le début de la saison. « 💎 restantes » = gemmes disponibles pour d'autres usages (arbres de la pioche, futurs usages du village).

## 4. Effet de l'Auto-Dig sur la production et le classement

Même joueur, même graine : Auto-Dig plafonné à 2 (sans gemmes) contre Auto-Dig 6 offert dès le début (borne haute de l'avantage). Le classement compte les blocs « à la main » (un bloc frappé à la main compte même si l'Auto-Dig l'a aidé, #118).

| Profil | Blocs à la main (AD ≤ 2) | Blocs à la main (AD 6) | Écart classement | Profondeur (AD ≤ 2 → 6) | Pièces gagnées (AD ≤ 2 → 6) |
|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | 296 | 322 | +8,6 % | 297 → 323 m (+8,6 %) | 1 387 398 → 2 827 817 (+103,8 %) |
| Casual quotidien (3 × 10 min/j) | 657 | 685 | +4,3 % | 658 → 686 m (+4,3 %) | 15 350 940 → 20 256 932 (+32 %) |
| Régulier (1 h/j + 1 h onglet) | 665 | 682 | +2,6 % | 694 → 755 m (+8,8 %) | 16 559 173 → 21 911 102 (+32,3 %) |
| Assidu (3 h/j + 4 h onglet) | 1 783 | 1 824 | +2,3 % | 1 844 → 1 961 m (+6,3 %) | 188 334 590 → 219 476 894 (+16,5 %) |

Lecture : l'Auto-Dig pèse surtout quand la pioche est émoussée (réserve vide : 1 dégât/coup) et quand l'onglet reste ouvert sans cliquer ; il ne compte jamais seul pour le classement.

