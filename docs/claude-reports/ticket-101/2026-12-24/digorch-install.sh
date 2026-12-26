#!/usr/bin/env bash
# DIGORCH — installation UNIQUE et réversible des correctifs #101 (statuts, contrôle de livraison, e-mails)
# + #139 (label backlog:concept → SUSPENDED) + #154 (consigne IA) + #197 (vue du propriétaire dans status) + correctif de revue du 24/12/2026.
# Remplace apply.sh (05–06/12) et apply-hold-labels.sh (#139), qui ne doivent plus être lancés.
#
# À lancer par un OPÉRATEUR, HORS de toute session Claude (console AWS → Session Manager), par exemple :
#   sudo systemd-run --unit=digorch-install-101 --collect \
#        bash /home/ubuntu/dig-worktrees/develop/docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh install
#   journalctl -fu digorch-install-101          (l'installation continue même si l'onglet se ferme)
#
# Sous-commandes :
#   check            lecture seule : empreintes, mode, sessions, préparation + tests du code (rien n'est modifié)
#   install          installation complète (étapes 1 à 9 ci-dessous)
#   rollback DOSSIER retour au code d'avant, depuis la sauvegarde affichée par install
#
# Garanties :
#  - empreintes MD5 exactes des 3 fichiers avant TOUT changement ; une empreinte inattendue (configuration
#    concurrente, #139 seul déjà appliqué…) arrête tout, rien n'est écrasé ; re-contrôle juste avant l'écriture ;
#  - code préparé dans un dossier root privé (700, jamais accessible à l'utilisateur de test), patchs appliqués sans approximation (-F0), empreintes finales
#    attendues, puis 78 contrôles hors ligne AVANT la pause, lancés en $RUN_AS sur une COPIE placée dans une
#    zone de test privée séparée ; empreintes de la préparation re-contrôlées après les tests et avant l'écriture ;
#  - sauvegarde vérifiée (empreintes + modes/propriétaires + copie de state.db avec quick_check) ;
#  - pause de DIGORCH, attente de la fin RÉELLE de la session en cours (processus vivant), sans interblocage :
#    refus de démarrer depuis le service dig-orch / une session Claude, ligne de session orpheline ignorée,
#    délai maximal puis abandon propre ;
#  - écriture atomique (fichier temporaire + rename) avec mode et propriétaire d'origine ;
#  - UN seul redémarrage de dig-orch (instance.env n'est relu qu'au démarrage), service redémarré EN PAUSE
#    (aucune session ne peut partir entre les correctifs), contrôle du nouveau code puis retour au mode d'avant ;
#  - piège ERR/INT/TERM/HUP : toute erreur ou interruption après le début de l'écriture restaure les 3 fichiers
#    (empreintes vérifiées), redémarre si besoin et remet le mode d'avant ; avant l'écriture, seul le mode est
#    remis ;
#  - labels GitHub : seuls les labels MANQUANTS sont créés (jamais --force, aucun ticket modifié) ;
#  - revue de file recalculée sur l'état du moment et montrée EN SIMULATION ; jamais appliquée par ce script,
#    l'inventaire du 05/12 est refusé.
# Aucun e-mail, aucune dépense, aucune modification de systemd/sudoers/autres projets.
set -Eeuo pipefail
umask 022
HERE=$(cd "$(dirname "$0")" && pwd)
P101=$(cd "$HERE/.." && pwd)
OPT=${DIGORCH_OPT:-/opt/dig-orch}
STATE=${DIGORCH_STATE:-/home/ubuntu/.local/state/dig-orch}
BACKUPS=${DIGORCH_BACKUPS:-/home/ubuntu/backups/dig-orch}
UNIT=${DIGORCH_UNIT:-dig-orch}
RUN_AS=${DIGORCH_RUN_AS:-ubuntu}
REPO_DIR=${DIGORCH_REPO_DIR:-/home/ubuntu/Dig}
GH_REPO=${DIGORCH_GH_REPO:-ReC82/Dig}
VERSION_URL=${DIGORCH_VERSION_URL:-http://127.0.0.1:3000/api/version}
WAIT_MAX=${DIGORCH_WAIT_MAX:-8400}      # 2 h 20 : une session est coupée au plus tard à 2 h 00
POLL=${DIGORCH_POLL:-30}
TEST_MODE=${DIGORCH_TEST_MODE:-0}       # 1 = banc d'essai hors ligne (pas de root, faux systemctl/digorch/gh)
CGROUP_FILE=${DIGORCH_CGROUP_FILE:-/proc/self/cgroup}
FILES=(lqorch.py session_prompt.md instance.env)
declare -A ORIG=([lqorch.py]=1aeb6e0aa0e3bccec1c643a75cca4f4b [session_prompt.md]=bb4fda1ad20edf4acc0c6870161810eb
                 [instance.env]=8455cdb4ad3d4d771373e26fd773d2a4)
declare -A FINAL=([lqorch.py]=e77036d4ce36ad6bb89d357b1b00ac04 [session_prompt.md]=093037c6f8d614cb01f34954a9f66717
                  [instance.env]=69db72af961ee12c8a3ef432d458706c)
declare -A ONLY139=([lqorch.py]=a8b921a09e5cfd38bfb7fd29ab54b765 [instance.env]=e320ad165d99c08caba49a81f8f1c316)

say() { printf '%s\n' "$*"; }
die() { say "ARRÊT : $*" >&2; exit "${2:-1}"; }
asu() { if [ "$TEST_MODE" = 1 ] || [ -z "$RUN_AS" ]; then "$@"; else sudo -u "$RUN_AS" -H "$@"; fi; }
md5() { md5sum "$1" | cut -d' ' -f1; }
fault() { # banc d'essai seulement : simule une panne (fail) ou une interruption (term) à l'étape $1
  [ "$TEST_MODE" = 1 ] && [ "${DIGORCH_FAULT_AT:-}" = "$1" ] || return 0
  say "   [essai] panne simulée « ${DIGORCH_FAULT_KIND:-fail} » à $1"
  if [ "${DIGORCH_FAULT_KIND:-fail}" = term ]; then kill -TERM $$; sleep 2; else false; fi
}
ctl() { sqlite3 -readonly "$STATE/state.db" "select value from control where key='$1'" 2>/dev/null || true; }
live_sessions() { # sessions ouvertes dont le processus existe encore (une ligne orpheline ne bloque pas)
  local id pid n=0
  while IFS='|' read -r id pid; do
    [ -n "$id" ] || continue
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then n=$((n + 1)); else say "   (session $id sans processus vivant : ignorée)" >&2; fi
  done < <(sqlite3 -readonly "$STATE/state.db" "select id, coalesce(pid,'') from sessions where ended_at is null")
  echo "$n"
}

preflight() {
  [ "$TEST_MODE" = 1 ] || [ "$(id -u)" = 0 ] || die "à lancer avec sudo." 2
  if grep -q "$UNIT.service" "$CGROUP_FILE" 2>/dev/null || [ -n "${CLAUDECODE:-}" ]; then
    die "lancé depuis le service $UNIT ou une session Claude : il attendrait sa propre fin (interblocage). Lancer depuis Session Manager." 2
  fi
  for c in sqlite3 patch md5sum python3 flock; do command -v "$c" >/dev/null || die "commande $c absente." 2; done
  [ -f "$STATE/state.db" ] || die "état DIGORCH introuvable ($STATE/state.db)." 2
}

fingerprints() { # → STATE_KIND = original | final | only139 | mixte ; aucune écriture
  local f m o=0 fi=0 c=0
  for f in "${FILES[@]}"; do
    [ -f "$OPT/$f" ] || die "$OPT/$f absent." 3
    m=$(md5 "$OPT/$f")
    if [ "$m" = "${ORIG[$f]}" ]; then o=$((o + 1)); say "   $f : $m (d'origine)"
    elif [ "$m" = "${FINAL[$f]}" ]; then fi=$((fi + 1)); say "   $f : $m (déjà corrigé)"
    elif [ "${ONLY139[$f]:-x}" = "$m" ]; then c=$((c + 1)); say "   $f : $m (#139 seul, ancien script)"
    else say "   $f : $m (INATTENDUE)"; STATE_KIND=mixte; return; fi
  done
  if [ "$o" = 3 ]; then STATE_KIND=original; elif [ "$fi" = 3 ]; then STATE_KIND=final
  elif [ "$c" -gt 0 ]; then STATE_KIND=only139; else STATE_KIND=mixte; fi
}

# ---------------------------------------------------------------- préparation (root privé) et zone de test (RUN_AS)
# Correctif du 24/12/2026 (recette opérateur 16:04) : la préparation root était rendue lisible (chmod a+rX) puis
# utilisée comme TMPDIR par l'utilisateur de test, qui ne pouvait pas y écrire (mktemp, __pycache__) → « check » en
# échec. Désormais deux dossiers distincts :
#   $W  : préparation des fichiers à installer — propriétaire root, mode 700, jamais lisible ni modifiable par RUN_AS ;
#         empreintes exactes contrôlées après la préparation, après les tests et juste avant chaque écriture ;
#   $TZ : zone de test privée (700) appartenant à RUN_AS, alimentée par des COPIES des fichiers préparés,
#         TMPDIR et __pycache__ inscriptibles ; jamais utilisée pour l'installation ; supprimée à la sortie.
RUN_GRP=""
private_dir() { # $1 = préfixe ; dossier temporaire 700 appartenant à l'utilisateur courant (root en réel)
  local d; d=$(mktemp -d "${TMPDIR:-/tmp}/$1-XXXXXX"); chmod 700 "$d"; printf '%s\n' "$d"
}
check_stage() { # $1 = dossier de préparation : propriétaire, mode, contenu exact (3 fichiers) et empreintes FINAL
  local d=$1 f n
  [ -d "$d" ] && [ ! -L "$d" ] || { say "   préparation $d absente ou lien symbolique."; return 1; }
  [ "$(stat -c %a "$d")" = 700 ] || { say "   préparation $d : mode $(stat -c %a "$d") au lieu de 700."; return 1; }
  [ "$(stat -c %u "$d")" = "$(id -u)" ] || { say "   préparation $d : propriétaire inattendu."; return 1; }
  n=$(find "$d" -mindepth 1 | wc -l); [ "$n" = "${#FILES[@]}" ] || { say "   préparation $d : $n entrées au lieu de ${#FILES[@]}."; return 1; }
  for f in "${FILES[@]}"; do
    [ -f "$d/$f" ] && [ ! -L "$d/$f" ] && [ "$(stat -c %u "$d/$f")" = "$(id -u)" ] || { say "   préparation $f : type ou propriétaire inattendu."; return 1; }
    [ "$(md5 "$d/$f")" = "${FINAL[$f]}" ] || { say "   préparation $f : empreinte $(md5 "$d/$f") ≠ ${FINAL[$f]}."; return 1; }
  done
}
make_test_zone() { # $1 = préparation ; → TZ, copie privée pour RUN_AS (aucune permission pour les autres)
  local src=$1 f
  TZ=$(private_dir dig-session-101-tests)
  mkdir -m 700 "$TZ/code" "$TZ/tmp"
  for f in "${FILES[@]}"; do cp --no-preserve=mode,ownership "$src/$f" "$TZ/code/$f"; chmod 600 "$TZ/code/$f"; done
  # Tout est créé par root AVANT le changement de propriétaire : aucun lien posé par un tiers ne peut être suivi.
  if [ "$TEST_MODE" != 1 ] && [ -n "$RUN_AS" ]; then
    RUN_GRP=$(id -gn "$RUN_AS") || die "utilisateur de test $RUN_AS inconnu." 4
    chown -R -P "$RUN_AS:$RUN_GRP" "$TZ"
  fi
  [ -z "$(find "$TZ" -perm /077 -print -quit)" ] || die "zone de test $TZ : permissions trop larges." 4
}
run_zone_tests() { # $1 = script de tests (lancé en RUN_AS, dossier courant et TMPDIR dans la zone de test)
  ( cd "$TZ" && asu env TMPDIR="$TZ/tmp" bash "$1" "$TZ/code" )
}
stage() { # prépare le code final dans $W (root privé), le teste sur une copie dans $TZ ; ne touche à rien d'autre
  local f
  for f in "${FILES[@]}"; do cp --no-preserve=mode,ownership "$OPT/$f" "$W/$f"; chmod 600 "$W/$f"; done
  for f in "${FILES[@]}"; do patch -s -p1 -F0 --no-backup-if-mismatch -d "$W" < "$P101/$f.patch"; done
  patch -s -p1 -F0 --no-backup-if-mismatch -d "$W" < "$HERE/lqorch.py.2026-12-24.patch"
  patch -s -p1 -F0 --no-backup-if-mismatch -d "$W" < "$HERE/lqorch.py.197.patch"
  patch -s -p1 -F0 --no-backup-if-mismatch -d "$W" < "$HERE/instance.env.139.patch"
  patch -s -p1 -F0 --no-backup-if-mismatch -d "$W" < "$HERE/session_prompt.md.154.patch"
  check_stage "$W" || die "code préparé inattendu : rien installé." 4
  # Compilation sans écriture (pas de __pycache__ dans la préparation root).
  python3 -I -c 'import sys; compile(open(sys.argv[1], "rb").read(), sys.argv[1], "exec")' "$W/lqorch.py"
  make_test_zone "$W"
  say "   préparation root privée : $W (700, $(stat -c %U "$W")) ; zone de test : $TZ (700, $(stat -c %U "$TZ"))"
  run_zone_tests "$HERE/run-code-tests.sh" || die "tests du code préparé en échec : rien installé." 4
  rm -rf "$TZ"; TZ=""
  check_stage "$W" || die "préparation modifiée pendant les tests : rien installé." 4
}

# ---------------------------------------------------------------- retour arrière (piège et sous-commande)
PHASE=init PREV_MODE="" WAS_ACTIVE=0 B="" W="" TZ="" ROLLING=0
restore_files() { # $1 = dossier de sauvegarde ; écriture atomique, mode/propriétaire d'origine, empreintes vérifiées
  local src=$1 f mode own grp
  for f in "${FILES[@]}"; do
    read -r mode own grp < <(awk -v f="$f" '$1==f {print $2, $3, $4}' "$src/stat.txt")
    cp "$src/opt/$f" "$OPT/.$f.rollback"
    chmod "$mode" "$OPT/.$f.rollback"
    [ "$TEST_MODE" = 1 ] || chown "$own:$grp" "$OPT/.$f.rollback"
    mv -f "$OPT/.$f.rollback" "$OPT/$f"
    [ "$(md5 "$OPT/$f")" = "${ORIG[$f]}" ] || { say "   ✗ $f restauré mais empreinte inattendue"; return 1; }
  done
}
set_mode() { case "$1" in RUNNING) asu digorch resume >/dev/null ;; PAUSED) asu digorch pause >/dev/null ;;
             STOP) asu digorch stop >/dev/null ;; *) : ;; esac; }
