#!/usr/bin/env bash
# Lance le code d'une PR de cartable sur une copie des Élèves existants et ouvre l'appli.
#   tester-pr.sh <PR>        lance (ou relance) la PR : numéro, branche ou URL
#   tester-pr.sh stop <PR>   arrête le serveur et supprime le worktree et la copie
#   tester-pr.sh liste       montre les PR en cours de test
# Variables : CARTABLE_REPO (défaut : le checkout principal qui contient ce script), TESTER_PR_SANS_NAVIGATEUR=1 pour ne pas ouvrir la page.
set -euo pipefail

REPO="${CARTABLE_REPO:-$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")}"
BASE="${XDG_CACHE_HOME:-$HOME/.cache}/cartable-tester-pr"
mkdir -p "$BASE"
cd "$REPO"

arreter_serveur() { # $1 = dossier de la PR
  local pid
  [[ -f "$1/serveur.pid" ]] || return 0
  pid=$(cat "$1/serveur.pid")
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid"
    for _ in $(seq 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
  fi
  rm -f "$1/serveur.pid"
}

numero_de() { gh pr view "$1" --json number -q .number; }

case "${1:-}" in
  ""|-h|--help)
    sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  liste)
    for d in "$BASE"/pr-*; do
      [[ -d "$d" ]] || continue
      etat="arrêté"
      [[ -f "$d/serveur.pid" ]] && kill -0 "$(cat "$d/serveur.pid")" 2>/dev/null && etat="en marche"
      echo "$(basename "$d") : $(cat "$d/url" 2>/dev/null) ($etat)"
    done
    exit 0 ;;
  stop)
    num=$(numero_de "${2:?Préciser la PR à arrêter}")
    dir="$BASE/pr-$num"
    arreter_serveur "$dir"
    [[ -d "$dir/code" ]] && git worktree remove --force "$dir/code"
    rm -rf "$dir"
    git worktree prune
    echo "PR #$num : serveur arrêté, worktree et copie des Élèves supprimés."
    exit 0 ;;
esac

IFS=$'\t' read -r num branche etat titre < <(gh pr view "$1" --json number,headRefName,state,title -q '"\(.number)\t\(.headRefName)\t\(.state)\t\(.title)"')
dir="$BASE/pr-$num"
code="$dir/code"
eleves="$dir/eleves"
port=$((4000 + num % 1000))
url="http://127.0.0.1:$port/"
mkdir -p "$dir"

arreter_serveur "$dir"
if ss -ltnH "sport = :$port" | grep -q .; then
  echo "Le port $port est déjà pris par un autre programme : libère-le puis relance." >&2; exit 1
fi

# Le code de la PR (marche aussi pour une PR venue d'un fork), dans un worktree détaché.
git fetch -q origin "pull/$num/head"
sha=$(git rev-parse FETCH_HEAD)
git worktree prune
if git -C "$code" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git -C "$code" checkout -q --detach "$sha"
else
  rm -rf "$code"
  git worktree add -q --detach "$code" "$sha"
fi

# Une copie fraîche des Élèves existants : la PR ne touche jamais eleves/.
rm -rf "$eleves"
cp -a "$REPO/eleves" "$eleves"

(cd "$code" && ELEVES_DIR="$eleves" PORT="$port" HOST=127.0.0.1 exec nohup node server.js) >"$dir/serveur.log" 2>&1 </dev/null &
echo $! >"$dir/serveur.pid"
echo "$url" >"$dir/url"

for _ in $(seq 50); do
  curl -fsS -o /dev/null "$url" 2>/dev/null && break
  if ! kill -0 "$(cat "$dir/serveur.pid")" 2>/dev/null; then
    echo "Le serveur s'est arrêté au démarrage :" >&2; tail -20 "$dir/serveur.log" >&2; exit 1
  fi
  sleep 0.2
done
curl -fsS -o /dev/null "$url" || { echo "Le serveur ne répond pas sur $url" >&2; tail -20 "$dir/serveur.log" >&2; exit 1; }

[[ "${TESTER_PR_SANS_NAVIGATEUR:-}" == 1 ]] || (xdg-open "$url" >/dev/null 2>&1 &)

echo "PR #$num ($etat) : $titre"
echo "Branche   : $branche @ ${sha:0:7}"
echo "Élèves    : $(ls "$eleves" | paste -sd ' ') (copie dans $eleves)"
echo "Appli     : $url"
echo "Journal   : $dir/serveur.log"
echo "Arrêter   : $0 stop $num"
