#!/usr/bin/env bash
# Ticket de préparation des collections de la semaine (#48, instruction du propriétaire du 25/12/2026).
# Appelé par .github/workflows/weekly-collections-horizon.yml quand l'horizon passe sous le seuil de relance.
#
#   bash tools/collections/horizon-ticket.sh <horizon.json>      (GH_TOKEN et GITHUB_REPOSITORY fournis par Actions)
#   DRY_RUN=1 : affiche le ticket qui serait créé, sans rien créer (lancement manuel, date simulée).
#
# - Un seul ticket ouvert à la fois : recherche par LISTE des tickets ouverts `agent:auto` (pas l'index de
#   recherche GitHub, qui peut avoir du retard) et préfixe de titre.
# - Labels posés dès la création : agent:auto, P1, priority:P1 ET « statut: à faire » (label de la file
#   DIGORCH ; le superviseur le poserait de lui-même à la découverte, il est explicite ici pour que le ticket
#   soit visible dans la file même si cette pose échoue).
# - Le corps cite les autorisations écrites du propriétaire : l'auteur du ticket est github-actions[bot].
set -euo pipefail

HJSON="${1:?usage: horizon-ticket.sh <horizon.json>}"
REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY manquant}"
TITLE_PREFIX="[P1][Auto] Collections de la semaine"
LABELS=("agent:auto" "P1" "priority:P1" "statut: à faire")

OPEN=$(gh issue list --repo "$REPO" --state open --label "agent:auto" --limit 200 --json number,title \
  --jq ".[] | select(.title | startswith(\"$TITLE_PREFIX\")) | .number")
if [ -n "$OPEN" ]; then
  echo "Ticket de préparation déjà ouvert (#$(echo "$OPEN" | head -1)) : rien à faire."
  exit 0
fi

MISSING=$(node -e "const h=require(require('path').resolve(process.argv[1])).horizon;console.log(h.missing.slice(0,8).join(', '))" "$HJSON")
READY=$(node -e "console.log(require(require('path').resolve(process.argv[1])).horizon.ready)" "$HJSON")
PROBLEMS=$(node -e "const p=require(require('path').resolve(process.argv[1])).problems||{};console.log(Object.entries(p).map(([f,x])=>'- '+f+' : '+x.slice(0,3).join(' ; ')).join('\n')||'- aucun')" "$HJSON")
FIRST="${MISSING%%,*}"
[ -n "$FIRST" ] || FIRST="semaines suivantes"

BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT
{
  echo "Ticket ouvert automatiquement par la tâche planifiée \`weekly-collections-horizon\` (suite de #48)."
  echo
  echo "**Autorisation** : instruction écrite du propriétaire du 25/12/2026 (https://github.com/$REPO/issues/48#issuecomment-8067443497 et https://github.com/$REPO/issues/48#issuecomment-8069663446) — horizon glissant d'au moins 4 semaines prêtes, préparation au fil de l'eau ; GO permanent de publication automatique du 05/12 (#48-H) ; images IA autorisées (#154). Aucune nouvelle validation à demander."
  echo
  echo "**Horizon actuel : ${READY} semaine(s) suivante(s) prête(s)** (objectif 4, relance sous 6)."
  echo
  echo "Semaines à préparer (dans l'ordre) : ${MISSING}"
  echo
  echo "Packs non conformes sur \`main\` :"
  echo "${PROBLEMS}"
  echo
  echo "À faire (règles de #48 et \`docs/WEEKLY-COLLECTIONS.md\`) : pour au moins 8 semaines suivantes, un pack \`server/content/weekly-collections/<année>-w<NN>-<sujet>.json\` (7 objets originaux, un événement historique réel par jour à la date exacte, ton humoristique, contexte factuel et source HTTPS vérifiée, FR/EN/NL/ES, gabarit de raretés, aucun doublon avec les semaines et les souvenirs mensuels) + un thème \`server/content/seasons/\` au nom inédit, puis les illustrations IA (\`tools/collections/generate-weekly-image.js\`, crédits disponibles, une image par appel). Contrôle : \`node tools/collections/check-weekly-packs.js\`. Publication automatique à J-21 par le serveur, sans clic."
} > "$BODY"

ARGS=()
for l in "${LABELS[@]}"; do ARGS+=(--label "$l"); done
if [ "${DRY_RUN:-0}" = "1" ]; then
  echo "SIMULATION (DRY_RUN=1) — ticket qui serait créé :"
  printf ' %q' gh issue create --repo "$REPO" --title "$TITLE_PREFIX — préparer ${FIRST} et suivantes" --body-file BODY "${ARGS[@]}"; echo
  cat "$BODY"
  exit 0
fi
gh issue create --repo "$REPO" --title "$TITLE_PREFIX — préparer ${FIRST} et suivantes" --body-file "$BODY" "${ARGS[@]}"
