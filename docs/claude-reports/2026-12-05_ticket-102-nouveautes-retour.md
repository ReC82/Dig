# Ticket #102 — Nouveautés au retour : récapitulatif unique, lecture différée et changelog joueur obligatoire

Lien : https://github.com/ReC82/Dig/issues/102 — session DIGORCH du 05/12/2026 (soir).

## 1. État réel

**Déployé en production (SHA `bf82e45`) — en attente de recette.** Déployé le 05/12 à 22:04 (Bruxelles). Les 11 annonces du changelog sont publiées automatiquement après 10 minutes de service confirmé (voir § 5).

Classement : **Bloquant MVP public**. C'est le canal qui annonce aux testeurs bêta ce qui a changé, notamment la règle exceptionnelle de la clôture du 7 décembre.

## 2. Résultat et changements

J'ai étendu le centre d'actualités existant (#50, la cloche), sans créer de deuxième menu ni de deuxième pastille. L'historique local des toasts (#26, Paramètres) n'a pas été modifié.

### Côté joueur

- **Une seule fenêtre au retour**, presque plein écran : « Quoi de neuf depuis ta dernière visite ? ».
  - Sous le titre, le décompte par catégorie, par exemple « 10 nouveautés · 1 correction ».
  - **✨ Nouvelles fonctionnalités et contenus** : les 5 plus importantes d'abord (importance, puis date), puis « Voir les N autres ».
  - **🛠️ Corrections de bugs** : section repliée avec son nombre. Elle est ouverte seulement s'il n'y a que des corrections.
  - Chaque entrée affiche une icône, un titre, la date de disponibilité réelle, 1 à 3 phrases et, si utile, un bouton vers l'écran concerné (« Voir la Saison → », « Voir la Collection → », etc.).
  - Même avec 18 ou 100 nouveautés, il n'y a qu'**une** fenêtre.
- **« Tout marquer comme lu »** : seule action qui enregistre une lecture. L'état est gardé côté serveur, par compte et par annonce.
- **« Lire plus tard »** (le ✕, Échap et le clic à côté font la même chose) : rien n'est marqué comme lu.
  - Les annonces restent dans la cloche, avec sa pastille, sur tous les appareils, même après une déconnexion, une réinstallation ou un vidage du cache.
  - La fenêtre ne se rouvre pas à chaque rechargement (F5).
- **Cloche → section « Quoi de neuf ? »** :
  - deux onglets, ✨ Nouveautés (n) et 🛠️ Corrections (n), pour n'ouvrir qu'une des deux catégories ;
  - boutons « 📋 Récapitulatif (n non lues) » et « Tout marquer comme lu » ;
  - historique complet consultable même après lecture (« Afficher plus », 20 par page).
  - Les entrées du changelog n'apparaissent plus en double dans « Dernières actualités ».
- **Quand la fenêtre s'ouvre seule** (joueur inscrit, une fois le compte et la sauvegarde repris) :
  - dès qu'une nouveauté *importante* ou *critique* est arrivée depuis la dernière ouverture ou le dernier « Lire plus tard » ;
  - ou au retour après **3 jours** d'absence, s'il reste des nouveautés non lues, même mineures.
  - Sinon, seule la pastille de la cloche signale les nouveautés.
  - Au plus une ouverture automatique par onglet.
  - Jamais par-dessus une autre fenêtre (vérification anti-bot, découverte, coffre, rappel d'inscription #95, invitation d'installation #96, aide, tutoriel). Jamais dans les 3 s qui suivent un clic : on attend un moment calme, au plus 2 minutes.
- **Nouveau compte** : rien n'est « manqué ». Seules les nouveautés disponibles *après* la création du compte comptent comme non lues. L'historique reste consultable.
- **Invité** : la section est visible dans la cloche (pastille locale #50 inchangée), sans récapitulatif ni état de lecture côté serveur. Les annonces « inscrits seulement » ne lui sont jamais envoyées.
- Textes en FR/EN/NL/ES (et italien pilote). Responsive à 320, 390 et 1280 px. Focus gardé dans la fenêtre, bouton de fermeture nommé, sections annoncées aux lecteurs d'écran.

### Côté panel (📰 Actualités)

- La fiche d'une annonce gagne un bloc « Quoi de neuf ? » dans la section ⚙️ 3, avec Type (annonce ordinaire / ✨ nouveauté / 🛠️ correction), Importance, « Disponible en jeu depuis », Écran à ouvrir et Public (tous / inscrits).
- La liste indique le type, l'importance, la date de disponibilité, et « ⏳ En attente de mise en service » pour une entrée livrée pas encore publiée.
- Une annonce du changelog reste **corrigible même publiée**, sans remettre en non lu les joueurs qui l'ont lue.
- « Dépublier » la retire et empêche sa republication automatique. Toutes les actions sont tracées au journal.

### Publication liée à la mise en service réelle

- Chaque livraison écrit ses annonces dans **`server/content/changelog/<clé>.json`**, une par sujet.
- Au démarrage, le serveur les importe **en brouillon invisible**.
- Le planificateur (chaque minute) ne les publie que quand le serveur qui les contient **tourne depuis 10 minutes**, c'est-à-dire santé confirmée sans retour arrière du déploiement, et pas avant `availableAt`, ce qui permet de programmer une annonce de début de saison.
- L'opération est idempotente et journalisée (`changelog_import` / `changelog_publish` / `changelog_update`). Un redémarrage ne crée aucun doublon.
- **Retour arrière** : une annonce publiée dont le fichier n'existe plus dans la version en service est **retirée** (remise en brouillon, journalisée, jamais supprimée).
- **Correction** : modifier le fichier met à jour le texte publié sans toucher aux états de lecture.
- Aucune IA n'est appelée.

### Règle permanente pour Claude/DIGORCH

- **`CLAUDE.md`** (nouveau, à la racine du dépôt, lu automatiquement par chaque session lancée dans `/home/ubuntu/Dig`) : obligation d'ajouter une entrée de changelog joueur pour tout changement réellement visible, avec une seule catégorie `feature` ou `fix`. Il dit aussi quoi ne pas annoncer : technique, admin, brouillon, ticket ou PR non déployés, contenu préparé mais pas encore trouvable.
- **`server/content/changelog/README.md`** : format, exemples, interdits (numéros de ticket, SHA, adresses, jargon, HTML, noms de joueurs, promesses de gain).
- **CI** (`.github/workflows/ci.yml`) : `scripts/check-player-changelog.js` valide toutes les entrées.
  - Une erreur fait échouer le contrôle ; une traduction manquante n'est qu'un avertissement, donc un correctif critique n'est jamais bloqué par une traduction.
  - Sur une branche de ticket ou une PR, le contrôle échoue si des fichiers visibles des joueurs (`public/` hors admin, `i18n/`, `server/content/`) changent sans entrée, sauf si un commit contient « `Changelog-joueur: aucun (raison)` ».
- **Modèle de consigne DIGORCH** (`/opt/dig-orch/session_prompt.md`) : interdit aux sessions. `CLAUDE.md` suffit à rendre la règle effective, mais le paragraphe à y ajouter est fourni en § 7.

### Rattrapage des nouveautés déjà en production (11 entrées, une par sujet)

Chaque fait a été vérifié dans le code de `main` (`677e0f8`) et dans les réglages de la base de production (lecture seule). Les dates sont celles des sauvegardes pré-déploiement, en UTC.

| Entrée | Type / importance | Disponible |
|---|---|---|
| Clôture du 7 décembre : pas de changement de ligue (#98) | ✨ importante · Saison | 05/12 20:29 |
| Tes souvenirs donnent un petit bonus (#81, plafonds +2 % / +0,02, pioche économe) | ✨ importante · Collection | 04/12 17:33 |
| Réserve de la pioche doublée : 10 000 charges (#71) | ✨ importante · Mine | 04/12 16:41 |
| Noël sous la mine : 31 souvenirs jusqu'au 31/12 (#56-N) | ✨ importante · Collection | 04/12 14:39 |
| Souvenirs en double, jusqu'à 3 (#93), sans parler d'échanges (désactivés) | ✨ mineure | 04/12 18:18 |
| Rareté visible sur les cases « ? » (#39/#56-P) | ✨ mineure | 05/12 14:28 |
| Sans compte ? Ta partie est gardée à l'inscription (#95) | ✨ mineure | 05/12 18:34 |
| Installe Dig sur ton téléphone (#96) | ✨ mineure · Aide | 05/12 19:47 |
| Invite tes amis avec ton lien (#99), **inscrits seulement**, sans mention de récompense | ✨ mineure · Profil | 05/12 21:09 |
| Auto-Dig ne se fige plus (#64-D) | 🛠️ mineure | 04/12 15:10 |
| Nouveau : « Quoi de neuf ? » (#102) | ✨ mineure | à la mise en service |

Heures de Bruxelles. Volontairement **non annoncés** : les e-mails de saison (#94, destinés au propriétaire seulement), la détection anti-autoclic (#92), les collections S51/S52 (préparées mais pas encore trouvables), les échanges de souvenirs (désactivés), la récompense de collection 7/7 (#100, non livrée).

## 3. SHA, branche et procédure de test

- Branche `feature/102-nouveautes-retour` (`cda6db6`), intégrée dans `develop` en **`bf82e45`**.
- `test/whats-new.test.js` (13 tests) couvre :
  - la migration en ajout seul, rejouable ;
  - 0, 18 et 100 annonces : une seule fenêtre, tri, compteurs ✨/🛠️, liste limitée et historique paginé ;
  - nouveau et ancien joueur, disponibilité réelle prise en compte ;
  - « consultée » distincte de « lue », accusé idempotent, état partagé entre appareils, correction admin sans remise en non lu ;
  - « Lire plus tard », pas de réouverture au F5, réouverture seulement pour une nouveauté importante plus récente ;
  - mineures seulement → pastille, absence ≥ 3 jours → récapitulatif, réglage OFF ;
  - public « inscrits » jamais servi aux invités ;
  - la validation des textes (ticket, SHA, jargon, HTML) et la validité des 11 entrées du dépôt ;
  - la chaîne import → brouillon → publication après confirmation → programmation → correction → retrait au retour arrière → dépublication admin respectée ;
  - la présence de la règle durable et du contrôle CI.
- Suite complète : **1190/1190** sur la branche ; **1190/1190** dans la release au SHA exact `bf82e45` (après `npm ci`). L'arbre de `develop` est identique à celui de la branche testée.
- `node scripts/check-player-changelog.js` : 11 entrées valides.

**Essai navigateur** (Chromium, serveur de test port 3102, base jetable, ancien compte de 30 jours, délai de confirmation réglé à 1 min) :

- **Publication** : les 11 entrées sont importées en brouillon puis publiées par le planificateur.
- **PC 1280×900** :
  - le tutoriel « Première partie ? » passe d'abord (priorité respectée), puis UNE fenêtre « 10 nouveautés · 1 correction » ;
  - 5 entrées visibles, puis 10 après « Voir les 5 autres » ;
  - « Lire plus tard » → fenêtre fermée, pastille « 9+ » ; F5 → pas de réouverture ;
  - cloche : onglets « ✨ Nouveautés (10) / 🛠️ Corrections (1) ».
- **Téléphone 390×844 et petit écran 320×640** : une seule fenêtre, sans défilement horizontal.
- **Deux appareils** :
  - téléphone en anglais (« What's new since your last visit? · 10 new features · 1 fix ») → « Mark all as read » → 11 états « lu » en base ;
  - PC du même compte : aucune fenêtre, pastille masquée, historique consultable sans étiquette « Nouveau ».
  - Une correction critique publiée ensuite → une fenêtre « 1 correction », section corrections ouverte → Échap = « Lire plus tard » enregistré.
- **Invité** : aucune fenêtre, aucun appel aux routes d'état, entrée « inscrits seulement » absente.
- Aucune erreur JavaScript.

## 4. Vérifications et impact sur les données

- **Migration en ajout seul**, idempotente :
  - 7 colonnes ajoutées à `news_items` (`kind`, `importance`, `available_at`, `app_link`, `audience`, `auto_publish_at`, `changelog_hash`) par `ALTER TABLE … ADD COLUMN` ;
  - 2 tables ajoutées (`news_item_states`, `news_recap`) ;
  - 4 réglages avec valeur par défaut : `news_recap_auto` = true, `news_recap_absence_days` = 3, `news_recap_snooze_days` = 3, `news_changelog_confirm_minutes` = 10.
- Aucune donnée joueur (compte, progression, monnaie, classement) n'est lue pour être modifiée. Les annonces existantes de #50 (sans type) restent inchangées.
- **Copie de la base de production** (release `bf82e45`, `NODE_ENV=production`, port 3122) :
  - `/health` ok, `/api/version` = `1.0.0+bf82e45` ;
  - empreintes (lignes + hachage de toutes les colonnes) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après le démarrage, puis après une publication simulée du changelog ; `quick_check` = ok ;
  - 11 brouillons importés, **invisibles** au démarrage (`/api/news` : 0 nouveauté, les 2 annonces de #50 inchangées) ;
  - publication simulée : 6 comptes sur 6 auraient le récapitulatif une fois (un compte récent n'a que 10 nouveautés non lues, la 11e datant d'avant son inscription), les invités voient 10 entrées (sans le parrainage).
  - Copie supprimée ensuite.

## 5. Déploiement

- **Déployé** : `677e0f8` → **`bf82e45`** le 05/12 à 22:04 (Bruxelles), par avance rapide de `main` et `scripts/deploy.sh` de la release.
- **Sauvegarde vérifiée** : `~/backups/dig/dig-20261205-220441-pre-deploy-bf82e45.sqlite`.
- **Après déploiement** :
  - dig.lodygames.com et dig.lodylands.com répondent 200, version `1.0.0+bf82e45` ;
  - journal du service sans erreur, `quick_check` = ok ;
  - empreintes joueurs **identiques** à la sauvegarde pré-déploiement.
- **Publication réelle** : 11 entrées importées en brouillon à 22:04. Le planificateur les a **publiées à 22:14** (10 minutes de service confirmé). Le journal contient `changelog_import` ×11 et `changelog_publish` ×11.
- **Chromium en production** (invité ; aucun compte n'a été créé en production), lodygames 1280×900 et lodylands 390×844 :
  - cloche → « Quoi de neuf ? » avec les onglets « ✨ Nouveautés (9) / 🛠️ Corrections (1) ». Le parrainage, réservé aux inscrits, est absent ;
  - aucune fenêtre de récapitulatif pour un invité, aucune erreur JavaScript, pas de défilement horizontal.
- **Non vérifié en production** : l'ouverture du récapitulatif pour un compte inscrit. Elle a été vérifiée sur la copie de la base et sur le serveur de test ; elle reste à confirmer par ta recette.
- **Retour arrière** :
  - code : `git -C /home/ubuntu/Dig reset --keep 677e0f8 && sudo systemctl restart dig` (`package-lock.json` inchangé, rien à réinstaller) ;
  - données : les 7 colonnes et 2 tables ajoutées restent, sans effet sur l'ancienne version ;
  - mais l'ancienne version afficherait les 11 annonces publiées comme des annonces ordinaires dans la cloche. Il faudrait alors les dépublier dans le panel (📰 Actualités → Dépublier).
- Aucune génération IA n'était en cours au moment du redémarrage.

### Test fonctionnel à faire par le propriétaire (≈ 2 min)

1. **PC, connecté à ton compte, à partir de 10 minutes après le déploiement** (Ctrl+F5) : après 2 à 3 s sans cliquer, **une seule** fenêtre « Quoi de neuf depuis ta dernière visite ? ».
   - Le décompte « 10 nouveautés · 1 correction » ; en tête « Clôture du 7 décembre : pas de changement de ligue » (Important).
   - « Voir les 5 autres » déplie le reste ; « 🛠️ Corrections de bugs (1) » est replié.
2. Clique **« Lire plus tard »** → message « Gardé dans la cloche 🔔 » ; la cloche affiche une pastille. F5 : la fenêtre ne revient pas.
3. **Sur ton téléphone** (même compte) : pas de fenêtre ; la cloche a la même pastille → « Quoi de neuf ? » → onglets ✨ / 🛠️ → « 📋 Récapitulatif » rouvre la fenêtre → **« Tout marquer comme lu »**.
4. Retour sur le PC, F5 : plus de pastille ; l'historique reste dans la cloche.
5. Facultatif, panel → 📰 Actualités : les 11 annonces ont un type (✨/🛠️) et la mention « changelog du dépôt ». Une fiche → ⚙️ 3 montre les champs « Quoi de neuf ? ».

## 6. Choix techniques faits seul

- **Extension de #50 plutôt qu'un nouveau système** : une seule cloche, une seule pastille (annonces + nouveautés non lues), un seul panel. La date « lu jusqu'à » de #50 reste pour les annonces ordinaires ; le changelog a un état **par annonce**, côté serveur.
- **Confirmation de mise en service = 10 minutes de service** du code qui contient l'entrée. `deploy.sh` revient en arrière en moins de 60 s si la santé échoue : une annonce n'est donc jamais publiée pour une version annulée. Après un retour arrière manuel plus tardif, le démarrage de l'ancienne version retire les entrées absentes. Ce retrait ne s'applique qu'à partir de cette version : un retour à `677e0f8` laisserait les 11 annonces visibles comme des annonces ordinaires, à dépublier dans le panel.
- **Une entrée = un fichier** : deux tickets en parallèle n'entrent jamais en conflit Git.
- **Pertinence par la date de disponibilité réelle** et non par la date de publication : un compte créé le 05/12 ne voit pas comme « manquée » une nouveauté du 04/12 publiée aujourd'hui en rattrapage.
- **Ouverture automatique** :
  - à la première visite après ce déploiement, les anciens joueurs voient le récapitulatif une fois, parce qu'il contient des nouveautés importantes, dont la règle du 7/12 ;
  - ensuite, seulement pour une nouvelle nouveauté importante ou après 3 jours d'absence. Les deux seuils sont réglables (`news_recap_*`).
- **Parrainage annoncé sans la récompense** : le ticket interdit les promesses de récompenses dans les annonces. Le texte renvoie aux règles affichées dans Profil.
- **Clôture du 7/12 classée « importante »** (pas « critique ») : elle ne fait perdre aucune progression.

## 7. Décisions demandées au propriétaire

Aucune décision bloquante. Points facultatifs :

1. **Paragraphe pour le modèle de consigne DIGORCH**. `CLAUDE.md` suffit, mais pour l'avoir aussi dans le message de lancement, à ajouter à `/opt/dig-orch/session_prompt.md` (section « Livraison ») :
   > « Changelog joueur obligatoire (#102) : si le ticket change ce que voient les joueurs, ajoute `server/content/changelog/<clé>.json` (kind feature|fix, FR/EN/NL/ES, voir README du dossier) et cite-le dans le rapport ; sinon une ligne `Changelog-joueur: aucun (raison)` dans un commit. »
   Recommandation : l'ajouter avec le correctif #101 (même fichier).
2. **Seuils d'ouverture automatique** : 3 jours d'absence et 3 jours après « Lire plus tard ». Recommandation : garder.

## 8. Reste à réaliser

- (Après lancement) Brancher les annonces automatiques de saison et d'événement (#50) dans le changelog, avec une importance, pour qu'elles entrent aussi dans le récapitulatif.
- (Après lancement) Notification push ou e-mail des nouveautés importantes, une fois le SMTP joueur disponible (#43).
- (Après lancement) Petit aperçu mobile dédié dans la fiche admin : l'aperçu actuel de #50 montre la carte de la cloche, pas la fenêtre de récapitulatif.
