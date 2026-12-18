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

## CI GitHub Actions dans chaque rapport (#111, demande du propriétaire du 06/12/2026)

Un `npm test` local vert ne prouve pas que GitHub Actions est vert (le runner n'a pas
`~/.config/dig/openai.env`, il est plus lent, etc.). Après chaque push livré (branche, `develop`,
`main`), lance `node scripts/ci-status.js <sha>` une fois les runs terminés et écris dans le rapport
et le commentaire, **séparément** : tests locaux · GitHub Actions (URL du run, conclusion, test en
échec) · version réellement servie (`/api/version`). Ne dis jamais « terminé » ou « tout est vert »
avec un run distant rouge : nomme l'échec, corrige-le dans le même ticket s'il vient du ticket, sinon
signale-le. Un run historique rouge sur un SHA remplacé ne bloque pas une version saine déjà déployée.
Teste aussi sans le fichier de clé IA : `HOME=$(mktemp -d) npm test`. Un run `cancelled` est
normal (push plus récent sur la même branche, `concurrency: cancel-in-progress`).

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
