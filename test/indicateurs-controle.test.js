// Indicateurs du ticket #261, à horloge fixée : visites d'accueil sans suite, Révisions avant les contrôles passés,
// bonne réponse écrite en premier dans les QCM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indicateurs } from '../lib/indicateurs.js';

const a = (jour, heure = 12) => new Date(2026, 9, jour, heure).getTime();
const iso = (...args) => new Date(a(...args)).toISOString();
const revision = (jour, juste) => ({ type: 'revision', date: iso(jour), lecon: 'l', juste });
const ouverture = (jour) => ({ type: 'ouverture', date: iso(jour), lecon: 'l' });
const accueil = (jour, heure = 12) => ({ type: 'accueil', date: iso(jour, heure) });
const terminee = (jour) => ({ type: 'revision-terminee', date: iso(jour) });

test('Visites sans suite : jours avec accueil, sans réponse, ni page ouverte, ni quiz ce jour-là', () => {
  const evenements = [accueil(2), accueil(2, 15), accueil(3), revision(3, true), accueil(4), ouverture(4), accueil(5), accueil(6), accueil(9)];
  const lecons = [{ id: 'l', scores: [{ date: iso(5), score: 80 }], questions: [] }];
  const { visitesSansSuite } = indicateurs(evenements, { maintenant: a(8), du: '2026-10-01', au: '2026-10-08', lecons });
  assert.deepEqual(visitesSansSuite, { joursAvecVisite: 5, sansSuite: 2, pourcentage: 40 });
});

test('Visites sans suite : un tour du prof ne compte pas comme réponse ni page ; une Prédiction compte', () => {
  const evenements = [accueil(2), { type: 'tour', date: iso(2) }, accueil(3), { type: 'prediction', date: iso(3) }];
  const { visitesSansSuite } = indicateurs(evenements, { maintenant: a(8), du: '2026-10-01', au: '2026-10-08', lecons: [] });
  assert.deepEqual(visitesSansSuite, { joursAvecVisite: 2, sansSuite: 1, pourcentage: 50 });
});

test('Révisions avant les contrôles passés : séries finies et jours de réponse de J-3 à J-1 ; contrôle à venir ou hors période écarté', () => {
  const lecons = [
    { id: 'c1', titre: 'Fractions', mode: 'revision', dateControle: '2026-10-10', scores: [], questions: [] },
    { id: 'c2', titre: 'Volcans', mode: 'revision', dateControle: '2026-10-20', scores: [], questions: [] },
    { id: 'c0', titre: 'Avant', mode: 'revision', dateControle: '2026-09-01', scores: [], questions: [] },
  ];
  const evenements = [terminee(6), terminee(7), revision(7, true), revision(8, false), terminee(9), terminee(10), revision(10, true)];
  const { revisionsAvantControles } = indicateurs(evenements, { maintenant: a(15), du: '2026-10-01', au: '2026-10-15', lecons });
  assert.deepEqual(revisionsAvantControles, [{ lecon: 'c1', titre: 'Fractions', dateControle: '2026-10-10', seriesTerminees: 2, joursAvecRevision: 2 }]);
});

test('Bonne réponse en premier : part des QCM répondus pour la première fois sur la période dont `bonne` vaut 0', () => {
  const q = (jour, contenu) => ({ contenu, journal: [{ date: iso(jour), juste: true, origine: 'quiz' }] });
  const lecons = [{ id: 'l', scores: [], questions: [
    q(2, { enonce: 'a', reponses: ['x', 'y'], bonne: 0 }),
    q(3, { enonce: 'b', reponses: ['x', 'y', 'z'], bonne: 0 }),
    q(3, { enonce: 'c', reponses: ['x', 'y', 'z'], bonne: 2 }),
    q(3, { type: 'ordre', enonce: 'd', elements: ['x', 'y'] }),
    q(20, { enonce: 'e', reponses: ['x', 'y'], bonne: 0 }),
  ] }];
  const { bonneEnPremier } = indicateurs([], { maintenant: a(8), du: '2026-10-01', au: '2026-10-08', lecons });
  assert.deepEqual(bonneEnPremier, { qcm: 3, enPremier: 2, pourcentage: 67 });
});
