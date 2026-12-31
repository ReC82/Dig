# Ticket #250 — Palmarès par activité à côté de la saison officielle

- Ticket : [#250](https://github.com/ReC82/Dig/issues/250) — [P2][UX Classements] Palmarès par activité — saison officielle et records spécialisés
- **Statut : EN LIGNE — BÊTA RÉELLE (tous)** — en attente de recette — déployé (SHA `81a5983`)
- Déjà livré : le trophée n'ouvrait que la saison officielle → Cette session : une seconde vue, **Palmarès**, avec neuf mesures (blocs par matériau, profondeur, Diglings, épreuves, village, collections).
- Classement : **Après lancement**.

## 1. Ce qui change pour les joueurs

- **Trophée → deux vues** : « Saison officielle » (ouverte par défaut, contenu inchangé) et « Palmarès ».
- **Palmarès** : cinq catégories illustrées, un seul tableau à la fois, dix premiers puis la suite à la demande, ton score et ton rang toujours au-dessus, pseudo touchable → fiche publique → retour à la même ligne.
- **Honorifique** : aucune récompense, aucun total entre catégories, aucun effet sur la saison.
- **« Apparaître dans les palmarès »** : case en bas de la vue. Décochée, le joueur disparaît des tableaux mais garde ses propres chiffres.
- Un invité peut lire les palmarès, comme le classement officiel. FR, EN, NL, ES et IT.

| Catégorie | Mesure | Périodes | Données |
|---|---|---|---|
| Mine | Blocs par matériau, à la main | saison, depuis le départ | **depuis la mise en ligne du 31/12/2026**, date affichée |
| Mine | Profondeur | saison, depuis le départ | saisons ouvertes depuis la validation par le serveur (30/10/2026), date affichée |
| Diglings | Espèces différentes écloses | depuis le départ, saison | complètes |
| Diglings | Voyages terminés | saison, depuis le départ | complètes |
| Épreuves | Énigmes (filons et galeries) | saison, depuis le départ | complètes |
| Épreuves | Tour des mineurs | depuis le départ | complètes |
| Épreuves | Survie | saison, depuis le départ | complètes |
| Village | Récoltes | saison, depuis le départ | complètes |
| Collections | Collections de la semaine complètes | depuis le départ | complètes |

## 2. Règles de calcul

- **Un bloc = 1**, quel que soit le bonus de récolte. Ne comptent pas : Auto-Dig, runes, bombes, coffres, achats, échanges.
- **Matériaux** : rien n'a été reconstruit à partir des stocks. Tout le monde part de zéro à la mise en ligne.
- **Profondeur** : l'Auto-Dig compte, comme dans la profondeur déjà affichée ; il faut au moins un bloc manuel validé.
- **Égalité** : le premier arrivé à ce résultat passe devant.
- **Exclus** : essais gratuits, bac à sable, œufs offerts par l'administration, comptes de test et de recette.
- Une mesure dont l'activité est fermée n'est pas proposée.

## 3. Panel

Onglet Classement → carte **« Palmarès par activité »** : source, date de départ, nombre de joueurs et interrupteur de chaque mesure, bouton « Vérifier le calcul », journal. Fermeture complète : drapeau `palmares`.

## 4. Technique

- `server/palmares.js` (registre extensible), `server/harvest.js` (compte par matériau, dans la transaction existante), `public/js/palmares.js`, `public/css/palmares.css`, `public/admin/palmares-admin.js`.
- Quatre tables ajoutées, aucune table existante modifiée. Résultats gardés 30 s et partagés entre les visiteurs.
- Branche `feature/250-palmares`. SHA sur `develop` : `81a5983559d423e87e238afe16dee2451442d75f`.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 384/384 fichiers, 3071/3071 verts en 20 min 56 s (arbre `4210d5437481`). Preuve réutilisée sur `develop` et la release, contenu identique. Nouveau fichier : `test/palmares-250.test.js` (10 tests).
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52879484472), [develop](https://github.com/ReC82/Dig/actions/runs/52879510378) et [main](https://github.com/ReC82/Dig/actions/runs/52880316470) : success.
- **Navigateur** (Chromium) : 320 FR, 390 NL et PC EN, avec 70 joueurs, puis tableau vide, coupure réseau, retour et panel. Aucune erreur, aucun débordement.
- **Copie de la base de production** : 6 tables de joueurs identiques avant et après démarrage, classement officiel identique à la production, neuf mesures calculées en moins de 20 ms, copie supprimée.
- **Version servie** : `1.0.0+81a5983` ; les deux domaines répondent 200.
- **Non vérifié** : téléphone réel, lecteur d'écran, et comptage d'un bloc par un vrai joueur en production (prouvé par les tests et dans le navigateur de test).

## 6. Déploiement

- Déployé le 31/12/2026 à 02:39 (Bruxelles), version précédente `ad6120c`. Sauvegarde vérifiée : `dig-20261231-023955-pre-deploy-81a5983.sqlite`.
- Après déploiement : mêmes empreintes de données joueurs, classement officiel identique, journal du service sans erreur.
- Beaucoup de tableaux ne montrent encore **qu'un seul joueur** : peu de comptes sont actifs cette saison. C'est le chiffre réel, pas un défaut.
- Retour arrière : passer d'abord le drapeau `palmares` sur OFF dans le panel (la saison officielle reste seule) ; en dernier recours, revenir à `ad6120c`, les tables ajoutées restent sans effet.

## 7. Test à faire dans le jeu (1 min, gratuit)

1. **Trophée** : la saison officielle s'ouvre comme avant.
2. **Palmarès → Mine → Blocs minés → Pierre** : casse quelques pierres à la main ; après l'enregistrement de la partie et 30 s au plus, ton compte monte.
3. **Profondeur**, puis touche un pseudo → **Retour** : tu reviens à la même ligne.

Pas d'essai rapide créé : l'écran est immédiat (règle #219 du 30/12).

## 8. Recette UX

- **U1 à U17 tenus** sur les captures 320, 390 et PC : cibles d'au moins 44 px, rien de coupé, aucun défilement horizontal, aucun mot « bêta ».
- **Réserve à 320 × 640** : ton score est visible sans défiler, mais la première ligne du tableau est en partie sous la barre du bas pour les matériaux.
- Corrigé pendant la recette : catégories trop serrées à 320, listes de choix tronquées sur PC, icône « Épreuves » illisible, bouton « Réessayer » trop petit.
- U13/U14 : illustrations existantes réutilisées ; aucune animation, l'écran est une simple lecture.

**API IA** : aucun appel. **Changelog** : `2026-12-31-palmares-par-activite` (nouveauté). **Bientôt** : aucune annonce n'existait, livraison directe. **Point « nouveau »** : `palmares`, sur le trophée puis l'onglet. **Drapeaux** : `palmares` absent → PUBLIC ; aucun autre changé, 0 restreint à un seul compte.

## 9. Choix faits seul

- **Bâtiments, salles enfouies et filtre « amis » non inclus** : pas encore de source assez sûre ou non nécessaires pour cette première version.
- **Neuf mesures au lieu de trois** : leurs sources serveur existaient déjà et sont fiables. Chacune se ferme dans le panel.
- **Tour et collections sans période « saison »** : ce sont des acquis permanents.

## 10. Décision demandée au propriétaire

Aucune.

## 11. Reste à réaliser

Rien dans ce ticket.

## 12. Nettoyage

**Nettoyage fin de ticket #250** : 4 élément(s) supprimé(s) (415.2 Mo) · libre 17.97 Go → 18.37 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-250-FSu2We (3.8 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-250/server/data/test-250.sqlite (9.6 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-250/server/data/test-trial-hub-269-115403.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-81a5983 (401.0 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-250 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
