import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireQuiz, libelleRevoir, corriger, messageScore, melanger, lireResultats, questionsIgnorees, reponseAttendue, JE_NE_SAIS_PAS, RAISONS_SIGNALEMENT, raisonSignalement, MESSAGE_SIGNALEMENT, inviterADeviner, INVITATION_A_DEVINER } from '../public/kit/v1/quiz-logique.js';
import fs from 'node:fs/promises';
import { extraireFigure, textesDeTrous } from '../public/kit/v1/figure-logique.js';

const quiz = {
  objectifs: [1],
  questions: [
    { id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Le cratère', 'La racine', 'Le nuage'], bonne: 0, explication: 'Par le cratère.' },
    { id: 'q2', type: 'qcm', enonce: 'Le magma est…', reponses: ['froid', 'de la roche fondue'], bonne: 1, explication: 'Roche fondue.', objectifs: [2] },
    { id: 'q3', type: 'qcm', enonce: 'Un volcan sur Mars ?', reponses: ['Olympus Mons', 'Etna'], bonne: 0, explication: 'Le plus grand.', bonus: true },
  ],
};

test('Kit : le message envoyé porte le score hors bonus, le bonus, les Objectifs et les résultats par question', () => {
  const message = messageScore(lireQuiz(quiz), { q1: 0, q2: 0, q3: 0 }, '0002-magma.html');
  assert.deepEqual(message, {
    type: 'cartable-score',
    score: 50,
    page: '0002-magma.html',
    objectifs: [1, 2],
    bonus: { reussies: 1, total: 1 },
    questions: [
      { id: 'q1', enonce: 'Où sort la lave ?', choisie: 'Le cratère', bonne: 'Le cratère', juste: true, bonus: false, objectifs: [1] },
      { id: 'q2', enonce: 'Le magma est…', choisie: 'froid', bonne: 'de la roche fondue', juste: false, bonus: false, objectifs: [2] },
      { id: 'q3', enonce: 'Un volcan sur Mars ?', choisie: 'Olympus Mons', bonne: 'Olympus Mons', juste: true, bonus: true, objectifs: [1] },
    ],
  });
});

test('Kit : les questions mal formées ou en double sont écartées ; sans question hors bonus, pas de quiz', () => {
  const lu = lireQuiz({
    objectifs: [1, 'deux', 1],
    questions: [
      ...quiz.questions,
      { id: 'q1', enonce: 'Doublon', reponses: ['a', 'b'], bonne: 0 },
      { id: 'q4', enonce: 'Une seule réponse', reponses: ['a'], bonne: 0 },
      { id: 'q5', enonce: 'Bonne hors bornes', reponses: ['a', 'b'], bonne: 2 },
      { id: 'q6', type: 'vrai-faux', enonce: 'Autre format', reponses: ['a', 'b'], bonne: 0 },
      { enonce: 'Sans id', reponses: ['a', 'b'], bonne: 0 },
      'pas une question',
    ],
  });
  assert.deepEqual(lu.questions.map((q) => q.id), ['q1', 'q2', 'q3']);
  assert.deepEqual(lu.objectifs, [1]);
  assert.equal(lireQuiz({ questions: [quiz.questions[2]] }), null);
  assert.equal(lireQuiz(null), null);
  assert.equal(lireQuiz({ questions: 'aucune' }), null);
});

test('Kit : corriger donne juste, les points, la réponse choisie, la bonne réponse et l\'explication', () => {
  const [q1] = lireQuiz(quiz).questions;
  assert.deepEqual(corriger(q1, 0), { juste: true, points: 1, choisie: 'Le cratère', bonne: 'Le cratère', explication: 'Par le cratère.' });
  assert.deepEqual(corriger(q1, 2), { juste: false, points: 0, choisie: 'Le nuage', bonne: 'Le cratère', explication: 'Par le cratère.' });
  assert.equal(corriger(q1, 3).choisie, null);
  assert.deepEqual(corriger(q1, JE_NE_SAIS_PAS), { juste: false, points: 0, choisie: 'Je ne sais pas', bonne: 'Le cratère', explication: 'Par le cratère.', jeNeSaisPas: true });
});

test('Kit : les réponses sont mélangées en une permutation de leurs index', () => {
  assert.deepEqual(melanger(3, () => 0), [1, 2, 0]);
  assert.deepEqual(melanger(4).toSorted(), [0, 1, 2, 3]);
});

test('Kit : un quiz tout juste vaut 100 %, sans champ bonus quand il n\'a pas de question bonus', () => {
  const sansBonus = lireQuiz({ objectifs: [3], questions: quiz.questions.slice(0, 1) });
  const message = messageScore(sansBonus, { q1: 0 }, 'p.html');
  assert.equal(message.score, 100);
  assert.equal(message.bonus, undefined);
  assert.deepEqual(message.objectifs, [3]);
});

test('Kit : une question dont l\'énoncé commence par 🚀 est une question bonus, même sans "bonus": true', () => {
  const quiz = lireQuiz({
    objectifs: [1],
    questions: [
      { id: 'q1', type: 'qcm', enonce: 'Question comptée', reponses: ['a', 'b'], bonne: 0 },
      { id: 'b1', type: 'qcm', enonce: '🚀 Pour aller plus loin', reponses: ['a', 'b'], bonne: 0 },
    ],
  });
  assert.equal(quiz.questions[1].bonus, true);
  assert.equal(quiz.questions[1].enonce, 'Pour aller plus loin', 'le 🚀 est affiché par le Kit, pas répété');
  const message = messageScore(quiz, { q1: 0, b1: 1 }, 'p.html');
  assert.equal(message.score, 100);
  assert.deepEqual(message.bonus, { reussies: 0, total: 1 });
});

test('Kit : la Confiance (« sûr / pas sûr ») est portée par chaque résultat, sans changer le score', () => {
  const lu = lireQuiz(quiz);
  const choix = { q1: 0, q2: 0, q3: 0 };
  const avec = messageScore(lu, choix, 'p.html', { q1: true, q2: true, q3: false });
  assert.deepEqual(avec.questions.map((q) => q.sur), [true, true, false]);
  assert.equal(avec.score, messageScore(lu, choix, 'p.html').score);
  assert.equal(avec.score, 50);
  // Sans Confiance donnée pour une question, le résultat n'a pas de champ `sur`.
  assert.equal(Object.hasOwn(messageScore(lu, choix, 'p.html', { q1: false }).questions[1], 'sur'), false);
});

test('Kit : un quiz en mode Pré-test porte le marqueur dans son message ; un quiz ordinaire non', () => {
  const choix = { q1: 0, q2: 1, q3: 0 };
  const pretest = lireQuiz({ ...quiz, pretest: true });
  assert.equal(pretest.pretest, true);
  assert.equal(messageScore(pretest, choix, '0001-devine.html').pretest, true);
  assert.equal(messageScore(pretest, choix, '0001-devine.html').score, 100); // même score qu'un quiz ordinaire
  assert.equal(Object.hasOwn(messageScore(lireQuiz(quiz), choix, 'p.html'), 'pretest'), false);
  assert.equal(Object.hasOwn(messageScore(lireQuiz({ ...quiz, pretest: 'oui' }), choix, 'p.html'), 'pretest'), false);
});

test('Kit : « Je ne sais pas » compte comme une réponse fausse, sans Confiance, et passe la validation de l\'appli', () => {
  const lu = lireQuiz(quiz);
  const message = messageScore(lu, { q1: JE_NE_SAIS_PAS, q2: 1, q3: 0 }, 'p.html', { q2: true });
  assert.equal(message.score, 50);
  assert.deepEqual(message.questions[0], { id: 'q1', enonce: 'Où sort la lave ?', choisie: 'Je ne sais pas', bonne: 'Le cratère', juste: false, jeNeSaisPas: true, bonus: false, objectifs: [1] });
  assert.equal(Object.hasOwn(message.questions[1], 'jeNeSaisPas'), false);
  assert.deepEqual(lireResultats(message.questions)[0], message.questions[0]);
  // Une question annoncée « Je ne sais pas » mais juste est corrigée en fausse.
  assert.equal(lireResultats([{ ...message.questions[0], juste: true }])[0].juste, false);
});

test('Kit : une question peut porter une image (adresse et texte alternatif), écartée seule si elle est mal formée', () => {
  const q = (image) => ({ id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Le cratère', 'Les racines'], bonne: 0, explication: '', image });
  const image = (brut) => lireQuiz({ questions: [q(brut)] }).questions[0].image;
  assert.deepEqual(image({ src: '../images/cratere.png', alt: ' Le cratère ' }), { src: '../images/cratere.png', alt: 'Le cratère' });
  assert.deepEqual(image({ src: 'https://upload.wikimedia.org/a.png', alt: 'Un volcan' }), { src: 'https://upload.wikimedia.org/a.png', alt: 'Un volcan' });
  const malformees = [undefined, 'cratere.png', { src: '../images/a.png' }, { src: 'data:image/png;base64,AAAA', alt: 'x' }, { src: '/etc/passwd', alt: 'x' }, { src: '../images/../etat.json', alt: 'x' }];
  for (const malformee of malformees) assert.equal(image(malformee), undefined, JSON.stringify(malformee));
});

test('Kit : une question peut désigner une figure de la page par son id, écartée seule si elle est mal formée', () => {
  const q = (champs) => ({ id: 'q1', type: 'qcm', enonce: 'Regarde le schéma : où sort la lave ?', reponses: ['Le cratère', 'Les racines'], bonne: 0, explication: '', ...champs });
  const lue = (champs) => lireQuiz({ questions: [q(champs)] }).questions[0];
  assert.equal(lue({ figure: ' schema-volcan ' }).figure, 'schema-volcan');
  assert.equal(lue({ figure: 'fig_2' }).figure, 'fig_2');
  const malformees = [undefined, '', '  ', 42, { id: 'x' }, '2-volcan', 'a b', 'a"b', '#volcan', 'x'.repeat(101)];
  for (const malformee of malformees) {
    const question = lue({ figure: malformee });
    assert.equal(Object.hasOwn(question, 'figure'), false, JSON.stringify(malformee));
    assert.equal(question.enonce, 'Regarde le schéma : où sort la lave ?');
  }
  // Une page d'avant, sans figure : la question est lue comme avant.
  assert.equal(Object.hasOwn(lue({}), 'figure'), false);
  // `image` et `figure` restent lues toutes deux : c'est au rendu que la figure l'emporte (repli sur l'image si la
  // figure est introuvable dans la page).
  const lesDeux = lue({ figure: 'volcan', image: { src: '../images/a.png', alt: 'Un volcan' } });
  assert.equal(lesDeux.figure, 'volcan');
  assert.deepEqual(lesDeux.image, { src: '../images/a.png', alt: 'Un volcan' });
});

test('Kit : le bouton « Revoir » dit ce qu’on revoit quand la figure le laisse savoir, sinon « Revoir »', () => {
  const cas = [
    [{ legende: 'Schéma du volcan : la lave monte par la cheminée.', visuel: 'svg' }, '👁 Revoir le schéma'],
    [{ legende: 'Le Stromboli en éruption (photo).', visuel: 'img' }, '👁 Revoir la photo'],
    [{ legende: 'La frise des rois de France', visuel: 'svg' }, '👁 Revoir la frise'],
    [{ legende: 'CARTE des fleuves de France', visuel: 'svg' }, '👁 Revoir la carte'],
    [{ legende: 'Le schema sans accent', visuel: 'svg' }, '👁 Revoir le schéma'],
    // Le premier nom de visuel de la légende l'emporte.
    [{ legende: 'Ce tableau de Magritte, sur la carte postale', visuel: 'img' }, '👁 Revoir le tableau'],
    // Un mot qui en contient un autre n'est pas un nom de visuel (« cartes » oui, « cartable » non).
    [{ legende: 'Le cartable de Zoé', visuel: 'img' }, '👁 Revoir l’image'],
    [{ legende: 'Les cartes du jeu', visuel: 'svg' }, '👁 Revoir la carte'],
    [{ legende: 'Ronsard, 1545', visuel: 'blockquote' }, '👁 Revoir le texte'],
    [{ legende: 'Le cycle de l’eau', visuel: 'svg' }, '👁 Revoir'],
    [{ legende: '', visuel: null }, '👁 Revoir'],
    [{}, '👁 Revoir'],
  ];
  for (const [figure, attendu] of cas) assert.equal(libelleRevoir(figure), attendu, JSON.stringify(figure));
});

// Schéma à trous (spec #287, lot A) : les textes à retrouver sont marqués dans le SVG de la figure de la page.
const PAGE_SCHEMA = `<figure class="kit-figure" id="volcan"><svg viewBox="0 0 100 50">
  <text class="kit-place-cratere" x="50" y="5">cratère</text>
  <g class="kit-place-cheminee"><rect x="1" y="1" width="5" height="5"/><text x="40" y="25">  cheminée
  </text></g>
  <text class="kit-place-chambre" x="50" y="45">chambre magmatique</text><text class="kit-place-lave" x="9" y="9">lave</text><text x="1" y="49">sans marque</text>
</svg><figcaption>Schéma d'un volcan</figcaption></figure>`;
const textesDeFigure = (id) => textesDeTrous(extraireFigure(PAGE_SCHEMA, id));
const schema = {
  id: 's1', type: 'schema', enonce: 'Place les noms sur le schéma du volcan.', figure: 'volcan',
  trous: ['cratere', 'cheminee', 'chambre'], intrus: ['nuage', 'racine'], explication: 'Le magma monte de la chambre au cratère.',
};
const lireSchema = (q = schema, donnees = {}) => lireQuiz({ objectifs: [1], questions: [quiz.questions[0], q], ...donnees }, { textesDeFigure });

test('Kit : un schéma à trous lit ses textes dans la figure de la page ; il a plus d’étiquettes que de trous', () => {
  const q = lireSchema().questions[1];
  assert.equal(q.type, 'schema');
  assert.equal(q.figure, 'volcan');
  assert.deepEqual(q.trous, ['cratere', 'cheminee', 'chambre']);
  assert.deepEqual(q.textes, ['cratère', 'cheminée', 'chambre magmatique']); // blancs resserrés, <g> lu par son <text>
  assert.deepEqual(q.intrus, ['nuage', 'racine']);
});

test('Kit : un schéma à trous mal formé est ignoré, avec sa raison', () => {
  const cas = [
    [{ ...schema, trous: ['cratere'] }, /mal formée/], // moins de 2 trous
    [{ ...schema, trous: ['cratere', 'cheminee', 'chambre', 'a', 'b', 'c', 'd'] }, /mal formée/], // plus de 6
    [{ ...schema, trous: ['cratere', 'cratere'] }, /mal formée/],
    [{ ...schema, intrus: [] }, /mal formée/], // on trouverait par élimination
    [{ ...schema, intrus: undefined }, /mal formée/],
    [{ ...schema, intrus: ['nuage', 'nuage'] }, /mal formée/],
    [{ ...schema, intrus: Array.from({ length: 11 }, (_, i) => `i${i}`) }, /mal formée/],
    [{ ...schema, intrus: ['cratère'] }, /intrus est identique/],
    [{ ...schema, trous: ['cratere', 'inconnu'] }, /trou « inconnu » absent/],
    [{ ...schema, figure: 'absente' }, /figure « absente » introuvable/],
    [{ ...schema, figure: undefined }, /mal formée/],
  ];
  for (const [q, raison] of cas) {
    const donnees = { objectifs: [1], questions: [quiz.questions[0], q] };
    assert.equal(lireQuiz(donnees, { textesDeFigure }).questions.length, 1, JSON.stringify(q));
    assert.match(questionsIgnorees(donnees, { textesDeFigure })[0].raison, raison, JSON.stringify(q));
  }
  // Sans la page, un schéma ne peut pas être lu.
  assert.equal(lireQuiz({ questions: [quiz.questions[0], schema] }).questions.length, 1);
});

test('Kit : le schéma à trous est refusé dans le Pré-test et limité à un par quiz', () => {
  const pretest = { pretest: true, questions: [quiz.questions[0], schema] };
  assert.equal(lireQuiz(pretest, { textesDeFigure }).questions.length, 1);
  assert.match(questionsIgnorees(pretest, { textesDeFigure })[0].raison, /Pré-test/);
  const deux = { questions: [quiz.questions[0], schema, { ...schema, id: 's2' }] };
  assert.deepEqual(lireQuiz(deux, { textesDeFigure }).questions.map((q) => q.id), ['q1', 's1']);
  assert.match(questionsIgnorees(deux, { textesDeFigure })[0].raison, /un seul format « schema »/);
});

test('Kit : corriger un schéma à trous donne juste, faux ou un crédit partiel (2 sur 3, 3 sur 4)', () => {
  const q = lireSchema({ ...schema, trous: ['cratere', 'cheminee', 'chambre'] }).questions[1];
  // Étiquettes avant mélange : les textes dans l'ordre des trous, puis les intrus.
  const juste = corriger(q, [0, 1, 2]);
  assert.equal(juste.juste, true);
  assert.equal(juste.bonne, '1 : cratère · 2 : cheminée · 3 : chambre magmatique');
  assert.deepEqual(juste.detail, { places: ['cratère', 'cheminée', 'chambre magmatique'] });
  const partiel = corriger(q, [0, 1, 3]);
  assert.equal(partiel.juste, false);
  assert.equal(partiel.points, 2 / 3);
  assert.equal(partiel.choisie, '1 : cratère · 2 : cheminée · 3 : nuage');
  assert.equal(corriger(q, [3, 4, 0]).points, 0);
  for (const r of [[0, 0, 1], [0, 1, 9], [0, 1], 'x', null]) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
  assert.deepEqual(reponseAttendue(q), [0, 1, 2]);
  // 3 trous sur 4 justes : 0,75.
  const quatre = lireSchema({ ...schema, trous: ['cratere', 'cheminee', 'chambre', 'lave'] }).questions[1];
  assert.equal(corriger(quatre, [0, 1, 2, 3]).juste, true);
  assert.equal(corriger(quatre, [0, 1, 2, 4]).points, 0.75);
});

test('Kit : le résultat d’un schéma à trous porte son type, ses points et ses places', () => {
  const q = lireSchema().questions[1];
  const message = messageScore(lireSchema(), { q1: 0, s1: [0, 1, 3] }, 'p.html');
  const r = message.questions.find((x) => x.id === 's1');
  assert.equal(r.type, 'schema');
  assert.equal(r.points, 2 / 3);
  assert.deepEqual(r.detail, { places: ['cratère', 'cheminée', 'nuage'] });
  const [lu] = lireResultats([r]);
  assert.deepEqual(lu.detail, { places: ['cratère', 'cheminée', 'nuage'] });
  assert.equal(q.type, 'schema');
});

// Formats de rappel actif (spec #48, ticket #70) : texte à trous avec banque de mots, remettre dans l'ordre.
const trous = {
  id: 't1', type: 'trous', enonce: 'Complète la phrase.',
  texte: 'La lave sort par le [cratère] du [volcan].', intrus: ['nuage', 'racine'],
  explication: 'Le cratère est en haut du volcan.',
};

test('Kit : un texte à trous a une banque de mots plus grande que ses trous ; mal formé, il est écarté', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [trous] }).questions;
  assert.equal(q.type, 'trous');
  assert.deepEqual(q.segments, ['La lave sort par le ', ' du ', '.']);
  assert.deepEqual(q.trous, ['cratère', 'volcan']);
  assert.deepEqual(q.intrus, ['nuage', 'racine']);
  const malformes = [
    { ...trous, intrus: [] }, // autant de mots que de trous : on trouverait par élimination
    { ...trous, intrus: ['cratère'] }, // un intrus qui est déjà un mot attendu n'en est pas un
    { ...trous, texte: 'Aucun trou ici.' },
    { ...trous, texte: 'Un trou [vide] et un [].' },
    { ...trous, texte: undefined },
  ];
  for (const m of malformes) assert.equal(lireQuiz({ questions: [quiz.questions[0], m] }).questions.length, 1, JSON.stringify(m));
});

