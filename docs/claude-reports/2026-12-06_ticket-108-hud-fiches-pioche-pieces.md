# Ticket #108 — Barre du haut : pioche et dégâts réunis, fiches cliquables (pioche, pièces…)

- Ticket : [#108 — [P1][HUD] Fusionner niveau pioche et dégâts ; fiches cliquables des bonus de pioche et de pièces](https://github.com/ReC82/Dig/issues/108)
- Session : 06/12/2026 (DIGORCH, autonome)

## 1. État réel

**Déployé en production (SHA `a39450f`) — en attente de recette.**

## 2. Résultat et changements

### Ce que voit le joueur

- **Barre du haut** : 5 compteurs au lieu de 6. « Pioche » et « Dégâts » sont réunis dans **une
  seule zone** : `PIOCHE — Nv.4 · 6,05✨` (niveau en or, dégâts en rouge, ✨ si un objet de
  collection y contribue, `1 🪫` si la pioche est émoussée). Une seule ligne sur un téléphone de
  390 px ; à 320 px la barre passe en 3 + 2 avec la pioche sur deux colonnes. Chaque compteur est un
  bouton (zone ≥ 44 px, nom accessible = libellé + valeur, focus clavier visible).
- **Fiche Pioche** (toucher la pioche) :
  - niveau actuel et maximum — libellé fidèle « Niveau actuel (repart à 1 à chaque saison) »
    (vérifié : `_applySeasonReset` remet `pickaxeLevel` à 1, les reliques restent) ;
  - dégâts de base du niveau (niveau **effectif** : si l'admin suspend l'effet #69, « effet suspendu »
    et dégâts du niveau 1) ;
  - reliques à fragments (bonus permanent) avec le détail de chaque relique et son niveau ;
  - « Dégâts de la pioche » = `GameState.damage` ;
  - bonus des objets de collection : ✨ souvenirs (#81) et 🏆 trophées (#100) **actifs contre le bloc
    actuel**, regroupés en une ligne chacun avec un dépliage « Voir le détail (n) » (état actif /
    inactif / prochain créneau de chaque bonus) ; nombre de bonus conditionnels qui ne s'appliquent
    pas maintenant (autre famille de bloc / autre jour) ; plafond « calculé / appliqué » affiché
    seulement s'il mord (aujourd'hui aucun plafond de cumul n'est actif) ;
  - **« Dégâts du prochain coup sur « <bloc> » »** = exactement la valeur passée au coup
    (`MicroBonus.clickDamage`, même appel que `onBlockHit`) ; pioche émoussée → 1, avec la valeur
    normale rappelée ;
  - réserve de la pioche à charges (#71) si elle est active : charges / maximum, recharge, temps avant
    le retour de la puissance ou avant la réserve pleine, pioche économe (distinguée des dégâts) ;
  - autres effets à part : résistance des blocs (relique), Auto-Dig (dégâts/s sans les bonus d'objets).
  - Bouton « Ouvrir les Améliorations » (la fiche n'est pas une boutique).
- **Fiche Pièces** (toucher les pièces) : solde réel (entier), pièces gagnées en minant (cumul),
  formule en une phrase, multiplicateurs actifs réels — Sac (niveau), Reliques, réglage de la saison
  (affiché seulement s'il ≠ ×1), boost temporaire **avec durée restante** — et multiplicateur total ;
  bonus « % de pièces » des souvenirs / trophées regroupés + dépliage, explication du crédit en
  pièces entières et **réserve fractionnaire** en attente ; **exemple chiffré sur le bloc actuel**
  identique au calcul de la destruction (`ceil(base × multiplicateurs)` + pièces entières de la
  réserve), réserve après ce bloc ; coffre → « tirage au sort, sans ce calcul ». Rappel : les pièces
  repartent à 0 à chaque saison.
- **Fiches simples** Gemmes (solde, blocs de gemme minés, origine/usage), Profondeur (actuelle, record
  de la saison, effet de la profondeur), Fragments (solde, usage, origine, reliques possédées avec leur
  effet, bouton « Voir les reliques » → onglet Collection).
- Valeurs à 2 décimales au plus ; un effet réel < 0,01 s'affiche « < 0,01 », jamais « 0 ».
- **Une seule fiche à la fois** ; fermeture ✕, Échap, clic extérieur, **bouton Retour du téléphone**
  (entrée d'historique) ; focus rendu au compteur ; jamais ouverte par-dessus une découverte de
  souvenir ou la vérification anti-bot ; ferme le Journal du minage ; « Quoi de neuf ? » (#102)
  attend déjà toute fenêtre modale ouverte. Fiche ouverte actualisée chaque seconde **sans requête
  réseau** (état local déjà synchronisé), détails dépliés et focus conservés.

### Fichiers

- `public/js/hudSheets.js` (nouveau) : modèles purs `pickaxeModel` / `coinsModel` (appellent les
  moteurs existants), rendu, fenêtre.
- `public/index.html` : barre du haut en boutons, fenêtre `#hud-modal`, script chargé avant `main.js`.
- `public/js/main.js` : initialisation (liens vers les onglets) et rafraîchissement depuis `renderStats`.
- `public/css/style.css` : compteurs-boutons, grille 5 colonnes (3 + 2 à ≤ 380 px), fiche.
- `public/js/i18n.js` (section `hud`, FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (IT).
- `server/content/changelog/2026-12-06-barre-du-haut-fiches.json` : entrée joueur (✨ nouveauté, minor).
- Tests : `test/hud-sheets-108.test.js`, `test/e2e/hud-sheets-108.e2e.js`,
  `test/e2e/ui-icons-67b.e2e.js` (5 compteurs au lieu de 6).

## 3. SHA, branche et procédure de test

- Branche : `feature/108-hud-fiches-pioche-pieces` — commit `458d8c6`
- **SHA sur `develop`** : `a39450f` (merge)
- Tests :
  - `node --test test/hud-sheets-108.test.js` — 9 cas : niveau 1 sans bonus ; pioche niv. 5 + relique
    + souvenir actif + souvenir conditionnel + trophée = `MicroBonus.clickDamage` (9,06) ; effet
    suspendu ; pioche émoussée / pleine ; pièces (sac 2, relique, boost ×2 avec durée, souvenir 0,5 %
    avec réserve 0,9) = crédit réel de la destruction ; coffre ; format « < 0,01 » ; rendu des 5 fiches
    en FR/EN/NL/ES sans clé manquante ni `NaN` ; structure de la barre (5 boutons, pioche + dégâts
    dans la même zone).
  - `DB_FILE=test-108.sqlite PORT=3101 node server/index.js` puis
    `DIG_E2E_BASE=http://127.0.0.1:3101 NODE_PATH=<playwright-core> node test/e2e/hud-sheets-108.e2e.js`
    — Chromium 1280×900, 390×844, 320×640 : **60/60 OK**.

## 4. Vérifications, limites, impact sur les données

- `npm test` complet : **1282/1282 réussis** sur le SHA exact `a39450f` (worktree de release, aucun nouveau passage nécessaire). Premier passage sur la branche : 1 échec (paramètre `{s}` interdit dans les textes NL par la recette #59), corrigé en `{sec}`.
- Contrôle du changelog joueur : 21 entrées valides. `npm run check` : aucune erreur de syntaxe.
- **Aucune donnée joueur touchée** : aucun changement serveur, aucune migration, aucun moteur
  modifié (soldes, coûts, barèmes, plafonds, drops identiques). Anti-bot / classement #73 : code non
  modifié ; l'e2e vérifie qu'un coup passe normalement une fois la fiche fermée.
- Limites :
  - le dépliage des souvenirs décrit chaque **effet** (valeur, cible, calendrier, état) mais pas le
    nom de l'objet : la liste des bonus reçue du serveur ne contient que l'identifiant ; le détail
    nommé reste dans Collection → Événements ;
  - badges #38 : aucun bonus n'existe aujourd'hui (décision du propriétaire en attente) → rien
    d'affiché ; aucun boost temporaire de **dégâts** n'existe dans le moteur (le boost ×2 ne touche
    que les pièces) → aucune ligne inventée ;
  - « Profondeur » : le texte reste générique (blocs plus résistants et plus rémunérateurs plus bas),
    sans chiffres ;
  - IT : traduit par l'IA de session, relu, comme le reste du pilote italien.

## 5. Déploiement

- **SHA déployé : `a39450f`** (précédent : `fe8d629`), `main` avancé en avance rapide, `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261206-065543-pre-deploy-a39450f.sqlite`.
- Copie de la base de production démarrée sur la release (port 3122, `NODE_ENV=production`) : `/health` ok,
  `/api/version` = `1.0.0+a39450f`, empreintes (lignes + hachage) de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; copie supprimée.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `1.0.0+a39450f`, `hudSheets.js` servi ;
  journal `dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde.
- Essai Chromium en lecture seule sur la production (invité, 1280×900 et 390×844) : 5 compteurs
  `PIÈCES | GEMMES | PROF. | PIOCHE Nv.1 · 1 | FRAGS`, fiches Pioche et Pièces ouvertes/fermées, 0 erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep fe8d629` + `sudo systemctl restart dig`
  (aucune migration, aucun `npm ci` nécessaire).
- Changelog joueur : `2026-12-06-barre-du-haut-fiches` publié automatiquement après 10 min de service.

### Test fonctionnel à faire par le propriétaire (téléphone puis PC, ~3 min)

1. Ouvrir le jeu : en haut, 5 compteurs ; la case **PIOCHE** affiche « Nv.X · Y » (plus de case
   « Dégâts » séparée).
2. Toucher **PIOCHE** : la fiche montre le niveau, les dégâts de base, tes reliques, tes souvenirs /
   trophées, et « Dégâts du prochain coup sur « <bloc> » » = le nombre affiché en haut (et le « −N »
   qui s'affiche en tapant). Déplier « Voir le détail ». Fermer avec ✕, puis rouvrir et fermer avec
   le **bouton Retour** du téléphone (le jeu ne doit pas se fermer).
3. Toucher **PIÈCES** : solde, multiplicateurs (Sac, Reliques…), bonus des objets en %, réserve, et
   l'exemple « Pièces créditées maintenant » = la récompense affichée sous le bloc (+1 si la réserve
   dépasse une pièce). Casser le bloc : le gain doit correspondre.
4. Toucher Gemmes / Prof. / Frags : petites fiches explicatives ; « Voir les reliques » ouvre la
   Collection.
5. Résultat attendu : rien ne bloque le minage une fois la fiche fermée, une seule fiche à la fois.

Classement : **Après lancement** (confort / compréhension, P1 expérience joueur) — ne bloque pas le MVP.

## 6. Choix techniques faits seul

- Modèles calculés **à partir des moteurs existants** (`GameState.damage`, `MicroBonus.clickDamage /
  coinsPct / total`, `PickaxeCharges`, `Upgrades.getRewardMultiplier`) plutôt qu'une nouvelle
  formule ; la décomposition est testée contre le total du moteur.
- Pas d'API serveur nouvelle : la fiche privée lit l'état local du joueur connecté (déjà synchronisé,
  bonus rechargés toutes les 10 min et après chaque découverte) ; aucune confusion possible avec la
  fiche publique #107.
- Contribution des souvenirs comptée **contre le bloc actuel** (les bonus sont ciblés par famille).
- Libellé « Niveau actuel (repart à 1 à chaque saison) » vérifié dans le code de remise à zéro.
- Le petit symbole de skin (✨/💠, achats simulés désactivés) reste à côté du niveau, comme avant.
- Liens des fiches : vers Améliorations (pioche, pièces, gemmes) et Collection (reliques) ; pas de
  bouton d'achat dans la fiche.

## 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 8. Restant à réaliser

- (Après lancement, si souhaité) nommer chaque souvenir dans le dépliage : il faudrait que
  `/api/me/souvenir-bonuses` renvoie le nom de l'objet ; aujourd'hui le détail nommé est dans
  Collection → Événements.
- Si des bonus de badges (#38) ou des boosts de dégâts sont un jour activés, ajouter leur ligne dans
  la fiche Pioche (le modèle a la place prévue).

---

## Suite du 06/12/2026 (après-midi) — recette du propriétaire : fiche « Ta pioche » sur Android

Ticket : #108 — https://github.com/ReC82/Dig/issues/108 (commentaire du propriétaire du 06/12, 11:23).

### État réel

**Déployé en production (SHA `130e55b`) — en attente de recette.**

### Cause du bug « Auto-Dig lettre par lettre »

Chaque ligne de fiche était un flex `libellé | valeur` où la valeur ne pouvait pas rétrécir
(`flex-shrink: 0`) et le libellé pouvait se couper n'importe où (`overflow-wrap: anywhere`). La ligne
Auto-Dig mettait une PHRASE entière dans la colonne valeur (« À 6 dégâts par seconde, sans les bonus des
objets… ») : sur téléphone elle prenait toute la largeur et écrasait « Auto-Dig » à une lettre par ligne.

### Ce qui change en jeu

- **Correctif** : chaque ligne est une grille « libellé (colonne souple) | valeur courte » ; la valeur ne
  contient plus jamais de phrase (Auto-Dig = « 6 / s »). Les explications sont des aides **?** repliées,
  ouvertes au toucher (zone tactile 44 px).
- **En-tête fixe** (titre + ✕ 44 px) et contenu qui défile dedans ; bouton « Fermer » en bas ; Échap,
  clic extérieur et bouton Retour Android ferment toujours.
- **Synthèse en haut** : « ⛏ Niveau 15 / 15 — **23,01 dégâts contre « Pierre »** » + pastilles
  Base 15 · Reliques +8 · ✨ Collection +0,01 (valeurs du moteur `MicroBonus.clickDamage`, aucune addition inventée).
- **Sections** en cartes : ⚔️ Dégâts (niveau, base, reliques détaillées, dégâts de la pioche, bonus actifs,
  prochain coup) ; ✨ Bonus de collection (« Actifs contre « Pierre » : 1 sur 5 » + aide qui explique
  pourquoi les autres ne comptent pas maintenant) ; 🔋 Réserve et recharge (barre de progression,
  recharge, plein dans, pioche économe) ; Autres effets (résistance −10 %, 🤖 Auto-Dig 6 / s).
- **Liste des bonus nommée** : « Voir les 5 bonus » ouvre deux groupes « Actifs maintenant » puis
  « Pas actifs maintenant », chaque ligne avec l'icône et le **nom du souvenir possédé**, son événement,
  sa condition (« Terre seulement », « les jeudis ») et sa contribution. Rien n'est masqué ni plafonné
  (décision #81 respectée). Les souvenirs inconnus ne sont jamais décrits.
- Liens « Ouvrir les Améliorations » et « Ouvrir la Collection ». Fiche Pièces rangée de la même façon.

### Fichiers

`public/js/hudSheets.js`, `public/css/style.css`, `public/index.html`, `public/js/main.js` (charge les
noms), `public/js/i18n.js` + italien (`i18n/it.json`, `public/js/locales/it.js`),
`server/souvenirEffects.js` (`labelsFor` : noms/icônes des souvenirs **possédés**, lecture seule),
`server/index.js` (`GET /api/me/souvenir-bonuses` renvoie aussi `labels`), tests
`test/hud-sheets-108.test.js`, `test/souvenir-effects-81.test.js`, `test/e2e/hud-sheets-108.e2e.js`,
changelog `server/content/changelog/2026-12-06-fiche-pioche-lisible.json` (catégorie 🛠️ correction).
Aucun moteur (dégâts, pioche, réserve, reliques, prix), aucune sauvegarde, aucune table modifiés.

### SHA, branche, tests

- Branche `feature/108-hud-fiches-pioche-pieces` (`809f141`), **develop `130e55b`**.
- `npm test` 1304/1304 sur la branche et sur la release `130e55b`.
- Unitaires : fiche avec 0, 1, 5, 30 et 100 bonus, total = moteur, noms des seuls souvenirs possédés.
- e2e Chromium **160/160** à **320×640, 360×800, 390×844, 430×932, 1280×900** : état réaliste de la
  capture (Nv.15, relique +8, 5 souvenirs dont 1 actif, réserve 7 454 / 7 500, Auto-Dig 6/s, −10 %),
  aucune ligne écrasée (libellé < 60 px ou plus haut que large), aucun défilement horizontal, ✕ et fin
  de fiche atteignables, FR/NL/EN/ES, texte agrandi 130 % + 100 bonus, Échap/extérieur/Retour.
- Copie de la base de production : démarrage OK, empreintes des 6 tables identiques.

### Déploiement

- `main` avancé `4925d13 → 130e55b` ; sauvegarde vérifiée
  `~/backups/dig/dig-20261206-125009-pre-deploy-130e55b.sqlite`.
- Après : 2 domaines 200 + `1.0.0+130e55b`, journal sans erreur, `quick_check` ok, empreintes = sauvegarde ;
  essai navigateur en production (lecture seule, 360 et 1280) : fiche ouverte/fermée, 0 erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4925d13` + `sudo systemctl restart dig` (aucune donnée).

### Test à faire sur téléphone (2 gestes)

1. Touche **PIOCHE** en haut : la fiche commence par « Niveau 15 / 15 — 23,01 dégâts contre « Pierre » » ;
   descends jusqu'à **Autres effets** : « 🤖 Auto-Dig … 6 / s » tient sur une ligne, sans lettres empilées ;
   le ✕ reste visible en haut pendant le défilement.
2. Dans **Bonus de collection**, touche « Voir les 5 bonus » : tes souvenirs apparaissent **par leur nom**,
   rangés en « Actifs maintenant » puis « Pas actifs maintenant » avec leur condition (ex. « Terre
   seulement », « les jeudis »). Bouton Retour du téléphone : la fiche se ferme, le jeu reste.

Classement : **Après lancement** (lisibilité), le correctif d'affichage était le point P0 du lot.

### Choix faits seul

- Les noms des souvenirs viennent du serveur (types **possédés** seulement) plutôt que du catalogue
  public, pour ne rien révéler d'inconnu (règle de rareté publique du 05/12).
- Explications longues en aides « ? » repliées plutôt qu'en lignes, pour ne plus répéter le même texte.
- Les chiffres flottants du minage (« +4 💰 ») et le bandeau invité passent au-dessus de toutes les
  fenêtres du jeu, celle-ci comprise : comportement commun existant, non modifié ici (signalé).

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### Restant

- (Après lancement) Les chiffres flottants du minage s'affichent par-dessus toutes les fenêtres ouvertes ;
  à traiter globalement si gênant (hors périmètre de ce ticket).
