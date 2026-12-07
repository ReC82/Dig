# Ticket #119 — [P1][Early Access] Badge pionnier permanent, pseudo distinctif et petit bonus de dégâts

Lien : https://github.com/ReC82/Dig/issues/119

## Session du 07/12/2026 (nuit, DIGORCH)

### 1. État réel

**Déployé en production (SHA `0aaf1d0`, 07/12/2026 02:00 Bruxelles) — en attente de recette** du propriétaire. Le statut Pionnier, le badge, le pseudo distinctif et le bonus +0,5 sont **actifs** (montant validé le 06/12 18:14). Au démarrage, **6 comptes existants** sont devenus pionniers (rattrapage).

Classement : **Après lancement** (récompense de fidélité des testeurs ; le MVP public n'en dépend pas).

### 2. Résultat — ce qui change pour le joueur

Décision du propriétaire appliquée (commentaire du 06/12 18:14) : **+0,5 dégât de pioche par coup** pour les
pionniers, valable à **chaque saison**, **non cumulatif** (+0,5 et jamais +0,5 × nombre de saisons), badge
permanent et pseudo distinctif. **Aucune date de fin inventée** : l'Early Access reste ouvert tant que le
propriétaire n'a pas fixé de date dans l'admin.

- **Devenir Pionnier** : un compte inscrit devient Pionnier à la **première sauvegarde** où il a au moins
  **1 bloc cassé à la main et validé par le serveur** (toutes saisons, même calcul que le classement). Une
  inscription seule, l'Auto-Dig seul ou un onglet ouvert ne suffisent pas. Les **joueurs existants sont inclus** :
  rattrapage automatique au démarrage du serveur (sur la copie de la base de production : **6 comptes sur 7**
  remplissent déjà la condition).
- **Message** « 🌟 Tu es Pionnier de Dig ! … » une seule fois, et le **badge 🌟 « Pionnier »** apparaît dans
  Profil → Badges (notification habituelle des badges, une fois).
- **Pseudo distinctif** : couleur cyan dédiée + 🌟 dans le **classement** (y compris ma ligne hors top), sur la
  **fiche publique** (« 🌟 Pionnier depuis le … ») et dans l'en-tête du **Profil**. Contraste 11,8:1 sur le fond
  des cartes, 9,2:1 sur la ligne dorée « moi » (WCAG AAA) ; un libellé lu par les lecteurs d'écran
  (« Pionnier de l'Early Access ») : l'information ne repose jamais sur la seule couleur.
- **Bonus** : +0,5 dégât sur chaque **coup manuel** (moteur des micro-bonus #81). Ni l'Auto-Dig ni la pioche
  émoussée (#71, qui frappe à 1) n'en profitent. Fiche « ⛏ Ta pioche » (#108) : pastille « 🌟 Pionnier +0,5 » et
  ligne « 🌟 Pionnier (Early Access) +0,5 » avec son « ? », **séparée** des bonus de collection.
- Textes FR/EN/NL/ES (+ pilote italien #59, rédigé à la main, sans appel IA payant).
- Changelog joueur : `server/content/changelog/2026-12-07-pionniers-early-access.json` (✨ nouveauté, majeure,
  comptes inscrits, écran Saison), publiée 10 min après la mise en service.

### 3. Changements techniques

| Fichier | Rôle |
|---|---|
| `server/earlyAccess.js` (nouveau) | Tables en ajout seul `early_access_pioneers` (clé primaire `user_id` → non cumulatif) et `early_access_log` ; éligibilité ; attribution `INSERT OR IGNORE` en transaction ; rattrapage ; ajout admin ; réglages journalisés ; bonus et borne haute ; simulation ; vue admin |
| `server/souvenirEffects.js` | `forPlayer` ajoute le bonus Pionnier (source `{ pioneer: true }`, interrupteur propre, indépendant du mode des souvenirs) ; `playerTotals` l'inclut (budget de dégâts anti-bot et PV exacts #77 via `maxClickDamageFor`) |
| `server/badges.js` | condition « système » `early_access` (acceptée par le panel, jamais proposée à l'IA ni au formulaire de création) |
| `server/seasons.js` | `pioneer: true` sur les lignes de classement (global et ligue), sans toucher rang ni score |
| `server/publicProfile.js` | `pioneer: { since }` (jamais la source ni l'auteur) et bonus Pionnier séparé des trophées |
| `server/accountRoutes.js` | `/api/me` : `user.pioneer` seulement si Pionnier |
| `server/index.js` | évaluation après la synchronisation du classement de chaque sauvegarde (avant les badges → badge notifié dans la même réponse) ; rattrapage au démarrage (`DIG_EARLY_ACCESS_RETRO=0` pour le couper) ; routes admin |
| `public/js/hudSheets.js`, `main.js`, `css/style.css`, `i18n.js`, `locales/it.js` | ligne et pastille Pionnier, pseudo distinctif, message d'attribution, textes |
| `public/admin/*` | carte « 🌟 Early Access — Pionniers » dans ✨ Micro-bonus |
| `test/early-access-119.test.js` (nouveau, 11 tests) | voir § 5 |
| `test/badges.test.js` | le badge Pionnier s'ajoute légitimement aux badges obtenus du parcours HTTP |
| `test/collection-weekly-decision-39.test.js` | **correctif d'un test daté pré-existant** (échoue aussi sur `develop` depuis le 07/12 00:00 : la saison auto du test tombait en W50) |

### 4. SHA, branche, procédure de test

- Branche : `feature/119-early-access-pionnier`
- Commit du ticket : `2ffdee5` ; **fusion dans `develop` : `0aaf1d0`** (= SHA déployé).
- Tests : `npm test` (et `HOME=$(mktemp -d) npm test`) ; ciblé : `node --test test/early-access-119.test.js`.

### 5. Vérifications effectuées

`test/early-access-119.test.js` (11 tests) :
- réglages par défaut : attributions et bonus ON, **aucune date de fin**, seuil 1 bloc ; badge créé une fois ;
- inscription seule, blocs déclarés non validés → rien ; 1 bloc validé → Pionnier ; rejeu, double appel,
  rattrapage → **une seule ligne, un seul badge**, notification une fois ;
- seuil réglable ; **suspension anti-bot active → pas maintenant**, attribué plus tard ;
- **joueurs existants** : aperçu sans écriture puis rattrapage « retro », second passage sans effet ;
- **non cumulatif / reset saison** : après une seconde saison avec des blocs, toujours **un seul +0,5**
  (`playerTotals.damage = 0,5`), rien dans la sauvegarde ; `clickDamage(1) = 1,5`, `clickDamage(3) = 3,5` ;
- **cohérence serveur/anti-bot** : `maxClickDamageFor` = base + 0,5 pour un pionnier, même bonus OFF (client en
  retard de quelques minutes) ;
- fin fixée → plus de nouveaux pionniers, les anciens gardent statut, badge et bonus ; badge masqué pour les
  autres ; ajout admin même après la fin ; attributions OFF ; réglages journalisés ;
- classement : `pioneer` ajouté, **rang et scores inchangés, aucune écriture** dans `season_rankings` ; fiche
  publique sans source ni acteur ;
- simulation +0,1/+0,25/+0,5 croissante ; textes dans les 4 langues ; pseudo accessible ;
- **parcours HTTP réel** : sauvegarde → statut + badge dans la même réponse, rejeu sans effet, `/api/me`,
  `/api/me/souvenir-bonuses`, classement, fiche publique, admin protégé (401), validation (400), ajout par pseudo.

Résultats :
- tests locaux : `npm test` complet **1 395/1 395** sur le worktree `develop` (avec `HOME=$(mktemp -d)`, donc sans clé IA) et **1 395/1 395** sur la release `0aaf1d0` ;
- **GitHub Actions** : run https://github.com/ReC82/Dig/actions/runs/47724840836 — **success** (develop, `0aaf1d0`) ;
- essai navigateur (Chromium headless, 390×844 et 1280×900, base de test) : fiche « Ta pioche » 1 → **1,5** dégât avec pastille et ligne Pionnier, pseudo cyan + 🌟 dans le classement (couleur calculée `rgb(103, 232, 249)`), fiche publique « 🌟 Pionnier depuis le 7 décembre 2026 », toast « Badge débloqué : Pionnier ! », aucune erreur JavaScript ;
- tests datés **pré-existants** (échouaient aussi sur `develop` depuis le 07/12 00:00 UTC, ouverture de S50) : `collection-weekly-decision-39` et `season-mail-94` — corrigés dans ce ticket (saison automatique du test ramenée en W49, aucune modification du code du jeu).

Données des joueurs : **ajout seul** (2 tables, 4 réglages `admin_config` créés seulement si l'admin les modifie,
1 badge, lignes `player_badges` / `badge_player_stats` pour les pionniers). Aucun score, classement figé
(`season_standings`), solde ni sauvegarde modifié.

### 6. Déploiement

- **SHA déployé : `0aaf1d0`** (main avancé en avance rapide depuis `5974d04`), `scripts/deploy.sh` de la release.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261207-020034-pre-deploy-0aaf1d0.sqlite`.
- Copie de la base de production : démarrage `NODE_ENV=production` sur le port 3122 → `/health` ok, version `0aaf1d0`, rattrapage **6 pionniers** ; empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; copie supprimée.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+0aaf1d0` ; journal sans erreur (`[earlyAccess] rattrapage : 6 pionnier(s)`) ; `pragma quick_check` = ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 5974d04` + `sudo systemctl restart dig` (les tables ajoutées restent, inertes). Arrêt d'urgence sans retour arrière : admin ✨ Micro-bonus → 🌟 Early Access → « Arrêter le bonus +0,5 » et/ou « Arrêter les attributions ».

**Test fonctionnel à faire par le propriétaire (téléphone ou PC, compte inscrit) :**
1. Ouvrir Dig, casser un bloc à la main, attendre la sauvegarde (≤ 1 min) : si ton compte avait déjà joué, tu es
   déjà Pionnier (rattrapage) ; sinon le message « 🌟 Tu es Pionnier de Dig ! » s'affiche une fois.
2. Toucher la tuile ⛏ (pioche) : pastille « 🌟 Pionnier +0,5 » et ligne « 🌟 Pionnier (Early Access) +0,5 » ;
   le total des dégâts = ancien total + 0,5. Le « ? » explique la règle.
3. Saison → Classement : ton pseudo en cyan avec 🌟 ; toucher la ligne → fiche « 🌟 Pionnier depuis le … ».
4. Profil → Badges : badge 🌟 « Pionnier » obtenu.
5. Admin → ✨ Micro-bonus → carte « 🌟 Early Access — Pionniers » : « sans date de fin », liste des pionniers,
   tableau de comparaison +0,1/+0,25/+0,5, aperçu des éligibles, ajout manuel par pseudo.
Attendu : rien d'autre ne change (pièces, classement, saison en cours).

### 7. Choix techniques faits seul

- **Critère « 1 bloc manuel validé »** (réglable 1–100 000) : c'est ce que « participer » veut dire de façon
  vérifiable par le serveur ; une inscription vide ne donne rien (anti-multicomptes « à vide »).
- **Suspension anti-bot active → attribution différée** (pas refusée à vie) : aucun faux positif définitif.
- **Badge #38** à condition « système » `early_access` plutôt qu'un nouveau mécanisme : il profite de la
  collection, des épingles, de la notification et du masquage automatique après la fin (date recopiée).
- **Bonus porté par le moteur #81** (même liste que souvenirs/trophées) → mêmes contrôles serveur, même fiche
  HUD, aucune nouvelle formule de dégâts ; **interrupteur propre** (`early_access_bonus`) indépendant de
  l'arrêt d'urgence des souvenirs.
- **Valeur appliquée = constante validée (0,5)**, pas figée par ligne : une décision ultérieure du propriétaire
  s'appliquerait à tous les pionniers de la même façon (jamais deux montants différents).
- **Ajout admin** (participant oublié, « amis des proches » arrivés après la fin) ; **pas de retrait** dans
  cette version (aucune suppression de donnée sans décision).
- Classement archivé (podium de la saison précédente) : pas de marquage (historique inchangé, hors périmètre).

### 8. Étude demandée : +0,1 / +0,25 / +0,5 (simulateur #81, moteur réel)

% de blocs détruits en plus **à nombre de coups manuels égal** (= avance au classement à effort égal) :

| Bonus | Débutant (pioche 1) | Moyen (pioche 3) | Haut niveau (pioche 10) | Pire cas (pioche 1 à 100 m) |
|---|---|---|---|---|
| +0,1 | +8,5 % | +3,0 % | +0,4 % | +9,9 % |
| +0,25 | +22,8 % | +8,7 % | +1,9 % | +24,9 % |
| **+0,5 (validé)** | **+48,7 %** | **+16,7 %** | **+4,8 %** | **+49,8 %** |

Lecture : l'effet est **fort pour un débutant** (pioche 1 → 1,5, soit ~1 bloc sur 3 en moins de coups) et
s'estompe vite avec la progression. Entre pionniers, l'avantage s'annule (tous l'ont) ; il ne pèse qu'entre un
pionnier et un **non-pionnier arrivé après la fin de l'Early Access**, surtout en début de saison (la pioche
repart au niveau 1). Le classement reste fondé sur les blocs manuels **validés** et le budget anti-bot admet
exactement ce +0,5 : pas d'exploitation possible par cumul (une ligne par compte) ni par multicomptes (chaque
compte doit réellement casser un bloc validé et n'obtient que +0,5).

### 9. Décisions demandées au propriétaire

Aucune décision bloquante. Le réglage restant est déjà prévu dans l'admin :
1. **Date de fin de l'Early Access** — à fixer quand tu le souhaites (✨ Micro-bonus → 🌟 Early Access). D'ici
   là, tout nouveau compte qui casse un bloc devient Pionnier. Recommandation : fixer la fin au lancement public.

### 10. Éléments restant à réaliser

- (Après lancement, optionnel) Retrait manuel d'un statut Pionnier en cas d'abus avéré ; marquage du pseudo dans
  les podiums archivés ; image dédiée du badge (Atelier d'icônes) — à demander si utile.