test('Kit : corriger un texte à trous donne juste, faux ou un crédit partiel, avec la phrase choisie et la bonne', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [trous] }).questions;
  // Mots de la banque, avant mélange : les mots attendus dans l'ordre des trous, puis les intrus.
  assert.deepEqual(corriger(q, [0, 1]), {
    juste: true, points: 1, choisie: 'La lave sort par le [cratère] du [volcan].', bonne: 'La lave sort par le [cratère] du [volcan].',
    explication: 'Le cratère est en haut du volcan.', detail: { places: ['cratère', 'volcan'] },
  });
  const partiel = corriger(q, [0, 2]);
  assert.equal(partiel.juste, false);
  assert.equal(partiel.points, 0.5);
  assert.equal(partiel.choisie, 'La lave sort par le [cratère] du [nuage].');
  assert.deepEqual(partiel.detail, { places: ['cratère', 'nuage'] });
  assert.equal(corriger(q, [3, 2]).points, 0);
  // Réponse impossible (mot réutilisé, index hors banque, trou oublié) : pas de réponse choisie.
  for (const r of [[0, 0], [0, 9], [0], 'cratère', null]) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
});

const ordre = {
  id: 'o1', type: 'ordre', enonce: 'Remets les étapes de l’éruption dans l’ordre.',
  elements: ['Le magma monte', 'La pression augmente', 'La lave sort', 'La lave refroidit'],
  explication: 'Le magma monte d’abord, puis tout s’enchaîne.',
};