on_exit() { # unique point de sortie : nettoie, et annule ce qui a été commencé si l'installation n'est pas allée au bout
  local rc=$?
  trap '' INT TERM HUP
  if [ "$ROLLING" = 0 ] && [ "$PHASE" != init ] && [ "$PHASE" != done ]; then
    ROLLING=1
    say ""; say "!! Échec ou interruption pendant « $PHASE » (code $rc) : retour arrière."
    case "$PHASE" in
      writing|restart|verify)
        if restore_files "$B"; then say "   ✓ 3 fichiers d'origine restaurés (empreintes vérifiées)"
        else say "   ✗ restauration incomplète : sudo bash $0 rollback $B"; fi
        if [ "$PHASE" != writing ] && [ "$WAS_ACTIVE" = 1 ]; then
          if systemctl restart "$UNIT" && sleep 3 && systemctl is-active --quiet "$UNIT"; then
            say "   ✓ $UNIT redémarré sur le code d'origine"; else say "   ✗ $UNIT inactif : systemctl status $UNIT"; fi
        fi ;;
    esac
    if [ -n "$PREV_MODE" ]; then set_mode "$PREV_MODE" && say "   ✓ mode DIGORCH remis à $PREV_MODE" || say "   ✗ mode non remis : digorch $PREV_MODE"; fi
    say "Rien n'est installé. Sauvegarde conservée : ${B:-(aucune)}"
    [ "$rc" != 0 ] || rc=1
  fi
  [ -z "$TZ" ] || rm -rf "$TZ"
  [ -z "$W" ] || rm -rf "$W"
  exit "$rc"
}
# Bibliothèque seulement (test de régression UID distincts) : fonctions définies, aucun piège, aucune action.
[ "${DIGORCH_SOURCE_ONLY:-0}" = 1 ] && return 0
trap 'exit $?' ERR          # avec set -E : toute commande en échec → on_exit
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
trap on_exit EXIT

