# Ticket #199 — [P2][Village] Réduire les pièces/fragments des extensions — deuxième lot

https://github.com/ReC82/Dig/issues/199 · Session DIGORCH du 27/12/2026

## Deuxième lot — pièces et fragments réduits (session du 27/12/2026, soir)

**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `fe14c7d`. En attente de ta recette. Après lancement (non bloquant pour le MVP).

Déjà livré : extensions à matériaux fabriqués et chantiers de 15 min à 12 h, barème et affichage confirmés par toi le 27/12 → Cette session : chaque extension coûte moins de pièces et de fragments, selon ton GO ajouté au ticket à 17:09 (heure de Bruxelles).

### Test à faire en jeu (1 min, puis 6 h)
1. Recharger → Village → une parcelle « + » : ta 6e extension demande **800 000 pièces et 1 fragment** (avant : 2 000 000 et 3), toujours 30 pierre, 3 planches, 2 lingots et 6 h.
2. Quand tu as tout : « Aménager cette parcelle » → Confirmer. Après 6 h, la parcelle est à toi et tu peux y construire. C'est la fin de chantier réelle qui restait à valider.

### Barème en service

| Extension | Pièces avant | Pièces maintenant | Fragments avant | Fragments maintenant |
|---|---|---|---|---|
| 1 | 50 000 | 25 000 | 0 | 0 |
| 2 | 100 000 | 50 000 | 0 | 0 |
| 3 | 200 000 | 100 000 | 1 | 0 |
| 4 | 400 000 | 200 000 | 1 | 1 |
| 5 | 1 250 000 | 500 000 | 2 | 1 |
| 6 | 2 000 000 | 800 000 | 3 | 1 |
| 7 | 3 000 000 | 1 200 000 | 4 | 2 |
| 8 à 12 | 5 000 000 | 2 000 000 | 5 | 2 |

De 6 à 13 parcelles : 12 millions de pièces et 13 fragments (avant : 30 millions et 32). Matériaux, durées et niveau de maison inchangés. Réglable : panneau → Mon village → Terrain & réglages.

