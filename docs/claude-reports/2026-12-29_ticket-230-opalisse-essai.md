# Ticket #230 — L'Opalisse d'essai quitte ton espace

https://github.com/ReC82/Dig/issues/230 · Session DIGORCH du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`aed67fe`, 29/12/2026 05:09), en attente de ta recette.**

Déjà livré avant ce ticket (#225) : la vraie Opalisse, à trouver en minant. Cette session : ton Opalisse d'essai est retirée de ton compte.

Classement : **Après lancement**.

## Résultat
- **Ton Opalisse d'essai n'est plus dans tes Diglings.** Elle est archivée, pas supprimée. L'opération a eu lieu une seule fois, sur ton compte vérifié (numéro et pseudo). Aucune sortie n'était en cours.
- **Rien d'autre n'a changé chez toi** : tes 7 vrais Diglings, tes œufs et ton inventaire sont identiques. Le butin de ses anciennes sorties d'essai reste isolé, sans conversion.
- **L'essai animé reste ouvert à tous.** Son entrée montrait en permanence Opalisse, nom et image. Elle s'appelle maintenant « Essayer gratuitement : un Digling animé ». Opalisse n'apparaît que si tu l'ouvres, et un bouton « Quitter l'essai » le referme.
- **Tu peux trouver une vraie Opalisse, comme tout le monde.** Son œuf Cristal rare se cache sous les blocs ordinaires cassés à la main, dès 250 m, sans date de fin. Nom, type, rareté, régime et images sont inchangés. Chances et incubation suivent les règles de #225 : aucun œuf offert, aucune probabilité modifiée.

L'essai d'éclosion du panel admin peut toujours redonner une Opalisse d'essai, seulement si tu le demandes.

## Test à faire en jeu (30 s)
1. Recharge le jeu, puis Collection → Diglings → Mes Diglings. Attendu : plus d'Opalisse, tes 7 autres Diglings présents.
2. Touche « Essayer gratuitement : un Digling animé », puis « Quitter l'essai ». Attendu : Opalisse apparaît, puis l'essai se referme.

## Vérifications
- **Tests locaux** : profil CRITIQUE, 339 fichiers sur 339, 2655/2655 verts en 17 min 32 s (arbre `ef8c5b0c41aa`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52443098339 : success ; develop https://github.com/ReC82/Dig/actions/runs/52446187733 : success ; main https://github.com/ReC82/Dig/actions/runs/52446474707 : completed success.
- **Version servie** : `1.0.0+aed67fe` sur les deux domaines.
- **Règles** (`test/retire-test-opalisse-230.test.js`, 5 tests) : vrais Diglings et autre compte intacts, y compris une vraie Opalisse ; une seule exécution ; rien si le pseudo ne correspond pas ; vraie source ouverte.
- **Base réelle** : comparée à la sauvegarde juste après le déploiement, 319 tables sur 326 identiques. Les 7 autres : l'œuf et l'individu d'essai archivés, plus des lignes ajoutées dans cinq journaux.
- **Navigateur** (serveur de test, 320, 390 et 1280 px) : entrée neutre, ouverture et sortie correctes à chaque passage.

**Contrôle instable, à connaître** : le script navigateur des animations (#185) échoue par moments sur le sens de marche pendant un trajet. Il a aussi échoué une fois sur quatre passages comparatifs sans ce ticket. Il guette une étape de moins d'une seconde avec un affichage rafraîchi chaque seconde ; le code du trajet n'a pas été touché. Son contrôle de charge a dépassé le seuil une fois, avec deux navigateurs lancés ensemble.

**Non vérifié** : un téléphone réel et l'écran de ton propre compte (contrôlé dans la base seulement).

## Déploiement
`aed67fe` à 05:09, sur `develop` et `main`. Branche `feature/230-opalisse-essai`. Sauvegarde vérifiée : `dig-20261229-050907-pre-deploy-aed67fe.sqlite`.

**Pour revenir en arrière** : version `cce55c7`, sans toucher à la base. L'individu d'essai y resterait masqué, car cette version respecte déjà l'archivage.

Aucun drapeau modifié.

## Recette UX
Tenus : U1, U2, U4, U12, U13 (images existantes), U14, U15, U16, U17. Le premier rendu du bouton « Quitter l'essai » était gris ; il a été remis au style Dig avant la livraison.

## API IA
Aucun appel IA : l'œuf et l'illustration d'Opalisse existaient déjà.

## Changelog joueur
Aucune entrée : le retrait ne concerne qu'un compte et l'essai existait déjà. La vraie Opalisse est annoncée depuis le 28/12 (`2026-12-28-oeufs-caches`). Pas d'annonce Bientôt.

## Choix faits seul
- **Archiver plutôt que supprimer** : c'est le mécanisme déjà utilisé par la remise à zéro du panel, et l'historique reste complet.
- **Garder Opalisse dans l'essai animé** : c'est la seule espèce animée aujourd'hui.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket. Une vraie Opalisse s'affiche en image fixe, comme les autres Diglings : ouvrir les animations hors de l'essai dépend de ton avis sur #185.

## Nettoyage
Dossier de session (25,7 Mo), worktree du ticket (335,1 Mo), version de contrôle et copies de base supprimés. Aucun échec.
