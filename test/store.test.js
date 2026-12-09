import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore, rebondsProposes, depassementReussi, etoilesLecon, nouvellesEtoiles, etoilesGagnees, fuseesLecon, fuseesDesPages, etoilesDesPages } from '../lib/store.js';

import { reprendreCompositions } from '../lib/cartes.js';

let dossier, store;

beforeEach(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-store-'));
  store = createStore(dossier);
  await store.creerEleve({ pseudo: 'Zoé', age: 10, niveau: 'Primaire 5' });
  // Le 4 octobre 2026 à 0 h 30, heure locale.
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 9, 4, 0, 30) });
});

afterEach(async () => {
  mock.timers.reset();
  await fs.rm(dossier, { recursive: true, force: true });
});

test('Cartes : au redémarrage, une carte « en composition » redevient « à composer » (essais gardés)', async () => {
  const carte = { lecon: 'a', titre: 'A', categorie: 'Sciences', objectifs: 3, jourAcquisition: '2026-10-03', etat: 'en-composition', essais: 1, calques: null, prete: null, retourne: null };
  const fichier = path.join(dossier, 'zoe', 'cartes.json');
  await fs.writeFile(fichier, JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: { a: carte }, paliers: {} }));
  await store.reprendreCartes(reprendreCompositions);
  const apres = JSON.parse(await fs.readFile(fichier, 'utf8')).cartes.a;
  assert.deepEqual([apres.etat, apres.essais], ['a-composer', 1]);
});

test('Leçon libre : identifiant date + sujet', async () => {
  const lecon = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  assert.equal(lecon.id, '2026-10-04-les-volcans');
});

test('Leçon libre : accents et ponctuation donnent un slug propre', async () => {
  const lecon = await store.creerLecon('zoe', { sujet: "L'été à Noël !", mode: 'libre' });
  assert.equal(lecon.id, '2026-10-04-l-ete-a-noel');
});

test('Leçon libre : sujet vide une fois converti donne « lecon »', async () => {
  const lecon = await store.creerLecon('zoe', { sujet: '🌋 ?!', mode: 'libre' });
  assert.equal(lecon.id, '2026-10-04-lecon');
});

test('Leçon libre : sujet très long tronqué sur un tiret, 60 caractères au plus, doublon compris', async () => {
  const sujet = 'Pourquoi les volcans entrent-ils en éruption et comment les scientifiques prévoient-ils les catastrophes ?';
  const premiere = await store.creerLecon('zoe', { sujet, mode: 'libre' });
  const seconde = await store.creerLecon('zoe', { sujet, mode: 'libre' });
  assert.equal(premiere.id, '2026-10-04-pourquoi-les-volcans-entrent-ils-en-eruption-et');
  assert.equal(seconde.id, '2026-10-04-pourquoi-les-volcans-entrent-ils-en-eruption-et-2');
  assert.equal(seconde.id.length, 60);
  assert.equal((await store.lireLecon('zoe', seconde.id)).sujet, sujet);
});

test('Leçon libre : un seul mot très long est coupé net', async () => {
  const lecon = await store.creerLecon('zoe', { sujet: 'a'.repeat(80), mode: 'libre' });
  assert.equal(lecon.id, `2026-10-04-${'a'.repeat(49)}`);
});

