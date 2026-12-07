# Ticket #82 — Équipes et monuments historiques communautaires : cadrage

Ticket : #82 — [Idée future] Équipes — ressources communes, monuments coopératifs et classement séparé
Lien : https://github.com/ReC82/Dig/issues/82

## Session du 07/12/2026 (DIGORCH)

Réponse aux deux commentaires du propriétaire du 07/12 :
- https://github.com/ReC82/Dig/issues/82#issuecomment-7480208700 — vision confirmée : des monuments
  historiques bâtis par la communauté avec les ressources réellement récoltées (inventaire #52) ;
  utilité des monuments encore indéterminée ; rien d'imposé (équipes obligatoires, bonus, recettes,
  classement, dépenses, règles de contribution) avant le cadrage ;
- https://github.com/ReC82/Dig/issues/82#issuecomment-7480269135 — approfondir les équipes et un
  **classement des équipes qui ont le plus contribué à chaque monument** ; liste précise des points à
  étudier (repris un par un au § 3) ; « cadrage à développer, pas d'implémentation/activation ni
  annonce publique supplémentaire sans demande explicite ».

### 1. État réel

**Étude écrite seulement, intégrée dans `develop`, non déployée : aucun changement du jeu.** Aucun
code, aucune table, aucun réglage, aucune annonce. Rien à tester en jeu. Pas d'entrée de changelog
joueur (`Changelog-joueur: aucun (étude, aucun changement visible)`).

Classement : **Après lancement.** Dépendance : **#52** (le crédit réel de l'inventaire n'existe pas
encore ; ses décisions 1–4 sont en attente). Aucun monument n'est possible avant.

### 2. Rappel des contraintes posées par le propriétaire

- Dig reste **pleinement jouable en solo et gratuitement** ; les équipes ne sont jamais obligatoires.
- **Classement individuel saisonnier indépendant** : ni les dons ni les équipes n'y entrent.
- Contributions **volontaires et explicites** depuis l'inventaire #52, jamais prélevées d'office ;
  aucune monnaie (pièces, gemmes, fragments) dans les monuments.
- **Aucun bonus compétitif, récompense, recette, règle de score ni taille d'équipe validés** : ce
  document propose, il ne décide pas.
- Podium **honorifique** seulement.

### 3. Proposition, point par point

#### 3.1 Un monument commun à toutes les équipes

Un seul chantier actif à la fois (ex. fictif : « Le Phare de la mine »), visible par tous les joueurs.
Il se construit en **phases** (fondations, structure, finitions…) ; chaque phase a une **recette** :
liste de matériaux et quantités nécessaires. La phase suivante s'ouvre quand la précédente est
complète. Le monument achevé reste exposé (galerie des monuments) avec son historique.

Pourquoi un seul chantier commun : la communauté est encore petite ; plusieurs chantiers
dilueraient les dons et retarderaient tout achèvement. Les équipes se mesurent sur **le même**
monument, ce qui rend leur classement lisible.

#### 3.2 Contributions individuelles volontaires depuis #52

- Le joueur ouvre le chantier, choisit un matériau dont la ligne n'est pas encore complète, une
  quantité (≤ son stock, ≤ le reste nécessaire), et confirme. Le don est **définitif** (pas de reprise).
