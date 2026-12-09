import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pagePrevue, preparationUtilisable, bilanPreparations, historiqueRevision } from '../lib/preparation.js';
import { consignePreparation } from '../lib/agent.js';

const quiz = { objectifs: [1], questions: [] };
// Leçon lue dont la page 0002 est affichée, son quiz pas encore fait.
const lecon = (champs = {}) => ({
  mode: 'libre', pages: ['0001-devine.html', '0002-page.html'], scores: [], quizEnAttente: true, rebondsProposes: [],
  objectifs: [{ texte: 'Nommer', atteint: false }, { texte: 'Classer', atteint: false }], defiEnCours: false, reviserEnCours: false, ...champs,
});
const score = (valeur, page = '0001-page.html', autres = {}) => ({ score: valeur, page, date: '2026-10-01T10:00:00Z', ...autres });

test('Prévision : Étape suivante en Leçon libre, supposée réussie', () => {
  assert.deepEqual(pagePrevue(lecon(), quiz), { action: 'suivante', reussi: true, page: '0002-page.html', resultatsConnus: false });
  assert.deepEqual(pagePrevue(lecon({ scores: [score(20)] }), quiz), { action: 'suivante', reussi: true, page: '0002-page.html', resultatsConnus: false });
});

test('Prévision en révision : Défi à 50 % ou plus de réussite sur les 10 derniers quiz de révision, sinon Revoir (sans historique, Défi)', () => {
  const revision = (historique, scores = []) => pagePrevue(lecon({ mode: 'revision', scores }), quiz, historique);
  const defi = { action: 'defi', reussi: true, page: '0002-page.html', resultatsConnus: false };
  const revoir = { action: 'revoir', reussi: false, page: '0002-page.html', resultatsConnus: false };
  const serie = (reussis, rates) => [...Array(reussis).fill(80), ...Array(rates).fill(60)].map((v) => score(v));
  // Sans historique de révision : réussite prévue, même si le dernier quiz de la Leçon est raté.
  assert.deepEqual(revision([]), defi);
  assert.deepEqual(revision(undefined, [score(40)]), defi);
  assert.deepEqual(revision(serie(5, 5)), defi);
  assert.deepEqual(revision(serie(1, 1)), defi);
  assert.deepEqual(revision(serie(4, 6)), revoir);
  // Seuls les 10 derniers comptent : 3 réussis anciens, puis 4 réussis et 6 ratés.
  assert.deepEqual(revision([...serie(3, 0), ...serie(4, 6)]), revoir);
  // Un Défi suit sa règle sans trou : 90 % avec une question sans point est raté.
  assert.deepEqual(revision([score(90, '0001-page.html', { defi: true, questions: [{ juste: false }] }), score(60)]), revoir);
  // Leçon libre qu'on Révise : comme une révision.
  assert.equal(pagePrevue(lecon({ reviserEnCours: true }), quiz, [score(50)]).action, 'revoir');
  assert.equal(pagePrevue(lecon({ reviserEnCours: true }), quiz, [score(90)]).action, 'defi');
});

