# Ticket #93 — Souvenirs d'événements : doublons en inventaire et échanges sécurisés entre joueurs

Lien : https://github.com/ReC82/Dig/issues/93 — branche `feature/93-souvenirs-doublons-echanges`.

## 19/12/2026 — Échanges communautaires : offres publiques, suggestions, bouton « Choisir » (retour du propriétaire du 19/12)

**État réel : Déployé en production (SHA `d06cf08`, 19/12 21:08 Bruxelles) — actif pour tous les joueurs inscrits qui ont accès aux échanges ; en attente de recette (pas de validation fonctionnelle d'un échange réel demandée à ce stade).**

### Demande traitée
Commentaire du propriétaire du 19/12 13:21 UTC (issuecomment-7867788307) : la recherche obligatoire par pseudo est
inadaptée (les joueurs ne connaissent pas la communauté). GO pour des échanges communautaires 1 contre 1 sans monnaie :
onglet Offres publiques (publier un double offert + la carte recherchée), liste filtrable (offres compatibles / cartes
manquantes), acceptation directe avec aperçu et confirmation ; garder l'échange privé et ajouter des suggestions de
partenaires éligibles sans saisie ; réutiliser le moteur (réservation, atomicité, dernier exemplaire, une seule
acceptation concurrente, expiration/annulation libèrent la réserve, limites anti-spam partagées) ; aucune donnée privée,
pas de marché en pièces (#124) ; UI mobile compacte, infos à la demande ; corriger le bouton « Choisir » d'un joueur non
éligible (désactivé + raison concise).

### Changements
- **Moteur** (`server/souvenirInventory.js`) — une offre publique est un échange `souvenir_trades` en attente **sans
  destinataire** (`to_user = 0`, nouvelle colonne `is_public`, ajoutée de façon idempotente ; aucune donnée réécrite) :
  - `publishOffer` : réserve un double libre dès la publication (dernier exemplaire jamais offert), refuse la même carte
    des deux côtés, une offre identique déjà publiée, une carte recherchée d'un mois pas encore commencé ; rejouable
    (`requestId`) ; compte dans la limite « propositions en attente » commune avec l'échange privé (5).
  - `acceptOffer` : dans UNE transaction, le preneur devient destinataire (`UPDATE … WHERE to_user = 0`) puis le transfert
    réutilise exactement le code de l'acceptation privée (extrait en `_complete`) : accès et éligibilité des deux joueurs,
    limite de 10 échanges / 24 h commune, exemplaire réservé toujours présent, double libre du preneur. Deux acceptations
    simultanées : une seule réussit, l'autre reçoit « plus disponible ». Échec → rien ne change, l'offre reste publique.
  - Annulation par l'auteur (route existante), expiration 48 h, arrêt d'urgence et perte d'accès libèrent la réserve
    (l'auteur est prévenu) ; notification « accepté » à l'auteur avec le pseudo du preneur.
  - `publicOffers` : offres des autres joueurs dont l'auteur peut encore échanger, avec `compatible` (j'ai un double libre
    de la carte demandée) et `newForMe` (je n'ai pas la carte offerte) ; seul le pseudo de l'auteur est montré.
  - `wantable` : cartes que l'on peut chercher = souvenirs mensuels publics déjà commencés qui circulent (au moins un
    double existe) ou que je possède — rien d'un mois à venir ni d'une carte que personne n'a en double.
  - `suggestPartners` : joueurs ayant accès ET éligibles avec au moins un double libre d'une carte nouvelle pour moi,
    classés par intérêt mutuel ; renvoie pseudo + compteurs seulement.
  - `searchPlayers` : `reason` concise et non privée (`not_eligible` / `no_doubles`), jamais le détail des conditions.
- **Routes** (`server/index.js`) : `GET /api/souvenirs/trades/offers`, `GET /api/souvenirs/trades/suggestions`,
  `POST /api/souvenirs/trades/offers`, `POST /api/souvenirs/trades/offers/:id/accept` (mêmes limiteurs que l'existant).
- **Client** (`public/js/trades.js`, `public/css/trades.css`) : onglet **Offres** ouvert par défaut (Reçues si une
  proposition attend) ; « ＋ Publier une offre » (je choisis mon double, puis la carte cherchée — cartes manquantes d'abord,
  « voir aussi celles que j'ai ») ; filtres Toutes / Compatibles / Nouvelles pour moi avec compteurs ; chaque offre :
  « Tu reçois ⇄ Tu donnes », badges, bouton Échanger → confirmation avec aperçu cartes et texte « Définitif » ; bouton
  désactivé avec raison (« Il te faut un double de … », « Tu ne peux pas encore échanger »). Onglet **Privé** (ex-Proposer)
  : partenaires suggérés puis recherche par pseudo. Règles et limites repliées dans « ℹ️ Règles et limites ». Bouton
  « Choisir » d'un joueur non éligible : grisé, `aria-disabled`, raison « pas encore éligible » / « aucun double ». Boutons
  du panneau stylés (ils étaient gris par défaut). Textes FR/EN/NL/ES.
- **Admin** (`public/admin/souvenir-trades-admin.js`) : une offre publique en attente s'affiche « 🌍 offre publique » au lieu de « null ».
- **Changelog joueur** : `server/content/changelog/2026-12-19-offres-echange-publiques.json` (feature, major, registered,
  lien Collection). Pas d'annonce Bientôt : la fonction est active dès la mise en service (aucune `soonKey` concernée).
- **Tests** : `test/souvenir-trades-public-offers-93.test.js` (11 tests : schéma idempotent, réserve, dernier exemplaire,
  doublon, rejeu, transfert, seconde acceptation refusée, auteur ne peut pas prendre son offre, preneur sans double,
  version périmée, offre privée ≠ publique, annulation / expiration / arrêt d'urgence, limites partagées en attente et
  24 h, auteur suspendu masqué, preneur trop récent, cartes cherchables sans mois à venir, suggestions, raison de
  recherche, textes 4 langues, **HTTP multi-comptes** avec deux acceptations simultanées → une seule 200). Test existant
  mis à jour pour le champ `reason`.

### SHA
Branche : `079991f` ; `develop` : `d06cf08` (même arbre que la branche testée) ; production : `d06cf08`.

### Vérifications
- Tests locaux : `HOME=$(mktemp -d) npm test` sur la branche 1728/1728 ; `npm test` sur la release `d06cf08` 1728/1728 ;
  `check-player-changelog` 70 entrées valides.
- GitHub Actions : branche `079991f` success (https://github.com/ReC82/Dig/actions/runs/50532409781), `develop`
  `d06cf08` success (https://github.com/ReC82/Dig/actions/runs/50532423073), `main` : voir le commentaire du ticket.
- Navigateur (serveur de test, 4 comptes synthétiques, Chromium headless) : 390×844 en FR, NL, ES et 1280×900 en FR —
  liste des offres, filtre, confirmation, acceptation (« Échange conclu ! Tu as reçu … »), publication puis onglet
  Envoyées, onglet Privé avec « pas encore éligible » + Choisir grisé ; aucun débordement horizontal, aucune erreur JS.
- Copie de la production en mode production (port 3122) : santé, `1.0.0+d06cf08`, colonne ajoutée, empreintes
  `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques ; copie supprimée.
- Production : sauvegarde vérifiée `dig-20261219-210821-pre-deploy-d06cf08.sqlite` ; dig.lodygames.com et
  dig.lodylands.com → 200 et `1.0.0+d06cf08` ; journal sans erreur ; `quick_check` ok ; empreintes = sauvegarde ;
  réglages inchangés (`trades_enabled=1`, `trades_stop=0`, 1 j / 200 blocs / 5 / 10 / 48 h) ; route offres → 401 sans
  session. Aucun drapeau modifié (pas d'audit `beta-flags-audit` nécessaire).
- Non fait : échange réel entre deux comptes de production (pas demandé à ce stade, et je n'utilise pas les comptes des joueurs).

### Retour arrière
`git -C /home/ubuntu/Dig reset --keep 1789a97` + redémarrage : la colonne `is_public` reste (ignorée par l'ancien code) ;
une offre publique encore en attente serait alors vue par l'ancien code comme un échange vers un compte inexistant et
fermée au passage suivant (réserve libérée). Arrêt sans retour de code : ✨ Micro-bonus → 🔄 Échanges → arrêt d'urgence.

### Test fonctionnel à faire par le propriétaire
1. Compte éligible avec un double : Collection → 🔄 Échanges → onglet **Offres** ouvert ; « ＋ Publier une offre » →
   choisir son double puis une carte cherchée → Publier → l'offre apparaît dans **Envoyées** (« Offre publique : tu
   donnes … contre … »), avec Annuler.
2. Second compte éligible ayant un double de la carte cherchée : onglet Offres → l'offre est en tête avec « ✅ Tu as le
   double demandé » ; filtre « Compatibles » → elle reste ; Échanger → confirmation → Confirmer → message « Échange
   conclu ! » ; le premier compte reçoit la notification « … a accepté ton échange ».
3. Compte sans double de la carte cherchée : bouton Échanger grisé + « Il te faut un double libre de … ».
4. Onglet **Privé** : « Partenaires suggérés » sans rien taper ; en cherchant un pseudo non éligible, « pas encore
   éligible » et Choisir grisé.
5. Sur téléphone : onglets sur deux lignes au besoin, règles repliées dans « ℹ️ Règles et limites ».

Classement : **Après lancement** (fonction communautaire de rétention, non bloquante pour le MVP).

### Choix techniques faits seul
- Offre publique = ligne `souvenir_trades` sans destinataire plutôt qu'une nouvelle table : réservation, expiration,
  arrêt d'urgence, réservations orphelines, audit, limites et journal fonctionnent sans copie de code.
- Cartes cherchables limitées à celles qui circulent ou que je possède : évite de divulguer un souvenir à venir ou que
  personne n'a trouvé (règle « ? » du 05/12) et de publier des offres impossibles.
- Auteur devenu non éligible (suspension…) : offre masquée de la liste (et refusée à l'acceptation) plutôt que fermée,
  pour qu'elle réapparaisse si la restriction est levée avant expiration.
- Raison du bouton « Choisir » volontairement générique (« pas encore éligible ») : ancienneté, blocs et suspension d'un
  autre joueur sont des données privées.

### Décisions demandées au propriétaire
Aucune décision utilisateur nécessaire.

### Reste à faire
Recette en jeu ci-dessus. Suggestion (non faite, hors périmètre) : un point rouge sur l'onglet Offres quand une offre
compatible et nouvelle pour moi apparaît.

## 17/12/2026 (fin d'après-midi) — Conditions bêta assouplies à 24 h / 200 blocs (GO du propriétaire du 17/12 12:50)

**État réel : Déployé en production (SHA `f31eaea`, 17/12 14:47 Bruxelles) — échanges ACTIFS pour tous les joueurs inscrits avec les conditions bêta 24 h / 200 blocs, en attente de recette joueur.**

### Décision appliquée
Commentaire du propriétaire du 17/12 12:50 UTC (issuecomment-7806489621) : ouvrir les échanges à tous les testeurs
inscrits sans pilote ni recette humaine préalable (déjà fait en `8e39ab8`) et **assouplir temporairement les conditions
bêta à compte ≥ 24 h et ≥ 200 blocs validés**, en conservant les autres protections, le plafond et la rareté des doubles,
le dernier exemplaire protégé, sans double artificiel ; appliquer par le mécanisme admin autorisé, vérifier
drapeaux/version/éligibilité et annoncer dans Actualités. Ce commentaire est arrivé avant la livraison `8e39ab8`, qui ne
l'avait pas pris en compte (7 j / 500 conservés) : c'est corrigé ici.

### Changements
- `server/souvenirInventory.js` : décision unique `issue93-trades-beta-conditions-2026-12-17` (`OWNER_DECISIONS`,
  journalisée dans `admin_config_decisions` + `souvenir_admin_log`), appliquée au démarrage APRÈS l'ouverture publique :
  `trade_min_account_days` 7 → 1 (compte ≥ 24 h : l'ancienneté est comparée à la fraction de jour près) et
  `trade_min_blocks` 500 → 200, **seulement** si les seuils valent encore 7/500 et que l'arrêt d'urgence est inactif ;
  jamais rejouée.
- Inchangé : 5 propositions en attente, 10 échanges conclus par 24 h, expiration 48 h, suspension anti-bot bloquante,
  invités exclus, échanges 1 contre 1, dernier exemplaire jamais échangé, doubles 0,05 / 3 exemplaires, bonus un par type.
  Aucun double créé, aucun objet déplacé.
- `server/content/changelog/2026-12-17-echanges-souvenirs.json` : texte corrigé (FR/EN/NL/ES) « compte créé depuis au
  moins 24 heures et 200 blocs minés ». L'annonce déjà publiée (Actualités) est mise à jour en place, l'état « lu » est
  conservé — pas de seconde annonce.
- Test : `test/souvenir-trades-beta-conditions-93.test.js` (ordre des décisions, seuils 1/200, autres protections
  identiques, compte 25 h + 200 blocs éligible, 23 h refusé, 199 blocs refusé, invité exclu, jamais rejouée, ignorée si le
  panel a changé les seuils ou si l'arrêt d'urgence est actif).

### SHA
Branche : `a7ddee4` ; `develop` : `f31eaea` (même arbre que la branche testée) ; production : `f31eaea`.

### Vérifications
- Tests locaux : `HOME=$(mktemp -d) npm test` sur la branche 1508/1508 ; `npm test` sur la release `f31eaea` 1508/1508 ;
  `check-player-changelog` 43 entrées valides.
- GitHub Actions : branche `a7ddee4` success (https://github.com/ReC82/Dig/actions/runs/50065217572), `develop`
  `f31eaea` success (https://github.com/ReC82/Dig/actions/runs/50065227570), `main` `f31eaea` success
  (https://github.com/ReC82/Dig/actions/runs/50067740710).
- Copie de la production en mode production (port 3122) : santé, `1.0.0+f31eaea`, décision appliquée
  (`{"trade_min_account_days":7,"trade_min_blocks":500} → {"trade_min_account_days":1,"trade_min_blocks":200}`),
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques.
  Éligibilité calculée sur la copie : 4 comptes sur 8 peuvent échanger, 4 n'ont pas encore 200 blocs validés.
- Production (version réellement servie) : sauvegarde vérifiée `dig-20261217-144750-pre-deploy-f31eaea.sqlite` ;
  dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+f31eaea` ; journal : décision appliquée, aucune erreur ;
  `quick_check` ok ; empreintes = sauvegarde ; réglages en service : `trades_enabled=1`, `trades_stop=0`,
  `trade_min_account_days=1`, `trade_min_blocks=200`, `trade_max_pending=5`, `trade_daily_max=10`, `trade_ttl_hours=48` ;
  `admin_config_decisions` : les 3 décisions #93 `applied` ; `/api/souvenirs/trades/access` sans session → fermé
  (invité) ; annonce Actualités publiée avec le nouveau texte.
- Non fait : essai navigateur avec un compte réel en production (je n'utilise pas les comptes des joueurs) — c'est la
  recette ci-dessous.

### Retour arrière
Code : `git -C /home/ubuntu/Dig reset --keep 8e39ab8` + redémarrage (la décision reste journalisée, les seuils restent
1/200). Réglage seul : ✨ Micro-bonus → 🔄 Échanges → remettre 7 jours / 500 blocs (durcissement, sans confirmation) ;
arrêt complet : arrêt d'urgence (libère les doubles réservés, aucun objet supprimé).

### Test fonctionnel à faire par le propriétaire (recette courte)
1. Avec un compte inscrit de plus de 24 h et au moins 200 blocs validés : Collection → 🔄 Échanges → l'écran s'ouvre
   sans message « conditions non remplies ».
2. Avec un compte de moins de 24 h ou moins de 200 blocs : le message indique « 24 h » / « 200 blocs » (valeurs du
   serveur).
3. Proposer un double à un autre testeur, l'accepter depuis l'autre compte : les deux collections sont mises à jour,
   le dernier exemplaire n'est jamais proposé.
4. Cloche → « Quoi de neuf ? » : l'annonce des échanges mentionne 24 heures et 200 blocs.

Classement : **Après lancement** (fonction de rétention, non bloquante pour le MVP).

### Choix techniques faits seul
- Même mécanisme que les décisions précédentes (décision unique journalisée, `expected` = seuils 7/500) plutôt qu'une
  écriture directe en base : traçable, jamais rejoué, respecte un changement fait entre-temps dans le panel.
- 24 h = `trade_min_account_days = 1` : le moteur compare l'âge en jours fractionnaires, donc exactement ≥ 24 h.
- Correction de l'annonce existante plutôt qu'une seconde annonce : une seule nouveauté pour les joueurs.

### Décisions demandées au propriétaire
Aucune décision utilisateur nécessaire. (La question précédente « 7 j / 500 ou 200 blocs » est tranchée par ce GO.)
Quand l'assouplissement « temporaire » doit-il prendre fin ? Pas de date donnée : il reste en place jusqu'à ton
changement dans ✨ Micro-bonus → 🔄 Échanges.

### Reste à faire
Recette joueur réelle ci-dessus.

## 17/12/2026 (après-midi) — Échanges OUVERTS à tous les joueurs inscrits (décision du propriétaire du 17/12)

**État réel : Déployé en production (SHA `8e39ab8`, 17/12 14:11 Bruxelles) — échanges ACTIFS pour tous les joueurs inscrits, en attente de recette joueur.**

### Décision appliquée
Commentaire du propriétaire du 17/12 11:41 UTC (issuecomment-7804764296) : Dig est une plateforme unique de bêta/test ;
pour ce chantier déjà autorisé, plus de GO public distinct — après tests verts, sauvegarde et retour arrière disponibles,
**déployer ET activer pour tous les testeurs inscrits**, sans validation humaine intermédiaire, en préservant les données,
les limites déjà décidées, sans dépense IA ni monétisation, et sans l'interpréter comme un GO pour des barèmes non arbitrés.

### Changements (aucune réécriture du moteur)
- `server/souvenirInventory.js` : décision unique `issue93-trades-public-2026-12-17` (`OWNER_DECISIONS`, journalisée dans
  `admin_config_decisions` + `souvenir_admin_log`). Au démarrage : `trades_enabled` 0 → 1, **seulement** si
  `trades_enabled = 0` et `trades_stop = 0` ; jamais rejouée (une fermeture du panel reste acquise) ; ignorée si l'arrêt
  d'urgence est actif.
- Conditions anti-abus **inchangées** (barème non arbitré, rien n'est assoupli) : compte ≥ 7 jours, ≥ 500 blocs validés,
  5 propositions en attente au plus, 10 échanges conclus par 24 h, expiration 48 h. Invités exclus (serveur). Doubles
  (0,05 / 3 exemplaires) et bonus un par type inchangés. Échanges toujours 1 contre 1, jamais le dernier exemplaire.
- `server/content/changelog/2026-12-17-echanges-souvenirs.json` : entrée de changelog joueur (feature, major, inscrits,
  écran Collection, FR/EN/NL/ES), publiée par le mécanisme #102 après 10 min de service.
- Tests : `test/souvenir-trades-public-decision-93.test.js` (ouverture une fois, conditions identiques, invité exclu,
  fermeture du panel respectée, arrêt d'urgence respecté) ; `test/souvenir-duplicates-93b.test.js` cible sa propre décision.

### SHA
Branche `feature/93-souvenirs-doublons-echanges` : `3e42b7c` ; `develop` : `8e39ab8` (même arbre que la branche testée) ;
production : `8e39ab8`.

### Vérifications
- Tests locaux : `HOME=$(mktemp -d) npm test` sur la branche 1506/1506 ; `npm test` sur la release `8e39ab8` 1506/1506 ;
  `check-player-changelog` 43 entrées valides.
- Copie de la production en mode production (port 3122) : santé, version `1.0.0+8e39ab8`, décision appliquée
  (`{"trades_enabled":0} → {"trades_enabled":1}`), conditions 7 j / 500 / 5 / 10 / 48 h intactes, empreintes
  `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques.
- Production : sauvegarde vérifiée `dig-20261217-141122-pre-deploy-8e39ab8.sqlite` ; 2 domaines 200 + `1.0.0+8e39ab8` ;
  journal : décision appliquée, aucune erreur ; `quick_check` ok ; empreintes = sauvegarde ; `admin_config_decisions` :
  `issue93-trades-public-2026-12-17 | applied` ; `/api/souvenirs/trades/access` sans session → fermé (invité).
- GitHub Actions : branche `3e42b7c` success (runs/50058247675), develop `8e39ab8` success (runs/50058261792),
  main `8e39ab8` success (runs/50060764618).
- Non fait : essai Chromium d'un compte inscrit en production (aucun compte réel ne doit être créé par la session) ;
  l'interface publique est celle déjà essayée le 17/12 matin en pilote, sans la mention « avant-première ».

### État réel des drapeaux (production)
`duplicates_enabled = 1` · `trades_enabled = 1` · `trades_stop = 0` · avant-première `souvenir_trades` inchangée
(sans effet quand l'accès est public) · `trade_min_account_days = 7` · `trade_min_blocks = 500` ·
`trade_max_pending = 5` · `trade_daily_max = 10` · `trade_ttl_hours = 48`.

### Retour arrière
- Fonctionnel immédiat : admin ✨ Micro-bonus → 🔄 Échanges → arrêt d'urgence (ferme tout, libère les doubles réservés,
  aucun objet supprimé) ou fermeture de l'accès public. La décision n'est jamais rejouée ensuite.
- Code : `git -C /home/ubuntu/Dig reset --keep 0bf0f1e` + redémarrage (aucune migration ajoutée).

### Recette joueur (≈ 5 min, deux comptes inscrits de plus de 7 jours et 500 blocs)
1. Compte A (avec au moins un double, ex. lody) : Collection → 🔄 Échanges → « Mes doubles » listés, sans mention avant-première.
2. Rechercher le pseudo du compte B, choisir une de ses cartes, proposer 1 contre 1 → « Envoyées » montre la proposition.
3. Compte B : notification reçue → Échanges → « Reçues » → Accepter. Attendu : chaque compte a la nouvelle carte ; le
   double de A a quitté son inventaire ; l'Historique des deux comptes montre l'échange ; le bonus de type est compté une fois.
4. Compte trop récent ou < 500 blocs : l'onglet explique la condition manquante, aucune proposition possible.
5. Après 10 min de service : 📰 Actualités affiche « Nouveau : échange tes souvenirs en double avec les autres joueurs ».

Classement : **Après lancement**.

### Choix faits seul
- Activation par décision unique au démarrage (même mécanisme que #134/#126) plutôt qu'un clic panel : la session n'a
  pas accès à l'admin ; trace et non-rejeu garantis.
- Aucune condition anti-abus modifiée : la question 7 j / 500 blocs reste ouverte et le propriétaire exclut explicitement
  les barèmes non arbitrés.
- Changelog `importance: major` : nouvelle interaction entre joueurs visible par tous les inscrits.

### Décisions demandées au propriétaire
1. Conditions anti-abus en bêta : garder 7 j / 500 blocs validés / 10 par 24 h / 48 h (recommandé, en service) ou
   baisser à 200 blocs pour élargir les testeurs ? Réglable dans ✨ Micro-bonus → 🔄 Échanges (confirmation exigée).

### Reste à faire
Recette joueur à deux comptes ; éventuel ajustement des conditions ; marché des souvenirs = #124 (idée future, non commencé).

## 17/12/2026 — GO du propriétaire : échanges de cartes entre joueurs (recette privée à deux comptes)

**Ticket :** #93 — [P1] Souvenirs d'événements — doublons en inventaire et échanges sécurisés entre joueurs — https://github.com/ReC82/Dig/issues/93
**Commentaire traité :** https://github.com/ReC82/Dig/issues/93#issuecomment-7804557931 (propriétaire, 17/12 12:32 heure de Bruxelles)

### 1. État réel

**Déployé en production (SHA `0bf0f1e`, 17/12 13:37 heure de Bruxelles) — en attente de recette privée.** Les échanges sont **fermés au public** et
**aucun compte n'est encore ouvert** : la recette commence quand tu mets deux comptes dans 🧪 Avant-premières (étapes au § 6).
Classement : **Après lancement** (fonctionnalité nouvelle, rien de bloquant pour le MVP).

### 2. Audit du moteur #93 existant (réutilisé, pas réécrit)

Déjà en production depuis le 09/11 (`dc8cf1e`), derrière `trades_enabled = 0` : réservation de l'exemplaire offert à la
proposition, acceptation atomique revérifiée (propriété, réservation, statut, version), double clic / rejeu idempotent
(`requestId`), version périmée refusée, auto-échange et même type refusés, dernier exemplaire jamais cédé, expiration 48 h,
refus / annulation qui libèrent, contre-proposition, désactivation qui libère tout, retour arrière admin d'un échange conclu,
audit d'intégrité, conditions 7 jours / 500 blocs validés / pas de suspension / 5 propositions en attente / 10 échanges sur 24 h.
Bonus #81 : un par **type** possédé (`souvenirEffects.forPlayer` lit `souvenirInventory.quantities`) ; un type reçu compte comme
possédé (pas de « première découverte » ajoutée, aucun nouveau tirage de première découverte). Ce moteur est conservé tel quel.

Trouvé à compléter : pas d'accès par compte (recette privée impossible), pas d'arrêt d'urgence distinct, aucun événement de
test exclu, aucune notification, aucune recherche de joueur, réponses sans nom ni image, aucune interface joueur ni admin.

### 3. Ce qui a été ajouté

| Demande | Réalisation |
|---|---|
| Recette privée deux comptes avant l'activation publique distincte | Avant-première **« souvenir_trades »** (cadre #131) : en privé/pilote, échanges **RÉELS** (vrais doubles, moteur #93) mais **seulement entre comptes listés, des deux côtés**. Public = réglage séparé `trades_enabled`, bouton « 🌍 Ouvrir à tous » qui exige **« GO » tapé** (refusé côté serveur sans). Compte retiré de la liste → ses propositions sont fermées et les doubles libérés. |
| Arrêt d'urgence | Réglage `trades_stop` : bloque tout (public et avant-première), ferme toutes les propositions en attente et libère leurs doubles ; reprise = confirmation. Bouton dans la carte admin. |
| Cartes mensuelles authentiques, archives comprises | Seuls les exemplaires tirés par le serveur (`souvenir_copies`, origine « double ») d'un événement mensuel **public**, en cours ou terminé. Refusés : événement de test, objet de la semaine, trophée, identifiant inconnu (aucune monnaie, matériau ni pioche n'est un type échangeable). Pas de marché (#124). |
| Jamais le dernier exemplaire | Inchangé : échangeable = quantité − 1 − réservés. |
| UI Collection → Échanges | Onglet **🔄 Échanges** (affiché seulement si le serveur l'ouvre au compte) : mes doubles (×N, échangeables, réservés), recherche par début de pseudo (comptes ayant accès), doubles échangeables du joueur choisi avec « ✨ Nouveau pour toi » / « Tu en as ×N », choix 1 contre 1, résumé, envoi ; sous-onglets **Reçues** (accepter / refuser / contre-proposer), **Envoyées** (annuler), **Historique** (statut et date). Conditions non remplies expliquées (ex. « 302 / 500 blocs validés minés »). FR/EN/NL/ES (+ nom d'onglet IT). |
| Contre-proposition si le moteur est fiable | Gardée et durcie : tout-ou-rien (si la nouvelle proposition est refusée, l'échange initial reste en attente, rien n'est libéré) et rejouable (même `requestId` → même contre-proposition). Le destinataire offre le souvenir demandé et choisit ce qu'il veut parmi les doubles de l'auteur. |
| Notifications persistantes | Table `souvenir_trade_notices` (écrite dans la transaction de l'action) : reçue, contre-proposition, acceptée, refusée, annulée, expirée, fermée, échouée, retour arrière admin. Le jeu les relit à la connexion et toutes les 2 min : message + historique 🔔 (une seule fois chacune), pastille sur l'onglet ; ouvrir l'onglet les marque lues. |
| Transactions, réservation, concurrence, rejeu, multi-session | Inchangé (moteur #93) + même proposition déjà en attente refusée (`duplicate_pending`) ; deux acceptations simultanées → un seul transfert (testé). |
| Audit admin et arrêt d'urgence | Carte **✨ Micro-bonus → 🔄 Échanges de souvenirs** : état (fermé / recette privée avec les comptes / ouvert / arrêt), arrêt d'urgence, ouverture GO, conditions anti-abus (durcir direct, **assouplir = confirmation**, aussi côté serveur), comptes remplissant les conditions, compteurs 24 h / 7 j / total, 60 derniers échanges avec **retour arrière** d'un échange conclu (les deux joueurs sont prévenus), journal des exemplaires. |
| Chances des doubles, plafond, bonus unique par type | Inchangés (aucun code de tirage modifié). |

Fichiers : `server/souvenirInventory.js`, `server/index.js` (routes), `server/previews.js` (avant-première), `server/playerAdmin.js` (libellé),
`public/js/trades.js` + `public/css/trades.css` (nouveaux), `public/js/main.js`, `public/js/previews.js`, `public/index.html`, `public/js/i18n.js`,
`i18n/it.json` + `public/js/locales/it.js`, `public/admin/souvenir-trades-admin.js` (nouveau), `public/admin/index.html`, `public/admin/admin.js`,
`test/souvenir-trades-go-93.test.js` (nouveau, 11 tests), `test/souvenir-trades-93.test.js` (adapté).

Routes joueur : `GET /api/souvenirs/trades/access` (jamais d'erreur), `GET /api/souvenirs/trades`, `GET /api/souvenirs/trades/players?q=`,
`GET /api/souvenirs/trades/players/:pseudo`, `POST /api/souvenirs/trades`, `POST …/:id/accept|decline|cancel|counter`,
`POST /api/souvenirs/trades/notices/seen`. Admin : `GET /api/admin/souvenirs/trades`, `PUT /api/admin/souvenirs/settings` (GO pour l'ouverture publique).
Migration : une table ajoutée (`souvenir_trade_notices`) et un réglage (`trades_stop = 0`), en ajout seul.

### 4. SHA et procédure de test technique

- Branche `feature/93-souvenirs-doublons-echanges`, commit `ee78e03` ; **develop `0bf0f1e`**.
- `npm test -- test/souvenir-trades-go-93.test.js test/souvenir-trades-93.test.js` → 11 + 12 tests.

### 5. Vérifications

- `HOME=$(mktemp -d) npm test` (sans fichier de clé IA) sur la branche : **1505/1505**. Release `0bf0f1e` : **1505/1505** (`npm test` complet sur le SHA exact) ; GitHub Actions `develop` 0bf0f1e : **success** (https://github.com/ReC82/Dig/actions/runs/50051154637), branche ee78e03 : success.
- `node scripts/check-player-changelog.js` : 42 entrées valides.
- Navigateur (Chromium, serveur de test port 3101, base jetable) : deux comptes pilotes ; A (390×844) cherche « bob », choisit la carte voulue et son double, envoie → « Proposition envoyée » ; B (1280×900) reçoit à la connexion le message « alice93 te propose un échange de souvenirs », l'onglet s'ouvre sur **Reçues (1)**, accepte → « Échange conclu ! », dégâts « 1,01✨ » (bonus du nouveau type) ; A voit la pastille et l'historique « conclu ». Carte admin : état « RECETTE PRIVÉE … alice93, bob93 », échange listé avec retour arrière. Seule erreur console : `/api/pvp/state` 404 (duels OFF dans la base jetable, normal).
- Copie de la base de production : démarrage en mode production (port 3122) : santé OK, version `1.0.0+0bf0f1e` ; empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, `souvenir_copies`, `monthly_event_finds`, `souvenir_trades` **identiques** avant/après ; seuls ajouts : table `souvenir_trade_notices` (vide) et réglage `trades_stop = 0` ; avant-première « souvenir_trades » absente = OFF. Copie supprimée.
- **Données joueurs** : rien supprimé ni réécrit ; les 3 doubles existants (2 joueurs) restent où ils sont ; aucun échange possible tant que tu n'ouvres pas l'avant-première.

### 6. Déploiement et recette

- **Déployé `0bf0f1e`** le 17/12 à 13:37 (Bruxelles) par `scripts/deploy.sh` de la release, après avoir **attendu 7 min sans génération d'icônes** (l'Atelier IA était utilisé à 13:25–13:29 ; un redémarrage aurait coupé une image payante).
- Sauvegarde vérifiée : `~/backups/dig/dig-20261217-133703-pre-deploy-0bf0f1e.sqlite`.
- Après : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+0bf0f1e` ; journal sans erreur nouvelle ; `quick_check` ok ; empreintes = sauvegarde sauf `user_saves` / `season_rankings` / `player_click_tracking` d'un compte en train de jouer (version de sauvegarde 24850 → 24851, pièces et profondeur identiques : progression normale) ; `GET /api/souvenirs/trades/access` → fermé ; Chromium production 390 et 1280 : onglet Échanges masqué (invité), aucune erreur JavaScript.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 8221e98` + redémarrage (la table ajoutée reste, inutilisée).
- GitHub Actions `main` 0bf0f1e : en cours au moment du rapport (develop et branche : success).

**Recette privée à faire (deux comptes) :**
1. Panel → 🧪 **Avant-premières** → « Échanges de souvenirs entre joueurs » → mode **pilote**, accès privé `lody`, pilote : ton 2e compte → Enregistrer.
2. Les DEUX comptes doivent remplir les conditions actuelles (**≥ 7 jours, ≥ 500 blocs validés minés, pas de suspension**) et avoir chacun **au moins un double** pour conclure un 1 contre 1. Aujourd'hui en production : `lody` a 2 doubles du *Pull qui gratte* ; un seul autre compte a un double (*Lettre au Père Noël*). Sans double, le 2e compte peut seulement recevoir, refuser ou voir l'historique.
3. Avec `lody` : Collection → **🔄 Échanges** → tape le début du pseudo du 2e compte → choisis la carte voulue puis ton double → **Envoyer**. Attendu : « Proposition envoyée », onglet Envoyées (1), ton double « 1 réservé ».
4. Avec le 2e compte (autre appareil) : message « lody te propose un échange… » + 🔔 ; Collection → 🔄 Échanges → **Reçues** → Accepter (ou Refuser / Contre-proposer). Attendu : « Échange conclu ! », la carte reçue apparaît dans Événements (et son bonus s'il est nouveau) ; `lody` est prévenu.
5. Essais de sûreté : double clic sur Accepter, deux onglets, Refuser puis Annuler, attendre l'expiration — jamais de double transfert, jamais de perte, le dernier exemplaire reste.
6. Admin ✨ Micro-bonus → 🔄 Échanges : l'échange apparaît ; « Retour arrière » rend chaque carte ; « Arrêt d'urgence » ferme tout et libère les doubles.
7. **Ouverture publique** : décision séparée (bouton « 🌍 Ouvrir les échanges à tous », taper GO), puis annonce depuis 📰 Actualités → Type.

### 7. Choix techniques faits seul

- Recette par le cadre des avant-premières #131 (comme #132/#134) plutôt qu'une liste propre ; **exception assumée au bac à sable** : un échange de test n'aurait rien prouvé sur le vrai moteur, donc échanges réels mais limités aux comptes listés et annulables par l'admin.
- Événements de **test** exclus des échanges (une carte « authentique » vient d'un mois publié).
- Ouverture publique : « GO » exigé par le serveur en plus de la confirmation ; assouplir une condition anti-abus exige une confirmation (consigne « ne pas assouplir sans décision »).
- Notifications stockées côté serveur (le journal #26 est local au navigateur) ; une seule livraison par notification (clé `trade-notice-<id>`).
- Pas d'entrée de changelog joueur : rien de trouvable par les joueurs tant que l'ouverture publique n'est pas décidée.

### 8. Décisions demandées au propriétaire

1. **Conditions anti-abus pour la bêta** (inchangées, à ton choix) : en production, **3 comptes sur 8** remplissent ≥ 7 j + ≥ 500 blocs validés, et **2** ont un double échangeable. Options : (a) garder 7 j / 500 blocs / 10 par 24 h / 48 h — **recommandé** pour l'ouverture publique (anti-multicomptes) ; (b) baisser à 200 blocs pendant la bêta pour que plus de testeurs puissent essayer. Rien n'est assoupli sans ta réponse.
2. **Deuxième compte de recette** : lequel mettre en pilote ? S'il n'a ni 500 blocs ni double, il pourra seulement recevoir / refuser ; une vraie acceptation 1 contre 1 demande un double des deux côtés (aucun double n'est créé artificiellement).
3. **Ouverture publique** : après ta recette, GO écrit + bouton « Ouvrir à tous ».

### 9. Reste à faire

- Observation hors ticket : la vérification de sujet de l'Atelier d'icônes échoue (`gpt-5-mini` retiré par OpenAI, erreur 404 dans `icon_studio_events` à 13:29) ; l'image est quand même générée. À traiter dans le ticket de l'Atelier.
- Ta recette privée, puis la décision d'ouverture publique (et l'annonce Actualités à ce moment-là).
- UX « cartes à collectionner » (ticket dédié #137) : l'onglet utilise des mini-cartes simples, à harmoniser sans dépendance bloquante.

## 06/12/2026 — Règle ferme du 05/12 : doubles réservés aux souvenirs du MOIS, objets de la semaine uniques

**Ticket :** #93 — [P1] Souvenirs d'événements — doublons en inventaire et échanges sécurisés entre joueurs — https://github.com/ReC82/Dig/issues/93
**Commentaire traité :** https://github.com/ReC82/Dig/issues/93#issuecomment-7445032730 (propriétaire, 05/12 21:41)

### 1. État réel

**Déployé en production (SHA `95b2751`, 06/12 03:03) — en attente de recette.** Classement : **Après lancement** (clarté et garde-fou ; rien de bloquant pour le MVP).

### 2. Réconciliation (déjà livré avant cette session)

Une partie de la règle avait déjà été livrée par la session #39 du 05/12 au soir (`80d231c`, en production depuis `a533a46`) :
- souvenirs du mois : **×1 affiché** sur la carte (plus masqué) et « Possédé ×1 » sur la fiche ; « Possédé ×N · doubles disponibles ×(N−1) » au-delà ;
- collection de la semaine : 7 objets distincts, **un seul exemplaire**, ligne « 7 objets différents à découvrir · un seul exemplaire de chacun », grande case « Récompense secrète » hors liste (future place du trophée #100), plus de « Quantité » sur la fiche ;
- ? d'aide séparés « Collection de la semaine » / « Souvenirs du mois ».

Rien de cela n'a été refait.

### 3. Ce qui a été ajouté (06/12)

| Demande du propriétaire | Réalisation |
|---|---|
| Légende courte côté « Souvenirs du mois » | Nouvelle ligne sous le titre (FR/EN/NL/ES/IT) : « Quantité ×1, ×2, ×3… par souvenir · un double ne multiplie pas son bonus · les doubles sont gardés pour les échanges (pas encore ouverts) » — pendant visuel de la ligne hebdo. |
| Ne jamais appliquer les doubles mensuels aux hebdos, « y compris via API / système futur » | `souvenirInventory.mintDuplicate` refuse désormais tout ce qui n'est pas un objet de `monthly_event_items` (objet hebdo, identifiant inconnu), quel que soit l'appelant. Les échanges (OFF) n'acceptaient déjà que des souvenirs mensuels. |
| Sauvegarde envoyée par un ancien client / l'API / réinitialisation client | À l'écriture d'une sauvegarde, un identifiant d'objet de collection répété ou `collectionMeta.n > 1` est ramené à **un** exemplaire ; l'objet reste possédé (rien retiré) et la correction est **journalisée** (`user_events` `collection_unique_normalized`). La lecture ne réécrit jamais rien. |
| Drop d'un objet hebdo déjà possédé ⇒ rien | Vérifié : jeu (`Collection.tryDrop/add`), chance croissante serveur (`collection_pity` clé joueur+objet, objet possédé ignoré), coffres (seulement un objet manquant). |
| Bonus #81 une fois par type | Inchangé (déjà le cas) ; testé : bonus et totaux serveur identiques à ×1 et ×3. |
| Stock ancien de doubles hebdo | **Audit de la copie de production (06/12) : 0 sauvegarde avec objet en double, 0 `n > 1`, 0 doublon `collection_pity`, 0 exemplaire `souvenir_copies` (aucun double mensuel encore tiré), 0 copie hors souvenir mensuel.** Rien à signaler, rien supprimé. |

Inchangé : probabilités des premières découvertes, barème des doubles (0,05 / 3 exemplaires), échanges **OFF**, plafonds, coffres.

Fichiers : `public/js/main.js`, `public/js/i18n.js`, `public/js/locales/it.js`, `i18n/it.json`, `public/css/style.css`, `server/souvenirInventory.js`, `server/collectionPity.js`, `test/souvenir-monthly-vs-weekly-93c.test.js` (nouveau), `server/content/changelog/2026-12-06-souvenirs-du-mois-quantites.json` (nouveau).

### 4. SHA, branche, procédure de test

- Branche `feature/93-souvenirs-doublons-echanges` (commit `100839e`), **develop `95b2751`** (arbre identique à la branche testée).
- `npm test` → 1237/1237 (branche et release `95b2751`). Nouveau test `test/souvenir-monthly-vs-weekly-93c.test.js` 5/5 : ×1→×2→×3 et plafond, bonus identiques ×1/×3, refus des doubles pour objets hebdo/inconnus, sauvegarde falsifiée normalisée + journalisée (et lecture intacte), drops hebdo d'un objet possédé, légende en 5 langues + ×1 sur la carte.
- `node scripts/check-player-changelog.js` → 16 entrées valides.

### 5. Vérifications

- Copie de prod sur le port 3123 + Chromium 390×844 et 1280×900 : légende mensuelle et ligne hebdo affichées, aucun débordement, 0 erreur JS.
- Copie de prod (release) port 3122 en mode production : santé, version `1.0.0+95b2751`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après démarrage.
- Non vérifié : un vrai double mensuel en jeu (aucun n'a encore été tiré en production) ; le test unitaire couvre ×2/×3.
- Données joueurs : aucune migration, aucune écriture sur les sauvegardes existantes.

### 6. Déploiement

- `main` avancé `b2135a3 → 95b2751` ; `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261206-030332-pre-deploy-95b2751.sqlite`, « OK : 95b2751 en service ».
- Après : dig.lodygames.com et dig.lodylands.com 200 + `1.0.0+95b2751` ; journal sans erreur ; `quick_check` ok ; empreintes joueurs = sauvegarde pré-déploiement ; Chromium prod 390/1280 0 erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep b2135a3` + `sudo systemctl restart dig` (pas de npm ci : lock inchangé).

**Test fonctionnel à faire (≈ 2 min, téléphone puis PC) :**
1. Collection → descendre à « 🎉 Souvenirs du mois » : juste sous le titre, la ligne « Quantité ×1, ×2, ×3… par souvenir · un double ne multiplie pas son bonus · les doubles sont gardés pour les échanges (pas encore ouverts) ».
2. Un souvenir de Noël déjà trouvé affiche **×1** en coin de carte ; sa fiche dit « Possédé ×1 ». (Un ×2 apparaîtra au premier double tiré : la fiche dira « Possédé ×2 · doubles disponibles ×1 », bonus identique.)
3. Plus haut, « Collection de la semaine » : ligne « 7 objets différents à découvrir · un seul exemplaire de chacun », aucune quantité sur les cartes ni la fiche.

### 7. Choix techniques faits seul

- Normaliser plutôt que refuser une sauvegarde portant un objet hebdo en double : refuser bloquerait toute la partie du joueur pour un détail ; la normalisation garde l'objet (×1) et laisse une trace.
- Garde-fou dans `mintDuplicate` par lecture de `monthly_event_items` (une requête indexée par clé primaire) : protège tout appelant futur (échanges, coffres, admin) sans dépendre de l'appelant actuel.
- Légende en texte simple, même style que la ligne hebdo (pas de nouveau composant).

### 8. Décisions demandées au propriétaire

Aucune nouvelle décision nécessaire. Questions déjà ouvertes, non bloquantes : (1) conditions des échanges (compte ≥ 7 j, ≥ 500 blocs, 10/24 h, 48 h — recommandé) ; (2) souvenir exclusif échangeable avec un joueur absent du mois (oui recommandé, doubles authentiques seulement) ; (3) barème 0,05 / 3 exemplaires ajustable dans le panel après observation.

### 9. Reste à réaliser

Échanges entre joueurs (interface, activation) : chantier séparé, toujours OFF. Trophée 7/7 : ticket #100.

---

## 04/12/2026 — Doubles des souvenirs mensuels EN SERVICE (décision du propriétaire du 04/12)

Décision lue : https://github.com/ReC82/Dig/issues/93#issuecomment-7415763334 (propriétaire, 04/12 15:22 UTC).

### 1. État réel

**Déployé en production (SHA `a6335db`, 04/12 18:18 Bruxelles) — en attente de recette.**
Les doubles des souvenirs mensuels sont **actifs** depuis ce déploiement : un souvenir déjà découvert peut
retomber en 2ᵉ puis 3ᵉ exemplaire. **Les échanges restent fermés** (chantier séparé). Le bonus #81 reste
**un par type** (déjà le cas depuis 7fd28df ; non modifié).

Classement : **Après lancement** (fonction de collection ; aucun impact sur le classement, l'économie ou les premières découvertes).

### 2. Résultat et changements

| Zone | Changement |
|---|---|
| Barème | Nouveau **barème par défaut** (réglages `dup_default_factor_pm`, `dup_default_max_copies`) appliqué à tout événement mensuel sans règle propre. Priorité : règle de l'objet > règle de l'événement > défaut. Une règle « non autorisée » exclut un événement ou un objet. Hausse du barème = confirmation explicite. |
| Mise en service | Décision écrite ponctuelle `issue93-duplicates-on-2026-12-04` (même mécanisme que #71/#81) : doubles ON, **facteur 0,05** (un double est 20 fois plus rare que la première découverte du même objet), **3 exemplaires au plus** par joueur et par type (2 doubles), 3 doubles au plus par sauvegarde (inchangé). Journalisée dans `admin_config_decisions` (`applied`), jamais rejouée : un OFF du panel reste acquis. |
| Jeu | Fiche du souvenir : « Possédé ×N · doubles disponibles ×(N−1) », ligne **Provenance** (découvert le…, double trouvé en minant le…, reçu par échange le…), ligne **🔁 Doubles** (dernier exemplaire toujours conservé, bonus non cumulé par exemplaire). Badge ×N sur la carte. Fenêtre de découverte d'un double : « Double ! Tu en possèdes N. Son bonus compte une seule fois. » Rien n'apparaît à ×1 ; souvenirs inconnus toujours masqués. FR/EN/NL/ES + IT (mémoire de traduction #59). |
| Admin | ✨ Micro-bonus → carte **« 🔁 Doubles des souvenirs d'événements »** : état, bouton d'arrêt d'urgence ON/OFF, barème (facteur ‰, exemplaires max), doubles créés et joueurs concernés par événement, simulation 1 semaine / 1 mois, contrôle d'intégrité. |
| API | `GET /api/admin/souvenirs` enrichi (barème, compteurs, simulations) ; `simulate` accepte `days`. |
| Tests | `test/souvenir-duplicates-93b.test.js` (7 tests) : décision appliquée une fois / ignorée si le panel a changé / jamais rejouée après OFF ; plafond 3 exemplaires ; seuil de probabilité chance × 0,05 ; exclusion par règle ; rien de rétroactif à l'activation ; F5, sauvegarde rejouée, deux onglets → aucun exemplaire de plus ; 3 doubles max par sauvegarde ; vue joueur (×N, provenance, inconnus masqués) ; vue admin. |

Fichiers : `server/souvenirInventory.js`, `server/monthlyEvents.js`, `server/index.js`, `public/js/main.js`,
`public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js`, `public/admin/index.html`, `public/admin/admin.js`,
`test/souvenir-duplicates-93b.test.js`, `test/monthly-events-discovery.test.js` (texte NL du double).

Ce qui n'a **pas** changé : chances des premières découvertes, prix, coffres, possessions historiques (aucune
rétro-attribution : le curseur ne voit que les blocs minés après l'activation), bonus #81, échanges (OFF).

### 3. Simulation d'accumulation (Noël sous la mine, 31 souvenirs, facteur 0,05, max 3)

Profils : occasionnel 100 blocs validés/j (profondeur 8), régulier 300 (25), assidu 800 (50), acharné 2 000 (80).
Valeurs : doubles moyens par joueur (part des joueurs ayant ≥ 1 double).

| Durée | Occasionnel | Régulier | Assidu | Acharné |
|---|---|---|---|---|
| 1 semaine | 0,4 (35 %) | 3,0 (95 %) | 10,0 (100 %) | 24,1 (100 %) |
| 1 mois | 3,7 (98 %) | 15,7 (100 %) | 35,4 (100 %) | 52,4 (100 %, plafond 62) |

Comparaison : max 2 → régulier 11,7 doubles/mois ; facteur 0,1 max 3 → 26,8. Le plafond par type borne
l'inventaire ; les doubles n'ajoutent aucun bonus, donc aucun effet sur le minage ou le classement.

### 4. SHA et procédure de test

- Branche `feature/93-souvenirs-doublons-echanges` (`f4a729c`) ; **develop `a6335db`** ; **déployé `a6335db`**.
- `npm test` : **1102/1102** sur develop `a6335db` et sur la release `a6335db`.
- Rejouer : `node --test test/souvenir-duplicates-93b.test.js test/souvenir-trades-93.test.js`.

### 5. Vérifications

- Copie de la base de production démarrée sur le port 3122 (release) : `/health` ok, version `1.0.0+a6335db`,
  décision appliquée, empreintes **identiques** (users, user_saves, season_rankings, seasons, leagues,
  player_click_tracking, monthly_event_finds, monthly_events, monthly_event_items, souvenir_effects) ; copie supprimée.
- Serveur de test sur copie (port 3123) avec un compte fictif ×3 : badge ×3, fiche avec provenance et doubles,
  carte admin, arrêt d'urgence OFF puis ON (ON sans confirmation → 409) ; Chromium 1280×900 et 390×844 sans erreur JS ; copie supprimée.
- Production : 2 domaines 200 + `1.0.0+a6335db`, journal propre (ligne de décision `applied`), `quick_check` ok,
  empreintes identiques à la sauvegarde pré-déploiement, réglages `duplicates_enabled=1`, `trades_enabled=0` ;
  page d'accueil chargée dans Chromium 1280 et 390 sans erreur JS.
- Non vérifié en production : l'apparition d'un vrai double (aléatoire, il faut miner) et la carte admin
  (secret admin non accessible aux sessions).

### 6. Déploiement

- SHA déployé **`a6335db`** (précédent `7fd28df`) par `scripts/deploy.sh` de la release ; sauvegarde vérifiée
  `dig-20261204-181828-pre-deploy-a6335db.sqlite`.
- Aucune génération IA en cours au moment du déploiement (dernier appel 12:04 UTC).
- **Arrêt sans redéploiement** : admin ✨ Micro-bonus → « ⛔ Arrêter les doubles (OFF) » (les exemplaires déjà obtenus restent).
- Retour arrière du code : `git -C /home/ubuntu/Dig reset --keep 7fd28df` + redémarrage ; les réglages ajoutés
  restent mais l'ancien code ignore le barème par défaut (aucun double tiré).

**Test fonctionnel à faire par le propriétaire (≈ 5 min)**
1. Jeu → Collection → « 🎄 Noël sous la mine » : un souvenir déjà trouvé n'affiche rien de nouveau tant qu'il est à ×1.
2. Miner normalement (un régulier obtient ≈ 3 doubles par semaine) : quand un double tombe, la fenêtre affiche
   « Double ! Tu en possèdes 2. Son bonus compte une seule fois. » ; la carte montre ×2 ; la fiche montre
   « Possédé ×2 · doubles disponibles ×1 », la provenance et la ligne 🔁 Doubles.
3. Le total « ✨ Bonus de tes souvenirs » ne change pas quand un double arrive.
4. Admin → ✨ Micro-bonus → carte « 🔁 Doubles des souvenirs » : état ACTIF, compteur noel_2026, simulation, contrôle
   d'intégrité ✅. Tester OFF puis ON (confirmation demandée).

### 7. Choix techniques faits seul

1. **Barème 0,05 / 3 exemplaires** : le propriétaire veut des 2ᵉ et 3ᵉ exemplaires sans chiffre imposé ; 0,05 était
   le facteur recommandé (A) ; le plafond 3 (au lieu de 2) suit « deuxième, troisième… exemplaire ». Modifiable dans le panel.
2. **Barème par défaut** plutôt qu'une règle par événement : les mois suivants (calendrier automatique) en profitent
   sans action ; un événement peut toujours être exclu ou réglé à part.
3. Le défaut s'applique aussi aux événements « test » (testeurs seulement) pour permettre la recette ; les bonus #81 restent réservés aux événements publics.
4. « Doubles disponibles » = N − 1 (comme demandé), même si une réservation d'échange existait (échanges OFF).

### 8. Décisions demandées au propriétaire

Aucune décision indispensable pour cette tranche. Restent ouvertes pour l'ouverture des échanges (chantier séparé) :
1. Conditions d'échange : compte ≥ 7 j, ≥ 500 blocs validés, 10 échanges / 24 h, propositions 48 h — **recommandation : garder**.
2. Souvenir exclusif échangeable avec un joueur absent pendant le mois — **recommandation : oui** (doubles authentiques seulement).
3. Barème 0,05 / 3 exemplaires : à ajuster après observation si souhaité (panel).

### 9. Reste à réaliser

1. Interface d'échange joueur (invitation au pseudo, choix du double, contre-proposition) + alertes anti-abus — Après lancement.
2. Filtres Collection « Possédés / Doubles » — Après lancement.
3. Ouverture des échanges : sur accord écrit du propriétaire après tests de sécurité.

## 09/11/2026 — Audit, schéma, V1 serveur derrière drapeaux OFF

### 1. État réel

**Déployé en production (SHA `dc8cf1e`, 09/11 00:28) — en attente de recette.** **Rien n'est activé** :
doubles OFF, échanges OFF, aucune règle de doubles enregistrée, aucun taux d'événement modifié,
aucun micro-bonus appliqué. Pour les joueurs, le jeu se comporte exactement comme avant.

Classement : **Après lancement** (aucun impact sur la bêta collègues du 09/11 ; rien à tester en jeu
tant que le propriétaire n'a pas tranché le barème).

### 2. Audit de l'existant

| Sujet | Constat |
|---|---|
| Schéma | `monthly_event_finds` (clé primaire joueur + événement + objet) : **un exemplaire par joueur et par type**, jamais supprimé (souvenir à vie, aussi après la fin ou un retour en brouillon). |
| Provenance des drops | Serveur uniquement, à la sauvegarde acceptée, sur les blocs **validés** (#38, bornés par la profondeur retenue #9/#25), tirage `crypto`, curseur par joueur/événement (rien de rétroactif), rafale > 2 000 blocs ignorée. |
| Saison vs événement | Les collections saisonnières (#39) vivent dans la sauvegarde cloud (`Collection.tryDrop` côté jeu + `collection_pity` côté serveur) : **hors périmètre** de ces doubles. Reliques et fragments : autres systèmes, non touchés. |
| Multi-session | Insertion `INSERT OR IGNORE` dans une transaction : deux onglets ou deux appareils ne peuvent pas créer deux découvertes. |
| Bonus (#81) | `server/souvenirBonus.js` modélise déjà la règle « un seul bonus par TYPE, quelle que soit la quantité » et un transfert ; rien n'est appliqué. |
| Données de production (lecture seule, 09/11) | 3 événements (Novembre actif, Noël planifié, un test terminé), **5 découvertes** au total, 3 curseurs. |
| Reset de test #75 / suppression de compte #90 | Les tables par joueur sont listées/archivées par nom de colonne `user_id` : les nouvelles tables utilisent `user_id` et sont ajoutées à l'état réinitialisable #75. |

### 3. Design V1 retenu (livré dans le code, OFF)

**Principe : la découverte n'est jamais déplacée.** `monthly_event_finds` reste inchangée et compte
pour un exemplaire ; les exemplaires supplémentaires sont des lignes à part. Aucune migration des
possessions existantes n'est nécessaire (rien n'est copié, rien n'est réécrit, rien ne peut être
dupliqué par une migration).

Nouvelles tables (ajout seul, idempotent, `server/souvenirInventory.js`) :

| Table | Rôle |
|---|---|
| `souvenir_copies` | Un exemplaire supplémentaire = une ligne : type (`événement/objet`), propriétaire actuel `user_id`, origine (`duplicate`), clé d'origine UNIQUE (`dup:<joueur>:<événement>:<objet>:<n>` → impossible de le créer deux fois), premier propriétaire, date de création (toujours pendant l'événement), date d'arrivée chez le propriétaire, réservation `trade_id`. |
| `souvenir_copy_log` | Historique de chaque exemplaire : création, réservation, libération, transfert, retour arrière admin. |
| `souvenir_inventory_versions` | Version d'inventaire par joueur (+1 à chaque changement). |
| `souvenir_settings` | `duplicates_enabled` = 0, `trades_enabled` = 0, durée d'une proposition 48 h, compte ≥ 7 jours, ≥ 500 blocs validés, 5 propositions en attente au plus, 10 échanges / 24 h au plus. |
| `souvenir_dup_rules` | Règle par événement (`*`) ou par objet : autorisé, facteur (0 à 1) appliqué à la chance de l'objet, exemplaires au plus par joueur (1 à 10). Table séparée : **ne modifie ni l'événement planifié ni ses révisions**. |
| `souvenir_trades` | Propositions d'échange : auteur, destinataire, exemplaire offert (réservé), type demandé, statut (`pending`, `completed`, `declined`, `cancelled`, `expired`, `countered`, `failed`, `rolled_back`), version, contre-proposition (`parent_id`), `request_id` unique par auteur. |
| `souvenir_admin_log` | Changements de réglages, de règles, retours arrière. |

Pour chaque type : quantité totale = découverte (0/1) + exemplaires supplémentaires ; réservée =
exemplaires bloqués par une proposition ; **échangeable = total − 1 − réservée** (le dernier exemplaire
ne part jamais) ; historique = journal ; version = version d'inventaire.

**Doubles** (`monthlyEvents.processSave`) : un objet déjà possédé n'est retiré que si le drapeau global
ET une règle autorisée existent. Chance par bloc = chance de l'objet × facteur ; au plus `maxCopies − 1`
doubles **créés** par joueur et par type (échanger ne permet pas de refarmer) ; au plus 3 doubles par
sauvegarde ; mêmes blocs validés, même curseur (aucun faux drop rétroactif). **Drapeau OFF : le code
passe exactement par les mêmes tirages qu'avant** (test : aucun appel supplémentaire au générateur).
Un type reçu par échange compte comme possédé : il n'est jamais « redécouvert ».

**Échanges** (1 exemplaire contre 1 exemplaire d'un **autre** type ; jamais contre pièces, gemmes ou
fragments ; aucune récompense de participation) :

1. A propose au pseudo de B : « mon double de X contre ton double de Y » → l'exemplaire X est **réservé**.
2. B accepte (transaction unique : revérifie statut, version, propriété, réservation, quantité ≥ 2 des
   deux côtés, limites, éligibilité ; échange les deux exemplaires) — ou refuse, ou **contre-propose**
   (« je te donne Y, mais contre Z ») — A peut annuler ; sans réponse : expiration à 48 h. Chaque
   clôture libère la réservation.
3. Double clic / rejeu / deux onglets : même `requestId` = même proposition ; une acceptation rejouée
   trouve l'échange conclu (409), rien n'est transféré deux fois ; version périmée → 409.
4. Auto-échange, même type, compte trop récent, minage insuffisant, suspension anti-bot active : refusés.
5. Admin : désactiver les échanges clôt aussitôt toutes les propositions et libère les exemplaires
   (rien n'est supprimé) ; **retour arrière** d'un échange conclu si les deux exemplaires sont toujours
   chez leurs receveurs ; **audit d'intégrité** (réservations orphelines, propositions sans réservation,
   créations au-delà du plafond) — doit toujours être vide.

**Souvenirs exclusifs après la fin du mois** : un exemplaire n'est créé que pendant l'événement ;
après, il ne peut que changer de main. Ma recommandation (comme celle du ticket) : **oui**, un joueur
absent en novembre peut recevoir par échange un authentique double acquis pendant l'événement (la date
de création est conservée et pourra être affichée).

**Bonus (#81)** : `souvenirInventory.quantities()` alimente `souvenirBonus.resolve()` : un bonus par
type, jamais multiplié par la quantité (testé) ; rien n'est appliqué.

### 4. Changements réalisés

- `server/souvenirInventory.js` (nouveau) : schéma, réglages, règles, inventaire, création de doubles,
  moteur d'échange, retour arrière, audit, simulation 10 000 profils.
- `server/monthlyEvents.js` : `init` crée les nouvelles tables ; `processSave` tire les doubles seulement
  si drapeau + règle ; `publicView` compte aussi les exemplaires reçus et ajoute `qty`/`tradeable`
  **uniquement au-delà de 1** (réponse identique pour tous les joueurs actuels).
- `server/index.js` : `GET /api/souvenirs/inventory` (lecture) ; `GET|POST /api/souvenirs/trades`,
  `POST /api/souvenirs/trades/:id/accept|decline|cancel|counter` (403 `trades_disabled` tant que OFF) ;
  admin `GET /api/admin/souvenirs`, `PUT /api/admin/souvenirs/settings` (activation = `confirm: true`),
  `PUT /api/admin/souvenirs/rules/:eventId/:itemId` (barème = `confirm: true`),
  `GET /api/admin/souvenirs/simulate/:eventId`, `POST /api/admin/souvenirs/trades/:id/rollback`.
- `server/testRuns.js` (#75) : nouvelles tables dans l'état du joueur ; `server/playerAdmin.js` (#90) : libellés.
- Jeu : badge `×N` sur la carte et « Possédé ×N · doublons ×(N−1) » dans la fiche (FR/EN/NL/ES),
  **jamais affiché à ×1** — donc invisible aujourd'hui.
- `test/souvenir-trades-93.test.js` (nouveau, 12 tests).

### 5. Simulation (10 000 joueurs, barème de Novembre, graine fixe)

Profils supposés (aucune donnée réelle suffisante : 3 joueurs en production) : occasionnel 50 %
(100 blocs/j, 10 j, profondeur 8), régulier 30 % (300/j, 20 j, prof. 25), assidu 15 % (800/j, 28 j,
prof. 50), acharné 5 % (2 000/j, 30 j, prof. 80). Valeurs : types distincts moyens / doubles moyens /
% ayant ≥ 1 double / % collection complète.

| Barème | Occasionnel | Régulier | Assidu | Acharné |
|---|---|---|---|---|
| Aucun double (actuel) | 16,5 / 0 / 0 % / 0 % | 29,3 / 0 / 0 % / 51 % | 30 / 0 / 0 % / 99,7 % | 30 / 0 / 0 % / 100 % |
| **A** facteur 0,05, max 2 | 16,5 / 0,8 / 56 % / 0 % | 29,3 / 7,5 / 100 % / 51 % | 30 / 19,6 / 100 % | 30 / 27,1 / 100 % |
| **B** facteur 0,1, max 3 | 16,5 / 1,7 / 80 % | 29,4 / 16,9 / 100 % | 30 / 43,6 / 100 % | 30 / 56,8 / 100 % |
| C facteur 0,2, max 3 | 16,5 / 3,3 / 96 % | 29,3 / 28,6 / 100 % | 30 / 53,6 | 30 / 59,6 |
| D facteur 0,1, max 5 | 16,6 / 1,6 / 81 % | 29,4 / 18,8 | 30 / 65,2 | 30 / 103,7 |

Lecture : avec les chances actuelles (0,03 % à 0,25 % par bloc), **les doubles abondent dès qu'un
joueur mine régulièrement** ; le plafond `maxCopies` est ce qui borne l'inventaire, bien plus que le
facteur. Les joueurs occasionnels (profondeur < 10) n'ont jamais les 7 épiques/légendaires et ne
complètent jamais : ce sont eux que l'échange aide. Les doubles ne changent pas la difficulté de
collection d'un joueur seul (types distincts identiques dans toutes les lignes).

### 6. Risques et limites

- **Comptes secondaires** : aucun système ne les détecte de façon fiable. Les garde-fous (compte ≥ 7 j,
  ≥ 500 blocs validés, pas de suspension, 10 échanges/24 h, 5 propositions en attente, objet contre
  objet uniquement) rendent le farm coûteux sans le rendre impossible. Comme aucune valeur économique
  ne circule, l'enjeu se limite à la collection (et au bonus #81 s'il est activé un jour).
- Pas encore d'**alertes** (échanges en boucle entre deux mêmes comptes) : à ajouter avec l'interface.
- Un reset de test #75 ou une suppression de compte #90 retire aussi les exemplaires reçus par ce
  compte (comptes de test seulement ; les échanges sont OFF).
- Interface d'échange joueur et écran admin dédié : **non faits** (API seulement, ci-dessous).

### 7. Choix techniques faits seul

1. Découverte jamais déplacée + exemplaires supplémentaires à part : aucune migration de données, et le
   « dernier exemplaire ne part jamais » est garanti par construction.
2. Règles de doubles dans une table séparée : l'événement planifié (Novembre, Noël) reste figé.
3. Plafond compté sur les doubles **créés** par le joueur (pas sur ceux possédés) : céder ne relance pas le farm.
4. Expiration traitée dans sa propre transaction ; une acceptation qui découvre un exemplaire disparu clôt
   l'échange (`failed`) sans rien transférer.
5. Visibilité des doubles d'un autre joueur : pas d'annuaire public dans cette V1 (la proposition se fait
   au pseudo, l'acceptation vérifie) — évite d'exposer les inventaires.

### 8. Décisions demandées au propriétaire

1. **Barème des doubles** (ne s'applique qu'à un événement choisi) — options : A (facteur 0,05, max 2 :
   un seul double échangeable par type), B (0,1, max 3), C/D plus généreux. **Recommandation : A**, tous
   objets y compris légendaires, d'abord sur **Noël** (pas sur Novembre en cours : ses joueurs
   n'auraient des doubles qu'à partir de l'activation).
2. **Conditions d'échange** : compte ≥ 7 jours, ≥ 500 blocs validés, 10 échanges/24 h, propositions
   valables 48 h. **Recommandation : garder ces valeurs** pour le lancement.
3. **Souvenir exclusif après la fin du mois** échangeable vers un joueur absent : **recommandation oui**
   (seulement des doubles authentiques créés pendant l'événement).
4. **Activation** : doubles puis échanges, séparément, après la bêta collègues. Rien n'est activé sans
   votre accord écrit.

### 9. Reste à réaliser (ordre proposé)

1. Écran admin « Souvenirs — doubles et échanges » (réglages, règles par événement/objet, simulation,
   journal, audit, retour arrière) — l'API existe.
2. Filtres joueur `À découvrir / Possédés / Doubles / Échangeables` (affichés seulement quand les doubles sont ON).
3. Interface d'échange joueur (invitation au pseudo, choix du double, contre-proposition, notifications après réussite).
4. Alertes anti-abus (paires récurrentes, comptes récents) et tableau de bord.
5. Activation sur un événement TEST, puis décision propriétaire.

### 10. SHA, tests et procédure de test

- Branche `feature/93-souvenirs-doublons-echanges` (commit `14d40de`) ; **develop `dc8cf1e`** (fusion) ;
  rapport intégré ensuite dans develop (sans nouveau déploiement).
- `npm test` : **1034/1034** sur la branche, sur develop et sur la release `dc8cf1e` (dont
  `test/souvenir-trades-93.test.js` 12/12 et les tests événements #56/#86, reset #75, joueurs #90).
- Rejouer : `DB_FILE=test-93.sqlite node --test test/souvenir-trades-93.test.js` (base temporaire hors `server/data/`).
- Simulation : `GET /api/admin/souvenirs/simulate/novembre_histoire_2026?factor=0.05&maxCopies=2` (admin, lecture seule).

### 11. Déploiement

- SHA déployé **`dc8cf1e`** (précédent `b8d8f77`) par `scripts/deploy.sh` de la release ;
  sauvegarde vérifiée `dig-20261109-002854-pre-deploy-dc8cf1e.sqlite`.
- Avant : copie de la base de production démarrée sur le port 3122 → `/health` ok, version `1.0.0+dc8cf1e`,
  empreintes (lignes + hachage des colonnes) **identiques** pour `users`, `user_saves`, `season_rankings`,
  `seasons`, `leagues`, `player_click_tracking`, `monthly_event_finds`, `monthly_events`, `monthly_event_items` ;
  7 tables ajoutées, réglages OFF ; copie supprimée.
- Après : les deux domaines 200 et `1.0.0+dc8cf1e`, journal sans erreur, `quick_check` ok, empreintes
  identiques à la sauvegarde ; jeu chargé dans Chromium 1280×900 et 390×844 sans erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep b8d8f77` + redémarrage ; les tables ajoutées
  (vides) peuvent rester, l'ancien code les ignore.
- Impact joueurs : aucun (aucune donnée réécrite ; affichage `×N` jamais visible à ×1).

**Test fonctionnel à faire par le propriétaire (≈ 1 min, facultatif)** : jeu → Collection →
« 🏛️ Novembre déterre l'Histoire » : identique à avant (pas de ×N, n / 30 inchangé). Le vrai test
viendra avec l'écran admin et l'activation sur un événement TEST, après vos décisions § 8.
