---
name: valider-pr
description: Valide une PR de cartable — lance les tests, la fusionne sur main (squash), met à jour le main local et supprime le worktree et la branche de la PR. Use when the user wants to validate, accept, approve or merge a cartable PR and clean up after it.
argument-hint: <numéro ou branche de PR> [--force]
disable-model-invocation: true
---

# Valider une PR de cartable

Lance `.claude/skills/valider-pr/valider-pr.sh` avec les arguments reçus (`$ARGUMENTS`), en un seul appel Bash. Le script, dans l'ordre :

1. vérifie que le checkout principal (celui qui contient `.claude/skills/`) est sur `main` sans modification non commitée ;
2. lance `npm test` sur le dernier commit de la PR, dans un worktree jetable (il n'y a pas de CI) ; s'arrête si c'est rouge ;
3. passe la PR de brouillon à prête si besoin, puis la fusionne en squash, seulement si personne n'a poussé depuis les tests ;
4. arrête le test `tester-pr` de cette PR s'il tourne ;
5. met `main` local à jour (`git merge --ff-only origin/main`) ;
6. supprime le worktree de la branche de la PR, puis la branche locale et la branche distante.

Il est relançable : une PR déjà fusionnée saute à l'étape 4.

Sans argument, propose les PR ouvertes (`gh pr list`) et demande laquelle valider.

## Cas particuliers

- **Session isolée dans un worktree** : le harnais refuse le git qui vise le checkout principal. Sortir d'abord avec ExitWorktree (`keep`), puis lancer le script.
- **Worktree tenu par une session Claude encore ouverte** : le script s'arrête après la fusion et la mise à jour de main. Dire à l'utilisateur quelle session le tient. Ne relancer avec `--force` que s'il le demande, car la session perdrait son dossier de travail.
- **Conflit avec main, tests rouges, modifications non commitées** : le script s'arrête sans rien fusionner (ou sans rien supprimer). Montrer le message et la fin du journal, puis proposer une piste. Ne pas contourner.

Ensuite, rapporte le commit de fusion sur `main`, ce qui a été supprimé et ce qui reste à faire, le cas échéant.
