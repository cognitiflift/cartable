// Créneaux d'origine du Point de la semaine (#268), en mots : « Mardi 5-6 », les 3 premiers puis « +n ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texteCreneau, creneauxCourts, creneauxLus } from '../public/point-semaine-ecran.js';

test('pour un lecteur d’écran : tous les créneaux, en toutes lettres', () => {
  assert.equal(creneauxLus([{ jour: 'mardi', periodes: [5, 6] }, { jour: 'jeudi', periodes: [1] }, { jour: 'lundi', periodes: [] }]),
    'mardi, périodes 5 et 6 ; jeudi, période 1 ; lundi');
});

test('un créneau en mots : le jour avec une majuscule, les Périodes qui se suivent en accolade', () => {
  assert.equal(texteCreneau({ jour: 'mardi', periodes: [5, 6] }), 'Mardi 5-6');
  assert.equal(texteCreneau({ jour: 'vendredi', periodes: [3] }), 'Vendredi 3');
  assert.equal(texteCreneau({ jour: 'lundi', periodes: [1, 2, 3, 7, 8] }), 'Lundi 1-3 et 7-8');
  assert.equal(texteCreneau({ jour: 'jeudi', periodes: [] }), 'Jeudi');
});

test('les créneaux d’une ligne : les 3 premiers puis « +n » ; aucun créneau, rien', () => {
  const c = [
    { jour: 'mardi', periodes: [5, 6] }, { jour: 'jeudi', periodes: [1, 2] }, { jour: 'vendredi', periodes: [3] }, { jour: 'vendredi', periodes: [7, 8] }];
  assert.equal(creneauxCourts(c), 'Mardi 5-6, Jeudi 1-2, Vendredi 3 +1');
  assert.equal(creneauxCourts(c.slice(0, 3)), 'Mardi 5-6, Jeudi 1-2, Vendredi 3');
  assert.equal(creneauxCourts([]), '');
  assert.equal(creneauxCourts(undefined), '');
});