### Ce qui a été vérifié
- **Premiers incubateurs (#168, #206)** : la maison occupe toute la première parcelle, il faut donc une extension avant tout incubateur. Extension + incubateur = **28 000 pièces** (avant : 53 000), 40 pierre, 10 argile, 10 charbon, aucun fragment. Le deuxième incubateur (celui des événements) tient sur la 2e extension : 53 000 pièces de plus.
- **Chantier déjà payé** : ni remboursé, ni refacturé, même heure de fin. Aucun chantier n'était en cours en production avant le déploiement.
- **Paiement** : double clic et demande rejouée = un seul débit. Une page restée ouverte sur l'ancien prix est refusée sans débit, puis affiche le nouveau prix.
- **Écran et serveur** : prix identiques sur la fiche, dans la confirmation et au panneau, en 320, 390 et PC, en FR/EN/NL/ES.

### Choix faits seul
- Le nouveau barème remplace seulement celui du 21/12. S'il avait été modifié au panneau, il aurait été laissé tel quel.
- La décision `issue199-parcel-costs-2026-12-27` s'applique une seule fois : un changement fait ensuite au panneau est respecté.
- Pas de nouvelle image ni d'écran modifié : seuls les prix changent.

### Données et retour arrière
- Seuls deux réglages du village changent. Aucune table, colonne, parcelle ni solde de joueur modifié.
- Copie de la base de production, deux démarrages : décision appliquée une fois, contrôle d'intégrité correct, empreintes identiques (comptes, parties, classements, saisons, ligues, clics, parcelles, bâtiments, chantiers, inventaire, Diglings). Mêmes empreintes en production juste avant et après la mise en ligne. Copie supprimée. Sauvegarde vérifiée : `dig-20261227-191023-pre-deploy-fe14c7d.sqlite`.
- **Retour rapide** : remettre les anciens nombres dans le panneau, sans livraison. **Retour du code** : `20eff9f` ; il garde les nouveaux prix, qui sont des réglages.

### Validation
- **Tests locaux** : profil CRITIQUE, 306/306 fichiers, 2 341/2 341 verts, 16 min 10 s (arbre `89c8e0b50277`). Preuve réutilisée pour develop et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur `fe14c7d` — https://github.com/ReC82/Dig/actions/runs/52150004346
- **Version servie** : `1.0.0+fe14c7d` (`/api/version`, les deux domaines).
- Deux tests ajoutés dans `test/parcel-works-199.test.js` ; parcours navigateur `test/e2e/village-extensions-199.e2e.js` vert (prix ajoutés).
- **Non vérifié** : vrai téléphone, fin d'un chantier réel en production.

### Recette UX, API IA, changelog
- UX : captures 320 / 390 / PC relues ; prix visibles sans défiler, aucun débordement (U1, U2, U15, U16 tenus). À 320 px, « Planche de bois » est abrégé en « Planche de… », comme avant. L'italien (préversion) reste en partie en anglais.
- API IA : aucun appel.
- Changelog : `2026-12-27-village-parcelles-moins-cheres` (nouveauté, mineure). Bientôt : rien à annoncer ni à archiver. Aucun drapeau changé.

![Fiche de la 6e extension en 320 px](img/2026-12-27_ticket-199-lot2-cout-320.jpg)

### Décisions demandées
Aucune décision utilisateur nécessaire.

### Reste à faire
La fin d'un chantier réel, à constater par toi.

### Stockage
Dossier de session (13,1 Mo), copie de base et worktree de mise en ligne supprimés ; worktree du ticket retiré après intégration. Aucun échec.

---

# Premier lot (27/12/2026, après-midi) — matériaux fabriqués et travaux

Les pièces et fragments de cette partie sont ceux d'avant le deuxième lot.

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `312d6ad`. En attente de ta recette.

Déjà livré : village, maison à deux niveaux, Forge, fonte, atelier, extensions → Cette session : les extensions coûtent peu de matériaux bruts, demandent des lingots et des planches que l'on fabrique, et prennent du temps.

### Test à faire en jeu (3 min)
1. Village → une parcelle à panneau « + » : ta 6e extension demande 30 pierre, 3 planches, 2 lingots et 6 h (avant : 304 pierre, 152 grès, 114 granite, tout de suite).
2. Dans la ligne « Planche de bois », touche **Construire** : l'atelier d'artisanat (il te manque). Il fabrique une planche avec 2 bois en 10 min.
3. Quand tu as tout, **Aménager cette parcelle** : la parcelle passe en chantier sur la carte et t'est donnée à la fin, même jeu fermé.

Le bois vient des expéditions de tes Diglings à la Lisière des bois (4 à 8 par sortie).

## Barème final (réglable par rang : panneau → Mon village → Terrain & réglages)

| Ext. | Avant (immédiat) | Maintenant | Durée | Maison | Pièces | Fragments |
|---|---|---|---|---|---|---|
| 1 | 40 pierre, 20 grès, 15 granite | 20 pierre, 10 argile | 15 min | 1 | 50 000 | 0 |
| 2 | 60 / 30 / 23 | 25 pierre, 10 grès | 30 min | 1 | 100 000 | 0 |
| 3 | 90 / 45 / 34 | 20 pierre, 1 lingot | 1 h | 1 | 200 000 | 1 |
| 4 | 135 / 68 / 51 | 20 pierre, 2 planches | 2 h | 1 | 400 000 | 1 |
| 5 | 203 / 102 / 76 | 25 pierre, 2 planches, 1 lingot | 4 h | 2 | 1 250 000 | 2 |
| 6 | 304 / 152 / 114 | 30 pierre, 3 planches, 2 lingots | 6 h | 2 | 2 000 000 | 3 |
| 7 | 456 / 228 / 171 | 35 pierre, 4 planches, 2 lingots | 8 h | 2 | 3 000 000 | 4 |
| 8 | 684 / 342 / 257 | 40 pierre, 5 planches, 3 lingots | 12 h | 2 | 5 000 000 | 5 |
| 9 à 12 | ×1,5 à chaque fois | comme la 8e, sans hausse | 12 h | 2 | 5 000 000 | 5 |

Pièces et fragments **inchangés**. Aucune gemme, aucun achat réel. Au-delà du tableau, rien n'est ouvert : aucune hausse implicite.

## Pièces et fragments : l'obstacle qui reste
Les matériaux ne bloquent plus, mais les fragments le feront. Tu as 4 fragments : la 6e extension en prend 3, puis la 7e en demande 4. Aller de 6 à 13 parcelles coûte 30 millions de pièces et 32 fragments. Un débutant doit d'abord réunir 50 000 pièces.

**Proposition, non appliquée** : pièces 25 000 / 50 000 / 100 000 / 200 000 / 500 000 / 800 000 / 1 200 000 / 2 000 000 et fragments 0 / 0 / 0 / 1 / 1 / 1 / 2 / 2 (la dernière valeur se répète). Total de 6 à 13 parcelles : 12 millions et 13 fragments. Cela se règle dans le panneau, sans nouvelle livraison.

## Ce qui a été fait
- **Travaux** : un seul débit au lancement, un chantier à la fois par compte, minuterie du serveur (absence et redémarrage sans effet). Ni construction ni plantation avant la fin. Les travaux des bâtiments restent indépendants. Pas d'accélération payante. La confirmation dit que l'aménagement ne s'annule pas.
- **Planches** : nouvelle recette de l'atelier, dès le niveau 1, dans le même établi que les clés (un lot à la fois). Une planche ne se vend pas et n'ouvre pas de coffre.
- **Fiche de parcelle** : coûts sur deux colonnes, durée sous le titre, raccourci dans la ligne de ce qui manque (Boutique, Fabriquer, Construire), condition de maison avec son bouton.
- **Carte** : terre retournée, piquets, corde, jauge ; éclat doux à la fin (coupé si le mouvement réduit est demandé).
- **Panneau** : une ligne par extension (matériaux, minutes, niveau de maison).

## Choix faits seul
- **Aucune impasse** : un bâtiment ne se démolit pas. Si ton terrain est plein, ou si la fonte ou l'atelier est fermé, le jeu demande l'équivalent brut (1 lingot = 3 minerai de fer + 1 charbon ; 1 planche = 4 grès + 2 argile). S'il suffit de déplacer des bâtiments, la fabrication reste demandée.
- **Extensions 9 à 12** : même coût que la 8e. Les laisser vides aurait fermé quatre parcelles aujourd'hui ouvertes.
- **Un établi pour clés et planches** : une fabrication de clés retarde donc une planche, et inversement.
- **Recette d'une planche** : ta proposition telle quelle (2 bois, 10 min).

## Preuve de la chaîne
- Test serveur, pour `lody` et pour un inscrit ordinaire : village de 6 parcelles, 6 bois → 3 planches, 6 minerai + 2 charbon → 2 lingots, puis 7e parcelle après 6 h. Stocks et pièces débités une fois, bâtiments identiques.
- Parcours navigateur : débutant (sans Forge ni atelier), ancien village de 6 parcelles, fabrication de planches, panneau. Double clic : un seul débit.
- Le stock TEST n'est jamais utilisé : seul le stock réel est débité.

## Données et retour arrière
- Ajout seul : une colonne de réglage et une table des chantiers. Aucun remboursement, aucune remise à zéro, aucune parcelle modifiée.
- Copie de la base de production, deux démarrages : décision appliquée une seule fois, contrôle d'intégrité correct, empreintes identiques (comptes, parties, classements, saisons, ligues, clics, parcelles, bâtiments, inventaire, clés, Diglings). Copie supprimée.
- En production, mêmes empreintes juste avant et après le déploiement. Sauvegarde vérifiée : `dig-20261227-151220-pre-deploy-312d6ad.sqlite`.
- Vue recalculée pour ton compte sur une copie : 7 parcelles achetables, 30 pierre (tu en as 14), 3 planches, 2 lingots, 6 h.
- **Retour rapide** : supprimer toutes les lignes du tableau du panneau → ancien coût immédiat. Un chantier déjà lancé se termine quand même.
- **Retour du code** : `eb893a2`. Un chantier en cours serait conservé, mais la parcelle ne serait donnée qu'au redéploiement.

## Validation
- **Tests locaux** : profil CRITIQUE, 302/302 fichiers, 2 305 tests verts, 14 min 55 s (arbre `0b01d62860ea`). Preuve réutilisée pour develop et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur `312d6ad` — https://github.com/ReC82/Dig/actions/runs/52120627240
- **Version servie** : `1.0.0+312d6ad` (`/api/version`).
- Nouveaux tests : `test/parcel-works-199.test.js` (9), `test/e2e/village-extensions-199.e2e.js`. Dans `chest-keys-182.test.js`, le contenu attendu du kit de recette comprend maintenant 10 bois.

## Recette UX (320 / 390 / PC, captures relues)
Tenus : actions visibles sans défiler (U1), pas de long texte (U2), aucun débordement, boutons d'au moins 36 px (44 px pour l'action principale), FR/EN/NL/ES, visuel dédié (U13), animation courte et mouvement réduit (U14).
Non tenus : l'italien (préversion) affiche les nouveaux textes en anglais. Le 🚧 du chantier est un pictogramme du système.

![Fiche en 320 px](img/2026-12-27_ticket-199-cout-320.jpg) ![Chantier en 390 px](img/2026-12-27_ticket-199-chantier-390.jpg)

## API IA
1 appel image (`gpt-image-2.5-sunburst`, planche de bois), environ 0,08 USD, réussi au premier essai.

## Changelog et Bientôt
- Changelog : `2026-12-27-village-amenagement-parcelles` (nouveauté, majeure), publié après 10 min de service.
- Bientôt : rien à archiver ni à annoncer, aucune annonce ne portait sur les extensions. Pas de point « nouveau » : aucune nouvelle zone.
- Drapeaux : aucun changement (village, fonte et atelier étaient déjà ouverts à tous). Inventaire : 32 lignes, 0 restreinte.

## Stockage
Dossier de session (13,4 Mo) et fichiers temporaires supprimés, copie de base et worktree de mise en ligne supprimés, worktree du ticket retiré après intégration. Aucun échec.
