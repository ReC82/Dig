# Ticket #164 — [P1][UX] Découverte des nouveautés : popups illustrées et points rouges persistants

Lien : https://github.com/ReC82/Dig/issues/164 — session DIGORCH du 24/12/2026 (soir).

## 1. État réel

**Déployé en production (SHA `c8c9b38`) — en attente de recette.** Mis en service le 24/12/2026 à 23:31 (Bruxelles), actif pour tous les inscrits.

Classement : **Après lancement** (amélioration de découverte, rien de bloquant). Livré **actif** après tests, sans GO
supplémentaire (GO du propriétaire du 24/12 dans le ticket, politique bêta #139).

## 2. Résultat : ce qui change pour les joueurs

### Points rouges « nouveau » persistants

- Un **petit point rouge** marque chaque zone du jeu **ouverte à tous** que le joueur n'a **jamais ouverte**. Il se
  **propage à tous les menus parents**. Exemple : Monuments jamais vu → point sur 📦 Collection, sur l'onglet
  🎒 Inventaire et sur l'onglet Monuments.
- Zones suivies :

  | Zone | Où apparaît le point | Disparaît quand… |
  |---|---|---|
  | Mon village | barre du bas › Village | l'écran Village s'ouvre |
  | Forge | Village (barre du bas) › bouton « Construire » | le catalogue s'ouvre, ou l'écran de la Forge s'ouvre |
  | Incubateur | Village (barre du bas) › bouton « Construire » | le catalogue s'ouvre, ou l'écran de l'incubateur s'ouvre |
  | Inventaire | Collection › 🎒 Inventaire › onglet Inventaire | l'onglet est affiché |
  | Monuments | Collection › 🎒 Inventaire › Monuments | l'onglet Monuments ou Galerie est affiché |
  | Objets spéciaux (œufs) | Collection › 🎒 Inventaire › Objets spéciaux | l'onglet est affiché |
  | Diglings / bestiaire | Collection › 🎒 Inventaire › Diglings | l'onglet est affiché |
  | Échanges | Collection › 🔄 Échanges | l'onglet est affiché |
  | Compagnies (Duo) | Saison › bouton 👥 | la fenêtre Duo s'ouvre |
  | Duels | bouton ⚔️ de l'écran de minage | la fenêtre des duels s'ouvre |

  Pour la Forge et l'Incubateur, le point n'apparaît qu'une fois la maison posée, car le bouton « Construire »
  n'existe pas avant.
- **Il ne disparaît qu'à la consultation réelle de la destination.** Ouvrir Collection ne suffit pas pour Monuments.
- **Persistance serveur, par compte** : l'état suit le joueur sur tous ses appareils (vérifié avec deux navigateurs).
- **Jamais pour une fonction fermée, en test, pilote ou admin.** La décision est prise côté serveur, avec les mêmes
  portes que la fonctionnalité elle-même : accès public seulement, bac à sable exclu, pilote PvP exclu. Les invités
  n'ont aucun point.
- **Joueurs existants** : on ne prétend pas connaître les visites passées, qui n'étaient pas tracées. Seules des
  **preuves en base** marquent une zone comme déjà vue à la première lecture :
  - village fondé (Mon village) ;
  - Forge ou incubateur construits ;
  - don à un monument (Inventaire et Monuments) ;
  - incubation lancée (Objets spéciaux) ;
  - échange proposé ou reçu ;
  - Duo rejoint ;
  - duel joué.

  Le reste garde son point jusqu'à la première visite. Sur une copie de la base de production (8 comptes), un compte
  a 7 zones déjà vues par preuve ; les autres voient les points.
- **Nouveaux joueurs : déblocage progressif.** Chaque point attend un palier de blocs détruits :

  | Paliers | Zones |
  |---|---|
  | 30 | Inventaire |
  | 50 | Monuments |
  | 100 | Village, Échanges |
  | 150 | Objets spéciaux, Diglings, Incubateur |
  | 200 | Duo, Duels |
  | 300 | Forge |

  Un débutant ne reçoit donc pas tous les points dès la première minute.
- **Distinct des pastilles existantes** :
  - pastilles « à réclamer » (Quotidien, Saison…) : rond rouge plein, en haut à droite, fixe ;
  - point « nouveau » : rouge cerclé avec un **cœur blanc**, en haut à **gauche**, avec un **halo bref** (3 pulsations,
    supprimé si « réduire les animations » est activé).

  Position absolue : **aucun onglet ne bouge** (mesuré avant/après, #137).
- **Accessibilité** : le bouton porteur est décrit aux lecteurs d'écran par « Nouveau : pas encore découvert »
  (FR/EN/NL/ES/IT).
- **Aucune règle de jeu ne change** : c'est de l'affichage seulement.

### « Quoi de neuf ? » illustré, avec bouton direct

- Le récapitulatif unique existant (#102) reste **une seule fenêtre**, avec « Lire plus tard ». Il s'ouvre **une fois**
  par nouveauté importante, à un moment calme.
- **À la une** : la première nouveauté importante qui a une image s'affiche en grand (illustration, titre, résumé), avec
  un **gros bouton direct** vers l'écran concerné, visible sans défiler à 320 px.
- Les autres nouveautés suivent dans une liste **illustrée** (vignette de l'annonce, sinon pictogramme de l'écran).
  Le titre « Aussi nouveau (n) » permet de grouper sans avalanche.
- **Liens directs** vers les sous-écrans : `inventory`, `monuments`, `eggs`, `creatures`, `trades`. Les 8 annonces
  existantes sur l'inventaire, les monuments, les œufs, les Diglings et les échanges y mènent maintenant directement.
  Exemple : « Monuments : une galerie illustrée » → Collection › Inventaire › Monuments. Les états « lu » des
  joueurs sont conservés.
- **Moment sûr** : en plus des règles existantes (aucune fenêtre ouverte, aucun clic depuis 3 s, tutoriel…), la fenêtre
  ne s'ouvre **jamais pendant un duel** ni quand la fenêtre des duels est ouverte.
- **Annonces prioritaires** : village, monuments, Forge, échanges et œufs ont déjà leurs annonces illustrées dans le
  changelog. L'incubation publique est déjà annoncée par une entrée du 24/12, ouverte par le GO précédent (#157/#163) ;
  je n'ai **rien** annoncé de non ouvert (exploration fermée).

### Panel (📰 Actualités, aucun nouveau menu)

- Nouvelle carte repliée **« 🔴 Points « nouveau » »** dans 📰 Actualités, sans nouveau menu principal (#162) :
  - interrupteur global ;
  - case « actif » par zone ;
  - compteurs « vu (visite) » et « vu (preuve) », et nombre de comptes suivis.
- Aucune donnée personnelle. Changements journalisés (`discover_settings` dans le journal des actualités).

## 3. Fichiers

- `server/discovery.js` (nouveau) :
  - registre des zones `FEATURES` : porte d'accès public, palier, preuve SQL ;
  - schéma **ajouté** `player_discoveries` / `player_discovery_init` ;
  - lecture joueur, consultation et vue admin.
- `server/index.js` : routes `GET /api/discover`, `POST /api/discover/seen` (connecté), `GET/PUT /api/admin/discover`.
- `server/village.js` : `buildingActive(type, uid)`, lecture seule du statut effectif d'un bâtiment.
- `server/news.js` : liens d'écran `inventory`, `monuments`, `eggs`, `creatures`, `trades`.
- `public/js/discover.js` + `public/css/discover.css` (nouveaux) : chemins `NODES`, pose des points, `visit()`.
- `public/index.html` : `data-disc-node` sur Collection, Saison, Village et les onglets Inventaire/Échanges ; feuilles
  de style et de script.
- `public/js/main.js` : initialisation, compte, liens directs (`_whatsNewGo`), consultation de Village et
  d'Échanges, pas de récapitulatif pendant un duel.
- `public/js/monuments.js`, `village.js`, `companies.js`, `pvp.js` : nœuds et consultations ; `DigPvp.busy`.
- `public/js/news.js` : récapitulatif illustré (`_recapHero`, vignettes), libellés des liens directs.
- `public/js/i18n.js` (FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (pilote italien, traduit par la
  session, sans appel IA).
- `public/admin/index.html`, `public/admin/admin.js` : carte « Points nouveau ».
- `server/content/changelog/` : nouvelle entrée `2026-12-24-points-nouveau`, liens de 8 entrées mis à jour, section
  README « Points nouveau et liens directs ».
- `CLAUDE.md` : 3 lignes. Toute nouvelle zone du jeu réellement ouverte reçoit son point (cycle de livraison #139).
- Tests : `test/discovery-164.test.js` (13), `test/e2e/discovery-164.e2e.js` (132 contrôles).

## 4. SHA, branche, procédure de test

- Branche `feature/164-nouveautes-decouverte` (`9398cb1`), intégrée dans `develop` en **`c8c9b38`**.
- Tests automatiques :

  ```
  npm test
  node --test test/discovery-164.test.js
  ```

- Parcours navigateur (serveur de test) :

  ```
  NODE_ENV=development DB_FILE=test-164.sqlite PORT=3164 ADMIN_SECRET=<secret> DIG_CHANGELOG=0 node server/index.js
  DIG_E2E_BASE=http://127.0.0.1:3164 DIG_E2E_ADMIN=<secret> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/discovery-164.e2e.js
  ```

## 5. Vérifications

- **Tests locaux** :
  - `npm test` complet sur la branche : **1 880/1 880** ;
  - release au SHA exact `c8c9b38` **sans fichier de clé IA** (`HOME` temporaire) : **1 880/1 880** ;
  - `check-player-changelog.js` : 89 entrées valides ;
  - pilote italien : 1 625/1 625.
- **GitHub Actions** : run https://github.com/ReC82/Dig/actions/runs/51676666964 (`develop`, `c8c9b38`) → **success**.
- **Version servie** : `/api/version` = `1.0.0+c8c9b38` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- **Parcours Chromium : 132 OK, 0 KO, aucune erreur JS.** Passages : 390×844, 320×640 et 1280×900 en FR, 390 en
  EN et NL, 320 en ES. Contrôles :
  - compte neuf sans point avant le palier ;
  - points sur Collection, Saison et Village, sans décalage d'onglet ;
  - description pour les lecteurs d'écran dans les 4 langues ;
  - Inventaire → onglet Inventaire vu, points sur Monuments, Objets spéciaux et Diglings, parent gardé ;
  - sous-onglets vus → Inventaire sans point ; Échanges vu → Collection sans point ;
  - 2e navigateur du même compte : état serveur ; Village ouvert → vu ;
  - récapitulatif : image à la une chargée, bouton direct visible sans défiler, liste illustrée ;
    clic → Collection › Inventaire › Monuments ;
  - aucun débordement horizontal.
- **Portes réelles** testées sur une copie de la base de production (supprimée ensuite) : aucune exception ; seules les
  zones publiques sont signalées ; Forge et Incubateur absents tant que la maison n'est pas posée.
- **Données joueurs** : aucune donnée existante modifiée. Deux tables **ajoutées** (idempotentes) se remplissent à la
  première lecture de chaque compte. Aucun changement d'économie ni de gameplay.
- **Non vérifié** : lecteur d'écran réel (contrôle par attribut seulement) ; ouverture automatique du récapitulatif
  pendant un vrai duel en cours (règle de code + test statique).

### Recette UX (docs/UX-MOBILE.md)

| Critère | Tenu ? |
|---|---|
| U1 actions visibles | ✅ bouton direct du récapitulatif visible sans défiler à 320 px |
| U2 débordement | ✅ aucun (mesuré 320/390/PC, 4 langues) |
| U3 pas de long texte | ✅ un point, aucun texte ajouté à l'écran ; aide en note admin seulement |
| U4 libellés courts, 4 langues | ✅ « Voir les monuments → », « Aussi nouveau (1) »… |
| U6 cohérence Dig | ✅ point dans le style des pastilles existantes, forme distincte |
| U9 densité | ✅ position absolue, aucun onglet décalé (mesuré) |
| U10 / U13 illustrations | ✅ images d'annonces existantes réutilisées (village, monuments, œufs, échanges) ; **aucun appel IA** |
| U12 navigation | ✅ aucun nouveau menu (joueur ni admin) |
| U14 animation | ✅ halo bref (3 pulsations) sur le point, entrée douce de l'image à la une ; supprimés si mouvement réduit |

Captures revues : barre du bas avec points (390), Collection › Inventaire (390), récapitulatif illustré (320).

### API IA

Aucun appel IA : les images existantes sont réutilisées. `node tools/icons/ai-usage.js` ne montre aucune entrée
nouvelle de cette session.

### Changelog joueur et Bientôt

- Entrée ajoutée : `2026-12-24-points-nouveau` (✨ mineure, inscrits). Les liens de 8 entrées sont corrigés vers le bon
  sous-écran.
- Aucune annonce Bientôt : la fonctionnalité n'y figurait pas et elle est livrée active d'emblée.

## 6. Déploiement

- SHA déployé : **`c8c9b38`** (précédent : `12aa486`). `main` a avancé rapidement, sans `--force`.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261224-233153-pre-deploy-c8c9b38.sqlite`.
- Avant le déploiement : copie de la base de production démarrée sur la release (port 3122) ; `/health` et `/api/version`
  OK ; empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking`
  **identiques** avant et après le démarrage ; copie supprimée.
- Après le déploiement :
  - 200 et bonne version sur les deux domaines ;
  - `journalctl` sans erreur ;
  - `pragma quick_check` = ok ;
  - empreintes joueurs identiques à la sauvegarde ;
  - essai Chromium en invité à 390 et 1280 px : module chargé, aucun point pour l'invité, aucune erreur JS.
- Les tables `player_discoveries` et `player_discovery_init` sont créées à la première lecture d'un compte (ajout seul).
- L'annonce « Un point rouge te montre… » est publiée automatiquement après 10 minutes de service confirmé.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 12aa486` puis `sudo systemctl restart dig`. Aucune donnée à
  restaurer : les deux tables ajoutées sont ignorées par l'ancienne version, et les annonces reprennent leurs anciens
  liens au réimport.

### Test fonctionnel à faire par le propriétaire

1. Avec un compte qui n'a jamais ouvert les Échanges, les Diglings, le Duo ou les Duels : un point rouge (cœur blanc,
   en haut à gauche) apparaît sur 📦 Collection et 🏆 Saison, ainsi que sur le bouton ⚔️ de la mine.
2. Collection → les onglets concernés portent le point. Ouvre 🎒 Inventaire puis l'onglet marqué (Diglings…) : son
   point disparaît. Quand plus rien n'est nouveau dans Collection, son point de la barre du bas disparaît aussi.
3. Ouvre le jeu sur un autre appareil : les zones déjà consultées n'ont plus de point.
4. Cloche → « 📋 Récapitulatif » (s'il reste des nouveautés non lues) : la première nouveauté importante est illustrée
   en grand. Son bouton (ex. « Voir les monuments → ») ouvre directement Collection › Inventaire › Monuments.
5. Panel → 📰 Actualités → « 🔴 Points nouveau » : décocher une zone retire son point au prochain chargement du jeu.

## 7. Choix techniques faits seul

- **Registre en code**, avec un interrupteur par zone dans le panel. Une zone nécessite du code (où poser le point, quand
  le retirer), donc la saisie libre d'une zone dans le panel n'aurait pas de sens.
- **Portes = accès public serveur**, la même fonction que la fonctionnalité. Aucune règle dupliquée côté client.
- **Paliers de blocs** pour le déblocage progressif : barème réversible, choisi par la session (règle #139), vérifié côté
  client sur sa partie (affichage seulement). Modifiable dans `FEATURES`. Les joueurs existants dépassent tous les
  paliers.
- **Preuves à l'initialisation seulement** : une action faite ensuite passe forcément par la destination, donc par la
  consultation.
- **Popup** : j'ai fait évoluer le récapitulatif #102 existant (une fenêtre, « Lire plus tard », ouverture unique) au
  lieu de créer une deuxième fenêtre, pour éviter les avalanches.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. Ajustements possibles après ta recette : paliers de blocs, liste des zones
suivies, autres zones à ajouter (rayons Runes/Bombes de la Boutique, par exemple).

## 9. Reste à faire / suites proposées

- (Après lancement) Ajouter éventuellement les rayons de la Boutique (Runes, Bombes, Matériaux, Coffres) et l'écran
  Profil › Parrainage. Je ne l'ai pas fait faute de demande explicite, et pour éviter trop de points d'un coup.
- (Après lancement) Point sur l'élément du catalogue du village (Forge/Incubateur) lui-même, en plus du bouton
  « Construire ».