test('Deux créations simultanées sur le même sujet visent deux dossiers distincts', async () => {
  const lecons = await Promise.all([1, 2, 3].map(() => store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' })));
  assert.deepEqual(lecons.map((l) => l.id).sort(), ['2026-10-04-les-volcans', '2026-10-04-les-volcans-2', '2026-10-04-les-volcans-3']);
});

test('La date est la date locale de création, pas la date UTC', async (t) => {
  const tz = process.env.TZ;
  t.after(() => (tz === undefined ? delete process.env.TZ : (process.env.TZ = tz)));
  // UTC+14 : le 4 octobre à 0 h 30 locale est encore le 3 octobre en UTC.
  process.env.TZ = 'Pacific/Kiritimati';
  mock.timers.setTime(new Date(2026, 9, 4, 0, 30).getTime());
  assert.equal((await store.creerLecon('zoe', { sujet: 'Matin', mode: 'libre' })).id, '2026-10-04-matin');
  // UTC−7 : le 4 octobre à 23 h 30 locale est déjà le 5 octobre en UTC.
  process.env.TZ = 'America/Los_Angeles';
  mock.timers.setTime(new Date(2026, 9, 4, 23, 30).getTime());
  assert.equal((await store.creerLecon('zoe', { sujet: 'Soir', mode: 'libre' })).id, '2026-10-04-soir');
});

test('Leçon libre : les ligatures sont développées (œ → oe, æ → ae)', async () => {
  const lecon = await store.creerLecon('zoe', { sujet: 'Le cœur et l’ex æquo', mode: 'libre' });
  assert.equal(lecon.id, '2026-10-04-le-coeur-et-l-ex-aequo');
});

test('Une Leçon existante à l\'ancien format l-… se liste, se lit et reçoit des scores', async () => {
  const dir = path.join(store.elevesDir, 'zoe', 'lecons', 'l-mutm4ihi');
  await fs.mkdir(path.join(dir, 'lessons'), { recursive: true });
  const etat = { id: 'l-mutm4ihi', sujet: 'Les fractions', mode: 'libre', sessionId: 's-1', creee: '2026-09-01T10:00:00.000Z', derniereActivite: '2026-09-01T10:00:00.000Z', messages: [], scores: [] };
  await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
  await fs.writeFile(path.join(dir, 'lessons', '0001-fractions.html'), '<h1>Fractions</h1>');

  assert.deepEqual((await store.listerLecons('zoe')).map((l) => l.id), ['l-mutm4ihi']);
  assert.deepEqual((await store.lireLecon('zoe', 'l-mutm4ihi')).pages, ['0001-fractions.html']);
  await store.enregistrerScore('zoe', 'l-mutm4ihi', { score: 90 });
  assert.equal((await store.lireLecon('zoe', 'l-mutm4ihi')).maitrise.palier, 'bien en tête');
});

test('Leçon de révision : identifiant date + revision, suffixe -2 le même jour', async () => {
  const premiere = await store.creerLecon('zoe', { sujet: 'Révision', mode: 'revision' });
  const seconde = await store.creerLecon('zoe', { sujet: 'Révision', mode: 'revision' });
  assert.equal(premiere.id, '2026-10-04-revision');
  assert.equal(seconde.id, '2026-10-04-revision-2');
  assert.equal((await store.lireLecon('zoe', premiere.id)).mode, 'revision');
});

test('Nombre de Propositions : 4 par défaut, réglable de 2 à 10 à la création comme à la modification', async () => {
  assert.equal((await store.lireEleve('zoe')).nombrePropositions, 4);
  assert.equal((await store.creerEleve({ pseudo: 'Léo', age: 9, niveau: 'Primaire 4', nombrePropositions: 2 })).nombrePropositions, 2);
  assert.equal((await store.modifierProfil('zoe', { nombrePropositions: '10' })).nombrePropositions, 10);
  assert.equal((await store.modifierProfil('zoe', { age: 11 })).nombrePropositions, 10);
  for (const invalide of [1, 11, 3.5, 'beaucoup', '']) {
    await assert.rejects(store.modifierProfil('zoe', { nombrePropositions: invalide }), { status: 400, message: /Nombre de Propositions/ });
    await assert.rejects(store.creerEleve({ pseudo: 'Max', age: 9, niveau: 'Primaire 4', nombrePropositions: invalide }), { status: 400 });
  }
});

test('Nombre de Propositions : un Élève existant sans ce champ en a 4', async () => {
  const fichier = path.join(dossier, 'zoe', 'profil.json');
  const { nombrePropositions, ...ancien } = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify(ancien));
  assert.equal((await store.lireEleve('zoe')).nombrePropositions, 4);
});

test('Modèle : plus dans le Profil (ADR 0007) : créer et modifier sans Modèle fonctionne, un ancien Modèle du fichier reste tel quel', async () => {
  assert.equal((await store.creerEleve({ pseudo: 'Léo', age: 9, niveau: 'Primaire 4' })).modele, undefined);
  assert.equal((await store.lireEleve('zoe')).modele, undefined);
  const fichier = path.join(dossier, 'zoe', 'profil.json');
  await fs.writeFile(fichier, JSON.stringify({ ...JSON.parse(await fs.readFile(fichier, 'utf8')), modele: 'haiku' }));
  const profil = await store.modifierProfil('zoe', { age: 11, modele: 'opus' });
  assert.deepEqual([profil.modele, profil.age], ['haiku', 11]);
  assert.equal(JSON.parse(await fs.readFile(fichier, 'utf8')).modele, 'haiku');
});

test('Objectif du jour (#243) : en activité par défaut, en minutes (10, 15, 20 ou 30) au choix, sans toucher au reste du Profil', async () => {
  const neuf = await store.creerEleve({ pseudo: 'Léo', age: 9, niveau: 'Primaire 4' });
  assert.deepEqual([neuf.objectifMode, neuf.objectifMinutes], ['activite', 15]);
  const profil = await store.modifierProfil('zoe', { objectifMode: 'minutes', objectifMinutes: '20' });
  assert.deepEqual([profil.objectifMode, profil.objectifMinutes, profil.age], ['minutes', 20, 10]);
  assert.equal((await store.modifierProfil('zoe', { age: 11 })).objectifMinutes, 20);
  await assert.rejects(store.modifierProfil('zoe', { objectifMode: 'pages' }), { status: 400, message: /Objectif du jour/ });
  for (const invalide of [5, 25, 'quinze']) await assert.rejects(store.modifierProfil('zoe', { objectifMinutes: invalide }), { status: 400, message: /Objectif du jour/ });
});

test('Objectif du jour : un Élève existant sans ce réglage s\'ouvre en mode activité', async () => {
  const fichier = path.join(dossier, 'zoe', 'profil.json');
  const { objectifMode, objectifMinutes, ...ancien } = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify(ancien));
  assert.deepEqual([(await store.lireEleve('zoe')).objectifMode, (await store.lireEleve('zoe')).objectifMinutes], ['activite', 15]);
});

