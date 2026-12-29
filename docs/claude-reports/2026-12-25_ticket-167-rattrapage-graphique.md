# Ticket #167 — [P3][DA] Rattrapage graphique progressif — lot 1

Lien : https://github.com/ReC82/Dig/issues/167

## 1. État réel

**Déployé en production (SHA `5339ed1`) — en attente de recette.** Lot 1 sur N (chantier progressif, P3 opportuniste,
lancé alors qu'aucun ticket P0/P1/P2 n'était prêt dans la file).

## 2. Résultat — lot 1 : les 3 cibles signalées par le propriétaire

| Cible | Avant (audit) | Après |
|---|---|---|
| Onglet **Village** (barre du bas) | emoji 🏡, **pas raccordé à l'atelier** (seul onglet sans `data-ui-icon`) | chaumière toit rouge sur une parcelle d'herbe, cohérente avec la maison niveau 1 du village |
| Icône ronde **Runes** à droite du bloc | emoji 🔮 (le même que « Fragments ») | pierre gravée d'une rune violette lumineuse ; grisée sans stock, halo violet quand une rune est active (inchangé) |
| Onglet **🥚 Objets spéciaux** (Collection → Inventaire) | emoji 🥚 | œuf mystère fêlé, lueur dorée, nid de paille — ne montre aucune espèce |

Audit : aucune des trois n'avait de visuel IA (aucune image dans l'atelier pour ces emplacements). Une vignette
d'actualité « runes » IA existait (`public/assets/news/v1/runes-256.webp`) ; comparée à taille réelle (30 px), son glyphe
fin se lit moins bien que la nouvelle rune à glyphe unique et épais → nouvelle image gardée (coût du doublon : 0,08 USD).

Aucun changement de gameplay, prix, taux, inventaire ni visuel mystère.

### Changements

- `server/uiIcons.js` : 3 nouvelles cibles de l'atelier `ui:village` (nav), `ui:runes` (minage), `ui:objets_speciaux`
  (sections), avec consignes d'illustration. Identifiants stables : le propriétaire les retrouve dans
  🎨 Atelier d'icônes (filtre Zone) avec historique, réutilisation et retour arrière.
- `tools/icons/generate-ui-icon.js` (nouveau) : génération hors ligne d'UN pictogramme par commande, même pipeline que
  l'atelier (prompt pictogrammes, contrôles `process.js`, WebP 256), sur une base de TRAVAIL ; export dans
  `art/ui-icons/<id>-<sha>.webp` + `art/ui-icons/provenance.json` (prompt, modèle, coût, contrôles).
- `server/iconStudio.js` : `importPreparedUiIcons()` au démarrage — vérifie l'empreinte, range l'image dans l'atelier
  (générée + validée, coût journalisé) et **l'applique une seule fois**, seulement si le pictogramme n'a jamais été
  appliqué ni ramené à l'emoji dans le panel. Un retour arrière du panel n'est jamais rejoué. `DIG_PREPARED_UI_ICONS=0`
  désactive l'import. Rien n'est supprimé.
- Jeu : `public/index.html` (onglet Village raccordé), `public/js/runes.js` (icône ronde), `public/js/monuments.js`
  (onglet Objets spéciaux, `data-ui-lead`), CSS (`style.css` 34 px dans le bouton de 48 px, `monuments.css`).
  Repli permanent sur l'emoji d'origine (image absente, hors ligne, erreur de chargement — testé).
- `docs/DA-RATTRAPAGE-167.md` (nouveau) : **registre durable des cibles** (lot 1 livré, 26 pictogrammes restants,
  autres familles, réutilisations sans coût, lot 2 proposé).
- Changelog joueur : `server/content/changelog/2026-12-25-nouvelles-icones-lot1.json` (feature, minor, tous, lien
  Minage). Pas d'annonce Bientôt (rattrapage graphique, pas une fonctionnalité).

## 3. SHA et procédure de test

- Branche `feature/167-rattrapage-graphique`, commit `7c7898f` ; **SHA sur `develop` : `5339ed1`** (merge `--no-ff`).
- `npm test` ; `node --test test/ui-icons-prepared-167.test.js test/ui-icons.test.js`.
- Parcours navigateur : `NODE_ENV=development DB_FILE=test-167.sqlite PORT=3167 ADMIN_SECRET=… node server/index.js`
  puis `DIG_E2E_BASE=http://127.0.0.1:3167 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/ui-icons-167.e2e.js`.

