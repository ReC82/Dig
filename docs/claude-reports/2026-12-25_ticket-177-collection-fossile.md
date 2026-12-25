# Ticket #177 — Collection fossile multi-types : œufs limités, tirage aléatoire commun à 10 % dès 250 m

- Ticket : #177 « [P1][Diglings] Collection fossile multi-types — œufs limités, tirage aléatoire commun à 10 % dès 250 m » — https://github.com/ReC82/Dig/issues/177
- Session DIGORCH du 25/12/2026. Base : le GO du propriétaire du 25/12, plus ses compléments de 15:23, 15:26 et 15:50.

## 1. État réel

**Déployé en production le 26/12/2026 à 00:29 Bruxelles (SHA `0040c89`) — collection active pour tous les inscrits, en
attente de ta recette.** Aucun œuf d'une nouvelle édition n'a encore été obtenu en production.

## 2. Ce qui change pour les joueurs

- **Neuf types de Diglings.** Glace 🧊, Foudre ⚡ et Air 🌬️ s'ajoutent aux six types existants : Roche, Feu, Nature, Eau,
  Cristal, Terre. Les identifiants et les types existants sont conservés. La table reste extensible.
- **Une espèce fossile par type** : Lithor (Roche, inchangé) et **8 nouvelles espèces originales**, chacune avec son œuf
  et son **Édition fossile** limitée à **20 œufs**, au maximum 1 par joueur.
- **Un seul tirage.** Sous 250 m, chaque bloc légendaire cassé à la main donne **un seul jet de 10 %** pour toute la
  collection. Il n'y a pas un jet de 10 % par type. Les blocs comptés sont émeraude, diamant, fer météorique et cristal
  ancien.
  - En cas de succès, le type est tiré **uniformément** parmi les éditions encore accessibles au joueur.
  - Un type épuisé ou déjà obtenu est simplement exclu, sans nouveau jet.
  - Si aucun type n'est accessible, il n'y a pas de jet du tout.
- **Objets spéciaux** : nouvelle carte compacte « 🦴 Collection fossile ».
  - Une ligne visible : « 8 type(s) à trouver · 178 / 180 œufs restants ».
  - Une puce par **type**, avec son état : reste x / 20, ✓ obtenu, ou épuisé.
  - La règle complète est derrière ⓘ : taux global de 1 chance sur 10, un seul tirage, palier, matériaux, 20 par type,
    1 par joueur, exclusions.
  - Le nom et l'image du Digling n'apparaissent jamais avant l'éclosion.
- **Fenêtre de découverte** : c'est la vraie fenêtre volontaire #163, avec le visuel de l'œuf. Le récit nomme le **type**
  (« un œuf fossilisé de type Glace ») et le Digling reste secret. Les œufs de Lithor gardent leur récit « d'ambre ».
- **Bestiaire** : les 8 nouvelles espèces apparaissent en silhouettes secrètes. Leur source affiche « 🎲 1 chance sur 10
  par bloc pour toute la collection fossile, type au hasard ».
- **Incubation** : les nouveaux œufs utilisent l'incubation universelle normale (168 h, réglable par espèce dans le
  panel). L'éclosion donne un numéro public unique, comme pour les autres espèces.
