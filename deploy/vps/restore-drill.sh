#!/usr/bin/env bash
# Essai de sauvegarde et de restauration sur CE serveur (#140), avec une base fictive, sans toucher au jeu : mêmes outils, même utilisateur, même disque.
#   sudo bash restore-drill.sh        → « restauration réussie » ou le premier écart. Tout est effacé à la fin.
set -euo pipefail
I=dig; [[ $EUID == 0 ]] || { echo "à lancer avec sudo" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; id "$I" >/dev/null 2>&1 && [[ -d "/var/backups/$I" ]] || { echo "socle absent : install.sh d'abord" >&2; exit 2; }
. "$ROOT/deploy/vps/native-tools.sh"; native_tools
T="$(mktemp -d "/var/backups/$I/essai-XXXXXX")"; trap 'rm -rf -- "$T"' EXIT; mkdir "$T/scripts"
cp "$ROOT/package.json" "$ROOT/package-lock.json" "$T/"; cp "$ROOT"/scripts/{backup,restore}-db.js "$T/scripts/"; chown -R "$I:$I" "$T"
as() { runuser -u "$I" -- env -C "$T" HOME="$T" npm_config_cache="$T/npm" DIG_DB_PATH="$T/jeu.sqlite" DIG_BACKUP_DIR="$T/copies" "$@"; }
fail() { echo "ÉCHEC : $*" >&2; exit 1; }
echo "préparation, compilation comprise (1 à 3 min)…"; as npm ci --omit=dev --no-audit --no-fund >"$T/npm.log" 2>&1 || { native_log "$T/npm.log"; fail "outils non installés (lignes ci-dessus)"; }
as sqlite3 "$T/jeu.sqlite" "PRAGMA journal_mode=WAL; CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT); CREATE TABLE user_saves(user_id INTEGER PRIMARY KEY, data BLOB);
  WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<5000) INSERT INTO users SELECT i,'fictif_'||i FROM n; INSERT INTO user_saves SELECT id, randomblob(5000) FROM users;" >/dev/null
sum() { as sqlite3 -readonly "$1" ".mode quote" "SELECT * FROM users ORDER BY id" "SELECT * FROM user_saves ORDER BY user_id" | sha256sum; }
A="$(sum "$T/jeu.sqlite")"; S=$(date +%s%3N)
as node scripts/backup-db.js --label essai >/dev/null || fail "sauvegarde"; B="$(ls -1 "$T"/copies/*.sqlite)"; M=$(date +%s%3N)
as sqlite3 "$T/jeu.sqlite" "DELETE FROM users WHERE id>10; DELETE FROM user_saves"          # accident simulé
as node scripts/restore-db.js "$B" --target "$T/rendu.sqlite" >/dev/null || fail "restauration"; E=$(date +%s%3N)
[[ "$(sum "$T/rendu.sqlite")" == "$A" ]] || fail "données différentes après restauration"
[[ "$(stat -c '%U %a' "$B")" == "$I 600" ]] || fail "droits de la sauvegarde"
printf 'x' | dd of="$B" bs=1 seek=9000 conv=notrunc status=none
if as node scripts/restore-db.js "$B" --target "$T/abime.sqlite" >/dev/null 2>&1; then fail "une sauvegarde abîmée a été acceptée"; fi
echo "restauration réussie : 5000 parties fictives identiques, sauvegarde $((M-S)) ms, restauration $((E-M)) ms, copie abîmée refusée ($(date -u +%F))"
