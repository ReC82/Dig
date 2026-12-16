# Ticket #126 — Duels PvP quotidiens 1/2/3 minutes — comptage local, fragments et annonce Bientôt

Lien : https://github.com/ReC82/Dig/issues/126 · Session DIGORCH du 08/12/2026 (soir), mises à jour du 09/12 et du 16/12 (GO public).

## Mise à jour du 16/12/2026 (19 h 30) — GO PUBLIC du propriétaire : duels ouverts à tous les joueurs inscrits

### 1. État réel
- **Déployé en production (`1888678`) et ACTIVÉ pour tous les joueurs inscrits — en attente de ta recette.**
- `pvp_mode` = `on` en base de production depuis le 16/12/2026 19:30 (Bruxelles), note « GO public du propriétaire du 16/12/2026 (#126) » journalisée dans `pvp_log`. Décision consignée une seule fois : `admin_config_decisions` `issue126-public-pvp-2026-12-16` → `{"mode":"off → on","soon":"annonce 59 archivée"}`.
- L'annonce 🔜 Bientôt « Duels PvP » est archivée (restaurable dans 📰 Actualités) : la nouveauté du changelog joueur prend le relais.
- Invités : toujours exclus (401). Aucun changement VIP, aucune règle modifiée. Aucun GO commercial.
- Classement : **Après lancement** (P1, ouvert en priorité avec #132 à ta demande).

### 2. Ce qui a changé (commit `7e971ba`, fusion develop `1888678`)
- `server/pvpDuels.js` : `OWNER_DECISIONS` + `applyOwnerDecisions()` (même modèle que #132) — passe `pvp_mode` à `on` avec « GO » + note, archive l'annonce Bientôt, une seule fois. **Un OFF fait ensuite dans le panel n'est jamais écrasé** (ni par un redémarrage, ni par un nouveau déploiement).
- `server/index.js` : appel au démarrage, après les décisions Bientôt (hors tests ; `DIG_PVP_DECISIONS=0` le désactive).
- `test/pvp-public-decision-126.test.js` : on une fois, Bientôt archivée, barème 60/120/180 s → 1/2/3 🔮, 6/jour inchangé, invité exclu, OFF d'urgence respecté.
- Changelog joueur : `server/content/changelog/2026-12-16-duels-pvp.json` (feature, major, inscrits, lien écran de minage, FR/EN/NL/ES).

Règles inchangées (validées) : 1/2/3 min au choix, chaque durée une fois par jour pour tous, cycle infini de blocs identique pour les deux joueurs, 1/2/3 fragments au gagnant, 6 au plus par jour, popup de présentation unique, 100 blocs manuels validés pour participer, défi sans adversaire = aucun gain après 24 h.

### 3. Vérifications
- **Tests locaux** : PvP 21/21 ; `HOME=$(mktemp -d) npm test` 1483/1483 sur la branche ET sur le SHA exact de la release `1888678`. `check-player-changelog` : 41 entrées valides.
- **GitHub Actions** : branche `7e971ba` success https://github.com/ReC82/Dig/actions/runs/49865856648 ; develop `1888678` success https://github.com/ReC82/Dig/actions/runs/49865979155 ; main `1888678` : https://github.com/ReC82/Dig/actions/runs/49872551212 (voir commentaire GitHub pour la conclusion).
- **Copie de production (port 3122, NODE_ENV=production)** : empreintes identiques avant/après démarrage ; décision appliquée au démarrage (`off → on`, annonce 59 archivée). Puis, **sur la copie uniquement**, deux comptes de test :
  - nouveau compte : état visible, défi refusé (`not_eligible`, 100 blocs manuels requis) ;
  - après 120 blocs manuels inscrits dans la copie : **duel asynchrone réel de 1 min** (90 – 70) — défi caché tant que la manche du créateur n'est pas jouée, même arène pour l'adversaire, score du créateur caché, 1 min rejouée le même jour refusée, perdant 0 🔮 ;
  - **second duel réel de 2 min** (200 – 150) : le vrai client du jeu a versé les 2 🔮 dans la vraie sauvegarde (0 → 2), manches `delivered`, aucun double crédit.
  - **Navigateur** PC 1280×900 et mobile 390×844 : bouton ⚔️ Duels visible à gauche du nom du bloc, popup ouverte (manches du jour 1/3, 1 min barrée, défis 2 min/3 min, historique « Victoire 90 – 70 · +1 🔮 »), aucune erreur JavaScript.
- **Production** : `/api/version` = `1.0.0+1888678` sur dig.lodygames.com et dig.lodylands.com (200) ; `pragma quick_check` ok ; journal sans erreur ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** à la sauvegarde pré-déploiement ; `/api/pvp/state` sans session = 401 (ouvert ; c'était 404 avant).
- Non fait : aucun duel joué en production (aucun compte de test créé en production — c'est ta recette).

### 4. Observations (non corrigées, hors périmètre)
- Le toast « Duel gagné contre X : +1 🔮 » d'un ancien duel réapparaît dans un nouveau navigateur (mémoire des notifications par navigateur) ; **aucun recrédit** (vérifié en base). Cosmétique, Après lancement.
- Un compte qui n'a encore aucune sauvegarde reçoit « Sauvegarde introuvable : joue quelques blocs » à la récupération ; le fragment reste en attente (non perdu). Ne concerne pas un joueur réel (100 blocs requis).

### 5. Déploiement
- SHA déployé : `1888678` (depuis `f19f067`). Sauvegarde vérifiée : `~/backups/dig/dig-20261216-193006-pre-deploy-1888678.sqlite`.
- **Retour arrière** : OFF immédiat dans le panel (🧪 Avant-premières / ⚔️ PvP → mode `off`) : routes 404, bouton caché, rien n'est réactivé au redémarrage. Code : `git -C /home/ubuntu/Dig reset --keep f19f067` + redémarrage (le réglage `pvp_mode=on` resterait en base mais l'ancien code le lit aussi : passer d'abord par OFF).

### 6. Test fonctionnel à faire en jeu (toi)
1. Avec un compte ayant ≥ 100 blocs manuels : écran Dig → bouton **⚔️ Duels** à gauche du nom du bloc → popup de présentation (une seule fois) → choisir **1 min** → jouer → le défi apparaît « En attente d'un adversaire ».
2. Avec un 2e compte (autre navigateur, plus tard) : ⚔️ Duels → « Défis à relever » → **Relever** → même suite de blocs, score de l'autre caché → jouer.
3. Attendu : résultat visible des deux côtés ; le gagnant reçoit **+1 🔮** une seule fois (compteur FRAGS) ; la durée 1 min est barrée jusqu'à minuit pour les deux ; 2 min et 3 min restent disponibles.
4. Surveillance : panel admin ⚔️ PvP (duels récents, journal, fragments du jour) ; défis expirés sans adversaire = 0 🔮.

### 7. Choix techniques faits seul
- Activation par décision écrite appliquée une fois au démarrage (modèle #132, #68) plutôt qu'une écriture manuelle en base : traçable, testée, et ne réactive jamais un OFF d'urgence.
- Le GO remplace explicitement le pilote : le passage se fait depuis n'importe quel mode non `on` (en production c'était `off`, aucun réglage `pvp_*`).

### 8. Décisions demandées au propriétaire
Aucune décision utilisateur nécessaire. (Clôture après ta recette.)

### 9. Reste à faire
- Ta recette en jeu ; surveillance fraude / attribution unique / défis sans adversaire dans le panel.
- Proposé (Après lancement) : ne pas réafficher les toasts de duels déjà vus dans un nouveau navigateur.

## Mise à jour du 09/12/2026 (19 h) — GO du propriétaire : arbitrages appliqués, fusion et mise en production drapeau OFF

### 1. État réel
- **Déployé en production (`57e4159`) avec le drapeau serveur `pvp_mode` = OFF — en attente de ta recette privée en mode pilote.**
- Personne ne voit les duels : aucun bouton, aucune popup ; les routes joueur répondent 404 (401 sans session). Aucun réglage `pvp_*` n'existe en base (OFF = défaut du code) ; 0 duel en base.
- **Je n'ai PAS activé le pilote** (ta consigne). Aucune récompense distribuée. Aucun changement VIP.
- Classement : **Après lancement** (P1). Les P0 restent prioritaires.

### 2. Arbitrages appliqués (ton GO du 09/12, 17:26)
| Sujet | Avant | Maintenant |
|---|---|---|
| Durée | Ordre imposé 60 → 120 → 180 s | **Au choix** : le joueur lance un défi de 1, 2 ou 3 min |
| Quota | 3 manches dans l'ordre | **Chaque durée une fois par jour** (clé joueur/jour/palier) → **3 combats au plus**, pour tous |
| Adversaire | Même palier « suivant » | Tout joueur qui **n'a pas encore joué cette durée aujourd'hui** ; il joue **la même durée** et la même arène |
| Défi sans adversaire (24 h) | Rien | Rien (confirmé) |
| Fenêtres | 24 h ouverture, 2 h envoi | Inchangé (confirmé) |
| Gains ordinaires dans l'arène | Aucun | Aucun (confirmé) |
| Éligibilité | 100 blocs manuels, ≥ 1 tap/s | Inchangé (confirmé), aussi pour publier un défi |
- Barème inchangé : 1/2/3 🔮 au gagnant, 6 🔮 par jour au plus, crédit unique.
- Écran : « ⚔️ Duels » affiche un bouton par durée pas encore jouée (« Lancer un défi de 1 min · 1 🔮 », etc.) ; la liste « Défis à relever » montre tous les défis des durées encore libres. Règles et textes mis à jour en FR/EN/NL/ES.
- API : `POST /api/pvp/challenges` accepte `{ tier }` (0/1/2) ou `{ durationS }` ; durée inconnue → 400 `bad_tier` ; durée déjà jouée → 409 `tier_done` ; 3 durées jouées → 409 `quota`.
- Version des règles : `v4-choix-2026-12-09` (figée dans chaque défi).
- Fichiers : `server/pvpDuels.js`, `server/pvpRoutes.js`, `public/js/pvp.js`, `public/css/pvp.css`, `public/admin/index.html`, `public/admin/pvp-admin.js`, tests.

### 3. Suite de blocs déterministe infinie — confirmée et testée
- Cycle de 64 blocs tiré une fois de la graine du défi, répété sans fin (bloc *i* = bloc *i mod 64*), **identique pour les deux joueurs** (même configuration stockée dans le défi), sans appel réseau par bloc.
- Tests explicites : fin de cycle (dernier PV du dernier bloc → retour au 1er bloc) ; minage tap par tap jusqu'à 25 taps/s × 180 s (plusieurs fins de cycle), identique au rejeu serveur ; manche de 180 s à ~22,7 taps/s validée pour les deux joueurs au-delà de 2 cycles ; parité écran/serveur aux fins de cycle ; nouveau test « durée au choix » vérifiant que l'adversaire reçoit la même graine.

### 4. Tests
- Tests PvP : **19/19** (nouveau : durée au choix, palier déjà joué, 3 combats au plus, durée inconnue refusée en module et en HTTP).
- Suite complète sans fichier de clé IA (`HOME=$(mktemp -d) npm test`) : **1452/1452** sur la branche, puis **1452/1452 sur le SHA exact de la release `57e4159`**.
- Navigateur (Chromium, serveur de test port 3126, base jetable supprimée) : PC 1280×900 et mobile 390×844 en mode pilote → popup de lancement → 3 boutons de durée → « 2 min » lance une manche de 2:00 sur les vrais blocs ; le palier 2 min passe « joué ».
- Copie de la base de production : démarrage `57e4159` OK, `/health` OK, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ; seules les tables `pvp_*` sont ajoutées (vides). Copie supprimée.
- GitHub Actions : voir §6.

### 5. Déploiement
- `main` avancé `56b8ad0` → `57e4159` (avance rapide), `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261209-191351-pre-deploy-57e4159.sqlite`.
- Après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+57e4159` ; journal du service sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde ; `/api/pvp/state` → 401 sans session, `/api/admin/pvp` → 401 sans jeton.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 56b8ad0` + redémarrage ; les tables `pvp_*` ajoutées sont inertes pour l'ancienne version.

### 6. GitHub Actions
- Branche `023203d` (même arbre que `57e4159`) : push **success** https://github.com/ReC82/Dig/actions/runs/48368160728 · pull_request **success** https://github.com/ReC82/Dig/actions/runs/48368182085.
- `develop` `57e4159` (push) : 1er passage **cancelled** (aucun échec de test : annulé par la concurrence des runs lancés au même moment), relancé une fois sans changement → **success** https://github.com/ReC82/Dig/actions/runs/48368179048.

### 7. Procédure admin — recette privée (deux comptes choisis par toi)
1. Panel → **⛏ Jeu & progression → ⚔ Duels PvP** (ou `#pvp`). Vérifie « Mode : OFF ».
2. Mode **🧪 Pilote** ; « Comptes pilotes » = tes deux pseudos exacts, séparés par une virgule ; note (ex. « recette #126 ») → **Appliquer le mode**. Seuls ces deux comptes voient le bouton ⚔️ et la popup (une fois par compte) ; pour tous les autres l'API reste fermée (404).
3. *(Facultatif pour une recette plus rapide)* « Durées (s) » = `20,40,60` → Enregistrer. Ne s'applique qu'aux **nouveaux** défis ; remets `60,120,180` après.
4. Les deux comptes doivent avoir **100 blocs cassés à la main** (sinon « Casse d'abord 100 blocs… ») ; tu peux baisser « Blocs manuels validés requis » le temps de la recette.
5. À la fin : remets le mode **⛔ OFF** (le bouton disparaît au rafraîchissement suivant). « Actif pour tous » exige de taper **GO** + une note : à ne faire qu'après ta validation de la recette.

### 8. Test fonctionnel à faire (≈ 15 min, pas besoin d'être connectés en même temps)
1. Compte A (PC, Ctrl+F5) : la popup « ⚔️ Les duels PvP sont arrivés ! » s'affiche **une fois** → « Voir les défis ». Attendu : 3 boutons « Lancer un défi de 1 / 2 / 3 min ».
2. A choisit **3 min** → mine 3 minutes (le cycle de blocs ne s'épuise jamais, même en tapant très vite) → « Ton défi est ouvert ». Le bouton 3 min a disparu ; 1 et 2 min restent. Ferme le jeu.
3. Compte B (téléphone) : « Défis à relever » montre le défi de A (3 min · 3 🔮), sans score → « Relever » → manche de 3 min, mêmes blocs que A (tu peux couper le réseau pendant la manche, puis le rallumer).
4. Résultat chez B ; au retour de A, notification du résultat. Le gagnant reçoit **+3 🔮** une seule fois (HUD Frags).
5. Refaites 1 min et 2 min dans l'ordre de votre choix. Attendu : après 3 durées, plus aucun bouton « Lancer » (« Tes 3 manches du jour sont jouées »), 6 🔮 au plus par jour.
6. Panel : chaque duel apparaît avec graine, scores, blocs, drapeaux et fragments ; remets **OFF**.

### 9. Données de test : isolation et limites (à lire avant la recette)
- Les duels sont stockés dans des tables séparées (`pvp_matches`, `pvp_rounds`, `pvp_quota`, `pvp_intro`, `pvp_log`). L'arène ne touche **ni** pièces, XP, profondeur, objets, missions, classement, pioche.
- **Seul effet réel : les fragments du gagnant** (≤ 6 🔮 par compte et par jour) sont ajoutés à la sauvegarde réelle du compte pilote quand il revient en jeu. C'est la récompense autorisée de la recette ; elle est tracée (`pvp_log`, journal du joueur `pvp_fragments_delivered`).
- **Pas de bouton de remise à zéro** des duels : le journal `pvp_log` est en ajout seul (anti-triche), et je n'ai pas ajouté de suppression de données. Le quota se renouvelle à minuit (Bruxelles) ; pour rejouer le même jour, il faut un autre compte pilote.
- Si tu remets OFF avec des fragments gagnés pas encore versés, ils restent en attente (non versés) jusqu'à une réouverture.
- La réinitialisation de joueur existante (#75) ne touche pas les tables `pvp_*`.

### 10. Choix techniques faits seul
- Sans durée précisée, l'API prend la première durée pas encore jouée (compatibilité) ; l'écran envoie toujours la durée choisie.
- Liste « Défis à relever » : jusqu'à 20 défis, plus anciens d'abord, toutes durées encore libres confondues.
- Changelog joueur : aucune entrée (fonction invisible, drapeau OFF). Elle sera faite à l'ouverture publique (annonce Bientôt → « Livré »).

### 11. Décisions demandées
- Aucune nouvelle décision avant la recette. Après ta recette : GO (ou non) pour « Actif pour tous ».

### 12. Reste à réaliser
- Ta recette pilote (§8), puis ton GO avant toute ouverture publique ; changelog joueur à ce moment-là.

## Mise à jour du 09/12/2026 (soir) — suite de blocs sans épuisement (ton complément du 09/12, 16:19)

### État réel
- **Développé et testé sur `feature/126-duels-pvp` (PR #127). Toujours NON intégré dans `develop` et NON déployé** : tu as redit « aucun GO production ».
- Production inchangée par cette session ; aucune donnée joueur touchée.
- Classement : **Après lancement** (P1).

### Ce qui change
- **L'arène est désormais un cycle déterministe de 64 blocs, répété indéfiniment.**
  - Il est tiré une seule fois de la graine du défi, au lancement par le serveur, et stocké dans le défi.
  - Le bloc n° *i* est toujours le bloc *i mod 64* du cycle : après le 64e bloc, le 1er revient, avec les mêmes PV.
  - La suite ne peut donc **jamais s'épuiser**, quelle que soit la durée (60, 120 ou 180 s) et la cadence.
  - Avant, la liste était finie (dimensionnée pour 25 taps/s) : à son bout, l'écran n'avait plus de bloc et le serveur renvoyait « 0 PV ».
- **Strictement identique pour les deux joueurs** : c'est la même configuration immuable, servie telle quelle au créateur puis à l'adversaire.
- **Aucun appel réseau par bloc** : l'écran calcule le bloc suivant à partir de cette configuration. Les icônes sont celles du catalogue existant (`IconLibrary`).
- **Rejeu serveur** : il saute les cycles complets d'un coup, son coût ne dépend donc pas de la cadence. Il applique exactement la même règle que l'écran du joueur.
- La version de l'arène passe à `v3-cycle-2026-12-09`, avec le champ `cycle: true`. Aucun défi n'existe en production (code non déployé), il n'y a donc **aucune migration**.
- Fichiers : `server/pvpDuels.js` (`buildArena`, `arenaBlock`, `replay`), `public/js/pvp.js` (`blockAt`, `replay`, bloc courant et bloc suivant), tests.

### Tests ajoutés
- **Fin de cycle** : sur le dernier PV du dernier bloc, puis retour au 1er bloc avec tous ses PV ; et un rejeu après 3 cycles complets + 1 bloc.
  - Le cycle a la même longueur pour 60/120/180 s ; une même graine donne une configuration identique.
- **Minage tap par tap**, avec la même logique que l'écran, jusqu'à la cadence maximale admise sur 180 s (25 taps/s, soit 4 505 taps, **plusieurs** fins de cycle franchies). Le résultat est identique au rejeu du serveur à chaque passage de bloc.
- **Cadence élevée de bout en bout** : manche de 180 s à environ 22,7 taps/s, avec les limites de cadence relevées à 25/30.
  - Les deux manches sont validées sans drapeau, chacune au-delà de 2 cycles complets, sur la même suite.
  - Le serveur trouve les mêmes blocs cassés que le client, puis il désigne le gagnant.
- **Écran du joueur et serveur** : leurs rejeux sont identiques aux fins de cycle (cycle − 1, cycle, cycle + 1, 2 cycles, 3 cycles + 5, 4 505 taps).
- Tests PvP : **18/18** (16 + 2 nouveaux). Suite complète sans fichier de clé IA (`HOME=$(mktemp -d) npm test`) : **1451/1451**. GitHub Actions sur `d61c538` (push) : **success au 2e passage** — https://github.com/ReC82/Dig/actions/runs/48360291295.
  - Le 1er passage avait échoué sur `test/ranking-depth.test.js` (« HTTP : POST maxDepth=1e9… », réponse 401 au lieu de 200 sur une sauvegarde juste après l'inscription). Ce test ne concerne pas le PvP et n'est pas touché par ce changement ; il passe en local. Je l'ai relancé une seule fois, sans rien modifier, et il est passé.
  - C'est donc probablement un test instable sur le runner GitHub, plus lent. Je le signale comme suite possible, hors du périmètre de ce ticket.
  - Aucun run `pull_request` n'a été déclenché pour ce SHA.
- Non fait : nouveau passage navigateur. Le changement d'écran se limite au calcul du bloc suivant (`blockAt`), qui est couvert par le test de parité avec le serveur.

### Décisions demandées
Inchangées (section suivante, §E, questions 1 à 6). Aucune nouvelle question.

## Mise à jour du 09/12/2026 — duels ASYNCHRONES (suite à ta rectification du 09/12)

> Cette section remplace la description du duel simultané (§2.3, §5 « Recette du PvP », §8) : défi, « prêt » commun et compte à rebours commun **n'existent plus**. Le reste (annonce en production, §2.1–2.2) est inchangé.

### A. État réel
- **Duels PvP asynchrones : développés et testés sur la branche `feature/126-duels-pvp` (PR brouillon #127, SHA `fbf9489` + ce rapport). NON intégrés dans `develop`, NON déployés.** Ta consigne : aucune fusion ni mise en ligne avant ton GO explicite. Le drapeau reste OFF par défaut, routes joueur comprises (404).
- Annonce 🔜 Bientôt : toujours en production depuis `128a7a0`, sans changement.
- Production : inchangée par cette session (aucun déploiement, aucune donnée joueur touchée).
- Classement : **Après lancement** (P1). Tes P0 restent prioritaires.

### B. Ce que fait maintenant la branche (comportement visible)
Exemple : Alice joue à 10 h, puis quitte le jeu ; Bob relève son défi à 15 h ; ils ne sont jamais connectés en même temps.

1. **Lancer un défi** (⚔️ Duels → « Lancer un défi de 1 min ») :
   - le serveur réserve tout de suite la manche du jour d'Alice (palier 1 : 60 s, 1 🔮) ;
   - il fige une **configuration commune immuable** : la même suite de blocs du jeu (vraies icônes low poly du catalogue), les mêmes PV, une pioche standard de 1 dégât par tap ;
   - il n'y a ni aléa, ni critique, ni bonus (pioche, VIP, reliques, collections), ni Auto-Dig, ni consommation de la réserve de pioche.
2. **Manche d'Alice**, entièrement locale :
   - compte à rebours de 3 s **sur son appareil**, puis 60 s de vrai minage : le bloc perd des PV, se casse, et le suivant arrive ;
   - **aucun appel réseau pendant la manche** ; la connexion ne sert qu'à recevoir le défi et à envoyer le résultat ;
   - le journal des taps est enregistré dans le navigateur (IndexedDB) ;
   - un rechargement ou une mise en arrière-plan **ne rendent pas de temps** : le temps écoulé est mémorisé et ne recule jamais ;
   - hors ligne, le résultat part tout seul au retour du réseau, jusqu'à **2 h** après le lancement.
3. **Envoi de la manche d'Alice.** Le serveur recompte tout lui-même : taps, cadence, rafale, régularité, puis **rejeu déterministe des blocs cassés et des PV restants**. Ensuite :
   - au moins 1 tap/s : le défi est **publié** pour **24 h** ;
   - sinon, il n'est pas publié (pour qu'un complice ne puisse pas gagner sans effort) et n'apporte rien.
4. **Bob relève le défi** (liste « Défis à relever », uniquement à son palier du jour) :
   - l'acceptation est atomique : un seul adversaire possible ;
   - la manche de Bob est réservée à ce moment-là ;
   - il reçoit **exactement la même arène** et ne voit **jamais le score d'Alice** avant d'avoir envoyé sa propre manche.
5. **Résultat** quand Bob envoie sa manche :
   - le plus grand nombre de taps valides gagne : 1/2/3 🔮 au gagnant, 6 🔮 par jour au plus, versés **une seule fois** dans la sauvegarde ;
   - égalité : manche comptée, sans récompense ;
   - Bob n'envoie rien dans les 2 h : Alice gagne (si elle a fait au moins 1 tap/s) ;
   - personne ne relève le défi en 24 h : défi fermé, « sans adversaire », sans gain ni perte.
6. **Retour d'Alice.** Une notification « Duel contre Bob : Victoire / Défaite » s'affiche une fois, et ses fragments sont versés automatiquement.
7. **Popup de lancement** « ⚔️ Les duels PvP sont arrivés ! » (FR/EN/NL/ES, tutoiement) :
   - elle s'affiche **une seule fois par compte**, et seulement si le PvP est ouvert à ce compte (pilote ou actif) ;
   - sa fermeture est mémorisée côté serveur, et le bouton « Voir les défis » ouvre la liste.
8. **L'arène ne rapporte rien d'autre** que les fragments du gagnant : ni pièces, ni XP, ni profondeur, ni objets, ni mission, ni progression du classement. C'est ma proposition « absence de gains ordinaires » ; elle est appliquée.
9. **Panel ⚔ Duels PvP** :
   - état des manches et défis (manche du créateur / défi ouvert / manche de l'adversaire / terminé / fermé, avec la raison) ;
   - pour chaque duel : graine de l'arène, score, blocs cassés et drapeaux de chaque manche, ainsi que le jour compté pour chaque joueur ;
   - nombre de comptes qui ont vu la popup ;
   - nouveau réglage « Défi ouvert pendant (h) » (1–72, 24 par défaut) ;
   - garde « GO + note » inchangée.

### C. Arbitrages documentés (à valider avant activation)
| Sujet | Règle appliquée | Pourquoi |
|---|---|---|
| Quota | Réservé au **lancement** (créateur) et à l'**acceptation** (adversaire) ; clé (joueur, jour, palier) | Une manche réservée ne peut pas être rejouée ni contournée par le reset |
| Jour compté | Celui de **chaque joueur** à sa réservation (Europe/Brussels) | Un défi lancé à 23 h 30 et relevé le lendemain compte la veille pour Alice et le jour même pour Bob ; plafond 6 🔮 par joueur et par jour |
| Appariement | **Même palier** que le prochain du joueur (ordre 60 → 120 → 180 s, ta règle) | Barème et récompense identiques pour les deux |
| Une manche à la fois | Impossible de lancer ou relever un défi tant qu'une manche n'est pas envoyée | Pas de manches parallèles |
| Expiration défi ouvert | 24 h (réglable 1–72 h) ; fermé « sans adversaire », sans récompense | Assez long pour un petit groupe ; aucun gain en solo |
| Envoi d'une manche | Au plus 2 h après la réservation (hors ligne compris) | Couvre une coupure réseau sans laisser un défi bloqué des jours |
| Créateur < 1 tap/s ou journal refusé | Défi non publié | Empêche « je fais 0, mon complice gagne » |

**Appariement avec ~5 joueurs (point faible à surveiller).** Un défi de palier 2 (180 s) ne trouve preneur qu'auprès d'un joueur qui joue sa **3e** manche du jour. Avec 5 joueurs, cela peut laisser des défis sans adversaire, surtout en fin de journée et aux paliers 2–3. Le panel affiche « fermé (sans adversaire) » pour mesurer ce cas pendant le pilote. Si c'est fréquent, l'option B (question 2) règle le problème sans changer les récompenses.

### D. Tests (09/12)
- `test/pvp-duels-126.test.js` : 14 tests, réécrits pour le mode asynchrone. Ils couvrent :
  - deux joueurs jamais connectés en même temps (acceptation 5 h plus tard) ;
  - le score du créateur caché à l'adversaire, une configuration identique pour les deux, le rejeu déterministe ;
  - la triche sur les blocs refusée (`replay_mismatch`), le score falsifié ignoré, l'autoclicker régulier refusé ;
  - une manche envoyée hors ligne 50 min plus tard, un renvoi idempotent, un envoi trop tôt ou trop tard ;
  - le créateur absent, l'adversaire absent, l'égalité, un créateur sous le minimum, l'expiration à 24 h ;
  - les 3 paliers 60/120/180 s et 1/2/3 🔮, le plafond, le reset à minuit Bruxelles, un défi d'hier relevé aujourd'hui ;
  - le crédit unique, l'anti-bot, l'éligibilité, la popup unique, le journal en ajout seul.
- `test/pvp-http-126.test.js` : routes réelles. Il vérifie :
  - OFF = 404 partout ; un compte non pilote ne voit rien ;
  - Alice joue puis **se déconnecte** avant que Bob arrive ; Bob ne voit aucun score et reçoit la même arène ;
  - Alice revient et trouve sa victoire, 1 🔮 versé une seule fois ;
  - côté interface : 4 langues complètes, popup présente, rejeu du client **identique** à celui du serveur.
- **Navigateur (Chromium, serveur de test port 3101, base de test supprimée ensuite)** :
  - PC 1280×900 (FR) : popup → défi → manche sur les vrais blocs (Grès, Terre meuble…) → rechargement en pleine manche (temps 0:06 avant, 0:02 après, aucun temps ajouté) → défi publié ;
  - mobile 390×844 (ES), connecté **après** le départ d'Alice : défi relevé, manche jouée **sans réseau** (« Sin conexión… »), puis retour du réseau → « 🏆 ¡Victoria! 25 toques contra 16 — +1 🔮 » ; fragment versé une fois (`delivered`, sauvegarde +1) ;
  - retour d'Alice sur PC : notification « Duel contre mob_bob : Défaite » et historique 16 – 25.
- Suite complète sur la branche (`fbf9489`, sans fichier de clé IA, `HOME=$(mktemp -d) npm test`) : **1449/1449 réussis**. Un premier passage avait révélé un contrôle trop strict dans mon propre test HTTP (« plus de 10 blocs » ; le catalogue réel a des blocs à gros PV). Je l'ai remplacé par « assez de PV pour la cadence maximale », puis la suite est repassée au vert.
- GitHub Actions sur `fbf9489` : push **success** (https://github.com/ReC82/Dig/actions/runs/48354676197), pull_request **success** (https://github.com/ReC82/Dig/actions/runs/48354691050).
- Version servie en production : `56b8ad0` (livraison #128 d'une autre session, sans code PvP) ; aucun déploiement dans cette session.

### E. Décisions demandées (remplacent le §8)
1. **GO pour fusionner la PR #127 et déployer avec le drapeau OFF**, puis ta recette en mode **pilote** sur 2 comptes (il n'existe pas d'environnement de recette) ?
   - **Recommandation : oui**, puis un pilote de 2 à 4 comptes pendant quelques jours avant « Actif pour tous ».
2. **Appariement des paliers** avec peu de joueurs :
   - (A) même palier, dans l'ordre (appliqué, ta règle) ;
   - (B) chaque palier une fois par jour, **dans l'ordre que le joueur veut** : un joueur à sa 1re manche peut relever un défi de 3 min ;
   - **Recommandation : A pendant le pilote, puis B si le panel montre beaucoup de défis « sans adversaire ».**
3. **Défi sans adversaire** : (a) rien pour le créateur (appliqué) ; (b) la récompense quand même.
   - **Recommandation : (a)**, sinon on peut farmer des fragments en solo.
4. **Durées** : défi ouvert 24 h, envoi d'une manche dans les 2 h.
   - **Recommandation : garder.**
5. **Arène sans aucun gain ordinaire** (ni pièces, ni XP, ni profondeur, ni objets, ni mission) : confirmes-tu ?
   - **Recommandation : oui.**
6. **Éligibilité** de 100 blocs manuels validés et **minimum** d'1 tap/s, qui vaut aussi pour publier un défi : inchangés.
   - **Recommandation : garder.**

### F. Risque résiduel
Inchangé (§7) : un journal client reste falsifiable. Le gain est borné à 6 🔮 par compte et par jour. En plus :
- une manche de créateur vide ou trop faible n'est plus publiée, ce qui ferme la voie « complice qui perd exprès sans jouer » ;
- un client modifié qui annonce plus de blocs que ses taps est refusé par le rejeu.

### G. Reste à réaliser
- Après ton GO : fusion de la PR #127 dans `develop`, déploiement avec le drapeau OFF, passage en pilote par toi, puis recette.
- Recette pilote (≈ 10 min, deux comptes, **pas besoin d'être connectés en même temps**) :
  1. Compte A : ⚔️ Duels → la popup apparaît une fois → « Lancer un défi de 1 min » → mine les blocs 60 s → message « Ton défi est ouvert ». Ferme le jeu.
  2. Plus tard, compte B (téléphone, tu peux couper le Wi-Fi pendant la manche) : relève le défi → le score de A n'apparaît nulle part → joue → rallume le réseau → résultat et éventuel +1 🔮.
  3. Rouvre A : notification du résultat, historique, fragment versé une seule fois.
- Changelog joueur : aucun pour l'instant (rien de visible en production). L'entrée sera faite à l'activation pour tous (📰 Actualités → « Livré → Nouveautés » sur l'annonce Bientôt).

## 1. État réel

Le ticket est en deux parties, livrées séparément comme tu l'as demandé :

| Partie | État |
|---|---|
| **Annonce Bientôt « Duels PvP »** (seule, sans code PvP) | **Déployée en production (SHA `128a7a0`)**, en attente de ta recette |
| **Duels PvP** (serveur, arène, panel) | **Développés et testés sur la branche `feature/126-duels-pvp` (PR brouillon #127). NON intégrés dans `develop`, NON déployés.** Ils attendent ton GO écrit. |

Pourquoi le PvP n'est pas dans `develop` : tout ce qui entre dans `develop` part en production au prochain déploiement d'un autre ticket. Ta consigne est « ne pas laisser DIGORCH déployer automatiquement cette fonctionnalité ». Même avec le drapeau OFF, le code resterait donc à l'écart jusqu'à ton GO.

Classement : **Après lancement** (nouvelle fonctionnalité, P1). Rien ne bloque le MVP.

## 2. Ce qui a changé

### 2.1 Annonce Bientôt (en production)
- Onglet 🔔 → **🔜 Bientôt** : « ⚔️ **Duels PvP** », en **deuxième position**, après « Inventaire et monuments historiques ».
  - Phrase : « Les duels PvP arrivent ! »
  - « Lire la suite » : « Défie un autre joueur, participe à trois combats quotidiens de 1, 2 et 3 minutes et remporte jusqu'à 6 fragments par jour. »
  - Traduite en EN, NL et ES.
- Ton texte est repris au **tutoiement**, comme le reste du jeu et comme l'annonce #121. Tu peux le remettre au « vous » avec « Modifier » dans le panel (fiche Bientôt).
- **Aucune date**. Pas de pastille sur la cloche, pas de fenêtre : une annonce Bientôt n'est jamais intrusive (#121).
- Elle est publiée **une seule fois**, au démarrage du service. La décision est inscrite dans `admin_config_decisions` (`issue126-soon-duels-pvp-2026-12-08`). Si tu l'archives, elle ne revient jamais.
- **Aucun code PvP** n'est livré avec cette annonce : l'annonce est isolée, comme tu l'autorisais.

### 2.2 Correction préexistante (en production, sans effet en jeu)
- `test/missions-recalibration-68.test.js` lisait l'**horloge réelle**. Depuis le **08/12 à 00:00 (Bruxelles)**, 2 tests échouaient sur `develop`, et cela bloquait **tout** déploiement.
- Correction : un paramètre d'horloge facultatif (`nowMs`, valeur par défaut = maintenant) dans `adminSettings`, `sourceFor` et `isLive`. Le comportement en production est **inchangé**.

### 2.3 Duels PvP (branche `feature/126-duels-pvp`, PR #127, NON déployés)
Aucun ticket, spec ou code Battle/PvP n'existait (recherche dans le code, les tickets et les rapports) : tout est nouveau, mais réutilise l'existant :
- le jour de Bruxelles des missions #68 ;
- le parcours de versement de fragments des #100, #103 et #104 ;
- les contrôles anti-bot de #25 et #91 ;
- le modèle OFF / pilote / tous des #68 et #71.

**Côté joueur** (visible seulement si le serveur ouvre le PvP à ce compte)
- Un bouton **⚔️ Duels** en haut à gauche du bloc. Il est **invisible** tant que le drapeau est OFF, ou pour un compte non pilote.
- **Fenêtre Duels** :
  - « Combats du jour x/3 » et « Fragments gagnés aujourd'hui x/6 » ;
  - les trois paliers (1 min · 1 🔮, 2 min · 2 🔮, 3 min · 3 🔮), le prochain mis en avant ;
  - les boutons « Lancer un défi » et « Accepter », et la liste des défis ouverts **à ton palier** ;
  - « Je suis prêt » / « Refuser » ;
  - l'historique des 10 derniers combats (issue, scores, fragments) et les règles (repliées).
- **Notification** : quand quelqu'un accepte ton défi, un message s'affiche (« X a accepté ton défi ! ») et le bouton reçoit une pastille.
- **Arène** :
  - grand bouton « TAPE ! », chronomètre, nombre de taps, compte à rebours commun de 5 s ;
  - un tap manuel = 1 point. Aucun bonus (pioche, VIP, relique, collection, Auto-Dig) et aucune consommation de pioche : l'arène est hors du bloc ;
  - aucun score adverse en direct.
- **Résultat** :
  - « Victoire ! 30 contre 15 — +1 🔮 » ;
  - « Défaite : rien de perdu » ;
  - « Égalité : combat comptabilisé, sans récompense » ;
  - absent, journal non validé ou trop peu de taps : message dédié.
- Les fragments gagnés sont versés dans la sauvegarde (HUD 🔮 mis à jour), avec un message « Duel gagné : +1 🔮 ».
- Textes FR, EN, NL et ES, tutoiement.

**Règles appliquées par le serveur** (seul juge)
| Règle | Valeur |
|---|---|
| Combats par joueur et par jour | 3, initiateur ou accepteur confondus, jour de **Bruxelles** (même convention que les missions) |
| Ordre obligatoire | 60 s → 1 🔮, 120 s → 2 🔮, 180 s → 3 🔮 ; 6 🔮/jour au plus |
| Appariement | même palier quotidien seulement (défi d'un autre palier invisible et refusé) |
| Quota | **réservé au départ** (les deux joueurs prêts), dans une transaction. Une invitation, un refus, une annulation ou une expiration ne consomment rien |
| Combats simultanés | impossibles : un seul défi ou duel non terminé par joueur |
| Délais | défi ouvert 10 min · prêts 90 s · compte à rebours 5 s · envoi jusqu'à 15 min après la fin |
| Défaite / égalité | aucune récompense, aucune perte ; l'égalité compte comme un combat |
| Absent (rien envoyé dans les 15 min) | l'autre gagne s'il a assez joué |
| Victoire | il faut au moins 1 tap/s en moyenne (60 taps sur 1 min), contre l'AFK et la collusion facile ; sinon « trop peu de taps », sans gagnant |
| Barème | **figé dans chaque défi** à sa création : un réglage modifié ensuite ne change jamais un duel existant |
| Reset | minuit à Bruxelles ; le jour est celui du **serveur au départ**. Un défi lancé à 23:59 et démarré après minuit compte pour le nouveau jour, au palier recalculé |

**Comptage local et reprise** (client)
- Chronomètre **monotone** (`performance.now`) calé sur l'heure de départ du **serveur**. **Aucun appel réseau par tap.**
- Un rechargement, une mise en arrière-plan ou un changement d'horloge ne rendent **jamais** de temps : la fin reste « départ serveur + durée ».
- **Journal persistant** (IndexedDB, sinon localStorage) : il garde l'instant de chaque tap.
- Envoi **une fois** à la fin. Après une coupure, le **même** journal est renvoyé automatiquement (au retour en ligne, puis toutes les 2 à 30 s), jusqu'à 15 min après la fin.
  - Côté serveur, c'est idempotent : le même journal donne le même état, un journal différent est refusé.

**Contrôles du serveur** (ne lit jamais un score envoyé par le client)
- Il **recompte** le journal :
  - instants entiers, dans l'ordre, entre 0 et la durée + 300 ms ;
  - deux taps à moins de 35 ms comptent pour un seul (rebond, double événement). **Ce n'est pas une sanction.**
- **Journal refusé** (0 point, forfait), quand :
  - il dépasse 25 taps/s (impossible pour un humain) ;
  - la **moyenne dépasse 15 taps/s** ;
  - une **rafale dépasse 20 taps/s sur 5 s** ;
  - la **régularité est robotique** : écart-type des intervalles < 4 ms sur au moins 120 taps (un doigt varie de 15 à 40 ms).
- Pas de faux positif pour un tap rapide : **12 taps/s pendant 1 minute passe** (testé).
- **Anti-bot existant** : un joueur en vérification anti-bot ou suspendu ne peut ni lancer, ni accepter, ni démarrer un duel, et ses fragments **attendent**.
- Envoi trop tôt (plus de 3 s avant la fin) : refusé. Trop tard : refusé.

**Panel → ⚔ Duels PvP** (Jeu & progression)
- **Mode** :
  - ⛔ OFF (par défaut) : personne ne voit rien, **API joueur fermée (404)**, aucun versement ;
  - 🧪 Pilote : comptes listés seulement (les deux joueurs doivent l'être) ;
  - ✅ Actif pour tous : il faut **taper GO** et une note, sinon c'est refusé.
- **Barème** (durées, fragments, plafond par jour, taps/s minimum pour gagner, cadence, rafale, blocs manuels requis) : valeurs demandées par défaut, appliquées aux **nouveaux** défis seulement.
- **Diagnostic** : duels récents (état, palier, scores bruts et recomptés, drapeaux, issue, fragments versés ou en attente) et totaux par jour. **Journal en ajout seul** (`pvp_log`, déclencheurs anti-modification).
- Aucun classement PvP, aucun mode à plusieurs.

## 3. SHA, branches et tests
- **Annonce** :
  - branche `feature/126-annonce-bientot-pvp` (commits `3adfa4c` + `98478b3`) ;
  - **SHA sur `develop` = SHA déployé : `128a7a0`** (merge `128a7a0`).
- **PvP** : branche `feature/126-duels-pvp` (commits `9194a72`, `469c241`, `cb46f93`), PR brouillon https://github.com/ReC82/Dig/pull/127. **Non fusionnée.**
- **Tests ajoutés** :
  - `test/news-soon-pvp-126.test.js` : annonce publiée une fois, après l'inventaire, 4 langues, sans date, jamais recréée après archivage ;
  - `test/pvp-duels-126.test.js` (12 tests) :
    - OFF par défaut, garde GO, pilote ;
    - acceptation atomique : un seul accepteur ;
    - quota réservé au départ seulement ; refus, annulation et expirations sans quota ;
    - 3 combats dans l'ordre 60/120/180 s et 1/2/3 🔮, 6 au plus, 4e refusé pour les deux joueurs ;
    - reset à minuit Bruxelles ; défi à 23:59 démarré après minuit ;
    - paliers différents ;
    - égalité, absent, faible activité ;
    - **score falsifié** (journal robot à 24/s, journal hors bornes, désordonné, gonflé, régulier) ;
    - pas de faux positif à 12/s ;
    - rejeu idempotent ;
    - crédit unique ;
    - anti-bot ;
    - OFF = aucun versement ;
    - barème figé ;
    - journal en ajout seul ;
  - `test/pvp-http-126.test.js` :
    - OFF = toutes les routes joueur en 404, admin protégé ;
    - puis un **duel complet en HTTP** entre deux comptes pilotes (durée de test 10 s) : envoi trop tôt refusé, journal recompté (le « score » envoyé est ignoré), attente de l'adversaire, renvoi identique accepté, journal différent refusé, résultat, fragment versé **une seule fois**, retour à OFF ;
    - interface : script, style, 4 langues complètes, bouton caché par défaut, rubrique du panel.
- **Suite complète** :
  - annonce : **1422/1422** sur `develop` (`HOME=$(mktemp -d) npm test`, sans clé IA), puis **1422/1422** dans la release au SHA exact `128a7a0` (sans clé IA) dans la release au SHA exact ;
  - branche PvP :
    - au SHA `469c241` : **1435/1436** sans clé IA ;
    - le seul échec, l'aide « À quoi sert cet écran ? » de la nouvelle rubrique, est corrigé dans `cb46f93` (tests admin rejoués : 17/17) ;
    - la CI GitHub de la PR #127 rejoue la suite complète sur `cb46f93`.
- **Essais navigateur réels** (Chromium headless, serveur de test isolé sur le port 3126, base jetable, mode pilote, durées de 10 et 20 s), PC 1280×900 contre mobile tactile 390×844 :
  1. Parcours complet : défi, liste au même palier, acceptation, notification au créateur, prêts, compte à rebours, arène, résultat « Victoire ! 30 contre 15 — +1 🔮 » / « Défaite ». Le fragment est versé (HUD 🔮 1), le panel affiche le diagnostic. **Aucune erreur console.**
  2. **Rechargement en plein duel** (PC, à 6 s sur 20) : l'arène revient avec les **20 taps conservés** et **0:12** restantes à 7,9 s écoulées, donc **aucun temps ajouté**.
  3. **Coupure réseau** (mobile, avant la fin jusqu'à 4 s après) : « Hors ligne : ton résultat sera renvoyé automatiquement ». Au retour du réseau, le journal est envoyé et le résultat est calculé.
  4. **Égalité** 51–51 : comptabilisée, sans récompense.
  5. Panel : rubrique, état pilote, garde GO (« Activation pour tous : tape « GO » » si le mot est faux).
- **Non fait** : essai sur de vrais téléphones (latence 4G réelle, Safari iOS) et avec de vrais doigts (cadence humaine réelle). C'est l'objet de ta recette en mode pilote.

## 4. Données des joueurs
- **Annonce** : une ligne dans `news_items` et une dans `admin_config_decisions`. Rien d'autre.
- **PvP** (au déploiement futur) : **4 tables ajoutées** (`pvp_duels`, `pvp_participants`, `pvp_quota`, `pvp_log`, `CREATE TABLE IF NOT EXISTS`) et des réglages `pvp_*` dans `admin_config`. Aucune table existante n'est modifiée. Les fragments ne s'ajoutent à `relicFragments` de la sauvegarde **que** par « Récupérer », drapeau actif.

## 5. Déploiement (annonce seule)
- `1c2ac39` → **`128a7a0`**, le 08/12 à 22:23 (Bruxelles), avec `scripts/deploy.sh` (script de la release, sans `npm ci` : dépendances inchangées).
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261208-222343-pre-deploy-128a7a0.sqlite`.
- **Copie de la base de production**, démarrée en production sur le port 3122 :
  - l'annonce n° 59 est publiée en 2e position ;
  - les empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` sont **identiques** avant et après le démarrage ;
  - `quick_check` = ok ;
  - la copie a été supprimée.
- **Après le déploiement** :
  - dig.lodygames.com et dig.lodylands.com répondent **200**, version `1.0.0+128a7a0` ;
  - le journal contient « Décision issue126-soon-duels-pvp-2026-12-08 : annonce Bientôt n° 59 publiée », sans aucune erreur ;
  - `quick_check` = ok ;
  - les empreintes joueurs sont identiques à la sauvegarde ;
  - navigateur en production : FR mobile « 🔜 Bientôt (2) », NL PC « Op komst (2) » avec « ⚔️ PvP-duels » sous l'inventaire. Aucun script PvP n'est servi.
- **GitHub Actions** : `develop` 128a7a0 **success** (https://github.com/ReC82/Dig/actions/runs/48161499384). `main` 128a7a0 **success** (https://github.com/ReC82/Dig/actions/runs/48164697466).
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 1c2ac39` puis `sudo systemctl restart dig`.
  - L'annonce n° 59 resterait dans la base. Sur l'ancien code, elle est servie dans Bientôt de la même façon (la catégorie existe depuis #121).
  - Pour la retirer : panel → Actualités → archiver.
- Changelog joueur : **aucun** (annonce d'une fonctionnalité future, pas une nouveauté ; commit « Changelog-joueur: aucun »).

### Test fonctionnel à faire (annonce, ≈ 1 min)
1. Dans le jeu (Ctrl+F5) : 🔔 → **🔜 Bientôt**. Attendu : « ⚔️ Duels PvP » **sous** « Inventaire et monuments historiques ». « Lire la suite » affiche ta phrase (tutoiement), sans date. La pastille de la cloche ne compte pas cette annonce.
2. Change la langue (EN, NL, ES) : le texte est traduit.

### Recette du PvP (après ton GO pour la mise en ligne en mode pilote, ≈ 15 min, deux comptes)
1. Panel → ⚔ Duels PvP : mode **🧪 Pilote**, pilotes = ton compte et un compte de test → « Appliquer le mode ».
2. Joueur A (PC) : bouton ⚔️ **Duels** → « Lancer un défi ».
3. Joueur B (téléphone) : ⚔️ Duels → le défi apparaît → « Accepter ».
   - Attendu chez A : le message « B a accepté ton défi ! ».
4. Les deux : « Je suis prêt ». Attendu : compte à rebours de 5 s, puis 1 minute de taps.
5. Pendant le duel, recharge la page d'un joueur. Attendu : le temps ne repart pas et les taps sont conservés.
6. Coupe le Wi-Fi de B avant la fin et rallume-le après. Attendu : le résultat est envoyé automatiquement.
7. Fin : victoire, défaite ou égalité. Le gagnant reçoit **+1 🔮** (HUD).
8. « Combats du jour : 1/3 » ; prochain combat **2 min · 2 🔮**.
9. Refais 2 combats. Attendu : un 4e défi est refusé, 6 🔮 au plus. Le panel montre les duels, scores et fragments.
10. Remets **OFF**. Attendu : le bouton ⚔️ disparaît au prochain rafraîchissement.

## 6. Choix techniques faits seul
- **Deux branches** : l'annonce seule déployée, le PvP gardé hors de `develop` (voir §1).
- **Pas de recomptage par tap côté réseau** : le serveur reçoit le journal complet une fois (demandé). Il recompte et contrôle la cadence et la régularité à partir des instants.
- **Journal invalide = 0 point (forfait)**, plutôt qu'un score plafonné : un tricheur ne peut pas « viser » le plafond.
- **Seuils de cadence prudents** (15/s en moyenne, 20/s sur 5 s), pour éviter les faux positifs sur mobile. Ils se règlent dans le panel.
- **Barème figé par défi**, pour qu'aucune modification ne soit rétroactive.
- **Quota par (joueur, jour, palier)** en clé primaire : un double départ est impossible, même en cas de requêtes simultanées.
- **Versement par « Récupérer »** (même parcours que #100, #103 et #104). Les fragments ne sont jamais écrits par l'arène.
- **Éligibilité : 100 blocs manuels validés** (classement #73), contre les comptes jetables créés pour faire gagner un compte principal. Réglable, 0 = aucun seuil. Voir la question 2.
- **Textes du PvP dans `pvp.js`** (FR/EN/NL/ES) plutôt que dans `i18n.js` : la branche reste facile à garder à jour tant qu'elle attend ton GO.
- **Pas d'entrée de changelog joueur** pour le PvP maintenant (rien n'est en jeu). À l'activation pour tous, l'annonce se fait depuis le panel (📰 Actualités → « Livré → Nouveautés » sur la fiche Bientôt), comme le prévoit la règle #102.

## 7. Risque résiduel et triche (à lire avant le GO)
- **Un journal client reste falsifiable.** Un script peut produire des instants « humains » (8 à 12 taps/s, irréguliers) sans être détecté. Le serveur ne peut pas distinguer cela d'un excellent joueur.
- **Gain maximal d'un tricheur** : 6 🔮 par compte et par jour, c'est-à-dire ce qu'un bon joueur honnête gagne.
- **Collusion et multicomptes** : deux comptes complices peuvent se « laisser gagner » à tour de rôle. Chaque duel a de toute façon un gagnant, donc ils obtiennent au plus 6 🔮 par jour à deux. Ce qui limite :
  - le seuil de blocs manuels validés (100) ;
  - le minimum d'1 tap/s pour gagner ;
  - le plafond de 6 🔮 par jour ;
  - le diagnostic du panel, où l'on voit qui affronte qui.
- **Économie** : 6 🔮 par jour et par joueur actif s'ajoutent aux autres sources (festif, trophées, Discord…). Je n'ai pas fait de simulation économique (#49/#123). Je recommande un **pilote de quelques jours** avant « Actif pour tous ».
- **Mesures possibles plus tard** (non faites, hors périmètre) :
  - au plus 1 duel par jour contre le même adversaire ;
  - journal anti-bot `security_events` pour les journaux refusés ;
  - signature des taps par la position du doigt (#91).

## 8. Décisions demandées au propriétaire
1. **GO de mise en ligne du code PvP en mode OFF puis pilote ?**
   - Options : (a) GO, je fusionne la PR #127 dans `develop` et je déploie avec le drapeau **OFF**, puis tu passes toi-même en Pilote dans le panel ; (b) attendre.
   - **Recommandation : (a)**, puis un pilote de 2 à 3 jours avec 2 à 4 comptes avant « Actif pour tous ».
2. **Seuil d'éligibilité** : 100 blocs manuels validés.
   - Options : 0, 100 ou 500.
   - **Recommandation : 100.**
3. **Minimum pour gagner** : 1 tap/s en moyenne (60 taps sur 1 min).
   - Options : 0, 1 ou 2.
   - **Recommandation : 1.**
4. **Texte de l'annonce** : tutoiement appliqué, comme dans tout le jeu.
   - **Recommandation : garder le tutoiement.**

## 9. Reste à réaliser
- Après ton GO : fusion de la PR #127 dans `develop`, déploiement avec le drapeau OFF, puis ta recette en mode pilote.
- À l'activation pour tous : « Livré → Nouveautés » sur l'annonce Bientôt, depuis le panel.
- Suites possibles (Après lancement) : la limite par adversaire et le journal anti-bot des journaux refusés (§7).
