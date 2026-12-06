import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneGenerique } from '../lib/carte-generique.js';
import { lireCarte } from '../lib/carte-svg.js';

const CATEGORIES = ['Français', 'Mathématiques', 'Sciences', 'Histoire', 'Géographie', 'Langues', 'Arts', 'Autre'];

test('la scène générique : 4 plans de papier découpé, palette d\'illustration, qui passent le filtre de la carte, pour chaque Catégorie et une Catégorie inconnue', () => {
  for (const categorie of [...CATEGORIES, 'Cuisine', undefined]) {
    const scene = sceneGenerique({ lecon: '2026-11-10-les-volcans', categorie });
    assert.equal(scene.calques.length, 4);
    assert.equal(scene.style, 'papier');
    assert.equal(scene.ajout, null);
    const r = lireCarte(JSON.stringify(scene), '2026-11-10-les-volcans');
    assert.equal(r.ok, true, `${categorie} : ${r.erreurs}`);
    const tout = scene.calques.join('');
    assert.match(tout, /var\(--il-/);
    assert.doesNotMatch(tout, /var\(--(nuit|sur-nuit|encre-noire)\)/); // aucun jeton d'interface dans un dessin
  }
});

test('même Leçon, même carte ; une autre Leçon donne une autre scène', () => {
  const a = sceneGenerique({ lecon: 'a-1', categorie: 'Sciences' });
  assert.deepEqual(sceneGenerique({ lecon: 'a-1', categorie: 'Sciences' }), a);
  assert.notDeepEqual(sceneGenerique({ lecon: 'b-2', categorie: 'Sciences' }), a);
});

test('la couleur de la scène suit la Catégorie', () => {
  assert.match(sceneGenerique({ lecon: 'x', categorie: 'Géographie' }).calques[0], /var\(--ligne-geographie\)/);
  assert.match(sceneGenerique({ lecon: 'x', categorie: 'Numérique' }).calques[0], /var\(--ligne-numerique\)/);
  assert.match(sceneGenerique({ lecon: 'x', categorie: 'Cuisine' }).calques[0], /var\(--ligne-autre\)/);
});

test('aucun disque du héros ne sort du cadre : sur « Mon réseau » à 390 px, il flottait à côté de la carte', () => {
  for (const lecon of ['x', 'a-1', '2026-11-10-les-volcans', 'zzz', 'volcans', 'troie']) {
    const heros = sceneGenerique({ lecon, categorie: 'Sciences' }).calques.at(-1);
    for (const [, cx, r] of heros.matchAll(/<circle cx="([\d.-]+)"[^>]*\br="([\d.]+)"/g).map((m) => [m[0], Number(m[1]), Number(m[2])])) {
      assert.ok(cx - r >= 0 && cx + r <= 200, `disque de centre ${cx} et de rayon ${r} hors du cadre (${lecon})`);
    }
  }
});

test('le héros déborde du cadre et la zone basse reste calme', () => {
  const { calques } = sceneGenerique({ lecon: 'x', categorie: 'Sciences' });
  assert.match(calques.at(-1), /-\d|\b2[1-9]\d\b/); // une coordonnée hors du cadre 0–200
  assert.doesNotMatch(calques[1], /<(circle|path|rect|ellipse)[^>]*\by="(1[89]\d|2\d\d)"/); // rien d'important entre y 180 et 280
});

test('papier découpé : chaque colline est doublée de son ombre décalée', () => {
  const { calques } = sceneGenerique({ lecon: 'x', categorie: 'Sciences' });
  assert.equal((calques[1].match(/<path /g) ?? []).length, 2);
  assert.match(calques.at(-1), /fill="var\(--il-encre\)" opacity="0\.4"/);
});

test('le héros (cristal, ombre, orbe) reste dans le cadre de la carte, quelle que soit la Leçon', () => {
  for (let i = 0; i < 200; i++) {
    const { calques } = sceneGenerique({ lecon: `lecon-${i}`, categorie: 'maths' });
    const heros = calques[3];
    const xs = [...heros.matchAll(/points="([^"]+)"/g)].flatMap((m) => m[1].split(' ').map((p) => Number(p.split(',')[0])));
    for (const m of heros.matchAll(/<circle cx="([\d.-]+)" cy="[\d.-]+" r="([\d.]+)"/g)) xs.push(Number(m[1]) - Number(m[2]), Number(m[1]) + Number(m[2]));
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= 200, `lecon-${i} : le héros sort du cadre (${Math.min(...xs)} à ${Math.max(...xs)})`);
  }
});
