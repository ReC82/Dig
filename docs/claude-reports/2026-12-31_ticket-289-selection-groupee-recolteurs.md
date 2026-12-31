# #289 — [P2][UX Diglings] Sélection groupée de récolteurs

https://github.com/ReC82/Dig/issues/289

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `95e1f0f` (31/12/2026 20:40). En attente de recette. Classement : **après lancement**.

Déjà livré : récolte par destination, envoi à plusieurs, récolte longue (#253, #281) → Cette session : choisir tous les Diglings disponibles ou un groupe précis en un geste.

## À essayer dans le vrai jeu (1 à 2 min)

Collection → Diglings → Exploration → un lieu → **Choisir un Digling** :

1. **Tout sélectionner (n)** : tous les disponibles sont cochés. Le même bouton devient « Tout désélectionner ».
2. **Filtrer** → Régime → Carnivore, puis **Sélectionner les filtrés (n)**.
3. Changer de filtre : le premier groupe reste choisi, et le bas de l'écran dit combien partent « hors du filtre », avec **Retirer**.
4. **Envoyer les n** : récolte normale de 30 min environ, ⚡10 par Digling (2 h environ et ⚡36 en récolte longue). Rien ne part avant ce bouton.

Il n'y a pas d'essai rapide séparé : filtres et sélection se vérifient sans attendre, et sans rien envoyer.

## Ce qui a changé

- **Constat sur l'ancien bouton** : « Tous les disponibles » existait, mais devenait « Tout désélectionner » dès qu'un seul Digling était coché, et s'arrêtait à 60.
- **Tout sélectionner** porte sur toute la collection, même les Diglings pas encore affichés, sans limite de 60.
- **Filtrer** remplace la loupe : type, régime, « Peut rapporter » (seulement ce que certains Diglings peuvent rapporter de ce lieu, et pas d'autres), carriole déjà attelée en récolte longue, nom ou numéro. Les filtres se combinent, chaque choix affiche le nombre de Diglings prêts à partir, et un filtre actif se retire d'un tap.
- **Compteurs** : « Sélection : 6 · Filtrés : 6 sur 6 ». « Tout désélectionner » reste accessible.
- **Changement de récolte normale à longue** : ceux qui n'ont plus assez d'énergie ou de carriole sont retirés, et leur nombre est dit. Chaque ligne indisponible garde sa raison.
- **Petit écran** : le butin prévu est replié (le bois garanti reste visible) pour laisser voir les Diglings.
- **Refus** : au-delà de trois, ils sont regroupés par raison.
- Découverte et lieux exclusifs acceptent un seul Digling à la fois : ils ont les filtres, pas la sélection groupée.

Butins, chances, énergie, durées et XP sont inchangés. Aucun code serveur ni donnée n'a changé.

Fichiers : `public/js/adventures.js`, `public/css/adventures.css`, `test/group-pick-289.test.js`, `test/e2e/group-pick-289.e2e.js`.

## Choix techniques

- **Envoi par lots de 60** (la limite du serveur) : un lot prend de 0,4 à 0,8 s sur cette machine, une seule requête de 500 bloquerait donc le jeu plusieurs secondes pour tous. Chaque lot garde sa clé : un lot resté sans réponse est redemandé sans second débit. Si le réseau coupe au milieu, les départs faits sont dits et le reste de la sélection attend.
- **Régime** : il vient de l'identifiant du serveur, jamais du type. « Carnivore », « Insectivore » et « Piscivore » restent distincts ; pour le cuir, « Peut rapporter → Cuir » réunit tous ceux qui en trouvent.
- **Fermer la fenêtre** vide la sélection et les filtres, pour ne jamais retrouver un groupe oublié.

## Vérifications

- **Tests locaux** : profil STANDARD, 24 fichiers sur 403, 240/240 verts en 1 min 49 s. Arbre `d3c08f51358e`, preuve réutilisée pour develop et la release.
- **GitHub Actions** : develop, success, https://github.com/ReC82/Dig/actions/runs/53026716265 · main : success, https://github.com/ReC82/Dig/actions/runs/53027005457 (suite complète verte sur les deux, « Verdict (STANDARD) » vert)
- **Parcours navigateur** (serveur et base de test) : 87/87. 1, 5, 30, 200 et 500 Diglings ; 320, 390, 430 et PC ; FR, EN, NL, ES, IT. Il couvre les filtres combinés, le passage en récolte longue, la fermeture sans départ, un Digling parti entre-temps d'un autre appareil et l'absence de double départ.
- **Parcours voisins** : `sawmill-281` 82/82. `destinations-253` : 5 échecs, les mêmes sur develop sans ce ticket (contrôles devenus faux après #254, #256 et #240).
- **Non vérifié** : téléphone réel ; coupure réseau au milieu d'un envoi de plus de 60 dans le navigateur (le renvoi d'un lot est testé côté serveur).

## Recette UX

Captures relues à 320, 390 et PC. U2, U15, U16 tenus : pas de défilement horizontal, pas de texte coupé, boutons de 44 px au moins, aucune mention de bêta. U13 : aucun nouvel objet, donc aucune image à créer. U14 : pas d'animation ajoutée, l'état se lit tout de suite. Limite : à 320 × 568 avec un filtre actif et des Diglings hors filtre, une seule ligne de la liste est en partie visible avant de faire défiler.

## API IA

Aucun appel IA.

## Déploiement

- `545bd41` → `95e1f0f`. Sauvegarde vérifiée : `dig-20261231-204010-pre-deploy-95e1f0f.sqlite`.
- Copie de la base : empreintes identiques avant et après démarrage. Après la mise en ligne : mêmes empreintes, `quick_check` ok, les deux adresses répondent 200, aucune erreur au journal.
- Retour arrière : code `545bd41`, sans effet sur les données.
- Drapeaux : aucun changement. L'audit ne signale rien à examiner.

## Annonces

Changelog : `2026-12-31-recolte-en-groupe` (nouveauté, mineure). Bientôt : rien à ajouter, la fonction est déjà active.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à faire

Rien dans ce ticket. Signalé, hors périmètre : mettre à jour les 5 contrôles périmés de `test/e2e/destinations-253.e2e.js`.

## Nettoyage

**Nettoyage fin de ticket #289** : 2 élément(s) supprimé(s) (473.8 Mo) · libre 16.98 Go → 17.44 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-289-B07vRV (41.5 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-95e1f0f (432.2 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-289 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
