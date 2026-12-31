# #292 — [P2][Diglings/Quête] Grimoire des voiles

https://github.com/ReC82/Dig/issues/292

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, version servie `24c6922` (31/12/2026 22:50). En attente de recette. Classement : **après lancement**.

Déjà livré : 9 types de Diglings, œufs cachés, Épreuves, Récoltes et Découvertes → Cette session : une page déchirée à reconstituer, une incantation gratuite et un œuf d'un dixième type, Esprit.

## À essayer dans le vrai jeu

1. **Collection → 📖 Grimoire** : page vide, 0 / 5, une seule piste (« Dans la mine »).
2. Mine à la main à 40 m ou plus bas. Le premier morceau arrive en 120 blocs ordinaires au plus : une fenêtre s'ouvre, puis **Ouvrir le Grimoire** montre les quatre autres pistes.
3. Trouve les autres morceaux au fil de tes parties : 2 par jour au plus, donc **3 jours au minimum**.
4. À 5 / 5 : remets les morceaux en place → **Prononcer l'incantation** → relie les cinq signes. L'œuf apparaît, à couver quand tu veux (24 h).

Coût : aucun. Rien n'est consommé, et la page reste dans le Grimoire.

Facultatif, essai rapide (30 s) : Paramètres → Bêta → Essais rapides → Grimoire. Il montre seulement l'assemblage et l'incantation, sans rien donner.

Captures : [390](ticket-292/telephone-390.webp), [320](ticket-292/telephone-320.webp), [PC](ticket-292/pc-1280.webp).

## Où se trouvent les morceaux

| Morceau | Action réelle | Chance | Garanti à |
|---|---|---|---|
| Mine | bloc ordinaire fini à la main, dès 40 m | 1,5 % | 120 blocs |
| Épreuves | première réussite d'un niveau, ou une vague de Survie | 40 % | 3 |
| Récolte | butin récupéré | 20 % | 6 |
| Découverte | trouvaille récupérée | 35 % | 3 |
| Cultures | culture ou fruit récolté | 20 % | 6 |

- **Personne n'est bloqué** : une fois le morceau de la mine trouvé, chaque série de 250 blocs donne un morceau manquant. En minant seulement : 1 120 blocs au plus pour toute la page.
- **Plafond du jour** : les actions comptent encore, et une garantie atteinte est servie à la prochaine action du lendemain.
- **Départ à zéro pour tous** : les blocs minés avant la mise en ligne ne comptent pas.

Durée simulée avec le vrai barème (4 000 comptes par profil) :

| Profil | Médiane | Lent (5 %) |
|---|---|---|
| Nouveau, 150 blocs par jour, mine seule | 7 jours | 8 jours |
| Occasionnel, 60 blocs par jour | 14 jours | 18 jours |
| Régulier ou avancé | 3 jours | 3 jours |

Ces valeurs sont mon choix, provisoire et réglable : panel → 🧩 Épreuves → **Grimoire des voiles**.

## Règles tenues

- **Un seul œuf par compte**, même après éclosion, renvoi, nouvelle saison ou remise à zéro du compte de recette. Quatre incantations envoyées en même temps depuis deux sessions du même compte donnent un œuf.
- **Le serveur décide de tout** : page incomplète ou signes incomplets refusés. Si l'œuf ne peut pas apparaître, rien n'est perdu.
- **Rien d'autre ne bouge** : un morceau trouvé ne modifie aucune autre table (œufs, gemmes, graines, sceaux, butins). Tables de #266 et #288 non touchées.
- **Espèce secrète** jusqu'à l'éclosion, dans l'écran, l'inventaire et l'API du joueur. Provenance affichée : « Incantation — Grimoire des voiles ».
- **Indépendant de la magie #263** : ni mana, ni signe en Z.

## Type Esprit

Dixième type, **neutre** : aucun avantage en combat, jamais malade à cause du climat, vitesse de voyage moyenne, sceaux universels. Il gagne seulement les bienfaits du climat « tous les types ». Total de statistiques dans la fourchette des autres épiques. Les quotas des neuf autres types sont inchangés.

