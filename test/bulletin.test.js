// Bulletin (#244) : relevé par matière, Matières à soutenir et historique (lib/bulletin.js). Bulletins fictifs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validerReleve, matieresProposees, enregistrerBulletin, basculerMatiere, categoriesDuNiveau, vueBulletins } from '../lib/bulletin.js';

// Un bulletin de primaire en points, un de secondaire en appréciations, un mélangé.
const primaire = {
  echelle: 'Points sur 10 ; réussite à 5', seuil: 50,
  matieres: [
    { intitule: 'Français', categorie: 'Français', resultat: { forme: 'points', valeur: 4, sur: 10 }, competences: [], remarques: 'Lecture à travailler.' },
    { intitule: 'Éveil', categorie: 'Sciences', resultat: { forme: 'points', valeur: 7.5, sur: 10 }, competences: [], remarques: '' },
  ],
};
const secondaire = {
  echelle: 'A = Acquis, ECA = En cours d’acquisition, NA = Non acquis, NE = Non évalué',
  matieres: [
    { intitule: 'FHGES', categorie: 'FHGES', resultat: { forme: 'appreciation', valeur: 'En cours d’acquisition' }, competences: [{ intitule: 'Lire une carte', appreciation: 'Non acquis' }], remarques: '' },
    { intitule: 'Sciences', categorie: 'Sciences', resultat: { forme: 'appreciation', valeur: 'Non évalué' }, competences: [{ intitule: 'Expérimenter', appreciation: 'Non évalué' }], remarques: 'Absent.' },
    { intitule: 'Mathématiques', categorie: 'Mathématiques', resultat: { forme: 'appreciation', valeur: 'Acquis' }, competences: [], remarques: '' },
  ],
};
const S1 = categoriesDuNiveau('Secondaire 1');
const melange = {
  matieres: [
    { intitule: 'Math', categorie: 'Mathématiques', resultat: { forme: 'points', valeur: 9, sur: 20, seuil: 10 }, competences: [] },
    { intitule: 'Néerlandais', categorie: 'Langue moderne', resultat: { forme: 'appreciation', valeur: 'NA' }, competences: [] },
    { intitule: 'Éducation physique', categorie: 'Éducation physique et à la santé', resultat: { forme: 'points', valeur: 72, sur: 100, seuil: 50 }, competences: [] },
  ],
};

test('primaire en points : sous le seuil du bulletin, proposée ; au-dessus, non', () => {
  assert.deepEqual(matieresProposees(validerReleve(primaire)), ['Français']);
});

test('secondaire en appréciations : une compétence Non acquis propose la matière, Non évalué jamais', () => {
  assert.deepEqual(matieresProposees(validerReleve(secondaire, S1)), ['FHGES']);
});

test('bulletin mélangé : points sous le seuil de la matière et code NA', () => {
  assert.deepEqual(matieresProposees(validerReleve(melange, S1)), ['Mathématiques', 'Langue moderne']);
});

test('« Non évalué » ou NE n’est jamais un échec', () => {
  const r = validerReleve({ matieres: [{ intitule: 'Arts', resultat: { forme: 'appreciation', valeur: 'NE' }, competences: [{ intitule: 'Créer', appreciation: 'Non évalué' }] }] });
  assert.deepEqual(matieresProposees(r), []);
});

test("l'appréciation reste telle quelle, jamais convertie en points", () => {
  const r = validerReleve(secondaire, S1);
  assert.equal(r.matieres[0].resultat.valeur, 'En cours d’acquisition');
  assert.equal(r.matieres[0].resultat.sur, undefined);
  assert.equal(r.echelle, secondaire.echelle);
});

test('sans seuil indiqué, des points ne proposent rien', () => {
  const r = validerReleve({ matieres: [{ intitule: 'Math', resultat: { forme: 'points', valeur: 2, sur: 10 } }] });
  assert.deepEqual(matieresProposees(r), []);
});

test('relevé mal formé : matières sans intitulé écartées, matière inconnue rangée en Autre', () => {
  const r = validerReleve({ matieres: [{ intitule: '' }, { intitule: 'Latin', categorie: 'Inexistante' }, 'x'] }, ['Français', 'Autre']);
  assert.equal(r.matieres.length, 1);
  assert.equal(r.matieres[0].categorie, 'Autre');
  assert.deepEqual(r.matieres[0].competences, []);
  assert.deepEqual(validerReleve(null).matieres, []);
});

test('un nouveau bulletin met à jour les Matières à soutenir sans effacer l’ancien', () => {
  let f = enregistrerBulletin(null, { releve: validerReleve(primaire), soutenir: ['Français'], date: '2026-11-01T10:00:00.000Z' });
  f = enregistrerBulletin(f, { releve: validerReleve(secondaire, S1), soutenir: ['FHGES'], date: '2027-02-01T10:00:00.000Z' });
  assert.equal(f.bulletins.length, 2);
  assert.deepEqual(f.matieresASoutenir, ['FHGES']);
  const vue = vueBulletins(f);
  assert.equal(vue.bulletins[0].date, '2027-02-01T10:00:00.000Z'); // le plus récent d'abord
  assert.equal(vue.bulletins[1].releve.matieres[0].intitule, 'Français');
});

test('le parent coche ou décoche une Matière à soutenir à la main', () => {
  let f = basculerMatiere(null, 'Sciences', true);
  f = basculerMatiere(f, 'FHGES', true);
  f = basculerMatiere(f, 'Sciences', false);
  f = basculerMatiere(f, 'FHGES', true);
  assert.deepEqual(f.matieresASoutenir, ['FHGES']);
});

test('les Catégories reprennent la grille officielle en S1, les Catégories de base ailleurs', () => {
  assert.ok(categoriesDuNiveau('Secondaire 1').includes('FHGES'));
  assert.ok(categoriesDuNiveau('Secondaire 1').includes('Formation numérique'));
  assert.ok(categoriesDuNiveau('Primaire 3').includes('Français'));
  assert.ok(categoriesDuNiveau('Primaire 3').includes('Autre'));
});
