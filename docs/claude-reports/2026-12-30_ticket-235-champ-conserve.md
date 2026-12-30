# Ticket #235 — Conserver la parcelle cultivée vide après récolte

1. **Ticket** : [#235 — [P2][Village/Cultures] Conserver la parcelle cultivée vide après récolte](https://github.com/ReC82/Dig/issues/235). Classement : **Après lancement**.
2. **État réel** : **EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `3f6d87e`, en attente de la recette du propriétaire.
   Déjà livré : cultures, puits, graine rendue, Ferme → Cette session : après la récolte, le champ reste en place, vide, prêt pour la prochaine graine.

## 3. Résultat

- **Le champ reste.** Le premier semis affecte le terrain aux cultures. Après la récolte, la terre labourée vide reste sur la carte, y compris après un rechargement, une absence ou sur un autre appareil. N'importe quelle graine peut y être semée ensuite.
- **Toucher le champ vide** ouvre le choix des graines avec le stock. Sans graine, la fiche dit où en trouver et mène aux Diglings.
- **« Réaffecter le terrain »** rend un champ vide constructible, après confirmation. Rien n'est débité ni remboursé et le terrain reste au joueur. Une culture en cours ne peut pas être retirée ainsi.
- **Construire ou déplacer un bâtiment** sur un champ vide est refusé avec un message qui dit quoi faire. Le catalogue rappelle cette possibilité quand la place manque.
- **Mes cultures** liste les champs vides (« En attente de graine »).
- **Fiche des graines réparée** : chaque graine s'affichait en pile, avec son bouton dessous. Elle tient de nouveau sur une ligne, et les graines possédées passent en premier.

Fichiers : `server/crops.js` (table, reprise, action `clear`), `server/villageRoutes.js` (`POST /api/village/crop/clear`), `server/village.js`, `server/activityTrials.js`, `public/js/village.js`, `villageGrid.js`, `villageAssets.js`, `activityTrials.js`, `public/css/village.css`, `tools/village/derive-empty-field.js`.

## 4. SHA et procédure de test

- Branche `feature/235-parcelle-conservee`, SHA sur `develop` : `3f6d87e5acbc26aba36fffe1f294ab551ae2285e`.
- Automatique : `node --test test/fields-235.test.js` ; parcours navigateur : `test/e2e/fields-235.e2e.js` (mode d'emploi en tête du fichier).

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 371/371 fichiers, 2950/2950 verts en 19 min 41 s (arbre `290dfa938485`). Preuve réutilisée sur `develop` et la release, contenu identique.
- **GitHub Actions** : succès sur la branche ([run](https://github.com/ReC82/Dig/actions/runs/52764144116)) et sur le SHA livré ([run](https://github.com/ReC82/Dig/actions/runs/52767556271)).
- **Version servie** : `1.0.0+3f6d87e` sur les deux adresses.
- **Tests du ticket** : récolte avec et sans graine rendue, renvoi réseau et second appareil (une seule récompense), rechargement et longue absence, autre plante, stock nul, déterrer, réaffecter, refus de construire et de déplacer, cultures fermées au panel, reprise de l'historique jouée une seule fois.
- **Navigateur** (`fields-235.e2e.js`) : 31 contrôles verts à 320, 390 et PC, en FR/EN/NL/ES, essai rapide compris. L'ancien parcours `crops-opening-171.e2e.js` ne va pas au bout : il s'arrête avant les cultures, sur le bouton « Trouver des graines » qui n'ouvre plus la liste des Diglings depuis un ticket antérieur. L'attente que j'y ai mise à jour (champ conservé) n'a donc pas été rejouée par lui ; elle l'est par le nouveau parcours.
- **Migration sur copie de la base réelle** : 10 tables joueurs identiques avant et après.

**Données des joueurs** : une table ajoutée (`village_fields`), aucune ligne existante modifiée. À sa création, une seule fois, sont repris les champs dont l'historique prouve l'usage : culture en cours, ou dernier cycle terminé par une récolte sur un terrain encore possédé et sans bâtiment. Un terrain déterré par le joueur n'est pas repris. En production : 2 champs, dont 1 vide (l'ancien champ de blé) et 1 avec une culture en cours, inchangée. Aucune récolte n'est recréditée.

**Limites** : une réaffectation ne s'annule pas, mais semer une graine recrée le champ. Un champ vide compte comme terrain occupé pour les constructions. L'aperçu italien montre ces textes en anglais, comme le reste des cultures.

## 6. Déploiement et recette

Déployé le 30/12/2026 à 15:16, de `0e50f27` à `3f6d87e`. Sauvegarde vérifiée : `dig-20261230-151640-pre-deploy-3f6d87e.sqlite`. Après déploiement : les deux adresses répondent, `quick_check` ok, aucune erreur au journal, 2 champs repris, empreintes des 10 tables joueurs identiques.

Retour arrière : `git -C /home/ubuntu/Dig reset --keep 0e50f27` puis redémarrage. L'ancien code ignore la nouvelle table, rien à restaurer.

**Recette accélérée (≈ 25 s, données isolées)** : Paramètres → Bêta → « Essais rapides » → « Puits et cultures ». Planter, puiser, arroser, récolter. Attendu : « Champ vide » avec l'image de la terre labourée, puis « Replanter la graine » ou « Réaffecter le terrain ».

**En vrai, sans attendre** : Village. L'ancien champ de blé est revenu, vide. Le toucher : le choix des graines s'ouvre, avec « Réaffecter le terrain » en bas.

**À observer à l'usage, sans bloquer** : la culture en cours, une fois récoltée, laisse aussi son champ en place.

## 7. Choix techniques

- **Déterrer garde le champ** : la graine et l'eau sont rendues comme avant, mais le terrain n'est rendu que par « Réaffecter ». Une seule action libère un terrain, donc pas de perte de champ par surprise.
- **Table séparée plutôt qu'un état sur la culture** : les cultures terminées restent un historique intact, et l'ancien code ignore simplement la table.
- **Bâtiment posé sur un champ** (cultures fermées au panel, ou retour arrière du code) : le champ s'efface devant lui, aucun blocage.
- **Pas de nouveau drapeau** : la règle suit celui des cultures.

## Recette UX

Captures relues à 320, 390 et PC. U2, U15, U16 tenus : aucun mot « bêta » ou « test » ajouté, aucun débordement, action « Planter » visible sans défiler quand une graine est possédée. U13 tenu : visuel propre pour le champ vide. U14 : petit rebond existant à la récolte, sans effet ajouté. U17 : essai de 25 s.

## API IA

Aucun appel IA. L'image du champ vide est tirée de l'image « semé » existante, graines effacées par un script (`tools/village/derive-empty-field.js`).

## Changelog joueur et Bientôt

Entrée `2026-12-30-champ-conserve` (nouveauté, mineure, inscrits, écran Village). Pas d'annonce Bientôt : demande livrée dans la session, aucune annonce existante à remplacer. Aucun point « nouveau » : ce n'est pas une nouvelle zone. Aucun drapeau changé.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 9. Reste à réaliser

Rien pour ce ticket.

## Nettoyage de fin de ticket

5 éléments supprimés (433,8 Mo) : dossier de session, trois bases de test, worktree du ticket. Worktree de release retiré. Conservés : 0, échecs : 0.
