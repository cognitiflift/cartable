import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texteControleProche } from '../public/controle-proche-texte.js';

test('dans 3 jours, 4 questions dues : la phrase du ticket et l’action', () => {
  const t = texteControleProche({ titre: 'Les fractions', joursAvant: 3, questionsDues: 4 });
  assert.equal(t.titre, 'Contrôle de Les fractions dans 3 jours : 4 questions à revoir');
  assert.equal(t.pret, false);
  assert.ok(t.action);
});

test('demain et aujourd’hui en mots ; une seule question au singulier', () => {
  assert.equal(texteControleProche({ titre: 'X', joursAvant: 1, questionsDues: 1 }).titre, 'Contrôle de X demain : 1 question à revoir');
  assert.equal(texteControleProche({ titre: 'X', joursAvant: 0, questionsDues: 2 }).titre, "Contrôle de X aujourd'hui : 2 questions à revoir");
});

test('sans question due : félicitation « prêt », pas d’action', () => {
  const t = texteControleProche({ titre: 'X', joursAvant: 2, questionsDues: 0 });
  assert.equal(t.pret, true);
  assert.match(t.detail, /prêt/);
  assert.equal(t.action, undefined);
});
