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

