import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  semaineDe, validerReperage, reponsesProposees, rattacher, confirmerPoint, pointAProposer, scoreDuPoint, pointsDe, consignePoint, consigneSondage,
} from '../lib/point-semaine.js';

test('Point avec veille (#250) : matière non soutenue sondée, questions de veille, rétention et reports notés', () => {
  const f = confirmerPoint(null, {
    semaine: '2026-W48', date: 'd', soutenir: ['Mathématiques'], sondees: ['Sciences'], reportees: ['FHGES'],
    retention: { Sciences: 'Les mélanges' },
    matieres: [
      { categorie: 'Mathématiques', notion: 'Fractions', etat: 'vu', lecon: 'm' },
      { categorie: 'Sciences', notion: 'États de la matière', etat: 'vu', lecon: 's' },
      { categorie: 'FHGES', notion: 'Cartes', etat: 'vu' },
    ],
  });
  const [m, s, h] = f.points[0].matieres;
  assert.equal(m.veille, undefined);
  assert.deepEqual(s, { categorie: 'Sciences', notion: 'États de la matière', questions: true, veille: true, lecon: 's', retention: 'Les mélanges' });
  assert.equal(h.questions, false);
  assert.deepEqual(f.points[0].reportees, ['FHGES']);
});

test('consigne du sondage : une question, deux de plus après une erreur, rétention, questions de veille sans le dire', () => {
  const c = consigneSondage({ categorie: 'Sciences', notion: 'États', nouvelle: false, retention: 'Les mélanges' });
  assert.match(c, /1 question/);
  assert.doesNotMatch(c, /2 questions de plus/);
  assert.match(c, /Les mélanges/);
  assert.match(c, /Banque de Questions/);
  assert.match(c, /Ne dis jamais/);
});

const CATS = ['Français', 'Mathématiques', 'Langue moderne', 'Sciences', 'Autre'];

test('semaine du lundi au dimanche (ISO), en heure locale', () => {
  assert.equal(semaineDe(new Date(2026, 10, 23, 8).getTime()), '2026-W48'); // lundi
  assert.equal(semaineDe(new Date(2026, 10, 29, 23).getTime()), '2026-W48'); // dimanche soir
  assert.equal(semaineDe(new Date(2026, 10, 30, 0, 1).getTime()), '2026-W49'); // lundi suivant
  assert.equal(semaineDe(new Date(2027, 0, 1, 12).getTime()), '2026-W53'); // vendredi 1er janvier 2027
});

test('repérage du journal : matière → notion, doute gardé, Catégorie hors liste en Autre, doublons écartés', () => {
  const r = validerReperage({ matieres: [
    { categorie: 'Mathématiques', notion: ' Les fractions ' },
    { categorie: 'Mathématiques', notion: 'les fractions' },
    { categorie: 'Langue moderne', notion: '', doute: 'Écriture illisible' },
    { categorie: 'Histoire', notion: 'Les Romains' },
    { categorie: 'Sciences' },
    'n’importe quoi',
  ] }, CATS);
  assert.deepEqual(r, { illisible: false, matieres: [
    { categorie: 'Mathématiques', notion: 'Les fractions' },
    { categorie: 'Langue moderne', notion: '', doute: 'Écriture illisible' },
    { categorie: 'Autre', notion: 'Les Romains' },
    { categorie: 'Sciences', notion: '', doute: 'Notion non lue' },
  ] });
});

test('journal illisible : rien n’est deviné', () => {
  assert.deepEqual(validerReperage({ illisible: true, matieres: [{ categorie: 'Sciences', notion: 'x' }] }, CATS), { illisible: true, matieres: [] });
  assert.deepEqual(validerReperage(null, CATS), { illisible: true, matieres: [] });
});

test('sans photo : Réponses proposées tirées des attendus du niveau, matière par matière', () => {
  const listes = { 'Secondaire 1': { Mathématiques: { attendus: [{ texte: 'Fractions' }, { texte: 'Nombres décimaux' }] } } };
  assert.deepEqual(reponsesProposees(listes, 'Secondaire 1', ['Mathématiques', 'Sciences']), [
    { categorie: 'Mathématiques', notions: ['Fractions', 'Nombres décimaux'] },
    { categorie: 'Sciences', notions: [] },
  ]);
});

const lecons = [
  { id: 'fractions', titre: 'Les fractions', sujet: 'fractions', categorie: 'Mathématiques' },
  { id: 'fractions-2', titre: 'Fractions égales', sujet: 'fractions équivalentes', categorie: 'Mathématiques' },
  { id: 'present', titre: 'Le présent en néerlandais', sujet: 'présent néerlandais', categorie: 'Langue moderne' },
  { id: 'fhges', titre: 'Lire une carte', sujet: 'Lire une carte', categorie: 'Autre', point: { categorie: 'FHGES' } },
  { id: 'rangee', titre: 'Les volcans', categorie: 'Sciences', archivee: '2026-01-01' },
];

