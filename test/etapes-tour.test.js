import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerEtapesDuTour } from '../lib/etapes-tour.js';

test("l'étape passe de écrit à relit puis disparaît à la fin du tour", () => {
  const etapes = creerEtapesDuTour();
  assert.equal(etapes.de('ines'), null);
  const tour = etapes.commencer('ines');
  assert.equal(etapes.de('ines'), 'ecrit');
  tour.relit();
  assert.equal(etapes.de('ines'), 'relit');
  tour.fin();
  assert.equal(etapes.de('ines'), null);
});

test("un tour fini n'efface ni ne change l'étape d'un tour plus récent du même Élève", () => {
  const etapes = creerEtapesDuTour();
  const premier = etapes.commencer('ines');
  const second = etapes.commencer('ines');
  second.relit();
  premier.relit();
  premier.fin();
  assert.equal(etapes.de('ines'), 'relit');
  second.fin();
  assert.equal(etapes.de('ines'), null);
});
