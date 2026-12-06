# Ticket #100 — Collection hebdomadaire 7/7 : trophée exclusif, petit boost et fragment attribués une seule fois

Lien : https://github.com/ReC82/Dig/issues/100 · Session DIGORCH du 06/12/2026

## 1. État réel

**Déployé en production (SHA `4efb31a`), en attente de recette.**
Branche : `feature/100-trophee-collection-hebdo` (commits `8e359cc`, `ab3c5f3`), fusion dans `develop` : `4efb31a`.
Classement : **Après lancement** (ce n'est pas un bloquant du MVP public), mais prioritaire pour la S50 du 07/12. C'est fait : la S50 démarre avec la récompense active.

## 2. Ce qui change pour le joueur

- **Collection de la semaine :**
  - La grande case « 🎁 Récompense secrète » au-dessus des 7 cartes, livrée avec #39 le 05/12, se débloque maintenant pour de vrai.
  - Avant 7/7, rien n'est révélé : ni la nature, ni l'effet, ni le montant. Aucune API publique ne décrit la récompense, et le catalogue public ne contient pas de trophée.
- **À 7/7**, le compte doit être inscrit. Le serveur attribue alors **une seule fois par compte et par collection** :
  - **un trophée** « Trophée « <nom de la collection> » » 🏆. C'est un objet honorifique séparé : il ne se mine pas, ce n'est pas une 8e case, il ne compte pas dans x/7 et il n'est pas ajouté à la liste `collection` ;
  - **un bonus permanent : +1 % de pièces sur tous les blocs.**
    - Il passe par le moteur #81 et s'additionne **sans plafond** aux souvenirs mensuels et aux autres trophées (décision du 05/12 à 20:45).
    - Il n'a aucun effet direct sur les blocs classés (#73), les dégâts, les gemmes ou les chances ;
  - **1 fragment de relique** (réglage admin de 0 à 2), versé une seule fois dans la sauvegarde.
- **Fenêtre « Collection terminée ! »** :
  - Elle s'affiche une seule fois, sur tous les appareils, grâce à un acquittement côté serveur.
  - Elle montre le vrai trophée, le bonus réel et le fragment.
  - Une notification est enregistrée dans l'historique (#26).
- **Fiche permanente** : on la consulte en touchant la case, y compris quand la collection est passée en archives. Elle donne la date de gain, le bonus, l'état du fragment et la règle.
- **Langues :** textes en FR/EN/NL/ES, plus l'italien via la mémoire de traduction #59.

## 3. Changements techniques

| Fichier | Rôle |
|---|---|
| `server/weeklyTrophies.js` (nouveau) | évaluation 7/7, attribution atomique, fragments, bonus, rétroactivité, admin, simulation |
| `server/index.js` | branchement sur `POST /api/me/save` (réponse `weeklyTrophies`) ; routes `GET /api/me/weekly-trophies`, `POST …/:serie/seen`, `POST …/collect` ; admin `GET/PUT /api/admin/weekly-trophies(/settings)`, `POST …/audit` (lecture seule par défaut) ; init + audit rétroactif au démarrage |
| `server/souvenirEffects.js` | `forPlayer` et `playerTotals` ajoutent les effets des trophées (source `{ trophy }`) |
| `public/js/main.js`, `gameState.js` | `GameState.weeklyTrophies` (non sauvegardé, le serveur fait foi), chargement, fenêtre unique, versement, fiche |
| `public/admin/*` | carte « 🏆 Trophées de collection hebdomadaire complète » dans ✨ Micro-bonus : état, ON/OFF, fragments 0–2, simulation, attributions, journal, contrôle rétroactif |
| `i18n.js`, `i18n/it.json`, `locales/it.js` | 6 textes × 5 langues |
| `server/content/changelog/2026-12-06-trophee-collection-complete.json` | annonce joueur (#102) |

Les nouvelles tables (`weekly_trophies`, `weekly_trophy_log`) sont en **ajout seul**. Aucune donnée existante n'est modifiée.

**Les sept objets doivent être tous légitimes.** Pour compter, chaque objet doit :

- être un type **distinct** publié et actif de la série (une copie ne compte jamais : 7 exemplaires du même objet ne font pas 7/7) ;
- avoir été trouvé **pendant la saison de la série** (`collectionMeta.season`) ;
- pour les objets « serveur seul » (chance croissante, rares et légendaires), avoir réellement été tirés par le serveur (`collection_pity`).

Il n'y a jamais de double des objets hebdomadaires : le garde-fou « un seul exemplaire » de #93 reste en place.

## 4. SHA et procédure de test

- `develop` = `4efb31a`.
- Tests automatisés : `node --test test/weekly-trophies-100.test.js`. Ce fichier contient 9 tests, dont un parcours HTTP réel. Il couvre :
  - 0/7, 6/7 et 7/7 ;
  - le rejeu, les onglets et appareils multiples, et la saison archivée ;
  - les copies, l'objet falsifié et la mauvaise saison ;
  - le versement unique du fragment et le réglage 0–2 ;
  - l'arrêt d'urgence ;
  - le cumul de 2 trophées et 2 mois de souvenirs (= 4,5 %) ;
  - la rétroactivité ;
  - le secret dans 5 langues ;
  - les routes admin protégées.
- Essai navigateur sur une copie de la base de production : `test/e2e/weekly-trophy-100.e2e.js`. Il vérifie :
  - 6/7 : le secret est gardé ;
  - 7/7 : la fenêtre s'ouvre (trophée, +1 % de pièces, +1 🔮) et le fragment est versé ;
  - F5 : aucune nouvelle fenêtre ni nouveau fragment ;
  - affichage à 320, 390 et 1280 px, sans erreur JS.

  L'e2e #39 de la case secrète passe aussi.

## 5. Vérifications

- `npm test` complet : 1246/1246 sur la branche, sur `develop` et sur la release `4efb31a`.
- `npm run check` : OK.
- Changelog : `node scripts/check-player-changelog.js` OK.
- Copie de la base de production :
  - démarrage de la release : empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ;
  - audit rétroactif : 6 sauvegardes, **0 collection 7/7**. Le meilleur joueur est à 6/7 en S49 et n'a reçu aucune attribution.
- **Données des joueurs** : rien n'est supprimé ni réécrit. L'audit rétroactif travaille sur des copies en mémoire.
- **Limite** : les objets communs et peu communs sont tirés par le jeu (modèle de confiance existant de #39). La garantie anti-fraude forte repose sur le rare et le légendaire, tirés par le serveur.

## 6. Déploiement

- SHA déployé : **`4efb31a`** (précédent : `95b2751`).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-034446-pre-deploy-4efb31a.sqlite`.
- Vérifications après déploiement :
  - https://dig.lodygames.com et https://dig.lodylands.com répondent 200, `/api/version` = `1.0.0+4efb31a` ;
  - `quick_check` ok ;
  - empreintes des joueurs identiques à la sauvegarde ;
  - journal sans erreur ; audit rétroactif en production : 0 attribution ;
  - routes du joueur et de l'admin à 401 sans session ; catalogue public sans trophée.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 95b2751` puis `sudo systemctl restart dig`. Les tables ajoutées sont simplement ignorées par l'ancien code.

### Test fonctionnel à faire par le propriétaire

1. Connecté, ouvre **Collection → Collection de la semaine**.
   - La grande case affiche le cadenas et x/7.
   - En la touchant, la fiche donne la règle seule, sans fragment, sans % et sans nom de trophée.
2. Trouve les 7 objets de la semaine (S50 depuis le 07/12). Le joueur à 6/7 sur S49 peut encore finir avant la clôture de dimanche 23:59 UTC.
   - À la 7e découverte, après la sauvegarde automatique, la fenêtre **« Collection terminée ! Trophée « … » »** doit s'ouvrir avec : 🏆, « ✨ Bonus : +1 % de pièces sur tous les blocs » et « Fragments de relique : +1 🔮 ».
   - Le compteur 🔮 de l'en-tête doit augmenter de 1.
3. Fais F5 et ouvre la session sur un autre appareil : aucune nouvelle fenêtre, aucun fragment en plus. La case montre le trophée, et en la touchant la fiche donne la date, le bonus et « +1 🔮 — dans ta réserve ».
4. Dans Admin → ✨ Micro-bonus, la carte 🏆 doit montrer l'attribution, le bouton ON/OFF, le réglage des fragments et la simulation.

## 7. Choix techniques faits seul

- **Famille de bonus : `coins_pct` +1 %, permanent, tous les blocs.**
  - C'est une famille déjà opérationnelle et sans effet direct sur le classement.
  - Sa force est celle d'un souvenir mensuel légendaire v1.
  - Simulation sans plafond : 1/5/20/52 trophées = +1/+5/+20/+52 % de pièces, 0 % de blocs manuels en plus, et autant de fragments à 1 par trophée.
  - Coût mensuel : au plus 4 à 5 fragments par joueur assidu qui complète toutes les semaines.
- **Effet figé** à l'attribution (`version v1-2026-12-06`). Un rééquilibrage futur passera par un nouveau barème et une décision du propriétaire, jamais par un nerf silencieux.
- **Fragments versés comme Discord/parrainage** (endpoint `collect`, transaction et révision). On n'écrit jamais dans la sauvegarde pendant `POST /api/me/save`, ce qui évite qu'un onglet écrase le crédit. Aucun code n'est partagé avec la « consolation » des coffres (#49).
- **Interrupteur `weekly_trophy_mode`** (ON par défaut, la récompense étant autorisée par le ticket), séparé de `souvenir_bonus_mode`.
- **Nom et description du trophée** dérivés du nom de la collection dans chaque langue. Emoji 🏆, pas d'image (aucune image n'est exigée).
- **La case trophée fait foi** dès l'attribution serveur. Un onglet qui n'aurait pas encore reçu un objet tiré par le serveur affiche quand même le trophée.

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. Le passage à 2 fragments reste possible depuis le panel, après lecture de la simulation.

## 9. Reste à faire / suites proposées (non faites, hors périmètre)

- Vue « Trophées de saison » regroupée dans le Profil : aujourd'hui, les trophées se consultent depuis la case de chaque collection, archives comprises. Classement : après lancement.
- Mention du bonus des trophées dans le résumé « ✨ Bonus de tes souvenirs » des Souvenirs du mois : aujourd'hui, il n'est visible que sur la fiche du trophée. Classement : après lancement.
- Lorsque le contexte #108 (fiches HUD des bonus de pièces) sera traité, y inclure la ligne « trophées ».

Changelog joueur ajouté : `server/content/changelog/2026-12-06-trophee-collection-complete.json`. Il est réservé aux comptes inscrits et ne révèle pas le contenu de la récompense.