## 4. Vérifications

- **Tests locaux** : `npm test` 1903/1903 (branche) ; release `5339ed1` 1903/1903 **sans fichier de clé IA**
  (`HOME` temporaire).
- **GitHub Actions** : run https://github.com/ReC82/Dig/actions/runs/51704609294 — `develop` `5339ed1` — **success**.
- **Version servie** : `/api/version` = `1.0.0+5339ed1` sur dig.lodygames.com et dig.lodylands.com (200).
- Nouveaux tests : `test/ui-icons-prepared-167.test.js` (provenance/empreintes/WebP 256 transparent, import unique,
  retour à l'emoji du panel respecté, coûts non dupliqués, empreinte modifiée ignorée, raccords du jeu) ;
  `test/ui-icons.test.js` (raccordement étendu à runes.js/monuments.js).
- e2e Chromium `test/e2e/ui-icons-167.e2e.js` : **34/34 OK** (320×640, 390×844, 1280×900 ; repli emoji ; aucune erreur
  JS ; aucun débordement) ; redémarrage du serveur de test : aucun nouvel import (idempotent).
- Données joueurs : aucune écriture hors tables de l'atelier (`icon_studio_assets/events/calls`) ; empreintes
  identiques avant/après démarrage sur copie de la base ; après déploiement, comptes et hachages de `users`, `seasons`,
  `leagues` identiques à la sauvegarde, `quick_check` ok.

## 5. Déploiement

- SHA déployé : **`5339ed1`** (ffdd5c3 → 5339ed1, npm ci inutile). Sauvegarde vérifiée :
  `~/backups/dig/dig-20261225-030718-pre-deploy-5339ed1.sqlite`.
- Journal : `[icon-studio] 3 pictogramme(s) préparé(s) rangé(s) dans l'atelier, appliqué(s) en jeu : village, runes,
  objets_speciaux` ; `/api/ui-icons` sert les 3 ; les 3 images répondent 200 `image/webp` (~14 Ko).
- Retour arrière : par icône, panel → 🎨 Atelier d'icônes → cible → pictogramme d'origine (définitif) ; code :
  `git reset --keep ffdd5c3` + redémarrage (les icônes redeviennent des emoji, rien à restaurer en base).

### Test fonctionnel à faire par le propriétaire (Ctrl+F5 ou relance de l'appli)

1. Barre du bas : l'onglet **Village** montre la petite chaumière (même taille que les autres onglets).
2. Écran de minage : le bouton rond à droite du bloc montre la **pierre gravée violette** ; sans rune elle est grisée et
   ouvre Boutique → Runes ; avec une rune active, halo violet et pastille des blocs restants.
3. Collection → Inventaire : l'onglet **Objets spéciaux** commence par l'**œuf mystère** (plus d'emoji 🥚).
4. Panel → 🎨 Atelier d'icônes : les 3 cibles apparaissent (zones Navigation, Minage, Titres de sections), image
   « validée » et « en jeu », coût journalisé.

Classement : **Après lancement** (cosmétique).

## 6. Recette UX (U1–U14)

- Tenus : lisible à 26–34 px sur fond sombre, contraste correct (violet/crème sur ardoise) ; zones tactiles inchangées
  (bouton runes 48 px, onglets ≥ 36 px) ; libellés et noms accessibles conservés ; aucun texte ajouté ; WebP 256 ~14 Ko ;
  repli emoji ; cache : URL immuable par empreinte, liste `/api/ui-icons` sans cache. U13 tenu pour les 3 cibles.
- U14 : aucune animation ajoutée (icônes statiques ; les états actif/inactif existants s'appliquent à l'image).
- Limite : sur une base de test où les autres onglets sont encore des emoji, le libellé « Village » est ~4 px plus bas ;
  en production tous les onglets sont des images de même taille CSS.
- Placeholders restants : voir `docs/DA-RATTRAPAGE-167.md` (26 pictogrammes `ui:` sans image, bombes en emoji).

## 7. API IA

3 appels image `gpt-image-2.5-sunburst` (une image par appel, aucun nouvel essai, aucun refus) : 3 × 0,0822 =
**0,25 USD** estimés (provenance `art/ui-icons/provenance.json`). `node tools/icons/ai-usage.js` : « 2026-12 : 14.84 USD
estimés — aucun garde-fou mensuel local · aucun refus insufficient_quota en cours » (14.59 avant).

## 8. Choix techniques faits seul

- **Atelier plutôt qu'assets statiques** : cibles `ui:` du registre existant (consigne du ticket : réutiliser l'atelier,
  ses IDs et son historique) → le propriétaire peut régénérer, réutiliser ou revenir à l'emoji depuis le panel.
- **Application au démarrage, une seule fois**, sur le modèle de `importPreparedImages` (#165) ; jamais sur une cible
  déjà touchée dans le panel.
- Rune : nouvelle image gardée plutôt que la vignette d'actualité (lisibilité à 30 px).

## 9. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Si une des 3 icônes ne plaît pas : panel → Atelier → « pictogramme
d'origine » ou nouvelle proposition ; le lot suivant en tiendra compte.)

## 10. Reste à faire (lots suivants, P3 opportuniste)

Lot 2 proposé (≤ 6 images) : médailles argent/bronze (compléter la série de l'or), icônes des bombes, réutilisations
sans coût (`quete_coins100` ← pièces, `quete_find_gem` ← gemmes, `coffres` ← coffre simple). Détail et statuts :
`docs/DA-RATTRAPAGE-167.md`.

## 11. Nettoyage de fin de ticket (#138)

**Nettoyage fin de ticket #167** : 3 élément(s) supprimé(s) (193.1 Mo) · libre 23.51 Go → 23.70 Go · conservés 0 · échecs 0
- supprimé : dossier de session `/tmp/dig-session-167-…` (7.7 Mo)
- supprimé : base de test du worktree `ticket-167/server/data/test-167.sqlite` (5.1 Mo)
- supprimé : worktree du ticket `/home/ubuntu/dig-worktrees/ticket-167` (180.3 Mo) — branche conservée

---

# Session du 27/12/2026 — lot 2 : Fer météorique et médailles

**EN LIGNE — BÊTA RÉELLE (tous) — SHA servi `d1595ea`, en attente de recette**
Déjà livré : icônes du Village, des Runes et des Objets spéciaux → Cette session : vrai visuel du Fer météorique
(retour du propriétaire du 25/12), cinq autres blocs dans le même cas, médailles d'argent et de bronze.

## Pourquoi le Fer météorique montrait encore un emoji

L'illustration existait : générée dans l'atelier le 17/12 à 13:04 et « appliquée » aussitôt. Mais pour un **bloc**,
l'atelier n'écrit que le **brouillon** du catalogue ; ce brouillon n'a jamais été publié. Les joueurs voyaient donc
toujours ☄. L'image représente bien une pierre métallique sombre à cratères et reflets : **aucune génération nécessaire**.
Cristal ancien, boule de neige, paquet cadeau, bonnet de Noël et bouchon de champagne étaient dans le même cas.

## Changements

- `server/blockCatalog.js` `publishChosenImages` : publie **une seule fois** ces 6 images (nouvelle version du catalogue),
  seulement si le brouillon porte encore ce choix exact et si le bloc publié n'a pas d'image. Seul le champ `image` change :
  PV, récompense, poids, rareté, profondeur et identifiants identiques. Autres saisies du brouillon conservées.
- Même image partout : minage, inventaire, runes, boutique de matériaux, village, duels (`IconLibrary`), et désormais les
  sources d'œufs du bestiaire et de la chasse (`public/js/creatures.js`), qui affichaient encore des emojis.
- Médailles d'argent et de bronze (`ui:medaille_argent`, `ui:medaille_bronze`), même forme que l'or.
- Objectifs « 100 pièces » et « trouver une gemme » : réutilisation des images Pièces et Gemmes, sans appel.
- Changelog joueur : `2026-12-27-nouvelles-icones-lot2`. Bientôt : aucune annonce (rattrapage graphique).

## Non fait

- **Bombes** : OpenAI a refusé les deux premières demandes (pétard, bombe de roche ; `moderation_blocked`, 0 USD). Je n'ai
  pas reformulé pour contourner ce filtre, ni demandé les deux dernières. Les emojis restent.
- Bonhomme de neige et pain d'épices : images existantes jamais choisies par le propriétaire (aspect de caillou), laissées en emoji.

## API IA

4 appels `gpt-image-2.5-sunburst` : 2 réussis (0,16 USD estimés), 2 refusés (0 USD).

## Recette UX

Captures réelles 320 / 390 / PC relues ; e2e `test/e2e/block-images-167.e2e.js` 31/31 (repli emoji si l'image échoue, aucun
débordement, aucune erreur JS). U13 tenu sauf bombes ; U14 sans objet (images fixes). Cache : URL par empreinte, donc
immuable sans risque d'ancienne image.
Limite : les médailles et les matériaux de la boutique/inventaire sont contrôlés par leur rendu commun, pas écran par écran.

## Validation et déploiement

- **Tests locaux** : `validate.js` CRITIQUE, 296/296 fichiers, 2268/2268, 16 min 05 s (arbre `f45e34fa36ea`) ; preuve réutilisée
  pour develop et la release (même arbre).
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52026326551 ; `develop` `d1595ea`
  https://github.com/ReC82/Dig/actions/runs/52027961448 ; `main` https://github.com/ReC82/Dig/actions/runs/52027964233 — success.
- **Version servie** : `1.0.0+d1595ea` sur dig.lodygames.com et dig.lodylands.com.
- **SHA sur `develop`** : `d1595ea` (branche `c1a0ec0`). Procédure de test : en-tête de `test/e2e/block-images-167.e2e.js`.
- Copie de la base : empreintes des 6 tables joueurs identiques ; catalogue v6 → v7, 6 champs `image` changés, 0 autre écart.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261227-005525-pre-deploy-d1595ea.sqlite`. Après déploiement : `quick_check` ok,
  mêmes nombres de lignes, journal « images publiées (v7) », image du Fer météorique servie (200, `image/webp`).
- Aucun drapeau modifié.

## Retour arrière

Panel → catalogue de blocs → version précédente (jamais rejoué) ; médailles et objectifs : Atelier → pictogramme d'origine.
Code : SHA précédent `d3f9e6e`, base inchangée hors ajouts.

## Test à faire

1. Mine à partir de 650 m : le Fer météorique est une pierre métallique sombre à cratères (il est rare).
2. Plus rapide : Collection → Diglings → Bestiaire → un Digling fossile : les blocs légendaires sont illustrés.
3. Saison → Classement : les 2e et 3e places portent une médaille illustrée.

## Décisions demandées

Aucune décision utilisateur nécessaire. Classement : **Après lancement**.
Choix faits seul : publier aussi les 5 autres images déjà choisies au brouillon ; ne pas insister sur les bombes.

## Reste à faire

Lot 3 proposé dans `docs/DA-RATTRAPAGE-167.md` (22 pictogrammes restants).

## Nettoyage de fin de ticket

**Nettoyage fin de ticket #167** : 3 élément(s) supprimé(s) (598.0 Mo) · libre 22.01 Go → 22.59 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-167-NOBJ2D (39.9 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-d1595ea (279.1 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-167 (279.1 Mo)

---

# Session du 29/12/2026 — lot 3 : fragments, Boutique, Saison, Quotidien, village

**EN LIGNE — BÊTA RÉELLE (tous) — SHA servi `a15938f`, en attente de recette**
Déjà livré : lots 1 et 2, validés par le propriétaire (28/12) → Cette session : six nouvelles illustrations, et des images
déjà en jeu branchées là où il restait des emojis.

## Changements

| Où | Avant | Après |
|---|---|---|
| Boutique, rayon Pioche | ⛏ | pioche et pierre à aiguiser |
| Boutique, rayon Coffres | 📦 | image du coffre simple (réutilisée) |
| Boutique, rayon Runes | 🔮 | pierre gravée du lot 1 (réutilisée) |
| Saison, onglet Récompenses et points de récompense | 🏅 | jeton étoilé |
| Quotidien, onglet Jour | 🎯 | liste de missions et soleil |
| Collection, onglet Événements | 🎉 | cône à confettis |
| Fragments de relique (règles de saison, parrainage, reliques, village) | 🔮 | éclats de cristal violets |
| Village, solde et recettes : pièces, gemmes | 🪙 💎 | images déjà en jeu (réutilisées) |
| Détail du bloc, groupe des reliques | 🔮 | image Reliques (réutilisée) |
| Amélios, cartes Fragments et Reroll bloc | 🔮 🔄 | images prêtes, **pas visibles** : ces deux cartes sont masquées dans le panel |

- `server/iconStudio.js` : la réutilisation accepte un coffre de la boutique comme source (`chest:<id>`). Mêmes garanties :
  appliquée une seule fois, jamais par-dessus un choix fait dans le panel.
- `public/css/trades.css` : à 320 px, l'icône d'un onglet de Collection était réduite à 11 px ; elle suit l'emoji voisin.
- Aucun changement de gameplay, prix, taux ou drapeau. Emoji d'origine en repli.
- Changelog joueur : `2026-12-29-nouvelles-icones-lot3`. Bientôt : aucune annonce (rattrapage graphique).

## Écartés, avec la raison

- Objectifs (`objectifs`, `quete_depth25`, `quete_upgrade5`) : #217 prévoit de retirer cet onglet.
- Thème de la semaine : une image unique remplacerait l'emblème propre à chaque thème.
- `badges` : cette cible n'a plus d'emplacement dans le jeu. `info` : pictogramme utilitaire.
- Six blocs festifs : faits par #223. Bombes : refus d'OpenAI au lot 2, non retentées.

## API IA

6 appels `gpt-image-2.5-sunburst`, 6 réussis au premier essai, 0,49 USD estimés. Provenance : `art/ui-icons/provenance.json`.
Le visuel « Reroll bloc » (0,08 USD) a été généré avant que je constate que sa carte est masquée ; il servira si elle revient.
`ai-usage.js` : API IA de Dig — 2026-12 : 38.26 USD estimés — aucun garde-fou mensuel local (limite = crédits prépayés) Crédits : aucun refus « insufficient_quota » en cours (37,77 avant cette session).

## Recette UX

Captures 320 / 390 / PC relues ; `test/e2e/ui-icons-lot3-167.e2e.js` 79/79 sur une copie de la base (chargement, taille,
débordement, erreurs JS, repli emoji). U2, U13, U15, U16 tenus pour les cibles du lot ; U14 sans objet (images fixes).
Écarts constatés, antérieurs et non corrigés ici :
- village à 320 px : le titre « Mon village » est abrégé (même largeur avec les emojis) ;
- village à 320 px : dans une recette avec bouton d'achat, le nom du matériau est coupé.

## Validation et déploiement

- **Tests locaux** : `validate.js` CRITIQUE, 340/340 fichiers, 2666/2666, 17 min 02 s (arbre `56b1cf97d998`) ; preuve réutilisée
  pour develop et la release (même arbre).
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52462198268 success ; `develop` `a15938f`
  https://github.com/ReC82/Dig/actions/runs/52464917741 success ; `main` https://github.com/ReC82/Dig/actions/runs/52465223808 success.
- **Version servie** : `1.0.0+a15938f` sur dig.lodygames.com et dig.lodylands.com (200).
- **SHA sur `develop`** : `a15938f` (branche `c06853d`). Procédure de test : en-tête de `test/e2e/ui-icons-lot3-167.e2e.js`.
- Copie de la base : empreintes des 6 tables joueurs identiques. Après déploiement : identiques à la sauvegarde, `quick_check` ok.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261229-073246-pre-deploy-a15938f.sqlite`. Aucun drapeau modifié.
- Non vérifié : vrai téléphone.

## Retour arrière

Par icône : panel → Atelier d'icônes → cible → pictogramme d'origine (jamais rejoué). Code : SHA précédent `73bf009`.

## Test à faire (1 min, après rechargement)

1. Boutique : les rayons Runes, Coffres et Pioche sont illustrés.
2. Saison (trophée) → Récompenses : jeton étoilé. Quotidien → Jour : liste de missions. Collection → Événements : confettis.
3. Mon village : pièces, gemmes et fragments illustrés en haut à droite.

## Décisions demandées

Aucune décision utilisateur nécessaire. Classement : **Après lancement**.

## Reste à faire

Lot 4 proposé dans `docs/DA-RATTRAPAGE-167.md` : rayon Matériaux, boutique de cadeaux à son ouverture, puis reliques et badges
encore en emoji.

## Nettoyage de fin de ticket

**Nettoyage fin de ticket #167** : 2 élément(s) supprimé(s) (340.5 Mo) · libre 20.07 Go → 20.40 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-167-w4Yyph (4.8 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-a15938f (335.7 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-167 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
Le worktree du ticket est retiré après l'intégration de ce rapport.
