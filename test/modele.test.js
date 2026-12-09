import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TACHES } from '../lib/tache.js';
import { modeleDeLaTache, reglagesValides, etatDesReglages, EFFORTS, MODELES } from '../lib/modele.js';

test('Modèle selon la tâche : tous les appels partent en Opus low, secours Sonnet, sauf les Propositions', () => {
  for (const tache of TACHES) {
    if (tache === 'propositions') continue;
    assert.deepEqual(modeleDeLaTache(tache), { modele: 'opus', effort: 'low', secours: 'sonnet' }, tache);
  }
});

test('Modèle selon la tâche : les Propositions passent par Haiku, effort low, secours Sonnet', () => {
  assert.deepEqual(modeleDeLaTache('propositions'), { modele: 'haiku', effort: 'low', secours: 'sonnet' });
});

test('Modèle selon la tâche : chaque type de tâche a un Modèle de secours différent du Modèle principal', () => {
  for (const tache of TACHES) {
    const { modele, secours } = modeleDeLaTache(tache);
    assert.ok(secours && secours !== modele, tache);
  }
});

test('Modèle selon la tâche : un type de tâche inconnu est refusé', () => {
  assert.throws(() => modeleDeLaTache('retourQuiz'), /Type de tâche inconnu/);
});

test('Réglages : le réglage du parent pour une tâche remplace le conseil, secours dérivé de son Modèle', () => {
  const reglages = { page: { modele: 'sonnet', effort: 'medium' } };
  assert.deepEqual(modeleDeLaTache('page', reglages), { modele: 'sonnet', effort: 'medium', secours: 'haiku' });
  assert.deepEqual(modeleDeLaTache('propositions', reglages), { modele: 'haiku', effort: 'low', secours: 'sonnet' });
  assert.deepEqual(modeleDeLaTache('carte', reglages), { modele: 'opus', effort: 'low', secours: 'sonnet' });
});

test('Réglages : une entrée invalide est ignorée (tâche inconnue, Modèle ou effort hors liste)', () => {
  const brut = {
    page: { modele: 'gpt', effort: 'low' },
    rebond: { modele: 'sonnet', effort: 'max' },
    carte: 'opus',
    inconnue: { modele: 'sonnet', effort: 'low' },
    bulletin: { modele: 'haiku', effort: 'high' },
  };
  assert.deepEqual(reglagesValides(brut), { bulletin: { modele: 'haiku', effort: 'high' } });
  assert.deepEqual(reglagesValides(null), {});
  assert.deepEqual(reglagesValides([1, 2]), {});
  assert.deepEqual(modeleDeLaTache('page', brut), { modele: 'opus', effort: 'low', secours: 'sonnet' });
});

test('Réglages : état par tâche (groupe, libellé, rôle, conseil, effectif, changé), deux groupes', () => {
  const etat = etatDesReglages({ page: { modele: 'sonnet', effort: 'medium' }, propositions: { modele: 'haiku', effort: 'low' } });
  assert.deepEqual(etat.map((t) => t.cle), TACHES);
  assert.deepEqual(etat.filter((t) => t.groupe === 'attend').map((t) => t.cle), ['premiereSeance', 'page', 'rebond', 'propositions']);
  assert.ok(etat.every((t) => ['attend', 'arriere-plan'].includes(t.groupe) && t.libelle && t.role));
  const page = etat.find((t) => t.cle === 'page');
  assert.deepEqual(page.conseille, { modele: 'opus', effort: 'low' });
  assert.deepEqual(page.effectif, { modele: 'sonnet', effort: 'medium' });
  assert.equal(page.change, true);
  assert.equal(etat.find((t) => t.cle === 'propositions').change, false); // égal au conseil
  assert.equal(etat.find((t) => t.cle === 'premiereSeance').libelle, 'Pré-test');
});

test('Réglages : valeurs permises', () => {
  assert.deepEqual(EFFORTS, ['low', 'medium', 'high']);
  assert.deepEqual(MODELES.map((m) => m.id), ['haiku', 'sonnet', 'opus']);
});
