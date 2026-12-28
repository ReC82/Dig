# Ticket #182 — Atelier d'artisanat et clés des coffres de la mine

- Ticket : #182 « [P2][Village] Atelier d'artisanat — fabriquer des clés spécifiques aux coffres de la mine » — https://github.com/ReC82/Dig/issues/182
- Session DIGORCH du 26/12/2026. Reprise le 28/12/2026.

## Compteur de fabrication à la réouverture — 28/12/2026

### 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, `7844f1e`, déployé le 28/12/2026 à 14:44 (Bruxelles). Déjà livré : atelier et clés, validés par le propriétaire (clé 1 → 0,
caisse ouverte, 142 pièces) → cette session : le compteur qui repartait à 5 min, et « Vieille caisse ouverte ! ». Classement : **Après lancement**.

### 2. Cause et correction

**Seul l'affichage était faux.** Quand on rouvre un bâtiment depuis la carte, le jeu ne redemande pas le village au serveur. L'écart entre l'horloge de l'appareil
et celle du serveur était pourtant recalculé à chaque affichage, avec l'heure de l'ancien chargement : le temps déjà passé était annulé.

| Retour à l'Atelier (essai Chromium, clé de 5 min) | Temps réel restant (serveur) | Affiché avant | Affiché après |
|---|---|---|---|
| Au lancement | 299,9 s | 300 s | 300 s |
| 1er retour | 296 s | 300 s | 297 s |
| 2e retour | 293 s | 300 s | 293 s |
| 3e retour | 289 s | 300 s | 290 s |

- `public/js/village.js` : l'écart d'horloge est mesuré une fois, à la réception des données. Le temps restant vient toujours de l'échéance du serveur. Une
  réponse réseau lente ne fait plus remonter le compteur.
- Tous les comptes à rebours affichés dans les bâtiments du village utilisaient la même fonction : clés, planches, fonte, maroquinerie, camp d'entraînement, travaux
  et améliorations sont corrigés ensemble.
- `public/js/main.js` : « Vieille caisse ouverte ! » en français. Autres coffres et autres langues inchangés.
- Durées, coûts, stocks et travaux en cours : inchangés. Aucun fichier du serveur de jeu ni table modifié.

En production, la clé du propriétaire avait bien une échéance de 5 min exactement ; il l'a récupérée 59 s après la fin.

### 3. Test à faire (1 min)

Recharger le jeu → Village → Atelier d'artisanat → lancer des planches ou une clé → « ← Village » → attendre 10 s → rouvrir l'Atelier.
**Attendu** : le temps a baissé d'environ 10 s. Inutile d'attendre la fin ni de rouvrir une caisse.

### 4. Vérifications

- **Tests locaux** : profil STANDARD, 165/323 fichiers, 1456/1456 verts en 5 min 44 s (arbre `ea8c472ff32a`). Preuve réutilisée pour develop et la release,
  au contenu identique.
- **Nouveau test** `test/countdown-reopen-182.test.js` (7) : réouvertures, horloge décalée de ± 3 h, réponse lente, jamais « prêt » avant le serveur.
- **Parcours Chromium** `test/e2e/countdown-reopen-182.e2e.js`, 24/24 : défaut reproduit avec l'ancien fichier, puis corrigé, pour la clé **et** les planches ;
  trois allers-retours, F5, second appareil, retour après la fin (« prêt » tout de suite), double clic (un débit), deux appareils (une récupération).
