# Ticket #142 — Activités complémentaires au minage et progression personnelle (étude de conception)

- Ticket : #142 « [BACKLOG][Game design] Activités complémentaires au minage et progression personnelle » — https://github.com/ReC82/Dig/issues/142
- Session DIGORCH du 18/12/2026. Sources prises en compte : corps du ticket (17/12) et les trois commentaires du propriétaire (17/12 12:35 agriculture retenue ; 17/12 17:17 forge et expéditions ; 18/12 12:10 parcelles, chaînes artisanales, catalogue data-driven).
- Tickets liés relus : #136 (village, sections 11–13 du rapport), #135 (œufs, créatures), #132 (inventaire, monuments), #134 (revente, simulations), #93 (échanges), #52 (ressources, bois), #58 (records personnels, mini-objectifs), #53, #54, #124, #129, #147.

## 1. État réel

**Étude seule — aucun code, aucun déploiement, aucune dépense.** Le ticket le demande explicitement (« pistes non validées, aucun développement supplémentaire ni dépense » ; « étude/backlog uniquement, pas de GO implémentation »). Production inchangée. Rien de visible pour les joueurs : pas d'entrée de changelog joueur, pas d'annonce « Bientôt » (ces pistes ne sont ni autorisées ni en chantier, cf. CLAUDE.md #121).

Ce document sert de **registre de conception** : il rassemble les pistes dispersées dans #135/#136/#132/#93/#52/#58, propose des règles communes (dépendances, absence, économie) et un ordre de réalisation, puis liste les décisions à prendre. Classement : **Après lancement** (rien ici ne bloque le MVP public).

## 2. Diagnostic

### 2.1 Retour du propriétaire (17/12)

« Être premier du classement réduit l'intérêt de cliquer. » Le classement est le seul objectif fort du minage : une fois en tête (ou trop loin derrière), le clic n'a plus de raison d'être. Il faut des **raisons de revenir** qui ne dépendent pas du rang et des **activités non répétitives**.

### 2.2 Chiffres réels (copie de la base de production en lecture, agrégats anonymes, copie supprimée)

| Mesure | Valeur |
|---|---|
| Comptes inscrits | 8 (dont 4 créés depuis 30 jours) |
| Joueurs actifs sur 30 jours (connexion quotidienne réclamée) | 5 — jours actifs : 1, 2, 3, 4 et 9 |
| Joueurs actifs par jour (21 derniers jours) | 1 à 4, le plus souvent 1 |
| Saison 51 en cours (blocs manuels retenus) | 1ᵉʳ : 397 · 2ᵉ : 63 · 3 joueurs classés |
| Saisons 49 / 50 | 1ᵉʳ 266 / 258 · 2ᵉ 241 / 241 (course serrée quand il y a 4–5 joueurs) |
| Pièces en cours de saison | 6 joueurs sur 8 < 25 000 ; 1 joueur ≈ 113 000 ; 1 joueur ≈ **13,7 M** |
| Inventaire permanent (depuis le 16/12) | **1 seul joueur** l'utilise : 450 matériaux minés, 110 par runes, 25 Auto-Dig hors ligne ; 255 dépensés au village, 130 aux monuments |
| Actions des 14 derniers jours | bombes 137, conversions de runes 109, missions 47, coffres 19, village 3 |

Lecture (échantillon minuscule, à refaire au lancement public) :

1. **Le classement décroche vite** : avec 3 joueurs, l'écart 397 / 63 rend la saison jouée d'avance pour tout le monde. Avec 4–5 joueurs (S49–S50), la course est serrée : le problème grandit quand la population est faible ou très inégale.
2. **Les pièces s'accumulent sans usage** chez le joueur le plus actif (13,7 M, ×120 le suivant) alors qu'elles repartent de zéro chaque semaine : le plus engagé n'a rien à acheter.
3. **Les consommables récents plaisent** (bombes, runes : actions courtes, visibles, avec un choix) : c'est la piste « activité non répétitive » qui marche déjà.
4. **La couche permanente existe mais est vide** : inventaire, village, monuments et œufs sont en place mais servent à un seul joueur. Le chantier n'est pas d'inventer une nouvelle couche, c'est de **lui donner des boucles**.

### 2.3 Contrainte structurante : deux horloges

- **Saisonnier (hebdomadaire)** : pièces, profondeur, améliorations, classement — remis à zéro chaque semaine.
- **Permanent** : inventaire (#132), village (#136), collections, badges, trophées, œufs/créatures (#135).

La « progression personnelle » demandée doit donc vivre dans la **couche permanente**, nourrie par le minage (matériaux) mais **jamais convertie en avantage au classement** au-delà de bornes explicites (seule exception envisagée : Forge +1 additif plafonné, §5.6). Le report intersaison des pièces (via achat → revente, #134) reste le risque économique principal à garder sous plafond.

## 3. Principes de conception proposés (à valider en bloc — question 1)

1. **Le minage reste le cœur** : toute activité complémentaire consomme ou valorise ce que le minage produit, et en retour donne au mineur des choix (consommables, recettes), jamais une alternative qui rend le clic inutile.
2. **Indépendant du classement** : les activités complémentaires ne donnent ni blocs, ni profondeur, ni points de saison. Elles donnent des objets permanents, du confort, de la collection, du statut.
3. **Aucune pénalité d'absence** : rien ne meurt, ne pourrit ni ne se perd. Une production terminée attend le joueur ; un stockage plein **arrête** la production (pas de perte). Seul effet d'une absence : ne pas avoir produit plus (règle déjà appliquée à l'incubation #135 : ralenti, jamais de perte).
4. **Sessions courtes, mobile portrait** : chaque activité se joue en **moins de 2 minutes** (« tour du village » : récolter, relancer, nourrir), avec des minuteurs de 1 h / 4 h / 8 h / 24 h pour s'aligner sur les moments de la journée.
5. **Pas de pay-to-win** : aucune accélération de minuteur ni ressource rare contre de l'argent réel ; le VIP (#130) ne peut toucher ces boucles qu'en confort (file supplémentaire, rappel) et seulement après décision.
6. **Jamais bloquant** : chaque ressource a au moins une **source de base accessible sans créature, sans échange et sans événement** (§4). Les créatures, expéditions et échanges **accélèrent**, ils ne conditionnent pas.
7. **Serveur seul juge** : minuteurs, productions, récoltes et tirages calculés par le serveur (horodatage en base, conclusion paresseuse à la lecture, idempotence, journal en ajout seul) — le socle `_op` du village (#136) sert tel quel.
8. **Data-driven** : ressources, recettes, bâtiments, cultures, expéditions et objectifs sont des lignes du panel (FR/EN/NL/ES), versionnées ; ajouter « bois » ou « vis » ne demande aucun code.
9. **Aucune dépense IA imposée** : pictogrammes dessinés côté client par défaut ; images IA uniquement par clic admin dans l'atelier existant.

## 4. Graphe des ressources et règle anti-blocage

### 4.1 Sources distinctes (vision 18/12)

| Source | Exemples de sorties (noms NON imposés) | Accès | Statut |
|---|---|---|---|
| **Mine** (blocs manuels validés, Auto-Dig hors ligne, runes) | pierre, grès, granite, charbon, minerais, gemmes | tous | LIVE |
| **Village — éléments naturels des parcelles** | bois (arbres), fibres, pierres de surface | propriétaire d'un terrain | interface inerte (graine par parcelle, #136 §13) |
| **Village — cultures** | céréales, légumes, plantes | parcelle cultivable | bâtiment au catalogue, sans effet |
| **Fabrication** (forge « Fonte », atelier, cuisine) | fer raffiné, vis, boulons, composants, planches, nourriture | bâtiment + recette | architecture proposée (#136 §13.3 c) |
| **Expéditions** (créatures, stamina) | ressources non minières ou rares | créature | idée (17/12 17:17) |
| **Boutique** (pièces) | matériaux de base (#134 achat 50 %) | tous | LIVE |
| **Échanges** entre joueurs | doubles de souvenirs (#93) ; ressources : non décidé | inscrits | LIVE pour souvenirs |

### 4.2 Paliers proposés (chaque palier ne consomme que les paliers inférieurs)

| Palier | Contenu | Sources de base |
|---|---|---|
| T0 — brut | matériaux minés, bois, fibres, récoltes | mine, parcelles, cultures, boutique |
| T1 — transformé | fer raffiné, planches, farine, nourriture simple | forge / scierie / cuisine à partir de T0 |
| T2 — composant | vis, boulons, engrenages, nourriture élaborée | atelier à partir de T0–T1 |
| T3 — ouvrage | bâtiments, niveaux, monuments, incubateur | recettes de construction à partir de T0–T2 |

Règles vérifiées **par le serveur à la publication d'une recette** (proposition, rien codé) :

- **Acyclique** : une recette de palier N ne consomme que des paliers < N (ou une ressource de palier N déjà produite par une autre recette publiée sans cycle). Un tri topologique du graphe des recettes publiées refuse toute publication qui crée un cycle.
- **Amorçable** : chaque ressource utilisée dans une recette publiée doit être atteignable depuis T0 **par des sources de base** (mine, parcelles, cultures, boutique). Une ressource produite *uniquement* par expédition, événement, échange ou créature est autorisée comme ingrédient **facultatif** (recette alternative, bonus) mais refusée comme ingrédient **obligatoire** du chemin principal (maison, extensions, bâtiments de base).
- **Nouveau joueur** : le premier terrain, la maison et le premier bâtiment de production restent constructibles avec T0 seul (déjà le cas du barème provisoire #136).
- **Bâtiment requis** : une recette exigeant un bâtiment ne peut pas être nécessaire pour construire ce même bâtiment (cas particulier du cycle).

Exemple de chaîne (illustratif, quantités à fixer) : minerai de fer + charbon → (Forge, Fonte) fer raffiné → (Atelier) vis / boulons → recette « Atelier niv. 2 » ou « Entrepôt niv. 2 ». Bois (arbre de parcelle) → (Scierie ou Atelier) planches → recette « Maison niv. 3 ».

### 4.3 Exploration des parcelles : exploiter ou libérer (18/12)

Options pour un élément naturel occupant des cases (question 5) :

| Option | Effet | Avantage | Risque |
|---|---|---|---|
| A — **Récolter** (charges, repousse) | l'arbre reste, donne du bois à chaque récolte, repousse en X h | revenu passif régulier, sessions courtes | occupe de la place |
| B — **Abattre** (définitif) | gros lot de bois une fois, cases libérées | choix stratégique « place vs ressource » | ressource finie : bois rare à terme |
| C — **Souche** (B puis repousse lente si laissée libre) | combine A et B | le joueur choisit sa densité | plus complexe à expliquer |

Recommandation : **A + B** au lancement (C plus tard) ; les éléments sont générés depuis la graine de la parcelle (déjà en base, jamais envoyée au client), y compris sur les parcelles déjà acquises sans jamais toucher un bâtiment posé (question 9 de #136, toujours ouverte).

## 5. Registre des activités

| # | Activité | Boucle (action → attente → gain) | Session | Consomme | Produit | Dépend de | Statut / ticket |
|---|---|---|---|---|---|---|---|
| 1 | Minage manuel | clic → bloc → matériaux + pièces | continu | charges de pioche | T0, pièces, classement | — | LIVE |
| 2 | Consommables de minage (runes, bombes) | achat → usage ciblé | secondes | pièces, matériaux | matériaux, choix | minage | LIVE (#144, #146) |
| 3 | Monuments communautaires | dépôt de matériaux → paliers collectifs | 1 min | T0 | progression commune | inventaire | LIVE (#132) |
| 4 | Village : construction / niveaux | recette → travaux (h/jours) → bâtiment | 1–2 min | T0–T2, pièces | place, déblocages | terrain | LIVE / niveaux OFF (#136) |
| 5 | **Agriculture** (retenue 17/12) | planter → pousser (h) → récolter | 1 min | graines, eau ? | T0 végétal | parcelle cultivable | à concevoir (§5.1) |
| 6 | Transformation (cuisine, moulin) | recette → minuteur → produit | 1 min | récoltes | nourriture | bâtiment | à concevoir |
| 7 | Œufs, incubation, soins | charbon + caresse 48 h → éclosion | 30 s | charbon | créature | œuf trouvé | LIVE privé / drop OFF (#135) |
| 8 | **Expéditions** | envoyer créature (stamina) → retour (h) → butin | 1 min | stamina, nourriture | ressources non minières | créature | idée (§5.2) |
| 9 | Récolte des éléments naturels | taper l'arbre → bois → repousse | 30 s | — | bois, fibres | parcelle | interface inerte (§4.3) |
| 10 | Artisanat (forge Fonte, atelier) | recette → minuteur → composant | 1 min | T0–T1 | T1–T2 | bâtiment | architecture (#136 §13.3) |
| 11 | **Archéologie** | fragments trouvés en minant → assembler / énigme | 2–5 min | fragments | squelette exposé, statut | minage | idée (§5.3) |
| 12 | **Recherche / recettes** | projet de recherche → durée → recette débloquée | 30 s | pièces, matériaux | recettes, confort | bâtiment ? | idée (§5.4) |
| 13 | **Objectifs personnels** | objectif choisi → progression → trophée | passif | — | statut, petites récompenses | minage | idée (§5.5, #58) |
| 14 | Forge +1 dégât | travaux très longs et coûteux → +1 additif | — | énormément | dégâts manuels | maison niv. 2 | étude chiffrée (#136 §12.5) |
| 15 | Échanges | proposer / accepter | 1 min | doubles | souvenirs | 24 h / 200 blocs | LIVE souvenirs (#93) |

### 5.1 Agriculture (retenue par le propriétaire)

Proposition de forme (rien n'est chiffré : espèces, durées, recettes à arbitrer — question 3) :

- **Parcelle cultivable 2×2** (déjà au catalogue, max 4) : 1 culture à la fois par parcelle. Planter coûte des graines (obtenues en récoltant : ~1 graine rendue par récolte → jamais bloqué ; graines de base aussi en boutique en pièces).
- **Croissance hors ligne** calculée par le serveur (heure de maturité en base). Mûre = elle **attend indéfiniment** (pas de flétrissement). Arrosage facultatif ? Recommandation : **pas d'arrosage obligatoire** ; au plus un « coup de pouce » gratuit qui réduit le temps restant, une fois par cycle (geste de retour, pas punition).
- **3 profils de durée** pour coller aux sessions : rapide (1 h, petit rendement), journée (8 h), nuit (24 h, meilleur rendement par heure de présence nulle).
- **Transformation** : cuisine/moulin (bâtiment futur) → nourriture. **Récupération de stamina** : une nourriture rend N stamina ; **préférences d'espèce** (Lithor préfère X : +50 % de stamina) — donne une raison de diversifier les cultures sans les rendre obligatoires (toute nourriture rend au moins la valeur de base).
- **Sans créature**, l'agriculture garde un usage : vente (prix bas, #134), recettes de construction (fibres → corde ?), monuments ; elle ne doit pas être un cul-de-sac pour la majorité des joueurs, qui n'auront pas d'œuf avant longtemps (20 exemplaires dans l'Édition fondatrice).

### 5.2 Expéditions de créatures (piste 17/12)

- Envoyer une créature (stamina consommée) sur une destination de **1 h / 4 h / 12 h** ; butin tiré par le serveur à l'envoi (graine figée : pas de relance en rechargeant), livré au retour, attend indéfiniment.
- Produit des **ressources non minières** (bois, fibres, plantes, graines rares) — **toujours aussi accessibles autrement** (parcelles, cultures, boutique) : l'expédition est un multiplicateur de confort, pas une porte.
- Rareté des créatures : 20 œufs par édition → la majorité des joueurs n'en aura pas avant longtemps. Deux garde-fous possibles (question 4) : (a) **expéditions de village sans créature** (« porteurs » ou « éclaireur » du village, moins efficaces) ; (b) **aucune** ressource exclusive aux expéditions dans le chemin principal (règle §4.2). Recommandation : (b) obligatoire, (a) à décider plus tard.
- Pas de mort ni de blessure de créature ; stamina à 0 = repos (récupération lente gratuite + nourriture pour accélérer).

### 5.3 Archéologie (fossiles, énigmes)

- Lien naturel avec les œufs fossilisés et l'identité « mine » : des **fragments de fossile** tombent du minage manuel validé (comme les blocs festifs #103, plafonds quotidiens) ; un squelette = N fragments distincts à réunir (doubles échangeables via #93).
- **Assemblage** : écran court (glisser les os à leur place, ou énigme de silhouette) → squelette exposé dans un bâtiment « Musée » du village (statut + petit bonus cosmétique). Réutilise les mécanismes de collections hebdomadaires (pitié #56, doubles #93).
- Intérêt : activité **non répétitive** (chaque squelette est différent) et à **objectif personnel** (complétion), sans effet sur le classement.

### 5.4 Recherche / recettes

- Un bâtiment (Bibliothèque / Bureau d'études) lance un projet de recherche (pièces + matériaux, 4–48 h) qui **débloque une recette** (transformation, bâtiment, consommable) pour le joueur.
- C'est le **puits de pièces** le plus propre : il convertit les pièces saisonnières en connaissance permanente non échangeable, sans créer de stock revendable (pas de report intersaison, §6).
- Garde-fou : les recettes de base ne sont **jamais** derrière une recherche (un nouveau joueur ne doit pas rechercher pour construire sa maison).

### 5.5 Objectifs personnels indépendants du classement

Réponse directe au diagnostic 2.1 (premier ou dernier, le joueur garde une raison de cliquer) :

1. **Records personnels** (#58) : meilleure profondeur, meilleur nombre de blocs manuels sur une saison, meilleure session, plus gros bloc… Chaque saison affiche « ton record : X — cette saison : Y » ; battre son record = trophée de saison personnel (cosmétique + éventuellement 1 fragment, comme le trophée 7/7 #100).
2. **Maîtrise par matériau** : compteurs permanents par matériau miné (pierre, fer, émeraude…), paliers bronze/argent/or → badge (#38, déjà 70 badges) ; donne une raison de descendre plus loin (nouveaux matériaux) même sans espoir au classement.
3. **Objectif de saison choisi** : au début de la saison, le joueur choisit 1 cible parmi 3 calées sur **son propre historique** (« 300 blocs », « atteindre 180 m », « 10 fragments ») ; réussite = récompense modeste. Le leader se mesure à lui-même, les autres ne sont pas écrasés par lui.
4. **Carnet de progression permanent** : jalons de collection, village, créatures (« premier bâtiment », « première culture », « premier squelette ») — sert aussi de tutoriel des nouvelles boucles.

Toutes ces récompenses restent **cosmétiques ou petites et plafonnées**, validées par le serveur (blocs manuels validés uniquement, jamais l'Auto-Dig seul), et n'entrent pas dans le classement.

### 5.6 Forge à bonus +1 (rappel)

Étudiée et chiffrée dans #136 (§11 et §12.5) : +1 dégât additif par niveau, coups manuels, avant la pioche émoussée, plafond 5 recommandé, coûts très élevés (2 M → 12 M pièces + matériaux + gemmes/fragments, 1 à 10 jours). C'est la **seule** passerelle proposée entre la couche permanente et le classement. Barème toujours en attente (question 8 de #136) ; rien n'est répété ici.

## 6. Économie : puits de pièces et équilibres

- **Problème mesuré** : les pièces du joueur le plus actif (13,7 M) n'ont pas d'usage et disparaissent chaque semaine ; les autres en ont < 120 k.
- **Puits proposés**, du plus sûr au plus risqué :
  1. **Recherche** (§5.4) : pièces → recette permanente non échangeable. Aucun report revendable.
  2. **Travaux de village** (niveaux, Forge) : pièces → bâtiment permanent. Déjà le modèle #136.
  3. **Graines, consommables** (runes, bombes) : pièces → effet immédiat dans la saison. Déjà LIVE.
  4. **Achat de matériaux T0** (#134) : risque de report intersaison (achat en fin de saison, revente au début) — garder le plafond recommandé par #134.
- **Coûts indexés** : un barème fixe est trop cher pour 6 joueurs sur 8 et trivial pour le 8ᵉ. Deux leviers : (a) recettes **à forte part matériaux** (les matériaux demandent du temps de jeu, pas de la richesse) ; (b) coûts en pièces **progressifs** par niveau (×1,5–×2). Recommandation : (a) + (b), pas d'indexation sur la fortune du joueur (opaque et injuste).
- **Production plafonnée** : chaque bâtiment/production a un stockage max (pas de production infinie hors ligne, qui deviendrait la vraie source de richesse au lieu du minage). Repère : une journée d'absence doit rapporter **moins** qu'une session de minage active.
- **Revente** des produits du village (#134) : prix **bas** (≤ coût en pièces des entrées) pour qu'aucune chaîne ne devienne une imprimante à pièces ; à vérifier par simulation avant chaque recette publiée (le simulateur #134 peut être étendu).
- **Pas de pay-to-win** : aucune accélération payante en euros ; gemmes éventuellement acceptées pour accélérer un minuteur **après** décision #49/#129 (question 6).

## 7. Architecture proposée (rien codé)

Elle prolonge exactement les interfaces déjà déployées inertes dans #136 (§13.2–13.3) :

| Brique | Rôle | État |
|---|---|---|
| `monuments.registerResourceSource` + `resources()` | catalogue commun multi-sources | LIVE inerte |
| `resource_catalog` (+ champ `tier`) | ressources data-driven, palier T0–T3 | proposé |
| `village_node_types` / `village_nodes` | arbres, rochers de surface ; charges, repousse | proposé |
| `production_recipes` (+ `tier`, `bootstrap`) / `village_jobs` | fabrication versionnée, figée à l'envoi | proposé |
| `crop_types` / état dans `village_buildings.state` | cultures, durées, rendement, graines | colonne `state` prête |
| `expedition_types` / `creature_expeditions` | destinations, stamina, butin figé à l'envoi | proposé (après #135) |
| **Validateur de graphe** | tri topologique + accessibilité depuis T0 à chaque publication de recette | proposé (§4.2) |
| `personal_records` / `personal_objectives` | records, maîtrise, objectif de saison | proposé (§5.5) |
| Socle commun | `_op` (main de jeu, idempotence, révision, journal), conclusion paresseuse, emplacements simultanés | LIVE (#136) |

Contrôles systématiques pour chaque brique : idempotence (double envoi = un seul effet), multi-appareils, absence longue (aucune perte), changement de barème pendant un minuteur (la version payée fait foi), bac à sable #131 pour la recette, panel FR/EN/NL/ES, tests automatisés.

## 8. Ordre de réalisation proposé (chaque lot soumis à un GO distinct)

| Lot | Contenu | Pourquoi d'abord | Prérequis |
|---|---|---|---|
| L1 | **Objectifs personnels** : records + objectif de saison choisi (§5.5) | répond directement au retour 17/12, petit, ne touche pas l'économie permanente | aucun (#58) |
| L2 | **Catalogue de ressources + validateur de graphe** (§4.2, §7) | fondation de tout le reste ; empêche les blocages par construction | #136 §13 (fait) |
| L3 | **Éléments naturels des parcelles** (bois) — récolter / abattre | première boucle courte du village, sans créature | L2, question 5 |
| L4 | **Agriculture** (cultures + graines) | retenue par le propriétaire ; usage sans créature | L2, question 3 |
| L5 | **Fabrication** (Fonte, atelier, planches) | donne un sens aux paliers et un puits | L2, L3 |
| L6 | **Nourriture → stamina** | relie agriculture et créatures | L4, drop des œufs (#135) |
| L7 | **Expéditions** | après des créatures réellement possédées | L6 |
| L8 | **Archéologie / musée** | activité non répétitive, collection | indépendant (après L1) |
| L9 | **Recherche** | puits de pièces permanent | L5 |

Forge +1 et maison évolutive suivent leur propre calendrier (#136). Priorité aux P0 et à #135 maintenue.

## 9. Mesures à suivre (avant et après chaque lot)

Sur `user_events` / `daily_login_claims` (déjà disponibles) : joueurs actifs/jour, rétention J+1 / J+7 / J+30 des nouveaux inscrits, nombre de sessions par jour et durée, part des joueurs ayant utilisé chaque boucle dans la semaine, pièces de fin de saison (médiane et max) avant/après les puits. Un mécanisme qui ne sert à personne au bout de 3 semaines est revu ou retiré (#58).

## 10. Choix faits seul

- **Pas de code** malgré les interfaces déjà prêtes : le ticket l'interdit explicitement ; rien n'a été ajouté aux annonces Bientôt ni au changelog.
- **Données réelles** lues sur une copie de la base (agrégats anonymes, aucun pseudo) pour ancrer le diagnostic ; copie supprimée aussitôt.
- **Aucun chiffre de barème** (durées, rendements, prix) n'est proposé comme valeur : le propriétaire a demandé de ne rien imposer ; seuls des ordres de grandeur de session (1 h / 8 h / 24 h) sont suggérés.
- **Pas de doublon** avec #136 : la Forge, la maison évolutive et l'architecture de production y sont déjà étudiées ; ce document y renvoie.

## 11. Décisions demandées au propriétaire (aucune bloquante — étude)

1. **Principes §3** (indépendance du classement, aucune pénalité d'absence, ressources toujours amorçables sans créature, data-driven) : les adopter comme règles du registre ? *Recommandé : oui.*
2. **Ordre des lots §8** : commencer par L1 (objectifs personnels) puis L2 (catalogue + validateur) ? Ou commencer directement par l'agriculture (L4) ? *Recommandé : L1 puis L2, L4 juste après.*
3. **Agriculture** : (a) pas de flétrissement, (b) pas d'arrosage obligatoire, (c) graines rendues par la récolte + boutique en pièces, (d) trois profils 1 h / 8 h / 24 h. *Recommandé : les quatre ; espèces, durées et préférences restent à fixer par toi.*
4. **Expéditions sans créature** : faut-il prévoir des « expéditions de village » moins efficaces pour les joueurs sans créature, ou seulement la règle « aucune ressource exclusive aux expéditions dans le chemin principal » ? *Recommandé : la règle seule maintenant, décider des expéditions de village plus tard.*
5. **Éléments naturels** : options A récolter + B abattre (sans souche au départ) ? *Recommandé : A + B.*
6. **Accélération des minuteurs** : aucune (recommandé pendant la bêta), en gemmes, ou en pièces ?
7. **Objectifs personnels** : récompense d'un record battu / objectif de saison réussi = cosmétique seul, ou cosmétique + 1 fragment (comme le trophée 7/7) ? *Recommandé : cosmétique + 1 fragment, une fois par saison.*
8. **Archéologie** : intéressante pour toi (fragments de fossile en minant, assemblage, musée) ? *Recommandé : oui, après L1.*

## 12. Restant à réaliser

Tout, après GO lot par lot (§8). Aucun travail en cours, aucune branche de code. Branche de ce document : `docs/142-activites-complementaires`.

## 13. SHA, vérifications, déploiement

- Branche `docs/142-activites-complementaires` (commit `2a6b5d8`) ; **`develop` = `19e9b42`** (fusion `--no-ff`).
- Tests locaux : `npm test` sur `develop` fusionné, **sans fichier de clé IA** (`HOME` temporaire) : **1687/1687**. `node scripts/check-player-changelog.js` : 61 entrées valides.
- GitHub Actions `develop` `19e9b42` (https://github.com/ReC82/Dig/actions/runs/50338332579) : **premier passage en échec** sur `economy-sim : espérance des coffres de la boutique = rollChest` (pièces 633,18 vs 612,5 attendu, écart 3,4 % > tolérance 3 %). Ce test tire 30 000 coffres avec `Math.random` : échec aléatoire, sans lien avec ce ticket (un fichier Markdown ajouté ; même code vert sur `78f9890`). Mesuré en local : 0 échec sur 40 répétitions. Job relancé : **succès** (même run, 2ᵉ tentative). Suggestion hors périmètre (à traiter dans #147/#49) : graine fixe ou tolérance élargie pour ce test.
- **Déploiement : aucun** — documentation seule, rien ne change en jeu (un commit de documentation ne justifie pas un redéploiement). Production inchangée (`8942568`).
- Changelog joueur : **aucun** (étude). Onglet Bientôt : **aucune annonce** (pistes non autorisées, aucun chantier).
- Données joueurs : lecture seule d'une copie de la base (agrégats anonymes), copie supprimée ; aucune écriture.
- **Test fonctionnel** : rien à tester en jeu. **À lire (15 min)** : sections 2 (diagnostic), 3 (principes), 4.2 (règle anti-blocage), 8 (ordre des lots) et 11 (8 décisions).
