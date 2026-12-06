# Ticket #106 — Journal du minage : messages utiles lisibles, sans les dégâts répétitifs

- Ticket : [#106 — [P1][UX minage] Historiser 150–200 messages utiles sans les dégâts répétitifs et rendre les événements lisibles](https://github.com/ReC82/Dig/issues/106)
- Branche : `feature/106-journal-minage`
- Classement : **Après lancement** (confort de jeu P1 bêta, non bloquant pour le MVP public — mais livré tout de suite)

## Session du 06/12/2026

### 1. État réel

**Déployé en production (SHA `1642f7e`) — en attente de recette.**
SHA sur `develop` : `1642f7e` (merge de `54a0920`, branche `feature/106-journal-minage`).

### 2. Audit (cause du problème signalé)

- Les nombres de dégâts « −19 », les pièces « +N 💰 », « 📦 COFFRE ! », « ✨ GEMME ! » et la part des souvenirs
  « ✨ » passaient **tous** par `spawnFloatText` : même calque, même z-index, **0,8 s**, posés sur le bloc. À
  10 clics/s, une dizaine de « −19 » recouvraient « GEMME ! ». Aucun de ces textes n'était enregistré nulle part.
- Les autres messages (trouvaille, objectif, fragment festif, badge, pioche vide…) passaient par
  `showAchievement` : enregistrés dans l'historique #26 (Paramètres), mais affichés comme un texte flottant de
  **2,4 s**, tous **au même point** (20 % de la hauteur) : deux messages proches se superposaient.
- L'historique #26 recevait donc les toasts, mais pas les gemmes ni le contenu des coffres, et il n'était
  accessible que par Paramètres, mélangé aux messages de compte/sauvegarde.

### 3. Changements réalisés (comportement visible)

1. **Canaux séparés.**
   - Dégâts : restent de petites animations brèves **sans stockage** ; au plus **6 « −N »** à l'écran à la fois
     (le plus ancien laisse sa place) ; placés **sous** les autres textes (z-index 998). Les dégâts réels ne
     changent pas (limitation d'affichage seulement, après le calcul du coup).
   - Événements importants : nouvelle **zone d'événements** fixe en haut (sur la ligne des compteurs), jamais sur
     le bloc ni sur les boutons de l'en-tête, **sans capter aucun clic** (`pointer-events: none`). Encadré sombre,
     liseré coloré **+ icône + texte** (pas seulement la couleur), annoncé aux lecteurs d'écran (`aria-live`).
     **5 s** par message, **2 au plus** à l'écran, chacun garanti **au moins 4 s** avant d'être remplacé ; les
     suivants attendent dans une file courte (6 max, au-delà le plus ancien en attente n'est pas affiché mais
     reste dans le Journal). Un message identique encore visible est regroupé (**×2, ×3**) au lieu d'être empilé.
     `prefers-reduced-motion` : simple fondu.
2. **Journal du minage** (réutilise l'historique #26, pas de second centre de notifications) :
   - capacité portée de 100 à **200** entrées ; la 201e évince la plus ancienne ;
   - catégorie **« Minage »** pour les événements de la partie : trouvaille (🔍), **gemme** (💎, nouveau),
     **contenu du coffre** (📦, nouveau, noté à l'ouverture), découverte d'un objet d'événement (🎁, notée une
     seule fois par découverte), bloc festif apparu / fragment reçu (🎄 / 🎁), badge (🏅), trophée (🏆),
     objectif terminé (🎯), pioche vide / rechargée (🪫 / ⛏) ;
   - **jamais notés** : dégâts, clics, pièces ordinaires d'un bloc, part ✨ des souvenirs, « charge économisée »,
     sauvegardes automatiques ;
   - identiques proches (2 min) regroupés ×N ; deux récompenses de valeurs différentes restent deux lignes ;
   - événements serveur munis d'une **clé** (découverte, bloc festif, badge) : jamais notés deux fois, même après
     F5 ou dans un second onglet ;
   - stockage local à l'appareil (comme #26), conservé au F5, **effacé à la déconnexion** — c'est écrit dans le
     Journal (« Les 200 derniers messages utiles, gardés sur cet appareil seulement… Les dégâts ne sont pas
     notés. »). Aucune donnée envoyée au serveur.
3. **Bouton « 📜 Journal »** à droite au-dessus du bloc (icône seule sous 400 px de large), avec une pastille
   quand de nouveaux événements de minage ont été notés depuis la dernière lecture. Il ouvre un volet par-dessus
   le jeu (le jeu continue) : filtre **⛏ Minage** (par défaut) / **Tout**, date et heure, le plus récent en tête,
   « Effacer l'historique », message explicite si vide, Échap / ✕ / clic à côté pour fermer. Le même filtre est
   ajouté à **Paramètres → Historique des notifications**.
4. Textes FR / EN / NL / ES (`minelog.*`, `notif.gem_log`, `notif.chest_log`).
5. Entrée de changelog joueur : `server/content/changelog/2026-12-06-journal-du-minage.json`
   (« Nouveau Journal du minage : ne rate plus un gain », `feature`, `minor`, lien `dig`, tous les joueurs).

Fichiers : `public/js/eventToasts.js` (nouveau), `public/js/notifLog.js`, `public/js/main.js`,
`public/js/i18n.js`, `public/index.html`, `public/css/style.css`, `test/mine-log-106.test.js` (nouveau),
`test/notif-log.test.js`, `test/e2e/mine-log-106.e2e.js` (nouveau), changelog ci-dessus.

### 4. Tests

- `test/mine-log-106.test.js` (6 tests) : 200 événements puis le 201e évince le plus ancien, conservation au
  rechargement ; filtre Minage et compatibilité des anciennes entrées #26 ; même événement à clé jamais noté deux
  fois (F5, deux onglets) ; regroupement ×N proche, valeurs distinctes jamais fusionnées ; zone d'événements
  (2 visibles, 4 s minimum, file, ×N, tout disparaît) ; branchement du jeu (dégâts jamais notés, gemme / coffre /
  découverte notés, Journal hors du bloc, CSS, traductions).
- `test/notif-log.test.js` (#26) adapté et vert.
- Parcours Chromium `test/e2e/mine-log-106.e2e.js` sur serveur de test (port 3106, base de test) :
  **PC 1280×900 avec rafale de 60 s à 10 coups/s**, smartphone 390×844 et 320×640 (rafales de 12 s), gemme
  intercalée au milieu : **64/64 contrôles OK** au total (après correction, voir choix 3) — « −N » ≤ 6 à l'écran ;
  « Gemme trouvée » visible ≥ 4 s pendant la rafale ; zone au-dessus des « −N », hors du bloc et des boutons,
  sans clic capté ; gemme notée une fois ; aucun dégât noté ; Journal retrouve la gemme 30 s après ; heure
  affichée ; tient dans l'écran ; Échap ferme ; le bouton Journal ne compte aucun coup ; F5 sans doublon ;
  205 événements → 200 ; Effacer → message explicite ; **0 erreur console**.
- `npm test` complet : **1260/1260** sur la branche puis sur la release `1642f7e` (3 échecs au premier passage,
  corrigés avant commit : 10 traductions du pilote italien manquantes, bouchon `_logMineEvent` dans
  `test/monthly-events-discovery.test.js`). `npm run check` OK. `node scripts/check-player-changelog.js` : 19 valides.

Procédure de test locale :

```
DB_FILE=test-106.sqlite PORT=3106 node server/index.js
node --test test/mine-log-106.test.js test/notif-log.test.js
DIG_E2E_BASE=http://127.0.0.1:3106 NODE_PATH=<playwright-core> node test/e2e/mine-log-106.e2e.js
#   DIG_E2E_BURST_S=12 : rafale plus courte ; DIG_E2E_ONLY=mob,m320 : formats choisis
```

### 5. Limites, impact sur les données

- Aucune donnée joueur touchée, aucune migration, aucun changement serveur : dégâts, probabilités, soldes,
  anti-bot et progression inchangés (le code des coups n'est modifié que pour l'affichage).
- Journal par appareil : il ne suit pas le joueur sur un autre appareil et est vidé à la déconnexion (dit dans
  l'interface). Un stockage serveur n'a pas été jugé indispensable.
- Le PWA installé utilise les mêmes fichiers : pas de test séparé en mode installé.
- Le « 30 s après » a été vérifié sur PC ; sur mobile l'attente du test est de 18 s (vidage de la file).

### 6. Déploiement

- SHA déployé : **`1642f7e`** (avance rapide de `main` 8ae0b9c → 1642f7e, `scripts/deploy.sh` de la release).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-053511-pre-deploy-1642f7e.sqlite`.
- Avant : copie de la base de production démarrée en mode production (port 3122) → `/health` OK,
  `/api/version` = `1.0.0+1642f7e`, empreintes (lignes + hachage des colonnes) de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; copie supprimée.
- Après : dig.lodygames.com et dig.lodylands.com → 200, version `1.0.0+1642f7e` ; journal du service sans
  erreur ; `pragma quick_check` = ok ; empreintes identiques à la sauvegarde pré-déploiement ; essai Chromium
  en production (PC 1280×900 et 390×844, sans miner) : bouton Journal visible, volet ouvert, 0 erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 8ae0b9c` + `sudo systemctl restart dig` (aucune
  migration, aucun changement de dépendances).

**Test fonctionnel à faire par le propriétaire (2 minutes, PC ou téléphone) :**

1. Ouvre Dig (F5 si l'onglet était déjà ouvert) et mine **vite** pendant une trentaine de secondes.
2. Attendu : les « −N » restent sur le bloc, peu nombreux ; quand un objectif, une trouvaille, une gemme ou un
   bloc festif tombe, un encadré apparaît **en haut** (sur la ligne Pièces/Gemmes…) et reste ~5 s, sans gêner
   les clics sur le bloc. Deux messages au plus ; un message répété affiche ×2, ×3.
3. Une pastille jaune apparaît sur **📜 Journal** (au-dessus du bloc, à droite). Attends 30 s, touche-le :
   le message est là, avec l'heure, filtre **⛏ Minage** ; **Tout** montre aussi les messages de compte.
   Aucun dégât n'y figure. Un coffre ouvert y apparaît avec son contenu.
4. F5 : le Journal est toujours là, sans doublon. (Il est propre à l'appareil et se vide à la déconnexion.)

### 7. Choix techniques faits seul

1. **Zone en haut, sur la ligne des compteurs** : c'est le seul emplacement libre sur 320, 390 et 1280 px qui
   ne recouvre ni le bloc ni un bouton (le bas est occupé par « Doubler la récompense » et la barre de navigation
   sur 320 px). Les compteurs sont masqués quelques secondes au plus, et la zone ne capte aucun clic.
2. **2 messages visibles** : 3 recouvraient le nom du bloc sur smartphone.
3. **4 s minimum par message + file** : au premier essai PC, la gemme était chassée après 1,5 s par deux autres
   événements arrivés juste après (objectif « Gemme ! » et une trouvaille). La file garantit la lecture sans pile.
4. **Gemmes notées individuellement** (rares : blocs épiques/légendaires en profondeur) et regroupées ×N si
   proches ; la part ✨ des souvenirs et « charge économisée » sont jugées « gain ordinaire répétitif » et exclues.
5. **Coffre** : noté dans le Journal mais sans message à l'écran (la fenêtre du coffre l'affiche déjà et
   interrompt le minage) ; idem pour les découvertes d'objets d'événement (fenêtre dédiée).

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 9. Restant / suites possibles (non faites, hors périmètre)

- Réglage joueur de la durée d'affichage (5 s fixe aujourd'hui) si des retours le demandent.
- Synchronisation serveur du Journal entre appareils (non indispensable).
