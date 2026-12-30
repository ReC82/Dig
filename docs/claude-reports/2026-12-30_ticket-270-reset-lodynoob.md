# Ticket #270 — LODYNOOB remet sa partie de test à zéro lui-même

https://github.com/ReC82/Dig/issues/270 — session du 30/12/2026

## 1. État réel

**EN LIGNE — réservé au compte de recette LODYNOOB — déployé en production (`8234c83`, 30/12/2026 09:55), en attente de recette**

Déjà livré : l'administrateur pouvait remettre un compte à zéro (#75), mais sans le village, les créatures, l'inventaire ni les objets ajoutés depuis novembre →
Cette session : LODYNOOB a son propre bouton, qui efface **toute** la partie. **La vraie remise à zéro n'a pas été lancée** : c'est à toi de la déclencher.

## 2. Où et comment

**Profil → Paramètres → tout en bas → « Réinitialiser ma partie de test »**, connecté avec LODYNOOB.

1. « Toute la progression sera effacée ; ton compte restera accessible », puis le bouton rouge.
2. Récapitulatif, pseudo exact à écrire (`lodynoob`), mot de passe du compte, « Tout effacer ».
3. La page se recharge sur l'écran de départ : 1 m, 0 pièce, tutoriel proposé. Le compte reste connecté.

À refaire autant de fois que voulu (10 tentatives par 10 minutes au plus). Aucun autre compte ne voit cette section ni ne télécharge son fichier.

**Dès la mise en ligne, avant même la première remise à zéro**, LODYNOOB sort du classement de la saison en cours (il y était deuxième sur deux).

## 3. Ce qui est effacé, ce qui reste

- **Effacé** : mine, pièces, gemmes, pioche, inventaire, village et chantiers, créatures et œufs, collections, souvenirs, badges, missions, épreuves, runes, bombes,
  potions, sceaux, bonus, minuteries, points rouges, tutoriel, notifications du téléphone, et la copie gardée par chaque appareil.
- **Gardé** : compte, e-mail, mot de passe, connexions, droit de recommencer, preuves anti-triche, journaux de sécurité, classements figés, langue de l'appareil.
- **Instantané** de chaque partie effacée, restaurable seulement par l'admin (fiche du joueur → 🧪 Essais de test → Restaurer).
- **Dons aux monuments** : le chantier garde les pierres données, sous un numéro anonyme.
- **Œuf de Noël** : comme pour une vraie inscription, il est offert de nouveau jusqu'au 31/12.

## 4. Différences avec un vrai joueur

- Hors classement : ni rang, ni lot, ni point de récompense ; introuvable dans les recherches de joueurs. Repéré dans l'admin par « 🧪 recette, hors classement ».
- **Refusés** : amis, compagnies, confréries, échanges, duels, dons aux monuments, commandes de la boutique de points, liaison Discord. Ces parcours se testent avec deux
  autres comptes ou avec les Essais rapides (confrérie, coups de main).
- Œufs et achats fonctionnent, mais sans consommer une édition limitée ni le stock commun ; les œufs portent un numéro à part.
- Non remis à neuf : la date d'inscription et la langue. L'écran de choix de la langue ne revient donc pas.

## 5. Sécurité

- Droit inscrit une seule fois au démarrage, pour l'identité exacte vérifiée en production (identifiant, pseudo et date d'inscription). Un compte recréé sous le même pseudo n'a rien.
- La requête ne contient aucun joueur cible : seul le compte de la session est concerné, les autres reçoivent « Introuvable ». Aucun pouvoir admin.
- Mot de passe revérifié, JSON et même origine exigés, page qui a la main, révision attendue, requête rejouable sans second effacement, tout ou rien.
- Refus si un lien avec un autre joueur est encore actif, pour ne rien modifier chez lui.

## 6. Prochains tickets : nouvelles tables

`test/qa-reset-270.test.js` échoue dès qu'une nouvelle table liée à un joueur n'est pas rangée (effacée, gardée ou partagée). Mode d'emploi : `docs/OPERATIONS.md`,
« Compte de recette LODYNOOB ».

## 7. Tests

- **Automatiques** : 8 parcours sur comptes fictifs — autres comptes et requêtes forgées, compte recréé, session fermée, confirmations, panne au milieu, trois remises à
  zéro de suite, ligne présente dans **chaque** table de progression puis comparaison avec une vraie inscription, compte tiers identique, trois requêtes simultanées,
  anciens appareils et sauvegarde hors ligne, restauration, œufs et classement.
- **Copie de la production** (détruite ensuite) : 53 tables vidées pour LODYNOOB, **aucune ligne d'un autre joueur modifiée**, totaux des monuments identiques,
  restauration complète.
- **Navigateur** : 23 contrôles, tous réussis (320 px en quatre langues, 390 px, PC) ; second appareil purgé, page restée ouverte bloquée. Non testé sur téléphone réel.
- **Tests locaux** : profil CRITIQUE, 366/366 fichiers, 2909/2909 verts en 19 min 38 s, exécutés une fois sur l'arbre `6b84689361ca`, preuve réutilisée pour develop et la livraison. Une première exécution avait 2 échecs, tous deux dans le nouveau test de ce ticket (heure comparée à la seconde près ; gagnant supposé entre des requêtes simultanées) ; corrigés, puis 9 passages réussis avant la relance complète.
- **GitHub Actions** : branche `bf9ca7a` success (https://github.com/ReC82/Dig/actions/runs/52712782000) ; develop `8234c83` success (https://github.com/ReC82/Dig/actions/runs/52715783586), même version poussée sur `main`.
- **Version servie** : `1.0.0+8234c83` sur les deux domaines ; sauvegarde vérifiée avant déploiement ; empreintes des comptes, parties, classements et saisons identiques avant et après ; aucune remise à zéro lancée.

## 8. Recette UX

U1, U2 : la section est repliée, l'avertissement tient en une ligne, les différences sont derrière ⓘ. U15, U16 : aucun défilement horizontal, aucun texte coupé, boutons et champs
d'au moins 44 px, clavier et lecteur d'écran (titres, champs nommés, erreurs annoncées). Écart voulu : le mot « test » figure dans le titre, comme demandé, pour ce seul compte.
U13, U14 : sans objet, aucun nouvel élément de jeu. Captures 320, 390 et PC relues.

## 9. Divers

- **API IA** : aucun appel IA.
- **Changelog joueur** : aucun (outil réservé à un compte). **Bientôt** : aucune annonce, pour la même raison. **Drapeaux** : aucun changé.
- **Retour arrière** : `63774d8`. Pour retirer seulement le droit : supprimer la ligne de `qa_accounts`.
- **Nettoyage** : 3 éléments supprimés (26,2 Mo : dossier de session avec les copies de la production, deux bases de test), 0 échec ; worktrees de livraison et du ticket retirés après intégration.
