import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consignesPropositions, consignesLecon, extraireChoix, actionApresQuiz, actionRetourQuiz, promptDemarrageLibre, consignePremierTour, consigneRebond, preambuleRelais, REBONDS, DOSSIER_KIT, FORMATS_RAPPEL_ACTIF, consigneImagesRetirees, jetonRefuse, ideesFaussesRecurrentes, consigneIdeesFausses, choixElargir, missionAElargir, estLeconScolaire, estAuBoutDeSaMission, consigneQuestionsFragiles, EXEMPLE_COMPOSANT, EXEMPLES_RAPPEL_ACTIF, consigneCorrectionQuiz, consigneNouveauDocument, consigneRecalage } from '../lib/agent.js';
import { questionsIgnorees } from '../public/kit/v1/quiz-logique.js';
import { extraireFigure, textesDeTrous } from '../public/kit/v1/figure-logique.js';
import fs from 'node:fs';
import path from 'node:path';

const profil = { pseudo: 'Zoé', age: 11, niveau: 'Primaire 6' };

test('Réponses proposées : la ligne CHOIX est retirée du texte et découpée', () => {
  assert.deepEqual(extraireChoix('Salut !\n\nPourquoi les tornades ?\nCHOIX: Un exposé | Un devoir |  Simple curiosité '), {
    texte: 'Salut !\n\nPourquoi les tornades ?',
    choix: ['Un exposé', 'Un devoir', 'Simple curiosité'],
  });
});

test('Réponses proposées : aucune sans ligne CHOIX, 4 au plus, casse et ** tolérés', () => {
  assert.deepEqual(extraireChoix('Ta page est prête.'), { texte: 'Ta page est prête.' });
  assert.deepEqual(extraireChoix('Alors ?\n**Choix :** a | b | c | d | e | |').choix, ['a', 'b', 'c', 'd']);
  assert.deepEqual(extraireChoix('CHOIX:'), { texte: '' });
});

test('action après un quiz : en révision Revoir sous 80 %, sinon Défi ; en Leçon libre toujours Étape suivante', () => {
  assert.equal(actionApresQuiz(79, 'revision'), 'revoir');
  assert.equal(actionApresQuiz(40, 'libre'), 'suivante');
  assert.equal(actionApresQuiz(0, 'libre'), 'suivante');
  assert.equal(actionApresQuiz(79, 'libre'), 'suivante');
  assert.equal(actionApresQuiz(80, 'revision'), 'defi');
  assert.equal(actionApresQuiz(95, 'libre'), 'suivante');
});

test('Retour de quiz : un Défi réussi en révision termine la Leçon, sinon même action qu\'après un quiz', () => {
  assert.equal(actionRetourQuiz(80, 'revision', true), 'terminee');
  assert.equal(actionRetourQuiz(100, 'revision', true), 'terminee');
  assert.equal(actionRetourQuiz(79, 'revision', true), 'revoir'); // Défi raté
  assert.equal(actionRetourQuiz(90, 'revision', false), 'defi'); // quiz ordinaire réussi
  assert.equal(actionRetourQuiz(90, 'libre', true), 'suivante'); // une Leçon libre n'est jamais terminée
  assert.equal(actionRetourQuiz(50, 'libre', false), 'suivante'); // pas de Revoir en Leçon libre
  assert.equal(actionRetourQuiz(50, 'libre', true), 'suivante');
});

test('Retour de quiz en phase Réviser d\'une Leçon libre : règles d\'une révision, puis Étape suivante après le Défi réussi', () => {
  assert.equal(actionRetourQuiz(79, 'libre', false, true), 'revoir');
  assert.equal(actionRetourQuiz(80, 'libre', false, true), 'defi');
  assert.equal(actionRetourQuiz(60, 'libre', true, true), 'revoir'); // Défi raté
  assert.equal(actionRetourQuiz(80, 'libre', true, true), 'suivante'); // Défi réussi : fin de la phase
  // Leçon de révision : la phase Réviser ne change rien, un Défi réussi la termine toujours.
  assert.equal(actionRetourQuiz(90, 'revision', true, true), 'terminee');
  assert.equal(actionRetourQuiz(50, 'revision', false, true), 'revoir');
});

test('consigne d\'Étape suivante : rappelle au prof le titre annoncé, s\'il est connu', () => {
  const consigne = consigneRebond('suivante', { ensuite: 'Les volcans endormis' });
  assert.match(consigne, /Rebond : Étape suivante/);
  assert.match(consigne, /« Les volcans endormis »/);
  assert.equal(consigneRebond('suivante', { ensuite: null }), REBONDS.suivante.consigne);
  assert.equal(consigneRebond('revoir', { ensuite: 'Les volcans endormis' }), REBONDS.revoir.consigne);
});

test('consigne de Réviser en Leçon libre : une page de révision des pages déjà vues, avec son quiz et son Dépassement', () => {
  const consigne = consigneRebond('reviser', { mode: 'libre' });
  assert.match(consigne, /Rebond : Réviser/);
  assert.match(consigne, /page de révision des pages déjà vues/);
  assert.match(consigne, /mini-quiz/);
  assert.doesNotMatch(consigne, /ni Dépassement|pas de Dépassement/);
  assert.match(consigne, /Pour aller plus loin/);
  assert.doesNotMatch(consigne, /Document source/);
  assert.equal(consigneRebond('reviser', { mode: 'revision' }), REBONDS.reviser.consigne);
});