- Le serveur, dans **une seule transaction** : vérifie le mode, le stock et le reste nécessaire, débite
  `player_resources` (journal `resource_ledger` de #52, motif `monument`), enregistre la
  contribution, met à jour la progression. Le surplus au-delà du besoin est **refusé** (message
  « Cette ligne est complète »), donc personne ne « gonfle » une ligne déjà finie.
- Pendant un défi ou une suspension anti-bot (#25) : dons refusés, comme le classement est gelé.

#### 3.3 Agrégation par équipe au moment du don

Chaque contribution enregistre **l'équipe du joueur à l'instant du don** (`team_id_at_gift`, ou vide
si le joueur n'a pas d'équipe). Le total d'une équipe = somme de ses contributions. Conséquences :
- quitter une équipe **n'emporte pas** ses dons : ils restent à l'équipe pour laquelle ils ont été
  faits ; la nouvelle équipe ne reçoit que les dons futurs ;
- aucune réécriture rétroactive ; le classement se recalcule à tout moment depuis le journal.

#### 3.4 Classement par monument et historique à l'achèvement

- Pendant le chantier : classement provisoire des équipes sur ce monument + progression globale.
- À l'achèvement : **instantané figé** (comme le classement saisonnier figé #29) : podium des équipes,
  meilleurs bâtisseurs individuels, date, recette. Il alimente la galerie « Monuments achevés ».
- Un nouveau monument repart de zéro pour toutes les équipes ; aucun cumul entre monuments.

#### 3.5 Joueurs sans équipe

Ils peuvent **donner normalement** : leurs dons font avancer le monument et apparaissent dans leur
compteur personnel et dans le classement individuel des bâtisseurs du monument. Ils n'entrent pas
dans le classement des équipes (option : une ligne collective « Indépendants » affichée hors
podium, pour montrer leur part). Rejoindre une équipe plus tard ne transfère pas leurs dons passés.

#### 3.6 Score pondéré selon les besoins plutôt que la quantité brute (recommandé)

Chaque ligne de recette reçoit une **part fixe des points de la phase** ; un don vaut sa fraction du
besoin de cette ligne :

> points du don = (quantité donnée ÷ quantité nécessaire de la ligne) × points de la ligne

Exemple fictif — phase de 100 points :

| Ligne | Besoin | Points de la ligne | Don | Points du don |
|---|---|---|---|---|
| Pierre | 6 000 | 40 | 3 000 pierres (équipe A) | 20 |
| Charbon | 1 000 | 20 | 200 charbons (équipe B) | 4 |
| Fer | 800 | 20 | 200 fers (équipe B) | 5 |
| Or | 600 | 20 | 300 ors (équipe C) | 10 |

En quantité brute, A (3 000) écraserait C (300) ; en part du besoin, 300 ors valent la moitié de
3 000 pierres, ce qui reflète que l'or est rare et peu demandé en volume. Avantages :
- la **rareté** est prise en compte **sans table de poids arbitraire** : elle découle des besoins de la
  recette, qui se calibrent sur la production réelle mesurée au #52 ;
- les points totaux d'un monument sont **fixes** (somme des phases) : impossible de gonfler le score
  en donnant au-delà du besoin (refusé, § 3.2) ;
- formule lisible pour les joueurs (« ta part du besoin »).

Alternatives écartées : quantité brute (récompense la pierre en masse) ; poids fixe par matériau
(arbitraire, à recalibrer à chaque changement d'économie).

Calibrage indicatif d'une recette à partir du simulateur #52 (médianes hebdomadaires d'un joueur
« Débutant », crédit par bloc manuel validé : ≈ 170 pierres, 29 charbons, 19 fers, 16 ors) :
`besoin ≈ joueurs actifs × semaines visées × production médiane × part donnée`. Ex. fictif : 20
joueurs, 4 semaines, la moitié donnée → ≈ 6 800 pierres, 1 160 charbons, 760 fers, 640 ors.
Les vraies valeurs se décideront avec les données réelles après l'activation de #52
(`node tools/balance/resource-sim.js`).

#### 3.7 Protection contre le double crédit

- **Clé d'idempotence** envoyée par le navigateur pour chaque don (`gift_key`, contrainte
  `UNIQUE(user_id, gift_key)`) : un double clic ou une requête rejouée ne débite et ne crédite
  qu'une fois (même schéma que les réclamations de missions #83 et le portefeuille #113).
- Débit du stock, ligne de contribution et progression du monument dans la même transaction
  SQLite ; le débit échoue si le stock est insuffisant (contrôle `qty >= ?` dans la requête).
- Un matériau ne peut servir qu'une fois : il quitte l'inventaire au don.
- Test de charge prévu : dons simultanés du même joueur sur deux onglets → un seul succès si le stock
  ne couvre qu'un don.

#### 3.8 Changements d'équipe opportunistes

Risque : rejoindre en fin de chantier l'équipe en tête pour « monter sur le podium », ou faire tourner
un gros donateur entre équipes. Garde-fous proposés (valeurs à décider) :
- dons attribués à l'équipe **au moment du don** et jamais transférés (§ 3.3) ;
- **délai d'intégration** après avoir rejoint une équipe (proposé : 72 h) pendant lequel les dons
  comptent comme « sans équipe » ;
- **limite de changements** (proposé : 2 changements d'équipe par mois) ;
- **gel des adhésions** pendant les dernières 24 h d'une phase finale (optionnel) ;
- journal des adhésions/départs consultable en admin ; comptes liés à une même invitation de
  parrainage (#99) signalés en admin si plusieurs rejoignent et quittent ensemble (pas de sanction
  automatique).

#### 3.9 Volume total contre contribution moyenne (équité petites/grandes équipes)

Deux classements sur chaque monument, affichés côte à côte :
1. **Volume** : points totaux de l'équipe (récompense la mobilisation).
2. **Moyenne** : points totaux ÷ nombre de **membres ayant donné** sur ce monument, avec un plancher
   de 2 (taille minimale d'une équipe). Les membres inactifs ne pénalisent pas leur équipe, et une
   petite équipe très impliquée peut gagner.

Exemple fictif : équipe de 5 (4 donateurs) = 48 points → volume 48, moyenne 12 ; duo (2 donateurs)
= 30 points → volume 30, moyenne 15. La grande équipe gagne le volume, le duo gagne la moyenne.
Une équipe d'une seule personne n'est pas permise (sinon le classement des équipes devient un
classement individuel).

Option écartée pour l'instant : ligues par taille d'équipe (trop peu d'équipes au lancement).

#### 3.10 Affichage

- **Chantier** : image du monument (visuel par phase), barre de progression globale de la phase,
  une puce par ligne de recette (icône du matériau #22, « 3 200 / 6 000 ») ; bouton « Donner ».
- **Mes contributions** : total par matériau, points, rang individuel sur ce monument.
- **Mon équipe** : points de l'équipe, rangs volume et moyenne, contributions par membre (pseudos
  des coéquipiers seulement).
- **Podium honorifique** à l'achèvement : 3 équipes (volume) + 3 équipes (moyenne) + 3 bâtisseurs
  individuels ; mention dans la galerie. Aucune récompense ; un badge honorifique (#38) serait une
  décision à part.
- Format compact K/M (#113), fiche repliée par défaut, téléphone 390 px d'abord.

#### 3.11 Classement individuel saisonnier

Inchangé : aucune lecture des tables d'équipes ou de monuments dans `seasons` ; test automatique
prévu pour le garantir.

### 4. Modèle de données envisagé (ajouts seuls, idempotents, rien de créé aujourd'hui)

- `teams(id, name, created_by, created_at, dissolved_at)` — nom modéré (même filtre que les pseudos).
- `team_members(team_id, user_id, role, joined_at, left_at)` — un seul `left_at IS NULL` par joueur.
- `monuments(id, slug, status draft|active|done, created_at, completed_at)` + `monument_phases(id,
  monument_id, ord, points)` + `monument_recipe(phase_id, resource_id, qty_needed, line_points,
  qty_given)`.
- `monument_contributions(id, monument_id, phase_id, user_id, team_id_at_gift, resource_id, qty,
  points, gift_key, created_at, UNIQUE(user_id, gift_key))`.
- `monument_results(monument_id, kind, rank, team_id|user_id, score)` — instantané à l'achèvement.
- Réglages `teams_mode` et `monuments_mode` : `off` (défaut) / `test` (admins et testeurs) / `on`.

### 5. Découpage proposé (chaque lot = décision séparée du propriétaire)

| Lot | Contenu | Prérequis |
|---|---|---|
| 0 | Crédit réel de l'inventaire #52 | décisions #52 1–4 |
| 1 | Monument commun sans équipes : chantier, dons, progression, bâtisseurs individuels, galerie | lot 0 + recette du 1er monument |
| 2 | Équipes : création, invitation/acceptation, départ, dissolution, délai et limite de changements | décisions Q1–Q2, Q5 |
| 3 | Classements d'équipes par monument (volume + moyenne), podium, historique figé | lots 1–2, Q3, Q6 |
| 4 | Panel admin : recettes, phases, visuels, journaux, simulations | en parallèle des lots 1–3 |

Le lot 1 permet déjà de vérifier l'intérêt des joueurs pour les monuments avant d'investir dans les
équipes.

### 6. Vérifications effectuées

- Lecture complète du ticket, des deux commentaires du 07/12 et du rapport #52 (règle de crédit,
  simulations, conception de l'inventaire) ; aucun code ni base consultés ou modifiés.
- `node scripts/check-player-changelog.js` : 38 entrées valides (aucune ajoutée, étude seulement).
- `npm test` complet sur `develop` fusionné (`1785013`) : **1 421 / 1 421 réussis**.
- **SHA sur `develop` : `1785013`** (branche `docs/82-cadrage-equipes-monuments`, commit `15eed9b`).
- GitHub Actions : voir le commentaire du ticket (`node scripts/ci-status.js 1785013`).
- **Impact sur les données des joueurs : aucun.**

### 7. Déploiement

**Non déployé, volontairement** : seul ce document change ; rien n'est servi aux joueurs. Version en
production inchangée.

### 8. Choix faits seul

- Étude écrite plutôt que prototype : le propriétaire demande un cadrage sans implémentation, et le
  prérequis #52 n'est pas actif.
- Pas de nouveau simulateur : les ordres de grandeur de production existent déjà (#52) ; un
  simulateur de recettes n'a de sens qu'avec les vraies données après activation de #52.
- Aucune annonce publique (l'élément 🔜 n° 56 « Inventaire et monuments historiques » existe déjà).

### 9. Décisions demandées au propriétaire

1. **Nom** : « Équipes » (recommandé, le plus clair), « Guildes », « Confréries » ou autre ?
2. **Taille** : 2 à 5 membres (recommandé pour commencer), 2 à 8, ou autre ?
3. **Score** : part du besoin de la recette (recommandé, § 3.6), poids fixe par matériau, ou quantité
   brute ?
4. **Joueurs sans équipe** : donnent et figurent chez les bâtisseurs individuels, hors classement des
   équipes (recommandé) — avec ou sans ligne « Indépendants » hors podium ?
5. **Changements d'équipe** : dons restés à l'équipe d'origine + délai de 72 h + 2 changements par
   mois (recommandé), ou d'autres valeurs ?
6. **Classements affichés** : volume ET moyenne par donateur (recommandé), ou un seul (lequel) ?
7. **Monuments** : un seul chantier commun permanent à la fois, sans remise à zéro saisonnière
   (recommandé), ou chantiers saisonniers ?
8. **Ordre** : lot 1 (monument sans équipes) dès que #52 est actif, équipes ensuite (recommandé) ?

Aucune réponse n'est urgente : rien ne peut démarrer avant l'activation du crédit #52.

### 10. Éléments restant à réaliser

Tout le développement (lots 0 à 4), après les décisions #52 puis celles ci-dessus ; utilité des
monuments (cosmétique, honorifique, autre) toujours à définir par le propriétaire.
