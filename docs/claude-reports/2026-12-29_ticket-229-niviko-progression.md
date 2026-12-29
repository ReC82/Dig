# Ticket #229 — Niviko progresse et part en expédition comme les autres

https://github.com/ReC82/Dig/issues/229 · Session DIGORCH du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`cce55c7`, 29/12/2026 04:32), en attente de ta recette.**

Déjà livré avant ce ticket : Niviko, son œuf de Noël et ses deux sorties d'hiver. Cette session : Niviko gagne de l'XP et des niveaux, part en expédition ordinaire, et garde son monde en plus.

Classement : **Après lancement**.

## Résultat
**Comme les autres Diglings**
- Niveau, XP et historique sur sa fiche. Il part du niveau 1 : ses 7 sorties passées n'avaient jamais donné d'XP, rien n'a été inventé.
- Expéditions ordinaires dans tous tes lieux connus : même durée, même énergie, même bois garanti, mêmes chances de graines, 5 XP au retour. Ses trouvailles suivent son régime omnivore.
- Camp d'entraînement, sacoche et bonus de niveau. Aventures et vraies grottes : toujours ouvertes, et elles comptent maintenant pour son niveau.

**Le Monde de Niviko, en plus**
- La fiche a deux sections : « Expéditions » et « Monde de Niviko », avec le compteur 0 / 2.
- La Grotte du givre et la Clairière des étoiles ne changent pas : mêmes ressources, quantités, durée (15 min) et énergie (30), réservées à Niviko.
- La limite reste de 2 sorties par compte et par jour, remise à zéro à minuit, heure de Bruxelles. Ni le niveau, ni la sacoche, ni un second Niviko ou appareil ne la contournent, et ils n'augmentent pas ce butin.
- À 2 / 2, les expéditions ordinaires, le camp et les aventures restent possibles.
- Une seule activité à la fois par Digling.

**Pour les prochaines espèces d'événement** : leurs lieux et ressources se déclarent dans un seul fichier, `server/creatureWorlds.js`. Aucune autre espèce n'a été ajoutée. Aucune recette ne demande une ressource de Noël 2026.

## Test à faire en jeu (1 min)
1. Recharge le jeu, puis Collection → Diglings → fiche de Niviko. Attendu : « Niveau 1 », puis les deux sections.
2. Touche **Essayer le Digling de Noël (1 min)**, sous « Monde de Niviko ».
3. Fais une expédition ordinaire, puis les deux sorties spéciales. Attendu : niveau 2 après la première, puis 2 / 2, et l'expédition ordinaire repart quand même.

## Vérifications
**Vérifié automatiquement**
- **Tests locaux** : profil CRITIQUE, 338 fichiers sur 338, 2650/2650 verts en 17 min 09 s (arbre `f5ecd76ac842`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52439202031 : success ; develop https://github.com/ReC82/Dig/actions/runs/52441483410 : success ; main https://github.com/ReC82/Dig/actions/runs/52441778892 : success.
- **Version servie** : `1.0.0+cce55c7` sur les deux domaines.
- **Règles** (`test/event-diglings-229.test.js`, 9 tests) : égalité avec un autre Digling, bonus absents du monde exclusif, troisième sortie refusée sans débit, minuit à Bruxelles hiver et été, double envoi, second appareil, combat en grotte réelle, autres espèces refusées, interrupteurs, individu intact.
- **Navigateur** (serveur de test) : 33 contrôles sans erreur à 320, 390 et 1280 px, en quatre langues. Sept anciens parcours rejoués : six verts, le septième (aventures) est expliqué dans « Reste à réaliser ».
- **Copie de la base réelle** : deux démarrages sains, 14 tables de joueurs identiques. Même contrôle identique sur la production après le déploiement.

**Recette accélérée** : l'essai complet dure 22 à 27 s, joué en entier par la session. Mêmes règles que le vrai jeu, temps divisé par 720 (3 s au moins). Données isolées, rien de réel débité ou gagné. Un joueur qui n'a pas Niviko y accède depuis ses œufs, sans voir son nom.

**À observer à l'usage, sans bloquer** : le rythme réel des niveaux de Niviko.

**Non vérifié** : un téléphone réel et ton propre compte.

## Valeurs choisies

| Réglage | Valeur | Raison | Où le changer |
|---|---|---|---|
| XP d'une sortie dans le Monde de Niviko | 2 | Moins qu'une expédition ordinaire (5 XP), même ramené à la durée | Panel → 🏡 Mon village → Niveaux & forge |
| Récupération d'énergie de Niviko | 20 par heure, avant 30 | Même règle pour tous les Diglings | Réglage commun des expéditions |

La récupération plus lente est la seule baisse pour Niviko. Une expédition ordinaire lui coûte en échange 10 d'énergie, contre 30 pour une sortie spéciale.

## Déploiement
`cce55c7` à 04:32, sur `develop` et `main`. Sauvegarde vérifiée : `dig-20261229-043241-pre-deploy-cce55c7.sqlite`.

Drapeau : `world_trial` (l'essai rapide) fermé → test gratuit pour tous. Aucune restriction restante dans l'inventaire des drapeaux.

**Pour revenir en arrière** : version `83636b7`, sans toucher à la base. Une expédition ordinaire de Niviko en cours à ce moment donnerait son butin, mais pas d'XP.

## Recette UX
- **Tenus** : U1 (départs et compteur lisibles dès 320 px), U2, U4, U12, U13 (images existantes réutilisées), U14 (départ et retour animés, déjà en place), U15, U16, U17.
- **Partiel** : la fiche est longue à 320 px ; il faut défiler pour atteindre le Monde de Niviko. Les lieux ordinaires sont en grille avec un seul détail pour limiter la hauteur.
- **Corrigé au passage sur cette fiche** : le bouton « Partir à l'aventure » s'affichait en gris, sans style.

## API IA
Aucun appel IA. Total estimé de décembre : 37,77 USD.

## Changelog joueur
`2026-12-29-niviko-comme-les-autres` (nouveauté). Pas d'annonce Bientôt : livré directement.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket. Repéré en passant, sans effet sur le jeu :
- Le parcours navigateur des aventures (#188) s'arrête sur l'Atelier d'alchimie. Il échoue de la même façon sans ce ticket : l'atelier a changé de présentation avec #228 et ce script n'a pas suivi. Son contrôle des lieux a été adapté ici, puis pas rejoué.
- Un contrôle du parcours de la Maroquinerie (#213) échoue par moments, y compris sans ce ticket.

## Nettoyage
Dossier de session, worktree du ticket et worktree de la version livrée supprimés après l'envoi de ce rapport. Branche conservée.
