# Ticket #136 — Mon village : MVP terrain personnel, placement et construction

Lien : https://github.com/ReC82/Dig/issues/136 · branche `feature/136-mon-village`

## 0. État réel au 21/12/2026 (section 16 en premier)

**21/12 (section 16) — Déployé en production (SHA `bd4d756`, 21/12 17:14 Bruxelles) — ACTIF pour tous les inscrits, en attente de recette.** GO explicite du propriétaire du 21/12 appliqué : Forge Pierre/Charbon (+1 à +5) constructible et ouverte, maison niv. 2 à 500 000 pièces + 60 pierre/40 granite/20 fer (2 h), couronnes actives, extensions 50 k → 5 M (puis 5 M), fragments 0/0/1/1/2/3/4/5 (puis 5), 13 parcelles au plus. Acquis préservés.

### État au 20/12/2026 (section 14)

**20/12 après-midi (section 15) — Déployé en production (SHA `8db4d7e`, 20/12 14:28 Bruxelles) — en attente des décisions de prix.** Prix des extensions : retour du propriétaire (« ~12 000 pièces beaucoup trop bon marché »). Barème des extensions rendu **réglable par rang** dans le panel (pièces par extension, en plus des fragments par extension), simulation des profils et de la bêta réelle, **aucune valeur activée** (rapport de simulation d'abord, comme demandé). Prix en jeu inchangés tant que le propriétaire n'a pas fixé les valeurs.

**20/12 (section 14) — **Déployé en production (SHA `c1e5fc6`, 20/12 02:38 Bruxelles) — en attente de recette.**** Écran de bâtiment refait (vraie image #149, niveau visible, sections, un seul retour) **actif pour tous les inscrits** ; règle des couronnes (maison niv. 1 → 4 cardinales, niv. 2 → couronne 2) et moteur complet de la **Forge** (branches Pierre/Charbon, +N dégâts manuels) **déployés INACTIFS** en attendant l'arbitrage des coûts ; visuel IA de la Forge généré.

### État au 18/12/2026 14:40 (sections 12 et 13)

**18/12 soir (section 13)** : la vision du propriétaire du 18/12 12:10 (ressources naturelles, forge double, atelier) est prise en compte **sans développer ces mécaniques** : interfaces inertes ajoutées au moteur (catalogue de ressources extensible par source, graine serveur stable par parcelle, barèmes et chantiers versionnés) + architecture proposée. **Déployé en production (SHA `4b498a0`, 18/12 14:35 Bruxelles)** ; rien de visible pour les joueurs.

**Plus tôt le 18/12 (section 12) — Déployé en production (SHA `5183a98`, 18/12 13:54 Bruxelles) — en attente de recette.** Écran dédié par bâtiment **actif pour tous les inscrits** ; moteur de la maison évolutive (niveaux, travaux hors ligne, plafond d'extensions) **déployé mais INACTIF** (`levels_mode = off`) jusqu'à la validation du barème proposé (12.3). Forge : étude chiffrée (12.5), rien de codé.

## 1. État réel (17/12/2026)

**Déployé en production (SHA `3209ada`, 17/12 16:08 Bruxelles) et ACTIVÉ pour tous les joueurs inscrits** (décision du propriétaire du 17/12 11:41, appliquée une fois au démarrage) — en attente de recette. Drapeau `village` : **public** ; inventaire : public. Barème **provisoire**, réglable dans le panel.

Base : GO de développement du propriétaire du 17/12 (corps du ticket) + compléments du même jour : aucun terrain gratuit et maison obligatoire (11:28), déploiement ET activation pour tous les testeurs inscrits après tests (11:41), mobile d'abord en portrait (11:44), agriculture à anticiper (12:35).

## 2. Ce qui change pour les joueurs

**Nouvel onglet 🏡 Village** (7ᵉ onglet de la barre du bas, affiché seulement si le serveur ouvre le village au compte ; invités : jamais).

1. **Avant le terrain (aucun terrain gratuit)** : écran d'acquisition avec la recette, ce que le joueur possède, ce qui manque (✕ manque N / ✓), une barre de progression et le bouton « Acheter le terrain » (désactivé tant qu'il manque quelque chose). Achat explicite avec une étape de confirmation qui rappelle le coût.
2. **Terrain acheté → maison obligatoire** : la carte s'ouvre sur la première parcelle (4×4) ; seul le bouton « 🏠 Construire la maison » est proposé. La maison (4×4) remplit la première parcelle ; aucune extension ni autre bâtiment avant elle (refus serveur aussi).
3. **Maison construite → village développé** : parcelles voisines à acheter (➕, bord pointillé ; 🔒 pour les autres), coût progressif ; bouton « 🔨 Construire » → catalogue (Entrepôt 3×3, Atelier 3×3, Parcelle cultivable 2×2, Fontaine 2×2 ; Forge et Incubateur « Bientôt »). Bâtiments de test **sans effet de jeu** pour l'instant (dit dans la fiche).
4. **Placement** : bâtiment fantôme vert (✓ « Emplacement libre ») ou rouge pointillé (✕ + croix sur les cases fautives + texte : occupé / hors de ton terrain / la maison reste sur ta première parcelle) — indication non chromatique. On le glisse au doigt, on tape une case, ou on utilise les flèches ; « Construire ici » / « Annuler ». Rien ne change sur le serveur avant la confirmation.
5. **Déplacement gratuit** : appui long ≈ 1 s sur un bâtiment (annulé si le doigt bouge ou si un deuxième doigt arrive) ou menu accessible (tape le bâtiment → « ↔️ Déplacer »). Même aperçu, confirmation explicite.
6. **Carte** : plein espace disponible ; un doigt = déplacer la vue, deux doigts = zoom centré sur le geste, tape = sélection ; PC : glisser à la souris, molette = zoom au curseur, clavier (flèches, + / −, Entrée, Échap). Boutons + / − / ⌖ recentrer / ⤢ vue globale, limites de caméra. `touch-action: none` seulement sur la carte (le reste du jeu défile normalement). Sur PC la vue occupe **toute la fenêtre** (pas le conteneur portrait du jeu) et la fiche devient un panneau latéral compact.
7. Ressources en haut (🪙 💎 🔮) ; FR/EN/NL/ES ; village **permanent entre saisons** (les pièces dépensées sont celles de la saison en cours, les matériaux viennent de l'inventaire permanent #132).

**Panel — 🎅 Monuments → carte « 🏡 Mon village »** : statut du drapeau et statistiques (villages, maisons, parcelles, bâtiments), réglages (taille de parcelle et grille **verrouillées** dès qu'un joueur a un terrain, parcelles max, progression du coût, durée de l'appui long), recettes texte `coins=5000; gems=0; fragments=0; pierre=40`, **catalogue éditable ligne par ligne + bouton « ＋ Ajouter un bâtiment »** (noms FR/EN/NL/ES, type, empreinte, maximum, statut active/soon/hidden, ordre, pictogramme, couleur, recette), dernières actions des joueurs, journal en ajout seul. Drapeau `village` dans 🧪 Avant-premières (OFF / privé / pilote / public).

**Changelog joueur** : `server/content/changelog/2026-12-17-mon-village.json` (feature, major, inscrits, ouvre l'onglet Village), publié 10 min après la mise en service.

## 3. Serveur et données

- `server/village.js`, `server/villageRoutes.js`, géométrie partagée `public/js/villageGrid.js` (même code pour l'aperçu du navigateur et la décision du serveur).
- Routes joueur : `GET /api/village`, `POST /api/village/land | parcel | build | move` ; admin : `GET/PUT /api/admin/village`, `PUT /api/admin/village/catalog/:id`.
- **Une transaction SQLite par action** : main de jeu (#35, achats réels) → clé de requête (un renvoi rend le même résultat, sans second débit) → révision attendue (une vue périmée d'un autre appareil est refusée, l'état actuel est renvoyé) → étape (pas de maison sans terrain, rien d'autre sans maison) → placement (terrain possédé, collisions, maison dans la première parcelle) → **tout est vérifié avant le premier débit** → débit matériaux (`inventory_ledger` kind `village`) + pièces au centime (#113) + gemmes + fragments dans la sauvegarde (nouvelle révision ; registre de gemmes #49 débité aussi s'il est actif) → journal `village_ops` (ajout seul) + `user_events`. Toute erreur annule tout.
- Tables **ajoutées** (aucune colonne existante modifiée) : `village_settings`, `village_catalog`, `village_plots`, `village_parcels`, `village_buildings` (colonnes `level` et `state` prêtes pour les améliorations et les cultures), `village_ops`, `village_audit`.
- **Bac à sable** (drapeau privé/pilote) : stock de TEST, aucune pièce/gemme/fragment lu ni débité, jamais converti en réel ; réinitialisation par 🧪 Avant-premières.
- **Décision du propriétaire appliquée une fois** (`issue136-village-beta-public-2026-12-17`, `admin_config_decisions`) : drapeau `village` → public au démarrage, **seulement s'il n'a jamais été touché dans le panel**.

## 4. Barème PROVISOIRE (hypothèses, réglables dans le panel)

Audit rapide de l'économie réelle (copie de production en lecture, agrégats anonymes) : l'inventaire permanent n'est public que depuis le 16/12 (un seul joueur a déjà du stock, 68 matériaux) ; sur l'historique des blocs validés, la pierre, le grès, le granite, le charbon et le fer dominent (≈ 75 % des matériaux). Le rapport #134 estime 285 à 680 matériaux par semaine selon le profil (#129). D'où : **accès initial en pièces + matériaux courants, aucune gemme ni fragment**.

| Recette | Pièces | Matériaux | Gemmes / fragments |
|---|---|---|---|
| Terrain initial | 5 000 | 40 pierre · 25 grès · 10 charbon | 0 |
| Maison principale 4×4 | 8 000 | 60 pierre · 30 granite · 15 minerai de fer | 0 |
| 1ʳᵉ extension 4×4 (puis ×1,5 à chaque extension) | 8 000 | 40 pierre · 20 grès · 15 granite | 0 |
| Entrepôt 3×3 (max 2) | 4 000 | 30 pierre · 20 grès · 5 fer | 0 |
| Atelier 3×3 (max 1) | 5 000 | 25 granite · 10 charbon · 5 fer | 0 |
| Parcelle cultivable 2×2 (max 4) | 1 500 | 10 terre meuble · 5 argile | 0 |
| Fontaine 2×2 (max 3) | 2 000 | 20 pierre · 2 quartz | 0 |
| Forge / Incubateur (« Bientôt ») | 10 000 / 12 000 | granite, fer, charbon / quartz, obsidienne | incubateur : 2 fragments |

Ordre de grandeur : terrain + maison ≈ 13 000 pièces et ≈ 180 matériaux courants, soit environ 2 à 4 jours d'un joueur régulier depuis l'ouverture de l'inventaire ; 9 parcelles max (grille 7×7 de parcelles 4×4).

## 5. SHA, procédure de test

- Commits : `ab476ba` (serveur), `14da190` (interface, panel, changelog) sur `feature/136-mon-village` ; intégration `develop` : `3209ada` (= SHA déployé ; arbre identique à la branche testée).
- `npm test` dont `test/village-136.test.js` (12 tests) : géométrie ; étapes et contournement par l'API ; achat atomique (pièces au centime, matériaux, journal) ; refus sans effet ; idempotence ; maison obligatoire et sur la première parcelle ; extensions adjacentes au coût ×1,5 ; collisions, maximum ; déplacement gratuit, révision périmée refusée, position inchangée ; recettes avec gemmes/fragments (débit exact, jamais négatif) ; bac à sable sans monnaie + reset ; **persistance après remise à zéro de la sauvegarde (nouvelle saison)** ; panel (verrous) ; décision unique ; **HTTP réel : 6 achats de terrain concurrents → 1 seul débit, même clé ×5 → 1 débit, 5 constructions concurrentes au même endroit → 1 seule**, OFF → 404 sans perte ; textes FR/EN/NL/ES complets.

## 6. Vérifications, limites, impact sur les données

- Tests locaux : `npm test` **1523/1523** sur la branche (sans fichier de clé IA, `HOME=$(mktemp -d)`), puis **1523/1523 sur le SHA exact `3209ada`** dans la release, sans clé IA.
- GitHub Actions : branche `14da190` ✅ success (https://github.com/ReC82/Dig/actions/runs/50081634091) ; `develop` `3209ada` ✅ success (https://github.com/ReC82/Dig/actions/runs/50081650576) ; `main` `3209ada` : voir le commentaire du ticket.
- Copie de la production démarrée avec la release (port 3122) : `/health` OK, version `1.0.0+3209ada`, décision appliquée une fois (drapeau `village` public), 7 types au catalogue ; **empreintes identiques** avant/après (users, user_saves, season_rankings, seasons, leagues, player_click_tracking, inventory_stock) ; `quick_check` ok ; copie supprimée.

Navigateur (Chromium headless, serveur de test port 3101, base de test) : portrait **320×640, 360×740, 390×844, 430×932** (tactile, DPR 2) et PC **1280×900, 1920×1080** ; parcours complet au doigt sur 390×844 : écran d'acquisition (manque affiché, bouton désactivé) → confirmation → terrain acheté (pièces 60 000 → 55 000) → maison placée et construite → tape sur une parcelle voisine → fiche + achat → **pincement** (zoom ×1,3 → ×4, centré) → **glisser** un doigt (vue déplacée, aucune sélection) → catalogue → Entrepôt placé et construit → **appui long 1,25 s** = mode déplacement ; appui long **avec mouvement = annulé** ; flèche « Bas » + « Déplacer ici » = déplacé, gratuit → rotation paysage 844×390 puis portrait sans perte ; aucune erreur JavaScript ; aucun débordement horizontal ; 7 onglets lisibles à 320 px ; NL et ES vérifiés à l'écran.

Limites (MVP, documentées) :
- Bâtiments sans effet de jeu ; pas de rotation, de démolition, d'amélioration ni de revente de bâtiment (colonnes `level`/`state` prêtes).
- Visuels : formes « low poly » dessinées (toit à 4 pans ombrés) + pictogramme ; aucune image générée, aucune dépense.
- Agriculture : type `farm` (« Parcelle cultivable ») et colonnes prêtes ; graines, croissance hors ligne et récolte = chantier dédié.
- Supprimer un compte de test (#90) laisse ses lignes de village orphelines (comme l'inventaire #132) ; le bouton « réinitialiser ma partie » ne touche pas au village (permanent).
- Le clavier déplace la vue par pas ; la sélection clavier vise le centre de l'écran (alternative accessible : boutons et fiches).

Données joueurs : **ajout seul** ; seule une action confirmée par le joueur débite son stock et sa sauvegarde.

## 7. Déploiement et test fonctionnel

- SHA déployé : **`3209ada`** (avance rapide de `main` `f31eaea` → `3209ada`, inclut aussi l'outil d'étude #132 `61388d6` déjà intégré, sans effet sur le jeu), `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261217-160842-pre-deploy-3209ada.sqlite`, santé et version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+3209ada` ; journal sans erreur ; décision `issue136-village-beta-public-2026-12-17` appliquée (drapeau `village` public) ; `quick_check` ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement ; visiteur non connecté en production (390×844 et 1280×900) : aucun onglet Village, `GET /api/village` → 401, aucune erreur JavaScript. Aucun achat fait sur un compte réel (laissé à la recette).
- Retour arrière : 🧪 Avant-premières → `village` OFF (immédiat, sans redéploiement ; villages conservés en base) ; ou code : `git -C /home/ubuntu/Dig reset --keep f31eaea` + redémarrage (les tables ajoutées restent inertes).

**Test à faire en jeu (propriétaire, téléphone en portrait puis PC)** :
1. Onglet **🏡 Village** (7ᵉ onglet). Sans assez de ressources : lignes ✕ « manque N », bouton gris. Avec : « Acheter le terrain » → la confirmation rappelle le coût → « Confirmer ». Attendu : pièces −5 000, matériaux débités (Collection → 🎒 Inventaire), carte avec une parcelle verte.
2. « 🏠 Construire la maison » → aperçu vert ✓ → « Construire ici ». Attendu : maison sur la parcelle, coût débité une fois.
3. Toucher une parcelle ➕ voisine → fiche avec recette → acheter. Puis « 🔨 Construire » → Entrepôt → glisser le fantôme : vert ✓ sur l'herbe, rouge ✕ sur la maison ou hors terrain → « Construire ici ».
4. Appui long ≈ 1 s sur l'Entrepôt → mode déplacement → déplacer → « Déplacer ici » (gratuit). Essayer pincer / glisser / molette (PC).
5. Ouvrir le village sur un second appareil, déplacer un bâtiment sur l'un puis confirmer un déplacement sur l'autre : message « Ton village a changé sur un autre appareil : vue actualisée », rien d'écrasé.
6. Panel 🎅 Monuments → 🏡 Mon village : vos actions apparaissent ; modifier une recette ; « ＋ Ajouter un bâtiment ».
7. Retour arrière : 🧪 Avant-premières → `village` OFF (l'onglet disparaît après rechargement, le village reste en base).

Classement : **Après lancement** (nouvelle boucle de jeu, non bloquante pour le MVP public).

## 8. Choix techniques faits seul

- Géométrie partagée navigateur/serveur (un seul moteur de règles, pas deux implémentations).
- Grille 7×7 de parcelles 4×4, première parcelle au centre (extensions dans toutes les directions) ; un bâtiment peut chevaucher deux parcelles possédées.
- Vue plein écran au-dessus du jeu (pas le conteneur portrait) pour exploiter la largeur du PC ; rendu Canvas 2D à la demande (aucune boucle), parcelles hors écran non dessinées.
- Révision du village (`expectRev`) : une confirmation venue d'une vue périmée est refusée au lieu d'écraser.
- Déplacement sans « main de jeu » (gratuit, ne touche pas la sauvegarde) ; achats avec main de jeu, comme la revente #134.
- Drapeau `village` dans le cadre #131 (même panel, même garde « GO », bac à sable et reset déjà testés).

## 9. Décisions demandées au propriétaire (aucune bloquante)

1. **Barème** (section 4) : garder pendant la bêta (recommandé, réglable dans le panel) ou ajuster après l'audit #129.
2. **Dimensions** : parcelles 4×4, grille 7×7, 9 parcelles max par joueur — garder (recommandé) ou changer **avant** que des joueurs achètent (la géométrie se verrouille ensuite).
3. **Suite** : quel bâtiment reçoit le premier effet de jeu (proposition : Entrepôt = rangement/affichage, Atelier = futur artisanat) et quand ouvrir le chantier agriculture.

## 10. Reste à faire

- Effets des bâtiments, améliorations (niveaux), décorations cosmétiques, visites sans pillage, prestige.
- Chantier agriculture (graines, croissance hors ligne, récolte, nourriture).
- Images IA des bâtiments (une à la fois, sous validation et budget du propriétaire) — aucune dépense faite.

---

## 11. Étude du 18/12/2026 — pistes du propriétaire du 17/12 (Forge +1 et maison évolutive)

**État réel : étude seule, aucun code, aucun déploiement** (production inchangée : `9e826b6`). Les deux commentaires du propriétaire du 17/12 (17:17 et 17:19) disent « pas de GO implémentation » et « aucun barème validé » ; ils demandent d'étudier et de simuler. Cette section répond à cette demande, rien de plus. Aucune dépense IA.

Données : copie en lecture seule de la base de production (supprimée aussitôt), chiffres agrégés et anonymes uniquement.

### 11.1 Où appliquer le « +1 dégât par niveau de Forge »

Chaîne actuelle d'un coup manuel (moteur unique `MicroBonus.clickDamage`, fiche `HudSheets.pickaxeModel`) :

`dégâts = niveau effectif de la pioche (max 15) + reliques « dégâts fixes » + souvenirs/trophées + Pionnier (+0,5)` ; puis **pioche émoussée → 1** (#145).

- **Aucun multiplicateur n'agit sur les dégâts** aujourd'hui : un +1 additif ne peut donc être amplifié par rien d'existant (le ×2 du bonus pub et le bonus du jour multiplient les **pièces**, pas les dégâts). Conforme à la demande « aucun multiplicateur propre ni amplification ».
- **Point d'application recommandé** : à la toute fin de la somme additive, **avant** la règle de la pioche émoussée (`total = émoussée ? 1 : base + bonus + forge`). La pioche émoussée reste donc intacte : à zéro charge, le coup vaut 1, Forge ou pas.
- **Ne pas** l'ajouter dans `GameState.damage` (qui sert aussi à afficher le niveau) : une ligne « 🏡 Forge du village +N » à part dans la fiche des dégâts, comme le Pionnier (#108 : toute nouvelle source de bonus doit avoir sa ligne + un test).
- **Auto-Dig non concerné** (dégâts « manuels » seulement, comme Pionnier) — à confirmer.
- Calcul **côté serveur** pour la validation anti-bot (PV réels #77, plafonds) : le niveau de Forge vient de `village_buildings.level` (colonne déjà présente), jamais de la sauvegarde client.

### 11.2 Pertinence du +1 sur les profils réels

Joueurs actifs sur les 14 derniers jours : **5** (échantillon très petit, à refaire au lancement public). Dégâts de base (pioche + reliques, hors souvenirs) : médiane **11**, quartiles 8 / 13, maximum 23.

| Dégâts actuels | +1 représente | +3 (Forge niv. 3) | +5 (niv. 5) |
|---|---|---|---|
| 3 (débutant, < 50 m) | +33 % | +100 % | +167 % |
| 8 | +12,5 % | +37,5 % | +62,5 % |
| 11 (médiane réelle) | +9 % | +27 % | +45 % |
| 15 (pioche max) | +6,7 % | +20 % | +33 % |
| 23 (joueur le plus équipé) | +4,3 % | +13 % | +22 % |

Lecture :
- Le +1 additif est **naturellement dégressif** : il aide beaucoup les débutants et peu les joueurs équipés — bon pour l'écart au classement, à condition que la Forge ne soit **pas** accessible aux débutants (sinon +33 % pour un nouveau joueur). Le coût très élevé demandé par le propriétaire règle cela de lui-même.
- Comme le classement compte les **blocs manuels** et que les PV croissent de +12 %/m (#129), un +1 chez un joueur à 15 dégâts vaut ≈ +6–7 % de blocs/heure tant que la pioche n'est pas émoussée ; il ne change rien quand le joueur est limité par ses charges (5 000 / 10 s).
- **Plafond recommandé** : 5 niveaux pendant la bêta (≈ +33 % pour une pioche max), réglable ; au-delà, l'écart avec la Pioche niv. 15 (+1 par niveau aussi, coûts en pièces bien moindres) n'a plus de sens. À recaler sur l'audit #129 (rééquilibrage pioche/HP) avant toute ouverture.

### 11.3 Ordre de grandeur des coûts (exemple NON validé, à soumettre au propriétaire)

Pièces observées chez les actifs : médiane ≈ 22 000, joueur le plus riche ≈ 9,7 M ; gemmes médiane 3, fragments médiane 3. « Très élevé » doit donc viser le **haut** de la distribution sans être hors de portée d'un régulier en plusieurs semaines :

| Forge | Pièces | Matériaux (inventaire #132) | Autres | Durée des travaux |
|---|---|---|---|---|
| Construction (niv. 1) | 250 000 | 400 pierre, 200 fer, 100 or | — | 2 jours |
| Niv. 2 | 600 000 | ×2 | 5 gemmes | 4 jours |
| Niv. 3 | 1 500 000 | ×4 | 10 gemmes | 7 jours |
| Niv. 4 | 3 500 000 | ×8 | 20 gemmes + 3 fragments | 14 jours |
| Niv. 5 | 8 000 000 | ×16 | 40 gemmes + 6 fragments | 21 jours |

Ce tableau est **un ordre de grandeur pour décider**, pas un barème : la Forge sert aussi de **puits de pièces** (#134 a montré que les gros soldes n'ont pas d'usage). Gemmes/fragments : facultatifs, à trancher avec #49/#129.

### 11.4 Maison principale évolutive → nombre d'extensions

Proposition conforme à la piste du propriétaire (exemple non validé : niv. 1 = 0 extension, 2 = 2, 3 = 4, 4 = 6, 5 = 8 ; total 9 parcelles avec la 1re) :

- **Le niveau ne donne pas de parcelle** : il relève seulement le plafond ; chaque extension reste achetée à part (recette actuelle ×1,5 par extension).
- **Données** : `village_buildings.level` existe déjà (= 1 pour toutes les maisons). Ajouts **rétrocompatibles** seulement : colonnes `upgrade_target`, `upgrade_ends_at` (travaux hors ligne : le niveau devient effectif à la fin, vérifié par le serveur à la lecture), table de progression `house_levels` (niveau → extensions max, recette, durée) éditable dans le panel. Aucune migration destructive.
- **Serveur** : même transaction atomique et idempotente que les achats actuels (clé d'idempotence, révision anti-vue-périmée) ; une seule amélioration en cours par joueur ; achat d'extension refusé si `extensions ≥ plafond(niveau effectif)`.
- **Grandfathering** : production actuelle = **1 seul village, 1 maison, 0 extension** → aucune perte quel que soit le barème. Règle générale proposée : un joueur ne perd jamais une parcelle déjà achetée ; s'il en a plus que son plafond, il garde tout mais ne peut plus en acheter avant d'atteindre le niveau suffisant.
- **Cap bêta 9** : `maxParcels` reste le plafond global (réglable, grille 7×7 = 49 possibles) ; l'élargir plus tard ajoute simplement des niveaux de maison.
- **Interface** : fiche Maison = niveau actuel, extensions permises/possédées, **prochain déblocage** (« Niveau 2 : jusqu'à 2 extensions »), recette avec stock/manquants (même composant que l'écran d'acquisition), compte à rebours des travaux.

### 11.5 Ordre de réalisation proposé (après GO)

1. Maison évolutive (débloque la progression du village, aucun effet sur le minage, risque faible).
2. Forge +1 (effet sur le classement : seulement après les chiffres #129 et un plafond validé).
3. L'incubateur (#135) et les premiers bâtiments ne sont pas bloqués par ces deux chantiers.

Classement : **Après lancement** (aucun des deux n'est nécessaire au MVP public).

### 11.6 Décisions demandées au propriétaire (aucune bloquante)

4. **Forge** : appliquer le +N en fin de somme additive, avant la pioche émoussée, coups manuels seulement (recommandé) — ou l'étendre à l'Auto-Dig ?
5. **Plafond Forge** : 5 niveaux en bêta (recommandé) ou autre ?
6. **Maison évolutive** : valider la progression 0/2/4/6/8 extensions (niv. 1→5) et l'ordre « maison d'abord, Forge ensuite » (recommandé) pour un GO d'implémentation.

## 12. 18/12/2026 (après-midi) — Maison évolutive : moteur, travaux persistants, écran dédié par bâtiment ; étude chiffrée de la Forge

### 12.1 État réel

Base : retour de recette et GO du propriétaire du 18/12 12:05 et 12:07 (« implémenter maison évolutive et limitation des extensions selon le niveau (1=0, 2=2, 3=4, 4=6, 5=8 proposé) … préserver les parcelles acquises, bloquer les nouveaux achats si plafond atteint … travaux persistants hors ligne, coûts/durées configurables, UI prérequis, serveur atomique … proposer barèmes avant activation des restrictions si non validés, développer moteur et tests » ; « mutualiser uniquement l'infrastructure bâtiment … un clic sur un bâtiment ouvre un écran dédié … retour village conservant caméra/zoom »).

- **Livré et actif pour tous les inscrits** : l'**écran dédié de chaque bâtiment** (tape/clic sur un bâtiment → écran plein, portrait mobile et PC ; « ← Village » ramène la carte avec la même caméra et le même zoom, vérifié dans Chromium 390×844 et 1280×900). Le déplacement se lance depuis cet écran (l'appui long reste possible).
- **Livré mais INACTIF (`levels_mode = off`)** : le moteur des niveaux et des travaux, le plafond d'extensions et la table de la maison. Raison : le barème (pièces, matériaux, durées) n'est **pas encore validé** et la consigne est « proposer barèmes avant activation des restrictions ». Tant que c'est `off`, rien ne change pour les joueurs (pas de plafond, pas d'amélioration ; l'écran de la maison affiche « Évolutions de la maison : bientôt »). L'annonce Bientôt « Ton village va grandir » reste donc en place.
- Forge : **étude chiffrée seulement** (12.5), aucun code d'effet, rien d'activé.

### 12.2 Ce qui a été construit

**Infrastructure commune (tous les bâtiments)** — `server/village.js` :
- Table `village_levels` (type, niveau, recette, durée, effets) **éditable dans le panel**, un mode par type (`off` / `pilot` / `on`) et une liste de comptes pilotes ; niveau 1 = construction (recette du catalogue), seuls ses effets comptent.
- `POST /api/village/upgrade` : même cadre que les achats (transaction unique, clé d'idempotence, révision anti-vue-périmée, main de jeu #35, journal en ajout seul). Refus sans aucun débit : `levels_off`, `busy` (chantier en cours sur ce bâtiment), `works_full` (chantiers simultanés, 1 par défaut, réglable 1–5), `max_level`, `missing`.
- **Travaux persistants hors ligne** : la fin est enregistrée en base (`work_ends_ms`) ; le serveur conclut le chantier à la lecture suivante ou à la prochaine action, une seule fois (journal `upgrade_done`). Durée 0 → niveau immédiat. Aucune accélération payante, aucune annulation.
- Effets déclarés **par type** (`LEVEL_EFFECTS`) : seule la maison a un effet (`maxExtensions`). Les mécaniques métier restent séparées : chaque type peut recevoir son propre écran côté client (`_screens[kind]`) ; l'incubateur (#135) n'est pas touché (insertion de l'œuf, chaleur/charbon, caresse, pause sans perte restent dans `creatures.js`).

**Maison évolutive** :
- Plafond = `maxExtensions` du niveau **effectif** (pas pendant les travaux). Atteint → plus aucune parcelle proposée ni achetable (`house_level`), message « Améliore ta maison au niveau N… » + bouton vers la maison.
- **Rien n'est jamais retiré** : un joueur au-dessus du plafond garde ses parcelles (cas réel : le compte du propriétaire a 1 extension au niveau 1). Si le panel raccourcit la table, le niveau acquis reste et prend les effets de la plus haute ligne.
- Le panel refuse : niveaux non contigus, effet inconnu, extensions décroissantes ou > `maxParcels − 1`, matériau inconnu, durée hors 0–90 jours, mode actif avec moins de 2 niveaux. Chaque changement est journalisé (`village_audit`).

**Client** (`public/js/village.js`, `public/css/village.css`) : écran du bâtiment (en-tête, niveau « 1 / 5 », extensions « X / plafond », progression des niveaux, prochain niveau avec recette, stock, manquants et durée, confirmation, compte à rebours des travaux qui se met à jour seul, « Les travaux continuent même si tu quittes le jeu »), panneau 🚧 sur la carte pendant un chantier, textes FR/EN/NL/ES.

**Panel** (🎅 Monuments → 🏡 Mon village) : « Niveaux et travaux » — chantiers simultanés, comptes pilotes, une table par type (recette, durée en heures, extensions max), boutons ＋ Niveau / − Dernier niveau, mode avec confirmation explicite avant `pilot`/`on`.

**Données** : ajouts seulement (`village_levels`, colonnes `work_*` de `village_buildings`, `levels_mode` du catalogue, `work_slots`/`levels_pilots` des réglages). Aucune donnée joueur réécrite ; le village existant reste niveau 1 sans chantier.

### 12.3 Barème PROPOSÉ de la maison (inséré tel quel, inactif, à arbitrer)

Chiffré sur l'économie réelle (copie de la base du 18/12, agrégats anonymes) : pièces en fin de saison chez les actifs — médiane ≈ 22 000, 3e quartile ≈ 113 000, maximum ≈ 11,8 M ; gain net du joueur le plus actif ≈ 3,5 M pièces/jour ; **les pièces repartent de zéro chaque saison** (le village est donc un puits de pièces utile). Matériaux : un seul inventaire significatif, ≈ 200 matériaux/jour tous types confondus (pierre ≈ 58/j, grès 39, granite 24, charbon 20, quartz/fer/or ≈ 15, obsidienne ≈ 6). D'où des recettes **surtout en pièces, peu en matériaux**.

| Niveau | Extensions max | Pièces | Matériaux | Gemmes / fragments | Durée |
|---|---|---|---|---|---|
| 1 (construction) | 0 | (recette actuelle de la maison) | | | — |
| 2 | 2 | 100 000 | 60 pierre, 40 granite, 20 fer | — | 2 h |
| 3 | 4 | 500 000 | 100 granite, 40 fer, 40 charbon, 20 quartz | — | 12 h |
| 4 | 6 | 1 500 000 | 150 granite, 60 fer, 40 or, 40 quartz | 3 💎 | 2 jours |
| 5 | 8 | 4 000 000 | 200 granite, 80 fer, 60 or, 30 obsidienne | 8 💎 + 2 fragments | 4 jours |

Total ≈ 6,1 M pièces (≈ 2 jours du joueur le plus actif ; hors de portée d'un joueur médian en une saison au-delà du niveau 2). Les extensions restent payées à part (8 000 → 137 000 pièces, ×1,5).

⚠️ **Constat important** : avec 0 extension au niveau 1, la maison 4×4 occupe toute la première parcelle 4×4 → un nouveau joueur **ne peut construire aucun autre bâtiment** avant le niveau 2. C'est cohérent avec « maison d'abord », mais le niveau 2 doit rester accessible (d'où 100 000 pièces et 2 h). Alternative : niveau 1 = 1 extension.

### 12.4 Activation

Dès que le barème est validé (ou ajusté) : panel → « Niveaux et travaux » → maison → mode `on` (ou `pilot` + ton pseudo pour l'essayer seul d'abord, avec de vraies pièces). Une session peut aussi l'appliquer une fois au démarrage (`admin_config_decisions`) en citant ta validation.

### 12.5 Forge — étude chiffrée (rien de codé ni d'activé)

Rappel de la proposition validée dans son principe : +1 dégât **additif** par niveau, appliqué à la fin de la somme des dégâts, **avant** la règle de la pioche émoussée (qui reste à 1), **coups manuels seulement**, aucun multiplicateur ; empreinte 3×3 ; niveau lu côté serveur (`village_buildings.level`), une ligne « 🏡 Forge +N » dans la fiche des dégâts (#108).

Effet réel (médiane 11 dégâts) : +1 ≈ +9 %, +5 ≈ +45 % ; pioche max (15) : +1 ≈ +6,7 %. L'avantage étant fort et permanent alors que les pièces sont saisonnières, la Forge doit coûter une part importante d'une saison du joueur le plus riche :

| Forge | Bonus | Pièces | Matériaux | Gemmes / fragments | Durée | Prérequis proposé |
|---|---|---|---|---|---|---|
| Construction | +1 | 2 000 000 | 150 granite, 80 fer, 40 or, 20 obsidienne | — | 1 jour | Maison niv. 2 (pour avoir la place) |
| Niv. 2 | +2 | 4 000 000 | ×1,5 | 5 💎 | 2 jours | Maison niv. 3 |
| Niv. 3 | +3 | 7 000 000 | ×2 | 10 💎 + 2 fragments | 4 jours | |
| Niv. 4 | +4 | 10 000 000 | ×3 | 15 💎 + 4 fragments | 7 jours | Maison niv. 4 |
| Niv. 5 | +5 | 12 000 000 | ×4 | 20 💎 + 6 fragments | 10 jours | |

Le moteur commun (niveaux, travaux, recettes, durées, panel) sert tel quel ; il restera à brancher l'effet dans `MicroBonus.clickDamage`, la validation serveur (#77) et la fiche des dégâts, avec ses tests, après ton arbitrage (et en cohérence avec #129).

### 12.6 Vérifications

- Tests automatisés : `test/village-levels-136.test.js` (7 tests : table inactive par défaut, validations du panel, pilote, plafond avec parcelle déjà acquise conservée et refus sans débit, travaux conclus hors ligne une seule fois, conclusion par une action, ressources insuffisantes sans effet, niveau max, table raccourcie sans perte, chantiers simultanés, durée 0, migration idempotente) + `village-136` inchangé et vert ; `npm test` complet (résultats dans 12.7).
- Navigateur (Chromium sans tête, serveur de test sur une base temporaire) : mobile 390×844 et PC 1280×900 → écran de la maison, amélioration (100 000 pièces débitées une fois, « Travaux en cours : niveau 2 dans 2 h 00 »), retour à la carte avec caméra/zoom identiques, parcelle refusée avec le bon message ; aucune erreur console.

### 12.7 Déploiement

- SHA `develop` = SHA déployé : **`5183a98`** (merge de `b6fe8a2`). Tests locaux : `npm test` 1672/1672 dans le worktree, puis 1672/1672 sur le SHA exact **sans fichier de clé IA** (`HOME` temporaire). GitHub Actions develop `5183a98` : **succès** (https://github.com/ReC82/Dig/actions/runs/50297593434).
- Copie de la base de production démarrée avec le code (port 3122) : santé OK, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` et tables du village **identiques** ; table `village_levels` ajoutée (5 lignes, maison `off`) ; le village existant reste niveau 1 sans chantier. Copie supprimée.
- `scripts/deploy.sh` (script de la release) : sauvegarde vérifiée `~/backups/dig/dig-20261218-135453-pre-deploy-5183a98.sqlite`, santé + version OK. Après : les deux domaines → 200 et `1.0.0+5183a98`, `quick_check` ok, journal sans erreur, sauvegardes et classement identiques à la sauvegarde pré-déploiement, page chargée sans erreur JS (390×844 et 1280×900).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 95ffd82` + redémarrage (les colonnes/tables ajoutées sont ignorées par l'ancien code).

**Test à faire en jeu (5 min)** : 🏡 Village → touche ta maison → un écran plein s'ouvre (niveau, « Extensions : 1 (pas de limite pour l'instant) », « Évolutions de la maison : bientôt », bouton « Déplacer sur la carte ») → « ← Village » : la carte revient au même endroit et au même zoom. Sur PC : clic, puis Échap. Pour essayer l'évolution avant de l'ouvrir à tous : panel → Monuments → 🏡 Mon village → « Niveaux et travaux » → comptes pilotes = ton pseudo, maison → `pilot` → Enregistrer ; dans le jeu, l'écran de la maison montre la progression et « Améliorer au niveau 2 » (vraies pièces et matériaux), le compte à rebours des travaux, et une parcelle libre affiche « Améliore ta maison au niveau 2… » (ta parcelle déjà achetée reste). Remettre `off` ensuite si tu ne valides pas le barème.

Classement : **Après lancement**.

Changelog joueur : `server/content/changelog/2026-12-18-village-ecran-batiment.json` (écran par bâtiment, mineur, sans `replacesSoon` : l'annonce Bientôt « Ton village va grandir » reste, l'évolution n'étant pas active).

### 12.8 Décisions demandées au propriétaire (aucune bloquante)

7. **Barème de la maison** (12.3) : le valider tel quel (recommandé), l'ajuster, ou mettre le niveau 1 à 1 extension ? → ensuite activation (`on`, ou `pilot` pour toi seul d'abord).
8. **Forge** (12.5) : valider les coûts/durées/prérequis proposés (ou les tiens) pour un GO d'implémentation de l'effet +N.

## 13. 18/12/2026 (soir) — Vision du 18/12 12:10 : ressources naturelles, forge double, atelier — interfaces anticipées, aucune mécanique

Commentaire du propriétaire : https://github.com/ReC82/Dig/issues/136#issuecomment-7839943122 (« anticiper les interfaces dans le moteur des bâtiments, ne pas développer ces mécaniques maintenant, ne pas imposer noms/quantités/drops, aucun coût IA, ne pas bloquer les joueurs sans créature »). Ce commentaire, publié pendant la session précédente, n'avait pas été pris en compte : c'est fait ici.

### 13.1 État réel

**Déployé en production (SHA `4b498a0`, 18/12 14:35 Bruxelles) — aucun changement visible, rien à recetter en jeu.** Interfaces techniques inertes ; barèmes de la maison et de la forge toujours en attente d'arbitrage (questions 7 et 8) ; maison évolutive toujours `off`.

### 13.2 Ce qui est ajouté au moteur (inerte : rien ne change pour les joueurs)

| Besoin de la vision | Interface livrée | Où |
|---|---|---|
| Catalogue de ressources extensible **sans enum** ni modification du moteur, **sources multiples** (minage, arbres, forge, atelier…) | `monuments.registerResourceSource(source, fn)` + `monuments.resources()` : catalogue commun = matériaux du minage (prioritaires) + ressources fournies par chaque source enregistrée (identifiant, noms FR/EN/NL/ES, catégorie, rareté, icône). **Aucune source n'est enregistrée** : aujourd'hui `resources()` = `materials()`. | `server/monuments.js` |
| Ne pas contaminer les mécaniques existantes | `materials()` reste **le minage seul** : runes, bombes, revente, Auto-Dig hors ligne et monuments n'accepteront jamais une ressource non minière sans décision explicite. | `server/monuments.js` |
| Recettes de bâtiments configurables avec ces ressources | Les recettes du village (terrain, extensions, bâtiments, niveaux) sont validées contre `resources()` ; la liste du panel indique la `source` de chaque ressource. | `server/village.js` |
| **Inventaire commun** | Déjà en place : `inventory_stock` accepte tout identifiant ; la vue Inventaire lit désormais les noms/rareté via `resources()`. | `server/monuments.js` |
| **Génération serveur stable, sans relance** des éléments d'une parcelle | Graine serveur de 128 bits par parcelle (`village_parcels.seed`), tirée à l'acquisition, **jamais envoyée au client**, jamais retirée ; les parcelles déjà acquises en reçoivent une, une seule fois, au démarrage (seule la nouvelle colonne vide est remplie). `village.parcelSeed(scope, userId, px, py)` côté serveur. | `server/village.js` |
| **Versionnement** des recettes et des travaux en cours | `village_catalog.levels_version` s'incrémente quand la table de niveaux change réellement ; un chantier enregistre la version payée (`village_buildings.work_version`, `levelsVersion` dans le journal de lancement et de fin). Changer le barème pendant un chantier ne modifie ni son heure de fin ni ce qui a été payé. | `server/village.js` |
| Transactions atomiques, idempotence, journal | Déjà en place : `_op` (clé de requête, main de jeu, révision, journal en ajout seul) servira tel quel à la récolte et aux productions. | `server/village.js` |
| Ne pas bloquer les joueurs sans créature | Rien dans le village ne dépend des créatures ; seul l'incubateur est conditionné (porte `registerKindGate`, #135). | — |

Migration : 3 colonnes **ajoutées** (`village_parcels.seed`, `village_catalog.levels_version` défaut 1, `village_buildings.work_version`), aucune suppression ni réécriture de donnée joueur. Tests : `test/village-resources-136.test.js` (4 tests).

### 13.3 Architecture proposée pour la suite (rien de codé ; noms, quantités et taux laissés au propriétaire)

**a) Catalogue de ressources (data-driven, panel FR/EN/NL/ES).** Une table `resource_catalog` (id, noms ×4, description ×4, catégorie libre, rareté, icône/image, statut `draft/active/archived`, `version`) branchée comme une source de `registerResourceSource('catalog', …)`. Ajouter « bois » = une ligne dans le panel, sans code. Une ressource archivée reste dans les inventaires (jamais retirée), elle n'est plus proposée dans les nouvelles recettes.

**b) Points de ressources persistants par parcelle.** Deux tables :
- `village_node_types` (réglages) : id, ressource(s) produite(s) et quantités par récolte, emprise (w×h), charges max, délai de régénération, mode de fin (`regrow` : repousse / `fell` : abattage définitif ou souche qui repousse), densité par parcelle, statut et version du générateur ;
- `village_nodes` (état joueur) : scope, joueur, parcelle, type, position, charges restantes, prochaine régénération (heure en base, conclue par le serveur hors ligne comme les travaux), `generator_version`.
Génération : à la première ouverture d'une parcelle après activation, le serveur dérive les éléments de `seed` + `generator_version` (fonction pure, déterministe) et les **enregistre** ; ensuite seule la table fait foi (aucune relance en rechargeant). Les éléments occupent des cases : le placement des bâtiments les traite comme des obstacles (abattre/déplacer selon la règle choisie). Récolte = une opération `_op` (`kind: 'harvest'`) : charge débitée, ressource créditée dans l'inventaire, journal, idempotence. Écran dédié au toucher d'un élément (même infrastructure que l'écran par bâtiment).

**c) Recettes de production (forge, atelier…).** Table `production_recipes` (id, `version`, bâtiment requis + niveau minimum, entrées `{ressource: qté}` + pièces/gemmes, sorties `{ressource: qté}`, durée, lots max, statut). Une production lancée copie la recette dans une table `village_jobs` (bâtiment, recette, **version**, entrées payées, sorties promises, fin) : modifier ou archiver une recette n'affecte jamais un travail lancé. Conclusion par le serveur, hors ligne, une seule fois (même principe que les travaux de niveau). Les chantiers de niveau et les productions partagent la règle des emplacements simultanés.

**d) Forge à double fonction.** Interfaces métier séparées sur le même socle : onglet « Pioche » (effet +N dégât manuel, étude 12.5, attend l'arbitrage du barème) et onglet « Fonte » (recettes de production : minerai de fer → fer raffiné / pièces de fer, quantités à fixer). **Atelier** (vis, boulons, composants) = un autre bâtiment avec ses propres recettes de production, consommant les sorties de la forge ; les composants deviennent des ressources du catalogue utilisables dans les recettes de construction.

**e) Ordre suggéré** (chaque étape soumise à ton GO) : 1. effet Forge +N (barème 12.5) ; 2. catalogue `resource_catalog` + panel ; 3. productions versionnées (fonte) ; 4. éléments naturels (arbres → bois) ; 5. atelier. Priorités œufs/incubateur (#135) et P0 préservées ; aucun coût IA (pictogrammes dessinés côté client).

### 13.4 Vérifications

- Commits : `5aedc55` (code + tests) sur `feature/136-mon-village` ; `develop` = **`4b498a0`** (arbre identique à la branche testée).
- `npm test` : **1676/1676** dans le worktree, puis **1676/1676** sur le SHA exact sans fichier de clé IA (`HOME` temporaire). Nouveau : `test/village-resources-136.test.js` (4 tests : sources de ressources sans effet sur le minage, recette du village et inventaire avec une ressource d'une source, graine par parcelle stable/unique/non exposée, remplissage unique des parcelles existantes, version du barème conservée par un chantier lancé).
- Copie de la base de production démarrée avec le code (port 3122) : `/health` OK, version `1.0.0+4b498a0` ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, tables du village et `inventory_stock` **identiques** (hors colonnes ajoutées) ; les 2 parcelles existantes ont reçu une graine ; maison version 1, aucun chantier. Copie supprimée.
- Déploiement (`scripts/deploy.sh` de la release) : sauvegarde vérifiée `~/backups/dig/dig-20261218-143550-pre-deploy-4b498a0.sqlite`, santé + version OK. Après : les deux domaines → 200 et `1.0.0+4b498a0`, `quick_check` ok, journal sans erreur, empreintes identiques à la sauvegarde pré-déploiement.
- GitHub Actions : develop `4b498a0` **succès** (https://github.com/ReC82/Dig/actions/runs/50303953594) ; main `4b498a0` : **succès** (https://github.com/ReC82/Dig/actions/runs/50306356796).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 5183a98` + redémarrage (l'ancien code ignore les 3 colonnes ajoutées).
- Non fait (inutile, rien de visible) : essai navigateur. Classement : **Après lancement**.

### 13.5 Décisions demandées au propriétaire (aucune bloquante)

Les questions 7 (barème maison) et 8 (barème forge) de 12.8 restent ouvertes. Nouvelle question, sans urgence :

9. **Éléments naturels** : à l'activation, faut-il générer des éléments aussi sur les parcelles **déjà acquises** (recommandé : oui, à partir de leur graine, sans jamais bloquer un bâtiment déjà posé — les cases occupées sont simplement sautées), ou seulement sur les nouvelles parcelles ?

Changelog joueur : aucun (interfaces techniques inertes, rien de visible). Onglet Bientôt : aucune annonce ajoutée (ces mécaniques ne sont ni autorisées ni en chantier ; l'annonce « Ton village va grandir » reste).


## 14. 20/12/2026 — Recette et décisions du propriétaire du 19/12 : écran maison soigné, couronnes, Forge, fragments, visuel IA

Commentaires du propriétaire traités (19/12) : recette de l'écran maison (13:03), arbitrage des extensions par couronnes (13:10), GO fragments d'extension + GO moteur Forge (13:12), GO image IA de la Forge et politique API #154 (13:14).

### 14.1 État réel
**Déployé en production (SHA `c1e5fc6`, 20/12 02:38 Bruxelles) — en attente de recette.**

### 14.2 Ce qui change pour les joueurs (actif)
- **Écran d'un bâtiment** (composant commun, réutilisé par la Forge) : grande illustration du bâtiment (image #149 sur fond de terrain ; l'emoji ne sert plus que de secours), **pastille « Niv. N »** sur l'image, description, puis sections hiérarchisées **En bref** (infos métier) → **Amélioration** → actions secondaires (« ↔️ Déplacer sur la carte »), date de construction.
- **Un seul bouton retour** : dans un écran de bâtiment, la barre du haut affiche « ← Village » + le nom du bâtiment (l'ancien double retour « ← » + « ← Village » a disparu). Caméra et zoom de la carte conservés au retour (vérifié dans Chromium).
- **Maison** : Parcelles possédées, Agrandissement (couronne permise, « Sans limite pour l'instant » tant que les niveaux sont inactifs), Parcelles achetables maintenant. Emplacement **« 🔒 Niveau 2 — bientôt · Débloque : les diagonales et le 2ᵉ rang autour de ta première parcelle »**, sans coût, sans durée et **sans bouton** (aucune fausse fonctionnalité).
- Changelog joueur : `server/content/changelog/2026-12-20-village-ecran-maison.json` (feature, minor, inscrits, lien village).

### 14.3 Moteur livré mais INACTIF (rien ne change en jeu tant que le propriétaire n'ouvre pas)
**Couronnes (arbitrage 13:10).** Effet de maison `maxRing` = distance de Manhattan à la parcelle d'ORIGINE (ordinal 0 : ancrage stable même si la maison bouge). Niv. 1 = couronne 1 (N/S/E/O), niv. 2 = couronne 2 (diagonales + distance 2). Niveaux 3+ non créés. Serveur : achat hors couronne refusé (`house_level`, niveau requis indiqué), parcelles déjà acquises jamais retirées ; vue : `buyable` (avec couronne) et `lockedParcels` (couronne + niveau requis) ; fiche d'une parcelle verrouillée : « Parcelle de la couronne 2 : il faut la maison niveau 2 » + bouton vers la maison. Décision unique `issue136-house-rings-2026-12-19` : remplace l'ancienne table 0/2/4/6/8 par la table 1/2 (**recette et durée du niveau 2 conservées : 100 000 pièces, 60 pierre, 40 granite, 20 fer, 2 h — toujours à arbitrer**), mode `off` inchangé, journalisée. Pourquoi inactif : coûts/durées non arbitrés (« coûts/durées à arbitrer »). Tant que c'est `off`, pas de limite (comportement actuel).

**Forge (GO 13:12).** Bâtiment `forge` (toujours « Bientôt » au catalogue) + améliorations permanentes de pioche par **branche de matériau** : Pierre et Charbon. Chaque niveau = travaux persistants (fin en base, conclus par le serveur même hors ligne, à la lecture de la vue ou à la demande des bonus par le jeu), **un seul travail de forge à la fois**, débit atomique et idempotent (même clé = aucun second débit), **aucun bonus avant la fin**, aucune accélération ni annulation. Recettes versionnées (version copiée dans le travail), éditables dans le panel (tables `forge.pierre` / `forge.charbon`, mode commun = interrupteur de la Forge ; OFF = effet coupé immédiatement en jeu).
- **Effet** : +N dégâts **additifs** par coup **manuel** sur le seul matériau de la branche, via le moteur existant `MicroBonus` (`damage_flat`, cible bloc, source `{ forge }`) : jamais multiplié, jamais sur l'Auto-Dig, **pas sur un coup émoussé** (#71/#145 intacts), village réel seulement (bac à sable sans effet). Ligne « 🔨 Forge du village +N » dans la fiche des dégâts (HUD #108) et l'ordre du calcul par bloc (#133). Borne antibot : + le plus fort bonus de forge possédé (même règle que #81/#100/#119).
- **Écran Forge** : onglets « ⛏️ Pioche » (actif) et « 🔥 Fonte · bientôt » (annoncé, sans fonction) ; une carte par branche : niveau n/5, bonus actuel, prochain niveau (+dégâts, durée, recette avec manquants et raccourci boutique), bouton « 🔨 Forger le niveau N », compte à rebours avec barre de progression ; branche bloquée pendant un autre travail.
- **Visuel IA** : `forge-1` (768/256 WebP, source PNG dans `art/village/v1/source/`), même angle et style que la maison #149 ; 2 appels `gpt-image-2.5-sunburst` (le 1er en trois-quarts écarté), ≈ 0,16 USD, journalisés dans le lot #149 (0,55 / 3 USD). Description de la Forge : décision unique `issue136-forge-description-2026-12-20` (remplace le « Bientôt. » d'attente seulement s'il n'a pas été modifié dans le panel).
- **Annonce Bientôt** ajoutée : `forge-pioche` (« La Forge de ton village », sans chiffre ni date) — à livrer par `replacesSoon: "forge-pioche"` le jour de l'activation.

**Barème PROPOSÉ de la Forge (inséré inactif, identique pour les 2 branches ; « matériau » = Pierre pour la branche Pierre, Charbon pour la branche Charbon, « autre » = l'autre des deux)** :

| Niv. | Bonus | Pièces | Matériau | Autre | Fer | Or | Obsidienne | Fragments | Durée |
|---|---|---|---|---|---|---|---|---|---|
| 1 | +1 | 100 000 | 150 | 30 | 10 | — | — | 1 | 4 h |
| 2 | +2 | 300 000 | 300 | 60 | 25 | — | — | 2 | 12 h |
| 3 | +3 | 800 000 | 600 | 120 | 50 | 10 | — | 3 | 1 j |
| 4 | +4 | 2 000 000 | 1 000 | 200 | 100 | 30 | — | 4 | 2 j |
| 5 | +5 | 5 000 000 | 1 500 | 300 | 150 | 60 | 20 | 5 | 4 j |

Total par branche : 8,2 M pièces, 3 550 du matériau, 15 fragments, ≈ 7,7 jours de travaux. Aucune gemme (après l'audit #129). Les matériaux dominent (1 matériau par bloc manuel validé) : le niveau 5 demande des milliers de blocs du matériau — c'est le vrai frein, les pièces servent de puits (#134). Prérequis : Forge construite (10 000 pièces + 40 granite, 30 fer, 30 charbon, catalogue actuel) ; pas de prérequis de niveau de maison (la Forge 3×3 tient sur une parcelle de couronne 1).

**Simulation** (moteur réel #81 `profileGain`, % de blocs détruits en plus à nombre égal de coups manuels, PV et nature tirés séparément #32) :

| Profil | Pierre +1 | Pierre +5 | Pierre +5 et Charbon +5 | Pierre +5 + Lithor (+1 Pierre) |
|---|---|---|---|---|
| Débutant (15 m, dégâts 1) | +19,6 % | +38,0 % | +60,3 % | +39,4 % |
| Moyen (60 m, dégâts 3) | +8,0 % | +22,7 % | +33,8 % | +24,7 % |
| Haut niveau (150 m, dégâts 10) | +2,4 % | +9,9 % | +14,0 % | +11,4 % |
| Pire cas (pioche 1, 1–100 m) | +18,0 % | +34,1 % | +53,3 % | +35,4 % |

Lecture : l'additif est fortement dégressif (aide les petites pioches) ; Lithor s'ajoute sans multiplication (+1,5 à 2 points). Le classement compte les blocs manuels (#73) : un débutant avec Pierre+Charbon niv. 5 casserait ~60 % de blocs en plus à effort égal — c'est le coût (matériaux) qui doit le tenir hors de portée d'un débutant.

**Fragments d'extension (GO 13:12, « proposer table chiffrée »).** Réglage `parcelFragments` (panel : « Fragments par extension »), **ajoutés** à la recette sans croissance exponentielle, la dernière valeur se répète ; acquis jamais modifiés. **Vide en production (aucun fragment)**. Proposition : `1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3` (couronne 1 = 1 fragment chacune, couronne 2 = 2, couronne 3 = 3).

### 14.4 SHA, procédure de test
- Branche `feature/136-mon-village` ; develop `c1e5fc6` (merge ; commits `51ac1d3`, `b7dabc1`, `5b8ac3b`).
- `npm test` ; `node --test test/village-forge-136.test.js test/village-levels-136.test.js` ; parcours Chromium `test/e2e/village-screens-136.e2e.js` (en-tête : serveur de test, base de test).

### 14.5 Vérifications
- `npm test` complet **1759/1759** dans le worktree puis sur le SHA exact `c1e5fc6` (release), les deux **sans clé IA** (`HOME` temporaire). Nouveaux tests : `test/village-forge-136.test.js` (8), `test/village-levels-136.test.js` réécrit pour les couronnes (7), assertions forge dans `test/village-assets-149.test.js`.
- Parcours Chromium `test/e2e/village-screens-136.e2e.js` sur serveur de test (PC 1280×900 et mobile 390×844) : **46/46** — image #149 chargée (pas d'emoji), « Niv. 1 » visible, un seul retour, sections En bref → Amélioration, emplacement niveau 2 sans bouton, caméra/zoom identiques au retour, couronne 2 verrouillée et achat refusé `house_level`, Forge construite avec son image, branches 0/5, travail lancé (compte à rebours 3 h 59, autre branche bloquée), fin forcée en base de test → bonus reçu par le jeu : 5 → 6 sur Pierre, 5 sur Charbon ; aucune erreur JavaScript.
- Copie de la base de production démarrée (port 3122) : santé + version OK ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `village_parcels`, `village_buildings`, `inventory_stock` **identiques** ; décisions appliquées une fois (table maison 1/2, niveaux 3–5 retirés de la table de réglages, mode `off` inchangé ; description de la Forge) ; tables `forge.*` insérées, Forge `off` et « Bientôt », `village_tracks` vide, fragments d'extension vides.
- Non vérifié : l'activation réelle (Forge/couronnes) en production — volontairement fermée.

### 14.6 Déploiement et test fonctionnel
**Déployé** `c1e5fc6` le 20/12 à 02:38 (Bruxelles) par `scripts/deploy.sh` de la release ; sauvegarde vérifiée `~/backups/dig/dig-20261220-023824-pre-deploy-c1e5fc6.sqlite` ; dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+c1e5fc6` ; `quick_check` ok ; journal : les 2 décisions appliquées, aucune erreur ; empreintes joueurs identiques à la sauvegarde. GitHub Actions : develop `c1e5fc6` ✅ (runs/50564444682) ; main `c1e5fc6` ✅ (runs/50565977464). Retour arrière : `git -C /home/ubuntu/Dig reset --keep d90abc4` + redémarrage (aucune migration destructive : tables/colonnes ajoutées ; la table de réglages de la maison 1/2 reste inactive).

**Test à faire en jeu (téléphone puis PC)** : 🏡 Village → touche ta maison. Attendu : la vraie maison illustrée (pas un emoji sur fond orange), pastille « Niv. 1 », sections « En bref » (Parcelles, Agrandissement « Sans limite pour l'instant », Achetables maintenant) puis « Amélioration » en pointillés « 🔒 Niveau 2 — bientôt » sans bouton ; un seul bouton « ← Village » en haut, qui ramène la carte au même endroit et au même zoom. La Forge reste « Bientôt » dans « 🔨 Construire » (normal, en attente de ton arbitrage).

Classement : **Après lancement** (contenu village ; aucune incidence sur le MVP).

### 14.7 Choix techniques faits seul
- Forge branchée sur `MicroBonus` (même moteur que souvenirs/pionnier) plutôt qu'un calcul parallèle : règles « coup manuel, cible, pas d'émoussé » garanties par construction ; seule exception ajoutée : une source `{ forge }` peut valoir jusqu'à +20 (borne d'un micro-bonus = 1).
- Niveaux de forge par joueur dans une table AJOUTÉE `village_tracks` ; tables de barème dans `village_levels` (`forge.<branche>`), un interrupteur commun (mode du type `forge`). Un travail de forge à la fois, indépendant des chantiers de bâtiments.
- Couronnes appliquées seulement quand les niveaux de la maison sont actifs (sinon : pas de limite, comme aujourd'hui) — aucune régression pour les villages existants.
- Barème Forge et fragments **insérés inactifs** (exception économie de la politique bêta #139 : barèmes non arbitrés).
- 3 clés italiennes (fiche HUD) traduites à la main : le plafond local partagé de traduction IA (3 USD) est atteint ; correction marquée « Claude (session #136) ».

### 14.8 Décisions demandées au propriétaire
1. **Forge** : valider le barème proposé (14.3) tel quel (recommandé) ou l'ajuster ; puis activation pour tous les inscrits (catalogue Forge « active » + mode des branches « on », par décision unique) — ou d'abord en pilote ?
2. **Maison niveau 2** : valider 100 000 pièces + 60 pierre, 40 granite, 20 fer, 2 h (recommandé, déjà en table) pour ouvrir les couronnes 1/2 à tous.
3. **Fragments d'extension** : appliquer `1,1,1,1,2,2,2,2,3,3,3,3` (recommandé) ou autre liste ?
4. **Plafond de parcelles** : `maxParcels` vaut 9 alors que les couronnes 1+2 en comptent 13 ; passer à 13 à l'ouverture du niveau 2 (recommandé) ?

### 14.9 Reste à faire
- Activation (après réponses 1–4) : décisions uniques, puis changelog `replacesSoon: "forge-pioche"`.
- Onglet « Fonte » de la Forge, niveaux 3+ de la maison, éléments naturels : sur GO séparés.

## 15. 20/12/2026 (après-midi) — Prix des extensions de terrain : barème réglable et simulations (aucune valeur activée)

Retour du propriétaire du 20/12 12:44 (issuecomment-7886927655) : extensions ≈ 12 000 pièces « beaucoup trop bon marché » ; GO rééquilibrage substantiel des pièces, coordonné avec #129 ; proposition à simuler (extensions 1–8 = 100 k / 200 k / 400 k / 750 k / 1,25 M / 2 M / 3 M / 5 M, fragments 0/0/1/1/2/3/4/5 en plus des matériaux) ; vérifier nouveaux joueurs, joueurs occasionnels et remise à zéro saisonnière ; garder la règle des couronnes ; aucun supplément sur les parcelles déjà acquises ; barèmes réglables ; **rapport de simulation avant activation des valeurs**.

### 15.1 État réel
Moteur et panel livrés (voir 15.6 pour le déploiement). **Aucune valeur de prix n'est changée en production** : les deux réglages sont vides, donc les joueurs paient toujours le barème actuel (8 000 × 1,5ⁿ⁻¹ pièces, aucun fragment). Rien de visible pour les joueurs → pas d'entrée de changelog (`Changelog-joueur: aucun (barème réglable non activé)`), pas de nouvelle annonce Bientôt.

### 15.2 Ce qui est livré
- **Réglage « Pièces par extension »** (panel → Village → Réglages, à côté de « Fragments par extension ») : une liste par rang (1re, 2e, … ; la dernière valeur se répète ; espaces dans les nombres acceptées, ex. `100 000, 200 000`). Vide = barème actuel. Quand la liste est remplie, elle **remplace** les pièces « × progression » ; les **matériaux restent** ceux de la recette × progression ; les fragments par extension s'ajoutent. Le champ affiche la proposition du 20/12 en suggestion.
- **Prix de la prochaine extension seulement** : les parcelles acquises ne sont jamais refacturées ni retirées (prix calculé au rang de l'achat ; test dédié).
- La proposition de fragments affichée dans le panel est maintenant `0, 0, 1, 1, 2, 3, 4, 5` (celle du propriétaire) au lieu de `1, 1, 1, 1, 2, 2, 2, 2, 3…`.
- Colonne **ajoutée** `village_settings.parcel_coins` (migration idempotente, rien de supprimé).
- Simulateur `tools/balance/village-parcels-136-sim.js` (réutilise les simulateurs #49/#129 : vrai code du jeu, catalogue publié, pioche 5 000 / 10 s).

### 15.3 Ce qu'il faut savoir avant de fixer les prix
- **Les pièces repartent de zéro à chaque saison (chaque lundi)**, alors que les parcelles, matériaux et fragments sont permanents. Une extension se paie donc avec les pièces **d'une seule semaine** : un prix au-dessus de ce qu'un joueur garde en fin de semaine lui est **inaccessible pour toujours**, il ne peut pas économiser.
- Le revenu en pièces dépend énormément de la profondeur : on garde ≈ 160 000 pièces en fin de semaine vers 290 m, mais ≈ 11 M vers 620 m.
- **Bêta réelle** (comptes actifs des saisons 50–51, anonymes, solde en fin de semaine · profondeur) : 2 600 · 43 m ; 10 700 · 71 m ; 22 000 · 209 m ; 113 000 · 267 m ; 15,3 M · 718 m. Un seul compte possède un village (2 parcelles) : personne n'est touché par un changement de prix rétroactif.

### 15.4 Simulation (60 joueurs par profil, 12 semaines, médianes)
Hypothèses : pièces de fin de semaine après les améliorations (Pioche/Sac/Chance) ; 1 matériau par bloc manuel (part observée : pierre 29 %, grès 19,5 %, granite 12 %, charbon 10 %, fer 7,5 %) ; fragments gagnés par semaine selon le simulateur (sans les dépenser en reliques) ; terrain + maison la 1re semaine ; couronnes : extensions 1–4 avec la maison niv. 1, au-delà maison niv. 2 ; plafond actuel 8 extensions. « S3 » = acheté la 3e semaine.

#### Revenu d'une semaine par profil (médiane ; pièces restantes en fin de saison après améliorations)

| Profil | Profondeur | Blocs manuels | Fragments | Pièces p25 / médiane / p75 | Pièces si améliorations ×3 (#129) |
|---|---|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | 290 m | 289 | 1 | 72 750 / 159 898 / 215 253 | 120 309 |
| Casual quotidien (3 × 10 min/j, bonus pub) | 621 m | 620 | 2 | 9 359 714 / 11 122 559 / 12 954 207 | 1 944 873 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | 681 m | 626 | 3 | 10 560 329 / 12 450 746 / 14 566 443 | 2 073 741 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | 1 721 m | 1 598 | 8 | 54 093 338 / 62 679 127 / 76 258 196 | 50 516 177 |
| Bot nocturne (8 clics/s, 8 h, 7/7) | 2 646 m | 2 645 | 12 | 447 608 / 669 629 / 847 762 | 613 749 |

#### Actuel (8 000 × 1,5ⁿ⁻¹, sans fragment)

Recettes : E1 8 000 🪙 + 75 mat. · E2 12 000 🪙 + 113 mat. · E3 18 000 🪙 + 169 mat. · E4 27 000 🪙 + 254 mat. · E5 40 500 🪙 + 381 mat. · E6 60 750 🪙 + 570 mat. · E7 91 125 🪙 + 855 mat. · E8 136 688 🪙 + 1283 mat. ; maison niv. 2 100 000 🪙

| Profil | Semaine d'achat E1…E8 (médiane) | Joueur p25 | Améliorations ×3 |
|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | S2 S3 S4 S6 S9 S12 · bloqué à 6 | S2 S3 S4 S6 · bloqué à 4 | S2 S3 S4 S6 S10 · bloqué à 5 |
| Casual quotidien (3 × 10 min/j, bonus pub) | S1 S2 S2 S3 S4 S6 S9 S12 | S1 S2 S2 S3 S4 S6 S9 S12 | S1 S2 S2 S3 S5 S7 S9 · bloqué à 7 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | S1 S2 S2 S3 S4 S6 S8 S12 | S1 S2 S2 S3 S4 S6 S8 S12 | S1 S2 S2 S3 S5 S6 S9 · bloqué à 7 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | S1 S1 S1 S1 S2 S3 S4 S5 | S1 S1 S1 S1 S2 S3 S4 S5 | S1 S1 S1 S1 S2 S3 S4 S5 |
| Bot nocturne (8 clics/s, 8 h, 7/7) | S1 S1 S1 S1 S1 S2 S2 S3 | S1 S1 S1 S1 S1 S2 S2 S3 | S1 S1 S1 S1 S1 S2 S3 S4 |

#### Proposition du 20/12 (100 k → 5 M ; fragments 0/0/1/1/2/3/4/5)

Recettes : E1 100 000 🪙 + 75 mat. · E2 200 000 🪙 + 113 mat. · E3 400 000 🪙 + 1 🔮 + 169 mat. · E4 750 000 🪙 + 1 🔮 + 254 mat. · E5 1 250 000 🪙 + 2 🔮 + 381 mat. · E6 2 000 000 🪙 + 3 🔮 + 570 mat. · E7 3 000 000 🪙 + 4 🔮 + 855 mat. · E8 5 000 000 🪙 + 5 🔮 + 1283 mat. ; maison niv. 2 100 000 🪙

| Profil | Semaine d'achat E1…E8 (médiane) | Joueur p25 | Améliorations ×3 |
|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | S2 · bloqué à 1 | aucune | S2 · bloqué à 1 |
| Casual quotidien (3 × 10 min/j, bonus pub) | S1 S2 S2 S3 S4 S6 S9 S12 | S1 S2 S2 S3 S4 S6 S9 S12 | S1 S2 S2 S3 S5 · bloqué à 5 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | S1 S2 S2 S3 S4 S6 S8 S12 | S1 S2 S2 S3 S4 S6 S8 S12 | S1 S2 S2 S3 S5 S6 · bloqué à 6 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | S1 S1 S1 S1 S2 S3 S4 S5 | S1 S1 S1 S1 S2 S3 S4 S5 | S1 S1 S1 S1 S2 S3 S4 S5 |
| Bot nocturne (8 clics/s, 8 h, 7/7) | S1 S1 S2 · bloqué à 3 | S1 S1 S2 · bloqué à 3 | S1 S1 S2 · bloqué à 3 |

#### Variante recommandée (couronne 1 accessible : 50 k → 5 M ; maison niv. 2 = 500 k)

Recettes : E1 50 000 🪙 + 75 mat. · E2 100 000 🪙 + 113 mat. · E3 200 000 🪙 + 1 🔮 + 169 mat. · E4 400 000 🪙 + 1 🔮 + 254 mat. · E5 1 250 000 🪙 + 2 🔮 + 381 mat. · E6 2 000 000 🪙 + 3 🔮 + 570 mat. · E7 3 000 000 🪙 + 4 🔮 + 855 mat. · E8 5 000 000 🪙 + 5 🔮 + 1283 mat. ; maison niv. 2 500 000 🪙

| Profil | Semaine d'achat E1…E8 (médiane) | Joueur p25 | Améliorations ×3 |
|---|---|---|---|
| Occasionnel (2 × 6 min/j, 5 j/7) | S2 S3 · bloqué à 2 | S2 · bloqué à 1 | S2 S3 · bloqué à 2 |
| Casual quotidien (3 × 10 min/j, bonus pub) | S1 S2 S2 S3 S4 S6 S9 S12 | S1 S2 S2 S3 S4 S6 S9 S12 | S1 S2 S2 S3 S5 · bloqué à 5 |
| Régulier (1 h/j + 1 h onglet, bonus pub) | S1 S2 S2 S3 S4 S6 S8 S12 | S1 S2 S2 S3 S4 S6 S8 S12 | S1 S2 S2 S3 S5 S6 · bloqué à 6 |
| Assidu (3 h/j + 4 h onglet, recharges en pièces) | S1 S1 S1 S1 S2 S3 S4 S5 | S1 S1 S1 S1 S2 S3 S4 S5 | S1 S1 S1 S1 S2 S3 S4 S5 |
| Bot nocturne (8 clics/s, 8 h, 7/7) | S1 S1 S1 S2 · bloqué à 4 | S1 S1 S1 S2 · bloqué à 4 | S1 S1 S1 S2 · bloqué à 4 |


### 15.5 Lecture et recommandation
1. **Joueurs quotidiens (casual, régulier, assidu)** : leur rythme ne change pas entre l'ancien et le nouveau barème — ce sont les **matériaux** qui les limitent (1 283 matériaux pour l'extension 8). Pour eux, les nouveaux prix servent surtout de **puits de pièces** (utile : ils finissent la semaine avec 10 M+ sans rien à acheter, cf. #129).
2. **Joueurs occasionnels** (≈ 12 min/jour, comme la majorité de la bêta réelle) : avec la proposition du 20/12, ils restent bloqués à **1 extension** (100 k ≈ leur solde de fin de semaine), et le quart le moins actif à **aucune**. Dans la bêta réelle, **3 comptes actifs sur 5** ne pourraient acheter aucune extension (solde < 100 k), 1 sur 5 une seule.
3. **Si #129 triple le coût des améliorations**, les joueurs quotidiens ne gardent plus que ≈ 2 M par semaine : avec la proposition, ils plafonnent à 5–6 extensions (5 M devient inaccessible). Les deux barèmes doivent être fixés ensemble.
4. **Bots** : les prix élevés les freinent (ils dépensent leurs pièces en recharges) — bon effet secondaire.
5. **Recommandation** : garder ta proposition pour la couronne 2 (extensions 5–8 : 1,25 M / 2 M / 3 M / 5 M, gros puits de pièces pour les joueurs avancés) mais rendre la **couronne 1 accessible** aux occasionnels : **50 k / 100 k / 200 k / 400 k** (×4 à ×15 le prix actuel), fragments 0/0/1/1/2/3/4/5, et **maison niv. 2 à 500 000 pièces** (aujourd'hui 100 000 dans la table, incohérent avec une extension 5 à 1,25 M). Résultat simulé : l'occasionnel atteint 2 extensions, le quotidien garde son rythme, le bot plafonne à 4. Même ainsi, les comptes bêta < 50 k ne s'agrandissent pas : c'est le prix d'un barème « substantiel ».
6. Les valeurs au-delà de 8 extensions (couronne 2 = 12 extensions si `maxParcels` passe à 13) répéteraient 5 M ; à fixer avec la question du plafond.

### 15.6 Vérifications, déploiement
- `npm test` complet **1787/1787** dans le worktree, sans clé IA (`HOME` temporaire) ; nouveau test « pièces par extension » dans `test/village-forge-136.test.js` (liste par rang, refus des valeurs invalides, parcelles acquises et solde inchangés au changement de barème, débit exact, dernière valeur répétée, matériaux inchangés, retour au barème actuel quand la liste est vidée).

### 15.7 Choix techniques faits seul
- Liste explicite par rang plutôt qu'une nouvelle formule : c'est le format de la proposition du propriétaire, lisible dans le panel, et la même mécanique que les fragments (dernière valeur répétée).
- Pas d'activation, même partielle : « rapport simulations avant activation des valeurs » et exception économie de la politique bêta (#139). Aucun compte n'étant en train de s'agrandir (un seul village réel), attendre ne coûte rien.
- La règle des couronnes reste liée à l'activation des niveaux de la maison (inchangé) : l'activer sans prix fixé pour la maison niv. 2 bloquerait tout le monde à 4 extensions.

### 15.8 Déploiement et test
- develop `8db4d7e` (merge ; commit `620705c` sur `feature/136-mon-village`). `npm test` **1787/1787** sur le SHA exact (release, sans clé IA).
- Copie de la base de production démarrée (port 3122) : santé + `1.0.0+8db4d7e` ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `village_parcels`, `village_buildings`, `village_settings`, `inventory_stock` **identiques** ; colonne `parcel_coins` ajoutée, vide.
- **Déployé** `8db4d7e` le 20/12 à 14:28 par `scripts/deploy.sh` de la release ; sauvegarde vérifiée `~/backups/dig/dig-20261220-142811-pre-deploy-8db4d7e.sqlite` ; dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+8db4d7e` ; `quick_check` ok ; journal sans erreur ; empreintes identiques à la sauvegarde ; réglages pièces/fragments par extension vides en production.
- GitHub Actions : develop `8db4d7e` ✅ https://github.com/ReC82/Dig/actions/runs/50631225181 ; main `8db4d7e` ✅ https://github.com/ReC82/Dig/actions/runs/50631265546.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 0a62368` + redémarrage (colonne ajoutée seulement, ignorée par l'ancien code).
- **Test à faire (panel)** : Admin → Village → Réglages : un champ « Pièces par extension » vide, avec la proposition en grisé ; « Fragments par extension » propose `0, 0, 1, 1, 2, 3, 4, 5`. En jeu : rien ne change (prochaine extension toujours au prix actuel). Pour essayer : saisir une liste, enregistrer → la fiche « Agrandir » d'un village affiche le nouveau prix ; vider le champ → retour au barème actuel.
- Classement : **Après lancement**.

### 15.9 Décisions demandées au propriétaire
1. **Prix des extensions 1–8** : (a) variante recommandée 50 k / 100 k / 200 k / 400 k / 1,25 M / 2 M / 3 M / 5 M ; (b) ta proposition telle quelle 100 k → 5 M ; (c) autres valeurs. Fragments 0/0/1/1/2/3/4/5 dans tous les cas ?
2. **Maison niv. 2** (ouvre la couronne 2) : 500 000 pièces + 60 pierre, 40 granite, 20 fer, 2 h (recommandé) ou 100 000 comme aujourd'hui dans la table ? Et ouvrir la règle des couronnes en même temps que les nouveaux prix (recommandé) ?
3. **Plafond** : `maxParcels` 9 → 13 (couronnes 1 + 2) à l'ouverture, extensions 9–12 à 5 M chacune (recommandé) ?
4. Coordination #129 : si les coûts des améliorations sont multipliés, revoir la couronne 2 à la baisse dans la même décision (recommandé).

Dès ta réponse, une session applique les valeurs une seule fois (décision `admin_config_decisions`), avec changelog joueur ; tu peux aussi les saisir toi-même dans le panel (champ « Pièces par extension »).

### 15.10 Reste à faire
- Appliquer les prix choisis (décision unique + changelog joueur), avec la règle des couronnes et la maison niv. 2 si tu l'ouvres en même temps ; Forge et fragments : questions de la section 14.8 toujours ouvertes.


## 16. 21/12/2026 — Activation du GO du propriétaire (Forge, maison niv. 2, couronnes, prix des extensions)

### 16.1 Ticket et état réel

#136 — Mon village (https://github.com/ReC82/Dig/issues/136). **Déployé en production (SHA `bd4d756`) — actif pour tous les inscrits, en attente de recette.** Source : commentaire du propriétaire du 21/12 13:57 (issuecomment-7914389928) : « GO explicite… activer forge Pierre/Charbon barème recommandé +1 à +5, maison niv2 500k +60 pierre/40 granite/20 fer 2h, couronnes, extensions 50k/100k/200k/400k/1.25M/2M/3M/5M puis 5M, fragments 0/0/1/1/2/3/4/5 puis 5, max13 parcelles. Préserver acquis. Déployer actif tous après tests sans nouvelle autorisation. »

### 16.2 Ce qui change pour les joueurs (actif)

- **Forge** : constructible au village (recette du catalogue inchangée : 10 000 pièces + 40 granite, 30 fer, 30 charbon). Deux branches, **Pierre** et **Charbon**, niveaux 1 → 5 = +1 → +5 dégâts par coup **à la main** sur ce matériau (pas l'Auto-Dig, pas la pioche émoussée). Barème recommandé du 20/12 : 100 k / 300 k / 800 k / 2 M / 5 M pièces, 1 → 5 fragments, matériaux croissants, 4 h → 4 jours de travaux, un seul travail de forge à la fois, travaux hors ligne. Le bonus apparaît dans la fiche des dégâts (🔨 Forge).
- **Maison niveau 2** : 500 000 pièces + 60 pierre, 40 granite, 20 minerai de fer, 2 h de travaux.
- **Couronnes** : maison niv. 1 → 4 parcelles voisines (N, S, E, O) ; niv. 2 → diagonales et 2ᵉ rang. **13 parcelles au plus** (origine + 4 + 8).
- **Extensions** (pièces par rang) : 50 000 / 100 000 / 200 000 / 400 000 / 1 250 000 / 2 000 000 / 3 000 000 / 5 000 000, puis 5 000 000 (rangs 9 à 12) ; **fragments** 0/0/1/1/2/3/4/5 puis 5. Matériaux inchangés (× 1,5 par rang).
- **Acquis préservés** : aucune parcelle, aucun bâtiment, aucun niveau ni travail de joueur n'est modifié ; une parcelle déjà achetée n'est jamais refacturée ; le rang de la prochaine extension tient compte des extensions déjà possédées. En production au 21/12 : 1 village réel (2 parcelles, maison niv. 1) — inchangé (empreintes identiques).
- Annonce : changelog joueur `2026-12-21-village-forge-maison` (✨ nouveauté, majeure, inscrits, lien Village, image Forge #149) avec `replacesSoon: "forge-pioche"` : l'annonce Bientôt « La Forge de ton village » est archivée à la publication.

### 16.3 Technique

- `server/village.js` : décision unique `issue136-economy-activation-2026-12-21` (`admin_config_decisions`, appliquée une fois au démarrage, jamais rejouée après un OFF du panel) → `updateSettings` (pièces/fragments par rang, `maxParcels` 13), `saveLevels('maison', niv. 2 = 500 k, mode on)`, Forge `soon → active` (un statut `hidden` du panel est respecté), tables Pierre/Charbon au barème recommandé et mode `on`. Tout passe par les fonctions du panel (validations et journal `village_audit`). Valeurs par défaut alignées (maison niv. 2 = 500 k, suggestion du panel = barème validé).
- Aucun schéma modifié, aucune migration de données joueur.
- Tests : `test/village-forge-136.test.js` (+1 : décision appliquée une fois, valeurs, rangs 9/12 = 5 M/5, acquis inchangés, OFF du panel respecté) ; e2e `test/e2e/village-screens-136.e2e.js` (+ maison niv. 2 proposée à 500 000 quand les niveaux sont actifs).

### 16.4 SHA, procédure de test

Branche `feature/136-mon-village` (`bf69131`), **develop `bd4d756`** (merge). `npm test` ; e2e : voir l'en-tête de `test/e2e/village-screens-136.e2e.js`.

### 16.5 Vérifications

- `npm test` 1813/1813 dans le worktree puis sur le SHA exact `bd4d756` (release), sans clé IA (HOME temporaire).
- Chromium réel PC 1280×900 et mobile 390×844 sur base de test avec la décision appliquée : **48/48** (maison, couronnes, refus couronne 2 sans niv. 2, niv. 2 à 500 000, Forge construite, branches 0/5, travail lancé, bonus +1 sur Pierre seulement, aucune erreur JS).
- Copie de la production (port 3122) : santé + `1.0.0+bd4d756`, décision appliquée, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `village_plots/parcels/buildings/tracks`, `inventory_stock` identiques.
- `node scripts/check-player-changelog.js` : 84 entrées valides. `beta-flags-audit.js` : aucun drapeau changé (village déjà `public`), 0 « lody seul ».
- GitHub Actions develop `bd4d756` ✅ https://github.com/ReC82/Dig/actions/runs/50840195963 (main : voir commentaire du ticket).

### 16.6 Déploiement

`bd4d756` déployé le 21/12 17:14 (Bruxelles). Sauvegarde vérifiée `~/backups/dig/dig-20261221-171429-pre-deploy-bd4d756.sqlite`. Deux domaines 200 + `1.0.0+bd4d756`, journal : décision appliquée, aucune erreur ; `quick_check` ok ; empreintes joueurs et village identiques à la sauvegarde. Retour arrière : `git -C /home/ubuntu/Dig reset --keep f15aec0` + redémarrage (les réglages restent ; pour couper : panel Village → Forge/Maison mode OFF, réglages des extensions).

### 16.7 Recette UX

Tenus : écran Maison (coût 500 000 et matériaux lisibles, ✓ par ligne, durée), écran Forge (image, onglets, recette, bouton « Forger le niveau 1 » visible au premier écran en 390), cohérence graphique, aucun long texte. Non tenu / à noter : en 390 px, le bouton « Améliorer » de la maison est sous la ligne de flottaison (4 lignes de coût) — mise en page validée le 19/12, inchangée.

### 16.8 Test fonctionnel à faire par le propriétaire

1. Village → la Forge est constructible (plus « bientôt ») → la placer ; ouvrir la Forge : Pierre et Charbon Niv. 0/5, niveau 1 = 100 000 pièces + 1 fragment + 150 pierre/30 charbon/10 fer, 4 h.
2. Écran Maison : « Prochain niveau : 2 », 500 000 pièces + 60 pierre/40 granite/20 fer, 2 h ; une diagonale reste verrouillée « maison niveau 2 nécessaire ».
3. Prochaine extension : prix selon le rang (2ᵉ extension = 100 000 pièces, 3ᵉ = 200 000 + 1 fragment).
4. Après un niveau de Forge terminé : fiche des dégâts → ligne 🔨 Forge +1 sur la Pierre seulement.

Classement : **Après lancement** (contenu de progression).

### 16.9 Choix faits seul

- Recette de construction de la Forge laissée telle quelle (10 000 pièces + matériaux) : le GO fixe le barème des améliorations, pas la construction.
- Coordination #129 : le barème D (28/12) fixe le prix de l'Auto-Dig (gemmes ou 100 k → 2 M pièces), il **ne multiplie pas** les coûts d'amélioration : aucun ajustement de la couronne 2 nécessaire aujourd'hui. À reconsidérer si #129 multiplie les améliorations (consigne du propriétaire : ajuster conjointement et documenter).
- Pas d'avant-première : actif pour tous les inscrits (politique #139, GO explicite).

### 16.10 Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Facultatif plus tard : niveaux 3+ de la maison / couronnes au-delà de 13 parcelles ; recette de construction de la Forge.)

### 16.11 Reste à faire

Recette du propriétaire. Suites possibles (non lancées) : branches de Forge supplémentaires, onglet Fonte, niveaux 3+ de la maison.

## 17. 25/12/2026 — « Mes Diglings » depuis la maison du village (GO du propriétaire du 25/12 13:54)

**Ticket** : #136 — [P1] Mon village — https://github.com/ReC82/Dig/issues/136 (commentaire 8068000646).
**État réel** : **Déployé en production (SHA `b31e68a`) — en attente de recette.** Actif pour tous les inscrits qui ont une maison (aucun drapeau, aucun réglage modifié).

### 17.1 Résultat

- **Fiche de la Maison principale** : nouvelle section **« 🦎 Mes Diglings »** entre « En bref » et « Amélioration ». Une seule tuile compacte : portraits illustrés existants (4 au plus, superposés), « 2 Diglings », états comptés (« 1 butin prêt · 1 en expédition · 1 prêt(s) à partir »). La tuile brille doucement quand un butin attend (désactivé avec `prefers-reduced-motion`).
- **Aucun Digling** : pas de bouton vide, une phrase courte : premier œuf garanti au plus tard au 150ᵉ bloc cassé à la main puis incubateur (ou « fais éclore ton œuf » si un œuf est déjà possédé).
- **Tuile → liste personnelle** (pas le bestiaire) : une ligne par Digling avec portrait, nom, état (✅ Prêt à partir · 🧭 En expédition · 29 min · 🎒 Butin prêt · 💤 Repos · 2 h 10 · 🌙 Sorties du jour faites · Au repos si aucune expédition n'est ouverte pour lui) et barre de stamina. Les comptes à rebours avancent à la seconde ; au retour ou à la fin du repos, une relecture du serveur.
- **Ligne → fiche** : la carte existante du Digling (stamina, stats, compétences) avec **le même bloc d'expédition** que l'inventaire (zones illustrées, « Partir », trajet animé, « Récupérer le butin », règles derrière ⓘ). Expéditions hivernales de Niviko (#168) et recette Opalisse (#158) apparaissent seulement quand le serveur les ouvre déjà pour ce Digling.
- **Retours** : un seul bouton en haut. « ← Diglings » (fiche → liste), puis « ← Maison » (liste → fiche de la maison), puis « ← Village » (carte, caméra et zoom conservés). Échap pareil. Jamais de passage par Collection ou Inventaire.
- **Inventaire** : accès historique « Collection → Inventaire → Diglings » inchangé (joueurs sans maison).

### 17.2 Fichiers

- `public/js/creatures.js` : `mineState` (état affiché), `mineSummary` (résumé de la tuile), `mountMine` (liste ou fiche montée dans un conteneur, minuterie unique), `creatureName` ; textes FR/EN/NL/ES (`vm_*`, `s_*`).
- `public/js/village.js` : section de la maison, sous-vue `_crSub` (liste / fiche) dans l'écran du bâtiment, barre du haut et Échap ; libellé `scr_back_house` 4 langues.
- `public/css/village.css`, `public/css/creatures.css` : tuile et liste compactes.
- `test/village-diglings-136.test.js` (4 tests), `test/e2e/village-diglings-136.e2e.js` (21 contrôles), mise à jour des e2e `village-screens-136` (nouvelle section ; fenêtre d'accueil des duels masquée) et `explore-158` (onglet renommé « Diglings »).
- `server/content/changelog/2026-12-25-maison-mes-diglings.json` (feature, minor, `link: village`, inscrits, vignette maison existante).

**Aucun changement serveur** : aucune route, aucun droit, aucun schéma. Départ et récupération passent par `/api/creatures/explore` et `/explore/claim`, avec les mêmes clés d'idempotence que l'inventaire. Stamina, limites journalières, zones et butin restent décidés par le serveur.

### 17.3 SHA et procédure de test

Branche `feature/136-mon-village` (`1df1c22`), **develop `b31e68a`** (merge). `npm test` ; e2e : en-tête de `test/e2e/village-diglings-136.e2e.js`.

### 17.4 Vérifications

- `npm test` **1936/1936** dans le worktree puis sur le SHA exact `b31e68a` (release) **sans clé IA** (HOME temporaire).
- Chromium réel, base de test : **21/21** pour `village-diglings-136` (aucun Digling ; deux Diglings dont un avec expédition et un sans ; liste, fiche, double clic « Partir » = 1 départ ; retours fiche → liste → maison → carte avec caméra identique ; fermeture/reconnexion → « 1 butin prêt » ; double clic « Récupérer » = 1 butin ; accès par l'inventaire ; EN/NL/ES ; aucune erreur JS). Captures 320 / 390 / 1280 relues.
- Régression : `village-screens-136` **48/48**. `explore-158` **15/16** : le contrôle « avant le GO : aucun bloc d'exploration » est périmé, parce que la décision du 24/12 ouvre la recette d'exploration au démarrage. L'écart existait déjà et n'a pas de lien avec ce lot.
- GitHub Actions develop `b31e68a` ✅ https://github.com/ReC82/Dig/actions/runs/51811167081.
- Copie de la production (port 3122) : santé + `1.0.0+b31e68a`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `creatures`, `creature_explorations`, `village_buildings`, `inventory_stock` identiques avant/après démarrage.
- `check-player-changelog.js` : 94 entrées valides. `beta-flags-audit.js` : aucun drapeau changé (inventaire identique avant/après : 21 lignes, 1 restreinte documentée).

### 17.5 Déploiement

`b31e68a` déployé le 25/12 17:19 (Bruxelles). Sauvegarde vérifiée `~/backups/dig/dig-20261225-171939-pre-deploy-b31e68a.sqlite`. Les deux domaines répondent 200 + `1.0.0+b31e68a`. Journal sans erreur, `quick_check` ok. Empreintes après déploiement : seulement la progression de parties en cours (sauvegardes, classement, inventaire) et une créature de plus (éclosion d'un joueur), aucune perte. Retour arrière : `git -C /home/ubuntu/Dig reset --keep facae3d` puis redémarrage (client seulement, aucune donnée concernée).

### 17.6 Recette UX

Critères tenus : section visible au premier défilement de la fiche maison en 390 et 320, une seule tuile sans menu en plus, textes courts, aide derrière ⓘ dans la fiche, portraits IA déjà existants (U13 : aucun nouveau visuel nécessaire), animation discrète du butin prêt et trajet d'expédition déjà animé (U14), un seul bouton retour, 4 langues.
Limites : en 320 px, le titre de la barre du haut est masqué par les compteurs de monnaie (comportement existant de tous les écrans du village). La liste n'a pas de tri.

### 17.7 Test fonctionnel à faire par le propriétaire

1. Village → toucher la Maison : section « 🦎 Mes Diglings » avec tes Diglings éclos (Niviko si éclos, Digling de recette), nombre et état.
2. Toucher la tuile → liste ; toucher Niviko → fiche avec « ❄️ Expédition hivernale » → « Partir » sur une destination.
3. « ← Diglings » : « En expédition · … » ; « ← Maison » : « 1 en expédition » ; « ← Village » : carte au même zoom et au même endroit.
4. Au retour de Niviko (fermer puis rouvrir le jeu au besoin) : la tuile indique « 1 butin prêt » → fiche → « Récupérer le butin » ; la ressource est dans l'inventaire, une seule fois.
5. Collection → Inventaire → Diglings fonctionne toujours.

Classement : **Après lancement** (confort d'accès).

### 17.8 Choix faits seul

- Placement entre « En bref » et « Amélioration » : visible sans long défilement, la fiche maison reste intacte (amélioration, déplacement, niveaux).
- Liste puis fiche (et non toutes les cartes dépliées) : lisible en portrait même avec plusieurs Diglings.
- Pas de point rouge « nouveau » (#164) : ce n'est pas une nouvelle zone, juste un raccourci vers un écran existant. L'annonce passe par le changelog.
- Onglet Bientôt : aucune annonce existante pour ce raccourci, rien à archiver ; aucune nouvelle annonce (livré actif).
- Enclos et logement des Diglings (#161, concept suspendu) : non commencés, comme demandé.

### 17.9 Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 17.10 Reste à faire

Recette du propriétaire. Possible plus tard (non lancé) : tri de la liste (butin prêt en premier), mise à jour du contrôle périmé de l'e2e `explore-158`.

**API IA** : aucun appel IA.
