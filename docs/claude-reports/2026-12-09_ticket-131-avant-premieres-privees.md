# Ticket #131 — Avant-premières privées par compte — sandbox lody et reset isolé

Lien : https://github.com/ReC82/Dig/issues/131 · Session DIGORCH du 09/12/2026 (soir).

## 1. État réel
**Déployé en production (SHA `4c245bf`, 09/12 21:19 Bruxelles) — en attente de ta recette.**
- Tout est **OFF** au déploiement : rien n'est visible pour personne, toi compris, tant que tu n'actives pas le mode privé dans le panel.
- Aucune donnée joueur touchée : 5 tables ajoutées, vides.

Classement : **Après lancement** (P1) — c'est l'outil qui permet de préparer #132 (inventaire et monuments de Noël) sans toucher aux vrais joueurs.

## 2. Ce qui a été fait (comportement visible)

### Pour toi (compte lody, ID stable 1 en production)
- Rien ne change tant que tu n'actives rien : **tout est OFF au déploiement**.
- Panel → **Jeu → 🧪 Avant-premières** : une carte par fonctionnalité en avant-première. Pour l'instant il y en a une, déclarée pour #132 :
  **« Inventaire permanent et monuments de Noël »** (clé `inventory_monuments`).
- Modes :
  - **OFF** : personne ; les routes répondent 404.
  - **Privé** : seulement les comptes « privés » (toi) ; tout se passe dans un **bac à sable**.
  - **Pilote** : comptes privés + comptes pilotes ; bac à sable aussi.
  - **Public** : tous les joueurs ; il faut taper **GO** et une note (même garde que le PvP). À ne faire qu'après ton GO écrit.
- Tu saisis un pseudo (`lody`) ou un ID ; le serveur le transforme en **ID de compte** et ne garde que l'ID. Un pseudo inconnu est refusé.
- Dans le jeu, quand une avant-première t'est ouverte : un petit bouton pointillé **🧪 Aperçu** en haut à droite de la zone de minage. Il ouvre une fiche (FR/EN/NL/ES) :
  « Bac à sable : données de test, sans effet sur ta vraie partie, ton classement ni ta monnaie », puis le **stock de test** (icônes et noms des vrais blocs) et les derniers mouvements.
  Le contenu de #132 (inventaire réel, dons aux monuments) viendra s'afficher là.
- Panel, pour chaque compte ayant accès (et l'« état partagé », ID 0, prévu pour la progression commune d'un monument en test) :
  - **Détail** : stock, journal, état ;
  - **+ Injecter** : ajoute (ou retire, en négatif) des ressources **fictives**, uniquement des blocs du catalogue réel, jamais sous zéro ;
  - **Réinitialiser** : efface **uniquement** les données de test de ce compte pour cette fonctionnalité, après avoir retapé la clé `inventory_monuments`.
