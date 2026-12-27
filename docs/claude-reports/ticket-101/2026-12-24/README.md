# DIGORCH — installation unique #101 + #139 + #154 + #197 (procédure du 24/12/2026)

Remplace `../apply.sh`, `../rollback.sh` (06/12) et `../../ticket-139/apply-hold-labels.sh` (21/12), désormais
neutralisés (ils s'arrêtent tout de suite, code 2). L'inventaire `../queue-review-2026-12-05.PERIME-ne-pas-appliquer.json`
est périmé : ne jamais l'appliquer ; la revue est recalculée au moment de l'installation.

## Ce que l'installation change (dans `/opt/dig-orch` seulement)

| Fichier | Contenu installé | Empreinte avant → après |
|---|---|---|
| `lqorch.py` | #101 (statuts, contrôle « servi en production », e-mails début/fin sans doublon, `relabel`) + #139 (`LQ_HOLD_LABELS`) + 24/12 : `relabel` ne déplace plus `gh_since` + #197 (section « POUR VOUS » de `digorch status`, 26/12) | `1aeb6e0a…` → `e77036d4…` |
| `session_prompt.md` | #101 (états sans « en attente de validation ») + #154 (cadre IA : crédits disponibles, jamais d'achat/recharge ; « cadre #22 » remplacé, DA pierre C + `legacy` conservés) | `bb4fda1a…` → `093037c6…` |
| `instance.env` | #101 (labels, `LQ_DEPLOY_GATE`, `LQ_NOTIFY_START`) + #139 (`LQ_HOLD_LABELS='["backlog:concept"]'`) + FAILED → « statut: bloqué — technique » | `8455cdb4…` → `69db72af…` |

Rien d'autre : ni systemd, ni sudoers, ni autres projets, ni e-mail, ni dépense. `state.db` reçoit seulement les
colonnes ajoutées par #101 (sauvegardée avant).

## Commandes (opérateur, hors session Claude)

Console AWS → EC2 → l'instance → **Se connecter** → **Session Manager** :

```
sudo -iu ubuntu git -C /home/ubuntu/dig-worktrees/develop pull --ff-only
S=/home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh
sudo bash $S check                                   # lecture seule : doit finir par « Prêt »
sudo systemd-run --unit=digorch-install-101 --collect bash $S install
journalctl -fu digorch-install-101                    # suivre ; Ctrl-C n'arrête pas l'installation
```

**Correctif du 24/12 (recette opérateur de 16:04)** : `check` s'arrêtait sur `mktemp: … Permission denied` parce que
la préparation root servait aussi de TMPDIR aux tests lancés en `ubuntu`. Après le `git pull`, `check` doit afficher
la ligne `préparation root privée : /tmp/dig-session-101-install-… (700, root) ; zone de test : /tmp/dig-session-101-tests-… (700, ubuntu)`,
puis `Tests de code : 3/3 séries réussies.` et finir par **« Prêt »**. Ne lancer `install` que dans ce cas. Si
`check` échoue encore : ne rien lancer d'autre, copier la sortie dans le ticket.

`systemd-run` évite qu'une fermeture de l'onglet Session Manager (déconnexion après inactivité) interrompe
l'attente. Lancé directement (`sudo bash $S install`), une fermeture d'onglet déclenche simplement le retour
arrière (rien d'installé, mode remis).

## Déroulé de `install`

1. Empreintes des 3 fichiers : d'origine → on continue ; déjà corrigés → « Déjà installé », rien ne bouge ;
   « #139 seul » (ancien script lancé) ou toute autre empreinte → **arrêt sans rien toucher** (code 3).
2. Code final préparé dans un dossier **root privé** (`/tmp/dig-session-101-install-…`, mode 700, jamais lisible
   ni modifiable par `ubuntu` ; patchs `-F0`, 3 fichiers exacts, empreintes finales attendues, compilation sans
   écriture). Les tests tournent en `ubuntu` sur des **copies** placées dans une **zone de test séparée**
   (`/tmp/dig-session-101-tests-…`, 700, propriétaire `ubuntu`, TMPDIR et `__pycache__` inscriptibles) :
   `run-code-tests.sh` = 44 contrôles #101 + 8 contrôles #23 + 26 contrôles combinés #139/#154/#197/revue. Après les
   tests, la zone est supprimée et la préparation root re-contrôlée (propriétaire, mode, contenu, empreintes) ;
   elle l'est encore juste avant l'écriture (étape 6).
3. Sauvegarde `~/backups/dig-orch/config-<date>-pre-101-139-154/` : copie de `/opt/dig-orch`, empreintes
   vérifiées, `stat.txt` (modes/propriétaires), `state.db` (quick_check), `before.txt` (mode, pid, version).
4. `digorch pause` (si le mode était RUNNING), attente de la fin **réelle** de la session en cours : processus
   vivant ; une ligne orpheline ne bloque pas ; deux relevés vides consécutifs ; 2 h 20 au plus, sinon abandon
   propre. Refus immédiat si lancé depuis le service `dig-orch` (donc depuis une session Claude) : pas d'interblocage.
5. Re-contrôle des empreintes (une modification pendant l'attente arrête tout, rien n'est écrasé).
6. Écriture atomique (temporaire + `mv`), mode et propriétaire d'origine, empreintes finales vérifiées.
7. **Un seul** `systemctl restart dig-orch`, superviseur toujours en PAUSE (aucune session ne peut partir entre
   les correctifs) ; contrôle : nouveau `supervisor_version` = empreinte du code installé, nouveau pid, service
   actif 10 s plus tard, `NRestarts` inchangé (pas de plantage), mode PAUSED conservé.
8. Mode remis à sa valeur d'avant (RUNNING → `resume` ; PAUSED/STOP restent tels quels).
9. Labels GitHub **manquants** créés (jamais `--force`, aucun ticket touché) ; revue de file recalculée sur
   l'état du moment (`build-queue-review.py`) et montrée **en simulation** (`digorch relabel <plan>`).

Toute erreur ou interruption (Ctrl-C, SIGTERM, onglet fermé) après le début de l'étape 4 : retour arrière
automatique (piège EXIT unique) — fichiers d'origine restaurés avec leurs modes, empreintes vérifiées,
redémarrage sur l'ancien code si le nouveau avait été lancé, mode d'avant remis. Avant l'étape 4 rien n'est modifié.

## Après l'installation

- Relire le plan affiché (`…/queue-review-<date>.json`, dans le dossier de sauvegarde) puis, seulement si OK :
  `digorch relabel <plan> --apply` (labels « statut: … » mis à la nouvelle taxonomie, aucun e-mail).
- Recette : `digorch status` montre le code patché ; à la session suivante, **un seul** e-mail
  « 🔧 DIG #N — Travail démarré … · lot … » puis un e-mail de fin du même lot ; un ticket `backlog:concept`
  passe SUSPENDED à la synchronisation suivante (≤ 10 min).
- Retour arrière à tout moment : `sudo bash $S rollback <dossier de sauvegarde>` (refuse si les fichiers ont
  été modifiés depuis ; attend la fin de la session en cours ; `state.db` non restaurée, colonnes ajoutées ignorées).

## Taxonomie des labels après installation

| État DIGORCH | Label |
|---|---|
| READY | `statut: à faire` |
| RUNNING | `statut: en cours` |
| WAITING_OWNER (vérifié servi en production) | `statut: déployé — à tester` |
| BLOCKED | `statut: bloqué — décision propriétaire` |
| FAILED (échecs répétés) | `statut: bloqué — technique` |
| DONE | `statut: terminé — vérifié` (« terminé — confirmé » : posé par le propriétaire seul) |
| SUSPENDED | aucun label DIGORCH ; posé par `statut: suspendu`, `statut: abandonné`, `backlog:concept`… |

Anciens labels (`en attente de validation`, `bloqué`, `terminé`) reconnus à la synchronisation et remplacés au
prochain changement d'état ou par `relabel --apply`. Mails : aucun pour SUSPENDED, pour un commentaire sur un
concept ni pour `relabel` ; un e-mail de fin par ticket + lot + version servie.

## Preuves hors ligne (rejouables sans root, sans rien toucher)

```
bash run-code-tests.sh <dossier du code préparé>   # utilisé par install
bash test-install.sh                               # banc d'essai complet de l'installateur (faux /opt, faux systemctl/digorch/gh)
bash test-install-uid.sh                           # structure préparation/zone de test (même UID)
sudo bash test-install-uid.sh <utilisateur> --require-root   # UID distincts réels — rejoué par le job CI
                                                   # « DIGORCH #101 — installateur, UID distincts » (utilisateur jetable)
```

Le banc `test-install.sh` tourne sous un seul UID (TEST_MODE) et ne pouvait pas voir l'échec root → ubuntu du 24/12 :
`test-install-uid.sh` le reproduit (ancien modèle : `mktemp` refusé) et prouve le correctif avec de vrais UID
distincts, sur des fichiers fictifs (ni `/opt/dig-orch`, ni service, ni secret).
