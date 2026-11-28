import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libelleObjectif, libelleReparation, ANNONCE_OBJECTIF, MINUTES_PROPOSEES, MINUTES_DEFAUT } from '../public/objectif-texte.js';
import { PHRASE_OBJECTIF } from '../lib/retour.js';
import { MINUTES_PROPOSEES as MINUTES_SERVEUR, MINUTES_DEFAUT as DEFAUT_SERVEUR } from '../lib/temps-actif.js';

test('Objectif du jour (#243) : le bandeau dit ce qui reste, en activité comme en minutes', () => {
  assert.equal(libelleObjectif({ mode: 'activite', revisions: 2, revisionsVisees: 5, pages: 0, pagesVisees: 1, atteint: false }), 'Objectif du jour : 2/5 révisions ou 1 page');
  assert.equal(libelleObjectif({ mode: 'minutes', minutes: 7, minutesVisees: 15, atteint: false }), 'Objectif du jour : 7/15 minutes de travail');
  assert.equal(libelleObjectif({ mode: 'minutes', minutes: 20, minutesVisees: 15, atteint: true }), 'Objectif du jour atteint');
});

test('Réparation (#243) : deux fois l\'objectif, dans le mode choisi', () => {
  assert.match(libelleReparation({ revisions: 3, revisionsVisees: 10, pages: 0, pagesVisees: 2 }), /\(3\/10 révisions ou 0\/2 pages\)/);
  assert.match(libelleReparation({ revisions: 0, revisionsVisees: 10, pages: 0, pagesVisees: 2, minutes: 4, minutesVisees: 30 }), /\(4\/30 minutes de travail\)/);
});

test('Objectif du jour : l\'écran et le serveur disent la même annonce et proposent les mêmes durées', () => {
  assert.equal(ANNONCE_OBJECTIF, PHRASE_OBJECTIF);
  assert.deepEqual(MINUTES_PROPOSEES, MINUTES_SERVEUR);
  assert.equal(MINUTES_DEFAUT, DEFAUT_SERVEUR);
});