test('Kit : remettre dans l\'ordre demande de 3 à 10 éléments différents ; mal formé, il est écarté', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [ordre] }).questions;
  assert.equal(q.type, 'ordre');
  assert.deepEqual(q.elements, ordre.elements);
  const malformes = [
    { ...ordre, elements: ['a', 'b'] },
    { ...ordre, elements: ['a', 'b', 'a'] },
    { ...ordre, elements: ['a', 'b', ''] },
    { ...ordre, elements: Array.from({ length: 11 }, (_, i) => `e${i}`) },
    { ...ordre, elements: 'a, b, c' },
  ];
  for (const m of malformes) assert.equal(lireQuiz({ questions: [quiz.questions[0], m] }).questions.length, 1, JSON.stringify(m));
});

test('Kit : corriger un ordre compte les éléments à leur place exacte (un ordre mélangé au hasard rapporte peu)', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [ordre] }).questions;
  // Réponse : les index des éléments dans l'ordre proposé par l'Élève.
  const juste = corriger(q, [0, 1, 2, 3]);
  assert.equal(juste.juste, true);
  assert.equal(juste.points, 1);
  assert.equal(juste.bonne, 'Le magma monte → La pression augmente → La lave sort → La lave refroidit');
  assert.deepEqual(juste.detail, { ordre: ordre.elements });
  // Deux étapes échangées : les deux autres sont à leur place, 2 sur 4.
  const partiel = corriger(q, [0, 1, 3, 2]);
  assert.equal(partiel.juste, false);
  assert.equal(partiel.points, 0.5);
  assert.equal(partiel.choisie, 'Le magma monte → La pression augmente → La lave refroidit → La lave sort');
  // Tout décalé d'un cran : dans le bon ordre entre eux, mais aucun à sa place (US20 : 80 % dur à obtenir par hasard).
  assert.equal(corriger(q, [1, 2, 3, 0]).points, 0);
  assert.equal(corriger(q, [1, 0, 3, 2]).points, 0);
  for (const r of [[0, 1, 2], [0, 1, 2, 2], [0, 1, 2, 4], null]) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
});

