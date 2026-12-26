# Ticket #194 — [P2][UX] En-tête compact : retirer « Signaler un bug », regrouper Profil et Paramètres

https://github.com/ReC82/Dig/issues/194 · Session DIGORCH du 26/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`f974e99`, 26/12/2026 22:57), en attente de ta recette.**
Classement : **Après lancement**.

## Résultat
- **Bandeau BÊTA** : le bouton « Signaler un bug » est retiré. Il reste le statut, enfin lisible en entier à 320 et 390 px, et la croix, plus facile à toucher.
- **En haut à droite** : le Profil seul. L'engrenage est supprimé et rien ne le remplace.
- **Paramètres** : une ligne « Paramètres — Compte, mot de passe, langue, sons » est visible dès l'ouverture du Profil, sans défiler. Elle est aussi dans l'onglet Compte.
- **Retour** : depuis les Paramètres, on revient au Profil s'ils ont été ouverts de là, sinon à l'onglet d'origine. Cela vaut pour le bouton Retour du jeu et celui du téléphone.
- **Place gagnée** : tout le jeu remonte de 12 px. L'en-tête passe de 54 à 48 px, et l'espace avant les compteurs de 14 à 8 px.

| Boutons (largeur × hauteur) | Avant | Après |
|---|---|---|
| Aide, cloche, boutique à 320 px | 35 × 44 | 40 × 44 |
| Profil à 320 px | 36 × 44 | 44 × 44 |
| Tous à 390 px et sur PC | 44 × 44 | 44 × 44 |
| Croix du bandeau | 21 × 20 | 44 × 26 |

![320 avant et après, 390 avant et après, Profil à 390](img/2026-12-26_ticket-194-entete.webp)

**Conservé** : formulaire de signalement (Profil → Paramètres → Bêta), signalements déjà reçus, serveur, logo, régime bêta, écrans Profil et Paramètres, liens directs.

Fichiers : `public/index.html`, `public/css/style.css`, `public/js/main.js`, `public/js/beta.js`, textes (FR, EN, NL, ES, IT), `server/uiIcons.js` (description du pictogramme dans l'atelier).

## Vérifications
- **Tests locaux** : profil CRITIQUE (à cause de `server/uiIcons.js`, partagé), 293/293 fichiers, 2252/2252 verts en 14 min 51 s, arbre `2efce2656504`. Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : branche `8f4147c` success (https://github.com/ReC82/Dig/actions/runs/52014069396) ; develop `f974e99` success (https://github.com/ReC82/Dig/actions/runs/52014074168) ; main `f974e99` : success (https://github.com/ReC82/Dig/actions/runs/52014579550).
- **Parcours Chromium** : nouveau `header-194` 37/37 (5 langues × 320, 390 et PC, puis tous les retours) ; `profile-settings` 56/56 ; `navigation-155` et `profile-compact-115` verts.
- **Parcours incomplets** : `back-nav-196` a 51 contrôles réussis et 1 échec, « bouton Acheter trouvé (rayon bombes) » ; `help` s'arrête sur un « ? » introuvable dans Collection. Ces deux écrans ne sont pas modifiés ici. Je n'ai pas rejoué ces deux points sur l'ancienne version, donc leur cause n'est pas établie.
- **Parcours adaptés mais non rejoués** : `diglings-collection-192`, `decimal-damage`, `beta-first-minute` (seul le chemin vers les Paramètres y change).
- **En production** : page chargée à 320, 390 et sur PC, mêmes dimensions qu'en test.
- **Non vérifié** : téléphone réel ; changement d'adresse e-mail à l'écran (masqué sur le serveur de test, qui n'envoie pas d'e-mail ; code non modifié).

Pour rejouer : `node --test test/profile-nav.test.js` ; parcours : en-tête de `test/e2e/header-194.e2e.js`.

## Déploiement
- Branche `feature/194-entete-compact`, SHA `develop` et déployé : **`f974e99`**. Version servie : `1.0.0+f974e99` sur les deux domaines.
- Aucune migration. Copie de la base démarrée sur la release : données identiques avant et après. Après déploiement : données joueurs identiques à la sauvegarde, contrôle de la base correct, aucune erreur au journal.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-225723-pre-deploy-f974e99.sqlite`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 7f2f6fc` puis `sudo systemctl restart dig`.

## Test à faire dans le jeu (2 min, sur téléphone)
1. Recharger la page. En haut : aide, cloche, boutique, logo, puis le Profil seul à droite. Le bandeau BÊTA n'a plus que sa croix.
2. Toucher Profil : la ligne « Paramètres » est visible sans défiler. L'ouvrir : langue, mot de passe et déconnexion sont là.
3. Faire Retour : tu reviens au Profil. Encore Retour : tu reviens à la mine, sur le même bloc.

## Choix faits seul
- **Boutique laissée à côté de la cloche**, comme tu l'avais décidé avec #134. La mettre à la place de l'engrenage aurait recréé deux icônes à droite.
- **À 320 px seulement, le logo est décalé de 20 px vers la droite**, à taille inchangée, pour élargir les trois boutons de gauche.
- **Signalement gardé dans les Paramètres** : le ticket ne demande que son retrait du bandeau.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Suivi
- **Changelog joueur** : `2026-12-26-entete-compact` (nouveauté, mineure).
- **Onglet Bientôt** : rien, livré directement actif. **Drapeaux** : aucun touché.
- **API IA** : aucun appel IA. La ligne Paramètres reprend l'icône déjà appliquée dans le jeu.
- **Recette UX** : captures relues à 320, 390 et PC ; aucun débordement ni chevauchement, action visible sans défiler, libellés accessibles dans chaque langue. U13 et U14 : aucun nouvel élément de jeu, aucune animation ajoutée.
- **Repéré, non corrigé** : à 320 px, l'étiquette de rareté touche le bouton Journal. C'était déjà le cas avant ; à voir avec #195.
- **Nettoyage** : dossier de session (12,8 Mo, base de test comprise) et dossier de release supprimés ; dossier de travail du ticket retiré après intégration, branche conservée. Aucun échec.
- **Reste à faire** : rien dans ce ticket.
