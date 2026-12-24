#!/usr/bin/env bash
# #101 (24/12/2026) — banc d'essai HORS LIGNE de digorch-install.sh : faux /opt/dig-orch (copie des 3 fichiers
# en service), faux état DIGORCH, faux systemctl / digorch / gh dans le PATH. Ne lit /opt/dig-orch qu'en copie,
# n'écrit que dans un dossier temporaire, n'envoie aucun e-mail, ne touche aucun label ni service réel.
# Usage : bash test-install.sh [SOURCE=/opt/dig-orch]
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SRC=${1:-/opt/dig-orch}
ROOT=$(mktemp -d "${TMPDIR:-/tmp}/dig-session-101-bench-XXXXXX")
trap 'pkill -f "sleep 4242" 2>/dev/null; rm -rf "$ROOT"' EXIT
FAILS=0 PASS=0
ok() { if eval "$2"; then PASS=$((PASS + 1)); echo "  OK   $1"; else FAILS=$((FAILS + 1)); echo "  FAIL $1   [$2]"; fi; }
O_L=1aeb6e0aa0e3bccec1c643a75cca4f4b O_P=bb4fda1ad20edf4acc0c6870161810eb O_E=8455cdb4ad3d4d771373e26fd773d2a4
F_L=c342a7386b47bfad934794e72d158aec F_P=093037c6f8d614cb01f34954a9f66717 F_E=69db72af961ee12c8a3ef432d458706c
m() { md5sum "$T/opt/$1" | cut -d' ' -f1; }
sums() { echo "$(m lqorch.py) $(m session_prompt.md) $(m instance.env)"; }
mode() { sqlite3 "$T/state/state.db" "select value from control where key='mode'"; }

bench() { # nouveau banc : $T
  T=$(mktemp -d "$ROOT/b-XXXX"); mkdir -p "$T/opt" "$T/state" "$T/bin" "$T/backups"
  cp "$SRC/lqorch.py" "$SRC/session_prompt.md" "$SRC/instance.env" "$T/opt/"
  chmod 755 "$T/opt/lqorch.py"; chmod 644 "$T/opt/session_prompt.md"; chmod 640 "$T/opt/instance.env"
  (cd "$T/opt" && LQ_STATE_DIR="$T/state" LQ_SHARED_USAGE_DBS= python3 -I -c 'import sys; sys.path.insert(0,"."); import lqorch; lqorch.db()')
  sqlite3 "$T/state/state.db" "insert or replace into control values('mode','RUNNING'),('supervisor_pid','100'),('supervisor_version','old');
    insert into tasks(issue,title,status,priority,commit_sha,updated_at) values
      (300,'livré',  'WAITING_OWNER',1,'$(git -C "$HERE" rev-parse --short HEAD~0)','x'),
      (301,'fantôme','WAITING_OWNER',1,'0000000','x'),(302,'bloqué','BLOCKED',1,'','x'),(303,'fini','DONE',1,'','x');
    insert into sessions(id,issue,started_at,ended_at,pid) values('orphan',9,'2026-12-01',null,999999);"
  echo 1 > "$T/svc_active"; echo 0 > "$T/nrestarts"; : > "$T/restarts.log"; : > "$T/gh.log"
  printf '%s\n' "statut: terminé — vérifié" "statut: à faire" > "$T/labels.txt"
  printf '{"version":"1.0.0+%s"}' "$(git -C "$HERE" rev-parse --short HEAD)" > "$T/version.json"
  echo "0" > "$T/cgroup"
  cat > "$T/bin/systemctl" <<EOF
#!/usr/bin/env bash
case "\$1" in
  is-active) [ "\$(cat $T/svc_active)" = 1 ] && { [ "\${2:-}" = --quiet ] || echo active; exit 0; }; [ "\${2:-}" = --quiet ] || echo inactive; exit 3 ;;
  restart) echo restart >> $T/restarts.log
    if [ "\${FAKE_RESTART_BROKEN:-0}" = 1 ] && [ "\$(md5sum $T/opt/lqorch.py | cut -d' ' -f1)" = $F_L ]; then echo 0 > $T/svc_active; exit 0; fi
    echo 1 > $T/svc_active
    v=\$(python3 -c 'import hashlib,sys; print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest()[:12])' $T/opt/lqorch.py)
    sqlite3 $T/state/state.db "insert or replace into control values('supervisor_pid','\$RANDOM\$RANDOM'),('supervisor_version','\$v')" ;;
  show) cat $T/nrestarts ;;
