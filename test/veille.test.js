// Veille des matières non soutenues (#250, lib/veille.js) : alertes sur des historiques fictifs, sondage du Point,
// rétention à tour de rôle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertesVeille, planSondage, matieresRetention, questionsDeSondage,
  FENETRE_SEMAINES, REPONSES_MIN, REUSSITE_MIN, LACUNE_ERREURS_MIN, LACUNE_REUSSITE_MAX, ENCARTS_MAX, SUGGESTION_SEMAINES } from '../lib/veille.js';
import { estLacune, encartsDeLAccueil, issueDeSuggestion } from '../lib/suggestions.js';
import { POINT_MINUTES_MAX } from '../lib/point-semaine.js';

const MAINTENANT = Date.parse('2026-11-28T12:00:00Z');
const quiz = (date, justes, fausses) => ({ date, score: 0, questions: [...Array(justes).fill({ juste: true }), ...Array(fausses).fill({ juste: false })] });
const lecon = (id, categorie, scores, extra = {}) => ({ id, titre: id, categorie, scores, questions: [], ...extra });

test('seuils nommés : 3 semaines, 6 réponses, 60 %, 2 questions de veille, Point sous 10 min', () => {
  assert.deepEqual([FENETRE_SEMAINES, REPONSES_MIN, REUSSITE_MIN, POINT_MINUTES_MAX], [3, 6, 0.6, 10]);
});

test('Matière à surveiller : 4/9 sur 3 semaines, raison en clair avec la notion la plus ratée', () => {
  const lecons = [lecon('Les états de la matière', 'Sciences', [quiz('2026-11-20T10:00:00Z', 1, 4)]), lecon('Le vivant', 'Sciences', [quiz('2026-11-25T10:00:00Z', 3, 1)])];
  const { matieres } = alertesVeille({ lecons, soutenir: [], maintenant: MAINTENANT });
  assert.equal(matieres.length, 1);
  assert.equal(matieres[0].categorie, 'Sciences');
  assert.equal(matieres[0].raison, 'Sciences : 4/9 sur 3 semaines, surtout « Les états de la matière »');
});

test('juste au seuil (6 réponses, 60 %) : pas d’alerte ; sous le seuil : alerte', () => {
  assert.equal(alertesVeille({ lecons: [lecon('a', 'Français', [quiz('2026-11-25T10:00:00Z', 4, 2)])], maintenant: MAINTENANT }).matieres.length, 0);
  assert.equal(alertesVeille({ lecons: [lecon('a', 'Français', [quiz('2026-11-25T10:00:00Z', 3, 3)])], maintenant: MAINTENANT }).matieres.length, 1);
});

test('trop peu de réponses (5) ou trop anciennes : pas d’alerte', () => {
  assert.equal(alertesVeille({ lecons: [lecon('a', 'Français', [quiz('2026-11-25T10:00:00Z', 0, 5)])], maintenant: MAINTENANT }).matieres.length, 0);
  assert.equal(alertesVeille({ lecons: [lecon('a', 'Français', [quiz('2026-10-25T10:00:00Z', 0, 9)])], maintenant: MAINTENANT }).matieres.length, 0);
});

test('toutes sources : Pré-test et bonus exclus, Révisions du jour comptées', () => {
  const l = lecon('a', 'FHGES', [{ ...quiz('2026-11-25T10:00:00Z', 0, 6), pretest: true }, quiz('2026-11-25T11:00:00Z', 1, 2)],
    { questions: [{ journal: [{ date: '2026-11-26T10:00:00Z', juste: false, origine: 'revision' }, { date: '2026-11-26T10:01:00Z', juste: false, origine: 'revision' }, { date: '2026-11-26T10:02:00Z', juste: true, origine: 'revision' }] }] });
  l.scores[1].questions.push({ juste: false, bonus: true });
  assert.equal(alertesVeille({ lecons: [l], maintenant: MAINTENANT }).matieres[0].raison, 'FHGES : 2/6 sur 3 semaines, surtout « a »');
});

test('Matière à soutenir : pas de Matière à surveiller, mais Chapitre en difficulté par Leçon', () => {
  const lecons = [lecon('Fractions', 'Mathématiques', [quiz('2026-11-25T10:00:00Z', 2, 4)]), lecon('Décimaux', 'Mathématiques', [quiz('2026-11-25T10:00:00Z', 5, 1)])];
  const r = alertesVeille({ lecons, soutenir: ['Mathématiques'], maintenant: MAINTENANT });
  assert.equal(r.matieres.length, 0);
  assert.deepEqual(r.chapitres.map((c) => [c.lecon, c.raison]), [['Fractions', 'Fractions : 2/6 sur 3 semaines']]);
});

