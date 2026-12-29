# Ticket #220 — Le Bestiaire depuis Mes Diglings

https://github.com/ReC82/Dig/issues/220 · Session DIGORCH du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`fdc4949`, 29/12/2026 07:56), en attente de ta recette.**

Déjà livré : le Bestiaire, ouvert seulement depuis Collection → Diglings. Cette session : il s'ouvre aussi depuis le village.

Classement : **Après lancement**.

## Résultat
- **Bouton « 📖 Bestiaire n/t »** en haut de Mes Diglings, que la liste soit ouverte par la bulle de la carte ou par la maison.
- **Même bouton dans la maison**, sous Mes Diglings. Un joueur sans Digling y accède aussi.
- **Retour, à l'écran ou au téléphone** : espèce → Bestiaire → Mes Diglings → carte ou maison. La place dans la liste et dans la grille est gardée, comme la position et le zoom de la carte.
- **Italien** : la liste et le Bestiaire s'affichaient en anglais, ils sont maintenant traduits. Le reste des écrans Diglings (fiche, expéditions) est encore en anglais.

C'est le même Bestiaire que dans Collection, avec les mêmes données. Une espèce non découverte reste « ??? ». Collection n'a pas changé.

## Test à faire en jeu (1 min, téléphone)
1. Recharge le jeu → Village → la petite créature verte → « Bestiaire ». Attendu : la grille des espèces.
2. Descends, touche une espèce, puis Retour deux fois. Attendu : la grille au même endroit, puis Mes Diglings.
3. Encore Retour. Attendu : la carte, avec le même zoom.

## Captures
Serveur de test, comptes fictifs.

- 390 px, liste, Bestiaire, espèce, maison : ![](captures-220/telephone.webp)
- 320 px, avec et sans Digling, italien : ![](captures-220/petit.webp)
- PC : ![](captures-220/pc.webp)

## Vérifications
- **Tests locaux** : profil STANDARD, 98 fichiers sur 341, 874/874 verts en 3 min 05 s (arbre `51efbfac4477`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions**, suite complète : branche https://github.com/ReC82/Dig/actions/runs/52467315511 : success ; develop https://github.com/ReC82/Dig/actions/runs/52467782728 : success ; main : https://github.com/ReC82/Dig/actions/runs/52468528948 : success.
- **Version servie** : `1.0.0+fdc4949` sur les deux domaines.
- **Navigateur** (`test/e2e/bestiary-access-220.e2e.js`) : 42 contrôles réussis à 320, 390 et 1280 px. Parcours carte, maison et Collection ; avec Diglings, sans Digling, sans village ; cinq langues.
- **Base réelle** : 11 tables de joueurs identiques sur une copie démarrée avec cette version, puis en production face à la sauvegarde.

La première validation locale avait deux échecs : deux anciens tests comptaient quatre langues pour des textes que l'italien porte à cinq. Leur compte est ajusté.

**Non vérifié** : un téléphone réel.

## Déploiement
`fdc4949` sur `develop` et `main`, branche `feature/220-bestiaire-mes-diglings`. Sauvegarde vérifiée : `dig-20261229-075645-pre-deploy-fdc4949.sqlite`.

**Pour revenir en arrière** : version `a15938f`, sans toucher à la base. Aucune migration, aucun drapeau modifié.

## Recette UX
Tenus : U1, U2, U4, U12, U14, U15, U16. U13 : le livre 📖 reste l'emoji déjà utilisé dans Collection. U17 sans objet, aucune attente.

Écart vu hors du ticket (#193) : à 320 px, dans la maison, « 14 Diglings » dépasse un peu de sa tuile quand quatre portraits s'affichent.

## Choix techniques
- Le bouton est aussi dans la maison, sinon un joueur sans Digling n'aurait eu aucun accès depuis celle-ci.
- Dans le village, le retour est celui de l'en-tête : pas de second bouton « ← Bestiaire ».

## API IA
Aucun appel IA.

## Changelog et Bientôt
Changelog : `2026-12-29-bestiaire-mes-diglings`, publié 10 minutes après la mise en service. Bientôt : aucune annonce n'existait.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket.

## Nettoyage
Dossier de session et base de test supprimés (13,7 Mo), copie de la base et version de livraison retirées, aucun échec. Le worktree est retiré après l'intégration de ce rapport ; la branche est conservée.
