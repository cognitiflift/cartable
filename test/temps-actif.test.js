import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tempsActifParJour, secondesParJour, regleObjectif, PAUSE_MAX_MS } from '../lib/temps-actif.js';

const a = (jour, h, min = 0, s = 0) => { const [an, mo, j] = jour.split('-').map(Number); return new Date(an, mo - 1, j, h, min, s).getTime(); };

test('Temps actif : la somme des écarts entre gestes, par jour local', () => {
  assert.deepEqual(tempsActifParJour([a('2026-11-28', 16, 0), a('2026-11-28', 16, 1), a('2026-11-28', 16, 2, 30)]), { '2026-11-28': 150 });
});

test('Temps actif : une pause de plus de 2 minutes sans geste ne compte pas', () => {
  assert.equal(PAUSE_MAX_MS, 120_000);
  // 120 s comptées, puis une pause de 121 s ignorée, puis 59 s
  const instants = [a('2026-11-28', 16, 0), a('2026-11-28', 16, 2), a('2026-11-28', 16, 4, 1), a('2026-11-28', 16, 5)];
  assert.deepEqual(tempsActifParJour(instants), { '2026-11-28': 179 });
});

test('Temps actif : un onglet laissé ouvert sans geste ne compte rien', () => {
  assert.deepEqual(tempsActifParJour([a('2026-11-28', 16, 0)]), {});
  assert.deepEqual(tempsActifParJour([a('2026-11-28', 16, 0), a('2026-11-28', 19, 0)]), {});
});

test('Temps actif : une séance à cheval sur minuit est partagée entre les deux jours', () => {
  assert.deepEqual(tempsActifParJour([a('2026-11-28', 23, 59), a('2026-11-29', 0, 1)]), { '2026-11-28': 60, '2026-11-29': 60 });
});

test('Temps actif : les gestes reçus dans le désordre ou en double sont remis en ordre', () => {
  assert.deepEqual(tempsActifParJour([a('2026-11-28', 16, 1), a('2026-11-28', 16, 0), a('2026-11-28', 16, 1), 'x', NaN]), { '2026-11-28': 60 });
});

test('Temps actif enregistré : les événements `temps-actif` s\'additionnent par jour', () => {
  const evenements = [
    { type: 'temps-actif', date: new Date(a('2026-11-28', 16)).toISOString(), jour: '2026-11-28', secondes: 300 },
    { type: 'temps-actif', date: new Date(a('2026-11-28', 18)).toISOString(), jour: '2026-11-28', secondes: 60 },
    { type: 'accueil', date: new Date(a('2026-11-28', 18)).toISOString() },
    { type: 'temps-actif', jour: 'n importe', secondes: 60 },
  ];
  assert.deepEqual(secondesParJour(evenements), { '2026-11-28': 360 });
});

test('Règle de l\'Objectif du jour : un Profil sans réglage reste en activité ; en minutes, 15 par défaut', () => {
  assert.deepEqual(regleObjectif({}), { mode: 'activite' });
  assert.deepEqual(regleObjectif(undefined), { mode: 'activite' });
  assert.deepEqual(regleObjectif({ objectifMode: 'minutes' }), { mode: 'minutes', minutes: 15 });
  assert.deepEqual(regleObjectif({ objectifMode: 'minutes', objectifMinutes: 20 }), { mode: 'minutes', minutes: 20 });
});