test('Kit : le score compte le crédit partiel ; une question n\'est « juste » qu\'entièrement, et son détail passe la validation de l\'appli', () => {
  const lu = lireQuiz({ objectifs: [1], questions: [quiz.questions[0], trous, ordre] });
  const message = messageScore(lu, { q1: 0, t1: [0, 2], o1: [0, 1, 3, 2] }, 'p.html', { t1: true, o1: false });
  // (1 + 0,5 + 0,5) / 3 = 67 %.
  assert.equal(message.score, 67);
  const [, t1, o1] = message.questions;
  assert.deepEqual(t1, {
    id: 't1', type: 'trous', enonce: 'Complète la phrase.', choisie: 'La lave sort par le [cratère] du [nuage].',
    bonne: 'La lave sort par le [cratère] du [volcan].', juste: false, points: 0.5, detail: { places: ['cratère', 'nuage'] },
    bonus: false, objectifs: [1], sur: true,
  });
  assert.equal(o1.juste, false);
  assert.deepEqual(lireResultats(message.questions), message.questions);
  // Recalculé par l'appli à partir des résultats validés.
  assert.equal(messageScore(lu, { q1: 0, t1: [0, 1], o1: [0, 1, 2, 3] }, 'p.html').score, 100);
  // Un résultat incohérent est remis d'aplomb : pas de crédit partiel pour une question juste ou « Je ne sais pas »,
  // pas de détail d'un type inconnu ou mal formé.
  const [lu1, lu2, lu3, lu4] = lireResultats([{ ...t1, id: 'a', juste: true }, { ...t1, id: 'b', jeNeSaisPas: true }, { ...t1, id: 'c', type: 'inconnu' }, { ...t1, id: 'd', detail: { places: 'x' } }]);
  assert.equal(Object.hasOwn(lu1, 'points'), false);
  assert.equal(Object.hasOwn(lu2, 'points'), false);
  assert.equal(Object.hasOwn(lu2, 'detail'), false);
  assert.equal(Object.hasOwn(lu3, 'type'), false);
  assert.equal(Object.hasOwn(lu3, 'detail'), false);
  assert.equal(Object.hasOwn(lu4, 'detail'), false);
});