esac
EOF
  cat > "$T/bin/digorch" <<EOF
#!/usr/bin/env bash
case "\$1" in
  pause) sqlite3 $T/state/state.db "insert or replace into control values('mode','PAUSED')"; [ -z "\${FAKE_ON_PAUSE:-}" ] || bash -c "\$FAKE_ON_PAUSE" ;;
  resume) sqlite3 $T/state/state.db "insert or replace into control values('mode','RUNNING')" ;;
  stop) sqlite3 $T/state/state.db "insert or replace into control values('mode','STOP')" ;;
  relabel) set -a; . $T/opt/instance.env; set +a
    LQ_STATE_DIR=$T/state LQ_GH_SYNC=0 LQ_SHARED_USAGE_DBS= LQ_NOTIFY_SMTP_ENV=$T/none python3 -I $T/opt/lqorch.py "\$@" ;;
esac
EOF
  cat > "$T/bin/gh" <<EOF
#!/usr/bin/env bash
echo "\$*" >> $T/gh.log
[ "\${FAKE_GH_FAIL:-0}" = 1 ] && exit 1
[ "\$1 \$2" = "label list" ] && { cat $T/labels.txt; exit 0; }
[ "\$1 \$2" = "label create" ] && { echo "\$3" >> $T/labels.txt; exit 0; }
exit 1
EOF
  chmod +x "$T/bin/"*
}
run() { # lance l'installateur sur le banc ; sortie dans $T/out, code dans $RC
  env -u CLAUDECODE PATH="$T/bin:$PATH" DIGORCH_TEST_MODE=1 DIGORCH_OPT="$T/opt" DIGORCH_STATE="$T/state" \
    DIGORCH_BACKUPS="$T/backups" DIGORCH_CGROUP_FILE="$T/cgroup" DIGORCH_POLL=1 DIGORCH_WAIT_MAX="${WAIT:-20}" \
    DIGORCH_VERSION_URL="file://$T/version.json" DIGORCH_REPO_DIR="$(git -C "$HERE" rev-parse --show-toplevel)" TMPDIR="$T" \
    "$@" bash "$HERE/digorch-install.sh" $ARGS > "$T/out" 2>&1
  RC=$?
}
live() { sleep 4242 >/dev/null 2>&1 & echo $!; }
bk() { ls -d "$T"/backups/config-* 2>/dev/null | head -1; }

echo "1. check (lecture seule)"
bench; ARGS=check run; ok "check : prêt" 'grep -q "Prêt" "$T/out" && [ $RC = 0 ]'
ok "check : rien modifié" '[ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(mode)" = RUNNING ] && [ -z "$(bk)" ]'
ok "check : préparation 700 et zone de test séparée 700 annoncées" 'grep -Eq "préparation root privée : .*dig-session-101-install-.* \(700, .*zone de test : .*dig-session-101-tests-.* \(700, " "$T/out"'
ok "check : préparation et zone de test supprimées" '! ls -d "$T"/dig-session-101-install-* "$T"/dig-session-101-tests-* >/dev/null 2>&1'

