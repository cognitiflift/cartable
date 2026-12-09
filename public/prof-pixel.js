// Le prof au travail en pixel art, un hibou, pendant qu'il prépare une Leçon : sans DOM, pour être testé à part.
// Une grille de lettres, une lettre par pixel ; chaque lettre devient une classe `pp-<lettre>` que style.css colore
// avec des jetons d'interface. L'aile qui écrit a deux poses, les traits apparaissent un à un sur la feuille et le
// hibou cligne des yeux : tout est en CSS (`.prof-pixel`), coupé sous `prefers-reduced-motion`.

// T toque · N pompon · O plumes · W blanc des yeux · Y bec · L ventre · P feuille · D bureau. Les yeux, l'aile et les
// traits sont à part.
export const GRILLE = [
  '....TTTTTTTTTT..........',
  '.......TTTT..N..........',
  '.....OOOOOOOO.N.........',
  '....OWWWOOWWWO..........',
  '....OWWWOOWWWO..........',
  '....OWWWYYWWWO..........',
  '....OOOOOYOOOO..........',
  '....OOLLLLLLOO..........',
  '....OOLLLLLLOO..........',
  '....OOLLLLLLOO..........',
  '.....OOLLLLOOPPPPPPPPP..',
  'DDDDDDDDDDDDDDDDDDDDDDDD',
  '..DD................DD..',
  '..DD................DD..',
  '..DD................DD..',
  '..DD................DD..',
];

// Calques animés : [classe, [[x, y, lettre], …]].
export const CALQUES = [
  ['pp-yeux', [[6, 4, 'E'], [11, 4, 'E']]],
  ['pp-trait pp-trait-1', [[15, 10, 'K'], [16, 10, 'K']]],
  ['pp-trait pp-trait-2', [[17, 10, 'K'], [18, 10, 'K']]],
  ['pp-trait pp-trait-3', [[19, 10, 'K'], [20, 10, 'K']]],
  ['pp-bras pp-bras-1', [[14, 9, 'O'], [15, 9, 'O'], [16, 9, 'O'], [17, 8, 'C']]],
  ['pp-bras pp-bras-2', [[14, 9, 'O'], [15, 9, 'O'], [16, 9, 'O'], [17, 9, 'O'], [18, 9, 'O'], [19, 8, 'C']]],
];

const rect = ([x, y, l]) => `<rect x="${x}" y="${y}" width="1" height="1" class="pp-${l}"/>`;
const pixels = (grille) => grille.flatMap((ligne, y) => [...ligne].map((l, x) => [x, y, l]).filter(([, , l]) => l !== '.'));

// Le dessin en SVG, décoratif (le texte d'attente à côté dit déjà que le prof travaille). `petit` : la version de la barre
// des révisions.
export function svgProf({ petit = false } = {}) {
  const largeur = GRILLE[0].length;
  return `<svg class="prof-pixel${petit ? ' petit' : ''}" viewBox="0 0 ${largeur} ${GRILLE.length}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">`
    + pixels(GRILLE).map(rect).join('')
    + CALQUES.map(([classe, p]) => `<g class="${classe}">${p.map(rect).join('')}</g>`).join('')
    + '</svg>';
}
