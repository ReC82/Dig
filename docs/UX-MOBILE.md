# Règle UX permanente — mobile-first, espace écran prioritaire, qualité visuelle

Décisions du propriétaire du 19/12/2026 (#139, commentaires 13:20 et 13:28). Résumé obligatoire dans `CLAUDE.md`
(section « UX mobile-first et qualité visuelle »). Ce fichier détaille les critères de recette et l'audit progressif.

## 1. Principes

1. **Mobile-first** : l'écran se conçoit d'abord à 320 et 390 px de large, puis s'élargit pour le PC.
2. **Espace écran prioritaire** : les actions et informations essentielles sont visibles **immédiatement**, sans
   défilement ni dépliage.
3. **Aucun long texte explicatif par défaut** : règles, aide et explications sont derrière une icône ⓘ / ?
   (`help-tip-btn`), un accordéon **fermé** ou un écran dédié, ouverts à la demande.
4. **Libellés courts**, quotas compacts (`3/5`, `24 h`), pas d'écran qui ressemble à un formulaire administratif.
5. **Conservés** : consentements nécessaires (confirmations d'achat, de vente, de suppression…), règles et
   contrôles **serveur** (jamais retirés pour gagner de la place), accessibilité (libellés ARIA, focus, contraste).
6. **Ergonomie ET qualité visuelle** : un écran qui « fonctionne » mais est incohérent, dense ou peu lisible n'est
   pas terminé.

## 2. Critères d'acceptation — tout nouvel écran ou écran modifié

À cocher dans le rapport du ticket (« Recette UX ») ; un critère non tenu est signalé, pas masqué.

| # | Critère | Comment le vérifier |
|---|---------|---------------------|
| U1 | Action principale visible sans défilement à 320×640, 390×844 et 1280×900 | captures réelles (outil §4) |
| U2 | Aucun débordement horizontal, aucun texte tronqué ou chevauché, **aucun défilement horizontal imposé** pour menus, onglets, filtres, listes et catalogues (#211 ; exceptions : carte du village, gestes de jeu) | captures + mesure `scrollWidth` de la page et de chaque conteneur en `overflow-x: auto` |
| U3 | Aucun bloc explicatif de plus de ~2 lignes ouvert par défaut ; règles/aide derrière ⓘ, accordéon fermé ou écran dédié | captures + compteur « long(s) texte(s) » |
| U4 | Libellés courts (bouton ≤ 3 mots en FR), quotas et compteurs compacts, 4 langues sans casse de mise en page | captures FR + au moins une langue longue (NL ou ES) |
| U5 | Zones tactiles ≥ 44 px (ou zone de toucher élargie) pour toute action | mesure automatique |
| U6 | Cohérence graphique Dig : palette, cartes, boutons, onglets et icônes du même système que les écrans voisins | revue des captures côte à côte |
| U7 | Hiérarchie : un titre, une action principale mise en avant, le secondaire en retrait | revue des captures |
| U8 | Contraste lisible (texte secondaire compris) sur fond sombre | revue + outils navigateur |
| U9 | Densité mobile : pas de grand vide inutile ni d'empilement de cartes à rallonge ; un écran de plus de ~3 hauteurs d'écran se découpe (onglets, détails à la demande) | compteur « écrans de haut » |
| U10 | Illustration pertinente quand elle aide (objet, bâtiment, récompense), produite dans le cadre de #154 (API IA autorisées dans les crédits disponibles), jamais décorative au détriment des actions | revue |
| U11 | Consentements et règles serveur intacts (confirmations, quotas, contrôles) | tests automatisés existants |
| U12 | Navigation : retour unique et prévisible, état conservé, bouton Retour du téléphone compris (#196 : `_backLayers()` de `main.js` ; une vraie fenêtre `role="dialog" aria-modal="true"` qui se ferme avec Échap est gérée d'office, un sous-écran ou une saisie en ligne porte `data-nav-back` sur son bouton « ← » ou « Annuler », jamais sur une action qui valide, refuse ou supprime ; aucun autre appel à `history.pushState`), pas de sous-menu supplémentaire inutile (voir #155) | parcours réel |
| U13 | **Visuel adapté de chaque nouvel élément de jeu** (#154, 24/12/2026) : objet, matériau, consommable, œuf/créature, bâtiment, coffre, récompense, bouton de jeu spécifique — illustration IA créée et intégrée par la session (réutiliser un asset IA existant s'il représente exactement la même chose) ; pas d'emoji, glyphe ou placeholder générique comme rendu final. Pictogrammes utilitaires (fermer, retour, aide…) et libellés conservés | captures à taille réelle + section « API IA » du rapport (ou « crédits épuisés : placeholder provisoire, cible en file graphique ») |
| U14 | **Feedback et animation contextuels** (#154, 24/12/2026) : chaque nouveau mécanisme a un retour visuel dans l'élément concerné (destruction, découverte, éclosion, construction, effet consommable, succès/état), court et soigné ; pas de toast/pop-up superflu ni de texte technique, pas de flash/vibration agressif ; vraie fenêtre volontaire pour une découverte importante (#163) ; `prefers-reduced-motion` respecté, aucun double déclenchement, aucune règle de jeu dépendante du rendu, fluidité/batterie mobile préservées (CSS/canvas/sprites, pas de vidéo) | parcours réel + capture/enregistrement + test reduced-motion |
| U15 | **Bêta dite une seule fois** (#211) : aucun badge ou mot BÊTA / TEST / Recette ni jargon de développement dans l'écran ; un essai isolé le dit en une phrase à l'entrée (`DigModeBadge.node`), une action gratuite voisine d'une action réelle a un libellé de sens | captures + recherche des mots dans le texte visible |
| U16 | **Économie d'espace** (#211) : pas de pavé répété ni de grande illustration sans action dans une liste ; icône seule = nom accessible et libellé de la sélection visible ; sélection indiquée autrement que par la couleur seule | captures 320 / 390 |
| U17 | **Essai rapide facultatif, hors du jeu** (#219) : la recette se fait dans le vrai jeu. Si un essai isolé existe (attente longue ou scénario dangereux pour les données), il s'ouvre seulement depuis Paramètres → Bêta → « Essais rapides » (#269), **jamais** par un bouton sur un écran de jeu, utilise le même moteur, dure 1 à 3 min et affiche la durée réelle et celle de l'essai. Pas d'essai : critère sans objet | parcours e2e si un essai existe |

Les P0 et urgences restent prioritaires : une correction urgente n'attend pas la recette UX complète, mais le rapport
dit ce qui reste à reprendre.

## 3. Application

- **Nouveaux écrans** : critères U1–U17 dès la première livraison.
- **Corrections en cours** : appliquées aux corrections existantes **#82 (Compagnies)** et **#137 (cartes de
  collection)** lors de leur prochaine reprise, et à la refonte de navigation **#155**.
- **Écrans existants** : audit **progressif** (§5), corrections **groupées** par lot cohérent pour éviter que le
  propriétaire répète les mêmes retours ; jamais au détriment d'un P0.

## 4. Outil de capture et de mesure

`test/e2e/ux-audit-screens-139.e2e.js` (serveur de TEST uniquement) : compte inscrit neuf, 9 écrans
(Dig, Amélios, Collection, Quotidien, Saison, Village, Boutique, Profil, Paramètres) × 320/390/1280, captures pleine
page et mesures automatiques (débordement, zones < 44 px, première action, longs textes, hauteur en écrans).

```bash
D=$(node scripts/storage-hygiene.js scratch <n>)
NODE_ENV=test DB_FILE=test-<n>.sqlite PORT=3101 ADMIN_SECRET=<aléatoire> node server/index.js &
DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=<même valeur> DIG_E2E_SHOTS=$D \
  NODE_PATH=<playwright-core> node test/e2e/ux-audit-screens-139.e2e.js
```

Les mesures signalent ; la décision reste une revue humaine des captures (U6–U8, U10). Un compte neuf ne montre pas
les écrans « chargés » (Amélios avancé, inventaire plein) : pour ceux-là, ajouter un état de test dans le parcours du
ticket concerné.

## 5. Audit progressif — inventaire et lots proposés

### Passage 1 — 20/12/2026 (compte neuf, code `ff9a405`)

Mesures (mobile 320 / 390, PC 1280) : aucun débordement horizontal, aucune erreur JavaScript, première action
visible sans défilement sur les 9 écrans et les 3 formats.

| Écran | Constat | Critère | Lot |
|-------|---------|---------|-----|
| Barre du haut (tous) | À 320 px, les 5 compteurs passent sur **2 lignes** (~110 px, 17 % de la hauteur) | U9 | A |
| Dig | À 320 px, la pastille de rareté (« COMMUN ») est **coupée / chevauchée** par le bouton du journal de minage | U2 | A — corrigé #195 |
| Dig | Bouton du journal de minage < 44 px | U5 | A — corrigé #195 |
| Tous (« ? » contextuels) | Boutons d'aide de 28 px, sans zone de toucher élargie | U5 | A |
| Boutique › Pioche | Paragraphe explicatif de la réserve (≈ 6 lignes) **ouvert par défaut** au-dessus des achats | U3 | B — corrigé #208 |
| Paramètres | Une description de 2 à 4 lignes sous chaque option affichée par défaut ; cases à cocher < 44 px | U3, U5 | B |
| Amélios | ≈ 2–3 hauteurs d'écran dès le compte neuf (cartes + coffres + guide « Où dépenser quoi ? ») ; plus long en progression (recette du 19/12) | U9, U12 | ✅ #155 (20/12) : améliorations seules (≈ 1 écran) ; coffres → Boutique › 📦 Coffres, objectifs → Quotidien (repliés), Compagnies → Saison, réinitialisation → Paramètres (repliée) |
| Collection | Onglets : icône en ligne pour « Semaine », empilée pour les autres (mise en page incohérente) | U6 | C |
| Profil | Long pseudo coupé en milieu de mot sur 2 lignes à 320 px | U2 | C |
| Quotidien | Connexion en une carte, puis onglets Jour · Semaine · Épreuves (#267, 31/12 ; Objectifs retiré le 30/12) ; mission = une carte, réclamées repliées | — | ✅ #217 (28/12), #267 (31/12) |
| Saison | Correct (onglets, classement en premier, règles derrière ?) | — | — |

**Lots proposés** (chacun petit, testable, sans changement économique) :

- **Lot A — densité et toucher mobile** : barre du haut sur une ligne à ≤ 360 px ; pastille de rareté qui ne
  chevauche plus le journal ; zone de toucher ≥ 44 px pour les « ? » et le journal (zone élargie, visuel inchangé).
- **Lot B — textes à la demande** : explication de la réserve (Boutique › Pioche) et descriptions des Paramètres
  derrière un ⓘ ou un accordéon fermé ; libellés conservés.
- **Lot C — cohérence** : onglets Collection homogènes ; pseudo long ellipsé avec infobulle.
- **Amélios et navigation** : traités par **#155** (refonte navigation globale), qui applique ces critères.

**Décision du propriétaire (21/12/2026, #139)** : les lots **A, B et C** sont traités **dans #155** (refonte
navigation globale et écran Amélios), pas dans un ticket dédié ni au fil des autres tickets.

### Passage 2 — 27/12/2026 (#211) : défilements horizontaux imposés

| Endroit | État | Ticket |
|---------|------|--------|
| Choix du Digling (Aventures, Grottes) | ✅ corrigé : retour à la ligne | #211 |
| Trophée : Saison officielle / Palmarès, neuf mesures (320 / 390 / PC, 0 / 1 / 70 joueurs) | ✅ conforme U1–U17 | #250 |
| Premier terrain ; catalogue « Essais rapides » (320 / 390 / tablette / PC) | ✅ conforme U1–U17 | #269 |
| Fiche d'un Digling : statistiques et gains du niveau ; ordre du tour en combat ; essai des statistiques (320 / 390 / PC) | ✅ conforme U1–U17 | #254 |
| Exploration : lieux, fiche de lieu, choix des Diglings, sorties en cours (320 / 390 / PC, 200 Diglings) | ✅ conforme U1–U17 | #253 |
| Onglets de l'Inventaire | ✅ corrigé : retour à la ligne | #211 |
| Rayons de la Boutique (`.shop-tabs`) | ✅ corrigé : un pictogramme par rayon, nom du rayon choisi dans le titre | #208 |
| Catégories du catalogue de construction (`.vil-cat-tabs`) | ✅ corrigé : icônes sur une seule rangée, nom de la catégorie choisie dessous | #212 |
| Filtres de rareté de la Forge (`.vil-fchips`) | ✅ supprimés : tuiles de matériaux en grille | #202 |

Passages suivants : écrans « chargés » (Amélios avancé, Inventaire, Village construit, Échanges, Compagnies,
fiches/popups), puis NL/ES.