test('Kit : une question d\'un type inconnu ou mal formée est ignorée, le quiz reste utilisable, et la raison est donnée pour le prof', () => {
  const donnees = { objectifs: [1], questions: [quiz.questions[0], { ...ordre, elements: ['a'] }, { id: 'x1', type: 'mystere', enonce: '?' }, quiz.questions[0], 'pas une question'] };
  assert.deepEqual(lireQuiz(donnees).questions.map((q) => q.id), ['q1']);
  assert.deepEqual(questionsIgnorees(donnees), [
    { id: 'o1', raison: 'question « ordre » mal formée (voir son format dans LISEZMOI.md)' },
    { id: 'x1', raison: 'type inconnu « mystere »' },
    { id: 'q1', raison: 'identifiant déjà utilisé par une autre question' },
    { position: 5, raison: 'ce n’est pas une question' },
  ]);
  assert.deepEqual(questionsIgnorees(quiz), []);
  assert.equal(questionsIgnorees({ questions: [{ id: 'x', type: 'mystere', enonce: '?' }] }).length, 2, 'le quiz qui ne s\'affiche plus est signalé aussi');
});

// Mathématiques (spec #48, ticket #73) : exemple travaillé dont une ou plusieurs étapes sont à compléter en choisissant
// parmi des propositions (les erreurs fréquentes comme distracteurs).
const etapes = {
  id: 'e1', type: 'etapes', enonce: 'Calcule 3/4 + 1/6.',
  etapes: [
    { texte: 'Dénominateur commun : 12' },
    { texte: '3/4 = 9/12', intrus: ['3/4 = 3/12', '3/4 = 7/12'] },
    { texte: '1/6 = 2/12' },
    { texte: '9/12 + 2/12 = 11/12', intrus: ['9/12 + 2/12 = 11/24'] },
  ],
  explication: 'On met les fractions au même dénominateur, puis on additionne les numérateurs seulement.',
};

test('Kit : un exemple à étapes a de 2 à 10 étapes, dont au moins une à compléter parmi des propositions ; mal formé, il est écarté', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [etapes] }).questions;
  assert.equal(q.type, 'etapes');
  assert.deepEqual(q.etapes, etapes.etapes);
  const malformes = [
    { ...etapes, etapes: etapes.etapes.map(({ texte }) => ({ texte })) }, // aucune étape à compléter
    { ...etapes, etapes: [etapes.etapes[1]] }, // une seule étape : ce n'est pas un exemple travaillé
    { ...etapes, etapes: Array.from({ length: 11 }, (_, i) => ({ texte: `e${i}`, intrus: ['x'] })) },
    { ...etapes, etapes: [etapes.etapes[0], { texte: '3/4 = 9/12', intrus: [] }] }, // rien à choisir
    { ...etapes, etapes: [etapes.etapes[0], { texte: '3/4 = 9/12', intrus: ['3/4 = 9/12'] }] }, // l'intrus est la bonne
    { ...etapes, etapes: [etapes.etapes[0], { texte: '3/4 = 9/12', intrus: ['a', 'b', 'c', 'd', 'e'] }] }, // trop de propositions
    { ...etapes, etapes: [{ texte: '' }, etapes.etapes[1]] },
    { ...etapes, etapes: [null, etapes.etapes[1]] },
    { ...etapes, etapes: 'Dénominateur commun, puis…' },
  ];
  for (const m of malformes) assert.equal(lireQuiz({ questions: [quiz.questions[0], m] }).questions.length, 1, JSON.stringify(m));
});

test('Kit : corriger un exemple à étapes donne juste, faux ou un crédit partiel par étape à compléter', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [etapes] }).questions;
  // Réponse : pour chaque étape à compléter, dans l'ordre, l'index choisi parmi ses propositions avant mélange
  // (la bonne d'abord, puis ses intrus).
  assert.deepEqual(corriger(q, [0, 0]), {
    juste: true, points: 1, choisie: 'étape 2 : 3/4 = 9/12 ; étape 4 : 9/12 + 2/12 = 11/12',
    bonne: 'étape 2 : 3/4 = 9/12 ; étape 4 : 9/12 + 2/12 = 11/12', explication: etapes.explication,
    detail: { choix: ['3/4 = 9/12', '9/12 + 2/12 = 11/12'] },
  });
  const partiel = corriger(q, [0, 1]);
  assert.equal(partiel.juste, false);
  assert.equal(partiel.points, 0.5);
  assert.equal(partiel.choisie, 'étape 2 : 3/4 = 9/12 ; étape 4 : 9/12 + 2/12 = 11/24');
  assert.deepEqual(partiel.detail, { choix: ['3/4 = 9/12', '9/12 + 2/12 = 11/24'] });
  assert.equal(corriger(q, [2, 1]).points, 0);
  // Réponse impossible (étape oubliée, proposition hors liste) : pas de réponse choisie.
  for (const r of [[0], [0, 2], [0, 0, 0], [-1, 0], [0.5, 0], 'x', null]) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
});

test('Kit : un exemple à étapes compte dans le score avec son crédit partiel, et son détail passe la validation de l\'appli', () => {
  const lu = lireQuiz({ objectifs: [1], questions: [quiz.questions[0], etapes] });
  const message = messageScore(lu, { q1: 0, e1: [1, 0] }, 'p.html', { e1: false });
  assert.equal(message.score, 75);
  const [, e1] = message.questions;
  assert.equal(e1.type, 'etapes');
  assert.equal(e1.juste, false);
  assert.equal(e1.points, 0.5);
  assert.deepEqual(e1.detail, { choix: ['3/4 = 3/12', '9/12 + 2/12 = 11/12'] });
  assert.deepEqual(lireResultats(message.questions), message.questions);
  for (const detail of [{ choix: 'x' }, { choix: [] }, {}]) assert.equal(Object.hasOwn(lireResultats([{ ...e1, detail }])[0], 'detail'), false, JSON.stringify(detail));
});

// Formats « réfléchis puis dévoile » et « meilleure explication » (spec #48, ticket #72).
const devoile = {
  id: 'd1', type: 'devoile', enonce: 'Pourquoi la lave refroidit-elle en sortant ?',
  reponse: 'Elle perd sa chaleur au contact de l’air.', explication: 'L’air est bien plus froid que la lave.',
};

test('Kit : « réfléchis puis dévoile » a une réponse à dévoiler ; sans elle, il est écarté', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [devoile, quiz.questions[0], quiz.questions[1]] }).questions;
  assert.equal(q.type, 'devoile');
  assert.equal(q.reponse, devoile.reponse);
  for (const mal of [{ ...devoile, reponse: '' }, { ...devoile, reponse: undefined }, { ...devoile, reponse: ['a'] }]) {
    assert.deepEqual(lireQuiz({ objectifs: [1], questions: [mal, quiz.questions[0]] }).questions.map((x) => x.id), ['q1']);
  }
});

