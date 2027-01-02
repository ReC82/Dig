#!/usr/bin/env bash
# install.sh — prépare un serveur DIG! (#140). Idempotent : relançable sans rien casser, ne remplace jamais un secret ni une base.
# Ubuntu 24.04 ou Debian 12/13, x86-64, n'importe quel hébergeur. Aucun domaine, aucune adresse ni aucun secret dans ce fichier.
#
#   sudo bash install.sh --role production --domain <domaine> [options]
#   sudo bash install.sh --role dev --instance dig-dev --domain dev.<domaine> --shared-host [options]
#
#   --instance NOM     service, dossiers et utilisateur (défaut dig)          --port N     port local de Node (défaut 3000)
#   --repo P/D         dépôt GitHub des archives (défaut ReC82/Dig)           --artifact-base URL   autre source d'archives (essais)
#   --old-domain D     ancienne adresse à rediriger (répétable)               --deploy-key FICHIER  clé PUBLIQUE de mise en production (répétable)
#   --admin-user U     compte d'administration SSH : obligatoire pour durcir SSH (sinon SSH n'est pas touché)
#   --tls certbot|selfsigned|none   défaut none (DNS pas encore basculé) ; certbot demande --tls-email
#   --shared-host      machine partagée (serveur AWS actuel) : ni paquets, ni pare-feu, ni SSH, ni Node global
#   --listen IP        adresse IPv4 d'écoute de nginx (défaut : toutes, IPv4 et IPv6)
#   --db sqlite        moteur de base (#303 : PostgreSQL à l'étude, refusé tant que le jeu ne sait pas s'en servir)
#   --socle            serveur préparé, SANS site : ni nginx, ni ports 80/443, ni jeu démarré (relancer sans --socle pour la suite)
#   --maintenance      page neutre sur 80/443, sans jeu ni donnée (relancer sans --maintenance pour publier le jeu)
#   --www              www.<domaine> renvoie vers <domaine>
#   --acme-server URL  autre autorité de certification (essais seulement ; défaut Let's Encrypt)
#   --dry-run          affiche ce qui serait fait, ne modifie rien
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
NODE_VERSION=22.23.0      # version de la production actuelle
ROLE=""; DOMAIN=""; I=dig; PORT=3000; REPO=ReC82/Dig; BASE=""; OLD=(); KEY=(); ADMIN=""; TLS=none; EMAIL=""; SHARED=0; DRY=0; LISTEN=""; DB=sqlite; SOCLE=0; MAINT=0; WWW=(); ACME=()
while (( $# )); do case "$1" in
  --role) ROLE="$2"; shift 2;; --domain) DOMAIN="$2"; shift 2;; --instance) I="$2"; shift 2;; --port) PORT="$2"; shift 2;;
  --repo) REPO="$2"; shift 2;; --artifact-base) BASE="$2"; shift 2;; --old-domain) OLD+=("$2"); shift 2;; --deploy-key) KEY+=("$2"); shift 2;; --socle) SOCLE=1; shift;; --maintenance) MAINT=1; shift;; --www) WWW=(www); shift;; --acme-server) ACME=(--server "$2"); shift 2;;
  --admin-user) ADMIN="$2"; shift 2;; --tls) TLS="$2"; shift 2;; --tls-email) EMAIL="$2"; shift 2;; --db) DB="$2"; shift 2;; --listen) LISTEN="$2"; shift 2;; --shared-host) SHARED=1; shift;; --dry-run) DRY=1; shift;;
  *) echo "option inconnue : $1" >&2; exit 2;; esac; done