La grille du bestiaire dans le panel compte donc 50 cases, dont 4 vides pour Esprit, sans obligation de les remplir.

**Nom** : le nom proposé dans le ticket est écarté, trop proche d'une créature d'un jeu connu. Le nom retenu est unique, finit en -yth, est identique dans toutes les langues, et ma recherche web n'a trouvé ni marque ni sens gênant. Il figure dans l'annexe privée du rapport.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 406 fichiers sur 406, 3261/3261 verts en 22 min 55 s. Arbre `af56ea460bf7`, preuve réutilisée pour develop et la release. Un premier passage avait trois échecs : des listes figées (types, onglets, tables) à étendre.
- **GitHub Actions** : branche : success, https://github.com/ReC82/Dig/actions/runs/53040757324 · develop : success, https://github.com/ReC82/Dig/actions/runs/53043639828 · main : success, https://github.com/ReC82/Dig/actions/runs/53043915297
- **Parcours navigateur** (`grimoire-292`, base de test) : tout vert à 320 (toucher), 390 (glissé) et PC (clavier), plus la carte du panel. Les morceaux y sont placés en base ; le tirage réel est couvert par les tests serveur.
- **Vraies actions testées avec leur moteur** : minage, Récolte, culture, incubation, éclosion, départ en Récolte. Épreuves, verger et Découverte : le branchement est vérifié, pas une partie complète.
- **Corrigé avant la mise en ligne** : la quête serait restée fermée jusqu'au redémarrage suivant ; le journal ignorait les morceaux ; un rafraîchissement pouvait interrompre l'incantation.
- **Non vérifié** : téléphone réel, quête complète jouée sur plusieurs jours.

## Recette UX

Captures relues à 320, 390 et PC. Tenus : U2 et U15 (essentiel d'abord, règles derrière ⓘ, aucune mention de bêta), U16 (six onglets sur deux lignes, aucun défilement horizontal), U13 (visuels originaux), U14 (lumière puis œuf ; image fixe si le téléphone demande moins d'animations). À 320, le bouton principal reste visible et recouvre une partie de la page. Les pistes non trouvées gardent un pictogramme.

## API IA

3 images `gpt-image-2.5-flare`, une par appel, sans nouvel essai : créature 0,083 USD, œuf 0,075 USD, page 0,056 USD, soit **0,21 USD**. Les cinq morceaux sont découpés dans la page, sans appel. Total de décembre : 48,90 USD estimés, crédits non épuisés. L'état de la recharge automatique se vérifie seulement dans ton tableau de bord OpenAI.

## Déploiement

- `db4ca12` → `24c6922`. Sauvegarde vérifiée : `dig-20261231-225030-pre-deploy-24c6922.sqlite`.
- Copie de la base, puis production : empreintes des comptes, parties, saisons et classements identiques, `quick_check` ok. Les deux adresses répondent 200, aucune erreur au journal.
- Drapeaux : `grimoire` absent → **public** ; `grimoire_trial` absent → **test**. Audit : 0 à examiner.
- Arrêt : panel → drapeau `grimoire` sur OFF, morceaux et œufs conservés. Le faire **avant** tout retour au code `db4ca12`.

## Annonces

Changelog : `2026-12-31-grimoire-des-voiles` (nouveauté, majeure). Point « nouveau » sur l'onglet Grimoire. Bientôt : rien à ajouter, la fonction est livrée directement.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à faire

Rien d'obligatoire. D'autres pages peuvent s'ajouter plus tard sans refaire la quête, sur demande.

## Nettoyage

**Nettoyage fin de ticket #292** : 5 élément(s) supprimé(s) (471.5 Mo) · libre 16.88 Go → 17.34 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-292-OTjsqD (25.2 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-292/server/data/test-trial-hub-269-727961.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-292/server/data/test-trial-hub-269-743134.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-292/server/data/work-292.sqlite (10.3 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-24c6922 (434.1 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-292 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
