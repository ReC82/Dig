# #265 — Direction artistique de l'écran de minage : trois propositions

Ticket : [#265 — [P2][DA/Concept] Direction artistique plus chaleureuse et aventurière pour l'écran de minage](https://github.com/ReC82/Dig/issues/265)

**Statut : NON EN LIGNE — étude visuelle seulement, comme demandé.** Le jeu servi (`1.0.0+0149035`) n'a pas changé.
Déjà livré : rien avant cette session → Cette session : trois habillages comparables du vrai écran, mesurés, et une recommandation.

## 1. Les propositions

Ce sont des captures du **vrai écran** (serveur de test, vrais pictogrammes, même état de partie), avec une feuille de style ajoutée.
Les boutons, les textes et leur ordre sont identiques partout ; les positions ne bougent que de quelques pixels en B et C.

![Comparaison à 390 px](ticket-265/1-comparaison-390.jpg)

| | A · Lanterne | B · Galerie des mineurs | C · Grotte lumineuse |
|---|---|---|---|
| Esprit | Prudent : le même écran, réchauffé | Marqué : bois, lanternes, cristaux turquoise | Clair : caverne ouverte au jour, grès et verdure |
| Fond | Halo de lampe derrière le bloc, sans image | Décor peint, centre calme | Décor peint clair, centre calme |
| Compteurs | Mêmes cases, tons bruns | Un seul bandeau de bois | Plaquettes de grès, texte brun |
| Bloc | Lueur chaude | Cadre de bois | Cadre de pierre claire |
| Barre du bas | Brun uni | Poutre de bois | Bandeau clair, sélection turquoise |
| Poids ajouté | 0 image | 1 image, 43 Ko | 1 image, 66 Ko |
| Charge visuelle | Faible | Moyenne, sur les bords | La plus forte : feuillage près des boutons |
| Limite principale | Reste assez sage | Une lanterne passe derrière la rune | Oblige à revoir tous les autres écrans |

En taille réelle : [A](ticket-265/a-taille-reelle-390.jpg) · [B](ticket-265/b-taille-reelle-390.jpg) · [C](ticket-265/c-taille-reelle-390.jpg)

**Bloc commun, puis bloc légendaire presque détruit pendant la Rage**
![États](ticket-265/2-commun-et-critique-390.jpg)

**Petit téléphone (320 px)**
![320](ticket-265/3-petit-ecran-320.jpg)

**Simulation de daltonisme (deutéranopie)**
![Daltonisme](ticket-265/4-daltonisme-390.jpg)

**Ordinateur**
![PC](ticket-265/6-pc-1280.jpg)

## 2. Ce que les mesures disent

Contraste texte/fond mesuré sur les pixels des captures (22 textes, 320 / 390 / 1280). Seuil usuel de lisibilité : 4,5.

| | Actuel | A | B | C |
|---|---|---|---|---|
| Contraste le plus faible | **3,5** | 5,3 | 5,1 | 5,3 |
| Libellés des compteurs (« Pièces »…) | **3,5** | 6,6 | 6,6 | 6,3 |
| Onglets non sélectionnés | **3,7** | 7,9 | 8,5 | 6,7 |
| Débordement horizontal, texte coupé, bouton de moins de 44 px de haut | aucun | aucun | aucun | aucun |
| Images par seconde, processeur ralenti 4 fois | 61 | 60 | 61 | 60 |

- **L'écran actuel a un vrai défaut de lisibilité**, quel que soit le choix : libellés des compteurs et onglets non sélectionnés sont trop pâles.
- Daltonisme : les barres vie, Rage et pioche restent séparées par leur position et leur texte. Le vert de la barre de vie devient grisâtre, comme aujourd'hui.
- La fluidité est mesurée sur la machine, sans carte graphique : aucun écart entre propositions, mais **pas d'essai sur un vrai téléphone**.
- À 320 px, la zone de jeu dépasse déjà de 8 px aujourd'hui ; A et C ne changent rien, B descend à 2 px.

**Effet sur les autres écrans.** Avec la même feuille de style, sans retouche, la Boutique donne ceci :

![Boutique](ticket-265/5-boutique-sans-retouche-390.jpg)

A passe sans retouche dans la Boutique. B gêne la lecture des listes. **C les rend illisibles.** Le Village a son propre fond et ne change pas.

## 3. Mise en place progressive possible (rien n'est commencé)

1. **Choix d'une proposition**, puis mise en place sur l'écran Dig seulement (en-tête et barre du bas compris), avec réglage pour revenir au thème actuel.
2. **Écrans voisins** : tons de A dans la Boutique, Collection et Quotidien. Pour C, chaque écran sombre doit d'abord être refait en clair.
3. **Finitions si voulues** : reflet discret de lanterne, coupé si le téléphone demande moins d'animations.

Aucun bloc, Digling ou pictogramme n'est à refaire. Coût restant en images : zéro pour A ; B et C ont déjà leur décor.

## 4. Décision demandée

1. **Quelle direction : A, B, C, ou garder l'écran actuel ?** Avis bref : **B sur l'écran Dig, avec les tons de A ailleurs**. C'est le changement
   le plus net sans refaire tout le jeu. Le choix t'appartient ; un mélange est possible (« B avec un fond plus clair »).

Rien ne sera développé avant ta réponse. Le ticket n'en bloque aucun autre.

## 5. Recette UX, API IA, limites

- **Recette UX** : U1, U2, U4 (français seulement), U5, U6, U8, U9, U15 et U16 tenus sur les maquettes. EN/NL/ES à vérifier à la mise en place. U13 : décors
  créés. U14 : animations du jeu inchangées, aucune ajoutée.
- **API IA** : 2 appels `gpt-image-2.5-flare`, 1 essai chacun, 0,11 USD estimé. Prompts et coûts : `art/concepts/265/provenance.json`.
- **Limites** : valeurs de partie simulées (d'où « Œuf 50 m » à 214 m, et une jauge de Rage à 0 % en A sur le bloc commun). Bandeau bêta, bloc
  festif, porte enfouie et magie non montrés. À 320 px, seul le bloc rare est capturé.
- **Changelog joueur et onglet Bientôt** : rien, aucune nouveauté pour les joueurs.
- **Données des joueurs** : aucune touchée ; base de test neuve, supprimée ensuite.

## 6. Livraison et vérification

- Fichiers : `art/concepts/265/` (styles, décors, scripts) et ce rapport. Rien dans `public/` ni `server/`.
- Branche `docs/265-da-minage`, intégrée dans `develop`. **Non déployé** : aucun contenu servi ne change.
- Refaire les captures : `OUT=<dossier> NODE_PATH=<playwright-core> node art/concepts/265/capture.js` (serveur de test sur le port 3101), puis `planche.js`.
- Choix faits seul : captures réelles plutôt que dessins, disposition conservée pour comparer, décors limités à deux images.
- Classement : **Après lancement**.
- **SHA `develop`** : `c3ef3f8` (branche `cfd4ff6`).
- **Tests locaux** : profil RAPIDE, 10 fichiers sur 388, 108/108 verts en 32 s ; preuve réutilisée pour `develop` (même arbre `848ce507e175`).
- **GitHub Actions** : « Verdict (RAPIDE) » vert sur la [branche](https://github.com/ReC82/Dig/actions/runs/52910646009) et sur [`develop`](https://github.com/ReC82/Dig/actions/runs/52910652876).
- **Version servie** : `1.0.0+0149035`, inchangée.
- **Nettoyage #138** : 1 élément supprimé (dossier de session, 21,7 Mo), 0 échec ; worktree retiré après intégration de ce rapport.
