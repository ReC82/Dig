#!/usr/bin/env bash
# Recette automatique d'un serveur PROD vierge (#140), sur une machine JETABLE : installation deux fois, mise en service par SSH avec code,
# refus attendus, version défectueuse, retour arrière, sauvegarde restaurée, transfert des données, ancienne adresse.
#   sudo bash deploy/vps/test-vps.sh <dossier : v1.tgz v2.tgz v3.tgz et leurs étiquettes>
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true || "${BENCH_DISPOSABLE:-}" == yes ]] || { echo "REFUSÉ : machine jetable seulement" >&2; exit 2; }
W="$1"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; D=play.example.test; O=ancien.example.test; N=0
ok() { N=$((N+1)); echo "ok $N - $*"; }; ko() { echo "ÉCHEC - $*" >&2; journalctl -u dig -n 30 --no-pager >&2 || true; exit 1; }
yes() { local l="$1"; shift; "$@" >/tmp/o 2>&1 || { cat /tmp/o >&2; ko "$l"; }; ok "$l"; }
no()  { local l="$1" want="$2"; shift 2; if "$@" >/tmp/o 2>&1; then ko "$l (accepté)"; fi; grep -q "$want" /tmp/o || { cat /tmp/o >&2; ko "$l : mauvaise raison"; }; ok "$l"; }
tag() { cat "$W/$1.tag"; }; sum() { cat "$W/$1.sum"; }
mkdir -p /srv/art; for v in v1 v2 v3; do mkdir -p "/srv/art/$(tag $v)"; cp "$W/$v.tgz" "/srv/art/$(tag $v)/dig-$(tag $v).tar.gz"; done
ssh-keygen -q -t ed25519 -N '' -f /root/k
INST=(env DIG_BENCH_SQLITE=machine-jetable bash "$ROOT/deploy/vps/install.sh" --role production --domain "$D" --www --old-domain "$O" --tls selfsigned --listen 127.0.0.1 --artifact-base file:///srv/art --deploy-key /root/k.pub)
# 1. Socle seul, comme sur le VPS réel : rien de visible depuis l'extérieur, clé bridée déjà utilisable
bash "$ROOT/deploy/vps/install.sh" --role production --domain "$D" --deploy-key /root/k.pub --socle >/tmp/i0 2>&1 || { cat /tmp/i0; exit 1; }; grep -q 'otpauth://' /tmp/i0 || ko "secret non remis"
[[ ! -e /etc/nginx/conf.d/dig.conf ]] || ko "site configuré par le socle"; ufw status >/tmp/u; ! grep -qE '^(80|443)' /tmp/u || ko "port web ouvert par le socle"; grep -q '^22/tcp' /tmp/u || ko "port SSH fermé"
systemctl start dig dig-watch dig-backup || ko "service sans version"; ! systemctl is-active -q dig || ko "jeu démarré sans version"; ok "socle : ni site, ni port web, ni jeu"
ssh -i /root/k -o BatchMode=yes -o StrictHostKeyChecking=accept-new digdeploy@127.0.0.1 status >/tmp/st 2>&1 || { cat /tmp/st; ko "état par la clé de déploiement"; }; cat /tmp/st; ok "clé de déploiement : état lisible, rien d'autre"
# 2. Page de maintenance, avec une vraie demande de certificat auprès d'une autorité d'essai locale (Pebble), pare-feu actif
grep -q " $D" /etc/hosts || echo "127.0.0.1 $D www.$D $O www.$O" >>/etc/hosts
docker create --name pebble --network host --add-host "$D:127.0.0.1" --add-host "www.$D:127.0.0.1" --add-host "$O:127.0.0.1" -e PEBBLE_VA_NOSLEEP=1 -e PEBBLE_WFE_NONCEREJECT=0 ghcr.io/letsencrypt/pebble:latest -config /test/config/dig.json >/dev/null
docker cp pebble:/test /tmp/pebble; node -e 'const fs=require("fs"),d="/tmp/pebble/config/",c=JSON.parse(fs.readFileSync(d+"pebble-config.json"));c.pebble.httpPort=80;c.pebble.tlsPort=443;if(c.pebble.profiles)c.pebble.profiles={default:{description:"90 jours",validityPeriod:7776000}};fs.writeFileSync(d+"dig.json",JSON.stringify(c))'
docker cp /tmp/pebble/config/dig.json pebble:/test/config/dig.json; docker start pebble >/dev/null; export REQUESTS_CA_BUNDLE=/tmp/pebble/certs/pebble.minica.pem; for _ in $(seq 30); do curl -fs --cacert $REQUESTS_CA_BUNDLE https://localhost:14000/dir >/dev/null && break; sleep 1; done
MA=(bash "$ROOT/deploy/vps/install.sh" --role production --domain "$D" --www --deploy-key /root/k.pub --listen 127.0.0.1 --maintenance --tls certbot --tls-email recette@example.test --acme-server https://localhost:14000/dir)
"${MA[@]}" >/tmp/m1 2>&1 || { cat /tmp/m1; docker logs pebble 2>&1 | tail -30; ko "page de maintenance"; }
LE=/etc/letsencrypt/live/$D/fullchain.pem; openssl x509 -in $LE -noout -issuer -ext subjectAltName >/tmp/crt; cat /tmp/crt; grep -qi pebble /tmp/crt && grep -q "DNS:www.$D" /tmp/crt || ko "certificat"; ok "certificat obtenu par http alors que le socle avait fermé les ports web"
code() { curl -sk -o /tmp/body -D /tmp/hd -w '%{http_code}' "$@" || true; }
[[ "$(code "https://$D/")" == 503 ]] && grep -q 'Site en préparation' /tmp/body && grep -qi '^retry-after' /tmp/hd || ko "page neutre"; ! grep -qiE '<script|/js/|lodygames' /tmp/body || ko "page trop bavarde"
for u in api/version index.html js/main.js health; do [[ "$(code "https://$D/$u")" == 503 ]] || ko "maintenance : /$u"; done; ! ss -Hltn '( sport = :3000 )' | grep -q . || ko "jeu démarré"; ok "page neutre seule : ni jeu, ni API, ni fichier"
[[ "$(code "https://www.$D/a?ref=x")" == 301 ]] && grep -qi "^location: https://$D/a?ref=x" /tmp/hd || ko "www"; [[ "$(code "http://$D/a?ref=x")" == 301 ]] && grep -qi "^location: https://$D/a?ref=x" /tmp/hd || ko "http"; ok "www et http renvoient vers l'adresse principale, paramètres gardés"
[[ "$(code http://127.0.0.1/)" == 000 && "$(code https://127.0.0.1/)" == 000 ]] || ko "adresse IP seule"; ok "adresse IP seule : aucune réponse"
ufw status >/tmp/u; grep -q '^80/tcp' /tmp/u && grep -q '^443/tcp' /tmp/u || ko "ports web"
"${MA[@]}" >/tmp/m2 2>&1 || { cat /tmp/m2; ko "maintenance relancée"; }; ! grep -qE 'écrit :|créé :|otpauth|Requesting' /tmp/m2 || { cat /tmp/m2; ko "maintenance : deuxième passage"; }
S1=$(openssl x509 -in $LE -noout -serial); certbot renew --force-renewal --no-random-sleep-on-renew >/tmp/rn 2>&1 || { cat /tmp/rn; ko renouvellement; }; [[ "$(openssl x509 -in $LE -noout -serial)" != "$S1" ]] || ko "renouvellement sans effet"; systemctl is-enabled -q certbot.timer || ko "minuterie de renouvellement"
served() { openssl s_client -connect 127.0.0.1:443 -servername "$1" </dev/null 2>/dev/null | openssl x509 -noout -serial; }
S2=$(openssl x509 -in $LE -noout -serial); for _ in $(seq 10); do [[ "$(served "$D")" != "$S2" ]] || break; sleep 1; done   # nginx recharge en arrière-plan
[[ "$(served "$D")" == "$S2" ]] || { cat /tmp/rn "/etc/letsencrypt/renewal/$D.conf"; ko "nouveau certificat non servi"; }; ok "certificat renouvelé et servi sans intervention"
yes "surveillance active avant le jeu" /usr/local/lib/dig/dig-watch dig; systemctl stop nginx; no "surveillance : nginx arrêté signalé" "nginx est arrêté" /usr/local/lib/dig/dig-watch dig; systemctl start nginx
yes "essai de restauration sur base fictive" bash "$ROOT/deploy/vps/restore-drill.sh"; cat /tmp/o; ! ls -d /var/backups/dig/essai-* 2>/dev/null || ko "essai non nettoyé"
no "jeu refusé en PROD sur SQLite" "PostgreSQL d'abord" "${INST[@]:2}"
"${INST[@]}" >/tmp/i1 2>&1 || { cat /tmp/i1; exit 1; }; ok "installation d'un serveur vierge"; ! grep -q 'otpauth://' /tmp/i1 || ko "secret du téléphone remplacé"
E1=$(sha256sum /etc/dig/dig.env /etc/dig/release-totp.secret); "${INST[@]}" >/tmp/i2 2>&1 || { cat /tmp/i2; exit 1; }
if grep -qE 'écrit :|créé :|otpauth' /tmp/i2; then cat /tmp/i2; ko "deuxième passage"; fi; [[ "$(sha256sum /etc/dig/dig.env /etc/dig/release-totp.secret)" == "$E1" ]] || ko "secrets changés"; ok "deuxième installation : rien ne change, secrets gardés"

LC=0; next() {   # code neuf dans C : toujours plus récent que le précédent, jamais périmé
  local n=$(( $(date +%s) / 30 )); LC=$(( LC + 1 > n - 8 ? LC + 1 : n - 8 )); while (( LC > $(date +%s) / 30 + 1 )); do sleep 2; done
  C=$(node -e 'const t=require("/usr/local/lib/dig/totp.js");console.log(t.codeAt(require("fs").readFileSync("/etc/dig/release-totp.secret","utf8").trim(),Number(process.argv[1])))' $LC); }
S() { ssh -i /root/k -o BatchMode=yes -o StrictHostKeyChecking=accept-new digdeploy@127.0.0.1 "$@"; }
ver() { curl -fs localhost:3000/api/version; }
no "commande libre refusée par la clé" "commande refusée" S "cat /etc/dig/dig.env"
no "deploy-file refusé par la clé" "commande refusée" S "deploy-file /root/x $(sum v1)"
no "deploy-file refusé sur la PROD, même root" "réservé au serveur DEV" dig-release deploy-file "$W/v1.tgz" "$(sum v1)"
no "sans code" "commande refusée" S "deploy $(tag v1) $(sum v1)"
no "faux code" "code refusé" S "deploy $(tag v1) $(sum v1) 000000"
next; yes "première version en service par SSH" S "deploy $(tag v1) $(sum v1) $C"; [[ "$(ver)" == *"$(tag v1 | tail -c 8)"* ]] || ko "version v1"
no "même code une deuxième fois" "code refusé" S "rollback $C"
next; no "empreinte différente" "empreinte différente" S "deploy $(tag v2) $(sum v1) $C"
ENV=$(systemctl show dig -p Environment --value); [[ "$ENV" == *DIG_ENV=production* ]] || ko env
curl -fs localhost:3000/ | grep -q "https://$D/" || ko "adresse publique"; ! curl -s localhost:3000/ | grep -qE 'lodygames|dig-dev-banner' || ko "domaine ou bandeau en dur"; ok "aucun ancien domaine ni bandeau DEV dans la page"
curl -s -c /tmp/j -H 'X-Forwarded-Proto: https' -H 'Content-Type: application/json' -d '{"username":"recette140","email":"recette140@example.invalid","password":"recette-140"}' localhost:3000/api/register | grep -q recette140 || ko inscription; ok "un joueur s'inscrit"
next; yes "deuxième version" S "deploy $(tag v2) $(sum v2) $C"; [[ "$(ver)" == *"$(tag v2 | tail -c 8)"* ]] || ko "version v2"
next; no "version défectueuse : retour automatique" "retour à" S "deploy $(tag v3) $(sum v3) $C"; [[ "$(ver)" == *"$(tag v2 | tail -c 8)"* ]] || ko "retour v2"
next; yes "retour arrière demandé" S "rollback $C"; [[ "$(ver)" == *"$(tag v1 | tail -c 8)"* ]] || ko "retour v1"
DB=/var/lib/dig/data/dig.sqlite; [[ "$(sqlite3 -readonly $DB "SELECT COUNT(*) FROM users WHERE username='recette140'")" == 1 ]] || ko "joueur perdu"; ok "joueur toujours là après mises en service et retours"
touch /etc/dig/deploy.disabled; no "arrêt d'urgence" "arrêt d'urgence" S "rollback $C"; rm /etc/dig/deploy.disabled
yes "sauvegarde" systemctl start dig-backup.service; B=$(ls -1t /var/backups/dig/*.sqlite | head -1)
yes "restauration sur une copie" env DIG_BACKUP_DIR=/tmp/rb node /opt/dig/current/scripts/restore-db.js "$B" --target /tmp/restored.sqlite; [[ "$(sqlite3 /tmp/restored.sqlite "SELECT COUNT(*) FROM users WHERE username='recette140'")" == 1 ]] || ko "restauration incomplète"
yes "surveillance sans alerte" /usr/local/lib/dig/dig-watch dig
M="$ROOT/scripts/release/migrate-data.sh"; no "export refusé si le jeu tourne" "encore ouverte" bash "$M" export /var/lib/dig/data /tmp/m.tar
systemctl stop dig; yes "export des données" bash "$M" export /var/lib/dig/data /tmp/m.tar; bash "$M" fingerprint $DB >/tmp/f1
no "import refusé sur une base déjà jouée" "contient déjà" bash "$M" import /tmp/m.tar
mkdir /tmp/old && mv /var/lib/dig/data/dig.sqlite* /tmp/old/; yes "import sur une PROD vide" bash "$M" import /tmp/m.tar; bash "$M" fingerprint $DB | diff -q - /tmp/f1 >/dev/null || ko "données différentes"; ok "chaque table identique après transfert"
systemctl start dig; sleep 8; curl -s -H 'X-Forwarded-Proto: https' -H 'Content-Type: application/json' -d '{"username":"recette140","password":"recette-140"}' localhost:3000/api/login | grep -q recette140 || ko "connexion après transfert"; ok "le joueur se reconnecte après transfert"
H=(curl -sk --resolve "$O:443:127.0.0.1" --resolve "$D:443:127.0.0.1")
"${H[@]}" "https://$O/?ref=abc" | grep -q "https://$D/" || ko "ancienne adresse"; [[ "$("${H[@]}" -o /dev/null -w '%{http_code}' "https://$O/api/me")" == 410 ]] || ko "API ancienne adresse"; "${H[@]}" "https://$O/sw.js" | grep -q unregister || ko "ancien service worker"; ok "ancienne adresse : page de déménagement, aucune API"
[[ "$("${H[@]}" -o /dev/null -w '%{http_code}' "https://$D/")" == 200 ]] || ko "https"; ok "nouvelle adresse en https"
"${INST[@]}" --tls certbot --tls-email recette@example.test --acme-server https://localhost:14000/dir >/tmp/i4 2>&1 || { cat /tmp/i4; ko "certificat de la bascule"; }; openssl x509 -in $LE -noout -ext subjectAltName | grep -q "DNS:$O" || ko "ancienne adresse absente du certificat"
openssl s_client -connect 127.0.0.1:443 -servername "$O" </dev/null 2>/dev/null | openssl x509 -noout -issuer | grep -qi pebble || ko "certificat provisoire encore servi"; [[ "$("${H[@]}" -o /dev/null -w '%{http_code}' "https://$D/")" == 200 ]] || ko "jeu après certificat"; ok "bascule : certificat étendu à l'ancienne adresse, jeu toujours servi"
runuser -u dig -- sh -c 'cat /etc/dig/release-totp.secret || cat /etc/dig/dig.env || touch /opt/dig/current/x' >/dev/null 2>&1 && ko "droits du service trop larges"; ok "le jeu ne lit pas les secrets de mise en production et ne modifie pas son code"
if runuser -u digdeploy -- sudo -n cat /etc/dig/dig.env >/dev/null 2>&1; then ko "sudo trop large"; fi; ok "la clé de mise en production n'a aucun autre droit"
ufw status | grep -q 'Status: active' || ko "pare-feu"; ! ufw status | grep -q 3000 || ko "port 3000 ouvert"; ok "pare-feu : 22, 80 et 443 seulement"
EN=(bash "$ROOT/deploy/vps/enroll.sh"); "${EN[@]}" check >/tmp/check 2>&1 || true; cat /tmp/check; grep -q ED25519 /tmp/check || ko "empreinte du serveur"; ok "contrôle du serveur livré"
ssh-keygen -q -t ed25519 -N '' -f /root/a; no "clé privée refusée à l'enrôlement" 'clé PUBLIQUE' "${EN[@]}" admin patron /root/a
MP="$(openssl rand -hex 12)"; printf '%s\n%s\n' "$MP" "$MP" | "${EN[@]}" admin patron /root/a.pub >/dev/null 2>&1 || ko "compte d'administration"
no "accès temporaire refusé sur une PROD installée" 'déjà installé' "${EN[@]}" bench-access /root/a.pub 4
"${INST[@]}" --admin-user patron >/tmp/i3 2>&1 || { cat /tmp/i3; ko "durcissement SSH"; }
SA=(ssh -i /root/a -o BatchMode=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null patron@127.0.0.1); [[ "$("${SA[@]}" id -un 2>/dev/null)" == patron ]] || ko "connexion de l'administrateur"
echo "$MP" | "${SA[@]}" sudo -S -p "''" id -un 2>/dev/null | grep -qx root || ko "sudo de l'administrateur"
sshd -T 2>/dev/null >/tmp/sshd; for k in 'passwordauthentication no' 'permitrootlogin no' 'kbdinteractiveauthentication no'; do grep -qx "$k" /tmp/sshd || ko "SSH : $k"; done; ok "SSH par clé seulement, root refusé, administrateur toujours admis"
systemd-run -q --unit=ssh-secours --on-active=5s --timer-property=AccuracySec=1s sh -c 'rm -f /etc/ssh/sshd_config.d/05-dig.conf; systemctl reload ssh'
for _ in $(seq 40); do [[ -e /etc/ssh/sshd_config.d/05-dig.conf ]] || break; sleep 1; done; [[ ! -e /etc/ssh/sshd_config.d/05-dig.conf ]] || ko "secours SSH"; ok "secours SSH : réglages retirés seuls sans confirmation"
echo; cat /var/log/dig-release.log; echo "$N contrôles réussis"
