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

// Recalage (#346) : les Objectifs retirés gardent leur numéro, rien ne se décale.
async function interroAvecObjectifs() {
  const etat = await store.creerLecon('leo', { sujet: 'Révision', mode: 'revision', interro: { categorie: 'Sciences', mots: 'les volcans' } });
  const dir = store.leconDir('leo', etat.id);
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ objectifs: ['Les cratères', 'Les laves', 'Les séismes', 'Les plaques'] }));
  await store.enregistrerScore('leo', etat.id, { score: 100, objectifs: [1] }); // atteint 1
  await store.enregistrerScore('leo', etat.id, { score: 100, objectifs: [4] }); // atteint 4
  const recalage = (r) => fs.writeFile(path.join(dir, 'recalage.json'), typeof r === 'string' ? r : JSON.stringify(r));
  return { id: etat.id, dir, recalage };
}

test('recalage : un Objectif retiré quitte la ligne, les autres gardent leur numéro, leurs scores et leur état', async () => {
  const { id, recalage, dir } = await interroAvecObjectifs();
  await recalage({ garder: [1, 4], retirer: [2, 3], ajouter: ['Les éruptions'] });
  const decision = await store.appliquerRecalage('leo', id);
  assert.deepEqual(decision.retirer, [2, 3]);
  const lecon = await store.lireLecon('leo', id);
  assert.deepEqual(lecon.objectifs.map((o) => [o.numero, o.texte, o.atteint]), [[1, 'Les cratères', true], [4, 'Les plaques', true], [5, 'Les éruptions', false]]);
  // Un quiz d'une page qui couvre encore le n° 4 et le n° 5 compte pour les bons Objectifs.
  const apres = await store.enregistrerScore('leo', id, { score: 100, objectifs: [5] });
  assert.deepEqual(apres.objectifs.map((o) => o.atteint), [true, true, true]);
  await assert.rejects(fs.access(path.join(dir, 'recalage.json')), { code: 'ENOENT' });
});

test('recalage : les Questions d\'un Objectif retiré gardent leur mémoire', async () => {
  const { id, dir, recalage } = await interroAvecObjectifs();
  const question = { id: 'q1', page: '0001-a.html', contenu: { enonce: 'Quoi ?', reponses: ['a', 'b'], bonne: 0, explication: 'x', objectifs: [2] }, journal: [{ date: '2026-10-01T10:00:00.000Z', juste: true, origine: 'quiz' }] };
  await fs.writeFile(path.join(dir, 'questions.json'), JSON.stringify({ '0001-a.html#q1': question }));
  const avant = (await store.lireLecon('leo', id)).questions;
  assert.equal(avant.length, 1);
  await recalage({ retirer: [2] });
  await store.appliquerRecalage('leo', id);
  const apres = await store.lireLecon('leo', id);
  assert.equal(apres.questions.length, avant.length);
  assert.deepEqual(apres.questions.map((q) => [q.id, q.journal.length, q.contenu.objectifs]), avant.map((q) => [q.id, q.journal.length, q.contenu.objectifs]));
});

test('recalage : retrait d\'un Objectif atteint refusé, réponse mal formée ou absente sans effet', async () => {
  const { id, recalage } = await interroAvecObjectifs();
  await recalage({ retirer: [1, 3] });
  const d = await store.appliquerRecalage('leo', id);
  assert.deepEqual([d.retirer, d.refuses.map((r) => r.numero)], [[3], [1]]);
  await recalage('{ pas du json');
  assert.equal(await store.appliquerRecalage('leo', id), null);
  await recalage({ retirer: 'tout' });
  assert.equal(await store.appliquerRecalage('leo', id), null);
  assert.equal(await store.appliquerRecalage('leo', id), null);
  assert.deepEqual((await store.lireLecon('leo', id)).objectifs.map((o) => o.numero), [1, 2, 4]);
});