wait_idle() {
  local waited=0 n quiet=0
  while :; do
    n=$(live_sessions)
    if [ "$n" = 0 ]; then quiet=$((quiet + 1)); [ "$quiet" -ge 2 ] && return 0  # 2 relevés vides : pas de lancement en vol
    else quiet=0; say "   session en cours ($n) — attente ${waited}s / ${WAIT_MAX}s"; fi
    [ "$waited" -lt "$WAIT_MAX" ] || return 1
    sleep "$POLL"; waited=$((waited + POLL))
  done
}

cmd_check() {
  preflight
  say "Empreintes de $OPT :"; fingerprints
  say "Mode DIGORCH : $(ctl mode) ; sessions vivantes : $(live_sessions) ; service : $(systemctl is-active "$UNIT" || true)"
  case "$STATE_KIND" in
    original) W=$(private_dir dig-session-101-install); stage; rm -rf "$W"; W=""
              say "Prêt : « install » peut être lancé." ;;
    final) say "Déjà installé." ;;
    only139) say "Le script #139 seul a déjà été appliqué : restaurer d'abord $OPT/*.bak-139-* (voir README), puis relancer." ;;
    *) say "Empreinte inattendue : ne PAS installer ; comparer avec la sauvegarde la plus récente de $BACKUPS." ;;
  esac
}

