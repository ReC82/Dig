# Ticket #203 — [P2][Village] Fonderie indépendante : essai public gratuit et plan de transition

https://github.com/ReC82/Dig/issues/203 · Session DIGORCH du 27/12/2026

## État réel
**EN LIGNE — TEST GRATUIT (tous)**, SHA servi `c4a2903`. En attente de ta recette et de ta décision sur le plan ci-dessous. Classement : après lancement.

Déjà livré : la vraie fonte, dans la Forge (3 fer + 1 charbon → 1 lingot, 15 min), avec son propre écran → Cette session : un essai de Fonderie 2×2 sur une copie du village, et un plan de transition chiffré. **La vraie fonte, la Forge et les villages n'ont pas changé.**

### Test à faire en jeu (3 min)
1. Village → marteau → **Artisanat**, tout en bas → **Fonderie** → « Essayer gratuitement ». (Autre entrée : Forge → Fonte → « Essayer la Fonderie ».)
2. Touche ta maison sur la carte : « Place occupée », bouton éteint. Puis touche « **Fondre depuis la Forge** », choisis ×2 et lance.
3. « **Choisir la place** » → « Poser ici » : l'écran devient « Fonte dans ta Fonderie » et ton lot continue. Récupère-le après 30 s.
4. Ferme : ton vrai village, ton fer et ton charbon n'ont pas bougé.

![Catalogue, fonte depuis la Forge, vraie Fonte, fonte à 320, PC](img/ticket-203-fonderie.webp)

## Ce que fait l'essai
- **Place** : copie de ton terrain au moment même, avec les règles d'une vraie construction (bâtiments, cultures, parcelles acquises). Sans village, un terrain est prêté.
- **Village plein** : c'est dit, et une parcelle est prêtée **pour l'essai seulement**. La fonte marche aussi sans rien poser.
- **Fonte** : recette, lots (1 à 10) et refus viennent du même code que la vraie fonte. 60 fers et 20 charbons d'essai ; le temps passe 60 fois plus vite (15 s au lieu de 15 min), les deux durées sont affichées.
- **Un seul fourneau** : poser la Fonderie déplace le lot en cours, sans le doubler ni le perdre.
- **Ouverture réelle verrouillée** : le panel refuse le mode public tant que le plan n'est pas validé et livré.

## Plan de transition proposé (rien n'est appliqué)

| Sujet | Proposition |
|---|---|
| Empreinte | 2×2 (la Forge fait 3×3), une seule par village |
| Joueur qui a une Forge, ancienne ou future | **Une Fonderie gratuite** (0 pièce, 0 matériau, pose immédiate), quand il veut, sans date limite ni déplacement automatique |
| Tant qu'elle n'est pas posée | La vraie fonte reste dans la Forge, comme aujourd'hui, même village plein |
| Une fois posée | La fonte s'ouvre depuis la Fonderie ; la Forge garde seulement un raccourci vers elle |
| Joueur sans Forge | Fonderie dès la maison : **3 000 pièces + 20 pierres + 10 charbons**, immédiate. Aujourd'hui, fondre exige la Forge : 10 000 pièces + 40 granites + 30 fers + 30 charbons |
| Fonte | Recette, durée et lots inchangés |
| Lots en cours ou prêts | Déjà rattachés au compte, pas au bâtiment : même lot, même échéance, aucune donnée à convertir |
| Forge | Niveau, améliorations et travaux intacts |

