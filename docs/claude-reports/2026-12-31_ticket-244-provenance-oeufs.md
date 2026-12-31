# Ticket #244 — Provenance vérifiée d'un œuf trouvé en minant

- Ticket : [#244](https://github.com/ReC82/Dig/issues/244) — [P2][Diglings/Journal] Indiquer la provenance vérifiée d'un œuf trouvé en minant
- **Statut : EN LIGNE — BÊTA RÉELLE (tous)** — en attente de recette — déployé (SHA `ad6120c`)****
- Déjà livré : œufs cachés, fossiles et journal, mais sans dire d'où venait l'œuf → Cette session : source, profondeur et bloc certain affichés partout où l'œuf apparaît, et réponse sur l'œuf du 29/12.
- Classement : **Après lancement**.

## 1. L'œuf du 29/12 à 12:23 : c'était une Vieille caisse

**Le bloc source est une Vieille caisse (Commun), à 529 m.** Ce n'est ni le Rubis, ni un légendaire, ni le Paquet cadeau. Audit en lecture seule sur le compte du propriétaire.

| Heure (Bruxelles) | Fait enregistré par le serveur | Source |
|---|---|---|
| 12:23:06 | un Granite validé | mouvements d'inventaire |
| 12:23:19 | bloc n° 3667, coffre commun cassé à **529 m** | bonus Trésors (contrôlé par le serveur) |
| 12:23:30 | œuf attribué : **1 seul bloc** tiré, profondeur validée 530 m (le bloc suivant) | provenance de l'œuf |
| 12:23:30 | bloc festif annoncé (cassé à 12:25:43) | blocs festifs |
| 12:24:54 | Rubis validé, donc cassé après l'œuf | mouvements d'inventaire |

- Le coffre a été ouvert juste après une autre sauvegarde (moins de 3 s). Il a donc été compté à la sauvegarde suivante, 11 s plus tard. Les compteurs de deux sauvegardes de la base le confirment : une seule Vieille caisse cassée ce matin-là, et seulement deux blocs comptés jusqu'à l'œuf inclus (le Granite, puis elle).
- Œuf **caché, peu commun, type Foudre**, édition ouverte, attribué une seule fois. Aucune anomalie : le gain est conservé.
- **Règles actuelles, inchangées** : les œufs cachés viennent des blocs **non légendaires** cassés à la main. Rubis (épique), coffres et blocs festifs en font partie. Les légendaires ont leur tirage à part (fossiles, 10 %). La rareté de l'œuf ne dépend pas de celle du bloc.
- La fiche de ce Digling affiche « bloc non enregistré » : ce recoupement a été fait à la main, et le ticket interdit de compléter un ancien œuf par déduction.

## 2. Ce qui change pour les joueurs

- **Journal**, par exemple : « Tu as trouvé un œuf caché ! 🥚 🌬️ Air · Peu commun · Rubis (Épique) · 529 m ». Si plusieurs blocs sont possibles : « vers 529 m · bloc exact indéterminé ». Une seule ligne, même après un rechargement ; si l'annonce s'est perdue, elle est notée à l'ouverture suivante (24 h).
- **Fenêtre de découverte** et **fiche de l'œuf** : même information.
- **Fiche du Digling → Aperçu** : date, heure et provenance, y compris pour les œufs déjà éclos.
- **Aide « D'où viennent les œufs ? »** dans Objets spéciaux, avec les taux réglés au serveur.
- **Correction** : un œuf caché était intitulé « Œuf fossilisé » sur sa fiche ; il s'appelle maintenant « Œuf caché ».
- **Graines du verger (#241)** : le journal nomme aussi le bloc quand il est prouvé. La profondeur était celle du bloc suivant (un mètre de trop) ; elle est corrigée pour les nouvelles graines.
- FR, EN, NL, ES et IT. L'espèce reste secrète jusqu'à l'éclosion.

## 3. Quand le bloc est-il nommé ?

Il faut que tout soit vrai depuis le passage précédent : un seul type de bloc possible, ce type validé par le serveur (la preuve qui crédite déjà l'inventaire), publié et présent à cette profondeur. La profondeur est exacte seulement si un seul mètre a été descendu ; sinon « vers ».

- **Limite** : le type vient du compteur de la partie, borné par les validations du serveur. Il a la même fiabilité que l'inventaire, pas celle d'un bloc rejoué par le serveur.
- Une trouvaille faite dès la première sauvegarde après la mise en ligne affichera « bloc non enregistré ».
- Œufs de palier, de grotte, de Noël ou de parrainage : source affichée, jamais de matériau. Premier œuf : « trouvé en minant à la main », sans bloc.
- **Tirages, garanties, quotas et taux inchangés** : un test compare 400 blocs avec et sans ce relevé, résultats identiques.

## 4. Technique

- `server/blockProof.js` (nouveau), `server/creatures.js`, `server/orchard.js`, `public/js/creatures.js`, `main.js`, `village.js`, `creatures.css`.
- Migration par ajout seul : `last_types` (curseurs fossiles, cachés, verger) et `block_id` (graines). Aucun œuf existant réécrit.
- Branche `feature/244-provenance-oeufs`. SHA sur `develop` : `ad6120c6120076a6446c1476d6e6011fc94a6729`.
- Tests : `test/egg-origin-244.test.js` (11) ; parcours navigateur `test/e2e/egg-origin-244.e2e.js`.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 383/383 fichiers, 3061/3061 verts en 20 min 54 s (arbre `a489062b6aaa`). Preuve réutilisée sur `develop` et la release, contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52872220854) success, suite complète ; [develop](https://github.com/ReC82/Dig/actions/runs/52873789792) et [main](https://github.com/ReC82/Dig/actions/runs/52874109776) success (preuve réutilisée).
- **Navigateur** (Chromium) : 320 FR, 320 IT, 390 NL et PC EN, sans erreur ni débordement. L'attente du script a été ajustée ensuite, sans nouvelle exécution complète.
- **Copie de la base de production** : 6 tables de joueurs identiques avant et après démarrage (nombre de lignes et empreinte), seules les 4 colonnes prévues ajoutées, copie supprimée.
- **Version servie** : `1.0.0+ad6120c` sur les deux domaines.

- **Non vérifié** : téléphone réel ; aucun œuf n'a été trouvé par hasard en production pendant la session. Le cas « bloc nommé » est prouvé par les tests et par des œufs de test dans le navigateur.

## 6. Déploiement

- Déployé le 31/12/2026 à 01:53 (Bruxelles), version précédente `2ef74c0`. Sauvegarde vérifiée : `dig-20261231-015307-pre-deploy-ad6120c.sqlite`.
- Après déploiement : les deux domaines répondent 200, journal du service sans erreur, base saine, mêmes empreintes de données joueurs.
- Retour arrière : revenir à `2ef74c0` et redémarrer. Les colonnes ajoutées sont ignorées par l'ancienne version.

## 7. Test à faire dans le jeu (30 s)

1. Collection → Diglings → ton Digling de type Foudre éclos de l'œuf du 29/12 → **Aperçu** : « Trouvé le mar. 29 déc., 12:23 · Œuf caché · vers 530 m · bloc non enregistré ».
2. Collection → Inventaire → Objets spéciaux → **« D'où viennent les œufs ? »**.
3. Au prochain œuf trouvé en minant : le journal nomme le bloc s'il est certain.

Pas d'essai rapide ajouté : la fiche existante montre déjà le résultat sans attendre un nouvel œuf (règle #219 du 30/12, qui rend ces essais facultatifs).

## 8. Recette UX

- Tenus : U2, U15, U16 (une ligne courte par œuf, aide repliée, aucun défilement horizontal), captures 320 FR, 320 IT, 390 NL et PC EN relues ou contrôlées automatiquement.
- U13/U14 : aucun nouvel élément de jeu, illustrations et animation existantes réutilisées.
- Écart existant, non corrigé : en italien, le récit de la fenêtre de découverte et quelques noms (types, deux matériaux) restent en anglais.

**API IA** : aucun appel. **Bientôt** : aucune annonce, amélioration livrée directement. **Changelog** : `2026-12-31-provenance-des-oeufs` (nouveauté, mineure). **Drapeaux** : aucun changé.

## 9. Choix faits seul

- Un seul type possible, sinon « indéterminé » : une liste de blocs probables aurait ressemblé à une supposition.
- Graines du verger incluses, car ton commentaire du 29/12 demande de coordonner leur journal.

## 10. Décision demandée au propriétaire

1. **Tirage fossile perdu dans un cas rare.** Quand un légendaire cassé à la main part dans une sauvegarde envoyée moins de 3 s après la précédente, son tirage à 10 % n'a jamais lieu. Le défaut existait avant ce ticket et je l'ai reproduit en test. Les œufs cachés et la Rage ne sont pas touchés. Je ne l'ai pas corrigé, car tu as demandé de ne pas toucher aux tirages ici. **Recommandation : oui, le corriger dans un ticket séparé**, sans changer le taux de 10 %.

## 11. Reste à réaliser

Rien dans ce ticket.

## 12. Nettoyage

**Nettoyage fin de ticket #244** : 3 élément(s) supprimé(s) (408.1 Mo) · libre 18.02 Go → 18.41 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-244-KWGnkT (6.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-244/server/data/test-trial-hub-269-93228.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-ad6120c (400.8 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-244 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