cmd_install() {
  preflight
  exec 9>"$STATE/.digorch-install.lock"; flock -n 9 || die "une autre installation est en cours." 2
  say "1/9 Empreintes de $OPT"; fingerprints
  case "$STATE_KIND" in
    final) say "Déjà installé : rien à faire (aucun redémarrage)."; exit 0 ;;
    only139) die "#139 seul déjà appliqué par l'ancien script : rien touché. Restaurer les .bak-139-* puis relancer." 3 ;;
    mixte) die "empreinte inattendue (configuration concurrente ?) : rien touché." 3 ;;
  esac
  say "2/9 Préparation du code combiné et tests hors ligne (rien n'est encore modifié)"
  W=$(private_dir dig-session-101-install); stage
  say "3/9 Sauvegarde vérifiée"
  B=$BACKUPS/config-$(date +%Y%m%d-%H%M%S)-pre-101-139-154
  mkdir -p "$B/opt"; cp -a "$OPT/." "$B/opt/"
  for f in "${FILES[@]}"; do stat -c "$f %a %U %G" "$OPT/$f"; done > "$B/stat.txt"
  for f in "${FILES[@]}"; do [ "$(md5 "$B/opt/$f")" = "${ORIG[$f]}" ] || die "sauvegarde de $f invalide." 5; done
  [ "$TEST_MODE" = 1 ] || chown -R "$RUN_AS:$RUN_AS" "$B"
  asu sqlite3 "$STATE/state.db" ".backup '$B/state.db'"
  [ "$(sqlite3 -readonly "$B/state.db" 'pragma quick_check')" = ok ] || die "copie de state.db invalide." 5
  PREV_MODE=$(ctl mode); PREV_MODE=${PREV_MODE:-RUNNING}
  systemctl is-active --quiet "$UNIT" && WAS_ACTIVE=1
  printf 'mode=%s\nactive=%s\npid=%s\nversion=%s\n' "$PREV_MODE" "$WAS_ACTIVE" "$(ctl supervisor_pid)" "$(ctl supervisor_version)" > "$B/before.txt"
  [ "$TEST_MODE" = 1 ] || chown -R "$RUN_AS:$RUN_AS" "$B"
  say "   sauvegarde : $B (mode d'avant : $PREV_MODE, service actif : $WAS_ACTIVE)"
  PHASE=paused
  say "4/9 Pause de DIGORCH et attente de la fin réelle de la session en cours (au plus ${WAIT_MAX}s)"
  [ "$PREV_MODE" = RUNNING ] && asu digorch pause >/dev/null
  fault paused
  wait_idle || { say "   session toujours en cours après ${WAIT_MAX}s."; false; }
  say "5/9 Re-contrôle des empreintes juste avant l'écriture"
  fingerprints; [ "$STATE_KIND" = original ] || { say "   modifiés pendant l'attente : rien écrit."; false; }
  PHASE=writing
  say "6/9 Écriture atomique (mode et propriétaire d'origine)"
  check_stage "$W" || { say "   préparation modifiée depuis les tests : rien écrit."; false; }
  for f in "${FILES[@]}"; do
    [ "$(md5 "$W/$f")" = "${FINAL[$f]}" ] || { say "   $f préparé : empreinte inattendue juste avant l'écriture."; false; }
    read -r mode own grp < <(awk -v f="$f" '$1==f {print $2, $3, $4}' "$B/stat.txt")
    cp "$W/$f" "$OPT/.$f.new"; chmod "$mode" "$OPT/.$f.new"
    [ "$TEST_MODE" = 1 ] || chown "$own:$grp" "$OPT/.$f.new"
    mv -f "$OPT/.$f.new" "$OPT/$f"
    fault "write-$f"
  done
  for f in "${FILES[@]}"; do [ "$(md5 "$OPT/$f")" = "${FINAL[$f]}" ]; done
  PHASE=restart
  if [ "$WAS_ACTIVE" = 1 ]; then
    say "7/9 Redémarrage UNIQUE de $UNIT (toujours en pause : aucune session ne peut partir)"
    local n0 n1 pid0 want
    n0=$(systemctl show -p NRestarts --value "$UNIT" 2>/dev/null || echo 0)
    pid0=$(ctl supervisor_pid)
    systemctl restart "$UNIT"
    fault restart
    PHASE=verify
    want=$(python3 -c 'import hashlib,sys; print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest()[:12])' "$OPT/lqorch.py")
    for _ in $(seq 1 30); do [ "$(ctl supervisor_version)" = "$want" ] && [ "$(ctl supervisor_pid)" != "$pid0" ] && break; sleep 2; done
    [ "$(ctl supervisor_version)" = "$want" ] || { say "   le superviseur ne tourne pas le nouveau code."; false; }
    sleep 10
    systemctl is-active --quiet "$UNIT" || { say "   $UNIT inactif après redémarrage."; false; }
    n1=$(systemctl show -p NRestarts --value "$UNIT" 2>/dev/null || echo 0)
    [ "$n1" = "$n0" ] || { say "   $UNIT a redémarré seul ($n0 → $n1) : plantage."; false; }
    [ "$(ctl mode)" = PAUSED ] || [ "$PREV_MODE" != RUNNING ] || { say "   mode perdu au redémarrage."; false; }
    say "   ✓ nouveau code actif ($want), 1 seul redémarrage, superviseur stable"
  else
    say "7/9 $UNIT n'était pas actif : pas de redémarrage (le nouveau code sera pris au prochain démarrage)."
  fi
  fault verify
  set_mode "$PREV_MODE"
  PHASE=done
  trap - ERR
  say "   ✓ mode DIGORCH remis à $PREV_MODE"
  say "8/9 Labels GitHub manquants (aucun ticket modifié ; un échec ici n'annule pas l'installation)"
  labels || say "   ⚠ labels non créés : relancer « $0 labels » plus tard."
  say "9/9 Revue de file recalculée maintenant — SIMULATION seulement"
  review "$B" || say "   ⚠ simulation impossible (voir ci-dessus) : relancer « $0 review » plus tard."
  rm -rf "$W"
  say ""
  say "Installé. Sauvegarde : $B"
  say "Retour arrière : sudo bash $0 rollback $B"
}