test('Kit : « réfléchis puis dévoile » vaut juste si l\'Élève l\'avait, 0,5 à moitié, faux sinon', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [devoile, quiz.questions[0], quiz.questions[1]] }).questions;
  const avais = corriger(q, 'avais');
  assert.equal(avais.juste, true);
  assert.equal(avais.points, 1);
  assert.equal(avais.choisie, 'Je l’avais');
  assert.equal(avais.bonne, devoile.reponse);
  const moitie = corriger(q, 'moitie');
  assert.equal(moitie.juste, false);
  assert.equal(moitie.points, 0.5);
  assert.equal(moitie.choisie, 'À moitié');
  const pas = corriger(q, 'pas');
  assert.equal(pas.juste, false);
  assert.equal(pas.points, 0);
  assert.equal(pas.choisie, 'Je ne l’avais pas');
  for (const r of ['oui', 1, null, ['avais'], 'toString']) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
});

test('Kit : « réfléchis puis dévoile » reste minoritaire dans le score ; les questions en trop sont ignorées et signalées au prof', () => {
  const d = (n, extra = {}) => ({ ...devoile, id: `d${n}`, ...extra });
  const q = (n) => ({ ...quiz.questions[0], id: `q${n}` });
  // 3 questions vérifiables : au plus 2 « dévoile » comptées dans le score, les premières du quiz.
  const donnees = { objectifs: [1], questions: [d(1), q(1), d(2), q(2), d(3), q(3), d(4)] };
  assert.deepEqual(lireQuiz(donnees).questions.map((x) => x.id), ['d1', 'q1', 'd2', 'q2', 'q3']);
  const raison = 'trop de questions « devoile » : elles doivent rester moins nombreuses que les autres questions comptées dans le score';
  assert.deepEqual(questionsIgnorees(donnees), [{ id: 'd3', raison }, { id: 'd4', raison }]);
  // Une question bonus est hors score : elle n'est pas limitée et ne compte pas parmi les autres.
  assert.deepEqual(lireQuiz({ objectifs: [1], questions: [d(1, { bonus: true }), d(2, { bonus: true }), q(1), d(3)] }).questions.map((x) => x.id), ['d1', 'd2', 'q1']);
  // À égalité, ce n'est plus une minorité.
  assert.deepEqual(lireQuiz({ objectifs: [1], questions: [d(1), q(1)] }).questions.map((x) => x.id), ['q1']);
  // Seulement des « dévoile » : aucune question comptée, pas de quiz.
  assert.equal(lireQuiz({ objectifs: [1], questions: [d(1)] }), null);
  assert.deepEqual(questionsIgnorees({ objectifs: [1], questions: [d(1)] }).map((x) => x.id ?? null), ['d1', null]);
});

const explication = {
  id: 'e1', type: 'explication', enonce: 'Pourquoi la lave devient-elle noire en refroidissant ?',
  reponses: ['Elle se solidifie en roche', 'Elle brûle', 'La pluie la salit'], bonne: 0, explication: 'En refroidissant, elle devient une roche.',
};

test('Kit : « choisis la meilleure explication » se valide et se corrige comme un QCM, et garde son type', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [explication] }).questions;
  assert.equal(q.type, 'explication');
  assert.deepEqual(q.reponses, explication.reponses);
  assert.deepEqual(corriger(q, 0), { juste: true, points: 1, bonne: 'Elle se solidifie en roche', choisie: 'Elle se solidifie en roche', explication: explication.explication });
  assert.equal(corriger(q, 2).juste, false);
  assert.equal(corriger(q, 3).choisie, null);
  assert.equal(lireQuiz({ objectifs: [1], questions: [{ ...explication, bonne: 5 }] }), null);
});

test('Kit : dévoile et meilleure explication passent dans le message et la validation de l\'appli, sans Confiance pour dévoile', () => {
  const lu = lireQuiz({ objectifs: [1], questions: [explication, devoile, quiz.questions[0]] });
  const message = messageScore(lu, { e1: 0, d1: 'moitie', q1: 1 }, 'p.html', { e1: true, d1: true, q1: false });
  // Le souvenir dit par l'Élève remplace la Confiance : une Confiance reçue pour dévoile est ignorée.
  // (1 + 0,5 + 0) / 3 = 50 %.
  assert.equal(message.score, 50);
  const [e1, d1] = message.questions;
  assert.deepEqual(e1, { id: 'e1', type: 'explication', enonce: explication.enonce, choisie: 'Elle se solidifie en roche', bonne: 'Elle se solidifie en roche', juste: true, bonus: false, objectifs: [1], sur: true });
  assert.deepEqual(d1, { id: 'd1', type: 'devoile', enonce: devoile.enonce, choisie: 'À moitié', bonne: devoile.reponse, juste: false, points: 0.5, bonus: false, objectifs: [1] });
  assert.deepEqual(lireResultats(message.questions), message.questions);
});

// Formats de rappel actif (spec #48, ticket #71) : associer deux colonnes, classer dans des catégories.
const associer = {
  id: 'a1', type: 'associer', enonce: 'Relie chaque dieu à son domaine.',
  paires: [['Zeus', 'le ciel'], ['Poséidon', 'la mer'], ['Hadès', 'les Enfers'], ['Héphaïstos', 'la forge']],
  explication: 'Les trois frères se partagent le monde ; Héphaïstos est le forgeron.',
};

test('Kit : associer demande de 3 à 8 paires, sans doublon dans une colonne ; mal formé, il est écarté', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [associer] }).questions;
  assert.equal(q.type, 'associer');
  assert.deepEqual(q.paires, associer.paires);
  const malformes = [
    { ...associer, paires: associer.paires.slice(0, 2) },
    { ...associer, paires: [...associer.paires, ['Zeus', 'la foudre']] }, // même élément à gauche
    { ...associer, paires: [...associer.paires, ['Arès', 'la mer']] }, // même élément à droite
    { ...associer, paires: [...associer.paires, ['Arès']] },
    { ...associer, paires: [...associer.paires, ['Arès', '']] },
    { ...associer, paires: Array.from({ length: 9 }, (_, i) => [`g${i}`, `d${i}`]) },
    { ...associer, paires: 'Zeus : le ciel' },
  ];
  for (const m of malformes) assert.equal(lireQuiz({ questions: [quiz.questions[0], m] }).questions.length, 1, JSON.stringify(m));
});

