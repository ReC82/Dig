# Ticket #168 — Œuf de Noël « Givrelutin » offert, incubation, expéditions hivernales

Session DIGORCH du 25/12/2026 · branche `feature/168-givrelutin-noel` · GO du propriétaire du 25/12/2026 (création, tests,
mise en service publique) + correction du 25/12 10:03 : **un œuf à incuber, jamais le Digling directement**.

## Résultat

- **Version servie** : `1.0.0+1e7654a` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- **Mise en service et activation réelles** : 25/12/2026 **12:18:37 Bruxelles** (11:18:37 UTC). Les décisions
  `issue168-holiday-egg-2026-12-25` et `issue168-givre-expeditions-2026-12-25` ont été appliquées une fois au démarrage.
- **Fenêtre du cadeau** : du 25/12/2026 00:00 (inclus) au 01/01/2027 00:00 (exclu), heure de Bruxelles.
  En UTC : `2026-12-24T23:00Z` → `2026-12-31T23:00Z`.
- **Comptes au moment de l'activation** :
  - 8 comptes inscrits ;
  - **1 compte éligible avec une preuve rétroactive** (sauvegarde et journal serveur du 25/12 avant le déploiement) ;
  - **1 œuf distribué** : n° 1 de l'Édition Noël 2026, déclencheur `retro`, état « stocké » ;
  - aucun autre compte n'avait de trace d'activité dans la fenêtre, donc aucun autre œuf rétroactif.
- **Comptes suivants** : chaque compte inscrit reçoit son œuf à sa prochaine activité authentifiée pendant la fenêtre
  (inscription, connexion, reprise de session `/api/me`, sauvegarde, écran Diglings). Il n'a pas besoin de se reconnecter.
- **Ressources hivernales en circulation** : 0. Il faut d'abord faire éclore le Givrelutin (48 h minimum), ce qui place
  les premières expéditions possibles au 27/12 au plus tôt.

## Ce qui est livré

### Œuf de Noël
- **Espèce `givrelutin`** :
  - noms : Givrelutin (FR, NL), Frostkin (EN), Escarchín (ES) ;
  - type 💎 Cristal, rareté épique ;
  - deux visuels IA : Digling et œuf ;
  - variantes normal 95 % / étoilée 5 %.
- **Édition `noel_2026` « Édition Noël 2026 »** :
  - canal `event` seulement, avec sa propre numérotation ;
  - aucun plafond de population ;
  - absente du minage, des tables de récompenses et de la boutique.
- **Attribution par le serveur** :
  - `creatures.processHoliday()` est appelé à l'inscription, à la connexion, à la reprise de session, à la sauvegarde et
    sur l'écran Diglings ;
  - l'émission est atomique grâce à la clé unique `holiday2026:<id>` (index unique `mint_key`) ;
  - aucun invité ne reçoit d'œuf ;
  - le changement de saison ne remet rien à zéro, et rien n'est redistribué en 2027 : la fenêtre est datée, pas
    récurrente.
- **Rétroactif** : `creatures.reconcileHoliday()` s'exécute au démarrage. Il n'attribue un œuf qu'à un compte avec une
  preuve serveur dans la fenêtre : `user_saves.saved_at`, `user_events` ou `daily_login_claims`. Il n'y a jamais
  d'attribution globale.
- **Incubation** : elle passe entièrement par l'incubateur universel #157.
  - 48 h, carburant 1/h, réserve de 24 h, soin toutes les 24 h, pause si le soin expire ;
  - les paramètres sont gelés au placement, comme pour toutes les espèces ;
  - les durées des autres espèces ne changent pas, et il n'existe pas de durée de test accélérée.
