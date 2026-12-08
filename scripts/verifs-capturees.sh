#!/usr/bin/env bash
# Vérifications dans le conteneur, sortie capturée : succès = lignes de bilan des tests seulement ;
# échec = tests en échec et fin de la sortie, code de sortie 1. Appelé par /publier-nas (VERIFS_CMD).
# ELEVES_DIR temporaire : les tests ne doivent jamais voir les vrais Espaces personnels (/app/eleves).
export PATH="$PATH:${PUBLIER_PATH_EXTRA-/usr/local/bin}"
JOURNAL=$(mktemp)
trap 'rm -f "$JOURNAL"' EXIT
if docker exec -e ELEVES_DIR=/tmp/verifs-eleves cartable sh -c 'npm run check && npm test' >"$JOURNAL" 2>&1; then
  grep -E '^ℹ (tests|pass|fail|skipped)' "$JOURNAL" | sed 's/^/   /'
else
  echo "Tests en échec :" >&2
  grep -E '^(✖|not ok)' "$JOURNAL" >&2 || true
  echo "Fin de la sortie :" >&2
  tail -n 40 "$JOURNAL" >&2
  exit 1
fi
