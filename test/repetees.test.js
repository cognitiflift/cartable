import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questionsRepetees } from '../lib/repetees.js';

const page = (quiz) => `<p>x</p><script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`;
const qcm = (id, enonce) => ({ id, enonce, reponses: ['a', 'b', 'c'], bonne: 0, explication: 'e' });
const banque = {
  '0002-a.html#q1': { id: 'q1', page: '0002-a.html', contenu: { enonce: 'Où sont gardés les fichiers quand on éteint ?', reponses: ['a', 'b'], bonne: 0 } },
  '0002-a.html#c1': { id: 'c1', page: '0002-a.html', contenu: { type: 'classer', enonce: 'Range ces composants', categories: [{ nom: 'Mémoire', elements: ['RAM', 'SSD'] }, { nom: 'Autre', elements: ['Clé USB', 'Alimentation'] }] } },
};

test('un énoncé identique une fois normalisé (casse, espaces, ponctuation) est relevé avec sa Question d\'origine', () => {
  const html = page({ objectifs: [1], questions: [qcm('n1', '  où SONT gardés les fichiers, quand on éteint  '), qcm('n2', 'Autre chose ?')] });
  assert.deepEqual(questionsRepetees(html, banque), [{ id: 'n1', origine: { page: '0002-a.html', id: 'q1', enonce: 'Où sont gardés les fichiers quand on éteint ?' } }]);
});

test('classer avec le même ensemble d\'éléments, même autrement rangés et autrement formulés, est relevé', () => {
  const html = page({ objectifs: [1], questions: [{ id: 'c9', type: 'classer', enonce: 'Trie ces pièces', explication: 'e', categories: [{ nom: 'Garde', elements: ['ssd', 'Clé USB'] }, { nom: 'Oublie', elements: ['RAM', 'alimentation'] }] }] });
  assert.deepEqual(questionsRepetees(html, banque).map((r) => [r.id, r.origine.id]), [['c9', 'c1']]);
});

test('des éléments voisins mais différents ne sont pas une répétition (pas de similarité floue)', () => {
  const html = page({ objectifs: [1], questions: [{ id: 'c9', type: 'classer', enonce: 'Trie', explication: 'e', categories: [{ nom: 'A', elements: ['RAM', 'SSD'] }, { nom: 'B', elements: ['Clé USB', 'Carte mère'] }] }, qcm('n1', 'Où sont gardés les fichiers quand on rallume ?')] });
  assert.deepEqual(questionsRepetees(html, banque), []);
});

test('le Pré-test n\'est pas relevé, ni la même question de la même page réécrite', () => {
  assert.deepEqual(questionsRepetees(page({ objectifs: [1], pretest: true, questions: [qcm('n1', 'Où sont gardés les fichiers quand on éteint ?')] }), banque), []);
  assert.deepEqual(questionsRepetees(page({ objectifs: [1], questions: [qcm('q1', 'Où sont gardés les fichiers quand on éteint ?')] }), banque, '0002-a.html'), []);
});
