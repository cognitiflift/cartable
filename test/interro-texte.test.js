import test from 'node:test';
import assert from 'node:assert/strict';
import { joursProposes, TEXTES_INTERRO } from '../public/interro-texte.js';

test('les jours proposés sont les 14 jours à venir, « demain » d’abord', () => {
  const jours = joursProposes('2026-12-11'); // vendredi
  assert.equal(jours.length, 14);
  assert.deepEqual(jours[0], { jour: '2026-12-12', libelle: 'demain' });
  assert.deepEqual(jours[1], { jour: '2026-12-13', libelle: 'dimanche 13' });
  assert.deepEqual(jours[13], { jour: '2026-12-25', libelle: 'vendredi 25' });
});

test('les jours passent le changement de mois et d’année', () => {
  const jours = joursProposes('2026-12-25');
  assert.equal(jours[6].jour, '2027-01-01');
  assert.equal(jours[6].libelle, 'vendredi 1');
});

test('les groupes du rattachement sont nommés dans l’ordre', () => {
  assert.deepEqual(Object.keys(TEXTES_INTERRO.groupes), ['meilleure', 'recentes', 'notions']);
});
