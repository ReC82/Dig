# #286 — Fin de la neige à minuit et œuf du premier du mois

Ticket : [#286 — [P0][Nouvel An 2027] Fin des flocons à minuit et œuf exclusif des missions du premier du mois](https://github.com/ReC82/Dig/issues/286)

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `1.0.0+5808d77`, 31/12/2026 à 16:23, avant minuit. L'œuf s'ouvre seul le 01/01 à 00:00. En attente de ta recette.  
Déjà livré : la neige de décembre et les missions du jour → Cette session : la neige s'arrête seule au Nouvel An, et finir toutes ses missions le 1er janvier donne un œuf exclusif.

## 1. Ce qui se passera

| Quand (heure de Bruxelles) | Effet |
|---|---|
| Avant le 01/01/2027 à 00:00 | La neige tombe encore. Aucun œuf, aucun encart. |
| 01/01/2027 à 00:00 | Neige et blocs de fête s'arrêtent, même sur une page restée ouverte. L'encart de l'œuf apparaît dans Quotidien. |
| Jusqu'au 01/01 à 23:59:59 | L'œuf arrive dès que le serveur voit la dernière mission du jour terminée. Rien à réclamer. |
| 02/01 à 00:00 | L'encart disparaît. |
| 1er février, puis chaque premier du mois | Même offre, seulement pour les comptes qui n'ont jamais reçu l'œuf. |

![Neige avant minuit, puis après](ticket-286/1-neige-avant-apres-minuit.jpg)
![Petit téléphone : encart, découverte, œuf obtenu, inventaire](ticket-286/2-telephone-320.jpg)

[Téléphone 390 px](ticket-286/3-telephone-390.jpg) · [Ordinateur](ticket-286/4-ordinateur.jpg)

- **Le Digling** : **Avelyr**, rare, type Cristal, herbivore, 18 h d'incubation. Statistiques et capacités du niveau des autres rares, aucun bonus de classement.
  Son nom et son image restent cachés dans le jeu jusqu'à l'éclosion.
- **L'œuf** se garde aussi longtemps que voulu et va dans l'incubateur ordinaire.

## 2. À essayer, le 1er janvier

1. Après minuit, écran **Dig** : plus aucun flocon ; le décor et les lanternes sont toujours là.
2. **Quotidien → Jour** : l'encart montre l'œuf, tes missions faites (par exemple 2/5) et le temps restant.
3. Termine toutes les missions du jour : une fenêtre annonce l'œuf. **Voir mon œuf** mène à sa carte, puis place-le dans l'incubateur (18 h).

Les missions sont celles du jour, sans coût ajouté. L'annonce arrive dans la cloche le 1er janvier.

## 3. Règles d'attribution

- **Preuve** : les compteurs du serveur, ou une mission déjà réclamée auprès du serveur. Une mission déclarée terminée par le seul navigateur ne compte pas.
- **Aucune mission attribuée** : pas d'œuf. Contrôle sur une copie de la base réelle : les 7 comptes en auraient 5 ou 6 le 1er janvier, et 500 comptes neufs simulés toujours 5.
- **Une fois par compte** : garanti par la base, même avec deux appareils, une nouvelle tentative, une éclosion ou une nouvelle saison. La remise à zéro de LODYNOOB garde
  cette trace : elle ne redonne pas d'œuf.
- **Panne le jour même** : au redémarrage, le serveur donne l'œuf aux journées réellement terminées, et à elles seules (40 jours en arrière au plus).
- **Heure** : celle du serveur. Des blocs reçus après minuit comptent pour le jour suivant ; une page ouverte envoie donc ses derniers blocs 4 secondes avant.

## 4. Ton réglage : la récurrence

Je l'ai laissée **active**, comme demandé : rater le 1er janvier ne prive personne définitivement. Panel → Diglings → Tests → « 🌅 Œuf des missions du premier du mois » :
on/off, « Chaque premier du mois », premier jour, mois exclus. Les prochaines dates y sont affichées.

## 5. Vérifications

| Contrôle | Résultat |
|---|---|
| Passage de minuit réel dans un navigateur, horloge décalée, 320, 390 et 1280 px | neige présente à 23:59:58, arrêtée à 00:00:01 sans recharger |
| Bornes : 31/12 23:59, 01/01 00:00 et 23:59:59, 02/01 00:00, 1er février, 1er mars, mois exclu | conformes |
| Connexion seule, missions partielles, zéro mission, progrès de la veille | aucun œuf |
| Trois demandes simultanées | un seul œuf, une seule fenêtre |
| Suite complète rejouée au 01/01 à 00:30, au 01/01 à 11:00 et au 01/02 | [verte](https://github.com/ReC82/Dig/actions/runs/52986166187) |
| Copie de la base réelle | décision appliquée une fois, aucun œuf donné, comptes, parties et classements identiques |

- **Corrigé en route** : une réponse lente du serveur retardait l'arrêt de la neige de quelques secondes. Le calcul part maintenant de l'envoi de la demande.
- **Limite** : une page ouverte **avant** cette mise en ligne et jamais rechargée peut garder la neige jusqu'à 30 minutes après minuit.
- **Pas vérifié** : un vrai téléphone, et la vraie nuit du 31, qui n'a pas encore eu lieu.

## 6. Livraison

- **SHA** `develop` = `main` = servi : `5808d77` (branche `feature/286-nouvel-an`, `fbb987a`), sur dig.lodygames.com et dig.lodylands.com.
- **Tests locaux** : profil CRITIQUE, 398 fichiers sur 398, 3195/3195 verts en 22 min 20 s (arbre `a79224331a08`) ; preuve réutilisée pour `develop` et la release.
- **GitHub Actions** : verts sur la [branche](https://github.com/ReC82/Dig/actions/runs/52986142926), [`develop`](https://github.com/ReC82/Dig/actions/runs/52989557234) et
  [`main`](https://github.com/ReC82/Dig/actions/runs/52989902099).
- **Données des joueurs** : une table vide, une espèce et un réglage ajoutés. Comptes, parties, classements, Diglings et œufs identiques avant et après, en production.
- **Vrai site après la mise en ligne**, en invité (390 et 1280) : aucune erreur, minuterie réglée sur minuit, rien sur l'œuf dans les données envoyées.
- **Drapeaux** : une ligne de plus dans l'audit, « Œuf des missions du premier du mois », ouverte à tous ; 0 à examiner.
- **Sauvegarde vérifiée** : `dig-20261231-162257-pre-deploy-5808d77.sqlite`.
- **Nettoyage #138** : dossier de session (142 Mo, dont les copies de la base), une base de test (956 Ko) et worktree de release supprimés, worktree du ticket retiré, 0 échec.

## 7. Choix faits seul

- **Rare, 18 h, sans quota** : assez spécial pour un cadeau, sans dépasser les œufs trouvés en minant. Réglable au panel comme les autres espèces.
- **Pas de rappel aux absents** : l'annonce et le bestiaire donnent la prochaine date, sans notification.
- **Changelog** : `2027-01-01-oeuf-premier-du-mois` (nouveauté majeure, inscrits), publiée à partir du 01/01 à 00:00. **Bientôt** : aucune annonce, l'offre commence dans quelques heures.
- **Nom** : libre dans le bestiaire, finale en -r, identique dans toutes les langues ; deux recherches web sans marque ni jeu du même nom (seul « Avelyn », un prénom, s'en approche).

## 8. Recette UX et API IA

- **Recette UX** : U1, U2, U4 à U9, U15 et U16 tenus (encart sous 110 px de haut, boutons de 44 px, rien de coupé en FR, NL et EN) ; U13 sans placeholder ;
  U14 tenu (courte animation, mouvement réduit respecté). ES et IT traduits, non relus sur captures.
- **API IA** : 2 appels réussis du premier coup, `gpt-image`, 0,16 USD estimés (œuf 0,07, créature 0,08). Budget décembre : 48,15 USD.

## 9. Retour arrière

Panel : décocher « Actif » suspend l'œuf sans toucher aux œufs donnés. Code : `9bd7bdc`, seulement après avoir décoché.
