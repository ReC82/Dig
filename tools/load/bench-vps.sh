#!/usr/bin/env bash
# Mesure de charge sur le futur serveur PROD (#140), lancée par son propriétaire AVANT l'arrivée des joueurs. Refusée dès qu'un jeu y est installé.
#   sudo bash tools/load/bench-vps.sh <commit> [paliers « joueurs:secondes »…]      défaut : 50:60 100:60 150:60 100:720
# Jeu fictif (dig-dev) écouté en local seulement ; la page publique ne change pas. Tout est désinstallé entre les paliers et à la fin.
# Résultat, sans adresse ni nom de serveur : /root/dig-banc.txt
set -euo pipefail
die() { echo "[banc] REFUSÉ : $*" >&2; exit 2; }
SHA="${1:-}"; shift || true; RUNS=("$@"); (( ${#RUNS[@]} )) || RUNS=(50:60 100:60 150:60 100:720)
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || die "commit complet attendu"; for r in "${RUNS[@]}"; do [[ "$r" =~ ^[0-9]{1,3}:[0-9]{2,4}$ ]] || die "palier invalide : $r"; done
[[ $EUID == 0 ]] || die "à lancer avec sudo"; I=dig-dev
[[ -f /etc/nginx/conf.d/dig-http.conf ]] || die "poser d'abord la page de maintenance"
[[ ! -e /opt/dig/current && ! -e /var/lib/dig/data/dig.sqlite ]] || die "un jeu est déjà installé sur ce serveur"
[[ ! -e /etc/$I || -e /run/dig-banc ]] || die "un serveur DEV existe ici"
(( $(nproc) >= 4 )) || die "4 cœurs au moins"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; . "$ROOT/deploy/vps/native-tools.sh"; OUT=/root/dig-banc.txt; W="$(mktemp -d)"; chmod 755 "$W"; touch /run/dig-banc
clean() {
  systemctl disable -q --now $I.service $I-backup.timer $I-watch.timer 2>/dev/null || true
  rm -rf -- "/etc/${I:?}" "/opt/${I:?}" "/var/lib/${I:?}" "/var/backups/${I:?}" "/var/lib/dig-release/${I:?}" /etc/systemd/system/$I.service.d
  rm -f -- /etc/systemd/system/$I{.service,-backup.service,-backup.timer,-watch.service,-watch.timer} /etc/nginx/conf.d/$I{,-http}.conf /var/log/$I-release.log
  systemctl daemon-reload; systemctl set-property --runtime nginx.service AllowedCPUs= ; systemctl reload nginx
  if id $I >/dev/null 2>&1; then userdel $I; fi
}
trap 'clean; rm -rf -- "$W" /run/dig-banc' EXIT
native_tools; command -v git >/dev/null || apt-get install -y -qq git >/dev/null
# L'archive est construite sans droits d'administrateur, comme sur GitHub
install -d -o dig -g dig "$W/src" "$W/art"; as() { runuser -u dig -- env -C "$W/src" HOME="$W/src" npm_config_cache="$W/art/npm" "$@"; }
as git init -q .; as git fetch -q --depth 1 https://github.com/ReC82/Dig.git "$SHA"; as git checkout -q FETCH_HEAD
as bash scripts/release/build-artifact.sh "$SHA" "$W/art" >"$W/build.log" 2>&1 || { native_log "$W/build.log"; die "archive non construite (lignes ci-dessus)"; }; A="$(ls "$W"/art/*.tar.gz)"; SUM="$(cat "$W/art/SHA256")"
{ echo "Banc DIG! $(date -u +%FT%H:%MZ), version ${SHA:0:7}, $(nproc) cœurs ($(lscpu | sed -n 's/^Model name: *//p' | head -1)), $(awk '/MemTotal/{print int($2/1048576)}' /proc/meminfo) Go, jeu limité à 1 cœur"
  echo "joueurs secondes | p95 ms | p99 ms | 5xx | requêtes | cœur % moyen/pic | Mo | vol CPU % | base | verdict"; } >"$OUT"
RC=0; steal() { awk '/^cpu /{t=0;for(i=2;i<=9;i++)t+=$i;print $9,t}' /proc/stat; }
for r in "${RUNS[@]}"; do
  U=${r%:*}; S=${r#*:}; EV=(); (( S < 300 )) || EV=(--events); clean; read -r s0 t0 < <(steal); E=0
  BENCH_DISPOSABLE=yes bash "$ROOT/tools/load/bench.sh" "$U" "$S" "$A" "$SUM" "$W/r.json" "${EV[@]}" >"$W/log" 2>&1 || E=$?
  read -r s1 t1 < <(steal)
  if [[ -f "$W/r.json" ]]; then node "$ROOT/tools/load/line.js" "$W/r.json" "$U" "$S" "$(( 100 * (s1 - s0) / (t1 - t0 + 1) ))" "$E" >>"$OUT" || RC=1; else echo "$U $S | pas de mesure : $(tail -1 "$W/log" | cut -c1-120)" >>"$OUT"; RC=1; fi
  rm -f "$W/r.json"; tail -1 "$OUT"
done
echo; cat "$OUT"; exit $RC
