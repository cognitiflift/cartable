import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRILLE, CALQUES, svgProf } from '../public/prof-pixel.js';

test('Prof pixel : une grille rectangulaire, des lettres toutes colorées par style.css', async () => {
  const largeur = GRILLE[0].length;
  for (const ligne of GRILLE) assert.equal(ligne.length, largeur);
  const lettres = new Set([...GRILLE.join(''), ...CALQUES.flatMap(([, p]) => p.map(([, , l]) => l))]);
  lettres.delete('.');
  const css = await (await import('node:fs/promises')).readFile(new URL('../public/style.css', import.meta.url), 'utf8');
  for (const l of lettres) assert.match(css, new RegExp(`\\.prof-pixel \\.pp-${l}\\b`), `pp-${l} sans couleur`);
  for (const [, p] of CALQUES) for (const [x, y] of p) assert.ok(x < largeur && y < GRILLE.length);
});

test('Prof pixel : un SVG décoratif, en petit pour la barre des révisions', () => {
  assert.match(svgProf(), /^<svg class="prof-pixel" [^>]*aria-hidden="true"/);
  assert.match(svgProf({ petit: true }), /^<svg class="prof-pixel petit"/);
});