test('Ignorer masque jusqu’à une nouvelle erreur après la date d’ignorance', () => {
  const lecons = [lecon('a', 'Français', [quiz('2026-11-25T10:00:00Z', 3, 3)])];
  const ignorees = { 'matiere:Français': '2026-11-26T00:00:00Z' };
  assert.equal(alertesVeille({ lecons, ignorees, maintenant: MAINTENANT }).matieres.length, 0);
  lecons[0].scores.push(quiz('2026-11-27T10:00:00Z', 0, 1));
  assert.equal(alertesVeille({ lecons, ignorees, maintenant: MAINTENANT }).matieres.length, 1);
});

test('sondage : une question, deux de plus après une erreur', () => {
  assert.equal(questionsDeSondage([]), 1);
  assert.equal(questionsDeSondage([true]), 0);
  assert.equal(questionsDeSondage([false]), 2);
  assert.equal(questionsDeSondage([false, true, false]), 0);
});

test('plan du Point sous 10 minutes : les moins récemment sondées d’abord, les autres reportées', () => {
  const nonSoutenues = ['A', 'B', 'C', 'D', 'E', 'F'];
  const derniers = { A: '2026-W47', B: '2026-W40', C: '2026-W45' };
  // 2 min fixes + 1 soutenue (4 q × 0,5) + 1 rétention (0,5) = 4,5 ; reste 5,5 → 3 matières à 1,5 min (3 q au pire).
  const { sondees, reportees } = planSondage({ nonSoutenues, soutenues: 1, derniers, retention: 1 });
  assert.deepEqual(sondees, ['D', 'E', 'F']);
  assert.deepEqual(reportees, ['B', 'C', 'A']);
});

test('« c’était dur » : sondée en premier la semaine suivante', () => {
  const { sondees } = planSondage({ nonSoutenues: ['A', 'B', 'C', 'D', 'E'], soutenues: 3, derniers: { A: '2026-W40' }, dur: ['E'] });
  assert.equal(sondees[0], 'E');
});

test('rétention : une ou deux matières à tour de rôle, chacune environ une semaine sur deux', () => {
  assert.deepEqual(matieresRetention(['A', 'B', 'C', 'D'], '2026-W48'), ['A', 'B']);
  assert.deepEqual(matieresRetention(['A', 'B', 'C', 'D'], '2026-W49'), ['C', 'D']);
  assert.deepEqual(matieresRetention(['A', 'B', 'C'], '2026-W49'), ['C']);
  assert.deepEqual(matieresRetention([], '2026-W49'), []);
});


test('Lacune (#297) : au moins 2 erreurs et moins de 60 % ; 1 erreur, ou 60 % pile, non ; seuils nommés', () => {
  assert.deepEqual([LACUNE_ERREURS_MIN, LACUNE_REUSSITE_MAX, ENCARTS_MAX, SUGGESTION_SEMAINES], [2, 0.6, 2, 2]);
  assert.equal(estLacune({ justes: 2, repondues: 4 }), true);
  assert.equal(estLacune({ justes: 3, repondues: 4 }), false, '1 erreur');
  assert.equal(estLacune({ justes: 3, repondues: 5 }), false, '60 % pile');
  assert.equal(estLacune({ justes: 0, repondues: 0 }), false);
});

test('Leçon suggérée (#297) : active, suivie par une page terminée, expirée au bout de 2 semaines ; 2 encarts au plus', () => {
  const sug = (cle, date) => ({ cle, semaine: '2026-W48', categorie: 'Français', notion: cle, lecon: cle, date });
  const lecons = ['a', 'b', 'c'].map((id) => ({ id, scores: [] }));
  const maintenant = Date.parse('2026-12-01T10:00:00Z');
  const suggestions = [sug('a', '2026-11-24T10:00:00Z'), sug('b', '2026-11-26T10:00:00Z'), sug('c', '2026-11-25T10:00:00Z')];
  assert.deepEqual(encartsDeLAccueil(suggestions, lecons, maintenant).map((s) => s.lecon), ['b', 'c'], 'les plus récentes, 2 au plus');
  assert.equal(issueDeSuggestion(suggestions[0], lecons[0], Date.parse('2026-12-08T10:00:00Z')), 'expiree');
  assert.equal(issueDeSuggestion(suggestions[0], lecons[0], Date.parse('2026-12-08T09:59:00Z')), null);
  const suivie = { id: 'a', scores: [{ page: '0001.html', date: '2026-11-30T10:00:00Z' }] };
  assert.equal(issueDeSuggestion(suggestions[0], suivie, maintenant), 'suivie');
  assert.equal(issueDeSuggestion(suggestions[0], { id: 'a', scores: [{ page: '0001.html', pretest: true, date: '2026-11-30T10:00:00Z' }] }, maintenant), null, 'un Pré-test ne compte pas');
});
