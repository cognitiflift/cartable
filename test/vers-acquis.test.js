import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questionsPourAcquis, cheminVersAcquis } from '../lib/vers-acquis.js';

// Dates en heure locale : les jours de l'Élève sont ceux de sa machine (voir lib/jour.js).
const iso = (jour, heure = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, heure).toISOString(); };
const MAINTENANT = Date.parse(iso('2026-11-29', 17));
// Une Question telle que lireLecon la voit : son journal, sa stabilité (jours) et sa prochaine révision.
const question = (id, { reponses = ['2026-11-28'], stabilite = 3.2, prochaine = '2026-12-01', ...reste } = {}) => ({
  id, page: '0001.html', journal: reponses.map((jour) => ({ date: iso(jour), juste: true, origine: 'quiz' })),
  stabilite, prochaineRevision: iso(prochaine), contenu: { objectifs: [1] }, ...reste,
});

test('Pour Acquis : une Question pas encore retenue, répondue un autre jour, peut faire avancer une station aujourd\'hui, même pas encore due', () => {
  const ids = questionsPourAcquis([question('q1'), question('q2', { stabilite: 6 })], MAINTENANT).map((q) => q.id);
  assert.deepEqual(ids, ['q1']);
});

test('Pour Acquis : une Question répondue aujourd\'hui attend demain, même pas retenue', () => {
  assert.deepEqual(questionsPourAcquis([question('q1', { reponses: ['2026-11-28', '2026-11-29'] })], MAINTENANT), []);
});

test('Pour Acquis : une Question retenue mais due revient, pour garder la Maîtrise', () => {
  const ids = questionsPourAcquis([question('q1', { stabilite: 8, prochaine: '2026-11-29' })], MAINTENANT).map((q) => q.id);
  assert.deepEqual(ids, ['q1']);
});

test('Pour Acquis : jamais répondue, signalée ou hors révision, la Question n\'est pas servie', () => {
  const questions = [
    question('jamais', { reponses: [], stabilite: null, prochaineRevision: null }),
    question('signalee', { signalement: { raison: 'faux', date: iso('2026-11-28') } }),
    question('hors', { horsRevision: true }),
  ];
  assert.deepEqual(questionsPourAcquis(questions, MAINTENANT), []);
});

// Leçon telle que lireLecon la voit : ses Objectifs, sa Maîtrise et ses Questions avec leur mémoire.
const objectif = (etat) => ({ texte: etat, atteint: etat !== 'vide', retenu: etat === 'retenu', aConfirmer: false });
const lecon = (etats, questions = [], palier = 'à consolider') => ({ objectifs: etats.map(objectif), maitrise: { palier, pourcentage: 60 }, questions });

test('Chemin vers Acquis : rien à dire sans Objectifs, ni pour une Leçon déjà Acquise', () => {
  assert.equal(cheminVersAcquis(lecon([]), MAINTENANT), null);
  assert.equal(cheminVersAcquis(lecon(['retenu'], [], 'acquis'), MAINTENANT), null);
});

test('Chemin vers Acquis : un Objectif pas encore atteint demande d\'abord de réussir un quiz', () => {
  assert.deepEqual(cheminVersAcquis(lecon(['retenu', 'atteint', 'vide'], [question('q1')]), MAINTENANT), { etape: 'quiz', restantes: 2, pretes: 1 });
});

test('Chemin vers Acquis : Objectifs atteints, des Questions prêtes aujourd\'hui → rejouer', () => {
  assert.deepEqual(cheminVersAcquis(lecon(['retenu', 'atteint'], [question('q1'), question('q2')]), MAINTENANT), { etape: 'rejouer', restantes: 1, pretes: 2 });
});

test('Chemin vers Acquis : rien de prêt aujourd\'hui → revenir demain', () => {
  const faite = question('q1', { reponses: ['2026-11-29'] });
  assert.deepEqual(cheminVersAcquis(lecon(['atteint'], [faite]), MAINTENANT), { etape: 'demain', restantes: 1, pretes: 0 });
});

test('Chemin vers Acquis : rien de prêt et rien répondu aujourd\'hui (stations vertes, Maîtrise à remonter plus tard) → bientôt, sans promettre demain', () => {
  const stable = question('q1', { stabilite: 9, prochaine: '2026-12-04' });
  assert.deepEqual(cheminVersAcquis(lecon(['retenu'], [stable]), MAINTENANT), { etape: 'bientot', restantes: 0, pretes: 0 });
});
