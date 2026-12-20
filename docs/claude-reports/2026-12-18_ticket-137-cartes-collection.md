# Ticket #137 — [P1][UX] Collections — fiches au format cartes à collectionner Dig

Lien : https://github.com/ReC82/Dig/issues/137

## 20/12/2026 — corrections de la recette mobile du propriétaire (19/12)

### 1. État réel

**Déployé en production (SHA `8d7bb24`) — en attente de recette.** Branche `feature/137-cartes-collection` (`bf375b6`), intégrée dans `develop` (`8d7bb24`).

Trois commentaires du propriétaire du 19/12 (13:02, 13:18, 13:20) : « validation partielle », GO pour corriger la pastille de
l'onglet Échanges, polir la fiche-carte et compacter l'écran Échanges. Tout est traité dans ce ticket, sans changement
d'économie, d'échanges (règles et limites serveur inchangées), de drops ni de bonus, sans aucun coût IA.

### 2. Résultat visible

**Onglet 🔄 Échanges (Collection)**
- La pastille rouge de notification est **hors flux** (coin haut droit de l'onglet) : l'icône et le libellé ne bougent
  plus, avec ou sans notification (mesuré : 0 px d'écart à 1280, 390 et 320 px).
- 320 px : les cinq onglets tiennent sur une ligne de libellés, « Échanges » n'est plus coupé au milieu du mot.

**Fiche-carte d'un souvenir (ex. Pull de Noël)**
- **✕ fixé en haut** et **barre d'actions fixée en bas** (zone sûre du téléphone) : « 🔄 Échanger un double » et
  « Fermer » sont visibles **dès l'ouverture, sans défiler**, et restent visibles en défilant. Focus initial sur ✕.
- **Recto** : visuel, effets, quantité. **Histoire**, **provenance** et « Ce jour-là / Pourquoi cet objet ? » sont des
  sections **repliées par défaut** sous la carte (contenu conservé à l'identique).
- **Date** : « ⛏️ Trouvable en minant jusqu'au 1 janvier » (ou « Plus trouvable depuis le … ») au lieu de l'ambigu
  « Jusqu'au 1 janvier » ; les effets affichent « ♾️ Effet permanent ».
- Texte obsolète corrigé : « Les doubles seront échangeables à l'ouverture des échanges » devient, quand les échanges sont
  ouverts, « Tes doubles s'échangent dans l'onglet 🔄 Échanges ; … » (l'ancien texte reste seulement si les échanges sont
  fermés au compte).
- **Audit Grotte Chauvet ↔ Pull de Noël** : la correspondance est exacte (base de production = fichier
  `server/content/event-lore/noel_2026.json`, objet `noel26_18_pull_qui_gratte`, date éditoriale 18/12 = découverte de la
  grotte Chauvet le 18/12/1994). Les explications de Noël sont des **faits historiques du jour**, pas l'histoire de l'objet :
  c'était le titre « Pourquoi cet objet ? » qui créait l'incohérence. Pour cet événement seulement (`"loreKind": "day"`),
  le titre devient « 📅 Ce jour-là dans l'histoire » (FR/EN/NL/ES). Aucune histoire inventée ni modifiée ; Novembre garde
  « Pourquoi cet objet ? » (ses faits expliquent bien les objets).

**Grille des souvenirs / collection**
- Cases de **même hauteur**, icône, nom et rareté **alignés** d'une case à l'autre ; noms jamais tronqués.
- **Raccourci 🔄** dans le coin d'une case qui a un double libre (échanges ouverts) : ouvre 🔄 Échanges avec la carte
  **présélectionnée**. Rien n'est proposé ni confirmé automatiquement.

**Écran Échanges**
- Plus de paragraphe d'introduction ni de compteurs longs dans le flux : **quotas courts** « 1/5 auj. · 0/3 en attente »
  (intitulé accessible complet) + bouton **ℹ️** qui ouvre les règles et limites à la demande.
- **Carte choisie** (depuis la fiche ou la grille) affichée en tête, contour cyan, avec « ✕ Retirer » et « ‹ Collection »
  (retour sur la même carte de la grille). Sélection **conservée** entre Offres / Privé / Reçues / Envoyées.
- Offres : filtre **« Contre ma carte (n) »** actif d'office (offres qui demandent ce double) ; « ＋ Publier une offre » et
  une proposition privée démarrent avec ce double déjà coché (✓ visible).
- Privé : la liste « Mes doubles » sert de sélection (toucher = choisir / retirer).

### 3. Fichiers

`public/js/main.js` (fiche-carte, raccourci grille, présélection, retour), `public/js/trades.js` (en-tête compact, ℹ️,
carte choisie, filtre), `public/js/digCard.js` (« Effet permanent »), `public/js/i18n.js` (textes FR/EN/NL/ES),
`public/index.html` (✕ et barre d'actions de la fiche), `public/css/digCard.css`, `public/css/trades.css`,
`server/monthlyEvents.js` (`loreKindOf`, champ `lore.kind`), `server/content/event-lore/noel_2026.json` (`loreKind`),
`server/content/changelog/2026-12-20-cartes-echanges-raccourci.json`, tests `test/collection-cards-137.test.js` (+4),
`test/e2e/collection-cards-137.e2e.js` (parcours 320/390/1280, 4 langues).

### 4. Tests

- `npm test` complet sur la release `8d7bb24`, **sans fichier de clé IA** (`HOME` temporaire) : **1 763 / 1 763**.
  (Passage précédent sur la branche : 1 762/1 763, seul échec = pilote italien à 99,6 % → 6 clés italiennes ajoutées à la
  main dans `i18n/it.json`, sans IA, puis `node tools/i18n/cli.js build it` ; test i18n 13/13.)
- `test/collection-cards-137.test.js` : 14/14 (4 nouveaux : explication « fait du jour » et mapping, disponibilité ≠ effet
  permanent et textes des 4 langues, structure de la fiche (✕, barre d'actions, sections repliées), pastille hors flux,
  raccourci, présélection sans écriture).
- Parcours Chromium (serveur de test, données simulées) `test/e2e/collection-cards-137.e2e.js` : **126 / 126** à
  1280×900, 390×844 et 320×640 — action et ✕ visibles sans défiler et après défilement, sections repliées, focus initial
  sur ✕, disponibilité / effet permanent, note des doubles, présélection visible + filtre « Contre ma carte » + ℹ️,
  publication préremplie, sélection conservée, retour sur la carte, **aucun POST automatique**, grille de même hauteur avec
  icônes et raretés alignées, raccourci seulement sur un double libre, pastille : 0 px de déplacement du libellé,
  EN/NL/ES sans débordement, ancienne fiche si drapeau OFF, aucune erreur console.
- `node scripts/check-player-changelog.js` : 75 entrées valides.
- GitHub Actions sur `8d7bb24` : `develop` **success** (https://github.com/ReC82/Dig/actions/runs/50572018403), `main`
  **success** (https://github.com/ReC82/Dig/actions/runs/50572040704). Version servie : `1.0.0+8d7bb24`.

### 5. Déploiement

- Copie de la base de production démarrée avec la release (port 3122) : `/health` ok, `/api/version` = `1.0.0+8d7bb24`,
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ;
  copie supprimée.
- `main` avancé en avance rapide `c1e5fc6 → 8d7bb24` ; `scripts/deploy.sh` (de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261220-034551-pre-deploy-8d7bb24.sqlite`, pas de `npm ci` (lock inchangé), santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+8d7bb24` ; journal sans erreur ;
  `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep c1e5fc6` + `sudo systemctl restart dig` (aucune migration, aucune
  donnée touchée). Aucun drapeau modifié (`collection_cards` reste public) ; aucune annonce Bientôt concernée (amélioration
  d'une fonctionnalité déjà livrée).
- Changelog joueur : `server/content/changelog/2026-12-20-cartes-echanges-raccourci.json` (feature, minor, inscrits,
  écran Collection).

### 6. Test fonctionnel à faire par le propriétaire (téléphone, puis PC)

1. Collection → 🔄 Échanges avec une notification non lue : la pastille rouge est dans le coin, l'icône et le mot
   « Échanges » sont à la même hauteur que les autres onglets.
2. Collection → 🎉 Événements → toucher **Pull de Noël qui gratte** (ou un souvenir en double) : ✕ en haut, « Échanger un
   double » + « Fermer » en bas **sans défiler** ; « ⛏️ Trouvable en minant jusqu'au … » sous la carte, « ♾️ Effet
   permanent » dans les effets ; « 📜 Histoire de l'objet », « 🧭 Provenance » et « 📅 Ce jour-là dans l'histoire » repliés.
3. Toucher « Échanger un double » : l'écran Échanges s'ouvre avec la carte choisie en tête (contour cyan), filtre « Contre
   ma carte » ; ℹ️ ouvre les règles ; « ‹ Collection » ramène sur la carte. Aucune proposition n'est envoyée sans ton clic.
4. Sur la grille, le petit 🔄 d'un double fait la même chose. Cases de même hauteur, noms entiers.
5. Refaire 2–3 en EN/NL/ES et à 320 px si possible.

Classement : **Après lancement** (polish UX d'une fonctionnalité active, aucun risque de données).

### 7. Choix techniques faits seul

- Titre « Ce jour-là dans l'histoire » piloté par un champ de fichier (`"loreKind": "day"`) lu au démarrage, sans
  migration de base ; aucune donnée d'explication modifiée.
- Barre d'actions et ✕ en `position: sticky` dans la fiche (pas de nouvelle fenêtre) ; repli des sections en `<details>`
  natifs (clavier, lecteurs d'écran) ; focus gardé dans la fiche (✕, résumés, actions, lien de source).
- Raccourci de grille = bouton voisin de la case (jamais imbriqué dans le bouton de la case).
- Présélection = « Tu donnes » par défaut ; jamais de requête d'écriture déclenchée par la présélection (vérifié en test).

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 9. Reste à faire

Rien pour ce retour. Hors périmètre (signalé) : les libellés des onglets de Collection à 390 px restent sur deux lignes
pour « Événements » / « Inventaire » (césure existante, alignement conservé).


## 18/12/2026 — livraison

### 1. État réel

**Déployé en production (SHA `3e3f6ca`) et ACTIVÉ pour tous les joueurs inscrits — en attente de recette.**
Activation conforme au commentaire du propriétaire du 17/12 (11:41) : « déployer ET activer sur la plateforme actuelle
pour tous les testeurs inscrits ». Les invités gardent l'ancienne fiche.

### 2. Résultat visible

Collection → toucher un objet (🗓️ Semaine, 🎉 Événements en cours ou mois passés, archives) ouvre une **carte Dig** :

- **cadre de la couleur de rareté** + **pépites ◆** (1 commun → 5 légendaire) + rareté écrite (jamais la couleur seule) ;
  reflet doré lent sur les légendaires (coupé si « réduire les animations ») ;
- **nom**, **illustration** (image publiée, sinon emoji) sur fond de strates de terre ;
- ligne de type : « 📅 Objet de la semaine », « 🎉 Souvenir du mois » ou « 🏛️ Objet de collection » (archives) ;
- **collection + numéro** « N° 3/7 » (semaine : ordre des jours ; souvenirs : rang parmi les objets publiés de l'événement) ;
- **histoire** de l'objet ;
- **« ✨ Effets en jeu »** seulement si l'objet a un effet : texte exact du moteur (cible, conditions), état « Actif » /
  « Inactif · prochain créneau le … » / « Terminé le … », « ♾️ Permanent » sans date de fin ; « Suspendu » si les bonus
  des souvenirs sont coupés dans le panel ; aucun bloc si aucun effet ;
- pied : dates (fin de l'événement, découverte), saison ; **souvenirs : « Possédé ×N » + « N double(s) échangeable(s) »** ;
  objets de collection : « Un seul exemplaire par joueur » (jamais ×N) ;
- sous la carte (inchangé) : provenance des exemplaires et règle des doubles (#93), jour de référence, « Pourquoi cet objet ? » ;
- **« 🔄 Échanger un double »** seulement si l'onglet Échanges est ouvert à ce compte ET qu'un double est libre → ferme la
  fiche et ouvre 🔄 Échanges ;
- **objet non trouvé = dos de carte** : « ? », logo DIG!, rareté seulement si elle est déjà publique (semaine en cours,
  souvenirs), texte générique ; aucun nom, image, numéro, effet ni action ;
- **aperçu d'échange** (🔄 Échanges → Proposer, une fois les deux souvenirs choisis) : deux cartes compactes
  « Tu donnes ⇄ Tu reçois ».

Grilles, archives compactes #114, distinction hebdo/mensuel, drops, bonus et possessions : **inchangés**. Aucun asset IA.
Langues : FR/EN/NL/ES + IT (aperçu), mobile et PC.

### 3. Changements

- `public/js/digCard.js` (nouveau) : composant réutilisable (HTML entièrement échappé, image limitée au site/https).
- `public/css/digCard.css` (nouveau) : carte, dos, version compacte, aperçu d'échange.
- `public/js/main.js` : `showFindSheet` / `showEventItemSheet` → carte si activée ; `_openItemSheet` accepte `card`
  (anciennes fiches badges/reliques/quotidien intactes) ; Tab garde le focus dans la fiche en atteignant les actions et
  le lien de source (avant : seul « Fermer ») ; `_loadCardsAccess()`.
- `public/js/trades.js` : aperçu compact des deux souvenirs choisis.
- `server/collectionCards.js` (nouveau) : `GET /api/collection/cards` → `{ enabled, mode }` ; décision du propriétaire.
- `server/previews.js` : avant-première `collection_cards` (panel 🧪 Avant-premières).
- `server/monthlyEvents.js` : champ `no` (numéro) pour les souvenirs **trouvés** seulement.
- `server/index.js` : route + décision au démarrage.
- Changelog joueur : `server/content/changelog/2026-12-18-cartes-collection.json` (feature, major, registered,
  lien collection, `replacesSoon: "cartes-collection"` → l'annonce 🔜 Bientôt « Tes objets en cartes à collectionner »
  sera archivée à la publication de la nouveauté).
- Tests : `test/collection-cards-137.test.js` (10 tests), parcours navigateur `test/e2e/collection-cards-137.e2e.js`.

### 4. SHA et procédure de test

- Branche `feature/137-cartes-collection` (commit `597e4f4`), **develop = `3e3f6ca`**, déployé `3e3f6ca`.
- `npm test` ; parcours : `DB_FILE=test-137.sqlite PORT=3131 node server/index.js` puis
  `DIG_E2E_BASE=http://127.0.0.1:3131 NODE_PATH=<playwright-core> node test/e2e/collection-cards-137.e2e.js`.

### 5. Vérifications

- Tests locaux : 1623/1623 (branche), 1623/1623 (develop `3e3f6ca`), 1623/1623 (release), 1623/1623 **sans fichier de
  clé IA** (`HOME=$(mktemp -d)`).
- GitHub Actions : develop `3e3f6ca` success https://github.com/ReC82/Dig/actions/runs/50225836634 ;
  main `3e3f6ca` success https://github.com/ReC82/Dig/actions/runs/50228928585.
- Navigateur Chromium (serveur de test, données d'événement simulées) PC 1280×900 et mobile 390×844 : 19 contrôles × 2
  OK — carte légendaire, n° 1/4, effets exacts et états, ×3 / 2 doubles, titre accessible, aucune barre horizontale
  (carte 340 px PC / 328 px mobile), action Échanger → onglet Échanges, Tab reste dans la fiche, Échap, dos de carte sans
  fuite, souvenir ×1 sans effet, objet d'origine « un seul exemplaire », NL, aperçu compact, drapeau OFF = ancienne
  fiche, aucune erreur console.
- Non vérifié : parcours sur un vrai compte en production (aucun compte créé en prod) ; aperçu d'échange vu dans le
  vrai formulaire (contrôlé en reproduction du même HTML + test statique).
- Données joueurs : aucune écriture ; seule nouvelle ligne de réglage `preview_features.collection_cards` + journal.

### 6. Déploiement

- Copie de production : décision appliquée (`public`), `/health` ok, `/api/version` = `1.0.0+3e3f6ca`, empreintes
  `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques ; copie supprimée.
- `main` avancé en avance rapide `9e826b6 → 3e3f6ca` ; `scripts/deploy.sh` (release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261218-060055-pre-deploy-3e3f6ca.sqlite`, santé + version OK.
- Après : dig.lodygames.com et dig.lodylands.com 200 + `1.0.0+3e3f6ca`, `digCard.js`/`digCard.css` 200, journal sans
  erreur (« [cartes] Décision … appliquée : public »), `quick_check` ok, empreintes identiques à la sauvegarde.
- **Retour arrière** : immédiat sans redéploiement → panel 🧪 Avant-premières → « Fiches de collection au format cartes »
  → Off (ancienne fiche pour tous ; la décision n'est jamais rejouée). Code : `git reset --keep 9e826b6` + restart.

**Test à faire en jeu (propriétaire, compte inscrit)** :
1. Collection → 🎉 Événements → toucher un souvenir possédé de Noël : carte avec cadre de rareté, « N° x/31 », histoire,
   effets (état Actif/Inactif, Permanent), « Possédé ×N ». Si tu as un double et l'onglet 🔄 Échanges : bouton
   « Échanger un double » → ouvre Échanges.
2. Toucher une case « ? » : dos de carte, rareté seule, rien d'autre.
3. 🗓️ Semaine → toucher un objet trouvé : carte « Objet de la semaine », « Un seul exemplaire par joueur ».
4. 🔄 Échanges → Proposer → choisir un joueur, son souvenir et ton double : deux cartes « Tu donnes ⇄ Tu reçois ».
5. Sur téléphone : la carte tient sans défilement horizontal ; changer la langue (NL/ES) et rouvrir.

Classement : **Après lancement** (amélioration d'affichage, non bloquante pour le MVP).

### 7. Choix techniques faits seul

- Interrupteur = avant-première #131 (`collection_cards`) plutôt qu'un nouveau réglage : déjà dans le panel, modes
  off/privé/pilote/public, journal ; activation par décision journalisée une fois (même mécanisme que #146), jamais
  par-dessus un choix du panel.
- Invités : ancienne fiche (le GO vise les « testeurs inscrits ») ; ancienne fiche conservée intégralement comme repli.
- Numéro des souvenirs calculé au serveur parmi les objets publiés, envoyé seulement pour un objet trouvé (les tests
  existants interdisent toute donnée en plus sur un « ? »). Objets retirés du tirage : pas de numéro.
- Effets non dupliqués : la ligne « Bonus » de l'ancienne fiche disparaît en mode carte (elle est dans la carte).
- « Un seul exemplaire » sur les objets de collection (règle du 05/12) ; ×N réservé aux souvenirs.
- Le composant insère son propre HTML échappé (`DigCard.mount`) : la fiche commune reste « texte seul » (test #38).

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 9. Reste à faire

- Recette en jeu du propriétaire.
- Pistes (non faites, hors périmètre) : carte aussi dans la fenêtre de découverte (#120/#56) et sur la fiche publique
  d'un joueur (#107) ; numéro sur les dos de carte si le propriétaire le souhaite (révèle seulement la position).
- Annonce Bientôt « cartes-collection » archivée automatiquement à la publication de l'entrée du changelog.
