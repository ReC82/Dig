# Ticket #137 — [P1][UX] Collections — fiches au format cartes à collectionner Dig

Lien : https://github.com/ReC82/Dig/issues/137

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