**Extensions (#199).** Les 12 extensions demandent 21 lingots au total, le premier à la 3ᵉ. Aucun lingot ni planche dans le coût de la Fonderie : pas d'impasse. La règle « peut-il fabriquer un lingot ? » accepterait la Forge **ou** la Fonderie, donc un carré 2×2 suffirait au lieu de 3×3. Sans place, l'équivalent brut (3 fers + 1 charbon par lingot) resterait demandé.

**Catalogue (#200).** La Fonderie devient une carte normale d'Artisanat : « Gratuite » avec une Forge, coût illustré sinon, « Pas assez de place » si aucun 2×2 ne tient.

**Situation réelle au 27/12** (lecture seule, `tools/balance/foundry-203-audit.js`) : 2 villages réels, dont 1 avec maison et Forge, qui a la place pour un 2×2. Aucun lot de fonte réel n'a encore été lancé. C'est donc un bon moment, mais trop peu de joueurs pour juger les prix à l'usage.

**Retour arrière prévu** : fermer la Fonderie rendrait la fonte à la Forge, sans toucher aux lots.

## Décisions demandées
1. **Séparer vraiment les deux bâtiments, selon ce plan ?** A. Oui (recommandé si l'essai te plaît : personne n'y perd). B. Non, garder la fonte dans la Forge.
2. **Coût sans Forge** : A. 3 000 pièces + 20 pierres + 10 charbons (recommandé, même prix que l'incubateur). B. Un autre montant.
3. **Image propre à la Fonderie** : le lot d'images du village a atteint 2,76 USD sur 3, et l'outil a refusé une image de plus (environ 0,08 USD). A. Ouvrir un lot séparé pour ce ticket (recommandé si tu dis oui à la question 1). B. Garder le fourneau actuel.

## Choix faits seul
- Réutiliser le fourneau illustré de la Fonte plutôt que contourner le plafond du lot d'images. Le texte de commande de l'image est prêt.
- Carte de l'essai **après** les vrais bâtiments, pour ne pas gêner ceux qui veulent construire.
- En espagnol, « Taller de fundición » : « Fundición » est déjà le nom de l'écran de fonte.
- Vérifications d'un lancement de fonte regroupées dans une fonction commune (`smelting.plan`), sans changement pour la vraie fonte.
- Pas de point rouge « nouveau » (réservé aux vraies zones, #164) ni d'annonce « Bientôt » : la séparation n'est pas décidée.

## Validation
- **Tests locaux** : profil CRITIQUE, 309/309 fichiers, 2 362 tests verts, 15 min 11 s (arbre `f405e5abd7bf`). Preuve réutilisée pour develop et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur `c4a2903` (develop) — https://github.com/ReC82/Dig/actions/runs/52160274700
- **Version servie** : `1.0.0+c4a2903` sur les deux adresses.
- Nouveaux tests : `test/foundry-trial-203.test.js` (9) — base **entière** identique avant et après un parcours complet pour lody, un compte standard, un joueur sans village et un village plein ; vraie fonte en parallèle ; renvois ; terrain changé pendant l'essai.
- Parcours navigateur `test/e2e/foundry-trial-203.e2e.js` entièrement vert : 390, 320, PC, quatre langues.
- Non testé sur un téléphone réel.

## Données et retour arrière
- Aucune table ni colonne ajoutée, aucune donnée joueur modifiée. L'essai tient dans une ligne de bac à sable par compte.
- Copie de la base de production : tables des joueurs identiques après démarrage ; seuls ajouts, le drapeau `foundry`, ses journaux et l'annonce. Copie supprimée.
- Sauvegarde vérifiée : `dig-20261227-203431-pre-deploy-c4a2903.sqlite`. Retour du code : `b7e2a13`. Pour fermer seulement l'essai : panel → Avant-premières → `foundry` → OFF.
- Drapeaux : `foundry` absent → **test** ; aucun autre changé. Audit : 0 restriction, 0 à examiner.

## Recette UX (captures 320 / 390 / PC relues)
- **Tenus** : actions visibles sans défiler, textes courts, règles derrière ⓘ, phrase d'essai une seule fois à l'entrée, boutons de 44 px, flèches à l'écran et au clavier, Échap et Retour du téléphone, aucun défilement horizontal, rien de coupé en quatre langues.
- **U14 (animation)** : pose, allumage, métal en fusion et gain, neutralisés si le téléphone réduit les animations.
- **U13 partiel** : pas d'image propre au bâtiment (décision 3).
- Hors ticket : les onglets du catalogue défilent encore horizontalement, prévu dans #212.

## API IA
Aucun appel IA. Une demande d'image refusée par le plafond local avant tout envoi.

## Changelog joueur
`2026-12-27-essai-fonderie` (nouveauté mineure), publié après 10 min de service stable.

## Reste à faire
La vraie séparation, seulement après tes réponses.

## Nettoyage (#138)
**Nettoyage fin de ticket #203** : 1 élément(s) supprimé(s) (9.4 Mo) · libre 21.91 Go → 21.92 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-203-rn9wqt (9.4 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-203 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
