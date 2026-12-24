#!/bin/sh
# REMPLACÉ le 24/12/2026 (#101) par docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh, qui installe
# #101 + #139 + #154 en une seule fois avec un vrai retour arrière. Ce script ne doit plus être lancé.
echo "Script remplacé : utiliser docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh (voir son README)." >&2
exit 2
# #139 — règle du propriétaire du 21/12/2026 : le label « backlog:concept » met un ticket de côté
# (SUSPENDED) dans DIGORCH, quels que soient ses autres labels. À lancer PAR LE PROPRIÉTAIRE :
#   sudo sh docs/claude-reports/ticket-139/apply-hold-labels.sh
# puis, quand `digorch status` n'affiche aucune session en cours : sudo systemctl restart dig-orch
# (un redémarrage pendant une session l'interromprait : KillMode=control-group).
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ORCH=/opt/dig-orch
STAMP=$(date +%Y%m%d-%H%M%S)
[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo." >&2; exit 1; }
if grep -q 'LQ_HOLD_LABELS' "$ORCH/lqorch.py"; then
  echo "lqorch.py déjà corrigé (LQ_HOLD_LABELS présent)."
else
  patch --dry-run -p3 -d "$ORCH" < "$HERE/digorch-hold-labels.patch" >/dev/null
  cp -p "$ORCH/lqorch.py" "$ORCH/lqorch.py.bak-139-$STAMP"
  patch -p3 -d "$ORCH" < "$HERE/digorch-hold-labels.patch"
fi
python3 -m py_compile "$ORCH/lqorch.py"
if grep -q '^LQ_HOLD_LABELS=' "$ORCH/instance.env"; then
  echo "instance.env contient déjà LQ_HOLD_LABELS."
else
  cp -p "$ORCH/instance.env" "$ORCH/instance.env.bak-139-$STAMP"
  printf '%s\n' "# #139 (21/12/2026) : registre d'idées jamais sélectionné sans GO + retrait du label." \
    "LQ_HOLD_LABELS='[\"backlog:concept\"]'" >> "$ORCH/instance.env"
fi
echo "OK. Retour arrière : restaurer les fichiers .bak-139-$STAMP (s'ils ont été créés) puis redémarrer dig-orch."
echo "Redémarrer quand aucune session ne tourne : sudo systemctl restart dig-orch"
