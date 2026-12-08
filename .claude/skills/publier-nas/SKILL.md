---
name: publier-nas
description: Publie sur le NAS Synology la version à jour de la branche main de cartable (origin/main) : pull en avance rapide, vérifications dans le conteneur, redémarrage ou reconstruction de l'image, contrôle de santé. Use when the user wants to publish, deploy, ship or update cartable on the NAS, or to see what would be published.
argument-hint: [etat]
---

# Publier main sur le NAS

Lance `.claude/skills/publier-nas/publier-nas.sh` en un seul appel Bash (avec `--etat` si l'argument reçu est `etat`, `$ARGUMENTS`) :

- sans argument : publie. Le script s'arrête au premier problème, avec un message, sans redémarrer le conteneur.
- `etat` : montre le commit du NAS, celui d'`origin/main` et les commits à livrer, sans rien faire.

Le script enchaîne : contrôles côté PC (le NAS ne reçoit que `origin/main`, pas le `main` local) ; état du NAS (SSH, dépôt propre, avance rapide possible) ; `git pull --ff-only` ; vérifications `npm run check && npm test` dans le conteneur (avec un `ELEVES_DIR` temporaire ; sortie capturée : seules les lignes de bilan des tests s'affichent) ; redémarrage, ou reconstruction de l'image si `Dockerfile`, `package.json`, `package-lock.json` ou `docker-compose.yml` ont changé ; contrôle « sain » et accueil en code 200.

Ensuite, rapporte à l'utilisateur la liste des commits livrés (affichée à l'étape « 3/5 À livrer ») et la dernière ligne du script, le bilan : `NAS : <ancien> → <nouveau> (<n> commits) · image reconstruite : oui|non · conteneur : <état> · accueil : <code>`.

Si le script s'arrête :

- « le main local a N commit(s) que origin/main n'a pas » : ces commits ne sont pas publiés. Dis-le, ne pousse jamais `main` toi-même ; l'utilisateur fusionne la PR ou pousse.
- « SSH impossible » : NAS éteint, clé SSH absente (`ssh-copy-id`, à lancer dans le terminal de l'utilisateur) ou pare-feu DSM sans règle TCP 22 pour le sous-réseau (`docs/agents/nas-synology.md`, §5).
- « fichiers modifiés à la main » sur le NAS : montre-les, ne les écrase pas.
- vérifications en échec : montre les tests en échec et la fin de la sortie affichés ; le conteneur tourne toujours l'ancienne version.
- conteneur non sain après publication : montre le journal affiché et propose, sans le faire seul, de revenir au commit précédent (`git reset --hard <commit>` sur le NAS puis redémarrage).

Ne touche jamais à `eleves/` : le NAS en est la seule référence.
