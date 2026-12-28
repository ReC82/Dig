# Ticket #180 — [P1][Forge] Spécialisations par niveau — recettes et pierres d'affinité (#183)

Lien : https://github.com/ReC82/Dig/issues/180 — session DIGORCH du 26/12/2026.

> **Mise à jour du 28/12, 17:20** : essai rapide du +1 dégât, ouvert à tous, déployé `d1634db`. Voir « Essai rapide du +1 dégât Pierre » en fin de rapport.
>
> **Mise à jour du 26/12, 13:55** : Sanctuaire, Forge v3 et paliers **ouverts à tous**, déployé `bbb9364`. Voir « Ouverture publique du 26/12/2026 » en fin de rapport.
>
> **Mise à jour du 26/12, 13:30** : amélioration de la Forge confirmée dans une fenêtre, déployée `e0ce865`. Voir « Fenêtre d'amélioration de la Forge » en fin de rapport.
>
> **Mise à jour du 26/12, 11:04** : Forge v3 testable en recette privée, déployée `be7273c`. Voir « Reprise du 26/12/2026 » en fin de rapport.

## 1. État réel

**Déployé en production (SHA 72ac8c0) — fonctionnalités livrées DÉSACTIVÉES, en attente de ta validation du barème**

Tout ce qui change le jeu est livré **désactivé** (le ticket l'impose : « pas de changement des barèmes réels avant
validation du propriétaire », « recette isolée et rapport avant activation publique », commentaire du 25/12 : « aucune
bascule publique de barème non validée »). En production rien ne change pour les joueurs, sauf une annonce dans l'onglet
🔜 Bientôt. Les deux bascules sont prêtes dans le panel : il te suffit de cliquer quand tu auras validé les chiffres.

## 2. Ce qui a été fait

