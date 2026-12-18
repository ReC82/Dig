# Ticket #148 — annexe : audit économique reproductible (simulations, phase 3)

- Ticket : #148 (branche `feature/148-gamedev-craft`), session du 18/12/2026.
- Outil : `tools/balance/gamedev-craft-148-sim.js` · test : `test/gamedev-craft-148-sim.test.js`.
- **Étude en lecture seule.** Aucun prix, taux, réglage, catalogue ni donnée de production n'est modifié. Aucune dépense
  d'IA, aucune image, aucun serveur lancé. `Changelog-joueur: aucun (étude et outil de simulation, rien de visible en jeu)`.
- Seul changement hors de l'outil : deux crochets **facultatifs** ajoutés à `tools/balance/economy-sim.js`
  (`onBlock` reçoit en plus « bloc manuel ? » et l'état de la saison ; nouveau `onDayEnd` en fin de journée). Sans crochet,
  le comportement est identique : les tests existants des simulateurs (economy-sim, collection-drop-sim,
  rebalance-129-sim, chest-audit-147, resource-sim-52) passent sans modification (29/29).

## 1. Reproduire

```
node tools/balance/gamedev-craft-148-sim.js --runs 100 --seed 148            # tout (≈ 100 s, ≈ 130 Mo de mémoire)
node tools/balance/gamedev-craft-148-sim.js --runs 20 --only matrix --horizons 1,7   # rapide
node tools/balance/gamedev-craft-148-sim.js --profiles p10,p30 --only matrix,village
npm test -- test/gamedev-craft-148-sim.test.js                               # < 1 s
```

- Graine 148. Joueur n° r (0…99) : hasard du jeu mulberry32(148 × 100 003 + r) ; collection : mulberry32((148 × 7 919 + r) × 31 + 1).
  Les mêmes graines servent à tous les profils et horizons ; deux exécutions donnent exactement les mêmes tableaux
  (vérifié : sortie identique entre deux exécutions complètes ; test de déterminisme).
- 100 joueurs par case (les 4 horizons, 90 j compris) ; section « sensibilité » : 50 joueurs par ligne.
- Durées mesurées (machine partagée) : matrice complète 100,3 s, mémoire maximale 133 Mo ; la case la plus lourde
  (300 min/j × 90 j) prend 46 s.

## 2. Méthode et hypothèses

**Moteur réutilisé** (rien n'est recopié) : `economy-sim.js` (vrai code du jeu chargé en vm : blocs v3 publiés, probabilités,
PV tirés à part de la nature #32, coffres de la mine, reliques, récompenses quotidiennes, missions, Auto-Dig, gains hors
ligne 4 h, pioche à charges) avec les règles de production de #129 (`rebalance-129-sim.prodRules()` : coffres v2 publiés,
boutique de fragments suspendue, coûts ×1). Fonctions réelles en plus : `villageGrid.scaleRecipe` (extensions ×1,5),
catalogue des bombes `server/bombs.js`, `spendFragments` (achat des reliques).

**Relevés de production** (copie `.backup` en lecture seule du 18/12, agrégats anonymes, supprimée en fin de session) :

