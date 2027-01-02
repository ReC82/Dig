# shellcheck shell=bash
# À inclure (#140) : better-sqlite3 n'a pas de module précompilé pour notre version de Node. Il est compilé sur place, donc make, g++ et python3 sont
# nécessaires. Un Ubuntu neuf ne les a pas. Le jeu en service n'en a pas besoin : son archive arrive déjà compilée.
native_tools() {
  local t m=(); for t in make g++ python3; do command -v "$t" >/dev/null || m+=("$t"); done
  (( ${#m[@]} )) || return 0
  echo "outils de compilation absents (${m[*]}) : installation…"
  apt-get -o DPkg::Lock::Timeout=120 update -qq && DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=120 install -y -qq --no-install-recommends build-essential python3 >/dev/null ||
    { echo "installation impossible : sudo apt-get install build-essential python3, puis relancer" >&2; return 1; }
}
# Lignes utiles d'un journal d'installation, sans adresse, nom de serveur, identifiant ni jeton
native_log() {
  grep -aiE 'ERR!|error|not found|prebuil|No space|denied' "$1" | tail -40 | sed -E "s#//[^/@ ]+@#//***@#g; s/([0-9]{1,3}\.){3}[0-9]{1,3}/<adresse>/g; s/([0-9a-f]{1,4}:){3,}[0-9a-f:]+/<adresse>/Ig; s/((token|passw|secret|authoriz)[a-z_]*)[\"']?[=: ].*/\1=***/Ig; s/$(hostname | sed 's/[^A-Za-z0-9-]/\\&/g')/<serveur>/g" >&2
}
