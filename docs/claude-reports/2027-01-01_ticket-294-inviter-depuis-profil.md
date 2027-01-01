# #294 — Inviter des amis depuis l'aperçu du profil

Ticket : [#294 — [P2][UX Parrainage] Inviter des amis directement depuis l'aperçu du profil](https://github.com/ReC82/Dig/issues/294)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous), `c953469`.** En attente de ta recette.

Déjà livré : invitation prête à partager, mais dans Profil → Compte (#278) → Cette session : elle est juste sous ton pseudo, dès l'ouverture du profil.

- SHA sur `develop` et `main` : `c95346922dbff7874e336e0340c3d97e1c5ac84c`
- Branche : `feature/294-inviter-depuis-profil`
- Classement : **Après lancement**

## À essayer dans le vrai jeu (20 à 30 secondes)

**Bouton Profil en haut à droite → Aperçu → « Partager mon invitation ».** C'est gratuit et immédiat.

1. La feuille de partage du téléphone s'ouvre avec le message et ton lien. Tu peux annuler : rien ne part.
2. « Copier le lien » copie ton lien seul et affiche « Lien copié ✔ ».

Sur un navigateur sans feuille de partage, le même bouton affiche **WhatsApp** et **Copier le message** (pour Discord).

## Ce qui change pour le joueur

- Une carte « Inviter des amis » entre l'identité et Paramètres, avec le lien personnel lisible en entier.
- La ligne « Pour un nouveau joueur, avec ton lien personnel » la distingue de « Amis », plus bas, qui concerne les joueurs déjà inscrits (#247).
- Partage refusé par l'appareil : le message est copié, et WhatsApp et la copie s'affichent.
- Copie impossible : le message s'affiche, déjà sélectionné.
- **ⓘ** ouvre le suivi complet (amis inscrits, récompense, œuf, règles). Cet écran reste aussi accessible par Compte.
- **LODYNOOB**, comptes bloqués ou parrainage en pause : aucune carte. Compte en donne la raison.
- **Invité** : aucune carte. **Fiche publique d'un joueur** : ni lien ni code.

## Ce qui ne change pas

Code, adresse du lien, message, rattachement des inscrits, récompenses, plafond et règles d'éligibilité. Aucun fichier serveur du parrainage n'est modifié. Aucune migration, aucune donnée joueur touchée.

## Vérifications

| Contrôle | Résultat |
|---|---|
| Tests locaux | Profil STANDARD : 1256/1256 verts, 150/408 fichiers, 7 min 25 s (arbre `e9b19aae7c6a`), sur `develop` ; preuve réutilisée pour la release. Un premier passage avait échoué, voir ci-dessous |
| GitHub Actions | Suite complète verte : [branche](https://github.com/ReC82/Dig/actions/runs/53165021522), [develop](https://github.com/ReC82/Dig/actions/runs/53167178199), [main](https://github.com/ReC82/Dig/actions/runs/53167204715) |
| Version servie | `1.0.0+c953469` sur les deux domaines, aucune erreur au journal, `quick_check` ok |
| Copie de la base de production | Empreintes de 8 tables (comptes, sauvegardes, classements, parrainage…) identiques avant et après démarrage ; production identique à la sauvegarde après déploiement |
| Sauvegarde avant déploiement | Vérifiée : `dig-20270101-173812-pre-deploy-c953469.sqlite` |
| Parcours navigateur (serveur de test) | Tout réussi en 320 (NL, IT), 390, 430 (ES) et PC, plus compte non éligible et invité |

**Premier passage rouge** : 1240/1241. `test/antibot-lot-c.test.js` a dépassé le délai de 120 s, sans assertion en échec. Ce fichier est un calcul de 88 s, et une installation de paquets lancée par la session tournait en même temps. Seul, il passe 16/16. L'étape prévue sur `develop`, sans autre charge, a tout validé. Même cas que #177. Ce fichier reste proche de sa limite sur cette machine : l'alléger demanderait un ticket dédié.

Le parcours couvre : lien identique au code du compte, partage complet, annulation sans effet, partage refusé, choix WhatsApp et copie, copie impossible, ⓘ puis retour, code inchangé, fiche publique sans code.

**Simulé ou non vérifié** : le partage natif et le presse-papiers sont simulés et WhatsApp est intercepté. Aucun essai sur un vrai téléphone.

Rejouer les contrôles : `NODE_ENV=test node --test test/invite-profile-294.test.js`, et `test/e2e/invite-profile-294.e2e.js` (commande en tête du fichier).

## Recette UX

Captures revues en 320, 390, 430 et PC. Tenus : U1 (action visible sans défiler, même à 320×640), U2, U5 (44 px au moins), U6, U7, U9, U12, U15, U16. U3 : les règles restent derrière ⓘ. U13 : aucun nouvel élément de jeu, pictogrammes utilitaires existants. U14 : confirmation écrite dans la carte, sans fenêtre.

À 320 px, le lien tient sur deux ou trois lignes plutôt que d'être coupé.

## API IA

Aucun appel IA.

## Changelog et Bientôt

- Changelog : `2027-01-01-inviter-depuis-profil` (nouveauté mineure, inscrits).
- Bientôt : aucune annonce, la fonction est livrée dans la même session.
- Points « nouveau » : aucun, c'est un raccourci vers une fonction existante.

## Choix faits seul

- **WhatsApp et la copie du message sont repliés** tant que la feuille de partage fonctionne, pour garder la carte courte.
- **La carte disparaît** si le compte n'a pas de lien, au lieu d'afficher un message d'indisponibilité en haut du profil.
- **Mêmes fonctions que #278** pour partager et copier : un seul mécanisme à maintenir.

Fichiers : `public/js/main.js`, `public/css/style.css`, `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js`. Tests : `test/invite-profile-294.test.js`, `test/e2e/invite-profile-294.e2e.js`.

## Retour arrière

Revenir à `e5ca9fa` (code seulement, aucune donnée concernée).

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage (#138)

**Nettoyage fin de ticket #294** : 3 élément(s) supprimé(s) (441.3 Mo) · libre 17.45 Go → 17.87 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-294-Q1kCDP (2.5 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-294/server/data/test-294.sqlite (4.0 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-294 (434.8 Mo)
