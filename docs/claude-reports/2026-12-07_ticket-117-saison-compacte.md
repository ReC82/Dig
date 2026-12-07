# Ticket #117 — [P1][UX Saison] Classement au premier plan, points compacts, règles et historique à la demande

Lien : https://github.com/ReC82/Dig/issues/117

## Session du 06–07/12/2026 (nuit)

### État réel

**Déployé en production (SHA `5974d04`, 07/12 01:08, après la rotation S49 → S50) — en attente de recette** du propriétaire.

### Résultat — ce qui change pour le joueur

L'onglet **Saison** n'est plus une longue page : un en-tête court puis **trois onglets légers
« 🏆 Classement | 🏅 Récompenses | 📜 Historique »** (mêmes touches que Collection #114 et Profil #115,
collées en haut pendant le défilement). **Un seul panneau est dans le DOM** ; jamais des ancres.

- **En-tête** : un seul titre « Saison 49 · La Saison de Saint-Nicolas » (numéro sans l'année + thème
  réellement servi ; « Saison 44 · 2 » pour une clôture exceptionnelle). Plus de « SAISON — SAISON 49-2026 »
  ni de pavé « Thème de la semaine ». Une pastille « ⏳ Fin dans 9h 10min » ; la date exacte (jour, heure
  locale) s'affiche **au toucher**. Si la saison publie une collection : une pastille « 🎁 Voir la collection › »
  qui ouvre **Collection → Semaine** (le thème et le nombre d'objets ne sont plus répétés ici).
- **Classement** (par défaut) :
  - « 🏆 🌼 Ligue Mimosa · **Rang #1/3** » sur une ligne (palier seulement au-delà du premier) avec **un seul ?**
    (rubrique « Classement » : blocs validés à la main, premier arrivé en cas d'égalité, profondeur informative,
    Auto-Dig ne compte pas). La phrase de règle, le titre « Classement — blocs détruits manuellement » et la carte
    joueur qui répétait blocs + profondeur sont retirés.
  - Juste dessous, **une ligne de points** : « 🏅 **34 pts** · +100 possibles si le classement ne change pas
    Détails › » (ouvre Récompenses). Aucun gain promis.
  - Le classement : un seul en-tête de colonnes, **top 10 d'abord**, puis « Voir les 50 suivants (sur N) »
    (pages de 50 du serveur, rien n'est remplacé par un simple podium) ; si je suis plus loin, **ma ligne** est
    ajoutée après « ⋯ ». Toucher une ligne ouvre toujours la **fiche publique #107**.
  - En bas : « ⏭ Prochaine saison · 7 déc., 01:00 · <nom> » (uniquement pendant l'annonce servie par le serveur,
    détails — accroche, date complète, collection — au toucher) et « ℹ️ Comprendre les saisons › ».
- **Récompenses** : petite carte « Déjà crédités : 34 pts » | « Estimation fin de saison : +100 pts », la phrase
  de calcul (« Si la saison finissait maintenant : rang #1 sur 3 → … ») et « Estimation seulement : rien n'est
  acquis avant la clôture ». **Bannière « Crédit réel actif… » retirée** (en mode simulation, le bandeau
  « points pas encore crédités » reste). Barème et historique **repliés**. **Boutique de cadeaux** : affichée
  seulement si elle a des articles (ou des commandes), **sans** le grand guide « Où dépenser quoi ? » ; catalogue
  vide (cas actuel en production) → une ligne discrète « 🎁 Cadeaux à venir : tes points restent sur ton compte
  en attendant ». Aucun prix, lot ni promesse monétaire.
- **Historique** : « Touche une saison pour voir son podium et ton résultat officiel », **une ligne par saison
  close** (numéro, icône + thème, dates, **ma place officielle « #1 sur 2 »** seulement si elle figure au
  classement figé), **groupées par année** (année la plus récente ouverte, les autres repliées), 20 par page
  (« Charger les saisons plus anciennes »). Toucher une ligne charge **à la demande** le classement figé :
  mon résultat (+ points crédités), date du gel, podium, preuve publique (empreinte, lien).
- **Comprendre les saisons** (sous-vue « ‹ Saison ») : 4 sections courtes — 🔄 Remis à zéro (coins, profondeur,
  améliorations et niveau de pioche, boost de pièces en cours, classement) · ✅ Conservé (**gemmes jusqu'au
  plafond servi par le serveur, 100 aujourd'hui** ; fragments ; reliques ; bonus permanents ; collections,
  souvenirs et badges ; points) · 🏆 Classement (participation, ordre au mérite, profondeur informative, ligue
  avec son ?, gel à la date de fin) · 🏅 Récompenses (barème, non convertible, cadeaux à venir).
- **Navigation** : retour Android / Précédent / Échap = un niveau plus haut (Règles → onglet → Classement, focus
  rendu à la ligne d'origine) ; quitter l'onglet puis revenir → Classement. Le guide des boutiques des autres
  onglets (« Cadeaux › ») ouvre directement **Récompenses**.

**Mesures (Chromium réel, 100 participants, compte connecté)** — hauteur de la vue Saison :

| Écran | Avant (develop 36e5461) | Après | Points visibles |
|---|---|---|---|
| 390×844 | 2 646 px · 3,6 écrans · points à 3,0 écrans | 971 px · 1,2 écran | 1er écran |
| 320×640 | 2 671 px · 5,7 écrans · points à 4,6 écrans | 1 035 px · 1,6 écran | 1er écran |
| 1280×900 | 2 632 px · 3,4 écrans · points à 2,8 écrans | 896 px · 1,0 écran | 1er écran |

(360×780 ES : 1,3 écran ; 430×932 EN : 1,0 écran ; invité : 1,1 écran.) Rang, ligne des points et premières
lignes du classement sont visibles **sans défiler** sur toutes ces tailles.

### Audit « Saison 44-2026 » en double (point 7)

Pas un doublon : la saison id 6 « Saison 44-2026 » a été **close exceptionnellement le 30/10 à 15:45 UTC** sur
autorisation du propriétaire (#44, `season_end_changes` id 1 : « test réel du changement de saison et des crédits
#33 ») et la saison id 7 « Saison 44-2026 · 2 » a couvert le reste de la semaine 44 (30/10 15:45:01 → 01/11 23:59:59).
Les deux restent **deux entrées distinctes**, distinguées par leurs dates (heures affichées pour une saison de moins
de 6 jours : « 26 oct., 01:00 – 30 oct., 16:45 » / « 30 oct., 16:45 – 2 nov., 00:59 »). Rien n'est fusionné ni
supprimé ; historique, points, trophées et instantanés intacts.

### Fichiers

- `public/js/main.js` : section « Rendu vue Saison » réécrite (en-tête, onglets, panneaux Classement / Récompenses /
  Historique, sous-vue Règles, historique navigateur, Échap, clavier des onglets) ; `_standingsDetailHtml` (détail
  d'une saison close, ex-« Résultat — Saison N ») ; `_pointsHtml` (carte crédités / estimation) ; `_shopHtml` sans
  guide ; classement paginé (`_setSeasonLb`, `_lbRowHtml`) ; `switchView(…, { seasonTab })`, `_leaveSeason` ;
  guide des boutiques → Récompenses. Pictogrammes #67 conservés (« saison_resultat » sur l'onglet Historique,
  « info » sur « Comprendre les saisons »).
- `server/seasonArchive.js` (nouveau) + `GET /api/seasons/archive?page=` dans `server/index.js` : **lecture seule**,
  saisons closes paginées (20), thème si les thèmes sont publics, place officielle du joueur connecté lue dans
  `season_standings`. Aucune table créée, aucune écriture.
- `public/js/i18n.js` (FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (pilote italien 100 %).
- `public/css/style.css` : styles compacts (cibles ≥ 44 px pour les lignes et boutons).
- `server/content/changelog/2026-12-07-saison-compacte.json` : entrée joueur (feature, minor, lien `season`).
- Tests : `test/season-compact-117.test.js` (nouveau, 14 tests dont la route d'archives sur base temporaire),
  `test/e2e/season-compact-117.e2e.js` (nouveau, 175 contrôles) ; adaptés : `season-view`, `shop-guide`,
  `ui-icons` ; `season-points-fold-84d.test.js` supprimé (mise en page #84-D remplacée, ses cas — solde, estimation,
  barème, historique, boutique — sont couverts par `season-compact-117`) ; notes « remplacé par #117 » en tête de
  `season-player-fold.e2e.js` et `shop-guide.e2e.js`.

Aucune modification de règle, barème #33, idempotence, classement, promotions (#98), rotation (#48), courriels (#94),
saison, inventaire ni instantané. Aucune migration.

### SHA, branche, procédure de test

- Branche `feature/117-saison-compacte` : `15b8a2b` (refonte) + `ff651ac` (pictogrammes #67), intégrée dans `develop`
  par le merge **`5974d04`**.
- Tests automatiques : `npm test` et `HOME=$(mktemp -d) npm test`.
- Parcours navigateur (serveur de test uniquement) :
  `DB_FILE=test-117.sqlite PORT=3217 node server/index.js` puis
  `DIG_E2E_BASE=http://127.0.0.1:3217 DIG_E2E_DB=<…>/server/data/test-117.sqlite NODE_PATH=<playwright-core> node test/e2e/season-compact-117.e2e.js`
  → 175/175 (390×844 FR, 320×640 NL, 360×780 ES, 430×932 EN, 1280×900 FR, invité).

### Vérifications

- Tests locaux : branche `npm test` 1382/1384 au premier passage → 2 échecs #67 (pictogrammes `info` et `saison_resultat`
  plus lus par le jeu, dont `saison_resultat` appliqué en production) corrigés par `ff651ac` ; `develop` `5974d04` :
  `HOME=$(mktemp -d) npm test` **1384/1384** (sans clé IA) ; release `5974d04` : `npm test` **1384/1384**.
- Parcours Chromium (serveur de test) : `season-compact-117.e2e.js` **175/175**, aucune erreur console, aucun défilement horizontal.
- GitHub Actions : branche `ff651ac` **success** (https://github.com/ReC82/Dig/actions/runs/47713554155) ; `develop` `5974d04`
  **success** (https://github.com/ReC82/Dig/actions/runs/47714620098) ; run `main` : voir le commentaire du ticket.
- Version réellement servie : `/api/version` = `1.0.0+5974d04` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- Production en invité (lecture seule, 390×844) : titre « 🕳️ Saison 50 · Grottes et dés », classement « Aucun joueur actif »
  (S50 commencée à 01:00), Historique « Saison 49 · 🎁 La Saison de Saint-Nicolas 30 nov. – 7 déc. », … ; aucune erreur.
- Impact données joueurs : aucun (client + une route de lecture).

Non vérifié : vrai téléphone Android (retour matériel simulé par le Précédent du navigateur) ; grossissement du
texte système ; saison réellement « gelée » #98 et semaine à cheval sur l'année (couvertes par le rendu : le titre et
les dates viennent du serveur, l'année des archives est celle de la fin) ; plus de 20 saisons réelles (pagination
testée sur base temporaire avec 24 saisons).

### Déploiement

- **Attendu la rotation S49 → S50** (07/12 01:00, consigne du ticket) et vérifié avant de déployer (lecture seule) :
  S49 (id 12) close, classement figé 01:00:34 (4/4 classés, merit-v2), **0 promotion (pause #98 appliquée)**, points
  attribués (live, 4 joueurs), S50 (id 13) « Grottes et dés » active, courriels #94 `end:12` et `start:13` **envoyés**.
- Copie de la base de production + serveur release `NODE_ENV=production` (port 3122) : `/health` ok, version `5974d04`,
  `/api/seasons/archive` répond ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques** avant/après démarrage ; copie supprimée.
- `main` avancé `8b67d25 → 5974d04` (avance rapide), `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `~/backups/dig/dig-20261207-010830-pre-deploy-5974d04.sqlite`, `npm ci` inutile, santé + version OK à 01:08:33.
- Après déploiement : 200 sur les deux domaines, `pragma quick_check` = ok, journal sans erreur, empreintes joueurs
  identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 8b67d25` + `sudo systemctl restart dig` (aucune migration à défaire).

### Test fonctionnel à faire par le propriétaire (téléphone)

1. Ouvrir **Saison** : un titre court « Saison 50 · Grottes et dés » (ou le thème réellement servi), « ⏳ Fin dans … »
   (toucher → date exacte), puis les onglets ; **Classement** est sélectionné.
2. Sans défiler : « 🏆 Ligue … · Rang #n/N », la ligne « 🏅 x pts · +y possibles… Détails › » et les premiers
   joueurs. Toucher un pseudo → fiche publique (#107) ; « Retour » la ferme.
3. Toucher « Détails › » → **Récompenses** : « Déjà crédités » et « Estimation fin de saison » séparés, plus de
   « Crédit réel actif », « 🎁 Cadeaux à venir » (catalogue vide). Bouton retour du téléphone → Classement.
4. **Historique** : une ligne par saison (deux « Saison 44 » avec des dates différentes), 2026 déplié ; toucher
   « Saison 49 » → podium + ton résultat officiel + points crédités.
5. **Classement → « ℹ️ Comprendre les saisons »** : 4 sections courtes ; Retour → Classement.
6. Si une collection de la semaine est publiée : la pastille « Voir la collection » ouvre Collection → Semaine.

Attendu : page d'environ un écran sur téléphone (au lieu de 4 à 6), aucun texte répété, aucune promesse de gain.

**Classement MVP : « Après lancement »** (lisibilité ; utile pour la compétition des collègues dès S50, non bloquant).

### Choix techniques faits seul

- **Onglets plutôt que cartes repliables** (option recommandée du ticket) : même composant que Collection et Profil,
  un seul panneau dans le DOM.
- **Ligne des points juste sous le rang** (et non sous le classement) : avec 100 joueurs, elle tombait à 3 écrans ;
  le ticket demande de mesurer le nombre d'écrans avant de voir classement *et* points.
- **Top 10 puis « Voir les 50 suivants »** : pas un podium, mais un premier écran utile ; la page serveur de 50 est
  réutilisée (aucune nouvelle requête tant que des lignes chargées restent à montrer).
- **Nouvelle route `/api/seasons/archive`** (lecture seule) : l'historique servi par `/api/seasons/current` est limité
  à 6 saisons et n'a pas la place officielle ; le détail réutilise `/api/seasons/:id/standings` (à la demande).
- **Règles exactes du code** : gemmes « jusqu'à {gemsCap} » (le client plafonne à la rotation), « boost de pièces en
  cours » (seul boost remis à zéro), collections/badges ajoutés au « Conservé » (jamais touchés à la rotation).
- **Prochaine saison** : uniquement `next` servi par le serveur (annonce J-1) — jamais le candidat #112.
- **Déploiement après la rotation S49 → S50 du 07/12 01:00** (ticket : « ne pas bloquer la rotation imminente »).

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### Éléments restant à réaliser

- Rien pour ce ticket hors recette. À noter : une saison close s'affiche « 30 nov. – 7 déc. » car elle finit le lundi
  à 00:59 heure de Bruxelles (dates exactes, pas une erreur). Suggestions (non faites, hors périmètre) : re-rendre l'onglet Saison au changement
  de langue (comportement préexistant : rendu au prochain affichage) ; guide des boutiques des autres onglets : masquer
  « Cadeaux » tant que le catalogue est vide.
