# Ticket #121 — Onglet « Bientôt / Soon » dans les actualités

Lien : https://github.com/ReC82/Dig/issues/121. Session DIGORCH du 07/12/2026.

## 1. État réel

**Déployé en production (SHA `95c96a9`), en attente de ta recette.**

Classement : **Après lancement** (communication joueur, P1). Rien ne bloque le MVP.

## 2. Ce qui a changé

### Dans le jeu (cloche 🔔)
- La section « Quoi de neuf ? » a maintenant **trois onglets** : ✨ Nouveautés, 🛠️ Corrections et **🔜 Bientôt**. Selon la langue, le dernier s'appelle Soon, Op komst ou Pronto. « À venir » et « Dernières actualités » restent en dessous, sans changement.
- **Bientôt** affiche :
  - une phrase d'introduction : « Ce que l'équipe prépare. Sans date pour l'instant… » ;
  - puis les annonces dans l'ordre que tu choisis. Chacune a une icône, un titre, une phrase et une image facultative. Son texte complet s'ouvre avec « Lire la suite ».
- **Aucune date n'est affichée**, ni envoyée au jeu.
- **Rien n'est intrusif** : une annonce Bientôt n'allume pas la pastille de la cloche et n'ouvre aucune fenêtre.
- Si aucune nouveauté n'existe, l'onglet Bientôt s'ouvre par défaut. Sinon, c'est Nouveautés.
- Textes : FR, EN, NL et ES, plus l'italien en aperçu.
  - En néerlandais, l'onglet s'appelle **« Op komst »**, parce que « Binnenkort » est déjà le nom de la section « À venir ».
- Vérifié sur PC (1280×900) et sur mobile (390×844), en FR, NL et ES, en production : aucune erreur dans la console.

### Annonce publiée (ta demande du 07/12, 11:13)
**🏛️ « Inventaire et monuments historiques »**, en **première position**, dans les 4 langues :
- **Phrase** : « Les matériaux que tu mines auront bientôt une nouvelle utilité ! »
- **Lire la suite** : « Première étape : constitue ton inventaire de ressources. À terme, tu pourras participer avec la communauté à la construction de monuments historiques. »

Il n'y a ni date, ni règle de récolte, ni bonus. Ton texte est repris au **tutoiement**, comme le reste du jeu.

C'est l'annonce n° 56 dans le panel. Elle a été publiée une seule fois, au démarrage du 07/12 à 17:09, et la décision est enregistrée dans `admin_config_decisions`. Si tu l'archives, elle ne revient jamais.

### Annonce « Nouvelles missions quotidiennes » : NON publiée
Ta consigne était de la publier seulement si la fonctionnalité était encore à venir. Ce n'est plus le cas :
- tu as donné ton GO à #68 le 07/12, et les missions graduées avec le 🎁 Bonus du jour sont **actives pour tous dès le 08/12 à 00:00** ;
- elles ont déjà leur nouveauté ✨ dans le changelog.

Les annoncer comme « Bientôt » quelques heures avant leur activation les aurait présentées comme futures alors qu'elles sont actives. Si tu veux quand même une ligne pour ce soir, crée-la avec « ＋ 🔜 Bientôt », puis utilise « Livré → Nouveautés » ou « Archiver » demain.

### Dans le panel (📰 Actualités)
- **« ＋ 🔜 Bientôt »** ouvre la fiche habituelle, réglée sur la catégorie Bientôt avec l'icône 🔜. Le bouton « ＋ Ajouter » permet aussi de choisir la catégorie « 🔜 Bientôt ».
- Section **🔜 « Bientôt »** dans « ⚙️ 3. Catégorie… » :
  - **Ordre** : 0 = en premier ; sans ordre, l'annonce va à la fin ;
  - **Image facultative** : adresse `https://…` ou fichier du jeu `/img/….png` (javascript:, data: et http: sont refusés).
