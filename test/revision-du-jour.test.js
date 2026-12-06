import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joursDeRevisionTerminee } from '../lib/revision-du-jour.js';
import { revisionsDuJour } from '../lib/revisions.js';

// Dates en heure locale : les jours de l'Élève sont ceux de sa machine (voir lib/jour.js).
const iso = (jour, heure = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, heure).toISOString(); };

// Une Leçon telle que lireLecon la renvoie, réduite au journal de ses Questions.
const lecon = ({ revisions = [], quiz = [] } = {}) => ({
  questions: [{ journal: [
    ...quiz.map((jour) => ({ date: iso(jour), juste: true, origine: 'quiz' })),
    ...revisions.map((jour) => ({ date: iso(jour), juste: false, origine: 'revision' })),
  ] }],
});
// Un « maintenant » bien après les jours des exemples.
const APRES = Date.parse(iso('2026-11-01'));
const terminee = (jour, heure) => ({ type: 'revision-terminee', date: iso(jour, heure) });

test('Révision du jour menée jusqu\'au bout : historique sans événement, chaque jour avec une réponse de Révision du jour compte, une fois', () => {
  const lecons = [
    lecon({ revisions: ['2026-10-13', '2026-10-12', '2026-10-12'], quiz: ['2026-10-14'] }),
    lecon({ revisions: ['2026-10-13'] }),
  ];
  assert.deepEqual(joursDeRevisionTerminee(lecons, [], APRES), ['2026-10-12', '2026-10-13']);
});

test('Révision du jour menée jusqu\'au bout : depuis le premier événement, seuls les jours avec un événement comptent', () => {
  const lecons = [lecon({ revisions: ['2026-10-10', '2026-10-12', '2026-10-13', '2026-10-15'] })];
  const evenements = [
    { type: 'revision', date: iso('2026-10-12'), lecon: 'x', juste: true },
    terminee('2026-10-12', 18), terminee('2026-10-14'), terminee('2026-10-14', 15), terminee('2026-10-15'),
  ];
  // Le 10 : avant le premier événement, une réponse suffit ; le 13 : série abandonnée, rien.
  assert.deepEqual(joursDeRevisionTerminee(lecons, evenements, APRES), ['2026-10-10', '2026-10-12', '2026-10-14', '2026-10-15']);
});

test('Révision du jour menée jusqu\'au bout : dates illisibles écartées, rien sans Leçon ni événement', () => {
  assert.deepEqual(joursDeRevisionTerminee([], [], APRES), []);
  assert.deepEqual(joursDeRevisionTerminee([{ questions: [{ journal: [{ date: 'n/a', origine: 'revision' }] }] }], [{ type: 'revision-terminee', date: 'n/a' }], APRES), []);
});

test('Révision du jour menée jusqu\'au bout : aujourd\'hui ne compte que par l\'événement, jamais par la règle du passé', () => {
  const lecons = [lecon({ revisions: ['2026-10-12', '2026-10-16'] })];
  const maintenant = Date.parse(iso('2026-10-16', 15));
  // Série du jour commencée, pas finie, sans aucun événement : le 16 ne compte pas encore.
  assert.deepEqual(joursDeRevisionTerminee(lecons, [], maintenant), ['2026-10-12']);
  // Une fois menée jusqu'au bout : le 16 compte, par l'événement.
  assert.deepEqual(joursDeRevisionTerminee(lecons, [terminee('2026-10-16', 15)], maintenant), ['2026-10-12', '2026-10-16']);
});

test('Leçon archivée (#203) : ses Questions ne sont ni servies ni comptées dans les Questions dues, celles des autres Leçons le sont', () => {
  const question = (id) => ({ page: '0001.html', id, enonce: 'Q', reponses: ['a', 'b'], bonne: 0, journal: [], prochaineRevision: iso('2026-10-30'), rappel: 0.5, variantes: [], contenu: { enonce: 'Q', reponses: ['a', 'b'], bonne: 0 } });
  const lecons = [
    { id: 'a', titre: 'A', archivee: '2026-10-20T10:00:00.000Z', questions: [question('q1'), question('q2')] },
    { id: 'b', titre: 'B', archivee: null, questions: [question('q3')] },
  ];
  const { dues, questions } = revisionsDuJour(lecons, { maintenant: APRES });
  assert.equal(dues, 1);
  assert.deepEqual(questions.map((q) => q.lecon), ['b']);
});

test('Série de Révision du jour : les questions du Point passent après les questions dues, dans la place qui reste', () => {
  const MAINTENANT = Date.parse(iso('2026-11-10'));
  const due = (id) => ({ id, page: 'p.html', journal: [{ date: iso('2026-11-01'), juste: true, origine: 'quiz' }], prochaineRevision: iso('2026-11-09') });
  const dePoint = (id) => ({ id, page: 'point-2026-W45.html', journal: [], point: { semaine: '2026-W45', categorie: 'Français', role: 'veille', date: iso('2026-11-02') } });
  const pour = (nDues) => revisionsDuJour([{ id: 'l1', titre: 'L', questions: [...Array.from({ length: nDues }, (_, i) => due(`d${i}`)), ...['a', 'b', 'c', 'd'].map(dePoint)] }], { maintenant: MAINTENANT });
  assert.deepEqual(pour(10).questions.filter((q) => q.point), [], 'dix questions dues remplissent la série');
  const huit = pour(8).questions;
  assert.deepEqual([huit.length, huit.filter((q) => q.point).length], [10, 2], 'le Point prend la place qui reste');
  assert.deepEqual(huit.slice(0, 8).map((q) => q.point ?? false), Array(8).fill(false), 'les dues d\'abord');
  assert.equal(pour(0).questions.length, 3, 'sans question due, 3 du Point au plus');
});