- **Éclosion** : le numéro public est attribué à l'éclosion (#163). L'espèce reste secrète avant (silhouette au
  bestiaire, aucune fuite dans l'API). La source au bestiaire est datée : « Cadeau de Noël 2026 · du 25 au 31 décembre ».
- **Après le 31/12** : l'œuf, l'incubation, le Digling et les expéditions restent acquis et utilisables.

### Fenêtre festive (#163)
- Elle comporte :
  - le titre « 🎄 Joyeux Noël ! / Ton cadeau de Noël ! » ;
  - le grand visuel de l'œuf, avec une animation et de la neige en CSS ;
  - l'édition et le numéro ;
  - le message Noël + belle année 2027 ;
  - le Digling présenté comme « un mystère jusqu'à l'éclosion » ;
  - les boutons « Génial ! » et « 🎒 Voir mon œuf ».
- Elle se ferme uniquement de façon volontaire : les taps de minage immédiats sont ignorés.
- Elle n'est montrée qu'une fois (acquittement `seen_at`), mais reste due si elle est interrompue.
- Un toast 🎄 s'affiche à la découverte pendant le jeu.
- Langues : FR/EN/NL/ES. Le fichier client des Diglings n'a pas d'italien, donc pas d'IT.

### Objets spéciaux
- La carte « Œuf de Noël » a un liseré festif et la ligne « 🎁 Offert du 25 décembre au 31 décembre · 1 par compte ».
- La mise en incubation est celle de l'incubateur #157.

### Expéditions hivernales (talent exclusif)
- Elles utilisent le moteur #158 dans une portée distincte `givre`, réservée aux Givrelutin éclos. Restent inchangés :
  - zones normales et autres Diglings : fermés ;
  - recette Opalisse.
- Deux destinations illustrées par IA :
  - 🧊 Grotte du givre → **Glace antique** ;
  - 🌟 Clairière des étoiles → **Éclat d'étoile de Noël**.
- Les deux ressources ont leur icône IA. Elles vont dans l'inventaire permanent, sans recette. Elles sont refusées
  partout ailleurs (code `exclusive_item`) : vente, achat, échange, conversion, minage, boutique, tables de récompenses,
  runes, bombes, monuments.

### Panel (⚙ Diglings)
- Un encadré « 🎄 Œuf de Noël 2026 » contient :
  - l'interrupteur d'urgence du cadeau ;
  - le début et la fin de la fenêtre ;
  - les statistiques : œufs, rétroactifs, en incubation, éclos, inscrits.
- Un second encadré règle les expéditions hivernales : ON/OFF, durée, coût ⚡, régénération, sorties par jour.
- Un OFF arrête les nouvelles attributions ou les nouveaux départs, sans retirer les œufs, Diglings ou ressources acquis.
  Les décisions ne sont jamais rejouées après un réglage fait dans le panel.

### Barèmes choisis (réversibles, réglables dans le panel ; politique #139)

| Réglage | Valeur | Raison | Où changer |
|---|---|---|---|
| Incubation | 48 h, soin / 24 h, pause | Valeurs du ticket | Panel → espèce Givrelutin |
| Expédition | 15 min · ⚡30 / 100 · +30 ⚡/h | Proposition du ticket, endurance modeste, repos hors ligne sans pénalité | Panel → Expéditions hivernales |
| Butin | 1 unité par sortie réussie | Proposition du ticket | Code (`GIVRE_ZONES`) |
| Quota | 2 sorties / jour de Bruxelles / compte, une à la fois | Proposition du ticket | Panel → sorties par jour |
| Statistiques | PV 100 · Att 10 · Déf 12 · Bouclier 10 · Vitesse 14 | Épique équilibré | Panel → espèce |

## Tests

- **Unitaires** `test/holiday-egg-168.test.js` (13 tests) :
  - état avant la décision ;
  - fenêtre par défaut et bornes de Bruxelles à la seconde ;
  - décision unique, jamais rejouée ;
  - une seule attribution par compte (multi-appareils, cache vidé, redémarrage, fenêtre déplacée) ;
  - aucun invité, aucun prérequis ;
  - interrupteur d'urgence (œufs conservés) ;
  - rétroactif seulement avec preuve dans la fenêtre ;
  - vue joueur secrète et bestiaire daté ;
  - incubation #157 obligatoire, 48 h / soin, éclosion avec numéro public ;
  - expéditions : Givrelutin seul, 2 destinations, 1 unité, 2 par jour, une à la fois, OFF ;
  - autres espèces et recette exclues ;
  - ressources exclusives : ni minage, ni revente, ni zones normales.
- **Parcours Chromium** `test/e2e/holiday-168.e2e.js` (serveur de test, port 3101) : **37/37 OK**. Il couvre la
  fenêtre festive (4 langues), la carte Objets spéciaux, F5, le bestiaire, le bloc d'expédition, le départ animé et
  l'inventaire, aux tailles 320/390/1280, sans débordement ni erreur JS.
- **Effet de bord corrigé** : les serveurs de test des autres suites tournent à l'horloge réelle, donc dans la fenêtre.
  Ils créaient des œufs et des événements `creature_found` (7 échecs : coffres, décision #158).
  - `scripts/run-tests.js` pose désormais `DIG_HOLIDAY_GIFT=0`. Au démarrage, cela saute la décision cadeau et le
    rétroactif.
  - Cette variable est absente en production.
  - Le test de la décision #158 est limité à sa propre décision.
- `scripts/beta-flags-audit.js` liste maintenant le cadeau et les expéditions.

### Résultats

| Étape | Résultat |
|---|---|
| Tests locaux (worktree develop, sans clé IA : `HOME=<vide>`) | 1916/1916 OK |
| Release `release-1e7654a` (`npm ci` + `npm test`) | 1916/1916 OK, sans nouvel essai |
| Copie de la base de prod (port 3122, `NODE_ENV=production`) | /health OK, `/api/version` = `1.0.0+1e7654a`, décisions appliquées, rétroactif 1 accordé, `quick_check` ok |
| Empreintes de la copie (users, user_saves, season_rankings, seasons, leagues, player_click_tracking) | Identiques avant/après ; copie supprimée |
| Production après déploiement | `quick_check` ok ; empreintes identiques à la sauvegarde `dig-20261225-121836-pre-deploy-1e7654a.sqlite` ; journal sans erreur ; visuels servis en 200 |

## CI GitHub Actions
Tests locaux, GitHub Actions et version servie, séparément :

- **Tests locaux** : 1916/1916 (develop, sans clé IA) et 1916/1916 (release).
- **GitHub Actions** (`node scripts/ci-status.js 1e7654a`) :
  - `main` 1e7654a : **success**, https://github.com/ReC82/Dig/actions/runs/51776707052
  - `develop` 1e7654a : **success**, https://github.com/ReC82/Dig/actions/runs/51774577948
  - Le commit de ce rapport est poussé sur la branche et develop seulement (documentation, pas de redéploiement).
- **Version servie** : `/api/version` = `1.0.0+1e7654a` sur les deux domaines.
- **Changelog** : l'entrée a été publiée automatiquement le 25/12 à 12:28:38 Bruxelles (news n° 129, 10 min après la
  mise en service sans retour arrière).

## API IA

6 images `gpt-image-*`, une par appel, toutes acceptées au premier essai et contrôlées visuellement. L'œuf ne révèle
pas le Digling.

| Asset | Coût estimé |
|---|---|
| Digling Givrelutin | 0,0823 USD |
| Œuf de Noël | 0,0746 USD |
| Icône Glace antique | 0,0819 USD |
| Icône Éclat d'étoile de Noël | 0,0819 USD |
| 2 décors de destination | 2 × 0,0561 USD |
| **Total** | **≈ 0,43 USD** |

- Journaux : journal commun + `icons-<matériau>.jsonl` + `explore-168.jsonl` (source commune « explore-158 »).
- Provenance : `art/creatures/givrelutin/provenance.json`.
- Aucun texte IA, aucun appel au déploiement.

Sortie de `node tools/icons/ai-usage.js` :

```
API IA de Dig — 2026-12 : 15.27 USD estimés — aucun garde-fou mensuel local (limite = crédits prépayés)
Crédits : aucun refus « insufficient_quota » en cours
- 2026-12 : 304 appels (37 échecs), 15.27 USD
    sources : admin-icons 265× 12.32 · village-149 8× 0.63 · news-121 6× 0.41 · monuments-132 15× 1.20 · explore-158 4× 0.22 · icons-cli 6× 0.49
```

## Recette UX (U1–U14)

Captures réelles en 320 / 390 / PC : fenêtre festive (FR, EN, NL, ES), Objets spéciaux, expédition au repos et en cours,
inventaire.

- **Tenus** :
  - essentiel visible : titre, visuel, boutons ; quota « Sorties aujourd'hui : 0 / 2 » et boutons « Partir · 15 min · ⚡30 »
    visibles d'emblée ;
  - règles des expéditions derrière ⓘ ;
  - aucun débordement horizontal ;
  - contraste correct ;
  - cohérence graphique Dig (cartes, puces, liseré rouge/or de Noël).
  - **U13** : œuf, Digling, 2 ressources et 2 décors illustrés par IA. Aucun emoji comme rendu final, sauf les petits
    préfixes déjà en usage.
  - **U14** : apparition de l'œuf, halo et neige en CSS dans la fenêtre ; trajet animé du Givrelutin dans le décor ;
    `prefers-reduced-motion` coupe la neige et les animations ; aucun double déclenchement.
- **Non tenu / à surveiller** : en 320, la carte « Œuf de Noël » se trouve sous la carte « Ton premier œuf » et son
  texte. Il faut faire défiler une fois.
- **Placeholders restants** : aucun.

## Changelog joueur

`server/content/changelog/2026-12-25-oeuf-noel-givrelutin.json` :
- `feature`, `major`, public `registered`, lien `eggs`, image de l'œuf ;
- FR/EN/NL/ES, avec les dates de la fenêtre ;
- publié automatiquement 10 min après la mise en service confirmée.

## Bientôt

- Aucune annonce ajoutée ni livrée : cette fonctionnalité est livrée active dès sa mise en service, donc pas de
  `replacesSoon`.
- L'annonce `exploration-creatures` reste dans Bientôt : l'exploration publique n'est pas ouverte, seule la portée
  exclusive « givre » l'est.
- Points « nouveau » #164 : pas d'écran nouveau, donc pas de point.

## Audit des drapeaux (beta-flags-audit)

- **Avant** : 19 lignes, 1 restreinte (rage, exception documentée), 0 à examiner.
- **Après** : 21 lignes, avec ces 2 nouvelles lignes :
  - `✅ public  Œuf de Noël Givrelutin (#168) [cadeau ON, 2026-12-24T23:00Z → 2026-12-31T23:00Z, tous les inscrits]`
  - `✅ public  Expéditions hivernales Givrelutin (#168) [givre ON, Givrelutin éclos seulement]`
- Toujours 1 restreinte, 0 à examiner.

## Drapeaux changés (avant → après)

| Réglage | Avant | Après |
|---|---|---|
| `creature_settings.holiday.enabled` | absent (OFF) | ON |
| `creature_explore_settings.givre.enabled` | absent (OFF) | ON |
| Espèce `givrelutin` | n'existait pas | publiée |
| Édition `noel_2026` | n'existait pas | active (canal event) |

## Limites à connaître

- **Rétroactif** : la preuve d'activité se limite à la **dernière** heure de sauvegarde (`user_saves.saved_at`), au
  journal `user_events` et aux connexions quotidiennes.
  - Un compte venu le 25/12 avant 12:18 sans aucune de ces traces n'a pas reçu d'œuf rétroactif. Il le recevra s'il
    revient avant le 01/01/2027 00:00.
  - Un compte qui ne revient pas pendant la fenêtre ne le recevra jamais : c'est voulu, il n'y a pas d'attribution
    globale.
- L'œuf n'est attribué que pendant la fenêtre, d'après l'heure du serveur.
- Pas de traduction italienne : les Diglings n'en ont pas.

## Recette joueur proposée

1. Se connecter pendant la fenêtre : la fenêtre « Ton cadeau de Noël ! » s'ouvre, puis « Voir mon œuf ».
2. Placer l'œuf dans l'incubateur 🏡 Village et le soigner toutes les 24 h. Il éclot après 48 h.
3. Ouvrir la fiche du Givrelutin éclos : ❄️ Expédition hivernale, choisir une destination, revenir 15 min plus tard. La
   ressource apparaît dans 🎒 Inventaire.

## Nettoyage de fin de ticket (#138)
`node scripts/storage-hygiene.js end-ticket 168 --apply --remove-worktree` :

**Nettoyage fin de ticket #168** : 3 élément(s) supprimé(s) (409.5 Mo) · libre 23.23 Go → 23.62 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-168-hc9DxV (39.5 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-1e7654a (185.0 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-168 (185.0 Mo)

Branche `feature/168-givrelutin-noel` conservée (poussée, intégrée à develop et main). Serveurs de test arrêtés ; copies de base supprimées.

---

## Mise à jour du 25/12/2026 (après-midi) — nom public « Niviko »

**Ticket** : [#168](https://github.com/ReC82/Dig/issues/168). **État réel** : déployé en production (SHA `d8bdbb0`, 25/12 13:32 Bruxelles), en attente de recette.

**Pourquoi** : la précision du propriétaire du 25/12 à 10:04 ([commentaire](https://github.com/ReC82/Dig/issues/168#issuecomment-8063030745)) demandait que le Digling s'appelle **Niviko**, sans traduction. Ce nom n'avait pas été appliqué lors de la livraison `1e7654a`, qui affichait encore Givrelutin, Frostkin ou Escarchín selon la langue.

**Changements** (commit `f8d3114`, fusion `d8bdbb0`) :
- Le nom de l'espèce est **Niviko en FR/EN/NL/ES**. L'italien n'a pas de textes Diglings et retombe sur le même nom. Les autres textes passent aussi à Niviko : talent « Expédition hivernale », règles des expéditions, descriptions de la Glace antique, libellés du panel et de l'audit des drapeaux.
- Les **identifiants techniques ne changent pas** : espèce `givrelutin`, édition `noel_2026`, clé `holiday2026:<id>`, fichiers `art/creatures/givrelutin/`, cibles d'icônes et clé de changelog. Rien n'a été recréé ni dupliqué.
- Une **décision unique au démarrage**, `issue168-niviko-name-2026-12-25` (`admin_config_decisions`), renomme la fiche déjà en base (noms, texte du talent, fiche publiée). Elle ne remplace que les textes encore identiques à l'ancien nom, donc un nom choisi au panel est conservé. Elle n'est jamais rejouée et ne touche à aucun œuf.
- Le brief IA d'origine (« named Frostkin ») est **conservé** : c'est l'historique de l'image déjà validée. Aucune image n'a été régénérée.
- Le **secret est maintenu** : l'œuf et la fenêtre de Noël ne nomment toujours pas le Digling. Le parcours e2e vérifie que « Niviko » n'apparaît pas avant l'éclosion.

**Tests** :
- Tests locaux : `npm test` 1917/1917 sur la branche (sans clé IA, `HOME` temporaire) et 1917/1917 sur la release `d8bdbb0`.
- Nouveau test unitaire dans `test/holiday-egg-168.test.js` : il simule la fiche de production avec l'ancien nom, puis vérifie le renommage, que la décision ne se rejoue pas, que les identifiants et les œufs sont intacts, et qu'un nom choisi au panel est respecté.
- Le parcours e2e Chromium n'a pas été relancé : le changement ne touche que des textes, et le contrôle du secret dans l'e2e a été adapté au nouveau nom.

**GitHub Actions** : develop `d8bdbb0` réussi ([run 51782957920](https://github.com/ReC82/Dig/actions/runs/51782957920)). Pour main `d8bdbb0`, voir le commentaire du ticket.

**Déploiement** :
- Sauvegarde vérifiée : `dig-20261225-133232-pre-deploy-d8bdbb0.sqlite`.
- Copie de la base de prod : empreintes identiques avant et après le démarrage, renommage appliqué, 1 œuf intact.
- Production : `/api/version` = `1.0.0+d8bdbb0` sur les 2 domaines (200), `quick_check` ok, empreintes identiques à la sauvegarde, `creatures.js` servi sans l'ancien nom.
- Journal : `Décision issue168-niviko-name-2026-12-25 appliquée : {"names":"Niviko","talentText":"renommé","published":"renommée"}`.
- Retour arrière : `git reset --keep 1e7654a` puis redémarrage. Le nom en base resterait Niviko ; on peut le changer au panel si besoin.

**Données joueurs** : aucun compte, aucune progression ni aucun œuf modifié. Seule la fiche de l'espèce change, et uniquement ses textes.

**Changelog joueur** : aucune entrée. L'espèce est secrète jusqu'à l'éclosion, impossible avant le 27/12 (48 h), et l'annonce du 25/12 ne nomme pas le Digling. **Bientôt** : rien à changer.

**API IA** : aucun appel.

**Recette UX** : seuls des textes ont changé. Les mises en page et les visuels sont ceux de `1e7654a` (déjà vus en 320/390/PC).

**Test à faire par le propriétaire** :
1. Panel ⚙ Diglings : la carte « Cadeau de Noël 2026 — œuf Niviko » s'affiche et la fiche de l'espèce `givrelutin` affiche Niviko dans les 4 langues.
2. Côté joueur, la fenêtre de Noël et l'œuf ne révèlent toujours aucun nom.
3. À l'éclosion (dès le 27/12) : « Niviko », dans le bestiaire comme dans les expéditions hivernales, quelle que soit la langue.

**Classement** : après lancement (événement de Noël). **Décisions demandées** : aucune.

## Mise à jour du 25/12/2026 (après-midi, 2) — œuf de Noël en 2 h et incubateur événementiel

**Ticket** : [#168](https://github.com/ReC82/Dig/issues/168). **État réel** : déployé en production (SHA `a7fc774`, 25/12 14:32 Bruxelles), en attente de recette.

**Pourquoi** : ta recette du 25/12 à 11:53 ([commentaire](https://github.com/ReC82/Dig/issues/168#issuecomment-8065232743)). Tu as bien reçu l'œuf, donc l'attribution est validée. Tu demandais : 2 h d'incubation au lieu de 48 h, un incubateur spécial obligatoire pour les œufs d'événement, une migration sans perte des incubations déjà commencées, et le nom Niviko partout. Le nom avait déjà été livré dans `d8bdbb0` (section précédente), donc rien de plus ici.

### Ce qui change pour les joueurs
- **Niviko éclot en 2 h réelles cumulées** : temps passé au chaud et caressé. Il faut 1 charbon par heure (même tarif qu'avant) et la réserve monte à 4 charbons, assez pour 2 h plus une marge. Le charbon restant n'est pas rendu à l'éclosion, d'où une petite réserve. Le soin initial dure 24 h, donc il suffit pour les 2 h. Sans chaleur ou sans soin, l'œuf se met en pause sans rien perdre. L'éclosion reste volontaire (bouton « Faire éclore »).
  - Ce n'est pas un mode test : c'est la durée normale de l'espèce, réglable au panel (⚙ Diglings → fiche `givrelutin` → incubation).
  - Les autres espèces gardent leurs durées et leurs coûts.
- **Nouveau bâtiment permanent dans Mon village : « Incubateur événementiel »** (EN Event incubator, NL Evenementbroedmachine, ES Incubadora de eventos).
  - Emprise 2×2, une place, maximum 1, construction immédiate dès que la maison existe.
  - Coût : **3 000 pièces, 20 pierre, 10 charbon**, sans gemme ni fragment ni ingrédient de Niviko.
  - Visuel IA : une variante givrée de l'incubateur (dôme de verre glacé, cadre blanc, étoile dorée, ruban rouge).
  - Point rouge « nouveau » ajouté (#164).
  - Il reste disponible après le 31/12 et servira aux prochains cadeaux d'événement : aucun nouveau bâtiment par événement.
- **Règle de placement, vérifiée par le serveur** :
  - un œuf d'édition événementielle (aujourd'hui l'Édition Noël 2026) se place **seulement** dans l'Incubateur événementiel ;
  - l'incubateur ordinaire ne les accepte plus, et l'événementiel n'accepte pas les œufs ordinaires (premier œuf, fondateur, parrainage, recette) ;
  - les règles et les cycles de ces œufs ordinaires ne changent pas ;
  - un refus ne consomme rien et ne modifie rien. Il donne un message clair (codes `event_incubator_required` et `ordinary_incubator_required`) et indique quel bâtiment construire.
- **Liens côté joueur** :
  - **Fiche de l'œuf** (Collection → Inventaire → Objets spéciaux) : « ❄️ Œuf d'événement : il se couve dans l'Incubateur événementiel du village » avec un bouton **🏗️ Construire l'incubateur**. Le bouton ouvre le village sur le catalogue, avec le bâtiment encadré et brièvement animé.
  - **Écran de l'incubateur ordinaire** : l'œuf de Noël y est listé avec la même explication et le lien, mais sans bouton « Placer ».
  - **Catalogue du village** : il affiche désormais les visuels IA des bâtiments (maison exclue, forge, incubateurs). Ce sont les mêmes images déjà validées, présentées en vignette au lieu du pictogramme coloré.
- **Écran de l'incubateur événementiel** : même mécanique que l'incubateur ordinaire, avec un décor givré (dôme glacé, étoile dorée, flocons qui tombent lentement). L'animation est coupée si `prefers-reduced-motion` est actif.

### Modèle serveur et migration
- Nouvelle colonne `creature_editions.category` (`ordinary` / `event`, ajout seul, idempotent). Elle est réglable dans le panel (⚙ Diglings → Éditions → colonne « Catégorie ») pour les **futurs événements explicitement configurés**. Elle ne dépend ni d'un texte ni d'un type élémentaire.
- Chaque incubateur a une classe, lue dans `meta.eggClass` de son entrée du catalogue du village.
- La règle de type #163 (compatibilité configurable) s'applique toujours en plus de la règle de classe.
- Une **décision unique au démarrage**, `issue168-event-incubator-2h-2026-12-25` (`admin_config_decisions`, jamais rejouée), fait trois choses :
  1. elle passe l'édition Noël 2026 en `event`, seulement si sa catégorie n'avait jamais été réglée ;
  2. elle passe la fiche de Niviko de 48 h à 2 h (réserve 4), seulement si la fiche était encore à 48 h, donc jamais par-dessus un réglage du panel ;
  3. elle ramène à 2 h le temps requis des **incubations de Noël déjà commencées**, en conservant la progression acquise, le charbon chargé et le bâtiment. C'est l'exception de transition : le cycle se termine dans l'incubateur ordinaire. Si 2 h valides sont déjà acquises, l'œuf devient prêt à éclore, sans éclosion automatique ni rétro-temps fictif. Aucun autre cycle n'est touché.
- **En production : 0 incubation de Noël en cours**. Le seul œuf de Noël attribué au moment du déploiement était encore stocké. Journal : `{"edition":"event","species":{"durationHours":2,"reserveMax":4},"cycles":{"found":0,"shortened":0,"readyNow":0}}`.
- Aucune date de distribution changée, aucun nouvel œuf attribué, aucun effet sur les deux expéditions hivernales.

### Fichiers
- `server/creatures.js` : catégorie d'édition, `eggClass`, `incubatorTypeFor`, contrôle de placement, vue joueur (`eggClass`, `fits`, `incubatorTypes`), décision et paramètres de Niviko.
- `server/village.js` : entrée `incubateur_evenement` du catalogue.
- `server/discovery.js` et `public/js/discover.js` : point « nouveau ».
- `public/js/creatures.js` : fiche de l'œuf, écran de l'incubateur, textes FR/EN/NL/ES.
- `public/js/village.js` : `openCatalog`, vignettes du catalogue.
- `public/js/villageAssets.js` et `public/assets/village/v1/incubator-event-1-{256,768}.webp` : visuel du bâtiment.
- CSS `creatures.css` et `village.css`.
- Panel (`creatures-admin.js`, `index.html`) : colonne Catégorie.
- `tools/village/generate-asset.js` : prompt `incubator-event-1`.
- Changelog `server/content/changelog/2026-12-25-incubateur-evenementiel.json`.
- Tests : `test/event-incubator-168.test.js` (nouveau), `test/holiday-egg-168.test.js` (adapté) et `test/e2e/event-incubator-168.e2e.js` (nouveau).

### Faisabilité pour un joueur récent (vérifiée)
- Le bâtiment lui-même est bon marché, mais **le village impose déjà une extension avant tout second bâtiment**. La parcelle d'origine fait 4×4 et la maison 4×4 l'occupe entièrement.
- Un joueur qui part de zéro doit donc payer : terrain (5 000 pièces + matériaux), maison (8 000 + 60 pierre, 30 granite, 15 fer), **1re extension (50 000 pièces + matériaux)**, puis l'incubateur événementiel (3 000 + 20 pierre + 10 charbon). Cela fait **environ 66 000 pièces au total**.
- Une extension 4×4 peut accueillir l'incubateur 2×2. En revanche, elle ne peut pas accueillir à la fois l'incubateur ordinaire 3×3 et l'événementiel 2×2 : il faut alors une 2e extension, ou déplacer un bâtiment.
- Ton village a une place libre en 2×2 (vérifié sur les données réelles, emplacement (14, 8)), et aucune construction existante n'est modifiée.
- Voir la décision demandée n° 1 ci-dessous.

### Tests
- **Tests locaux** :
  - `npm test` **1927/1927** sur la branche (HOME temporaire, sans clé IA) et **1927/1927** sur la release `a7fc774`.
  - `test/event-incubator-168.test.js` (10 tests) couvre : la migration des cycles commencés (30 min conservées, 3 h → prêt sans éclosion automatique, charbon et bâtiment conservés, Mousselin intact, décision jamais rejouée) ; le refus d'un nouvel œuf de Noël dans l'ordinaire, sans rien consommer ; le catalogue ; la construction (maison obligatoire, coût débité une fois, rejeu idempotent, maximum 1) ; le refus d'un œuf ordinaire dans l'événementiel ; **119 min 59 s → pas prêt, 120 min → prêt** ; la pause chaleur et la pause soin sans perte ; la réserve de 4 ; l'éclosion volontaire et des numéros publics distincts ; la vue joueur avec l'espèce toujours secrète ; la catégorie réglable ; œuf et incubateur conservés après le 31/12.
  - `holiday-egg-168` (14/14) est adapté : incubateur événementiel et 2 h.
- **e2e Chromium**, sur un serveur de test (port 3101, base neuve, arrêté ensuite) : **45/45** après correction d'une expression régulière du script (espace fine dans « 3 000 »).
  - Parcours : inscription → œuf de Noël ; fiche avec explication et bouton ; catalogue avec le bâtiment mis en avant et le visuel chargé ; incubateur ordinaire qui explique sans permettre de placer ; construction ; carte du village avec le visuel ; écran givré avec « 2 h » ; réserve de 4 ; prêt, puis « Voici Niviko ! ».
  - Langues EN/NL/ES vérifiées, aucun débordement en 320/390/1280, aucune erreur JavaScript.
- **Copie de la base de prod** : empreintes identiques avant et après le démarrage (`users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`), décision appliquée, 0 cycle à migrer.

### CI GitHub Actions
- develop `a7fc774` : **success** ([run 51792802518](https://github.com/ReC82/Dig/actions/runs/51792802518)).
- main `a7fc774` : en cours au moment de ce rapport ([run 51792843921](https://github.com/ReC82/Dig/actions/runs/51792843921)), même arbre que develop ; conclusion dans le commentaire du ticket.

### Déploiement
- **SHA déployé** : `a7fc774` (d8bdbb0 → a7fc774), le 25/12 à 14:32 Bruxelles.
- **Sauvegarde vérifiée** : `dig-20261225-143159-pre-deploy-a7fc774.sqlite`.
- **Contrôles** :
  - `/api/version` = `1.0.0+a7fc774` sur les 2 domaines (200) ;
  - `quick_check` ok ;
  - empreintes joueurs identiques à la sauvegarde pré-déploiement ;
  - visuel `incubator-event-1-256.webp` servi (200) ;
  - décision journalisée au démarrage.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep d8bdbb0`, puis `sudo systemctl restart dig`. La colonne ajoutée et le bâtiment au catalogue resteraient en base sans effet. La fiche de Niviko resterait à 2 h, mais tu peux la remettre au panel si besoin.

### Données joueurs
- Aucun compte, aucune progression, aucune monnaie ni aucun classement modifié.
- Aucun œuf touché.
- Seuls changent la fiche de l'espèce (paramètres d'incubation), la catégorie de l'édition et le catalogue du village (une entrée ajoutée).

### API IA
- 1 appel image (`gpt-image-2.5-sunburst`, édition à partir de `incubator-1`, qualité haute, fond transparent) : **0,0819 USD estimés**.
- Le résultat a été accepté au premier essai. Contrôles faits : transparence (même profil alpha que l'incubateur existant), cadrage, style, rendu réel 2×2 sur la carte et en vignette.
- Journal du lot village : 0,7138 USD. Mois de décembre : 15,35 USD estimés, aucun refus `insufficient_quota`.

### Recette UX (U1–U14)
- **Tenu** :
  - essentiel visible sans défilement en 320/390/PC (fiche de l'œuf, catalogue, incubateur) ;
  - textes courts, règles derrière ⓘ ;
  - bouton d'action explicite ;
  - cohérence graphique du village (visuel IA de la même famille) ;
  - contraste ;
  - U13 : visuel IA propre du nouveau bâtiment, sans emoji comme rendu final sur la carte ;
  - U14 : décor givré animé dans l'incubateur et mise en avant animée du catalogue, tous deux coupés avec `prefers-reduced-motion`, sans toast superflu.
- **Placeholders restants** : aucun.
- **Limite** : dans le catalogue, la description de l'incubateur ordinaire reste longue (texte existant, inchangé).

### Changelog joueur
- Nouvelle entrée `2026-12-25-incubateur-evenementiel` (feature, major, public `registered`, lien `village`, vignette = visuel du bâtiment).
- Elle ne nomme pas le Digling : le secret est maintenu.

### Bientôt et drapeaux
- **Bientôt** : rien. La fonctionnalité est livrée active et n'avait pas d'annonce.
- **Drapeaux** : aucun changé. `beta-flags-audit` : 21 lignes, 1 restreinte (lody seul, déjà documentée), 0 à examiner.

### Choix techniques faits seul
- **Emprise 2×2 et coût 3 000 + 20 pierre + 10 charbon** : modeste, uniquement des matériaux de surface.
- **Réserve de 4 charbons** : évite de gaspiller du charbon, puisque le reste n'est pas rendu à l'éclosion.
- **Catégorie portée par l'édition** et classe portée par le catalogue du village : ce sont des réglages serveur et panel.
- **Exception de transition** sans déplacement d'œuf : le cycle commencé se termine là où il est.
- **Vignettes IA dans le catalogue** pour tous les bâtiments qui en ont une, par cohérence.

Tous ces barèmes sont réglables au panel : 🏡 Village → catalogue pour le bâtiment, ⚙ Diglings pour la fiche de l'espèce et la catégorie des éditions.

### Test à faire par le propriétaire
1. **Collection → Inventaire → Objets spéciaux** : l'œuf de Noël indique qu'il se couve dans l'Incubateur événementiel. Le bouton **Construire l'incubateur** (ou **Ouvrir le village** s'il est déjà construit) ouvre le catalogue, avec le bâtiment encadré.
2. **Construire l'Incubateur événementiel** (3 000 pièces, 20 pierre, 10 charbon) sur une case 2×2 libre, par exemple au-dessus de ta maison. Le visuel givré apparaît sur la carte.
3. **Toucher le bâtiment** : l'œuf de Noël est proposé avec « Éclosion en 2 h ». Le placer, puis **Remplir** (4 charbons) et caresser. L'écran affiche « Éclosion dans ≈ 2 h ».
4. **Contrôle croisé** : dans ton incubateur ordinaire, l'œuf de Noël est expliqué mais ne peut pas y être placé.
5. **Après 2 h** : bouton **Faire éclore**, puis « Voici Niviko ! ». Ensuite, expédition hivernale depuis la fiche de Niviko (onglet Diglings).

### Décisions demandées
1. **Accessibilité pour un joueur récent** : pour placer un 2e bâtiment, il faut une extension à 50 000 pièces, soit environ 66 000 pièces au total. Options :
   - (a) garder tel quel ;
   - (b) rendre la 1re extension moins chère ;
   - (c) passer l'incubateur événementiel en 1×1 pour qu'il tienne aussi à côté d'un incubateur 3×3 dans la même extension. Cela ne change rien pour un joueur sans extension.

   **Recommandation : (a) pour Noël**, car le cadeau reste conservable après le 31/12, puis (b) si les retours montrent un blocage. Le barème des extensions a été validé par toi (#136), je n'y ai pas touché.

### Restant à réaliser
- Recette d'incubation, d'éclosion et d'exploration hivernale par le propriétaire.
- La décision n° 1 ci-dessus.

**Classement** : après lancement (événement de Noël).

## Mise à jour du 25/12/2026 (soir) — faux « Trop de tentatives » et caresse fantôme corrigés

**Ticket** : [#168](https://github.com/ReC82/Dig/issues/168). **État réel** : **déployé en production (SHA `cc9b5a2`, 25/12 23:01 Bruxelles) — en attente de recette**. Branche `feature/168-givrelutin-noel` (commit `d380c5c`), develop `cc9b5a2`.

**Pourquoi** : ta recette mobile du 25/12 à 14:47–14:48 ([commentaire](https://github.com/ReC82/Dig/issues/168#issuecomment-8067950329)). Validé par toi et non redemandé : la construction (attente et instantanée), le coût, les 2 h, le fonctionnement général, puis la fin d'incubation (17:08) et l'éclosion réelle de Niviko (17:19). Deux bugs restaient à corriger.

### 1. « Action impossible : Trop de tentatives. Réessayez dans 21 s. » à la construction
- **Preuve (journal nginx, 25/12, heure de Bruxelles)** :
  - entre 14:47:08 et 14:47:30, ton appareil a envoyé 10 actions Diglings : 1 placement d'œuf, 6 « +1 charbon » et 3 caresses, toutes acceptées ;
  - à 14:47:47, `POST /api/village/build` a reçu une réponse **429** ;
  - à 14:48:41, la même construction a réussi (200).
  - Le compteur d'une minute avait démarré à 14:47:08 et se vidait à 14:48:08, soit exactement les « 21 s » affichées.
- **Cause** : toutes les actions du village et des Diglings partageaient le compteur anti-abus de la **boutique** (`shop` : 10 actions par minute et par compte, avec les bombes, runes, achats de matériaux…). La construction était la 11e action de la minute.
  - Ni la prévisualisation ni un double clic ne sont en cause : la prévisualisation de placement est calculée sur l'appareil, sans appel serveur, et le bouton Confirmer est déjà verrouillé pendant l'envoi.
  - La racine est commune au Village (#136), donc elle est corrigée ici.
- **Correction** :
  - compteurs séparés : `village` (30 actions par minute et par compte : terrain, extension, construction, déplacement, amélioration, forge) et `creatures` (60 par minute : placer, charbon, caresse, éclosion, expédition) ;
  - la boutique garde son compteur de 10 par minute, inchangé ;
  - une vraie rafale reste refusée (429 avec délai), et chaque action reste transactionnelle et idempotente (clé de requête), donc jamais de double débit ni de double placement ;
  - plafonds réglables par variables d'environnement (`RATE_VILLAGE_MAX`, `RATE_CREATURES_MAX`).
- **Message** : si une vraie rafale survient, le joueur voit « Trop d'actions d'affilée : réessaie dans N s. » (traduit FR/EN/NL/ES) au lieu du texte brut du serveur. Dans le village, la fenêtre de confirmation reste ouverte, avec la même clé de requête : il suffit de retoucher Confirmer.

### 2. « Tu caresses l'œuf… il frémit doucement. 💛 » dans un incubateur vide
- **Cause** : un problème d'affichage uniquement. Le message d'une action était gardé en mémoire dans le module des Diglings, sans savoir de quel incubateur il venait. Ta caresse de 14:47:30 dans ton incubateur ordinaire s'est donc réaffichée à l'ouverture de l'Incubateur événementiel, tout juste construit et vide.
  - Côté serveur, rien d'incorrect : aucun soin n'a été enregistré sur un incubateur vide.
- **Correction** :
  - le message est lié à l'ouverture de l'incubateur d'où part l'action, et à l'œuf concerné ;
  - il est effacé à chaque ouverture d'incubateur ;
  - il n'est plus recopié dans l'onglet Inventaire.
  - Un incubateur vide n'affiche donc jamais de message de soin, seulement le bouton de placement normal. Une vraie caresse affiche toujours son message et l'animation des cœurs.
- **Ton cycle** : rien n'est modifié côté serveur. Aucune migration, aucune remise à zéro, aucun débit, aucune éclosion automatique. Niviko et tes incubateurs restent tels quels.

### Fichiers
- `server/rateLimits.js` : limiteurs `village` et `creatures`.
- `server/villageRoutes.js`, `server/creatureRoutes.js` : utilisent leur limiteur.
- `public/js/creatures.js` : message limité à son incubateur, message 429 traduit.
- `public/js/village.js` : message 429 traduit, confirmation conservée.
- `server/content/changelog/2026-12-25-incubateur-sans-faux-blocage.json` : entrée joueur `fix`.
- Tests : `test/incubator-incidents-168.test.js`, `test/e2e/incubator-incidents-168.e2e.js`.

### Tests
- `test/incubator-incidents-168.test.js` (4 tests) :
  - côté serveur : la scène de 14:47 (10 actions Diglings puis construction) ne donne plus de 429 ; la boutique est toujours limitée à 10 par minute ; une rafale reste refusée au-delà de 60 actions Diglings et de 30 actions village, avec `Retry-After` ;
  - côté client : pas de message dans un incubateur vide, ni à la réouverture, ni dans l'Inventaire ; une vraie caresse reste visible avec les cœurs ; le message 429 est traduit ;
  - **le test client échoue sur l'ancien code** (« incubateur vide : aucun message de caresse fantôme »), ce qui confirme qu'il reproduit bien l'incident.
- **E2E Chromium** `incubator-incidents-168` : **45/45** en FR/EN/NL/ES, mobile 390 et captures 320/390/1280, sans erreur JavaScript. Le parcours enchaîne : placement, 4 × charbon, 5 caresses, achat d'extension juste après (200, sans 429), incubateur ordinaire vide sans message hérité, retour sans message rejoué, Inventaire sans message, un seul œuf en incubation.
- **Validation** (`node scripts/validate.js`, HOME isolé) :
  - profil **CRITIQUE**, car `server/rateLimits.js` et `server/creatureRoutes.js` sont des fichiers communs ;
  - **263/263 fichiers, 1972/1972 tests verts, 13 min 31 s**, sur l'arbre `fe48ee8011ae` ;
  - preuve réutilisée sans rien relancer pour develop `cc9b5a2` et pour la release, car l'arbre est identique.

### Recette UX
- U1 à U12 tenus : écran inchangé, sauf qu'un message erroné disparaît. Pas de débordement à 320 px. Le message 429 est court et traduit.
- U13 : sans objet, aucun nouvel élément de jeu.
- U14 : le retour réel de la caresse (message et cœurs) est conservé.
- Captures revues : caresse à 320, incubateur ordinaire vide à 390.

### Changelog, Bientôt, drapeaux, API IA
- Changelog joueur : `2026-12-25-incubateur-sans-faux-blocage` (`kind: fix`, mineur, inscrits, lien village).
- Bientôt : aucune annonce à ajouter ni à livrer. C'est une correction ; l'incubateur événementiel est déjà annoncé.
- Drapeaux : aucun changé, donc `beta-flags-audit` n'est pas concerné.
- API IA : aucun appel IA.

### Choix techniques faits seul
- **30 actions village et 60 actions Diglings par minute et par compte** :
  - une visite normale compte au plus une quinzaine d'actions (charbon touche par touche, caresses, placement, construction), et la marge reste large ;
  - des scripts en rafale restent freinés ;
  - les compteurs sont séparés de la boutique pour qu'une activité ne bloque plus l'autre.

### Test à faire par le propriétaire
1. Dans un incubateur occupé, toucher plusieurs fois « +1 🔥 » puis « Caresser », revenir au village et construire ou acheter une extension tout de suite : **aucun « Trop de tentatives »**.
2. Caresser l'œuf d'un incubateur, puis ouvrir un **autre** incubateur vide : **aucun message de caresse**, seulement la liste des œufs ou « Aucun œuf à incuber ».
3. Reste de la recette : **expédition hivernale de Niviko** et sa récompense.

### Décisions demandées
- La question n° 1 de la section précédente (accessibilité, extension à 50 000 pièces) reste ouverte. Conformément à ton retour (« pas d'arbitrage de prix/extension dans ce retour »), je n'ai rien changé.

### Déploiement
- **SHA déployé** : `cc9b5a2`, par avance rapide de `main` (`f3d5757..cc9b5a2`), avec `scripts/deploy.sh` de la release.
- **Sauvegarde vérifiée** : `~/backups/dig/dig-20261225-230138-pre-deploy-cc9b5a2.sqlite`. Pas de `npm ci` (lock inchangé).
- **Copie de la base de production avant déploiement** : démarrage de la release sur la copie (`/health` ok, `/api/version` `1.0.0+cc9b5a2`). Les empreintes (lignes et hachage de toutes les colonnes) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` sont **identiques**. Aucune migration. Copie supprimée.
- **Après déploiement** :
  - dig.lodygames.com et dig.lodylands.com répondent 200, `/api/version` = `1.0.0+cc9b5a2` ;
  - journal sans erreur ;
  - `quick_check` ok ;
  - empreintes de production identiques à la sauvegarde pré-déploiement ;
  - nouveau `creatures.js` servi.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep f3d5757` puis `sudo systemctl restart dig`. Code seul, aucune donnée concernée.
- **Classement** : après lancement (événement de Noël). Le correctif du limiteur profite aussi à tout le Village (#136).

### Tests locaux, GitHub Actions et version servie
- **Tests locaux** : CRITIQUE **1972/1972 verts**, 263/263 fichiers, 13 min 31 s, HOME isolé, arbre `fe48ee8011ae`. E2E Chromium `incubator-incidents-168` **45/45**.
- **GitHub Actions** :
  - `main` `cc9b5a2` : **success** ([run 51854412920](https://github.com/ReC82/Dig/actions/runs/51854412920)), suite complète sur le même arbre.
  - `develop` `cc9b5a2` : **failure** ([run 51854091130](https://github.com/ReC82/Dig/actions/runs/51854091130)). Part 2/4 : `test/gem-ledger.test.js` › « HTTP : routes admin protégées, désactivé par défaut, observation sans modifier la sauvegarde, mode « fait foi » ». `POST /api/me/save` a renvoyé **401** au lieu de 200, juste après une inscription réussie : la session n'a pas été retrouvée.
  - Ce chemin (inscription, session, sauvegarde, registre de gemmes) n'est pas touché par ce ticket. Le même test est vert sur `main` (même SHA, même arbre) et en local.
  - Je le classe comme **échec intermittent préexistant hors ticket** : probablement une lecture de session sur le runner lent, non démontrée.
  - Je ne l'ai pas relancé jusqu'au vert, conformément à la règle #190. **Signalé** : un suivi est proposé ci-dessous.
- **Version servie** : `/api/version` = `1.0.0+cc9b5a2` sur dig.lodygames.com et dig.lodylands.com.

### Restant à réaliser
- Recette de l'**expédition hivernale de Niviko** et de sa récompense par le propriétaire.
- Décision n° 1 (accessibilité, extension à 50 000 pièces) : différée par le propriétaire.
- **Suivi proposé (hors ticket)** : fiabiliser `test/gem-ledger.test.js` (401 intermittent sur `/api/me/save` juste après l'inscription, vu une fois en CI le 25/12).

### Nettoyage de fin de ticket (#138)
Voir le bilan dans le commentaire GitHub et le statut du superviseur : `end-ticket 168 --apply` est exécuté après l'intégration de ce rapport.
