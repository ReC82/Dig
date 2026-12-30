# Ticket #264 — Logo B « Digling de feu » et aide générale dans les Paramètres

https://github.com/ReC82/Dig/issues/264 · Session DIGORCH du 30/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`d22f4cc`, 30/12/2026 05:01), en attente de ta recette.**

Déjà livré : l'ancien logo « Lingot » et un bouton « ? » global dans l'en-tête. Cette session : le logo B que tu as choisi le remplace, et l'aide générale passe dans les Paramètres.

Classement : **Après lancement**.

## Résultat
- **Logo B dans l'en-tête** : 131 px de large au lieu de 102, toujours 40 px de haut. L'en-tête garde ses 48 px. À 320 px de large, le logo était réduit à 36 px ; il retrouve ses 40 px.
- **Bouton « ? » global retiré**. La cloche, la boutique, le trophée et le profil restent, dans le même ordre.
- **Aide complète conservée** : Profil → Paramètres, première ligne « Aide ». Les petits « ? » à côté des titres n'ont pas changé.
- **Tutoriel** : la dernière étape montre maintenant le Profil et indique ce chemin, en cinq langues.
- **Déclinaisons prêtes pour #272** : une version large et une version carrée du même logo. Aucune nouvelle génération ne sera nécessaire.

L'icône de l'application installée et l'écran de démarrage n'ont **pas** changé : c'est l'objet de #272.

## Test à faire en jeu (1 min, téléphone)
1. Recharge le jeu. Attendu : le Digling de feu et DIG! en lettres dorées en haut, sans « ? » à gauche.
2. Touche le Profil, puis Paramètres, puis Aide. Attendu : la fiche « Comment jouer ? » complète s'ouvre.
3. Touche Retour. Attendu : la fiche se ferme et tu es toujours dans les Paramètres.

## Capture avant et après
320, 360, 390 px, puis PC, sur un serveur de test : ![](captures-264/avant-apres.webp)

## Vérifications
- **Tests locaux** : profil CRITIQUE, 362 fichiers sur 362, 2878/2878 verts en 19 min 12 s (arbre `7e364415a612`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52672752175 : success ; develop https://github.com/ReC82/Dig/actions/runs/52675272943 : success ; main https://github.com/ReC82/Dig/actions/runs/52675582814 : success.
- **Version servie** : `1.0.0+d22f4cc` sur les deux domaines. Page réelle ouverte dans un navigateur à 390 px et sur PC : nouveau logo, plus de « ? », aide accessible, aucune erreur.
- **Base réelle** : copie de production démarrée avec cette version, puis base réelle comparée à la sauvegarde après le déploiement : comptes, parties, classements, saisons, ligues et suivi des coups identiques.
- **Navigateur, nouveau parcours** (`test/e2e/logo-264.e2e.js`) : cinq langues sur six tailles, de 320 px au PC, téléphone couché compris. Il contrôle la hauteur exacte, l'absence de chevauchement et de débordement, l'absence de saut au chargement, le logo hors ligne, l'accès à l'aide au toucher, au clavier et par Retour, et les « ? » contextuels.
- **Parcours existants verts** : en-tête (#194), navigation (#231) et Retour (#196).

- **`discord-access-50`** : vert, sans lien Discord configuré.

**Anciens parcours adaptés au nouveau chemin, mais qui ne vont pas au bout :**
- `tutorial` : s'arrête sur un rechargement, au même endroit avec la version d'avant.
- `help` : cherche dans Collection un « ? » qui n'y est plus.
- `ui-icons` et `ui-icons-67b` : attendent des éléments d'écrans déjà remaniés (Saison en bas, coffres dans Amélios).
- `profile-settings` : bloqué par une fenêtre de découverte.
- `install-prompt-96` : interrompu pendant le minage, avant d'atteindre l'Aide. L'entrée « Installer Dig » de l'Aide n'a donc pas été revérifiée ; son code n'a pas changé.

Seul `tutorial` a été comparé à la version d'avant. Plusieurs ne trouvaient plus de navigateur installé ; ce point est corrigé.

**Non vérifié** : un téléphone réel et Safari.

## Déploiement
`d22f4cc` sur `develop` et `main`. Branche `feature/264-logo-b`. Sauvegarde vérifiée : `dig-20261230-050127-pre-deploy-d22f4cc.sqlite`.

**Pour revenir en arrière** : version `54018f9`, sans toucher à la base. Aucune migration, aucun drapeau modifié.

## Recette UX
Tenus : U1, U2, U4, U12, U13, U14, U15, U16, U17. Boutons de l'en-tête : 44 px, sauf les deux de gauche, larges de 40 px sous 380 px comme avant. Aucune animation ajoutée : rien ne le demandait.

## API IA
2 appels, `gpt-image-2.5-sunburst`, 0,15 USD estimés, réussis au premier essai :
- le logo large, restauré en haute définition d'après ta planche ;
- la version carrée, d'après ce même logo.

Sources, référence et consignes : `art/logo/b-feu/`. Outil : `tools/logo/logo-b.js`.

## Changelog joueur
`2026-12-30-logo-digling-de-feu` (nouveauté). Pas d'annonce Bientôt : la livraison est immédiate.

## Choix faits seuls
- **Restauration HD plutôt qu'un simple découpage de la planche** : le B n'y mesure qu'environ 700 px de large, trop peu pour l'écran de chargement de #272.
- **Aide en première ligne des Paramètres** : aucun accès à l'aide n'y existait, et un joueur perdu doit la voir sans défiler.
- **Ancien logo conservé** : visible avec `?logo=a` dans l'adresse.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket. À prévoir ailleurs : remettre à jour les anciens parcours navigateur cités plus haut. Écran de chargement et icône d'application : #272, avec `digling-feu-large.webp` et `digling-feu-carre.webp` (`public/assets/logo/`). Pour une icône « maskable », il faudra ajouter une marge autour de la version carrée.

## Nettoyage
**Nettoyage fin de ticket #264** : 1 élément(s) supprimé(s) (19.9 Mo) · libre 19.42 Go → 19.44 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-264-yPiQJO (19.9 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-264 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- worktree de release retiré ; worktree du ticket : supprimé après l'intégration du rapport