test('Prérequis acquis (#279) : décochés par défaut, Profils anciens compris ; oui ou non, enregistrés sans toucher au reste', async () => {
  assert.equal((await store.lireEleve('zoe')).prerequisAcquis, false);
  const fichier = path.join(dossier, 'zoe', 'profil.json');
  const { prerequisAcquis: _p, ...ancien } = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify(ancien));
  assert.equal((await store.lireEleve('zoe')).prerequisAcquis, false);
  await assert.rejects(store.modifierProfil('zoe', { prerequisAcquis: 'oui' }), { status: 400, message: /Prérequis acquis/ });
  assert.equal((await store.modifierProfil('zoe', { prerequisAcquis: true })).prerequisAcquis, true);
  assert.equal((await store.lireEleve('zoe')).prerequisAcquis, true);
  assert.equal((await store.modifierProfil('zoe', { age: 11 })).prerequisAcquis, true);
});

test('Épingles du parent (#284) : vides par défaut, Profils anciens compris ; ids d’attendus par Catégorie, sinon refusées', async () => {
  const fichier = path.join(dossier, 'zoe', 'profil.json');
  const { epingles: _e, ...ancien } = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify(ancien));
  assert.deepEqual((await store.lireEleve('zoe')).epingles, {});
  for (const epingles of [['s1-sciences-14'], { Inconnue: ['s1-sciences-14'] }, { Sciences: 's1-sciences-14' }, { Sciences: ['pas un id'] }, { Sciences: ['s1-sciences-14', 's1-sciences-14'] },
    { Sciences: ['s1-sciences-01', 's1-sciences-02', 's1-sciences-03', 's1-sciences-04'] }]) { // plus que EPINGLES_MAX
    await assert.rejects(store.modifierProfil('zoe', { epingles }), { status: 400, message: /Épingles invalides/ });
  }
  const epingles = { Sciences: ['s1-sciences-14', 's1-sciences-10'], 'Langue moderne': ['s1-langue-moderne-01'] };
  assert.deepEqual((await store.modifierProfil('zoe', { epingles })).epingles, epingles);
  assert.deepEqual((await store.modifierProfil('zoe', { age: 11 })).epingles, epingles);
  assert.deepEqual((await store.lireEleve('zoe')).epingles, epingles);
});

test('Propositions : lecture coupée au nombre de l\'Élève, marque « au programme » lue en booléen', async () => {
  const propositions = ['A', 'B', 'C', 'D', 'E'].map((titre, i) => ({ titre, categorie: 'Sciences', accroche: '', type: 'original', auProgramme: [true, 'oui', undefined, false, true][i] }));
  await store.ecrirePropositions('zoe', propositions);
  assert.deepEqual((await store.lirePropositions('zoe')).map((p) => [p.titre, p.auProgramme]), [['A', true], ['B', false], ['C', false], ['D', false]]);
  await store.modifierProfil('zoe', { nombrePropositions: 2 });
  assert.deepEqual((await store.lirePropositions('zoe')).map((p) => p.titre), ['A', 'B']);
});

test('Historique des Propositions : vide au départ, les titres de chaque lot s\'ajoutent, 10 au plus, les plus anciens sortent', async () => {
  assert.deepEqual(await store.lireHistoriquePropositions('zoe'), []);
  await store.ajouterHistoriquePropositions('zoe', ['T1', 'T2', 'T3', 'T4']);
  assert.deepEqual(await store.lireHistoriquePropositions('zoe'), ['T1', 'T2', 'T3', 'T4']);
  await store.ajouterHistoriquePropositions('zoe', ['T5', 'T6', 'T7', 'T8']);
  await store.ajouterHistoriquePropositions('zoe', ['T9', 'T10', 'T11', 'T12']);
  assert.deepEqual(await store.lireHistoriquePropositions('zoe'), ['T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12']);
  await assert.rejects(store.lireHistoriquePropositions('personne'), { status: 404 });
});

