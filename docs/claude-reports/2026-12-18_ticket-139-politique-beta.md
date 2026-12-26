# Ticket #139 — Politique bêta : activation automatique des fonctionnalités autorisées après tests

- Ticket : #139 « [P1][DIGORCH] Politique bêta — activation automatique des fonctionnalités autorisées après tests » — https://github.com/ReC82/Dig/issues/139
- Session DIGORCH du 18/12/2026. Décisions du propriétaire prises en compte : description du ticket (17/12 11:41) et commentaire du 17/12 16:24 (fin des avant-premières réservées à `lody`).

## 1. État réel

**Déployé en production (SHA `d6cb0ef`, 18/12/2026 07:45 Bruxelles) — en attente de recette.** Règle de travail et outil d'audit uniquement : rien ne change pour les joueurs, aucun drapeau modifié.

## 2. Résultat et changements réalisés

**Règle permanente inscrite** dans `CLAUDE.md` (section « Politique bêta », lue par chaque session Claude/DIGORCH, qui
l'applique en priorité) :

- fonctionnalité explicitement autorisée, correction ou UX → tests verts (locaux + GitHub Actions), sauvegarde vérifiée,
  retour arrière prêt, contrôles techniques → **déploiement ET activation sans seconde validation humaine**, par une
  décision appliquée une seule fois (`admin_config_decisions`, jamais rejouée après un OFF du panel) ;
- **plus d'avant-première de gameplay réservée au seul compte `lody`** : terminé + autorisé + testé → ouvert à tous les
  inscrits ; le mode privé/pilote ne sert plus qu'au bac à sable technique d'une fonctionnalité inachevée ou d'une exception ;
- restent intacts : outils admin, bac à sable, interrupteurs d'urgence, priorité P0, aucun reset ni exposition de données de test ;
- exceptions jamais activées sans décision spécifique : PvP sous GO spécifique, VIP/monétisation/publicité, NFT, backlog et
  études, barèmes non arbitrés (prix, taux, quotas, probabilités, drop réel), dépenses d'API, lots réels, migrations destructives ;
- rapport/mail : SHA, drapeaux avant → après, recette joueur, changelog (`replacesSoon`).

**Outil d'audit** `scripts/beta-flags-audit.js` (lecture seule, `--db`, `--json`, `--strict`) : liste les drapeaux
d'avant-première (#131), les modes à pilotes/testeurs (PvP #126, missions #68, pioche à charges #71, Compagnies #82,
échanges #93), les événements mensuels réservés aux testeurs encore en cours et le drop réel des œufs (#135) ; signale
les « lody seul » et toute restriction sans exception documentée (`EXCEPTIONS` dans le script).

Fichiers : `CLAUDE.md`, `scripts/beta-flags-audit.js`, `test/beta-flags-audit-139.test.js`. Aucun code du jeu modifié,
aucun drapeau changé en production.

### Application immédiate de #93, #136, #137 (vérifiée en production, lecture seule)

| Ticket | Attendu | Constaté en production |
|---|---|---|
| #93 échanges de souvenirs | ouverts aux inscrits | `trades_enabled = 1` (17/12 13:11), conditions 24 h / 200 blocs |
| #136 Mon village | public | `village = public` (17/12 15:08, décision `issue136-village-beta-public-2026-12-17`) |
| #137 cartes de collection | public | `collection_cards = public` (18/12 05:00, décision `issue137-public-collection-cards-2026-12-17`) |

Rien à refaire : les sessions de ces tickets ont déjà appliqué la politique.

### Inventaire des drapeaux — avant / après (production, 18/12/2026)

Commande : `node scripts/beta-flags-audit.js --db /home/ubuntu/Dig/server/data/dig.sqlite`

| Drapeau | Avant | Après | Remarque |
|---|---|---|---|
| inventory (#132) | public | public | — |
| monuments (#132) | public | public | — |
| material_sale (#134) | public | public | — |
| material_shop (#134) | public | public | — |
| village (#136) | public | public | — |
| runes (#144) | public | public | — |
| bombs (#146) | public | public | — |
| collection_cards (#137) | public | public | — |
| souvenir_trades (aperçu #93) | off | off | exception : l'ouverture réelle est l'interrupteur `trades_enabled` = 1 (public) |
| **creatures (#135)** | **privé [1] (lody seul)** | **privé [1]** | **exception documentée**, voir ci-dessous |
| vip_pass (#130) | off | off | exception monétisation |
| Duels PvP (#126) | on (tous) | on | — |
| Compagnies (#82) | on (tous) | on | — |
| Missions graduées (#68) | on (tous) | on | liste de pilotes résiduelle `[2]` sans effet en mode on |
| Pioche à charges (#71) | on (tous) | on | aucun testeur |
| Événements mensuels de test | aucun en cours | aucun | `test_2611030949` (testeur ID 2) terminé le 05/11 ; `candidat_s50_nobel` brouillon (#112 reporté) |
| Drop réel des œufs (#135) | OFF (public « tous les inscrits » prêt) | OFF | exception : drop non arbitré |

Bilan : **1 seule restriction « lody seul »** subsiste, `creatures`. **0 restriction sans exception documentée.**

**La nouveauté signalée (non nommée)** est très probablement l'incubation des œufs (#135) : passée en privé `lody` le
17/12 à 16:07 UTC, 17 minutes avant le commentaire. La session #135 a déjà appliqué la décision pour ce qui est terminé
et autorisé : la **découverte des œufs** est ouverte à tous les inscrits (sans incubateur ni village, déployée `8de77ec`),
et son drop réel attend ta publication (fiche, visuels, probabilité). **L'incubation reste en privé** parce qu'elle tombe
dans les exceptions de ta décision : barème non arbitré (durée 7 jours, charbon, caresse 48 h, recette de l'incubateur
12 000 pièces + 2 fragments + 10 quartz + 10 obsidienne — question #135 n° 4 ouverte) et drop réel OFF (aucun œuf réel :
l'ouvrir maintenant montrerait des onglets vides et ferait construire un incubateur payant inutile). Le privé `lody`
sert ici de bac à sable technique (œufs synthétiques, horloge accélérée), conservé comme demandé. Je n'ai donc **activé
aucun drapeau aveuglément**.

### Audit des règles contradictoires

| Règle | Où | Conflit ? | Résolution |
|---|---|---|---|
| « Public exige GO + note (décision écrite du propriétaire) » | `server/previews.js` (#131), PvP, Compagnies | apparent | Le GO = l'autorisation écrite du ticket ; la session le saisit en la citant (décision `issue<n>-…`). Inscrit dans CLAUDE.md. |
| « Never switch a preview to public without the owner's GO » | mémoire de session #131 | oui | Mise à jour : l'autorisation du ticket suffit, sauf exceptions. |
| « Validation technique ≠ validation fonctionnelle ; clôture par le propriétaire » | consigne DIGORCH | non | Conservée : l'activation n'attend plus, la clôture reste au propriétaire. |
| « Interdit sans validation écrite : règle métier majeure non validée (économie, récompenses, ligues) » | consigne DIGORCH | non | Identique aux exceptions (barèmes non arbitrés). |
| « Avant-première privée ou drapeau OFF → l'annonce reste dans Bientôt » | CLAUDE.md (#121) | non | Reste vrai pour les exceptions (ex. incubation : annonce Bientôt `oeufs-creatures` conservée). |
| « Pas d'ouverture publique maintenant » de l'incubation | rapport #135 | non | Exception (barème + drop non arbitrés). |
| Consigne DIGORCH (`/opt/dig-orch/session_prompt.md`) | hors dépôt, propriété root | — | Non modifiée (interdit aux sessions). CLAUDE.md suffit : il est chargé à chaque session et prime. Tu peux recopier la section si tu veux l'avoir aussi dans la consigne. |

## 3. SHA, branche et procédure de test

- Branche `feature/139-politique-beta`, commit `0e8e35b` ; `develop` : `d6cb0ef` (fusion `--no-ff`, arbre identique au commit testé).
- Test : `npm test -- test/beta-flags-audit-139.test.js` (classement public/off/restreint, « lody seul », pilotes,
  événements expirés/brouillons ignorés, exceptions, `--strict`, base ouverte en lecture seule et jamais créée,
  présence de la règle dans CLAUDE.md).
- Audit en production : `node scripts/beta-flags-audit.js --db /home/ubuntu/Dig/server/data/dig.sqlite` → 17 lignes,
  1 restreinte (creatures, exception), 0 à examiner.

## 4. Vérifications et limites

- Tests locaux : `npm test` **1636/1636** sans clé IA (`HOME` vide) sur la branche ; **1636/1636** sur la release `d6cb0ef`.
- GitHub Actions : `develop` `d6cb0ef` **success** (https://github.com/ReC82/Dig/actions/runs/50240683174) ; `main` `d6cb0ef` en file d'attente au moment du rapport (https://github.com/ReC82/Dig/actions/runs/50242504733).
- Version servie : `/api/version` = `1.0.0+d6cb0ef` sur dig.lodygames.com et dig.lodylands.com.
- `node scripts/check-player-changelog.js` : 57 entrées valides ; opt-out `Changelog-joueur: aucun` dans le commit.
- Limite : l'audit ne connaît que les drapeaux recensés (avant-premières, PvP, Compagnies, missions, pioche, échanges, événements de test, drop des œufs) ; un futur drapeau avec sa propre liste d'accès doit y être ajouté.

Impact sur les données des joueurs : **aucun** (aucune migration, aucune écriture ; l'audit ouvre la base en lecture seule).

## 5. Déploiement

- SHA déployé : `d6cb0ef` (`main` avancé de `0e0c865` → `d6cb0ef`, avance rapide).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261218-074510-pre-deploy-d6cb0ef.sqlite`.
- Avant : copie de la base de production démarrée avec la release (port 3122, `NODE_ENV=production`) : `/health` ok, version `d6cb0ef`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après démarrage, `quick_check` ok ; serveur arrêté, copie supprimée.
- Après : les deux domaines → 200 et `1.0.0+d6cb0ef` ; `journalctl -u dig` sans erreur ; `quick_check` = ok ; nombres de lignes identiques à la sauvegarde ; `CLAUDE.md` de la production contient la section (règle active pour les sessions suivantes) ; audit en production : 1 restreinte (exception), 0 à examiner.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 0e0c865` + `sudo systemctl restart dig` (aucun `npm ci` nécessaire).

**Test fonctionnel à faire par le propriétaire** (≈ 3 min) : rien à tester dans le jeu (aucun changement visible). Relis
la section « Politique bêta » de `CLAUDE.md` et l'inventaire ci-dessus ; si une fonctionnalité que tu considères terminée
manque à la liste publique, nomme-la en commentaire.

Classement : **Après lancement** (règle de travail ; ne bloque pas le MVP).

## 6. Choix techniques faits seul

- La règle va dans `CLAUDE.md` (comme #102, #111, #121, #138) : c'est le seul fichier d'instructions modifiable par une
  session et il est chargé par toutes ; la consigne DIGORCH est hors dépôt et appartient à root.
- Un script d'audit en lecture seule plutôt qu'un contrôle au démarrage du serveur : l'état des drapeaux vit dans la
  base de production, et le serveur ne doit pas changer seul un drapeau.
- Aucun changement de drapeau : le seul « lody seul » restant relève explicitement d'une exception de ta décision.
- Pas d'entrée de changelog joueur ni d'annonce Bientôt : rien de visible pour les joueurs (`Changelog-joueur: aucun`).

## 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire pour ce ticket. Pour mémoire, l'ouverture de l'incubation (#135) attend tes
réponses déjà posées dans #135 (barème d'incubation, recette de l'incubateur, probabilité et publication du drop).

## 8. Restant à réaliser

- Réviser cette politique lors de la séparation dev/test/production (#140).
- (Facultatif, hors session) recopier la section dans `/opt/dig-orch/session_prompt.md`.

## 9. Hygiène du stockage (fin de ticket)

**Nettoyage fin de ticket #139** : 1 élément(s) supprimé(s) (5.9 Mo) · libre 25.79 Go → 25.80 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-139-GCdNyz (5.9 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-139 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après intégration du rapport (`git worktree remove`, branche conservée).


---

## Reprise du 20/12/2026 — règle UX mobile-first et qualité visuelle (commentaires du propriétaire du 19/12 13:20 et 13:28)

### 1. État réel

**Déployé en production (SHA `eb7394e`, 20/12/2026 04:35 Bruxelles) — en attente de recette.** Règle de travail,
critères de recette, outil d'audit et premier inventaire : rien ne change pour les joueurs, aucun drapeau modifié.

### 2. Résultat et changements réalisés

- **`CLAUDE.md`** — nouvelle section « UX mobile-first et qualité visuelle » (lue par chaque session) : actions et
  informations essentielles visibles tout de suite, pas de long texte par défaut (ⓘ, accordéon fermé ou écran
  dédié), libellés courts, quotas compacts, pas d'écran-formulaire ; consentements, règles serveur et accessibilité
  conservés ; critères de recette systématiques (cohérence graphique, hiérarchie, contraste, densité mobile,
  illustrations via #154, actions visibles, captures réelles 320/390/PC) avec une section « Recette UX » dans chaque
  rapport ; application à #82 et #137 à leur reprise ; audit progressif et corrections groupées ; P0 prioritaires.
- **`docs/UX-MOBILE.md`** — principes, **12 critères d'acceptation U1–U12** avec la façon de les vérifier, plan
  d'application, mode d'emploi de l'outil, **inventaire d'audit (passage 1)** et lots de corrections proposés.
- **`test/e2e/ux-audit-screens-139.e2e.js`** — outil (serveur de test uniquement) : compte inscrit neuf, 9 écrans ×
  320/390/1280, captures pleine page + mesures (débordement, zones < 44 px, première action visible, longs textes,
  hauteur en écrans). Hors `npm test` (comme les autres parcours e2e).

### 3. Audit progressif — passage 1 (compte neuf)

Aucun débordement horizontal, aucune erreur JavaScript, action principale visible sans défilement sur les 9 écrans
et les 3 formats. Constats regroupés en lots (détail : `docs/UX-MOBILE.md` §5) :

- **Lot A — densité et toucher mobile** : à 320 px la barre du haut prend 2 lignes (~17 % de l'écran) ; pastille de
  rareté coupée par le bouton du journal sur l'écran Dig ; « ? » contextuels (28 px) et journal sous 44 px.
- **Lot B — textes à la demande** : explication de la réserve ouverte par défaut dans Boutique › Pioche (≈ 6 lignes) ;
  descriptions longues sous chaque option des Paramètres.
- **Lot C — cohérence** : onglets Collection de mise en page inégale ; long pseudo coupé dans le Profil à 320 px.
- **Amélios trop long / navigation** : relève de **#155** (refonte navigation), qui appliquera ces critères.
- Modèles à suivre : Quotidien (action en avant, historique replié) et Saison (classement d'abord, règles derrière ?).

### 4. SHA, tests et déploiement

- Branche `feature/139-politique-beta` : `1764d48` ; `develop` : **`eb7394e`** (fusion) ; déployé : **`eb7394e`**.
- Tests locaux : `npm test` sans clé IA (`HOME` temporaire) sur `eb7394e` : **1763/1763**, 0 échec.
  `check-player-changelog` : 75 entrées valides. Outil d'audit exécuté sur base de test (port 3101, arrêté).
- Copie de la base de production : empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` identiques avant/après démarrage de `eb7394e` (port 3122, arrêté, copie supprimée).
- Sauvegarde pré-déploiement : `dig-20261220-043554-pre-deploy-eb7394e.sqlite` (vérifiée par `deploy.sh`).
- Après déploiement : les deux domaines → 200 et `/api/version` = `1.0.0+eb7394e` ; journal sans erreur ;
  `quick_check` ok ; effectifs joueurs inchangés. Retour arrière : `8d7bb24` (code seul, aucune migration).
- GitHub Actions : voir commentaire du ticket (runs `develop` 50576200244 et `main` 50576426552).
- Changelog joueur : **aucune entrée** (règle de travail et outil de test, rien de visible en jeu).
  Bientôt : rien à ajouter ni à archiver. Drapeaux : aucun changé (audit non requis).

### 5. Test à faire par le propriétaire (≈ 5 min)

Rien à tester en jeu. Relire `CLAUDE.md` (section « UX mobile-first et qualité visuelle ») et `docs/UX-MOBILE.md`
(critères U1–U12, inventaire §5). Résultat attendu : la règle te convient et les lots A/B/C reflètent ce que tu vois
sur ton téléphone.

### 6. Choix techniques faits seul

- Critères mesurables automatisés (débordement, 44 px, première action, longs textes, hauteur) ; les critères de goût
  (cohérence, hiérarchie, contraste, illustrations) restent une revue humaine des captures.
- Les lots A/B/C sont **proposés et non implémentés** dans ce ticket (consigne « proposer des corrections groupées ») ;
  ils relèvent de l'UX autorisée par la politique bêta dès qu'un ticket les porte.
- `/opt/dig-orch/session_prompt.md` (root) non modifié : `CLAUDE.md` suffit.

### 7. Décisions demandées au propriétaire

1. Lots A, B et C : **(a)** les réaliser dans #155 (refonte navigation, recommandé : un seul chantier UX cohérent),
   **(b)** ticket dédié, ou **(c)** au fil des tickets qui touchent chaque écran.

### 8. Restant

Passages suivants de l'audit : écrans « chargés » (Amélios avancé, Inventaire, Village construit, Échanges,
Compagnies, fiches/popups), puis NL/ES. Classement : **Après lancement**.

## Reprise du 20/12/2026 (après-midi) — correction : bouton 🧪 « Avant-premières » retiré de l'expérience joueur

Commentaire du propriétaire du 20/12/2026 14:06 (Bruxelles) : le bouton éprouvette restait visible sur l'écran de minage et
ouvrait une fiche « f_creatures / bac à sable » vide. Demande : supprimer l'accès et la fiche côté joueur (compte propriétaire
compris), nettoyer le ciblage pilote résiduel, garder les outils de bac à sable dans l'admin seulement, ne rien supprimer ni
activer de non autorisé, vérifier #135/#153, tester propriétaire + standard, mobile/PC, reconnexion, déployer.

### 1. État réel

**Déployé en production (SHA `91dd41d`, 20/12/2026 15:18 Bruxelles) — en attente de recette.**

### 2. Cause et changements

- **Cause** : le drapeau d'avant-première `creatures` (#135) était resté en mode `private` avec le seul compte 1 (`lody`) depuis
  la décision du 17/12 (bac à sable de recette). `GET /api/previews` le listait donc pour ce compte → bouton « 🧪 Aperçu » sur
  l'écran de minage ; la fiche n'avait ni texte (`f_creatures` absent) ni stock (aucune donnée de test) → fiche vide.
  Tous les autres drapeaux étaient déjà publics ou OFF.
- **Client** : module joueur `public/js/previews.js` supprimé (bouton + fiche), script retiré de `index.html`, trois appels retirés
  de `main.js`, règles CSS du bouton/de la fiche retirées. Les petits badges « bac à sable » des modules (bombes, boutique,
  monuments, créatures) restent : ils n'apparaissent que pour un compte en bac à sable technique.
- **Serveur** (`server/previewRoutes.js`) : `GET /api/previews` renvoie toujours `{ previews: [] }` (une page restée en cache sur un
  téléphone masque donc d'elle-même son ancien bouton) ; `GET /api/previews/:key` répond 404 comme une clé inconnue. Le panel
  admin « Avant-premières » (modes, listes, injection, reset, journal) est inchangé.
- **Ciblage résiduel refermé** (`server/creatures.js`) : décision unique `issue139-creatures-preview-off-2026-12-20`
  (`admin_config_decisions`, avant/après enregistrés) : drapeau `creatures` `private [1]` → `off`, listes vidées — seulement si
  un ciblage privé/pilote subsiste ; un mode public ou OFF choisi dans le panel n'est jamais touché ; jamais rejouée.
- **#135/#153 vérifiés** : le drop réel de l'Édition fondatrice est réglé hors drapeau (`drop.enabled = 1`, public `registered`)
  et reste **ouvert à tous les inscrits, compte propriétaire compris** (vue « découverte » réelle, `discovery.live = true`).
  L'incubation (barème non arbitré) reste **inaccessible** à tous (aucun incubateur, aucun bac à sable). Aucune donnée réelle
  ni de test supprimée (0 œuf/créature réels à ce jour ; aucune ligne `preview_sandbox_*` pour `creatures`).
- `scripts/beta-flags-audit.js` : texte d'exception `creatures` mis à jour.
- Changelog joueur : **aucun** (le bouton n'était visible que du compte propriétaire ; rien ne change pour les joueurs) — ligne
  `Changelog-joueur: aucun (…)` dans le commit. Bientôt : aucune annonce concernée.

### 3. SHA, branche, procédure de test

- Branche `feature/139-politique-beta`, commit `2279d4c` ; **`develop` = `91dd41d`** (déployé).
- Tests automatisés : `test/previews-131.test.js` (liste vide et 404 même pour un compte listé, bacs à sable lus via le panel),
  `test/creatures-135.test.js` (décision : private → off, listes vidées, stock de test conservé, jamais rejouée, public intact),
  `test/vip-130.test.js` (textes de la fiche supprimés).
- Parcours navigateur `test/e2e/previews-removed-139.e2e.js` (serveur de test) : compte « propriétaire » LISTÉ en privé (pire cas)
  et compte standard, 320×640 / 390×844 / 1280×900, puis déconnexion + reconnexion : **44 contrôles verts**, aucune erreur JS.

### 4. Vérifications

| Contrôle | Résultat |
|---|---|
| Tests locaux sans clé IA (`HOME=$(mktemp -d) npm test`, branche) | 1787/1787 |
| Tests de la release `91dd41d` | 1787/1787 |
| GitHub Actions `2279d4c` (branche) | success — https://github.com/ReC82/Dig/actions/runs/50634822167 |
| GitHub Actions `91dd41d` (develop) | success — https://github.com/ReC82/Dig/actions/runs/50634837367 |
| Copie de la base de production | empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après démarrage ; décision appliquée ; compte 1 : accès réel « découverte », 0 bac à sable, 0 incubateur |
| `beta-flags-audit.js` avant → après | 1 restreint (`creatures` private, lody seul) → **0 restreint, 0 « lody seul », 0 à examiner** |
| Version servie | `1.0.0+91dd41d` sur dig.lodygames.com et dig.lodylands.com (200) |
| Production | journal : décision appliquée, aucune erreur ; `quick_check` ok ; comptes de lignes joueurs identiques à la sauvegarde ; page chargée en 390 et 1280 sans bouton 🧪 ni erreur JS |

Drapeau changé : `creatures` **private [1] → off** (listes vides). Aucun autre drapeau modifié.

### 5. Déploiement

`91dd41d` déployé le 20/12/2026 15:18 par `scripts/deploy.sh` de la release ; sauvegarde vérifiée
`~/backups/dig/dig-20261220-151803-pre-deploy-91dd41d.sqlite` ; retour arrière : `git -C /home/ubuntu/Dig reset --keep 8db4d7e`
+ redémarrage (le drapeau peut être rouvert depuis le panel si besoin d'un bac à sable technique).

**Test à faire par le propriétaire** (compte `lody`, téléphone puis PC) :
1. Recharger Dig (au besoin fermer/rouvrir l'application) → écran de minage : **plus de bouton 🧪**.
2. Se déconnecter puis se reconnecter → toujours aucun bouton 🧪.
3. Collection → 🎒 → 🥚 Objets spéciaux : la règle de la chasse aux œufs (diamant ≥ 250 m) s'affiche normalement, **sans** bandeau
   « Avant-première … TEST » ni incubateur.
4. Panel → Avant-premières : `creatures` en OFF, listes vides ; le journal montre la décision `issue139-…`.

Classement : **Après lancement** (cosmétique côté propriétaire, aucun joueur concerné).

### 6. Choix techniques faits seul

- Supprimer le module joueur plutôt que le masquer : plus aucune avant-première n'existe côté joueur (politique #139), et le
  serveur garantit la fermeture même pour une page en cache.
- Refermer `creatures` en OFF (et non le garder privé) : un mode privé remettrait le bac à sable dans l'écran Créatures du compte
  listé. Le bac à sable technique se rouvre depuis le panel pour un **compte de test** si une recette isolée est nécessaire.
- Fiche VIP de démonstration (compteur de jours) retirée avec la fiche : le Pass VIP reste OFF (#130) et devra avoir sa propre entrée.

### 7. Décisions demandées au propriétaire

Aucune nouvelle décision. La question précédente reste ouverte : lots UX A/B/C de `docs/UX-MOBILE.md` §5 — (a) dans #155
(recommandé), (b) ticket dédié, ou (c) au fil des tickets ?

### 8. Restant à réaliser

Rien pour cette correction.

## Reprise du 21/12/2026 — label `backlog:concept` exclu de DIGORCH (règle permanente du propriétaire, 21/12 12:29)

Commentaire du propriétaire : https://github.com/ReC82/Dig/issues/139#issuecomment-7910566753 — « label
backlog:concept = registre d'idées, exclusion absolue de sélection Digorch même si autre label contradictoire, aucun
travail/étude/API/déploiement sans GO explicite et retrait du label. #159–161 créés sans agent:auto. Vérifier filtre
orchestrateur et documenter règle ».

### 1. État réel

**Règle déployée en production (SHA `2c7436d`, 21/12/2026 13:02 Bruxelles) — correctif du superviseur prêt mais à
appliquer par le propriétaire (sudo).** Rien ne change pour les joueurs.

### 2. Constat (vérification du filtre)

- Le superviseur (`/opt/dig-orch/lqorch.py`, lu sans modification) **n'a aucun filtre** : il ne lit ni `agent:auto`
  ni `backlog:concept`. Seuls `statut: suspendu`, `statut: abandonné`, `wontfix`, `duplicate`, `invalid`
  (`HOLD_LABELS`, codés en dur) mettent un ticket de côté.
- Conséquence : #159, #160 et #161 (labels `backlog:concept` + `statut: à faire`, ce dernier posé par le superviseur
  lui-même à la découverte) sont **`READY` dans la file**, en P2 par défaut. Ils seraient lancés dès que #154, #157 et
  #158 ne seront plus `READY` (démontré sur une copie de l'état : `next_task` → #159).

### 3. Changements réalisés

- **`CLAUDE.md`** : nouvelle section « Label `backlog:concept` = registre d'idées, jamais traité » : exclusion absolue
  même avec `agent:auto`/P0–P3, aucun travail/étude/API/commentaire/déploiement sans GO explicite ET retrait du
  label ; une session lancée par erreur sur un tel ticket s'arrête aussitôt sans rien modifier (statut `BLOCKED`,
  `blockers` « backlog:concept : GO explicite + retrait du label requis »). Comme `CLAUDE.md` est lu depuis le dossier
  de production par chaque session, ce garde-fou est **actif dès maintenant** (déployé), en attendant le correctif.
- **Correctif du superviseur** (`docs/claude-reports/ticket-139/`) :
  - `digorch-hold-labels.patch` : 3 lignes après `HOLD_LABELS` → `HOLD_LABELS.update(json.loads(os.environ.get("LQ_HOLD_LABELS") or "[]"))`
    (aucun autre comportement modifié, code identique pour les autres instances sans la variable) ;
  - `apply-hold-labels.sh` (à lancer avec sudo) : vérifie le patch à blanc, sauvegarde `lqorch.py` et
    `instance.env` (`.bak-139-<date>`), applique, ajoute `LQ_HOLD_LABELS='["backlog:concept"]'` à `instance.env`,
    compile ; idempotent (2ᵉ passage : « déjà corrigé ») ;
  - `test-hold-labels.py` : test sur copie de `state.db` avec GitHub simulé.
- Effet après application + redémarrage : à la synchronisation suivante (≤ 10 min) un ticket `backlog:concept` passe
  `SUSPENDED` (prioritaire sur tout autre label, aucun label de statut posé, pas réveillé par un commentaire) ; il
  revient `READY` seulement quand le label est retiré.

### 4. SHA, branche, vérifications

- Branche `feature/139-politique-beta` (`9c6f95e`) ; `develop` `2c7436d` (merge) ; déployé `2c7436d`.
- Tests locaux : `npm test` **1796/1796** sur la release `2c7436d`, sans clé IA (`HOME` temporaire) ;
  `check-player-changelog` 80 entrées valides.
- GitHub Actions : branche `9c6f95e` **success** (https://github.com/ReC82/Dig/actions/runs/50791456542) ; develop
  `2c7436d` **success** (https://github.com/ReC82/Dig/actions/runs/50791816607).
- Correctif superviseur, sur une copie de l'état DIGORCH (GitHub simulé) : **avant** → #159–161 et un ticket fictif
  `backlog:concept + agent:auto + P0` restent `READY`, `next_task` = #159 ; **après** → les quatre `SUSPENDED`,
  `next_task` = aucun, #154 inchangé ; label retiré → #159–161 `READY`. Script d'application testé deux fois sur une
  copie de `/opt/dig-orch` (application puis idempotence, `py_compile` OK).
- Copie de la base de production : démarrage `2c7436d` (port 3122) OK, `/health` ok, empreintes des 6 tables
  identiques avant/après.
- Version réellement servie : `/api/version` = `1.0.0+2c7436d` sur dig.lodygames.com et dig.lodylands.com (200) ;
  `journalctl` sans erreur ; `quick_check` ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement.
- Non fait (hors autorisation) : modification de `/opt/dig-orch`, redémarrage de `dig-orch`, changement de labels.

### 5. Déploiement

`2c7436d` déployé le 21/12 13:02 via `scripts/deploy.sh` (4 commits depuis `e3a25b9`, pas de `npm ci`), sauvegarde
vérifiée `~/backups/dig/dig-20261221-130208-pre-deploy-2c7436d.sqlite`. Retour arrière : `git reset --keep e3a25b9`
+ redémarrage (documentation seulement, aucune migration). Changelog joueur : aucun (règle d'orchestration interne).
Bientôt : aucune annonce (rien de visible pour les joueurs).

**Action du propriétaire (2 min)** : sur le serveur, depuis un clone à jour de `develop` (ou `/home/ubuntu/Dig`, qui
contient désormais le dossier) :
`sudo sh /home/ubuntu/Dig/docs/claude-reports/ticket-139/apply-hold-labels.sh`, puis, quand `digorch status`
n'affiche aucune session en cours, `sudo systemctl restart dig-orch`. Attendu ≤ 10 min plus tard : `digorch status`
liste « Suspendus (labels GitHub) : #159, #160, #161 » et ils disparaissent des `READY`. Contrôle inverse : retirer
le label d'un ticket de test → il redevient « à faire ».

### 6. Choix techniques faits seul

- Variable d'environnement plutôt que label codé en dur : `lqorch.py` reste le même code que JCORCH/LQORCH.
- Mise de côté (`SUSPENDED`) plutôt que filtrage silencieux : l'état existant du superviseur gère déjà « prioritaire
  sur les autres labels », l'affichage « Suspendus » et la reprise au retrait du label.
- Session lancée par erreur → `BLOCKED` (pas `WAITING_OWNER`) : rien n'est à recetter ; le blocage nomme la condition.
- Je n'ai pas touché aux labels `statut: à faire` de #159–161 (gérés par le superviseur, interdits aux sessions).

### 7. Décisions demandées au propriétaire

1. Appliquer le correctif `apply-hold-labels.sh` (sudo) puis redémarrer `dig-orch` hors session — **recommandé
   rapidement** : sans lui, #159–161 restent `READY` et une session y sera lancée (elle s'arrêtera aussitôt grâce à
   `CLAUDE.md`, mais consommera un créneau à chaque relance).
2. (Toujours ouverte, 20/12) Lots UX A/B/C de `docs/UX-MOBILE.md` §5 : (a) dans #155 (recommandé), (b) ticket dédié,
   ou (c) au fil des tickets ?

### 8. Restant à réaliser

Application du correctif superviseur par le propriétaire (impossible sans sudo pour une session). Classement :
« Après lancement » (orchestration interne, aucun impact joueur).

### 9. Hygiène du stockage (fin de ticket) et API IA

**Nettoyage fin de ticket #139** : 1 élément(s) supprimé(s) (46.5 Mo) · libre 24.45 Go → 24.50 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-139-Uc6Pnv (46.5 Mo)
- conservé : `/home/ubuntu/dig-worktrees/ticket-139` — retiré ensuite (`git worktree remove`) après intégration du rapport ; worktree de release `release-2c7436d` retiré après déploiement.

API IA : aucun appel IA. Recette UX : sans objet (aucun écran modifié).

## Reprise du 21/12/2026 (soir) — GO du propriétaire du 21/12 13:57

Commentaire pris en compte : https://github.com/ReC82/Dig/issues/139#issuecomment-7914393430

### État réel

**Déployé en production (SHA `5d9f3c1`, 21/12/2026 18:02 Bruxelles) — en attente de recette. Correctif superviseur NON appliqué** (voir « Blocage »).

### Fait

1. **Règle permanente « livré ACTIF, sans GO redondant »** ajoutée à la section « Politique bêta » de `CLAUDE.md` :
   toute fonctionnalité explicitement demandée en bêta est livrée **active** après tests, recette du propriétaire
   **après** livraison ; les choix techniques et les **barèmes raisonnables et réversibles** ne demandent plus de GO :
   la session les choisit, les rend réglables si possible, les documente (valeur, raison, comment les changer), et
   ils sont ajustés ensuite. Plus de fonctionnalité demandée laissée OFF « en attendant un barème ».
2. **Exceptions réécrites** selon le commentaire : éclosion des créatures avant exploration / ouverture publique ;
   VIP / monétisation / paiements / publicité (donc NFT, lots réels, concours) ; dépenses hors crédits ; migrations
   destructives ; backlog / études / `backlog:concept`. L'ancienne exception « barèmes et économie non arbitrés » est
   **retirée** ; précision gardée : un barème irréversible (perte joueur, monnaie réelle, drop impossible à retirer)
   n'est pas « réversible » et reste une décision du propriétaire.
3. **Lots UX A/B/C → #155** : décision inscrite dans `docs/UX-MOBILE.md` §5 (question du 20/12 close).
4. `scripts/beta-flags-audit.js` : raison de l'exception `preview:creatures` alignée (éclosion publique maintenue
   tant que l'exploration #158 et l'éclosion ne sont pas confirmées). Test `test/beta-flags-audit-139.test.js` étendu
   (nouvelle règle présente, ancienne exception absente).
5. **#157 non interrompu** : aucun fichier, drapeau ni réglage de #157 touché.

Inventaire des drapeaux (prod, lecture seule) avant = après : 17 lignes, 0 restreinte, 0 « lody seul », 0 à examiner
(creatures / vip_pass / souvenir_trades OFF avec exception documentée). Aucun drapeau changé.

### Blocage — correctif superviseur `backlog:concept`

Non appliqué par cette session, pour deux raisons vérifiables :

- les règles de session DIGORCH interdisent de toucher `/opt/dig-orch` et `dig-orch.service`, et précisent qu'aucun
  commentaire GitHub ne peut élargir ces autorisations (infrastructure) : seule une modification de la consigne du
  superviseur (ou une action du propriétaire hors session) le permet ;
- le redémarrage doit se faire **hors session active**, or une session est par construction active pendant ce
  travail (redémarrer `dig-orch` tuerait la session en cours).

Constat en lecture seule (21/12 17:27) : `/opt/dig-orch/lqorch.py` ligne 90 `HOLD_LABELS` inchangé (pas de
`LQ_HOLD_LABELS`) ; #159–161 toujours READY dans la file. Protection actuelle : la règle `CLAUDE.md` fait s'arrêter
immédiatement toute session lancée sur ces tickets.

**À faire par le propriétaire (2 min, hors session)** : `sudo sh /home/ubuntu/Dig/docs/claude-reports/ticket-139/apply-hold-labels.sh`,
puis quand `digorch status` n'affiche aucune session : `sudo systemctl restart dig-orch`, puis `digorch status` →
« Suspendus (labels GitHub) : #159, #160, #161 ». Alternative : ajouter à la consigne de session une autorisation
explicite (comme #105) pour qu'une session d'exploitation l'applique.

### Recette propriétaire

Rien à tester en jeu (aucun changement visible). Vérifier la section « Politique bêta » de `CLAUDE.md` sur `main`.

### Changelog joueur / Bientôt / API IA

`Changelog-joueur: aucun (règle de travail, rien de visible)` · Bientôt : aucune annonce (pas de fonctionnalité) ·
aucun appel IA.

### Contrôles et déploiement

- Branche `feature/139-politique-beta` `18ccd02`, `develop` = `5d9f3c1` (même arbre que la branche testée).
- Tests locaux : `HOME=$(mktemp -d) npm test` **1813/1813** sur la branche et sur la release `5d9f3c1` ;
  `check-player-changelog` OK (84 entrées).
- GitHub Actions : branche `18ccd02` success (https://github.com/ReC82/Dig/actions/runs/50849447915), develop
  `5d9f3c1` success (https://github.com/ReC82/Dig/actions/runs/50849451703).
- Copie de la base de production : démarrage `/health` ok, `/api/version` `1.0.0+5d9f3c1`, empreintes des 6 tables
  identiques avant/après ; copie supprimée, serveur 3122 arrêté.
- `main` avancé (avance rapide) `bd4d756 → 5d9f3c1`, `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `~/backups/dig/dig-20261221-180227-pre-deploy-5d9f3c1.sqlite`, santé + version OK.
- Après déploiement : 200 et `1.0.0+5d9f3c1` sur dig.lodygames.com et dig.lodylands.com ; journal sans erreur ;
  `quick_check` ok ; empreintes des 6 tables identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep bd4d756` + redémarrage (aucune migration).

### Décisions demandées au propriétaire

1. Appliquer toi-même le correctif superviseur (commandes ci-dessus, hors session) — **recommandé**, ou autoriser
   explicitement dans la consigne de session DIGORCH qu'une session l'applique (aujourd'hui interdit par cette consigne,
   qu'un commentaire ne peut pas élargir).

Classement : **Après lancement** (règle de travail, aucun effet joueur).

---

## 26/12/2026 — Deux modes joueur (BÊTA réelle / TEST gratuit), fin des recettes réservées à lody

Ticket : [#139](https://github.com/ReC82/Dig/issues/139) · décision du propriétaire du 26/12 15:15 (commentaire 8095093535).

**Statut : EN LIGNE — BÊTA RÉELLE (tous)** pour les pastilles et le nouveau cadre, SHA servi `7c523f3`. **Aucune fonctionnalité n'est
encore ouverte en TEST gratuit** : le mode est prêt, les grottes l'utiliseront en premier (#184).

### Ce qui change

- **Mode TEST GRATUIT** (`server/previews.js`) : ouvert à tous les inscrits, bac à sable par compte, même accès pour lody et un inscrit.
  Le serveur le refuse tant que la fonctionnalité ne déclare pas une isolation testée (`testReady`). Données de test conservées d'un mode
  à l'autre, jamais converties. Aucun outil admin exposé.
- **Pastille BÊTA** (`public/js/modeBadge.js`, FR/EN/NL/ES) : Diglings, œufs, cultures et puits, Sanctuaire, alchimie. Elle apparaîtra
  seule sur la fonte et l'Atelier d'artisanat à leur ouverture. Un toucher affiche « Les règles peuvent encore évoluer. Tes ressources et
  ta progression sont réelles. »
- **Pastille TEST** : prête, texte toujours visible « Essai gratuit : aucune ressource réelle utilisée, aucun gain réel. »
- **Audit** (`scripts/beta-flags-audit.js`) : affiche les trois statuts demandés et le ticket qui porte chaque ouverture décidée ; les
  paliers de la Forge y sont ajoutés.
- **Règle permanente** dans `CLAUDE.md`, dont le statut obligatoire de chaque livraison.

### Audit de la production (lecture seule, avant = après, aucun drapeau changé)

30 lignes, 0 sans suivi. Quatre fonctionnalités sont encore limitées à lody ; toutes : **NON EN LIGNE / en développement**.

| Fonctionnalité | Destination | Ticket | Ce qui manque |
|---|---|---|---|
| Grottes sauvages | TEST GRATUIT | #184 | créature et énergie de test par compte, 1 h entre deux étapes |
| Potions de Rage | TEST GRATUIT | #166 | simulation de minage isolée (aucun vrai bloc) |
| Fonte | BÊTA RÉELLE | #182 (avec #181) | ouverture conjointe avec les clés |
| Clés de coffre | BÊTA RÉELLE | #182 | déblocage par niveau d'atelier |

VIP et l'ancien drapeau `souvenir_trades` restent OFF (les échanges sont ouverts par leur propre réglage).

### Choix faits seul

- **Ouvertures laissées à leurs tickets**, tous READY : chacune demande un développement propre. Aujourd'hui les grottes n'acceptent que des
  créatures de recette ; les ouvrir telles quelles aurait montré un écran inutilisable aux joueurs. La file les classe P2 : #166 passe avant #184.
- **Colonne ajoutée, table non recréée** : le mode TEST est stocké « pilote + `test_open` ». Un retour arrière du code le referme sur les
  comptes listés, jamais en réel.
- **Pastille BÊTA limitée aux fonctionnalités récentes** ; rien sur l'écran de minage ni sur les fonctionnalités stables. Réglage : `beta`
  dans `FEATURES`.
- `digorch status` : le superviseur est interdit aux sessions ; le statut est donc placé au début du résumé qu'il enregistre.

### Contrôles

- **Tests locaux** : profil CRITIQUE, 286/286 fichiers, **2193/2193** verts en 14 min 29 s (arbre `00086b4113a3`) ; preuve réutilisée pour
  `develop` et la release, même arbre. Nouveau : `test/player-modes-139.test.js` (9 tests).
- **Navigateur** (`test/e2e/player-modes-139.e2e.js`) : 16/16 ; lody et compte normal identiques, 4 langues, panel.
- **GitHub Actions** : branche `a00d9d5` success https://github.com/ReC82/Dig/actions/runs/51965291586 ; develop `7c523f3` success
  https://github.com/ReC82/Dig/actions/runs/51967325817 ; main `7c523f3` : in_progress https://github.com/ReC82/Dig/actions/runs/51967612908.
- **Copie de la base** : 11 tables et les réglages existants identiques avant et après démarrage ; une colonne ajoutée. Copie supprimée.
- **Déploiement** : `5c587f1` → `7c523f3` le 26/12 à 16:23, sauvegarde vérifiée `dig-20261226-162302-pre-deploy-7c523f3.sqlite`. Les deux
  domaines répondent 200 et `1.0.0+7c523f3` ; journal sans erreur ; `quick_check` ok ; 11 tables identiques à la sauvegarde.
- **Non vérifié en conditions réelles** : le mode TEST avec une vraie fonctionnalité, puisqu'aucune ne le déclare encore. Il est couvert par
  des tests au niveau du serveur.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 5c587f1` puis `sudo systemctl restart dig` (la colonne ajoutée est ignorée).

### Recette UX

Captures 320 / 390 / PC relues : pastille courte, zone tactile de 44 px, texte long replié (BÊTA), avertissement TEST visible, aucun
débordement. U13 sans objet (pastille utilitaire) ; U14 : aucune animation nécessaire. Non testé sur téléphone réel.

### Changelog / Bientôt / API IA

Entrée `2026-12-26-pastille-beta` (mineure) · Bientôt : aucune annonce (pas de nouvelle fonctionnalité) · aucun appel IA.

### Essai possible (1 min)

Village → 🌱 Cultures → toucher **BÊTA** : l'avertissement s'affiche. Même résultat avec un compte normal. Collection → Inventaire →
Diglings : même pastille.

### Décision demandée

1. Correctif superviseur `backlog:concept` (inchangé, hors session) : `sudo sh /home/ubuntu/Dig/docs/claude-reports/ticket-139/apply-hold-labels.sh`,
   puis `sudo systemctl restart dig-orch` quand aucune session n'est active — recommandé.

Classement : **Après lancement**.