- **GitHub Actions** : branche `23119d8` success (https://github.com/ReC82/Dig/actions/runs/52306316417) ; develop `7844f1e` success
  (https://github.com/ReC82/Dig/actions/runs/52307317339) ; main `7844f1e` success (https://github.com/ReC82/Dig/actions/runs/52307690690).
- **Non fait** : essai sur téléphone réel ; attente réelle de 5 min (fin simulée en avançant l'heure dans la base de test). L'essai accéléré #219 n'existe pas encore.

### 5. Déploiement et données des joueurs

- `148a968` → `7844f1e` par `scripts/deploy.sh`. Copie de la base de production : démarrage sain, empreintes identiques. Sauvegarde vérifiée :
  `dig-20261228-144445-pre-deploy-7844f1e.sqlite`.
- Version servie `1.0.0+7844f1e` sur les deux domaines (200), `quick_check` ok ; comptes, sauvegardes, saisons, classements, clés, fabrications, inventaires et
  bâtiments identiques à la sauvegarde.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 148a968` puis `sudo systemctl restart dig`. Aucun effet sur les données.
- **Drapeaux** : aucun changement. **Changelog joueur** : `2026-12-28-atelier-compteur` (correction, mineure). **Bientôt** : sans objet, c'est une correction.

### 6. Choix, décisions, reste à faire

- Choix fait seul : corriger la fonction commune plutôt que le seul Atelier, car le même défaut touchait les autres bâtiments.
- Aucune décision utilisateur nécessaire. Reste : l'essai ci-dessus.

### 7. API IA et Recette UX

Aucun appel IA. Captures 320 / 390 / PC sans débordement ; aucun élément ajouté à l'écran (U13 et U14 sans objet). Non parfait, déjà connu : le titre
« Atelier d'artisanat » reste tronqué à 320 et 390 px.

### 8. Nettoyage

`storage-hygiene.js end-ticket 182 --apply` : dossier de session (1,3 Mo) et worktree du ticket (309,8 Mo) supprimés, 0 conservé, 0 échec. Worktree de release
et copie de la base supprimés avant.

## Ouverture publique du 26/12/2026 — clés par niveau d'atelier, fonte et clés pour tous (#181 + #182)

### 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, `6625e46`, déployé le 26/12/2026 à 18:00 (Bruxelles). Une seule livraison pour les deux tickets, sur ton GO du 26/12
(#182 commentaire 8089906533, #181 commentaire 8089906794). Recette du propriétaire à faire ; lui seul ferme les tickets.

### 2. Ce qui change pour les joueurs

1. **Fonte** : l'onglet 🔥 Fonte de la Forge est ouvert. 3 minerais de fer + 1 charbon donnent 1 lingot en 15 min, par lots de 1 à 10.
2. **Atelier d'artisanat** : il se construit dans Mon village (8 000 pièces, 30 pierre, 20 granite, 10 minerai de fer).
3. **Clés débloquées par niveau d'atelier** (nouveau) :

| Niveau | Clé débloquée | Coût de l'amélioration | Travaux | Recette de la clé | Fabrication |
|---|---|---|---|---|---|
| 1 | Vieille caisse | aucun (construction) | aucun | 1 lingot + 5 pierre | 5 min |
| 2 | Coffre en bois | 40 000 pièces, 20 granite, 10 minerai de fer | 1 h | 2 lingots + 5 granite | 15 min |
| 3 | Coffre en fer | 120 000 pièces, 30 granite, 15 minerai de fer, 5 minerai d'or | 3 h | 3 lingots + 2 minerai d'or | 30 min |

4. **Dans la mine**, une clé ouvre vraiment son coffre : contenu normal crédité une fois, +1 m, bloc suivant. Jamais un bloc manuel au classement, ni
   œuf, ni Rage. Clés et lingots ne s'achètent, ne se vendent et ne s'échangent pas.

Une clé verrouillée montre sa recette et le niveau requis. S'il manque des lingots, un bouton mène au fourneau. Les travaux n'arrêtent pas une
fabrication en cours, et une clé déjà fabriquée reste utilisable.

### 3. Fin de ta recette privée

- Ton **atelier de test a disparu** du village, avec ses stocks, sa clé de coffre en fer et ses lingots de test. Rien n'a été converti en réel.
- Une copie complète est gardée dans le journal du village (`village_audit`, action `sandbox_archive`).
- Ton inventaire, tes pièces, ta Forge et tes autres bâtiments sont intacts. Tu peux construire un vrai atelier au même endroit.

### 4. Barème des niveaux : choix fait seul, réversible

- Moins cher que le Sanctuaire (100 000 puis 300 000 pièces), car une clé fait gagner du temps, pas des pièces.
- Ni gemme, ni fragment, ni lingot, ni clé demandés : aucune dépendance circulaire.
- **À changer dans le panel** : 🏡 Mon village → Niveaux & forge → table `artisanat` (coûts, durées, ordre). Recettes : cartes 🔥 Fonte et 🗝️ Atelier.
- **Aucune boucle rentable aux prix actuels** (barème accessible #134) : les ingrédients d'une clé se revendent 6 000 / 12 000 / 19 500 pièces, pour un
  coffre qui en contient en moyenne 191 / 290 / 458. Une clé ne crée aucun coffre : elle ouvre celui qu'on aurait cassé.

### 5. Test à faire (5 min, plus les attentes)

1. Ctrl+F5 → 🏡 Mon village → Forge → 🔥 Fonte → fondre 1 lingot. Attendu : 3 fer et 1 charbon débités ; prêt dans 15 min, même jeu fermé.
2. 🔨 Construire → Atelier d'artisanat. Attendu : coût débité, clés bois et fer avec un 🔒.
3. Toucher la clé de coffre en bois. Attendu : « 🔒 Atelier niveau 2 » et sa recette ; l'amélioration est plus bas.
4. Fabriquer une clé de vieille caisse (5 min), la récupérer, puis creuser jusqu'à une vieille caisse → bouton clé → « Ouvrir ».
   Attendu : contenu crédité, **le coffre disparaît**, +1 m, et ton nombre de blocs manuels ne bouge pas.

### 6. Vérifications

- **Tests locaux** : profil CRITIQUE, 288/288 fichiers, **2210/2210**, 15 min 27 s (arbre `fe8807300c9c`) ; preuve réutilisée sur develop et la release, arbre identique.
  Un premier passage complet était rouge (2209/2210) : dans `test/account-recovery.test.js`, le serveur de test n'avait pas démarré dans le délai de 10 s ; cause exacte de la lenteur
  non établie. Ce test, seul, passait 3/3. Délai porté à 30 s, aucune vérification changée, puis nouvelle suite complète verte.
- **GitHub Actions** : branche `ea344ba` success (https://github.com/ReC82/Dig/actions/runs/51976830207), develop `6625e46` success (https://github.com/ReC82/Dig/actions/runs/51978713608),
  main `6625e46` success (https://github.com/ReC82/Dig/actions/runs/51979261909).
- **Version servie** : `1.0.0+6625e46` sur les deux domaines (200).
- **Parcours Chromium** : ouverture publique 46/46 (`test/e2e/keys-opening-182.e2e.js`) et parcours d'origine 62/62, chacun sur une base neuve : 320 / 390 / PC,
  FR/EN/NL/ES, double clic, coupure puis reconnexion entre le débit et l'ouverture.
- **Copie de la base de production** : ouverture appliquée une fois, `quick_check` ok, empreintes des joueurs identiques.
- `test/keys-opening-182.test.js` (8 tests) : décision atomique, OFF respecté, archive, rien de converti, chaîne réelle au débit exact pour `lody` et un inscrit.
- Défaut signalé par #181 (recette à plusieurs matériaux ne débitant que le premier) : il ne touche ni la fonte ni les clés ; débits réels vérifiés un par un.
- **Non fait** : essai sur téléphone réel ; attentes réelles (l'heure est avancée dans la base de test).
- **Données des joueurs** : une table de réglages de 3 lignes ajoutée ; aucune donnée réelle modifiée.

### 7. Déploiement et retour arrière

- **En service** : `6625e46`, 26/12 18:00, `quick_check` ok, empreintes des joueurs identiques avant/après, journal du service sans erreur. Avant : `d1777c1`.
- **Sauvegarde** : `~/backups/dig/dig-20261226-180039-pre-deploy-6625e46.sqlite`.
- **Contrôlé en production** : décision appliquée une fois, trois niveaux d'atelier enregistrés, archive complète de la recette, plus aucun bâtiment, stock, lot ni clé de test.
- **Couper** : panel → 🧪 Avant-premières → `chest_keys` et `smelting` sur OFF. Clés, lingots, lots et ateliers sont conservés.
- **Code** : `git -C /home/ubuntu/Dig reset --keep d1777c1` puis `sudo systemctl restart dig` (base à garder). Couper d'abord les deux drapeaux : l'ancien
  code laisserait fabriquer les trois clés dès le niveau 1.
- **Drapeaux** : `smelting` et `chest_keys` passent de `private` [`lody`] à `public`, par la décision unique `issue181-182-public-opening-2026-12-26`.
  Audit des drapeaux : 3 restrictions « lody seul » avant, 1 après (`wild_caves`, #184) ; 2 lignes à examiner avant, 0 après.
- **Changelog joueur** : `2026-12-26-fonte-et-cles`, publié environ 10 min après la mise en service ; il archive les annonces Bientôt `forge-fonte` et `cles-coffres`.
- **Points « nouveau »** : atelier et fonte (pastille 🔥 sur la Forge de la carte).
- Classement : **Après lancement**.

### 8. Décisions demandées

Aucune décision utilisateur nécessaire.

### 9. API IA, UX, reste à faire

- **API IA** : aucun appel ; les illustrations du matin sont réutilisées. L'atelier garde la même image aux trois niveaux.
- **Recette UX** : six captures relues (320, 390 et PC), les autres seulement contrôlées par le parcours automatique. Tenus : recettes et verrous visibles, règles derrière ⓘ, aucun débordement, visuels IA, animations d'origine.
  Non tenu : le titre « Atelier d'artisanat » reste tronqué dans la barre du haut à 320 et 390 px (déjà le cas avant).
- **Reste à faire** : rien sur ce périmètre. #181 n'a plus de livraison propre, seulement ta recette.
- **Nettoyage #138** : dossier de session (22,3 Mo), base de test du worktree (6,3 Mo), worktree de release (242,9 Mo) et worktree du ticket retirés en fin de session ;
  le bilan exact est dans le statut du superviseur.

---

# Historique — recette privée du 26/12/2026 au matin

## 1. État réel

**Déployé en production `547bf22` le 26/12/2026 à 08:37** (Bruxelles), **en recette privée pour le compte `lody` seul**, avec des ingrédients et des
clés de test. Les autres joueurs ne voient ni l'atelier ni le bouton, seulement l'annonce « Bientôt ». L'ouverture publique attend ta validation des
recettes et de la règle de classement, comme le demande le ticket.

## 2. Résultat

- Nouveau bâtiment **Atelier d'artisanat** (niveau 1) : choisir une clé, voir les ingrédients, le résultat et la durée, confirmer, revenir chercher les clés.
- Dans la mine, un bouton clé avec la quantité apparaît à côté du bloc **sur un coffre seulement**, à la place de la bombe. Sans clé, il mène à l'atelier.
- Il existe trois coffres dans la mine, donc trois clés. Les coffres de la boutique ne sont pas concernés.

### Recettes proposées (à valider)

| Clé | Ouvre | Recette | Durée | Ingrédients : revente / achat | Contenu moyen du coffre (inchangé) |
|---|---|---|---|---|---|
| Clé de vieille caisse | Vieille caisse | 1 lingot de fer + 5 pierre | 5 min | 8 880 / 22 200 pièces | 191 pièces, 0,01 fragment |
| Clé de coffre en bois | Coffre en bois | 2 lingots + 5 granite | 15 min | 18 760 / 46 900 pièces | 290 pièces, 0,03 fragment |
| Clé de coffre en fer | Coffre en fer | 3 lingots + 2 minerai d'or | 30 min | 31 840 / 79 600 pièces | 458 pièces, 0,14 fragment |

- Un lot à la fois, de 1 à 5 clés ; au plus 10 clés de chaque type. En recette, tout va 60 fois plus vite.
- Construction prévue : 8 000 pièces, 30 pierre, 20 granite, 10 minerai de fer. En recette, rien n'est débité.
- Tout se règle dans le panel : 🏡 Mon village → Niveaux & forge → 🗝️ Atelier d'artisanat.

### Viabilité (`node tools/balance/chest-keys-182-sim.js --runs 5`)

| Profil | Casser un coffre, pioche pleine (moyen / 1 sur 10) | Pioche émoussée (moyen / 1 sur 10) | Lingots par heure | Temps gagné par heure |
|---|---|---|---|---|
| Début (30 m) | 8 s / 13 s | 0,4 / 0,6 min | 2,6 | 22 s |
| 122 m | 14 s / 24 s | 1 / 1,8 min | 2,8 | 38 s |
| 300 m | 20 s / 34 s | 2 / 3,4 min | 1,5 | 31 s |
| 800 m | 42 s / 96 s | 5,6 / 12,8 min | 1,1 | 44 s |

- **Aucune boucle rentable** : les ingrédients valent de 45 à 70 fois les pièces du coffre, même à la revente.
- **Une clé est un confort, pas un gain.** Elle rapporte moins d'une minute par heure de jeu, car les PV d'un coffre ne dépendent pas de son type.
  Elle devient utile avec une pioche émoussée ou un coffre très résistant. Si elle te paraît trop chère, 1 / 1 / 2 lingots reste sans boucle.
- Limite : ces chiffres sont simulés ; très peu de joueurs possèdent du fer aujourd'hui.

### Règles

- **Une clé ouvre le coffre visé avec le même tirage que si on le cassait** : même contenu, +1 m, bloc suivant normal.
- **Classement (proposition prudente)** : le coffre ouvert par clé ne compte jamais comme bloc manuel. Il fait avancer d'un mètre, donc la profondeur.
- Aucune chance d'œuf, aucune jauge de Rage, aucune charge de pioche.
- Mauvaise clé, bloc changé, duel, vérification anti-triche ou autre appareil : refus **sans débit**.
- Un coffre ne s'ouvre qu'une fois, même avec la Rage ou un second appareil. Si le jeu se ferme après le débit, le coffre s'ouvre au retour.
- Les clés restent d'une saison à l'autre ; ni achat, ni vente, ni échange.
- PV, probabilités, récompenses et prix des coffres n'ont pas changé.
- **En recette, l'ouverture est simulée** : tu vois le vrai contenu, une clé de test est débitée, mais rien n'est crédité et le coffre reste en place.

Fichiers principaux : `server/chestKeys.js`, `server/chestKeyRoutes.js`, `public/js/chestKeys.js`, `public/js/village.js`, `public/js/main.js`,
`public/admin/chest-keys-admin.js`.

## 3. Procédure de test (propriétaire, environ 8 min)

1. Jeu (Ctrl+F5) → 🏡 Mon village → 🔨 Construire → Atelier d'artisanat, sur un emplacement libre de 2 × 2. Attendu : rien n'est débité.
2. Toucher l'atelier. Attendu : 12 lingots, 30 pierre, 30 granite et 10 minerai d'or de test au départ (les lingots sont partagés avec la fonte #181).
3. Fabriquer 2 clés de chaque type (5, 15 puis 30 s par clé) et les récupérer. Le kit suffit exactement.
4. Retour à la mine, creuser jusqu'à un coffre. Attendu : bouton clé à gauche du bloc, avec la quantité.
5. Toucher le bouton, puis « Ouvrir ». Attendu : la clé tourne, le contenu s'affiche avec « 🧪 essai, rien n'est crédité », le coffre reste en place.
6. Casser ce coffre normalement. Attendu : le même contenu, cette fois crédité.
7. Autre compte : ni atelier, ni bouton.

Stock épuisé : panel → 🏡 Mon village → Niveaux & forge → « Donner un kit de recette ».

Pour les développeurs : `node --test test/chest-keys-182.test.js` et `test/e2e/chest-keys-182.e2e.js` (serveur de test, port 3182).

## 4. Vérifications

- **Tests locaux** : profil CRITIQUE, 275/275 fichiers, **2095/2095 verts** en 14 min 07 s (arbre `81ee36f52e10`). Preuve réutilisée pour develop et la
  release, au contenu identique.
- **GitHub Actions** : branche `94fc20e` success (https://github.com/ReC82/Dig/actions/runs/51914781625) ; develop `547bf22` success
  (https://github.com/ReC82/Dig/actions/runs/51916249502) ; main `547bf22` success (https://github.com/ReC82/Dig/actions/runs/51916488456).
- **Version servie** : `1.0.0+547bf22` sur les deux domaines.
- **Copie de la base de production** : démarrage sain, `quick_check` ok, empreintes identiques.
- `test/chest-keys-182.test.js` (16 tests) : accès, construction, débit unique, rejeu, attente jeu fermé, plafonds, bon coffre seulement, refus sans débit,
  duel et anti-triche, exclusion avec la Rage, mètre crédité une fois, aucun bloc manuel, même tirage, réglages, arrêt d'urgence, réinitialisation.
- Parcours Chromium **62/62** : 320 / 390 / PC, FR/EN/NL/ES, double clic, requêtes simultanées, F5 après débit, mouvement réduit, mode public simulé, panel.
- **Non fait** : essai sur téléphone réel ; attente réelle de 5 à 30 min (l'heure est avancée dans la base de test).
- Limite : atelier et clés traduits en FR/EN/NL/ES seulement, comme le reste du village.

**Données des joueurs** : cinq tables ajoutées (`chest_key_*`) ; aucune donnée existante modifiée.

## 5. Déploiement

- `a69f08e` → `547bf22`, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-083708-pre-deploy-547bf22.sqlite`.
- Après déploiement : 200 sur les deux domaines, aucun redémarrage automatique, aucune erreur trouvée au journal, `quick_check` ok. Comptes, sauvegardes, saisons,
  classements, ligues, suivi des clics, bâtiments et inventaires identiques à la sauvegarde. Décision `issue182-chest-keys-owner-recette-2026-12-26` appliquée une fois.
- **Retour arrière** : panel → 🧪 Avant-premières → `chest_keys` sur OFF (clés et lots conservés). Pour le code :
  `git -C /home/ubuntu/Dig reset --keep a69f08e` puis `sudo systemctl restart dig` (base à conserver).
- **Drapeaux (#139)** : `chest_keys` absent → `private` [`lody`], exception documentée dans `scripts/beta-flags-audit.js`. Aucun autre changement.
- **Changelog joueur** : aucune entrée (recette privée, rien d'ouvert aux joueurs).
- **Bientôt** : annonce illustrée `cles-coffres` ajoutée, sans date ; à archiver par `replacesSoon` à l'ouverture publique.
- Classement : **Après lancement**.

## 6. Choix techniques faits seul

- **Une seule règle d'ouverture** : le serveur vérifie le coffre et débite la clé, puis le moteur normal du jeu ouvre le bloc. Pas de second système de butin.
- **Ouverture simulée en recette**, pour qu'une clé gratuite ne donne ni pièces ni avance au classement.
- **Chemin réel déjà écrit et testé** : l'ouverture publique se fera dans le panel, sans nouveau code.
- **Petit défaut corrigé au passage** : depuis un autre écran, un raccourci vers un bâtiment déjà construit ouvrait le catalogue au lieu du bâtiment.

## 7. Décisions demandées au propriétaire

1. **Valides-tu les recettes 1 / 2 / 3 lingots et 5 / 15 / 30 min ?** Recommandation : oui pour commencer ; passer à 1 / 1 / 2 lingots si les clés servent peu.
2. **Valides-tu qu'un coffre ouvert par clé ne compte jamais comme bloc manuel au classement ?** Recommandation : oui.
3. **Ouvrir les clés et la fonte (#181) à tous en même temps ?** Recommandation : oui, car les clés demandent des lingots.

## 8. Reste à faire

- Après validation : réinitialiser la recette (retire l'atelier de test), drapeaux `smelting` et `chest_keys` sur public (GO + note), puis entrée de
  changelog avec `"replacesSoon": "cles-coffres"`.
- À ce moment, tu devras construire un vrai atelier : celui de la recette ne compte pas.

## API IA

4 appels image, une image par appel, tous retenus au premier essai : atelier et trois clés (`gpt-image-2.5-sunburst` × 3, `gpt-image-2.5-flare` × 1), soit
**≈ 0,32 USD**. Aucun appel texte. Total de décembre (`ai-usage.js`), tous tickets : 24,90 USD ; crédits non épuisés.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : action principale visible sans défiler, textes courts, règles derrière ⓘ, aucun débordement, bouton d'au moins 44 px,
visuels IA dans le style Dig (U13), clé qui tourne et gain joués une seule fois, mouvement réduit respecté (U14).
Non parfait : le titre « Atelier d'artisanat » est tronqué dans la barre du haut à 320 et 390 px. Aucun placeholder restant ; la pastille 🗝️ de la carte est
un pictogramme, comme celles du puits et des cultures.

## Nettoyage

`storage-hygiene.js end-ticket 182 --apply` : dossier de session (27,9 Mo) et base de test (6,1 Mo) supprimés, 0 échec. Worktree de release et copie de la base
déjà supprimés. Le worktree `ticket-182` est retiré après l'intégration de ce rapport.
