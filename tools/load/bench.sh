#!/usr/bin/env bash
# Un palier du test de charge (#140) sur une machine JETABLE : installe le rôle DEV, sème des joueurs fictifs, mesure, contrôle.
#   sudo bash tools/load/bench.sh <joueurs> <secondes> <archive> <sha256> <résultat.json> [--events]
# --events : clôture de saison et sauvegarde de la base PENDANT la mesure. Le jeu est limité à 1 cœur et 600 Mo.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true || "${BENCH_DISPOSABLE:-}" == yes ]] || { echo "REFUSÉ : machine jetable seulement (il installe nginx, un pare-feu, un service)" >&2; exit 2; }
USERS="$1"; SECS="$2"; A="$3"; SUM="$4"; OUT="$5"; EV="${6:-}"; I=dig-dev; D=dev.example.test; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
bash "$ROOT/deploy/vps/install.sh" --role dev --instance $I --domain $D --port 3100 --tls selfsigned --listen 127.0.0.1   # le proxy de la machine GitHub occupe parfois 127.0.0.2:443
echo 'banc:{PLAIN}banc' >/etc/$I/htpasswd;   # sans hachage : nginx le recalculerait à chaque fichier, ce que la PROD (sans mot de passe) ne fait pas
systemctl reload nginx
mkdir -p /etc/systemd/system/$I.service.d; printf '[Service]\nCPUQuota=100%%\nAllowedCPUs=0-1\n' >/etc/systemd/system/$I.service.d/bench.conf
systemctl daemon-reload; systemctl set-property --runtime nginx.service AllowedCPUs=0-1
dig-release -i $I deploy-file "$A" "$SUM"; systemctl stop $I
SE=(); [[ -z "$EV" ]] || SE=(--season-ends-in 75)
runuser -u $I -- env DB_FILE=/var/lib/$I/data/dev.sqlite HOME=/var/lib/$I node /opt/$I/current/tools/load/seed.js --users "$USERS" "${SE[@]}"
systemctl start $I; for _ in $(seq 60); do curl -fs localhost:3100/health >/dev/null && break; sleep 1; done
M="$(mktemp -d)"; cg() { echo "/sys/fs/cgroup$(systemctl show -p ControlGroup --value "$1")"; }
S=$(cg $I); N=$(cg nginx)
probe() { echo "$(date +%s%3N) $(awk '/usage_usec/{print $2}' "$S/cpu.stat") $(awk '/usage_usec/{print $2}' "$N/cpu.stat") $(cat "$S/memory.current") $(awk '/nr_throttled/{print $2}' "$S/cpu.stat") $(awk '{for(i=2;i<=NF;i++)if($i~/^wbytes/){split($i,a,"=");w+=a[2]}}END{print w+0}' "$S/io.stat") $(awk '/^anon /{print $2}' "$S/memory.stat")"; }
( while [[ ! -f $M/mark ]]; do sleep 0.2; done; while [[ "$(cat $M/mark)" == start ]]; do probe; sleep 2; done >"$M/probe" ) & P=$!
[[ -z "$EV" ]] || ( sleep 60; systemctl start $I-backup.service; echo "sauvegarde pendant la charge : $(systemctl show -p Result --value $I-backup.service)" ) &
RC=0; taskset -c 2,3 node "$ROOT/tools/load/run.js" --url https://127.0.0.1 --host $D --auth banc:banc --users "$USERS" --seconds "$SECS" --ramp $(( USERS / 4 > 20 ? USERS / 4 : 20 )) --mark "$M/mark" --out "$M/run.json" >/dev/null || RC=$?
wait $P; CK=0; node "/opt/$I/current/tools/load/check.js" /var/lib/$I/data/dev.sqlite >"$M/check.json" || CK=$?
journalctl -u $I --no-pager -o cat >"$M/log"; BUSY=$(grep -c SQLITE_BUSY "$M/log" || true); ERR=$(grep -cE '^\[(GET|POST|PUT)|Error:' "$M/log" || true); REST=$(systemctl show -p NRestarts --value $I)
node -e '
const fs=require("fs"),[m,busy,err,rest,out]=process.argv.slice(1),L=fs.readFileSync(m+"/probe","utf8").trim().split("\n").map(l=>l.split(" ").map(Number)),a=L[0],b=L.at(-1),dt=(b[0]-a[0])/1000,pk=i=>{let x=0;for(let k=1;k<L.length;k++)x=Math.max(x,(L[k][i]-L[k-1][i])/10/(L[k][0]-L[k-1][0]));return Math.round(x)};
const r={...JSON.parse(fs.readFileSync(m+"/run.json")),server:{cpuPct:Math.round((b[1]-a[1])/1e4/dt),cpuPeakPct:pk(1),nginxCpuPct:Math.round((b[2]-a[2])/1e4/dt),memMaxMb:Math.round(Math.max(...L.map(x=>x[3]))/1048576),heapMaxMb:Math.round(Math.max(...L.map(x=>x[6]))/1048576),throttled:b[4]-a[4],diskKbPerSecond:Math.round((b[5]-a[5])/1024/dt),sqliteBusy:+busy,loggedErrors:+err,restarts:+rest},check:JSON.parse(fs.readFileSync(m+"/check.json"))};
fs.writeFileSync(out,JSON.stringify(r,null,1));console.log(JSON.stringify(r,null,1))' "$M" "$BUSY" "$ERR" "$REST" "$OUT"
grep -E 'SQLITE_BUSY|^\[(GET|POST|PUT)|Error:|season|saison' "$M/log" | sort | uniq -c | sort -rn | head -12 || true
[[ $RC == 0 && $CK == 0 && $BUSY == 0 && $REST == 0 ]]
