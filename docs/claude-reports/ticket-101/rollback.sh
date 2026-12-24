#!/usr/bin/env bash
# REMPLACÉ le 24/12/2026 (#101) par docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh, qui installe
# #101 + #139 + #154 en une seule fois avec un vrai retour arrière. Ce script ne doit plus être lancé.
echo "Script remplacé : utiliser docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh (voir son README)." >&2
exit 2
# Retour arrière du correctif #101 : sudo bash rollback.sh <dossier de sauvegarde créé par apply.sh>
# Restaure lqorch.py, session_prompt.md et instance.env. La base d'état N'EST PAS restaurée : les
# colonnes ajoutées (delivery, deployed_sha…) sont simplement ignorées par l'ancien code.
set -euo pipefail
B=${1:?dossier de sauvegarde}
OPT=/opt/dig-orch
[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo."; exit 2; }
for f in lqorch.py session_prompt.md instance.env; do [ -f "$B/$f" ]; done
sudo -u ubuntu -H digorch pause >/dev/null || true
for _ in $(seq 1 260); do
  [ "$(sqlite3 -readonly /home/ubuntu/.local/state/dig-orch/state.db 'select count(*) from sessions where ended_at is null')" = 0 ] && break
  sleep 30
done
install -m 755 -o root -g root "$B/lqorch.py" "$OPT/lqorch.py"
install -m 644 -o root -g root "$B/session_prompt.md" "$OPT/session_prompt.md"
install -m 644 -o root -g root "$B/instance.env" "$OPT/instance.env"
systemctl restart dig-orch
sleep 3
sudo -u ubuntu -H digorch resume >/dev/null
systemctl is-active dig-orch
echo "Code d'avant #101 restauré depuis $B."
