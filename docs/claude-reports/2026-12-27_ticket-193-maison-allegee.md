# Ticket #193 — Raccourcis Mes Diglings et Inventaire sur la carte du village

Ticket : [#193 — [P3][UX Village] Accès direct aux Diglings et à l'inventaire depuis la carte](https://github.com/ReC82/Dig/issues/193)
Classement : **Après lancement**.

## Session du 28/12/2026 — état réel

**EN LIGNE — BÊTA RÉELLE (tous) — `cd491c9`, en attente de recette**

Déjà livré : fiche Maison allégée, cadenas expliqués, bulles pioche, marteau et cultures (`4612a8c`), bulle Monuments (#210).
Cette session : deux bulles de plus, **Mes Diglings** et **Inventaire**.

### Ce qui change

- En bas de la carte, cinq bulles alignées : mine, **Mes Diglings**, Monuments, **Inventaire**, Construire. Cultures reste au-dessus du marteau.
- **Mes Diglings** ouvre directement la liste, puis la fiche et ses activités. Sans Digling, le message existant oriente vers l'œuf.
- **Inventaire** ouvre directement les matériaux, avec les stocks réels et la vente habituelle. L'onglet « Objets spéciaux » (œufs) reste à côté, comme dans Collection.
- Le retour (flèche ou bouton Android) ramène à la carte, au même endroit et au même zoom. Depuis une fiche, il passe d'abord par la liste.
- Les bulles disparaissent pendant le placement d'un bâtiment, comme les autres.
- Un joueur sans terrain ou sans maison voit aussi ces deux raccourcis.

![Carte, liste des Diglings, inventaire à 390 px et carte à 320 px](img/ticket-193-raccourcis.webp)

Sur ces captures de test, le sac et la pioche sont des emojis de secours. En production, ce sont les icônes illustrées existantes.

### Test à faire (1 min, téléphone)

1. Recharger le jeu → Village, zoomer un peu.
2. Toucher la petite créature verte → la liste des Diglings s'ouvre → toucher un Digling → Retour (liste) → Retour (carte, même zoom).
3. Toucher le sac à dos → les matériaux s'affichent → Retour (carte).

### Vérifications

- **Tests locaux** : profil STANDARD, 161/318 fichiers, 1416/1416 verts en 5 min 32 s, arbre `ead90f224af0`. Preuve réutilisée pour `develop` et la release (contenu identique).
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52210675273) success, [develop `cd491c9`](https://github.com/ReC82/Dig/actions/runs/52210684517) success, main : [run](https://github.com/ReC82/Dig/actions/runs/52211304143) success.
- **Navigateur** : nouveau parcours `test/e2e/village-shortcuts-193.e2e.js`, 31 contrôles verts : 320, 390, PC, avec et sans Digling, sans terrain, quatre langues, retours, caméra, déplacement d'un bâtiment, clavier.
- **Anciens parcours** : `village-house-193` et `monuments-v2-210` ont chacun un contrôle en échec (« achetable mais trop cher », « minage réel »). Les deux échouent aussi sur `develop` sans cette modification. Non corrigés ici.
- **Non testé sur un téléphone réel.** La zone de sécurité Android est réservée dans le style, mais pas vérifiée sur appareil.

### Déploiement

- `a6a3007` → `cd491c9` le 28/12/2026 à 03:41. Sauvegarde vérifiée `dig-20261228-034112-pre-deploy-cd491c9.sqlite`.
- Copie de la base : empreintes identiques après démarrage. Production : neuf tables comparées à la sauvegarde, identiques ; `quick_check` ok ; les deux domaines répondent 200 avec `1.0.0+cd491c9` ; aucune erreur au journal.
- Retour arrière : code de `a6a3007`. Aucune migration, aucune donnée touchée, aucun drapeau changé.

### Choix techniques

- Les deux pages montent les composants existants (`DigCreatures.mountMine`, `DigMonuments.render`) par-dessus la carte : aucun écran dupliqué, caméra intacte.
- Icônes : portrait de Mousselin, recadré depuis l'image existante, et sac à dos déjà utilisé dans Amélios.
- Sous 360 px de large, les bulles passent de 56 à 50 px pour tenir à cinq (minimum tactile : 44 px).
- En quittant une des pages, le village relit les stocks : les coûts de construction tiennent compte d'une vente ou d'un butin.
- Si l'inventaire ou les Diglings sont coupés dans le panel, la bulle correspondante disparaît.

### Recette UX, API IA, annonces

- **Recette UX** : U2 (sans débordement ni défilement horizontal), U13 (visuels existants), U15 et U16 tenus à 320, 390 et PC. U14 : aucune animation ajoutée, sans objet pour un raccourci. L'inventaire garde ses deux paragraphes d'aide au-dessus de la liste, déjà présents dans Collection : à alléger dans un autre ticket.
- **API IA** : aucun appel.
- **Changelog joueur** : `2026-12-28-village-raccourcis`. **Bientôt** : aucune annonce, livré directement.

### Décisions et suite

Aucune décision utilisateur nécessaire. Rien ne reste à réaliser dans ce ticket.

---

# Session du 27/12/2026 — Maison allégée, parcelles expliquées, bulles pioche et marteau


Session du 27/12/2026. Classement : **Après lancement**.

## État réel

**EN LIGNE — BÊTA RÉELLE (tous) — `4612a8c`, en attente de recette**

Déjà livré : « Mes Diglings » depuis la Maison (#136), bouton Retour Android validé (#196).
Cette session : fiche Maison allégée, raison exacte sur chaque parcelle verrouillée, bandeau « Construire » remplacé par des bulles.

## Ce qui change

| | Avant | Après |
|---|---|---|
| Fiche Maison | Bloc « En bref » (parcelles, couronne, achetables) avant les Diglings | Bloc supprimé, Diglings juste sous le visuel et le niveau |
| Niveau de la maison | Écrit deux fois | Écrit une fois (« Niveau 1 / 2 ») |
| Phrase d'aide | « Le cœur de ton village… » | « Améliore ta maison pour agrandir ton village. », seulement si une amélioration existe |
| Parcelle verrouillée | « Parcelle de la couronne 2 : il faut la maison niveau 2. » | « Améliore ta maison au niveau 2 pour débloquer cette parcelle. » et bouton vers la Maison |
| Bas de la carte | Large bandeau jaune « Construire » | Pioche à gauche (mine), marteau à droite (Construire), sans texte |

![Carte, parcelle verrouillée, fiche Maison et menu Construire, à 390 et 320 px](img/ticket-193-village.webp)

La pioche affichée sur ces captures de test est l'emoji de secours. En production, c'est l'icône illustrée de l'onglet Dig.

### Message selon la parcelle touchée

La maison a **deux niveaux** en production ; le niveau 2 ouvre jusqu'à 13 parcelles. Aucun niveau 3 n'existe.

| Situation réelle | Message | Bouton |
|---|---|---|
| Un niveau existant l'ouvre | Améliore ta maison au niveau 2 pour débloquer cette parcelle | Améliorer la maison |
| Même cas, sans parcelle voisine | Le même, plus « Il te faudra aussi une parcelle voisine » | Améliorer la maison |
| Amélioration déjà lancée | Elle se débloquera à la fin des travaux | Voir la maison |
| Aucun niveau ne l'ouvre encore | Elle sera disponible lors d'une future amélioration de la maison | Aucun |
| Il manque seulement une voisine | Achète d'abord une parcelle voisine | Aucun |
| Achetable, ressources insuffisantes | Coût détaillé, ressources manquantes en rouge | Acheter (inactif) |

Aucun niveau, coût, zone ni accès n'a été modifié. Les enclos (#161) n'ont pas été touchés.

## Procédure de test

Branche `feature/193-maison-allegee`, SHA `develop` : `4612a8c`.

- `node --test test/village-parcels-193.test.js` : 4 tests verts attendus.
- Parcours navigateur : `test/e2e/village-house-193.e2e.js`, commande dans son en-tête.

## Vérifications

- **Tests locaux** : profil CRITIQUE (le registre des icônes est un module serveur commun), 299/299 fichiers, 2286/2286 verts en 14 min 48 s, arbre `7e445d761301`. Preuve réutilisée pour `develop` et la release, contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52038469457) success, [develop](https://github.com/ReC82/Dig/actions/runs/52040062242) success, [main](https://github.com/ReC82/Dig/actions/runs/52040369912) success.
- **Raison affichée contre serveur** : pour chaque parcelle de la grille, un achat réel est tenté et le refus comparé au message (sans maison, niveau 1, niveau 2, niveaux fermés).
- **Navigateur** : parcours #193 (320, 390, PC, quatre langues), Retour #196, terrain #173 et cultures #171 verts.
- **Non rejoué** : l'ancien parcours `village-diglings-136` s'arrête sur la fenêtre de découverte ajoutée par #164, qui recouvre le bouton Retour. Le trajet Maison → Mes Diglings → fiche → retours est couvert par le parcours #196. `village-149` a été adapté au marteau mais pas relancé.
- **Non testé sur un téléphone réel.**

## Déploiement

- `9fb984b` → `4612a8c` le 27/12/2026 à 02:49, sauvegarde vérifiée `dig-20261227-024948-pre-deploy-4612a8c.sqlite`.
- Les deux domaines répondent 200 avec `1.0.0+4612a8c`. Base saine, aucune erreur au journal.
- Copie de la base : démarrage sans aucune modification. Après déploiement, comptes, sauvegardes, classements, villages, Diglings et inventaires sont identiques.
- Retour arrière : `9fb984b`, sans action sur la base.

## Test à faire dans le jeu (2 min)

1. Recharge le jeu, puis ouvre **Village**. En bas : une pioche à gauche, un marteau à droite.
2. Touche une parcelle avec un cadenas ou en forêt : la raison s'affiche en une phrase.
3. Touche la **maison** : tes Diglings sont juste sous le niveau, sans « En bref ».
4. Touche le **marteau** (menu Construire), puis Retour, puis la **pioche** : tu es à la mine.

## Choix faits seul

- **Troisième bulle pour les cultures**, au-dessus du marteau : le bandeau portait aussi le bouton « Cultures », ouvert à tous depuis. Le supprimer aurait retiré l'accès à la liste des cultures et au puits. Elle utilise le visuel de blé existant.
- L'astuce « appui long pour déplacer » passe au bas du menu Construire, pour libérer la carte.
- Avant la première maison, le bouton « Construire ma maison » reste affiché en entier : c'est la seule étape possible.

## Recette UX

Tenus : carte dégagée, actions visibles à 320, 390 et PC, zones tactiles de 56 px, noms accessibles, marge de sécurité du bas, pas de débordement, textes courts, icône illustrée (U13). Animation (U14) : simple enfoncement de la bulle, rien de plus n'est utile ici. Non tenu : essai sur téléphone réel.

## API IA

Un appel `gpt-image-2.5-sunburst`, icône « marteau », 0,082 USD, réussi au premier essai. Provenance dans `art/ui-icons/provenance.json`. Total de décembre : 28,98 USD estimés, aucun refus de crédit en cours.

## Changelog et onglet Bientôt

- Changelog joueur : `2026-12-27-village-maison-allegee` (nouveauté, mineure).
- Bientôt : aucune annonce, simple amélioration d'un écran déjà ouvert. Aucun drapeau modifié.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket. À signaler : le parcours de test `village-diglings-136` est à remettre à jour (fenêtre de découverte #164, chemin du navigateur).

## Nettoyage

**Nettoyage fin de ticket #193** : 2 élément(s) supprimé(s) (372.9 Mo) · libre 21.84 Go → 22.20 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-193-mHsYnJ (90.3 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-4612a8c (282.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-193 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- le worktree du ticket est retiré après l'intégration de ce rapport