test('Dépassement réussi : autant de questions bonus réussies que min(2, total) ; un ancien résultat sans total en demande 2', () => {
  // Une page à 1 question bonus (#128) rapporte sa Fusée quand elle est réussie.
  assert.equal(depassementReussi({ reussies: 1, total: 1 }), true);
  assert.equal(depassementReussi({ reussies: 0, total: 1 }), false);
  // Les anciennes pages à 2 ou 3 questions bonus gardent la règle : au moins 2.
  assert.equal(depassementReussi({ reussies: 2, total: 3 }), true);
  assert.equal(depassementReussi({ reussies: 3, total: 3 }), true);
  assert.equal(depassementReussi({ reussies: 2, total: 2 }), true);
  assert.equal(depassementReussi({ reussies: 1, total: 3 }), false);
  assert.equal(depassementReussi({ reussies: 1, total: 2 }), false);
  assert.equal(depassementReussi({ reussies: 1 }), false);
  assert.equal(depassementReussi({ reussies: 2 }), true);
  assert.equal(depassementReussi({ reussies: 0, total: 0 }), false);
  assert.equal(depassementReussi(undefined), false);
});

test('Rebonds proposés : aucun si le dernier message n\'est pas un Retour de quiz', () => {
  assert.deepEqual(rebondsProposes([]), []);
  assert.deepEqual(rebondsProposes([{ role: 'agent', texte: 'Bonjour !' }]), []);
  const retour = { role: 'agent', texte: 'Bravo', retourQuiz: { score: 90, action: 'suivante' } };
  assert.deepEqual(rebondsProposes([retour, { role: 'eleve', texte: '➡️ Je suis prêt pour la suite.' }, { role: 'agent', texte: 'Page prête' }]), []);
});

test('Rebonds proposés : déduits de l\'action du dernier Retour de quiz, Réviser après une Leçon terminée', () => {
  const apres = (action) => rebondsProposes([{ role: 'agent', texte: '…', retourQuiz: { score: 50, action } }]);
  assert.deepEqual(apres('revoir'), ['revoir']);
  assert.deepEqual(apres('defi'), ['defi']);
  assert.deepEqual(apres('suivante'), ['suivante']);
  assert.deepEqual(apres('terminee'), ['reviser']);
});

test('Fusées : une par page distincte avec un Dépassement réussi, datée par le premier quiz qui l\'a gagnée', () => {
  const bonus = { reussies: 2, total: 3 };
  const scores = [
    { score: 40, date: '2026-10-01T10:00:00.000Z', page: '0001-a.html', bonus: { reussies: 1, total: 3 } },
    { score: 40, date: '2026-10-02T10:00:00.000Z', page: '0001-a.html', bonus },
    { score: 90, date: '2026-10-03T10:00:00.000Z', page: '0001-a.html', bonus: { reussies: 3, total: 3 } },
    { score: 90, date: '2026-10-04T10:00:00.000Z', page: '0002-b.html', bonus },
  ];
  const attendu = [{ page: '0001-a.html', date: '2026-10-02T10:00:00.000Z' }, { page: '0002-b.html', date: '2026-10-04T10:00:00.000Z' }];
  assert.deepEqual(fuseesDesPages(scores, 'libre'), attendu);
  // Dans les deux modes.
  assert.deepEqual(fuseesDesPages(scores, 'revision'), attendu);
  assert.equal(fuseesLecon(scores, 'libre'), 2);
  assert.equal(fuseesLecon(scores, 'revision'), 2);
  assert.equal(fuseesLecon([], 'libre'), 0);
});

test('Fusées : ni le Pré-test ni Réviser une Leçon libre ; Réviser une Leçon de révision en rapporte', () => {
  const bonus = { reussies: 2, total: 3 };
  const date = '2026-10-01T10:00:00.000Z';
  assert.deepEqual(fuseesDesPages([{ score: 90, date, page: 'p', bonus, pretest: true }], 'libre'), []);
  assert.deepEqual(fuseesDesPages([{ score: 90, date, page: 'p', bonus, pretest: true }], 'revision'), []);
  assert.deepEqual(fuseesDesPages([{ score: 90, date, page: 'p', bonus, reviser: true }], 'libre'), []);
  assert.deepEqual(fuseesDesPages([{ score: 90, date, page: 'p', bonus, reviser: true }], 'revision'), [{ page: 'p', date }]);
});

test('Fusées : un ancien score sans page compte comme une page à lui seul', () => {
  const bonus = { reussies: 2, total: 3 };
  const scores = [{ score: 40, date: '2026-09-01', bonus }, { score: 40, date: '2026-09-02', bonus }, { score: 40, date: '2026-09-03', page: 'p', bonus }];
  assert.deepEqual(fuseesDesPages(scores, 'libre').map((f) => f.date), ['2026-09-01', '2026-09-02', '2026-09-03']);
});