test('Rebonds : une phrase lisible de l\'Élève et une consigne au prof par action fermée', () => {
  assert.deepEqual(Object.keys(REBONDS), ['revoir', 'defi', 'suivante', 'commencer', 'reviser']);
  assert.match(REBONDS.revoir.consigne, /Rebond : Revoir/);
  assert.match(REBONDS.revoir.consigne, /raté/);
  assert.match(REBONDS.defi.consigne, /Rebond : Défi/);
  assert.match(REBONDS.defi.consigne, /plus difficile/);
  assert.match(REBONDS.suivante.consigne, /Rebond : Étape suivante/);
  assert.match(REBONDS.suivante.consigne, /même Leçon/);
  assert.equal(REBONDS.reviser.phrase, '📚 Je veux réviser.');
  assert.match(REBONDS.reviser.consigne, /Rebond : Réviser/);
  assert.match(REBONDS.reviser.consigne, /page de révision/);
  assert.match(REBONDS.reviser.consigne, /fidèle au Document source/);
  assert.match(REBONDS.reviser.consigne, /sources\//);
  assert.match(REBONDS.reviser.consigne, /tous ses Objectifs/);
  assert.match(REBONDS.reviser.consigne, /Pour aller plus loin/);
  for (const { phrase, consigne } of Object.values(REBONDS)) {
    assert.ok(phrase.length > 0);
    assert.match(consigne, /Crée/);
    assert.doesNotMatch(phrase + consigne, /leçon suivante/i);
  }
});

test('les consignes de Leçon ne parlent pas de « Leçon suivante »', () => {
  assert.doesNotMatch(consignesLecon(profil), /leçon suivante/i);
  assert.match(consignesLecon(profil), /Étape suivante/);
});

test('consignes de Leçon : en Leçon libre, le prof écrit dans lesson.json le titre de la page qu\'il prévoit ensuite', () => {
  assert.match(consignesLecon(profil), /En Leçon libre, chaque fois que tu crées une page de leçon, mets aussi à jour dans lesson.json le champ "ensuite"/);
});

test('consignes de Leçon : toute nouvelle page utilise le Kit, documenté, sans quiz ni style de base réécrits', () => {
  const consignes = consignesLecon(profil);
  assert.match(consignes, /\/kit\/v1\/quiz\.js/);
  assert.match(consignes, /\/kit\/v1\/base\.css/);
  assert.match(consignes, /id="cartable-quiz"/);
  assert.ok(consignes.includes(path.join(DOSSIER_KIT, 'v1', 'LISEZMOI.md')));
  assert.match(consignes, /n'écris jamais ton propre quiz/i);
  assert.match(consignes, /propres au sujet/);
  // Le Kit envoie le score : le prof n'a plus à écrire l'envoi.
  assert.doesNotMatch(consignes, /postMessage/);
});

test('consignes de Leçon : pas de saisie libre, Réponses proposées sur une ligne CHOIX', () => {
  const consignes = consignesLecon(profil);
  assert.match(consignes, /ne peut pas écrire/);
  assert.match(consignes, /CHOIX: /);
  assert.doesNotMatch(consignes, /panneau de droite/);
});

test('démarrage d\'une Leçon libre : le sujet, puis la consigne de cadrage avec des sujets voisins en CHOIX', () => {
  const prompt = promptDemarrageLibre('les volcans');
  assert.ok(prompt.startsWith('les volcans\n'));
  assert.match(prompt, /inadapté à l'âge/);
  assert.match(prompt, /choquant/);
  assert.match(prompt, /ni page ni lesson\.json/);
  assert.match(prompt, /une phrase bienveillante/);
  assert.match(prompt, /CHOIX: .*3 ou 4 sujets voisins/);
  assert.match(prompt, /Je ne sais pas/);
});

test('consignes de Leçon : pas de consigne de cadrage du sujet', () => {
  assert.doesNotMatch(consignesLecon(profil), /choquant/);
});

test('consignes des Propositions : uniquement des originaux sans Leçon, au nombre réglé', () => {
  const consignes = consignesPropositions({ ...profil, nombrePropositions: 6 }, []);
  assert.match(consignes, /11 ans/);
  assert.match(consignes, /Primaire 6/);
  assert.match(consignes, /6 sujets originaux/);
  assert.doesNotMatch(consignes, /"suite"/);
});

test('consignes des Propositions : suites et originaux répartis par l\'agent, d\'après le titre, la Catégorie et la Maîtrise des Leçons', () => {
  const consignes = consignesPropositions({ ...profil, nombrePropositions: 5 }, [
    { titre: 'Les volcans', categorie: 'Sciences', maitrise: { pourcentage: 85, palier: 'bien en tête' } },
    { titre: 'Les fractions', categorie: 'Mathématiques', maitrise: null },
  ]);
  assert.match(consignes, /5 sujets de nouvelles Leçons/);
  assert.doesNotMatch(consignes, /\b4 sujets/);
  assert.match(consignes, /Les volcans \(Sciences\) : Maîtrise 85 %, bien en tête/);
  assert.match(consignes, /Les fractions \(Mathématiques\) : Maîtrise pas encore évaluée/);
  assert.match(consignes, /"suite"/);
});

test('consignes des Propositions : 2 au programme scolaire du Niveau de scolarité, même quand il n\'y en a que 2', () => {
  for (const lecons of [[], [{ titre: 'Les volcans', categorie: 'Sciences', maitrise: null }]]) {
    const consignes = consignesPropositions({ ...profil, nombrePropositions: 2 }, lecons);
    assert.match(consignes, /2 sujets/);
    assert.match(consignes, /Exactement 2 d'entre eux sont au programme scolaire officiel de Primaire 6/);
    assert.match(consignes, /"auProgramme": true ou false/);
  }
});

test('consignes des Propositions : sans titres déjà proposés, pas de consigne de variété', () => {
  for (const dejaProposes of [undefined, []]) {
    assert.doesNotMatch(consignesPropositions({ ...profil, nombrePropositions: 4 }, [], dejaProposes), /déjà proposés/);
  }
});

test('la Catégorie « Numérique » est dans la liste donnée à l\'agent, avant « Autre », et sa consigne la distingue de « Sciences »', () => {
  for (const consigne of [consignesPropositions({ ...profil, nombrePropositions: 4 }, [], []), consignesLecon(profil)]) {
    assert.match(consigne, /Arts, Numérique, Autre/);
    assert.match(consigne, /« Numérique » couvre l'informatique, le matériel, les réseaux et la sécurité/);
  }
});

test('consignes des Propositions : « D\'autres idées » liste les titres déjà proposés et demande d\'autres matières et d\'autres angles, suites comprises', () => {
  const consignes = consignesPropositions({ ...profil, nombrePropositions: 4 }, [{ titre: 'Les volcans', categorie: 'Sciences', maitrise: null }], ['Les dinosaures', 'Les pyramides']);
  assert.match(consignes, /déjà proposés/);
  assert.match(consignes, /- Les dinosaures\n- Les pyramides/);
  assert.match(consignes, /même reformulé/);
  assert.match(consignes, /d'autres matières/);
  assert.match(consignes, /d'autres angles/);
  assert.match(consignes, /suites/);
});

test('consignes des Propositions : des accroches qui tutoient l\'Élève, en une phrase courte adaptée à son âge', () => {
  for (const lecons of [[], [{ titre: 'Les volcans', categorie: 'Sciences', maitrise: null }]]) {
    const consignes = consignesPropositions({ ...profil, nombrePropositions: 4 }, lecons);
    assert.match(consignes, /accroche[^\n]*tutoie l'élève/);
    assert.match(consignes, /jamais « vous »/);
    assert.match(consignes, /une phrase courte/);
    assert.match(consignes, /adaptée à son âge/);
  }
});

test('consignes : Étape suivante est une page nouvelle choisie selon la zone proximale ; Revoir est réservé à la révision', () => {
  const consignes = consignesLecon(profil);
  assert.match(consignes, /Étape suivante[^.]*page nouvelle[^.]*zone proximale/);
  assert.match(consignes, /Leçon libre[^.]*toujours[^.]*Étape suivante/);
  assert.match(consignes, /Revoir[^.]*Leçon de révision/);
  assert.match(REBONDS.suivante.consigne, /page nouvelle/);
  assert.match(REBONDS.suivante.consigne, /zone proximale/);
  assert.match(REBONDS.suivante.consigne, /raté/);
});

test('consignes : en mathématiques, exemple résolu, puis étapes retirées une à une, puis exercices mélangés, sans clavier', () => {
  const consignes = consignesLecon(profil);
  const maths = consignes.split('\n').find((l) => l.startsWith('En mathématiques'));
  assert.ok(maths, consignes);
  assert.match(maths, /exemple entièrement résolu[^.]*puis[^.]*étape[^.]*une[^.]*puis[^.]*mélang/);
  assert.match(maths, /"etapes"/);
  assert.match(maths, /erreurs fréquentes/);
  assert.match(maths, /jamais au clavier/);
});

test('consignes : quiz proportionné à la page, une question comptée par idée-clé, de 3 à 6, rappel actif et visuel compris', () => {
  const lignes = consignesLecon(profil).split('\n');
  const nombre = lignes.find((l) => l.startsWith('Nombre de questions'));
  assert.ok(nombre, lignes.join('\n'));
  assert.match(nombre, /une question comptée par idée-clé de la page/);
  assert.match(nombre, /entre 3 et 6/);
  assert.match(nombre, /rappel actif et la question sur le visuel font partie de ce nombre/);
  assert.match(nombre, /une même question peut remplir les deux/);
  assert.match(nombre, /pas[^.]*tous les formats/);
  assert.match(nombre, /pas interrogée deux fois[^.]*Révisions du jour/);
  assert.match(nombre, /chaque Objectif[^.]*au moins une question comptée/i);
  // Les obligations de rappel actif et de visuel renvoient au nombre, sans s'y ajouter.
  assert.match(lignes.find((l) => l.startsWith('Rappel actif')), /parmi les questions comptées/);
  assert.match(lignes.find((l) => l.startsWith('Visuels')), /parmi les questions comptées/);
});

test('consignes : le Dépassement demande 1 question bonus, partout où il est demandé ; plus jamais « 2 ou 3 questions bonus »', () => {
  const avecDepassement = [
    consignesLecon(profil),
    consigneRebond('commencer', { mode: 'revision' }),
    consigneRebond('reviser', { mode: 'revision' }),
    consigneRebond('reviser', { mode: 'libre' }),
  ];
  for (const consigne of avecDepassement) assert.match(consigne, /1 question bonus/, consigne);
  const toutes = [
    ...avecDepassement,
    ...Object.keys(REBONDS).flatMap((action) => [consigneRebond(action, { mode: 'libre' }), consigneRebond(action, { mode: 'revision' })]),
    consignePremierTour('libre'),
    consignePremierTour('revision'),
  ];
  for (const consigne of toutes) assert.doesNotMatch(consigne, /2 ou 3 questions bonus|questions bonus \(🚀\) hors score/, consigne);
});

test('consignes : Revoir, une question par question ratée, reformulée, entre 2 et 6 ; Défi, plus difficile sans plus de questions', () => {
  assert.match(REBONDS.revoir.consigne, /une question par question ratée du dernier quiz \(hors bonus\), reformulée, entre 2 et 6/);
  assert.match(REBONDS.revoir.consigne, /pas de Dépassement/);
  assert.match(REBONDS.defi.consigne, /entre 3 et 6 questions comptées/);
  assert.match(REBONDS.defi.consigne, /pas plus de questions/);
});

test('consigne du premier tour : le Pré-test garde ses trois questions', () => {
  for (const mode of ['libre', 'revision']) assert.match(consignePremierTour(mode), /de trois questions/);
});

test('Préambule de relais : la session neuve reçoit l\'état de la Leçon et la consigne de relire les fichiers de teach', () => {
  const texte = preambuleRelais({
    objectifs: [{ texte: 'Nommer les parties d’un volcan', atteint: true }, { texte: 'Expliquer une éruption', atteint: false }],
    scores: [
      { score: 50, page: '0001-volcans.html', date: '2026-10-01T10:00:00.000Z' },
      { score: 90, page: '0002-eruptions.html', date: '2026-10-02T10:00:00.000Z', objectifs: [1], bonus: { reussies: 1, total: 2 } },
    ],
    maitrise: { pourcentage: 72, palier: 'à consolider' },
    ensuite: 'Les volcans endormis',
    pages: ['0001-volcans.html', '0002-eruptions.html'],
    messages: [],
  });
  assert.match(texte, /session neuve/);
  assert.match(texte, /MISSION\.md/);
  assert.match(texte, /1\. Nommer les parties d’un volcan : atteint/);
  assert.match(texte, /2\. Expliquer une éruption : pas encore atteint/);
  assert.match(texte, /50 % \(0001-volcans\.html\) le 2026-10-01 ; 90 % \(0002-eruptions\.html\) le 2026-10-02/);
  assert.match(texte, /Maîtrise : 72 %, à consolider/);
  assert.match(texte, /Résultats du dernier quiz : 0002-eruptions\.html, 90 % ; questions bonus : 1 sur 2/);
  assert.match(texte, /« Les volcans endormis »/);
  assert.match(texte, /0001-volcans\.html, 0002-eruptions\.html/);
});

test('Préambule de relais : sans scores ni Objectifs, il demande de fixer les Objectifs ; une question en attente est rappelée', () => {
  const texte = preambuleRelais({
    objectifs: [], scores: [], maitrise: null, ensuite: null, pages: ['0001-volcans.html'],
    messages: [{ role: 'eleve', texte: 'ok' }, { role: 'agent', texte: 'Veux-tu aller plus loin ?', choix: ['Oui', 'Non'] }],
  });
  assert.doesNotMatch(texte, /Scores aux quiz|dernier quiz|annoncé/);
  assert.match(texte, /n'a pas encore d'Objectifs/);
  assert.match(texte, /« Veux-tu aller plus loin \? » \(réponses proposées : Oui \| Non\)/);
});

// Leçon dont le dernier quiz a des résultats par question (Kit) : une question ratée, une juste, une bonus ratée.
const leconAvecResultats = (mode = 'revision') => ({
  mode,
  scores: [
    { score: 30, page: '0001-volcans.html', date: '2026-10-01T10:00:00.000Z' },
    {
      score: 50, page: '0002-eruptions.html', date: '2026-10-02T10:00:00.000Z', bonus: { reussies: 0, total: 1 },
      questions: [
        { id: 'q1', enonce: 'Qu’est-ce que le magma ?', choisie: 'De la lave refroidie', bonne: 'De la roche fondue sous terre', juste: false, bonus: false, objectifs: [1] },
        { id: 'q2', enonce: 'Où sort la lave ?', choisie: 'Par le cratère', bonne: 'Par le cratère', juste: true, bonus: false, objectifs: [1] },
        { id: 'b1', enonce: 'Qu’est-ce qu’un geyser ?', choisie: 'Un volcan', bonne: 'Une source qui jaillit', juste: false, bonus: true, objectifs: [] },
      ],
    },
  ],
});

test('consigne de Rebond : chaque Rebond transmet les questions ratées du dernier quiz et les réponses choisies, et demande un encart en tête de page', () => {
  for (const action of ['revoir', 'defi', 'suivante', 'reviser']) {
    const consigne = consigneRebond(action, leconAvecResultats(action === 'suivante' ? 'libre' : 'revision'));
    assert.match(consigne, /Résultats du dernier quiz : 0002-eruptions\.html, 50 %/, action);
    assert.match(consigne, /« Qu’est-ce que le magma \? » : il a choisi « De la lave refroidie », la bonne réponse était « De la roche fondue sous terre »/, action);
    assert.match(consigne, /« Qu’est-ce qu’un geyser \? » \(bonus 🚀\) : il a choisi « Un volcan »/, action);
    assert.doesNotMatch(consigne, /Où sort la lave/, action); // les questions justes ne sont que comptées
    assert.match(consigne, /1 question juste sur 2/, action);
    assert.match(consigne, /commence par un court encart sur ce qu'il a raté/, action);
  }
  // Revoir reprend nommément les questions ratées.
  assert.match(consigneRebond('revoir', leconAvecResultats()), /reprends nommément chacune des questions ratées/);
  assert.doesNotMatch(consigneRebond('defi', leconAvecResultats()), /nommément/);
});

test('consigne de Rebond : sans résultats par question (anciennes Leçons), le score seul ; sans quiz, rien de plus', () => {
  const ancienne = { mode: 'revision', scores: [{ score: 40, page: 'p.html', date: '2026-10-01T10:00:00.000Z' }] };
  const consigne = consigneRebond('revoir', ancienne);
  assert.match(consigne, /Résultats du dernier quiz : p\.html, 40 %/);
  assert.doesNotMatch(consigne, /court encart|il a choisi/);
  assert.equal(consigneRebond('defi', { mode: 'revision', scores: [] }), REBONDS.defi.consigne);
  // Tout juste : pas d'encart sur ce qui a été raté.
  const parfait = { mode: 'revision', scores: [{ score: 100, page: 'p.html', date: '2026-10-01T10:00:00.000Z', questions: [{ id: 'q1', enonce: 'A ?', choisie: 'a', bonne: 'a', juste: true, bonus: false, objectifs: [] }] }] };
  assert.match(consigneRebond('defi', parfait), /Toutes ses réponses étaient justes/);
  assert.doesNotMatch(consigneRebond('defi', parfait), /court encart/);
});

test('Préambule de relais : les résultats par question du dernier quiz y figurent, sauf quand la consigne les porte déjà', () => {
  const lecon = { ...leconAvecResultats(), objectifs: [], maitrise: null, ensuite: null, pages: [], messages: [] };
  assert.match(preambuleRelais(lecon), /« Qu’est-ce que le magma \? » : il a choisi « De la lave refroidie »/);
  const sans = preambuleRelais(lecon, { resultatsQuiz: false });
  assert.match(sans, /Scores aux quiz/);
  assert.doesNotMatch(sans, /Résultats du dernier quiz|magma/);
});

test('Préambule de relais : après un quiz raté en partie, toute nouvelle page commence par l\'encart sur ce qui a été raté, une seule fois', () => {
  const lecon = { ...leconAvecResultats('libre'), objectifs: [], maitrise: null, ensuite: null, pages: [], messages: [] };
  const texte = preambuleRelais(lecon);
  assert.equal(texte.split('court encart sur ce qu\'il a raté').length, 2);
  assert.doesNotMatch(preambuleRelais(lecon, { resultatsQuiz: false }), /court encart/); // la consigne du Rebond le porte
  const parfait = { ...lecon, scores: [{ score: 100, page: 'p.html', date: '2026-10-01T10:00:00.000Z', questions: [{ id: 'q1', enonce: 'A ?', choisie: 'a', bonne: 'a', juste: true, bonus: false, objectifs: [] }] }] };
  assert.doesNotMatch(preambuleRelais(parfait), /court encart/);
});

test('Préambule de relais : après un Pré-test, ses résultats par question et les Objectifs « à confirmer », sans encart sur ce qui a été raté', () => {
  const pretest = { score: 50, page: '0001-devine.html', date: '2026-10-01T10:00:00.000Z', pretest: true, questions: [
    { id: 'q1', enonce: 'A ?', choisie: 'a', bonne: 'a', juste: true, bonus: false, objectifs: [1] },
    { id: 'q2', enonce: 'B ?', choisie: 'x', bonne: 'b', juste: false, bonus: false, objectifs: [2], sur: true },
  ] };
  const objectifs = [{ texte: 'Un', atteint: false, aConfirmer: true }, { texte: 'Deux', atteint: false, aConfirmer: false }];
  const texte = preambuleRelais({ objectifs, scores: [pretest], maitrise: null, pages: ['0001-devine.html'], messages: [] });
  assert.match(texte, /1\. Un : à confirmer \(réussi au Pré-test\)/);
  assert.match(texte, /2\. Deux : pas encore atteint/);
  assert.match(texte, /50 % \(0001-devine\.html\) \(Pré-test, hors score\)/);
  assert.match(texte, /- « A \? » \(Objectif 1\) : juste\./);
  assert.match(texte, /- « B \? » \(Objectif 2\) : il a choisi « x », la bonne réponse était « b », il était sûr\./);
  assert.match(texte, /À confirmer : 1 /);
  assert.doesNotMatch(texte, /court encart|Maîtrise/);
});

// « Remettre dans l'ordre » (#130) : réservé aux suites à un seul ordre juste, une fois par quiz au plus, hors Pré-test.
test('consignes : composant sur mesure (contrat, règles d\'usage, exemple complet), et la documentation du Kit dit la même chose', () => {
  const consignes = consignesLecon(profil);
  const debut = consignes.indexOf('\nComposant sur mesure (facultatif)');
  assert.ok(debut >= 0, 'rubrique absente');
  // La rubrique contient son exemple sur plusieurs lignes : elle va jusqu'à la consigne suivante.
  const rubrique = consignes.slice(debut, consignes.indexOf('\nEn mathématiques', debut));
  // Où il vit et comment la page le charge.
  assert.match(rubrique, /composants\//);
  assert.match(rubrique, /<script type="module">/);
  // Contrat de module : un conteneur reçu, ni saisie libre, ni réseau, jetons du Kit.
  assert.match(rubrique, /export default function/);
  assert.match(rubrique, /élément conteneur/);
  assert.match(rubrique, /saisie libre/);
  assert.match(rubrique, /réseau/);
  assert.match(rubrique, /--kit-/);
  // Règles d'usage.
  assert.match(rubrique, /au plus un par page/);
  assert.match(rubrique, /jamais dans le Pré-test ni dans une page Revoir/);
  assert.match(rubrique, /méthode, phénomène, proportion, processus/);
  assert.match(rubrique, /ni dans le score, ni dans les Étoiles, ni dans la Maîtrise/);
  assert.match(rubrique, /Aucune vérification/);
  // Exemple complet : le tirage au sort « ouvre 10 Prix ».
  assert.ok(rubrique.includes(EXEMPLE_COMPOSANT), 'exemple absent de la consigne');
  assert.match(EXEMPLE_COMPOSANT, /Ouvre 10 Prix/);
  assert.match(EXEMPLE_COMPOSANT, /aria-live/);
  assert.doesNotMatch(EXEMPLE_COMPOSANT, /#[0-9a-fA-F]{3,8}\b|fetch\(|<input|<textarea/);
  // La fin de la consigne du Kit renvoie à la rubrique au lieu d'autoriser sans cadre.
  assert.match(consignes, /rubrique « Composant sur mesure \(facultatif\) »/);
  // La documentation du Kit porte la même section et le même exemple.
  const doc = fs.readFileSync(path.join(DOSSIER_KIT, 'v1', 'LISEZMOI.md'), 'utf8');
  assert.match(doc, /^## Composant sur mesure$/m);
  assert.ok(doc.includes(EXEMPLE_COMPOSANT), 'exemple absent de la documentation du Kit');
  assert.match(doc, /au plus \*\*un par page\*\*/);
  assert.match(doc, /promu/i);
});

test('consignes : « ordre » réservé aux suites à un seul ordre juste, au plus une fois par quiz, et pas en tête des formats', () => {
  const rappel = consignesLecon(profil).split('\n').find((l) => l.startsWith('Rappel actif'));
  assert.ok(rappel.includes(FORMATS_RAPPEL_ACTIF.join(' ; ')), rappel);
  assert.doesNotMatch(FORMATS_RAPPEL_ACTIF[0], /"ordre"/);
  const ordre = FORMATS_RAPPEL_ACTIF.find((f) => f.startsWith('"ordre"'));
  assert.ok(ordre, FORMATS_RAPPEL_ACTIF.join('\n'));
  assert.match(ordre, /un seul ordre est juste et vérifiable dans la page/);
  assert.match(ordre, /chronologie datée/);
  assert.match(ordre, /jamais[^;]*liste de conseils/i);
  assert.match(ordre, /"classer"[^;]*"associer"[^;]*QCM[^;]*d'abord/);
  assert.match(ordre, /une question "ordre" au plus par quiz/);
  assert.match(ordre, /pas dans chaque quiz[^;]*varie les formats d'une page à l'autre/);
  assert.match(ordre, /pas les mêmes éléments qu'une question "ordre" d'une page précédente/);
});

// « Schéma à trous » (#287) : réservé aux schémas où la place d'un élément renseigne, un par quiz au plus, hors Pré-test.
test('consignes : « schema » réservé aux schémas où la place renseigne, avec le marquage dans le SVG, au plus un, pas au Pré-test', () => {
  const rappel = consignesLecon(profil).split('\n').find((l) => l.startsWith('Rappel actif'));
  const schema = FORMATS_RAPPEL_ACTIF.find((f) => f.startsWith('"schema"'));
  assert.ok(schema && rappel.includes(schema), FORMATS_RAPPEL_ACTIF.join('\n'));
  assert.match(schema, /la place d'un élément renseigne/);
  assert.match(schema, /jamais pour une liste d'éléments sans lien avec leur place/);
  assert.match(schema, /class="kit-place-<identifiant du trou>"/);
  assert.match(schema, /2 à 6 identifiants de trou[^;]*1 à 10/);
  assert.match(schema, /Au plus un par quiz, jamais dans le Pré-test/);
  assert.doesNotMatch(schema, /;/);
});

test('consigne du premier tour : pas de question « ordre » dans le Pré-test, plutôt un QCM ou « classer »', () => {
  for (const mode of ['libre', 'revision']) assert.match(consignePremierTour(mode), /pas de question "ordre" dans le Pré-test[^.]*QCM ou "classer"/i);
});

test('Images retirées : une image trop lourde se remplace par l\'image de partage réduite de sa source, les autres comme avant (#139)', () => {
  const lourde = consigneImagesRetirees([{ url: 'https://exemple.org/original.jpg', page: '0003-arc.html', raison: 'image trop lourde' }]).join('\n');
  assert.match(lourde, /https:\/\/exemple\.org\/original\.jpg \(0003-arc\.html\) : image trop lourde/);
  assert.match(lourde, /trop lourde[^\n]*image de partage[^\n]*og:image[^\n]*jamais le fichier original/);

  const morte = consigneImagesRetirees([{ url: 'https://exemple.org/x.png', page: '0002.html', raison: 'adresse morte (erreur 404)' }]).join('\n');
  assert.doesNotMatch(morte, /image de partage/);
  assert.match(morte, /par une autre image qui marche \(déclarée dans images\.json\) ou par un schéma SVG/);
});

test('Jeton refusé : reconnu aux messages d\'authentification, pas à un « 401 » sans rapport', () => {
  assert.ok(jetonRefuse('Invalid API key · Please run /login'));
  assert.ok(jetonRefuse('API Error: 401 {"type":"authentication_error"}'));
  assert.ok(jetonRefuse('OAuth token has expired'));
  assert.ok(jetonRefuse('Request failed with status 401 Unauthorized'));
  assert.ok(!jetonRefuse('La leçon compte 401 mots, c\'est trop long'));
  assert.ok(!jetonRefuse('Écris le fichier /login.html pour la page de connexion'));
  assert.ok(!jetonRefuse('Erreur 4012 sur la page'));
});

test('Idées fausses récurrentes : même réponse fausse au moins 2 fois, Variantes par leur texte, signalées exclues, 3 au plus, les plus récentes d’abord', () => {
  const r = (date, choisie, extra = {}) => ({ date, juste: false, sur: true, choisie, origine: 'quiz', ...extra });
  const q = (id, enonce, journal, extra = {}) => ({ id, page: '0001-p.html', contenu: { enonce }, journal, ...extra });
  const questions = [
    q('a', 'RAM ou SSD ?', [r('2026-11-01T10:00:00Z', 'SSD'), r('2026-11-03T10:00:00Z', 'SSD', { origine: 'revision', variante: 0 })]),
    q('b', 'Une seule fois', [r('2026-11-20T10:00:00Z', 'X'), r('2026-11-21T10:00:00Z', 'Y')]),
    q('c', 'Signalée', [r('2026-11-20T10:00:00Z', 'Z'), r('2026-11-21T10:00:00Z', 'Z')], { signalement: { raison: 'fausse' } }),
    q('d', 'Juste ne compte pas', [{ date: '2026-11-20T10:00:00Z', juste: true, choisie: 'J' }, r('2026-11-21T10:00:00Z', 'J')]),
    q('e', 'Trois fois', [r('2026-11-05T10:00:00Z', 'T'), r('2026-11-05T11:00:00Z', 'T'), r('2026-11-06T10:00:00Z', 'T')]),
    q('f', 'Récente', [r('2026-11-10T10:00:00Z', 'R'), r('2026-11-12T10:00:00Z', 'R')]),
    q('g', 'La plus récente', [r('2026-11-15T10:00:00Z', 'G'), r('2026-11-16T10:00:00Z', 'G')]),
  ];
  assert.deepEqual(ideesFaussesRecurrentes(questions).map(({ enonce, choisie, fois }) => [enonce, choisie, fois]), [
    ['La plus récente', 'G', 2], ['Récente', 'R', 2], ['Trois fois', 'T', 3],
  ]);
  assert.deepEqual(ideesFaussesRecurrentes(questions.slice(0, 4)).map(({ choisie, fois }) => [choisie, fois]), [['SSD', 2]]);
  const lignes = consigneIdeesFausses(questions).join('\n');
  assert.match(lignes, /« La plus récente » \(0001-p\.html\) : réponse fausse « G » choisie 2 fois/);
  assert.deepEqual(consigneIdeesFausses([]), []);
});

test('Préambule de relais : plus de traces fantômes (learning-records, NOTES.md), idées fausses transmises', () => {
  const r = (date) => ({ date, juste: false, sur: true, choisie: 'SSD', origine: 'quiz' });
  const texte = preambuleRelais({ objectifs: [], scores: [], pages: ['0001-p.html'], messages: [],
    questions: [{ id: 'a', page: '0001-p.html', contenu: { enonce: 'RAM ou SSD ?' }, journal: [r('2026-11-01T10:00:00Z'), r('2026-11-02T10:00:00Z')] }] });
  assert.doesNotMatch(texte, /learning-records|NOTES\.md/);
  assert.match(texte, /« RAM ou SSD \? » \(0001-p\.html\) : réponse fausse « SSD » choisie 2 fois/);
});

// #262 : en fin de Leçon libre, la suite prévue (`ensuite`) devient le premier bouton ; les autres pistes du prof suivent.
test('élargir une Leçon libre : « Continuer : <suite> », les autres pistes du prof, puis « J\'ai fini pour aujourd\'hui »', () => {
  const lecon = { mode: 'libre', objectifs: [{ texte: 'a', atteint: true }], ensuite: 'Deviner où part le ballon', scores: [{ score: 90, page: 'p' }] };
  assert.deepEqual(choixElargir(lecon), ['Continuer : Deviner où part le ballon', "J'ai fini pour aujourd'hui"]);
  // Le prof répète la suite prévue ou la fin : l'appli ne les garde qu'une fois, à leur place.
  assert.deepEqual(choixElargir(lecon, ['Continuer : Deviner où part le ballon', 'Les gardiens célèbres', 'Le football féminin', "Non, j'ai fini"]),
    ['Continuer : Deviner où part le ballon', 'Les gardiens célèbres', 'Le football féminin', "J'ai fini pour aujourd'hui"]);
  assert.equal(choixElargir(lecon, ['a', 'b', 'c', 'd']).length, 4);
  // Sans suite prévue : les pistes du prof, puis la fin ; sans piste non plus, rien d'imposé.
  assert.deepEqual(choixElargir({ ...lecon, ensuite: null }, ['Les gardiens célèbres', 'Le football féminin']), ['Les gardiens célèbres', 'Le football féminin', "J'ai fini pour aujourd'hui"]);
  assert.equal(choixElargir({ ...lecon, ensuite: null }), null);
  assert.equal(choixElargir({ ...lecon, objectifs: [{ texte: 'a', atteint: false }] }), null);
});

// Leçon « Désiré Doué » (milo, novembre 2026) : chaque élargissement reformulait l'Objectif atteint, cinq pages de suite.
test('élargir une Leçon libre : des pistes au choix, chacune sur un aspect que les Objectifs ne couvrent pas', () => {
  const lecon = { mode: 'libre', objectifs: [{ texte: 'Raconter son parcours', atteint: true }, { texte: 'Donner des faits pour dire s\'il est le meilleur', atteint: true }], scores: [{ score: 100, page: 'p' }] };
  const consigne = consigneRebond('suivante', lecon);
  assert.match(consigne, /1\. Raconter son parcours ; 2\. Donner des faits/);
  assert.match(consigne, /3 pistes au plus/);
  assert.match(consigne, /jamais une reformulation, une variante/);
  assert.match(consigne, /L'appli ajoute « J'ai fini pour aujourd'hui »/);
  assert.match(consigneRebond('suivante', { ...lecon, ensuite: 'Doué en équipe de France' }), /l'appli le met en première piste \(« Continuer : Doué en équipe de France »\)/);
});

test('mission à élargir : tous les Objectifs atteints et dernier vrai quiz réussi ; un quiz raté mène à l\'Étape suivante', () => {
  const lecon = { mode: 'libre', objectifs: [{ texte: 'a', atteint: true }], ensuite: 'Suite', scores: [{ score: 100, page: 'p1' }] };
  assert.equal(missionAElargir(lecon), true);
  const ratee = { ...lecon, scores: [...lecon.scores, { score: 71, page: 'p1' }] };
  assert.equal(missionAElargir(ratee), false);
  assert.equal(choixElargir(ratee, ['Autre piste']), null);
  assert.doesNotMatch(consigneRebond('suivante', ratee), /il a atteint tous ses Objectifs/);
  assert.match(consigneRebond('suivante', ratee), /retravaille ce qu'il a raté/);
  // Un Pré-test ne compte pas ; une Leçon de révision n'a pas de mission à élargir.
  assert.equal(missionAElargir({ ...lecon, scores: [...lecon.scores, { score: 0, page: 'p0', pretest: true }] }), true);
  assert.equal(missionAElargir({ ...lecon, mode: 'revision' }), false);
});

test('Questions fragiles : à reposer dans le quiz, sans leur consacrer la page', () => {
  const texte = consigneQuestionsFragiles([{ id: 'a', page: 'p', rappel: 0.3, contenu: { enonce: 'Fait ou opinion ?' } }]).join('\n');
  assert.match(texte, /une ou deux dans le quiz de la page/);
  assert.match(texte, /sans leur consacrer la page ni en faire un nouvel Objectif/);
});

test('consigne Nombres (#260) : Mathématiques ou Sciences, ou une Question avec un calcul ; absente sinon', async () => {
  const { consigneNombres } = await import('../lib/agent.js');
  assert.equal(consigneNombres({ categorie: 'Mathématiques' }).length, 1);
  assert.equal(consigneNombres({ categorie: 'Sciences' }).length, 1);
  assert.deepEqual(consigneNombres({ categorie: 'Histoire' }), []);
  assert.deepEqual(consigneNombres({}), []);
  const avecCalcul = { categorie: 'Numérique', questions: [{ contenu: { enonce: 'Combien font 3 × 4 ?' } }] };
  assert.match(consigneNombres(avecCalcul)[0], /à rebours/);
  const fraction = { categorie: 'Autre', questions: [{ contenu: { enonce: 'Quelle chance ?', reponses: ['3/15', '1/2'] } }] };
  assert.equal(consigneNombres(fraction).length, 1);
  assert.deepEqual(consigneNombres({ categorie: 'Histoire', questions: [{ contenu: { enonce: 'En 1066, qui gagne ?' } }] }), []);
  const sans = (enonce) => consigneNombres({ categorie: 'Histoire', questions: [{ contenu: { enonce } }] });
  for (const e of ['De 3-6 ans', 'À 10:30', 'Le 12/11, que fête-t-on ?', 'Le 12/11/1918', 'Entre 1914-1918']) assert.deepEqual(sans(e), [], e);
  for (const e of ['12 : 4 = ?', '7 - 2 ?', '2+2', 'Simplifie 3/15']) assert.equal(sans(e).length, 1, e);
});

// Relecture et formats exacts (spec #323, #324).
test('consignes : la consigne de relecture clôt les Visuels, partie « Composant sur mesure » comprise', () => {
  const lignes = consignesLecon(profil).split('\n');
  const i = lignes.findIndex((l) => l.startsWith('Avant de finir, relis'));
  assert.ok(i > lignes.findIndex((l) => l.startsWith('Visuels')), 'relecture avant les Visuels');
  const relecture = lignes.slice(i, i + 5).join('\n');
  for (const puce of ['- Schémas :', '- Quiz :', '- Question à deviner :', '- Composant sur mesure :']) assert.ok(relecture.includes(puce), puce);
  assert.match(relecture, /un angle droit fait vraiment 90°/);
  assert.match(relecture, /le composant n'utilise que les couleurs du Kit/);
});

test('consignes : plus de « banque de mots », chaque format de rappel actif a son mini-exemple JSON exact', () => {
  const consignes = consignesLecon(profil);
  assert.doesNotMatch(consignes.replaceAll('Banque de Questions', ''), /banque/i); // le terme du domaine reste, la « banque de mots » non
  assert.equal(FORMATS_RAPPEL_ACTIF.length, Object.keys(EXEMPLES_RAPPEL_ACTIF).length);
  for (const [type, exemple] of Object.entries(EXEMPLES_RAPPEL_ACTIF)) {
    assert.ok(consignes.includes(JSON.stringify(exemple)), type);
    assert.ok(FORMATS_RAPPEL_ACTIF.some((f) => f.includes(JSON.stringify(exemple))), type);
  }
  assert.ok(consignes.includes('{"type":"trous","texte":"La [photosynthèse] produit de l\'[oxygène].","intrus":["azote"]}'));
});

test('consignes : chaque mini-exemple passe le validateur du Kit sans question ignorée', () => {
  const page = '<figure class="kit-figure" id="schema-volcan"><svg viewBox="0 0 100 50"><text class="kit-place-cratere" x="5" y="5">cratère</text><text class="kit-place-cheminee" x="5" y="25">cheminée</text></svg><figcaption>Schéma</figcaption></figure>';
  const textesDeFigure = (id) => textesDeTrous(extraireFigure(page, id));
  for (const [type, exemple] of Object.entries(EXEMPLES_RAPPEL_ACTIF)) {
    // Un quiz par exemple (certains types sont uniques) : une question comptée « qcm » pour qu'il y ait un score.
    const qcm = (id) => ({ id, type: 'qcm', enonce: 'Question ?', reponses: ['a', 'b'], bonne: 0, explication: 'Parce que.' });
    const q = { id: 'q1', enonce: 'Énoncé ?', explication: 'Parce que.', ...exemple };
    assert.deepEqual(questionsIgnorees({ objectifs: [1], questions: [qcm('q0'), qcm('q2'), q] }, { textesDeFigure }), [], type);
  }
});

test('Quiz à corriger avant l\'Élève (#328) : la relance cite les questions ignorées par le Kit et les erreurs de forme, sans doublon pour un quiz illisible', () => {
  const ignorees = [
    { page: '0002-page.html', id: 't1', raison: 'question « trous » mal formée (voir son format dans LISEZMOI.md)' },
    { page: '0003-page.html', raison: 'quiz illisible (JSON mal formé) : il ne s’affiche pas' },
  ];
  const malFormes = [{ page: '0002-page.html', id: 'q2', raison: 'bonne-hors-reponses' }, { page: '0003-page.html', raison: 'illisible' }];
  const message = consigneCorrectionQuiz(ignorees, malFormes);
  assert.match(message, /^Quiz à corriger dans les pages que tu viens d'écrire, avant que l'élève les voie :/);
  assert.ok(message.includes('- 0002-page.html, t1 : question « trous » mal formée (voir son format dans LISEZMOI.md)'), message);
  assert.ok(message.includes('- 0002-page.html, q2 : « bonne » ne désigne aucune des réponses'), message);
  assert.equal(message.match(/0003-page\.html/g).length, 1, message);
  assert.match(message, /quiz illisible/);
  // Les formats exacts de la consigne servent de modèle ; le reste de la page ne bouge pas, et l'élève ne lit pas la réponse.
  assert.match(message, /Exemple exact/);
  assert.match(message, /rien d'autre/);
  assert.match(message, /l'élève ne lit pas ta réponse/);
  // Rien à corriger : pas de message.
  assert.equal(consigneCorrectionQuiz([], []), '');
});

test('Interro décrite : le Pré-test est tiré du contexte, pas d’un Document source', () => {
  const t = consignePremierTour('revision', null, { document: false });
  assert.match(t, /Pré-test[^\n]*tiré du contexte de la mission/);
  assert.doesNotMatch(t, /Document source|sources\//);
  assert.match(consignePremierTour('revision'), /tiré du Document source \(sources\/\)/);
});

test('Interro décrite sans document : Réviser et Commencer repartent des mots et des Objectifs, jamais du Document source', () => {
  const lecon = { mode: 'revision', sansDocument: true, interro: { categorie: 'Sciences', mots: 'les volcans' }, objectifs: [{ texte: 'Nommer les couches', atteint: false }] };
  for (const action of ['reviser', 'commencer']) {
    const t = consigneRebond(action, lecon);
    assert.match(t, /les volcans/);
    assert.match(t, /Objectifs/);
    assert.doesNotMatch(t, /Document source \(sources\//);
  }
  // Avec un document ajouté depuis (#343), la révision redevient fidèle à ce document.
  assert.match(consigneRebond('reviser', { ...lecon, sansDocument: false }), /fidèle au Document source \(sources\//);
});

// Objectif retiré (#346) : le numéro exposé (`numero`) fait foi, pas la position dans la liste.
test('Après un retrait d\'Objectif, les consignes numérotent par `numero` et non par position', () => {
  const objectifs = [{ texte: 'Les volcans', numero: 1, atteint: true }, { texte: 'Les séismes', numero: 3, atteint: false, aConfirmer: true }];
  assert.match(consigneNouveauDocument(['a.jpg'], objectifs), /1\. Les volcans ; 3\. Les séismes/);
  assert.match(consigneRecalage(['a.jpg'], objectifs), /1\. Les volcans ; 3\. Les séismes/);
  const lecon = { ...leconAvecResultats(), mode: 'revision', objectifs: [] };
  const pretest = { ...lecon, objectifs, scores: [{ score: 50, pretest: true, page: 'p.html', date: '2026-10-01T10:00:00.000Z', questions: [{ id: 'q1', enonce: 'A ?', choisie: 'a', bonne: 'b', juste: false, bonus: false, objectifs: [3] }] }] };
  const consigne = consigneRebond('revoir', pretest);
  assert.match(consigne, /À confirmer : 3 \(/);
  assert.doesNotMatch(consigne, /À confirmer : 2/);
});
