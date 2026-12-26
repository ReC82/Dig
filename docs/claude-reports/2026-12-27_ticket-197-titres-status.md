# #197 — Titres et statuts : distinguer le déjà livré, le travail actuel et les essais restants

Ticket : https://github.com/ReC82/Dig/issues/197 · Rapport du 27/12/2026 · Classement : Après lancement

## 1. État réel

**Intégré dans `develop`, pas déployé séparément.** C'est de l'outillage et de la documentation, et le ticket demande de ne pas
toucher la production du jeu pour cela. Les fichiers partiront avec la prochaine livraison du jeu. **Pas de test en jeu.**

Déjà livré avant : rien pour ce ticket (les titres cités avaient été ajustés le 25/12). Cette session : la règle, une vue
claire pour toi, et son raccord prêt pour `digorch status`.

## 2. Ce que tu peux utiliser maintenant

```
node /home/ubuntu/dig-worktrees/develop/scripts/owner-status.js
```

La commande répond en une à deux secondes, sans rien modifier :

- **En cours** : déjà livré → maintenant → phase (avec le nombre de fichiers de test faits et le temps restant pendant une
  validation), ou « aucune session active » ;
- **À essayer en priorité** : les 5 livraisons en ligne les plus récentes, avec l'essai, la nouveauté et la version ;
- puis, séparément : en ligne sans essai précisé, intégré mais pas en ligne, bloqué, prévu (nouveau ou reprise).

« En ligne » est vérifié par rapport à la version réellement servie, pas seulement déclaré.

## 3. Changements

| Fichier | Contenu |
|---|---|
| `CLAUDE.md` | règle permanente : fiche au début et à la fin de session, titre selon le travail actuel, essai concret dans `next_action`, pas de rapport en double pour un simple label |
| `scripts/owner-status.js` | la vue, et `--brief` pour la fiche de chaque ticket |
| `docs/OPERATIONS.md` | section « Vue du propriétaire » |
| `test/owner-status-197.test.js` | 5 tests |
| `docs/claude-reports/ticket-101/2026-12-24/` | patch `lqorch.py.197.patch` ajouté à l'installateur unique de #101 |

**Titres.** Vérifié dans le superviseur installé : la synchronisation recopie le titre, sans changer l'état, la priorité, la date
d'attente ni envoyer d'e-mail. Un renommage ne relance donc rien ; deux contrôles le prouvent sur le code préparé. Les titres de
#48, #93, #136, #158, #165, #168 et #180 décrivent bien le travail actuel : aucun renommage.

**#187** est encore « à faire » dans la file alors que les Reliques sont déjà dans Amélios (livrées avec #192, `7f2f6fc`). La vue
l'indique maintenant comme une reprise déjà livrée.

## 4. Ce qui dépend encore de l'installation du superviseur

`digorch status` lui-même ne change pas : `/opt/dig-orch` est interdit aux sessions. La section « POUR VOUS » y apparaîtra quand
l'installateur de #101 aura été lancé par l'opérateur. Les commandes n'ont pas changé (`check`, puis `install` seulement si
« Prêt » s'affiche) : voir `docs/claude-reports/ticket-101/2026-12-24/README.md`. L'empreinte finale attendue de `lqorch.py`
devient `e77036d4…`.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE (classement automatique, à cause des scripts d'installation), 295/295 fichiers, 2263/2263 verts
  en 14 min 46 s, sur `7bad1c7`.
- **GitHub Actions, branche `7bad1c7`** : success, https://github.com/ReC82/Dig/actions/runs/52023232876. Le premier passage
  (`ce4cb1c`) était rouge : mon nouveau test créait son dossier temporaire sans l'outil prévu (#128). Corrigé.
- **GitHub Actions, `develop` `ff89f1a`** (code livré) : success, https://github.com/ReC82/Dig/actions/runs/52024927801.
- **Installateur de #101** : code préparé 78/78 contrôles ; banc complet hors ligne 50/50 ; job CI avec vrais comptes distincts vert.
- **`digorch status` avec le code préparé**, sur une copie de l'état réel : section « POUR VOUS » affichée.
- **Version du jeu servie** : `d3f9e6e`, inchangée.

Non vérifié : l'installation réelle sous `/opt` (réservée à l'opérateur). Impact sur les données des joueurs : aucun.

## 6. Limites

- La vue vaut ce que les sessions écrivent. Sans fiche, elle utilise le résumé et la prochaine action déjà enregistrés.
- 69 tickets en ligne attendent encore ta clôture ; certains ont déjà été validés en partie. Seuls les 5 plus récents sont
  détaillés, les autres sont listés par numéro.
- Tant que `CLAUDE.md` n'est pas déployé avec une prochaine livraison, la règle est transmise aux sessions par leur mémoire.

## 7. Choix faits seul

- Commande dans le dépôt plutôt que nouveau code dans le superviseur : elle marche avec l'ancien orchestrateur, et le raccord
  tient en une vingtaine de lignes. Il n'affiche rien en cas d'erreur et n'exécute jamais un fichier du dépôt en root.
- Raccord ajouté à l'installateur de #101 (pas encore lancé) : une seule opération pour toi au lieu de deux.
- Fiches rangées à part (`~/.local/state/dig-orch/briefs/`) : la base du superviseur n'est jamais écrite.

Changelog joueur : aucun (outillage). Bientôt : aucune annonce (pas une fonctionnalité de jeu). API IA : aucun appel.
Recette UX : sans objet.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Reste à réaliser

Lancement de l'installateur unique par l'opérateur, déjà suivi dans #101.

## Nettoyage (#138)

Dossier de session `/tmp/dig-session-197-…` (17 Mo) et worktree du ticket supprimés ; branche `feature/197-titres-status`
conservée. 0 échec à la simulation ; résultat final dans le commentaire du ticket.
