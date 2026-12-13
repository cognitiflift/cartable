import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBELLES_ETAT_ATTENDU, TEXTES_PROGRAMME, libelleEpingle, libelleProposition, sujetPoint, texteBilanParent, texteJour, texteResume, texteVuLe } from '../public/programme-texte.js';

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

test('vu en classe : le jour du Point dit en mots', () => {
  assert.equal(TEXTES_PROGRAMME.vuEnClasse, 'Vu en classe');
  assert.equal(texteVuLe('2026-11-23'), 'vu le lundi 23/11');
  assert.equal(texteVuLe('2026-12-04'), 'vu le vendredi 04/12');
});

test('Bilan dans la Vue parent : périmètre et résultat en mots, « en cours » tant que le quiz n’est pas fait, jamais de pourcentage', () => {
  assert.deepEqual(texteBilanParent({ perimetre: 'matiere', fait: true, aTravailler: 3, sur: 12 }), { portee: 'Matière', resultat: '3 attendus à travailler sur 12' });
  assert.deepEqual(texteBilanParent({ perimetre: 'theme', theme: 'Le vivant', fait: true, aTravailler: 1, sur: 4 }), { portee: 'Le vivant', resultat: '1 attendu à travailler sur 4' });
  assert.equal(texteBilanParent({ perimetre: 'epreuve', fait: true, aTravailler: 0, sur: 9 }).portee, 'Épreuve externe');
  assert.equal(texteBilanParent({ perimetre: 'epreuve', fait: true, aTravailler: 0, sur: 9 }).resultat, '0 attendu à travailler sur 9');
  assert.equal(texteBilanParent({ perimetre: 'matiere', fait: false, aTravailler: 0, sur: 9 }).resultat, 'en cours');
  assert.doesNotMatch(JSON.stringify(texteBilanParent({ perimetre: 'matiere', fait: true, aTravailler: 3, sur: 12 })), /%/);
});

test('sujet d’une Leçon « Faire le point » : jamais le mot « Bilan » côté Élève', () => {
  assert.equal(sujetPoint('Sciences'), 'Faire le point en Sciences');
  assert.equal(sujetPoint('Sciences', 'Le corps humain'), 'Faire le point : Le corps humain');
});

test('libellé de proposition et jour d’un Bilan : un seul format, les textes partagés', () => {
  assert.equal(libelleProposition(true, 'Sciences'), `${TEXTES_PROGRAMME.retirerProposition} : Sciences`);
  assert.equal(libelleProposition(false, 'Sciences'), `${TEXTES_PROGRAMME.proposerBilan} : Sciences`);
  assert.equal(texteVuLe('2026-11-23'), `vu le ${texteJour('2026-11-23')}`);
  assert.match(texteJour('2026-11-23'), /23\/11$/);
});
