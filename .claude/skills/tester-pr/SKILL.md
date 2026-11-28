---
name: tester-pr
description: Ouvre l'appli cartable telle qu'elle est dans une PR, avec une copie des Élèves existants (eleves/), pour la tester à la main sans toucher aux vraies données. Use when the user wants to test, try or open a cartable PR in the browser, or to stop such a test.
argument-hint: <numéro ou branche de PR> | stop <PR> | liste
---

# Tester une PR de cartable

Lance `.claude/skills/tester-pr/tester-pr.sh` avec les arguments reçus (`$ARGUMENTS`), en un seul appel Bash :

- `<PR>` (numéro, branche ou URL) : récupère le code de la PR dans un worktree détaché, copie `eleves/` dans un dossier jetable, démarre `node server.js` dessus sur le port `4000 + PR` (ex. PR 113 → http://127.0.0.1:4113/) et ouvre la page dans le navigateur. Relancer la même PR reprend le dernier commit et repart d'une copie fraîche des Élèves.
- `stop <PR>` : arrête le serveur, supprime le worktree et la copie.
- `liste` : montre les PR en cours de test.

Sans argument, demande quelle PR tester (`gh pr list` pour proposer les PR ouvertes).

Ensuite, rapporte à l'utilisateur l'adresse de l'appli, les Élèves copiés et la commande pour arrêter. Rappelle-lui :

- La page s'ouvre sur le choix de l'Élève : chaque port a son propre navigateur local, il clique sur l'Élève voulu.
- Tout ce qu'il fait pendant le test reste dans la copie ; les vraies données ne bougent pas. Mais créer une Leçon ou lancer une Séance appelle vraiment Claude (abonnement).

Si le script échoue, montre la fin du journal qu'il affiche (`serveur.log`) et propose une piste. Ne modifie jamais `eleves/` du dépôt.
