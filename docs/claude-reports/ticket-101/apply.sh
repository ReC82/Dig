#!/usr/bin/env bash
# REMPLACÉ le 24/12/2026 (#101) par docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh, qui installe
# #101 + #139 + #154 en une seule fois avec un vrai retour arrière. Ce script ne doit plus être lancé.
echo "Script remplacé : utiliser docs/claude-reports/ticket-101/2026-12-24/digorch-install.sh (voir son README)." >&2
exit 2
# Installe le correctif DIGORCH #101 dans /opt/dig-orch. À lancer PAR LE PROPRIÉTAIRE :
#   sudo bash apply.sh            (attend la fin de la session Claude en cours, 2 h 10 au plus)
# Étapes : contrôle des empreintes → sauvegarde (code, config, base d'état) → tests hors ligne →
# pause de DIGORCH → attente de la fin de session → installation → redémarrage du service
# (instance.env n'est relu qu'au démarrage) → reprise → création des nouveaux labels GitHub.
# Retour arrière : sudo bash rollback.sh <dossier de sauvegarde affiché>.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
OPT=/opt/dig-orch
STATE=/home/ubuntu/.local/state/dig-orch
[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo."; exit 2; }
asu() { sudo -u ubuntu -H "$@"; }
echo "1/7 Empreintes du code en service"
echo "1aeb6e0aa0e3bccec1c643a75cca4f4b  $OPT/lqorch.py" | md5sum -c --quiet
echo "bb4fda1ad20edf4acc0c6870161810eb  $OPT/session_prompt.md" | md5sum -c --quiet
echo "2/7 Sauvegarde"
B=/home/ubuntu/backups/dig-orch/config-$(date +%Y%m%d-%H%M%S)-pre-101
mkdir -p "$B" && cp -a "$OPT/." "$B/"
asu sqlite3 "$STATE/state.db" ".backup '$B/state.db'"
[ "$(sqlite3 -readonly "$B/state.db" 'pragma quick_check')" = ok ]
chown -R ubuntu:ubuntu "$B"
echo "   sauvegarde : $B"
echo "3/7 Préparation et tests hors ligne"
W=$(mktemp -d /tmp/t101-apply.XXXXXX)
cp "$OPT/lqorch.py" "$OPT/session_prompt.md" "$OPT/instance.env" "$W/"
for f in lqorch.py session_prompt.md instance.env; do patch -s -p1 -d "$W" < "$HERE/$f.patch"; done
python3 -m py_compile "$W/lqorch.py"
chmod -R a+rX "$W"
asu env SRC="$OPT" bash "$HERE/run-offline-tests.sh" | tail -3
echo "4/7 Pause de DIGORCH et attente de la fin de la session en cours"
asu digorch pause >/dev/null
for _ in $(seq 1 260); do
  running=$(sqlite3 -readonly "$STATE/state.db" "select count(*) from sessions where ended_at is null")
  [ "$running" = 0 ] && break
  sleep 30
done
[ "$running" = 0 ] || { echo "Session toujours en cours : rien installé. digorch resume pour reprendre."; asu digorch resume; exit 1; }
echo "5/7 Installation"
install -m 755 -o root -g root "$W/lqorch.py" "$OPT/lqorch.py"
install -m 644 -o root -g root "$W/session_prompt.md" "$OPT/session_prompt.md"
install -m 644 -o root -g root "$W/instance.env" "$OPT/instance.env"
echo "6/7 Redémarrage du superviseur (relit instance.env) et reprise"
systemctl restart dig-orch
sleep 3
asu digorch resume >/dev/null
systemctl is-active dig-orch
echo "7/7 Labels GitHub (créés ou mis à jour, aucun ticket modifié)"
asu gh label create "statut: déployé — à tester" --repo ReC82/Dig --color 0e8a16 --force \
  --description "DIGORCH — en production, vérifiable dans le jeu (rien à approuver)"
asu gh label create "statut: bloqué — décision propriétaire" --repo ReC82/Dig --color e11d21 --force \
  --description "DIGORCH — UNE décision métier précise attendue (voir le dernier commentaire)"
asu gh label create "statut: terminé — vérifié" --repo ReC82/Dig --color c2e0c6 --force \
  --description "DIGORCH — terminé et vérifié techniquement, aucun test joueur requis"
asu gh label create "statut: terminé — confirmé" --repo ReC82/Dig --color 0e8a16 --force \
  --description "Posé par le propriétaire seul après vérification en jeu"
asu gh label edit "statut: en attente de validation" --repo ReC82/Dig \
  --description "ANCIEN label (#101) — remplacé par « déployé — à tester » ou « bloqué — décision propriétaire »" || true
rm -rf "$W"
echo
echo "Installé. Revue de la file (simulation puis application) :"
echo "  digorch relabel $HERE/queue-review-2026-12-05.json"
echo "  digorch relabel $HERE/queue-review-2026-12-05.json --apply"
echo "Retour arrière : sudo bash $HERE/rollback.sh $B"
