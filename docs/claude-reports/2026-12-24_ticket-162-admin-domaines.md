# Ticket #162 — [P1][UX Admin] Scinder Monuments et restructurer le panel par domaines

Lien : https://github.com/ReC82/Dig/issues/162 — session DIGORCH du 24/12/2026.

## 1. État réel

**Déployé en production (SHA 038d1b5) — en attente de ta recette.**

## 2. Résultat (ce qui change pour toi dans le panel)

Avant : la page 🎅 Monuments mesurait **14,4 écrans sur PC** (ton « export de 14 pages ») et **23,4 écrans sur
smartphone**. Elle mélangeait 7 domaines : monuments, revente/stock des matériaux, runes, bombes, village, créatures
et parrainage. Le menu comptait 6 catégories, toutes ouvertes en même temps.

Après :

| | Avant | Après |
|---|---|---|
| Menu | 6 catégories toutes ouvertes, 30 rubriques | **7 domaines, une seule catégorie ouverte** (celle de la page affichée), 33 rubriques réparties de 3 à 9 par domaine |
| Monuments | 1 page de 14,4 écrans (PC) | 4 rubriques avec sous-rubriques en pastilles : **1 à 2,5 écrans chacune** (PC), 1 à 4,6 écrans à 390 px |
| Recette de l'incubation | dans la page Monuments, après les sections revente, runes, bombes et village | **1 clic** sur PC (pastille « 🥚 Recette incubation »), 2 sur smartphone (☰ + pastille) ; 3 par le menu |
| Aide et règles | longs paragraphes ouverts | repliées derrière « ⓘ » ; journaux repliés |
| Ajouter / Modifier un monument | formulaire dans la page (effacé par le rafraîchissement automatique) | **fiche dédiée** (confirmation si tu la fermes avec des saisies non enregistrées) |

**Domaines du menu**, adaptés de ta proposition indicative après l'audit (aucune rubrique créée en double) :

- 👥 **Joueurs** : Joueurs, Anti-bot, Bêta fermée.
- ⛏ **Jeu & minage** : Blocs, Améliorations, Pioche à charges, Reliques, Missions.
- 🏡 **Village & créatures** : 🏡 Mon village (Terrain & réglages · Bâtiments · Niveaux & forge · Journaux),
  🥚 Créatures (**🧪 Tests admin** · Incubation · Drop & éditions · Espèces & visuels · Incubateur & parrainage ·
  Journaux), 🎅 Monuments.
- 💰 **Économie & boutique** : Économie, Coffres & drops (déplacé ici), **🛒 Matériaux, runes & bombes**
  (🧱 Matériaux · 🔮 Runes · 💣 Bombes), Pass VIP.
- 🏆 **Compétition** : saisons, ligues, classement, points, boutique de cadeaux, concours, Duels PvP, Compagnies.
- 📰 **Contenu & visuels** : Actualités, Événements, Micro-bonus, Collections, Badges, Atelier d'icônes (la catégorie
  « Visuels », qui ne contenait qu'une rubrique, disparaît).
- ⚙ **Configuration & tests** : Configuration, Avant-premières (drapeaux et bacs à sable), Publicité.

Je n'ai pas fait de « Tableau de bord » séparé : il aurait ajouté une entrée de plus, ce que tu as écarté. Le rôle
« accès rapide » est tenu par quatre **pastilles d'accès rapide** en tête du menu (👤 Joueur, 📅 Fin de saison,
📰 Actualité, 🥚 Recette incubation), par le plan 🧭 et par la recherche (« opalisse », « runes », « parrainage »…).

**🧪 Tests admin (Créatures)** : trois encadrés bien séparés : 🟨 recette réelle de l'incubation (#157,
Opalisse), 🟨 recette de l'exploration (#158), 🟦 bac à sable (œuf de TEST synthétique). Les confirmations GO et
RESET sont inchangées.

**Incohérences d'affichage corrigées (textes seulement, aucune mécanique modifiée)** :

