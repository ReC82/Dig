# #211 — Bandeau bêta explicatif unique et écrans compacts sans défilement horizontal

- Ticket : [#211](https://github.com/ReC82/Dig/issues/211) — [P1][UX transversal] Bandeau bêta explicatif unique et règle mobile compacte sans scroll horizontal
- **État réel** : **EN LIGNE — BÊTA RÉELLE (tous)**, déployé en production (SHA `8b47d9e`, 27/12/2026 17:41) — en attente de recette. Les potions de Rage, Grottes, Aventures et l'animation restent **EN LIGNE — TEST GRATUIT (tous)**, isolation inchangée.
- **Déjà livré** : bandeau bêta non cliquable, pastilles BÊTA / TEST dans les écrans → **Cette session** : une seule explication de la bêta, étiquettes retirées, règle permanente écrite.
- Classement : **Après lancement** (clarté et confort ; ne bloque pas le MVP).

## 1. Ce qui change pour les joueurs

- **Le bandeau « 🧪 BÊTA — jeu en développement ⓘ » se touche** : il ouvre une petite fenêtre (ce qui peut changer, ce que tu as gagné n'est pas retiré à cause de la bêta, essais gratuits, aucun achat réel, merci). Même hauteur qu'avant (26 px).
- **La croix ferme le bandeau sans ouvrir l'explication** ; ensuite, elle reste dans Profil → Paramètres → Bêta → « À propos de la bêta ».
- **Étiquettes BÊTA / TEST / « Recette » retirées** : Diglings, Aventures, Grottes (entrée et combat), Opalisse animé, Rage, Sanctuaire, Alchimie, Artisanat, Fonte, Cultures, Compagnies.
- **Essais gratuits** : une phrase à l'entrée, « Essai gratuit : aucune ressource réelle utilisée, aucun gain réel ». Sur la fiche d'un Digling, à côté de la vraie expédition, le bouton dit « Essayer les aventures gratuitement » ; la fiole de Rage dit « Essai ».
- **Entrepôt et Atelier** : « Fonction à venir : aucun effet de jeu pour l'instant » au lieu de « Bâtiment de test ».
- **Paramètres** n'annonce plus que la progression peut être « remise à zéro » ; le parrainage, l'aide et la pub simulée ne répètent plus « bêta ».
- **Plus de défilement horizontal** pour le choix du Digling (Aventures, Grottes) ni les onglets de l'Inventaire : retour à la ligne.

## 2. Règle permanente

- `CLAUDE.md`, section « Une seule explication de la bêta, écrans compacts sans défilement horizontal » : lue par chaque session DIGORCH. La section #139 est mise en accord (plus de pastilles, isolation inchangée).
- `docs/UX-MOBILE.md` : U2 renforcé, **U15** (bêta dite une fois) et **U16** (économie d'espace), à citer dans chaque « Recette UX ».
- Le code de DIGORCH (`/opt/dig-orch`) n'est pas modifié : hors du périmètre autorisé.

### Défilements horizontaux restants (relevés, non corrigés ici)

| Endroit | Ticket |
|---|---|
| Rayons de la Boutique | #208 |
| Onglets du catalogue de construction | #212 |
| Filtres de rareté de la Forge | #202 |

Aucun autre trouvé sur les 14 écrans parcourus en 320, 390 et PC. #176, #193 et #210 n'y montrent pas de défilement imposé.

## 3. Mentions « bêta » conservées, et pourquoi

| Mention | Raison |
|---|---|
| Bandeau, fenêtre, Paramètres → Bêta | l'explication unique demandée |
| Invitation, Discord de la bêta, message partagé du parrainage | s'adressent à quelqu'un qui ne connaît pas encore le jeu |
| Aide des ligues : « Pendant la bêta, une ligue unique… » | explique une règle réelle (#152) |
| Récupération du mot de passe | affichée seulement si l'envoi d'e-mails est coupé |
| Textes de bac à sable, événement de test, missions pilotes | comptes de mise au point seulement, jamais un joueur |
| Anciennes annonces de la cloche | historique publié |

## 4. Vérifications

- **Achats réels** : `PAYMENTS_ENABLED` vaut `false`, l'offre de fragments répond toujours 403, le VIP est fermé. La phrase disparaît d'elle-même si un paiement est branché un jour.
- **Parcours navigateur** (serveur et bases de test) : bandeau #211 81/81 ; grottes 54 + 33 + 15 ; aventures 48 + 25 ; potions de Rage 42/42 ; Opalisse animé 23/23 ; en-tête 37/37 ; modes joueur 11/11. Les parcours d'essai comparent les vraies données avant et après : inchangées.
- Quatre parcours ont d'abord échoué pour une raison de mise en place, corrigée puis relancée : clé admin de test trop courte, bandeau coupé dans la base neuve, annonce des duels devant le bouton, page changée avant la fin d'un retour d'historique.
- **Tests locaux, CI, version servie** : 
  - Local : profil CRITIQUE, 305/305 fichiers, 2327/2327 verts en 15 min 06 s (arbre `9c53535dcf44`) ; preuve réutilisée pour `develop` et la release, même arbre.
  - GitHub Actions : success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52137102619), [develop](https://github.com/ReC82/Dig/actions/runs/52139003329) et [main](https://github.com/ReC82/Dig/actions/runs/52139275780).
  - Version servie : `1.0.0+8b47d9e` sur les deux domaines.
- **Non vérifié** : téléphone Android réel, lecteur d'écran.

### Recette UX

| Critère | Résultat |
|---|---|
| U1, U3, U4, U6 à U9, U11, U12 | tenus : captures 320 / 390 / PC relues ; explication sans défilement en 5 langues ; Retour, Échap et clavier vérifiés |
| U2 | tenu, sauf les trois endroits du tableau ci-dessus |
| U5 | **partiel** : boutons ≥ 44 px, mais le bandeau garde 26 px (zone tactile d'environ 32 px) pour rester compact |
| U10, U13, U14 | sans objet : aucun nouvel élément de jeu |
| U15, U16 | tenus |

### API IA

Un appel de texte `gpt-6-luna` pour 15 textes italiens : 0,00039 USD. Aucune image.

## 5. Données et drapeaux

- Une décision appliquée une fois, `issue211-no-use-yet-text-2026-12-27` : remplace deux descriptions du catalogue du village, sauf si elles ont été réécrites au panel. Coûts, statuts et bâtiments inchangés.
- Aucun drapeau changé : même inventaire avant et après (0 restreinte, 0 à examiner). Aucune donnée joueur touchée.
- Changelog joueur : `2026-12-27-bandeau-beta-explique`. Bientôt : rien à annoncer ni à archiver, amélioration livrée directement.

## 6. Déploiement

- SHA `8b47d9e` sur `develop` et `main`, branche `feature/211-bandeau-beta`.
- Copie de la base réelle : démarrage sain, empreintes joueurs identiques avant et après, seules les deux descriptions changent.
- Sauvegarde vérifiée : `dig-20261227-174102-pre-deploy-8b47d9e.sqlite`.
- Après déploiement : `quick_check` ok, journal sans erreur, mêmes nombres de lignes dans les tables joueurs, essai navigateur invité réussi en 390 et PC.
- Retour arrière : `a2b8a39` (code seul ; les deux textes du village restent, sans effet).

Reproduire les tests : `node scripts/validate.js`, puis `test/e2e/beta-banner-211.e2e.js` (commande en tête du fichier).

## 7. Test à faire dans le jeu

1. Toucher le bandeau BÊTA, lire, fermer avec le bouton Retour du téléphone : le jeu reste ouvert.
2. Toucher la croix : le bandeau disparaît sans ouvrir la fenêtre. Puis Profil → Paramètres → « À propos de la bêta ».
3. Collection → Diglings → Grottes sauvages : pas d'étiquette TEST, une phrase « Essai gratuit » à l'entrée.

## 8. Choix faits seul

- La phrase d'essai reste visible à l'entrée plutôt que dans une aide repliée : le joueur la voit avant d'agir.
- Statuts techniques (`beta`, `test`), API et panel inchangés : seul l'affichage est retiré.
- Bandeau gardé à 26 px plutôt qu'épaissi à 44 px, pour l'économie d'espace demandée.

## 9. Décisions demandées

Aucune décision utilisateur nécessaire.

## 10. Reste à réaliser

Rien dans ce ticket. Les trois défilements du tableau relèvent de #202, #208 et #212.

## 11. Bilan de stockage

**Nettoyage fin de ticket #211** : 3 élément(s) supprimé(s) (640.6 Mo) · libre 21.73 Go → 22.35 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-211-TwYlE9 (67.0 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-8b47d9e (286.8 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-211 (286.8 Mo)
