#!/usr/bin/env bash
# #101 (24/12/2026) — régression « UID distincts et permissions réelles » de digorch-install.sh.
# Reproduit la recette opérateur du 24/12 16:04 (check lancé en root, tests en ubuntu → mktemp refusé) et prouve
# le correctif : préparation root privée (700) inaccessible à l'utilisateur de test, zone de test séparée (700)
# lui appartenant, alimentée par des copies, empreintes de la préparation inchangées après les tests, nettoyage.
#
# N'utilise QUE les fonctions de l'installateur (DIGORCH_SOURCE_ONLY=1) sur des fichiers fictifs : ne lit ni
# n'écrit /opt/dig-orch, ne touche ni service, ni digorch, ni GitHub. Tout est créé dans un dossier temporaire.
#
#   sudo bash test-install-uid.sh UTILISATEUR [--require-root]   # CI GitHub Actions : vrai root → UTILISATEUR
#   bash test-install-uid.sh                                       # sans root : contrôles de structure seulement
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
U=${1:-}; REQUIRE_ROOT=0; [ "${2:-}" = --require-root ] && REQUIRE_ROOT=1
PASS=0 FAILS=0 SKIPS=0
ok() { if eval "$2"; then PASS=$((PASS + 1)); echo "  OK   $1"; else FAILS=$((FAILS + 1)); echo "  FAIL $1   [$2]"; fi; }
skip() { SKIPS=$((SKIPS + 1)); echo "  SKIP $1"; }
REAL=0
if [ "$(id -u)" = 0 ] && [ -n "$U" ] && id -u "$U" >/dev/null 2>&1 && [ "$(id -u "$U")" != 0 ]; then REAL=1
elif [ "$REQUIRE_ROOT" = 1 ]; then echo "ARRÊT : root et un utilisateur non root existant sont requis (UID distincts)."; exit 2; fi

ROOT=$(mktemp -d "${TMPDIR:-/tmp}/dig-session-101-uid-XXXXXX"); chmod 755 "$ROOT"
trap 'rm -rf "$ROOT"' EXIT
# Fichiers fictifs (aucun code DIGORCH réel) : même noms que l'installation.
mkdir "$ROOT/fx"
printf 'X = 1\n' > "$ROOT/fx/lqorch.py"; printf '# consigne fictive\n' > "$ROOT/fx/session_prompt.md"
printf 'LQ_FICTIF=1\n' > "$ROOT/fx/instance.env"

# Installateur en bibliothèque : utilisateur de test réel (REAL) ou banc même UID.
if [ "$REAL" = 1 ]; then export DIGORCH_RUN_AS="$U" DIGORCH_TEST_MODE=0; else export DIGORCH_RUN_AS="" DIGORCH_TEST_MODE=1; fi
export DIGORCH_SOURCE_ONLY=1
# shellcheck source=digorch-install.sh
. "$HERE/digorch-install.sh"
set +eE; trap - ERR; trap 'rm -rf "$ROOT"' EXIT
for f in "${FILES[@]}"; do FINAL[$f]=$(md5 "$ROOT/fx/$f"); done
as_u() { if [ "$REAL" = 1 ]; then sudo -u "$U" -H "$@"; else "$@"; fi; }

echo "Mode : $([ "$REAL" = 1 ] && echo "UID distincts réels : $(id -un) ($(id -u)) → $U ($(id -u "$U"))" || echo "même UID (structure seulement)")"
cd "$ROOT"
export TMPDIR="$ROOT"

echo "1. Préparation root privée"
W=$(private_dir dig-session-101-install)
for f in "${FILES[@]}"; do cp "$ROOT/fx/$f" "$W/$f"; chmod 600 "$W/$f"; done
ok "préparation en 700, propriétaire = $(id -un)" '[ "$(stat -c "%a %u" "$W")" = "700 $(id -u)" ]'
ok "check_stage accepte la préparation exacte" 'check_stage "$W" >/dev/null'
if [ "$REAL" = 1 ]; then
  ok "$U ne peut PAS lire la préparation" '! as_u cat "$W/lqorch.py" >/dev/null 2>&1'
  ok "$U ne peut PAS écrire dans la préparation" '! as_u touch "$W/intrus" 2>/dev/null && [ ! -e "$W/intrus" ]'
else skip "lecture/écriture de la préparation par un autre UID (root requis)"; skip "(idem écriture)"; fi

echo "2. Ancien modèle (chmod a+rX + TMPDIR = préparation) : la panne du 24/12 16:04 est reproduite"
# Copie lisible du vrai run-code-tests.sh (le dépôt du runner CI n'est pas forcément lisible par l'utilisateur de test).
cp "$HERE/run-code-tests.sh" "$ROOT/run-code-tests.sh"; chmod 644 "$ROOT/run-code-tests.sh"
OLD=$(private_dir dig-session-101-old); cp "$ROOT/fx/"* "$OLD/"; chmod -R a+rX "$OLD"
if [ "$REAL" = 1 ]; then
  ok "ancien modèle : mktemp refusé pour $U (Permission denied)" \
     '! ( cd "$ROOT" && as_u env TMPDIR="$OLD" bash -c "mktemp -d \"\$TMPDIR/dig-session-101-codetests-XXXXXX\"" ) >/dev/null 2>&1'
  ok "ancien modèle : run-code-tests.sh s'arrête net (zone non inscriptible) au lieu d'un mktemp cryptique" \
     'out=$( cd "$ROOT" && as_u env TMPDIR="$OLD" bash "$ROOT/run-code-tests.sh" "$OLD" 2>&1 ); [ $? != 0 ] && grep -q "non inscriptible" <<<"$out"'