test('Kit : corriger associer compte les paires justes, avec les paires choisies et les bonnes', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [associer] }).questions;
  // Réponse : pour chaque élément de gauche, l'index de l'élément de droite relié.
  assert.deepEqual(corriger(q, [0, 1, 2, 3]), {
    juste: true, points: 1,
    choisie: 'Zeus : le ciel ; Poséidon : la mer ; Hadès : les Enfers ; Héphaïstos : la forge',
    bonne: 'Zeus : le ciel ; Poséidon : la mer ; Hadès : les Enfers ; Héphaïstos : la forge',
    explication: associer.explication, detail: { paires: associer.paires },
  });
  // Deux paires inversées : 2 sur 4.
  const partiel = corriger(q, [1, 0, 2, 3]);
  assert.equal(partiel.juste, false);
  assert.equal(partiel.points, 0.5);
  assert.equal(partiel.choisie, 'Zeus : la mer ; Poséidon : le ciel ; Hadès : les Enfers ; Héphaïstos : la forge');
  assert.deepEqual(partiel.detail.paires[0], ['Zeus', 'la mer']);
  assert.equal(corriger(q, [3, 2, 1, 0]).points, 0);
  // Réponse impossible (élément de droite relié deux fois, paire oubliée, index hors colonne) : pas de réponse choisie.
  for (const r of [[0, 0, 2, 3], [0, 1, 2], [0, 1, 2, 4], 'Zeus', null]) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
});

const classer = {
  id: 'c1', type: 'classer', enonce: 'Range chaque animal dans sa classe.',
  categories: [
    { nom: 'Mammifères', elements: ['la baleine', 'la chauve-souris'] },
    { nom: 'Oiseaux', elements: ['le manchot', "l'autruche"] },
    { nom: 'Poissons', elements: ['le requin'] },
  ],
  explication: 'La baleine allaite ses petits ; le manchot a des plumes ; le requin respire par des branchies.',
};

test('Kit : classer demande de 2 à 4 catégories et de 3 à 12 éléments tous différents ; mal formé, il est écarté', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [classer] }).questions;
  assert.equal(q.type, 'classer');
  assert.deepEqual(q.categories, classer.categories);
  // Une catégorie peut rester vide (piège : rien n'y va), tant qu'il y en a au moins deux qui ne le sont pas.
  const avecVide = { ...classer, categories: [...classer.categories, { nom: 'Reptiles', elements: [] }] };
  assert.equal(lireQuiz({ questions: [avecVide] }).questions[0].categories.length, 4);
  const malformes = [
    { ...classer, categories: [classer.categories[0]] },
    { ...classer, categories: [...avecVide.categories, { nom: 'Insectes', elements: ['la fourmi'] }] }, // 5 catégories
    { ...classer, categories: [{ nom: 'A', elements: ['x', 'y', 'z'] }, { nom: 'B', elements: [] }] }, // une seule non vide
    { ...classer, categories: [{ nom: 'A', elements: ['x'] }, { nom: 'B', elements: ['y'] }] }, // 2 éléments
    { ...classer, categories: [...classer.categories, { nom: 'Mammifères', elements: ['le chat'] }] }, // même nom
    { ...classer, categories: [...classer.categories, { nom: 'Reptiles', elements: ['le requin'] }] }, // même élément
    { ...classer, categories: [...classer.categories, { nom: '', elements: ['le lézard'] }] },
    { ...classer, categories: [...classer.categories, { nom: 'Reptiles', elements: 'le lézard' }] },
    { ...classer, categories: [{ nom: 'A', elements: Array.from({ length: 7 }, (_, i) => `a${i}`) }, { nom: 'B', elements: Array.from({ length: 6 }, (_, i) => `b${i}`) }] },
    { ...classer, categories: { Mammifères: ['la baleine'] } },
  ];
  for (const m of malformes) assert.equal(lireQuiz({ questions: [quiz.questions[0], m] }).questions.length, 1, JSON.stringify(m));
});

test('Kit : corriger classer compte les éléments bien rangés, avec le rangement choisi et le bon', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [classer] }).questions;
  // Réponse : pour chaque élément, dans l'ordre où le prof les a écrits (catégorie par catégorie), l'index de la
  // catégorie où l'Élève l'a rangé.
  const bonne = 'Mammifères : la baleine, la chauve-souris ; Oiseaux : le manchot, l\'autruche ; Poissons : le requin';
  assert.deepEqual(corriger(q, [0, 0, 1, 1, 2]), {
    juste: true, points: 1, choisie: bonne, bonne, explication: classer.explication, detail: { categories: classer.categories },
  });
  // La chauve-souris chez les oiseaux, le requin aussi : 3 sur 5. Une catégorie laissée vide est notée « — ».
  const partiel = corriger(q, [0, 1, 1, 1, 1]);
  assert.equal(partiel.juste, false);
  assert.equal(partiel.points, 0.6);
  assert.equal(partiel.choisie, 'Mammifères : la baleine ; Oiseaux : la chauve-souris, le manchot, l\'autruche, le requin ; Poissons : —');
  assert.deepEqual(partiel.detail.categories[2], { nom: 'Poissons', elements: [] });
  assert.equal(corriger(q, [2, 2, 0, 0, 1]).points, 0);
  // Réponse impossible (élément oublié, catégorie inexistante) : pas de réponse choisie.
  for (const r of [[0, 0, 1, 1], [0, 0, 1, 1, 3], [0, 0, 1, 1, 0.5], 'Mammifères', null]) assert.equal(corriger(q, r).choisie, null, JSON.stringify(r));
});

test('Kit : associer et classer comptent leur crédit partiel dans le score, et leur détail passe la validation de l\'appli', () => {
  const lu = lireQuiz({ objectifs: [1], questions: [quiz.questions[0], associer, classer] });
  const message = messageScore(lu, { q1: 0, a1: [1, 0, 2, 3], c1: [0, 1, 1, 1, 1] }, 'p.html', { a1: true, c1: false });
  // (1 + 0,5 + 0,6) / 3 = 70 %.
  assert.equal(message.score, 70);
  const [, a1, c1] = message.questions;
  assert.deepEqual(a1, {
    id: 'a1', type: 'associer', enonce: associer.enonce, choisie: 'Zeus : la mer ; Poséidon : le ciel ; Hadès : les Enfers ; Héphaïstos : la forge',
    bonne: 'Zeus : le ciel ; Poséidon : la mer ; Hadès : les Enfers ; Héphaïstos : la forge', juste: false, points: 0.5,
    detail: { paires: [['Zeus', 'la mer'], ['Poséidon', 'le ciel'], ['Hadès', 'les Enfers'], ['Héphaïstos', 'la forge']] },
    bonus: false, objectifs: [1], sur: true,
  });
  assert.equal(c1.type, 'classer');
  assert.equal(c1.points, 0.6);
  assert.deepEqual(lireResultats(message.questions), message.questions);
  // Un détail mal formé est écarté, le résultat reste.
  const malformes = [
    { ...a1, detail: { paires: [['Zeus']] } },
    { ...a1, detail: { paires: 'Zeus : la mer' } },
    { ...c1, detail: { categories: [{ nom: 'Mammifères', elements: 'la baleine' }] } },
    { ...c1, detail: { categories: [{ elements: ['la baleine'] }] } },
  ].map((r, i) => ({ ...r, id: `m${i}` }));
  for (const r of lireResultats(malformes)) assert.equal(Object.hasOwn(r, 'detail'), false, r.id);
});

