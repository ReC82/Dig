#!/usr/bin/env bash
# Un palier du test de charge (#140) sur une machine JETABLE : installe le rôle DEV, sème des joueurs fictifs, mesure, contrôle.
#   sudo bash tools/load/bench.sh <joueurs> <secondes> <archive> <sha256> <résultat.json> [--events]
# --events : clôture de saison et sauvegarde de la base PENDANT la mesure.
# BENCH_MODE=1c (défaut) : jeu limité à 1 cœur, le cas le plus dur ; prod : réglage réel de la PROD, sans limite. Node n'exécute le jeu que sur UN cœur dans les deux
# cas ; « prod » laisse seulement les autres au ramasse-miettes, aux mots de passe, au disque et à nginx. Le générateur a toujours ses deux cœurs à lui.
# BENCH_PROBE=yes : sonde détaillée (probe.js). Elle ralentit le jeu d'environ 15 % : jamais pendant un palier jugé.
# BENCH_SLOW_CPU=20 (% d'un cœur, par tranches de 5 ms) et BENCH_SLOW_DISK=5 (ms par écriture forcée) imitent une machine lente, sur GitHub seulement.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true || "${BENCH_DISPOSABLE:-}" == yes ]] || { echo "REFUSÉ : machine jetable seulement (il installe nginx, un pare-feu, un service)" >&2; exit 2; }
USERS="$1"; SECS="$2"; A="$3"; SUM="$4"; OUT="$5"; EV="${6:-}"; I=dig-dev; D=dev.example.test; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
bash "$ROOT/deploy/vps/install.sh" --role dev --instance $I --domain $D --port 3100 --tls selfsigned --listen 127.0.0.1   # le proxy de la machine GitHub occupe parfois 127.0.0.2:443
echo 'banc:{PLAIN}banc' >/etc/$I/htpasswd;   # sans hachage : nginx le recalculerait à chaque fichier, ce que la PROD (sans mot de passe) ne fait pas
systemctl reload nginx
mkdir -p /etc/systemd/system/$I.service.d; MODE="${BENCH_MODE:-1c}"; SLOW="${BENCH_SLOW_CPU:-}"; DISK="${BENCH_SLOW_DISK:-}"; C=$(nproc); GEN=$((C-2)),$((C-1)); GAME=0-$((C-3)); PR=/var/lib/$I/sonde
[[ "$MODE" == 1c || "$MODE" == prod ]] || { echo "BENCH_MODE inconnu : $MODE" >&2; exit 2; }
[[ -z "$SLOW$DISK" || "${GITHUB_ACTIONS:-}" == true ]] || { echo "REFUSÉ : machine lente imitée sur GitHub seulement" >&2; exit 2; }
QUOTA=; [[ "$MODE" == prod ]] || QUOTA=$'CPUQuota=100%\n'; [[ -z "$SLOW" ]] || QUOTA="CPUQuota=$SLOW%"$'\nCPUQuotaPeriodSec=5ms\n'
install -m 644 "$ROOT/tools/load/probe.js" /opt/$I/sonde.js; rm -rf "$PR"; install -d -o $I -g $I "$PR"
ENVS="DIG_SONDE=non"; [[ "${BENCH_PROBE:-}" != yes ]] || ENVS="NODE_OPTIONS=--require=/opt/$I/sonde.js DIG_PROBE=$PR"
if [[ -n "$DISK" ]]; then
  printf '#define _GNU_SOURCE\n#include <unistd.h>\n#include <sys/syscall.h>\nint fsync(int f){int r=syscall(SYS_fsync,f);usleep(%d);return r;}\nint fdatasync(int f){int r=syscall(SYS_fdatasync,f);usleep(%d);return r;}\n' $((DISK*1000)) $((DISK*1000)) >/opt/$I/lent.c
  gcc -shared -fPIC -o /opt/$I/lent.so /opt/$I/lent.c; ENVS="$ENVS LD_PRELOAD=/opt/$I/lent.so"
