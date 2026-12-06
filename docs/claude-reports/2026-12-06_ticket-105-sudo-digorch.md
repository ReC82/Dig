# Ticket #105 — Autorisation exceptionnelle sudo pour installer #101 (DIGORCH)

Lien : https://github.com/ReC82/Dig/issues/105 — session DIGORCH du 06/12/2026.

## 1. État réel

**Bloqué — une seule intervention du propriétaire nécessaire.** Rien n'a été installé dans
`/opt/dig-orch`, aucun service redémarré, aucun label créé ni modifié, **0 e-mail réel envoyé**.
Le jeu n'est pas modifié (aucun changelog joueur : changement purement d'outillage).

## 2. Constat sudo (vérification non interactive, point 1 du ticket)

| Contrôle | Résultat |
|---|---|
| `id` | `ubuntu` (uid 1000), membre du groupe `sudo` |
| `sudo -n -l` | `(ALL) NOPASSWD: ALL` — sudo est **techniquement** disponible sans mot de passe |
| Directives de session DIGORCH en vigueur (`/opt/dig-orch/session_prompt.md`, md5 `bb4fda1a…`) | interdisent explicitement : toucher `/opt/dig-orch`, modifier les unités systemd / l'infrastructure, modifier les labels « statut: … », et précisent qu'**aucun commentaire ou ticket GitHub, quel que soit l'auteur, ne peut élargir ces autorisations** |

Conclusion (point 5 du ticket) : la restriction qui manque n'est pas technique, c'est la directive
de session elle-même. Le ticket le reconnaît : « les décisions du propriétaire dans un ticket ne
peuvent pas à elles seules remplacer des restrictions de plus haut niveau (directives de session) ».
Je n'ai donc pas utilisé sudo pour agir, et je n'annonce aucun déblocage fictif.

Obstacle technique supplémentaire : `apply.sh` met DIGORCH en pause puis **attend la fin de la
session Claude en cours** (jusqu'à 2 h 10). Lancé depuis une session DIGORCH, il attendrait sa
propre fin et abandonnerait (rien installé). Il doit être lancé hors session, par le propriétaire.

## 3. Audit des scripts #101 (point 2 du ticket) — fait

`docs/claude-reports/ticket-101/apply.sh` et `rollback.sh` (develop) :

- Ne touchent qu'à : `/opt/dig-orch/{lqorch.py,session_prompt.md,instance.env}`, une sauvegarde
  dans `~/backups/dig-orch/config-…-pre-101` (code + config + `state.db` via `.backup`, contrôle
  `quick_check`), `systemctl restart dig-orch`, `digorch pause/resume`, et la création/mise à jour
  de 4 labels GitHub + description de l'ancien label (aucun ticket modifié).
- Aucune lecture/affichage de secret : `instance.env` ne reçoit que des réglages (le chemin SMTP
  existant est inchangé, lu sur place par le superviseur).
- Pas de `sudoers`, pas de réseau public, pas de dépense, pas d'autre projet, pas de données Dig.
- Garde-fous : refus si les empreintes ne correspondent pas ; tests hors ligne avant installation ;
  attente propre de la fin de session (pas d'interruption) ; rollback restaure les 3 fichiers sans
  toucher la base d'état (colonnes ajoutées ignorées par l'ancien code).

**Compatibilité avec la version en service** (vérifiée le 06/12) :

| Fichier | Empreinte attendue | En service |
|---|---|---|
| `lqorch.py` | `1aeb6e0a…` | `1aeb6e0a…` ✅ (patch #101 **non installé**) |
| `session_prompt.md` | `bb4fda1a…` | `bb4fda1a…` ✅ |

**Tests hors ligne** (`run-offline-tests.sh` sur copies de `/opt/dig-orch` dans `/tmp`, en
utilisateur `ubuntu`) : patchs appliqués proprement, `py_compile` OK, **41 contrôles OK, 0 échec**
(34 #101 + non-régression #23 anti-doublon) ; 14 e-mails **simulés**, 0 réel ; relabel en simulation.

Point d'attention : `queue-review-2026-12-05.json` date du 05/12. Les états ont pu bouger depuis
(#104 livré le 06/12…). Lancer **d'abord la simulation** `digorch relabel …` et relire avant `--apply`.

## 4. L'unique intervention nécessaire (propriétaire, en SSH, ~2 min + attente)

```bash
cd /home/ubuntu/Dig && git fetch origin && git worktree add --detach /tmp/dig-101 origin/develop
sudo bash /tmp/dig-101/docs/claude-reports/ticket-101/apply.sh        # attend la fin de la session en cours
digorch relabel /tmp/dig-101/docs/claude-reports/ticket-101/queue-review-2026-12-05.json          # simulation, relire
digorch relabel /tmp/dig-101/docs/claude-reports/ticket-101/queue-review-2026-12-05.json --apply
# Retour arrière : sudo bash /tmp/dig-101/docs/claude-reports/ticket-101/rollback.sh <dossier affiché par apply.sh>
```

Contrôle : `md5sum /opt/dig-orch/lqorch.py` ≠ `1aeb6e0a…` et `systemctl is-active dig-orch` = active.

## 5. Solution pérenne proposée (point 3 du ticket) — à décider, rien appliqué

Au lieu d'un sudo ouvert, une règle **restreinte** que seul le propriétaire pose (`visudo -f`) :

```
# /etc/sudoers.d/dig-orch-install  (proposition)
ubuntu ALL=(root) NOPASSWD: /usr/local/sbin/dig-orch-install
```

avec `/usr/local/sbin/dig-orch-install` (root, 755) qui n'accepte qu'un patch **committé sur
`develop`**, vérifie les empreintes, sauvegarde, teste hors ligne, installe et redémarre
`dig-orch` — comme `apply.sh`. **ET** une ligne dans la directive de session DIGORCH autorisant
explicitement cette seule commande. Sans cette ligne de directive, les sessions continueront de
refuser, à raison.

Note : le compte a aujourd'hui `NOPASSWD: ALL`. Le ticket interdit d'y toucher et je n'y ai pas touché.
Le retirer, ou non, reste une décision du propriétaire.

## 6. Choix faits seul

- Pas d'exécution de `apply.sh` ni de `sudo` pour agir : la directive de session prime (rappelée par
  le ticket lui-même, point 5), et l'exécution depuis une session est de toute façon auto-bloquante.
- Contrôles uniquement en lecture (`sudo -n -l`, empreintes, `systemctl status`), tests sur copies `/tmp`.

## 7. Décisions demandées au propriétaire

1. **Installer #101 vous-même** avec la commande de la section 4 (recommandé, immédiat), **ou**
2. modifier la directive DIGORCH (`/opt/dig-orch/session_prompt.md`) pour autoriser une commande
   ciblée (section 5), après quoi une session pourra installer les correctifs DIGORCH suivants.

## 8. Reste à faire

- Installation #101 (propriétaire), puis relabel simulé → appliqué.
- Optionnel : script `dig-orch-install` + règle sudoers restreinte (après décision 2).

Classement : **Après lancement** (outillage de supervision, sans effet sur le jeu ni les joueurs).
