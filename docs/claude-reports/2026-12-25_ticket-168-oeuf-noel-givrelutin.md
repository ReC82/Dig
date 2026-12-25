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
