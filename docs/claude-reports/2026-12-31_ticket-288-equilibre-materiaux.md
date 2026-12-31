# #288 — Matériaux : coûts du village, minage profond et vente rééquilibrés

Ticket : [#288 — [P1][Économie/Village/Boutique] Rééquilibrer structurellement la production, les besoins en matériaux et la circulation des stocks](https://github.com/ReC82/Dig/issues/288)

## Mise à jour du 31/12/2026, 17:40 : ton stock réel, point de référence avant le 04/01

**État** : toujours **EN LIGNE — BÊTA RÉELLE (tous)**, version servie `1.0.0+f38197f`. Déjà livré : recettes, prime de vente, minage profond programmé → Cette session : analyse de ta capture et outil de mesure complété. **Aucun réglage du jeu ne change, aucun déploiement.**

### Réponse à ton commentaire

1. **Tes stocks viennent surtout des dépenses, comme tu le supposais.** Du 16 au 31/12, les 4 joueurs ont gagné plus de fer (312) que d'or (230). Mais 80 % du fer est reparti, contre 8 % de l'or.
2. **Le charbon part surtout dans l'incubateur** : 180 sur 466, soit 39 %. Bâtiments et Forge : 30 % à eux deux. Le premier rapport ne le montrait pas.
3. **La Forge sera le plus gros consommateur de charbon.** Ses 17 améliorations complètes en demandent environ 2 090, contre environ 290 pour tout le village. Chacune prend au moins 108 charbons et environ 54 fers, même celle du rubis ou du diamant.
4. **Tes minerais précieux n'ont presque pas d'usage.** Platine, argent, émeraude, saphir, améthyste et diamant : 0 dépensé. Tu as déjà plus de rubis, de platine et d'émeraudes que toute la Forge n'en demandera jamais.
5. **Les Diglings aident pour quatre matières seulement** : pierre, grès, granite et argile, environ 3 unités par heure de trajet et par Digling. Jamais de fer ni de charbon : c'est ta décision du 25/12.

### Ta capture face aux besoins restants

| Matériau | Ton stock | Toute la Forge | Tout le village | Lecture |
|---|---|---|---|---|
| Charbon | 30 | 2 088 | environ 290 | Manque durable |
| Fer | 30 | 984 | environ 650 | Manque durable |
| Granite | 111 | 120 | environ 790 | Suffit pour les prochains chantiers |
| Grès | 405 | 120 | environ 1 100 | Confortable |
| Or | 193 | 45 | environ 170 | Presque tout est couvert |
| Argent | 115 | 60 | environ 57 | Presque tout est couvert |
| Platine | 66 | 45 | 0 | Trop, sans autre usage |
| Rubis | 106 | 30 | 0 | Trop, sans autre usage |
| Émeraude | 48 | 15 | 0 | Trop, sans autre usage |
| Saphir | 32 | 30 | 0 | Juste couvert |
| Diamant | 22 | 15 | 0 | Trop, sans autre usage |

Besoins comptés depuis zéro : ce que tu as déjà construit est à déduire. Monuments, incubateur, alchimie et clés ne sont pas comptés. La pierre n'est pas dans ta capture : je n'en déduis rien.

### Où partent les matières de base (16 au 31/12, 4 joueurs)

| Matériau | Bâtiments | Extensions | Forge | Incubateur | Fonte | Alchimie et mana | Monuments | Autres | Total |
|---|---|---|---|---|---|---|---|---|---|
| Pierre | 495 | 833 | 0 | 0 | 0 | 0 | 55 | 62 | 1 445 |
| Charbon | 70 | 20 | 70 | 180 | 29 | 50 | 26 | 21 | 466 |
| Fer | 70 | 0 | 64 | 0 | 87 | 4 | 19 | 5 | 249 |
| Granite | 195 | 199 | 80 | 0 | 0 | 0 | 22 | 4 | 500 |
| Grès | 60 | 315 | 0 | 0 | 0 | 0 | 27 | 8 | 410 |

« Forge » comprend l'agrandissement du bâtiment. Ces dépenses datent presque toutes des anciennes recettes. Les extensions prenaient 58 % de la pierre : c'est ce que les nouvelles recettes réduisent.

### Ce que rapportent les récoltes

| Destination | Trajets | Matières de base | Par heure de trajet |
|---|---|---|---|
| Lisière | 50 | 41 pierre, 44 granite | 3,1 |
| Rives du lac | 37 | 23 grès, 28 argile | 2,8 |
| Vallon des lucioles | 21 | 23 pierre, 15 grès | 3,8 |
| Marais lumineux | 17 | 12 pierre, 16 argile | 3,4 |
| Ravin des racines | 15 | 9 granite, 11 argile | 2,8 |
| Forêt des brumes | 12 | 9 pierre, 8 granite | 3,0 |

Les Diglings ont donné 48 % de l'argile, mais 6 % de la pierre et 4 % du grès. Ces matières n'existent dans les récoltes que depuis fin décembre.

### Pourquoi je ne change rien ce soir

- **Charbon et fer doublent dès 250 m le 04/01** (#266), puis passent à ×3 et ×4 en profondeur le 11/01. Ajouter autre chose maintenant empêcherait de savoir ce qui a marché.
- **La Forge donne des dégâts**, donc un avantage au classement : pas de changement à quatre jours du reset.
- **Vendre tes gemmes ne règle rien** : 50 000 pièces par jour au plus, face à tes 34,7 millions.

### Suite proposée

| Quand | Quoi |
|---|---|
| 06/01 | Écrire « mesure » ici. Si le charbon ou le fer reste dépensé à plus de 85 %, alléger d'abord l'incubateur, qui n'influence pas le classement. |
| #287 (déjà autorisé) | Donner un usage aux lingots d'or, d'argent et de platine, avec peu de charbon et de fer. C'est le meilleur débouché pour ces surplus. Les gemmes restent sans solution. |
| Après le 11/01 | Si le manque continue : moins de charbon par amélioration de Forge, au début d'une saison. |
| Seulement si tu le demandes | Un peu de charbon dans une récolte longue. Cela modifierait ta décision du 25/12 ; je le déconseille avant les mesures. |

**Décision demandée : aucune.**

### Contrôles de cette mise à jour

- `materials-288-watch.js` montre maintenant les gemmes, le platine et la terre, les dépenses par usage et l'apport de chaque destination. Lecture seule, sans nom.
- Un test ajouté : usages bien séparés, trajets d'essai exclus.
- **Tests locaux** : profil STANDARD, 7/399 fichiers, 71/71 verts en 31 s (arbre `b79ecfdd9cbf`). GitHub Actions : success sur [branche](https://github.com/ReC82/Dig/actions/runs/53000616867) et [`develop`](https://github.com/ReC82/Dig/actions/runs/53000622887), SHA `a51a5bb`.
- **Changelog joueur, Bientôt, API IA, recette UX, drapeaux** : sans objet, rien ne change dans le jeu.

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `1.0.0+f38197f`, 31/12/2026. En attente de ta recette.
Déjà livré : vente et boutique de matériaux (#134), minage ×2 et coûts avancés prévus au reset du 04/01 (#266, #276) → Cette session : recettes du village plus variées, prime de vente quand la Boutique manque, et minage profond plus généreux programmé.

| Lot | État |
|---|---|
| Recettes du village | Actif depuis le 31/12, 17:24 |
| Prime « Recherché » et conseil de surplus | Actif depuis le 31/12, 17:24 |
| Minage profond ×3 et ×4 | Dans la version en ligne, démarre seul le lundi 11/01, 01:00 |

## Réponse courte

1. **Ton constat est juste.** Du 16 au 31/12, 91 % de la pierre gagnée a été dépensée, contre 8 % de l'or, 10 % du quartz et 0 % de l'argent. Les recettes demandent toujours les mêmes matières.
2. **La pierre n'est plus le premier frein pour la suite.** Les lots de coffres (#274, en ligne depuis le 30/12) et le ×2 du 04/01 (#266) la couvrent dans la simulation. Ce qui bloque ensuite, c'est **l'argile, le fer et le granite**.
3. **Trois corrections** : des recettes plus variées (maintenant), plus de matériaux en profondeur (saison du 11/01), une vente mieux payée quand la Boutique manque (maintenant).
4. **Limite à connaître** : la prime aide surtout les petits joueurs. Pour quelqu'un qui a déjà des millions de pièces, quelques milliers de plus ne donnent pas envie de vendre. La Boutique se remplira surtout quand il y aura plus de joueurs avec du surplus.

## Ce que montrent les données réelles

Lecture seule, du 16 au 31/12, 4 joueurs hors compte de recette. C'est trop peu pour une statistique.

| Matériau | Gagné | dont mine | dont Auto-Dig absent | dont Diglings | dont coffres* | Dépensé | Part dépensée |
|---|---|---|---|---|---|---|---|
| Pierre | 1 539 | 646 | 611 | 85 | 49 | 1 405 | 91 % |
| Charbon | 539 | 235 | 232 | 0 | 41 | 463 | 86 % |
| Fer | 312 | 159 | 134 | 0 | 0 | 248 | 79 % |
| Granite | 659 | 285 | 291 | 61 | 0 | 500 | 76 % |
| Grès | 870 | 369 | 441 | 38 | 0 | 410 | 47 % |
| Argile | 114 | 40 | 14 | 55 | 0 | 40 | 35 % |
| Bois | 580 | 0 | 0 | 485 | 0 | 141 | 24 % |
| Obsidienne | 115 | 78 | 37 | 0 | 0 | 14 | 12 % |
| Quartz | 137 | 109 | 28 | 0 | 0 | 14 | 10 % |
| Or | 230 | 141 | 75 | 0 | 0 | 19 | 8 % |
| Argent | 115 | 101 | 14 | 0 | 0 | 0 | 0 % |

\* Les lots de coffres n'existent que depuis le 30/12 au soir : un jour de données. Le reste vient de récompenses, runes, remboursements et achats.

- **Boutique** : une seule vente en deux semaines (23 pierres, rachetées par 2 joueurs). Pierre en rupture 68 % du temps, tous les autres matériaux 100 %.
- **L'argile vient surtout des Diglings.** En minant seulement, un joueur en trouve 3 à 14 par saison, alors que la première extension en demandait 10.

## 1. Recettes du village — actif

56 recettes changent. Pièces, fragments et durées ne bougent pas. L'argile, les lingots, le granite et la pierre ne montent jamais.

| Chantier | Avant | Après |
|---|---|---|
| Extension 1 | 20 pierre, 10 argile | 20 pierre, 8 grès |
| Extension 6 | 30 pierre, 3 planches, 2 lingots | 30 pierre, 3 planches, 1 lingot |
| Extension 7 | 35 pierre, 4 planches, 2 lingots | 30 pierre, 4 planches, 1 lingot |
| Extensions 8 à 12 | 40 pierre, 5 planches, 3 lingots | 25 pierre, 15 grès, 5 planches, 1 lingot |
| Extensions 13 à 16 | 40 grès, 5 planches, 3 lingots | 35 grès, 3 or, 5 planches, 1 lingot |
| Extensions 17 à 20 | 40 pierre, 6 planches, 3 lingots | 35 pierre, 3 quartz, 6 planches, 1 lingot |
| Extensions 21 à 24 | 45 grès, 6 planches, 4 lingots | 40 grès, 3 obsidienne, 6 planches, 2 lingots |
| Extensions 25 à 30 | 45 pierre, 7 planches, 4 lingots | 40 pierre, 3 argent, 7 planches, 2 lingots |
| Extensions 31 à 36 | 30 granite, 7 planches, 5 lingots | 20 granite, 15 grès, 7 planches, 2 lingots |
| Extensions 37 à 40 | 50 grès, 8 planches, 5 lingots | 45 grès, 4 quartz, 8 planches, 2 lingots |
| Extensions 41 à 44 | 50 pierre, 8 planches, 6 lingots | 45 pierre, 4 obsidienne, 8 planches, 3 lingots |
| Extensions 45 à 48 | 35 granite, 9 planches, 6 lingots | 25 granite, 4 argent, 9 planches, 3 lingots |
| Maison 3 | 40 grès, 4 planches, 3 lingots | 40 grès, 4 planches, 2 lingots |
| Maison 4 | 40 granite, 6 planches, 4 lingots | 25 granite, 20 grès, 6 planches, 2 lingots |
| Maison 5 | 60 grès, 8 planches, 5 lingots | 60 grès, 8 planches, 3 lingots |
| Maison 6 | 50 granite, 5 or, 10 planches, 6 lingots | 35 granite, 10 or, 10 planches, 3 lingots |
| Maison 7 | 80 grès, 8 or, 12 planches, 7 lingots | 80 grès, 12 or, 12 planches, 4 lingots |
| Maison 8 | 60 granite, 8 quartz, 14 planches, 8 lingots | 40 granite, 15 quartz, 14 planches, 4 lingots |
| Maison 9 | 100 grès, 10 quartz, 16 planches, 10 lingots | 100 grès, 18 quartz, 16 planches, 5 lingots |
| Maison 10 | 70 granite, 15 or, 18 planches, 12 lingots | 50 granite, 25 or, 18 planches, 6 lingots |
| Puits, construction | 40 pierre, 15 argile | 30 pierre, 10 grès, 4 argile |
| Puits 2 | 40 pierre, 10 argile | 30 pierre, 10 grès, 3 argile |
| Ferme, construction | 25 pierre, 10 argile | 20 pierre, 8 grès, 3 argile |
| Ferme 2 | 15 argile, 10 grès | 4 argile, 20 grès |

**Inchangés** : premier terrain, première maison (#271), extensions 2 à 5, Forge et sanctuaire, et les 14 niveaux avancés de #276.

**Pourquoi pas la Forge** : elle donne des dégâts, donc un avantage au classement. Ce n'est pas un réglage à changer en pleine saison.

## 2. Minage profond — à partir de la saison du lundi 11/01/2027, 01:00 (Bruxelles)

Un bloc profond demande bien plus de coups, mais donnait presque autant. Unités par bloc :

| Profondeur | Pierre, grès, charbon | Granite, fer |
|---|---|---|
| Moins de 250 m | 1 | 1 |
| 250 à 499 m | 2 (déjà prévu par #266) | 2 (déjà prévu par #266) |
| 500 à 749 m | 2 | **3** |
| 750 m et plus | **3** | **4** |

PV, pièces par bloc, tirage, gemmes, œufs et classement ne changent pas.

**Pourquoi le 11/01 et pas le 04/01** : tu demandais de ne rien improviser à la veille du reset. Cette date laisse aussi une semaine pour mesurer #266 seul.

## 3. Boutique — actif

- **Prime de rareté** : quand il reste moins de 50 unités d'un matériau dans le stock commun, il est marqué « Recherché » et sa vente paie jusqu'à 80 % de plus. Pierre : 300 → 399 pièces. Grès : 375 → 599. Fer : 1 250 → 1 749.
- **Conseil au moment de vendre** : « Tes prochains chantiers en demandent 80. Tu peux en vendre 40 sans te freiner », avec un bouton « Surplus ». Il compte le prochain niveau de chaque bâtiment et la prochaine extension, pas la Forge ni l'artisanat.
- **Depuis la Boutique** : un matériau en rupture que tu possèdes affiche « Vendre » au lieu de « Rupture ».
- **Garde-fous** : aucun stock créé, aucune vente automatique, prix d'achat inchangés, plafond de 50 000 pièces de ventes par jour inchangé. La prime reste sous le prix d'achat et sous ce que rapporterait une rune ou une bombe : acheter pour revendre fait toujours perdre des pièces.

![Boutique : matériaux recherchés, 320 px](ticket-288/boutique-320.png) ![Vente : conseil et bouton Surplus, 320 px](ticket-288/vente-320.png)

## Avant / après en simulation

`node tools/balance/materials-288-sim.js --runs 40` : 40 joueurs par case, 6 saisons, médianes.

**Village et surplus**

| Joueur | Étape | Parcelles / maison, saison 3 | Saison 6 | Pierre en trop, saison 3 | Fer en trop, saison 6 | Pièces dépensées en 6 saisons |
|---|---|---|---|---|---|---|
| Nouveau (20 min, 4 j/7) | Aujourd'hui | 1 / 1 | 5 / 1 | 224 | 0 | 2,6 M |
| | Après le 04/01 | 1 / 1 | 5 / 1 | 293 | 0 | 3,8 M |
| | **Avec #288** | **3 / 1** | **5 / 1** | 148 | 0 | 4,7 M |
| Occasionnel (30 min/j) | Aujourd'hui | 1 / 1 | 5 / 1 | 734 | 0 | 8,8 M |
| | Après le 04/01 | 1 / 1 | 8 / 2 | 1 109 | 0 | 25,8 M |
| | **Avec #288** | **5 / 1** | **17 / 3** | 857 | 0 | 50,2 M |
| Régulier (1 h/j, sans pub) | Aujourd'hui | 1 / 1 | 8 / 2 | 1 555 | 0 | 21,0 M |
| | Après le 04/01 | 1 / 1 | 31 / 6 | 2 270 | 0 | 108,3 M |
| | **Avec #288** | **23 / 5** | **49 / 10** | 2 026 | 406 | 245,2 M |

« En trop » = au-delà du prochain chantier de chaque bâtiment, tous réservés à la fois.

**Heures de jeu pour réunir la matière la plus longue à trouver** : aujourd'hui → après le 04/01 → avec #288

| Chantier | Nouveau, saison 1 | Occasionnel, saison 3 | Régulier, saison 3 |
|---|---|---|---|
| Extension 1 | 2,2 → 2,2 → **0,2 h** | 3,9 → 3,9 → **0,2 h** | 14,0 → 12,7 → **0,3 h** |
| Puits, construction | 3,3 → 3,3 → **0,9 h** | 5,8 → 5,8 → **1,6 h** | 21,0 → 19,1 → **5,1 h** |
| Ferme 2 | 3,3 → 3,3 → **0,9 h** | 5,8 → 5,8 → **1,6 h** | 21,0 → 19,1 → **5,1 h** |
| Extension 8 | 0,7 → 0,6 → **0,3 h** | 0,8 → 0,5 → **0,3 h** | 2,0 → 1,1 → **0,5 h** |
| Extension 20 | 0,7 → 0,6 → **0,4 h** | 0,8 → 0,5 → **0,3 h** | 2,0 → 1,1 → **0,7 h** |
| Maison 3 | 1,0 → 0,9 → **0,9 h** | 1,3 → 0,8 → **0,8 h** | 3,3 → 1,7 → **1,4 h** |
| Maison 5 | 1,5 → 1,3 → **1,3 h** | 1,9 → 1,2 → **1,2 h** | 5,0 → 2,5 → **2,1 h** |
| Maison 10 | 2,7 → 2,5 → **2,0 h** | 3,7 → 1,9 → **1,9 h** | 8,6 → 4,5 → **3,8 h** |
| Forge, +5 dégâts Pierre (charbon et fer) | 1,5 → 1,4 → **1,4 h** | 1,8 → 1,1 → **0,9 h** | 4,4 → 2,4 → **1,5 h** |

Les heures du joueur régulier comprennent une heure de jeu actif et une heure d'Auto-Dig par jour. Bois, planches, pièces et fragments ne sont pas comptés ici.

- **Où servent les pièces du joueur avancé** : maison et extensions. Elles existaient déjà, mais l'argile et le fer empêchaient d'y arriver.
- **Où naît le surplus** : surtout pierre et charbon, puis grès, granite et enfin fer.
- **Comment la Boutique se remplit** : par ce surplus, si les joueurs choisissent de le vendre. La simulation ne prédit pas ce choix.

**Limites** : ces joueurs sont plus assidus que la plupart des vrais. Récoltes des Diglings, ventes et Rendement de la Forge ne sont pas simulés ; un joueur qui envoie ses Diglings chercher de l'argile était donc moins bloqué que dans ce tableau. Le reset du 04/01 n'a pas encore eu lieu : aucun effet réel n'est mesuré.

## Pistes étudiées

| Piste | Avis |
|---|---|
| **Filons de récolte ciblée** (petite mine de matériaux communs, sans classement, œufs ni gemmes) | Utile surtout au nouveau joueur, que le rendement profond n'aide pas : granite et fer lui manquent encore en saison 3. Trop large pour ce lot : à faire dans un ticket séparé, après les mesures du 11/01. |
| **Vente de pierre et de charbon par le jeu** (choix a/b/c de #276) | Non activée. La simulation montre un surplus de pierre : elle paraît moins utile qu'au 30/12. |
| **Augmenter encore la pierre des coffres** | Inutile pour l'instant : elle est déjà en surplus en simulation. |

## Mesures prévues

L'orchestrateur ne sait pas programmer une session à une date : **rien ne se lancera seul**. Un commentaire de ta part sur ce ticket (« mesure ») relance une session.

| Date | À regarder |
|---|---|
| Mercredi 06/01 | Effet de #266 et des nouvelles recettes, avant la bascule du 11/01 |
| Lundi 11/01 | Semaine complète |
| Lundi 18/01 | Première semaine du rendement profond |

Commande : `node tools/balance/materials-288-watch.js --db /home/ubuntu/Dig/server/data/dig.sqlite` (lecture seule, sans nom ; sources, dépenses, stocks, ventes et ruptures). Le journal d'inventaire existant suffit : aucune nouvelle collecte de données.

**Règle d'ajustement proposée** : si la part dépensée d'un matériau dépasse encore 85 % avec au moins 3 joueurs actifs, alléger ses recettes ; si elle passe sous 30 %, ne plus l'augmenter.

## Réglages et retour arrière

Panel → Config → Saisons et ligues, sans redéploiement :

| Réglage | Valeur | Pour annuler |
|---|---|---|
| `material_costs_from` | `2026-12-31` | `jamais` : anciennes recettes aussitôt |
| `material_yield_from` | `2027-01-11` | Avant le 11/01 : `jamais`, puis archiver l'annonce programmée |
| `material_yield_until` | `jamais` | Après le 11/01 : date du lundi suivant |
| `material_demand_pct` | `80` | `0` : aucune prime |
| `material_demand_stock` | `50` | Seuil en unités |

- Une recette modifiée à la main dans Mon village n'est jamais écrasée.
- Revenir à l'ancien code ne rend pas les anciennes recettes : mettre d'abord `jamais`.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 399/399 fichiers, **3200/3200 verts** en 23 min 27 s (arbre `44833e112e96`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions**, verdict vert partout : [branche](https://github.com/ReC82/Dig/actions/runs/52995133285) (suite complète), [`develop`](https://github.com/ReC82/Dig/actions/runs/52998754684), [`main`](https://github.com/ReC82/Dig/actions/runs/52999043888).
- **Navigateur** : 21/21 contrôles en 320, 390 et PC, quatre langues, avec une vraie vente sur un serveur de test.
- **Copie de la base de production** : 56 recettes changées, aucune valeur du panel écrasée, tables des joueurs identiques. Sur une version précédente du lot, même contrôle avec la bascule du 04/01 et le retour arrière : les anciennes recettes reviennent à l'identique.
- **Testé automatiquement** : dates de bascule, limites 249/250, 499/500 et 749/750 m, absence d'achat-revente gagnant, plafond quotidien, retour arrière.
- **Pas encore observé en réel** : minage profond, effet de la prime sur les ventes, rythme des chantiers.

## Déploiement

- 31/12/2026, 17:24 : `63c7b2f` → `f38197f`. Sauvegarde vérifiée juste avant : `dig-20261231-172417-pre-deploy-f38197f`.
- Les deux domaines répondent 200 avec `1.0.0+f38197f`. Base contrôlée : `ok`. Aucune erreur dans le journal.
- Comparaison avec la sauvegarde : seules changent les données de la mise à jour et celles d'une partie en cours, sans aucune valeur en baisse.
- Les travaux déjà payés gardent leur prix : aucun remboursement ni supplément.

## À essayer par le propriétaire

Dans le vrai jeu, sans attendre :

1. **Village → une parcelle à acheter** : la prochaine extension ne demande plus qu'un lingot. Avec 11 parcelles : 25 pierre, 15 grès, 5 planches, 1 lingot, 2 millions de pièces, 12 h de travaux.
2. **Boutique → Matériaux** : les matériaux qui manquent sont marqués « Recherché ». Touche « Vendre » sur le grès : la fenêtre dit combien garder. Vendre est facultatif.
3. **À partir du lundi 11/01, à plus de 750 m** : touche la barre d'un bloc de granite. La fiche indique 4 par bloc, plus tes bonus.

## Choix faits seul

- Des recettes plus variées plutôt que des ressources plus nombreuses partout.
- Granite et fer montent plus vite que la pierre, car ce sont eux qui bloquent.
- Prime calculée sur le stock commun, jamais sur la richesse du joueur : même prix pour tous.
- Seuil de 50 unités : environ deux extensions d'avance.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à faire

- Mesures des 06/01, 11/01 et 18/01, puis ajustement.
- Filons de récolte ciblée : ticket séparé si les mesures le justifient.
- #287 (mécanique) : ses recettes devraient utiliser or, quartz, argent et obsidienne plutôt que pierre et charbon.

## Divers

- **API IA** : aucun appel IA.
- **Recette UX** : captures 320 et PC revues à l'œil ; débordement contrôlé en 320, 390 et PC. Étiquette « Recherché » coupée et prix à 399,99 vus sur les captures, puis corrigés. U2, U15, U16 tenus. U13 et U14 sans objet : aucun nouvel objet de jeu.
- **Changelog joueur** : `2026-12-31-village-materiaux-equilibres`, `2026-12-31-materiaux-recherches`, et `2027-01-11-materiaux-en-profondeur` (programmée). **Bientôt** : annonce `materiaux-en-profondeur` ajoutée, archivée par cette dernière.
- **Drapeaux** : aucun changé.
- Classement : **Après lancement**.

## Nettoyage

Copies de la base de production et worktree de release supprimés avant ce bilan.

**Nettoyage fin de ticket #288** : 4 élément(s) supprimé(s) (428.8 Mo) · libre 17.59 Go → 18.01 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-288-gVUZeV (4 Ko)
- supprimé : dossier de session /tmp/dig-session-288-ne7ab2 (4.1 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-288/server/data/test-trial-hub-269-584036.sqlite (956 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-288 (423.7 Mo)

Mise à jour de 17:40 :

**Nettoyage fin de ticket #288** : 2 élément(s) supprimé(s) (423.7 Mo) · libre 17.59 Go → 18.00 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-288-zQ6bay (4 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-288 (423.7 Mo)
