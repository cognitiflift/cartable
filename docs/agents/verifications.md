# Vérifications

| Commande | Ce qu'elle fait | Durée |
|---|---|---|
| `npm run check` | `node --check` sur tout le JavaScript | ~1 s |
| `node --test test/<fichier>.test.js` | un fichier de test | selon le fichier |
| `node --test --test-name-pattern="<nom>" test/<fichier>.test.js` | un seul test | selon le test |
| `npm test` | toute la suite | ~45 s au repos, plus si des sous-agents tournent en parallèle |
| `npm run publier` | `scripts/publier.sh` : publie la version courante sur le NAS et **redémarre le conteneur** (à ne pas lancer pour tester) | selon le NAS |

- Bilan : `node --test` écrit au format spec, pas TAP. Le résumé tient dans les lignes `ℹ pass N` et `ℹ fail N` en fin de sortie, et chaque test en échec commence par `✖` ; `npm test 2>&1 | grep -E '^ℹ (pass|fail)|^✖'` donne le bilan et les échecs.
- Le hook `.githooks/pre-commit` lance `check` et `test/style.test.js`. Activation, une fois par clone : `npm run hooks`.
- La CI (`.github/workflows/ci.yml`) lance `check` puis `npm test` sur chaque PR et sur `main`.
- Les tests navigateur (`test/*-navigateur.test.js`, aide dans `test/aide-navigateur.js`) ouvrent l'appli sur `http://cartable.test:<port>/` (hors contexte sécurisé) dans Chrome ou Chromium. Le navigateur se cherche dans `CARTABLE_CHROME`, le PATH, puis `/Applications` sur Mac. Absent, ces tests sont ignorés avec un message ; en CI (`CI` défini) la suite échoue.