die() { echo "[install] $*" >&2; exit 2; }
say() { echo "[install] $*"; }
H='^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$'
[[ "$ROLE" == production || "$ROLE" == dev ]] || die "--role production ou dev"
[[ "$DOMAIN" =~ $H ]] || die "--domain invalide"; for d in "${OLD[@]}"; do [[ "$d" =~ $H && "$d" != "$DOMAIN" ]] || die "--old-domain invalide : $d"; done
[[ "$I" =~ ^[a-z][a-z0-9-]{1,20}$ ]] || die "--instance invalide"; [[ "$PORT" =~ ^[0-9]{4,5}$ ]] || die "--port invalide"
[[ "$DB" == sqlite ]] || die "--db $DB : pas encore pris en charge (voir #303)"
[[ -z "$LISTEN" || "$LISTEN" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || die "--listen invalide"
L80="listen 80; listen [::]:80;"; L443="listen 443 ssl http2; listen [::]:443 ssl http2;"
if [[ -n "$LISTEN" ]]; then L80="listen $LISTEN:80;"; L443="listen $LISTEN:443 ssl http2;"; fi
[[ "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || die "--repo invalide"
[[ "$ROLE" == dev && "$I" == dig ]] && die "le serveur DEV a son propre nom : --instance dig-dev"
[[ "$ROLE" == production && "$SHARED" == 1 ]] && die "la PROD a son serveur dédié : --shared-host refusé"
[[ "$TLS" =~ ^(certbot|selfsigned|none)$ ]] || die "--tls invalide"; [[ "$TLS" != certbot || -n "$EMAIL" ]] || die "--tls certbot demande --tls-email"
for k in "${KEY[@]}"; do grep -qE '^(ssh-ed25519|ecdsa-sha2-nistp256) [A-Za-z0-9+/=]+( |$)' "$k" && ssh-keygen -l -f "$k" >/dev/null || die "--deploy-key : clé PUBLIQUE attendue ($k)"; done
(( ! SOCLE )) || [[ "$SHARED" == 0 && "$TLS" == none ]] || die "--socle : serveur dédié, sans --tls"
(( ! MAINT )) || [[ "$ROLE" == production && "$SOCLE" == 0 && "$TLS" != none ]] || die "--maintenance : serveur PROD, avec --tls certbot ou selfsigned"
WWW=("${WWW[@]/%/.$DOMAIN}"); NAMES=("$DOMAIN" "${WWW[@]}" "${OLD[@]}")   # tous les noms du certificat
[[ "$DRY" == 1 || $EUID == 0 ]] || die "à lancer avec sudo"
if [[ "$ROLE" == production && "$DRY$SOCLE$MAINT" == 000 ]]; then for u in cloud-init-local cloud-init cloud-init-network cloud-init-main cloud-config cloud-final; do
  ! systemctl is-failed -q "$u.service" 2>/dev/null || die "$u.service est en échec : à corriger avant le jeu (sudo python3 -I $HERE/cloud-init-fix.py check)"; done
  # Décision du propriétaire du 02/01/2027 : aucune PROD ouverte sur SQLite, une seule migration. Exception : banc sur machine jetable. À retirer avec #303.
  [[ "$DB" != sqlite || "${DIG_BENCH_SQLITE:-}" == machine-jetable ]] || die "le jeu n'est pas publié en PROD sur SQLite : PostgreSQL d'abord (#303). Socle et page de maintenance restent possibles."; fi
BASE="${BASE:-https://github.com/$REPO/releases/download}"
CONF=/etc/$I; DATA=/var/lib/$I; BACKUPS=/var/backups/$I; LIB=/usr/local/lib/dig
DB_FILE=$([[ "$ROLE" == production ]] && echo dig.sqlite || echo dev.sqlite)

run() { if (( DRY )); then echo "  + $*"; else "$@"; fi; }
put() {   # put <fichier> <mode> [propriétaire] < contenu : écrit seulement si le contenu change
  local t; t="$(mktemp)"; cat >"$t"
  if [[ -f "$1" ]] && cmp -s "$t" "$1"; then rm -f "$t"; return 0; fi
  if (( DRY )); then echo "  + écrire $1 (mode $2)"; rm -f "$t"; else install -D -m "$2" -o "${3%%:*}" -g "${3##*:}" "$t" "$1"; rm -f "$t"; say "écrit : $1"; fi
}
R=root:root

if (( ! SHARED )); then
  say "1/8 paquets, heure, mises à jour de sécurité"
  # shellcheck source=/dev/null
  . /etc/os-release; case "$ID" in ubuntu|debian) ;; *) die "système non prévu : $ID";; esac
  [[ "$(uname -m)" == x86_64 ]] || die "architecture non prévue : $(uname -m)"
  export DEBIAN_FRONTEND=noninteractive
  WEB=(nginx); (( ! SOCLE )) || WEB=()
  CB=(); [[ "$TLS" != certbot ]] || CB=(certbot)
  run apt-get update -qq
  run apt-get install -y -qq --no-install-recommends "${WEB[@]}" sqlite3 curl ca-certificates openssl openssh-server sudo ufw fail2ban unattended-upgrades python3-systemd xz-utils build-essential python3 "${CB[@]}" >/dev/null
  if ! systemctl is-active -q chrony systemd-timesyncd 2>/dev/null; then run timedatectl set-ntp true || say "ATTENTION : synchronisation de l'heure à vérifier (les codes de validation en dépendent)"; fi
  put /etc/apt/apt.conf.d/52dig-auto-upgrades 644 $R <<<'APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";'
  say "2/8 Node $NODE_VERSION (archive officielle, empreinte vérifiée)"
  if [[ "$(/usr/local/bin/node -v 2>/dev/null)" != "v$NODE_VERSION" ]]; then
    if (( DRY )); then echo "  + installer Node $NODE_VERSION"; else
      T="$(mktemp -d)"; F="node-v$NODE_VERSION-linux-x64.tar.xz"
      curl -fsS --max-time 300 -o "$T/$F" "https://nodejs.org/dist/v$NODE_VERSION/$F"; curl -fsS -o "$T/SUMS" "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
      (cd "$T" && grep " $F\$" SUMS | sha256sum -c --status) || die "empreinte de Node différente"
      mkdir -p /opt/node && tar -xJf "$T/$F" -C /opt/node --no-same-owner; for b in node npm npx; do ln -sfn "/opt/node/node-v$NODE_VERSION-linux-x64/bin/$b" "/usr/local/bin/$b"; done; rm -rf "$T"
    fi
  fi
else
  say "1-2/8 machine partagée : paquets, Node, pare-feu et SSH laissés tels quels"
  command -v node >/dev/null || die "node introuvable"
fi
NODE="$([[ -x /usr/local/bin/node ]] && echo /usr/local/bin/node || command -v node || echo /usr/local/bin/node)"

say "3/8 utilisateur sans connexion et dossiers"
id "$I" >/dev/null 2>&1 || run useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin "$I"
run install -d -m 755 "/opt/$I" "/opt/$I/releases" "$LIB"
run install -d -m 750 -o "$I" -g "$I" "$DATA" "$DATA/data" "$DATA/data/sessions" "$BACKUPS"
run install -d -m 750 -o root -g "$I" "$CONF"

say "4/8 configuration (secrets créés une seule fois, jamais affichés)"
if [[ ! -s "$CONF/$I.env" ]]; then
  if (( DRY )); then echo "  + créer $CONF/$I.env (secrets aléatoires)"; else
    ( umask 077; cat >"$CONF/$I.env" <<ENV
# Secrets de CE serveur, jamais partagés avec l'autre environnement. Fichier root, mode 600, lu par systemd.
SESSION_SECRET=$(openssl rand -hex 48)
# Panel admin fermé tant que ADMIN_SECRET est vide (32 caractères au moins) :
ADMIN_SECRET=
# PROD seulement : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, AUTH0_*, DISCORD_*, X_* (docs/OPERATIONS.md)
ENV
    ); say "créé : $CONF/$I.env"
  fi
fi
put "$CONF/instance.conf" 644 $R <<CONF
ROLE=$ROLE
PORT=$PORT
REPO=$REPO
ARTIFACT_BASE=$BASE
DB_ENGINE=$DB
DB_FILE=$DB_FILE
TLS_CERT=/etc/letsencrypt/live/$DOMAIN/fullchain.pem
CONF
[[ -f "$CONF/release.env" ]] || put "$CONF/release.env" 644 $R <<<"COMMIT_HASH=aucune"

say "5/8 service, sauvegarde, surveillance, outil de mise en service"
for f in totp.js dig-release dig-release-ssh dig-watch; do put "$LIB/$f" 755 $R <"$HERE/$f"; done
run ln -sfn "$LIB/dig-release" /usr/local/sbin/dig-release
ORIGINS="$(IFS=,; echo "${OLD[*]/#/https://}")"
put "/etc/systemd/system/$I.service" 644 $R <<UNIT
[Unit]
Description=DIG! ($ROLE)
# Rien à lancer tant qu'aucune version n'est installée
ConditionPathExists=/opt/$I/current/server/index.js
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
User=$I
Group=$I
WorkingDirectory=/opt/$I/current
ExecStart=$NODE server/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production DIG_ENV=$ROLE PORT=$PORT HOST=127.0.0.1 DB_FILE=$DB_FILE HOME=$DATA PUBLIC_BASE_URL=https://$DOMAIN DIG_PREVIOUS_ORIGINS=$ORIGINS
EnvironmentFile=$CONF/$I.env
EnvironmentFile=$CONF/release.env
# Le jeu n'écrit que dans ses données ; ni le code, ni les sauvegardes, ni les secrets ne lui sont modifiables.
ReadWritePaths=$DATA
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
NoNewPrivileges=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictSUIDSGID=yes
LockPersonality=yes
CapabilityBoundingSet=
UMask=0077
LimitNOFILE=8192
$([[ "$ROLE" == dev ]] && echo MemoryMax=600M)

[Install]
WantedBy=multi-user.target
UNIT
put "/etc/systemd/system/$I-backup.service" 644 $R <<UNIT
[Unit]
Description=DIG! ($ROLE), sauvegarde vérifiée de la base
ConditionPathExists=/opt/$I/current/server/index.js

[Service]
Type=oneshot
User=$I
Environment=DIG_DB_PATH=$DATA/data/$DB_FILE DIG_BACKUP_DIR=$BACKUPS HOME=$DATA
# Copie hors machine : DIG_BACKUP_OFFSITE_CMD et ses réglages (docs/PROD-DEV.md), droits d'écriture seule.
EnvironmentFile=-$CONF/backup.env
ExecStart=$NODE /opt/$I/current/scripts/backup-db.js --label auto
Nice=10
IOSchedulingClass=idle
UNIT
put "/etc/systemd/system/$I-backup.timer" 644 $R <<UNIT
[Unit]
Description=DIG! ($ROLE), sauvegarde toutes les 6 h

[Timer]
OnCalendar=*-*-* 03,09,15,21:30:00
Persistent=true

[Install]
WantedBy=timers.target
UNIT
put "/etc/systemd/system/$I-watch.service" 644 $R <<UNIT
[Unit]
Description=DIG! ($ROLE), surveillance

[Service]
Type=oneshot
ExecStart=$LIB/dig-watch $I
UNIT
put "/etc/systemd/system/$I-watch.timer" 644 $R <<UNIT
[Unit]
Description=DIG! ($ROLE), surveillance toutes les 5 min

[Timer]
OnBootSec=3min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
UNIT
run systemctl daemon-reload
run systemctl enable -q "$I.service"
[[ "$ROLE" == dev ]] || run systemctl enable -q --now "$I-backup.timer" "$I-watch.timer"

say "6/8 validation du propriétaire et clé de mise en production"
if [[ "$ROLE" == production ]]; then
  (( DRY )) && echo "  + créer $CONF/release-totp.secret s'il manque" || "$NODE" "$LIB/totp.js" init "$CONF/release-totp.secret"
  id digdeploy >/dev/null 2>&1 || run useradd --system --create-home --home-dir /var/lib/digdeploy --shell /bin/bash digdeploy
  put /etc/sudoers.d/dig-release 440 $R <<<"digdeploy ALL=(root) NOPASSWD: $LIB/dig-release"
  (( DRY )) || visudo -cqf /etc/sudoers.d/dig-release || die "sudoers invalide"
  if (( ${#KEY[@]} )); then
    run install -d -m 755 /etc/ssh/dig-keys
    put /etc/ssh/dig-keys/digdeploy 644 $R < <(for k in "${KEY[@]}"; do echo "restrict,command=\"$LIB/dig-release-ssh\" $(cut -d' ' -f1,2 "$k") dig-deploy"; done)
  fi
fi

if (( SOCLE )); then say "7/8 socle : aucun serveur web, aucune page publique"; else
say "7/8 nginx et certificat"
LE=/etc/letsencrypt/live/$DOMAIN; SS=$CONF/tls   # certificat provisoire à part : il laisse la place au vrai
WEBROOT=/usr/local/share/dig/acme
covers() { local n; [[ -f "$1/fullchain.pem" ]] || return 1; for n in "${NAMES[@]}"; do openssl x509 -in "$1/fullchain.pem" -noout -checkhost "$n" | grep -q 'does match' || return 1; done; }
reload_nginx() {
  run nginx -t -q; run systemctl enable -q nginx
  run systemctl reload-or-restart nginx || { journalctl -u nginx -n 15 --no-pager -o cat >&2; ss -ltnp "( sport = :80 or sport = :443 )" >&2; die "nginx ne démarre pas (voir ci-dessus ; souvent un autre serveur web sur le port 80)"; }
}
# Port 80 d'abord : il répond à l'autorité de certification (obtention et renouvellements), tout le reste part en https
run install -d -m 755 "$WEBROOT"
put "/etc/nginx/conf.d/$I-http.conf" 644 $R <<NGINX
# DIG! ($ROLE), généré par deploy/vps/install.sh
$(if [[ "$ROLE" == production ]]; then cat <<ANY
# Adresse IP seule ou nom inconnu : aucune réponse
server { ${L80//;/ default_server;} server_name _; return 444; }
ANY
fi)
server {
    $L80
    server_name ${NAMES[*]};
    server_tokens off;
    location ^~ /.well-known/acme-challenge/ { root $WEBROOT; default_type text/plain; }
    location / { return 301 https://\$host\$request_uri; }
}
NGINX
if (( ! SHARED )); then
  run rm -f /etc/nginx/sites-enabled/default
  for p in 80/tcp 443/tcp; do run ufw allow "$p" >/dev/null; done   # avant le certificat : le socle les a laissés fermés
fi
reload_nginx
if [[ "$TLS" == selfsigned ]] && ! covers "$SS"; then
  run install -d -m 700 "$SS"
  run openssl req -x509 -newkey rsa:2048 -nodes -days 90 -subj "/CN=$DOMAIN" -addext "subjectAltName=$(printf 'DNS:%s,' "${NAMES[@]}" | sed 's/,$//')" -keyout "$SS/privkey.pem" -out "$SS/fullchain.pem" 2>/dev/null
fi
if [[ "$TLS" == certbot ]] && ! covers "$LE"; then
  DS=(); for d in "${NAMES[@]}"; do DS+=(-d "$d"); done
  run certbot certonly --webroot -w "$WEBROOT" -n --agree-tos -m "$EMAIL" --no-eff-email --cert-name "$DOMAIN" --expand "${ACME[@]}" "${DS[@]}" --deploy-hook "systemctl reload nginx" ||
    die "certificat refusé : vérifier que ${NAMES[*]} pointent tous vers ce serveur, puis relancer la même commande (5 échecs par heure au plus)"
fi
T=$SS; if covers "$LE"; then T=$LE; fi; CRT=$T/fullchain.pem; CKEY=$T/privkey.pem
AUTH=""
if [[ "$ROLE" == dev ]]; then   # accès individuel : une ligne par personne, « printf "nom:$(openssl passwd -6)\n" »
  [[ -f "$CONF/htpasswd" ]] || put "$CONF/htpasswd" 640 root:www-data </dev/null
  run chmod 751 "$CONF"
  AUTH="    auth_basic \"DIG DEV\";
    auth_basic_user_file $CONF/htpasswd;"
fi
if [[ -f "$CRT" || "$DRY" == 1 ]]; then
  SSL="    ssl_certificate $CRT;
    ssl_certificate_key $CKEY;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:dig:5m;"
  EXTRA=""
  if [[ "$ROLE" == production ]]; then EXTRA="server { ${L443//;/ default_server;} server_name _; ssl_reject_handshake on; }"; fi
  if (( ${#WWW[@]} )); then EXTRA+="
server {
    $L443
    server_name ${WWW[*]};
$SSL
    server_tokens off;
    return 301 https://$DOMAIN\$request_uri;
}"; fi
  if (( MAINT )); then
    put /usr/local/share/dig/maintenance/index.html 644 $R <"$HERE/maintenance/index.html"
    put "/etc/nginx/conf.d/$I.conf" 644 $R <<NGINX
# DIG! : page neutre, généré par deploy/vps/install.sh --maintenance. Aucun lien avec le jeu, même si une version est installée.
$EXTRA
server {
    $L443
    server_name $DOMAIN;
$SSL
    server_tokens off;
    root /usr/local/share/dig/maintenance;
    error_page 503 @neutre;
    add_header Retry-After 3600 always;
    add_header Cache-Control "no-store" always;
    add_header X-Robots-Tag "noindex" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Content-Security-Policy "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" always;
    location @neutre { rewrite ^ /index.html break; }
    location / { return 503; }
}
NGINX
  else
  put "/etc/nginx/conf.d/$I.conf" 644 $R <<NGINX
# DIG! ($ROLE), généré par deploy/vps/install.sh
upstream ${I//-/_}_node { server 127.0.0.1:$PORT; keepalive 32; keepalive_timeout 4s; }   # plus court que Node (5 s) : sinon une sauvegarde peut tomber sur une connexion déjà fermée (502)
$EXTRA
server {
    $L443
    server_name $DOMAIN;
$SSL
    server_tokens off;
    client_max_body_size 8m;
    gzip on; gzip_proxied any; gzip_min_length 1024; gzip_vary on;
    gzip_types text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml;
$AUTH
    # Fichiers du jeu servis sans passer par Node ; la page, le service worker et l'API restent à Node
    location ~ ^/(js|css|assets)/.+\.(js|css|png|webp|jpg|jpeg|svg|gif|ico|mp3|ogg|wav|woff2)\$ {
        root /opt/$I/current/public;
        try_files \$uri @node;
        etag on;
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header X-Content-Type-Options nosniff;
        add_header Referrer-Policy strict-origin-when-cross-origin;
        add_header Strict-Transport-Security "max-age=15552000";
    }
    location @node {
        proxy_pass http://${I//-/_}_node;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
    location / {
        proxy_pass http://${I//-/_}_node;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 180s;
    }
}
$(if (( ${#OLD[@]} )); then cat <<OLDN
# Ancienne adresse : page « a déménagé » (reprend la partie d'un invité), liens et paramètres gardés. Jamais le serveur DEV.
server {
    $L443
    server_name ${OLD[*]};
$SSL
    root /usr/local/share/dig/old-domain;
    add_header Cache-Control "no-store" always;
    add_header Referrer-Policy "strict-origin" always;
    location = /sw.js { }
    location /api/ { return 410; }
    location / { try_files /index.html =404; }
}
OLDN
fi)
NGINX
  for f in index.html sw.js; do sed "s#@NEW_ORIGIN@#https://$DOMAIN#g" "$HERE/old-domain/$f" | put "/usr/local/share/dig/old-domain/$f" 644 $R; done
  fi
  reload_nginx
else say "pas de certificat : nginx sera configuré au prochain passage (--tls certbot, une fois le DNS en place)"; fi

fi

if (( ! SHARED )); then
  say "8/8 pare-feu et SSH"
  SP="$(mkdir -p /run/sshd 2>/dev/null; sshd -T 2>/dev/null | awk '/^port /{print $2}' | xargs)"; [[ "${SP:-22}" == 22 ]] || die "SSH écoute sur « $SP », pas 22 : pare-feu non touché, pour ne pas vous enfermer dehors"
  PORTS=(22/tcp 80/tcp 443/tcp); (( ! SOCLE )) || PORTS=(22/tcp)
  for p in "${PORTS[@]}"; do run ufw allow "$p" >/dev/null; done
  run ufw default deny incoming >/dev/null; run ufw --force enable >/dev/null
  put /etc/fail2ban/jail.d/dig.conf 644 $R <<<'[sshd]
enabled = true
backend = systemd'
  run systemctl enable -q --now fail2ban
  if [[ "$ROLE" == production ]]; then
    put /etc/ssh/sshd_config.d/10-dig-deploy.conf 644 $R <<<'Match User digdeploy
    AuthorizedKeysFile /etc/ssh/dig-keys/%u
    PasswordAuthentication no
Match all'
  fi
  # Jamais de verrouillage dehors : mots de passe coupés seulement si une clé d'administration existe vraiment
  if [[ -n "$ADMIN" ]]; then
    AH="$(getent passwd "$ADMIN" | cut -d: -f6)"; [[ -n "$AH" && -s "$AH/.ssh/authorized_keys" ]] || die "$ADMIN n'a pas de clé SSH : SSH n'est pas durci"
    [[ "$ADMIN" != root ]] || die "--admin-user : un compte sudo, pas root"
    put /etc/ssh/sshd_config.d/05-dig.conf 644 $R <<<'PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
X11Forwarding no
AllowTcpForwarding no'
  elif [[ -f /etc/ssh/sshd_config.d/05-dig.conf ]]; then say "SSH déjà durci : inchangé"
  else say "SSH non durci : relancer avec --admin-user <compte> une fois sa clé installée"; fi
  (( DRY )) || { mkdir -p /run/sshd; sshd -t || die "configuration SSH invalide, non rechargée"; systemctl reload-or-restart ssh; }
else say "8/8 machine partagée : rien"; fi
say "terminé. Suite : docs/PROD-DEV.md"