labels() {
  local have name color desc
  have=$(asu gh label list --repo "$GH_REPO" --limit 300 --json name --jq '.[].name') || return 1
  while IFS='|' read -r name color desc; do
    if grep -qxF "$name" <<<"$have"; then say "   = $name (déjà présent, laissé tel quel)"
    else asu gh label create "$name" --repo "$GH_REPO" --color "$color" --description "$desc" >/dev/null && say "   + $name"; fi
  done <<'EOF'
statut: déployé — à tester|0e8a16|DIGORCH — en production, vérifiable dans le jeu (rien à approuver)
statut: bloqué — décision propriétaire|e11d21|DIGORCH — UNE décision ou action précise attendue (dernier commentaire)
statut: bloqué — technique|d93f0b|DIGORCH — échecs répétés, reprise technique nécessaire
statut: terminé — vérifié|c2e0c6|DIGORCH — terminé et vérifié techniquement, aucun test joueur requis
statut: terminé — confirmé|0e8a16|Posé par le propriétaire seul après vérification en jeu
EOF
}

review() { # $1 = dossier où écrire le plan ; simulation seulement
  local out=${1:-$STATE}/queue-review-$(date +%Y-%m-%d).json served
  served=$(curl -fsS --max-time 10 "$VERSION_URL" | python3 -c 'import json,sys; print(json.load(sys.stdin)["version"])') || return 1
  python3 -I "$HERE/build-queue-review.py" --db "$STATE/state.db" --repo "$REPO_DIR" --served "$served" --out "$out" || return 1
  asu digorch relabel "$out" | tail -5
  say "   Plan : $out — à relire, puis appliquer soi-même : digorch relabel $out --apply"
  say "   (ne JAMAIS appliquer queue-review-2026-12-05.json : périmé)"
}

