# Skills GameDev Craft dans Dig (#148)

Skills Claude Code de conception de jeu, repris de https://github.com/ndragun92/gamedev-craft (MIT) au commit
audité `3657dd668099efae6ab61447f7cbbc8040020cee` (18/12/2026). Provenance, licence et empreintes :
`third_party/gamedev-craft/`. Contrôle d'intégrité : `test/gamedev-craft-skills-148.test.js` (dans `npm test`).

## Ce que c'est (et ce que ce n'est pas)

- Des **fiches de méthode en Markdown** (`.claude/skills/<nom>/SKILL.md`), découvertes par Claude Code au
  démarrage d'une session dont le dossier de travail contient `.claude/skills/` (dépôt Dig, worktrees).
- **Aucun** script, hook, outil autorisé (`allowed-tools`), accès réseau, dépendance npm ni mise à jour
  automatique. Elles ne donnent **aucune** permission : `CLAUDE.md`, les consignes du superviseur DIGORCH et
  les règles du ticket priment toujours (déploiement, changelog joueur, hygiène du stockage, politique bêta…).
- Coût mesuré : ≈ 490 jetons d'entrée de plus par session (liste des 8 descriptions invocables), rien d'autre
  tant qu'un skill n'est pas chargé ; un skill chargé ajoute 400 à 1 700 jetons.

## Inventaire (19 skills upstream) — retenus / écartés

| Skill | Décision | Motif pour Dig (clicker web 2D, mobile portrait, économie, collections) |
|---|---|---|
| `gamedev-craft-audit` | **Retenu — sur demande seulement** | Audit global d'un build. `disable-model-invocation: true` : jamais chargé spontanément, seulement par `/gamedev-craft-audit` (ticket ou jalon validé). |
| `gamedev-craft-loot` | Retenu | Coffres, tables de récompenses, collections, doublons, sécheresses : simulations à graine (#129, #147, #93). |
| `gamedev-craft-feedback` | Retenu | Retour de coup, alertes de ressource (pioche émoussée #145), mouvements réduits, clignotements. |
| `gamedev-craft-onboarding` | Retenu | Tutoriel (#79), aides contextuelles (#78), première minute. |
| `gamedev-craft-visual-readability` | Retenu | HUD, raretés, icônes (#67), lisibilité mobile. |
| `gamedev-craft-playtesting` | Retenu | Recettes reproductibles, outils de test isolés de la production, retours testeurs (#80). |
| `gamedev-craft-loading` | Retenu | Démarrage PWA, premier écran utile, échecs de chargement. |
| `gamedev-craft-controls` | Retenu | Tap/clic/clavier sur le bloc, perte de focus, raccourcis navigateur (lien avec anti-bot #91). |
| `gamedev-craft-vertical-slice` | Retenu | Cadrer une nouvelle activité (#142, village #136, créatures #135) avant de la construire. |
| `gamedev-craft-shipping` | Écarté | Doublon du circuit DIGORCH (déploiement, changelog joueur #102, rapports) ; risque de règles concurrentes. |
| `gamedev-craft-director` | Écarté | Orchestration multi-clients (Codex/Astra) concurrente de DIGORCH ; incite à déléguer. Phase 5 = proposition seulement. |
| `gamedev-craft-frame-pacing` | Écarté (pour l'instant) | Utile seulement si une saccade est signalée ; à réévaluer sur ticket de performance. |
| `gamedev-craft-audio` | Écarté (pour l'instant) | Sons déjà livrés (#97) ; à reprendre sur un ticket audio. |
| `gamedev-craft-coop` | Écarté | Sessions temps réel / reconnexion : Dig n'a que du multijoueur asynchrone (duels, compagnies, échanges). |
| `gamedev-craft-recovery` | Écarté | Points de contrôle, cinématiques : sans objet (aucun échec ni cinématique). |
| `gamedev-craft-encounters` | Écarté | Ennemis, boss : sans objet (à revoir si les combats de créatures #135 sont lancés). |
| `gamedev-craft-movement` | Écarté | Collisions, plateformes : sans objet. |
| `gamedev-craft-level-design` | Écarté | Niveaux et navigation spatiale : sans objet (le village #136 est une grille). |
| `gamedev-craft-character-animation` | Écarté | Personnages animés : sans objet. |

Non copiés non plus : `tools/install.py` (installateur Python, inutile : copie manuelle auditée), `tests/`, `docs/`
et `assets/` upstream (les captures ont une licence séparée).

## Routage minimal par type de ticket (phase 4)

Le skill se charge **seul** quand la demande correspond à sa description (Claude Code compare la tâche aux
descriptions) ; une session peut aussi le nommer (`/gamedev-craft-loot …`). Règle : **au plus un ou deux
skills par ticket**, choisis ci-dessous, et seulement si le ticket touche au jeu visible.

| Type de ticket | Skill conseillé |
|---|---|
| Coffres, drops, collections, doublons, économie, barèmes (étude) | `gamedev-craft-loot` |
| Retour visuel/sonore d'une action, alerte de ressource, effets, mouvements réduits | `gamedev-craft-feedback` |
| Tutoriel, aide, première partie, parcours invité → inscription | `gamedev-craft-onboarding` |
| HUD, icônes, raretés, lisibilité mobile, contrastes | `gamedev-craft-visual-readability` |
| Recette, outils de test, retours testeurs, analyse d'abandon | `gamedev-craft-playtesting` |
| Démarrage lent, écran blanc, PWA, chargement | `gamedev-craft-loading` |
| Clic/tap/clavier perdu, double déclenchement, focus, raccourcis | `gamedev-craft-controls` |
| Nouvelle activité ou mode à cadrer (étude, backlog game design) | `gamedev-craft-vertical-slice` |
| Audit global du jeu | `/gamedev-craft-audit` — **uniquement** sur demande écrite du propriétaire ou à un jalon validé |
| Admin, infra, sécurité, anti-bot serveur, DIGORCH, mails, migrations | aucun |

Interdits : audits périodiques automatiques, augmentation d'un plafond d'API, délégation à d'autres clients
(Codex…) depuis un skill, génération d'images payante. Les rapports et mails DIGORCH restent inchangés.

## Activation, retour arrière

- Les skills sont actifs dans toute session lancée **dans un dossier du dépôt qui les contient** (worktree
  d'un ticket basé sur `develop`). Les sessions DIGORCH démarrent dans `/home/ubuntu/Dig` (= `main`) : elles
  ne les verront qu'après la mise en production de ce commit (décision du propriétaire, #148).
- Retour arrière : `git revert <commit #148>` (ou supprimer `.claude/skills/gamedev-craft-*`,
  `third_party/gamedev-craft/`, ce document, le test et la section de `CLAUDE.md`). Aucune donnée, aucun
  réglage, aucun état du jeu n'est concerné.
- Mise à jour depuis l'upstream : manuelle, sur ticket, procédure dans `third_party/gamedev-craft/PROVENANCE.md`.