test('rattachement : chapitre en cours → Leçon existante de la même Catégorie', () => {
  assert.deepEqual(rattacher({ categorie: 'Langue moderne', notion: 'Présent (néerlandais)' }, lecons), { statut: 'existante', lecon: 'present' });
});

test('rattachement : une Leçon ouverte par un Point garde la matière de la grille (FHGES), même rangée en « Autre »', () => {
  assert.deepEqual(rattacher({ categorie: 'FHGES', notion: 'Lire une carte (suite)' }, lecons), { statut: 'existante', lecon: 'fhges' });
  assert.deepEqual(rattacher({ categorie: 'Autre', notion: 'Lire une carte' }, lecons), { statut: 'nouvelle' });
});

test('rattachement : notion nouvelle → nouvelle Leçon, jamais une Leçon d’une autre matière ni une Leçon archivée', () => {
  assert.deepEqual(rattacher({ categorie: 'Mathématiques', notion: 'Le présent' }, lecons), { statut: 'nouvelle' });
  assert.deepEqual(rattacher({ categorie: 'Sciences', notion: 'Les volcans' }, lecons), { statut: 'nouvelle' });
});

test('rattachement : notion ambiguë entre deux Leçons → on demande à l’Élève', () => {
  assert.deepEqual(rattacher({ categorie: 'Mathématiques', notion: 'Fractions' }, lecons), { statut: 'doute', lecons: ['fractions', 'fractions-2'] });
});

test('Point confirmé : enregistré par semaine et par matière ; questions seulement pour les Matières à soutenir', () => {
  const f = confirmerPoint(null, {
    semaine: '2026-W48', date: '2026-11-25T16:00:00.000Z', soutenir: ['Mathématiques'],
    matieres: [
      { categorie: 'Mathématiques', notion: 'Fractions', etat: 'vu', lecon: 'fractions' },
      { categorie: 'Français', notion: 'Le COD', etat: 'vu' },
      { categorie: 'Sciences', etat: 'rien' },
    ],
  });
  assert.deepEqual(pointsDe(f), [{ semaine: '2026-W48', date: '2026-11-25T16:00:00.000Z', matieres: [
    { categorie: 'Mathématiques', notion: 'Fractions', questions: true, lecon: 'fractions' },
    { categorie: 'Français', notion: 'Le COD', questions: false },
    { categorie: 'Sciences', notion: null, questions: false },
  ] }]);
  assert.equal(pointAProposer(f, '2026-W48'), false);
  assert.equal(pointAProposer(f, '2026-W49'), true, 'un Point manqué reste proposé la semaine suivante, sans retard');
  assert.equal(pointAProposer(null, '2026-W48'), true);
});

test('Point refait la même semaine : il remplace le précédent', () => {
  const avant = confirmerPoint(null, { semaine: '2026-W48', date: 'a', soutenir: [], matieres: [{ categorie: 'Français', notion: 'x', etat: 'vu' }] });
  const apres = confirmerPoint(avant, { semaine: '2026-W48', date: 'b', soutenir: [], matieres: [{ categorie: 'Français', notion: 'y', etat: 'vu' }] });
  assert.deepEqual(pointsDe(apres).map((p) => p.matieres[0].notion), ['y']);
});

test('score du Point : le premier quiz de la Leçon liée fait après le Point, hors Pré-test, et ses questions ratées', () => {
  const entree = { categorie: 'Mathématiques', notion: 'Fractions', questions: true, lecon: 'fractions' };
  const lecon = { scores: [
    { date: '2026-11-20T10:00:00.000Z', score: 100 },
    { date: '2026-11-25T16:05:00.000Z', score: 50, pretest: true },
    { date: '2026-11-25T16:10:00.000Z', score: 50, questions: [{ id: 'q1', juste: true }, { id: 'q2', juste: false }, { id: 'q3', juste: false }, { id: 'b', juste: false, bonus: true }] },
  ] };
  assert.deepEqual(scoreDuPoint(entree, '2026-11-25T16:00:00.000Z', lecon), { score: 50, ratees: 2 });
  assert.equal(scoreDuPoint(entree, '2026-11-26T00:00:00.000Z', lecon), null);
  assert.equal(scoreDuPoint({ ...entree, questions: false }, '2026-11-25T16:00:00.000Z', lecon), null);
});

test('consigne du Point : 3 ou 4 questions sur la notion, et une Leçon nouvelle rangée dans la Catégorie de la matière', () => {
  const nouvelle = consignePoint({ categorie: 'Mathématiques', notion: 'Fractions', nouvelle: true });
  assert.match(nouvelle, /3 ou 4 questions/);
  assert.match(nouvelle, /« Mathématiques »/);
  assert.match(nouvelle, /Fractions/);
  assert.doesNotMatch(consignePoint({ categorie: 'Mathématiques', notion: 'Fractions', nouvelle: false }), /lesson\.json/);
});
