#!/usr/bin/env bash
# #101 (24/12/2026) — tests hors ligne du code combiné #101 + #139 + #154 déjà préparé dans DOSSIER
# (lqorch.py, session_prompt.md, instance.env corrigés). Lance : 44 contrôles #101, 8 contrôles #23
# (non-régression anti-doublon), contrôles combinés #139/#154. Aucun e-mail, aucun label réel.
# Usage : bash run-code-tests.sh DOSSIER
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SRC=$(cd "${1:?dossier du code préparé}" && pwd)
# Contrôle explicite (24/12) : le dossier temporaire et le code testé doivent être inscriptibles par l'utilisateur
# qui lance les tests (mktemp, __pycache__ d'import). L'installateur fournit une zone de test privée à cet effet.
for d in "${TMPDIR:-/tmp}" "$SRC"; do
  [ -w "$d" ] && [ -x "$d" ] || { echo "Zone de test non inscriptible par $(id -un) : $d"; exit 1; }
done
W=$(mktemp -d "${TMPDIR:-/tmp}/dig-session-101-codetests-XXXXXX")
trap 'rm -rf "$W"' EXIT
python3 -m py_compile "$SRC/lqorch.py"
mkdir -p "$W/t101x" "$W/t23/state"
cp "$SRC/lqorch.py" "$W/t101x/lqorch_copy.py"
cp "$SRC/lqorch.py" "$W/t23/lqorch_copy.py"
# Hors ligne strict : un faux « gh » refuse tout appel (le test #23 consulte l'état d'un ticket).
mkdir -p "$W/bin"; printf '#!/bin/sh\nexit 1\n' > "$W/bin/gh"; chmod +x "$W/bin/gh"; export PATH="$W/bin:$PATH"
fails=0
# Échec = code de sortie non nul OU une ligne « FAIL » (le test #23 ne renvoie pas de code d'erreur).
run() { local name=$1 out rc=0; shift; out=$("$@" 2>&1) || rc=$?
        if [ "$rc" = 0 ] && ! grep -q '^FAIL' <<<"$out"; then echo "  ✓ $name : $(grep -c '^OK' <<<"$out") contrôles OK";
        else fails=$((fails + 1)); echo "  ✗ $name (code $rc)"; grep -E '^FAIL|Error|Traceback' <<<"$out" | head -20; fi; }
cd "$W"
run "#101 (statuts, livraison, e-mails)" env T101_BASE="$W/t101x" python3 -I "$HERE/../test_digorch_101.py"
run "#23 (anti-doublon e-mails)" env T23_BASE="$W/t23" python3 -I "$HERE/../../ticket-23/test_digorch_dedup.py"
run "combiné #139 + #154 + revue de file" python3 -I "$HERE/test_combined.py" "$SRC"
[ "$fails" = 0 ] || { echo "Tests de code : $fails série(s) en échec."; exit 1; }
echo "Tests de code : 3/3 séries réussies."
