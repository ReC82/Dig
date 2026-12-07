# Ticket #52 — [Idée future] Inventaire des ressources récoltées, bois et futurs bâtiments

Lien : https://github.com/ReC82/Dig/issues/52

## Session du 07/12/2026 (DIGORCH) — règle de crédit de l'inventaire : étude et simulations

Réponse au commentaire du propriétaire du 07/12 (https://github.com/ReC82/Dig/issues/52#issuecomment-7480207813) :
un vrai inventaire persistant des matériaux minés, distinct des statistiques et des collections, en vue
des futures constructions communautaires (#82). Demande : étudier le crédit par clic manuel validé, par
bloc détruit, par rendement configurable ou par dégâts, et son effet sur la puissance de pioche,
l'Auto-Dig, l'anti-bot et l'économie, puis **proposer une règle et des simulations avant d'activer le
crédit réel**. Pas de monuments à ce stade.

### 1. État réel

**Étude + simulateur intégrés dans `develop`, non déployés : aucun changement du jeu.** Les fichiers
ajoutés (outil d'étude `tools/balance/resource-sim.js`, son test et ce rapport) ne sont pas servis aux
joueurs ; aucune table, aucun réglage, aucun crédit. Rien n'est à tester en jeu pour l'instant.
L'annonce publique demandée via #121 **existe déjà** : élément 🔜 Bientôt « Inventaire et monuments
historiques » (actualité n° 56, publiée le 07/12 à 16:09 UTC, vérifiée en lecture seule) ; rien n'a été
ajouté. Pas d'entrée de changelog joueur (rien de visible ne change) : `Changelog-joueur: aucun`.

Classement : **Après lancement**.

### 2. Ce que le serveur sait vérifier aujourd'hui (lecture du code)

| Donnée | Où | Ce qui est vérifié |
|---|---|---|
| Blocs par matériau | `badges.processSave` (`blocks:<type>`) | écart déclaré, **borné par les mètres retenus** par le serveur, type publié et atteint ; mélange blocs manuels **et** Auto-Dig |
| Blocs manuels validés (total) | `season_rankings.effective_manual_blocks` (`seasons.processAntiCheat`) | ≤ clics déclarés (+1 report any_hit #118/#122), plafond **8 clics/s** sur fenêtres ≥ 3 s, gel pendant un défi/une suspension (#25), ≤ profondeur − 1 |
| Clics manuels | `season_rankings.manual_clicks` | **compteur déclaré par le navigateur** ; seul son rythme est borné (8/s). Aucun lien serveur entre un clic et un bloc précis (PV exacts #77 en mode observation seulement) |
| Dégâts | — | non mesurés par le serveur (dépendent de la pioche, des reliques, des charges #71, déclarés) |

Données réelles (copie de la base, agrégats seulement) : saison 50 en cours 26 959 clics pour 570 blocs
manuels validés (≈ 47 clics par bloc) ; saison 49 : 71 558 clics pour 688 blocs (≈ 104 par bloc). Depuis
l'activation des badges : 2 885 blocs validés au total, dont 2 035 manuels.

### 3. Simulations (`node tools/balance/resource-sim.js --runs 200`)

Moteur du simulateur #49 (vrai code du jeu, catalogue publié, PV tirés à part de la nature du bloc) avec
la pioche à charges de production (5 000 charges, +1 / 10 s, 1 dégât à vide), le plafond de 8 clics/s
et la règle any_hit. Matériaux : pierre (pierre, grès, granite), argile (terre meuble, argile), un
matériau par minerai, obsidienne ; **coffres, gemmes et blocs festifs ne donnent rien** (pas de bois
sans décision). « Unités » = total des matériaux crédités.

#### Une heure à équipement figé (réserve pleine au départ, moyenne de 20 heures)

| Profil | Mètres | Blocs manuels | Coups manuels | Coups / bloc | Panne de charges après | Clic | Bloc manuel | Bloc + Auto-Dig | Dégâts |
|---|---|---|---|---|---|---|---|---|---|
| Mobile lent — 30 m, pioche 3, 2 clics/s | 79 | 79 | 6 801 | 85,7 | 44 min | 6 205 | 72 | 72 | 1 570 |
| Début — 30 m, pioche 3, 4 clics/s | 94 | 94 | 13 696 | 145 | 22 min | 12 105 | 85 | 85 | 2 140 |
| Capture 02/11 — 122 m, pioche 8 (+4 Œil), Chance 5, Sac 6, Auto-Dig 4, 4 clics/s | 114 | 114 | 13 716 | 120,2 | 22 min | 12 206 | 99 | 99 | 6 105 |
| Milieu — 300 m, pioche 12, Chance 8, Sac 9, Auto-Dig 6, 5 clics/s | 79 | 79 | 17 249 | 217,5 | 17 min | 14 396 | 68 | 68 | 8 068 |
| Avancé — 800 m, tout au max, reliques 3, 6 clics/s | 64 | 64 | 20 314 | 318,4 | 15 min | 15 947 | 51 | 51 | 9 479 |
| Autoclicker au plafond accepté — 122 m (équipement capture), 8 clics/s | 127 | 127 | 27 374 | 216,1 | 11 min | 24 159 | 110 | 110 | 7 256 |
| Onglet ouvert seul — 300 m, Auto-Dig 6, passage /10 min | 15 | 0 | 0 | — | jamais | 0 | 0 | 13 | 0 |

Écart avec le joueur « Début — 30 m » (×) :

| Profil | Clic | Bloc manuel | Bloc + Auto-Dig | Dégâts |
|---|---|---|---|---|
| Mobile lent — 30 m, pioche 3, 2 clics/s | ×0,5 | ×0,8 | ×0,8 | ×0,7 |
| Début — 30 m, pioche 3, 4 clics/s | ×1 | ×1 | ×1 | ×1 |
| Capture 02/11 — 122 m, pioche 8 (+4 Œil), Chance 5, Sac 6, Auto-Dig 4, 4 clics/s | ×1 | ×1,2 | ×1,2 | ×2,9 |
| Milieu — 300 m, pioche 12, Chance 8, Sac 9, Auto-Dig 6, 5 clics/s | ×1,2 | ×0,8 | ×0,8 | ×3,8 |
| Avancé — 800 m, tout au max, reliques 3, 6 clics/s | ×1,3 | ×0,6 | ×0,6 | ×4,4 |
| Autoclicker au plafond accepté — 122 m (équipement capture), 8 clics/s | ×2 | ×1,3 | ×1,3 | ×3,4 |
| Onglet ouvert seul — 300 m, Auto-Dig 6, passage /10 min | ×0 | ×0 | ×0,2 | ×0 |

#### Saison de 7 jours d'un nouveau joueur (médianes)

| Profil | Heures jouées | Profondeur max | Blocs manuels | Coups manuels | Pierre (bloc) | Charbon (bloc) | Fer (bloc) | Or (bloc) | Pierre (clic) | Pierre (bloc + Auto-Dig) |
|---|---|---|---|---|---|---|---|---|---|---|
| Occasionnel lent (20 min/j à 2 clics/s, 4 j/7) | 1,3 | 209 | 208 | 9 576 | 120 | 21 | 13 | 10 | 5 517 | 120 |
| Débutant (20 min/j, 4 j/7) | 1,3 | 308 | 307 | 18 861 | 170 | 29 | 19 | 16 | 10 398 | 170 |
| Régulier (1 h/j, 7 j/7, bonus pub) | 14 | 731 | 679 | 141 007 | 333 | 56 | 38 | 38 | 68 986 | 357 |
| Assidu (3 h/j + 4 h onglet ouvert) | 49 | 960 | 797 | 487 666 | 378 | 64 | 44 | 47 | 230 151 | 454 |
| Automatique (15 min/j + 8 h onglet) | 57,8 | 690 | 278 | 26 925 | 137 | 23 | 16 | 16 | 13 286 | 339 |


### 4. Lecture des résultats

- **Par clic (« 1 clic pierre = 1 pierre »)** — à écarter comme règle de crédit :
  - ≈ 100 à 300 unités par bloc, donc des stocks de dizaines à centaines de milliers par semaine
    (pierre : 10 000 pour un débutant, 230 000 pour un assidu) : chiffres illisibles, coûts de
    construction impossibles à calibrer ;
  - récompense **le nombre de coups, pas le progrès** : une pioche émoussée (charges vides, 1 dégât)
    rapporte autant par seconde qu'une pioche pleine ; améliorer sa pioche *réduit* le gain par mètre ;
  - **l'autoclicker au plafond toléré gagne ×2** (le plus fort écart de toutes les règles) et le joueur
    lent sur téléphone ×0,5 ;
  - le serveur ne connaît que le **total de clics déclaré** : il faudrait un nouveau compteur de clics
    par matériau, entièrement déclaré, impossible à recouper avec un bloc précis.
- **Par dégâts** — à écarter : un joueur avancé gagne ×4,4, la profondeur et la pioche (en partie
  achetables) multiplient le stock, et le serveur ne mesure pas les dégâts.
- **Par bloc avec Auto-Dig seul** — déconseillé : l'onglet ouvert sans joueur rapporte (profil
  « Automatique » : 339 pierres au lieu de 137), en contradiction avec l'esprit « minage manuel » du
  classement (#73) et des journées actives (#38).
- **Par bloc manuel validé, rendement par matériau (1 par défaut)** — **recommandé** :
  - écart entre profils ×0,6 à ×1,3 (le plus équitable), autoclicker ×1,3 seulement (chaque bloc reste
    borné par ses PV, les charges et la profondeur retenue), onglet seul = 0 ;
  - ordres de grandeur lisibles : par semaine ≈ 120–380 pierres, 20–65 charbons, 13–45 fers, 10–47 ors ;
  - repose **entièrement sur des compteurs déjà validés** par le serveur (mètres retenus, blocs manuels
    validés, plafond de clics, gel anti-bot) ;
  - la puissance de pioche n'apporte qu'un avantage borné (plus de blocs par heure, mais moins aux
    grandes profondeurs) ; aucun effet sur le classement (les stocks n'y entrent pas) ni sur les
    pièces, gemmes ou fragments (aucune conversion : pas de nouvelle source d'inflation) ;
  - « 1 clic pierre = 1 pierre » reste vrai pour un bloc cassé d'un seul coup : la règle se formule
    pour le joueur « chaque bloc que tu casses à la main rejoint ton inventaire ».
  - Rendement configurable : table admin « bloc → matériau × quantité » (1 par défaut ; un minerai rare
    peut valoir 2 si les coûts des monuments l'exigent, à simuler avec cet outil).

### 5. Conception proposée pour l'activation (non implémentée)

1. **Crédit** dans la transaction de `badges.processSave`, après le calcul des blocs validés par type :
   crédit d'un matériau = min(écart validé de ses blocs, écart des **blocs manuels validés** de la même
   sauvegarde réparti au prorata des types). Nouveau compteur navigateur `stats.minedManualByType`
   (règle any_hit) pour départager manuel/Auto-Dig, toujours plafonné par ces deux bornes serveur.
   Pendant un défi ou une suspension (#25) : aucun crédit (même gel que le classement).
2. **Tables (ajouts seuls, idempotents)** : `player_resources(user_id, resource_id, qty, updated_at)` ;
   `resource_ledger(id, user_id, resource_id, delta, reason, ref, created_at, UNIQUE(user_id, resource_id, ref))`
   — un crédit par sauvegarde (`ref` = révision de sauvegarde), donc une sauvegarde rejouée ne crédite
   rien deux fois ; références de comptage dans une ligne de suivi comme `badge_tracking.ref_counts`.
3. **Intersaison** : stocks **permanents** ; la clôture de saison ne touche pas `player_resources` ;
   les références de comptage se recalent à chaque nouvelle saison sans crédit (comme les badges).
4. **Consommables futurs** : toute dépense = route serveur transactionnelle avec clé d'idempotence et
   ligne négative du registre (modèle des coffres `chestShop.js`) ; contribution à un monument d'équipe
   (#82) = transfert vers un stock commun. Correction admin = ligne de registre, jamais de suppression.
5. **Interrupteur** `resources_mode` : `off` (défaut) → `shadow` (crédit calculé et enregistré, rien
   d'affiché : chiffres réels avant décision) → `test` (pseudos listés) → `on`. Départ à zéro au
   passage en `shadow`/`on` : **aucun rétrocrédit**.
6. **Interface compacte** : une ligne « 🎒 Matériaux » en tête de la vue Collection, une puce par
   matériau avec l'icône existante du bloc (bibliothèque #22/#40) et le stock (format compact K/M #113) ;
   matériau jamais obtenu = puce grise « ? » ; toucher une puce = fiche avec les 20 derniers mouvements.
   Masquée tant que `resources_mode` ≠ `test`/`on`.

### 6. Vérifications effectuées

- `node --test test/resource-sim-52.test.js` : 4 tests réussis (graine reproductible ; coffres, gemmes
  et festifs sans matériau ; Auto-Dig seul = 0 hors règle « bloc_tous » ; propriétés de la recommandation).
- Simulateur exécuté (200 saisons par profil, 20 heures par équipement) ; aucun accès réseau ni base.
- Lecture seule d'une copie de la base de production (agrégats, aucune donnée personnelle reprise ;
  copie supprimée) ; vérification de l'annonce 🔜 n° 56.
- `npm test` complet sur `develop` fusionné (`da761fc`) : **1 421 / 1 421 réussis** ; tests du simulateur
  (#52 + #49) relancés sans fichier de clé IA (`HOME` temporaire) : 13 / 13.
- **SHA sur `develop` : `da761fc`** (branche `docs/52-inventaire-ressources-v2`, commit `9a35c06`).
- Reproduire : dans un worktree, `npm ci`, puis `node tools/balance/resource-sim.js --runs 200` et
  `node --test test/resource-sim-52.test.js`.
- **Impact sur les données des joueurs : aucun.**

### 7. Déploiement

**Non déployé, volontairement** : aucun fichier servi aux joueurs ne change (outil d'étude, test,
rapport). Le prochain déploiement ordinaire l'emportera sans effet. Version en production inchangée.

### 8. Choix techniques faits seul

- Simulation coup par coup (et non au débit moyen) pour tenir compte de la panne de charges, qui change
  tout pour la règle « par clic ».
- Regroupement en 10 matériaux (pierre, argile, charbon, fer, or, quartz, obsidienne, argent, platine,
  fer météorique) : moins de tuiles sur mobile ; modifiable.
- Aucune nouvelle annonce 🔜 : celle du propriétaire existe déjà (n° 56).

### 9. Décisions demandées au propriétaire

1. **Règle de crédit** : (A) par bloc manuel validé, rendement par matériau réglable (1 par défaut) —
   *recommandé* ; (B) par clic manuel ; (C) par dégâts ; (D) par bloc, Auto-Dig seul compris.
2. **Blocs cassés par l'Auto-Dig seul** : rien — *recommandé* ; ou une fraction (ex. 25 %).
3. **Regroupement** : 10 matériaux (pierre = pierre + grès + granite, argile = terre + argile, un par
   minerai) — *recommandé* ; ou un compteur par bloc (≈ 16 tuiles).
4. **Étape suivante** : coder le crédit en mode `shadow` (enregistré, invisible, départ à zéro) pendant
   1 à 2 semaines pour comparer aux simulations, puis inventaire visible en lecture seule en mode test —
   *recommandé*.

Les questions du 03/11 sont remplacées : stocks permanents (réponse du 07/12), pas de bois sans
décision (option « planches des caisses » mise en attente), monuments reportés (#82).

### 10. Restant à réaliser (Après lancement, après les décisions 1 à 4)

1. Crédit serveur + tables + interrupteur `resources_mode` (shadow), tests automatisés, migration testée
   sur copie de la base.
2. Vue « Matériaux » compacte (mode test), puis activation et entrée de changelog joueur.
3. Dépenses / monuments (#82) : plus tard, sur la même base de registre.

## Session du 03/11/2026 (DIGORCH) — étude et proposition d'architecture

### 1. État réel

**Étude livrée (ce rapport), intégrée dans `develop`, non déployée : aucun changement du jeu.**
Conformément au ticket (« sans activer ni modifier les ressources »), **aucune ligne de code du
jeu, aucun drop, aucune table et aucun réglage n'a été modifié**. Il n'y a donc rien à mettre en
production ni à tester en jeu pour l'instant.

Classement : **Après lancement** (idée de feuille de route ; le MVP public n'en a pas besoin).

### 2. Audit des données existantes : statistiques ≠ ressources

| Donnée | Où | Fiabilité | Nature |
|---|---|---|---|
| `stats.blocksDestroyed`, `stats.minedByType` | sauvegarde du navigateur (`public/js/gameState.js`, `save.js`) | **déclarée par le client** | statistique historique cumulée |
| `badge_player_stats` : `blocks:<type>`, `blocks_total`, `chests_opened` | serveur (`server/badges.js`, #38) | **validée** : le serveur ne crédite que l'écart déclaré, borné par les mètres retenus (#9/#25), seulement pour un type publié (#37) dont la profondeur est atteinte | statistique historique, depuis l'activation de #38 (02/11/2026 23:01 UTC) |
| Tirages d'événement (#56) | serveur (`server/monthlyEvents.js`) | validée (même base `blocks:<type>`) | objets uniques, pas des quantités |
| Pièces, gemmes, fragments | navigateur, enregistrés tels quels | déclarée (cf. #49, R1) | monnaies |

Constats (copie en lecture seule de la base de production, agrégats uniquement) :
- **Aucune ressource stockable n'existe aujourd'hui.** Il n'y a que des compteurs historiques.
  Les « blocs minés » ne sont jamais consommés et ne doivent pas le devenir (ils servent aux
  badges et aux événements).
- Pour le seul compte actif : **465** blocs déclarés depuis le début, **123** validés par le
  serveur depuis l'activation de #38. Les 342 blocs d'avant n'ont **aucune preuve serveur** :
  ils ne doivent pas être convertis en ressources (exigence du ticket respectée).
- Le catalogue publié (v3) compte **22 blocs** : terre (2), pierre (4), minerai (8), coffre (3),
  gemme (6). **Aucun bloc ni objet « bois »** n'existe ; les seules choses en bois sont la
  « vieille caisse » et le « coffre en bois » (catégorie coffre).
- La brique fiable à réutiliser existe déjà : le crédit validé de `badges.processSave`. Une
  ressource récoltée = un bloc validé de ce mécanisme, crédité dans **la même transaction**,
  à partir de zéro au jour de l'activation.

Rythme de récolte (simulateur de #49, `tools/balance/economy-sim.js`, profils de référence,
catalogue v3, 200 heures simulées par profil) — base de calibrage des coûts :

| Profil | Blocs/h | Pierre (pierre+grès+granite) | Charbon | Fer | Or | Caisses en bois (vieille + bois) | Coffre en fer |
|---|---|---|---|---|---|---|---|
| Début — 30 m | ≈ 126 | ≈ 88 | 15 | 10 | 0 | ≈ 8 | 2 |
| Capture 02/11 — 122 m | ≈ 195 | ≈ 119 | 20 | 14 | 11 | ≈ 13 | 4 |
| Milieu — 300 m | ≈ 168 | ≈ 83 (+ 10 obsidienne) | 14 | 10 | 9 | ≈ 10 | 3,5 |
| Onglet ouvert seul (Auto-Dig) | ≈ 14 | ≈ 9 | 1 | 1 | 1 | ≈ 1 | 0 |

Conséquence : la pierre est abondante (≈ 100/h), le charbon et le fer modérés (10–20/h), l'or et
les caisses rares (≈ 10/h). Une heure en Auto-Dig seul rapporte ≈ 10 fois moins qu'une heure
active : les coûts peuvent viser le jeu actif sans être triviaux pour un bot (le budget de dégâts
#25 borne déjà le crédit).

### 3. Proposition d'architecture (non implémentée)

**Principe : ressources tenues par le serveur, jamais par le navigateur** (cohérent avec #49 R1).

1. **Catalogue des ressources** (fichier versionné, administrable comme #37) : une ressource =
   `id`, icône/image, noms FR/EN/NL/ES, catégorie (`pierre`, `minerai`, `bois`, `special`),
   plafond de stock. Correspondance **bloc → ressource** par un champ facultatif `yields` du
   catalogue de blocs (`{ resource: 'pierre', qty: 1 }`), absent = rien. Recommandation de
   regroupement pour éviter 22 compteurs :
   - **Pierre** ← pierre, grès, granite ; **Argile** ← terre meuble, argile ;
   - un minerai = une ressource (charbon, fer, or, quartz, obsidienne, argent, platine, fer
     météorique) ;
   - **Planches** ← vieille caisse (1), coffre en bois (2) ; **Ferraille** ← coffre en fer (1) ;
   - **gemmes exclues** : elles sont déjà une monnaie (💎) ; un second compteur serait redondant.
2. **Tables** (ajouts purs, migration idempotente `CREATE TABLE IF NOT EXISTS`, aucune donnée
   existante touchée) :
   - `player_resources(user_id, resource_id, qty, updated_at, PRIMARY KEY(user_id, resource_id))` ;
   - `resource_ledger(id, user_id, resource_id, delta, reason, ref, created_at)` — chaque crédit
     ou dépense, pour l'historique, l'audit admin et l'idempotence (`ref` unique pour une
     construction) ;
   - plus tard : `player_buildings(user_id, building_id, level, built_at)` et un catalogue de
     bâtiments versionné (même modèle brouillon → publié → révisions que #37/#56).
3. **Crédit** : dans `badges.processSave`, après le calcul des blocs validés `n` par type, ajouter
   `n × yields.qty` à la ressource correspondante, dans la même transaction, plafonné au stock
   maximal. Garde-fous repris tels quels : rien sans mètre validé, rafale > 2 000 blocs ignorée
   (comme #56), départ à zéro (aucun crédit rétroactif).
4. **Dépense** : `POST /api/buildings/:id/upgrade` transactionnel côté serveur (vérifie les stocks,
   décrémente, écrit le registre, augmente le niveau), même schéma que l'achat des coffres
   (`server/chestShop.js`). Le navigateur ne fait qu'afficher.
5. **Interrupteurs** dans `admin_config` : `resources_enabled` et `buildings_enabled`, **désactivés
   par défaut** ; un mode TEST réservé à une liste de pseudos (comme #56) pour la recette.
6. **Saisons** : par défaut, recommandation **stocks et bâtiments permanents** (comme les
   fragments et reliques), effets **plafonnés et sans lien direct avec la profondeur** pour ne pas
   fausser le classement hebdomadaire (voir décision 1).

### 4. UX de l'inventaire (mobile 390 px et PC)

- **Pas de 7ᵉ bouton dans la barre du bas** (déjà 6 sur mobile) : un bloc **« 🎒 Inventaire »** en
  tête de la vue **Collection**, à côté des reliques, badges et événements, masqué tant que
  `resources_enabled` est faux.
- **Filtres en pastilles** : Tout · Pierre · Minerais · Bois · Spécial (une ligne défilante sur
  mobile, alignée sur PC).
- **Grille de tuiles** (3 colonnes mobile, 6 PC) : icône du bloc d'origine (bibliothèque #22/#40),
  nom, **quantité en stock** et barre de plafond discrète ; ressource jamais obtenue = tuile grise
  « ? » avec la profondeur d'apparition (incite à descendre sans dévoiler tout le catalogue).
- **Un seul compteur par ressource : le stock.** Le « total miné » historique n'est pas répété dans
  l'inventaire : il reste dans les badges (progression) ; la fiche détaillée d'une tuile peut
  l'afficher en petit (« miné depuis le … »).
- **Historique** : fiche d'une ressource → les 20 derniers mouvements du registre (« +2 planches —
  coffre en bois », « −40 pierre — Treuil niv. 1 »).
- **Notification** discrète au premier exemplaire d'une ressource (historique #26), jamais à chaque
  bloc (pas de bruit).

### 5. Le bois : origine et fonction

Pourquoi du bois dans une mine : les **étais** (soutènements), les caisses et l'outillage des
mineurs. Options classées (aucune n'est activée) :

| Option | Origine | Effort / risque | Avis |
|---|---|---|---|
| **A. Récupération sur les caisses** (recommandée) | vieille caisse → 1 planche, coffre en bois → 2 | aucun nouveau bloc ni drop : simple `yields` sur deux blocs existants ; les récompenses actuelles des coffres restent inchangées | ≈ 8–13 planches/h actives : rare sans être bloquant |
| **B. Étai abandonné** | nouveau bloc « étai de mine » (catégorie `bois`), 3–60 m, faible poids, via le catalogue #37 en brouillon | ajoute un bloc → change légèrement la répartition des drops (à simuler, #49) | donne une valeur aux premiers mètres de chaque saison (la profondeur repart à 0 le lundi) |
| C. Racines fossiles | rare en terre (1–15 m) | idem B | anecdotique, terre très rare après 15 m |
| D. Commerce / événement | échange de pierre contre bois, lot d'événement #56 | crée un taux de change à arbitrer | plus tard |

Fonction : **matériau de construction uniquement** (étais, charpentes), jamais converti en
pièces, gemmes ou fragments : pas de nouvelle porte d'inflation (#49).

### 6. Phase future : bâtiments (trois exemples, valeurs indicatives à simuler)

Règles proposées : 3 niveaux au plus au départ ; coût du niveau 1 ≈ 1–2 h de jeu actif, niveau 3 ≈
8–10 h cumulées ; effets **de confort ou plafonnés**, aucun effet direct sur la vitesse de descente
au-delà de quelques pour cent ; chaque bâtiment désactivable et ses chiffres modifiables par
l'admin.

| Bâtiment | Coût niv. 1 / 2 / 3 | Effet par niveau | Impact classement / économie |
|---|---|---|---|
| **⛏ Treuil (chevalement)** | 60 planches + 150 pierre / 120 pl. + 400 pierre + 40 fer / 200 pl. + 800 pierre + 100 fer | plafond des gains hors ligne 4 h → 5 / 6 / 8 h | pièces seulement, hors ligne déjà ≈ 10 × moins rentable que le jeu actif ; **aucun effet sur la profondeur** |
| **🔥 Forge** | 40 charbon + 30 fer + 100 pierre / 120 ch. + 80 fer + 20 or / 250 ch. + 150 fer + 60 or + 30 ferraille | −5 / −10 / −15 % sur le prix des améliorations de **pioche** (pièces) | accélère un peu le début de saison → **effet indirect sur la profondeur, à mesurer** avec le simulateur ; alternative sans risque : skins de pioche cosmétiques |
| **📦 Entrepôt** | 200 pierre + 30 planches / 500 pierre + 80 pl. + 30 fer / 1 000 pierre + 150 pl. + 80 fer | plafond de stock par ressource 500 → 1 000 / 2 500 / 5 000 | **aucun** effet économique : c'est le puits qui empêche l'accumulation infinie et donne une raison de construire |

Mesures à faire avant toute activation : rejouer `economy-sim.js` avec les effets (profondeur
médiane en fin de saison par profil, pièces/h), vérifier que l'écart de profondeur entre un joueur
« tous bâtiments niv. 3 » et un nouveau joueur reste sous un seuil fixé par le propriétaire
(proposition : ≤ 5 %).

### 7. Procédure de lecture / test

Rien à tester en jeu. Reproduire les chiffres de la section 2 (dans un worktree, `npm ci`) :

```bash
DB_FILE=test-52.sqlite node -e "const s=require('./tools/balance/economy-sim.js');for(const e of s.FIXED)console.log(e.label,s.hourAt(e,200).meters.mean)"
```

### 8. Vérifications effectuées et limites

- Lecture du code : `server/badges.js`, `server/monthlyEvents.js` (rapport #56), `public/js/blocks.js`,
  `gameState.js`, `save.js`, `index.html` (navigation), rapport #49.
- Requêtes **en lecture seule** sur la base de production (agrégats : nombre de comptes, compteurs
  de badges, catalogue publié). Aucune écriture, aucune donnée personnelle reprise ici.
- Simulateur #49 exécuté hors base (rythmes par type, 200 h par profil).
- Non fait (hors périmètre) : aucun code, aucune migration, aucun mockup interactif.
- **Impact sur les données des joueurs : aucun.**

### 9. Déploiement

**Aucun déploiement** : livrable documentaire uniquement, aucun changement du jeu. Version en
production inchangée.

### 10. Choix techniques faits seul

- Ressources côté serveur adossées au crédit validé de #38 (seule source fiable existante).
- Pas de crédit rétroactif, même à partir des compteurs de badges : ils prouvent l'activité, mais
  pas qu'elle doive devenir un stock (et créditer le seul compte actif serait arbitraire).
- Gemmes exclues de l'inventaire (déjà une monnaie).
- Inventaire dans la vue Collection plutôt qu'un nouvel onglet (place sur mobile).

### 11. Décisions demandées au propriétaire

1. **Portée des stocks et bâtiments** : (a) permanents, effets plafonnés sans lien avec la
   profondeur — *recommandé* ; (b) remis à zéro chaque saison comme les pièces ; (c) stocks
   saisonniers, bâtiments permanents.
2. **Origine du bois** : (A) planches récupérées sur les caisses — *recommandé pour démarrer* ;
   (A + B) ajouter ensuite un bloc « étai abandonné » en brouillon et simulé ; (D) seulement par
   événements.
3. **Premiers bâtiments** : Treuil + Entrepôt (sans effet sur le classement) — *recommandé* ; Forge
   seulement après simulation, ou en version cosmétique.
4. **Calendrier** : inventaire seul d'abord (affichage des stocks, sans dépense), après #49 R1
   (solde côté serveur) — *recommandé* ; ou attendre une spécification complète des bâtiments.

### 12. Restant à réaliser (après arbitrage, Après lancement)

1. Étape 1 — inventaire en lecture : catalogue des ressources, tables, crédit dans
   `processSave`, bloc « Inventaire » (désactivé par défaut, mode TEST), tests automatisés.
2. Étape 2 — bois selon la décision 2.
3. Étape 3 — catalogue de bâtiments administrable, dépense transactionnelle, simulation des
   effets, puis activation par le propriétaire.