echo "2. installation complète (session vivante qui se termine, ligne orpheline, labels partiels)"
bench; P=$(live); ( sleep 3; sqlite3 "$T/state/state.db" "update sessions set ended_at='x' where id='s1'"; kill "$P" ) &
sqlite3 "$T/state/state.db" "insert into sessions(id,issue,started_at,ended_at,pid) values('s1',1,'x',null,$P)"
ARGS=install run
ok "code de sortie 0" '[ $RC = 0 ]'
ok "empreintes finales" '[ "$(sums)" = "$F_L $F_P $F_E" ]'
ok "modes d'origine conservés (755/644/640)" '[ "$(stat -c %a "$T/opt/lqorch.py" "$T/opt/session_prompt.md" "$T/opt/instance.env" | tr "\n" " ")" = "755 644 640 " ]'
ok "a attendu la session vivante, ignoré l'orpheline" 'grep -q "session en cours (1)" "$T/out" && grep -q "orphan sans processus vivant" "$T/out"'
ok "UN seul redémarrage" '[ "$(wc -l < "$T/restarts.log")" = 1 ]'
ok "nouveau code vérifié après redémarrage" 'grep -q "nouveau code actif" "$T/out"'
ok "mode remis à RUNNING" '[ "$(mode)" = RUNNING ]'
ok "sauvegarde : empreintes, stat, state.db, mode d'avant" '[ -f "$(bk)/opt/lqorch.py" ] && grep -q "instance.env 640" "$(bk)/stat.txt" && grep -q mode=RUNNING "$(bk)/before.txt" && [ "$(sqlite3 "$(bk)/state.db" "pragma quick_check")" = ok ]'
ok "labels : seuls les manquants créés, jamais --force" '[ "$(grep -c "label create" "$T/gh.log")" = 4 ] && ! grep -q -- --force "$T/gh.log" && ! grep -q "create statut: terminé — vérifié" "$T/gh.log"'
ok "revue de file recalculée en SIMULATION" 'grep -q "(simulation" "$T/out" && ls "$(bk)"/queue-review-*.json >/dev/null'
ok "revue : livré inclus, SHA non servi exclu, DONE exclu" 'f=$(ls "$(bk)"/queue-review-*.json); grep -q "\"300\"" $f && ! grep -q "\"301\"" $f && ! grep -q "\"303\"" $f && grep -q "\"302\"" $f'
ok "revue : rien appliqué (aucun label de ticket, statut inchangé)" '! grep -Eq "issues/[0-9]+/labels|issue edit|-X (POST|DELETE|PATCH)" "$T/gh.log" && [ "$(sqlite3 "$T/state/state.db" "select count(*) from events where kind=\"relabel\"" 2>/dev/null || echo 0)" = 0 ]'
ok "ancien inventaire 05/12 jamais proposé" '! grep -q "relabel .*2026-12-05" "$T/out"'
ok "dossier de préparation et zone de test supprimés" '! ls -d "$T"/dig-session-101-install-* "$T"/dig-session-101-tests-* >/dev/null 2>&1'
B2=$(bk)
echo "3. relance : déjà installé"
ARGS=install run; ok "déjà installé, aucun redémarrage de plus" '[ $RC = 0 ] && grep -q "Déjà installé" "$T/out" && [ "$(wc -l < "$T/restarts.log")" = 1 ]'
echo "4. retour arrière"
ARGS="rollback $B2" run
ok "rollback : empreintes d'origine, modes, mode RUNNING" '[ $RC = 0 ] && [ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(stat -c %a "$T/opt/instance.env")" = 640 ] && [ "$(mode)" = RUNNING ]'
ok "rollback : 1 redémarrage" '[ "$(wc -l < "$T/restarts.log")" = 2 ]'
ARGS="rollback $B2" run; ok "rollback relancé : rien à faire" '[ $RC = 0 ] && grep -q "Déjà au code d" "$T/out"'

