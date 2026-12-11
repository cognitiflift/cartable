import test from 'node:test';
import assert from 'node:assert/strict';
import { decisionDeRecalage } from '../lib/recaler-objectifs.js';

const objectifs = [
  { numero: 1, texte: 'Les fractions', atteint: true },
  { numero: 2, texte: 'Les angles', atteint: false },
  { numero: 3, texte: 'Les aires', atteint: false, aConfirmer: true },
  { numero: 4, texte: 'Les volumes', atteint: false },
];

test('retire les Objectifs non atteints, ajoute les textes neufs, garde le reste', () => {
  const d = decisionDeRecalage(objectifs, { garder: [1], retirer: [2, 4], ajouter: ['  Les durées '] });
  assert.deepEqual(d, { retirer: [2, 4], ajouter: ['Les durées'], refuses: [] });
});

test('le retrait d\'un Objectif atteint ou à confirmer est refusé, les autres passent', () => {
  const d = decisionDeRecalage(objectifs, { retirer: [1, 3, 2] });
  assert.deepEqual(d.retirer, [2]);
  assert.deepEqual(d.refuses.map((r) => r.numero), [1, 3]);
});

test('une réponse mal formée ne change rien', () => {
  for (const brut of [null, 'oui', [], { retirer: 'tout' }, { retirer: [1.5] }, { ajouter: [3] }, { retirer: [2], ajouter: 'x' }]) {
    assert.equal(decisionDeRecalage(objectifs, brut), null, JSON.stringify(brut));
  }
});

test('numéros inconnus, doublons et textes déjà présents sont écartés ; la liste ne devient pas vide', () => {
  assert.deepEqual(decisionDeRecalage(objectifs, { retirer: [9, 2, 2], ajouter: ['les ANGLES', 'Les durées', 'Les durées', ''] }),
    { retirer: [2], ajouter: ['Les durées'], refuses: [] });
  const seuls = [{ numero: 1, texte: 'A', atteint: false }];
  assert.deepEqual(decisionDeRecalage(seuls, { retirer: [1] }), { retirer: [], ajouter: [], refuses: [] });
  assert.deepEqual(decisionDeRecalage(seuls, { retirer: [1], ajouter: ['B'] }), { retirer: [1], ajouter: ['B'], refuses: [] });
});
