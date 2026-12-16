# Ticket #132 — Inventaire permanent et monuments communautaires de Noël

Lien : https://github.com/ReC82/Dig/issues/132

# Session du 16/12/2026 — publication pour tous (GO du propriétaire)

## 1. État réel

**Déployé en production (SHA `f19f067`) — inventaire ET monuments ouverts à tous les joueurs inscrits — en attente de recette.**

Le propriétaire a écrit le 16/12 à 16:40 UTC (inventaire seul, drapeaux séparés), puis a rectifié à 16:49 UTC : « autorisation explicite de publier inventaire ET monuments pour tous les joueurs bêta après tests verts ». C'est cette rectification qui est appliquée.

## 2. Résultat et changements

**Deux drapeaux serveur indépendants** (`server/previews.js`, `server/monuments.js`)
- `inventory` gère la collecte et l'affichage de l'inventaire.
- `monuments` gère les dons et exige aussi l'accès à l'inventaire.
- Les dons sont **réels** seulement si les deux drapeaux sont publics pour le compte. Sinon ce sont des dons de **test** : stock de test de l'inventaire, ou stock de test « monuments » si l'inventaire est réel. Le vrai stock ne sert jamais aux tests, et l'inverse non plus.
- L'ancien drapeau commun `inventory_monuments` disparaît. Il n'avait jamais été activé en production : aucune ligne de réglage, aucune donnée.
- Chaque drapeau se règle séparément dans le panel → 🧪 Avant-premières (OFF / Privé / Pilote / Public avec GO). Fermer un drapeau masque la fonctionnalité **sans effacer les stocks réels**.

**Entrée joueur : Collection → 🎒 Inventaire** (`public/index.html`, `public/js/main.js`, `public/js/monuments.js`, `public/css/monuments.css`)
- C'est un 4ᵉ onglet de Collection. Il n'apparaît que si le serveur ouvre l'inventaire au compte (`GET /api/monuments/access`). Les invités ne le voient jamais.
- **Liste compacte**, sans grandes cartes : une ligne par matériau avec l'image officielle du bloc, le nom, la rareté (couleur de la palette du jeu) et la quantité.
  - Tri par défaut : **rareté décroissante** (les plus rares en haut), puis quantité.
  - Tris alternatifs : Quantité, Nom.
  - Champ de recherche affiché au-delà de 6 matériaux.
- Les sous-onglets 🎅 Monuments et 🖼️ Galerie s'affichent si le drapeau monuments est ouvert. Les dons restent volontaires : choix du matériau, quantité 1/5/10/Tout, puis Confirmer.
- Une fois publique, la fonctionnalité n'apparaît plus dans le bouton « 🧪 Aperçu » (sinon tout le monde aurait vu ce bouton).
- Petite correction : la date de fin s'affiche « jusqu'au 31 décembre » au lieu de « 1 janvier » (fin à minuit).

**Publication, appliquée une seule fois au démarrage** (`OWNER_DECISIONS` dans `server/monuments.js`, consignée dans `admin_config_decisions`)
- `inventory` et `monuments` passent en **public**, avec la note « GO public du propriétaire du 16/12/2026 » (journal `preview_audit`).
- Les 3 Pères Noël (pierre, fer, or) passent en visibilité **publique**. Ils utilisent les icônes déjà présentes (🪨 ⚙️ 🥇) : aucune image IA, aucune dépense.
- L'annonce 🔜 Bientôt n° 56 « Inventaire et monuments historiques » est **archivée**, donc restaurable dans le panel. La nouveauté du changelog prend le relais.
- La décision n'est jamais rejouée. Un réglage déjà modifié dans le panel n'est jamais écrasé.

**Collecte réelle**
- Elle démarre au premier enregistrement de chaque joueur après la mise en service.
- **Aucun rétro-crédit** : le curseur est posé sur les compteurs actuels.
- Rien du bac à sable n'est transféré.
- Le reste des règles existantes est inchangé : 1 bloc validé par le serveur = 1 matériau ; manuel, Auto-Dig et mixte comptent pareil ; coffres, blocs festifs et PvP sont exclus ; le stock est permanent entre saisons.

