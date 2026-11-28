import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erreursDuQuiz } from '../lib/controle-quiz.js';

const script = (json) => `<script type="application/json" id="cartable-quiz">${json}</script>`;
const page = (quiz, avant = '') => `${avant}<p>x</p>${script(JSON.stringify(quiz))}`;
const qcm = (id, champs = {}) => ({ id, enonce: `Question ${id}`, reponses: ['a', 'b', 'c'], bonne: 1, explication: 'e', ...champs });

test('une page correcte, ou sans quiz, ne produit aucune erreur', () => {
  const figure = '<figure class="kit-figure" id="frise"><figcaption>Frise</figcaption></figure>';
  assert.deepEqual(erreursDuQuiz(page({ objectifs: [1], questions: [qcm('q1', { figure: 'frise' })] }, figure)), []);
  assert.deepEqual(erreursDuQuiz('<p>Sans quiz</p>'), []);
});

test('un quiz au JSON illisible est relevé', () => {
  assert.deepEqual(erreursDuQuiz(`<p>x</p>${script('{ "questions": [ { "id": "q1", }')}`), [{ raison: 'illisible' }]);
});

test('une bonne réponse hors des réponses est relevée', () => {
  const html = page({ objectifs: [1], questions: [qcm('q1', { bonne: 3 }), qcm('q2', { bonne: -1 }), qcm('q3', { bonne: '1' })] });
  assert.deepEqual(erreursDuQuiz(html), [
    { id: 'q1', raison: 'bonne-hors-reponses' }, { id: 'q2', raison: 'bonne-hors-reponses' }, { id: 'q3', raison: 'bonne-hors-reponses' }]);
});

test('une liste d\'un seul index en « bonne » est relevée comme liste, pas hors des réponses', () => {
  const html = page({ objectifs: [1], questions: [qcm('q1', { bonne: [1] }), qcm('q2', { bonne: [] })] });
  assert.deepEqual(erreursDuQuiz(html), [{ id: 'q1', raison: 'bonne-en-liste' }, { id: 'q2', raison: 'bonne-en-liste' }]);
});

test('plusieurs bonnes réponses dans un QCM sont relevées : liste d\'index, ou bonne réponse écrite deux fois', () => {
  const html = page({ objectifs: [1], questions: [qcm('q1', { bonne: [0, 2] }), qcm('q2', { reponses: ['Paris', 'Lyon', 'paris'], bonne: 0 })] });
  assert.deepEqual(erreursDuQuiz(html), [{ id: 'q1', raison: 'plusieurs-bonnes' }, { id: 'q2', raison: 'plusieurs-bonnes' }]);
});

test('une figure citée par une question mais absente de la page est relevée', () => {
  assert.deepEqual(erreursDuQuiz(page({ objectifs: [1], questions: [qcm('q1', { figure: 'carte' })] })), [{ id: 'q1', raison: 'figure-absente', figure: 'carte' }]);
});
