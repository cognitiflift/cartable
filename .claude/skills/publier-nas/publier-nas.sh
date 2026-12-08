#!/usr/bin/env bash
# Publie origin/main de cartable sur le NAS : état, commits à livrer, scripts/publier.sh
# (pull en avance rapide, vérifications dans le conteneur, redémarrage), reconstruction
# de l'image si besoin, puis contrôle de santé.
#
# Usage : publier-nas.sh [--etat]     (--etat : montre ce qui serait publié, sans rien faire)
# Réglages : NAS_SSH (défaut admin@192.168.50.27), NAS_DIR, REPO_PC.
set -euo pipefail

NAS_SSH="${NAS_SSH:-admin@192.168.50.27}"
NAS_DIR="${NAS_DIR:-/volume1/docker/cartable}"
REPO_PC="${REPO_PC:-$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")}"
ADRESSE="${NAS_ADRESSE:-${NAS_SSH#*@}:3000}"
SEULEMENT_ETAT=0; [[ "${1:-}" == "--etat" ]] && SEULEMENT_ETAT=1

nas() { ssh -o BatchMode=yes -o ConnectTimeout=8 "$NAS_SSH" "$@" 2> >(grep -vi 'quantum\|store now\|openssh.com' >&2); }
# Commande distante dans le dépôt du NAS, avec docker (/usr/local/bin) dans le PATH.
nas_dep() { nas "cd '$NAS_DIR' && export PATH=/usr/local/bin:\$PATH && $1"; }

echo "1/5 Contrôles côté PC..."
git -C "$REPO_PC" fetch -q origin
SORTIE=$(git -C "$REPO_PC" rev-parse origin/main)
if git -C "$REPO_PC" rev-parse -q --verify refs/heads/main >/dev/null; then
  AVANCE=$(git -C "$REPO_PC" rev-list --count origin/main..main)
  if [[ "$AVANCE" -gt 0 ]]; then
    echo "ARRÊT : le main local a $AVANCE commit(s) que origin/main n'a pas. Le NAS ne reçoit que origin/main :" >&2
    echo "        pousse-les (ou fusionne leur PR), puis relance." >&2
    git -C "$REPO_PC" log --oneline origin/main..main >&2
    exit 1
  fi
fi

echo "2/5 État du NAS..."
if ! nas 'echo ok' >/dev/null; then
  echo "ARRÊT : SSH vers $NAS_SSH impossible (NAS éteint ? pare-feu : règle TCP 22 ? clé SSH ?)." >&2
  exit 1
fi
ACTUEL=$(nas_dep 'git rev-parse HEAD')
SALE=$(nas_dep 'git status --porcelain --untracked-files=no | head -5')
if [[ -n "$SALE" ]]; then
  echo "ARRÊT : le dépôt du NAS a des fichiers modifiés à la main (un git pull risque d'échouer) :" >&2
  echo "$SALE" >&2
  exit 1
fi
echo "   NAS : ${ACTUEL:0:7}   origin/main : ${SORTIE:0:7}"
if [[ "$ACTUEL" == "$SORTIE" ]]; then
  echo "Le NAS est déjà à jour. Rien à publier."
  exit 0
fi
if ! git -C "$REPO_PC" cat-file -e "$ACTUEL^{commit}" 2>/dev/null; then
  echo "ARRÊT : le commit du NAS (${ACTUEL:0:7}) est inconnu de ce dépôt ; il a probablement des commits locaux." >&2
  exit 1
fi
if ! git -C "$REPO_PC" merge-base --is-ancestor "$ACTUEL" "$SORTIE"; then
  echo "ARRÊT : origin/main n'est pas dans la suite du commit du NAS (avance rapide impossible)." >&2
  exit 1
fi

echo "3/5 À livrer :"
git -C "$REPO_PC" log --oneline "$ACTUEL..$SORTIE" | sed 's/^/   /'
RECONSTRUIRE=$(git -C "$REPO_PC" diff --name-only "$ACTUEL" "$SORTIE" -- Dockerfile package.json package-lock.json docker-compose.yml || true)
if [[ -n "$RECONSTRUIRE" ]]; then
  echo "   → l'image sera reconstruite (fichiers modifiés : $(echo $RECONSTRUIRE))"
fi
[[ "$SEULEMENT_ETAT" == 1 ]] && { echo "(--etat : rien n'a été fait.)"; exit 0; }

echo "4/5 Publication sur le NAS..."
# Le pull est fait ici d'abord : scripts/publier.sh peut lui-même changer avec ce pull, et bash lit
# un script au fil de l'eau. Réglages passés explicitement : ils valent aussi pour l'ancienne version.
nas_dep 'git pull --ff-only'
# Vérifications capturées par scripts/verifs-capturees.sh : seul le bilan des tests s'affiche (détail en cas d'échec).
nas_dep "VERIFS_CMD='bash scripts/verifs-capturees.sh' RESTART_CMD='true' bash scripts/publier.sh" || {
  echo "ÉCHEC : les vérifications ou le pull ont échoué. Le conteneur n'a pas été redémarré." >&2; exit 1; }
if [[ -n "$RECONSTRUIRE" ]]; then
  echo "   Reconstruction de l'image (plusieurs minutes)..."
  nas_dep 'docker-compose build' >/dev/null && nas_dep 'docker-compose up -d'
else
  nas_dep 'docker restart cartable'
fi

echo "5/5 Contrôle de santé..."
ETAT=""
for _ in $(seq 1 18); do
  ETAT=$(nas_dep "docker inspect -f '{{.State.Health.Status}}' cartable 2>/dev/null" || true)
  [[ "$ETAT" == healthy ]] && break; sleep 5
done
CODE=$(curl -s -o /dev/null -w '%{http_code}' -m 6 "http://$ADRESSE/" || true)
echo "   conteneur : ${ETAT:-inconnu}   accueil : $CODE"
if [[ "$ETAT" != healthy || "$CODE" != 200 ]]; then
  echo "ÉCHEC : le conteneur n'est pas sain après la publication. Journal :" >&2
  nas_dep 'docker logs --tail 20 cartable' >&2 || true
  exit 1
fi
NB=$(git -C "$REPO_PC" rev-list --count "$ACTUEL..$SORTIE")
[[ -n "$RECONSTRUIRE" ]] && IMAGE=oui || IMAGE=non
echo "NAS : ${ACTUEL:0:7} → ${SORTIE:0:7} ($NB commits) · image reconstruite : $IMAGE · conteneur : $ETAT · accueil : $CODE"