test('Étoiles d\'une Leçon libre : une par page distincte dont un quiz est réussi, sans maximum', () => {
  const scores = [
    { score: 70, date: '2026-10-01', page: '0001-a.html' },
    { score: 80, date: '2026-10-02', page: '0001-a.html' },
    { score: 100, date: '2026-10-03', page: '0001-a.html' },
    { score: 90, date: '2026-10-04', page: '0002-b.html' },
    { score: 95, date: '2026-10-05', page: '0003-c.html', defi: true },
  ];
  assert.deepEqual(etoilesDesPages(scores, 'libre'), [
    { page: '0001-a.html', date: '2026-10-02' }, { page: '0002-b.html', date: '2026-10-04' }, { page: '0003-c.html', date: '2026-10-05' },
  ]);
  assert.equal(etoilesLecon(scores, null, 'libre'), 3);
  assert.equal(etoilesLecon([], null, 'libre'), 0);
  // Une Leçon de révision garde ses 3 Étoiles nommées.
  assert.deepEqual(etoilesDesPages(scores, 'revision'), []);
});

test('Étoiles d\'une Leçon libre : ni le Pré-test, ni Réviser ; un ancien score sans page compte comme une page', () => {
  assert.deepEqual(etoilesDesPages([{ score: 100, date: 'd', page: 'p', pretest: true }], 'libre'), []);
  assert.deepEqual(etoilesDesPages([{ score: 100, date: 'd', page: 'p', reviser: true }], 'libre'), []);
  assert.equal(etoilesDesPages([{ score: 90, date: 'd1' }, { score: 90, date: 'd2' }], 'libre').length, 2);
});

test('Étoiles : un historique ancien, sans contexte, donne « quiz » et « defi » d\'après ses scores et sa fin', () => {
  assert.deepEqual(etoilesLecon([], null, 'revision'), { quiz: false, bonus: false, defi: false });
  assert.deepEqual(etoilesLecon([{ score: 60, date: '2026-09-01' }, { score: 85, date: '2026-09-02' }], null, 'revision'), { quiz: true, bonus: false, defi: false });
  assert.deepEqual(etoilesLecon([{ score: 90, date: '2026-09-02' }], '2026-09-03T10:00:00.000Z', 'revision'), { quiz: true, bonus: false, defi: true });
});

test('Étoiles : « quiz » seulement pour un quiz ordinaire réussi, pas un Défi', () => {
  assert.equal(etoilesLecon([{ score: 95, defi: true }], null, 'revision').quiz, false);
  assert.equal(etoilesLecon([{ score: 79 }], null, 'revision').quiz, false);
  assert.equal(etoilesLecon([{ score: 80 }], null, 'revision').quiz, true);
});

test('Étoiles : « bonus » dès 2 questions bonus réussies dans un même quiz, même sous 80 %', () => {
  assert.equal(etoilesLecon([{ score: 40, bonus: { reussies: 2, total: 3 } }], null, 'revision').bonus, true);
  assert.equal(etoilesLecon([{ score: 40, bonus: { reussies: 2, total: 2 } }], null, 'revision').bonus, true);
  assert.equal(etoilesLecon([{ score: 90, bonus: { reussies: 1, total: 3 } }, { score: 90, bonus: { reussies: 1, total: 3 } }], null, 'revision').bonus, false);
  // Acquise pour toujours : un quiz suivant raté ne la retire pas.
  assert.equal(etoilesLecon([{ score: 40, bonus: { reussies: 2, total: 3 } }, { score: 10 }], null, 'revision').bonus, true);
});

test('Nouvelles Étoiles : celles gagnées entre avant et après, dans l\'ordre quiz, bonus, defi', () => {
  const aucune = { quiz: false, bonus: false, defi: false };
  assert.deepEqual(nouvellesEtoiles(aucune, { quiz: true, bonus: true, defi: false }), ['quiz', 'bonus']);
  assert.deepEqual(nouvellesEtoiles({ quiz: true, bonus: false, defi: false }, { quiz: true, bonus: false, defi: true }), ['defi']);
  assert.deepEqual(nouvellesEtoiles(aucune, aucune), []);
  assert.deepEqual(nouvellesEtoiles(null, null), []);
});

