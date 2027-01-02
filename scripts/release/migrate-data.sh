#!/usr/bin/env bash
# Transfert des données des joueurs de l'ancien serveur vers la PROD (#140). Jamais lancé automatiquement : bascule seulement, par le propriétaire.
#   migrate-data.sh export <données> <archive.tar>      ANCIEN serveur, jeu ARRÊTÉ : base + clé des notifications + empreintes
#   sudo migrate-data.sh import <archive.tar>           NOUVEAU serveur, jeu arrêté ; refuse de remplacer une base déjà jouée
#   migrate-data.sh fingerprint <base>                  nombre de lignes et empreinte de chaque table
# Les sessions ne sont pas copiées : elles sont liées à l'ancienne adresse. L'archive contient des données personnelles :
# transfert par SSH seulement, puis suppression des deux côtés.
set -euo pipefail
umask 077
fp() {
  sqlite3 -readonly "$1" "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name" | while read -r t; do
    printf '%s %s %s\n' "$t" "$(sqlite3 -readonly "$1" "SELECT COUNT(*) FROM \"$t\"")" "$(sqlite3 -readonly "$1" ".mode quote" "SELECT * FROM \"$t\" ORDER BY 1,2" 2>/dev/null | sha256sum | cut -c1-16)"
  done
}
case "${1:-}" in
  fingerprint) fp "$2" ;;
  export)
    D="$2"; OUT="$3"; [[ -f "$D/dig.sqlite" ]] || { echo "base introuvable" >&2; exit 1; }
    if command -v fuser >/dev/null && fuser -s "$D/dig.sqlite"; then echo "REFUSÉ : la base est encore ouverte, arrête d'abord le jeu" >&2; exit 1; fi
    T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
    sqlite3 "$D/dig.sqlite" ".backup '$T/dig.sqlite'"; [[ "$(sqlite3 "$T/dig.sqlite" 'PRAGMA integrity_check')" == ok ]] || { echo "base abîmée" >&2; exit 1; }
    sqlite3 "$T/dig.sqlite" 'PRAGMA journal_mode=DELETE' >/dev/null
    if [[ -f "$D/dig.sqlite.push-vapid.json" ]]; then cp "$D/dig.sqlite.push-vapid.json" "$T/"; fi
    fp "$T/dig.sqlite" >"$T/fingerprint.txt"; (cd "$T" && sha256sum -- * >SUMS); tar -cf "$OUT" -C "$T" .
    echo "exporté : $(wc -l <"$T/fingerprint.txt") tables, $(sqlite3 -readonly "$T/dig.sqlite" 'SELECT COUNT(*) FROM users') comptes, sha256 $(sha256sum "$OUT" | cut -d' ' -f1)" ;;
  import)
    I=dig; D="/var/lib/$I/data"; [[ $EUID == 0 ]] || { echo "avec sudo" >&2; exit 1; }
    # shellcheck source=/dev/null
    . "/etc/$I/instance.conf"; [[ "$ROLE" == production ]] || { echo "REFUSÉ : les données des joueurs ne vont que sur la PROD" >&2; exit 1; }
    ! systemctl is-active -q "$I" || { echo "REFUSÉ : arrête d'abord le service $I" >&2; exit 1; }
    if [[ -f "$D/dig.sqlite" && "$(sqlite3 -readonly "$D/dig.sqlite" 'SELECT COUNT(*) FROM users')" != 0 ]]; then echo "REFUSÉ : cette base contient déjà des comptes" >&2; exit 1; fi
    T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; tar -xf "$2" -C "$T" --no-same-owner; (cd "$T" && sha256sum -c --status SUMS) || { echo "archive abîmée" >&2; exit 1; }
    diff <(fp "$T/dig.sqlite") "$T/fingerprint.txt" >/dev/null || { echo "empreintes différentes" >&2; exit 1; }
    if [[ -f "$D/dig.sqlite" ]]; then mkdir -p "$D/avant-migration"; mv "$D"/dig.sqlite* "$D/avant-migration/"; fi
    for f in dig.sqlite dig.sqlite.push-vapid.json; do if [[ -f "$T/$f" ]]; then install -m 600 -o "$I" -g "$I" "$T/$f" "$D/$f"; fi; done
    echo "importé : $(sqlite3 -readonly "$D/dig.sqlite" 'SELECT COUNT(*) FROM users') comptes, empreintes identiques" ;;
  *) sed -n '2,9p' "$0"; exit 2 ;;
esac
