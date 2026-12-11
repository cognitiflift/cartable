import test from 'node:test';
import assert from 'node:assert/strict';
import { rattachementInterro } from '../lib/interro.js';

const JOUR = 86_400_000;
const maintenant = Date.parse('2026-12-11T10:00:00');
const il = (jours) => new Date(maintenant - jours * JOUR).toISOString();
const lecon = (id, titre, categorie, extra = {}) => ({ id, titre, sujet: titre, mode: 'revision', categorie, derniereActivite: il(1), ...extra });

test('les quatre groupes : meilleure correspondance, Leçons scolaires récentes de la matière, notions du Point, puis rien d’autre', () => {
  const lecons = [
    lecon('a', 'Les fractions', 'Mathématiques', { derniereActivite: il(5) }),
    lecon('b', 'Les décimaux', 'Mathématiques', { derniereActivite: il(2) }),
    lecon('c', 'Les volcans', 'Sciences', { mode: 'libre' }), // autre matière
    lecon('d', 'Un sujet libre', 'Mathématiques', { mode: 'libre' }), // pas une Leçon scolaire
    lecon('e', 'Anciennes mesures', 'Mathématiques', { archivee: il(1) }), // rangée
  ];
  const points = [
    { semaine: '2026-W49', date: il(8), matieres: [{ categorie: 'Mathématiques', notion: 'Les angles', etat: 'vu' }, { categorie: 'Mathématiques', notion: 'Rien vu', etat: 'rien' }, { categorie: 'Sciences', notion: 'Le vent', etat: 'vu' }] },
    { semaine: '2026-W40', date: il(70), matieres: [{ categorie: 'Mathématiques', notion: 'Trop vieux', etat: 'vu' }] },
  ];
  const r = rattachementInterro({ categorie: 'Mathématiques', titre: 'fractions', lecons, fichierPoint: { points }, maintenant });
  assert.deepEqual(r.meilleure, { id: 'a', titre: 'Les fractions' });
  assert.deepEqual(r.recentes, [{ id: 'b', titre: 'Les décimaux' }]); // la meilleure n'est pas répétée
  assert.deepEqual(r.notions, ['Les angles']);
});

test('sans titre : pas de meilleure correspondance, les Leçons récentes les plus actives d’abord', () => {
  const lecons = [lecon('a', 'Vieille', 'Français', { derniereActivite: il(9) }), lecon('b', 'Récente', 'Français')];
  const r = rattachementInterro({ categorie: 'Français', lecons, fichierPoint: null, maintenant });
  assert.equal(r.meilleure, null);
  assert.deepEqual(r.recentes.map((l) => l.id), ['b', 'a']);
  assert.deepEqual(r.notions, []);
});

test('en cas de doute entre deux Leçons, la meilleure est la première des candidates', () => {
  const lecons = [lecon('a', 'Les fractions simples', 'Mathématiques'), lecon('b', 'Les fractions égales', 'Mathématiques')];
  const r = rattachementInterro({ categorie: 'Mathématiques', titre: 'fractions', lecons, fichierPoint: null, maintenant });
  assert.equal(r.meilleure.id, 'a');
  assert.deepEqual(r.recentes.map((l) => l.id), ['b']);
});
