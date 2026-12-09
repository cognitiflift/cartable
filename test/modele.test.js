import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TACHES } from '../lib/tache.js';
import { modeleDeLaTache } from '../lib/modele.js';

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
