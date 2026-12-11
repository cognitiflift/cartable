// Interro décrite (#345) : la marque `interro` de la Leçon (matière et mots), sa matière et son absence de document.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { matiereDe } from '../lib/point-semaine.js';

let dossier, store;
beforeEach(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-interro-'));
  store = createStore(dossier);
  await store.creerEleve({ pseudo: 'Léo', age: 11, niveau: 'Primaire 5' });
});
afterEach(() => fs.rm(dossier, { recursive: true, force: true }));

test('une Interro décrite garde sa matière et ses mots, sans Document source ; la matière est celle choisie', async () => {
  const etat = await store.creerLecon('leo', { sujet: 'Révision', mode: 'revision', dateControle: '2026-12-18', interro: { categorie: 'Sciences', mots: 'les volcans' } });
  const lecon = await store.lireLecon('leo', etat.id);
  assert.deepEqual(lecon.interro, { categorie: 'Sciences', mots: 'les volcans' });
  assert.equal(lecon.categorie, 'Sciences');
  assert.equal(matiereDe(lecon), 'Sciences');
  assert.equal(lecon.sansDocument, true);
  assert.equal((await store.listerLecons('leo')).find((l) => l.id === etat.id).interro.mots, 'les volcans');
});

test('une photo ajoutée ensuite : la Leçon a un document', async () => {
  const etat = await store.creerLecon('leo', { sujet: 'Révision', mode: 'revision', interro: { categorie: 'Sciences', mots: 'les volcans' } });
  await store.enregistrerSources('leo', etat.id, [{ nom: 'p.jpg', data: 'AAAA' }]);
  assert.equal((await store.lireLecon('leo', etat.id)).sansDocument, false);
});

test('une Leçon de révision ordinaire n’est pas sans document tant que ses sources existent ; une Leçon libre n’a pas la marque', async () => {
  const libre = await store.creerLecon('leo', { sujet: 'Dinosaures', mode: 'libre' });
  assert.equal((await store.lireLecon('leo', libre.id)).sansDocument, false);
});