| Demande | Réalisation |
|---|---|
| Auditer le barème actuel, la fréquence d'obtention, les usages concurrents | Simulateur `tools/balance/forge-180-sim.js` (catalogue publié, probabilités exactes, blocs manuels/h mesurés par le simulateur #52) ; tableaux en annexe A. Stocks réels agrégés en §5. |
| Coût du matériau cible très minoritaire, ajusté à la rareté, croissance modérée, fusion si la cible est déjà combustible/métal | Jeu **v2 directe réduite** (`server/forgeRecipes.js`) : Pierre niv. 1 = **10 pierres** au lieu de 150 ; cumul +5 = 150 (l'ancien niveau 1 seul). Pièces, fragments et durées **identiques à v1** (aucun rééquilibrage implicite). Rôles « combustible » (charbon), « métal » (fer) et « métal précieux » (or, niv. 3+) fusionnés avec la cible quand c'est le même matériau (une seule ligne, le maximum). |
| Réglage versionné, modifiable, sans bascule publique | Trois jeux nommés : `v1-136` (actif, reproduit à l'identique, vérifié par test), `v2-direct-180` (proposé), `v3-affinite-183` (cible finale, refusée tant que le Sanctuaire n'existe pas). Panel → Mon village → Niveaux et travaux → « Barèmes versionnés de la Forge » : comparaison par branche + bouton « Appliquer … à toutes les branches » (journalisé, version de barème +1). |
| Niveau du bâtiment Forge distinct du niveau de spécialisation | Table de niveaux du bâtiment `forge` (effet `tier`, 1…5) : niv. N ouvre les branches de rareté ≤ N (commun → légendaire, hiérarchie réelle du catalogue). Amélioration par le moteur commun des bâtiments (débit atomique, idempotent, travaux hors ligne). **Interrupteur propre** `forgeTiersMode` (off / pilot / on), **OFF**. |
| Branches existantes accessibles même si leur rareté a changé ; aucun droit acquis retiré | Pierre et Charbon (« historiques ») restent ouvertes dès le niveau 1 (Charbon est « peu commun » au catalogue). Une branche acquise (niveau > 0) reste visible, active et améliorable même si les paliers repassent OFF. |
| N'ajouter une branche que si le matériau est publié et compatible | Branches dérivées du catalogue **publié** : blocs actifs de catégorie roche/minerai/gemme, hors terre de surface, coffres et blocs festifs → 17 branches. Une table v2 inactive est créée une seule fois par nouvelle branche. |
| Affichage clair, pas de longue page | Écran Forge : « Forge niv. N · branches jusqu'à : Rareté », filtre par rareté (une ligne défilante sur mobile), cartes des branches ouvertes avec pastille de rareté, branches verrouillées regroupées en lignes compactes « 🔒 Forge niveau N » ; amélioration du bâtiment dans la section commune « Amélioration » (« Prochain niveau : 2 — ouvre les branches peu communes », recette, durée). |
| Bonus +1 additif manuel seulement | Inchangé : même moteur MicroBonus (`damage_flat`, source `{ forge }`), ni Auto-Dig ni pioche émoussée, borne antibot = plus fort bonus possédé. |
| Coordination #183 | v3 préparée en données (n pierres d'affinité au niveau n, 15 pour +5, plus aucun matériau brut cible) + hypothèse de recette de pierre ; aucune ressource créée, rien de #183 implémenté. |
| Bientôt (#121) | Annonce `forge-niveaux` « Ta Forge va monter en niveau » (FR/EN/NL/ES, image Forge existante). |

Fichiers : `server/forgeRecipes.js` (nouveau), `server/village.js`, `server/villageRoutes.js` (route admin
`POST /api/admin/village/forge-recipes`, code `forge_tier`), `public/js/village.js`, `public/css/village.css`,
`public/admin/village-admin.js`, `server/news.js`, `tools/balance/forge-180-sim.js`, `test/forge-tiers-180.test.js`,
`test/e2e/forge-tiers-180.e2e.js`, `test/village-forge-136.test.js` (assertion du panel adaptée aux nouvelles tables).

## 3. Les barèmes proposés (résumé)

### 3.1 Spécialisation — matériau cible par niveau (+1 … +5)

| Rareté | v1 actif | v2 proposée | v3 (#183) brut via pierres |
|---|---|---|---|
| Commun (Pierre, Grès) | 150 / 300 / 600 / 1 000 / 1 500 | 10 / 15 / 25 / 40 / 60 (cumul 150) | 5 par pierre → 75 |
| Peu commun (Charbon, Fer, Granite, Quartz, Obsidienne) | idem | 8 / 12 / 20 / 30 / 45 (cumul 115) | 4 par pierre → 60 |
| Rare (Or, Argent, Platine) | — | 5 / 8 / 12 / 18 / 25 (68) | 3 par pierre → 45 |
| Épique (Rubis, Saphir, Améthyste) | — | 3 / 5 / 8 / 12 / 16 (44) | 2 par pierre → 30 |
| Légendaire (Émeraude, Diamant, Fer météorique, Cristal ancien) | — | 2 / 3 / 4 / 6 / 8 (23) | 1 par pierre → 15 |

Autres ingrédients v2 par niveau : charbon 10/15/25/35/50, minerai de fer 5/8/12/18/25, or 0/0/2/4/6 (obsidienne retirée) ;
pièces 100 k / 300 k / 800 k / 2 M / 5 M, fragments 1…5, durées 4 h / 12 h / 1 j / 2 j / 4 j (= v1).
Exemple Pierre niv. 1 : v1 = 100 000 🪙, 1 🔮, 150 pierre, 30 charbon, 10 fer → v2 = 100 000 🪙, 1 🔮, **10 pierre, 10 charbon, 5 fer**, 4 h.

v3 (hypothèse pour #183, non contractuelle) : pierre d'affinité = 5/4/3/2/1 matériau cible selon la rareté + catalyseur
(2 charbon ; rare 3 charbon ; épique 1 quartz + 2 charbon ; légendaire 2 quartz), 30 min → 2 h ; niveau n = n pierres +
charbon 8/12/20/28/40 + fer 4/6/10/14/20, mêmes pièces, fragments 1/1/2/3/4, durées 4/10/20/40/80 h (les incantations
ajoutent leur temps).

### 3.2 Effet mesuré (heures de minage manuel pour réunir les matériaux d'une branche jusqu'à +5)

Pierre : v1 ≈ 224 h → v2 ≈ 26 h → v3 ≈ 20 h. Charbon : 371 h → 21 h → 11 h. Diamant (si v1 lui était appliqué) : 4 339 h → 49 h → 40 h.
Le blocage ne se déplace pas : sur Pierre v2, le poste le plus long devient le charbon (135 cumulés ≈ 11 h), contre 3 550 pierres (106 h) aujourd'hui.

### 3.3 Paliers du bâtiment Forge (proposition)

| Niveau | Ouvre | Recette | Durée |
|---|---|---|---|
| 1 | Commun (Grès) + Pierre/Charbon historiques | construction actuelle (10 000 🪙, 40 granite, 30 fer, 30 charbon) | — |
| 2 | Peu commun : Fer, Granite, Quartz, Obsidienne | 250 000 🪙, 1 🔮, 40 granite, 20 fer, 20 charbon | 6 h |
| 3 | Rare : Or, Argent, Platine | 750 000 🪙, 2 🔮, 60 granite, 30 fer, 10 or | 12 h |
| 4 | Épique : Rubis, Saphir, Améthyste | 2 000 000 🪙, 3 🔮, 40 fer, 20 or, 10 quartz | 1 j |
| 5 | Légendaire : Émeraude, Diamant, Fer météorique, Cristal ancien | 5 000 000 🪙, 4 🔮, 30 or, 15 argent, 20 obsidienne | 2 j |

Toutes les ressources sont déjà minables (rien de la fonte #181 ni de l'atelier #182). Le quartz (≥ 150 m) n'est exigé qu'au niveau 4, l'argent/obsidienne (≥ 200–260 m) au niveau 5.

## 4. SHA, branche et procédure de test

- Branche `feature/180-forge-specialisations`, commit `a0199e6`. SHA sur `develop` : `72ac8c0` (merge --no-ff, arbre identique à la branche).
- Tests : `node --test test/forge-tiers-180.test.js` (6 tests : données v1/v2/v3, branches dérivées du catalogue, paliers
  OFF = comportement #136, paliers ON avec verrouillage/déblocage/refus sans débit, pilote et mode distinct, jeux de recettes
  appliqués sans toucher acquis ni travaux) ; e2e `test/e2e/forge-tiers-180.e2e.js` (serveur de test).
- Simulation : `node tools/balance/forge-180-sim.js`.

## 5. Vérifications, limites, données joueurs

- Tests locaux : `node scripts/validate.js` profil CRITIQUE : **1996/1996 verts**, 266/266 fichiers, 13 min 51 s, HOME isolé (preuve arbre `9d2585b3cd03`, réutilisée telle quelle pour develop et la release). GitHub Actions develop `72ac8c0` : **success** (https://github.com/ReC82/Dig/actions/runs/51873458631) ; run de `main` (https://github.com/ReC82/Dig/actions/runs/51873858099) en file au moment du rapport.
- Parcours Chromium (serveur de test, base jetable) : `forge-tiers-180.e2e.js` **50/50** en 320×640, 390×844 et 1280×900
  (ligne de palier, filtre, 3 cartes ouvertes, 4 lignes verrouillées, granite refusé `forge_tier`, amélioration du bâtiment
  lancée depuis l'écran, déblocage après travaux, filtre « Peu commun », aucun défilement horizontal, aucune erreur JS) ;
  non-régression `village-screens-136.e2e.js` **48/48**.
- Production au 26/12 (copie, agrégats) : 1 Forge construite, **aucune branche de forge acquise**, aucun travail de forge en
  cours ; 3 comptes seulement ont des matériaux (pierre ≈ 100 au total, charbon ≈ 190). Gains sur 7 jours, tous joueurs :
  180 pierre, 71 charbon, 44 fer — d'où l'impossibilité pratique du niveau 1 actuel (150 pierres).
- Données joueurs : migration en ajout seul (colonne `village_settings.forge_tiers_mode`, défaut `off`) + lignes de
  réglages `village_levels` (table du bâtiment `forge` et 15 tables des nouvelles branches, inactives). Aucun compte, stock,
  niveau, travail, classement, prix boutique, PV ou bonus de monument modifié. Pierre/Charbon gardent leur barème v1.
- Limites : heures de minage = borne haute (somme par matériau) ; pièces non simulées (inchangées, base demandée) ; aucun
  nouveau visuel (la Forge #136 est réutilisée, matériaux = icônes du catalogue) ; « pilot » utilise la liste de comptes
  pilotes existante du village (niveaux) — en pilote, les débits et bonus sont réels.

## 6. Déploiement

- SHA déployé : **`72ac8c0`** (26/12 01:54 Bruxelles), version servie `1.0.0+72ac8c0` sur dig.lodygames.com et dig.lodylands.com (200).
- Avant : copie de la base de production démarrée avec la release (port 3122) : santé + version OK, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `village_tracks`, `village_buildings`, `inventory_stock`, `village_catalog` **identiques** ; ajoutés seulement : colonne `forge_tiers_mode = off`, table de niveaux du bâtiment Forge et 15 tables de nouvelles branches (inactives) ; Pierre garde 150 pierres (v1) ; annonce Bientôt publiée. Copie supprimée.
- `scripts/deploy.sh` (de la release) : sauvegarde vérifiée `~/backups/dig/dig-20261226-015441-pre-deploy-72ac8c0.sqlite`, santé et version OK.
- Après : `quick_check` ok, journal sans erreur, `users`/`user_saves`/`season_rankings`/`player_click_tracking`/`inventory_stock` identiques octet pour octet à la sauvegarde pré-déploiement ; `forge_tiers_mode = off`, 0 branche de forge acquise.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 5c8f798` + redémarrage (colonne/lignes ajoutées ignorées par l'ancien code ; l'annonce Bientôt s'archive depuis le panel).

**Test fonctionnel à faire par le propriétaire (10 min)**
1. En jeu, 🔔 → 🔜 Bientôt : l'annonce « Ta Forge va monter en niveau » (image de la Forge) est visible. La Forge, elle, est inchangée (Pierre et Charbon, barème actuel).
2. Pour essayer les paliers sur ton compte seulement : panel → 🏡 Mon village → Niveaux et travaux → comptes pilotes = ton pseudo ; table `forge (forge)` → mode `pilot` → Enregistrer. Dans le jeu, l'écran de ta Forge affiche « Forge niv. 1 · branches jusqu'à : Commun », le filtre par rareté, Pierre/Charbon/Grès ouverts, les autres branches « 🔒 Forge niveau 2…5 », et en bas « Prochain niveau : 2 — ouvre les branches peu communes » (250 000 🪙… vraies ressources). Remets `off` si tu ne valides pas.
3. Pour comparer les barèmes : même écran du panel → « Barèmes versionnés de la Forge » (tableau v1 / v2 / v3 par branche). **Ne clique « Appliquer v2-direct-180 » qu'après validation** : les prochaines améliorations de tous les joueurs suivront alors le nouveau barème (les travaux déjà payés se terminent normalement, rien n'est refacturé).

Classement : **Après lancement** (amélioration de progression, non bloquante pour le MVP).

## 7. Choix techniques faits seul

- **Tout OFF** malgré la politique bêta #139 : le ticket (25/12, postérieur) l'exige explicitement, et c'est un barème économique.
- **Deux interrupteurs indépendants** : `levels_mode` de la Forge reste celui des branches (#136, ON) ; les paliers ont leur propre réglage, pour ne jamais rouvrir/fermer les branches existantes par erreur. Le panel route le mode de la table `forge` vers les paliers.
- **Branches = catalogue publié** (pas de liste figée) ; terre de surface exclue (atténuée en profondeur, sans intérêt), coffres et festifs exclus.
- **Pierre/Charbon historiques** ouverts au niveau 1 ; leur pastille montre la rareté réelle (Charbon = peu commun).
- **v2 garde pièces/fragments/durées de v1** et **le même barème pour toutes les branches d'une rareté** (seule la cible varie) ; la difficulté par rareté passe par les paliers du bâtiment.
- **Fusion des rôles = maximum** (jamais une addition) : branche Charbon = une seule ligne charbon (max cible/combustible).
- Catalyseur v3 = charbon/quartz plutôt que l'argile (l'argile devient très rare sous 22 m : elle aurait déplacé le blocage).
- Changelog joueur : aucun (rien d'actif) — ligne `Changelog-joueur: aucun (…)` dans le commit ; l'annonce Bientôt sera archivée par l'entrée du changelog (`replacesSoon: "forge-niveaux"`) à l'activation.

## 8. Décisions demandées au propriétaire

1. **Barème de spécialisation** : appliquer **v2** tel quel (recommandé, transitoire en attendant #183), l'ajuster (ex. Pierre niv. 1 = 10 confirmé ?), ou attendre directement v3 ?
2. **Paliers du bâtiment** : valider les 5 niveaux du §3.3 (recommandé) et l'ouverture **pour tous** (`forgeTiersMode = on`) ; ou d'abord `pilot` pour toi.
3. **Branches** : 17 branches (roches, minerais, gemmes) — OK, ou exclure certaines gemmes (Rubis/Émeraude apparaissent dès 35–70 m) ?
4. **v3 (#183)** : l'hypothèse de pierre d'affinité (5/4/3/2/1 cible + catalyseur, 30 min → 2 h) peut servir de base au ticket #183 ? (sans engagement)

## 9. Reste à réaliser

- Après décision : appliquer v2 (bouton du panel) et ouvrir les paliers ; entrée de changelog avec `replacesSoon: "forge-niveaux"`.
- #183 (Sanctuaire, pierres d'affinité) puis bascule v3 coordonnée ; #181 (fonte) éventuellement dans les recettes ensuite.
- Visuels de niveaux de la Forge (facultatifs, l'image #136 sert pour tous les niveaux).

## API IA

Aucun appel IA (image Forge #136 et icônes du catalogue réutilisées).

## Recette UX

U1–U3 (essentiel visible, hiérarchie) : tenus — palier et filtre au-dessus des cartes, verrous compacts. U4 (densité mobile) :
filtre sur une ligne défilante à 320/390 px, aucun débordement horizontal. U5 (actions visibles) : bouton d'amélioration du
bâtiment dans la section commune. U6 (pas de long texte) : aucune explication ajoutée. U13 (visuels) : rien de nouveau à
illustrer (Forge existante, icônes de matériaux) — pas de placeholder. U14 (animation) : réutilise la barre de travaux
existante ; aucune nouvelle animation (pas de nouvel événement visuel). Captures 320/390/PC revues (dossier de session, non commitées).

## Annexe A — sortie du simulateur

### Forge #180 — audit chiffré des recettes de spécialisation et des paliers du bâtiment

Catalogue publié (22 blocs actifs), probabilités exactes, 1 bloc manuel validé = 1 unité, blocs manuels/h mesurés (5 h simulées par profil, pioche à charges de production).

#### 1. Profils de jeu

| Profil | Profondeur | Blocs manuels / h |
|---|---|---|
| Début — 30 m, pioche 3, 4 clics/s | 30 m | 96 |
| Capture 02/11 — 122 m, pioche 8 (+4 Œil), Chance 5, Sac 6, Auto-Dig 4, 4 clics/s | 122 m | 116 |
| Milieu — 300 m, pioche 12, Chance 8, Sac 9, Auto-Dig 6, 5 clics/s | 300 m | 80 |
| Avancé — 800 m, tout au max, reliques 3, 6 clics/s | 800 m | 63 |

#### 2. Branches, rareté et fréquence réelle d'obtention (unités / heure de minage manuel)

| Branche | Rareté → palier | Dès | 30 m | 122 m | 300 m | 800 m | Meilleur profil |
|---|---|---|---|---|---|---|---|
| pierre (historique) | commun → 1 (historique) | 5 m | 31,3 | 33,3 | 18,5 | 12,7 | 122 m (33,3/h) |
| charbon (historique) | peu-commun → 1 (historique) | 8 m | 11,5 | 12,2 | 6,8 | 4,7 | 122 m (12,2/h) |
| gres | commun → 1 | 12 m | 20,9 | 22,2 | 12,3 | 8,5 | 122 m (22,2/h) |
| minerai_fer | peu-commun → 2 | 20 m | 7,8 | 8,3 | 4,6 | 3,2 | 122 m (8,3/h) |
| granite | peu-commun → 2 | 25 m | 14,6 | 15,6 | 8,6 | 5,9 | 122 m (15,6/h) |
| quartz | peu-commun → 2 | 150 m | 0 | 0 | 4,3 | 3 | 300 m (4,3/h) |
| obsidienne | peu-commun → 2 | 200 m | 0 | 0 | 4,9 | 3,4 | 300 m (4,9/h) |
| minerai_or | rare → 3 | 40 m | 0 | 6,7 | 4,4 | 3,7 | 122 m (6,7/h) |
| minerai_argent | rare → 3 | 260 m | 0 | 0 | 3,9 | 3,3 | 300 m (3,9/h) |
| minerai_platine | rare → 3 | 420 m | 0 | 0 | 0 | 2,3 | 800 m (2,3/h) |
| rubis | epique → 4 | 35 m | 0 | 3,3 | 2,2 | 1,9 | 122 m (3,3/h) |
| saphir | epique → 4 | 330 m | 0 | 0 | 0 | 1,2 | 800 m (1,2/h) |
| amethyste | epique → 4 | 520 m | 0 | 0 | 0 | 0,9 | 800 m (0,9/h) |
| emeraude | legendaire → 5 | 70 m | 0 | 1,7 | 1,1 | 0,9 | 122 m (1,7/h) |
| diamant | legendaire → 5 | 120 m | 0 | 0,8 | 0,6 | 0,5 | 122 m (0,8/h) |
| fer_meteorique | legendaire → 5 | 650 m | 0 | 0 | 0 | 0,5 | 800 m (0,5/h) |
| cristal_ancien | legendaire → 5 | 800 m | 0 | 0 | 0 | 0,3 | 800 m (0,3/h) |

#### 3. Matériau CIBLE par branche — niveau 1 et cumul +5 (heures de minage manuel au meilleur profil)

v1 = barème actif (#136, appliqué aujourd'hui aux seules branches Pierre/Charbon) ; v2 = proposition directe (#180) ; v3 = pierres d'affinité (#183, hypothèse : brut cible contenu dans les 15 pierres).

| Branche | v1 niv. 1 | v1 cumul +5 | v2 niv. 1 | v2 cumul +5 | v3 brut niv. 1 | v3 brut cumul +5 | Fusion v2 |
|---|---|---|---|---|---|---|---|
| pierre | 150 (4,5 h) | 3 550 (106,5 h) | 10 (18 min) | 150 (4,5 h) | 5 (9 min) | 75 (2,2 h) | — |
| charbon | 150 (12,3 h) | 3 550 (290,4 h) | 10 (49 min) | 135 (11 h) | 4 (20 min) | 60 (4,9 h) | cible = fuel |
| gres | 150 (6,7 h) | 3 550 (159,7 h) | 10 (27 min) | 150 (6,7 h) | 5 (13 min) | 75 (3,4 h) | — |
| minerai_fer | 160 (19,2 h) | 3 885 (466 h) | 8 (58 min) | 115 (13,8 h) | 4 (29 min) | 60 (7,2 h) | cible = metal |
| granite | 150 (9,6 h) | 3 550 (228,1 h) | 8 (31 min) | 115 (7,4 h) | 4 (15 min) | 60 (3,9 h) | — |
| quartz | 150 (34,7 h) | 3 550 (821,7 h) | 8 (1,9 h) | 115 (26,6 h) | 4 (56 min) | 60 (13,9 h) | — |
| obsidienne | 150 (30,4 h) | 3 570 (723,1 h) | 8 (1,6 h) | 115 (23,3 h) | 4 (49 min) | 60 (12,2 h) | — |
| minerai_or | 150 (22,5 h) | 3 650 (547,3 h) | 5 (45 min) | 68 (10,2 h) | 3 (27 min) | 45 (6,7 h) | cible = precious |
| minerai_argent | 150 (38,6 h) | 3 550 (913 h) | 5 (1,3 h) | 68 (17,5 h) | 3 (46 min) | 45 (11,6 h) | — |
| minerai_platine | 150 (64,5 h) | 3 550 (1 526,4 h) | 5 (2,1 h) | 68 (29,2 h) | 3 (1,3 h) | 45 (19,3 h) | — |
| rubis | 150 (45 h) | 3 550 (1 064,6 h) | 3 (54 min) | 44 (13,2 h) | 2 (36 min) | 30 (9 h) | — |
| saphir | 150 (129 h) | 3 550 (3 052,7 h) | 3 (2,6 h) | 44 (37,8 h) | 2 (1,7 h) | 30 (25,8 h) | — |
| amethyste | 150 (161,2 h) | 3 550 (3 815,9 h) | 3 (3,2 h) | 44 (47,3 h) | 2 (2,1 h) | 30 (32,2 h) | — |
| emeraude | 150 (90 h) | 3 550 (2 129,3 h) | 2 (1,2 h) | 23 (13,8 h) | 1 (36 min) | 15 (9 h) | — |
| diamant | 150 (179,9 h) | 3 550 (4 258,6 h) | 2 (2,4 h) | 23 (27,6 h) | 1 (1,2 h) | 15 (18 h) | — |
| fer_meteorique | 150 (322,5 h) | 3 550 (7 631,8 h) | 2 (4,3 h) | 23 (49,4 h) | 1 (2,1 h) | 15 (32,2 h) | — |
| cristal_ancien | 150 (537,4 h) | 3 550 (12 719,6 h) | 2 (7,2 h) | 23 (82,4 h) | 1 (3,6 h) | 15 (53,7 h) | — |

#### 4. Recette complète cumulée +5 (tous matériaux, pièces, fragments, attente)

Heures = somme des heures de minage manuel nécessaires pour CHAQUE matériau de la recette, au meilleur profil de ce matériau (borne haute : en pratique plusieurs matériaux tombent pendant la même heure). Attente = travaux de forge (+ incantations en v3, une à la fois).

| Branche | v1 matériaux | v2 matériaux | v3 matériaux | Pièces v1 = v2 | Pièces v3 | Fragments v1/v2/v3 | Attente v1 = v2 | Attente v3 |
|---|---|---|---|---|---|---|---|---|
| pierre | 223,8 h | 25,5 h | 20 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,7 j |
| charbon | 370,9 h | 21 h | 11,4 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,9 j |
| gres | 240,2 h | 27,7 h | 21,1 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,7 j |
| minerai_fer | 506,4 h | 26,6 h | 18,5 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,9 j |
| granite | 308,7 h | 28,4 h | 21,6 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,9 j |
| quartz | 902,3 h | 47,6 h | 31,7 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,9 j |
| obsidienne | 799,5 h | 44,3 h | 29,9 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 6,9 j |
| minerai_or | 612,8 h | 29,4 h | 25,7 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7 j |
| minerai_argent | 993,6 h | 38,5 h | 30,6 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7 j |
| minerai_platine | 1 606,9 h | 50,2 h | 38,3 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7 j |
| rubis | 1 145,2 h | 34,2 h | 30,2 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,4 j |
| saphir | 3 133,2 h | 58,8 h | 47 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,4 j |
| amethyste | 3 896,4 h | 68,3 h | 53,5 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,4 j |
| emeraude | 2 209,8 h | 34,8 h | 31,3 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,7 j |
| diamant | 4 339,1 h | 48,6 h | 40,2 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,7 j |
| fer_meteorique | 7 712,3 h | 70,4 h | 54,5 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,7 j |
| cristal_ancien | 12 800,2 h | 103,4 h | 76 h | 8 200 000 | 8 200 000 | 15/15/11 | 7,7 j | 7,7 j |

#### 5. Détail par niveau — branche Pierre

| Niveau | Effet | v1 (actif) | v2 (proposé) | v3 (#183) | Durée v1 = v2 | Durée v3 (+ incantations) |
|---|---|---|---|---|---|---|
| 1 | +1 | 100 000 🪙, 1 🔮, 150 pierre, 30 charbon, 10 minerai_fer | 100 000 🪙, 1 🔮, 10 pierre, 10 charbon, 5 minerai_fer | 100 000 🪙, 1 🔮, 1 affinite_pierre, 8 charbon, 4 minerai_fer | 4 h | 4 h + 0,5 h |
| 2 | +2 | 300 000 🪙, 2 🔮, 300 pierre, 60 charbon, 25 minerai_fer | 300 000 🪙, 2 🔮, 15 pierre, 15 charbon, 8 minerai_fer | 300 000 🪙, 1 🔮, 2 affinite_pierre, 12 charbon, 6 minerai_fer | 12 h | 10 h + 1 h |
| 3 | +3 | 800 000 🪙, 3 🔮, 600 pierre, 120 charbon, 50 minerai_fer, 10 minerai_or | 800 000 🪙, 3 🔮, 25 pierre, 25 charbon, 12 minerai_fer, 2 minerai_or | 800 000 🪙, 2 🔮, 3 affinite_pierre, 20 charbon, 10 minerai_fer | 1 j | 20 h + 1,5 h |
| 4 | +4 | 2 000 000 🪙, 4 🔮, 1000 pierre, 200 charbon, 100 minerai_fer, 30 minerai_or | 2 000 000 🪙, 4 🔮, 40 pierre, 35 charbon, 18 minerai_fer, 4 minerai_or | 2 000 000 🪙, 3 🔮, 4 affinite_pierre, 28 charbon, 14 minerai_fer | 2 j | 1,7 j + 2 h |
| 5 | +5 | 5 000 000 🪙, 5 🔮, 1500 pierre, 300 charbon, 150 minerai_fer, 60 minerai_or, 20 obsidienne | 5 000 000 🪙, 5 🔮, 60 pierre, 50 charbon, 25 minerai_fer, 6 minerai_or | 5 000 000 🪙, 4 🔮, 5 affinite_pierre, 40 charbon, 20 minerai_fer | 4 j | 3,3 j + 2,5 h |

Pierre d'affinité rocheuse (hypothèse #183) : 5 pierre + 2 charbon, 0,5 h ; 15 pierres pour +5.

#### 6. Paliers du bâtiment Forge (proposition)

| Niveau | Ouvre | Recette | Durée | Minage des matériaux |
|---|---|---|---|---|
| 1 | commun + Pierre/Charbon (historiques) : gres | construction (catalogue) | — | — |
| 2 | peu-commun : minerai_fer, granite, quartz, obsidienne | 250 000 🪙, 1 🔮, 40 granite, 20 minerai_fer, 20 charbon | 6 h | 6,6 h |
| 3 | rare : minerai_or, minerai_argent, minerai_platine | 750 000 🪙, 2 🔮, 60 granite, 30 minerai_fer, 10 minerai_or | 12 h | 9 h |
| 4 | epique : rubis, saphir, amethyste | 2 000 000 🪙, 3 🔮, 40 minerai_fer, 20 minerai_or, 10 quartz | 1 j | 10,1 h |
| 5 | legendaire : emeraude, diamant, fer_meteorique, cristal_ancien | 5 000 000 🪙, 4 🔮, 30 minerai_or, 15 minerai_argent, 20 obsidienne | 2 j | 12,4 h |

#### 7. Usages concurrents des matériaux (village)

| Matériau | Recettes du village |
|---|---|
| argile | champ 5 |
| charbon | atelier 10 · forge 30 · incubateur_evenement 10 · terrain 10 |
| granite | maison 30 · atelier 25 · forge 40 · maison niv. 2 40 · extension (×1,5/rang) 15 |
| gres | entrepot 20 · terrain 25 · extension (×1,5/rang) 20 |
| minerai_fer | maison 15 · entrepot 5 · atelier 5 · forge 30 · maison niv. 2 20 |
| obsidienne | incubateur 10 |
| pierre | maison 60 · entrepot 30 · fontaine 20 · incubateur_evenement 20 · maison niv. 2 60 · terrain 40 · extension (×1,5/rang) 40 |
| quartz | fontaine 2 · incubateur 10 |
| terre_meuble | champ 10 |

Autres usages : monuments communautaires (#132, contributions volontaires), revente (#134, plafond 50 000 🪙/jour), incubateur (charbon, #157/#168).

#### 8. Effet d'un bonus additif +L sur le matériau de la branche

| Dégâts de base par coup | +1 | +2 | +3 | +4 | +5 |
|---|---|---|---|---|---|
| 3 | +33 % | +67 % | +100 % | +133 % | +167 % |
| 8 | +13 % | +25 % | +38 % | +50 % | +63 % |
| 15 | +7 % | +13 % | +20 % | +27 % | +33 % |
| 30 | +3 % | +7 % | +10 % | +13 % | +17 % |

Le bonus est manuel seulement, jamais sur l'Auto-Dig ni sur un coup émoussé (règle #136 inchangée) : il aide surtout les petites pioches.

---

# Reprise du 26/12/2026 — Forge v3 testable en recette privée

## R1. État réel

**Déployé en production (SHA be7273c) — en attente de ta recette.** Visible par le compte `lody` seulement. Les autres joueurs gardent
l'ancien barème (150 pierres au niveau 1). Le barème v3 n'est pas activé et aucune v2 n'a été appliquée.

Demande : ton retour du 26/12 (https://github.com/ReC82/Dig/issues/180#issuecomment-8089570284).

## R2. Ce qui change dans le jeu (compte `lody`)

La Forge s'ouvre sur un nouvel onglet **🧪 Recette**. L'ancien onglet « Pioche » s'appelle **⛏️ Réel** pour ce compte et n'a pas changé.

- Le niveau n demande n pierres d'affinité du matériau, prises dans le stock de test du Sanctuaire, plus du charbon et du minerai de fer de test.
- Déroulé : confirmer, attendre, récupérer. Le niveau de test monte alors et l'écran affiche l'aperçu du bonus, marqué « non appliqué ».
- Les pièces, les fragments et la durée prévus en vrai sont affichés, jamais débités.
- La Forge de test a ses 5 paliers, gratuits, qui ouvrent les 17 matériaux par rareté.
- S'il manque des pierres, un bouton mène au Sanctuaire. « Compléter mes matériaux de test » redonne des ingrédients, jamais de pierres d'affinité.
- Ta pierre d'affinité actuelle est conservée.

| Niveau (Pierre) | Pierres d'affinité | Charbon + fer de test | Attente en recette | Prévu en vrai, non débité |
|---|---|---|---|---|
| +1 | 1 | 8 + 4 | 4 min | 100 000 🪙, 1 🔮, 4 h |
| +2 | 2 | 12 + 6 | 10 min | 300 000 🪙, 1 🔮, 10 h |
| +3 | 3 | 20 + 10 | 20 min | 800 000 🪙, 2 🔮, 20 h |
| +4 | 4 | 28 + 14 | 40 min | 2 000 000 🪙, 3 🔮, 40 h |
| +5 | 5 | 40 + 20 | 1 h 20 | 5 000 000 🪙, 4 🔮, 80 h |

Paliers de la Forge de test : 6, 12, 24 et 48 min.

## R3. Isolation du réel

- Niveaux et travaux de test sont dans une table à part (`forge_trials`). Le calcul des dégâts et le contrôle antibot ne la lisent pas.
- Les débits ne visent que le stock de test. Aucune action de l'onglet Recette ne touche aux pièces, fragments, matériaux, travaux ou niveaux réels.
- Tout autre compte reçoit une réponse 404, sans indice.
- Si le Sanctuaire passe en public ou sur OFF, l'onglet se ferme. Rien ne passe dans le réel.

Fichiers : `server/forgeTrial.js` (nouveau), `server/lithomancy.js`, `server/village.js`, `server/villageRoutes.js`, `server/previews.js` (description),
`public/js/village.js`, `public/css/village.css`, `test/forge-trial-180.test.js`, `test/e2e/forge-trial-180.e2e.js`.

## R4. Test à faire en jeu (environ 10 min, dont 4 min puis 10 min d'attente)

1. Ctrl+F5 → 🏡 Mon village → Forge. Attendu : onglet « 🧪 Recette », Pierre, « Pierre d'affinité (Pierre) 1 / 1 ».
2. « Forger le niveau 1 » → Confirmer. Attendu : ta pierre d'affinité passe à 0, attente de 4 min.
3. Quitter, revenir après 4 min : pastille 🧪 sur la Forge, puis « Récupérer le niveau 1 ». Attendu : niveau de test 1 / 5 et aperçu « +1 … non appliqué ».
4. Le niveau 2 demande 2 pierres : « Aller au Sanctuaire », en lancer 2 (1 min), les récupérer, revenir et forger (10 min).
5. « Améliorer au niveau 2 » en bas de l'écran (6 min). Attendu : fer, granite, quartz et obsidienne s'ouvrent.
6. Onglet « ⛏️ Réel » : toujours 150 pierres, niveau 0, stock réel et monnaies inchangés.

Tout remettre à zéro (facultatif) : panel → 🧪 Avant-premières → `lithomancy` → Réinitialiser. Cela efface aussi le Sanctuaire et le stock de test.

## R5. Vérifications

- Suite locale : profil CRITIQUE, 278/278 fichiers, **2127/2127 verts** en 14 min 24 s (arbre `c89bc1a13519`). Preuve réutilisée pour develop et la release, au contenu identique.
- GitHub Actions : branche `caa8684` success (https://github.com/ReC82/Dig/actions/runs/51930280287) ; develop `be7273c` success (https://github.com/ReC82/Dig/actions/runs/51931836677) ; main `be7273c` success (https://github.com/ReC82/Dig/actions/runs/51932080597).
- Version servie : `1.0.0+be7273c` sur les deux domaines.
- `test/forge-trial-180.test.js`, 7 tests : accès, chemin 1 → 5, 15 pierres consommées au total, rejeu, refus sans débit, paliers, persistance, OFF,
  ouverture publique, réinitialisation, isolation du réel.
- Parcours Chromium 45/45 (320, 390, PC ; FR/EN/NL/ES) : départ avec 1 pierre d'affinité de test et 17 pierres réelles, double clic, rechargement,
  chemin 1 → 2 en passant par le Sanctuaire, second compte sans aucune trace.
- Copie de la base : démarrage sain, empreintes des 14 tables contrôlées identiques. Sur une copie de la sauvegarde, le compte `lody` voit « 1 pierre d'affinité, stock 1 » ; un lancement consomme cette pierre de test et laisse sauvegarde, inventaire, niveaux et bonus réels identiques ; un autre compte ne reçoit rien.
- **Non fait** : essai sur un vrai téléphone ; attente réelle des durées (l'heure est avancée dans la base de test).

## R6. Déploiement

- `1613d34` → `be7273c` le 26/12 à 11:04 (UTC de la machine 10:04), par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-110409-pre-deploy-be7273c.sqlite`.
- Après : 200 sur les deux domaines, `quick_check` ok, aucune erreur au journal, tables contrôlées identiques à la sauvegarde.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 1613d34` puis `sudo systemctl restart dig` (la table ajoutée est ignorée).

- Données des joueurs : une table ajoutée (`forge_trials`), aucune ligne existante modifiée.
- Drapeaux : aucun changement (`lithomancy` reste `private` [`lody`], `forge_tiers_mode` reste `off`).
- Changelog joueur : aucun (recette privée). Bientôt : l'annonce `forge-niveaux` reste, rien n'est ouvert au public.
- Classement : **Après lancement**.

## R7. Choix techniques

- **Accès lié au drapeau du Sanctuaire** : un seul interrupteur, donc pas de Forge v3 de recette sans pierres de recette.
- **Même accélération que le Sanctuaire (×60)**, réglable au même endroit.
- **Onglet Recette ouvert par défaut** pour ce compte, sauf si des lingots de test attendent dans la Fonte.
- **Récupération volontaire** du niveau, comme au Sanctuaire ; les paliers du bâtiment se terminent seuls.
- **Bouton « Compléter »** dans le jeu, pour que tu n'aies rien à faire dans le panel.

## R8. Décisions à prendre après ta recette

1. Valides-tu les coûts et durées v3 ci-dessus ? Recommandation : oui si le rythme te convient en jeu.
2. Valides-tu les 5 paliers de la Forge (§3.3) ? Recommandation : oui.
3. Ouvrir ensemble Sanctuaire, Forge v3 et paliers à tous ? Recommandation : oui, le même jour, sans passer par la v2.

## R9. Reste à réaliser

Après ton GO conjoint #180/#183 : réinitialiser la recette, ouvrir le Sanctuaire, appliquer v3, ouvrir les paliers, puis publier l'entrée de changelog.

## API IA

Aucun appel : les visuels des pierres (#183) et de la Forge (#136) sont réutilisés. Cinq pierres gardent leur image provisoire, suivie dans #183.

## Recette UX

Captures 320 / 390 / PC relues. Tenus : coût et action visibles sans défiler à 390 px et sur PC, texte court, règles derrière ⓘ, verrous repliés, aucun
débordement, animation courte à la récupération et mouvement réduit respecté (U14). À 320 px, le bouton « Forger » demande un court défilement.
U13 partiel : les 5 images provisoires de #183.

## Nettoyage

Worktree de release, bases de test et copies de la base supprimés. Dossier de session et worktree du ticket : `storage-hygiene.js end-ticket 180`, bilan dans le commentaire du ticket.

# Fenêtre d'amélioration de la Forge — 26/12/2026, 13:30

## F1. État réel

**Déployé en production (SHA e0ce865) — en attente de ta recette.** Visible par le compte `lody` seulement. Aucun barème, drapeau ni accès public n'a changé.

Demandes : tes retours du 26/12 sur la confirmation (https://github.com/ReC82/Dig/issues/180#issuecomment-8091092824) et sur le badge de niveau (https://github.com/ReC82/Dig/issues/180#issuecomment-8091349943).
Déjà validés par toi, à ne pas refaire : niveau 1 de la spécialisation Pierre, Forge de test niveau 2, ouverture des matériaux peu communs.

## F2. Ce qui change

- **Fenêtre de confirmation** : « Améliorer la Forge au niveau N » s'ouvre par-dessus l'écran, qui ne bouge plus. Elle montre ce que le niveau débloque, les coûts, les durées, puis Annuler et Confirmer.
- **Coûts en lignes**, comme pour les spécialisations : pictogramme, possédé / nécessaire, vert ou rouge. La section du bâtiment et la fenêtre utilisent le même affichage.
- **En recette** : les quantités possédées sont celles de ton vrai stock. Une ligne rouge n'empêche pas l'essai, et l'écran dit « Essai gratuit : rien n'est débité ». La durée de test et la durée réelle sont séparées.
- **Badges** : « 🧪 Test : niv. 2 » et « Réel : niv. 1 » sur l'image dans l'onglet Recette ; l'onglet Réel garde « Niv. 1 ».
- **Fermer sans action** : Annuler, toucher le fond, Échap ou le bouton Retour du téléphone.
- **Double tap** : il ne valide pas la fenêtre qui vient de s'ouvrir, et une confirmation n'envoie qu'une demande.
- **Messages d'erreur** : dans la fenêtre si le réseau coupe, sinon dans la section du bâtiment, plus en haut de l'écran.

La vraie Forge utilisera la même fenêtre quand ses paliers ouvriront : bouton inactif s'il manque une ressource, serveur inchangé et toujours seul juge du débit.

Fichiers : `public/js/village.js`, `public/css/village.css`, `test/forge-trial-180.test.js`, `test/e2e/forge-trial-180.e2e.js`, `test/e2e/forge-tiers-180.e2e.js`. Aucun fichier serveur modifié.

## F3. Test à faire en jeu (2 min)

1. Ctrl+F5 → 🏡 Mon village → Forge → 🧪 Recette. Attendu : badges « Test : niv. 2 » et « Réel : niv. 1 ».
2. Descendre à « Forge de test », toucher « Améliorer au niveau 3 ». Attendu : la fenêtre s'ouvre sans déplacer l'écran ; pièces, fragments, granite, fer et or en lignes ; 12 min en test, 12 h en réel.
3. Annuler, rouvrir, puis Retour du téléphone. Attendu : la fenêtre se ferme, la Forge reste ouverte, rien n'est lancé.
4. Facultatif : Confirmer. Attendu : travaux de 12 min, monnaies et stock réels inchangés.

## F4. Vérifications

- Tests locaux : profil STANDARD, 48/282 fichiers, **440/440 verts** en 1 min 14 s (arbre `584e7e7286f0`). Preuve réutilisée pour develop et la release, au contenu identique.
- GitHub Actions, suite complète : branche `14d7c10` success (https://github.com/ReC82/Dig/actions/runs/51947271515) ; develop `e0ce865` success (https://github.com/ReC82/Dig/actions/runs/51947424119). `main` : même SHA.
- Parcours Chromium recette 76/76 et Forge réelle sur serveur de test 56/56 (320, 390, PC ; fenêtre en 4 langues) : annulation par trois moyens, double tap, coupure réseau, demande unique, rechargement, ressource disparue avant confirmation, isolation du réel.
- Défauts trouvés et corrigés pendant ces essais : Échap sans effet après un double clic, décalage de 35 px à l'ouverture, noms de ressources coupés à 320 px.
- Copie de la base de production : démarrage sain, empreintes de 14 tables identiques.
- **Non fait** : essai sur un vrai téléphone ; lecteur d'écran.

## F5. Déploiement

- `8be73c7` → `e0ce865` le 26/12 à 13:30, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-133006-pre-deploy-e0ce865.sqlite`.
- Après : 200 et version `1.0.0+e0ce865` sur les deux domaines, `quick_check` ok, aucune erreur au journal, 14 tables identiques à la sauvegarde.
- Ta progression de test est conservée : Pierre niveau 1, Forge niveau 2.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 8be73c7` puis `sudo systemctl restart dig` (aucune donnée concernée).
- Changelog joueur : aucun (recette privée, paliers publics désactivés). Bientôt : l'annonce `forge-niveaux` reste.
- Classement : **Après lancement**.

## F6. Choix techniques

- **Vrai stock affiché en recette** : le coût annoncé est le coût réel, le comparer au stock de test aurait été trompeur. Aucun raccourci d'achat n'est proposé pour un essai gratuit.
- **À moins de 360 px de large**, « manque N » devient « ✕ » pour garder les noms entiers.
- **Fenêtre réservée au bâtiment Forge**, comme demandé.

## F7. Repéré, non modifié

La confirmation d'une spécialisation (« Forger le niveau N ») et celles de la Maison, du Sanctuaire et de la Fonte s'affichent encore en bloc en haut de l'écran. La même fenêtre peut leur servir.

## F8. Décisions à prendre

1. Valides-tu les coûts et durées v3 (tableau R2) ? Recommandation : oui si le rythme te convient.
2. Valides-tu les coûts des 5 paliers de la Forge ? Recommandation : oui.
3. Ouvrir ensemble Sanctuaire, Forge v3 et paliers à tous ? Recommandation : oui, le même jour.
4. Étendre la fenêtre aux autres confirmations du village (F7) ? Recommandation : oui, avant l'ouverture publique.

## F9. API IA et recette UX

- **API IA** : aucun appel.
- **Recette UX** : captures 320 / 390 / PC relues. Tenus : fenêtre entière et actions visibles sans défiler, boutons d'au moins 44 px, aucun débordement, focus gardé dans la fenêtre, Retour géré, animation courte et mouvement réduit respecté. Non tenu : « Améliorer » demande toujours de défiler, la section étant en bas de l'écran (U1). Les images provisoires de pierres restent suivies dans #183 (U13).

## F10. Nettoyage

Dossier de session (17,0 Mo) et worktree du ticket (242,7 Mo) supprimés, aucun échec. Worktree de release, bases de test et copie de la base supprimés aussi.

---

# Ouverture publique du 26/12/2026 — Sanctuaire, Forge v3 et paliers

## P1. État réel

**Déployé en production (SHA bbb9364), ouvert à tous les inscrits.** Demande : ton GO public conjoint du 26/12 (https://github.com/ReC82/Dig/issues/180#issuecomment-8092899866).
Cette livraison couvre aussi l'ouverture demandée dans #183. **Il ne reste à #183 que 5 images de pierres provisoires.**

## P2. Ce qui change pour les joueurs

- Le **Sanctuaire de lithomancie** se construit pour de vrai (15 000 🪙, 40 pierre, 20 grès, 10 charbon).
- La **Forge** demande des pierres d'affinité : 1 pour le niveau 1, jusqu'à 5 pour le niveau 5. Le niveau 1 de Pierre passe de 150 pierres à 1 pierre d'affinité (5 pierre + 2 charbon), 8 charbon et 4 fer.
- La **Forge a 5 niveaux** qui ouvrent les 17 matériaux par rareté.
- Ajout : s'il manque une pierre d'affinité, « 💠 Aller au Sanctuaire » y mène, ou mène à sa construction.
- Ajout : point rouge « nouveau » pour le Sanctuaire.
- Corrigé avant l'ouverture : la Forge proposait « 🛒 Acheter » à côté d'une pierre d'affinité, qui n'est jamais en vente.

Coûts et durées : ceux des rapports #180 (R2, §3.3) et #183, sans changement. Aucune v2 n'a été appliquée. Tout reste réglable : panel → 🏡 Mon village → Niveaux & forge.

## P3. Ta recette de test

- Rien n'a été converti. Pierre niveau 1, Forge niveau 2, stock de test et Sanctuaire de test ont été copiés dans le journal d'administration, puis retirés.
- Ta vraie Forge reste niveau 1, sans spécialisation. Tes monnaies, matériaux et autres bâtiments sont inchangés.
- Fonte, clés, cultures, puits, Rage et grottes n'ont pas bougé.

## P4. Test en jeu (5 min, puis 30 min d'attente)

1. Ctrl+F5 → 🏡 Mon village → Forge. Attendu : plus d'onglet Recette ; Pierre demande « Pierre d'affinité (Pierre) 0 / 1 ».
2. « Aller au Sanctuaire ». Attendu : le catalogue s'ouvre sur le Sanctuaire. Il faut 40 pierre ; tu en avais 2 au moment du contrôle.
3. Construire, puis lancer une incantation Pierre. Attendu : 5 pierre et 2 charbon débités, 30 min.
4. Récupérer, puis Forge → « Forger le niveau 1 ». Attendu : 100 000 🪙, 1 🔮, 1 pierre d'affinité, 8 charbon et 4 fer débités ; 4 h de travaux, puis +1 dégât par coup à la main sur la pierre.

## P5. Vérifications

- **Tests locaux** : profil CRITIQUE, 283/283 fichiers, **2169/2169 verts** en 14 min 32 s (arbre `69d146781e24`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : branche `9395b76` success (https://github.com/ReC82/Dig/actions/runs/51948871062) ; develop `bbb9364` success (https://github.com/ReC82/Dig/actions/runs/51950510486). `main` : même SHA.
- **Version servie** : `1.0.0+bbb9364` sur les deux domaines.
- `test/forge-opening-180.test.js` (7 tests) : ouverture tout ou rien, jamais rejouée, OFF du panel respecté, recette archivée sans conversion, travail payé avant l'ouverture conclu sans second paiement, chaque pierre fabricable au même niveau que sa branche, coûts exacts, renvoi sans second débit, retour arrière.
- **Parcours Chromium 35/35** sur serveur de test (320, 390, PC, 4 langues) : construction, incantation, récupération, niveaux 1 et 2, double clic, rechargement, fenêtre d'amélioration.
- **Copie de la base de production** : 16 tables de joueurs identiques après démarrage. Chaîne complète rejouée sur la copie avec ton compte, matériaux complétés pour l'essai : bonus 0 → 1 → 2, puis Forge niveau 2 et 7 matériaux ouverts.
- **Non fait** : vrai téléphone, durées réelles, niveaux 3 à 5 à la main (couverts par les tests de données, comme convenu).

## P6. Déploiement et retour arrière

- `e0ce865` → `bbb9364` le 26/12 à 13:55, par `scripts/deploy.sh`. Sauvegarde vérifiée : `dig-20261226-135543-pre-deploy-bbb9364.sqlite`. Ensuite : 200 sur les deux domaines, `quick_check` ok, aucune erreur au journal, 16 tables de joueurs identiques à la sauvegarde.
- **Drapeaux** : `lithomancy` privé → public ; paliers de la Forge off → on ; 17 branches en v3. Décision unique `issue180-183-public-opening-2026-12-26`. Audit bêta : 5 restrictions restantes, toutes documentées.
- **Couper sans toucher au code**, dans cet ordre : panel → Niveaux & forge → « Appliquer v1-136 », paliers de la Forge sur off, puis 🧪 Avant-premières → `lithomancy` sur OFF. Niveaux, pierres et bonus acquis sont gardés. Couper le Sanctuaire seul laisserait la Forge demander des pierres impossibles à fabriquer.
- **Code** : `git -C /home/ubuntu/Dig reset --keep e0ce865` puis `sudo systemctl restart dig`. L'ancien code a été démarré avec succès sur une copie de la base ouverte.
- **Changelog** : `2026-12-26-sanctuaire-et-forge`, publié après 10 min de service ; il archive les annonces Bientôt `forge-niveaux` et `sanctuaire-lithomancie`.
- Classement : **Après lancement**.

## P7. Choix faits seul

- **Une seule transaction** pour les trois ouvertures : la Forge ne peut jamais demander des pierres sans Sanctuaire ouvert.
- **Ouvrir avec 5 images provisoires** (améthyste, émeraude, diamant, fer météorique, cristal ancien) : le garde-fou IA suspendait les appels jusqu'à environ 14:53 après le refus du matin, et ton GO demande de ne pas attendre pour une retouche visuelle. Elles restent dans la file de #183.

## P8. Décision facultative

La nouvelle fenêtre de confirmation ne sert qu'à l'amélioration de la Forge. L'étendre à « Forger le niveau N », à la Maison, au Sanctuaire et à la Fonte ? Recommandation : oui, dans un petit lot séparé.

## P9. API IA et recette UX

- **API IA** : aucun appel.
- **Recette UX** : captures 320 / 390 / PC relues. Tenus : actions visibles, aucun débordement, coûts lisibles, animations existantes. Non tenus : à 320 px, « Pierre d'affinité (…) » est tronqué quand elle manque ; à 320 px, les titres « Forge » et « Sanctuaire » le sont dans la barre du haut ; 5 pierres provisoires (U13).

## P10. Nettoyage

Supprimés sans échec : dossier de session (captures, copies de la base), base de test, worktree de release. Le worktree du ticket est retiré après intégration de ce rapport ; bilan dans le commentaire du ticket.
---

# Essai rapide du +1 dégât Pierre (28/12/2026)

**Statut : EN LIGNE — TEST GRATUIT (tous) — `d1634db`.** La vraie Forge reste EN LIGNE — BÊTA RÉELLE (tous), coûts et durées inchangés.
Déjà livré : Forge en pierres d'affinité et 5 paliers ouverts à tous, lancement d'un vrai chantier validé → Cette session : voir la fin du
chantier et le +1 dégât en moins d'une minute, sans attendre 4 h (commentaires du 28/12, 15:05 et 15:15 ; premier lot de #219).

## Ce que le joueur voit

Mon village → Forge → Pierre → « Essayer le +1 dégât (1 min) », même pendant un vrai chantier. Aussi depuis l'achat du terrain et le catalogue
Artisanat pour qui n'a pas de Forge.

| Étape | En vrai | Dans l'essai |
|---|---|---|
| Frapper le bloc de Pierre | — | 2 dégâts par coup, cassé en 6 coups |
| 1. Pierre d'affinité : 5 pierre, 2 charbon | 30 min | 3 s, puis récupération à la main |
| 2. Forger le niveau 1 : 100 000 🪙, 1 🔮, 1 pierre d'affinité, 8 charbon, 4 fer | 4 h | 20 s |
| Frapper à nouveau | +1 dégât | 3 dégâts par coup, cassé en 4 coups |

Fermer ne perd rien : le travail continue. « Recommencer l'essai » rend la dotation.

## Ce qui est vrai, ce qui est isolé

- **Même moteur** : recette de la pierre et barème du niveau 1 relus dans les réglages en vigueur, même contrôle des coûts, bonus fabriqué par
  `village.trackBonus` (désormais la seule fabrique, pour le vrai bonus comme pour l'essai), dégâts par `MicroBonus.clickDamage` comme dans la mine.
- **Isolé** : dotation, travail, niveau et bloc tiennent dans `preview_sandbox_state`. Aucun débit, gain, statistique, classement ni notification.
- **Différences assumées** : durées ÷ 720 (3 s au moins, 30 s au plus), pioche d'essai à 2 dégâts et bloc de 12 PV pour que l'écart se voie quelle que
  soit la vraie pioche ; niveau 1 de la Pierre seulement. L'enregistrement du vrai chantier n'est pas rejoué par l'essai : il est prouvé à part, ci-dessous.

Fichiers : `server/quickTrial.js` et `public/js/quickTrial.js` (socle réutilisable par #219), `server/forgePower.js`, `public/js/forgePower.js`,
`server/village.js` (`trackLevel`, `trackBonus`), `server/previews.js`, `server/index.js`, `public/js/village.js`.

## Vérifications

- **Fin du vrai chantier, sur une copie de la base de production** : horloge avancée à l'échéance du chantier de `lody` (28/12, 18:42) → rien une
  milliseconde avant, puis niveau 1 et +1 dégât sur la Pierre, identique au bonus de l'essai. L'essai joué avant n'avait rien changé au chantier.
- **Isolation** : base entière comparée avant / après un parcours complet pour `lody`, un compte standard et un joueur sans village : identique.
- **Navigateur** : 22/22 à 320, 390 et PC, en FR/EN/NL/ES ; cycle complet joué en 25 s ; double toucher, Retour du téléphone, reprise et clavier compris.
- **Tests locaux** : profil CRITIQUE, 326/326 fichiers, 2553/2553 en 16 min 08 s (arbre `82155d9a29ea`) ; preuve réutilisée pour develop et la release (arbre identique).
- **GitHub Actions** (suite complète) : [branche](https://github.com/ReC82/Dig/actions/runs/52331893370), [develop](https://github.com/ReC82/Dig/actions/runs/52335080019) et
  [main](https://github.com/ReC82/Dig/actions/runs/52335464863) réussis.
- **Version servie** : `1.0.0+d1634db` sur les deux domaines.
- **Non testé** : vrai téléphone ; fin naturelle du vrai chantier en production, pas encore échue pendant la session.

## Recette UX

U2, U13, U14, U15 et U16 tenus : phrase d'essai unique à l'entrée, action principale visible sans défiler à 320 px, aucun défilement horizontal, boutons
de 44 px, animations courtes coupées par `prefers-reduced-motion`. Images existantes réutilisées (Pierre, pierre d'affinité). Écart : la carte Pierre
porte maintenant deux boutons d'essai (dégâts et Rendement #204).

**API IA** : aucun appel. **Bientôt** : rien, la nouveauté est active dès la livraison. **Changelog** : `2026-12-28-essai-rapide-forge`.
**Drapeaux** : `forge_power` absent → TEST gratuit pour tous, ouvert une fois par `issue180-forge-power-free-test-2026-12-28` ; jamais convertible en réel. Aucun
autre drapeau changé.

## Déploiement

Déployé le 28/12/2026 à 17:20, SHA `d1634db` (develop et main). Sauvegarde vérifiée `dig-20261228-172008-pre-deploy-d1634db.sqlite`. Démarrage essayé d'abord sur une
copie de la base : 10 tables joueurs identiques. Après déploiement : les mêmes 10 tables identiques à la sauvegarde, `quick_check` ok, journal sans erreur, chantier réel
toujours prévu à 18:42. Audit des drapeaux : 0 restriction, 0 à examiner. Retour arrière : couper l'essai dans 🧪 Avant-premières (`forge_power` → OFF), ou
revenir au code `2b4f285` ; aucune table ni colonne ajoutée.

**Nettoyage #138** : dossier de session (2,0 Mo), fichiers temporaires, copies de base, worktree de release et worktree du ticket supprimés ; aucun échec.

## Test à faire (1 min)

Recharger → Mon village → Forge → Pierre → « Essayer le +1 dégât (1 min) » → frapper 6 fois → lancer l'incantation → récupérer → forger → après 20 s, « +1 dégât sur
la Pierre ! » → frapper : 4 coups. Ton vrai chantier garde son compte à rebours ; sa fin naturelle n'est pas demandée pour valider.

**Décisions demandées** : aucune. **Classement** : après lancement.
**Reste, dans #219** : règle permanente dans `CLAUDE.md` et `docs/UX-MOBILE.md`, essais rapides des autres activités longues.
