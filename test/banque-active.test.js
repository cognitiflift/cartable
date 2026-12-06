import test from 'node:test';
import assert from 'node:assert/strict';
import { estActive, ajouterQuestionsDuPoint } from '../lib/banque.js';

test('estActive : une Question signalée n\'est pas active, les autres le sont', () => {
  assert.equal(estActive({ id: 1 }), true);
  assert.equal(estActive({ id: 2, signalement: { raison: 'fausse', auteur: 'parent', date: '2026-10-01' } }), false);
  assert.deepEqual([{ id: 1 }, { id: 2, signalement: { raison: 'x' } }].filter(estActive), [{ id: 1 }]);
  // Un schéma à trous signalé sort de la Banque active comme n'importe quelle Question.
  const schema = { id: 3, contenu: { type: 'schema', trous: ['a', 'b'], textes: ['x', 'y'], intrus: ['z'] } };
  assert.equal(estActive(schema), true);
  assert.equal(estActive({ ...schema, signalement: { raison: 'fausse' } }), false);
});

test('Question du Point : hors de la Banque active, entrée une seule fois, sans bonus, rétention en dernier, réserve pour la veille', () => {
  const q = (id, bonus) => ({ id, type: 'qcm', enonce: `Combien font ${id} ?`, reponses: ['a', 'b'], bonne: 0, ...(bonus && { bonus: true }) });
  const quiz = { objectifs: [], questions: [q('a'), q('b'), q('c'), q('d'), q('e'), q('x', true)] };
  const demande = { page: 'point-2026-W48.html', quiz, semaine: '2026-W48', categorie: 'Français', role: 'veille', nRetention: 1 };
  const banque = ajouterQuestionsDuPoint({}, demande);
  const marques = Object.values(banque).map((e) => [e.id, e.point.role, Boolean(e.point.reserve)]);
  assert.deepEqual(marques, [['a', 'veille', false], ['b', 'veille', false], ['c', 'veille', true], ['d', 'veille', true], ['e', 'retention', false]]);
  assert.ok(Object.values(banque).every((e) => estActive(e) === false && e.lienFigure === true && e.journal.length === 0));
  assert.deepEqual(ajouterQuestionsDuPoint(banque, demande), banque);
});
