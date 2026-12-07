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
