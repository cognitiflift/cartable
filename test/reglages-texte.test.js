import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPES_REGLAGES, LIBELLES_EFFORT, libelleOption, libelleMesures } from '../public/reglages-texte.js';
import { EFFORTS } from '../lib/modele.js';

test('Réglages : « (conseillé) » sur l\'option conseillée seulement', () => {
  assert.equal(libelleOption('Opus', true), 'Opus (conseillé)');
  assert.equal(libelleOption('Sonnet', false), 'Sonnet');
});

test('Réglages : un libellé français par effort permis, deux groupes', () => {
  assert.deepEqual(EFFORTS.map((e) => LIBELLES_EFFORT[e]), ['faible', 'moyen', 'élevé']);
  assert.deepEqual(GROUPES_REGLAGES.map((g) => g.id), ['attend', 'arriere-plan']);
});

test('Réglages : la mesure d\'un appel, durée entière et coût à virgule ; sans tour, « pas encore de tour »', () => {
  assert.equal(libelleMesures({ tours: 3, dureeMedianeS: 48.4, coutMoyenUsd: 0.21 }), '48 s d\'habitude · 0,21 $ en moyenne');
  assert.equal(libelleMesures({ tours: 1, dureeMedianeS: null, coutMoyenUsd: 0.5 }), '0,50 $ en moyenne');
  assert.equal(libelleMesures(null), 'pas encore de tour');
  assert.equal(libelleMesures(undefined), 'pas encore de tour');
});
