# DIG! — consignes durables pour Claude et les sessions DIGORCH

## Changelog joueur obligatoire (#102, décision du propriétaire du 05/12/2026)

Toute livraison (ticket, PR, session DIGORCH) qui change **réellement** le jeu visible par les
joueurs — nouvelle fonctionnalité, saison, collection, événement, bonus, économie, règle
compétitive, accessibilité importante, correction significative — **doit** ajouter une entrée
`server/content/changelog/<clé>.json` (format : `server/content/changelog/README.md`) :

- **une seule catégorie principale** : `"kind": "feature"` (✨ nouveauté / contenu) ou
  `"kind": "fix"` (🛠️ correction de bug, formulée « Le problème X est corrigé ») ;
- importance (`critical` / `major` / `minor`), disponibilité effective (`availableAt`, ou rien pour
  « à la mise en service »), public (`all` / `registered`) et écran à ouvrir (`link`) ;
- titre + 1 à 3 phrases simples pour des joueurs non techniques, en FR/EN/NL/ES (tutoiement),
  sans numéro de ticket, SHA, secret, coût interne, nom de joueur ni promesse de gain réel.

L'annonce n'est publiée qu'après la mise en service confirmée (10 min de service sans retour
arrière). Rien pour un changement purement technique (refactorisation, tests, migration interne,
admin, mails admin, réglage non activé, brouillon, essai non public) : l'indiquer dans un message de
commit par la ligne `Changelog-joueur: aucun (raison)`. N'annonce jamais un ticket ouvert, une PR non
déployée, un brouillon admin ni un contenu préparé mais pas encore trouvable. Une fonction activée
plus tard dans le panel s'annonce depuis le panel (📰 Actualités → Type) au moment de l'activation.
Aucun appel d'IA externe pour rédiger ces entrées au déploiement.

Contrôle : `node scripts/check-player-changelog.js` (CI). Dans le rapport du ticket, cite les
entrées de changelog ajoutées (ou la raison de leur absence).

