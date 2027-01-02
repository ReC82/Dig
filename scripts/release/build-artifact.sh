#!/usr/bin/env bash
# Construit l'archive immuable d'une version (#140) : le commit exact, ses dépendances de production et son manifeste.
# C'est CETTE archive (même empreinte) qui est essayée sur DEV puis mise en PROD : rien n'est reconstruit entre les deux.
#   scripts/release/build-artifact.sh <commit> <dossier> [--tickets "12 34"] [--base <commit en PROD>]
set -euo pipefail
cd "$(dirname "$0")/../.."
SHA="$(git rev-parse "$1^{commit}")"; OUT="$2"; shift 2; TICKETS=""; BASE=""
while (( $# )); do case "$1" in --tickets) TICKETS="$2"; shift 2;; --base) BASE="$2"; shift 2;; *) echo "option inconnue : $1" >&2; exit 2;; esac; done
[[ "$TICKETS" =~ ^[0-9\ ]*$ && "$BASE" =~ ^[0-9a-f]*$ ]] || { echo "tickets ou base invalides" >&2; exit 2; }
DATE="$(TZ=UTC git show -s --format=%cd --date=format-local:%Y%m%d "$SHA")"; TAG="rc-$DATE-${SHA:0:7}"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; mkdir -p "$T/app" "$OUT"
# Ni tests, ni rapports, ni sources graphiques inutiles au serveur
git archive "$SHA" -- . ':!test' ':!docs' ':!.github' ':!.claude' ':!art' | tar -x -C "$T/app"
for d in art/icons/v1/reference art/ui-icons art/festive-blocks art/events art/collections; do
  if git cat-file -e "$SHA:$d" 2>/dev/null; then git archive "$SHA" -- "$d" | tar -x -C "$T/app"; fi
done
(cd "$T/app" && npm ci --omit=dev --no-audit --no-fund >/dev/null)
node -e 'const [f,sha,tree,base,tag,tickets]=process.argv.slice(1);require("fs").writeFileSync(f,JSON.stringify({tag,sha,tree,base:base||null,tickets:tickets.split(" ").filter(Boolean).map(Number).sort((a,b)=>a-b),node:process.version,platform:process.platform+"-"+process.arch},null,1)+"\n")' \
  "$T/app/RELEASE.json" "$SHA" "$(git rev-parse "$SHA^{tree}")" "$BASE" "$TAG" "$TICKETS"
tar --sort=name --mtime="@$(git show -s --format=%ct "$SHA")" --owner=0 --group=0 --numeric-owner -C "$T/app" -cf - . | gzip -3 -n >"$OUT/dig-$TAG.tar.gz"
SUM="$(sha256sum "$OUT/dig-$TAG.tar.gz" | cut -d' ' -f1)"; cp "$T/app/RELEASE.json" "$OUT/RELEASE.json"; echo "$SUM" >"$OUT/SHA256"
echo "tag=$TAG"; echo "sha=$SHA"; echo "sha256=$SUM"