test('Étoiles gagnées par un Retour de quiz : comparées aux scores déjà comptés par les Retours précédents', () => {
  const revision = { terminee: null, termineeApres: null, mode: 'revision' };
  // Son score vient d'être enregistré : il compte.
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 85 }], dejaComptes: 0, ...revision }), ['quiz']);
  // Sans score enregistré pour ce quiz : rien de nouveau, même si un score plus ancien a la même valeur.
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 85 }], dejaComptes: 1, ...revision }), []);
  // Un score plus ancien de même valeur ne masque pas l'Étoile du nouveau.
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 85, defi: true }, { score: 85 }], dejaComptes: 1, ...revision }), ['quiz']);
  // Un score enregistré sans Retour (Retour échoué) est compté au Retour suivant : aucune Étoile manquée.
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 90 }, { score: 40 }], dejaComptes: 0, ...revision }), ['quiz']);
  // La fin posée par ce Retour donne l'Étoile « defi », une seule fois.
  assert.deepEqual(etoilesGagnees({ scores: [], dejaComptes: 0, terminee: null, termineeApres: '2026-10-01', mode: 'revision' }), ['defi']);
  assert.deepEqual(etoilesGagnees({ scores: [], dejaComptes: 0, terminee: '2026-10-01', termineeApres: '2026-10-01', mode: 'revision' }), []);
  // Leçon libre : une Étoile par page réussie nouvelle, pas une deuxième pour une page déjà réussie.
  const libre = { terminee: null, termineeApres: null, mode: 'libre' };
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 100, page: 'p' }], dejaComptes: 0, ...libre }), ['page']);
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 100, page: 'p' }, { score: 90, page: 'p' }], dejaComptes: 1, ...libre }), []);
  assert.deepEqual(etoilesGagnees({ scores: [{ score: 100, page: 'p' }, { score: 90, page: 'q' }], dejaComptes: 1, ...libre }), ['page']);
});

test('Rebonds proposés à une date : Réviser s\'ajoute à Étape suivante quand la dernière page date de plus de 7 jours', () => {
  const messages = [{ role: 'agent', texte: '…', retourQuiz: { score: 50, action: 'suivante' } }];
  const maintenant = Date.parse('2026-10-15T12:00:00.000Z');
  assert.deepEqual(rebondsProposes(messages, Date.parse('2026-10-07T11:59:00.000Z'), maintenant), ['suivante', 'reviser']);
  assert.deepEqual(rebondsProposes(messages, Date.parse('2026-10-08T12:00:00.000Z'), maintenant), ['suivante']); // 7 jours pile
  assert.deepEqual(rebondsProposes(messages, null, maintenant), ['suivante']); // aucune page
  // Seulement après une Étape suivante proposée.
  const revoir = [{ role: 'agent', texte: '…', retourQuiz: { score: 50, action: 'revoir' } }];
  assert.deepEqual(rebondsProposes(revoir, Date.parse('2026-09-01T00:00:00.000Z'), maintenant), ['revoir']);
});

test('Coût de l\'Élève : une Leçon illisible est écartée sans faire échouer le reste', async () => {
  const lisible = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  const illisible = await store.creerLecon('zoe', { sujet: 'Les fractions', mode: 'libre' });
  const cout = { tache: 'page', coutUsd: 0.25, entree: 1, sortie: 2, cacheLu: 3, cacheEcrit: 4, dureeMs: 5, modeles: [] };
  for (const { id } of [lisible, illisible]) await store.enregistrerTour('zoe', id, { question: 'ok', reponse: 'ok', cout });
  await fs.writeFile(path.join(store.leconDir('zoe', illisible.id), 'lesson.json'), '{ pas du JSON');

  const couts = await store.lireCouts('zoe');
  assert.deepEqual(couts.lecons.map((l) => l.id), [lisible.id]);
  assert.equal(couts.total.coutUsd, 0.25);
});

test('Page préparée retenue : seuls les fichiers que le prof a écrits rejoignent la Leçon, jamais une copie périmée', async () => {
  const { id } = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  const lecon = store.leconDir('zoe', id);
  await fs.mkdir(path.join(lecon, 'lessons'), { recursive: true });
  await fs.mkdir(path.join(lecon, 'sources'), { recursive: true });
  await fs.writeFile(path.join(lecon, 'lessons', '0001-page.html'), 'page 1');
  await fs.writeFile(path.join(lecon, 'notes.md'), 'notes du prof');
  await fs.writeFile(path.join(lecon, 'lesson.json'), '{"titre":"Les volcans"}');
  await fs.writeFile(path.join(lecon, 'sources', 'lecon.pdf'), 'PDF');

  const travail = await store.preparerDossierPreparation('zoe', id);
  // Le prof lit la Leçon dans son dossier de travail, Document source compris, et y écrit sa page.
  assert.equal(await fs.readFile(path.join(travail, 'sources', 'lecon.pdf'), 'utf8'), 'PDF');
  await fs.writeFile(path.join(travail, 'lessons', '0002-page.html'), 'page 2');
  await fs.writeFile(path.join(travail, 'lesson.json'), '{"titre":"Les volcans","ensuite":"Les geysers"}');
  // Pendant ce temps, la Leçon change : la copie de notes.md du dossier de travail est périmée.
  await fs.writeFile(path.join(lecon, 'notes.md'), 'notes plus récentes');

  await store.adopterPreparation('zoe', id);
  assert.equal(await fs.readFile(path.join(lecon, 'lessons', '0002-page.html'), 'utf8'), 'page 2');
  assert.equal(await fs.readFile(path.join(lecon, 'lesson.json'), 'utf8'), '{"titre":"Les volcans","ensuite":"Les geysers"}');
  assert.equal(await fs.readFile(path.join(lecon, 'notes.md'), 'utf8'), 'notes plus récentes');
  assert.equal(await fs.readFile(path.join(lecon, 'sources', 'lecon.pdf'), 'utf8'), 'PDF');
  await assert.rejects(fs.access(travail), { code: 'ENOENT' });
});