1. **Incubateur « soon » alors qu'il est constructible** : le catalogue du village affiche maintenant sous chaque
   statut « en jeu : active/soon ». Pour l'incubateur, il précise que c'est l'interrupteur de 🥚 Créatures → Incubateur
   & parrainage qui décide. Le statut saisi reste `soon` (la configuration n'est pas modifiée).
2. **« AUCUN plafond actif → génération refusée » (Monuments) contre #154** : le serveur refuse réellement l'image IA
   d'un monument sans plafond (garde-fou propre aux monuments, `cap_required`). Le texte le dit désormais
   précisément, en ajoutant que les autres images IA suivent #154. La page indique aussi ce que voient les joueurs :
   « 3/3 monuments avec stades illustrés », et par monument « En jeu : stades illustrés / image / pictogramme ».
3. **Runes** : l'ancien texte disait « gemmes, légendaires… jamais remplacés ». Il décrit maintenant la règle stricte
   du 17/12 : tout matériau est remplacé, gemmes et légendaires compris, ainsi que le bloc affiché s'il est intact ;
   jamais les coffres, les blocs festifs ni un bloc entamé. La description du drapeau `runes` dans Avant-premières est
   corrigée aussi.
4. **Bombes** : l'ancien texte disait « confirmation, bouton sous le bloc ». Il décrit maintenant l'appui maintenu de
   2 s sur 💣 (#151). Même correction dans la description du drapeau `bombs`.
5. Les renvois « 🎅 Monuments → … » dans les descriptions des drapeaux pointent vers les nouvelles rubriques. Le bouton
   de l'Atelier d'icônes « ← Retour » ramène à 🥚 Créatures → Espèces & visuels.

**Bug trouvé en passant et corrigé** (il existait avant #162) : depuis #82 (18/12), `companies-admin.js`
redéclarait une variable globale `_co` déjà déclarée par `admin.js`. Le navigateur rejetait donc tout le script et la
rubrique **🏆 Compagnies (duos) du panel restait vide en production**. Correction : renommage, plus un test qui
interdit toute déclaration globale en double entre les scripts du panel.

## 3. Fichiers modifiés

- `public/admin/index.html` : la section Monuments est scindée en `tab-monuments`, `tab-consumables`,
  `tab-village` et `tab-creatures` (blocs `data-sub`). Tous les identifiants d'origine sont conservés (vérifié par un
  test). S'y ajoutent l'aide repliée `adm-help`, la fiche `mon-dialog` et la zone `nav-quick`.
- `public/admin/admin.js` : registre `ADM_NAV_GROUPS`/`ADM_NAV` par domaines, sous-rubriques, chargements séparés
  (`loadVillageAdmin`, `loadCreaturesAdmin`, `loadConsumablesAdmin`), accordéon (`admNavSetGroup`), accès rapide
  (`pin` dans `ADM_NAV_ACTIONS`), 6 nouvelles actions, retour de l'atelier vers l'espèce.
- `public/admin/monuments-admin.js` : fiche dédiée Ajouter/Modifier, textes des images.
  `public/admin/village-admin.js` : état « en jeu ». `public/admin/companies-admin.js` : correctif `_co`.
  `public/admin/admin-ux.js` : aide « À quoi sert cet écran ? » des nouvelles rubriques. `public/admin/admin.css` :
  pastilles, aide repliée, champs jamais plus larges que l'écran.
- `server/village.js` : `adminView().catalogEffective` (lecture seule). `server/previews.js`, `runes.js`, `bombs.js`,
  `materialShop.js` : textes et commentaires uniquement.
- `docs/admin-navigation.md` : plan régénéré depuis le registre.
- Tests : `test/admin-domains-162.test.js` (nouveau, 9 tests), `test/admin-nav.test.js` et `test/reward-tables.test.js`
  (nouveaux groupes), `test/e2e/admin-domains-162.e2e.js` (nouveau), `test/e2e/admin-nav.e2e.js` (accordéon).

## 4. SHA, branche, procédure de test

- Branche `feature/162-admin-domaines`. SHA sur `develop` : **038d1b5 (fusion de 869e98d ; arbre identique à la branche testée)**.
- Tests automatiques : `npm test`. Parcours navigateur :
  `NODE_ENV=test ADMIN_SECRET=<secret de test> DB_FILE=test-162.sqlite PORT=3101 node server/index.js`, puis
  `PW=<playwright-core> BASE=http://127.0.0.1:3101 ADMIN=<secret> OUT=<dossier> node test/e2e/admin-domains-162.e2e.js`.

## 5. Vérifications

- **Tests locaux** : `npm test` complet **1830/1830** sur la branche (lancé sans le fichier de clé IA : `HOME` temporaire) et **1830/1830** sur la release 038d1b5 (après `npm ci`). GitHub Actions `develop` 038d1b5 : **success** (https://github.com/ReC82/Dig/actions/runs/51585070564) ; run `main` 038d1b5 : en cours au moment du rapport (https://github.com/ReC82/Dig/actions/runs/51587582669).
- **Parcours navigateur #162** (base de test, 320×700, 390×844, 1280×900) : **78/78 OK**, aucune erreur JS. Le
  parcours couvre : 7 catégories avec une seule ouverte ; recette de l'incubation en 1 clic (PC) ou 2 (smartphone), et
  en 3 interactions par le menu ; les 14 pages et sous-rubriques déplacées sans débordement horizontal, aide et
  journaux repliés ; fiche monument (ouverture, Échap, confirmation « non enregistrées », « continuer à modifier »).
  Il vérifie aussi, sur PC, que 10 boutons d'action déplacés répondent « succès » sans valeur changée et sans GO :
  barèmes des matériaux, runes et bombes, réglages et ligne du catalogue du village, incubation, recette,
  exploration, incubateur et parrainage, réexamen des parrainages. Enfin : état « en jeu » de l'incubateur, ancien lien
  `#monuments`, retour depuis l'atelier d'icônes, rubrique Compagnies de nouveau chargée.
- **Parcours de navigation #70 adapté** (`admin-nav.e2e.js`) : 39/39 OK. `admin-ux-76d.e2e.js` : 36/36 OK.
  `admin-layout.e2e.js` : OK.
- **Non vérifiés, sans lien avec #162** (problèmes des parcours eux-mêmes, antérieurs) : `admin-unsaved.e2e.js` exige
  une série de collection `saint_martin` absente d'une base neuve ; `admin-refresh.e2e.js` parcourt un bouton
  Rafraîchir situé dans la fiche anti-bot (`btn-sec-player-refresh`), hors rubrique.
- **Données des joueurs** : aucune migration, aucun réglage ni drapeau modifié, aucune écriture serveur nouvelle
  (`catalogEffective` est calculé en lecture). L'incubation en cours et le test d'éclosion #157 ne sont pas touchés.
- **Recette UX (U1–U12)** : tenu : actions et état visibles d'abord, aide repliée, pas de débordement à 320/390/PC,
  sous-navigation compacte en pastilles, formulaire dédié pour Ajouter/Modifier un monument, hiérarchie (synthèse →
  sous-rubrique). Partiel : les tableaux larges (catalogue du village, prix des matériaux) défilent horizontalement
  **dans leur cadre** sur smartphone ; ils ne sont pas tronqués et la page ne déborde pas. Non fait : saisie
  structurée des recettes (voir §9).

Captures avant / après (`docs/claude-reports/img/2026-12-24_ticket-162-*.jpg`) :

- Avant : `avant-pc-monuments` (page de 14,4 écrans, tronquée à 4 000 px), `avant-390-monuments`, `avant-pc-menu`.
- Après : `apres-pc-menu`, `apres-390-menu`, `apres-pc-creatures-tests`, `apres-390-creatures-tests`,
  `apres-320-creatures-tests`, `apres-pc-monuments`, `apres-pc-monument-fiche`, `apres-pc-village-batiments`,
  `apres-320-village-terrain`, `apres-pc-materiaux`, `apres-390-runes`.

## 6. Déploiement

- **SHA déployé : 038d1b5** (306d935 → 038d1b5, `npm ci` non nécessaire). Version servie : `/api/version` =
  `1.0.0+038d1b5` sur dig.lodygames.com et dig.lodylands.com (HTTP 200), panel servi avec les nouvelles rubriques.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261224-134402-pre-deploy-038d1b5.sqlite`.
- Copie de la base de production démarrée avec la release (port 3122) : santé OK, version 038d1b5, empreintes de
  `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant et après le
  démarrage ; copie supprimée.
- Après déploiement : `journalctl` sans erreur, `pragma quick_check` = ok. Empreintes comparées à la sauvegarde :
  `users`, `seasons` et `leagues` identiques ; un joueur jouait pendant le déploiement (sauvegarde 28188 → 28192, blocs
  manuels 172 → 174, profondeur 439 → 441). C'est une progression : aucune régression constatée.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 306d935` + `sudo systemctl restart dig` (aucune migration,
  aucun `npm ci` nécessaire).

**Test à faire par toi** (panel admin, PC puis smartphone) :

1. Ouvre `/admin/` : à gauche, 7 domaines, et seul « Compétition » est ouvert. Clique « Village & créatures » : il
   s'ouvre et ferme l'autre.
2. Clique la pastille **🥚 Recette incubation** : tu arrives sur 🥚 Créatures → 🧪 Tests admin, avec l'état de l'œuf
   Opalisse. Les encadrés 🟨 recette et 🟦 bac à sable sont distincts. Ne clique rien d'autre si l'éclosion est en
   cours : l'affichage seul ne change rien.
3. 🎅 Monuments : la page ne contient plus que les 3 Pères Noël. « ✎ Modifier » ouvre une fiche ; modifie un champ puis
   « Annuler » : une confirmation te propose de continuer.
4. 🏡 Mon village → Bâtiments : la ligne « incubateur » affiche « en jeu : active (piloté par 🥚 Créatures…) ».
5. 💰 Économie & boutique → 🛒 Matériaux, runes & bombes : trois pastilles, une par barème.
6. 🏆 Compagnies (duos) : la rubrique affiche de nouveau l'état du pilote (elle était vide).

Classement : **Après lancement** (confort de l'administration ; ne bloque pas le MVP joueur), sauf le correctif
Compagnies, qui rend une rubrique d'administration à nouveau utilisable.

## 7. Choix techniques faits seul

- 7 domaines au lieu des 8 proposés : aucun tableau de bord. « Visuels » est fondu dans « Contenu & visuels » (une seule
  rubrique). PvP et Compagnies passent dans Compétition, Coffres et VIP dans Économie, Avant-premières dans
  Configuration & tests. Chaque domaine contient de 3 à 9 rubriques.
- Accordéon sans mémoire locale : à chaque chargement, la catégorie ouverte est celle de la rubrique affichée.
  L'ancienne préférence « groupes fermés » est ignorée.
- Sous-rubriques avec `data-sub` dans la carte de chaque module (`vil-card`, `cre-card`) : la protection des saisies
  (#61) et les scripts existants restent inchangés, et une saisie faite dans une sous-rubrique est conservée en passant
  à une autre.
- Créatures : « 🧪 Tests admin » en première sous-rubrique (tâche du moment, #157). Le message et l'état restent
  visibles au-dessus de toutes les sous-rubriques.
- Liens directs conservés : `#monuments` fonctionne toujours. Nouveaux : `#creatures/tests`, `#village/catalog`,
  `#consumables/runes`, etc., et `#a/incubation-recipe`.

## 8. Décisions demandées au propriétaire

1. **Image IA des monuments** : le bouton « Générer UNE image IA » d'un monument exige toujours un plafond de dépense
   actif (garde-fou #132), plus strict que #154. Options : (a) garder ce garde-fou ; (b) l'aligner sur #154 (génération
   possible sans plafond, une image par clic). Recommandation : (b) seulement si tu veux de nouvelles images de
   monuments ; les stades illustrés suffisent aujourd'hui. Rien n'est changé sans ta réponse.

Sinon : aucune autre décision nécessaire.

## 9. Restant à réaliser (Après lancement)

- Recettes du village et espèces de créatures : saisie structurée (champs par matériau) avec JSON avancé facultatif.
  Aujourd'hui, ce sont du texte `coins=…; pierre=…` et un JSON contrôlé par le serveur.
- Appliquer le même découpage aux autres pages longues (Anti-bot, Saison en cours, Collections) lors de l'audit
  progressif (`docs/UX-MOBILE.md` §5).
- Les parcours `admin-unsaved.e2e.js` et `admin-refresh.e2e.js` sont à rendre indépendants des données (antérieur à #162).

## API IA

Aucun appel IA.

## Changelog joueur et Bientôt

Aucune entrée : changement du panel d'administration uniquement, aucun effet visible par les joueurs
(`Changelog-joueur: aucun (panel admin seulement)`). Pas d'annonce Bientôt (fonction admin). Aucun drapeau touché :
`beta-flags-audit.js` n'est pas concerné.

## Suivi (24/12, fin de session)

- GitHub Actions : `develop` 038d1b5 **success** (run 51585070564), `main` 038d1b5 **success** (run 51587582669), `develop` ae6e265 (rapport) **success** (run 51587692267).
- Nettoyage #138 :

  **Nettoyage fin de ticket #162** : 2 élément(s) supprimé(s) (30.2 Mo) · libre 23.75 Go → 23.77 Go · conservés 1 · échecs 0
  - supprimé : dossier de session /tmp/dig-session-162-psPZph (28.0 Mo)
  - supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-162/server/data/test-162.sqlite (2.3 Mo)
  - conservé : /home/ubuntu/dig-worktrees/ticket-162 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
  - puis worktree du ticket supprimé (`--remove-worktree`), branche `feature/162-admin-domaines` conservée.
