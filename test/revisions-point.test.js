// Questions du Point dans la série de Révision du jour (#292, #294), sur des Leçons telles que lireLecon les renvoie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisionsDuJour, POINT_PAR_REVISION } from '../lib/revisions.js';

const MAINTENANT = new Date(2026, 10, 25, 10).getTime();
const iso = (jour, heure = 12) => new Date(2026, 10, jour, heure).toISOString();
const duPoint = (id, categorie, extra = {}) => ({ id, page: 'point.html', contenu: { enonce: id, reponses: ['a', 'b'], bonne: 0 }, journal: [], point: { semaine: '2026-W48', categorie, role: 'veille', date: iso(23), ...extra } });
const repondue = (q, jour) => ({ ...q, journal: [{ date: iso(jour), juste: true, origine: 'revision' }] });
const normale = (id) => ({ id, page: 'p.html', contenu: { enonce: id, reponses: ['a', 'b'], bonne: 0 }, journal: [{ date: iso(20), juste: true, origine: 'quiz' }], prochaineRevision: iso(24), rappel: 0.5 });
const lecon = (id, questions, extra = {}) => ({ id, titre: id, questions, ...extra });

test('les questions du Point viennent après les questions dues, 3 au plus, comptées dans les dues', () => {
  const lecons = [lecon('a', [normale('n1'), normale('n2')]), lecon('b', ['p1', 'p2', 'p3', 'p4'].map((id) => duPoint(id, 'Français')))];
  const { dues, questions } = revisionsDuJour(lecons, { maintenant: MAINTENANT });
  assert.equal(POINT_PAR_REVISION, 3);
  assert.deepEqual(questions.map((q) => q.id), ['n1', 'n2', 'p1', 'p2', 'p3']);
  assert.equal(dues, 6);
  assert.equal(questions.filter((q) => q.point).length, 3);
});

test('pas le jour de la confirmation, ni sans date, ni répondue, ni Leçon archivée', () => {
  const lecons = [
    lecon('a', [duPoint('meme-jour', 'Français', { date: iso(25, 8) }), duPoint('sans-date', 'Français', { date: undefined })]),
    lecon('b', [repondue(duPoint('repondue', 'Français'), 24)]),
    lecon('c', [duPoint('archivee', 'Français')], { archivee: iso(24) }),
  ];
  assert.deepEqual(revisionsDuJour(lecons, { maintenant: MAINTENANT }), { dues: 0, questions: [] });
});

test('les matières les moins récemment testées d’abord, jamais testée avant toutes', () => {
  const lecons = [
    lecon('a', [repondue(duPoint('t0', 'Sciences'), 24), duPoint('s1', 'Sciences'), duPoint('f1', 'Français')]),
    lecon('b', [repondue(duPoint('o0', 'Histoire'), 23), duPoint('h1', 'Histoire')]),
  ];
  assert.deepEqual(revisionsDuJour(lecons, { maintenant: MAINTENANT }).questions.map((q) => q.id), ['f1', 'h1', 's1']);
});

test('« continuer » ne ressert jamais le Point', () => {
  assert.deepEqual(revisionsDuJour([lecon('a', [duPoint('p1', 'Français')])], { maintenant: MAINTENANT, suite: true }).questions, []);
});
