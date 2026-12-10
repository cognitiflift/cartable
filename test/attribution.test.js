import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { creerAttribution } from '../lib/attribution.js';

// Le 4 octobre 2026 à 10 h, heure locale.
const MAINTENANT = new Date(2026, 9, 4, 10, 0).getTime();

let dossier, store, attribution;

beforeEach(async () => {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-attribution-'));
  store = createStore(dossier);
  attribution = creerAttribution({ store });
  await store.creerEleve({ pseudo: 'Zoé', age: 10, niveau: 'Primaire 5' });
});

afterEach(async () => {
  mock.timers.reset();
  await fs.rm(dossier, { recursive: true, force: true });
});

const evenements = async (type) => (await store.lireEvenements('zoe')).filter((e) => e.type === type);

// Une Page de leçon dont le quiz est fait : l'Objectif du jour en activité (1 page) est atteint.
async function pageTerminee() {
  const lecon = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  await attribution.enregistrerScore('zoe', lecon.id, { score: 90, page: 'lessons/01-volcans.html' }, MAINTENANT);
  return lecon;
}

test("Score : renvoie la Leçon lue avec son score", async () => {
  const lecon = await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  const apres = await attribution.enregistrerScore('zoe', lecon.id, { score: 90, page: 'lessons/01-volcans.html' }, MAINTENANT);
  assert.deepEqual(apres.scores.map((s) => s.score), [90]);
});

test("Retour de quiz : l'Objectif du jour atteint est annoncé une fois, avec une seule Étoile par jour", async () => {
  await pageTerminee();
  assert.equal((await attribution.apresQuiz('zoe', MAINTENANT)).objectifDuJour, true);
  assert.equal((await attribution.apresQuiz('zoe', MAINTENANT)).objectifDuJour, undefined);
  assert.equal((await evenements('objectif-atteint')).length, 1);
});

test("Retour de quiz : rien n'est annoncé tant que l'Objectif du jour n'est pas atteint", async () => {
  await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  assert.deepEqual(await attribution.apresQuiz('zoe', MAINTENANT), {});
});

test("Réponse en révision : null quand elle ne rapporte rien", async () => {
  await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  assert.equal(await attribution.apresReponseDeRevision('zoe', false, MAINTENANT), null);
});

test("Réponse en révision : l'Étoile de l'Objectif du jour, si la page du jour l'a déjà atteint", async () => {
  await pageTerminee();
  assert.deepEqual(await attribution.apresReponseDeRevision('zoe', false, MAINTENANT), { objectifDuJour: true });
});

test("Révision du jour terminée sans aucune réponse aujourd'hui : refusée (400), rien n'est noté", async () => {
  await store.creerLecon('zoe', { sujet: 'Les volcans', mode: 'libre' });
  await assert.rejects(attribution.revisionDuJourTerminee('zoe', 5, MAINTENANT), { status: 400 });
  assert.equal((await evenements('revision-terminee')).length, 0);
});

test('Mes badges : les totaux comptent l’Étoile de l’Objectif du jour', async () => {
  await pageTerminee();
  const avant = (await attribution.mesBadges('zoe', MAINTENANT)).totaux.etoiles;
  await attribution.apresQuiz('zoe', MAINTENANT);
  assert.equal((await attribution.mesBadges('zoe', MAINTENANT)).totaux.etoiles, avant + 1);
});

test("Deux Retours simultanés : une seule Étoile de l'Objectif du jour, annoncée une fois", async () => {
  await pageTerminee();
  const retours = await Promise.all([attribution.apresQuiz('zoe', MAINTENANT), attribution.apresReponseDeRevision('zoe', false, MAINTENANT)]);
  assert.equal((await evenements('objectif-atteint')).length, 1);
  assert.equal(retours.filter((r) => r?.objectifDuJour).length, 1);
});

test("Deux Retours de quiz simultanés : une seule Étoile de l'Objectif du jour", async () => {
  await pageTerminee();
  const retours = await Promise.all([attribution.apresQuiz('zoe', MAINTENANT), attribution.apresQuiz('zoe', MAINTENANT)]);
  assert.equal((await evenements('objectif-atteint')).length, 1);
  assert.equal(retours.filter((r) => r.objectifDuJour).length, 1);
});

// Temps actif noté pour aujourd'hui, en secondes, comme le fait l'appli à la réception d'un paquet de gestes.
const tempsActif = (secondes) => store.enregistrerEvenement('zoe', { type: 'temps-actif', date: new Date(MAINTENANT).toISOString(), jour: '2026-10-04', secondes });

test("Temps actif : l'Objectif du jour en minutes atteint sans autre geste rapporte son Étoile, une fois", async () => {
  await store.modifierProfil('zoe', { objectifMode: 'minutes', objectifMinutes: 20 });
  await tempsActif(19 * 60);
  assert.equal(await attribution.apresTempsActif('zoe', MAINTENANT), null, '19 minutes : pas encore');
  await tempsActif(60);
  assert.deepEqual(await attribution.apresTempsActif('zoe', MAINTENANT), { objectifDuJour: true });
  assert.equal(await attribution.apresTempsActif('zoe', MAINTENANT), null, 'déjà gagnée aujourd’hui');
  assert.equal((await evenements('objectif-atteint')).length, 1);
  // La fin de page suivante l'annonce, une fois, sans seconde Étoile.
  await pageTerminee();
  assert.equal((await attribution.apresQuiz('zoe', MAINTENANT)).objectifDuJour, true);
  assert.equal((await attribution.apresQuiz('zoe', MAINTENANT)).objectifDuJour, undefined);
  assert.equal((await evenements('objectif-atteint')).length, 1);
});

test("Temps actif : en activité, il ne décide rien (les gestes de l'Élève s'en chargent)", async () => {
  await pageTerminee();
  assert.equal(await attribution.apresTempsActif('zoe', MAINTENANT), null);
  assert.equal((await evenements('objectif-atteint')).length, 0);
});
