import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPES_REGLAGES, LIBELLES_EFFORT, libelleOption } from '../public/reglages-texte.js';
import { EFFORTS } from '../lib/modele.js';

test('Réglages : « (conseillé) » sur l\'option conseillée seulement', () => {
  assert.equal(libelleOption('Opus', true), 'Opus (conseillé)');
  assert.equal(libelleOption('Sonnet', false), 'Sonnet');
});

test('Réglages : un libellé français par effort permis, deux groupes', () => {
  assert.deepEqual(EFFORTS.map((e) => LIBELLES_EFFORT[e]), ['faible', 'moyen', 'élevé']);
  assert.deepEqual(GROUPES_REGLAGES.map((g) => g.id), ['attend', 'arriere-plan']);
});
