# Ticket #234 — tests indépendants de la date du jour

[P0][CI] Rendre les tests calendaires indépendants de la date avant le 1er janvier 2027 — https://github.com/ReC82/Dig/issues/234

## État réel

**Intégré dans `develop` — aucune mise en ligne nécessaire.** Seuls des tests, un workflow GitHub et la documentation changent. Le jeu servi reste `1.0.0+fdc4949`. Pas de test en jeu.

Déjà livré : trois fichiers signalés par #225 → Cette session : toute la suite vérifiée à cinq dates simulées, six fichiers corrigés.

## Résultat

La suite complète passe le 31 décembre à 23:30, le 1er janvier à 00:30, le 2 janvier, le 11 janvier et le 1er février 2027 (heures de Bruxelles : 23:30, 00:30, puis 12:00). **Le passage à 2027 ne bloquera pas les livraisons.** Aucun bug du jeu trouvé.

## Causes et corrections

| Fichier | Rouge à partir du | Cause | Correction |
|---|---|---|---|
| `monthly-events-proposals` | 01/01 00:00 | Le scénario de novembre lisait l'heure réelle : Noël était « terminé » | Chaque scénario s'exécute à sa date |
| `noel-56n` | 01/01 00:00 | Même cause | Date fixée au 04/12/2026 |
| `inventory-monuments-132` | 01/01 00:00 | Dons envoyés à un vrai serveur, sur des projets finis le 31/12 | Dates du projet de test placées autour de l'heure du serveur |
| `monuments-v2-210` | 10/01 | Un projet ouvert par un test précédent rendait une action possible | Autres projets fermés, date fixée |
| `weekly-collections-horizon-48i` | entre le 03/01 et le 01/02 | Saison créée à la date réelle | Date fixée au 25/12/2026 |
| `weekly-collections-auto-48h` | entre le 03/01 et le 01/02 | Même cause | Date fixée au 28/12/2026 |

- **Écart avec le signalement** : `monthly-events` et `festive-103` passent à toutes les dates essayées, sans modification. Je n'ai pas pu reproduire l'échec annoncé par #225 ; sa méthode exacte n'est pas consignée.
- **Aucune vérification retirée ni assouplie.** Un test ajouté : Noël est encore ouvert le 31/12 à 23:59, terminé à 00:00, et un import tardif ne modifie rien.
- **Transitions déjà couvertes et vertes** : fin de Noël, minute vide, ouverture de janvier à 00:01 et ses 31 souvenirs (#165) ; œuf de Noël (#168) ; neige et blocs festifs (#103).

## Calendrier réel (production, lecture seule)

- Noël : 31 souvenirs, fin le 01/01 à 00:00 (Bruxelles).
- Janvier : planifié, public, 31 souvenirs et 31 images, du 01/01 à 00:01 au 01/02 à 00:00.
- Les trois Pères Noël finissent aussi le 01/01 à 00:00.

Aucune donnée, fenêtre, chance, récompense ni classement modifié.

## Nouvel outil

`.github/workflows/calendar-tests.yml` lance la suite complète aux dates choisies, sur GitHub, à la demande. Mode d'emploi : `docs/OPERATIONS.md`, « Tests indépendants de la date du jour ».

Limites :
- Un run à date simulée ne sert jamais de preuve de livraison.
- `test-storage-hygiene-138` n'y est pas rejoué : il compare l'heure à des dates de fichiers posées par le noyau, impossibles à décaler. Il ne contient aucune date du calendrier et reste dans la CI ordinaire.
- Les dates après le 1er février n'ont pas été vérifiées sur la suite complète.

## Validation

- **Tests locaux** : profil CRITIQUE, 341/341 fichiers, **2 670/2 670 verts**, 17 min 06 s (arbre `01f1e29483b0`). Preuve réutilisée pour `develop`, arbre identique.
- **GitHub Actions, branche** : success, « Verdict (CRITIQUE) » — https://github.com/ReC82/Dig/actions/runs/52511031988
- **GitHub Actions, dates simulées** : success, 20 parts sur 20 — https://github.com/ReC82/Dig/actions/runs/52511031820 (avant correction, en échec : https://github.com/ReC82/Dig/actions/runs/52508475584)
- **GitHub Actions, `develop`** : success (preuve de la branche réutilisée, contenu identique) — https://github.com/ReC82/Dig/actions/runs/52513867207
- **Version servie** : `1.0.0+fdc4949`, inchangée.

Pour refaire l'essai : `gh workflow run calendar-tests.yml --ref develop -f dates='["2027-01-01 11:00"]'`, attendu : tout vert.

## Déploiement

Non déployé : aucun code servi ne change, un redémarrage serait inutile. `main` reste égal à la production ; la prochaine livraison emportera ces tests. Retour arrière : annuler le merge sur `develop`, sans effet sur les joueurs.

SHA sur `develop` : `0c70115` · branche `fix/234-tests-calendaires`.

## Autres rubriques

- **Changelog joueur et onglet Bientôt** : aucun, rien de visible pour les joueurs.
- **API IA** : aucun appel. **Recette UX** : sans objet.
- **Classement** : bloquant pour la file de livraison, sans effet sur le jeu.
- **Choix techniques** : horloge décalée pour tout le processus (libfaketime) plutôt que `Date` seul, afin de couvrir SQLite et les serveurs lancés par les tests ; exécution sur GitHub pour ne pas charger la machine partagée.
- **Décisions demandées** : aucune décision utilisateur nécessaire.
- **Reste à faire** : rien dans ce ticket.

## Nettoyage

Dossier temporaire de session (27,1 Mo) et worktree du ticket supprimés à la fin ; branche conservée ; aucun serveur de test laissé.
