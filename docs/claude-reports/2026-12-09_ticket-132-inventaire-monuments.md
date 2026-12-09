# Ticket #132 — Inventaire permanent et monuments communautaires de Noël (avant-première privée lody)

Lien : https://github.com/ReC82/Dig/issues/132 · Session DIGORCH du 09/12/2026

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
