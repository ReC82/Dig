# Ticket #110 — Lever le quota interne de 40 images/24 h pour les générations manuelles admin

Lien : https://github.com/ReC82/Dig/issues/110 — [P1][Atelier IA]

## Section du 06/12/2026 (session DIGORCH)

### 1. État réel

**Déployé en production (SHA `ea38134`, 06/12/2026 14:36 Bruxelles) — en attente de recette.**

### 2. Résultat

Le quota « 40 images par 24 h » était **une limite du code de Dig** (constante `MAX_IMAGES_PER_DAY = 40`
de `server/iconStudio.js`, vérifiée avant chaque génération), **pas une limite d'OpenAI**. Il est levé
pour toutes les images lancées à la main par l'admin :

- **Atelier d'icônes → « ✨ Générer une image » et « Refaire »** : plus aucun refus « Quota : 40 images par
  24 h (N déjà générées) », quel que soit le nombre d'images des dernières 24 h. Cela vaut pour toutes les
  fiches de l'atelier (blocs, objets de collection, objets d'événement #65, badges #38, reliques #64,
  missions, coffres #66, pictogrammes #67) : elles passent toutes par la même fonction `generate()`.
  Le 41ᵉ clic passe immédiatement après la mise en service, sans attendre 24 h.
- **Ce qui reste (inchangé)** : clé admin obligatoire ; une image par clic ; une seule génération à la fois
  (double clic ou second onglet refusés pendant l'appel) ; limiteur anti-spam des actions de l'atelier
  (60 / 15 min, inchangé) ; contrôle du sujet ; panel obsolète refusé ; plafond de dépense **toujours
  désactivé par défaut** (décision du 03/11, non réactivé, aucun seuil de 20 $ codé) — s'il est réactivé
  dans ⚙ Config → Budget IA, il bloque comme avant ; **génération par lot** d'une collection toujours
  refusée sans plafond actif, et toujours limitée à 40 images / 24 h si un plafond est actif ; quota des
  appels texte IA (`blockAi`, 40 / 24 h) inchangé. Aucune génération automatique n'a été ajoutée.
- **Panel** : le bloc rouge « ⛔ Images bloquées jusqu'à demain : quota de 40 images sur 24 h atteint » est
  supprimé. À la place, information non bloquante « Images générées sur 24 h : N image(s) — X USD
  (information, aucun quota pour les images lancées à la main) » dans ⚙ Config → Budget IA, la ligne
  technique de l'atelier et l'onglet Saisons thématiques. Historique, provenance et coût de chaque appel
  inchangés (journal `icon_studio_calls` + journal partagé des dépenses).
- **Limites réellement imposées par OpenAI** : une réponse 429 d'OpenAI affiche désormais « Limite de
  débit imposée par OpenAI (pas par Dig) : réessayez dans N s » (délai `Retry-After` du fournisseur s'il est
  fourni) ou, pour `insufficient_quota`, « crédit ou limite de dépense du compte OpenAI atteint ». Rien
  n'est contourné ni relancé automatiquement ; l'échec est journalisé à 0 USD.

Fichiers : `server/iconStudio.js`, `tools/icons/openai-images.js` (délai Retry-After dans l'erreur),
`public/admin/admin.js` (3 affichages), `server/seasonThemes.js` (champ lu), `server/rateLimits.js`
(commentaire), tests `test/icon-studio-manual-quota-110.test.js` (nouveau), `test/admin-layout.test.js`.

**Point 6 du ticket — message « L'IA reçoit toujours en premier l'objet du catalogue : … »** : audité,
**pas de bug**. Le nom affiché vient de la fiche ouverte (`_identity(t)` lit les noms de la cible
sélectionnée, jamais le premier objet du catalogue) ; « Le caillou lunaire égaré » était donc l'objet de la
fiche ouverte sur la capture. C'est le contrôle de sujet normal (recette du 02/11). Rien changé ; un test
vérifie que deux fiches différentes annoncent deux objets différents.

### 3. Branche, SHA, procédure de test

- Branche `fix/110-quota-images-manuel`, commit `9cd967c` ; intégré dans `develop` : `ea38134`.
- Tests : `npm test` (complet) ; ciblé : `node --test test/icon-studio-manual-quota-110.test.js`
  (transport factice, **zéro appel payant**) : 39 → 40 → 41 → 60 images déjà comptées puis clics manuels
  (bloc, objet avec contrôle du sujet, Refaire) ; statut (`manualDailyQuota: null`, coût du jour) ; double
  clic / deuxième fiche refusés pendant l'appel, un seul appel ; lot refusé sans plafond et à 40/24 h avec
  plafond ; plafond réactivé → 402 ; 429 OpenAI (fetch simulé avec Retry-After 20 s) → message clair, échec
  journalisé à 0, aucune relance, clic suivant OK ; quota texte blockAi toujours à 40 ; identité de la fiche ;
  HTTP : 401 sans clé ou mauvaise clé, 41ᵉ image acceptée (200 → job terminé), puis **redémarrage** du
  serveur et 42ᵉ acceptée.

### 4. Vérifications, limites, données

- `npm test` complet sur le SHA exact de la release `ea38134` : **1317/1317** ; test ciblé #110 : 9/9 ;
  `test/admin-layout.test.js` adapté (6/6) ; `node scripts/check-player-changelog.js` : 25 entrées valides.
- Copie de la base de production démarrée en `NODE_ENV=production` sur le port 3122 : `/health` ok,
  `/api/version` = `1.0.0+ea38134`, empreintes (lignes + hachage) de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après ; copie supprimée.
- Constat en production au moment du déploiement : **40 images** comptées sur les dernières 24 h — c'est
  exactement le cas bloquant du propriétaire ; avec `ea38134`, le 41ᵉ clic n'est plus refusé.
- Non fait volontairement : aucun clic « Générer une image » réel en production (dépense réelle laissée au
  propriétaire) ; pas d'essai navigateur du panel (changement de trois textes, couvert par les tests et
  vérifié dans le `admin.js` servi : ancien message absent, nouvelle ligne présente).

- Aucune migration, aucune table ni colonne ajoutée ; aucune donnée joueur touchée ; aucun contenu ou image
  publié modifié ; aucune image générée pendant le développement ou la vérification.
- Limite connue (inchangée, non bloquante) : le contrôle du sujet d'une image d'objet/badge est un appel
  texte compté dans le quota des appels texte (40 / 24 h, conservé car le ticket demande de garder les
  limites des appels texte). Au-delà de 40 appels texte sur 24 h, l'image est quand même générée et
  stockée, mais son contrôle du sujet est noté « erreur : quota » (l'admin juge l'image lui-même).
  Voir question 1.

### 5. Déploiement

- SHA déployé : `ea38134` (précédent : `66d767b`), par `scripts/deploy.sh` de la release ; `npm ci` non
  nécessaire (lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-143635-pre-deploy-ea38134.sqlite`.
- Après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` =
  `1.0.0+ea38134` ; `journalctl -u dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs de la
  production identiques à la sauvegarde ; `admin.js?v=1.0.0+ea38134` servi.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 66d767b` + `sudo systemctl restart dig` (aucune
  migration, aucune donnée à reprendre).

**Test fonctionnel à faire par le propriétaire (sans lancer d'image payante, ≈ 1 min)** :
1. Recharger le panel (Ctrl+F5), Admin → ⚙ Config → Budget IA : plus de « ⛔ Images bloquées jusqu'à
   demain » ; ligne « Images générées sur 24 h : N image(s) — X USD (information, aucun quota…) » ;
   « Limites : aucun plafond bloquant · une image par clic, un appel à la fois ».
2. Atelier d'icônes → ouvrir n'importe quelle fiche : le bouton « ✨ Générer une image » est actif même si
   N ≥ 40 ; la ligne technique affiche « images générées sur 24 h : N (… USD, sans quota) ».
3. Facultatif (dépense réelle, à votre initiative) : cliquer « Générer une image » → plus de message
   « Quota : 40 images par 24 h ».

Classement : **Après lancement** (outil d'administration ; débloque la production d'images aujourd'hui,
P1 UX admin, aucun impact joueur).

Changelog joueur : **aucune entrée** (changement purement admin, invisible des joueurs) — ligne
`Changelog-joueur: aucun (outil d'administration uniquement…)` dans le commit.

### 6. Choix techniques faits seul

- Quota conservé pour les **lots** uniquement (`MAX_BATCH_IMAGES_PER_DAY = 40`) : le ticket demande de
  garder les garde-fous des générations non unitaires ; un lot enchaîne des images sans clic par image.
- Statut : `maxImagesPerDay` retiré (plus de « N/40 » affiché), remplacé par `imagesTodayUsd`,
  `manualDailyQuota: null`, `maxBatchImagesPerDay`.
- Le compteur des 24 h vient de la base (pas de la mémoire) : rien à réinitialiser au redémarrage.

### 7. Décisions demandées au propriétaire

1. Contrôle du sujet après 40 appels texte / 24 h : il échoue silencieusement (« à vérifier soi-même »),
   l'image reste générée. Options : (a) laisser ainsi (**recommandé** : aucune dépense texte non voulue,
   aucun blocage d'image) ; (b) exempter du quota texte les contrôles du sujet déclenchés par une image
   manuelle (≈ 0,002 USD chacun). Rien à faire si (a).

### 8. Reste à réaliser

Rien pour ce ticket (hors réponse éventuelle à la question 1).
