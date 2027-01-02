#!/usr/bin/env bash
# Session unique du propriétaire sur le VPS (#140) : correction de cloud-init, redémarrage, vérification, puis mesure de charge. Une commande, rien à surveiller.
#   sudo bash deploy/vps/session.sh <commit> [options et paliers de bench-vps.sh]
# Si un contrôle de cloud-init échoue : rien n'est modifié, pas de redémarrage, pas de mesure. S'il est déjà réparé : la mesure part tout de suite, sans redémarrer.
# Après le redémarrage, la suite part seule (minuterie jetable), une seule fois. Résultat complet, sans adresse ni nom de serveur : /root/dig-session.txt
# Annuler la correction de cloud-init : voir docs/PROD-DEV.md. Aucun jeu publié, aucune donnée de joueur, page de maintenance inchangée.
set -euo pipefail
S=/opt/dig-suite; OUT=/root/dig-session.txt; U=/etc/systemd/system/dig-suite
die() { echo "[session] REFUSÉ : $*" >&2; exit 2; }
say() { echo "$*" | tee -a "$OUT"; }
bench() {   # mesure, puis état du serveur ; retire tout ce que la session a posé
  local rc=0; say "— Mesure de charge —"
  bash "$S/src/tools/load/bench-vps.sh" "$@" >"$S/banc.log" 2>&1 || rc=$?
  if [[ -s /root/dig-banc.txt && /root/dig-banc.txt -nt "$S/debut" ]]; then cat /root/dig-banc.txt >>"$OUT"; else say "pas de mesure (code $rc) :"; tail -15 "$S/banc.log" >>"$OUT"; fi
  say "— État du serveur —"; say "services en échec : $(systemctl --failed --no-legend --plain | awk '{print $1}' | paste -sd' ' | grep . || echo aucun)"
  say "SSH : $(sshd -T -C user=root,host=x,addr=127.0.0.1 | grep -cE '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication) no$')/3 protections actives ; ports ouverts : $(ufw status | awk '$2=="ALLOW"{print $1}' | sort -u | paste -sd' ')"
  say "FIN $(date -u +%FT%H:%MZ), mesure : $([[ $rc == 0 ]] && echo 'objectifs tenus' || echo 'objectifs non tenus ou mesure incomplète')"
}
if [[ "${1:-}" == --suite ]]; then
  [[ $EUID == 0 && -f "$S/args" ]] || die "étape automatique"
  systemctl disable -q --now dig-suite.timer; rm -f "$U.timer" "$U.service"; systemctl daemon-reload   # une seule fois, quoi qu'il arrive
  trap 'rm -rf -- "$S"' EXIT; mapfile -t ARGS <"$S/args"; timeout 300 cloud-init status --wait >/dev/null 2>&1 || true
  if [[ -f "$S/reboot" ]]; then say "— Après redémarrage —"; python3 -I "$S/src/deploy/vps/cloud-init-fix.py" verify >>"$OUT" 2>&1 || { say "FIN : cloud-init non réparé, pas de mesure"; exit 0; }; fi
  bench "${ARGS[@]}"; exit 0
fi
[[ $EUID == 0 ]] || die "à lancer avec sudo"; [[ "${1:-}" =~ ^[0-9a-f]{40}$ ]] || die "commit complet attendu"
[[ -f /etc/nginx/conf.d/dig-http.conf ]] || die "poser d'abord la page de maintenance"
[[ ! -e /opt/dig/current && ! -e /var/lib/dig/data/dig.sqlite ]] || die "un jeu est déjà installé sur ce serveur"
[[ ! -e "$S" && ! -e /run/dig-banc ]] || die "une session ou une mesure est déjà en cours (voir $OUT)"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; FIX=(python3 -I "$ROOT/deploy/vps/cloud-init-fix.py"); : >"$OUT"; chmod 600 "$OUT"; say "Session DIG! $(date -u +%FT%H:%MZ), version ${1:0:7}"
install -d -m 700 "$S"; cp -r "$ROOT" "$S/src"; chown -R root:root "$S"; touch "$S/debut"; printf '%s\n' "$@" >"$S/args"
say "— cloud-init —"
if "${FIX[@]}" verify >"$S/verify" 2>&1; then cat "$S/verify" | tee -a "$OUT"; say "déjà réparé : pas de redémarrage"
elif "${FIX[@]}" apply 2>&1 | tee -a "$OUT"; then touch "$S/reboot"
else rm -rf -- "$S"; say "FIN : rien modifié, pas de redémarrage, pas de mesure"; exit 1; fi
printf '[Unit]\nDescription=Suite de la session DIG! (une fois)\n[Service]\nType=exec\nExecStart=/bin/bash %s/src/deploy/vps/session.sh --suite\n' "$S" >"$U.service"
printf '[Unit]\nDescription=Suite de la session DIG! (une fois)\n[Timer]\n%s\n[Install]\nWantedBy=timers.target\n' "$([[ -f "$S/reboot" ]] && echo OnBootSec=60 || echo OnActiveSec=2)" >"$U.timer"
systemctl daemon-reload; systemctl enable -q dig-suite.timer
if [[ -f "$S/reboot" ]]; then
  say "redémarrage dans 5 s ; la suite part seule"; echo "Reviens dans 40 min environ, puis : sudo cat $OUT   (terminé quand la dernière ligne commence par FIN)"
  systemd-run --quiet --on-active=5 systemctl reboot
else systemctl restart dig-suite.timer; echo "Mesure lancée. Dans 40 min environ : sudo cat $OUT   (terminé quand la dernière ligne commence par FIN)"; fi
