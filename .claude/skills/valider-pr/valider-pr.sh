#!/usr/bin/env bash
# Valide une PR de cartable : tests, fusion sur main, main local à jour, worktree et branche supprimés.
#   valider-pr.sh <PR>           numéro, branche ou URL
#   valider-pr.sh <PR> --force   supprime le worktree même si une session Claude le tient encore
# Relançable : une étape déjà faite (PR fusionnée, worktree supprimé…) est sautée.
# Variable : CARTABLE_REPO (défaut : le checkout principal qui contient ce script).
set -euo pipefail

REPO="${CARTABLE_REPO:-$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")}"
SCRIPT=$(realpath "$0")
cd "$REPO"

case "${1:-}" in
  ""|-h|--help) sed -n '2,6p' "$SCRIPT" | sed 's/^# \{0,1\}//'; exit 0 ;;
esac
force=0
[[ "${2:-}" == --force ]] && force=1

echec() { echo "ÉCHEC : $*" >&2; exit 1; }

IFS=$'\t' read -r num branche etat brouillon fusionnable titre < <(gh pr view "$1" \
  --json number,headRefName,state,isDraft,mergeable,title \
  -q '"\(.number)\t\(.headRefName)\t\(.state)\t\(.isDraft)\t\(.mergeable)\t\(.title)"')
echo "PR #$num : $titre"
echo "Branche : $branche"

# 0. Le checkout principal doit pouvoir recevoir main en avance rapide : on vérifie avant de fusionner.
[[ "$(git branch --show-current)" == main ]] || echec "le checkout principal ($REPO) n'est pas sur main."
git diff --quiet && git diff --cached --quiet || echec "le checkout principal a des modifications non commitées."

# 1. Tests et fusion (sautés si la PR est déjà fusionnée).
case "$etat" in
  MERGED) echo "1. Déjà fusionnée : je passe à la suite." ;;
  CLOSED) echec "la PR #$num est fermée sans fusion." ;;
  OPEN)
    [[ "$fusionnable" == CONFLICTING ]] && echec "la PR #$num est en conflit avec main : la mettre à jour d'abord."
    git fetch -q origin "pull/$num/head"
    sha=$(git rev-parse FETCH_HEAD)
    tmp=$(mktemp -d)
    git worktree add -q --detach "$tmp/code" "$sha"
    echo "1. Tests sur ${sha:0:7}…"
    if ! (cd "$tmp/code" && npm test >"$tmp/tests.log" 2>&1); then
      tail -30 "$tmp/tests.log" >&2
      git worktree remove --force "$tmp/code"; rm -rf "$tmp"
      echec "npm test échoue sur la PR #$num : rien n'est fusionné."
    fi
    git worktree remove --force "$tmp/code"; rm -rf "$tmp"
    echo "   Tests verts."
    [[ "$brouillon" == true ]] && { gh pr ready "$num" >/dev/null; echo "   Brouillon passé en prête."; }
    # --match-head-commit : refuse si quelqu'un a poussé après les tests.
    gh pr merge "$num" --squash --match-head-commit "$sha"
    echo "   Fusionnée sur main (squash)."
    ;;
esac

# 2. Un test de la PR encore lancé par tester-pr n'a plus de raison d'être.
if [[ -d "${XDG_CACHE_HOME:-$HOME/.cache}/cartable-tester-pr/pr-$num" ]]; then
  "$(dirname "$0")/../tester-pr/tester-pr.sh" stop "$num" >/dev/null && echo "2. Test tester-pr de la PR arrêté."
fi

# 3. main local à jour.
git fetch -q origin
git merge -q --ff-only origin/main
echo "3. main local à jour : $(git log -1 --format='%h %s')"

# 4. Worktree de la branche, puis la branche elle-même (locale et distante).
wt=$(git worktree list --porcelain | awk -v b="refs/heads/$branche" '/^worktree /{w=substr($0,10)} $0=="branch "b{print w}')
if [[ -n "$wt" ]]; then
  [[ -z "$(git -C "$wt" status --porcelain)" ]] || echec "le worktree $wt a des modifications non commitées : je le laisse."
  verrou=$(git worktree list --porcelain | awk -v w="worktree $wt" '$0==w{f=1} f&&/^locked/{print; exit} f&&/^$/{exit}')
  if [[ -n "$verrou" ]]; then
    pid=$(sed -n 's/.*(pid \([0-9]*\).*/\1/p' <<<"$verrou")
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null && (( ! force )); then
      echec "le worktree $wt est tenu par une session Claude encore ouverte (pid $pid). La fermer, ou relancer avec --force."
    fi
    git worktree unlock "$wt"
  fi
  git worktree remove --force "$wt"
  echo "4. Worktree supprimé : $wt"
else
  echo "4. Aucun worktree sur $branche."
fi
git worktree prune
if git show-ref -q --verify "refs/heads/$branche"; then
  git branch -q -D "$branche" && echo "   Branche locale $branche supprimée."
fi
if git ls-remote -q --exit-code --heads origin "$branche" >/dev/null; then
  git push -q origin --delete "$branche" && echo "   Branche distante $branche supprimée."
fi

echo "PR #$num validée."
