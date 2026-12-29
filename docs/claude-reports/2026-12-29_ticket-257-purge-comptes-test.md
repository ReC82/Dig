# Ticket #257 — Purge définitive des comptes `testeur` et `test10`

Ticket : [#257 — [P0][Admin] Purger définitivement les comptes testeur et test10 et libérer leurs adresses email](https://github.com/ReC82/Dig/issues/257)

**État réel : Déployé en production (SHA e83512c) le 29/12/2026 à 17:38 — EN LIGNE, purge exécutée ; reste l'essai d'inscription du propriétaire. Pas de test en jeu.**

Déjà livré : la suppression des comptes de test jetables (#90), qui refusait `testeur` → Cette session : les deux comptes
nommés par le propriétaire sont supprimés en production et leurs adresses sont libres.

## 1. Résultat

| Compte | Supprimé | Pseudo libre | Adresse libre |
|---|---|---|---|
| `testeur` | oui | oui | oui |
| `test10` | oui | oui | oui |

Les inscriptions sont **ouvertes** : aucune invitation n'est nécessaire. Aucun nouveau compte n'a été créé, aucun e-mail n'a été
envoyé aux deux adresses.

## 2. Ce qui a été effacé

Compte de connexion (pseudo, adresse, mot de passe), sauvegarde, classements en direct, badges, souvenirs, œuf de Noël, missions,
portefeuille de points, commande de test annulée, statut Pionnier, invitations utilisées, suivi anti-bot, journaux de sécurité et
d'événements du compte. Aucune session ouverte ni lien de récupération n'existait encore.

Le pseudo a aussi été remplacé par « compte supprimé » dans quatre copies d'e-mails de fin de saison, un journal de missions, un
retour bêta et deux libellés d'invitation. La trace d'une première suppression de `test10` (10/11) a perdu pseudo et journaux copiés.

## 3. Ce qui reste, et pourquoi

| Trace | Contenu | Durée |
|---|---|---|
| Classement figé, une ligne par compte (saisons 8 et 9) | ancien numéro interne et score ; affiché « Compte supprimé » | permanente |
| Attribution de points de ces saisons et son mouvement de registre | ancien numéro interne, 5 points, plus aucun portefeuille | permanente |
| Trace de suppression | ancien numéro interne, date, nombre de lignes effacées | permanente |
| Retour bêta | texte sans auteur, sans appareil | permanente |
| Sauvegardes de la base | comptes complets, accès restreint | 14 jours sur la machine ; copie S3 privée : 30 jours selon le réglage documenté, non vérifiable d'ici |
| Dossier privé d'enquête #74 (copies de la base du 04 et du 05/11) | contient encore `testeur` | jusqu'à décision du propriétaire |

Le classement d'une saison close est protégé par une empreinte chaînée : retirer ou renuméroter une ligne invaliderait les saisons
suivantes de tous les joueurs. L'ancien numéro n'est jamais réattribué : rien ne relie un futur compte à l'ancien.

Si une sauvegarde d'avant la purge était restaurée un jour, la purge se rejouerait seule au démarrage. Un compte recréé sous le même
pseudo n'est pas visé.

## 4. Méthode

- `server/accountPurge257.js` : une fois au démarrage, une transaction par compte, tout ou rien. Le compte doit avoir le pseudo exact
  **et** la bonne empreinte (numéro, pseudo, date d'inscription).
- Refus prévu en cas de paiement, gain, objet venu d'un tiers ou référence inconnue : aucun cas rencontré.
- Les protections d'historique sont levées pour cette seule transaction, puis recréées et comparées à l'identique. Les verrous de
  l'administration (#90) ne changent pas.
- `server/rewardPoints.js` : le contrôle du registre ne signale plus comme un écart les points figés d'un compte supprimé.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 2731/2731 verts, 347/347 fichiers, 18 min 33 s, HOME isolé ; preuve réutilisée pour develop et la
  release (arbre `c65eb3381a2e`, identique).
- **GitHub Actions** : success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52562261992),
  [develop](https://github.com/ReC82/Dig/actions/runs/52565740165) et [main](https://github.com/ReC82/Dig/actions/runs/52565782685).
- **Répétition** sur une copie de la base avec le vrai démarrage de production : seules les lignes des deux comptes disparaissent.
- **Production après la purge**, comparée à la sauvegarde faite juste avant : 8 comptes → 6 ; les deux adresses et les deux pseudos sont
  libres selon les recherches utilisées par l'inscription ; aucune occurrence des adresses dans la base ; les comptes n'apparaissent plus dans la
  gestion des joueurs ; classements figés, attributions, portefeuilles, souvenirs, œufs, Diglings et stocks des autres joueurs identiques ;
  protections identiques ; empreintes de toutes les saisons et contrôle du registre valides ; base saine. Seul autre mouvement : une
  partie en cours, qui a progressé normalement.

Non vérifié : une vraie réinscription avec l'une des deux adresses, laissée au propriétaire comme demandé. Le parcours complet
(purge, ancienne session, ancien mot de passe et ancien lien refusés, réinscription avec la même adresse, progression vierge) est
couvert par `test/account-purge-257.test.js` avec un compte jetable.

## 6. Déploiement

- SHA sur `develop` et en production : `e83512c0be7da32c0277c056bdd6d9ce8597ed57` (branche `fix/257-purge-comptes-test`).
- Sauvegarde vérifiée avant déploiement : `dig-20261229-173827-pre-deploy-e83512c.sqlite`.
- Les deux domaines répondent 200 et servent `1.0.0+e83512c` ; aucun message d'erreur au journal.

Retour arrière du code possible (`84f10f7`) ; la suppression des comptes, elle, est définitive.

**Essai du propriétaire (1 min)** : ouvrir le jeu → Profil → créer un compte avec l'une des deux adresses. Attendu : inscription
acceptée, partie vierge. Dans un navigateur où l'on joue encore en invité, cette partie invitée est reprise par le nouveau compte : c'est
le fonctionnement normal, sans lien avec l'ancien compte.

Classement : **Après lancement** (aucun effet pour les joueurs).

## 7. Autres rubriques

- Changelog joueur et onglet Bientôt : aucune entrée, rien de visible pour les joueurs.
- API IA : aucun appel IA. Recette UX : aucun écran modifié. Drapeaux : aucun changé.
- Bilan de nettoyage : dossier de session (93,9 Mo, dont des copies privées de la base) et worktrees du ticket supprimés, 0 échec ; branche conservée.

## 8. Décision facultative

1. Le dossier privé d'enquête #74 contient encore `testeur` dans d'anciennes copies de la base. Le garder comme preuve
   (recommandé tant que #74 est ouvert), ou le supprimer ?

## 9. Reste à réaliser

Rien d'autre que l'essai d'inscription du propriétaire.