fi
printf '[Service]\n%sAllowedCPUs=%s\nEnvironment=%s\n' "$QUOTA" "$GAME" "$ENVS" >/etc/systemd/system/$I.service.d/bench.conf
systemctl daemon-reload; systemctl set-property --runtime nginx.service AllowedCPUs=$GAME
dig-release -i $I deploy-file "$A" "$SUM"; systemctl stop $I
SE=(); [[ -z "$EV" ]] || SE=(--season-ends-in 75)
runuser -u $I -- env DB_FILE=/var/lib/$I/data/dev.sqlite HOME=/var/lib/$I node /opt/$I/current/tools/load/seed.js --users "$USERS" "${SE[@]}"
systemctl start $I; for _ in $(seq 60); do curl -fs localhost:3100/health >/dev/null && break; sleep 1; done
M="$(mktemp -d)"; cg() { echo "/sys/fs/cgroup$(systemctl show -p ControlGroup --value "$1")"; }
S=$(cg $I); N=$(cg nginx)
probe() { echo "$(date +%s%3N) $(awk '/^usage_usec/{print $2}' "$S/cpu.stat") $(awk '/usage_usec/{print $2}' "$N/cpu.stat") $(cat "$S/memory.current") $(awk '/nr_throttled/{print $2}' "$S/cpu.stat") $(awk '{for(i=2;i<=NF;i++)if($i~/^wbytes/){split($i,a,"=");w+=a[2]}}END{print w+0}' "$S/io.stat") $(awk '/^anon /{print $2}' "$S/memory.stat")"; }
( while [[ ! -f $M/mark ]]; do sleep 0.2; done; touch $PR/start; while [[ "$(cat $M/mark)" == start ]]; do probe; sleep 2; done >"$M/probe"; touch $PR/end ) & P=$!
[[ -z "$EV" ]] || ( sleep 60; systemctl start $I-backup.service; echo "sauvegarde pendant la charge : $(systemctl show -p Result --value $I-backup.service)" ) &
RC=0; taskset -c $GEN node "$ROOT/tools/load/run.js" --url https://127.0.0.1 --host $D --auth banc:banc --users "$USERS" --seconds "$SECS" --ramp $(( USERS / 4 > 20 ? USERS / 4 : 20 )) --mark "$M/mark" --out "$M/run.json" >/dev/null || RC=$?
wait $P; for _ in $(seq 40); do [[ "${BENCH_PROBE:-}" != yes || -s $PR/probe.json ]] && break; sleep 0.5; done; [[ -s $PR/probe.json ]] || echo '{}' >$PR/probe.json; cp $PR/probe.json $M/sonde.json; CK=0; node "/opt/$I/current/tools/load/check.js" /var/lib/$I/data/dev.sqlite >"$M/check.json" || CK=$?
journalctl -u $I --no-pager -o cat >"$M/log"; BUSY=$(grep -c SQLITE_BUSY "$M/log" || true); ERR=$(grep -cE '^\[(GET|POST|PUT)|Error:' "$M/log" || true); REST=$(systemctl show -p NRestarts --value $I)
node -e '
const fs=require("fs"),[m,busy,err,rest,out]=process.argv.slice(1),L=fs.readFileSync(m+"/probe","utf8").trim().split("\n").map(l=>l.split(" ").map(Number)),a=L[0],b=L.at(-1),dt=(b[0]-a[0])/1000,pk=i=>{let x=0;for(let k=1;k<L.length;k++)x=Math.max(x,(L[k][i]-L[k-1][i])/10/(L[k][0]-L[k-1][0]));return Math.round(x)};
const r={...JSON.parse(fs.readFileSync(m+"/run.json")),server:{cpuPct:Math.round((b[1]-a[1])/1e4/dt),cpuPeakPct:pk(1),nginxCpuPct:Math.round((b[2]-a[2])/1e4/dt),memMaxMb:Math.round(Math.max(...L.map(x=>x[3]))/1048576),heapMaxMb:Math.round(Math.max(...L.map(x=>x[6]))/1048576),throttled:b[4]-a[4],diskKbPerSecond:Math.round((b[5]-a[5])/1024/dt),sqliteBusy:+busy,loggedErrors:+err,restarts:+rest},check:JSON.parse(fs.readFileSync(m+"/check.json")),sonde:JSON.parse(fs.readFileSync(m+"/sonde.json"))};
fs.writeFileSync(out,JSON.stringify(r,null,1));console.log(JSON.stringify(r,null,1))' "$M" "$BUSY" "$ERR" "$REST" "$OUT"
grep -E 'SQLITE_BUSY|^\[(GET|POST|PUT)|Error:|season|saison' "$M/log" | sort | uniq -c | sort -rn | head -12 || true
[[ $RC == 0 && $CK == 0 && $BUSY == 0 && $REST == 0 ]]
