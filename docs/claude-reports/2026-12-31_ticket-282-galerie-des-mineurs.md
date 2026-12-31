# #282 — Galerie des mineurs : le nouvel habillage du jeu

Ticket : [#282 — [P0][DA/Minage] Implémenter la direction B — Galerie des mineurs](https://github.com/ReC82/Dig/issues/282)

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `1.0.0+b13c60b`, 31/12/2026 à 13:45. En attente de ta recette.  
Déjà livré : la maquette B, choisie le 31/12 → Cette session : B est le vrai écran Dig, et les autres écrans passent aux teintes chaudes de A.

## 1. Ce qui change en jeu

![Avant, puis après : bloc rare, commun, légendaire en Rage](ticket-282/1-avant-apres-390.jpg)

- **Écran Dig** : décor peint, compteurs et barre du bas en bois, bloc dans un cadre dont le liseré prend la couleur de la rareté (le mot reste écrit).
- **Autres écrans** : mêmes pages et mêmes boutons, sur fond brun au lieu de bleu nuit. Le village garde ses couleurs.
- **Lisibilité** : le texte le moins contrasté passe de 3,5 à 5,3 (objectif 4,5).
- **Inchangé** : règles, coûts, gains, données, place et ordre des boutons, logo, animations de frappe.

[Petit écran 320 px](ticket-282/2-petit-ecran-320.jpg) · [Ordinateur](ticket-282/3-ordinateur-1280.jpg) · [Boutique et autres écrans](ticket-282/4-autres-ecrans-390.jpg) · [Fenêtres](ticket-282/5-fenetres-390.jpg)

## 2. À essayer

1. Ouvre https://dig.lodygames.com (si le jeu était déjà ouvert, recharge-le) : l'écran Dig montre les lanternes et le cadre de bois.
2. Casse quelques blocs, puis passe par Boutique, Collection et Village. Gratuit, aucune attente.

**Revenir à l'ancien thème** : panel → Config → 🎨 Affichage → « Habillage du jeu » = `classique`. Effet au prochain chargement de chaque joueur, sans
redéploiement ; `galerie` pour revenir.

## 3. Vérifications

| Contrôle | Résultat |
|---|---|
| 5 largeurs (320, 390, 430, 820, 1280) | aucun débordement, aucun texte coupé, aucun bouton plus petit qu'avant |
| FR, EN, NL, ES, IT à 320 px | idem ; un nom espagnol sur deux lignes débordait de sa plaquette, corrigé |
| Contraste mesuré sur les pixels | 5,3 au minimum |
| Coups réels au centre et au bord du bloc | tous comptés |
| Images par seconde, processeur ralenti 4 fois | 57,7 en moyenne contre 56,5 avant (6 mesures chacun) |
| Navigation du village | parcours existant vert |
| Bouton Retour | parcours vert (56 contrôles), après deux échecs dus à la fenêtre du cadeau de Noël, arrivée tard pendant l'essai |
| Vrai site après la mise en ligne, en invité (390 et 1280) | décor affiché, aucune erreur |

- Une première version perdait parfois des images (43 par seconde) : le fondu du décor était calculé en direct. Il est maintenant dans l'image.
- Trois anciens parcours navigateur échouent **aussi avec l'ancien thème**, donc pas à cause de cette livraison : fiches du haut (#108, un lien vers les
  reliques déplacées depuis), en-tête (#194) et jauge de Rage (#207). Celui des bombes (#151) n'a pas pu être joué ici, dans aucun des deux thèmes.
- **Pas vérifié** : un vrai téléphone ; les potions en cours d'effet, un bloc festif, une porte enfouie et la magie, dont les couleurs sont adaptées mais
  pas capturées.

## 4. Livraison

- **SHA** `develop` = `main` = servi : `b13c60b` (branche `feature/282-galerie-des-mineurs`, `3b763e5`).
- **Tests locaux** : profil CRITIQUE, 395 fichiers sur 395, 3170/3170 verts en 21 min 57 s (arbre `99900b55d0e1`) ; preuve réutilisée pour `develop` et la
  release. Un premier passage, rouge, a été arrêté : un test listait les groupes de réglages du panel, il connaît maintenant le nouveau.
- **GitHub Actions** : verts sur la [branche](https://github.com/ReC82/Dig/actions/runs/52963665818) et sur
  [`develop`](https://github.com/ReC82/Dig/actions/runs/52966791666) ; [`main`](https://github.com/ReC82/Dig/actions/runs/52967093971) : vert.
- **Données des joueurs** : une seule ligne de réglage ajoutée (`game_look`). Comptes, parties et classements identiques avant et après, sur une copie puis en
  production.
- **Sauvegarde vérifiée** : `dig-20261231-134541-pre-deploy-b13c60b.sqlite`. **Retour arrière** : `classique` dans le panel d'abord ; code `9097c08` sinon.
- **Refaire le contrôle visuel** : `test/e2e/gallery-look-282.e2e.js` (mode d'emploi en tête du fichier).
- **Nettoyage #138** : dossier de session (107,6 Mo) et base de test (940 Ko) supprimés, worktrees retirés, 0 échec.

## 5. Choix faits seul

- **Une seule feuille de style ajoutée** (`public/css/gallery.css`) : la retirer rend exactement l'ancien jeu. C'est ce que fait le réglage `classique`.
- **Actif pour tous dès la mise en ligne**, selon le GO du ticket. Un retour à `classique` dans le panel n'est jamais annulé par une mise à jour.
- **Pas de refonte des autres écrans** : teintes seulement. Les combats, les puzzles et les cartes à collectionner gardent leurs couleurs propres.
- **Bientôt** : aucune annonce, la nouveauté est livrée directement. **Changelog** : `2026-12-31-galerie-des-mineurs` (nouveauté, tous).

## 6. Recette UX et API IA

- **Recette UX** : U1, U2, U4 à U9, U15 et U16 tenus. U3, U11, U12 et U17 : sans changement. U13 : décor illustré, aucun placeholder. U14 : retours de frappe
  conservés, aucune animation ajoutée. À 320 px, l'écran Dig dépasse encore de 5 px (8 avant).
- **API IA** : aucun appel ; le décor de l'étude #265 est réutilisé.

## 7. Décisions et suites

**Aucune décision nécessaire.** Classement : après lancement (présentation). Suite possible, seulement si tu la demandes : harmoniser les combats et les puzzles.
