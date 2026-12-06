# Ticket #38 — [P2] Badges et succès honorifiques : progression, collection et administration

- Lien : https://github.com/ReC82/Dig/issues/38
- Branche : `feature/38-badges-succes`
- Session DIGORCH du 30/10/2026 (soir)
- Classement : **Après lancement**. Le MVP fonctionne sans les badges : ils servent la motivation et ne bloquent rien.

## 1. État réel

**Déployé en production (SHA `b2135a3`) — en attente de recette.** Dernier lot (06/12/2026, 02:26 Bruxelles) : **lot 2 demandé par le propriétaire le 05/12** — catalogue étendu (65 nouveaux badges visibles), séries de jours consécutifs, rubrique **Profil → Badges et succès**, badges épinglés ; voir la section « 06/12/2026 » en fin de document. Lots précédents : recettes #38-C/#38-E (`8d03dbb`, 04/11), recette #38-A (03/11), création IA (`a7919e6`, 03/11), UX commune (`6e6f58a`, 31/10), première livraison (`bee0df4`, 30/10). Recettes #38-E/F/G validées par le propriétaire.

## 2. Résultat

Le jeu dispose désormais d'un système de **badges purement honorifiques** :
- aucun badge ne donne de pièces, de gemmes, de fragments, de reliques, de points de récompense ni de place au classement ;
- le module n'écrit dans aucune table économique, et un test le vérifie ;
- chaque badge est attribué **une seule fois** par le serveur, à partir de statistiques qu'il borne lui-même ;
- le joueur reçoit un toast discret, qui n'interrompt pas le minage et reste consultable dans l'historique des notifications (#26).

### Ce que voit le joueur
Dans l'onglet **📦 Collection**, une nouvelle section **« 🏅 Badges et succès »** apparaît sous les reliques :
- le compteur « 1 / 3 obtenus » et la mention « Suivi depuis le 30/10/2026 » ;
- une carte par badge, avec icône, nom et description ;
- pour un badge obtenu : la date d'obtention, avec un liseré doré ;
- pour un badge à obtenir : une barre de progression chiffrée (« 7 / 100 ») ;
- pour un badge secret : « Badge secret » tant qu'il n'est pas obtenu ;
- pour un événement : le bandeau « Événement jusqu'au … » ;
- pour un badge archivé mais obtenu : le bandeau « Retiré ».

Les badges sont disponibles en FR, EN et NL. L'affichage est responsive : une colonne sur smartphone, plusieurs sur PC. Un joueur non connecté voit « Connecte-toi pour suivre tes badges ».

### Première série (proposée, pas un barème définitif)
| Badge | Condition | État |
|---|---|---|
| 🕳️ Cent mètres sous terre | profondeur ≥ 100 m | **actif** (exemple demandé) |
| 🪨 Tailleur de pierre | 100 blocs de pierre | **actif** (exemple demandé) |
| ⛰️ Cinq cents mètres / 🌋 Le kilomètre | profondeur ≥ 500 / 1 000 m | désactivé, à valider |
| ⛏️ Mille coups de pioche | 1 000 blocs minés | désactivé, à valider |
| 🧭 Explorateur | 10 types de blocs différents | désactivé, à valider |
| 🧰 Premier trésor | 1 coffre ouvert en minant | désactivé, à valider |
| 📆 Une semaine à la mine | 7 jours de jeu distincts | désactivé, à valider |

Comme le demande le ticket, les paliers supplémentaires ne deviennent pas un barème approuvé sans ton retour. Ils existent en base mais restent **désactivés** : un clic sur « Activer » dans le panel suffit.

### Panel admin : onglet « 🏅 Badges »
- **Créer et modifier** un badge :
  - identifiant stable (non modifiable), catégorie, condition et seuil ;
  - type de bloc, choisi dans le catalogue publié de #37 ;
  - icône emoji, et image facultative (`/media/blocks|icons/…`, `/assets/…`, images de #39) ;
  - visibilité (visible ou secret), statut, dates d'événement en UTC, ordre d'affichage ;
  - nom et description en FR (obligatoire), EN, NL et ES.
- **Prévisualiser** : le badge est validé (la liste des erreurs s'affiche), puis l'aperçu indique combien de joueurs suivis rempliraient déjà la condition et combien sont à mi-chemin.
- **Activer, désactiver ou archiver** un badge, avec confirmation. Rien n'est jamais supprimé : les joueurs qui ont obtenu un badge le gardent, même s'il est archivé. La liste indique pour chaque badge le nombre de joueurs qui l'ont obtenu.
- Un **journal** conserve chaque action : création, modification (avant et après), statut. Il complète le journal d'audit général de #25.

## 3. Statistiques fiables (audit et choix)

**Audit de l'existant.** Le jeu est simulé dans le navigateur. Côté serveur, une seule statistique est fiable : la **profondeur retenue**. Elle est validée par #9 et bornée par le budget de dégâts de #25 (`player_depth_tracking.accepted_depth`). Il n'existait **aucun compteur par minerai**, ni côté client ni côté serveur.

**Choix retenu.** Un bloc détruit fait descendre d'un mètre. Le nombre de mètres retenus par le serveur borne donc le nombre de blocs que le joueur a pu réellement miner. Le traitement se fait en trois temps :
1. Le client tient des compteurs cumulés par type de bloc (`stats.minedByType`), inclus dans la sauvegarde.
2. À chaque sauvegarde, le serveur ne crédite que l'**écart** depuis la dernière valeur vue, et dans la limite des **mètres nouvellement retenus**. Le surplus reste en attente : il n'est jamais crédité sans mètre validé.
3. Les écarts sont refusés pour un type inconnu, un type dont la profondeur d'apparition n'est pas atteinte (par exemple du diamant à 50 m), un identifiant mal formé ou un nombre négatif ou décimal.

Si le compteur du joueur diminue (réinitialisation, autre appareil), le serveur prend la nouvelle valeur comme référence, sans crédit en double.

**Statistiques suivies :**
- `max_depth` : profondeur retenue, jamais la valeur déclarée ;
- `blocks:<type>` : blocs crédités par type ;
- `blocks_total` : total des blocs crédités ;
- `chests_opened` : blocs crédités de catégorie « coffre » ;
- `distinct_types` : nombre de types crédités ;
- `play_days` : jours distincts (Europe/Brussels) avec au moins un bloc crédité.

**Aucune rétroactivité.** Tout le suivi part de l'activation : pas de compteur reconstitué, pas de badge offert. La profondeur d'une saison précédente ne compte pas. Après le déploiement, un joueur déjà à plus de 100 m dans la saison en cours obtient « 100 m » à sa prochaine sauvegarde : c'est sa profondeur actuelle validée, pas une reconstitution.

**Limite honnête.** Le serveur ne peut pas vérifier *quel* type a été miné, puisque le tirage se fait dans le navigateur. Un tricheur pourrait déclarer « pierre » pour des blocs de terre, mais jamais plus de blocs que de mètres validés, et jamais un type hors de portée. Une vérification complète supposerait de rejouer le tirage côté serveur (graine #35), ce qui relève du lot C/D de #25 ; c'est à décider plus tard si les badges prennent de la valeur.

**Événements.** Un badge daté ne s'obtient qu'entre son début et sa fin. Ses compteurs partent de la valeur du joueur à sa première sauvegarde pendant la période, si bien que rien de ce qui a été fait avant ne compte. Un badge obtenu le reste après la fin de l'événement.

## 4. Changements

| Fichier | Changement |
|---|---|
| `server/badges.js` (nouveau) | Tables **en ajout seul** : `badges`, `player_badges` (clé user+badge, `INSERT OR IGNORE`), `badge_player_stats`, `badge_tracking`, `badge_event_baselines`, `badge_audit`, `badge_meta`. Première série (une seule fois). Validation, CRUD, statut, aperçu, journal, moteur d'attribution (une transaction), vue joueur. |
| `server/index.js` | `badges.init()` au démarrage ; `badges.processSave()` après chaque sauvegarde acceptée (erreur isolée, ne bloque jamais la sauvegarde) ; `badgesEarned` dans la réponse ; `GET /api/me/badges` ; `GET/POST /api/admin/badges`, `POST /api/admin/badges/preview`, `GET /api/admin/badges/audit`, `PUT /api/admin/badges/:id`, `POST /api/admin/badges/:id/status` |
| `public/js/gameState.js`, `save.js` | `stats.minedByType` (sauvegardé, rechargé ; ancienne sauvegarde → `{}`) |
| `public/js/main.js` | Compteur par type à chaque bloc détruit (manuel ou Auto-Dig) ; toast « Badge obtenu : … » historisé ; `renderBadges()` (texte échappé) |
| `public/index.html`, `css/style.css`, `js/i18n.js` | Section Badges dans Collection, styles, textes FR/EN/NL |
| `public/admin/index.html`, `admin.js` | Onglet 🏅 Badges (rendu DOM sûr, sans `innerHTML` dynamique, conforme à #15) |
| `test/badges.test.js` (nouveau) | 11 tests (voir § 5) |

## 5. SHA, tests et procédure

- Commit : `475dc74` (branche `feature/38-badges-succes`)
- **SHA sur `develop` : `bee0df4`** (fusion `--no-ff`)
- `npm test` : **346/346** sur la branche, sur `develop` et dans la release du SHA exact `bee0df4` (aucun échec, aucun nouveau passage nécessaire).

Les 11 tests de `test/badges.test.js` :
1. Première série : seuls 2 badges sont actifs, et une nouvelle initialisation n'écrase pas les choix de l'admin.
2. Pierre ×100 : 150 déclarés pour 60 m retenus donnent 60 crédités ; à 130 m, les deux badges sont obtenus ; ensuite, plus aucune seconde attribution.
3. Compteurs forgés ignorés : type inconnu, diamant à 50 m, nombre négatif ou décimal, profondeur déclarée de 1e9, saison différente.
4. Compteur client remis à zéro : nouvelle référence, sans double crédit.
5. Total, coffres, types distincts et jours de jeu (un jour sans bloc ne compte pas) ; progression chiffrée ; badge désactivé invisible.
6. **Aucune récompense économique** : `users`, `user_saves` et `season_rankings` restent identiques à l'octet près.
7. Archivage : le badge obtenu est conservé, plus aucune attribution ; après réactivation, l'attribution reprend.
8. Événement : ce qui précède la période ne compte pas ; badge secret masqué ; badge conservé après la fin ; un joueur arrivé après la fin ne l'obtient pas.
9. Admin : validation (7 erreurs ou plus), identifiant unique (409), aperçu, modification, 404 et 400, journal.
10. HTTP : 401 sans clé ou sans session, création par l'API, badge obtenu via `POST /api/me/save` avec la profondeur réellement validée, une seule attribution, pièces inchangées, archivage conservé, journal.
11. Client : compteur, section, textes FR/EN/NL et échappement.

**Essai navigateur** (Chromium headless, port 3101, base de test, badge d'essai « 3 blocs » créé par l'API admin) :
- smartphone 390×844 en NL et PC 1280×900 en FR ;
- vrais clics sur le bloc, puis sauvegarde ;
- résultat : toast « Badge behaald: Eerste houwen » / « Badge obtenu : Premiers coups » présent dans l'historique #26 ; section Badges « 1 / 3 obtenus », progression 7 / 100 et 1 / 100 ;
- onglet admin : liste, journal et validation affichés ;
- aucune erreur JavaScript.

## 6. Données des joueurs et déploiement

- **Migration** : 7 tables ajoutées, 8 badges insérés une seule fois. Aucune table existante n'est modifiée, aucune sauvegarde n'est réécrite. Le champ `stats.minedByType` est simplement ajouté par le client.
- **Désactivation possible sans redéploiement** : passer les badges en « désactivé » dans le panel.

### Déploiement
- **SHA déployé : `bee0df4`** (avance rapide de `main` `df570a3` → `bee0df4`, `scripts/deploy.sh` de la release), le 30/10/2026 à 22:02 (Bruxelles).
- **Sauvegarde avant déploiement (vérifiée)** : `~/backups/dig/dig-20261030-220248-pre-deploy-bee0df4.sqlite`.
- **Essai préalable sur une copie de la base de production**, avec `NODE_ENV=production` :
  - `/health` OK, `/api/version` = `1.0.0+bee0df4` ;
  - 8 badges créés, 0 attribué ;
  - second démarrage : 8 badges et 1 entrée de journal, la migration est idempotente ;
  - empreintes (lignes + hachage de toutes les colonnes) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après ;
  - copie supprimée ensuite.
- **Vérifications après le déploiement** :
  - les deux domaines répondent 200 avec la version `1.0.0+bee0df4` ;
  - `/api/me/badges` et `/api/admin/badges` renvoient 401 sans session ou sans clé ;
  - `journalctl` ne montre aucune erreur ;
  - `pragma quick_check` = ok ;
  - empreintes joueurs **identiques** à celles de la sauvegarde pré-déploiement ;
  - Chromium sur la production, smartphone (lodylands) et PC (lodygames) : la section « 🏅 Badges et succès » s'affiche et un visiteur voit « Connecte-toi pour suivre tes badges », sans erreur JavaScript.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep df570a3 && sudo systemctl restart dig`. Les tables ajoutées sont ignorées par l'ancien code, et la base n'est jamais restaurée.

### Test fonctionnel à faire par le propriétaire (5 min)
1. Recharger le jeu (PC ou téléphone), connecté, puis jouer 1 à 2 minutes.
2. Ouvrir **📦 Collection** et descendre jusqu'à **« 🏅 Badges et succès »**. Attendu :
   - « Cent mètres sous terre » est **obtenu** si tu es au-delà de 100 m dans la saison en cours, sinon la progression « x / 100 » s'affiche ;
   - « Tailleur de pierre » affiche « n / 100 », en partant de 0 au déploiement (aucune rétroactivité) ; il augmente quand tu mines de la pierre.
3. À l'obtention : un toast « 🕳️ Badge obtenu : … » apparaît sans gêner le minage, et on le retrouve dans ⚙ → Historique des notifications.
4. Recharger, puis se reconnecter : le badge est toujours là, avec sa date, et **pas de second toast**. Pièces, gemmes et classement restent inchangés.
5. Côté admin, `/admin/` → 🏅 Badges :
   - créer un badge d'essai « 3 blocs minés », actif ;
   - « Prévisualiser » ;
   - miner 3 blocs, puis attendre au plus 12 s : le badge arrive ;
   - l'**archiver** : il reste dans ta collection avec la mention « Retiré ».
6. Changer de langue (EN/NL) : les textes sont traduits.

## 7. Choix techniques faits seul

- **Section dans Collection plutôt qu'un 7ᵉ onglet** : la barre du bas compte déjà 6 boutons sur 390 px. Les badges sont des objets de collection.
- **Mètres retenus comme budget** : c'est la seule statistique déjà validée côté serveur et bornée physiquement (#25). Aucun nouveau calcul anti-triche n'est inventé.
- **Seuls les deux exemples demandés sont actifs**, les autres paliers restent en brouillon désactivé (consigne du ticket).
- **Coffres** : seuls les coffres-blocs minés comptent. Les coffres achetés en boutique n'ont pas été branchés, pour rester dans le périmètre ; c'est une extension simple si tu la souhaites.
- **Mise en avant sur le profil** : non réalisée. Il n'existe pas de page de profil public à ce jour (voir § 8).
- **Modification de la condition d'un badge d'événement** : les points de départ des joueurs pour ce badge repartent de zéro. C'est une donnée technique interne, pas une progression du joueur.
- **Dates d'événement saisies en UTC** (comme la boutique).

## 8. Décisions demandées au propriétaire

Aucune n'est bloquante : la livraison fonctionne telle quelle.
1. **Paliers à activer** : 500 m, 1 000 m, 1 000 blocs, 10 types, premier coffre, 7 jours. Options : activer tout, une partie, ou modifier les seuils. *Recommandation : activer « Premier trésor », « Explorateur » et « 500 m » maintenant, garder le reste pour plus tard.*
2. **Badges mis en avant** (3 au maximum) : où les afficher ? Options : (a) à côté du pseudo dans le classement de la Saison ; (b) sur une future page de profil ; (c) pas pour l'instant. *Recommandation : (a), après lancement.*
3. **Coffres achetés en boutique** : doivent-ils compter dans « coffres ouverts » ? *Recommandation : non, pour que le badge récompense le minage et pas les dépenses.*

## 9. Reste à réaliser (tout « Après lancement »)

- Mise en avant de badges (selon la décision 2) et affichage des badges des autres joueurs.
- Icônes dédiées aux badges (#40, atelier d'icônes) : pour l'instant ce sont des emoji, et le champ image est prêt.
- Textes en espagnol avec #42 : le champ ES existe déjà côté admin.
- Vérification complète du type miné, en rejouant le tirage côté serveur (lot C/D de #25), si les badges prennent de la valeur.
- Badges « participation à un événement » liés aux événements de #37 étape C, quand ils existeront. Les badges datés couvrent déjà le cas d'Halloween.


---

## Mise à jour du 31/10/2026 (soir) — UX commune du panel et création de badges par IA

Ce lot répond à la demande du propriétaire du 31/10 à 20:19 ([commentaire](https://github.com/ReC82/Dig/issues/38#issuecomment-6548642561)) : appliquer à l'onglet Badges la même UX que le reste du panel, et proposer une création assistée par IA.

### État réel
**Déployé en production (SHA `6e6f58a`) — en attente de recette.** Classement : **Après lancement** (panel admin uniquement, rien ne change pour les joueurs).

### Ce qui change dans le panel admin (onglet 🏅 Badges)
- **La page montre d'abord les données.** On voit la liste des badges : miniature (image ou emoji), nom, identifiant, condition, statut, visibilité, période et nombre de joueurs qui l'ont obtenu. Une recherche et des filtres (catégorie, statut, « sans image ») sont disponibles. **Aucun formulaire n'est affiché par défaut.** Le texte d'explication et la liste des critères suivis sont dans « Comment ça marche ? » (replié). Le journal est replié lui aussi.
- **Ouvrir un badge.** Un clic sur une ligne (ou Entrée / Espace) ouvre la **fiche** du badge. Elle est organisée en sections : Identité, Critère de déblocage (avec une aide sur ce que mesure le critère), Textes FR/EN/NL/ES, Visuel, Période d'événement. Un **aperçu joueur** se met à jour pendant la saisie. Depuis la fiche, on peut Vérifier (combien de joueurs l'obtiendraient), Enregistrer, Activer ou Désactiver, Archiver, ou 🎨 Illustrer dans l'atelier. Si le badge est actif, l'enregistrement demande une confirmation. Échap, ✕ ou Annuler ferment la fiche sans rien modifier.
- **Bouton « ＋ Ajouter un badge »** : il propose « ✨ Créer avec l'IA » ou « ✍ Créer manuellement ». **Un nouveau badge est toujours enregistré désactivé.** Le choix « Actif » a disparu de la création : on active ensuite depuis la fiche.
- **Création avec l'IA.** L'admin écrit une description libre. Un seul appel texte a lieu, en arrière-plan (≈ 20 à 60 s ; on peut fermer la fiche). La proposition s'ouvre ensuite dans la même fiche, entièrement modifiable. Elle comprend : un nom et une description dans les quatre langues, un emoji, une catégorie, une visibilité, une période d'événement facultative, une consigne d'illustration (en anglais) et un **critère choisi uniquement parmi ceux que le serveur suit réellement** : profondeur retenue, blocs au total, blocs d'un type publié, types différents, coffres ouverts en minant, jours de jeu distincts.
  - Les demandes impossibles sont **signalées** comme « Non pris en charge » (par exemple « 7 jours d'affilée » : seuls les jours distincts sont suivis ; ou des pièces gagnées). Aucun suivi n'est inventé.
  - Un critère inconnu ou un type de bloc inexistant **bloque l'enregistrement** tant que l'admin ne l'a pas corrigé.
  - « Enregistrer comme badge désactivé » crée le badge (désactivé) et transmet la consigne d'illustration à l'atelier. **Rien n'est jamais activé automatiquement**, et aucune image n'est générée à ce moment-là.
  - Les propositions déjà faites restent dans « ✨ Propositions IA » (replié, visible seulement s'il y en a).
- **Atelier d'icônes (#40).** Les badges non archivés font maintenant partie des icônes de l'atelier (famille « Badges »). L'image se génère **une par une**, sur action explicite, avec le gabarit « objet » et la référence de style commune. Comme un badge n'a pas de brouillon, on ne peut appliquer une image à un badge **actif** qu'après une confirmation explicite (elle devient visible tout de suite). Sur un badge désactivé, l'image attend son activation.

Captures (serveur de test, IA en mode factice) :
- liste : `docs/claude-reports/img/2026-10-31_ticket-38-ux-desktop-list.png`
- relecture d'une proposition IA : `docs/claude-reports/img/2026-10-31_ticket-38-ux-desktop-proposal.png`
- atelier sur un badge : `docs/claude-reports/img/2026-10-31_ticket-38-ux-desktop-studio.png`
- nouvelle fiche sur smartphone (390 px) : `docs/claude-reports/img/2026-10-31_ticket-38-ux-mobile-new.png`

### Fichiers
- `server/badgeAi.js` (nouveau) : propositions, normalisation, contrôle des critères, enregistrement en badge désactivé.
- `server/index.js` : routes `GET /api/admin/badges/ai`, `POST|GET|PUT|DELETE /api/admin/badges/ai/proposals[/:id]`, `POST …/:id/draft` (toutes avec `requireAdmin`).
- `server/iconStudio.js` : nouvelle famille `badge:` (cibles, consigne par défaut, application protégée par « live » sur un badge actif).
- `server/badges.js` : export de `VISIBILITY`.
- `public/admin/index.html`, `public/admin/admin.js` : onglet refait sur le socle commun (`admDialogSetup` / `admDialogOpen` / `admRowOpen`, écrit pour #37).
- `test/badge-ai.test.js` (nouveau, 8 tests).

### SHA et tests
- Branche `feature/38-badges-succes`, commit `4d6a092` ; **develop `6e6f58a`** (merge).
- `npm test` : **400/400** sur la branche, sur develop et sur la release `6e6f58a`.
- Essai Chromium (serveur de test, port 3101, base de test, IA factice), avec de vrais clics et le clavier :
  - PC 1280×900 et smartphone 390×844 ;
  - aucun formulaire visible par défaut ; le filtre fonctionne ; la fiche s'ouvre au clavier ;
  - parcours IA complet : proposition, avertissement « jours consécutifs », création d'un badge désactivé, ouverture de l'atelier ;
  - un identifiant déjà pris est refusé et la fiche reste ouverte ;
  - pas de défilement horizontal sur smartphone ; aucune erreur JavaScript.
- Copie de la base de production démarrée deux fois en `NODE_ENV=production` : migration idempotente, empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `badges` et `player_badges` identiques avant et après. Seul ajout : la table `badge_ai_proposals`.

### Déploiement
- Avant le déploiement, aucune génération IA n'était en cours en production (un redémarrage l'aurait interrompue).
- `main` a été avancé en avance rapide de `5ad36b1` à `6e6f58a`, puis `scripts/deploy.sh` (celui de la release) a été lancé.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261031-225525-pre-deploy-6e6f58a.sqlite`.
- Vérifications : les deux domaines répondent 200 avec la version `1.0.0+6e6f58a` ; `/api/admin/badges/ai` répond 401 sans clé ; journal sans erreur ; `quick_check` ok ; empreintes de production identiques à la sauvegarde ; nouveau panel servi.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 5ad36b1` puis `sudo systemctl restart dig` (aucun changement de dépendances). La table ajoutée peut rester en place, elle est sans effet.

### Impact sur les données des joueurs
Aucun. Une seule table est ajoutée (`badge_ai_proposals`). Aucun badge n'a été activé ou modifié, et aucune attribution n'a eu lieu.

### Test fonctionnel à faire par le propriétaire (panel admin → 🏅 Badges)
1. Ouvrir l'onglet : la liste des 8 badges s'affiche, sans formulaire. Taper « pierre » dans le filtre : seul « Tailleur de pierre » reste.
2. Cliquer sur « Cinq cents mètres » : la fiche s'ouvre. Appuyer sur Échap : la fiche se ferme et rien n'a changé.
3. Cliquer sur « ＋ Ajouter un badge », puis « ✨ Créer avec l'IA ». Décrire par exemple « un badge pour ceux qui minent 7 jours d'affilée pendant les vacances », puis « Proposer un badge ». Après 20 à 60 s, la fiche affiche la proposition. Résultat attendu : un critère pris en charge (par exemple jours de jeu distincts) et l'avertissement « Non pris en charge : jours consécutifs… ». Corriger un texte, puis « Enregistrer comme badge désactivé » : le badge apparaît dans la liste, avec le statut désactivé.
4. Ouvrir ce badge, puis « 🎨 Illustrer dans l'atelier » : la fiche de l'atelier s'ouvre avec la consigne proposée. Générer une image uniquement si vous le souhaitez (une par action). « Conserver » l'applique au badge désactivé.
5. Facultatif : activer le badge depuis sa fiche (une confirmation est demandée).

### Choix techniques faits seul
- **Brouillon d'un badge = badge désactivé.** Les badges n'ont pas de catalogue brouillon/publié comme les blocs ou les collections. Un badge désactivé n'est jamais attribué : c'est le brouillon le plus simple, sans nouvelle notion à apprendre.
- **Une seule fiche** pour la consultation, la création manuelle et la relecture d'une proposition IA. Cela évite de dupliquer le formulaire.
- **Critère « impossible » = condition vide** dans la proposition. Le serveur refuse de l'enregistrer : l'IA ne peut pas faire passer un critère inventé.
- **Image d'un badge actif = accord explicite (« live »)**, parce qu'il n'existe pas de publication différée pour les badges.
- Proposition texte via `blockAi.guardedJson`, partagée avec #37 et #39 : clé côté serveur, un appel à la fois, quota, plafond et journal communs. Aucune nouvelle infrastructure.

### Décisions demandées au propriétaire
Les questions du 30/10 restent ouvertes (aucune n'empêche ce lot) :
1. Quels paliers activer parmi 500 m, 1 000 m, 1 000 blocs, 10 types, premier coffre et 7 jours ? Recommandation : Premier trésor, Explorateur, 500 m.
2. Où mettre en avant 3 badges ? Recommandation : à côté du pseudo dans le classement Saison, après le lancement.
3. Les coffres achetés en boutique comptent-ils dans « coffres ouverts » ? Recommandation : non (c'est le comportement actuel).

### Restes à faire (Après lancement)
- Nouvelles métriques, si vous le souhaitez : jours consécutifs, collection complétée (#39). Elles demandent un suivi serveur supplémentaire et ne sont pas inventées ici.
- Dans l'atelier, la mention « Actuelle en jeu » s'affiche aussi pour un badge désactivé. C'est cosmétique.


---

## Mise à jour du 03/11/2026 — recette du 02/11 : ergonomie de la création de badge par IA

### État réel

**Déployé en production (SHA `a7919e6`) — en attente de recette.** Mis en ligne le 03/11/2026 à 06:51 (Bruxelles). Classement : **Après lancement** (outil d'administration ; n'affecte pas les joueurs).

### Retour du propriétaire (02/11)

Recette partiellement validée : le choix IA/manuel fonctionne et la proposition remplit les traductions et le critère. En revanche, la création par IA ouvrait tout de suite un long formulaire technique presque vide (« Proposition IA n° 1 ») avec le bandeau « Génération en cours ». Les champs se remplissaient ensuite d'un coup. Le passage de « n° 1 » à « n° 2 » n'était pas expliqué, et des dates d'événement semblaient préremplies.

### Constats

- **Dates 2026-10-31 → 2026-11-02** : ce n'étaient **pas des valeurs**, mais des textes d'exemple grisés dans les champs vides. En production, les deux propositions du 02/11 n'ont ni début ni fin. Ces exemples prêtaient à confusion : ils sont supprimés.
- **N° 1 puis n° 2** : ce sont deux propositions distinctes, demandées à une minute d'intervalle avec la même description. Chaque clic sur « Proposer » crée une nouvelle proposition numérotée. Ce n'était pas un changement de fiche, mais rien ne l'expliquait.

### Ce qui change (panel → 🏅 Badges)

1. **Après « ✨ Proposer un badge »**, une **vue d'attente légère** s'ouvre, sans aucun champ. Elle affiche la demande, le n° de proposition, « Génération en cours… », le temps écoulé (« Demandée il y a 12 s, en général 20 à 60 s ») et un bouton « Fermer (la génération continue) ». Fermer ne perd rien : la proposition reste dans « ✨ Propositions IA ».
2. **À la fin**, la même fenêtre passe d'elle-même en **fiche de relecture synthétique**, avec l'annonce « Proposition prête ». Elle montre :
   - l'aperçu du badge (emoji ou image), son nom et sa description ;
   - la condition exacte (par exemple « Profondeur ≥ 100 m — profondeur maximale retenue par le serveur ») ;
   - la visibilité ;
   - la période (« Permanent (aucune période) » par défaut) ;
   - l'état (« Sera enregistré désactivé ») ;
   - la catégorie et l'identifiant ;
   - les problèmes et les avertissements ;
   - la raison du critère.

   Les **traductions** et la **consigne d'illustration** sont dans des sections repliées.
3. **Boutons** : **« Conserver en brouillon »** (bouton principal : crée le badge désactivé), « Modifier », « ↻ Refaire la proposition », « Annuler la proposition » et « Fermer ». Le **formulaire complet n'apparaît qu'après « Modifier »**.
4. **Aucun changement impromptu** : le suivi automatique ne met à jour que la vue de relecture, qui n'a aucun champ de saisie. La fiche « Modifier » n'est jamais remplacée, même pendant un cycle de suivi (vérifié en navigateur : les saisies restent).
5. **Numérotation expliquée** : la relecture indique « proposition n° X ». Si la même demande a déjà été proposée, elle l'affiche (« Même demande déjà proposée : n° 1 »). La liste « ✨ Propositions IA » montre le n° de chaque proposition.
6. **« Refaire la proposition »** : nouvelle route `POST /api/admin/badges/ai/proposals/:id/redo`. Une nouvelle proposition est lancée sur la même description, et l'ancienne n'est abandonnée que si la nouvelle a pu démarrer : un quota atteint ou un appel déjà en cours la laisse intacte. Cette action est refusée pendant une génération ou sur une proposition déjà conservée.
7. **Période d'événement** : dans le formulaire complet, elle est repliée sous « Options avancées : période d'événement (vide = badge permanent) » et s'ouvre seulement si une date est déjà renseignée. Les champs ne contiennent plus d'exemple de date. Si l'IA propose quand même une période, un **avertissement explicite** s'affiche (« Période d'événement proposée (…) : videz-la s'il doit être permanent »).
8. **Panel (hors badges, correction minimale)** : avec 17 onglets depuis #56/#59, la barre d'onglets débordait et toute la page défilait horizontalement à 1280 px. Les onglets passent maintenant à la ligne (une ligne de CSS).

Ce qui reste en place :
- la liste est affichée par défaut ;
- le formulaire d'ajout ne s'ouvre qu'après une action ;
- l'image se génère séparément dans 🎨 Atelier d'icônes, jamais automatiquement ;
- aucun badge n'est activé ni publié automatiquement.

Fichiers : `public/admin/index.html` (fiche `bg-review-dialog`, période repliée), `public/admin/admin.js` (vue d'attente/relecture, suivi, Refaire), `public/admin/admin.css`, `server/badgeAi.js` (`redoProposal`, avertissement de période), `server/index.js` (route `redo`), `test/badge-ai.test.js` (+3 tests).

### SHA et tests

- Branche `feature/38-badges-succes` : `695f3e8` ; **`develop` : `a7919e6`** (fusion), déployé.
- `npm test` : **503/503** sur la branche, sur `develop` et sur la release `a7919e6`. Les 3 nouveaux tests couvrent :
  - « Refaire » : nouvelle proposition, ancienne abandonnée, refus pendant une génération, ancienne intacte si le lancement échoue ;
  - les périodes : aucune par défaut, avertissement sinon, plus d'exemple de date ;
  - la relecture : aucun champ de saisie, sections repliées, quatre boutons, « Proposer » n'ouvre jamais le formulaire complet, le suivi ne remplace pas la fiche « Modifier ».

  Lors d'un premier passage de la suite complète, `antibot.test.js` (non modifié) a dépassé son délai. Un serveur de test orphelin de ce passage occupait le port 3131. Il a été arrêté, puis la suite complète est passée.
- Chromium sur un serveur de test (port 3101, base de test, IA factice, aucun appel payant), PC 1280×900 et smartphone 390×844, avec de vrais clics et le clavier :
  - pendant la génération : vue d'attente sans aucun champ, formulaire complet fermé ;
  - fermeture puis réouverture depuis la liste : relecture (période « Permanent », traductions repliées, focus sur « Conserver en brouillon ») ;
  - « Refaire » : vue d'attente, puis passage automatique en relecture ;
  - « Modifier » : formulaire complet (période repliée et vide), saisies conservées après un cycle de suivi, enregistrement en badge désactivé ;
  - « Conserver en brouillon » au clavier (Entrée) : badge désactivé créé ;
  - identifiant déjà pris : bouton désactivé et problème affiché ;
  - « Annuler la proposition » : aucun badge créé ;
  - aucun défilement horizontal et aucune erreur JS.

### Données et déploiement

- Aucun changement de schéma. Une copie de la base de production a été démarrée 2 fois en `NODE_ENV=production` : `/health` 200, version `a7919e6`. Les empreintes de users, user_saves, season_rankings, seasons, leagues, player_click_tracking, badges, player_badges et badge_ai_proposals sont identiques, `quick_check` ok. Copie supprimée.
- Aucune génération IA n'était en cours avant le déploiement (dernier appel : 02/11 23:25 UTC).
- `deploy.sh` : 7d1cda6 → a7919e6, sauvegarde vérifiée `dig-20261103-065106-pre-deploy-a7919e6.sqlite`.
- Après le déploiement :
  - les 2 domaines répondent 200 avec la version `1.0.0+a7919e6` ;
  - la nouvelle route `redo` répond 401 sans clé ;
  - `journalctl` est propre et `quick_check` ok ;
  - les empreintes de la production sont identiques à celles de la sauvegarde.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 7d1cda6` puis `sudo systemctl restart dig` (aucune migration à défaire).

### Test fonctionnel à faire par le propriétaire

1. Panel → 🏅 Badges (rechargez la page : la version a changé) → « ＋ Ajouter un badge » → « ✨ Créer avec l'IA ». Décrivez « Mineur débutant, profondeur 100 m » → « ✨ Proposer un badge ».
   **Attendu** : petite fenêtre « Génération en cours… » avec votre demande et le temps écoulé, **sans aucun champ**.
2. Fermez-la, puis rouvrez la proposition depuis « ✨ Propositions IA ».
   **Attendu** : rien n'est perdu ; selon l'avancement, vous voyez l'attente ou la relecture.
3. À la fin (20 à 60 s) :
   **Attendu** : la fenêtre devient une fiche courte (aperçu, nom, description, « Profondeur ≥ 100 m », « Permanent (aucune période) », « Sera enregistré désactivé »). Traductions et visuel sont repliés ; les boutons sont « Conserver en brouillon », « Modifier », « ↻ Refaire la proposition » et « Annuler la proposition ».
4. « Modifier » :
   **Attendu** : le formulaire complet apparaît maintenant seulement. La période est repliée sous « Options avancées » et ne contient aucune date.
5. « Conserver en brouillon » (depuis la relecture) :
   **Attendu** : le badge apparaît dans la liste, **désactivé** ; rien ne change pour les joueurs.
6. Facultatif : « ↻ Refaire la proposition ».
   **Attendu** : nouvelle attente, puis une nouvelle relecture ; l'ancienne proposition disparaît de la liste.

Les deux propositions « Mineur débutant » du 02/11 (n° 1 et n° 2) sont encore « à relire » en production. Vous pouvez en conserver une et annuler l'autre depuis la nouvelle fiche.

### Choix techniques faits seul

- **Une fenêtre unique d'attente puis de relecture**, sans champ de saisie. C'est la seule que le suivi automatique met à jour, ce qui garantit l'absence d'écrasement de saisie.
- **« Refaire » côté serveur.** Faire l'opération en une seule étape garantit que l'ancienne proposition reste disponible si la nouvelle ne peut pas démarrer (quota, appel en cours). La route est protégée comme les autres.
- **« Annuler la proposition » distinct de « Fermer ».** Annuler abandonne la proposition, après confirmation. Fermer la garde pour plus tard. Pendant la génération, seul « Fermer » est proposé : le serveur refuse d'abandonner un appel en cours.
- **Barre d'onglets du panel** : retour à la ligne (une ligne de CSS), parce que le défilement horizontal gênait la recette elle-même.

### Décisions demandées au propriétaire

Aucune nouvelle décision. Les 3 questions de la section 8 restent ouvertes, sans être bloquantes (paliers à activer, badges mis en avant, coffres de boutique).

### Reste à réaliser (Après lancement)

- Les éléments de la section 9, inchangés.
- Piste non réalisée (hors périmètre) : empêcher une seconde demande identique pendant qu'une génération est en cours. Aujourd'hui, le serveur n'autorise de toute façon qu'un appel IA à la fois.

## Mise à jour du 03/11/2026 (soir) — recette #38-A : fiche badge trop longue

### État réel
**Déployé en production (SHA `e393d44`) — en attente de recette.** Mise en ligne le 03/11/2026 à 22:02 (Bruxelles).

### Retour du propriétaire traité
Recette #38-A (commentaire du 03/11, 12:56) : « même problème que l'autre formulaire actualité, trop grand avec l'ascenseur ». Les quatre langues et descriptions étaient affichées en même temps, dans une fiche trop longue avec les boutons en bas. Demande : reprendre la refonte de la fiche Actualités (#50). Il fallait donc :
- des onglets FR/EN/NL/ES, une langue à la fois ;
- un aperçu synchronisé ;
- des sections Identité / Critère / Visuel ;
- des options avancées repliées ;
- un pied fixe Enregistrer / Annuler ;
- une seule zone défilante et un affichage adapté au mobile ;
- la protection des saisies #61 et aucune fenêtre native.

La recette #38-B (bouton « Vérifier », validé en consultation) ne demandait rien : aucun changement de ce côté.

### Changements (`public/admin/index.html`, `admin.js`, `admin.css`)
- **Structure de la fiche Actualités** : en-tête fixe (titre + ✕ Fermer), **une seule zone défilante**, **pied fixe** avec « Enregistrer… », « Annuler », l'indicateur « ● modifications non enregistrées » et le message d'erreur. Les boutons et l'erreur restent toujours visibles.
- **1. Identité** : onglets **FR / EN / NL / ES** avec pastilles (● nom et description, ◐ nom seul, ○ à traduire). Seuls le nom et la description de la langue choisie sont affichés. En traduction, le texte français sert de référence. Les flèches ← → changent de langue au clavier. L'identifiant et la catégorie suivent.
- **2. Critère de déblocage** : condition, seuil (le type de bloc n'apparaît que pour « Blocs d'un type »), aide, puis le bouton **Vérifier (qui l'obtiendrait ?)** avec son résultat juste en dessous.
- **3. Visuel** : emoji, image facultative. Pour une proposition IA, la consigne d'illustration est repliée.
- **⚙️ Options avancées** (repliées) : visibilité, ordre d'affichage, période. Leur résumé reste lisible sans les déplier (« — visible · ordre 10 · permanent »).
- **Statut et actions** (fiche existante ou proposition seulement) : « Obtenu par … », Activer/Désactiver, 🎨 Illustrer, Archiver, Abandonner la proposition.
- **Aperçu joueur synchronisé** avec la langue choisie (repli sur le français signalé : « — texte français affiché »). Il est à droite sur PC, au-dessus des champs sur mobile.
- Si le nom ou la description FR manque à l'enregistrement, l'onglet FR s'affiche et l'erreur apparaît dans le pied.
- Inchangé : les règles du serveur, les routes et la protection #61 (mécanisme commun `admDialogSetup` : fond, ✕, Échap, départ de la page, échec d'enregistrement). Les confirmations restent stylées Dig (`admAsk`).

### SHA, tests et procédure
- Branche `feature/38-badges-succes`, commit `085d54f` ; **`develop` = `e393d44`** (fusion), déployé tel quel.
- `npm test` **576/576** sur la branche, `develop` et la release `e393d44` (+1 test statique : structure de la fiche et aucune fenêtre native dans le module badges).
- Nouveau parcours Chromium `test/e2e/badge-sheet.e2e.js` (serveur de test 3101, base de test), **52/52 OK** sur PC 1280×900 et smartphone 390×844. Il vérifie :
  - la fiche tient dans l'écran, Enregistrer et Annuler sont visibles sans défiler ;
  - une seule langue est visible, les pastilles et la référence FR s'affichent, les flèches clavier fonctionnent ;
  - l'aperçu suit la saisie, avec repli FR ;
  - les options sont repliées avec leur résumé ;
  - une seule zone défile, sans défilement horizontal ;
  - Échap, ✕ et le fond déclenchent la confirmation Dig, et « Continuer à modifier » garde la saisie ;
  - réseau coupé : la fiche reste ouverte et le message s'affiche dans le pied ;
  - l'enregistrement réel fonctionne, et l'abandon n'enregistre rien ;
  - aucune fenêtre native, aucune erreur JS.
- Contrôles supplémentaires dans Chromium :
  - création manuelle : section Statut masquée, FR manquant → onglet FR et erreur, puis création désactivée ;
  - proposition IA factice → « Modifier » (mobile) : la fiche s'ouvre, consigne repliée, « Abandonner la proposition » visible, Enregistrer visible.
- Commande du parcours : `ADMIN_SECRET=… DB_FILE=test-38.sqlite PORT=3101 node server/index.js`, puis `DIG_E2E_SECRET_FILE=… NODE_PATH=<playwright-core> node test/e2e/badge-sheet.e2e.js`.

### Données des joueurs et déploiement
- Changement d'interface admin seulement : aucun schéma, aucune route, aucune donnée modifiée.
- Copie de la production démarrée en `NODE_ENV=production` (port 3122) : santé OK, version `e393d44`. Empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `badges`, `player_badges`, `badge_ai_proposals` **identiques** ; 88 tables avant et après. Copie supprimée.
- Avant le déploiement : aucun job IA en cours (propositions badges, blocs, collections, actualités, événements, thèmes).
- `deploy.sh` OK (3ab096b → e393d44, sans `npm ci`). Sauvegarde vérifiée : `dig-20261103-220254-pre-deploy-e393d44.sqlite`.
- Après le déploiement :
  - les 2 domaines répondent 200 avec la version `1.0.0+e393d44`, et le nouveau CSS est servi ;
  - `journalctl` est sans erreur et `quick_check` = ok ;
  - les empreintes de production sont égales à celles de la sauvegarde.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 3ab096b` puis `sudo systemctl restart dig` (aucune dépendance changée).

### Test fonctionnel à faire par le propriétaire
1. Panel admin → 🏅 Badges (**rechargez la page**, Ctrl+F5) → clic sur « Cent mètres sous terre ».
   **Attendu** : la fiche tient dans l'écran, avec Enregistrer / Annuler en bas, toujours visibles. Seul le français est affiché (nom et description), avec les onglets ● FR ● EN ● NL ● ES. L'aperçu est à droite (au-dessus sur téléphone).
2. Cliquez sur **EN**.
   **Attendu** : seuls les champs anglais sont visibles, avec le rappel du texte français au-dessus. L'aperçu passe en anglais.
3. Modifiez le nom EN.
   **Attendu** : l'aperçu suit la saisie, et « ● modifications non enregistrées » apparaît. Appuyez sur Échap, ou cliquez à côté de la fiche, ou sur ✕ : une confirmation Dig s'affiche. « Continuer à modifier » garde la saisie, « Abandonner » ferme sans rien enregistrer.
4. Dépliez **⚙️ Options avancées**.
   **Attendu** : visibilité, ordre et période apparaissent. Replié, le résumé affiche « visible · ordre 10 · permanent ».
5. Sur téléphone : même parcours.
   **Attendu** : aucune page plus large que l'écran, et les boutons Enregistrer / Annuler sont toujours accessibles.

Classement : **Après lancement** (confort admin, pas de bloquant MVP).

### Choix techniques faits seul
- Réutilisation directe des classes de la fiche Actualités (`nw-dialog`, `nw-scroll`, `nw-foot`, `nw-sec`, `co-lang-btn`). Les deux fiches restent ainsi homogènes, et le seul CSS propre aux badges est la largeur (1000 px) et l'ordre de l'aperçu sur mobile.
- Visibilité et ordre d'affichage passent dans les options avancées, avec leur résumé visible replié : rien n'est caché sans être signalé.
- Les actions de statut (Activer, Archiver, Illustrer, Abandonner) sont dans une section à part, et non dans le pied. Le pied ne contient qu'Enregistrer / Annuler, comme demandé et comme pour la publication des actualités.
- Lecture seule d'une proposition déjà traitée : les zones de champs sont rendues inertes, mais les onglets de langue restent utilisables pour consulter les traductions.

### Décisions demandées au propriétaire
Aucune nouvelle décision. Les questions précédentes restent ouvertes (paliers à activer, mise en avant de 3 badges, coffres de boutique) : voir § 8.

### Reste à réaliser
- La génération d'image depuis Badges reste bloquée par le plafond local de 3 USD : elle est suivie dans **#40**, hors de ce ticket.
- L'attribution réelle d'un badge n'a pas été testée en jeu par le propriétaire (#38-B l'a noté). Elle sera à observer à la prochaine progression d'un joueur.

## Mise à jour du 04/11/2026 — recettes #38-C, #38-D et #38-E du propriétaire

### État réel
**Déployé en production (SHA `8d03dbb`) — en attente de recette.** Mise en ligne le 04/11/2026 à 16:56 (Bruxelles).
Classement : **Après lancement**. Les badges ne bloquent pas le MVP public.

### Ce que le propriétaire a demandé
- **#38-C** (validée sauf un point) : dans l'aperçu joueur EN de la fiche admin, le critère restait en français (« Profondeur ≥ 100 m »). Il fallait le traduire dans toutes les langues, pour tous les types de critère, sans toucher aux seuils.
- **#38-D** : la fermeture protégée de la fiche admin est **validée**. Rien n'a été changé.
- **#38-E** : l'attribution réelle est **validée** (badge « Cent mètres sous terre » obtenu). Deux demandes : (A) une fiche détail au clic sur un badge ; (B) une notification de déblocage enregistrée dans l'historique #26, sans doublon.

### Changements réalisés
1. **Critère traduit (C).** Nouvelles clés `badges.cond.*` en FR/EN/NL/ES et dans le pilote italien (`i18n/it.json` → `public/js/locales/it.js`, couverture 100 %). Elles couvrent les 6 critères : profondeur, blocs d'un type, total de blocs, types différents, coffres ouverts en minant, jours de jeu. Le vocabulaire reprend celui du jeu (« blocs cassés », *blocks broken*, *gebroken blokken*, *bloques rotos*). Exemples :
   - EN : « Depth ≥ 100 m », « Stone: blocks broken ≥ 100 » ;
   - NL : « Diepte ≥ 100 m ».
   - **Aperçu admin** : `bgCondLabel(f, langue)` suit l'onglet actif (FR/EN/NL/ES). Le nom du bloc est traduit, et les nombres sont formatés selon la langue.
   - **Fiche joueur** : même texte, dans la langue du joueur.
   - Aucun seuil ni aucune règle n'a changé.
2. **Fiche détail au clic (A).** Chaque carte de « 🏅 Badges et succès » est maintenant un bouton qui ouvre **la même fenêtre que les objets de collection #39**. Elle affiche :
   - une grande icône, avec repli sur l'emoji si l'image manque ;
   - le nom et la description dans la langue du joueur ;
   - un statut **Acquis / À débloquer** ;
   - la catégorie et l'**objectif** traduit ;
   - pour un badge non obtenu, la **progression chiffrée avec une barre** ;
   - pour un badge obtenu, la **date d'obtention** (heure de Bruxelles) ;
   - le rappel « badge honorifique : ni pièces, ni gemmes, ni fragments, ni points ».

   Un badge secret non obtenu ne révèle jamais son objectif (le serveur ne l'envoie pas). La fiche se ferme par le bouton, Échap ou un clic hors de la fenêtre, et le focus revient sur la carte. Aucune image n'est générée.
3. **Notification unique (B).** Le toast affiche « 🏅 Badge débloqué : Cent mètres sous terre ! », traduit dans les 5 langues. Il est discret, n'interrompt pas le minage et s'enregistre dans **Paramètres → Historique des notifications (#26)**, sans nouveau système. Pour qu'il arrive **une seule fois** :
   - le serveur renvoie le déblocage dans chaque réponse de sauvegarde tant que le jeu ne l'a pas confirmé (`POST /api/me/badges/seen`). Une réponse perdue (réseau, F5, fermeture) ne fait donc pas perdre la notification ;
   - une fois la confirmation reçue, plus rien n'est renvoyé, ni après F5, ni après reconnexion, ni sur un autre appareil ;
   - dans une même page, un renvoi avant confirmation ne relance pas de second toast.
4. **Donnée ajoutée** : colonne `player_badges.notified INTEGER NOT NULL DEFAULT 1`, ajoutée seulement si elle manque (idempotent). Les badges **déjà obtenus valent « notifiés »** : aucun toast rétroactif, aucune ligne réécrite, le badge existant n'est pas réattribué. Les nouveaux déblocages s'insèrent avec `notified = 0`.

Fichiers modifiés :
- serveur : `server/badges.js`, `server/index.js` ;
- client : `public/js/main.js`, `public/js/i18n.js`, `public/js/locales/it.js`, `i18n/it.json`, `public/index.html`, `public/css/style.css`, `public/admin/admin.js` ;
- tests : `test/badges.test.js`, `test/e2e/badge-player.e2e.js` (nouveau), `test/e2e/badge-sheet.e2e.js`.

### SHA, tests et procédure
- Branche `feature/38-badges-succes` : commit `eb988d5`. Fusion dans `develop` : **`8d03dbb`**.
- `npm test` : **606/606** sur la branche, sur `develop` et sur la release `8d03dbb`. `test/badges.test.js` passe de 11 à 14 tests :
  - renvoi tant que la notification n'est pas confirmée, puis plus jamais ;
  - confirmation rejouée sans effet, et impossible pour un autre joueur ;
  - migration idempotente sans toast rétroactif ;
  - critère exposé sauf pour un badge secret ;
  - textes de critère présents pour chaque condition dans les 5 langues.
- Parcours Chromium sur serveur de test (port 3101, base de test), PC 1280×900 et smartphone 390×844 :
  - `test/e2e/badge-player.e2e.js` : **62/62**. Fiche d'un badge acquis et d'un badge à débloquer en EN, badge secret, repli emoji, Échap, clic hors fenêtre, Fermer, focus rendu à la carte, pas de défilement horizontal. Déblocage réel (ligne insérée dans la base de test) : toast « 🏅 Badge unlocked: 100 metres deep! », confirmation enregistrée côté serveur, une seule entrée dans l'historique, rien de renvoyé après F5, visible dans Paramètres. Aucune popup native, aucune erreur JS.
  - `test/e2e/badge-sheet.e2e.js` (admin) : **60/60**, dont 8 nouveaux contrôles : critère de l'aperçu « Depth ≥ 100 m », « Diepte ≥ 100 m », « Profundidad ≥ 100 m », « Profondeur ≥ 100 m » selon l'onglet.
- Pour relancer :
  ```
  DB_FILE=test-38.sqlite PORT=3101 node server/index.js
  DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=$PWD/server/data/test-38.sqlite NODE_PATH=<playwright-core> node test/e2e/badge-player.e2e.js
  ```

### Données des joueurs et déploiement
- **Copie de la base de production** démarrée en `NODE_ENV=production` (port 3122). Empreintes identiques avant et après démarrage pour `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `badges`, `player_badges` (colonnes d'origine), `badge_player_stats` et `badge_ai_proposals`. Les 4 badges déjà obtenus ont `notified = 1`. La copie a été supprimée.
- Avant le déploiement : aucune génération IA en cours (dernier appel de l'atelier terminé à 15:36 UTC).
- `scripts/deploy.sh` (script de la release) : déploiement `7b2ea8f → 8d03dbb`.
  - Sauvegarde vérifiée : `dig-20261104-165603-pre-deploy-8d03dbb.sqlite`.
  - Santé et version OK.
  - Le lot contenait aussi des commits déjà intégrés et testés dans `develop` : #19 (rapport), #40 (audit final), #57 (rapport). Ils sont couverts par les mêmes 606 tests.
- Après le déploiement :
  - les 2 domaines répondent 200 avec `1.0.0+8d03dbb` ;
  - `journalctl` est propre et `quick_check` = ok ;
  - les empreintes de production sont identiques à la sauvegarde pré-déploiement ;
  - essai Chromium en production (PC et mobile, sans compte) : 0 erreur JS, critère EN « Depth ≥ 100 m ».
- Retour arrière possible immédiatement : `git -C /home/ubuntu/Dig reset --keep 7b2ea8f` puis `sudo systemctl restart dig`. La colonne ajoutée est ignorée par l'ancien code.

### Test fonctionnel à faire par le propriétaire (court)
Inutile de refaire 100 m ou de retester ce qui est déjà validé (#38-C onglets, #38-D fermeture protégée, attribution #38-E).
1. Sur smartphone, ouvrez **Collection → 🏅 Badges et succès** et touchez « Cent mètres sous terre ». Une fiche s'ouvre avec la grande icône, le statut **Acquis**, « Obtenu le 4 novembre 2026 », l'objectif « Profondeur ≥ 100 m » et le rappel honorifique. Fermez-la d'un toucher hors de la fenêtre.
2. Touchez « Tailleur de pierre ». Attendu : statut **À débloquer**, objectif « Pierre : blocs cassés ≥ 100 », progression « 23 / 100 » (ou plus) avec une barre.
3. **Vérification EN** : passez le jeu en anglais (drapeau). La fiche affiche « Goal: Depth ≥ 100 m ». Dans **Admin → Badges → Cent mètres sous terre → onglet EN**, l'aperçu joueur affiche « Depth ≥ 100 m ».
4. Notification : elle apparaîtra au **prochain vrai déblocage** (par exemple « Tailleur de pierre » à 100 blocs de pierre). Attendu : toast « 🏅 Badge débloqué : Tailleur de pierre ! », présent une seule fois dans **Paramètres → Historique des notifications**, y compris après F5. Le badge déjà obtenu ne refait pas de toast : c'est voulu.

### Choix techniques faits seul
- **Confirmation par le client plutôt que « notifié dès l'envoi »** : une réponse de sauvegarde perdue aurait fait perdre la notification. Le prix est un éventuel renvoi, absorbé par le filtre de la page et par l'anti-doublon de #26.
- **`DEFAULT 1` sur la nouvelle colonne** : aucune mise à jour des lignes existantes et aucun toast rétroactif pour les badges déjà obtenus (comme le demande la recette).
- **Une seule source de textes de critère** (`badges.cond.*` dans les dictionnaires du jeu), réutilisée par l'admin via `I18n.get`. L'aperçu et le jeu ne peuvent donc plus diverger.
- **Formulation neutre pour un type de bloc** (« Pierre : blocs cassés ≥ 100 ») : elle évite les accords incorrects (« Pierre cassés ») avec n'importe quel nom de bloc. La liste admin utilise désormais aussi ce libellé.
- **Fenêtre existante des objets #39** étendue (statut, lignes complémentaires en texte seul, repli emoji si l'image ne charge pas) plutôt qu'une deuxième fenêtre.

### Décisions demandées au propriétaire
Aucune nouvelle décision n'est nécessaire pour ce lot. Les trois questions déjà posées restent ouvertes, sans urgence :
1. Paliers à activer parmi 500 m, 1 000 m, 1 000 blocs, 10 types, premier coffre, 7 jours. Recommandation : Premier trésor, Explorateur, 500 m.
2. Mise en avant de 3 badges : où ? Recommandation : à côté du pseudo dans le classement Saison, après le lancement.
3. Les coffres achetés en boutique comptent-ils dans « coffres ouverts » ? Recommandation : non (comportement actuel).

### Reste à réaliser (Après lancement)
- Les traductions IT des nouveaux textes sont des traductions IA relues par la session, à faire relire par un locuteur natif avec le reste du pilote (#59).
- Signalé, non fait : la liste des badges du joueur n'affiche pas encore l'objectif sous chaque carte (il est dans la fiche). À ajouter seulement si le propriétaire le souhaite.

## Mise à jour du 06/12/2026 — lot 2 : catalogue étendu, séries de jours, Profil → Badges et succès

Ticket : #38 — [P2] Badges et succès honorifiques — https://github.com/ReC82/Dig/issues/38
Demande : commentaire du propriétaire du 05/12/2026 (« étoffer massivement les badges de progression, les mettre en avant dans le Profil »).

### État réel
**Déployé en production (SHA `b2135a3`, 06/12/2026 à 02:26 Bruxelles) — en attente de recette.**
SHA sur `develop` : `b2135a3` (merge de `feature/38-badges-succes`, commit `2cc2a99`). Classement : **Après lancement**.

### Ce que voit le joueur
- **Profil → 🏅 Badges et succès** (nouvel emplacement principal, sous « Progression ») :
  - décompte « n / total obtenus » et rappel « badges honorifiques » ;
  - **série de jours** : 🔥 « Série : n jour(s) de suite », record, jours actifs cumulés, « Aujourd'hui est compté ✓ » ou « Casse au moins un bloc à la main aujourd'hui pour faire durer ta série », « Série suivie depuis le 06/12/2026 » ;
  - **Mes badges épinglés (n/3)**, **Dernier badge obtenu**, **Prochains objectifs** (les 3 badges les plus avancés) ;
  - les badges **par catégorie** (Série de jours, Fidélité, Profondeur, Minage, Exploration, Coffres, Saisons, Événement) avec « obtenus / total » ; dans chaque famille de critère, seuls les paliers obtenus et le **prochain palier** sont affichés, les suivants sont repliés (« Voir les n paliers suivants ») ;
  - **cartes colorées par palier** (liseré bronze, argent, or, turquoise, violet) ;
  - fiche au clic inchangée (#38-E/F/G) + bouton **📌 Épingler dans mon profil** pour un badge obtenu (3 au plus, message clair au-delà ; « Retirer de mes badges épinglés »).
- **Collection** : le panneau complet est remplacé par un lien secondaire « Voir mes badges et succès dans le Profil › » (le bouton Retour ramène à la Collection).
- Plusieurs badges obtenus d'un coup (cas des paliers repris des données déjà prouvées) : **un seul message** « n nouveaux badges débloqués ! », au lieu d'une rafale.
- Textes en FR/EN/NL/ES (+ pilote italien). Aucune image IA générée : emojis provisoires.

### Catalogue publié (honorifique, aucun boost)
| Famille | Paliers actifs | Critère |
|---|---|---|
| Profondeur | 10, 50, 100, 250, 500, 1 000 m (2 500 m en brouillon) | profondeur retenue par le serveur (par saison, record) |
| Pierre | 10, 100, 1 000, 10 000, 100 000 | blocs de pierre minés |
| Terre / Minerais / Gemmes | 10, 100, 1 000, 10 000 chacun | somme des types de la famille du catalogue #37 |
| Charbon / Or / Diamant | 10, 100, 1 000 chacun | blocs du type |
| Blocs cassés à la main | 100, 1 000, 10 000, 100 000 | blocs **manuels validés** par le serveur (classement #73), jamais l'Auto-Dig ni les clics bruts |
| Exploration | 5, 10, 15, 20 types | types distincts |
| Coffres | 1, 10, 50, 100, 500, 1 000 | coffres **trouvés en minant** (les coffres achetés ne comptent pas : aucune incitation à dépenser) |
| Série | 3, 7, 14, 30, 60, 100, 180, 365 jours de suite | record de jours actifs consécutifs |
| Fidélité | 7, 30, 100, 365 jours | jours actifs cumulés (pas forcément consécutifs) |
| Saisons | classé 1, 5, 10, 25, 52 fois ; podium 1, 5 ; victoire 1, 5, 10 | classements officiels **figés** à la clôture (`season_standings`, #29/#73) |

70 badges au total : 68 actifs, 2 brouillons (`blocs_1000`, qui compte aussi l'Auto-Dig, remplacé par « manuel_1000 » ; `profondeur_2500`, hors de portée avec la remise à zéro hebdomadaire de la profondeur). Les deux badges d'origine (« Cent mètres sous terre », « Tailleur de pierre ») et toutes les dates d'obtention sont inchangés.

### Journée active et série (règles serveur)
- **Journée active** = jour civil Europe/Brussels (horloge du **serveur**) où les blocs cassés à la main **et validés** par le serveur ont augmenté. Un onglet ouvert, l'Auto-Dig seul, une connexion ou des blocs refusés par l'anti-autoclic ne comptent pas. Plusieurs sauvegardes, F5 ou appareils le même jour = **une seule** journée.
- Série : +1 si la journée active précédente est la veille (veille calculée sur le calendrier : insensible au changement d'heure, la journée de 25 h du 25/10 est testée), sinon retour à 1 ; record conservé. Une date antérieure (rejeu) ne compte rien. La série affichée est 0 si le dernier jour actif n'est ni aujourd'hui ni hier.
- **Aucune série passée inventée** : suivi depuis la mise en service (06/12/2026), affiché « Série suivie depuis le … ». 30 jours de suite = 30 journées actives consécutives, pas un mois calendaire.
- « Jours actifs » (fidélité) suit la même définition à partir de maintenant ; les jours comptés depuis le 30/10 (au moins un bloc miné) sont conservés.

### Données reprises (rétroattribution prouvée uniquement)
- Blocs manuels validés : repris des classements persistés (`season_rankings`, somme des saisons de MIN(validés, déclarés)) — 5 joueurs ; ils servent aussi de référence pour détecter la prochaine journée active (pas de journée offerte).
- Saisons, podiums, victoires : `season_standings` figés (éligible, rang attribué).
- Les badges correspondants sont attribués à la **prochaine sauvegarde** de chaque joueur (notification groupée). Exemple vérifié sur une copie de la base : le compte le plus actif reçoit 17 nouveaux badges, dont « Champion de la semaine » et « Quintuple champion » (6 saisons gagnées sur les classements officiels, souvent avec 1 ou 2 joueurs classés — voir question 2).

### Changements (fichiers)
- `server/badges.js` : 6 conditions (`blocks_of_family`, `manual_blocks`, `streak_days`, `seasons_played`, `season_podiums`, `season_wins`), catégories `serie`/`competition`, lot 2 (`SEED_V2`, publié une seule fois via `badge_meta.seeded_v2`, brouillons activés seulement s'ils n'ont jamais été touchés dans le panel), journée active/série, paliers (`tier`, `group`) et résumé de série dans la vue joueur, badges épinglés (`setPinned`, 3 max), notifications renvoyées jusqu'à 100.
- `server/index.js` : `POST /api/me/badges/pin`. `server/badgeAi.js` : nouvelles métriques connues de la création IA.
- `public/js/main.js`, `public/index.html`, `public/css/style.css` : Profil → Badges et succès, lien Collection, message groupé, bouton Épingler dans la fiche.
- `public/js/i18n.js`, `i18n/it.json` + `public/js/locales/it.js` : textes FR/EN/NL/ES/IT ; aide « Badges » mise à jour (badges dans le Profil).
- `public/admin/*` : nouvelles conditions et sélecteur « Famille de blocs » dans la fiche badge, explications des métriques.
- Schéma (ajout seul, idempotent) : colonne `player_badges.pinned_at`, index `idx_season_rankings_user`, lignes `badge_player_stats` (`manual_blocks`, `manual_seen`, `streak_current`, `streak_best`, `seasons_played`, `season_podiums`, `season_wins`). Aucune table économique, de compte, de sauvegarde ni de classement modifiée.
- Changelog joueur : `server/content/changelog/2026-12-06-badges-et-series.json` (✨ nouveauté, `major`, comptes inscrits, lien Profil) — publiée automatiquement après 10 minutes de service.

### Tests
- `npm test` : **1232/1232** (branche, puis release `b2135a3`). Nouveau `test/badges-v2-38.test.js` (16 tests : catalogue, idempotence, brouillon touché, reprise prouvée, journée active sans Auto-Dig ni blocs refusés, 23:59→00:01, UTC trompeur, changement d'heure, horloge reculée, correction admin à la baisse, saisons officielles, familles, paliers, épinglage, événement de série, message groupé, « aujourd'hui compté »).
- Navigateur (Chromium, PC 1280×900 et smartphone 390×844, serveur de test port 3101) : `test/e2e/badge-profile-38.e2e.js` **48/48** ; `badge-player.e2e.js` (#38-E, adapté au Profil) **62/62** ; `profile-settings.e2e.js` **48/48** (un seul appel badges pour deux ouvertures ; le tutoriel #79 y est désormais passé d'office).
- Migration testée sur une copie de la base de production : 62 badges ajoutés, 4 brouillons activés, reprise de 5 joueurs, ré-init sans effet ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après démarrage. Copie supprimée.

### Déploiement
- SHA déployé : `b2135a3` (876fb71 → b2135a3), `scripts/deploy.sh` de la release ; sauvegarde vérifiée `~/backups/dig/dig-20261206-022624-pre-deploy-b2135a3.sqlite`.
- Vérifié : dig.lodygames.com et dig.lodylands.com → 200 et `/api/version` = `1.0.0+b2135a3` ; journal sans erreur ; `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde ; contrôle invité PC/mobile en production (rubrique Profil et lien Collection présents, aucune erreur console).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 876fb71` + `sudo systemctl restart dig` (les colonnes/lignes ajoutées sont ignorées par l'ancien code ; badges obtenus conservés).

### Test fonctionnel à faire par le propriétaire (court)
1. Connecté, ouvrir **Profil (icône personne)** → rubrique **🏅 Badges et succès** : vérifier la série (probablement « 0 » ou « 1 » aujourd'hui), le dernier badge, les 3 prochains objectifs et les catégories.
2. Jouer une minute (casser des blocs **à la main**) : un message « n nouveaux badges débloqués ! » (ou un toast par badge s'il y en a 3 au plus) ; la série passe à « 1 jour » avec « Aujourd'hui est compté ✓ ».
3. Ouvrir un badge obtenu → **📌 Épingler dans mon profil** : il apparaît dans « Mes badges épinglés (1/3) ». Essayer d'en épingler un 4e : bouton désactivé avec explication.
4. Dans une catégorie, « Voir les n paliers suivants » puis « Masquer ».
5. Onglet **Collection** : en bas, le lien « Voir mes badges et succès dans le Profil › » ouvre la rubrique ; « Retour » revient à la Collection.
6. Demain, rejouer à la main : « Série : 2 jours de suite ».
Résultat attendu : aucun gain de pièces/gemmes/fragments, badges d'origine et dates intacts.

### Choix techniques faits seul
- Journée active fondée sur les blocs manuels **validés** du classement (#73) plutôt que sur une simple requête authentifiée : c'est la seule preuve serveur d'une action du joueur qui exclut l'Auto-Dig et les autoclickers.
- Badges de saisons sur le rang **global** figé (`season_standings.rank`), éligibles seulement ; aucun badge de promotion de ligue dans ce lot (rien ne sanctionne l'absence de promotion S49/#98).
- Familles de blocs calculées à partir du catalogue publié (#37), jamais stockées : un type ajouté à une famille compte automatiquement.
- Compteur de blocs manuels honorifique jamais en baisse (correction admin à la baisse : badge et compteur conservés).
- Lot publié actif d'office (« sans attendre une validation par badge ») ; brouillons modifiés dans le panel jamais réactivés ; tout reste désactivable dans le panel.
- Badge « Collection » : simple lien secondaire, l'emplacement principal est le Profil.

### Décisions demandées au propriétaire
1. **Boosts des badges de prestige** (lot 3) : je propose de les réserver à 5 badges (Série 100/180/365, « Infatigable » 100 000 blocs manuels, « Légende des saisons » 10 victoires), avec un effet de confort via le moteur #81 (ex. +2 % de dégâts chacun, cumul des badges plafonné à +5 %, interrupteur d'arrêt d'urgence), simulé avant activation. **Reco : valider ce principe (liste + +2 %, plafond +5 %) ; rien n'est activé d'ici là.**
2. **Victoires avec peu de joueurs** : les victoires/podiums comptent toute saison officielle, même avec 1 ou 2 joueurs classés (bêta). Garder, ou n'attribuer que si ≥ 3 joueurs classés ? **Reco : garder pour la bêta (les badges déjà mérités restent), ajouter le minimum de 3 joueurs pour les saisons futures si tu le souhaites.**

### Reste à réaliser (tout « Après lancement »)
- Lot 3 : badges collections/souvenirs distincts (#39/#93, copies non comptées), promotions de ligue (#19, hors semaine de test S50), niveaux de pioche/réserve (#71) et missions si statistiques autoritatives, badges honorifiques spéciaux (bêta, ancienneté, anniversaire de compte).
- Admin : création par lots et aperçu de lot ; badges épinglés visibles à côté du pseudo / sur la fiche publique (#107).
- Boosts de prestige (après la décision 1), images IA des badges (sur action du propriétaire seulement).