test('Kit : chaque format connaît la réponse entièrement juste, que le rendu montre après « Je ne sais pas »', () => {
  const lu = lireQuiz({ objectifs: [1], questions: [quiz.questions[0], trous, ordre, etapes, devoile, { ...explication, id: 'x1' }, associer, classer] });
  assert.equal(lu.questions.length, 8);
  for (const q of lu.questions) assert.equal(corriger(q, reponseAttendue(q)).juste, true, q.type);
  // Pour un format à plusieurs éléments, c'est la réponse que l'Élève aurait donnée en touchant les bons éléments.
  assert.deepEqual(reponseAttendue(lu.questions.find((q) => q.type === 'ordre')), [0, 1, 2, 3]);
});

test('Kit : les raisons de signalement forment une liste fermée de trois valeurs, avec leur libellé pour l\'Élève et pour le prof (#146)', () => {
  assert.deepEqual(RAISONS_SIGNALEMENT.map((r) => r.id), ['reponse-fausse', 'pas-claire', 'image-differente']);
  assert.deepEqual(RAISONS_SIGNALEMENT.map((r) => r.libelle), ['La bonne réponse me semble fausse', 'La question n’est pas claire', 'L’image ne correspond pas']);
  assert.equal(raisonSignalement('pas-claire').pourLeProf, 'la question n\'est pas claire');
  for (const inconnue of ['au-hasard', '', undefined, null, 2, '__proto__', 'constructor']) assert.equal(raisonSignalement(inconnue), null, String(inconnue));
  assert.equal(MESSAGE_SIGNALEMENT, 'Merci, le prof va la revoir.');
});

// « Pourquoi c'est faux » (spec #145, ticket #149) : une raison courte par réponse fausse d'un QCM.
const avecRaisons = {
  id: 'r1', enonce: 'Par où sort la lave ?', reponses: ['Par le cratère', 'Par les racines', 'Par les nuages'], bonne: 0,
  raisons: [null, 'Les racines sont sous terre : la lave en sort au contraire.', 'Les nuages sont dans le ciel, pas dans le volcan.'],
  explication: 'Par la cheminée puis le cratère.',
};

test('Kit : la raison de la réponse fausse choisie est donnée à la correction, pas pour une réponse juste ni après « Je ne sais pas »', () => {
  const [q] = lireQuiz({ objectifs: [1], questions: [avecRaisons] }).questions;
  assert.deepEqual(q.raisons, avecRaisons.raisons);
  assert.equal(corriger(q, 1).raison, avecRaisons.raisons[1]);
  assert.equal(corriger(q, 2).raison, avecRaisons.raisons[2]);
  assert.equal(Object.hasOwn(corriger(q, 0), 'raison'), false);
  assert.equal(Object.hasOwn(corriger(q, JE_NE_SAIS_PAS), 'raison'), false);
  // Le même format sert au type « explication ».
  const [e] = lireQuiz({ objectifs: [1], questions: [{ ...avecRaisons, type: 'explication' }] }).questions;
  assert.equal(corriger(e, 1).raison, avecRaisons.raisons[1]);
});

test('Kit : une raison mal formée est ignorée, la question reste ; une page sans raisons est inchangée', () => {
  const lire = (raisons) => lireQuiz({ objectifs: [1], questions: [{ ...avecRaisons, raisons }] }).questions[0];
  // Pas une liste, ou pas de la longueur des réponses : toutes ignorées.
  for (const raisons of ['parce que', { 1: 'x' }, ['seulement une'], [null, 'a', 'b', 'c']]) {
    const q = lire(raisons);
    assert.ok(q, JSON.stringify(raisons));
    assert.equal(Object.hasOwn(q, 'raisons'), false, JSON.stringify(raisons));
  }
  // Une entrée mal formée est ignorée seule ; une raison attachée à la bonne réponse l'est aussi.
  assert.deepEqual(lire(['Elle est juste', 42, 'Les nuages sont dans le ciel.']).raisons, [null, null, 'Les nuages sont dans le ciel.']);
  assert.equal(Object.hasOwn(lire([null, 42, '  ']), 'raisons'), false);
  const [sans] = lireQuiz({ objectifs: [1], questions: [{ ...avecRaisons, raisons: undefined }] }).questions;
  assert.equal(Object.hasOwn(sans, 'raisons'), false);
  assert.equal(Object.hasOwn(corriger(sans, 1), 'raison'), false);
});

test('Kit : le quiz d\'une page invite à deviner (« Je ne sais pas » au second plan) ; le Pré-test non, et le résultat ne change pas', () => {
  const brut = { objectifs: [1], questions: [{ id: 'a', enonce: 'Q ?', reponses: ['x', 'y'], bonne: 0, explication: 'e' }] };
  const page = lireQuiz(brut);
  const pretest = lireQuiz({ ...brut, pretest: true });
  assert.equal(inviterADeviner(page), true);
  assert.equal(inviterADeviner(pretest), false, 'le Pré-test garde sa présentation');
  assert.equal(INVITATION_A_DEVINER, 'Pas sûr ? Devine, puis dis « pas sûr »');
  // « Je ne sais pas » envoie le même résultat qu'avant : jeNeSaisPas, fausse, sans Confiance.
  const m = messageScore(page, { a: JE_NE_SAIS_PAS }, 'p.html', {});
  assert.equal(m.questions[0].jeNeSaisPas, true);
  assert.equal(m.questions[0].juste, false);
  assert.equal('sur' in m.questions[0], false);
});

test('Kit : le rendu d\'une question n\'invite à deviner que si on le lui demande (Révisions du jour inchangées)', async () => {
  const lire = (f) => fs.readFile(new URL(`../public/${f}`, import.meta.url), 'utf8');
  const [question, quiz, app] = await Promise.all([lire('kit/v1/question.js'), lire('kit/v1/quiz.js'), lire('app.js')]);
  assert.match(question, /inviterADeviner = false/, 'par défaut : présentation d\'avant');
  assert.match(quiz, /inviterADeviner: inviterADeviner\(quiz\)/);
  const debut = app.indexOf('rendreQuestion(q, {');
  assert.doesNotMatch(app.slice(debut, debut + 900), /inviterADeviner/);
});
