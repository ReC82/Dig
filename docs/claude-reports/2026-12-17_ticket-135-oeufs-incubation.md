# Ticket #135 — Œufs fossilisés, incubateur, incubation interactive et éclosion (premier incrément)

- Ticket : #135 « [BACKLOG][Vision long terme] Créatures anciennes, œufs fossilisés, incubation et combats » — https://github.com/ReC82/Dig/issues/135
- Session DIGORCH du 17/12/2026 (reprise après le GO du propriétaire du 17/12 11:48 et ses compléments 11:55, 12:34, 12:35, 12:40, 12:41).
- Session précédente (16/12) : rien fait volontairement (« NE PAS DÉVELOPPER MAINTENANT »), voir `2026-12-16_ticket-135-creatures-backlog.md` hors dépôt.

## Reprise du 17/12/2026 (soir) — décisions du propriétaire 16:27, 16:28, 17:12 et 17:17

### 1. État réel

**Déployé en production (SHA 8de77ec, 17/12/2026 22:07 Bruxelles) — en attente de recette ; drop réel OFF jusqu'à tes publications dans le panel.**

Rien ne change encore pour les joueurs : le drop réel reste **OFF** et la fiche Lithor est en **brouillon** (aucun œuf ne peut tomber avant que tu publies la fiche, ses visuels, l'édition et la probabilité dans le panel).

### 2. Résultat et changements réalisés

Priorité donnée à la découverte (16:27) : drop + Objets spéciaux + notification + catalogue admin, indépendamment de l'incubateur et du village.

- **Découverte ouverte à tous les inscrits** (plus réservée à `lody`) : nouveau réglage « public du drop » = `tous les inscrits` (défaut) ou `comptes du drapeau creatures`. Un joueur qui trouve un œuf voit l'onglet **🥚 Objets spéciaux** sans avant-première, **sans incubateur ni village** ; l'œuf affiche « Garde-le précieusement : l'incubation arrive bientôt ». L'incubation reste en avant-première séparée (drapeau `creatures`).
- **Palier de profondeur par édition** (16:28) : champ « Palier (m) » sur chaque édition (Édition fondatrice = **250 m**), indépendant de la rareté et de la probabilité (aucune formule rareté ↔ profondeur). Profondeur **validée par le serveur** (profondeur retenue du classement de la saison, remise à zéro à chaque saison). Seuil **inclus** : le bloc n° 250 compte, le 249 non (testé 249/250/251). Un joueur déjà au-delà au moment de l'activation n'obtient rien rétroactivement ; seuls ses blocs suivants comptent. Après un reset de saison, il faut redescendre sous 250 m… puis repasser 250 m.
- **Aucun œuf via l'Auto-Dig** (17:12) : un bloc n'est éligible que s'il est (a) compté comme bloc manuel **validé par le serveur** (anti-autoclic, cadence, anti-bot), (b) **achevé par un coup manuel** et (c) au-delà du palier. **Cas mixte** défini : un bloc touché à la main mais achevé par l'Auto-Dig (compté manuel au classement sous la règle `any_hit` #118) ne donne **jamais** d'œuf. Auto-Dig seul, connecté ou hors ligne : jamais. Ancien onglet sans le nouveau compteur : jamais (aucune attribution par défaut).
- **Édition fondatrice** mise à ta proposition : **20 = 10 minage / 4 classement / 3 VIP / 3 événement**, espèce **Lithor**, 250 m, en brouillon (remplacement unique de l'ancienne proposition 15/4/1, seulement parce qu'elle n'avait jamais été modifiée et qu'aucun œuf réel n'existait). Quotas, plafond, palier et probabilité restent réglables dans le panel.
- **Lithor** (espèce originale) : petit quadrupède minéral, cristaux d'ambre sur le dos, yeux lumineux, pattes robustes ; œuf = roche fossilisée aux fissures d'ambre. Nom, description FR/EN/NL/ES, rareté (provisoire : légendaire), stats, compétences, variantes et **consignes visuelles** (créature, œuf) dans le panel. Ambrelin (premier incrément) est masqué ; ses œufs de TEST restent.
- **Catalogue : brouillon puis publication explicite** : bouton « 📣 Publier la fiche » (GO + note + deux visuels appliqués, ou case « visuels provisoires validés »). Les joueurs ne voient que la **fiche publiée, figée** ; le brouillon peut évoluer sans rien changer en jeu. Une édition ne peut passer `active` (GO + note) que si la fiche de son espèce est publiée ; le drop ne s'active (GO + note) qu'avec une édition active, un quota minage, une probabilité > 0 et une fiche publiée.
- **Atelier IA via l'API existante** (🎨 Atelier d'icônes) : nouvelle famille « Créatures et œufs » (`creature:lithor`, `creature:lithor/oeuf`). **Une image par clic**, aucune génération automatique ; aperçu, « Refaire », validation manuelle, coût estimé et dépensé affichés, plafond de dépense de ⚙ Config → Budget IA. Ordre imposé : la **créature d'abord** ; l'œuf est refusé **avant toute dépense** tant que l'image de la créature n'est pas validée/appliquée, puis l'image validée de la créature est envoyée comme **référence visuelle** de l'œuf. « Appliquer » écrit dans le brouillon de la fiche seulement. La carte 🥚 du panel montre les deux visuels, leurs coûts et un bouton « 🎨 Ouvrir dans l'atelier » (et retour). **Aucune image n'a été générée par cette session** (aucune dépense).
- **Notification** : à la sauvegarde qui trouve l'œuf, toast + **fenêtre de découverte** (« Œuf fossilisé découvert ! », édition, n° x / 20, date, où le retrouver) ; si elle est manquée (F5, autre appareil), elle s'affiche au chargement suivant, **une seule fois** (acquittement serveur).
- **Identité / provenance / #141** : inchangées et enrichies (profondeur validée, palier, blocs éligibles, saison dans la provenance de l'œuf) ; numéro et UUID permanents, attribution atomique du dernier exemplaire (testée : le 2e joueur n'obtient rien, la réserve classement reste intacte), réserves classement/VIP/événement intouchables, pas de rétro-drop (curseur remis à zéro à chaque activation du drop).
- **Expéditions (17:17)** : rien codé (pas de GO) ; le modèle reste extensible (espèces/éditions en catalogue, provenance JSON par canal) — noté pour un incrément futur.

Fichiers : `server/creatures.js`, `server/creatureRoutes.js` (POST `/api/creatures/seen`, POST `/api/admin/creatures/species/:id/publish`), `server/iconStudio.js` (famille `creature`), `server/index.js`, `public/js/main.js`, `public/js/gameState.js`, `public/js/save.js` (compteur `handFinalBlocks` de saison), `public/js/creatures.js`, `public/css/creatures.css`, `public/admin/creatures-admin.js`, `public/admin/admin.js`, `public/admin/index.html`, `test/creatures-135.test.js` (13 tests).

Schéma : **colonnes ajoutées seulement** (`creature_species` : `egg_image`, `briefs`, `catalog_status`, `published`, `published_at`, `published_by` ; `creature_editions.min_depth` ; `creature_cursors` : `last_hand`, `last_depth`, `season_id`, `epoch` ; `creature_eggs.seen_at`) + nouvelle espèce `lithor`. Aucune table existante recréée, aucune donnée joueur touchée.

### 3. SHA, branche et procédure de test

- Branche `feature/135-oeufs-incubation`, commit `6e661a1` ; `develop` : `8de77ec (fusion --no-ff)`.
- `npm test` → `test/creatures-135.test.js` : règle des blocs éligibles (249/250/251, coup final manuel, Auto-Dig, bloc mixte, ancien client, compteur revenu en arrière) ; drop OFF par défaut, publications GO (fiche, édition, drop), tous les inscrits / avant-première, joueur déjà au-delà sans rétro-drop, reset de saison, rafale, nouvelle époque, dernier exemplaire atomique, vue « découverte seule » sans incubateur, fenêtre vue une fois ; catalogue figé à la publication ; atelier (transport factice, aucun appel payant) : œuf refusé avant la créature, une génération à la fois, référence = créature validée, application au brouillon seulement.

### 4. Vérifications effectuées

- `npm test` sans fichier de clé IA (`HOME=$(mktemp -d)`) : branche 13/13 pour le fichier du ticket ; `develop` fusionné **1572/1572** ; release au SHA exact `8de77ec` **1572/1572** (aucun nouveau passage).
- Premier passage complet : 2 échecs dans des tests d'autres tickets (#74, #118) qui vérifient le texte exact de l'appel `handleBlockDestroyed` du clic ; corrigé en laissant cet appel inchangé (le compteur est incrémenté juste après) — mêmes règles, tests repassés.
- Copie de la base de production démarrée avec la release (port 3122) : `/health` ok, version `8de77ec`, migration appliquée (fondatrice → Lithor 20 = 10/4/3/3, palier 250, brouillon ; Ambrelin masqué ; drop OFF), empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques**, `quick_check` ok ; copie supprimée.
- Navigateur headless sur la production (390×844 et 1280×900) : module chargé, compteur `handFinalBlocks` présent, aucune erreur JavaScript.
- Non vérifié : carte 🥚 du panel dans un vrai navigateur connecté admin (contrôlée par les tests de syntaxe/HTTP seulement), génération réelle d'image (aucune dépense sans ton clic), drop réel (OFF).
- Données joueurs : aucune modification (colonnes ajoutées seulement ; aucune donnée réécrite hors édition/espèce de brouillon sans œuf réel).

### 5. Déploiement

- **SHA déployé : `8de77ec`** (17/12 22:07, `scripts/deploy.sh` de la release ; `2b7beb3` → `8de77ec`, `npm ci` inutile, lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261217-220724-pre-deploy-8de77ec.sqlite`.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+8de77ec` ; journal sans erreur ; `quick_check` ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement ; 0 œuf réel.
- GitHub Actions : `develop` `8de77ec` → success (https://github.com/ReC82/Dig/actions/runs/50155274112) ; `main` `8de77ec` → en cours à la rédaction (https://github.com/ReC82/Dig/actions/runs/50157858871).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 2b7beb3` + `sudo systemctl restart dig` (colonnes ajoutées seulement) ; ou simplement ne rien publier (drop OFF).
- Changelog joueur : **aucune entrée** (rien de visible : drop OFF, fiche en brouillon) — ligne `Changelog-joueur: aucun (…)` dans le commit. Bientôt : l'annonce `oeufs-creatures` reste en place (chantier en cours, rien d'actif) ; elle sera livrée (`replacesSoon`) à l'activation du drop.

### 6. Test fonctionnel à faire par le propriétaire (≈ 10 min)

1. Panel → 🎅 Monuments → **🥚 Œufs fossilisés et créatures** : bandeau « drop réel : OFF ». Espèce **Lithor** sélectionnée, fiche « BROUILLON ». Relis/ajuste nom, description, rareté, `briefs` → « Enregistrer l'espèce (brouillon) ».
2. **Visuels** : « 🎨 Ouvrir dans l'atelier » sur *Créature* → « Générer une image » (coût affiché avant) → Refaire si besoin → valider 🔒 → « Appliquer ». Puis *Œuf fossilisé* (refusé tant que la créature n'est pas validée ; ensuite la créature sert de référence). Attendu : une image par clic, aucune autre génération.
3. « 📣 Publier la fiche » (GO + note). Édition fondatrice : vérifie plafond 20, quotas 10/4/3/3, **Palier 250**, statut `active` + GO/note → Enregistrer.
4. Drop : probabilité (par million de blocs éligibles), public « tous les inscrits », GO + note → Enregistrer. *(Je ne l'ai pas fait : c'est ta validation.)*
5. Attendu ensuite en jeu (compte joueur ordinaire, > 250 m, clics à la main) : rien au premier enregistrement (pas de rétro-drop) ; à la découverte : fenêtre « Œuf fossilisé découvert ! » + onglet Collection → 🎒 Inventaire → 🥚 Objets spéciaux, même sans incubateur. Auto-Dig seul : jamais d'œuf.

Classement : **Après lancement** (nouvelle mécanique, ne bloque pas le MVP).

### 7. Choix techniques faits seul

- « Coup final manuel » = compteur de saison envoyé par le jeu (`handFinalBlocks`), **toujours borné par les blocs manuels validés du serveur** : impossible de dépasser ce que l'anti-autoclic accepte ; un bloc 100 % Auto-Dig n'est jamais un bloc manuel validé. Limite : un tricheur pourrait déclarer ses blocs mixtes comme finis à la main (chacun exige quand même un clic validé) — risque jugé faible.
- Blocs au-delà du palier = profondeurs [avant, après[ entre deux sauvegardes (la profondeur suit le bloc en cours) ; borne haute prudente quand Auto-Dig et clics se mélangent dans la même sauvegarde.
- Publication exigeant deux visuels **ou** une case explicite « visuels provisoires validés » : ta règle « aucun drop avant validation du catalogue/visuels » est tenue sans forcer une dépense.
- Fiche publiée **figée** (instantané) : modifier le brouillon ou appliquer une image ne change rien en jeu avant une nouvelle publication.
- Probabilité gardée au niveau du drop (une édition qui tombe à la fois) ; le palier est par édition — des paliers suivants = de nouvelles éditions (à proposer, non imposées).

### 8. Décisions demandées au propriétaire

1. **Probabilité** du drop (par bloc éligible : manuel, fini à la main, ≥ 250 m). Recommandation : viser l'épuisement des 10 œufs minage en 4 à 8 semaines ; donne la durée cible et je calcule la valeur sur les chiffres réels de blocs ≥ 250 m.
2. **Visuels** : génère Lithor puis l'œuf dans l'atelier (une image par clic) — ou publie avec « visuels provisoires validés » (œuf CSS + 🦎).
3. **Œufs max par joueur et par édition** : 1 (actuel, recommandé pour 10 œufs minage) ou plus ?
4. **Rareté** de Lithor : légendaire provisoire — à confirmer (aucun effet sur la profondeur ni la probabilité).
5. Paramètres d'incubation et recette de l'incubateur (question précédente, toujours ouverte, ne bloque pas la découverte).

### 9. Reste à réaliser

- Tes publications (fiche, visuels, édition, drop) puis activation réelle ; incubation publique (incrément séparé).
- Canaux classement / événement / VIP (réserves 4/3/3 prêtes, rien de branché), paliers ultérieurs, expéditions (vision 17:17, pas de GO).

---

## Premier incrément (17/12 après-midi)

## 1. État réel

**Déployé en production (SHA a2fcd33, 17/12/2026 17:07 Bruxelles) — en avant-première privée du compte propriétaire, en attente de recette ; drop réel OFF en attente d'arbitrage.**

Rien n'est visible pour les joueurs : le drapeau `creatures` est en **avant-première privée** (compte propriétaire `lody`, ID 1, décision appliquée une seule fois au démarrage) et le **drop réel est OFF** (verrou « GO » + note, en attente de l'arbitrage du plafond et de la probabilité). L'incubateur du village reste « Bientôt » pour tous les autres comptes.

## 2. Résultat et changements réalisés

Ce qui est fait (périmètre exact du GO du 17/12) :

- **Œuf fossilisé (ambre)** trouvé par le **minage validé par le serveur** (blocs manuels validés, comme les blocs festifs #103) : tirage serveur à chaque sauvegarde acceptée, curseur posé au premier passage (**aucune rétro-attribution**), rafales > 500 blocs ignorées, vérification anti-bot en cours = aucun œuf, 1 œuf max par joueur et par édition (réglable). **Drop réel OFF par défaut** : l'activer exige « GO » + une note, une édition `active` avec un quota minage et une probabilité > 0.
- **Éditions limitées multi-canaux** (anticipation des commentaires 12:40 et 12:41) : une édition = une espèce + un **plafond global unique** + des **sous-quotas par canal** (`mining`, `ranking`, `event`, `vip`, `admin`). Somme des quotas ≤ plafond ; un canal épuisé n'emprunte jamais aux autres (les réserves classement/VIP/événement sont inaccessibles au minage) ; jamais sous ce qui est déjà émis. Émission **atomique** (mise à jour conditionnelle `issued < quota` + contrôle du plafond dans la même transaction) et **idempotente** (`mintKey`, ex. « ranking:saison:12:rang:1 »). Seul le canal minage est branché ; aucune attribution classement/VIP/événement n'est codée (pas de GO).
- Édition initiale **« Édition fondatrice »** en **brouillon** : espèce Ambrelin, plafond 20 = 15 minage / 4 classement / 1 événement / 0 VIP (exemple non validé du propriétaire, réglable).
- **Identité stable, prête pour d'éventuels NFT facultatifs (#141)** : UUID, édition, numéro de série unique conservé de l'œuf à la créature, propriétaire d'origine, canal et provenance (saison, blocs…). Données immuables protégées par des triggers SQLite (espèce, sexe, stats de naissance, compétences, numéro…) ; données dynamiques séparées (niveau, XP, stamina, surnom). Aucun œuf ni aucune créature réels ne peuvent être supprimés. Aucune blockchain, aucun wallet, aucun mint.
- **Incubateur** = bâtiment de Mon village (#136), déjà au catalogue (3×3, 1 max, recette réglable dans le panel du village : matériaux/pièces/gemmes/fragments) ; il ne devient constructible **que si les créatures sont publiques pour le compte** (porte serveur) ; capacité 1 œuf, réutilisable. Son texte « Bientôt. » est remplacé une fois (seulement s'il n'a jamais été modifié dans le panel).
- **Incubation interactive calculée par le serveur, hors ligne** (décisions 12:34 et 12:35) : réserve de **charbon** (pris dans l'inventaire réel #132) consommée selon le temps réellement chauffé ; **caresse** horodatée au moins toutes les 48 h, sinon **ralenti** à 50 % (ou **pause**, réglable) ; sans charbon l'œuf a froid et attend ; **aucune perte d'œuf** pour absence ; durée **7 jours** proposée ; tous les paramètres sont réglables et **figés dans chaque incubation** au démarrage (un réglage changé ensuite ne modifie pas un œuf en cours).
- **Éclosion idempotente** : une seule créature par œuf (contrainte unique + mise à jour conditionnelle), même clé = même résultat, autre clé = « déjà éclos ». Tirage **serveur** dans le pool validé de l'espèce (jamais d'appel IA) : **sexe équilibré par espèce** (le sexe le moins représenté, tirage seulement en cas d'égalité — vrai aussi pour de petites populations), stats PV/attaque/défense/bouclier/vitesse avec ±10 % de variance, 1 compétence active (coût, recharge) + 1 passive, variante (normale 95 / dorée 5), niveau 1, stamina 100/100. Reproduction, combats, expéditions, échanges de créatures, VIP et NFT : **non activés**.
- **Inventaire #132** : deux onglets de plus dans Collection → 🎒 Inventaire, seulement si le serveur ouvre les créatures au compte : **🥚 Objets spéciaux** (œufs non empilables, numéro, édition, date ; incubation : état chaud/froid/ralenti/pause/prêt, %, charbon et autonomie, dernière caresse, échéance, estimation ; boutons Ajouter du charbon, Caresser, Faire éclore) et **🦎 Créatures** (fiche : nom, numéro, sexe, niveau, stamina, stats, compétences, variante, date d'éclosion). Mobile portrait d'abord, grille sur PC. FR/EN/NL/ES.
- **Visuels sans dépense** : œuf d'ambre dessiné en CSS avec réactions progressives (lueur au chaud, teinte froide, fissures à 50 % et 85 %, frémissement à la caresse, balancement quand il est prêt ; désactivées si « réduire les animations ») ; portrait provisoire de la créature = pictogramme 🦎 sur fond low poly CSS. Aucune image IA.
- **Notifications** : découverte d'un œuf (annonce + inventaire rechargé, à la sauvegarde) et éclosion (annonce).
- **Panel admin** : rubrique 🎅 Monuments → carte **🥚 Œufs fossilisés et créatures** : réglages d'incubation, drop réel (GO + note), éditions et quotas par canal (émis/quota, éclos), espèces (JSON contrôlé par le serveur), **œuf de TEST** pour un compte en bac à sable (+ charbon de test), dernières actions, journal en ajout seul. Le drapeau `creatures` apparaît dans 🧪 Avant-premières.
- **Recette isolée** (« données synthétiques sans consommer le quota réel ») : en privé/pilote, tout est en bac à sable : œufs SYNTHÉTIQUES numérotés à part, incubateur de test sans bâtiment, charbon du stock de TEST, **horloge accélérée ×24** (7 jours ≈ 7 h, caresse toutes les 2 h réelles ; réglable), jamais de lecture/écriture de la sauvegarde, de la monnaie, de l'inventaire réel ni des compteurs réels ; réinitialisation par le bouton du bac à sable (#131).

Fichiers : `server/creatures.js` (nouveau), `server/creatureRoutes.js` (nouveau), `server/index.js` (init, décision, tirage à la sauvegarde, routes), `server/previews.js` (drapeau `creatures`), `server/village.js` (porte par type de bâtiment), `public/js/creatures.js` (nouveau), `public/css/creatures.css` (nouveau), `public/js/monuments.js` (onglets), `public/js/main.js` (annonce), `public/index.html`, `public/admin/creatures-admin.js` (nouveau), `public/admin/index.html`, `public/admin/admin.js`, `test/creatures-135.test.js` (nouveau, 10 tests).

Nouvelles tables (ajout seul, idempotent) : `creature_settings`, `creature_species`, `creature_editions`, `creature_edition_channels`, `creature_eggs`, `creature_incubations`, `creatures`, `creature_ops` (journal en ajout seul), `creature_cursors`, `creature_audit` (ajout seul). Aucune table existante modifiée.

## 3. SHA, branche et procédure de test

- Branche : `feature/135-oeufs-incubation` (commits `eaaf28e` serveur, `248bd50` interface).
- `develop` : ``a2fcd33` (fusion `--no-ff` de la branche), rapport intégré ensuite (commit de rapport seul, sans redéploiement)`.
- Tests : `npm test` (dont `test/creatures-135.test.js`) :
  - calcul pur de l'incubation (chauffe, froid, caresse expirée ralenti/pause, arrêt à 100 %, horloge accélérée) ;
  - éditions : plafond, quotas par canal, réserve classement intacte quand le minage est épuisé, dernier œuf, clé d'attribution idempotente, quotas jamais sous l'émis, identité immuable, aucune suppression ;
  - drop : OFF par défaut, verrou GO, curseur sans rétro-drop, 1 par joueur et par édition, rafales ignorées ;
  - incubation réelle : porte de l'incubateur du village, charbon débité de l'inventaire réel (journal), clé rejouée sans second débit, réserve bornée, absence longue sans perte, éclosion idempotente, incubateur réutilisable ;
  - sexe équilibré (alternance stricte même avec un tirage biaisé) ;
  - bac à sable : œuf synthétique réservé aux comptes listés, quota réel intact, inventaire réel jamais débité, reset isolé ;
  - HTTP réel : 401/404, 9 éclosions concurrentes (6 clés différentes + 3 identiques) → **une seule créature** ; panel ;
  - textes FR/EN/NL/ES complets, branchements interface/panel.

## 4. Vérifications effectuées

- `npm test` complet sur la branche : 1532/1532 ; sur `develop` fusionné, sans fichier de clé IA (`HOME=$(mktemp -d)`) : 1533/1533 ; sur le SHA exact de la release : 1533/1533 (aucun nouveau passage nécessaire).
- Essai navigateur (Chromium headless, serveur de test port 3135, base de test supprimée ensuite) en 390×844 et 1280×900 : onglets « Objets spéciaux » / « Créatures », œuf en incubation (ralenti, charbon, caresse en retard), créature éclose ; aucune erreur JavaScript.
- Non vérifié : test humain en jeu (à faire par le propriétaire), drop réel (OFF), incubateur réel construit en production (créatures non publiques).
- Impact sur les données des joueurs : **aucun**. Tables ajoutées vides ; seule écriture au démarrage : la décision « avant-première privée pour le compte 1 » (une ligne `preview_features` + journal) et le texte de l'incubateur du catalogue du village s'il n'a jamais été modifié.

## 5. Déploiement

- **SHA déployé : `a2fcd33`** (17/12 17:07, `scripts/deploy.sh` de la release ; `3209ada` → `a2fcd33`, 5 commits, `npm ci` inutile : lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261217-170714-pre-deploy-a2fcd33.sqlite`.
- Avant : copie de la base de production démarrée avec la release (port 3122) : `/health` ok, version `a2fcd33`, décision appliquée une fois (`creatures` → privé `[1]`), empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après démarrage, `quick_check` ok ; copie supprimée.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+a2fcd33` ; `journalctl -u dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement ; 0 œuf réel ; navigateur headless sur la production (390×844 et 1280×900) sans erreur JavaScript, onglets invisibles pour un invité.
- GitHub Actions : `develop` `a2fcd33` → success (https://github.com/ReC82/Dig/actions/runs/50094278421).
- Retour arrière immédiat possible : `git -C /home/ubuntu/Dig reset --keep 3209ada` + `sudo systemctl restart dig` (aucune migration destructive : tables ajoutées seulement ; on peut aussi simplement repasser le drapeau `creatures` à OFF dans 🧪 Avant-premières).

## 6. Test fonctionnel à faire par le propriétaire (≈ 10 min, téléphone en portrait)

1. Panel admin → 🎅 Monuments → carte **🥚 Œufs fossilisés et créatures** : le bandeau indique « Drapeau creatures : PRIVATE (privé : #1) · drop réel : OFF ».
2. Section « Recette : œuf de TEST » : compte `lody`, charbon 200 → **🥚 Donner un œuf de test** (refaire une 2e fois pour avoir deux œufs).
3. Dans le jeu (Ctrl+F5 / rechargement), Collection → 🎒 Inventaire → **🥚 Objets spéciaux** : bandeau « Avant-première… ×24 », l'œuf « n° 1 (TEST) ».
4. **🪺 Mettre en incubation** → état « 🥶 Froid : ajoute du charbon ». **🔥 Ajouter** (72) → « 🔥 Au chaud », la jauge avance (7 jours de jeu ≈ 7 h réelles à ×24). **🤲 Caresser** → l'œuf frémit.
5. Revenir plus tard (ou régler l'horloge du bac à sable plus haut, par ex. ×1000, AVANT de mettre un nouvel œuf en incubation) : sans caresse depuis 2 h réelles → « 😴 Ralenti » ; sans charbon → « 🥶 Froid » ; l'œuf ne disparaît jamais.
6. À 100 % : **🐣 Faire éclore** → annonce, onglet **🦎 Créatures** : Ambrelin n° 1 (TEST), ♂ ou ♀, niveau 1, stamina 100/100 ; « Statistiques · Compétences » s'ouvre. Le 2e œuf peut alors entrer dans l'incubateur (réutilisable) ; sa créature aura l'autre sexe.
7. Attendu aussi : rien n'a changé dans ta vraie partie (pièces, inventaire, classement) ; les autres joueurs ne voient aucun onglet ; dans 🏡 Village, l'incubateur reste « Bientôt » pour eux.
8. Remise à zéro de la recette : 🧪 Avant-premières → `creatures` → réinitialiser le bac à sable de `lody`.

Classement : **Après lancement** (nouvelle mécanique, aucun blocage du MVP).

## 7. Choix techniques faits seul

- **Pas d'ouverture publique maintenant** : sans drop réel (bloqué par l'arbitrage), ouvrir les onglets à tous montrerait des onglets vides et permettrait de construire un incubateur payant inutile. Les briques sont donc déployées et activées **en avant-première privée** (recette isolée demandée), conformément à #139 (« ne pas outrepasser les barèmes non arbitrés »).
- **Une édition = une espèce** pour ce premier incrément (population limitée « par espèce/édition ») ; l'espèce est révélée à l'éclosion (l'œuf montre « ? »). Plusieurs espèces par édition restent possibles plus tard.
- **Sexe** : le moins représenté de l'espèce (par portée réelle/test), tirage 50/50 seulement en cas d'égalité → équilibre strict même pour 20 exemplaires.
- **Charbon** consommé par heure **réellement chauffée** (pas pendant une pause) ; ralenti = le charbon brûle au rythme normal mais l'œuf avance à 50 % (incite à caresser sans jamais punir définitivement).
- **Calcul paresseux** : la lecture ne modifie rien ; l'état n'est écrit qu'aux actions (charbon, caresse, éclosion) → aucune tâche de fond, aucune dérive.
- **Paramètres figés par incubation** : un changement du panel n'altère jamais un œuf déjà en cours.
- **Horloge accélérée** réservée au bac à sable (×24 par défaut) pour que la recette d'une incubation de 7 jours tienne dans une journée.
- **Main de jeu (#35)** non exigée pour ces actions : elles ne touchent ni la sauvegarde ni la monnaie (charbon de l'inventaire serveur seulement) ; l'idempotence par clé de requête protège des doubles envois multi-appareils.
- Probabilité exprimée **par million** de blocs manuels validés (rareté extrême) ; 1 œuf max par joueur et par édition par défaut (évite qu'un seul joueur rafle une édition de 15).

## 8. Décisions demandées au propriétaire

1. **Plafond définitif de l'Édition fondatrice et répartition** (proposé : 20 = 15 minage / 4 classement / 1 événement / 0 VIP, ou 20 = 12 / 4 / 3 VIP / 1). Recommandation : 20 = 15 / 4 / 1 tant que le VIP (#130) n'est pas décidé.
2. **Probabilité du drop** (par bloc manuel validé). Repère : avec ~N blocs manuels validés par jour sur tout le serveur, p = 15 / (N × jours voulus). Recommandation : viser l'épuisement des 15 œufs minage en 4 à 8 semaines ; je peux calculer la valeur exacte sur les chiffres réels si tu me donnes la durée cible.
3. **Ouverture** : ouvrir onglets + incubateur à tous **en même temps que le drop réel** (recommandé) ou dès maintenant (onglets vides, incubateur constructible sans œuf possible) ?
4. **Paramètres d'incubation** à valider : 7 jours, 1 charbon/heure (168 au total), réserve 72, caresse toutes les 48 h, ralenti 50 % (ou pause) ; recette de l'incubateur actuelle 12 000 pièces + 2 fragments + 10 quartz + 10 obsidienne.
5. **Visuels** : garder l'œuf CSS + pictogramme provisoire, ou GO pour 2 images IA (œuf, Ambrelin) via l'atelier, une à la fois (aucune dépense sans GO).

## 9. Reste à réaliser (incréments suivants, sur GO)

- Activation du drop réel après tes arbitrages (1–2) ; ouverture publique (3).
- Attribution par classement saisonnier (canal `ranking`, provenance saison/ligue/rang), événement, VIP (#130) — modèle prêt, rien de branché.
- Niveaux/XP, stamina consommée (expéditions, nourriture), reproduction secrète, combats PvP créatures, échanges, NFT facultatifs (#141).
- Raccourci depuis l'incubateur de la carte du village vers l'onglet Objets spéciaux (aujourd'hui : via l'inventaire).