test('Événements des indicateurs : ajoutés un à un sans réécrire les précédents, anciens evenements.json relus', async () => {
  const ancien = { type: 'ouverture', date: '2026-09-01T10:00:00.000Z', lecon: 'a' };
  await fs.writeFile(path.join(dossier, 'zoe', 'evenements.json'), JSON.stringify([ancien]));
  const nouveaux = [{ type: 'revision', date: '2026-10-01T10:00:00.000Z', lecon: 'a', juste: true }, { type: 'accueil', date: '2026-10-02T10:00:00.000Z' }];
  await Promise.all(nouveaux.map((e) => store.enregistrerEvenement('zoe', e)));
  assert.deepEqual(await store.lireEvenements('zoe'), [ancien, ...nouveaux]);
  // Une ligne abîmée est ignorée, pas tout le journal.
  await fs.appendFile(path.join(dossier, 'zoe', 'evenements.jsonl'), '{"type":"tou\n');
  await store.enregistrerEvenement('zoe', { type: 'accueil', date: '2026-10-03T10:00:00.000Z' });
  assert.equal((await store.lireEvenements('zoe')).length, 4);
});

// Leçon archivée (#203) : rangée par l'Élève, exclue des listes par défaut, restaurable ; supprimable seulement une fois archivée.
test('Leçon archivée : exposée par lireLecon, exclue de listerLecons sauf option, comptée par leconsLues, restaurable', async () => {
  const a = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  const b = await store.creerLecon('zoe', { sujet: 'Les rivières', mode: 'libre' });
  assert.equal((await store.lireLecon('zoe', a.id)).archivee, null);
  await store.archiverLecon('zoe', a.id);
  assert.match((await store.lireLecon('zoe', a.id)).archivee, /^2026-10-0[34]T/);
  assert.deepEqual((await store.listerLecons('zoe')).map((l) => l.id), [b.id]);
  assert.deepEqual((await store.listerLecons('zoe', { archivees: 'seules' })).map((l) => l.id), [a.id]);
  assert.deepEqual((await store.listerLecons('zoe', { archivees: 'avec' })).map((l) => l.id).sort(), [a.id, b.id].sort());
  assert.equal((await store.leconsLues('zoe')).length, 2); // l'historique ne se réécrit pas
  await store.restaurerLecon('zoe', a.id);
  assert.equal((await store.lireLecon('zoe', a.id)).archivee, null);
  assert.equal((await store.listerLecons('zoe')).length, 2);
  const meta = JSON.parse(await fs.readFile(path.join(dossier, 'zoe', 'lecons', a.id, 'lesson.json'), 'utf8'));
  assert.equal('archivee' in meta, false); // absent quand la Leçon n'est pas archivée
});

test('Leçon archivée : archiver garde les autres champs de lesson.json, et la date d\'archivage ne change pas si on répète', async () => {
  const a = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  const meta = path.join(dossier, 'zoe', 'lecons', a.id, 'lesson.json');
  await fs.writeFile(meta, JSON.stringify({ titre: 'Volcans', categorie: 'Sciences' }));
  await store.archiverLecon('zoe', a.id);
  const premiere = (await store.lireLecon('zoe', a.id)).archivee;
  mock.timers.tick(60_000);
  await store.archiverLecon('zoe', a.id);
  const l = await store.lireLecon('zoe', a.id);
  assert.deepEqual([l.titre, l.categorie, l.archivee], ['Volcans', 'Sciences', premiere]);
});

test('Leçon archivée : archiver, restaurer ou supprimer une Leçon absente répond 404', async () => {
  for (const op of ['archiverLecon', 'restaurerLecon', 'supprimerLecon']) {
    await assert.rejects(store[op]('zoe', '2026-10-04-absente'), { status: 404 });
  }
});

test('Leçon supprimée : refusée (409, rien d\'effacé) tant que la Leçon n\'est pas archivée', async () => {
  const a = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  await assert.rejects(store.supprimerLecon('zoe', a.id), { status: 409 });
  assert.equal((await store.lireLecon('zoe', a.id)).id, a.id);
});