| Élément | Valeur |
|---|---|
| Pioche | 5 000 charges, +1 / 10 s, reprise dès 1 charge (#145), recharge 3 × (1 + 5 %/m) par charge ; arbres en gemmes capacité / vitesse 5–10–20–40–80–150–300 |
| Réglages | `upgrade_cost_multiplier` 1, `coin_gain_multiplier` 1, `fragment_drop_multiplier` 1, `gems_cap` 100, coffres boutique 800 / 15 000 / 80 000 (antique 5/saison) |
| Runes (#144, après ×10 du 18/12) | 45 000 (terre meuble) … 470 000 (fer) … 19 M (cristal) ; 1 rune = 10 blocs manuels convertis |
| Bombes (#146, ×10 du 18/12) | 5 000 / 25 000 / 150 000 / 600 000 |
| Revente / achat des matériaux (#134) | 2 % / 50 % de la récompense de base ; **0 vente réelle, stock commun 0, 0 achat** ; 1 seul compte détient des matériaux (200) |
| Mon village (#136) | terrain 5 000 + 40 pierre, 25 grès, 10 charbon ; maison 8 000 + 60 pierre, 30 granite, 15 fer ; extension 8 000 (×1,5 chacune) ; entrepôt, atelier, parcelle cultivable, fontaine ; forge / incubateur « Bientôt » |
| Collection de la semaine (2026-W51) | 3 communs 4 %, 2 peu communs 2 %, rare 2 % + 0,1 pt, légendaire 3 % + 0,3 pt (même barème que S50) |

**Profils** (tous inscrits, 7 j/7, arrivée le lundi d'ouverture d'une saison) :

| Profil | Temps | Clics/s | Bonus pub | Bonus du jour #68 | Recharges | Coffres boutique | Runes | Village |
|---|---|---|---|---|---|---|---|---|
| 10 min/j | 2 × 5 min | 4 | non | non (missions calibrées 30 min) | non | non | non | oui |
| 30 min/j | 3 × 10 min | 5 | oui | oui | non | non | non | oui |
| 120 min/j | 2 × (45 min + 15 min onglet) | 5 | oui | oui | 25 % à chaque panne | ≤ 30 / saison | non | oui |
| 300 min/j | 3 × (1 h + 40 min onglet) | 6 | oui | oui | 50 % à chaque panne | ≤ 300 / saison | 1 rune de fer / jour une fois tout au max | oui |

Politique d'achat commune : l'amélioration la moins chère dès qu'elle est payable (moteur #49) ; Auto-Dig en gemmes dès que
possible ; en fin de journée : village dans l'ordre (terrain → maison → extension → bâtiment…, 15 étapes), puis runes,
puis arbres de la pioche (seulement quand l'Auto-Dig de la saison est complet, ou avec le surplus au-dessus du plafond de
gemmes le dernier jour) ; coffres de boutique selon `buyShopChests` (#49 : antique puis rare, en cours de saison une fois
tout au max) ; **aucune vente ni aucun achat de matériaux, aucune bombe** (rentabilité étudiée à part, § A3).

**Saisons et horizons.** Le code remet à zéro à chaque saison de 7 jours : pièces, profondeur, améliorations, Auto-Dig ;
plafonne les gemmes à 100 ; conserve fragments, reliques, inventaire de matériaux (#132), village (#136), arbres de la
pioche, trophées (#100), stocks de runes et de bombes. Horizon 1 j = premier jour ; 7 j = une saison ; 30 j = 4 saisons
+ 2 jours ; 90 j = 12 saisons + 6 jours. Les valeurs « cumulées » additionnent les saisons ; « profondeur actuelle » est
celle de la saison en cours (d'où 148 m à 30 j pour le 10 min/j, 2 jours après une remise à zéro). « Perdues aux remises à
zéro » compte le solde de chaque saison terminée (y compris celle qui finit pile à l'horizon).

**Mesures « butin »** (méthode loot) : 1re récompense utile = premier fragment ou premier objet de collection (minutes
jouées) ; plus longue sécheresse = plus long écart entre deux fragments/objets, **fin d'horizon comprise** (runs inachevés
visibles) ; part sans fragment à l'horizon ; part des doublons (0 par construction pour la collection de la semaine) ;
contrôle (1 − p)^n ; bornes (plafond de gemmes, limite antique 5, 7/7 → trophée unique).

## 3. Résultats clés (médianes, 100 joueurs, graine 148)

| | 10 min/j | 30 min/j | 120 min/j | 300 min/j |
|---|---|---|---|---|
| Profondeur à 7 j | 285 m | 621 m | 1 257 m | 2 477 m |
| Blocs au clic : 7 j · 90 j | 284 · 4 097 | 620 · 8 806 | 1 236 · 23 250 | 2 388 · 39 333 |
| Tout au max (Pioche 15 / Sac 12 / Chance 12) | non à 7 j (13/12/12) | oui (≈ J3 ; 1,3 h selon #129) | oui (J2) | oui (J1) |
| Coups à pleine puissance (7 j) | 100 % | 89 % | 94 % | 93 % |
| Pièces gagnées (7 j) | 2,2 M | 15,6 M | 108,5 M | 757,5 M |
| Part des pièces effacées aux remises à zéro (7 j · 90 j) | 10 % · 16 % | 80 % · 80 % | 83 % · 88 % | 87 % · 87 % |
| Fragments (niveaux de reliques sur 30) à 90 j | 24 (2) | 63 (5) | 2 735 (30) | 16 783 (30) |
| Fragments sans usage à 90 j | 6 | 9 | 1 118 | 15 166 |
| Gemmes à 90 j : gagnées · Auto-Dig · arbres · perdues au plafond | 322 · 318 · 0 · 0 | 603 · 565 · 25 · 0 | 1 754 · 845 · 610 · 199 | 3 047 · 845 · 610 · 1 417 |
| Série 7/7 de la semaine (part des saisons ; jour médian) | 38 % (J4–J5) | 100 % (J3) | 100 % (J1–J2) | 100 % (J1 ; 77 % dès le 1er jour) |
| Village complet (15 étapes) | J44 | J23 | J15 | J13 |
| 1er fragment (minutes jouées) ; part sans fragment à 7 j | 26 min ; 20 % | 26 min ; 0 % | 52 min ; 0 % | 55 min ; 0 % |
| Plus longue sécheresse fragment/objet (90 j, minutes jouées) | 58 min (≈ 6 jours de jeu) | 3 h | 10 h | 17,2 h |

## 4. Constats classés

Étiquettes : *observé (simulation)* = mesuré par l'outil ; *inféré* = déduit du code ou des chiffres, non simulé ;
*non testé* = hypothèse à vérifier. Chaque constat est rattaché aux tickets existants, avec accord (✅) ou nuance/contradiction (⚠️).

### P0 — aucun

Aucun blocage ni faille observé : aucune boucle ne crée plus de valeur qu'elle n'en coûte (revente ≤ 0,006 % du prix d'une
rune ; achat → revente des matériaux −96 %), le jeu gratuit reste jouable et non pénalisé par l'absence (10 min/j : 285 m
et quasiment tout au max en 7 jours, 100 % des coups à pleine puissance, premier objet de collection en ≈ 1 min, rien de
perdu hors pièces de saison), et aucun levier payant en argent réel n'existe aujourd'hui (pas de pay-to-win). *observé + inféré*

### P1

1. **Les pièces n'ont plus de valeur dès les 1ers jours (tout est au max entre J1 et J3) pour tout joueur ≥ 30 min/j** : 80 à 88 % de toutes les pièces
   gagnées sont effacées aux remises à zéro (30 min/j : 12,5 M sur 15,6 M en une semaine ; 300 min/j : 658 M). Tous les puits
   existants réunis (village : 99 000 pièces pour le plan entier ; runes ; recharges ; coffres de boutique) pèsent < 15 %.
   Conséquence : tout nouveau prix fixe en pièces (village, chaînes de production, VIP) est insignifiant dès que tout est au max (J1 à J3). *observé* —
   #129 §2 ✅ (11 M restants pour le casual ; ici 12,5 M), #147 ✅ (coffres fixes sans valeur), #136 ⚠️ (le barème provisoire
   du village en pièces ne freine personne : au plus 0,8 % des pièces gagnées).
2. **Le coffre rare de la boutique est un convertisseur illimité pièces → fragments → reliques permanentes**, le plus gros
   levier de classement après les recharges : un joueur 30 min/j qui ouvre ≤ 300 coffres par saison avec ses pièces sans usage
   obtient 1 083 fragments et 25 niveaux de reliques **dès la 1re semaine** (+32 % de blocs au clic) ; sans coffres de boutique,
   le 300 min/j perd −31 %. Les fragments divergent fortement selon le temps : 24 (10 min/j) contre 2 735 (120 min/j) en 90 j,
   ×114 pour ×12 de temps (Aimant à éclats + lignes « objet de collection » = 5 fragments une fois les origines complètes).
   Pas de pay-to-win (aucun argent réel), mais un avantage « informé » durable et invisible pour le joueur gratuit. *observé* —
   #147 ⚠️ nuance : #147 juge les coffres de boutique « presque abandonnés » au regard des pièces rendues (31 %) ; leur vraie
   valeur est en fragments (cohérent avec les ≈ 960 coffres rares ouverts début novembre relevés par #147) ; #49/#69 ✅
   (boutique de fragments suspendue, mais la même conversion reste ouverte par le coffre rare, sans limite par saison).
3. **Les recharges en pièces restent le premier levier des joueurs intensifs** : 300 min/j sans recharge = −53,5 % de blocs
   au clic (14 % de coups à pleine puissance) ; les recharges ne coûtent que 11 % de ses pièces. *observé* — #129 §3 ✅
   (plafond d'une réserve complète par jour recommandé, non décidé), #71/#109 ✅.
4. **Le marché des matériaux est inerte et le village bute sur les matériaux de surface** : revente à 2 % ⇒ 0 vente réelle,
   stock commun 0, donc aucun achat possible au comptoir (règle « aucun stock artificiel »). Le plan complet du village demande
   515 pierres, 208 grès, 178 granites et 40 terres meubles ; un 10 min/j en mine 76 / 49 / 32 / 8 par saison (la terre meuble
   n'existe qu'en surface : 4 parcelles cultivables = ≈ 5 saisons). Village complet : J44 (10 min/j), J23, J15, J13. Les joueurs
   profonds ne minent ces matériaux qu'en début de saison (remise à 1 m). *observé (simulation) + relevé* — #134 ✅ (revente
   « dérisoire », barème D et plafond quotidien non décidés), #136 ✅ (maison en 2 à 4 jours pour un régulier : ici maison dès
   J7 pour 100 % des 30 min/j, J7 pour 0 % des 10 min/j mais 100 % à J30).
5. **Plus aucun usage des fragments pour les joueurs actifs** : les 30 niveaux de reliques (1 627 fragments) sont atteints
   avant J30 (300 min/j) ou entre J30 et J90 (120 min/j) ; ensuite les fragments s'accumulent (15 166 sans usage à 90 j). À
   l'inverse, 2 fragments (incubateur #135) = 1/12 des fragments d'un 10 min/j sur 90 jours. Un même prix en fragments a donc
   un sens opposé selon le profil. *observé* — #64 (reliques) ✅, #135 ⚠️ (le prix « 2 fragments » est neutre pour les actifs,
   lourd pour l'occasionnel), #81/#100 (sans lien direct).

### P2

6. **Gemmes : l'Auto-Dig de chaque saison absorbe tout pour le joueur gratuit** (10 min/j : 318 des 322 gemmes de 90 j ; Auto-Dig
   niveau 4 seulement en 1re semaine) ; les arbres permanents de la pioche restent hors de portée (0 niveau à 90 j ; 2/2 pour
   30 min/j). Le 7e niveau des arbres (300 gemmes) est **inatteignable** pour tous les profils (plafond 100 + revenu d'une
   saison − 65 gemmes d'Auto-Dig < 300) alors que le 300 min/j détruit 1 417 gemmes au plafond en 90 j. Les arbres n'ont
   aucun effet mesurable sur le classement (recharges et réserve de 5 000 suffisent). *observé (niveaux bloqués à 6) + inféré
   (explication)* — #71 ✅, #49 (plafond des gemmes) ⚠️ borne qui rend un palier inutile.
7. **Bombes (×10)** : la bombe compatible la moins chère coûte ≈ 122 blocs de revenu à 50 m, 14 à 300 m, 5 à 600 m,
   1,2 à 1 700 m ; à 600 m, la recharge d'un bloc moyen est ≈ 8 fois moins chère. Le pétard ne détruit que 1–2 % des
   natures au-delà de 50 m. Une bombe ne compte pas au classement (bloc non manuel) : elle n'achète que du temps, de la
   profondeur et un matériau. *observé (calcul exact) + inféré* — #146 ✅ (pas de pay-to-win, prix ×10 cohérents pour les
   joueurs profonds) ; ⚠️ le pétard est sans intérêt au-delà de la surface.
8. **Runes (×10)** : la revente rend au plus 0,006 % du prix ; 10 fers par rune (470 000) contre ≈ 208 blocs manuels pour
   10 fers naturels à 300 m ; une rune par jour = 42 M en 90 j pour le 300 min/j (0,2 % de ses pièces). Puits négligeable,
   source utile seulement pour une recette précise. *observé (calcul exact + simulation)* — #144 ✅, #134 ✅ (planchers
   anti-boucle jamais déclenchés).
9. **Collection de la semaine** : 7/7 dès le 1er jour pour 77 % des 300 min/j, J1–J2 (120 min/j), J3 (30 min/j) ; le 10 min/j
   complète 38 % des semaines (J4–J5). Contrôle (1 − p)^n correct : sans l'objet commun à 4 % après 10 / 25 / 50 / 75 blocs
   éligibles : 71 / 34 / 17 / 3 % simulés contre 66 / 36 / 13 / 5 % attendus (100 joueurs : écart dans le bruit) ; le dernier
   commun de la chaîne (précédé de 4 tirages) suit la même courbe (66 / 33 / 13 / 6 %). *observé* — #129 §7 ✅ (77 % des
   réguliers le mardi ; quota cumulatif proposé, non décidé), #39 ✅.
10. **Trophées +1 % de pièces sans plafond** : 13 trophées à 90 j pour tout joueur ≥ 30 min/j (≈ 52 par an), 5 pour le
    10 min/j. Sans effet visible tant que les pièces sont surabondantes, mais cumul monotone. *observé (compte) + inféré (effet)*
    — #100 ✅, #81 (cumul des % sans plafond depuis le 06/12) ✅.
11. **Réglages récents neutres pour l'équilibre** : seuil de reprise 0 (#145) ±0,1 % de blocs ; bonus du jour #68 −0,4 %
    (30 min/j) à −1,3 % (300 min/j) s'il est retiré. *observé* — #145 ✅, #68 ✅.
12. **Rythme de butin du 10 min/j** : 1re récompense utile en ≈ 1 min (objet de collection), mais 1er fragment à 26–33 min
    jouées (≈ 3 jours), 85 % sans fragment le 1er jour, 20 % sans fragment après 7 jours, plus longue sécheresse ≈ 1 h de jeu
    (≈ 6 jours) ; 2 niveaux de reliques en 90 jours. Acceptable pour le jeu gratuit, mais la progression permanente de
    l'occasionnel est quasi nulle. *observé* — #49 ✅.
13. **Grands nombres** : un solde de saison atteint ≈ 1,6 G pièces (300 min/j), soit ≈ 1,6 × 10¹¹ centimes, loin de la limite
    des entiers sûrs (9 × 10¹⁵). *inféré, non testé sur `server/wallet.js`* — #113.

## 5. Accords et contradictions avec les études précédentes

| Étude | Point | Ici | Verdict |
|---|---|---|---|
| #129 (09/12) | casual 3 × 10 min : 624 m, tout au max à 1,3 h, ≈ 11 M restants | 621 m, tout au max ≈ J3, 12,5 M effacés | ✅ accord |
| #129 | occasionnel 12 min/j 5 j/7 : 286 m | 10 min/j 7/7 : 285 m | ✅ accord |
| #129 | ne pas réduire la réserve de la pioche | 10 min/j : 100 % de coups à pleine puissance | ✅ accord |
| #129 | recharges = levier anti-abus | −53,5 % sans recharge (300 min/j) | ✅ accord, chiffré pour 300 min/j |
| #129 | collections : quota plutôt que chances plus basses | 7/7 dès J1 pour 77 % des 300 min/j | ✅ accord |
| #134 (18/12) | matériaux/saison ≈ blocs au clic ; revente 0,01–0,02 % des pièces | 258 matériaux pour 284 blocs ; revente 0,02 % | ✅ accord |
| #134 | report intersaison par achat → revente | non simulé (stock commun vide : impossible aujourd'hui) | ✅ accord (garde-fou de fait) |
| #147 (18/12) | coffres de boutique presque abandonnés, rare rend 31 % | leur valeur réelle est en fragments (+32 % de classement pour un 30 min/j en 1 semaine) | ⚠️ nuance importante |
| #146 (18/12) | bombes ×10, pas de pay-to-win | coût 1,2 à 122 blocs de revenu, aucun effet de classement | ✅ accord ; pétard inutile en profondeur |
| #144 (17/12) | runes sans boucle | revente ≤ 0,006 % | ✅ accord |
| #136 (17/12) | maison ≈ 2–4 jours pour un régulier | 30 min/j : maison à J7 (100 %) ; 10 min/j : entre J7 et J30 | ✅ accord ; ⚠️ pièces du barème sans effet |
| #145 (18/12) | seuil 0 = confort | ±0,1 % | ✅ accord |

## 6. Anticipation : village #136, chaînes de production, créatures #135 (aucune implémentation)

- **Ce qui manque aujourd'hui, ce sont des puits qui durent**, pas des prix plus hauts : les pièces sont effacées chaque
  semaine (puits gratuit et massif), les fragments et les gemmes saturent chez les actifs, les matériaux de surface manquent
  à l'occasionnel. Les chiffres ci-dessus donnent l'ordre de grandeur que chaque futur système doit viser.
- **Village / chaînes de production** :
  - un prix fixe en pièces n'a d'effet qu'en J1 ; une recette efficace consomme des **matériaux** (déjà le vrai frein) et/ou
    du **temps** (files de travail `work_slots`, durées) plutôt que des pièces ;
  - une chaîne qui transforme des matériaux de profondeur (abondants chez les actifs : 169 fers/saison pour 300 min/j)
    en matériaux de surface ou en bois rendrait le village moins dépendant du début de saison ;
  - les produits devraient rester **hors classement** (décor, confort, village) pour ne pas recréer un levier pièces → blocs
    comme les recharges ;
  - si l'on veut que les pièces de fin de saison servent, un puits « de fin de saison » non compétitif (conversion vers le
    village) absorberait une part des 80–88 % effacés, sans toucher au classement.
- **Créatures #135** : l'incubateur (12 000 pièces, 2 fragments, 10 quartz, 10 obsidiennes) coûte ≈ 2 saisons
  d'obsidienne à un 10 min/j (5 par saison, 7 quartz) et rien à un actif (24 obsidiennes, 23 quartz par saison à 30 min/j).
  Les œufs apparaissent à 250 m : un 10 min/j ne mine qu'≈ 35 blocs au-delà de 250 m par saison (30 min/j : ≈ 370) ; avec
  une chance p par bloc, P(aucun œuf en une saison) = (1 − p)^35 pour l'occasionnel — p fixe donc l'accès du joueur
  gratuit (à décider avant d'ouvrir le tirage). L'entretien au charbon est faible (28 charbons/saison au minimum).
  Les fragments en surplus des actifs pourraient servir à des soins ou accélérations **cosmétiques**, jamais à un bonus de
  classement.

## 7. Options pour le propriétaire (aucune n'est appliquée ; pas de nouveau prix proposé)

| Sujet | Options | Recommandation | Contrepartie |
|---|---|---|---|
| Pièces sans valeur (P1-1) | a) coûts progressifs des niveaux hauts (#129 §4) ; b) coffres de la mine indexés (#147 D′) ; c) puits de fin de saison non compétitif ; d) statu quo | a + b déjà étudiés ; c à étudier avec le village | a ralentit un peu l'occasionnel (−2,8 % selon #129) |
| Coffre rare = fragments illimités (P1-2) | a) limite par saison comme l'antique ; b) prix indexé ; c) statu quo assumé comme rattrapage, mais expliqué en jeu | a (simple, lisible) | moins de rattrapage pour qui arrive tard ; à décider avec #49/#69 |
| Recharges (P1-3) | plafond quotidien (#129) ou statu quo | plafond (déjà recommandé par #129) | les joueurs intensifs perdent jusqu'à ≈ 50 % de blocs au clic |
| Marché des matériaux (P1-4) | barème D + plafond quotidien (#134) ; recettes du village recalibrées sur les matériaux disponibles ; statu quo | #134 a puis b | revente plus haute = nouvelle source de pièces (voir #134) |
| Fragments saturés (P1-5) | puits cosmétiques (#135/#136), conversion limitée, statu quo | puits cosmétiques non compétitifs | aucune pour l'occasionnel si le prix reste nul pour lui |
| Gemmes (P2-6) | rendre atteignable le 7e niveau (plafond, prix) ou garder | décision de confort, faible priorité | — |

## 8. Limites

- Non modélisé : bonus des souvenirs #81 (hors trophées), PvP #126, compagnies #82, échanges et doubles #93, blocs festifs
  #103 (fragments de décembre), événements mensuels, monuments communautaires, achats au comptoir (stock vide), matériaux
  de l'Auto-Dig hors ligne (9e826b6 : ils **sous-estiment** les matériaux des profils avec Auto-Dig), avant-première #119,
  rerolls, anti-bot et plafond de clics effectifs (les profils restent ≤ 6 clics/s), œufs #135 (tirage éteint).
- Missions : générateur du navigateur (ancien) et non le catalogue serveur gradué #68 ; bonus du jour approché par ×1,10
  constant dès le jour 1 ; bonus pub supposé utilisé à chaque disponibilité (profils ≥ 30 min).
- Comportement : politique d'achat gloutonne (l'amélioration la moins chère d'abord, aucune épargne) ; un vrai joueur
  pourrait économiser pour la maison ou ouvrir des coffres de boutique dès 30 min/j (voir sensibilité). Pas de jours
  manqués (7 j/7) : l'absence n'est mesurée qu'à travers les profils courts.
- Collection : tirage sur tous les blocs (Auto-Dig compris), comme `collection-drop-sim.js` ; le serveur juge l'éligibilité
  sur la profondeur sauvegardée (écart négligeable).
- Statistiques : médianes de 100 joueurs (p10–p90 affichés pour les blocs au clic) ; écarts < 2 % non significatifs.
  Sensibilité : 50 joueurs. Simulation ≠ essai de jeu : aucun joueur réel n'a été observé pour cette annexe.

---

## Annexe — sortie complète de l'outil (`--runs 100 --seed 148`)

### A0. Hypothèses, graines, limites du moteur

- Graine 148 ; joueur n° r : hasard du jeu mulberry32(148 × 100 003 + r), collection mulberry32((148 × 7 919 + r) × 31 + 1). 100 joueurs par case (r = 0…99). Mêmes graines pour tous les profils et horizons.
- Règles : code du jeu du dépôt (blocs v3 publiés, coffres de la mine v2, coûts des améliorations ×1, reliques, récompenses quotidiennes, missions client), pioche 5 000 / 10 s reprise dès 1 charge (#145), plafond de gemmes 100.
- Saison de 7 jours alignée sur l'arrivée du joueur (lundi). Fin de saison : pièces, profondeur, améliorations, Auto-Dig à zéro ; gemmes plafonnées ; fragments, reliques, matériaux, village, arbres de la pioche, trophées conservés.
- Bonus du jour #68 : ×1,10 constant pour les profils ≥ 30 min (missions supposées réussies chaque jour, dès le jour 1) ; trophée #100 : +1 % de pièces par trophée (multiplicatif ici, additif en jeu : écart < 1 %).
- Collection : tirage sur tous les blocs détruits (Auto-Dig compris, comme collection-drop-sim.js) ; inventaire : blocs manuels seulement.

| Profil | Politique |
|---|---|
| 10 min/j | 2 × 5 min, 4 clics/s, sans bonus pub, missions non terminées (calibrées 30 min), améliorations + village, aucun consommable |
| 30 min/j | 3 × 10 min, 5 clics/s, bonus pub, bonus du jour, améliorations + village, pas de recharge ni coffre de boutique |
| 120 min/j | 2 × (45 min actif + 15 min onglet), 5 clics/s, bonus pub et du jour, recharge 25 % à chaque panne, ≤ 30 coffres de boutique/saison |
| 300 min/j | 3 × (1 h actif + 40 min onglet), 6 clics/s, bonus pub et du jour, recharge 50 % à chaque panne, ≤ 300 coffres de boutique/saison, 1 rune de fer/jour une fois tout au max |

### A1. Matrice profils × horizons (médianes)

#### Horizon 1 jour (100 joueurs par case, graine 148)

**Progression**

| Profil | Prof. actuelle | Meilleure prof. (saison) | Blocs au clic cumulés (p10–p90) | Pioche / Sac / Chance / Auto-Dig | Coups à pleine puissance | Pannes | Arbres capacité / vitesse |
|---|---|---|---|---|---|---|---|
| 10 min/j | 68 m | 68 m | 67 (58–78) | 5 / 4 / 4 / 2 | 100 % | 0 | 0 / 0 |
| 30 min/j | 188 m | 188 m | 187 (169–201) | 10 / 10 / 10 / 3 | 100 % | 0 | 0 / 0 |
| 120 min/j | 307 m | 307 m | 300 (236–363) | 12 / 11 / 12 / 4 | 67 % | 192 | 0 / 0 |
| 300 min/j | 464 m | 464 m | 442 (310–594) | 15 / 12 / 12 / 4 | 49 % | 573 | 0 / 0 |

**Pièces (gagnées et puits)**

| Profil | Gagnées | Améliorations | Recharges | Coffres boutique | Village | Runes | Perdues aux remises à zéro (dont fin d’horizon si fin de saison) | Part perdue | Solde (saison en cours) |
|---|---|---|---|---|---|---|---|---|---|
| 10 min/j | 14 k | 12 k | 0 | 0 | 0 | 0 | 0 | 0 % | 1 369 |
| 30 min/j | 625 k | 562 k | 0 | 0 | 5 000 | 0 | 0 | 0 % | 51 k |
| 120 min/j | 1,9 M | 1,4 M | 312 k | 0 | 5 000 | 0 | 0 | 0 % | 62 k |
| 300 min/j | 6,2 M | 3,1 M | 1,2 M | 0 | 13 k | 470 k | 0 | 0 % | 1,1 M |

**Gemmes, fragments, coffres, collection, matériaux**

| Profil | Gemmes gagnées · Auto-Dig · arbres · perdues au plafond · en poche | Fragments (niv. de reliques ; en réserve) | 0 fragment | Coffres minés · boutique | Objets de collection · trophées | Matériaux minés · en stock · valeur de revente | Village (étape / 15 ; maison ; complet) | Runes |
|---|---|---|---|---|---|---|---|---|
| 10 min/j | 3 · 0 · 0 · 0 · 1 | 0 (0 ; 0) | 85 % | 5 · 0 | 4 · 0 | 63 · 63 · 28,8 | 0 ; 0 % ; 0 % | 0 |
| 30 min/j | 9 · 4 · 0 · 0 · 4 | 1 (0 ; 1) | 47 % | 17 · 0 | 6 · 0 | 170 · 96 · 198,5 | 1 ; 0 % ; 0 % | 0 |
| 120 min/j | 16 · 12 · 0 · 0 · 6 | 2 (0 ; 1) | 16 % | 28 · 0 | 6 · 0 | 272 · 195 · 410,5 | 1 ; 2 % ; 0 % | 0 |
| 300 min/j | 25 · 12 · 0 · 0 · 7 | 3 (0 ; 2) | 5 % | 41 · 0 | 7 · 1 | 401 · 272 · 810 | 2 ; 56 % ; 0 % | 1 |

**Rythme des récompenses (minutes jouées)**

| Profil | Temps joué | 1re récompense utile (fragment ou objet) ; part | 1er fragment ; part | Plus longue sécheresse (méd. ; p90) |
|---|---|---|---|---|
| 10 min/j | 10 min | 1 min ; 100 % | 5 min ; 14 % | 5 min ; 8 min |
| 30 min/j | 30 min | 0 min ; 100 % | 15 min ; 53 % | 14 min ; 20 min |
| 120 min/j | 2 h | 0 min ; 100 % | 32 min ; 84 % | 60 min ; 1,7 h |
| 300 min/j | 5 h | 0 min ; 100 % | 52 min ; 95 % | 2,7 h ; 4,3 h |

#### Horizon 7 jours (100 joueurs par case, graine 148)

**Progression**

| Profil | Prof. actuelle | Meilleure prof. (saison) | Blocs au clic cumulés (p10–p90) | Pioche / Sac / Chance / Auto-Dig | Coups à pleine puissance | Pannes | Arbres capacité / vitesse |
|---|---|---|---|---|---|---|---|
| 10 min/j | 285 m | 285 m | 284 (270–298) | 13 / 12 / 12 / 4 | 100 % | 0 | 0 / 0 |
| 30 min/j | 621 m | 621 m | 620 (599–648) | 15 / 12 / 12 / 5 | 89 % | 170 | 0 / 0 |
| 120 min/j | 1 257 m | 1 257 m | 1 236 (1 166–1 291) | 15 / 12 / 12 / 6 | 94 % | 331 | 1 / 1 |
| 300 min/j | 2 477 m | 2 477 m | 2 388 (2 246–2 569) | 15 / 12 / 12 / 6 | 93 % | 662 | 3 / 3 |

**Pièces (gagnées et puits)**

| Profil | Gagnées | Améliorations | Recharges | Coffres boutique | Village | Runes | Perdues aux remises à zéro (dont fin d’horizon si fin de saison) | Part perdue | Solde (saison en cours) |
|---|---|---|---|---|---|---|---|---|---|
| 10 min/j | 2,2 M | 1,9 M | 0 | 0 | 5 000 | 0 | 197 k | 10 % | 0 |
| 30 min/j | 15,6 M | 3,1 M | 0 | 0 | 21 k | 0 | 12,5 M | 80 % | 0 |
| 120 min/j | 108,5 M | 3,1 M | 14,9 M | 775 k | 42 k | 0 | 88,9 M | 83 % | 0 |
| 300 min/j | 757,5 M | 3,1 M | 84,7 M | 4,5 M | 63 k | 3,3 M | 658,4 M | 87 % | 0 |

**Gemmes, fragments, coffres, collection, matériaux**

| Profil | Gemmes gagnées · Auto-Dig · arbres · perdues au plafond · en poche | Fragments (niv. de reliques ; en réserve) | 0 fragment | Coffres minés · boutique | Objets de collection · trophées | Matériaux minés · en stock · valeur de revente | Village (étape / 15 ; maison ; complet) | Runes |
|---|---|---|---|---|---|---|---|---|
| 10 min/j | 25 · 12 · 0 · 0 · 12 | 2 (0 ; 1) | 20 % | 26 · 0 | 6 · 0 | 258 · 183 · 384,7 | 1 ; 0 % ; 0 % | 0 |
| 30 min/j | 47 · 30 · 0 · 0 · 17 | 4 (0 ; 2) | 0 % | 55 · 0 | 7 · 1 | 563 · 322 · 1 417,8 | 3 ; 100 % ; 0 % | 0 |
| 120 min/j | 82 · 65 · 10 · 0 · 3 | 148 (9 ; 12) | 0 % | 110 · 30 | 7 · 1 | 1 132 · 669 · 4 692,9 | 6 ; 100 % ; 0 % | 0 |
| 300 min/j | 163 · 65 · 70 · 0 · 17 | 792 (22 ; 35) | 0 % | 238 · 300 | 7 · 1 | 2 149 · 1 492 · 12 229,7 | 9 ; 100 % ; 0 % | 7 |

**Rythme des récompenses (minutes jouées)**

| Profil | Temps joué | 1re récompense utile (fragment ou objet) ; part | 1er fragment ; part | Plus longue sécheresse (méd. ; p90) |
|---|---|---|---|---|
| 10 min/j | 1,2 h | 1 min ; 100 % | 26 min ; 80 % | 35 min ; 50 min |
| 30 min/j | 3,5 h | 0 min ; 100 % | 26 min ; 100 % | 2 h ; 2,8 h |
| 120 min/j | 14 h | 0 min ; 100 % | 52 min ; 100 % | 6,5 h ; 9,8 h |
| 300 min/j | 35 h | 0 min ; 100 % | 55 min ; 100 % | 9,5 h ; 15,3 h |

#### Horizon 30 jours (100 joueurs par case, graine 148)

**Progression**

| Profil | Prof. actuelle | Meilleure prof. (saison) | Blocs au clic cumulés (p10–p90) | Pioche / Sac / Chance / Auto-Dig | Coups à pleine puissance | Pannes | Arbres capacité / vitesse |
|---|---|---|---|---|---|---|---|
| 10 min/j | 148 m | 320 m | 1 336 (1 265–1 399) | 9 / 9 / 9 / 4 | 100 % | 0 | 0 / 0 |
| 30 min/j | 338 m | 674 m | 2 926 (2 865–2 988) | 15 / 12 / 12 / 5 | 91 % | 531 | 1 / 1 |
| 120 min/j | 907 m | 1 677 m | 6 725 (6 489–6 902) | 15 / 12 / 12 / 6 | 99 % | 448 | 4 / 3 |
| 300 min/j | 1 735 m | 3 301 m | 13 274 (13 133–13 502) | 15 / 12 / 12 / 6 | 98 % | 730 | 6 / 6 |

**Pièces (gagnées et puits)**

| Profil | Gagnées | Améliorations | Recharges | Coffres boutique | Village | Runes | Perdues aux remises à zéro (dont fin d’horizon si fin de saison) | Part perdue | Solde (saison en cours) |
|---|---|---|---|---|---|---|---|---|---|
| 10 min/j | 10,6 M | 9,3 M | 0 | 0 | 65 k | 0 | 1,2 M | 11 % | 20 k |
| 30 min/j | 77,5 M | 15,5 M | 0 | 0 | 99 k | 0 | 61,2 M | 79 % | 528 k |
| 120 min/j | 1 016,5 M | 15,5 M | 68 M | 3,1 M | 99 k | 0 | 835 M | 81 % | 94,9 M |
| 300 min/j | 6 627,1 M | 15,5 M | 425,6 M | 18 M | 99 k | 14,1 M | 5 597,8 M | 84 % | 558,5 M |

**Gemmes, fragments, coffres, collection, matériaux**

| Profil | Gemmes gagnées · Auto-Dig · arbres · perdues au plafond · en poche | Fragments (niv. de reliques ; en réserve) | 0 fragment | Coffres minés · boutique | Objets de collection · trophées | Matériaux minés · en stock · valeur de revente | Village (étape / 15 ; maison ; complet) | Runes |
|---|---|---|---|---|---|---|---|---|
| 10 min/j | 104 · 96 · 0 · 0 · 5 | 7 (1 ; 3) | 0 % | 120 · 0 | 31 · 2 | 1 216 · 551 · 1 737,5 | 11 ; 100 % ; 0 % | 0 |
| 30 min/j | 202 · 185 · 8 · 0 · 11 | 18 (2 ; 6) | 0 % | 259 · 0 | 34 · 4 | 2 665 · 1 653 · 6 705,4 | 15 ; 100 % ; 100 % | 0 |
| 120 min/j | 463 · 325 · 110 · 0 · 19 | 757 (22 ; 33) | 0 % | 654 · 120 | 35 · 5 | 6 080 · 5 068 · 29 445,9 | 15 ; 100 % ; 100 % | 0 |
| 300 min/j | 1 007 · 325 · 610 · 39 · 57 | 5 083 (30 ; 3 466) | 0 % | 1 465 · 1 200 | 35 · 5 | 11 891 · 10 879 · 77 298,5 | 15 ; 100 % ; 100 % | 30 |

**Rythme des récompenses (minutes jouées)**

| Profil | Temps joué | 1re récompense utile (fragment ou objet) ; part | 1er fragment ; part | Plus longue sécheresse (méd. ; p90) |
|---|---|---|---|---|
| 10 min/j | 5 h | 1 min ; 100 % | 33 min ; 100 % | 50 min ; 1 h |
| 30 min/j | 15 h | 0 min ; 100 % | 26 min ; 100 % | 2,6 h ; 3,2 h |
| 120 min/j | 60 h | 0 min ; 100 % | 52 min ; 100 % | 9 h ; 11,9 h |
| 300 min/j | 150 h | 0 min ; 100 % | 55 min ; 100 % | 13,7 h ; 20,9 h |

#### Horizon 90 jours (100 joueurs par case, graine 148)

**Progression**

| Profil | Prof. actuelle | Meilleure prof. (saison) | Blocs au clic cumulés (p10–p90) | Pioche / Sac / Chance / Auto-Dig | Coups à pleine puissance | Pannes | Arbres capacité / vitesse |
|---|---|---|---|---|---|---|---|
| 10 min/j | 309 m | 344 m | 4 097 (3 998–4 208) | 15 / 12 / 12 / 4 | 100 % | 0 | 0 / 0 |
| 30 min/j | 656 m | 724 m | 8 806 (8 674–8 913) | 15 / 12 / 12 / 5 | 97 % | 559 | 2 / 2 |
| 120 min/j | 1 950 m | 2 132 m | 23 250 (22 688–23 602) | 15 / 12 / 12 / 6 | 100 % | 486 | 6 / 6 |
| 300 min/j | 3 030 m | 3 327 m | 39 333 (39 113–39 530) | 15 / 12 / 12 / 6 | 99 % | 810 | 6 / 6 |

**Pièces (gagnées et puits)**

| Profil | Gagnées | Améliorations | Recharges | Coffres boutique | Village | Runes | Perdues aux remises à zéro (dont fin d’horizon si fin de saison) | Part perdue | Solde (saison en cours) |
|---|---|---|---|---|---|---|---|---|---|
| 10 min/j | 41,3 M | 34,2 M | 0 | 0 | 99 k | 0 | 6,5 M | 16 % | 403 k |
| 30 min/j | 306,8 M | 40,2 M | 0 | 0 | 99 k | 0 | 244,6 M | 80 % | 21,4 M |
| 120 min/j | 7 523,8 M | 40,2 M | 138,4 M | 9,3 M | 99 k | 0 | 6 612,3 M | 88 % | 733,6 M |
| 300 min/j | 23 050,3 M | 40,2 M | 1 287 M | 54 M | 99 k | 42,3 M | 19 996,9 M | 87 % | 1 603,6 M |

**Gemmes, fragments, coffres, collection, matériaux**

| Profil | Gemmes gagnées · Auto-Dig · arbres · perdues au plafond · en poche | Fragments (niv. de reliques ; en réserve) | 0 fragment | Coffres minés · boutique | Objets de collection · trophées | Matériaux minés · en stock · valeur de revente | Village (étape / 15 ; maison ; complet) | Runes |
|---|---|---|---|---|---|---|---|---|
| 10 min/j | 322 · 318 · 0 · 0 · 9 | 24 (2 ; 6) | 0 % | 373 · 0 | 83 · 5 | 3 724 · 2 712 · 6 015,3 | 15 ; 100 % ; 100 % | 0 |
| 30 min/j | 603 · 565 · 25 · 0 · 17 | 63 (5 ; 9) | 0 % | 792 · 0 | 91 · 13 | 8 016 · 7 004 · 22 107,9 | 15 ; 100 % ; 100 % | 0 |
| 120 min/j | 1 754 · 845 · 610 · 199 · 100 | 2 735 (30 ; 1 118) | 0 % | 2 485 · 360 | 91 · 13 | 20 813 · 19 801 · 124 451,8 | 15 ; 100 % ; 100 % | 0 |
| 300 min/j | 3 047 · 845 · 610 · 1 417 · 100 | 16 783 (30 ; 15 166) | 0 % | 4 385 · 3 600 | 91 · 13 | 35 189 · 34 177 · 237 446,8 | 15 ; 100 % ; 100 % | 90 |

**Rythme des récompenses (minutes jouées)**

| Profil | Temps joué | 1re récompense utile (fragment ou objet) ; part | 1er fragment ; part | Plus longue sécheresse (méd. ; p90) |
|---|---|---|---|---|
| 10 min/j | 15 h | 1 min ; 100 % | 33 min ; 100 % | 58 min ; 1,1 h |
| 30 min/j | 45 h | 0 min ; 100 % | 26 min ; 100 % | 3 h ; 3,3 h |
| 120 min/j | 180 h | 0 min ; 100 % | 52 min ; 100 % | 10 h ; 12 h |
| 300 min/j | 450 h | 0 min ; 100 % | 55 min ; 100 % | 17,2 h ; 21,8 h |

### A2. Contrôles de la collection de la semaine et des bornes

#### 2.1 (1 − p)^n : objet commun 4 % (premier de la chaîne client) et dernier commun (précédé de 4 tirages)

| Profil (saison 1) | n blocs éligibles | Sans « caillou » après n (simulé) | (1 − 0,04)^n | Sans « quatre ampoules » après n (simulé) |
|---|---|---|---|---|
| 10 min/j | 10 (100 joueurs) | 71 % | 66 % | 66 % |
| 10 min/j | 25 (100 joueurs) | 34 % | 36 % | 33 % |
| 10 min/j | 50 (100 joueurs) | 17 % | 13 % | 13 % |
| 10 min/j | 75 (100 joueurs) | 3 % | 5 % | 6 % |

#### 2.2 Série 7/7 et trophées

| Profil | Horizon | Série complète au moins une fois | Séries complètes / saisons (méd.) | Jour de complétion (méd. des séries) | Trophées (méd.) |
|---|---|---|---|---|---|
| 10 min/j | 1 j | 0 % | 0 % | — | 0 |
| 10 min/j | 7 j | 42 % | 0 % | J4 | 0 |
| 10 min/j | 30 j | 91 % | 40 % | J5 | 2 |
| 10 min/j | 90 j | 100 % | 38 % | J4 | 5 |
| 30 min/j | 1 j | 15 % | 0 % | J2 | 0 |
| 30 min/j | 7 j | 97 % | 100 % | J3 | 1 |
| 30 min/j | 30 j | 100 % | 80 % | J3 | 4 |
| 30 min/j | 90 j | 100 % | 100 % | J3 | 13 |
| 120 min/j | 1 j | 46 % | 0 % | J1 | 0 |
| 120 min/j | 7 j | 100 % | 100 % | J2 | 1 |
| 120 min/j | 30 j | 100 % | 100 % | J1 | 5 |
| 120 min/j | 90 j | 100 % | 100 % | J1 | 13 |
| 300 min/j | 1 j | 77 % | 100 % | J1 | 1 |
| 300 min/j | 7 j | 100 % | 100 % | J1 | 1 |
| 300 min/j | 30 j | 100 % | 100 % | J1 | 5 |
| 300 min/j | 90 j | 100 % | 100 % | J1 | 13 |

Doublons : aucun dans la collection de la semaine (un objet possédé n'est plus tiré) — part de doublons = 0 par construction. Les doubles #93 ne concernent que les souvenirs d'événement (non modélisés).

### A3. Consommables et recharges : coût par bloc et rentabilité (calcul exact, catalogue publié)

Joueur équipé « tout au max » de la saison (Pioche 15, Sac 12, Chance 12, Auto-Dig 6, 5 clics/s, sans relique). PV d'un bloc = PV tirés à part de la nature (#32). Bombe : détruit le bloc sans pièce ni bloc au clic (+1 m, +1 matériau). Recharge : 3 × (1 + 5 %/m) pièces par charge.

| Profondeur | PV moyens | Temps moyen d'un bloc (pleine puissance ; émoussée) | Pièces moyennes d'un bloc (Sac 12) | Recharge pour un bloc moyen | Part des natures détruites par pétard / roche / minerai / gemmes | Bombe la moins chère compatible (moyenne) = blocs de revenu |
|---|---|---|---|---|---|---|
| 50 m | 193 | 2,4 s ; 17,6 s | 835 | 135 | 2 % / 62 % / 93 % / 100 % | 102 k = 121,6 bloc(s) |
| 100 m | 385 | 4,7 s ; 35 s | 2 285 | 464 | 2 % / 60 % / 90 % / 100 % | 118 k = 51,5 bloc(s) |
| 200 m | 854 | 10,5 s ; 77,6 s | 5 564 | 1 872 | 1 % / 59 % / 90 % / 100 % | 120 k = 21,6 bloc(s) |
| 300 m | 1 333 | 16,5 s ; 121,2 s | 8 813 | 4 259 | 1 % / 54 % / 91 % / 100 % | 123 k = 13,9 bloc(s) |
| 600 m | 2 924 | 36,1 s ; 265,8 s | 31 k | 18 k | 1 % / 48 % / 87 % / 100 % | 149 k = 4,8 bloc(s) |
| 1000 m | 5 015 | 61,9 s ; 455,9 s | 71 k | 51 k | 1 % / 47 % / 85 % / 98 % | 149 k = 2,1 bloc(s) |
| 1700 m | 8 500 | 104,9 s ; 772,7 s | 120 k | 146 k | 1 % / 47 % / 85 % / 98 % | 149 k = 1,2 bloc(s) |

#### Runes (#144) : prix par matériau converti, comparé au minage naturel et à la revente

| Rune | Prix | Prix par unité | Revente d'une unité (2 %) | Récupéré à la revente | Blocs manuels pour 10 unités naturelles à 300 m |
|---|---|---|---|---|---|
| pierre | 100 k | 10 k | 0,1 | 0,001 % | 52 |
| granite | 270 k | 27 k | 0,3 | 0,0012 % | 111 |
| minerai_fer | 470 k | 47 k | 1 | 0,0021 % | 208 |
| quartz | 560 k | 56 k | 1,4 | 0,0025 % | 223 |
| obsidienne | 420 k | 42 k | 0,8 | 0,0019 % | 195 |
| minerai_or | 1,4 M | 140 k | 2,2 | 0,0016 % | 111 |
| diamant | 11 M | 1,1 M | 64 | 0,0058 % | 891 |

### A4. Mon village (#136) : coût du catalogue actif et vitesse de construction

Plan simulé (15 étapes : terrain, maison, 4 extensions, entrepôt, atelier, 4 parcelles cultivables, 3 fontaines) : **99 000 pièces** et **1 012 matériaux** (pierre 515, gres 208, charbon 20, granite 178, minerai_fer 25, terre_meuble 40, argile 20, quartz 6).

| Profil | Horizon | Étape médiane | Maison construite | Village complet | Jour médian de fin (parmi les complets) | Pièces dépensées au village / gagnées |
|---|---|---|---|---|---|---|
| 10 min/j | 1 j | 0 / 15 | 0 % | 0 % | — | 0 % |
| 10 min/j | 7 j | 1 / 15 | 0 % | 0 % | — | 0,23 % |
| 10 min/j | 30 j | 11 / 15 | 100 % | 0 % | — | 0,61 % |
| 10 min/j | 90 j | 15 / 15 | 100 % | 100 % | J44 | 0,24 % |
| 30 min/j | 1 j | 1 / 15 | 0 % | 0 % | — | 0,8 % |
| 30 min/j | 7 j | 3 / 15 | 100 % | 0 % | — | 0,13 % |
| 30 min/j | 30 j | 15 / 15 | 100 % | 100 % | J23 | 0,13 % |
| 30 min/j | 90 j | 15 / 15 | 100 % | 100 % | J23 | 0,032 % |
| 120 min/j | 1 j | 1 / 15 | 2 % | 0 % | — | 0,26 % |
| 120 min/j | 7 j | 6 / 15 | 100 % | 0 % | — | 0,039 % |
| 120 min/j | 30 j | 15 / 15 | 100 % | 100 % | J15 | 0,0097 % |
| 120 min/j | 90 j | 15 / 15 | 100 % | 100 % | J15 | 0,0013 % |
| 300 min/j | 1 j | 2 / 15 | 56 % | 0 % | — | 0,21 % |
| 300 min/j | 7 j | 9 / 15 | 100 % | 0 % | — | 0,0083 % |
| 300 min/j | 30 j | 15 / 15 | 100 % | 100 % | J13 | 0,0015 % |
| 300 min/j | 90 j | 15 / 15 | 100 % | 100 % | J13 | 0,00043 % |

#### Matériaux minés en une saison (médiane, 7 j) face aux besoins du plan

| Profil | pierre | gres | charbon | granite | minerai_fer | terre_meuble | argile | quartz |
|---|---|---|---|---|---|---|---|---|
| Besoin total du plan | 515 | 208 | 20 | 178 | 25 | 40 | 20 | 6 |
| 10 min/j | 76 | 49 | 28 | 32 | 18 | 8 | 6 | 7 |
| 30 min/j | 148 | 94 | 52 | 64 | 36 | 11 | 8 | 23 |
| 120 min/j | 265 | 178 | 97 | 121 | 65 | 16 | 10 | 51 |
| 300 min/j | 458 | 297 | 166 | 211 | 169 | 23 | 15 | 95 |

### A5. Sensibilité (7 j, 50 joueurs par ligne, graine 148)

| Profil | Variante | Blocs au clic | Écart | Profondeur | Coups à pleine puissance | Pièces gagnées | Fragments (niv. de reliques) |
|---|---|---|---|---|---|---|---|
| 10 min/j | Base | 282 | +0 % | 283 m | 100 % | 2,2 M | 2 (0) |
| 10 min/j | Seuil de reprise 10 % (avant #145) | 282 | +0 % | 283 m | 100 % | 2,2 M | 2 (0) |
| 30 min/j | Base | 621 | +0 % | 622 m | 88 % | 15,9 M | 4 (0) |
| 30 min/j | + coffres de boutique (≤ 300 ouvertures/saison, pièces sans usage) | 819 | +32 % | 820 m | 100 % | 78,6 M | 1 083 (25) |
| 30 min/j | Seuil de reprise 10 % (avant #145) | 621 | +0 % | 622 m | 87 % | 15,8 M | 4 (0) |
| 30 min/j | Sans bonus du jour #68 | 618 | -0,4 % | 619 m | 90 % | 14,8 M | 4 (0) |
| 300 min/j | Base | 2 407 | +0 % | 2 497 m | 93 % | 779,4 M | 792 (22) |
| 300 min/j | Seuil de reprise 10 % (avant #145) | 2 406 | -0 % | 2 496 m | 93 % | 776 M | 790 (22) |
| 300 min/j | Sans recharge en pièces | 1 120 | -53,5 % | 1 286 m | 14 % | 188,7 M | 1 086 (25) |
| 300 min/j | Sans arbres de la pioche (gemmes) | 2 407 | +0 % | 2 497 m | 93 % | 779,4 M | 792 (22) |
| 300 min/j | Sans coffres de boutique | 1 655 | -31,3 % | 1 724 m | 93 % | 154,3 M | 9 (1) |
| 300 min/j | Sans bonus du jour #68 | 2 376 | -1,3 % | 2 456 m | 92 % | 742,1 M | 790 (22) |