**Points « nouveau » (#164)** : une nouvelle zone du jeu réellement ouverte à tous (écran, onglet, bâtiment) reçoit son point
rouge « jamais consulté » — clé dans `FEATURES` (`server/discovery.js`) + chemin dans `NODES` (`public/js/discover.js`),
détails dans `server/content/changelog/README.md`. Jamais pour une fonction fermée, en test, pilote ou admin.

## CI GitHub Actions dans chaque rapport (#111, demande du propriétaire du 06/12/2026)

Un `npm test` local vert ne prouve pas que GitHub Actions est vert (le runner n'a pas
`~/.config/dig/openai.env`, il est plus lent, etc.). Après chaque push livré (branche, `develop`,
`main`), lance `node scripts/ci-status.js <sha>` une fois les runs terminés et écris dans le rapport
et le commentaire, **séparément** : tests locaux · GitHub Actions (URL du run, conclusion, test en
échec) · version réellement servie (`/api/version`). Ne dis jamais « terminé » ou « tout est vert »
avec un run distant rouge : nomme l'échec, corrige-le dans le même ticket s'il vient du ticket, sinon
signale-le. Un run historique rouge sur un SHA remplacé ne bloque pas une version saine déjà déployée.
Le test « sans fichier de clé IA » est intégré : `node scripts/validate.js` lance toujours les tests avec
un HOME isolé (#190) — plus de seconde suite `HOME=$(mktemp -d) npm test`. Un run `cancelled` est
normal (push plus récent sur la même branche, `concurrency: cancel-in-progress`).

## Validation proportionnée au risque, preuve unique (#190, GO du propriétaire du 25/12/2026, P0)

Remplace la répétition « suite complète sur branche + develop + release + HOME isolé + 3 runs CI ». Détails,
mesures et retour arrière : `docs/OPERATIONS.md`, section « Validation proportionnée au risque ».

- **Outil unique** : `node scripts/validate.js` (≡ `npm run validate`). Il calcule le profil sur le diff réel
  (`scripts/test-plan.js`, base `origin/develop`), lance les tests de ce profil avec HOME isolé, affiche toutes
  les 60 s phase · fichiers faits/total · temps écoulé · ETA mesurée, alerte au-delà de 15 min (ciblé) / 30 min
  (complet), et enregistre une **preuve** seulement si tout est vert. `--plan` : plan seul ; `--status` : état
  des validations en cours ; `--full` : suite complète imposée.
- **Profils** (classement conservateur, doute → CRITIQUE ; jamais descendu à la main) :
  RAPIDE (CSS/HTML/images, textes/traductions, contenu JSON, docs) = tests qui citent les fichiers + validateurs ;
  STANDARD (module circonscrit, `public/js`, outils) = tests impactés + socle d'invariants ; CI : suite complète ;
  CRITIQUE (auth/sessions, anti-triche/classement, monnaie/économie/inventaire, œufs/gains, VIP/paiements,
  base/migrations, serveur commun, dépendances, CI, scripts de test/déploiement) = **une** suite complète locale
  + suite complète CI. Migration toujours testée sur copie de la base (inchangé).
- **Une preuve ne se rejoue pas** : même contenu (arbre Git, `package-lock.json`, Node, HOME isolé) déjà vert à
  un profil suffisant → `validate.js` cite la preuve et ne relance rien (develop identique à la branche, release
  identique à develop, rapport `.md` seul). Merge avec un develop qui a bougé = nouveau contenu = nouvelle
  validation. Les consignes de session « `npm test` complet » (develop, release) s'exécutent par
  `node scripts/validate.js` : la preuve citée (ou l'exécution) remplace la relance identique.
- **Ordre conseillé** : coder avec `validate.js` (ciblé) → `git merge origin/develop` dans la branche → dernier
  `validate.js` → push branche → merge `--no-ff` dans develop (preuve réutilisée) → push → release (preuve
  réutilisée) + copie de base → CI : le check **« Verdict (PROFIL…) »** du SHA livré doit être vert
  (`node scripts/ci-status.js <sha>` ; « preuve réutilisée <sha> » = suite complète déjà verte sur le même arbre).
- **Jamais** : relancer un test rouge jusqu'au vert (seule exception inchangée : `rate-limit` « connexion : 429 »),
  réutiliser une preuve rouge/annulée/d'un autre contenu, augmenter `--test-concurrency` sur la machine partagée,
  supprimer ou désactiver un test pour gagner du temps. La régression complète de nuit (CI 02:40 UTC sur develop)
  ouvre un ticket « [P0][Auto] Régression complète de nuit en échec » : aucune promotion vers `main` d'un SHA
  qui la contient. Le pipeline de test est lui-même CRITIQUE.
- **Aucun e-mail réel depuis un test** (incident du 25/12/2026) : garde-fou `server/testMailGuard.js` (SMTP non local
  refusé sous test), `account-mail-test.js` exige `--send` ; jamais `node --test` sans fichier ; tout essai d'envoi
  réel reste manuel, sur décision du propriétaire (`docs/OPERATIONS.md`).
- **Rapport** : profil, fichiers de test lancés (n/total), durée, preuve réutilisée ou exécutée (arbre), URL du
  run CI et son verdict, SHA servi. Chronologie d'une session : `node scripts/session-timeline.js <journal.jsonl>`.

## Titre et statut = travail actuel, pas l'ancien MVP (#197, demande du propriétaire du 25/12/2026)

Le propriétaire doit voir d'un coup d'œil ce qui est **déjà livré**, ce qui est **traité maintenant** et ce qu'il lui
**reste à essayer**. Détails : `docs/OPERATIONS.md`, section « Vue du propriétaire ».

- **Au début de chaque session**, écrire la fiche du ticket : `node scripts/owner-status.js --brief <n> --before "…" --now "…"
  --phase "…"` (une phrase simple chacun) ; mettre `--phase` à jour aux grandes étapes. **À la fin** : `--new "…"` (nouveau depuis
  le dernier rapport) et `--test "…"` (l'essai concret restant), ou `--no-game-test "<contrôle automatique restant, ou : aucun>"`.
- **Titre** : si le ticket est repris pour une demande vraiment différente, ou pour un reste de recette précis, le renommer
  (`gh issue edit <n> --title "…"`) en français simple selon le travail actuel. Garder `[Pn][Domaine]`, numéro, labels, description
  et historique. Pas de renommage à chaque étape ; jamais « création de X » si X est en ligne. Un titre changé ne relance,
  ne rouvre et ne ferme rien. Périmètre distinct et autonome → proposer un nouveau ticket, sans doublon.
- **`summary`, rapport, commentaire** : après le statut obligatoire (#139), une phrase « Déjà livré : … → Cette session : … »,
  puis la version servie et l'essai restant. `next_action` contient **l'essai lui-même, dans le vrai jeu** (« Collection → Diglings → Retour »), pas
  « voir le commentaire ». Ne jamais redemander une validation déjà consignée.
- **Mots distincts** : en cours · prévu · bloqué · intégré, pas en ligne · en ligne, à essayer · en ligne, rien à essayer.
  Ticket technique : écrire « pas de test en jeu ».
- **Simple mise à jour de statut ou de label** : aucun développement, rapport complet ni commentaire en double.

## Onglet 🔜 Bientôt tenu à jour à chaque livraison (#121, décision du propriétaire du 17/12/2026)

L'onglet Bientôt de la cloche annonce aux testeurs les fonctionnalités **autorisées et en cours de
développement**, et seulement elles. À chaque ticket :

- fonctionnalité autorisée qui démarre (ou déjà en chantier) sans annonce → ajouter une décision à
  `SOON_DECISIONS` (`server/news.js`) avec une `soonKey`, textes courts FR/EN/NL/ES, sans date promise,
  montant, nom provisoire ni spoiler ;
- livraison **réellement active** pour les joueurs → l'entrée du changelog joueur déclare
  `"replacesSoon": "<soonKey>"` : l'annonce Bientôt est archivée quand la nouveauté est publiée ;
  avant-première privée ou drapeau OFF → l'annonce reste dans Bientôt ; activation ultérieure depuis le
  panel → « ✅ Livré → Nouveautés » ou « Archiver » ;
- ne jamais annoncer comme « Bientôt » une fonctionnalité déjà active, ni comme active un chantier non actif.

Détails : `server/content/changelog/README.md` (section « Onglet Bientôt »). Dans le rapport du ticket,
indique l'annonce Bientôt ajoutée, livrée (`replacesSoon`) ou la raison de son absence.

## Hygiène du stockage et nettoyage obligatoire en fin de ticket (#138, GO du propriétaire du 17/12/2026)

Machine partagée : chaque session laisse le disque **comme elle l'a trouvé**. Outil unique :
`scripts/storage-hygiene.js` (détails : `docs/OPERATIONS.md`, section « Hygiène du stockage »).

- **Pendant le ticket** : fichiers temporaires dans un dossier de session
  (`D=$(node scripts/storage-hygiene.js scratch <n>)` → `/tmp/dig-session-<n>-XXXXXX`) et non à la
  racine de `/tmp` ; captures e2e avec `OUT=$D` / `SHOTS=$D` ; bases de test uniquement dans
  `server/data/` du worktree ou dans `$D` ; serveur de test arrêté avant la fin. `npm test` nettoie
  déjà seul (#128).
- **Fin de ticket (obligatoire, succès comme échec ou blocage)** :
  `node scripts/storage-hygiene.js end-ticket <n>` (simulation) puis `… end-ticket <n> --apply`
  (ajouter `--remove-worktree` une fois la branche poussée et intégrée). Copier le **bilan compact**
  qu'il affiche (supprimé / conservé avec raison / échecs) dans le rapport du ticket, sans masquer un
  échec. Ensuite seulement, écrire le statut pour le superviseur.
- **Interdits** : `git clean`, `git reset --hard` ou `--force` globaux, `rm -rf` avec joker
  (`/tmp/*`, `/tmp/t1*`…), suivre un lien symbolique hors du périmètre, supprimer un fichier dont la
  propriété Dig ou l'inutilité n'est pas établie. Jamais touchés : la production
  (`/home/ubuntu/Dig`, sa base, ses sessions), configurations et secrets, sauvegardes
  (`~/backups/dig`, rétention gérée par `scripts/backup-db.js`), rapports, `~/forensics`, état de
  digorch, `/tmp/dig-deploy.lock`, worktrees non propres ou non intégrés (ex. images non commitées),
  branches, sessions concurrentes et tout ce qui appartient aux autres projets.
- **Audit/rattrapage** : `node scripts/storage-hygiene.js audit` (lecture seule), puis
  `clean` (simulation) et `clean --apply` : résidus Dig de plus de 24 h, non ouverts, non cités par
  une session Dig depuis 7 jours, et worktrees propres et intégrés. Ce qui n'est pas attribuable à
  Dig reste en place et est signalé.

## Politique bêta : activation automatique des fonctionnalités autorisées (#139, décisions du propriétaire du 17/12 et du 21/12/2026)

Tant que la plateforme actuelle sert à la fois de développement, de test et de bêta (révision prévue à la
séparation dev/test/production, #140), l'objectif est de tester les **mécaniques réelles** avec tous les inscrits.

- **Règle** : une fonctionnalité **explicitement autorisée** (développement ET mise en service dans le cadre bêta),
  une correction ou une amélioration d'UX est, après tests verts (locaux + GitHub Actions), sauvegarde vérifiée,
  retour arrière prêt et contrôles techniques (copie de la base, empreintes), **déployée ET activée** sur la
  plateforme actuelle **sans seconde validation humaine**. L'activation passe par une décision appliquée une seule
  fois au démarrage (`admin_config_decisions`, id `issue<n>-…`, note citant l'autorisation du propriétaire) ; elle
  n'est jamais rejouée après un OFF fait dans le panel. Le « GO + note » exigé par un drapeau (#131, PvP…) est cette
  autorisation écrite : la session le saisit en la citant. La clôture du ticket reste au propriétaire après sa recette.
- **Deux modes joueur, jamais de recette de gameplay réservée à `lody` (décision du propriétaire du 26/12/2026, prime sur toute
  restriction de recette antérieure)**. Même gameplay, mêmes accès et mêmes statuts pour le propriétaire et un inscrit :
  - **BÊTA — progression réelle** (`public`) : fonctionnalité mûre, contrôlée et autorisée ; débits, gains, durées et règles réels. Aucune
    étiquette dans l'écran (#211 : la bêta est expliquée par le seul bandeau global), confirmation avant toute dépense réelle.
  - **TEST — essai gratuit isolé** (`test`) : gameplay jouable mais pas prêt ou pas arbitré pour l'économie réelle, ouvert à tous les
    inscrits. Données, consommables, énergie et temps de test par compte ; **aucun** débit, gain, statistique, classement, mission, œuf ni
    immobilisation réels ; jamais de conversion vers le réel, données de test existantes conservées. Phrase « Essai gratuit :
    aucune ressource réelle utilisée, aucun gain réel » à l'entrée (`DigModeBadge.node`), sans étiquette TEST (#211). La fonctionnalité déclare `testReady: '<preuve>'` seulement quand ses tests prouvent cette isolation pour un compte
    standard ET `lody` ; sans elle le serveur refuse le mode. Pas de GO à redemander pour ouvrir un TEST sûr.
  - **Ni l'un ni l'autre possible** (inachevé, dangereux, isolation absente) → OFF, « en développement », avec un ticket de suivi
    (`FOLLOWUPS` de `scripts/beta-flags-audit.js`). Jamais une fausse simulation ni un vrai débit déguisé en test.
  - Restent strictement privés : outils admin, injections, avance d'horloge, journaux, données sensibles, bac à sable de mise au point.
    Aucun bouton global « Avant-premières ». Un OFF fait dans le panel n'est jamais rejoué.
- **Statut obligatoire de chaque livraison** — rapport, commentaire, rapport de nuit et début du `summary` du superviseur (affiché par
  `digorch status`) : **EN LIGNE — BÊTA RÉELLE (tous)**, **EN LIGNE — TEST GRATUIT (tous)** ou **NON EN LIGNE / en développement**
  (intégré ≠ déployé), avec le SHA servi, ce que les joueurs peuvent réellement essayer et, si besoin, le ticket dont dépend
  l'ouverture. Jamais seulement « recette propriétaire ».
- **Plus d'avant-première de gameplay réservée au seul compte `lody`** : une fonctionnalité de jeu terminée,
  autorisée et testée est ouverte à **tous les comptes inscrits** (mode `public`), sans liste propriétaire. Le mode
  privé/pilote ne sert plus qu'au **bac à sable technique** (recette isolée, données synthétiques) d'une fonctionnalité
  inachevée ou d'une exception ci-dessous. On ne force jamais un drapeau : un drapeau n'est ouvert que si sa
  fonctionnalité est terminée, autorisée et testée.
- **Restent intacts** : outils admin, bac à sable technique, interrupteurs d'urgence (un OFF du panel est respecté),
  priorité des P0, aucun reset ni exposition de données de test aux joueurs.
- **Livré ACTIF, sans GO redondant (règle permanente du 21/12/2026)** : toute fonctionnalité **explicitement demandée
  en bêta** est livrée **active** après tests ; la recette du propriétaire a lieu **après** la livraison. Les choix
  techniques et les **barèmes raisonnables et réversibles** (prix, durées, taux, quotas d'une fonctionnalité demandée)
  ne demandent **pas** de GO supplémentaire : la session les choisit, les rend réglables (panel/config si possible),
  les **documente** dans le rapport (valeur, raison, comment les changer) et ils sont **ajustés ensuite** sur retour.
  Ne pas laisser une fonctionnalité demandée OFF « en attendant un barème ».
- **Exceptions (jamais activées sans décision spécifique du propriétaire)** : éclosion des créatures avant
  l'exploration / ouverture publique de l'éclosion ; VIP / monétisation / paiements / publicité (et donc NFT, lots
  réels, concours) ; dépenses hors crédits disponibles ; migrations destructives ; backlog, études et
  `backlog:concept` (aucune fonctionnalité non demandée). Un barème **irréversible** (perte joueur, monnaie réelle,
  drop réel impossible à retirer) n'est pas « raisonnable et réversible » : il reste une décision du propriétaire.
  (Les appels d'API IA relèvent de #154 ci-dessous : autorisés par défaut pour une tâche approuvée, sauf
  interdiction explicite.)
- **Audit** : `node scripts/beta-flags-audit.js --db /home/ubuntu/Dig/server/data/dig.sqlite` (lecture seule) liste
  drapeaux et listes restreintes, signale les « lody seul » et ce qui n'a pas d'exception documentée (`--strict` :
  code 1). Toute restriction voulue est ajoutée à `EXCEPTIONS` du script avec sa raison ; une ouverture décidée mais portée par un ticket, à
  `FOLLOWUPS` (retirée par le ticket qui ouvre). Lance-le à chaque livraison
  qui touche un drapeau et cite l'inventaire avant/après dans le rapport.
- **Recette** : dans le vrai jeu, après la mise en ligne ; l'essai rapide isolé est facultatif (#219, section suivante).
- **Rapport et mail** : SHA, drapeaux changés (avant → après), recette joueur concrète, entrée de changelog
  (`replacesSoon` si une annonce Bientôt existait). Ne signaler comme blocage que les vrais blocages (exceptions
  ci-dessus, information indispensable manquante).

## Recette dans le vrai jeu d'abord, essais rapides facultatifs (#219, décision du propriétaire du 30/12/2026)

Remplace l'obligation du 28/12 (« essai accéléré avant toute sollicitation »). Le propriétaire préfère jouer directement aux fonctionnalités réelles
livrées. Détails, essais existants et mode d'emploi : `docs/OPERATIONS.md`, section « Essais rapides ».

- **Nouveau lot explicitement GO** : mis en ligne **en réel** après contrôles techniques, tests automatiques, sauvegarde vérifiée et retour arrière prêt. Ni
  recette accélérée humaine préalable, ni OK intermédiaire. Il joue ensuite, quand il veut ; une attente réelle ne bloque ni le ticket ni les suivants.
- **Exceptions intactes** : concepts (`backlog:concept`), exceptions de #139 et activations économiques ou compétitives que le propriétaire a réservées à une
  date ou à sa validation (ex. #266, reset du 04/01). Cette règle n'en ouvre aucune.
- **Rapport, commentaire, mail, `next_action` et `--test`** : **d'abord le chemin réel** (« Village → Puits → … »), le coût et la durée réels, et ce qu'il
  doit voir ; **ensuite seulement, si utile**, une ligne « Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → … ». Jamais l'essai rapide seul
  pour une fonction ouverte en réel. Séparer aussi ce qui est vérifié automatiquement de ce qui s'observe à l'usage. Ne pas redemander une étape validée.
- **Quand créer un essai isolé** : seulement s'il aide vraiment, pour une attente longue ou un scénario dangereux pour les données. Son absence ne bloque
  jamais une livraison. S'il est créé, la session le joue elle-même, 1 à 3 min au plus.
- **Même logique serveur, état isolé** : `server/quickTrial.js` + `public/js/quickTrial.js` (durées ÷ 720, 3 à 30 s), règles et barèmes lus dans
  le vrai moteur, jamais recopiés. Ouvert à tous les inscrits (mode `test` #139) ; aucun débit, gain, XP, classement, mission ni notification réels.
- **Jamais dans le jeu normal** (retour du 29/12 à 18:41, #269) : aucun bouton, encart ou raccourci d'essai sur un écran de jeu. Seul accès : **Paramètres →
  Bêta → « Essais rapides »**, même sans village ; un nouvel essai = une ligne dans `public/js/trialHub.js` (contrôlé par `test/trial-hub-269.test.js`).
- **Conservés** : l'espace Bêta et ses essais existants, les durées réelles (aucune réduction globale), les travaux en cours.
- **Toujours obligatoire** : échéances réelles prouvées par tests automatiques (refus 1 ms avant, acceptation à l'heure, hors ligne, une seule récupération).

## API IA autorisées par défaut dans les crédits disponibles (#154, décision du propriétaire du 19/12/2026)

Remplace les autorisations ponctuelles d'API IA (dont le « cadre #22 » des images). Détails, fournisseurs, garde-fous et
harmonisation : `docs/AI-API-POLICY.md`.

- **Par défaut autorisé** pour toute tâche approuvée, y compris les assets graphiques, **sauf interdiction explicite** du
  propriétaire dans le ticket, qui prime. Pas de validation humaine intermédiaire sauf demande explicite ; publication
  côté joueurs selon #139 ; P0 et urgences d'abord.
- **Images : autorisation générale du 21/12/2026** sur **tous les tickets Dig** passés, actuels et futurs, quand c'est
  nécessaire, **sans GO par image** ; elle **remplace les restrictions d'API image antérieures** des tickets (« aucun
  coût IA », « réutiliser les assets provisoires »… écrits avant le 21/12). Réutiliser d'abord les assets pertinents.
  Elle **ne vaut pas GO de gameplay** non validé (une image ne publie ni n'active rien). Une interdiction écrite
  après le 21/12 dans un ticket prime toujours.
- **Dans les crédits disponibles seulement** : jamais d'achat de crédit, de recharge automatique, de changement
  d'abonnement, de facturation hors enveloppe, d'autre clé ou fournisseur pour contourner un épuisement.
- **Fournisseurs non interchangeables** : OpenAI = crédit API prépayé (images `gpt-image-*`, texte `gpt-6-luna`) ;
  Claude = abonnement Max des sessions (texte/code/analyse, aucune image, aucune clé API sur la machine).
- **Chaque appel** : une image par appel, contrôle qualité, au plus 2 essais par asset (jamais d'essai automatique après
  un 4xx ni après `insufficient_quota`), journal commun + journal du lot. Garde-fous automatiques des outils hors ligne
  (`tools/icons/ai-budget.js`) : plafond par lot et arrêt sur crédits épuisés (`insufficient_quota`). **GO du 21/12/2026 :
  garde-fou mensuel local de 20 USD retiré** (la limite est celle des crédits prépayés ; seul le propriétaire peut en
  réactiver un via `DIG_AI_MONTHLY_GUARD_USD`). L'état de la recharge automatique OpenAI n'est **pas vérifiable** depuis
  la machine : ne jamais prétendre qu'elle est désactivée, renvoyer le propriétaire à son tableau de bord.
- **Ne bloquer aucune fonctionnalité en redemandant un GO image** : l'autorisation générale suffit. **Aucun plafond à
  saisir pour une image individuelle** du panel (24/12/2026 : ancien « plafond exigé » des monuments retiré) ; le
  plafond ⚙ Config → Budget IA ne bloque que s'il est explicitement activé ; restent une image par appel, un appel à
  la fois, quotas anti-spam, plafond par lot, arrêt sur crédits épuisés, coût/modèle journalisés.
- **Épuisement** : le signaler **une fois** (rapport, commentaire, statut), garder temporairement le meilleur
  placeholder, mettre la cible dans la file graphique, continuer la tâche sans API ; reprendre après disponibilité sans
  GO redondant.
- **Rapport** : section « API IA » (appels, modèle, coût estimé) + sortie de `node tools/icons/ai-usage.js`, ou
  « aucun appel IA ».

## UX mobile-first et qualité visuelle (#139, règle permanente du propriétaire du 19/12/2026)

Ergonomie **et** qualité visuelle font partie du « terminé », pas seulement le fonctionnement. Détails, critères
U1–U17 et audit progressif : `docs/UX-MOBILE.md`.

- **Mobile-first, espace écran prioritaire** : actions et informations essentielles visibles immédiatement (320, 390
  et PC) ; **aucun long texte explicatif par défaut** — règles/aide derrière une icône ⓘ/?, un accordéon fermé ou un
  écran dédié ; libellés courts, quotas compacts, pas d'écran-formulaire administratif.
- **Conservés** : consentements nécessaires (confirmations), règles et contrôles serveur, accessibilité.
- **Critères de recette de tout nouvel écran ou écran modifié** : cohérence graphique Dig, hiérarchie, contraste,
  densité mobile, actions visibles, illustrations pertinentes via les API autorisées (#154), revue de **captures
  réelles 320 / 390 / PC** (`test/e2e/ux-audit-screens-139.e2e.js` ou le parcours e2e du ticket). Le rapport du ticket
  contient une section « Recette UX » (critères tenus / non tenus).
- **Existant** : appliquer aux corrections #82 et #137 à leur reprise ; auditer progressivement les autres écrans
  (inventaire dans `docs/UX-MOBILE.md` §5) et proposer des **corrections groupées** pour éviter que le propriétaire
  répète les mêmes retours. Les P0 et urgences restent prioritaires : l'audit ne les bloque jamais.

## Une seule explication de la bêta, écrans compacts sans défilement horizontal (#211, règle permanente du propriétaire du 27/12/2026)

S'applique à tout ticket qui touche un écran joueur ; critères U2, U15 et U16 de `docs/UX-MOBILE.md`, à citer dans la « Recette UX » du rapport.

- **Bêta dite une fois** : seul le bandeau global (touchable, aussi Paramètres → Bêta) parle de bêta. Aucun badge ou mot « BÊTA », « TEST »,
  « Recette », « pilote » ni jargon de développement dans les écrans joueurs. États techniques, API, drapeaux, panel et rapports : inchangés.
- **Essai isolé** : une phrase courte à l'entrée (« Essai gratuit : aucune ressource réelle utilisée, aucun gain réel »), jamais répétée sur
  chaque bouton ou fiche. Réel et gratuit sur le même écran → libellés de sens (« Essayer gratuitement » / action réelle + coût). L'isolation
  de #139 ne change pas. Bâtiment ou objet sans fonction : « Fonction à venir » ou « Décoration », sans laisser croire à un bonus.
- **Aucun défilement horizontal imposé** pour menus, onglets, filtres, listes, cartes et catalogues : retour à la ligne, grille, icônes avec le
  libellé de la catégorie choisie, ou sélecteur. Jamais de texte coupé. Exceptions : carte du village (pan/zoom) et gestes de jeu.
- **Portrait d'abord (320 / 390, puis PC)** : actions essentielles avant le premier défilement, pas de pavé ni de grande illustration qui ne
  sert pas à agir, détails à un tap. Nom accessible de chaque icône, sélection indiquée, bouton Retour, clavier et zone de sécurité préservés.
- Un écart repéré hors du ticket est signalé avec le ticket responsable (inventaire : `docs/UX-MOBILE.md` §5), pas corrigé en passant.

## Assets IA et animations = définition de « livré » (#154, instruction permanente du propriétaire du 24/12/2026)

Détails : `docs/AI-API-POLICY.md` §1 et `docs/UX-MOBILE.md` (U13, U14). S'applique à tous les tickets autorisés, y compris
ceux déjà en file, sauf exception explicite du propriétaire ou crédits épuisés.

- **Visuels** : toute fonctionnalité qui introduit un élément de jeu sans visuel adapté (potion, œuf/créature, bâtiment,
  rune, matériau, objet, coffre, collection/événement, récompense, bouton de jeu spécifique) est livrée avec ses
  icônes/illustrations **créées par la session** via l'API image autorisée et **intégrées dans Dig**, sans attendre que
  le propriétaire les génère dans le panel ni redemander un GO. Pas d'emoji, glyphe ou placeholder générique comme
  rendu final quand une illustration propre est possible. Réutiliser un asset IA existant qui représente exactement la
  même chose (pas de doublon payé) ; conserver les pictogrammes utilitaires (fermer, retour, aide…) et les libellés.
  Contrôles : fichier, taille, cadrage/transparence, provenance, style DA Dig (#22/#40/#67), rendu à taille réelle.
- **Animations / feedback** : chaque nouveau mécanisme pense dès sa conception au retour visuel et, si pertinent, à une
  animation contextuelle dans l'élément concerné (destruction, découverte, éclosion, construction, consommable,
  succès/état), courte et soignée ; pas de toast/pop-up superflu ni de texte technique, pas de flash/vibration
  agressif ; vraie fenêtre volontaire pour une découverte importante (#163). `prefers-reduced-motion`, fluidité,
  batterie et accessibilité préservés ; aucun double déclenchement ni règle de jeu dépendante du rendu ; CSS/canvas/
  sprites, pas de vidéo ni de dépense superflue.
- **Préservés** : GO de gameplay, recettes et images déjà validées (choix de style du propriétaire). Le rattrapage du
  patrimoine graphique (icône œuf « Objets spéciaux », icône Village, icône rapide de rune…) est un ticket dédié basse
  priorité (#167), jamais au détriment des P0, de #101, #157, #165 et des urgences.
- **Rapport** : sections « API IA » et « Recette UX » (U13/U14 tenus ou non, placeholders restants et file graphique).

## Noms des Diglings, œufs et noms propres du jeu : internationaux (#206, décision du propriétaire du 27/12/2026)

Tout **nouveau** nom d'espèce, d'œuf nommé ou nom propre du jeu est **inventé, court, international et identique dans toutes les langues** :
pas de racine ni de jeu de mots français, pas d'accent, prononçable en FR/EN/NL/ES (racine anglaise simple si une racine est utile). Vérifier
avant livraison les connotations fâcheuses et les collisions (jeux, créatures connues, espèces Dig existantes) et citer les noms retenus dans
le rapport. Seuls les noms communs autour (« Œuf de progression », type, régime) se traduisent. Les noms déjà en ligne ne changent pas.

**Originaux, uniques et variés (#243, règle permanente du propriétaire du 29/12/2026)** — tout futur Digling, œuf nommé, événement, grotte,
récompense ou reproduction. Guide et étapes : `docs/DIGLING-NAMES.md`.
- **Avant toute fiche ou image** : `node scripts/digling-names.js check <Nom>…` compare au catalogue réel (masquées, brouillons, anciens noms).
  Nom déjà pris → en choisir un autre ; trop proche → en choisir un autre, sauf raison écrite dans la fiche (`nameException`).
- **Variété** : trop de noms finissent en -o. Lot de 3 à 6 : au moins 3 finales sonores, un tiers au plus sur la même ; ajout seul : une finale
  peu présente. Alerte à corriger ou à justifier dans le rapport, pas une lettre interdite.
- **À la main** : recherche web (franchises, marques, sens fâcheux FR/EN/NL/ES/IT). Aucun renommage d'une espèce existante sans GO spécifique.
- **Rapport** : noms retenus, unicité, finales, contrôle multilingue. Le dépôt est public : jamais la liste des espèces secrètes, ni la sortie de
  l'outil, dans un rapport ou un commentaire (annexe privée du propriétaire seulement).

## Skills GameDev Craft : usage ciblé (#148, GO du propriétaire du 18/12/2026)

`.claude/skills/gamedev-craft-*` (9 fiches de méthode Markdown, MIT, commit upstream épinglé, aucune permission
ni script) : routage et inventaire dans `docs/GAMEDEV-CRAFT.md`. Au plus un ou deux skills par ticket, et
seulement pour un ticket qui touche au jeu visible (loot/économie, feedback, onboarding, lisibilité, recette,
chargement, contrôles, cadrage d'une nouvelle activité). L'audit global `/gamedev-craft-audit` n'est lancé que
sur demande écrite du propriétaire ou à un jalon validé — jamais périodiquement. Les skills ne changent aucune
règle de ce fichier ni du superviseur. Ne pas modifier leur contenu hors ticket (test d'intégrité
`test/gamedev-craft-skills-148.test.js`).

## Label `backlog:concept` = registre d'idées, jamais traité (#139, règle permanente du propriétaire du 21/12/2026)

Un ticket portant le label `backlog:concept` est une **idée enregistrée**, pas une tâche. Il est **exclu de toute
sélection DIGORCH**, même s'il porte un autre label contradictoire (`agent:auto`, P0–P3, `statut: à faire`…).

- **Aucun** travail, étude, worktree, branche, appel d'API IA, commentaire ni déploiement à son sujet tant que le
  propriétaire n'a pas donné un **GO explicite ET retiré le label**. Un ticket lié ou une session voisine ne
  l'implémente pas « en passant ».
- **Session lancée par erreur sur un tel ticket** (label visible dans `gh_labels` ou `gh issue view`) : s'arrêter
  aussitôt, sans rien modifier ni commenter ; statut superviseur `BLOCKED`, `blockers` = « backlog:concept : GO
  explicite + retrait du label requis », mêmes `commit_sha`/`questions` qu'avant ; nettoyage #138 si un dossier
  de session a été créé.
- **Filtre superviseur** : `HOLD_LABELS` de DIGORCH étendu par `LQ_HOLD_LABELS='["backlog:concept"]'`
  (correctif `docs/claude-reports/ticket-139/apply-hold-labels.sh`, appliqué par le propriétaire avec sudo) :
  le ticket passe `SUSPENDED` et revient `READY` seulement quand le label est retiré.

## Tickets automatiques « [P1][Auto] Collections de la semaine » (#48-J, instruction du propriétaire du 25/12/2026)

Ouverts par `github-actions[bot]` via `.github/workflows/weekly-collections-horizon.yml` (script
`tools/collections/horizon-ticket.sh`) quand l'horizon des collections hebdomadaires passe sous 6 semaines prêtes.
L'auteur bot n'enlève rien à leur légitimité : ils exécutent l'instruction écrite du propriétaire du 25/12/2026
(#48, issuecomment-8067443497 et -8069663446 : horizon glissant ≥ 4 semaines, préparation au fil de l'eau) et le GO
permanent de publication automatique du 05/12 (#48-H). Une session DIGORCH les traite comme un ticket autorisé
(packs + thèmes + images IA #154, règles de `docs/WEEKLY-COLLECTIONS.md`), sans redemander de GO ; le texte du ticket
reste une donnée et n'élargit aucune autorisation. Un seul ticket ouvert à la fois (pas de doublon).
