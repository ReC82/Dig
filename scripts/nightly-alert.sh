#!/usr/bin/env bash
# Régression complète de nuit en échec (#190) → UN ticket P0 ouvert à la fois, sinon un commentaire sur le ticket
# déjà ouvert. Appelé par le job `nightly-alert` de .github/workflows/ci.yml (GH_TOKEN, GITHUB_REPOSITORY, RUN_URL).
#
# Le ticket cite le run rouge et le SHA testé de develop pour isoler le commit responsable ; la session qui le
# traite bloque toute promotion vers main tant que la régression n'est pas corrigée (CLAUDE.md, section #190).
#   DRY_RUN=1 : affiche ce qui serait fait, sans rien créer.
set -euo pipefail

REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY manquant}"
RUN_URL="${RUN_URL:?RUN_URL manquant}"
SHA="$(git rev-parse --short HEAD)"
TITLE_PREFIX="[P0][Auto] Régression complète de nuit en échec"
LABELS=("agent:auto" "P0" "priority:P0" "statut: à faire")

OPEN=$(gh issue list --repo "$REPO" --state open --label "agent:auto" --limit 200 --json number,title \
  --jq ".[] | select(.title | startswith(\"$TITLE_PREFIX\")) | .number" | head -1)

BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT
{
  echo "La régression complète de nuit (suite entière, 4 jobs isolés) a échoué sur \`develop\` à ${SHA}."
  echo
  echo "- Run : ${RUN_URL}"
  echo "- À faire : identifier le test en échec (\`node scripts/ci-status.js ${SHA}\`), isoler le commit responsable"
  echo "  (\`git log\` depuis le dernier run de nuit vert), corriger dans le ticket d'origine, ne promouvoir vers \`main\`"
  echo "  aucun SHA de develop qui contient la régression. Un test instable se diagnostique : jamais de « vert » forcé."
  echo
  echo "Ouvert automatiquement par le workflow CI (#190, GO du propriétaire du 25/12/2026)."
} > "$BODY"

if [ -n "$OPEN" ]; then
  if [ "${DRY_RUN:-0}" = "1" ]; then echo "SIMULATION — commentaire sur #$OPEN :"; cat "$BODY"; exit 0; fi
  gh issue comment "$OPEN" --repo "$REPO" --body-file "$BODY"
  exit 0
fi
ARGS=()
for l in "${LABELS[@]}"; do ARGS+=(--label "$l"); done
if [ "${DRY_RUN:-0}" = "1" ]; then echo "SIMULATION — ticket « $TITLE_PREFIX (${SHA}) » :"; cat "$BODY"; exit 0; fi
gh issue create --repo "$REPO" --title "$TITLE_PREFIX (${SHA})" --body-file "$BODY" "${ARGS[@]}"