- **Filtre « Catégorie : 🔜 Bientôt »** : la liste s'affiche dans l'ordre du jeu.
- Le brouillon, la publication, la programmation, le retrait de publication et l'archivage fonctionnent comme pour les autres annonces. **Un brouillon reste invisible.** La mise en forme IA garde la catégorie Bientôt et retire toute date.
- **« ✅ Livré → Nouveautés… »**, sur la ligne d'une annonce Bientôt, demande une confirmation, puis :
  - l'annonce devient une ✨ nouveauté (onglet Nouveautés), disponible à partir de maintenant ;
  - publiée, elle apparaît comme **non lue** pour les joueurs (pastille de la cloche) ; en brouillon, elle reste invisible ;
  - l'action est journalisée.

  Relis le texte avec « Modifier » pour le mettre au passé.
- Rien n'est importé automatiquement depuis GitHub.

## 3. SHA, branche et tests
- Branche `feature/121-bientot`, commit `60d0e8d`.
- **SHA sur `develop` = SHA déployé : `95c96a9`.**
- `test/news-soon-121.test.js` (8 tests) vérifie :
  - un brouillon invisible ;
  - l'ordre, une annonce sans date, l'absence de pastille, la visibilité pour les invités ;
  - l'archivage et le filtre admin ;
  - les validations : ordre, image (javascript:, data:, http:, `..`), aucun Type changelog ;
  - « Livré → Nouveautés » : nouveauté non lue, brouillon conservé, annonce archivée refusée, journal ;
  - ta décision : appliquée une seule fois, en première position, en 4 langues, jamais recréée après archivage, sans missions, sans date ni montant ;
  - les routes HTTP (admin 401, public) ;
  - l'interface (onglet, traductions, panel).
- Non-régression : #50 `news.test.js`, #102 `whats-new*`, langues et changelog.
- **Suite complète** :
  - 1415/1415 dans le worktree ;
  - **1415/1415 dans la release au SHA exact, sans fichier de clé IA** (`HOME=$(mktemp -d) npm test`).
- Navigateur (Chromium headless) :
  - serveur de test (base jetable, port 3121) : panneau PC et mobile en FR, NL et ES ; panel avec « ＋ 🔜 Bientôt », enregistrement en brouillon, filtre, ordre et bouton « Livré » ; aucune erreur ;
  - production : onglet visible et annonce affichée en FR, NL et ES.