test('Leçon supprimée : efface son dossier et ses pages préparées, disparaît des lectures, laisse badges et cartes', async () => {
  const a = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  const b = await store.creerLecon('zoe', { sujet: 'Les rivières', mode: 'libre' });
  const eleve = path.join(dossier, 'zoe');
  await fs.mkdir(path.join(eleve, 'pages-preparees', a.id), { recursive: true });
  await fs.writeFile(path.join(eleve, 'pages-preparees', a.id, 'x.html'), '<p>x</p>');
  await fs.writeFile(path.join(eleve, 'badges.json'), '{"a":1}');
  await fs.writeFile(path.join(eleve, 'cartes.json'), '{"b":2}');
  await store.archiverLecon('zoe', a.id);
  await store.supprimerLecon('zoe', a.id);
  await assert.rejects(fs.access(path.join(eleve, 'lecons', a.id)));
  await assert.rejects(fs.access(path.join(eleve, 'pages-preparees', a.id)));
  await assert.rejects(store.lireLecon('zoe', a.id), { status: 404 });
  assert.deepEqual((await store.leconsLues('zoe')).map((l) => l.id), [b.id]);
  assert.deepEqual((await store.listerLecons('zoe', { archivees: 'avec' })).map((l) => l.id), [b.id]);
  assert.equal(await fs.readFile(path.join(eleve, 'badges.json'), 'utf8'), '{"a":1}');
  assert.equal(await fs.readFile(path.join(eleve, 'cartes.json'), 'utf8'), '{"b":2}');
  // Un tour de Variantes qui finit après coup ne recrée rien.
  assert.deepEqual(await store.demanderVariantes('zoe', a.id), []);
  await store.rattacherVariantes('zoe', a.id, []);
  await assert.rejects(fs.access(path.join(eleve, 'lecons', a.id)));
});

test('Emploi du temps (revue #265) : lu sans passer par une modification ; null avant tout relevé, 404 pour un Élève inconnu', async () => {
  assert.equal(await store.lireEmploiDuTemps('zoe'), null);
  await store.modifierEmploiDuTemps('zoe', () => [{ grilles: [{ id: 'g1', date: 'd', grille: { periodes: [] } }] }, null]);
  assert.deepEqual(await store.lireEmploiDuTemps('zoe'), { grilles: [{ id: 'g1', date: 'd', grille: { periodes: [] } }] });
  await assert.rejects(store.lireEmploiDuTemps('personne'), { status: 404 });
});

test('Élèves : un fichier à côté des dossiers d\'Élèves ne casse pas la liste', async () => {
  await fs.writeFile(path.join(dossier, 'reglages.json'), '{}');
  assert.deepEqual((await store.listerEleves()).map((e) => e.pseudo), ['Zoé']);
});

test('Réglages : fichier absent → aucun réglage ; écriture, valeur égale au conseil retirée, réinitialisation', async () => {
  const fichier = path.join(dossier, 'reglages.json');
  assert.deepEqual(await store.lireReglages(), {});
  await store.ecrireReglage('page', { modele: 'sonnet', effort: 'medium' });
  await store.ecrireReglage('carte', { modele: 'haiku', effort: 'high' });
  assert.deepEqual(JSON.parse(await fs.readFile(fichier, 'utf8')), { page: { modele: 'sonnet', effort: 'medium' }, carte: { modele: 'haiku', effort: 'high' } });
  await store.ecrireReglage('page', { modele: 'opus', effort: 'low' }); // égal au conseil
  assert.deepEqual(await store.lireReglages(), { carte: { modele: 'haiku', effort: 'high' } });
  await store.reinitialiserReglages();
  assert.deepEqual(JSON.parse(await fs.readFile(fichier, 'utf8')), {});
});

test('Réglages : valeur invalide refusée (400), fichier illisible ou entrée invalide ignorés', async () => {
  for (const [tache, corps] of [['page', { modele: 'gpt', effort: 'low' }], ['page', { modele: 'opus', effort: 'max' }], ['inconnue', { modele: 'opus', effort: 'low' }], ['page', null]]) {
    await assert.rejects(store.ecrireReglage(tache, corps), { status: 400 }, tache);
  }
  const fichier = path.join(dossier, 'reglages.json');
  await fs.writeFile(fichier, '{ pas du json');
  assert.deepEqual(await store.lireReglages(), {});
  await fs.writeFile(fichier, JSON.stringify({ page: { modele: 'gpt', effort: 'low' }, rebond: { modele: 'sonnet', effort: 'low' } }));
  assert.deepEqual(await store.lireReglages(), { rebond: { modele: 'sonnet', effort: 'low' } });
});
