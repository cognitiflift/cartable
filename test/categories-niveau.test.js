// Intitulés officiels S1 à S3 (FHGES, Formation numérique…) : une Leçon les garde, l'agent les reçoit selon le Niveau.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { tendanceMatieres } from '../lib/tendance.js';
import { alertesVeille } from '../lib/veille.js';
import { consignesPropositions, consignesLecon } from '../lib/agent.js';
import { cleCategorieCarte } from '../public/categories-carte.js';

let dossier, store;

beforeEach(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-categories-'));
  store = createStore(dossier);
  await store.creerEleve({ pseudo: 'Léo', age: 12, niveau: 'Secondaire 1' });
});

afterEach(() => fs.rm(dossier, { recursive: true, force: true }));

async function leconFhges(options) {
  const etat = await store.creerLecon('leo', options);
  await fs.writeFile(path.join(store.leconDir('leo', etat.id), 'lesson.json'), JSON.stringify({ titre: options.sujet, categorie: 'FHGES' }));
  return store.lireLecon('leo', etat.id);
}

test('Leçons Bilan et Point en FHGES : la Catégorie reste FHGES et rejoint sa Matière à soutenir dans la tendance (#247)', async () => {
  const bilan = await leconFhges({ sujet: 'Bilan FHGES', mode: 'libre', bilan: { categorie: 'FHGES', niveau: 'Secondaire 1', attendus: [], repli: false } });
  const point = await leconFhges({ sujet: 'Le relief', mode: 'libre', point: { categorie: 'FHGES', notion: 'Le relief' } });
  assert.deepEqual([bilan.categorie, point.categorie], ['FHGES', 'FHGES']);
  const [t] = tendanceMatieres({ matieres: ['FHGES'], lecons: [bilan, point] });
  assert.deepEqual(t.lecons.map((l) => l.id).sort(), [bilan.id, point.id].sort());
});

test('Leçon en FHGES non soutenue, six erreurs : Matière à surveiller FHGES (#250)', async () => {
  const lecon = await leconFhges({ sujet: 'Le relief', mode: 'libre' });
  assert.equal(lecon.categorie, 'FHGES');
  const date = new Date(Date.now() - 86_400_000).toISOString();
  lecon.scores = [{ date, score: 0, questions: [...Array(6)].map(() => ({ juste: false })) }];
  const { matieres } = alertesVeille({ lecons: [lecon], soutenir: [], maintenant: Date.now() });
  assert.deepEqual(matieres.map((m) => m.categorie), ['FHGES']);
});

test('Catégorie inconnue : « Autre »', async () => {
  const etat = await store.creerLecon('leo', { sujet: 'X', mode: 'libre' });
  await fs.writeFile(path.join(store.leconDir('leo', etat.id), 'lesson.json'), '{"titre":"X","categorie":"Cuisine"}');
  assert.equal((await store.lireLecon('leo', etat.id)).categorie, 'Autre');
});

test('Consignes de l agent : les Catégories du Niveau (FHGES en S1, pas en primaire)', () => {
  const profil = { pseudo: 'Léo', age: 12, niveau: 'Secondaire 1', nombrePropositions: 3 };
  assert.match(consignesPropositions(profil), /FHGES/);
  assert.match(String(consignesLecon(profil)), /Formation numérique/);
  assert.doesNotMatch(String(consignesLecon({ ...profil, niveau: 'Primaire 5' })), /FHGES/);
});

test('Couleur de ligne : FHGES prend celle de l Histoire, Langue moderne celle des Langues', () => {
  assert.equal(cleCategorieCarte('FHGES'), 'histoire');
  assert.equal(cleCategorieCarte('Langue moderne'), 'langues');
  assert.equal(cleCategorieCarte('Cours philosophiques'), 'philo');
  assert.equal(cleCategorieCarte('Éducation physique et à la santé'), 'eps');
  assert.equal(cleCategorieCarte('Formation manuelle, technique et technologique'), 'sciences');
  assert.equal(cleCategorieCarte('Autre'), 'autre');
});
