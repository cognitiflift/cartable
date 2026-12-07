// Le coup d'envoi d'une carte de ligne (#305), sans DOM : la partition des stations et les notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { etapesCoupDEnvoi, PAS_STATION } from '../public/coup-d-envoi.js';
import { demiTonsStation, demiTonsAccord } from '../public/carillon.js';

test('Une station par Objectif, chacune environ 0,4 s après la précédente, puis le terminus', () => {
  const { stations, terminus } = etapesCoupDEnvoi({ objectifs: 3, intitules: ['Les volcans', 'Les séismes', 'La lave'] });
  assert.equal(PAS_STATION, 400);
  assert.deepEqual(stations.map((s) => s.intitule), ['Les volcans', 'Les séismes', 'La lave']);
  assert.deepEqual(stations.map((s) => s.debut), [0, 400, 800]);
  assert.equal(terminus.debut, 1200);
});

test('Sans intitulé de la Version active, la station garde le nom de l\'Objectif', () => {
  const { stations } = etapesCoupDEnvoi({ objectifs: 2, intitules: ['Les volcans'] });
  assert.deepEqual(stations.map((s) => s.intitule), ['Les volcans', 'Objectif 2']);
  assert.equal(etapesCoupDEnvoi({ objectifs: 1 }).stations[0].intitule, 'Objectif 1');
});

test('Chaque station a sa note, qui monte dans la gamme ; l\'accord final est une triade du do', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(demiTonsStation), [0, 2, 4, 7, 9, 12, 14]);
  assert.ok(demiTonsStation(9) > demiTonsStation(8));
  assert.deepEqual(demiTonsAccord(), [0, 4, 7, 12]);
});
