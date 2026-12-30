# Ticket #217 — Quotidien : Jour et Semaine, sans l'onglet Objectifs

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `eff860b` (30/12/2026 13:54)

- Ticket : [#217](https://github.com/ReC82/Dig/issues/217) · classement : **Après lancement**
- Déjà livré : Quotidien compact et missions de la semaine, validés le 28/12 → Cette session : l'onglet Objectifs est retiré.

## Session du 30/12/2026 — retrait des objectifs personnels

### Résultat

- **Écran** : il reste **Jour** et **Semaine**, chacun sur la moitié de la largeur, sans vide. Connexion, historique, missions et barèmes n'ont pas changé.
- **Plus aucun nouvel objectif** : les cinq objectifs et leurs messages ont disparu, ainsi que les phrases d'aide qui en parlaient (FR, EN, NL, ES, IT).
- **Rien n'est perdu** : l'ancien module payait tout seul, sans bouton « Réclamer ». Les objectifs accomplis restent dans la sauvegarde.

![320 px en français, 390 px en italien](img/ticket-217/sans-objectifs.webp)

### Récompenses déjà gagnées

Sur les 7 parties en production, 6 ont déjà reçu les cinq récompenses et la dernière n'avait atteint aucun objectif. **Personne n'attendait de récompense.**

Il reste un cas possible : un invité, ou une page fermée juste avant le paiement. Au premier chargement d'une ancienne partie, une récompense due est donc versée une seule fois, sans message. Recharger ou changer d'appareil ne la verse pas deux fois.

**Effet sur les nouveaux joueurs** : ils ne reçoivent plus les 530 pièces et la gemme que donnaient ces cinq objectifs. Rien ne les remplace, comme demandé.

### Test à faire (30 s)

Recharger → **Quotidien** : deux onglets seulement, Jour et Semaine ; pièces et gemmes inchangées.

### Vérifications

- **Tests locaux** : profil CRITIQUE, 370 fichiers sur 370, 2939 tests sur 2939 verts en 19 min 36 s (arbre `5c085cff2b0b`). Preuve réutilisée pour `develop` et la release, contenu identique.
- **Nouveau test** (`test/goals-retired-217.test.js`) : récompense due versée une fois, partie déjà payée inchangée, nouvelle partie sans aucun gain.
- **Navigateur** : `daily-weekly-217` tout vert à 320, 390, 430 et 1280 px, en cinq langues, avec une ancienne partie à solder ; `navigation-155` tout vert. Ces deux scripts masquent maintenant la fenêtre de l'œuf de Noël, qui recouvrait l'écran des comptes neufs.
- **GitHub Actions** : succès sur la [branche](https://github.com/ReC82/Dig/actions/runs/52750637899), sur [develop](https://github.com/ReC82/Dig/actions/runs/52753824913) et sur [main](https://github.com/ReC82/Dig/actions/runs/52754182117), verdict CRITIQUE vert.
- **Non vérifié** : vrai téléphone. Les parcours `mine-loot-147` et `block-images-167`, adaptés au retrait, n'ont pas été rejoués.

### Déploiement

`2bbe6ab` → `eff860b`, branche `feature/217-quetes-hebdo` (`0d3dfbe`). Sauvegarde vérifiée : `dig-20261230-135414-pre-deploy-eff860b.sqlite`. Comptes, parties, classements, saisons, ligues et clics sont identiques avant et après, sur la copie comme en production. Aucune table modifiée.

Retour arrière : revenir au code `2bbe6ab`. L'onglet réapparaît et les objectifs déjà payés ne sont pas repayés.

### Choix faits seul

- **Images des anciens objectifs** : elles restent dans l'atelier d'icônes, marquées comme retirées du jeu, pour ne plus en générer.
- **Simulateur d'économie** : il ne compte plus la gemme et les pièces de l'ancien objectif « gemme ».

Fichiers principaux : `public/js/main.js`, `public/js/quests.js`, `public/js/save.js`, `server/uiIcons.js`.

### Recette UX, changelog, API IA

- **Tenus** : aucun défilement horizontal ni texte coupé (U16), aucune étiquette bêta (U15), onglets visibles avant le premier défilement.
- **Changelog** : `2026-12-30-quotidien-sans-objectifs` (nouveauté mineure, tous). **Bientôt** : aucune annonce concernée. **Drapeaux** : aucun changement.
- **API IA** : aucun appel IA.

### Suite

Aucune décision nécessaire. Rien ne reste à réaliser dans ce ticket.

### Nettoyage

**Nettoyage fin de ticket #217** : 3 élément(s) supprimé(s) (359.7 Mo) · libre 18.75 Go → 19.10 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-217-esYOK3 (4.9 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-217/server/data/test-trial-hub-269-3905509.sqlite (912 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-eff860b (353.8 Mo)
- worktree du ticket : retiré après intégration de ce rapport

---

# Livraison du 28/12/2026 (validée par le propriétaire)


**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `c3c93d8`

- Ticket : [#217](https://github.com/ReC82/Dig/issues/217) — [P2][UX Quêtes] · classement : **Après lancement**
- Déjà livré : missions du jour graduées et bonus du jour (#68) → Cette session : écran Quotidien plus court et missions de la semaine.

### 1. Résultat

- **Écran Quotidien** : la connexion tient dans une seule carte (7 jours, bouton avec le gain, historique replié). En dessous, trois onglets : **Jour**, **Semaine** et **Objectifs**, chacun avec son compteur et un point quand il y a quelque chose à réclamer.
- **Missions de la semaine** : 4 ou 5 par joueur, selon sa profondeur habituelle et ce qu'il a débloqué. Les gains sont surtout du bois, de la pierre, du charbon, du fer, une bombe ordinaire ou une rune.
- **Tout réclamer** donne 1 fragment de relique, une fois par semaine.
- **Nombres lisibles** : « Gagner 1 500 000 pièces » au lieu de « 1500000 ».
- **Correction** : les missions du jour ne sont plus calculées sur la profondeur de la saison terminée (voir §4).
- **Panel** : 🎯 Missions → 📅 Missions de la semaine.

![390 px : Jour, missions prêtes, semaine terminée](img/ticket-217/mobile-390.webp)
![320 px : Semaine en FR et ES, grand nombre, invité](img/ticket-217/mobile-320.webp)
![Panel](img/ticket-217/panel.webp)

### 2. Tests à faire (3 min)

1. **Quotidien → Semaine** : 4 ou 5 missions, chacune avec sa récompense à droite.
2. Casser des blocs à la main, puis revenir sur **Semaine** : la barre « Casser … blocs à la main » a avancé. Quand elle est pleine, **Réclamer**, puis recharger la page : la mission reste réclamée.
3. **Panel → 🎯 Missions → 📅 Missions de la semaine → Simuler** : quatre profils (20, 100, 250 et 800 m).

### 3. Barème retenu

Objectifs prévus pour **trois séances de 30 minutes** (180 blocs). Tout se change dans le panel, pour les semaines suivantes seulement.

| Mission | Débutant (dès 1 m) | Dès 100 m | Dès 250 m |
|---|---|---|---|
| Miner plusieurs jours (toujours présente) | 3 jours → 3 bois | 3 → 4 bois | 3 → 5 bois |
| Casser des blocs à la main (toujours présente) | 60 → 15 pierres | 90 → 25 | 100 → 40 |
| Trouver des coffres en minant | 4 → 1 pétard | 6 → 2 pétards | 8 → 1 bombe roche |
| Miner des minerais | 15 → 6 charbons | 25 → 10 | 30 au plus → 12 |
| Terminer des expéditions (avec un Digling) | 4 → 1 gemme | 4 → 1 gemme | 6 → 1 gemme |
| Récolter (avec des graines) | 2 → 4 fers | 2 → 4 fers | 3 → 8 fers |
| Fabriquer au village (avec une Forge) | 2 → 1 rune de charbon | 2 → 1 rune | 2 → 1 rune |

- **Plafonds bloqués par le serveur** : 3 gemmes et 1 fragment par joueur et par semaine. Le barème actuel donne au plus 1 gemme et 1 fragment.
- **Pas de pièces** : possibles dans le panel, mais les missions du jour en donnent déjà.
- **Jamais demandé** : une activité fermée, un bâtiment absent, un achat, une dépense de gemmes, une potion de Rage ou une ressource rare. Un « jour miné » compte dès 10 blocs cassés à la main.
- **Auto-Dig** : ne compte jamais pour « à la main », compte pour les minerais et les coffres.
- **Valeur en boutique aujourd'hui** : pétard 3 500 pièces, bombe roche 18 000, rune de charbon 40 000. La rune est donc le gain le plus généreux ; elle demande une Forge et sort moins souvent.

Simulation : `node tools/balance/weekly-missions-217-sim.js` (base vide : ses prix sont ceux d'origine, pas ceux de production). Sur la copie de la base réelle, les 8 comptes ayant une partie reçoivent 4 missions (7 comptes) ou 5 (1 compte).

### 4. La mission à 1 500 000 pièces

La mission a été tirée le 28/12 à 07:04 UTC, alors que la partie enregistrée était encore à **880 m**, la profondeur de la saison fermée à minuit. Le joueur repartait en fait de 1 m. Les lundis 14/12 et 21/12 ont eu le même défaut (439 m et 737 m).

Les missions du jour partent maintenant de 1 m quand la partie appartient à une saison terminée, ou quand la saison se termine dans la journée. **Les missions déjà attribuées et les gains acquis ne changent pas.** Le premier effet visible est attendu le lundi 04/01.

### 5. Règles garanties par le serveur

- **Semaine = saison officielle** : elle change le lundi à 00:00 UTC, comme le classement. Le changement du jour reste à minuit à Bruxelles.
- **Attribution** : une fois par joueur et par semaine, puis figée. Le même tirage est refait à l'identique. Une publication ne touche que les semaines suivantes.
- **Rien avant l'attribution ne compte.** Semaine de lancement et semaine d'inscription : objectifs réduits au temps restant.
- **Paiement** : une ligne unique par joueur, semaine et mission, créditée dans la même opération. Double tap, rechargement ou second appareil ne paient qu'une fois.
- **Mission terminée mais oubliée** : encore réclamable pendant toute la semaine suivante.
- Classement, ligues, œufs et Résonances ne sont ni lus ni modifiés.

Fichiers principaux : `server/weeklyCatalog.js`, `server/weeklyMissions.js`, `server/missionCatalog.js`, `server/missionsLive.js`, `public/js/weeklyMissions.js`, `public/js/main.js`, `public/admin/missions-weekly-admin.js`.

### 6. Vérifications

- **Tests locaux** : profil CRITIQUE, 2491 tests sur 2491 verts en 15 min 53 s (arbre `e7fbd247b2e5`). Une première suite avait montré 2 échecs dus à ce ticket (bouton « ? » des missions et pictogrammes retirés par erreur), corrigés avant celle-ci. Preuve réutilisée pour `develop` et la release, contenu identique.
- **Tests du ticket** (`test/weekly-missions-217.test.js`, 9) : barème, tirage, attribution, paiement, changement de saison, décision, missions du lundi, routes.
- **Parcours navigateur** (`test/e2e/daily-weekly-217.e2e.js`) : tout réussi en 320, 390, 430 et 1280 px, en FR, EN, NL, ES et IT, avec une vraie réclamation, un double tap, un rechargement, un invité et le panel. Les anciens parcours `navigation-155`, `daily-login-116`, `missions-graded` et `missions-bonus` passent aussi.
- **Parcours instable** : `missions-live` échoue parfois à la ligne 155 après un rechargement (« mission déjà payée »). Le même échec se produit sur `develop` sans ce ticket (2 fois sur 4) ; il n'est pas corrigé ici. Il a aussi échoué une fois à l'ouverture du menu du panel, avant tout code de ce ticket.
- **GitHub Actions** : succès sur les trois runs : [branche](https://github.com/ReC82/Dig/actions/runs/52263939149), [develop](https://github.com/ReC82/Dig/actions/runs/52263946495) et [main](https://github.com/ReC82/Dig/actions/runs/52264734605).
- **Copie de la base de production** : 8 tables comparées avant et après démarrage, identiques. Deux tables ajoutées.
- **Non vérifié** : vrai téléphone, et changement réel de semaine (le premier a lieu le 04/01).

### 7. Déploiement

Déployé le 28/12/2026 à 10:19 : `af6cf88` → `c3c93d8` (branche `feature/217-quetes-hebdo`, SHA `563bb3c`). Sauvegarde vérifiée `dig-20261228-101911-pre-deploy-c3c93d8.sqlite`. Les deux domaines répondent 200 avec la version `1.0.0+c3c93d8`, la base est saine, et les comptes, classements, saisons, ligues et clics sont identiques à la sauvegarde.

Retour arrière : décocher « Ouvertes aux joueurs » dans le panel, enregistrer, puis publier. Plus aucune nouvelle semaine n'est attribuée ; les missions déjà attribuées restent réclamables. Le code précédent fonctionne aussi avec les nouvelles tables.

Ouverture : décision unique `issue217-weekly-missions-public-2026-12-28`, catalogue des missions v2 → **v3**. Un arrêt fait dans le panel n'est jamais rejoué. Le brouillon des missions du jour (deux nouvelles images) est conservé et **toujours pas publié**.

### 8. API IA

Aucun appel IA. Images du jeu et pictogrammes existants réutilisés.

### 9. Recette UX

- **Tenus** : actions visibles avant le premier défilement, aucun défilement horizontal (U16), aucun badge bêta (U15), boutons d'au moins 44 px, récompense nommée et illustrée, onglets utilisables au clavier, missions réclamées repliées, point « nouveau » sur Quotidien → Semaine.
- **Limite (U13)** : le pétard et la bombe roche gardent leur emoji. La génération de leur image a été refusée par OpenAI (#167).
- **Aide « ? »** : elle décrit les missions du jour, pas encore celles de la semaine.

### 10. Changelog et Bientôt

- Changelog : `2026-12-28-missions-semaine` (nouveauté) et `2026-12-28-missions-lundi` (correction).
- Bientôt : aucune annonce n'existait, la fonctionnalité est livrée active.

### 11. Reste à faire

Rien dans ce ticket.

### 12. Nettoyage

**Nettoyage fin de ticket #217** : 7 élément(s) supprimé(s) (636.5 Mo) · libre 21.10 Go → 21.71 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-217-0KKsNN (9.1 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-217/server/data/test-217-3117.sqlite (7.3 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-217/server/data/test-217-3118.sqlite (2.9 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-217/server/data/test-217-3119.sqlite (3.0 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-217/server/data/test-217.sqlite (7.3 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-c3c93d8 (303.5 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-217 (303.5 Mo)
