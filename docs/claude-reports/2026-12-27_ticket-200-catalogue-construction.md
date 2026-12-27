# Ticket #200 — [P2][Village] Catalogue de construction par catégories, coûts illustrés et contrôle de l'espace

https://github.com/ReC82/Dig/issues/200 · Session DIGORCH du 27/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `708de30`. En attente de ta recette. Classement : après lancement.

Déjà livré : village, bâtiments, placement sur la carte, extensions avec travaux → Cette session : le marteau ouvre une vraie page par catégories, avec coûts illustrés, et refuse de construire quand rien ne peut tenir.

### Test à faire en jeu (2 min)
1. Recharge → Village → **marteau** : une page entière s'ouvre. Passe d'un onglet à l'autre, fais défiler, puis **Retour** du téléphone : la carte revient au même endroit.
2. Onglet **Décorations** → Fontaine → **Construire**, puis **Annuler** : tes pièces et matériaux n'ont pas bougé.
3. « Pas assez de place » ne se voit pas encore chez toi : tes 6 parcelles ont de la place pour un 2×2 et un 3×3. Le message apparaîtra quand le village se remplira.

## Ce qui a changé
- **Page « Construire »** : elle couvre la carte, qui garde son cadrage. Onglets défilants, onglet retrouvé à la réouverture, flèches du clavier sur PC. Un onglet sans bâtiment n'apparaît pas.
- **Rangement** :

| Onglet | Bâtiments |
|---|---|
| Village | Maison, Entrepôt, Atelier (ces deux derniers sont des bâtiments de test, sans effet) |
| Incubation | Incubateur, Incubateur événementiel |
| Artisanat | Forge (avec la fonte), Alchimie, Atelier d'artisanat, Sanctuaire |
| Cultures | Puits, et un bouton vers « Mes cultures » |
| Décorations | Fontaine, Parcelle cultivable (décorative, son explication est gardée) |

- **Cartes** : image, taille, rôle, nombre construit, puis une ligne par ressource (stock / requis, coche ou manque en rouge, raccourci Boutique), avec le même composant que la Forge.
- **Motifs de blocage** : « Pas assez de place » et « Ressources manquantes » sont dits séparément, ensemble si les deux manquent. Le bouton est alors éteint. Limite atteinte ou « Bientôt » : pas de bouton.
- **Agrandir le village** : montre la prochaine parcelle et son coût sur la carte, sans rien acheter.
- **Pose** : taille, durée (immédiate) et coûts rappelés. « Construire ici » reste visible, même en 320 px.

## Protection contre les constructions sans place
Le serveur contrôlait déjà l'emplacement, la limite et les ressources avant tout débit, dans une seule opération. Je l'ai gardé tel quel. Il annonce maintenant aussi, pour chaque bâtiment, s'il existe un emplacement **réellement valable**, avec les mêmes règles que la construction : carré complet, parcelles acquises seulement, bâtiments, cultures, parcelle en travaux exclue.

Cas prouvés, avec stocks, pièces et bâtiments identiques après chaque refus :
- village plein ; 12 cases libres sans aucun carré possible ; parcelle cultivée ou en travaux ;
- requête forcée sans passer par l'interface ; vue périmée d'un second appareil ; limite atteinte ; bâtiment non ouvert ; ressources manquantes ;
- double clic ou requête répétée : un seul débit ;
- déblocage après un déplacement ou une nouvelle parcelle.

## Choix faits seul
- **« Construire » est éteint quand des ressources manquent.** Avant, on pouvait placer le bâtiment pour rien, puis buter sur la confirmation.
- **Solde de pièces abrégé** (« 9 M ») en haut de cette page seulement, pour que le titre tienne. Les coûts restent exacts.
- **Entrepôt et Atelier dans Village**, pour ne pas confondre l'Atelier de test avec l'Atelier d'artisanat.
- Aucune recette, limite, durée, taille ni ouverture modifiée. Barème #199 intact.

## Validation
- **Tests locaux** : profil CRITIQUE, 303/303 fichiers, 2 311 tests verts, 15 min 02 s (arbre `96914c76bab5`). Preuve réutilisée pour develop et la mise en ligne, arbre identique.
- **GitHub Actions** : vert sur `708de30` — https://github.com/ReC82/Dig/actions/runs/52129272601
- **Version servie** : `1.0.0+708de30` sur les deux adresses.
- Nouveaux tests : `test/village-catalog-200.test.js` (6) et `test/e2e/village-catalog-200.e2e.js` (390, 320, PC, quatre langues), entièrement vert. Parcours #199 vert.
- Le parcours manuel #193 a un échec **antérieur** à ce ticket (même échec avec l'ancien code) : il attend « Il te manque » sur une parcelle dont le coût a baissé avec #199. Il n'est pas dans la CI.
- Sélecteurs adaptés dans sept anciens parcours manuels, non relancés : #149, #168, #169, #171, #172, #173, #183.
- Non testé sur un téléphone réel.

## Données et retour arrière
- Aucune migration, aucune écriture. Copie de la base de production : empreintes identiques après démarrage, copie supprimée. En production : empreintes identiques avant et après le déploiement.
- Sauvegarde vérifiée : `dig-20261227-162246-pre-deploy-708de30.sqlite`. Retour du code : `312d6ad`.

## Recette UX (320 / 390 / PC, captures relues)
Tenus : actions visibles, aucun débordement ni texte coupé dans la page, boutons d'au moins 40 px (36 px pour le raccourci Boutique), FR/EN/NL/ES.
Non tenus :
- **U13** : Entrepôt, Atelier, Fontaine et Parcelle cultivable n'ont pas d'image et gardent un pictogramme sur fond d'herbe. Le lot d'images du village est à 2,76 USD sur 3 : il faudrait en ouvrir un nouveau.
- L'italien (préversion) affiche les nouveaux textes en anglais.
- En 320 px, les flèches de pose demandent un petit défilement ; glisser ou toucher une case suffit.

![Artisanat en 390 px](img/2026-12-27_ticket-200-artisanat-390.jpg) ![Village plein en 320 px](img/2026-12-27_ticket-200-plein-320.jpg) ![PC](img/2026-12-27_ticket-200-pc.jpg)

## API IA
Aucun appel IA.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-27-village-catalogue-construction` (nouveauté, majeure), publié après 10 min de service.
- Bientôt : rien à annoncer ni à archiver, livré dans la même session. Pas de point « nouveau » : la page existait déjà.
- Drapeaux : aucun changement (32 lignes, 0 restreinte).

## Décisions et suites
Aucune décision nécessaire. Suite possible : les quatre images manquantes, à joindre au rattrapage graphique #167.