**Télémétrie de participation** (admin 🎅 Monuments, données réelles seulement)
- Inventaire : collecteurs, joueurs avec du stock, collecte sur 24 h et 7 j.
- Dons : donateurs (et % des collecteurs), nombre de dons et unités, sur 24 h et 7 j, par monument.

**Changelog joueur** : `server/content/changelog/2026-12-16-inventaire-monuments.json` (✨ feature, `major`, public `registered`, lien `collection`, FR/EN/NL/ES). Il est publié automatiquement 10 min après la mise en service confirmée.

**Tests datés réparés (tests uniquement)**
- 8 tests échouaient déjà sur `develop`, sans lien avec #132, parce que la date réelle a dépassé leur semaine :
  - décisions S49/S50 (#39) : saison automatique W51 ;
  - trace du bloc (#133) : bonus du jeudi.
- Ils jouent désormais leur scénario à une date figée (`test/helpers/frozen-clock.js`). Aucun code de jeu n'a changé pour ces tests.

## 3. SHA et procédure de test

- Branche `feature/132-inventaire-monuments` : `571a8b4` (tests datés), `67e1ee1` (fonctionnalité).
- **develop = `f19f067`**, déployé.
- Tests : `npm test` (dont `test/inventory-monuments-132.test.js`, 12 tests).

## 4. Vérifications effectuées

**Tests**
- `npm test` complet :
  - **1482/1482** sur la branche, sans fichier de clé IA (`HOME=$(mktemp -d)`) ;
  - **1482/1482** sur la release du SHA exact `f19f067`.
- Nouveaux tests :
  - drapeaux séparés : inventaire seul (dons et journal en 404) ; monuments en avant-première sur un inventaire réel (stock de test seulement, vrai stock intact) ; monuments sans inventaire (rien) ;
  - fermeture d'un drapeau sans remise à zéro ;
  - pas de bouton « Aperçu » une fois public ;
  - tri rareté ↓ / quantité / nom ;
  - même sauvegarde envoyée par 2 appareils = un seul crédit ;
  - décision du propriétaire unique : choix du panel respecté, annonce Bientôt archivée, aucun rétro-crédit au premier passage ;
  - télémétrie limitée au réel ;
  - route d'accès (invité, compte non listé, compte listé).
- Les tests existants restent verts : crédit unique, saison suivante, 25 dons concurrents, même clé ×5 = un débit, reset isolé avec empreintes.

**Essai navigateur** (Chromium headless, serveur de test port 3101, base de test)
- Mobile 390×844 et PC 1280×900, avec le même résultat :
  - onglet visible ;
  - ordre Rubis (épique) → Minerai d'or (rare) → peu communs → communs ;
  - tri par quantité et par nom corrects ;
  - recherche « pier » → Pierre ;
  - don de 5 pierres confirmé : don réel enregistré, stock 85 → 80 ;
  - aucun débordement horizontal, 0 erreur JS, pas de bouton Aperçu.
- Invité : onglet masqué.

**Base et production**
- **Copie de la base de production** démarrée en production (port 3122) : santé OK, version `f19f067`. Empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après le démarrage. Décision appliquée comme prévu sur la copie, copie supprimée.
- **GitHub Actions** :
  - `develop` : run 49858439429, **success** ;
  - `main` : run 49861128867, **success**.
- Version réellement servie : `/api/version` = `1.0.0+f19f067` sur les 2 domaines.
- **Données des joueurs** : aucune suppression ni réécriture. Seules des lignes sont ajoutées (`preview_features`, `preview_audit`, `admin_config_decisions`) ; s'y ajoutent la visibilité des 3 monuments et le statut de l'annonce 56 (archivée, restaurable).

## 5. Impact sur les données des joueurs

Les comptes, sauvegardes, classements et monnaies ne sont pas touchés. L'inventaire réel commence vide pour chacun et se remplit avec les blocs validés **à partir de la mise en service**. Les dons réels sont en ajout seul (triggers) et ne peuvent pas être effacés.

## 6. Déploiement

- `main` avancé en avance rapide `c628712 → f19f067`, puis `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261216-183554-pre-deploy-f19f067.sqlite`.
- Après déploiement :
  - `https://dig.lodygames.com` et `https://dig.lodylands.com` → 200, `/api/version` = `1.0.0+f19f067` ;
  - `pragma quick_check` = ok ;
  - journal sans erreur ;
  - nombres de lignes identiques à la sauvegarde (users 8, user_saves 8, season_rankings 20…) et hachage de `users` identique ;
  - décision appliquée : `inventory` et `monuments` publics, 3 monuments publics, annonce 56 archivée.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep c628712` + redémarrage. Pour masquer sans rien effacer, il suffit aussi de passer `inventory` ou `monuments` en OFF dans 🧪 Avant-premières.

**Test fonctionnel à faire par le propriétaire (téléphone et PC)**
1. Ouvrir le jeu connecté (lody), puis Collection : un 4ᵉ onglet **🎒 Inventaire** apparaît.
2. L'inventaire est vide au départ : aucun rétro-crédit. Miner quelques blocs, attendre l'enregistrement (quelques secondes) et rouvrir l'onglet. Les matériaux apparaissent en liste compacte, les plus rares en haut. Essayer Quantité et Nom.
3. Aller dans **🎅 Monuments**, choisir un Père Noël et un matériau, puis « Donner » → 1/5/10/Tout → **Confirmer**. La barre de progression avance, ton stock baisse, ta part et ton rang s'affichent.
4. Vérifier sur un 2ᵉ appareil (même compte) : mêmes quantités, aucun double crédit.
5. Panel → 🎅 Monuments : ligne « 📊 Participation ». Panel → 🧪 Avant-premières : deux lignes « inventory » et « monuments », toutes deux PUBLIC.
6. Dans la cloche (après 10 min) : la nouveauté « Ton inventaire et les monuments de Noël ». L'onglet 🔜 Bientôt ne montre plus « Inventaire et monuments ».

**Classement MVP : « Après lancement »** (contenu d'engagement, non bloquant).

## 7. Choix techniques faits seul

- **Monuments exigent l'inventaire.** Un don sans inventaire n'a pas de sens ; on évite ainsi les états incohérents.
- **Dons réels seulement si les deux drapeaux sont publics.** C'est ce qui garantit qu'aucun transfert bac à sable → réel n'est possible.
- **Entrée dans Collection** plutôt qu'un nouveau bouton d'en-tête : pas d'encombrement du HUD, et c'est déjà là que vivent les objets possédés.
- **Publication par décision unique au démarrage** : les sessions n'ont pas accès au panel, et un choix du panel n'est jamais écrasé.
- **Annonce Bientôt archivée plutôt que « livrée »** : la nouveauté du changelog l'annonce déjà, on évite un doublon dans la cloche.
- **Tests datés réparés en figeant l'horloge** dans ces tests seulement, pour un `npm test` complet vert sur le SHA exact, condition du déploiement.

## 8. Décisions demandées au propriétaire

Les récompenses restent **honorifiques uniquement** : classement des contributeurs et galerie. Rien d'économique n'a été ajouté. Propositions demandées le 16/12, sans pay-to-win et sans effet boule de neige :

1. **Badge « Bâtisseur de Noël 2026 »** pour tout contributeur réel d'un monument achevé, en 3 niveaux honorifiques selon la part apportée : ≥ 1 don, ≥ 5 %, top 3 du monument. Aucun bonus. *Recommandé : oui.*
2. **Statuette souvenir** (objet de collection décoratif, un par monument achevé) pour chaque contributeur ayant donné au moins 10 unités. Sans boost, sans échange. *Recommandé : oui.*
3. **Récompense collective modeste, plate et plafonnée** : quand un monument est achevé, +1 fragment une seule fois à chaque contributeur ayant donné au moins 10 unités, soit 3 fragments au maximum pour les 3 monuments. La récompense est identique pour tous les contributeurs : elle n'est **pas** proportionnelle au volume, pour éviter l'effet boule de neige. *Recommandé : à décider (c'est de l'économie).*
4. **Décoration commune** : le Père Noël achevé visible pour tous dans la galerie et sur l'écran de minage jusqu'au 31/12. Purement visuel. *Recommandé : oui, après les images.*
5. **À éviter** : bonus de pièces ou de dégâts proportionnel aux dons (pay-to-win et boule de neige).

Questions toujours ouvertes de la session du 09/12 :
6. Garder le 2ᵉ monument en **fer** (le catalogue n'a ni cuivre ni bronze) ? *Recommandé : oui.*
7. Recettes 140/30/10 · 70/30/30 · 90/10/60 : valider, ou ajuster dans 🎅 Monuments en regardant la télémétrie ? *Recommandé : observer 3 jours.*
8. Images IA low poly des 3 statues : activer un plafond (ex. 1 USD) dans ⚙ Config → Budget IA ? Sans plafond, les icônes actuelles restent.

## 9. Éléments restant à réaliser

- Récompenses de contribution (§8), après arbitrage.
- Images des statues, si un plafond est activé.
- Revente des matériaux contre des pièces : ticket séparé #134, non bloquant.
- Remarque : sur une base **neuve**, l'annonce Bientôt de #121 est créée après la décision #132 et resterait publiée. Sans effet en production, où elle existait déjà et a été archivée.

---

# Session du 09/12/2026 — avant-première privée (historique)

## 1. État réel

**Déployé en production (SHA `7232a56`) — en attente de recette**, en avant-première privée.

La fonctionnalité reste **OFF** en production : aucun joueur ne voit rien et aucun crédit n'est fait tant que le propriétaire ne la passe pas en **🔒 Privé** pour lody (panel → 🧪 Avant-premières). Il n'y a eu aucune activation publique et aucun reset global.

## 2. Résultat et changements

**Inventaire permanent** (`server/monuments.js`)
- **Source.** L'inventaire est crédité par les blocs détruits **validés par le serveur**, type par type. Ce sont les compteurs `blocks:<id>` que les badges (#38) tiennent déjà, bornés par la profondeur retenue (#73/#118).
  - Les blocs manuels, Auto-Dig et mixtes comptent pareil : 1 bloc validé = 1 matériau, crédité une seule fois, indépendamment du classement.
  - Un coup sans bloc détruit, ou un compteur gonflé côté navigateur, ne crédite rien (testé).
- **Exclusions.**
  - Coffres et blocs festifs (#103).
  - Arène PvP (#126) : elle ne fait pas avancer la profondeur retenue, donc elle ne crédite jamais.
- **Aucun rétro-crédit.** Au premier passage, un curseur est posé sur les compteurs actuels sans rien créditer.
- **Permanent entre saisons, sans limite de stock** (testé avec un changement de saison).
- **Portées**, décidées par le serveur via `previews.access()` (#131) :
  - **Privé / pilote** : comptes listés seulement. Stock dans le bac à sable (`preview_sandbox_stock`, injection admin possible), dons dans `monument_contributions(scope='sandbox')`.
  - **Public** (après GO) : tables réelles `inventory_stock` + `inventory_ledger` et `monument_contributions(scope='real')`, en ajout seul (triggers). Le curseur repart de zéro, donc **aucun matériau de test ne passe dans le réel**.

**Dons aux monuments**, conformes à la précision impérative du 09/12 16:35
- **Aucun transfert automatique.** Le joueur choisit le monument, le matériau et la quantité, puis confirme.
- **Une transaction serveur** fait tout : contrôles, débit du stock, crédit du monument et journal du don.
- **Refus avec un code précis**, sans toucher au stock : stock insuffisant, plus que le besoin restant, matériau hors recette, monument pas ouvert / fermé / terminé, matériau déjà complet.
- **Clé de requête obligatoire.** Un renvoi (coupure réseau, double clic, 5 envois parallèles de la même clé) donne **un seul débit**. Une clé réutilisée pour un autre don est refusée.
- **Concurrence testée** : 25 dons parallèles pour 100 en stock → 14 acceptés, 98 donnés, jamais de stock négatif ni de dépassement.
- Ce qui n'est pas donné reste dans le stock pour de futurs monuments ou le village.

**Progression et reconnaissance**
- Progression globale et individuelle (ta part, ton rang), historique des dons.
- **Classement des contributeurs** séparé du classement de saison : part du besoin total apportée, puis unités, puis ancienneté.
- **Galerie permanente** des monuments achevés, avec la mention « 🏅 Tu as contribué ».
- **Aucun bonus économique.**

**Monuments de Noël 2026** (créés une seule fois, visibilité « avant-première », jamais publics par défaut)

| Monument | Recette | Jours estimés du groupe |
|---|---|---|
| Père Noël de pierre | 140 pierre + 30 grès + 10 charbon | ≈ 3 |
| Père Noël de **fer** | 70 minerai de fer + 30 granite + 30 charbon | ≈ 6 |
| Père Noël d'or | 90 minerai d'or + 10 rubis + 60 pierre | ≈ 10 |

- **Calibrage** par `tools/balance/monument-sim.js` sur une copie de la base du 09/12. Les 5 joueurs les plus actifs ont 3 008 blocs validés sur 16 jours d'activité, soit ≈ 188 blocs/jour pour le groupe (pierre 48/j, fer 12,2/j, or 9,4/j). Matériau principal = débit × jours ; accents = 10 à 30 % du débit.
- **Pas de cuivre ni de bronze** dans le catalogue réel (22 types) : le 2e monument est en fer (décision 1 ci-dessous).
- **Fenêtre** : du 01/12 au 01/01/2027 00:00 Bruxelles, comme l'événement festif #103.

**Administration** : rubrique **🎅 Monuments** (`public/admin/monuments-admin.js`)
- Bouton « ＋ Ajouter un monument ». Champs : noms, descriptions et récompense affichée en FR/EN/NL/ES, recette (matériaux du catalogue uniquement), dates, état (brouillon / actif / archivé), visibilité (avant-première / public, ce dernier exigeant « GO »), pictogramme, ordre, événement.
- Progression **TEST** et **RÉELLE** affichées séparément. Suppression possible seulement sans don réel. Une recette ne peut jamais descendre sous ce qui a déjà été donné en réel. Journal en ajout seul.
- **Image IA low poly statique** :
  - une seule génération à la fois, avec la référence de style jointe ;
  - en arrière-plan, pour éviter la coupure nginx de 60 s ;
  - **refusée tant qu'aucun plafond de dépense n'est actif** (⚙ Config → Budget IA), conformément à « aucune dépense IA nouvelle sans plafond autorisé » ;
  - l'image arrive comme **candidate** et n'apparaît dans le jeu qu'après « ✓ Valider ».
  - **Aucune image n'a été générée** pendant cette session.
- Le **reset du bac à sable** (🧪 Avant-premières, retaper la clé) efface aussi les dons de TEST : ceux du compte visé, ou tous pour l'état partagé ID 0. Tout le reste est intact (testé par empreintes).

**Joueur** (`public/js/monuments.js`, `public/css/monuments.css`)
- Dans la fiche « 🧪 Aperçu » de #131, trois onglets compacts : **🎅 Monuments** / **🎒 Inventaire** / **🖼️ Galerie**.
- Fiche de don : stock disponible, reste à construire, quantité, raccourcis **1 / 5 / 10 / Tout**, stock restant et manque après le don, bouton **Confirmer**.
- Inventaire avec les images de blocs existantes, les quantités et des filtres Tout / Terre / Pierre / Minerais / Gemmes.
- Textes en FR/EN/NL/ES. Aucun défilement horizontal à 390 px.

**Annonces**
- L'annonce 🔜 Bientôt existante « Inventaire et monuments historiques » (actualité 56, #121) est **réutilisée telle quelle** : rien de créé et aucune date promise.
- Pas d'entrée de changelog joueur ni de popup : `Changelog-joueur: aucun (avant-première privée OFF)`. L'annonce publique viendra au GO.

## 3. Branche, SHA et procédure de test

- Branche `feature/132-inventaire-monuments` (code `888031d`), intégrée dans `develop` en `7232a56`.
- Tests automatisés : `test/inventory-monuments-132.test.js` (8 tests : modules + HTTP réel + interface), plus `npm test` complet.
- Simulateur : `sqlite3 …/dig.sqlite ".backup /tmp/copie.sqlite" && node tools/balance/monument-sim.js /tmp/copie.sqlite 5`.

## 4. Vérifications

- **Tests locaux :** `npm test` complet 1466/1466 sur la branche puis sur la release du SHA exact `7232a56`. Le premier passage sur la branche a révélé un oubli dans `docs/admin-navigation.md` (rubrique manquante), corrigé avant intégration. **GitHub Actions** : runs verts sur `develop` (https://github.com/ReC82/Dig/actions/runs/48406870208) et `main` (https://github.com/ReC82/Dig/actions/runs/48406899280), sur un runner sans fichier de clé IA. Le test « sans clé IA » est donc couvert par la CI. `node scripts/check-player-changelog.js` : OK.
- **Essai navigateur** (serveur de test, base jetable), au format smartphone 390×844 et ordinateur 1280×900 : ouverture de la fiche, don de 10 pierres par le raccourci « 10 » puis confirmation, stock 57 → 47, onglet Inventaire filtrable, aucune erreur JS, aucun défilement horizontal. La rubrique admin 🎅 Monuments affiche les 3 monuments et le formulaire « Ajouter » sans erreur.
- **Données des joueurs :** migration en **ajout seul** (6 tables nouvelles, idempotentes). Aucune colonne ni ligne des tables existantes n'est modifiée. Les 3 monuments sont insérés une seule fois par slug.
- **Non vérifié :** génération d'une vraie image IA (non autorisée sans plafond), crédit réel issu d'un vrai minage en production (fonctionnalité OFF).

## 5. Déploiement

- SHA déployé : **`7232a56`**. `main` a été avancé de `4c245bf` à `7232a56` en avance rapide, sans --force.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261209-221450-pre-deploy-7232a56.sqlite`.
- Copie de la base de production démarrée en mode production (port 3122) : `/health` ok, version `1.0.0+7232a56`. Empreintes (nombre de lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après démarrage ; la copie a ensuite été supprimée.
- Après le déploiement :
  - https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+7232a56` ;
  - `journalctl` sans erreur ; `pragma quick_check` = ok ;
  - empreintes joueurs identiques à celles d'avant le déploiement ;
  - 3 monuments en avant-première, aucune fonctionnalité de préversion active, aucun curseur d'inventaire (rien n'est crédité) ; `/api/monuments` → 401 pour un invité.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4c245bf` + redémarrage. Les tables ajoutées restent inertes.
- Note de transparence : pendant l'intégration, une branche `tmp-nothing` a été poussée par erreur puis supprimée aussitôt. Elle n'a eu aucun effet (son run CI est vert et elle n'existe plus).

### Test fonctionnel à faire par le propriétaire (recette privée lody)
1. Panel → 🧪 **Avant-premières** → « Inventaire permanent et monuments de Noël » : mode **🔒 PRIVÉ**, comptes privés `lody`, Appliquer.
2. Dans le jeu (compte lody) : le bouton **🧪 Aperçu** apparaît sur la mine → onglet **🎅 Monuments** : 3 Pères Noël (pierre, fer, or), à 0 %.
3. Mine quelques blocs (à la main ou en Auto-Dig) et attends une sauvegarde (≈ 30 s). Rouvre l'Aperçu → **🎒 Inventaire** : les matériaux des blocs **validés depuis l'ouverture** apparaissent. Rien n'est crédité pour avant, et rien n'est donné automatiquement.
4. Pour aller vite : 🧪 Avant-premières → ligne lody → « + Injecter » (ex. `pierre` 150, `gres` 30, `charbon` 10).
5. Monuments → Père Noël de pierre → **Donner** sur Pierre → choisis 10, puis **Tout** → lis « il te restera … / il manquera … » → **Confirmer**. Résultat attendu : stock débité exactement, barre de progression, « Ta part » et classement des contributeurs. Un don au-delà du stock ou du besoin restant est refusé avec un message clair.
6. Complète les 3 matériaux : le monument passe en **Achevé ✨** et apparaît dans **🖼️ Galerie** avec « 🏅 Tu as contribué ».
7. Un autre compte (non listé) ne voit ni bouton ni données (le serveur répond 404).
8. Reset : 🧪 Avant-premières → lody → **Réinitialiser** (retaper `inventory_monuments`). Ton stock et tes dons de test disparaissent ; ta vraie partie, ton classement et ta monnaie sont inchangés. Fais de même sur « (état partagé, ID 0) » si d'autres comptes pilotes ont donné.
9. Panel → **🎅 Monuments** : vérifie les recettes et les dates, puis essaie « Ajouter un monument » en brouillon. Le bouton « Générer UNE image IA » reste refusé tant qu'aucun plafond n'est activé dans ⚙ Config → Budget IA.

**Classement MVP : « Après lancement »** (contenu d'événement en avant-première, non bloquant pour le MVP public).

## 6. Choix techniques faits seul

- **Source du crédit = compteurs par type déjà validés par les badges**, plutôt qu'un nouveau comptage. Raison : un seul pipeline serveur borné par la profondeur retenue, sans double comptage ni crédit au clic ; c'est la recommandation de l'étude #52.
- **Curseur séparé par portée** (test / réel) : l'ouverture publique ne reprend jamais un stock de test et ne rétro-crédite rien.
- **Le reset du bac à sable efface aussi les dons de test.** Raison : la progression partagée est recalculée depuis les dons (aucun compteur séparé), donc elle reste toujours cohérente. Pour cela, `previews.js` a reçu un petit hook `registerSandboxHook`.
- **Contributeurs classés par part du besoin** (et non en unités brutes), comme proposé dans l'étude #82.
- **Les trois monuments sont ouverts en parallèle** ; la difficulté croissante vient des recettes. Un déblocage séquentiel reste possible plus tard.
- **Image IA** : réutilisation de la chaîne existante (`blockAi` : référence, process.js, journal des coûts, quota 24 h), en ajoutant l'exigence d'un plafond **actif**.

## 7. Décisions demandées au propriétaire

1. **2e monument : fer ou cuivre ?** Le catalogue réel n'a ni cuivre ni bronze. Options :
   - (a) garder **Père Noël de fer** (recommandé : aucun changement de gameplay) ;
   - (b) créer plus tard un bloc « minerai de cuivre » dans le catalogue (#37), puis modifier la recette depuis le panel.
2. **Recettes** (140/30/10 · 70/30/30 · 90/10/60, calibrées pour ≈ 3/6/10 jours d'activité des 5 joueurs) : à valider, ou à ajuster dans 🎅 Monuments après ta recette.
3. **Badge commémoratif** (proposé, non codé) : un badge honorifique « Bâtisseur de Noël 2026 » attribué à chaque contributeur réel d'un monument achevé, sans aucun bonus. Recommandé : oui, au moment du GO public.
4. **Image IA** : pour générer les 3 statues low poly, active d'abord un plafond (ex. 1 USD) dans ⚙ Config → Budget IA, puis clique une image à la fois et valide-la.
5. **GO public** (plus tard) : passer la fonctionnalité en public, rendre les monuments publics (« GO »), puis publier l'annonce et le changelog. Le crédit démarre alors au premier passage de chaque joueur, sans rétro-crédit.

## 8. Restant à réaliser

- Après ta recette : corrections éventuelles, puis le GO public (étape 5 ci-dessus), qui comprend changelog et annonce.
- Le badge commémoratif, si tu le valides.
- Les images IA, après activation d'un plafond.
- Extensions futures (village, équipes #82) : les tables gardent un stock générique par matériau, un journal de dons et une portée, sans rien qui les empêche.
