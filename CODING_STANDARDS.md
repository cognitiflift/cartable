# Normes de code

Lu à la relecture (axe « Standards »). `DESIGN.md` reste la source de vérité du style ; `AGENTS.md` y renvoie.

## Style de l'interface

- Reprendre les composants de DESIGN.md : la ligne, les stations, les cartouches, les tampons de jour, les cartes et les boutons.
- `station`, `ligneLecon`, `carteLecon` et `ligneBadge` (`public/app.js`) sont les seules façons de dessiner une ligne ou ses stations.

### Exceptions de décor

Les dessins de calque d'une carte sont du décor, pas des lignes de l'appli : ils peuvent dessiner leurs propres stations, en jetons uniquement.

- `gare` et `tampon` des cartes de Badge (`public/carte-badge-art.js`) ;
- la scène générique (`lib/carte-generique.js`) ;
- la feuille gravée des Saisons (`public/carte-saisons.js`).

### Jetons `il-*`

Les jetons `il-*` ne servent qu'au dessin d'une carte et aux ornements de Saison (`DESIGN.md`, règle de la palette d'illustration). `test/style.test.js` fait échouer `npm test` sur tout `var(--il-…)` d'une règle de `public/style.css` dont un sélecteur n'est pas dans `DECORS_IL`.
