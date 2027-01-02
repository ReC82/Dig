#!/usr/bin/env bash
# enroll.sh — premiers pas sur un serveur neuf (#140), avant install.sh. Ne demande et n'affiche aucun secret.
#   bash enroll.sh check                         lecture seule : empreinte SSH, machine réellement livrée, disque, ports
#   sudo bash enroll.sh admin <compte> <clé.pub> compte d'administration personnel (sudo), mot de passe saisi au clavier
#   sudo bash enroll.sh bench-access <clé.pub> <heures>   accès root temporaire, seulement sur un serveur VIDE à réinstaller ensuite
set -euo pipefail
die() { echo "[enroll] $*" >&2; exit 2; }
key() { [[ -f "$1" ]] && ! grep -q 'PRIVATE KEY' "$1" && [[ $(grep -c . "$1") == 1 ]] && grep -qE '^(ssh-ed25519|sk-ssh-ed25519@openssh.com|ecdsa-sha2-nistp256) [A-Za-z0-9+/=]+( |$)' "$1" && ssh-keygen -lf "$1" >/dev/null || die "clé PUBLIQUE attendue (une ligne, ed25519 ou ecdsa)"; cut -d' ' -f1,2 "$1"; }
case "${1:-}" in
  check)
    BAD=0; line() { printf '%-9s %-26s %s\n' "$1" "$2" "$3"; }; want() { if (( $2 >= $3 )); then line ok "$1" "$4"; else line ATTENTION "$1" "$4 (attendu : $5)"; BAD=1; fi; }
    echo "Empreintes SSH, à comparer avec celles affichées à la première connexion :"; for f in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$f"; done; echo
    # shellcheck source=/dev/null
    . /etc/os-release; case "$ID-$VERSION_ID" in ubuntu-24.04|debian-12|debian-13) line ok système "$PRETTY_NAME";; *) line ATTENTION système "$PRETTY_NAME (attendu : Ubuntu 24.04)"; BAD=1;; esac
    if [[ "$(uname -m)" == x86_64 ]]; then line ok processeur "$(uname -m), $(systemd-detect-virt || true)"; else line ATTENTION processeur "$(uname -m)"; BAD=1; fi
    want "cœurs" "$(nproc)" "${CORES:-6}" "$(nproc)" "${CORES:-6}"
    M=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo); want mémoire "$M" "${MEM_MB:-11000}" "$M Mo" "${MEM_MB:-11000} Mo"
    F=$(df -Pm / | awk 'NR==2{print $4}'); want "disque libre" "$F" 40000 "$F Mo" "40000 Mo"
    T=$(mktemp -p /var/tmp); trap 'rm -f "$T"' EXIT; S=$(date +%s%N); dd if=/dev/zero of="$T" bs=4k count=500 oflag=dsync status=none; N=$(( 500 * 1000000000 / ($(date +%s%N) - S) )); want "écritures sûres/s" "$N" 200 "$N" 200
    if [[ "$(timedatectl show -p NTPSynchronized --value 2>/dev/null)" == yes ]]; then line ok heure synchronisée; else line ATTENTION heure "non synchronisée : les codes du téléphone en dépendent"; BAD=1; fi
    P=$(ss -Hltn '( sport = :80 or sport = :443 or sport = :3000 )' | awk '{print $4}' | xargs); if [[ -z "$P" ]]; then line ok "ports 80, 443, 3000" libres; else line ATTENTION ports "déjà occupés : $P"; BAD=1; fi
    exit $BAD;;
  admin)
    [[ $EUID == 0 ]] || die "à lancer en root"; U="${2:-}"; [[ "$U" =~ ^[a-z][a-z0-9-]{1,30}$ && ! "$U" =~ ^(root|dig|dig-dev|digdeploy)$ ]] || die "nom de compte invalide"; K=$(key "${3:-}")
    id "$U" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$U"; usermod -aG sudo "$U"; G=$(id -gn "$U"); H=$(getent passwd "$U" | cut -d: -f6)
    install -d -m 700 -o "$U" -g "$G" "$H/.ssh"; grep -qxF "$K" "$H/.ssh/authorized_keys" 2>/dev/null || echo "$K" >>"$H/.ssh/authorized_keys"; chown "$U:$G" "$H/.ssh/authorized_keys"; chmod 600 "$H/.ssh/authorized_keys"
    [[ "$(passwd -S "$U" | cut -d' ' -f2)" == P ]] || { echo "Mot de passe de « sudo » pour $U (ne sert pas à se connecter) :"; passwd "$U"; }
    echo "Gardez cette fenêtre ouverte. Dans une AUTRE fenêtre : ssh $U@<adresse>, puis « sudo true ». Ensuite seulement : install.sh … --admin-user $U";;
  bench-access)
    [[ $EUID == 0 ]] || die "à lancer en root"; K=$(key "${2:-}"); [[ "${3:-}" =~ ^[0-9]{1,2}$ ]] && (( 10#$3 >= 1 && 10#$3 <= 72 )) || die "durée : 1 à 72 heures"
    [[ ! -e /etc/dig ]] || die "serveur déjà installé pour la PROD : aucun accès temporaire"
    install -d -m 700 /root/.ssh; E=$(date -d "+$3 hours" +%Y%m%d%H%M); echo "no-agent-forwarding,no-X11-forwarding,expiry-time=\"$E\" $K banc-dig" >>/root/.ssh/authorized_keys; chmod 600 /root/.ssh/authorized_keys
    echo "Accès du banc ouvert jusqu'à $E. Réinstallez le système avant d'y mettre le moindre secret ou joueur.";;
  *) sed -n '2,5p' "$0"; exit 2;;
esac
