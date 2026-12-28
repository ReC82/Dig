# Ticket #221 — Saisons passées compactes, tri récent et recherche

https://github.com/ReC82/Dig/issues/221 · Session DIGORCH du 28/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`ad31ff3`, 28/12/2026 20:52), en attente de ta recette.**

Déjà livré : rien, c'était le premier passage sur ce ticket. Cette session : le ticket entier.

Classement : **Après lancement**.

## Résultat
**Collection → Semaine → « Saisons passées »** (anciennement « Archives — anciennes collections ») :
- **Une ligne par saison** : image d'un objet trouvé, nom, saison, progression x/7, et 🏆 si tu as le trophée. Tout est replié au départ.
- **La plus récente en haut**, selon les vraies dates de saison : S52, S51, S50, S49 aujourd'hui.
- **Recherche** par nom de collection, saison (« S50 »), année ou objet trouvé, sans tenir compte des accents ni des majuscules. Les lignes restent repliées et l'objet trouvé est nommé sous la collection. Il est entouré quand tu ouvres la saison.
- **Filtres** Toutes / Complètes / Incomplètes, cumulables avec la recherche. Le choix de l'année apparaîtra dès que tes saisons couvriront deux années.
- **Toucher une ligne** ouvre la saison seule à l'écran. Retour, celui du jeu ou du téléphone, ramène à la même ligne avec la même recherche et le même défilement.
- **La Collection des origines n'est plus affichée.** Tes objets, leurs dates et leurs drops ne changent pas.

La collection en cours reste en haut, inchangée.

## Test à faire en jeu (1 min)
1. Recharge le jeu, puis Collection → Semaine → « Saisons passées ». Attendu : une ligne par saison, S52 en haut, pas de Collection des origines.
2. Tape le nom d'un objet que tu possèdes. Attendu : seule sa saison reste, avec le nom de l'objet dessous.
3. Touche la ligne, puis fais Retour avec le téléphone. Attendu : ta recherche est toujours là.

## Vérifications
- **Tests locaux** : profil STANDARD, 140 fichiers sur 330, 1172/1172 verts en 6 min 32 s (arbre `89d50d113d50`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions** : develop `ad31ff3` success, https://github.com/ReC82/Dig/actions/runs/52372069978 ; main `ad31ff3` success, https://github.com/ReC82/Dig/actions/runs/52372955269.
- **Version servie** : `1.0.0+ad31ff3` sur les deux domaines.
- **Nouveaux tests** (`test/collection-archives-221.test.js`) : changement d'année, semaines 9 et 10, deux saisons closes la même semaine, dates manquantes, noms traduits, filtres cumulés.
- **Navigateur** (`test/e2e/collection-archives-221.e2e.js`), en 320, 390 et 1280 px : repli, tri, recherche, focus gardé pendant un rafraîchissement, Retour, état vide, anglais, objets du joueur intacts, aucune erreur.
- **En ligne** : même contrôle d'affichage avec le vrai catalogue et des objets simulés dans le navigateur, sans écriture.
- **Non vérifié** : un téléphone réel et ton propre compte.

**Données des joueurs** : aucune migration, aucune règle serveur modifiée. Les empreintes des comptes, sauvegardes et classements sont identiques avant et après le déploiement.

## Déploiement
Sauvegarde vérifiée : `dig-20261228-205241-pre-deploy-ad31ff3.sqlite`. Retour arrière : `70ca075`, sans effet sur les données. Aucun drapeau changé.

## Recette UX
U2, U15 et U16 tenus : pas de long texte, pas de défilement horizontal, touches d'au moins 44 px. U13 tenu : images existantes réutilisées. Aucune animation ajoutée, l'écran n'introduit pas de mécanisme de jeu.

## API IA
Aucun appel IA payant, aucune image créée.

## Changelog joueur
`2026-12-28-saisons-passees-compactes` (nouveauté mineure). Pas d'annonce Bientôt : la fonction est livrée directement.

## Choix faits seul
- **Saisons sans aucun objet** : elles restent absentes de la liste, comme avant. Une saison commencée mais incomplète est toujours affichée.
- **Objets jamais trouvés** : la recherche les ignore, pour ne pas révéler leur nom.
- **Semaine à cheval sur deux années** : S53 (28/12 au 03/01) est classée en 2026, comme son nom.
- **Saison sans date connue** : placée en fin de liste, jamais masquée.
- **Quitter l'onglet** remet la recherche et les filtres à zéro.

## Limites
- Les objets des origines se trouvent toujours en minant. Ils apparaissent dans la fenêtre de découverte, le Journal et le total du Profil, mais leur fiche n'est plus consultable ensuite. La pastille rouge de Collection ne s'allume plus pour eux.
- L'ancien parcours navigateur `collection-origins-archive-39n.e2e.js` décrit un écran disparu depuis #114. Il ne fait pas partie des tests automatiques et n'a pas été modifié.

## Fichiers
`public/js/collection.js` (tri, recherche), `public/js/main.js` (affichage), `public/css/style.css`, textes FR/EN/NL/ES/IT.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien.

## Nettoyage
**Nettoyage fin de ticket #221** : 2 élément(s) supprimé(s) (331.8 Mo) · libre 20.54 Go → 20.86 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-221-ZzPaGR (1.2 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-ad31ff3 (330.6 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-221 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après intégration de ce rapport ; la branche est conservée.
