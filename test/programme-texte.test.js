import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBELLES_ETAT_ATTENDU, TEXTES_PROGRAMME, libelleEpingle, texteResume } from '../public/programme-texte.js';

test('résumé d’une matière : atteints sur le total, puis les Retenus au singulier ou au pluriel ; jamais de pourcentage', () => {
  assert.equal(texteResume({ total: 15, atteints: 4, retenus: 1 }), '4 sur 15 · 1 Retenu');
  assert.equal(texteResume({ total: 15, atteints: 4, retenus: 2 }), '4 sur 15 · 2 Retenus');
  assert.equal(texteResume({ total: 15, atteints: 0, retenus: 0 }), '0 sur 15');
  assert.doesNotMatch(texteResume({ total: 3, atteints: 3, retenus: 3 }), /%/);
});

test('épingles du parent : bouton avec emoji, nom accessible sans emoji qui dit l’attendu', () => {
  assert.equal(TEXTES_PROGRAMME.epingler, '📌 Épingler');
  assert.equal(TEXTES_PROGRAMME.retirerEpingle, 'Retirer l’épingle');
  assert.equal(libelleEpingle({ texte: 'Distinguer chaleur et température', epingle: false }), 'Épingler : Distinguer chaleur et température');
  assert.equal(libelleEpingle({ texte: 'Distinguer chaleur et température', epingle: true }), 'Retirer l’épingle : Distinguer chaleur et température');
});

test('état d’un attendu dit en mots', () => {
  assert.deepEqual(LIBELLES_ETAT_ATTENDU, { 'pas-commence': 'pas commencé', 'a-confirmer': 'à confirmer', atteint: 'atteint', retenu: 'Retenu' });
});