cmd_rollback() {
  preflight
  B=${1:?dossier de sauvegarde (affiché par install)}
  exec 9>"$STATE/.digorch-install.lock"; flock -n 9 || die "une installation est en cours." 2
  local f
  for f in "${FILES[@]}"; do [ "$(md5 "$B/opt/$f")" = "${ORIG[$f]}" ] || die "sauvegarde $B/opt/$f invalide : rien touché." 5; done
  [ -f "$B/stat.txt" ] || die "$B/stat.txt absent." 5
  say "Empreintes actuelles :"; fingerprints
  case "$STATE_KIND" in
    original) say "Déjà au code d'origine : rien à faire."; exit 0 ;;
    final) ;;
    *) die "empreinte inattendue (modifiée depuis l'installation ?) : rien écrasé." 3 ;;
  esac
  PREV_MODE=$(ctl mode); PREV_MODE=${PREV_MODE:-RUNNING}
  systemctl is-active --quiet "$UNIT" && WAS_ACTIVE=1
  [ "$PREV_MODE" = RUNNING ] && asu digorch pause >/dev/null
  wait_idle || { set_mode "$PREV_MODE"; die "session toujours en cours : rien restauré, mode remis à $PREV_MODE."; }
  restore_files "$B" || die "restauration incomplète : vérifier $OPT à la main." 6
  if [ "$WAS_ACTIVE" = 1 ]; then systemctl restart "$UNIT"; sleep 3; systemctl is-active --quiet "$UNIT"; fi
  set_mode "$PREV_MODE"
  say "Code d'avant #101 restauré depuis $B (mode $PREV_MODE). state.db n'est pas restaurée : les colonnes ajoutées sont ignorées par l'ancien code ; copie dans $B/state.db."
}

case "${1:-}" in
  check) cmd_check ;;
  install) cmd_install ;;
  rollback) shift; cmd_rollback "$@" ;;
  labels) preflight; labels ;;
  review) preflight; review "$STATE" ;;
  *) say "Usage : $0 check | install | rollback DOSSIER | labels | review"; exit 2 ;;
esac
