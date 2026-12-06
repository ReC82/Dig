# Ticket #107 — Fiche publique d'un joueur depuis le classement

**Ticket :** #107 — [P1][Classement] Cliquer sur un joueur pour consulter sa fiche publique (stats, pioche, collections, bonus, badges) — https://github.com/ReC82/Dig/issues/107

## Session du 06/12/2026 (DIGORCH)

### 1. État réel

**Déployé en production (SHA `fe8d629`, 06/12 06:14 Bruxelles) — en attente de recette du propriétaire.**
Classement : **Après lancement** (P1, expérience sociale de la bêta ; ne bloque pas le MVP public).

### 2. Résultat et changements

**Dans le jeu :** onglet **Saison** → chaque ligne du classement est un bouton (pseudo souligné en
pointillés). Un toucher ouvre une **fenêtre « fiche du joueur »** par-dessus l'onglet : le classement, sa
position de défilement et le minage restent en place ; « Retour au classement », Échap ou un toucher hors
de la fenêtre la ferment et rendent le focus à la même ligne (même si le classement s'est actualisé entre-temps).
Sa propre ligne ouvre la même fiche publique avec « C'est toi » et un bouton **« Voir mon profil complet ›** ».

Contenu (fiche lisible, sections repliables) :
- **En-tête** : initiale, pseudo, « Membre depuis le … », rang de la saison, rang dans la ligue, ligue.
  **Aucun niveau du joueur** : il n'existe pas de niveau global dans le jeu, rien n'est inventé (`level: null`).
- **4 chiffres phares** : blocs manuels de la saison (validés, = score du classement), profondeur max de la
  saison (affichée à part, avec la règle « le rang ne compte que les blocs cassés à la main et validés »),
  niveau de pioche, coffres trouvés en minant.
- **Carrière et palmarès** : blocs manuels validés toutes saisons, record de profondeur, saisons jouées,
  classements finaux officiels (figés #29), podiums, victoires, meilleur rang final ; blocs détruits validés
  (Auto-Dig compris), jours actifs, meilleure série — avec la mention « comptés depuis le <date> » (statistiques fiables des badges #38).
- **Pioche et améliorations** : niveau, dégâts par coup (pioche + reliques), niveaux Chance / Sac / Auto-Dig.
- **Collections** : collection de la semaine x/7, objets hebdomadaires trouvés au total, souvenirs de
  l'événement en cours x/N (ex. Noël 10/31), types de souvenirs découverts (doublons #93 jamais comptés),
  répartition par rareté, trophées de collection complète #100.
- **Bonus du joueur** : souvenirs (n types) et trophées calculés par le **moteur serveur #81/#100**, valeur
  possédée et, si différente, « aujourd'hui : … » (bonus à calendrier) ; « pioche économe » marquée sans effet
  si la pioche à charges est inactive ; reliques avec niveau réel et effet du catalogue publié.
- **Badges** : nombre obtenus + 5 au plus (épinglés d'abord, puis les plus récents), **uniquement des badges obtenus**.

**Confidentialité :** nouvelle route `GET /api/players/:id/profile` construite champ par champ (liste blanche,
`server/publicProfile.js`), jamais `/api/me` ni la sauvegarde brute. Jamais renvoyés : e-mail, comptes liés
(Google/X/Discord), mot de passe, IP, dernière connexion, statut anti-bot/sanction, soldes (pièces, gemmes,
fragments, points), parrainage, réglages, valeurs déclarées pour le classement. Lecture seule (aucune écriture
en base), cache 30 s, limite 60 requêtes/min par compte ou IP (`RATE_PROFILE_MAX`). Le texte « Ce qui est
visible » du Profil a été mis à jour (il disait que statistiques et badges étaient privés).
Sections non essentielles masquables par réglage `admin_config.public_profile_hidden`
(`lifetime,pickaxe,collections,bonuses,badges`) ; le score de saison ne peut pas être masqué.

**Fichiers :** `server/publicProfile.js` (nouveau), `server/index.js` (route), `server/rateLimits.js`
(limiteur `profile`), `server/weeklyTrophies.js` (export `ownedLegit`), `public/js/main.js` (lignes
cliquables + fenêtre), `public/index.html`, `public/css/style.css`, `public/js/i18n.js` (FR/EN/NL/ES),
`i18n/it.json` + `public/js/locales/it.js` (pilote italien), changelog joueur
`server/content/changelog/2026-12-06-fiche-joueur-classement.json`, tests `test/public-profile-107.test.js`.

### 3. SHA, branche, procédure de test

- Branche `feature/107-fiche-publique-joueur` (commit `eb9370d`), **develop `fe8d629`** (merge), déployé `fe8d629`.
- Tests : `npm test` (1273/1273) ; ciblé : `node --test test/public-profile-107.test.js` (13 cas).
- Manuel : `curl https://dig.lodygames.com/api/players/<id>/profile` (id = `userId` d'une ligne de
  `/api/seasons/active/leaderboard`) → fiche sans e-mail ni solde.

### 4. Vérifications effectuées

- Tests automatisés : joueur sans statistique, inconnu (404), identifiants invalides (400), blocs déclarés
  500 / validés 120 → 120 affiché, rang identique au classement, 1 souvenir ×3 exemplaires = 1 type,
  événement privé ignoré, bonus possédé vs actif (calendrier), reliques, collection x/7 sans double compte,
  trophée sans fragment ni effet exposé, badges obtenus seulement / épinglés d'abord, **exfiltration**
  (clés et valeurs interdites absentes), renommage (même id), sections masquées, lecture seule
  (`total_changes` inchangé), parcours HTTP réel (classement → fiche, `self`, scores et sauvegardes
  intacts, F5/deux sessions identiques), **429** au-delà de la limite, i18n FR/EN/NL/ES.
- Suite complète : 1273/1273 sur la branche, sur `develop` et sur la release.
- Chromium (serveur de test) : 390 FR, 320 NL, 1280 EN — 0 erreur JS, aucun débordement, fermeture par
  Échap, focus rendu à la ligne, onglet Saison conservé, propre fiche avec « Voir mon profil complet ».
- Copie de la base de production : fiches des 6 comptes OK, aucune adresse e-mail ni solde dans les
  réponses, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` identiques avant/après démarrage.
- **Impact sur les données joueurs : aucun** (aucune migration, aucune écriture ; route en lecture seule).

### 5. Déploiement

- SHA déployé : **`fe8d629`** (précédent `1642f7e`), via `scripts/deploy.sh` de la release.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-061443-pre-deploy-fe8d629.sqlite`.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+fe8d629` ; journal sans erreur ;
  `quick_check` = ok ; empreintes joueurs = sauvegarde ; Chromium en production (invité, 390 et 1280) :
  0 erreur, fiche ouverte et refermée.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 1642f7e` + `sudo systemctl restart dig` (aucune donnée à restaurer).
- Changelog joueur publié automatiquement après 10 min de service : « Touche un joueur du classement pour voir sa fiche ».

**Test fonctionnel à faire par le propriétaire (≈ 2 min, téléphone puis PC) :**
1. Ouvrir **Saison**, faire défiler jusqu'au pseudo d'un collègue et le **toucher** → la fiche s'ouvre :
   pseudo, « Membre depuis le … », rang/ligue, blocs manuels de la saison (même nombre que la ligne), profondeur,
   pioche, coffres ; sections Carrière, Pioche, Collections (Noël x/31), Bonus, Badges.
2. **Retour au classement** → on revient au même endroit, sur la même ligne ; le minage n'a pas été interrompu.
3. Toucher **sa propre ligne** → « C'est toi » + « Voir mon profil complet › » ouvre le Profil.
4. Vérifier qu'aucune adresse e-mail, aucun solde de pièces/gemmes/fragments n'apparaît.

### 6. Choix techniques faits seul

- **Fenêtre (modal)** plutôt qu'une page : le classement, son défilement et le minage restent intacts sans
  mécanisme de restauration ; même style que la fenêtre des coffres.
- **Route publique** (pas besoin d'être connecté, comme le classement), freinée par une limite par minute.
- **Statistiques « à vie »** : seulement celles validées par le serveur (somme des blocs manuels validés de
  toutes les saisons, classements figés, compteurs des badges). Les compteurs de la sauvegarde (pièces
  gagnées, blocs déclarés…) ne sont pas affichés car déclarés par le client.
- **Pioche, améliorations, reliques** lues dans la sauvegarde (quelques nombres seulement) : c'est la même
  source que le Profil du joueur ; valeurs des reliques prises dans le catalogue publié (#64).
- Bonus présentés « possédé » + « aujourd'hui » : un souvenir à calendrier est possédé à vie mais actif
  seulement certains jours.
- Classement **par ligue** : le jeu n'affiche aujourd'hui qu'un classement global (avec icône de ligue) ; toute
  ligne portant un `userId` est cliquable, y compris un futur affichage par ligue.

### 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 8. Restant / suites proposées (Après lancement)

- Ordinal français « 1ᵉ de sa ligue » à corriger en « 1er » (cosmétique).
- « Meilleure série » vaut 0 pour les anciens joueurs : les séries ne sont comptées que depuis le 05/12 (#38).
- Un « niveau du joueur » n'existe pas : s'il est souhaité, il faudrait définir une règle (ex. paliers de
  blocs manuels validés à vie) — à décider plus tard, non implémenté.
- Bouton admin pour `public_profile_hidden` (aujourd'hui réglage en base seulement).
- Fiches ouvrables aussi depuis le résultat figé de la saison précédente (« Dernier résultat »).
