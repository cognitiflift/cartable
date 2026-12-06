import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleCategorieCarte, objectifsDeCarte, libelleCarteLigne, calquesDeCarte, dosCarteLigne, profondeursDuFond, profondeurDeLAjout } from '../public/carte-ligne-texte.js';

const carte = (surcharge = {}) => ({
  lecon: 'b', titre: 'Les volcans', categorie: 'Sciences', objectifs: 3, jourAcquisition: '2026-11-11',
  etat: 'prete', essais: 1, calques: { l1: '<svg>1</svg>', l2: '<svg>2</svg>', heros: '<svg>h</svg>' }, prete: 'x', retourne: 'y', ...surcharge,
});
const le = (jour) => `le ${jour}`;

test('La couleur de la carte est celle de la Catégorie, sans accent ; une Catégorie inconnue prend « autre »', () => {
  assert.equal(cleCategorieCarte('Sciences'), 'sciences');
  assert.equal(cleCategorieCarte('Géographie'), 'geographie');
  assert.equal(cleCategorieCarte('Français'), 'francais');
  assert.equal(cleCategorieCarte('Numérique'), 'numerique');
  assert.equal(cleCategorieCarte('Cuisine'), 'autre');
  assert.equal(cleCategorieCarte(undefined), 'autre');
});

test('Une station par Objectif, toutes Retenues ; au moins une station même si le compte manque', () => {
  const l = objectifsDeCarte(4);
  assert.equal(l.length, 4);
  assert.ok(l.every((o) => o.atteint && o.retenu));
  assert.equal(objectifsDeCarte(0).length, 1);
  assert.equal(objectifsDeCarte(undefined).length, 1);
});

test('Le libellé dit le nom, la Catégorie, la date et ce que la carte salue, sans décrire le dessin', () => {
  assert.equal(libelleCarteLigne(carte(), le), 'Carte de la ligne « Les volcans », Sciences : Leçon acquise le 2026-11-11, 3 Objectifs Retenus.');
  assert.equal(libelleCarteLigne(carte({ objectifs: 1 }), le), 'Carte de la ligne « Les volcans », Sciences : Leçon acquise le 2026-11-11, 1 Objectif Retenu.');
});

test('Les calques d\'une carte prête sont ceux de l\'agent, en tableau du fond vers le héros ; un fichier ancien se lit comme trois calques', () => {
  const nouveaux = ['<svg>1</svg>', '<svg>2</svg>', '<svg>3</svg>', '<svg>4</svg>', '<svg>h</svg>'];
  assert.deepEqual(calquesDeCarte(carte({ calques: nouveaux })), nouveaux);
  assert.deepEqual(calquesDeCarte(carte({ calques: nouveaux.slice(0, 3) })), nouveaux.slice(0, 3));
  assert.deepEqual(calquesDeCarte(carte()), ['<svg>1</svg>', '<svg>2</svg>', '<svg>h</svg>']); // ancien format { l1, l2, heros }
});

test('Une carte sans les trois calques échoue visiblement : le serveur les fournit toujours, scène générique comprise', () => {
  assert.throws(() => calquesDeCarte(carte({ etat: 'generique', calques: null })), /sans calques/);
  assert.throws(() => calquesDeCarte(carte({ calques: { l1: '<svg/>', l2: '', heros: '<svg/>' } })), /sans calques/);
  assert.throws(() => calquesDeCarte(carte({ calques: ['<svg/>', '<svg/>'] })), /sans calques/);
  assert.throws(() => calquesDeCarte(carte({ calques: Array(6).fill('<svg/>') })), /sans calques/);
});

test('Diorama : l\'ajout d\'une Saison 2 se pose juste devant le calque de fond le plus proche, sans agrandissement', () => {
  for (const n of [3, 4, 5]) {
    const proche = profondeursDuFond(n).at(-1);
    assert.deepEqual(profondeurDeLAjout(n), { k: proche.k + 1, e: 1 });
  }
});

test('Diorama : chaque calque du fond a une profondeur fixe selon sa place, du plus lointain au plus proche', () => {
  // De 3 à 5 calques : le héros (le dernier) sort du cadre ; il reste de 2 à 4 calques de fond.
  assert.deepEqual(profondeursDuFond(3), [{ k: -16, e: 1.14 }, { k: -4, e: 1.04 }]);
  assert.deepEqual(profondeursDuFond(4).map((p) => p.k), [-16, -10, -4]);
  assert.deepEqual(profondeursDuFond(5).map((p) => p.k), [-16, -12, -8, -4]);
  for (const n of [3, 4, 5]) {
    const fond = profondeursDuFond(n);
    assert.equal(fond.length, n - 1);
    assert.deepEqual(fond, [...fond].sort((a, b) => a.k - b.k), 'le plus lointain bouge le plus, en sens inverse');
    assert.deepEqual(fond, [...fond].sort((a, b) => b.e - a.e), 'le plus lointain est le plus agrandi');
  }
  assert.throws(() => profondeursDuFond(2), /3 à 5/);
  assert.throws(() => profondeursDuFond(6), /3 à 5/);
});

test('Le dos : cartouche de la Catégorie, nom, ce que la carte salue, date', () => {
  assert.deepEqual(dosCarteLigne(carte(), le), {
    cartouche: 'Sciences', nom: 'Les volcans',
    salue: 'Tous les Objectifs sont Retenus : la ligne est allée jusqu\'au terminus.',
    date: 'Acquise le 2026-11-11.',
  });
});