test('Historique de révision : quiz de révision et faits en Révisant, toutes Leçons, hors Pré-test et Point, par date, 10 derniers', () => {
  const s = (jour, autres = {}) => score(80, '0001-page.html', { date: `2026-10-${String(jour).padStart(2, '0')}T10:00:00Z`, ...autres });
  const lecons = [
    { mode: 'revision', scores: [s(3), s(1, { pretest: true }), s(5, { point: true })] },
    { mode: 'libre', scores: [s(2), s(4, { reviser: true })] },
    { mode: 'revision', scores: Array.from({ length: 10 }, (_, i) => s(19 - i)) },
  ];
  assert.deepEqual(historiqueRevision(lecons).map((x) => x.date.slice(8, 10)), ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19']);
  assert.deepEqual(historiqueRevision(lecons.slice(0, 2)).map((x) => x.date.slice(8, 10)), ['03', '04']);
  assert.deepEqual(historiqueRevision([]), []);
});

test('Leçon libre : rien à préparer quand le quiz affiché couvre tous les Objectifs non atteints (mission à élargir)', () => {
  const objectifs = [{ texte: 'Nommer', atteint: false }, { texte: 'Classer', atteint: true }];
  assert.equal(pagePrevue(lecon({ objectifs }), { ...quiz, objectifs: [1] }), null);
  assert.equal(pagePrevue(lecon({ objectifs }), { ...quiz, objectifs: [1, 2] }), null);
  // Il en manque un : la page se prépare.
  const deuxRestants = [{ texte: 'Nommer', atteint: false }, { texte: 'Classer', atteint: false }];
  assert.equal(pagePrevue(lecon({ objectifs: deuxRestants }), { ...quiz, objectifs: [1] }).action, 'suivante');
  assert.equal(pagePrevue(lecon({ objectifs }), { ...quiz, objectifs: [2] }).action, 'suivante');
  assert.equal(pagePrevue(lecon({ objectifs }), { questions: [] }).action, 'suivante');
  // Objectifs propres aux questions (sans `objectifs` global) : on compte l'union des deux.
  const q = (...nums) => nums.map((n, i) => ({ id: `q${i}`, objectifs: [n] }));
  assert.equal(pagePrevue(lecon({ objectifs }), { questions: q(1) }), null);
  assert.equal(pagePrevue(lecon({ objectifs: deuxRestants }), { questions: q(1, 2) }), null);
  assert.equal(pagePrevue(lecon({ objectifs: deuxRestants }), { objectifs: [1], questions: q(2) }), null);
  assert.equal(pagePrevue(lecon({ objectifs: deuxRestants }), { questions: q(1) }).action, 'suivante');
  // Sans Objectifs : pas de mission à élargir.
  assert.equal(pagePrevue(lecon({ objectifs: [] }), quiz).action, 'suivante');
  // Leçon scolaire : sa règle reste « au bout de sa mission », jugée au Retour du quiz.
  assert.equal(pagePrevue(lecon({ objectifs, attendu: { matiere: 'Maths' } }), { ...quiz, objectifs: [1] }).action, 'suivante');
});

test('Rien à préparer : Pré-test, page sans quiz du Kit, quiz déjà fait, Défi qui terminerait la révision, mission à élargir', () => {
  assert.equal(pagePrevue(lecon(), { ...quiz, pretest: true }), null);
  assert.equal(pagePrevue(lecon(), null), null);
  assert.equal(pagePrevue(lecon({ quizEnAttente: false }), quiz), null);
  assert.equal(pagePrevue(lecon({ rebondsProposes: ['suivante'] }), quiz), null);
  assert.equal(pagePrevue(lecon({ mode: 'revision', defiEnCours: true, scores: [score(90)] }), quiz), null);
  assert.equal(pagePrevue(lecon({ objectifs: [{ texte: 'Nommer', atteint: true }] }), quiz), null);
});

test('Page préparée utilisable : même Rebond, quiz de la page prévue réussi ou raté comme prévu', () => {
  const prevue = { action: 'suivante', reussi: true, page: '0002-page.html' };
  const apres = (valeur, autres) => lecon({ quizEnAttente: false, rebondsProposes: ['suivante'], scores: [score(valeur, '0002-page.html', autres)] });
  assert.equal(preparationUtilisable(prevue, 'suivante', apres(80)), true);
  assert.equal(preparationUtilisable(prevue, 'suivante', apres(79)), false); // la page doit reprendre ses erreurs
  assert.equal(preparationUtilisable(prevue, 'reviser', apres(90)), false);
  assert.equal(preparationUtilisable(prevue, 'suivante', lecon({ scores: [score(90, '0001-page.html')] })), false);
  assert.equal(preparationUtilisable(prevue, 'suivante', apres(90, { pretest: true })), false);
  // Ce quiz a atteint tous les Objectifs : le prof doit d'abord proposer d'élargir la mission.
  assert.equal(preparationUtilisable(prevue, 'suivante', { ...apres(90), objectifs: [{ texte: 'Nommer', atteint: true }] }), false);
  // Tous les Objectifs déjà atteints mais ce quiz raté : pas de mission à élargir, la page prévue « raté » sert.
  assert.equal(preparationUtilisable({ ...prevue, reussi: false }, 'suivante', { ...apres(60), objectifs: [{ texte: 'Nommer', atteint: true }] }), true);
  assert.equal(preparationUtilisable(null, 'suivante', apres(90)), false);

  const revoir = { action: 'revoir', reussi: false, page: '0002-page.html' };
  assert.equal(preparationUtilisable(revoir, 'revoir', { ...apres(40), mode: 'revision' }), true);
  assert.equal(preparationUtilisable(revoir, 'defi', { ...apres(90), mode: 'revision' }), false);
});

test('Bilan des pages préparées : taux d\'inutilisation, suspension au-delà du seuil sur les 14 derniers jours', () => {
  const maintenant = Date.parse('2026-10-15T12:00:00Z');
  const issue = (jour, utilisee) => ({ date: `2026-10-${String(jour).padStart(2, '0')}T10:00:00Z`, utilisee });
  assert.deepEqual(bilanPreparations([], maintenant), { suspendue: false, utilisees: 0, inutilisees: 0, tauxInutilisation: null });
  // 4 inutilisées sur 6 récentes : plus de la moitié, suspendue.
  const recentes = [issue(10, false), issue(11, false), issue(12, true), issue(13, false), issue(14, true), issue(15, false)];
  assert.deepEqual(bilanPreparations(recentes, maintenant), { suspendue: true, utilisees: 2, inutilisees: 4, tauxInutilisation: 67 });
  // Exactement la moitié : pas au-delà du seuil.
  assert.equal(bilanPreparations([...recentes.slice(0, 5), issue(15, true)], maintenant).suspendue, false);
  // Trop peu de pages pour juger.
  assert.equal(bilanPreparations(recentes.slice(0, 5).map((p) => ({ ...p, utilisee: false })), maintenant).suspendue, false);
  // Les mêmes pages, vieilles de plus de 14 jours : la préparation reprend, le taux reste exposé.
  const anciennes = recentes.map((p) => ({ ...p, date: p.date.replace('2026-10', '2026-09') }));
  assert.deepEqual(bilanPreparations(anciennes, maintenant), { suspendue: false, utilisees: 2, inutilisees: 4, tauxInutilisation: 67 });
});

test('Consigne d\'une page préparée : celle du Rebond prévu, sans résultats du quiz, avec la supposition', () => {
  const consigne = consignePreparation({ action: 'revoir', reussi: false, page: '0002-page.html' }, { mode: 'revision', scores: [] });
  assert.match(consigne, /\[Rebond : Revoir\.\]/);
  assert.match(consigne, /quiz de 0002-page\.html/);
  assert.match(consigne, /en rate une partie/);
  assert.doesNotMatch(consigne, /Résultats du dernier quiz/);
  assert.match(consignePreparation({ action: 'defi', reussi: true, page: '0003-page.html' }, { mode: 'revision' }), /\[Rebond : Défi\.\][\s\S]*qu'il le réussit/);
});

test('Prévision avec les résultats du quiz déjà connus (Retour de quiz fait) : le Rebond proposé, réussi ou non selon le score', () => {
  const apres = (valeur, champs = {}) => lecon({ quizEnAttente: false, scores: [score(valeur, '0002-page.html')], ...champs });
  assert.deepEqual(pagePrevue(apres(40, { rebondsProposes: ['suivante'] }), quiz), { action: 'suivante', reussi: false, page: '0002-page.html', resultatsConnus: true });
  assert.deepEqual(pagePrevue(apres(90, { mode: 'revision', rebondsProposes: ['defi'] }), quiz), { action: 'defi', reussi: true, page: '0002-page.html', resultatsConnus: true });
  // Étape suivante et Réviser proposés : l'Étape suivante, la plus probable.
  assert.equal(pagePrevue(apres(90, { rebondsProposes: ['suivante', 'reviser'] }), quiz).action, 'suivante');
  // Rien : Rebond pas encore proposé, Leçon terminée (Réviser seul), Pré-test, quiz d'une autre page.
  assert.equal(pagePrevue(apres(90), quiz), null);
  assert.equal(pagePrevue(apres(90, { mode: 'revision', rebondsProposes: ['reviser'] }), quiz), null);
  assert.equal(pagePrevue(lecon({ quizEnAttente: false, rebondsProposes: ['commencer'], scores: [score(50, '0002-page.html', { pretest: true })] }), quiz), null);
  assert.equal(pagePrevue(lecon({ quizEnAttente: false, rebondsProposes: ['suivante'], scores: [score(90, '0001-devine.html')] }), quiz), null);
});
