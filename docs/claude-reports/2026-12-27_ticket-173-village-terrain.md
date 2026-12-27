# Ticket #173 — Village : terrain naturel et parcelles lisibles

Lien : https://github.com/ReC82/Dig/issues/173 · branche `feature/173-village-terrain`

## 1. État réel (27/12/2026)

**EN LIGNE — BÊTA RÉELLE (tous)** — déployé en production (SHA `5f73af9`, 27/12/2026 01:24), à essayer par le propriétaire. Aucun drapeau modifié.

Déjà livré : sol illustré (#149), bâtiments et cultures illustrés (#136, #171, #172…) → Cette session : le terrain lui-même et la distinction entre les parcelles.

## 2. Ce qui change pour les joueurs

![Avant / après, téléphone et PC](assets/ticket-173/avant-apres.webp)

| Parcelle | Avant | Maintenant |
|---|---|---|
| À toi, libre | carré encadré, quadrillage permanent | une seule clairière continue, bordée d'un sentier de terre irrégulier ; seuls les coins des parcelles sont rappelés |
| À toi, occupée | rectangle brun sous le bâtiment | terre tassée aux bords fondus |
| Cultivée (#171) | inchangé | inchangé, intégré à la clairière |
| Achetable | voile sombre, pointillés, emoji ➕ | prairie, quatre équerres dorées, panneau de bois « + » |
| Indisponible | voile noir, emoji 🔒 partout | bois (feuillus, sapins, buissons) |
| Voisine bloquée par le niveau de la maison | identique aux autres | bois avec un cadenas dessiné |

La grille n'apparaît plus que pendant un placement ou un déplacement, et sur la parcelle touchée. Les repères de placement (vert ✓, rouge ✕, croix sur les cases fautives) sont inchangés.

## 3. Audit préalable

Les textures de #149 sont bonnes et raccordent : **aucune n'a été régénérée**. L'effet « damier » venait du rendu : un voile par parcelle, des cadres droits, un quadrillage permanent et des emojis répétés.

## 4. Fichiers

- `public/js/village.js` : dessin seulement (`_paint`, `_edge`, `_sprite`, `_corners`, `_sign`, `_padlock`).
- `public/js/villageAssets.js` : `NATURE`, `woodAt` (bois fixe par coordonnées, jamais hors de sa parcelle), version des images augmentée.
- `tools/village/*` : consignes des images et traitement `--nature` ; `public/assets/village/v1/nature-*` : 6 WebP, 49 Ko au total.
- `test/village-assets-149.test.js` (2 tests ajoutés), `test/e2e/village-terrain-173.e2e.js`.

L'assertion « `NATURE` est vide » de #149 a été retirée : cet emplacement était prévu pour ces éléments et il est maintenant rempli.

## 5. Vérifications

- **Tests locaux** : profil STANDARD, 196/296 fichiers, 1653/1653 verts en 10 min 49 s (arbre `3f5a26ae845c`) ; preuve réutilisée pour `develop` et la release, arbre identique.
- **GitHub Actions** (suite complète) : branche `d38758a` success (https://github.com/ReC82/Dig/actions/runs/52029690014) ; `develop` `5f73af9` success (https://github.com/ReC82/Dig/actions/runs/52030884412). `main` `5f73af9` success (https://github.com/ReC82/Dig/actions/runs/52031131879).

- **Parcours navigateur** (base de test, 390 / 320 / PC, ancienne et nouvelle version) : tout est vert. Caméra de départ et parcelle touchée **identiques** à l'ancienne version sur les trois tailles ; village inchangé après affichage ; dessin médian de 1,9 à 3,1 ms ; aucun débordement ; aucune erreur JavaScript.
- États particuliers vus en image : placement libre, placement refusé, cadenas, images absentes (dessin de secours).
- **Non vérifié** : téléphone réel ; vrai village d'un joueur. Le cadenas a été contrôlé avec une réponse serveur simulée.
- **Données des joueurs** : aucune lecture ni écriture nouvelle, aucune migration, aucun prix ni règle modifié.

## 6. Déploiement

- SHA déployé et servi : `5f73af9` (`/api/version` = `1.0.0+5f73af9` sur les deux domaines, réponses 200).
- Essai préalable sur une copie de la base de production : démarrage correct, 10 tables joueurs et village identiques avant et après.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-012424-pre-deploy-5f73af9.sqlite`. `quick_check` ok, aucune erreur au journal. Sauvegardes de partie et classement : aucune ligne modifiée entre la sauvegarde pré-déploiement et le contrôle qui a suivi ; comptes et villages identiques.
- Retour arrière : revenir au code `d1595ea` (aucune donnée à restaurer).

**Test à faire (1 min)** : recharger le jeu → Village → regarder la clairière, le sentier et la forêt → toucher une parcelle avec un panneau → Construire → choisir un bâtiment : la grille apparaît → Annuler : elle disparaît.

Classement : **Après lancement**.

## 7. Choix faits seul

- Forêt plutôt qu'un voile noir : l'état se lit par la forme, pas seulement par la couleur.
- Cadenas gardé uniquement là où la maison bloque (information du serveur) : l'explication au toucher relève de #193.
- Panneau dessiné en code, sans image payée (voir ci-dessous).

## 8. API IA

3 appels `gpt-image-2.5-sunburst` réussis (feuillu, sapin, buisson), **0,2442 USD** estimés, aucun nouvel essai. Une 4e image (panneau) a été **refusée avant l'appel par le plafond de 3 USD du lot « village »** (2,76 USD déjà utilisés) : je ne l'ai pas contourné, le panneau est dessiné. Tout prochain visuel du village généré avec cet outil sera refusé de la même façon tant que ce plafond n'est pas relevé.

## 9. Recette UX

Tenus : cohérence avec la maison et les textures, hiérarchie, contraste, densité mobile, captures 320 / 390 / PC, U13 (plus d'emoji ➕ / 🔒 sur la carte). U14 : sans objet, décor fixe et aucune animation ajoutée. Placeholder restant hors de ce ticket : l'Entrepôt garde son dessin géométrique.

## 10. Annonces

Changelog joueur : `2026-12-27-village-terrain-naturel` (nouveauté, mineure). Onglet Bientôt : aucune annonce (livraison immédiate). Points « nouveau » : sans objet (aucune nouvelle zone).

## 11. Décisions et suites

Aucune décision utilisateur nécessaire. Suite existante : #193 (texte au toucher d'une parcelle verrouillée, boutons pioche/marteau).

## 12. Nettoyage

**Nettoyage fin de ticket #173** : 2 élément(s) supprimé(s) (351.4 Mo) · libre 22.21 Go → 22.54 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-173-JonVnj (69.1 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-173 (282.3 Mo)