else skip "ancien modèle (root requis pour reproduire)"; skip "(idem garde run-code-tests.sh)"; fi
rm -rf "$OLD"

echo "3. Zone de test séparée pour l'utilisateur de test"
TZ=""; make_test_zone "$W"
ok "zone de test distincte de la préparation" '[ -n "$TZ" ] && [ "$TZ" != "$W" ] && case "$TZ" in "$W"/*) false;; *) true;; esac'
ok "zone de test en 700, propriétaire = ${U:-$(id -un)}" '[ "$(stat -c "%a %U" "$TZ")" = "700 ${U:-$(id -un)}" ]'
copies_ok() { local f; for f in "${FILES[@]}"; do
  [ "$(stat -c "%a %U" "$TZ/code/$f")" = "600 ${U:-$(id -un)}" ] && [ "$(md5 "$TZ/code/$f")" = "${FINAL[$f]}" ] || return 1; done; }
ok "copies en 600 appartenant à ${U:-$(id -un)}, empreintes identiques" copies_ok
ok "aucun droit pour les autres (find -perm /077 vide), aucun lien symbolique" '[ -z "$(find "$TZ" -perm /077 -print -quit)" ] && [ -z "$(find "$TZ" -type l -print -quit)" ]'
if [ "$REAL" = 1 ] && id -u nobody >/dev/null 2>&1 && [ "$U" != nobody ]; then
  ok "un tiers (nobody) ne lit ni la zone de test ni la préparation" '! sudo -u nobody cat "$TZ/code/instance.env" >/dev/null 2>&1 && ! sudo -u nobody ls "$W" >/dev/null 2>&1'
else skip "tiers nobody (root + utilisateur nobody requis)"; fi

echo "4. Tests lancés en ${U:-$(id -un)} dans la zone de test (mêmes opérations que run-code-tests.sh)"
cat > "$ROOT/probe.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
SRC=\$1
[ "\$(id -u)" = "$([ "$REAL" = 1 ] && id -u "$U" || id -u)" ] && echo "OK identité \$(id -un)"
d=\$(mktemp -d "\${TMPDIR:-/tmp}/dig-session-101-codetests-XXXXXX") && echo "OK mktemp dans TMPDIR"
python3 -m py_compile "\$SRC/lqorch.py" && [ -d "\$SRC/__pycache__" ] && echo "OK py_compile (__pycache__ inscriptible)"
python3 -I -c 'import importlib.util,sys; s=importlib.util.spec_from_file_location("lq", sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); assert m.X == 1' "\$SRC/lqorch.py" && echo "OK import du code copié"
( set -a; . "\$SRC/instance.env"; [ "\$LQ_FICTIF" = 1 ] ) && echo "OK lecture instance.env copié"
if [ "$REAL" = 1 ]; then
  ! touch "$W/intrus" 2>/dev/null && echo "OK préparation root non modifiable depuis les tests"
  ! cat "$W/instance.env" >/dev/null 2>&1 && echo "OK préparation root non lisible depuis les tests"
fi
rm -rf "\$d"
EOF
chmod 755 "$ROOT/probe.sh"
out=$(run_zone_tests "$ROOT/probe.sh" 2>&1); rc=$?
echo "$out" | sed 's/^/       /'
ok "tests en zone de test : code 0" '[ $rc = 0 ]'
ok "mktemp + __pycache__ + import + instance.env réussis" '[ "$(grep -c "^OK" <<<"$out")" -ge 5 ]'
[ "$REAL" = 1 ] && ok "depuis les tests, la préparation root est ni lisible ni modifiable" '[ "$(grep -c "^OK préparation root" <<<"$out")" = 2 ]'
ok "préparation intacte après les tests (check_stage : 3 fichiers, empreintes, 700)" 'check_stage "$W" >/dev/null && [ ! -e "$W/__pycache__" ]'

echo "5. Contrôle d'empreinte avant écriture"
cp "$W/session_prompt.md" "$ROOT/sp.bak"; echo "# altéré" >> "$W/session_prompt.md"
ok "préparation altérée → check_stage refuse" '! check_stage "$W" >/dev/null'
cp "$ROOT/sp.bak" "$W/session_prompt.md"; chmod 755 "$W"
ok "préparation devenue 755 → check_stage refuse" '! check_stage "$W" >/dev/null'
chmod 700 "$W"; touch "$W/__pycache__"
ok "entrée en trop dans la préparation → check_stage refuse" '! check_stage "$W" >/dev/null'
rm -f "$W/__pycache__"

echo "6. Nettoyage"
rm -rf "$TZ" "$W"
ok "zone de test et préparation supprimées" '[ ! -e "$TZ" ] && [ ! -e "$W" ]'
ok "aucun reste dig-session-101-* hors dossier du banc" '[ -z "$(find "$ROOT" -mindepth 1 -maxdepth 1 -name "dig-session-101-*" -print -quit)" ]'

echo; echo "Régression UID : $PASS OK, $FAILS échec(s), $SKIPS non applicable(s)$([ "$REAL" = 1 ] || echo " — UID distincts non testés : lancer en root")."
[ "$FAILS" = 0 ]
