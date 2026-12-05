#!/usr/bin/env bash
# Tests hors ligne du correctif #101 : applique les patchs sur des COPIES de /opt/dig-orch dans /tmp,
# lance les 34 contrôles #101 et les 8 contrôles #23 (non-régression). Aucun e-mail, aucun label réel.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SRC=${SRC:-/opt/dig-orch}
W=$(mktemp -d /tmp/t101-run.XXXXXX)
trap 'rm -rf "$W" /tmp/t101x /tmp/t23' EXIT
cp "$SRC/lqorch.py" "$SRC/session_prompt.md" "$SRC/instance.env" "$W/"
for f in lqorch.py session_prompt.md instance.env; do patch -s -p1 -d "$W" < "$HERE/$f.patch"; done
python3 -m py_compile "$W/lqorch.py"
rm -rf /tmp/t101x /tmp/t23 && mkdir -p /tmp/t101x /tmp/t23/state
cp "$W/lqorch.py" /tmp/t101x/lqorch_copy.py && cp "$W/lqorch.py" /tmp/t23/lqorch_copy.py
(cd /tmp && python3 -I "$HERE/test_digorch_101.py")
(cd /tmp && python3 -I "$HERE/../ticket-23/test_digorch_dedup.py")
echo "Patchs appliqués proprement sur une copie de $SRC ; tests terminés."