- **Journal** en bas de la rubrique : chaque changement de mode, injection et reset (avec les compteurs d'avant). Il est en ajout seul : impossible de le modifier ou de l'effacer, même en SQL.
- **Autres drapeaux (lecture seule)** : l'état du PvP (#126) est affiché, mais il garde son propre drapeau et son GO ; rien n'est modifiable ici.

### Pour tous les autres joueurs
- Aucun bouton, aucune requête répétée. `GET /api/previews` renvoie une liste vide.
- Un accès direct à `/api/previews/inventory_monuments` renvoie **exactement** la même réponse 404 qu'une clé inventée : on ne peut même pas deviner ce qui se prépare.

## 3. Fichiers
- `server/previews.js` (nouveau) : modes, listes par ID, `access()` / `visibleTo()` (décision serveur à utiliser par chaque route, notification, annonce ou popup d'une avant-première), bac à sable, injection, reset, vues.
- `server/previewRoutes.js` (nouveau) : routes joueur et admin. `server/index.js` : montage et `previews.init()`.
- `public/js/previews.js`, `public/css/previews.css` (nouveaux) : bouton et fiche joueur. `public/index.html`, `public/js/main.js` : chargement à la connexion et à la déconnexion.
- `public/admin/previews-admin.js` (nouveau), `public/admin/index.html`, `public/admin/admin.js` : rubrique du panel.
- `test/previews-131.test.js` (nouveau).

### Base de données (ajout seul, idempotent)
- Nouvelles tables :
  - `preview_features` (mode et listes) ;
  - `preview_sandbox_stock`, `preview_sandbox_events`, `preview_sandbox_state` (données de test) ;
  - `preview_audit` (journal, triggers anti-UPDATE/DELETE).
- Aucune table existante n'est modifiée.
- Le reset ne fait des `DELETE` que dans `preview_sandbox_*`, pour un couple (fonctionnalité, compte).

## 4. Tests
- `test/previews-131.test.js` (nouveau, 2 tests, vrai serveur et vraie base temporaire) :
  - **OFF** : liste vide ; 404 identique pour une clé inconnue et une fonctionnalité fermée ; invité 401 ; admin protégé.
  - **Garde-fous** : liste vide refusée, pseudo inconnu refusé, `public` sans GO ou sans note refusé, clé inconnue 404.
  - **Privé** : `LODY` saisi → ID stable ; l'autre compte reçoit la même réponse qu'une clé inventée (**accès direct non autorisé**).
  - **Injection fictive** : refusée hors bac à sable, refusée pour un pilote quand le mode est « privé », refusée pour un bloc inconnu ou une quantité nulle ; stock jamais négatif ; état partagé (ID 0).
  - **Multi-appareil** : une 2e session du même compte voit exactement le même stock.
  - **Pilote** : l'autre compte a son propre bac à sable, vide (aucune fuite).
  - **Reset** : confirmation exigée ; seul le bac à sable visé est vidé ; celui de l'autre compte et l'état partagé restent intacts.
  - **Isolation** : empreintes SHA-256 de `users`, `user_saves`, `season_rankings`, des réglages PvP et de la liste des autres tables identiques avant/après.
  - **Public** : GO + note ; plus d'injection possible ; OFF referme tout de suite.
  - **Journal** : settings/inject/reset présents ; `UPDATE` et `DELETE` refusés par la base.
  - **Migration idempotente** : redémarrage sur la même base, réglages et bacs à sable conservés.
  - **Interface** : textes FR/EN/NL/ES complets, scripts chargés, rubrique du panel.
- Un vrai défaut trouvé par ce test et corrigé : en mode privé, un compte seulement « pilote » pouvait recevoir une injection.
- Suite complète, sans fichier de clé IA (`HOME=$(mktemp -d) npm test`), sur le SHA exact `4c245bf` : **1458/1458**.
  - Le premier passage sur la branche avait 2 échecs, dans les tests de navigation du panel : la rubrique n'était documentée ni dans `docs/admin-navigation.md` ni dans « À quoi sert cet écran ? ».
  - Les deux ont été corrigés avant l'intégration.
- **Navigateur** (Chromium, serveur de test port 3101, base temporaire supprimée ensuite) :
  - PC 1280×900 (FR) : bouton 🧪 Aperçu visible pour lody, fiche avec Granite ×150, Minerai d'or ×60, Pierre ×21 (vraies icônes, vrais noms) et journal ;
  - mobile 390×844 (ES) : fiche « Avances privados » lisible, grille compacte ;
  - autre compte : 0 bouton ;
  - aucune erreur JavaScript.
- GitHub Actions : voir §6.

## 5. Vérifications, limites, données joueurs
- **Isolation prouvée par test** : empreintes SHA-256 de `users`, `user_saves`, `season_rankings`, des réglages PvP et de la liste des autres tables. Elles sont identiques avant et après injections et reset.
- **Disque** : la consommation est bornée par compte et par fonctionnalité : 300 articles, 2 000 lignes de journal de test (les plus anciennes sont élaguées) et 64 Ko d'état. Le panel affiche la taille de la base et une estimation par bac à sable. Tables vides au déploiement : coût quasi nul.
- **Multi-appareil** : tout est côté serveur ; deux sessions du même compte voient le même stock (testé).
- **Limite** : ce ticket fournit le cadre. Il ne contient encore aucune fonction de jeu (inventaire, monuments) : c'est #132, qui devra :
  - appeler `previews.access()` sur chacune de ses routes ;
  - écrire en bac à sable tant que le mode n'est pas public.
- **Limite** : l'injection se fait sur des **blocs** du catalogue (la seule nature d'article prévue pour #132). D'autres types d'articles se déclareront dans `FEATURES` quand une fonctionnalité en aura besoin.

## 6. Déploiement
- **SHA déployé : `4c245bf`** (merge de `feature/131-avant-premieres-privees` dans `develop`), le 09/12 à 21:19 (Bruxelles). Précédent en production : `57e4159`.
- **Sauvegarde pré-déploiement vérifiée** : `~/backups/dig/dig-20261209-211859-pre-deploy-4c245bf.sqlite`.
- **Avant le déploiement**, contrôle sur une copie de la base de production (serveur de contrôle, port 3122, `NODE_ENV=production`) :
  - `/health` et `/api/version` OK ;
  - 5 tables `preview_*` créées, vides ;
  - empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après le démarrage ;
  - copie supprimée ensuite.
  - J'ai aussi vérifié qu'aucune génération d'image IA n'était en cours avant le redémarrage.
- **Après le déploiement** :
  - dig.lodygames.com et dig.lodylands.com → 200 et `/api/version` = `1.0.0+4c245bf` ;
  - `/api/previews` sans session → 401, `js/previews.js` → 200 ;
  - `journalctl` sans erreur ; `pragma quick_check` = ok ;
  - empreintes joueurs en production **identiques** à la sauvegarde pré-déploiement ;
  - `preview_features` et `preview_sandbox_stock` vides (tout OFF).
- **GitHub Actions** sur `4c245bf` :
  - `develop` push **success** — https://github.com/ReC82/Dig/actions/runs/48396152146 ;
  - `main` push **success** — https://github.com/ReC82/Dig/actions/runs/48396215445.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 57e4159` + redémarrage. Les tables ajoutées sont ignorées par l'ancien code ; rien à restaurer.
- **Disque** : 24 Go libres sur la machine ; les nouvelles tables sont vides et bornées par compte.

### Test fonctionnel à faire (≈ 5 min)
1. Panel → 🧪 **Avant-premières** → carte « Inventaire permanent et monuments de Noël » → Mode **🔒 Privé**, Comptes privés `lody`, note « recette #131 » → **Appliquer**.
   - Attendu : la bannière affiche « Privés : lody (ID 1) ».
2. Ligne « lody (ID 1) » → **+ Injecter** → `granite` → `50`. Recommence avec `minerai_or` → `20` (identifiants réels : `pierre`, `minerai_fer`, `minerai_or`…).
   - Attendu : « Stock de test : granite = 50 ».
3. Ouvre le jeu connecté en `lody`, sur PC puis sur téléphone.
   - Attendu : le bouton **🧪 Aperçu** apparaît en haut à droite de la zone de minage, avec la fiche, le message « bac à sable » et granite ×50.
   - Tes pièces, ta profondeur et ton classement n'ont pas bougé.
4. Avec un autre compte (ou en navigation privée, invité) : aucun bouton 🧪.
   - Optionnel : ouvrir `https://dig.lodygames.com/api/previews/inventory_monuments` connecté avec cet autre compte → « Avant-première indisponible ».
5. Panel → **Réinitialiser** sur ta ligne → retape `inventory_monuments`.
   - Attendu : ton stock de test est vide (fiche du jeu), ta vraie partie est intacte, et le journal montre settings → inject → reset.
6. Remets le mode sur **OFF** si tu ne veux pas garder le bouton visible (ou laisse en privé pour #132).

## 7. Choix techniques faits seul
- **Un registre déclaré dans le code** (`FEATURES`) plutôt que créé depuis le panel : une avant-première n'a de sens que si du code la respecte, et l'admin ne peut pas inventer une clé.
- **« Privé » distinct de « pilote »** : en privé, même un compte déjà inscrit comme pilote n'a pas accès (ni injection). On prépare donc la liste pilote sans l'ouvrir. Ce cas a été trouvé et corrigé grâce au test.
- **L'accès n'est pas recopié dans le PvP** : #126 garde son drapeau et sa garde GO (consigne « sans lever son GO spécifique »). La rubrique se contente de l'afficher.
- **Compte 0 = état partagé** de la fonctionnalité, pour la progression commune des monuments en test, réinitialisable à part.
- **Liste privée vide refusée** en mode privé/pilote, pour éviter une fonctionnalité « ouverte à personne » sans qu'on le voie.
- **Aucune activation faite par la session** : je n'ai pas accès au secret admin, et l'activation reste ton geste de recette.

## 8. Décisions demandées au propriétaire
Aucune décision utilisateur nécessaire pour ce ticket. L'ouverture publique d'une avant-première reste soumise à ton GO, fonctionnalité par fonctionnalité.

## 9. Reste à réaliser
- #132 : brancher l'inventaire permanent et les monuments sur ce cadre (dépendance désormais prête).
- Suggestion hors périmètre : le moment venu, les annonces 🔜 Bientôt (#121) et les popups d'une fonctionnalité en avant-première pourront filtrer par `previews.visibleTo()`.
