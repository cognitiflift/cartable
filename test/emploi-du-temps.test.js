import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JOURS, PERIODES_MAX, validerGrille, grilleVide, enregistrerGrille, grilleActive, vueEmploiDuTemps, consignesEmploiDuTemps } from '../lib/emploi-du-temps.js';
import { GRILLE_TRONC_COMMUN } from '../lib/store.js';

// Grille de l'exemple de référence de la spec #265 (S1), écrite à la main d'après la photo de l'horaire.
const REFERENCE = JSON.parse(readFileSync(path.join(import.meta.dirname, 'emploi-du-temps-s1.json'), 'utf8'));

test('Emploi du temps : la grille de référence (S1) passe la validation telle quelle', () => {
  assert.deepEqual(validerGrille(REFERENCE, GRILLE_TRONC_COMMUN), REFERENCE);
  assert.deepEqual(JOURS, ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']);
  assert.equal(PERIODES_MAX, 12);
});

const cours = (...matieres) => ({ type: 'cours', matieres: matieres.map(([categorie, intitule]) => ({ categorie, intitule })) });
const VIDES = { lundi: { type: 'vide' }, mardi: { type: 'vide' }, mercredi: { type: 'vide' }, jeudi: { type: 'vide' }, vendredi: { type: 'vide' } };

test('Emploi du temps : Périodes 1 à 12 seulement, triées, sans doublon, heures facultatives, samedi écarté', () => {
  const grille = validerGrille({ periodes: [
    { numero: 9, cases: { lundi: cours(['Sciences', 'Sciences']), samedi: cours(['Sciences', 'Sciences']) } },
    { numero: 1, heures: ' 8:30-9:15 ', cases: {} },
    { numero: 1, heures: '9:00', cases: {} },
    { numero: 0, cases: {} }, { numero: 13, cases: {} }, { numero: '2', cases: {} }, null,
    { numero: 12, heures: '', cases: null },
  ] }, GRILLE_TRONC_COMMUN);
  assert.deepEqual(grille.periodes.map((p) => [p.numero, p.heures]), [[1, '8:30-9:15'], [9, undefined], [12, undefined]]);
  assert.deepEqual(Object.keys(grille.periodes[1].cases), JOURS);
  assert.deepEqual(grille.periodes[1].cases.lundi, cours(['Sciences', 'Sciences']));
  assert.deepEqual(grille.periodes[2].cases, VIDES);
  assert.deepEqual(validerGrille(null), { periodes: [] });
});

test('Emploi du temps : Catégorie hors liste rangée en « Autre », deux matières en alternance au plus, vide, pas un cours', () => {
  const [p] = validerGrille({ periodes: [{ numero: 5, cases: {
    lundi: cours(['Cuisine', 'Atelier cuisine']),
    mardi: cours(['Formation manuelle, technique et technologique', 'FMTT'], ['Mathématiques', 'Maths G2'], ['Sciences', 'Sciences']),
    mercredi: { type: 'cours', matieres: [{ intitule: ' ' }] },
    jeudi: { type: 'pasUnCours', intitule: 'gestion de classe' },
    vendredi: { type: 'recreation' },
  } }] }, GRILLE_TRONC_COMMUN).periodes;
  assert.deepEqual(p.cases.lundi, cours(['Autre', 'Atelier cuisine']));
  assert.deepEqual(p.cases.mardi, cours(['Formation manuelle, technique et technologique', 'FMTT'], ['Mathématiques', 'Maths G2']));
  assert.deepEqual(p.cases.mercredi, { type: 'vide' });
  assert.deepEqual(p.cases.jeudi, { type: 'pasUnCours', intitule: 'gestion de classe' });
  assert.deepEqual(p.cases.vendredi, { type: 'vide' });
});

test('Emploi du temps : une grille sans aucun cours ni moment noté est vide', () => {
  assert.equal(grilleVide(validerGrille({ periodes: [{ numero: 1, cases: {} }] })), true);
  assert.equal(grilleVide({ periodes: [] }), true);
  assert.equal(grilleVide(REFERENCE), false);
  assert.equal(grilleVide(validerGrille({ periodes: [{ numero: 7, cases: { vendredi: { type: 'pasUnCours', intitule: 'gestion de classe' } } }] })), false);
});

test('Emploi du temps : recharger remplace la grille active et garde l\'ancienne, datée, sans l\'afficher', () => {
  assert.deepEqual(vueEmploiDuTemps(null), { active: null });
  const premier = enregistrerGrille(null, { grille: REFERENCE, date: '2026-09-01T08:00:00.000Z' });
  assert.deepEqual(grilleActive(premier), REFERENCE);
  const nouvelle = validerGrille({ periodes: [{ numero: 1, cases: { lundi: cours(['Français', 'Français']) } }] });
  const second = enregistrerGrille({ ...premier, releve: { etat: 'pret' } }, { grille: nouvelle, date: '2027-09-01T08:00:00.000Z' });
  assert.deepEqual(second.grilles.map((g) => [g.id, g.date]), [['g1', '2026-09-01T08:00:00.000Z'], ['g2', '2027-09-01T08:00:00.000Z']]);
  assert.deepEqual(second.grilles[0].grille, REFERENCE, 'l\'ancienne est gardée');
  assert.deepEqual(grilleActive(second), nouvelle);
  assert.deepEqual(vueEmploiDuTemps(second), { active: { date: '2027-09-01T08:00:00.000Z', grille: nouvelle } });
  assert.equal(second.releve, undefined, 'le relevé relu est consommé');
  assert.equal(grilleActive(null), null);
});

test('Emploi du temps : la consigne du relevé donne le format, les Catégories du Niveau et les abréviations en indices', () => {
  const consigne = consignesEmploiDuTemps({ niveau: 'Secondaire 1' }, GRILLE_TRONC_COMMUN);
  assert.match(consigne, /grille\.json/);
  assert.match(consigne, /Formation manuelle, technique et technologique/);
  for (const abreviation of ['FRges', 'NDLS', 'ÉCA', 'FMTT', 'Morale']) assert.match(consigne, new RegExp(abreviation));
  assert.match(consigne, /récréation/i);
  assert.match(consigne, /pasUnCours/);
  assert.match(consigne, /illisible/);
});
