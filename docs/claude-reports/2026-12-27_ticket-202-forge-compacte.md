# #202 — Forge compacte et Fonte sur son propre écran

Ticket : https://github.com/ReC82/Dig/issues/202 · Branche `feature/202-forge-compacte`

## Statut
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `b7e2a13` (27/12/2026 20:05). En attente de recette. Après lancement (non bloquant MVP).

**Déjà livré** : renforcement de la pioche (#180) et fonte (#181), jouables par tous → **cette session** : écran simplifié et métiers séparés, sans toucher aux coûts, durées, gains ni niveaux.

## Test à faire (2 min)
Recharger → Village → Forge :
1. Toucher plusieurs tuiles : une seule fiche change en dessous. Une tuile 🔒 indique le niveau de Forge requis.
2. « Améliorer la Forge », en haut : une fenêtre montre coût, durée et déblocage. Annuler ne débite rien.
3. « Fonte » : écran séparé. Retour du téléphone → Forge, puis encore Retour → village.

## Ce qui change
| Avant | Maintenant |
|---|---|
| 17 matériaux en grandes cartes et listes | 17 petites tuiles (niveau, 🔒 requis, 🔨 travail en cours, point vert = amélioration possible) et **une** fiche |
| Amélioration de la Forge sous toutes les cartes | Bouton en haut, détail en fenêtre |
| Fonte dans un onglet | Écran « Fonte » à part, sans rien sur la pioche ; son état se lit depuis la Forge |
| Filtres de rareté défilant sur le côté | Supprimés : 17 tuiles tiennent en 2 ou 3 lignes |
| Confirmation insérée dans la page | Fenêtre, pour la pioche, le bâtiment et la fonte |
| « Branches » | Mot retiré des textes joueurs (FR/EN/NL/ES et italien) |

La fiche montre le bonus actuel, le suivant, la durée, chaque ressource (stock / requis, manque) et un bouton. Le lien vers le Sanctuaire apparaît si la pierre d'affinité manque. Textes de règles repliés sous « Comment ça marche ? ».

Fichiers : `public/js/village.js`, `public/css/village.css`, un texte dans `i18n.js` et `it.js`. Aucun fichier serveur modifié : mêmes requêtes, mêmes contrôles.

## Choix faits seul
- **Lingots prêts** : toucher la Forge ouvre directement la Fonte, comme avant ; Retour mène à la Forge.
- **« Améliorer la Forge » s'ouvre même si une ressource manque**, pour voir le coût. Seul « Confirmer » est éteint.
- **Pièces abrégées** (« 1 M ») en haut de cet écran, sinon le titre était coupé en 320 px. Les coûts restent exacts.
- **Puissance / Rendement (#204)** : emplacement prévu dans le code, rien d'affiché.
- **Fonderie (#203)** : rien de déplacé, aucune construction demandée.

## Validation
- **Tests locaux** : profil STANDARD, 129/308 fichiers, 1 084/1 084 verts en 4 min 09 s (arbre `b94a95d3cea7`). Preuve réutilisée pour develop et la mise en ligne. Un premier passage avait 1 échec : une assertion sur la ligne exacte de la touche Retour, adaptée à la Fonte.
- **GitHub Actions** : vert sur `b7e2a13` — https://github.com/ReC82/Dig/actions/runs/52156725980
- **Version servie** : `1.0.0+b7e2a13` sur les deux adresses.
- **Navigateur** (320, 390, PC, 4 langues) : nouveau parcours `forge-compact-202` vert (verrouillé, manque, travaux, fonte, double clic, Retour, bonus réel +1 sur Pierre seulement). Parcours #180 (deux), #181, #182 et #183 adaptés ou relancés, verts.
- Parcours manuel #136 : contrôles de la Forge verts, 6 échecs sur l'écran de la **maison**. Ses attentes (« En bref ») datent d'avant #193. Il n'est pas dans la CI.
- Commande : voir l'en-tête de `test/e2e/forge-compact-202.e2e.js`.
- **Non fait** : essai sur un téléphone réel ; parcours `beta-banner-211`, dont seule la liste d'exceptions a changé, non relancé.

## Données et retour arrière
Aucune migration ni écriture. Empreintes identiques sur la copie de base après démarrage, et en production avant/après déploiement. Sauvegarde vérifiée : `dig-20261227-200540-pre-deploy-b7e2a13.sqlite`. Retour du code : `66c0a51`.

## Recette UX (captures relues)
Tenus : U1 (action visible sans défiler aux trois tailles), U2, U13, U14 (marteau animé sur la tuile, petit effet au niveau acquis, coupés en mouvement réduit), boutons d'au moins 44 px de large, règles repliées.
Limites :
- En 320 px, le bouton « Forger » reste collé en bas et recouvre une partie des coûts ; il faut défiler un peu pour tout lire.
- Les tuiles reprennent les icônes de blocs du jeu. Un bloc sans illustration y garde son pictogramme (suivi : #167).
- Italien (préversion) : les nouveaux textes s'affichent en anglais.

![320](img/2026-12-27_ticket-202-forge-320.jpg) ![390](img/2026-12-27_ticket-202-manque-390.jpg) ![Fonte](img/2026-12-27_ticket-202-fonte-390.jpg) ![PC](img/2026-12-27_ticket-202-pc.jpg)

## API IA
Aucun appel IA.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-27-forge-compacte` (nouveauté, majeure), publié après 10 min de service.
- Bientôt : rien à annoncer ni à archiver, livré dans la même session. Pas de nouveau point rouge : la Fonte garde le sien.
- Drapeaux : aucun changement (33 lignes, 0 restreinte).

## Décisions et suites
Aucune décision nécessaire. Suites déjà ticketées : #203 et #204.

## Nettoyage
- supprimé : dossier de session /tmp/dig-session-202-nj39YT (53.3 Mo)
- worktree `ticket-202` : retiré au second passage, une fois `develop` poussé ; branche conservée
**Nettoyage fin de ticket #202** : 1 élément(s) supprimé(s) (53.3 Mo) · libre 21.89 Go → 21.94 Go · conservés 1 · échecs 0