- **Nouveauté** : `server/content/changelog/2026-12-25-collection-fossile.json` (feature, majeure, inscrits, lien Objets
  spéciaux, vignette de l'œuf de Cendrako, FR/EN/NL/ES).
- **Bientôt** : aucune annonce. Aucune n'existait pour ce chantier, et il est livré actif.

## 3. Catalogue publié (espèces, types, régimes, quotas)

| Type | Espèce | Édition | Quota | Régime (métadonnée) | Description courte |
|---|---|---|---|---|---|
| 🪨 Roche | **Lithor** (inchangé) | Édition fondatrice | 20 (1 déjà trouvé, **19 restants**) | *proposé : omnivore* (fiche non modifiée, #170 tranchera) | quadrupède minéral aux cristaux d'ambre |
| 🔥 Feu | **Cendrako** | Édition fossile Feu | 20 | carnivore (insectivore) | salamandre de magma figée dans la cendre |
| 🌿 Nature | **Fougerol** | Édition fossile Nature | 20 | herbivore | tatou des forêts primitives, fougères sur la carapace |
| 💧 Eau | **Nacrelle** | Édition fossile Eau | 20 | carnivore (piscivore) | loutre des lacs souterrains, écailles de nacre |
| 💎 Cristal | **Prismalo** | Édition fossile Cristal | 20 | omnivore | chauve-souris des géodes aux ailes de quartz |
| 🟤 Terre | **Glaisor** | Édition fossile Terre | 20 | herbivore | scarabée fouisseur des couches d'argile |
| 🧊 Glace | **Frimal** | Édition fossile Glace | 20 | carnivore | renard des glaciers enfouis |
| ⚡ Foudre | **Fulgaro** | Édition fossile Foudre | 20 | omnivore | furet des orages, figé dans une fulgurite |
| 🌬️ Air | **Aerolo** | Édition fossile Air | 20 | herbivore | planeur à plumes pris dans la pierre ponce |

- **Stock réel à la mise en service** : 19 + 8 × 20 = **179 œufs sur 180**. Le quota et le nombre déjà distribué de
  l'Édition fondatrice sont conservés, sans remise à zéro ni réédition.
- **Régimes** : 3 herbivores, 3 carnivores et 2 omnivores parmi les nouvelles espèces. Avec Lithor proposé omnivore, la
  gamme de 9 serait à 3/3/3.
  - Le régime est une simple **métadonnée** : ni nourrissage, ni effet. Il est réglable dans la fiche (`diet`).
  - Il n'est jamais déduit du type.
- **Sources réservées inchangées** : Taupyre (parrainage), Mousselin (premier œuf), Opalisse (recette) et Niviko (Noël)
  gardent leur statut, leur source, leur image, leurs quotas, leur numérotation et leur exclusivité. Aucune n'entre
  dans le pool. Le premier œuf (#163) garde ses propres règles et sa propre édition.
- **Noms** : originaux, prononçables, identiques dans toutes les langues. Aucune espèce, aucun nom et aucun design ne
  vient d'un jeu existant. Seule l'idée générale de types élémentaires sert d'inspiration abstraite.
- **Évolution future** (complément de 15:23) : chaque œuf et chaque créature gardent leur identifiant individuel, leur
  sexe, leur provenance et leur propriétaire d'origine.
  - L'unicité ne figure pas dans le schéma : c'est la limite réglable `maxPerPlayerPerEdition` (1 aujourd'hui).
  - Plusieurs individus d'une espèce, la reproduction ou un transfert restent donc possibles plus tard, sans migration.
  - Aucune règle publique ne change aujourd'hui.

## 4. Audit de rareté et règle de tirage

- **Taxonomie réelle** : commun < peu-commun < rare < épique < **légendaire**. Le légendaire est bien au-dessus de l'épique.
  Les épiques (saphir, améthyste) restent donc **exclus**.
- **Blocs comptés** (catalogue servi, version 6) : émeraude, diamant, fer météorique et cristal ancien, soit tous les
  légendaires plus le diamant explicite, déjà en place depuis le 24/12. Les tables de blocs, les PV et les runes ne
  changent pas.
  - Fer météorique : n'apparaît qu'à partir de 650 m.
  - Cristal ancien : n'apparaît qu'à partir de 800 m.
- **Blocs éligibles**, mêmes garde-fous serveur que #153 :
  - bloc naturel fini d'un coup manuel validé, à une profondeur validée d'au moins 250 m (palier inclus) ;
  - ni Auto-Dig, ni bloc mixte, ni bombe, ni rune, ni simple frappe, ni rétro-drop ;
  - borné par les blocs validés du matériau (badges) et par les blocs manuels classés.
- **Rage naturelle** (décision finale du 25/12 15:26) : une destruction par la Rage de **jauge**, dans sa portion
  **classée**, d'un bloc **naturel**, compte pour le même jet. Le serveur la reconnaît comme suit :
  - `rage_breaks` : `source = 'gauge'`, `ranked = 1`, et nouvelle colonne `natural` ;
  - mètre et bloc manuel déjà crédités par l'anti-triche.
  - Restent exclues : potions, extension VIP, bloc transmuté par une rune, bombes et charges.
  - Le drapeau Rage (privé, compte propriétaire) n'est pas modifié.
  - Ce chemin est intégré **une seule fois ici**, pour #166 (à signaler dans #166).
- **Atomicité** : tirage, choix du type, quota, plafond, limite par joueur et numérotation se font dans **une seule
  transaction**. Les mises à jour conditionnelles `issued < quota` existent déjà. Testé :
  - 9 × 20 œufs → numéros 1 à 20 uniques par édition ;
  - jamais de 21e œuf ;
  - jamais deux œufs de la même édition pour un même joueur.
- **Provenance** de chaque œuf : source (`mining` ou `rage`), type, pool accessible au moment du tirage, matériaux,
  profondeur, saison.
- **Aucune rétro-attribution** : les curseurs existants continuent tels quels. Le nouveau curseur de Rage part de la
  dernière destruction existante. Les nouveaux types sont tirables dès le bloc suivant la mise en service.

## 5. Simulation (catalogue réellement servi, base copiée en lecture seule, aucun crédit)

Outil : `node tools/creatures/sim-fossil-177.js --db <copie> --runs 300` (sans Chance ; 300 tirages par cas). La Chance
du joueur augmente légèrement la part de légendaires.

| Profondeur | Part de blocs ciblés | Œuf par bloc manuel | Par type (9 ouverts) | Blocs manuels / œuf |
|---|---|---|---|---|
| 250 m | 1,32 % (émeraude 0,88 %, diamant 0,44 %) | 0,132 % | 0,015 % | ≈ 758 |
| 500 m | 1,24 % | 0,124 % | 0,014 % | ≈ 806 |
| 700 m | 1,63 % (+ fer météorique) | 0,163 % | 0,018 % | ≈ 612 |
| 900 m | 1,87 % (+ cristal ancien) | 0,187 % | 0,021 % | ≈ 534 |

| Scénario (blocs manuels/jour au-delà de 250 m) | Profondeur | 1er œuf du groupe (médiane / 90 %) | 9 types pour le plus actif | 180 œufs épuisés | Émis en 1 an |
|---|---|---|---|---|---|
| Calme (2 mineurs : 40 et 10) | 250 m | 11 j / 38 j | 171 j | jamais | 14 |
| Challenge (6 mineurs : 120…20) | 250 m | 2 j / 6 j | 54 j | jamais | 54 |
| Croissance (25 mineurs × 40) | 250 m | 1 j / 2 j | souvent jamais (types épuisés avant) | 155 j | 180 |
| Croissance (25 mineurs × 40) | 700 m | 1 j / 2 j | souvent jamais | 124 j | 180 |
| Grand public (60 mineurs × 60) | 900 m | 1 j / 1 j | jamais | 27 j | 180 |

- On ne peut **pas** parler de « 10 % de tous les blocs ». C'est 10 % d'un bloc légendaire cassé à la main, soit environ
  0,13 % des blocs manuels à 250 m. Le joueur le voit écrit ainsi.
- Chaque succès apporte un type nouveau pour le joueur. Un mineur très actif (120 blocs/jour) complète donc les 9 types
  en environ 2 mois. Avec 25 mineurs ou plus, des types s'épuisent avant que chacun ait tout.
- Pour épuiser les 180 œufs, il faut au moins 20 joueurs différents par type : cela n'arrive pas avec la population
  actuelle.

## 6. Visuels (API image #154)

- 16 images au total : une créature puis un œuf par espèce, **une image par appel**, toutes acceptées **au premier
  essai**, sans aucun échec.
- Pipeline de l'atelier : `tools/creatures/generate-visual.js`, sur une base de travail. L'œuf est généré avec la
  créature validée comme référence.
- Fichiers versionnés dans `art/creatures/<espèce>/`, avec `provenance.json` (prompt, modèle, contrôles, coût). Ils sont
  importés dans l'atelier par la décision : asset, appel facturé, événements.
- Contrôle visuel fait sur planche, 16/16 cohérents avec la direction artistique Dig : rendu low-poly, palette par type,
  œuf du même matériau que la créature, œuf qui ne révèle pas le Digling.

| Espèce | Créature + œuf | Modèle | Coût estimé |
|---|---|---|---|
| Cendrako, Fougerol, Nacrelle, Prismalo, Glaisor, Frimal, Fulgaro, Aerolo | 8 × (0,0822 + 0,0745) | `gpt-image-2.5-sunburst` | **1,25 USD au total** (16 appels) |

- Dans les crédits prépayés disponibles. Aucun `insufficient_quota`, aucun nouvel essai, aucune recharge.
- Aucun appel IA de texte. Les noms et les descriptions ont été rédigés dans la session.
- Journaux : journal commun et `icon_studio_calls` (importés en production par la décision, visibles dans 🎨 Atelier).

Sortie de `node tools/icons/ai-usage.js` (extrait) :

```
API IA de Dig — 2026-12 : 21.55 USD estimés — aucun garde-fou mensuel local (limite = crédits prépayés)
Crédits : aucun refus « insufficient_quota » en cours
- 2026-12 : 421 appels (37 échecs), 21.55 USD
    sources : admin-icons 380× 18.43 · village-149 9× 0.71 · news-121 6× 0.41 · monuments-132 15× 1.20 · explore-158 4× 0.22 · icons-cli 7× 0.57
```

## 7. Recette UX (U1–U14)

Captures réelles en 320, 390 et PC (parcours `test/e2e/fossil-177.e2e.js`, **72/72 contrôles**, FR/EN/NL/ES).

- **Tenus**
  - Essentiel visible : titre, une ligne de stock, puces par type.
  - Règle derrière ⓘ.
  - Aucun débordement horizontal.
  - Contraste correct.
  - Puces colorées par type, cohérentes avec le bestiaire.
  - Fenêtre de découverte volontaire (#163) avec le visuel de l'œuf et le Digling secret.
  - **U13** : 8 créatures et 8 œufs illustrés par IA, aucun placeholder.
  - **U14** : fenêtre de découverte existante (apparition, halo, fermeture volontaire), sans nouvelle fenêtre intrusive
    à chaque coup.
- **À surveiller** :
  - En 320 px, la carte « Collection fossile » est sous la carte du premier œuf (un défilement court).
  - Les puces passent sur 5 lignes en 320 px.
- **Placeholders restants** : aucun. La galerie privée du propriétaire (#178) n'est pas mise à jour ici : c'est un lot
  séparé.

## 8. SHA, branche, tests

- Branche `feature/177-fossil-collection`, commits `2139380` (fonction) et `cfca308` (e2e) ; `develop` : **`0040c89`** (fusion `--no-ff`).
- `test/fossil-collection-177.test.js` (10 tests), qui couvre :
  - le catalogue (9 types, noms, régimes, incubation normale) ;
  - l'audit des raretés (épiques exclus) ;
  - la décision unique (visuels définitifs, éditions actives, pool, drop non modifié, sources réservées intactes,
    jamais rejouée) ;
  - le pool réglable ;
  - **un seul jet par bloc** (1 appel au hasard pour 9 éditions), le choix uniforme et le palier 249/250/251 ;
  - 1 par édition et par joueur (tous détenus = aucun jet) ;
  - les quotas 20 (numéros 1–20, jamais de 21e) ;
  - la Rage naturelle (potion, VIP, rune, sous le palier et autre matériau exclus ; ligne non créditée en attente puis
    comptée une seule fois) ;
  - la vue joueur sans nom de Digling ;
  - le client, le panel et le changelog.
- Deux tests existants ont été adaptés à la nouvelle règle, sans suppression :
  - `creatures-163` : 9 types, avec les 6 initiaux en tête ;
  - `creatures-153-legendaires` : un jet par bloc au lieu d'un jet « 1 − 0,9ⁿ » groupé, pour la même probabilité
    d'obtenir au moins un œuf.
- Parcours Chromium `test/e2e/fossil-177.e2e.js` : 72/72.
- **Validation `node scripts/validate.js`** : profil CRITIQUE, 264/264 fichiers.
  - 1er passage sur la branche : 1966/1967. Seul `test/antibot-lot-c.test.js` a échoué, par **dépassement du délai de
    120 s**, alors que la machine partagée était chargée. Ce fichier figure parmi les plus lents d'après le rapport #190.
  - Diagnostic : exécuté seul, il passe 16/16 en 77 s sur la branche, contre 73 s sur `develop` avant #177. Ce n'est donc
    pas une régression du ticket.
  - L'étape prescrite sur `develop` (fusion, arbre identique) a ensuite donné **1982/1982 verts en 13 min 51 s**, preuve
    `7454786b228e`.
  - La release au SHA exact a **réutilisé** cette preuve (arbre identique).
- `node scripts/check-player-changelog.js` : 98 entrées valides.
- **GitHub Actions** : `develop` `0040c89` → **success** (https://github.com/ReC82/Dig/actions/runs/51864060120) ;
  `main` `0040c89` → **success** (https://github.com/ReC82/Dig/actions/runs/51864357805).

## 9. Déploiement

- **SHA déployé : `0040c89`**, le 26/12/2026 à 00:29 Bruxelles : `cc9b5a2` → `0040c89`, avance rapide de `main`,
  `scripts/deploy.sh` de la release, `npm ci` inutile car le lock n'a pas changé.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261226-002902-pre-deploy-0040c89.sqlite`.
- **Copie de la base de production** démarrée avec la release (port 3122) :
  - `/health` ok, version `0040c89`, décision appliquée (8 fiches publiées avec leurs 2 visuels, 8 éditions actives,
    pool de 9) ;
  - empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et
    `player_click_tracking` **identiques** avant et après ;
  - `quick_check` ok ; colonnes ajoutées seulement (`rage_breaks.natural`, `creature_cursors.last_rage_id`) ;
  - visuels servis (200 `image/webp`) ; copie supprimée.
- **Production après déploiement** :
  - les deux domaines répondent 200 avec `/api/version` = `1.0.0+0040c89` ;
  - journal : décision `issue177-fossil-pool-2026-12-25` appliquée, aucune erreur ; `quick_check` ok ;
  - comptes de lignes `users` / `user_saves` / `season_rankings` identiques à la sauvegarde (8 / 8 / 23) ;
  - stock : fondatrice 1/20 émis, 8 éditions à 0/20 ; drop toujours ON, pool de 9 éditions ;
  - Chromium headless en 390×844 et 1280×900 : 0 erreur JavaScript.
- **Drapeaux** (`scripts/beta-flags-audit.js`) : « Drop réel des œufs » était public avant et l'est resté. Le libellé
  ajoute maintenant « pool fossile 9 éditions (#177, jet unique) ». Premier œuf, Niviko et Rage inchangés.
- **Données joueurs** : aucune donnée réécrite. Seuls les éléments suivants sont ajoutés ou modifiés :
  - nouvelles lignes de catalogue (types, espèces, éditions) et images de l'atelier ;
  - le réglage `drop.editionIds` ;
  - deux colonnes nullables.
  - Les quotas et l'historique de l'Édition fondatrice sont intacts.
- **Retour arrière** :
  - Pour couper seulement les nouveaux types : panel → 🥚 → Drop, décocher les éditions du pool (la fondatrice reste
    seule), ou couper tout le drop. Aucun GO requis, et la décision n'est jamais rejouée.
  - Pour le code : `git -C /home/ubuntu/Dig reset --keep cc9b5a2` puis `sudo systemctl restart dig`. Les colonnes et les
    lignes ajoutées sont ignorées par l'ancien code. Les œufs éventuellement trouvés restent, jamais supprimés.

### Test fonctionnel à faire par le propriétaire (≈ 10 min)

1. Jeu, compte joueur : Collection → 🎒 Inventaire → **🥚 Objets spéciaux**. La carte « 🦴 Collection fossile » affiche
   « 9 type(s) à trouver · 179 / 180 œufs restants », ou 8 types si ton compte détient déjà l'œuf de Lithor, avec 9
   puces par type. ⓘ affiche la règle « 1 chance sur 10… un seul tirage par bloc… ».
2. Onglet **Diglings → Bestiaire** : 8 nouvelles silhouettes, dont Glace, Foudre et Air. La source affiche « 🎲 1 chance
   sur 10 par bloc pour toute la collection fossile ».
3. Panel → 🥚 Œufs fossilisés et créatures → Drop.
   - Le bandeau affiche « pool 9 éditions (9 ouvertes), un seul jet ».
   - Le bloc « Pool fossile (#177) » montre les 9 éditions cochées.
   - Les 8 nouvelles fiches sont publiées avec leurs 2 visuels (🎨 Atelier → `creature:cendrako`…).
4. En minant à la main sous 250 m : à chaque bloc légendaire, 1 chance sur 10 d'ouvrir la fenêtre « Œuf fossilisé
   découvert ! ». Le type est écrit dans le récit, le Digling reste secret, et la puce du type passe à « ✓ obtenu ».

Aucun œuf d'une nouvelle édition n'a encore été obtenu en production (le tirage est aléatoire) : ne pas le considérer
comme prouvé en jeu avant un vrai tirage.

Classement : **Après lancement** (contenu, ne bloque pas le MVP).

## 10. Choix techniques faits seul

- **Jet par bloc** plutôt qu'un jet groupé « 1 − 0,9ⁿ » par sauvegarde. C'est la seule façon de garantir « au plus un œuf
  par bloc » et un choix de type par succès. La probabilité d'au moins un œuf reste identique. Comme les sauvegardes
  suivent chaque bloc, n vaut presque toujours 1.
- **Pool = réglage `drop.editionIds`** plutôt qu'un nouveau moteur : l'Édition fondatrice reste `editionId` (compatibilité
  du panel, de l'audit et du premier œuf), et le pool est réglable par cases à cocher dans le panel.
- **Palier par édition** : 250 m pour toutes, filtré au moment du choix.
- **Rage** : lue côté serveur depuis `rage_breaks`, avec un curseur propre. Une ligne pas encore créditée par l'anti-triche
  arrête le curseur, pour qu'elle ne soit jamais perdue ni comptée deux fois. Les blocs de Rage sont aussi bornés par les
  blocs validés du matériau et par les blocs manuels classés.
- **Rareté « légendaire »** pour les 8 espèces, comme Lithor : éditions limitées de 20.
- **Incubation 168 h** pour toutes, comme Lithor, sans durée spéciale. Réglable par espèce.
- **Vignette du changelog** : œuf de Cendrako copié dans `public/assets/creatures/v1/oeuf-fossile-256.webp`, sans nouvelle
  génération.

## 11. Décisions demandées au propriétaire

Aucune décision bloquante. Points ouverts, non bloquants :

1. **Régime de Lithor** : je propose **omnivore** pour atteindre un 3/3/3 sur la gamme fossile. Sa fiche n'est pas
   modifiée, c'est à trancher avec #170.
2. **Quotas de 20 par type** : appliqués et réglables dans le panel (Éditions). On peut les relever plus tard sans
   réédition. Ma recommandation est de ne pas y toucher tant que la population reste sous 20 mineurs au-delà de 250 m.

## 12. Reste à réaliser

- Galerie privée du propriétaire (#178) : ajout des 8 espèces, dans un lot séparé.
- Animations des Diglings (#185) : les visuels statiques restent la source. Aucune génération d'animation n'a été
  lancée avant la validation du prototype.
- #166 : signaler que le chemin « Rage naturelle → jet fossile » est intégré ici, sans le refaire.

## 13. Nettoyage du stockage (#138)

`node scripts/storage-hygiene.js end-ticket 177 --apply` (26/12, après déploiement) :

**Nettoyage fin de ticket #177** : 2 élément(s) supprimé(s) (226.3 Mo) · libre 23.26 Go → 23.47 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-177-ZCfSBq (37.5 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-0040c89 (188.8 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-177 — supprimé ensuite par `end-ticket 177 --apply --remove-worktree` après intégration de ce rapport dans develop.

Serveurs de test (ports 3101, 3122) arrêtés ; aucune base de test hors du worktree.