echo "5. empreinte inattendue (configuration concurrente)"
bench; echo "# ajout opérateur" >> "$T/opt/instance.env"; before=$(sums)
ARGS=install run; ok "refus code 3, rien touché, pas de pause, pas de sauvegarde" '[ $RC = 3 ] && [ "$(sums)" = "$before" ] && [ "$(mode)" = RUNNING ] && [ -z "$(bk)" ]'
echo "6. #139 seul déjà appliqué par l'ancien script"
bench; patch -s -p3 -d "$T/opt" < "$HERE/../../ticket-139/digorch-hold-labels.patch"
printf '%s\n' "# #139 (21/12/2026) : registre d'idées jamais sélectionné sans GO + retrait du label." "LQ_HOLD_LABELS='[\"backlog:concept\"]'" >> "$T/opt/instance.env"
ARGS=install run; ok "refus explicite « #139 seul », rien touché" '[ $RC = 3 ] && grep -q "#139 seul" "$T/out" && [ "$(mode)" = RUNNING ]'
echo "7. session qui ne finit pas : délai dépassé"
bench; P=$(live); sqlite3 "$T/state/state.db" "insert into sessions(id,issue,started_at,ended_at,pid) values('s1',1,'x',null,$P)"
WAIT=3 ARGS=install run; kill "$P" 2>/dev/null
ok "abandon propre : rien écrit, mode RUNNING, pas de redémarrage" '[ $RC != 0 ] && [ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(mode)" = RUNNING ] && [ ! -s "$T/restarts.log" ] && grep -q "Rien n.est installé" "$T/out"'
echo "8. mode d'avant PAUSED conservé"
bench; sqlite3 "$T/state/state.db" "update control set value='PAUSED' where key='mode'"
ARGS=install run; ok "installé, reste PAUSED" '[ $RC = 0 ] && [ "$(sums)" = "$F_L $F_P $F_E" ] && [ "$(mode)" = PAUSED ]'
echo "9. modification concurrente pendant l'attente"
bench; FAKE_ON_PAUSE="echo '# concurrent' >> $T/opt/instance.env" ARGS=install run
ok "rien écrasé (ajout concurrent conservé), mode RUNNING" '[ $RC != 0 ] && tail -1 "$T/opt/instance.env" | grep -q concurrent && [ "$(m lqorch.py)" = $O_L ] && [ "$(mode)" = RUNNING ]'
for spec in "fail write-session_prompt.md" "term write-lqorch.py" "fail restart" "term verify" "term paused"; do
  set -- $spec
  echo "10. panne « $1 » à l'étape $2"
  bench; ARGS=install run env DIGORCH_FAULT_KIND="$1" DIGORCH_FAULT_AT="$2"
  ok "$1@$2 : retour arrière, empreintes et modes d'origine, mode RUNNING" '[ $RC != 0 ] && [ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(stat -c %a "$T/opt/lqorch.py" "$T/opt/instance.env" | tr "\n" " ")" = "755 640 " ] && [ "$(mode)" = RUNNING ]'
  ok "$1@$2 : préparation et zone de test supprimées" '! ls -d "$T"/dig-session-101-install-* "$T"/dig-session-101-tests-* >/dev/null 2>&1'
  ok "$1@$2 : aucun fichier temporaire laissé dans opt" '[ "$(ls -A "$T/opt" | wc -l)" = 3 ] || [ "$(ls -A "$T/opt" | grep -vc pycache)" = 3 ]'
done
ok "term@paused : aucun redémarrage" '[ ! -s "$T/restarts.log" ]'
echo "11. superviseur en panne avec le nouveau code"
bench; ARGS=install run env FAKE_RESTART_BROKEN=1
ok "retour arrière + redémarrage sur l'ancien code, service actif" '[ $RC != 0 ] && [ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(wc -l < "$T/restarts.log")" = 2 ] && [ "$(cat "$T/svc_active")" = 1 ] && [ "$(mode)" = RUNNING ]'
echo "12. garde anti-interblocage"
bench; echo "0::/system.slice/dig-orch.service" > "$T/cgroup"; ARGS=install run
ok "refus depuis le service dig-orch (session Claude)" '[ $RC = 2 ] && grep -q interblocage "$T/out" && [ "$(mode)" = RUNNING ]'
bench; ARGS=install run env CLAUDECODE=1; ok "refus si CLAUDECODE" '[ $RC = 2 ]'
echo "13. GitHub indisponible"
bench; ARGS=install run env FAKE_GH_FAIL=1; ok "installé quand même, avertissement labels" '[ $RC = 0 ] && [ "$(sums)" = "$F_L $F_P $F_E" ] && grep -q "labels non créés" "$T/out"'
echo "14. service arrêté avant"
bench; echo 0 > "$T/svc_active"; ARGS=install run; ok "installé sans redémarrage" '[ $RC = 0 ] && [ ! -s "$T/restarts.log" ] && [ "$(sums)" = "$F_L $F_P $F_E" ]'

echo "15. préparation altérée après les tests (entre l'étape 2 et l'écriture)"
bench; FAKE_ON_PAUSE="d=\$(ls -d $T/dig-session-101-install-*); echo '# intrus' >> \$d/session_prompt.md" ARGS=install run
ok "rien écrit (empreinte de la préparation contrôlée avant l'écriture), mode RUNNING" '[ $RC != 0 ] && [ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(mode)" = RUNNING ] && grep -q "préparation" "$T/out" && [ ! -s "$T/restarts.log" ]'
echo "16. TMPDIR invalide pendant check"
ARGS=check run env TMPDIR=/nonexistent-dig-101 ; ok "check refusé proprement si TMPDIR invalide, rien modifié" '[ $RC != 0 ] && [ "$(sums)" = "$O_L $O_P $O_E" ] && [ "$(mode)" = RUNNING ]'

echo; echo "Banc d'essai : $PASS OK, $FAILS échec(s)."
[ "$FAILS" = 0 ]