- **GitHub Actions** : `develop` 95c96a9 **success** (https://github.com/ReC82/Dig/actions/runs/47860121716). `main` 95c96a9 : voir le commentaire du ticket (run https://github.com/ReC82/Dig/actions/runs/47862817121).

## 4. Impact sur les données
- Migration : **2 colonnes ajoutées** à `news_items` (`sort_order`, `image_url`) par `ALTER TABLE ADD COLUMN`, de façon idempotente. Aucune autre table n'est touchée.
- Copie de la base de production :
  - empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après le démarrage ;
  - `quick_check` = ok ;
  - copie supprimée ensuite.
- Après le déploiement :
  - le nombre de lignes est identique ;
  - seuls changent une sauvegarde (version 21487 → 21488, partie en cours) et des compteurs de suivi, sans aucune perte.
- Aucun appel d'IA, aucune dépense.

## 5. Déploiement
- `22ee2ec` → **`95c96a9`**, le 07/12 à 17:09 (Bruxelles), avec `scripts/deploy.sh` (script de la release).
- Sauvegarde vérifiée : `~/backups/dig/dig-20261207-170903-pre-deploy-95c96a9.sqlite`.
- Vérifications :
  - les 2 domaines répondent 200, version `1.0.0+95c96a9` ;
  - journal sans erreur ;
  - `quick_check` ok.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 22ee2ec` puis `sudo systemctl restart dig`.
  - Les 2 colonnes restent, sans effet.
  - Sur l'ancien code, l'annonce n° 56 (catégorie inconnue) apparaîtrait dans « Dernières actualités » : archive-la dans le panel dans ce cas.
- Changelog joueur : `server/content/changelog/2026-12-07-onglet-bientot.json` (✨, mineure, lien vers la cloche). Elle est publiée automatiquement 10 minutes après la mise en service.

### Test fonctionnel à faire (≈ 4 min)
1. **Jeu** (Ctrl+F5), sur téléphone puis sur PC : 🔔 → onglet **🔜 Bientôt (1)** → « Inventaire et monuments historiques » → « Lire la suite ». Attendu : texte complet, sans date. La pastille ne compte pas cette annonce.
2. Change la langue (EN, NL, ES) : l'onglet devient Soon, Op komst ou Pronto, et le texte est traduit.
3. **Panel** (/admin/, Ctrl+F5) → 📰 Actualités → **« ＋ 🔜 Bientôt »** → un titre, Ordre = 1 → « Enregistrer le brouillon ». Attendu : rien de nouveau dans le jeu. Publie-la : elle apparaît dans Bientôt, après l'inventaire.
4. Sur cette annonce d'essai, « ✅ Livré → Nouveautés… ». Attendu : elle quitte Bientôt et apparaît dans ✨ Nouveautés, non lue. Archive-la ensuite.

## 6. Choix techniques faits seul
- **Onglet** dans la section « Quoi de neuf ? » plutôt qu'un nouvel écran : les vues existantes restent intactes, et c'est à côté des nouveautés vers lesquelles l'annonce sera déplacée.
- **Pas de pastille ni de fenêtre** pour Bientôt, comme demandé (« pas de notification intrusive »).
- **Image par adresse** (https ou fichier du jeu), sans téléversement : c'est simple et sûr. Un téléversement pourra suivre si tu en as besoin.
- **Décision unique au démarrage**, plutôt qu'une saisie manuelle dans la base de production : elle est traçable et ne se rejoue jamais.
- Libellé NL **« Op komst »**, pour éviter deux « Binnenkort ».
- Une annonce Bientôt ne peut pas avoir de Type changelog : « Livré → Nouveautés » le fait au bon moment.

## 7. Décisions demandées au propriétaire
Aucune décision nécessaire. Facultatif : remplacer le tutoiement par ton « vous » d'origine, ou ajouter une image (champ Image de la fiche n° 56).

## 8. Reste à réaliser (Après lancement)
- Téléversement d'image directement dans la fiche (aujourd'hui : adresse ou fichier déjà présent dans le jeu).
- L'inventaire (#52) et les monuments (#82) restent des idées futures : l'annonce ne promet rien de plus.

---

# Mise à jour du 17/12/2026 — Bientôt tenu à jour (ton retour du 17/12, 16:38)

## 1. État réel

**Déployé en production (SHA `33cfb75`) le 17/12 à 18:25 (Bruxelles) — en attente de ta recette.**

Classement : **Après lancement** (communication avec les testeurs). Rien ne bloque le MVP.

## 2. Ce qui a changé

### Six annonces dans 🔜 Bientôt (en ligne)
Elles s'affichent dans ton ordre, en FR, EN, NL et ES, au tutoiement. Elles n'ont ni date, ni prix, ni quantité, ni nom provisoire.

| # | Annonce (FR) | Chantier |
|---|---|---|
| 70 | 🃏 Tes objets en cartes à collectionner | #137 |
| 71 | 🛒 Une boutique plus complète (rayons, ressources pour compléter l'inventaire) | #134, boutique de ressources |
| 72 | 🔮 Des runes pour orienter ton minage | #144 |
| 73 | 💣 Bombes spécialisées (« tes bombes actuelles restent comme elles sont ») | #146 |
| 74 | 🥚 Œufs fossilisés et créatures anciennes (œuf dans l'ambre, incubateur, patience) | #135 |
| 75 | 🏘️ Ton village va grandir (nouveaux bâtiments) | #136, évolutions |

Ce que les textes ne révèlent pas :
- ni le nom de la créature, ni la profondeur de 250 m, ni les quotas, ni l'édition fondatrice ;
- ni les prix des runes et des bombes, ni le « 10 blocs » des runes ;
- ni l'agriculture du village.

Comme les autres annonces Bientôt, elles n'allument pas la pastille et n'ouvrent aucune fenêtre. Tu peux les modifier, les réordonner ou les archiver dans le panel (📰 Actualités → filtre 🔜 Bientôt).

### Passage automatique de Bientôt à Nouveautés
Chaque annonce a maintenant une clé interne :

| Clé | Annonce |
|---|---|
| `cartes-collection` | 🃏 Cartes à collectionner |
| `boutique-ressources` | 🛒 Boutique plus complète |
| `runes` | 🔮 Runes |
| `bombes-specialisees` | 💣 Bombes spécialisées |
| `oeufs-creatures` | 🥚 Œufs et créatures |
| `village-evolutions` | 🏘️ Village qui grandit |

Quand un ticket livre réellement la fonctionnalité, son entrée du changelog joueur indique `"replacesSoon": "<clé>"`. Dès que la nouveauté ✨ est publiée, l'annonce Bientôt est **archivée automatiquement**, jamais supprimée. La nouveauté est publiée 10 minutes après la mise en service, ou à sa date de disponibilité.

Ce que ça garantit :
- une avant-première privée ou une fonctionnalité derrière un drapeau OFF reste dans Bientôt ;
- une clé inconnue fait échouer le contrôle du changelog en CI ;
- une annonce dont la fonctionnalité est déjà livrée n'est jamais publiée comme « à venir ».

### Règle durable pour les sessions suivantes
`CLAUDE.md` contient maintenant la section « Onglet 🔜 Bientôt tenu à jour à chaque livraison ». Le README du changelog explique comment faire. À chaque ticket :
- si la fonctionnalité autorisée n'a pas encore d'annonce, en ajouter une ;
- à la livraison réelle, ajouter `replacesSoon` dans l'entrée du changelog ;
- en cas d'activation plus tard depuis le panel, utiliser « ✅ Livré → Nouveautés » ou « Archiver » ;
- citer l'annonce dans le rapport.

## 3. Audit duels (#126) et échanges (#93)
Ces deux fonctionnalités sont **disponibles**. Elles ne sont **pas** dans Bientôt, et c'est correct.

- **Duels** (#126) :
  - le drapeau serveur `pvp_mode` est sur `on` ;
  - 2 duels ont déjà été joués (16/12 et 17/12) ;
  - la nouveauté ✨ « Nouveau : les duels ⚔️ » est publiée ;
  - l'ancienne annonce Bientôt « Duels PvP » (n° 59) est archivée.
- **Échanges de souvenirs** (#93) :
  - `trades_enabled` = 1 depuis le 17/12 à 13:11 ;
  - conditions : compte de 1 jour minimum et 200 blocs ;
  - la nouveauté ✨ « échange tes souvenirs en double » est publiée ;
  - aucun échange n'a encore eu lieu.
- **Déjà disponibles, donc absentes de Bientôt** : inventaire, monuments, revente de matériaux et Mon village (drapeaux `public`). L'ancienne annonce « Inventaire et monuments » (n° 56) est archivée.
- **Œufs et créatures** : avant-première privée (compte propriétaire seulement), drop réel OFF. Ils restent donc annoncés dans Bientôt.

## 4. SHA, branche et tests
- Branche `feature/121-bientot-maj` (commit `82ad214`). L'ancienne branche `feature/121-bientot` était déjà fusionnée.
- **SHA sur `develop` = SHA déployé : `33cfb75`.**
- `test/news-soon-maj-121.test.js` (5 tests) vérifie :
  - les 6 clés et les 4 langues ; aucun chiffre, aucune date, aucun nom provisoire, ni duels ni échanges ;
  - la publication unique, dans l'ordre, sans pastille ; une annonce archivée n'est jamais recréée ;
  - la validation de `replacesSoon` ;
  - l'archivage à la publication de la nouveauté, et pas avant ;
  - une décision ignorée si la fonctionnalité est déjà livrée.
- Non-régression : tests Bientôt #121 et #126, `whats-new*`, `news`, `inventory-monuments-132`.
- **Suite complète** :
  - 1544/1544 dans le worktree ;
  - **1544/1544 dans la release au SHA exact, sans fichier de clé IA** (`HOME=$(mktemp -d) npm test`).
- **Copie de la base de production** (serveur de la release sur le port 3122) :
  - les 6 annonces ont été publiées (n° 70 à 75) ;
  - empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** ;
  - `quick_check` ok ; copie supprimée.
- **Navigateur** (Chromium, sur la copie) : onglet « 🔜 Bientôt (6) » en mobile 390×844 (FR) et en PC 1280×900 (ES), aucune erreur.
- **GitHub Actions** : voir le commentaire du ticket. Le résultat y est indiqué séparément.

## 5. Données et déploiement
- Aucune migration : seules 6 lignes ont été ajoutées à `news_items`, et 6 décisions dans `admin_config_decisions`.
- Aucune donnée joueur n'est touchée. Empreintes de production identiques avant et après le déploiement.
- `93a87e5` → **`33cfb75`** avec `scripts/deploy.sh` (script de la release).
- Sauvegarde vérifiée : `~/backups/dig/dig-20261217-182540-pre-deploy-33cfb75.sqlite`.
- Vérifications :
  - les 2 domaines répondent 200, version `1.0.0+33cfb75` ;
  - le journal montre seulement les 6 publications ;
  - `quick_check` ok.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 93a87e5`, puis `sudo systemctl restart dig`. Les annonces n° 70 à 75 restent dans Bientôt (catégorie connue de l'ancien code). Pour les retirer, archive-les dans le panel.
- Changelog joueur : **aucune entrée**. Les annonces Bientôt sont elles-mêmes le contenu visible, sans pastille par ta décision. Commit : `Changelog-joueur: aucun (…)`.

### Test fonctionnel à faire (≈ 3 min)
1. **Jeu** (Ctrl+F5), sur téléphone : 🔔 → **🔜 Bientôt (6)**. Attendu : les 6 annonces dans l'ordre cartes, boutique, runes, bombes, œufs, village, avec « Lire la suite », sans date ni prix.
2. Change la langue (EN, NL, ES). Attendu : l'onglet devient Soon, Op komst ou Pronto, et les textes sont traduits.
3. Vérifie que **Duels** et **Échanges** sont dans ✨ Nouveautés, et pas dans Bientôt.
4. Facultatif, dans le panel : 📰 Actualités → filtre 🔜 Bientôt. Retouche un texte ou l'ordre si tu le souhaites.

## 6. Choix techniques faits seul
- **Décision unique au démarrage**, comme les annonces n° 56 et n° 59, plutôt qu'une saisie dans la base de production. C'est traçable et jamais rejoué : une annonce archivée ne revient pas.
- Pour #134, l'annonce parle de la « boutique plus complète » avec des ressources. La revente de matériaux, elle, est déjà active.
- **Archivage, et non « Livré → Nouveautés »**, quand le changelog livre la fonctionnalité : la nouveauté ✨ existe déjà, il n'y a donc pas de doublon.
- Ordre 10 à 15 : les nouvelles annonces passent après les anciennes (archivées). Les tests existants restent valables.

## 7. Décisions demandées au propriétaire
Aucune décision nécessaire. Facultatif : relire les 6 textes. Ils sont modifiables dans le panel, et le passage automatique continue de fonctionner.

## 8. Reste à réaliser (Après lancement)
- Les sessions qui livrent #137, #134, #144, #146, #135 et #136 devront ajouter `replacesSoon` à leur entrée du changelog. La règle est dans `CLAUDE.md`.
- Pour une fonctionnalité activée plus tard depuis le panel (par exemple le drop réel des œufs), le passage n'est pas automatique : « Livré → Nouveautés » ou « Archiver » à la main.

---

# Mise à jour du 19/12/2026 — Fil d'actualités magazine compact (ta recette mobile du 19/12, 13:25)

Ticket : [#121](https://github.com/ReC82/Dig/issues/121) — Onglet Bientôt / Soon.

## 1. État réel
**Déployé en production (`50ab543`) — en attente de ta recette.** Classement : **Après lancement** (confort et attractivité, rien ne bloquait).

## 2. Ce qui a changé (dans le jeu)
Ton retour : « contenu pertinent mais UX trop textuelle, peu attractive ». La cloche est maintenant un **fil compact, illustré** :

- **Une carte par annonce** : vignette, titre, date et résumé sur 2 lignes. **Touche la carte** pour lire la suite : texte complet, bouton vers l'écran concerné (« Voir la Boutique → »…), lien éventuel.
- **À la une** : quand la 1re annonce d'un onglet est importante et a une image, elle s'affiche en grand.
- **Onglets alignés** (icône au-dessus, même largeur) : ✨ Nouveautés · 🛠️ Corrections · 🔜 Bientôt · 📰 Actus. Un onglet vide est **masqué**. Une pastille rouge indique les non-lus de l'onglet. À l'ouverture, la cloche montre le premier onglet qui a du non-lu.
- **Plus de doublon Bientôt / À venir** : les événements datés (« À venir ») sont rangés dans 🔜 Bientôt, avec leur date 📅. Les saisons et événements passés sont dans 📰 Actus.
- **Barre compacte** en haut : « 2 non lues · 📋 Récap · ✓ Tout lu », et **💬 Discord ↗** en petit bouton à droite. Le gros bloc Discord a disparu, l'explication reste au survol et pour les lecteurs d'écran.
- **« 1 non lues » corrigé** : singulier et pluriel en FR, EN, NL et ES.
- **Contraste** relevé : dates, résumés, bordures et texte d'intro de Bientôt.
- **Lecture et pastille** : ouvrir le détail d'une nouveauté la **marque lue**. La pastille et les compteurs baissent tout de suite. Avant, la pastille disparaissait à l'ouverture puis **revenait** au rafraîchissement suivant (toutes les 10 min), parce qu'une nouveauté ne comptait comme lue qu'après « Tout marquer comme lu ». Le récapitulatif et « Tout lu » sont inchangés.

### Vignettes
Pour chaque annonce, dans l'ordre :
1. l'**image de l'annonce** (panel, ou champ `image` du changelog) ;
2. sinon, le **pictogramme déjà appliqué** de l'écran concerné (Boutique, Collection, Saison…) ;
3. sinon, l'**emoji** sur une tuile colorée.

Une correction garde sa tuile 🛠️. Une image qui ne charge pas est remplacée par l'emoji : jamais d'image cassée.

- **Réutilisées** : la maison du village (#149) et l'œuf de Lithor (#153).
- **Générées par IA**, une image par appel, dans le style de la bibliothèque (référence `pierre.png`) : **runes, bombes, duels, échanges, cartes à collectionner**. Aucune pour un microcorrectif.
- **13 annonces illustrées** :
  - 12 nouveautés importantes ou de ces thèmes ;
  - l'annonce 🔜 « Ton village va grandir », illustrée **une fois** (décision `issue121-soon-image-village-2026-12-19`, jamais par-dessus une image déjà choisie).
- Les nouveautés illustrées sont réservées aux comptes inscrits : un invité voit les pictogrammes.

### Panel admin
- Champ **« 🖼 Vignette du fil (facultatif) »** pour **toute** annonce, plus seulement Bientôt.
- **Aperçu réel** dans « Aperçu joueur ». Si l'image est introuvable, un message prévient que le jeu affichera l'emoji.
- Écran **Village** ajouté à « Écran à ouvrir ».

Captures (serveur de test, compte avec 3 nouveautés non lues ; puis production en invité) :

![Mobile — Nouveautés](img/2026-12-19_ticket-121-mobile-1-nouveautes.webp) ![Mobile — détail ouvert](img/2026-12-19_ticket-121-mobile-2-detail.webp) ![Mobile — Bientôt](img/2026-12-19_ticket-121-mobile-3-bientot.webp)

![PC (ES) — détail](img/2026-12-19_ticket-121-pc-2-detail.webp) ![Production — invité mobile](img/2026-12-19_ticket-121-prod-invite-mobile.webp)

![Admin — aperçu de la vignette](img/2026-12-19_ticket-121-admin-ok.webp)

### Génération IA (#154 + ton GO du 19/12)
Outil : `tools/news/generate-thumb.js`, avec le client existant. La clé n'est jamais affichée. Journal dédié : `~/.local/state/dig-icons/news-121.jsonl`, recopié dans le journal commun.

| Heure (UTC) | Vignette | Modèle / point d'accès | Résultat | Coût estimé |
|---|---|---|---|---|
| 20:31 | runes | gpt-image-2.5-sunburst / edits | OK | 0,0817 USD |
| 20:31 | bombes | idem | **refusée par la modération** (« bombe… mèche allumée ») | 0 |
| 20:32 | bombes (reformulée : objet de jeu vidéo classique) | idem | OK | 0,0817 USD |
| 20:33 | duels | idem | OK | 0,0816 USD |
| 20:33 | échanges | idem | OK | 0,0817 USD |
| 20:34 | cartes | idem | OK | 0,0817 USD |

**Total : 6 appels, 5 images, ≈ 0,41 USD estimés.** Chaque image a été contrôlée visuellement avant l'appel suivant. Une seule reformulation, après le refus de la modération. Post-traitement déterministe (`tools/news/process-thumbs.js`) : WebP 256 px de 11 à 21 Ko, dans `public/assets/news/v1/`. Sources 1024 px dans `art/news/v1/source/`.

### Changelog joueur
Nouvelle entrée `2026-12-19-actualites-fil-illustre` (✨, mineure, FR/EN/NL/ES). Elle sera publiée 10 min après la mise en service. Pas de `replacesSoon` : aucune annonce Bientôt ne correspondait à cette refonte. Pas de nouvelle annonce Bientôt : la refonte est active pour tous.

## 3. SHA, branche et tests
- Branche `feature/121-fil-magazine` ; commit `e02aa31` ; **develop `50ab543`** (merge). Rapport intégré ensuite.
- Fichiers principaux :
  - `public/js/news.js` (fil, cartes, onglets, lecture au détail) et `public/css/style.css` ;
  - `public/js/i18n.js`, `i18n/it.json` et `public/js/locales/it.js` ;
  - `server/news.js` (`imageUrl` servi pour toute annonce, décision vignette) et `server/whatsNew.js` (champ `image` contrôlé : fichier `/assets/…` existant) ;
  - `server/index.js` ; admin (`index.html`, `admin.js`, `admin.css`) ;
  - 12 entrées du changelog + README.
- **Tests locaux** :
  - `npm test` **1736/1736** sur develop `50ab543` et **1736/1736** dans la release au SHA exact, sans fichier de clé IA (`HOME` temporaire) ;
  - nouveau `test/news-magazine-121.test.js` (8 tests) : contrôle du champ `image`, import sans écraser l'image du panel, décision unique, fichiers légers, onglets vides masqués, À venir dans Bientôt, détail → `/api/news/read` → pastille éteinte, singulier/pluriel, textes FR/EN/NL/ES, admin.
  - `test/discord-access-50` et `test/news-soon-121` adaptés au nouveau rendu.
- **Navigateur** (Chromium headless, serveur de test 3121 arrêté ensuite) :
  - mobile FR : pastille 3 → 2 après un détail ouvert → éteinte après « Tout lu » → toujours éteinte après rechargement ;
  - PC ES : 6 → 2 → éteinte → éteinte ;
  - aucune erreur JS côté jeu ;
  - admin : aperçu de la vignette et message de repli vérifiés.
- **GitHub Actions** :
  - branche `e02aa31` : **success** ;
  - develop `50ab543`, [run 50541586573](https://github.com/ReC82/Dig/actions/runs/50541586573) : 1er essai **failure**. Cause : `security.test.js` « production : en-têtes… » (connexion `secu1` non obtenue sur le runner), puis délai du job (8 min) dépassé. Ce test n'est pas touché par ce ticket et le même code était vert sur la branche. Relance du job : **success**.
  - main `50ab543` : voir le commentaire du ticket.

## 4. Données et déploiement
- Aucune migration, aucune donnée joueur touchée. Seuls changent :
  - `image_url` de 13 annonces ;
  - le texte des 12 entrées du changelog, identique (mise à jour de l'empreinte) ;
  - 1 décision dans `admin_config_decisions`.
  Les états lu/non lu des joueurs sont conservés.
- Copie de la production, démarrée avec la release :
  - journal = 1 vignette posée, 12 `changelog_update`, 1 import en brouillon ;
  - empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ;
  - `quick_check` ok ; copie supprimée.
- **Déploiement** `d06cf08` → **`50ab543`** (`scripts/deploy.sh` de la release). Sauvegarde vérifiée : `~/backups/dig/dig-20261219-224537-pre-deploy-50ab543.sqlite`.
- **Après déploiement** :
  - les 2 domaines répondent 200, version `1.0.0+50ab543` ;
  - vignettes servies (`image/webp`) ;
  - journal : seulement la décision vignette ;
  - `quick_check` ok ;
  - empreintes joueurs identiques à la sauvegarde ;
  - production en invité mobile : fil, onglets et Discord compact, sans erreur.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep d06cf08`, puis `sudo systemctl restart dig` (package-lock inchangé). L'ancien code ignore `image_url` sur les nouveautés.

### Test fonctionnel à faire (≈ 3 min, téléphone)
1. Ctrl+F5 (ou relance l'app). Ouvre 🔔. Attendu :
   - « n non lue(s) · 📋 Récap · ✓ Tout lu » sur une ligne, et 💬 Discord en petit à droite ;
   - 4 onglets alignés (ou moins s'il y en a de vides) ;
   - des cartes avec vignettes : œuf, échanges, runes, bombes, duels, cartes, maison.
2. Touche une nouveauté marquée **Nouveau**. Attendu :
   - le détail s'ouvre, avec le bouton vers l'écran concerné ;
   - la pastille de la cloche baisse de 1 ;
   - ferme puis rouvre la cloche : elle **ne revient pas**.
3. Onglet **🔜 Bientôt** : « Ton village va grandir » avec la maison. Aucun « À venir » séparé ailleurs.
4. « ✓ Tout lu » : la pastille disparaît, et reste éteinte après rechargement.
5. Facultatif, dans le panel : 📰 Actualités → une annonce → ⚙️ 3 → « 🖼 Vignette du fil ». Colle `/assets/news/v1/duels-256.webp`, puis une adresse fausse : l'aperçu montre l'image, puis l'avertissement de repli.

## 5. Choix techniques faits seul
- **Détail ouvert = lu** (pour la nouveauté concernée seulement). C'est le geste de lecture le plus naturel dans un fil, et il corrige la pastille qui revenait. Voir le récapitulatif n'est toujours pas une lecture (#102 inchangé).
- **« À venir » fondu dans « Bientôt »**, plutôt que l'inverse : un seul endroit pour « ce qui arrive ». L'événement daté y garde sa date, l'annonce Bientôt n'en a toujours pas.
- **Images uniquement depuis des fichiers du jeu** pour le changelog : contrôle en CI qu'ils existent. Pas d'adresse externe, pas de génération au déploiement.
- **Repli par pictogramme d'écran** : chaque annonce est illustrée sans nouvelle dépense.
- Libellé de l'onglet des annonces : Actus / Notices / Berichten / Avisos. « News », « Nieuws » et « Noticias » étaient déjà le titre de la fenêtre.
- **« 💬 Discord ↗ »** n'est pas traduit (nom de marque).

## 6. Décisions demandées au propriétaire
Aucune décision nécessaire. Facultatif : d'autres vignettes (forge, compagnies, inventaire et monuments, missions) seulement si tu le souhaites. Sinon, les pictogrammes d'écran suffisent.

## 7. Reste à réaliser / signalé (hors périmètre)
- **Admin (préexistant)** : à l'ouverture du panel, erreur « Identifier '_co' has already been declared ». `public/admin/admin.js` (collections) et `public/admin/companies-admin.js` (#82) déclarent tous deux `let _co` au niveau global : le second script ne se charge probablement pas. À corriger dans #82.
- **Annonces automatiques de saison (préexistant)** : titres « La saison La Saison des Explorateurs a commencé », avec « La saison » en double quand le thème commence déjà par « La Saison ». Relève de #48 ou #50.
- **CI** : le test `security.test.js` « production : en-têtes… » et la durée du job (8 min) restent fragiles sur le runner GitHub. Relève de #111.
