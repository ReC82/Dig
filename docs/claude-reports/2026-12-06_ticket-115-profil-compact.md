# Ticket #115 — [P1][UX Profil] Tableau de bord compact, badges dans une vue dédiée et compte/parrainage accessibles sans défilement

Lien : https://github.com/ReC82/Dig/issues/115

## Session du 06/12/2026 (soir)

### État réel

**Déployé en production (SHA `f1bbfcd`) — en attente de recette** du propriétaire.

### Résultat — ce qui change pour le joueur

Le Profil (bouton personne de l'en-tête) n'est plus une longue page : un **sélecteur compact
« Aperçu | 🏅 Badges | Compte »** est collé en haut de la vue (mêmes touches que la Collection #114).
Un seul panneau est rendu à la fois (les deux autres ne sont pas dans le DOM). Le menu bas est inchangé.
Le sous-titre « PROFIL » doublé avec le bouton d'en-tête est supprimé.

- **Aperçu** (par défaut) : pseudo / avatar / « Membre depuis » une seule fois (+ 𝕏 / Discord liés),
  **6 petites cases** : profondeur actuelle (avec « Record saison : N m » si le record est plus haut),
  blocs à la main *validés, toutes saisons* (compteur serveur), blocs détruits *main + Auto-Dig*,
  coffres trouvés, objets de collection, reliques débloquées. Pioche et dégâts (déjà dans le HUD) et
  le reste sont dans **« 📊 Toutes mes statistiques »** (fiche, aucune métrique supprimée).
  Puis **une seule carte « Badges et succès »** : « 🏅 n / total badges », série de minage « 🔥 n j »,
  les **3 badges épinglés** en miniatures (sinon le dernier badge obtenu), **UN prochain objectif**
  avec barre compacte (ex. « Cinq cents mètres 441 / 500 »), bouton « Voir mes badges › ».
- **Badges** (vue dédiée) : bandeau série de minage (en cours, record, jours actifs, aujourd'hui compté),
  **filtres Obtenus (n) / En cours (n) / Tous (n)**, **recherche**, badges épinglés, puis les
  **catégories repliées** (« Profondeur · 3 / 9 ▸ ») : aucune carte pré-affichée ; une catégorie dépliée
  montre les paliers obtenus + le prochain palier de chaque famille, « Voir les N paliers suivants »
  reste un petit lien dans la catégorie. Fiche de badge, épinglage (3 max) inchangés (#38).
- **Compte** : 4 lignes d'une ligne chacune, visibles sans défiler même en 320 px :
  « 🎮 Comptes liés — Discord : bientôt disponible / non lié / lié en tant que … »,
  « 🤝 Inviter des amis — n inscrit(s) avec ton lien », « ⚙️ Paramètres du compte »,
  « 🔒 Confidentialité — Ce que les autres voient de toi » (fiche avec les deux paragraphes public/privé).
  Discord et parrainage s'ouvrent dans une **sous-vue** (« ‹ Compte » pour revenir) avec les cartes
  existantes (lien, Copier/Partager, règles, liaison/déliaison) — aucune fausse promesse : si la
  liaison Discord est fermée, la ligne dit « bientôt disponible ».
- La grosse carte « Saison / Voir la saison » est retirée (Saison est dans la barre du bas) ; les points
  de saison, s'ils sont déjà chargés, figurent dans « Toutes mes statistiques ».
- **Navigation** : retour Android / bouton Précédent / Échap = un niveau plus haut (sous-vue → Compte →
  Aperçu), avec **défilement et focus de l'Aperçu restaurés** ; « Retour » en bas ramène à l'onglet
  d'origine. Collection → « Voir mes badges » ouvre directement l'onglet Badges ; retour de liaison
  Discord → Compte → Comptes liés ; fiche publique → « Voir mon profil complet » → Aperçu.
- Invité : Aperçu (connexion proposée + chiffres de la partie), Badges = invitation à se connecter,
  Compte = connexion + confidentialité.

Mesures (navigateur réel, compte 33/67 badges, 3 épinglés) : hauteur de l'Aperçu 805 px en 390×844
(≈ 1 écran), 883 px en 320×640 NL (1,4 écran), 793 px en 1280×900 ; avant : ~8 écrans selon les
captures du propriétaire. Badges, Inviter et Paramètres : **0 défilement, 1 à 2 touches**.

### Audit des incohérences signalées (point 6 du ticket) — sans correction de données

Vérifié sur le code et, en lecture seule, sur la base de production (compte du propriétaire) :

1. **« Série quotidienne (jours) 3 » vs « Série : 1 jour »** : deux compteurs différents, pas un bug de
   données. Le premier est `daily.streakDay` = **jour du cycle de 7 jours de la récompense quotidienne**
   (réclamation, revient à 1 après 7 ou après un jour manqué). Le second est la **série de minage** des
   badges (#38 lot 2) = jours consécutifs avec au moins un bloc cassé à la main et validé par le serveur,
   suivie seulement depuis le 05/12 (aucune série passée inventée), d'où 1. **Corrigé par les libellés** :
   « Récompense quotidienne : jour 3 / 7 » et « Série de minage : 1 jour(s) de suite » (badges + fiche),
   avec une note qui explique la différence. Aucun compteur fusionné.
2. **« 437 m » (HUD) vs « 441 / 500 »** : le HUD affiche la profondeur actuelle de la partie, le badge la
   profondeur **retenue par le serveur** pour la saison (`accepted_depth`). Aujourd'hui les deux valent
   464 pour le compte du propriétaire : l'écart des captures vient très probablement du décalage entre
   captures (minage en cours, vue des badges gardée 1 min). Rien à corriger ; le Profil distingue
   désormais « Profondeur actuelle » et « Profondeur record (saison) ».
3. **« Blocs détruits 1 393 » vs blocs manuels / saison** : trois compteurs distincts, maintenant libellés :
   « Blocs détruits — main + Auto-Dig » (sauvegarde, tout compris), « Blocs à la main — validés, toutes
   saisons » (serveur, même compteur que les badges et que le classement #73), « Blocs à la main cette
   saison (cet appareil) » (fiche). Aucune donnée modifiée.
4. **Dates d'obtention massivement au 06/12** : rétro-attribution voulue du lot 2 (#38) ; rien inventé.

### Fichiers

- `public/js/main.js` : section « Rendu profil » réécrite (onglets, Aperçu, fiche statistiques, Compte en
  lignes + sous-vues, historique/Échap) ; badges : carte courte `_renderBadgesSummary` + vue dédiée
  `_renderBadgesPanel` (filtres, recherche, catégories repliées), lecture `/api/me/badges` partagée par les
  rendus simultanés ; `switchView(…, { profileTab, profileSub })` ; lien Collection → Badges ; retour Discord.
- `public/js/i18n.js` : nouvelles clés FR/EN/NL/ES (onglets, cases, fiche, lignes Compte, filtres) ;
  « Ce qui est visible » → « Confidentialité » ; « Série : » → « Série de minage : ».
- `i18n/it.json`, `public/js/locales/it.js` : pilote italien complet (38 clés).
- `public/css/style.css` : styles compacts (cases 3 colonnes, carte badges, filtres, catégories, lignes
  Compte), cibles tactiles ≥ 44 px.
- `server/content/changelog/2026-12-06-profil-compact.json` : entrée joueur (feature, minor, lien profile).
- Tests : `test/profile-compact-115.test.js` (nouveau), `test/e2e/profile-compact-115.e2e.js` (nouveau) ;
  adaptés : `profile-nav`, `badges`, `badges-v2-38`, `discord-link-104` (+ e2e `profile-settings`,
  `discord-link-104`) ; `badge-profile-38.e2e.js` marqué « mise en page remplacée par #115 ».

Aucune modification serveur, aucune migration, aucune règle d'attribution des badges, aucune économie.

### SHA, branche, procédure de test

- Branche : `feature/115-profil-compact` — commit `a88f129`, intégré dans `develop` par le merge `f1bbfcd` (SHA déployé).
- Tests automatiques : `npm test` (et `HOME=$(mktemp -d) npm test`).
- Parcours navigateur (serveur de test uniquement) :
  `DB_FILE=test-115.sqlite PORT=3115 node server/index.js` puis
  `DIG_E2E_BASE=http://127.0.0.1:3115 DIG_E2E_DB=<…>/server/data/test-115.sqlite NODE_PATH=<playwright-core> node test/e2e/profile-compact-115.e2e.js`
  → 109/109 contrôles (390×844 FR, 320×640 NL, 1280×900 FR, invité).

### Vérifications

- Tests locaux : `npm test` 1367/1367 sur le SHA de release `f1bbfcd` ; sur la branche : `npm test`
  puis `HOME=$(mktemp -d) npm test` verts (un échec `xss` venait de mon serveur de test sur le même port
  3115, rejoué vert seul après arrêt). 3 tests cassés au premier passage corrigés (pilote italien,
  collision de clé `filter_all`, motif CSS interdit par le guide des boutiques).
- Parcours Chromium : `profile-compact-115.e2e.js` 109/109 ; `profile-settings.e2e.js` 48/48 et
  `discord-link-104.e2e.js` 28/28 (adaptés aux onglets), sans erreur console.
- GitHub Actions : branche `a88f129` **success** (https://github.com/ReC82/Dig/actions/runs/47704008321),
  `develop` `f1bbfcd` **success** (https://github.com/ReC82/Dig/actions/runs/47704022150) ; run `main`
  `f1bbfcd` : voir le commentaire du ticket (en cours au moment du rapport).
- Version réellement servie : `/api/version` = `1.0.0+f1bbfcd` sur dig.lodygames.com et dig.lodylands.com.
- Impact données joueurs : aucun (client seulement, aucune écriture nouvelle).

Non vérifié : vrai téléphone Android (retour matériel simulé par le Précédent du navigateur), grossissement
du texte système, 430 px (couvert par 390 et 1280), compte réellement à 68/68 (logique : pas de prochain
objectif → la carte montre décompte + épinglés), Discord réellement ouvert (fermé en production).

### Déploiement

- SHA déployé : `f1bbfcd` (c9a3f5e → f1bbfcd, avance rapide de `main`, `npm ci` inutile).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-223931-pre-deploy-f1bbfcd.sqlite`.
- Copie de la base de production démarrée sur le port 3122 avec ce SHA : santé OK, version OK,
  empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`
  identiques avant/après ; copie supprimée.
- Aucune génération IA en cours avant le redémarrage (dernières écritures d'atelier à 12:07 UTC).
- Après déploiement : 200 sur les deux domaines, `/api/version` = `1.0.0+f1bbfcd`, journal sans erreur,
  `pragma quick_check` = ok, empreintes joueurs identiques à la sauvegarde pré-déploiement ; essai
  Chromium en invité sur la production (390 et 1280 px) : 3 onglets, lignes Compte, 0 erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep c9a3f5e` + `sudo systemctl restart dig`
  (aucune migration, base inchangée).
- Changelog joueur : `server/content/changelog/2026-12-06-profil-compact.json` (publié automatiquement
  10 min après la mise en service).

### Test fonctionnel à faire par le propriétaire (téléphone, compte « 26/68 »)

1. Touche le bouton personne : en haut « Aperçu | 🏅 Badges | Compte », plus de titre « PROFIL ».
   L'Aperçu tient sur ~1 écran : 6 petites cases, « 📊 Toutes mes statistiques », la carte badges
   (n / total, 🔥, 3 épinglés ou ton dernier badge, UN prochain objectif avec barre).
2. « Toutes mes statistiques » : « Récompense quotidienne : jour X / 7 » et « Série de minage : N jour(s) »
   sont bien deux lignes distinctes ; profondeur actuelle / record ; blocs à la main / détruits.
3. « Voir mes badges » : catégories repliées, filtres Obtenus / En cours / Tous, recherche ; déplie
   « Profondeur » ; touche un badge → fiche + épingler. Bouton retour Android → Aperçu, à la même hauteur.
4. Onglet Compte : 4 lignes sans défiler ; « Inviter des amis » → lien + Copier ; retour Android → liste ;
   « Confidentialité » → fiche public/privé ; « Paramètres du compte » → Paramètres.
5. Collection → « Voir mes badges et succès dans le Profil » → arrive sur l'onglet Badges ;
   « Retour » → Collection. Le minage continue normalement.

Attendu : aucune donnée changée (mêmes chiffres qu'avant, seulement mieux nommés et rangés).

Classement : **Après lancement** (confort UX, non bloquant MVP) — priorité P1 du propriétaire.

### Choix techniques faits seul

- Onglets plutôt qu'aperçu + raccourcis : le ticket propose les deux ; les onglets donnent 0 défilement
  vers Badges/Compte et réutilisent le style déjà validé de la Collection (#114).
- « Toutes mes statistiques » en **fiche** (la fenêtre d'objet existante) plutôt qu'accordéon : rien
  dans le défilement, Échap/fermeture déjà gérés, focus rendu au bouton.
- La case « Blocs à la main » de l'Aperçu lit le compteur **serveur** (validé, toutes saisons, celui des
  badges et du classement) plutôt que le compteur déclaré de l'appareil (#118).
- Une seule entrée d'historique tant que le Profil n'est pas sur l'Aperçu (même mécanisme que les mois
  de la Collection) ; elle est retirée en quittant la vue.
- Catégories toutes repliées par défaut, filtre « Tous » par défaut ; la recherche ne montre jamais un
  badge secret non obtenu.
- Clés de filtre nommées `badges.show_*` (une clé `filter_all` existe déjà dans le journal de minage).

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Facultatif : préférer « Obtenus » comme filtre par défaut de la
vue Badges ? Recommandation : garder « Tous » + catégories repliées.)

### Reste à faire

- Rien pour ce ticket après recette. Suggestion (non faite, hors périmètre) : afficher aussi les badges
  épinglés en miniatures dans la vue Badges pour gagner encore de la hauteur.
