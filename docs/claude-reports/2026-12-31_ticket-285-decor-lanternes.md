# #285 — Décor assombri et lanternes qui vacillent

Ticket : [#285 — [P1][DA/Minage] Renforcer le contraste du décor et animer discrètement les lanternes](https://github.com/ReC82/Dig/issues/285)

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `1.0.0+9bd7bdc`, 31/12/2026 à 15:33. En attente de ta recette.  
Déjà livré : la galerie des mineurs (#282) → Cette session : le décor recule derrière les boutons, et les lanternes vivent.

## 1. Ce qui change en jeu

![Avant puis après : bloc rare, puis légendaire en Rage](ticket-285/1-avant-apres-390.jpg)

- **Décor** : un voile sombre de 26 % sur le dessin seul. Logo, compteurs, barres et bloc gardent leurs couleurs.
- **Boutons** : fond opaque, fin contour clair et ombre. La bombe et la rune sans stock étaient à moitié transparentes ; elles se détachent
  maintenant, toujours en gris.
- **Lanternes** : une lueur ambrée et une petite flamme vacillent lentement et irrégulièrement, chacune à son rythme.
- **Lueur fixe** si l'appareil demande moins d'animations ou si sa batterie est à 20 % ou moins (quand le navigateur donne cette information).

[Petit écran 320 px](ticket-285/2-petit-ecran-320.jpg) · [Bombe, rune et mana disponibles](ticket-285/3-bombe-rune-mana.jpg) · [Ordinateur](ticket-285/4-ordinateur-1280.jpg) ·
[Six instants de la boucle](ticket-285/5-boucle-lanternes.jpg) · [Journal, Boutique, 430 px, tablette](ticket-285/6-journal-boutique-430-tablette.jpg)

## 2. À essayer

1. Recharge https://dig.lodygames.com et reste quelques secondes sur l'écran Dig : les deux lanternes vacillent.
2. Casse quelques blocs : les boutons autour du bloc doivent se distinguer du décor d'un coup d'œil. Gratuit, aucune attente.

**Régler sans redéploiement** : panel → Config → 🎨 Affichage.
- « Assombrissement du décor (%) » : 0 (dessin d'origine) à 40, réglé à 26.
- « Lanternes animées » : `off` donne une lueur fixe.

L'effet est visible au prochain chargement du jeu.

## 3. Vérifications

| Contrôle | Résultat |
|---|---|
| Lueur centrée sur la flamme peinte, à 320, 390, 430, 820 et 1280 px, et après redimensionnement | écart inférieur à 1 px |
| Contraste des textes, mesuré sur les pixels | 4,6 au minimum (objectif 4,5) |
| Clics | aucun intercepté par les lueurs, coup sur le bloc compté |
| Mouvement réduit | aucune animation, lueur présente |
| Passage en Boutique puis retour | lanternes retirées, puis revenues |
| Images par seconde pendant les coups, processeur ralenti 4 fois | 60 avec l'animation, 59 avec une lueur fixe (5 mesures chacun) |
| Vrai site après la mise en ligne, en invité (390 et 1280) | animation présente, aucune erreur |

- **Fluidité corrigée en route** : une première version très lissée était tombée à 54 images par seconde contre 59. La lueur avance maintenant par petits
  paliers, une dizaine de fois par seconde.
- **Pas vérifié** : un vrai téléphone, la consommation de batterie, une potion en cours d'effet et une rune active. Sur les captures, la bombe, la rune et
  le mana sont affichés « disponibles » pour l'essai, sans vrai stock.

## 4. Livraison

- **SHA** `develop` = `main` = servi : `9bd7bdc` (branche `feature/285-decor-lanternes`, `ee9fb4b`).
- **Tests locaux** : profil CRITIQUE, 397 fichiers sur 397, 3182/3182 verts en 23 min 12 s (arbre `39a0d1cc8f5a`) ; preuve réutilisée pour `develop` et la release.
- **GitHub Actions** : verts sur la [branche](https://github.com/ReC82/Dig/actions/runs/52979053137), [`develop`](https://github.com/ReC82/Dig/actions/runs/52982521639) et
  [`main`](https://github.com/ReC82/Dig/actions/runs/52982525726).
- **Données des joueurs** : deux lignes de réglage ajoutées, rien d'autre. Comptes, parties et classements identiques avant et après, sur une copie puis en production.
- **Sauvegarde vérifiée** : `dig-20261231-153308-pre-deploy-9bd7bdc.sqlite`.
- **Retour arrière** : voile à 0 et lanternes sur `off` dans le panel, ou « Habillage du jeu » = `classique` pour l'ancien thème ; code `65f9db8` sinon.
- **Refaire le contrôle visuel** : `test/e2e/decor-lanterns-285.e2e.js` (mode d'emploi en tête du fichier).
- **Nettoyage #138** : dossier de session (26,4 Mo), deux bases de test (11,1 Mo) et worktree de release (421,2 Mo) supprimés, worktree du ticket retiré, 0 échec.

## 5. Choix faits seul

- **Voile à 26 %**, juste au-dessus de ta fourchette de départ (15 à 25 %) : les lueurs rendent de la lumière autour des lanternes.
- **Pas de poussière ajoutée** : la neige de décembre passe déjà devant le décor.
- **Deux réglages au panel**, aucun nouveau menu pour le joueur.
- **Changelog** : `2026-12-31-lanternes-vivantes` (nouveauté mineure, tous). **Bientôt** : aucune annonce, la retouche est livrée directement.

## 6. Recette UX et API IA

- **Recette UX** : U1, U2, U4 à U9, U15 et U16 tenus ; U13 sans placeholder ; U14 tenu (animation lente, sans flash, mouvement réduit respecté). U3, U11,
  U12 et U17 : sans changement. À 320 px, pendant la Rage, le bas de la rangée « Bonus » reste coupé par la barre du bas, comme avant cette session.
- **API IA** : aucun appel IA ; le décor existant est réutilisé.

## 7. Décisions et suites

**Aucune décision nécessaire.** Classement : après lancement (présentation). Reste : ta recette.
