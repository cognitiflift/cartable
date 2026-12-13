// Épreuves externes (#248) : session à venir selon le Niveau de scolarité, contrôle de chaque discipline, retrait par
// le parent, Bilans d'épreuve à proposer. Session fictive, sauf le dernier test qui lit le vrai fichier du dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { epreuvesAVenir, controleDiscipline, bilansEpreuveAProposer, lireEpreuves, reussiteEnClair, preparationEpreuves } from '../lib/epreuves.js';
import { lireAttendus, attendusDuBilan } from '../lib/bilan.js';

const ceb = {
  id: 'ceb-2027', nom: 'CEB', niveau: 'Primaire 6', jours: ['2027-06-21', '2027-06-22', '2027-06-24', '2027-06-25'],
  disciplines: [{ nom: 'Français', categorie: 'Français', jour: null }, { nom: 'Mathématiques', categorie: 'Mathématiques', jour: '2027-06-22' }],
  reussite: { parDiscipline: 50, moyenne: 60 }, resultats: '2027-06-28', source: { titre: 'Circulaire 9788', url: 'https://example.org' },
};
const avant = Date.parse('2027-06-01T10:00');

test('le CEB est à venir pour un Élève de 6e primaire, pas pour un autre niveau', () => {
  assert.deepEqual(epreuvesAVenir([ceb], { niveau: 'Primaire 6' }, avant).map((e) => e.id), ['ceb-2027']);
  assert.deepEqual(epreuvesAVenir([ceb], { niveau: 'Secondaire 1' }, avant), []);
});

test('une session passée n’est plus à venir ; seule la plus proche est proposée', () => {
  const suivante = { ...ceb, id: 'ceb-2028', jours: ['2028-06-19'] };
  assert.deepEqual(epreuvesAVenir([ceb, suivante], { niveau: 'Primaire 6' }, Date.parse('2027-06-26T10:00')).map((e) => e.id), ['ceb-2028']);
  assert.deepEqual(epreuvesAVenir([suivante, ceb], { niveau: 'Primaire 6' }, avant).map((e) => e.id), ['ceb-2027']);
  assert.deepEqual(epreuvesAVenir([ceb], { niveau: 'Primaire 6' }, Date.parse('2027-06-25T10:00')).map((e) => e.id), ['ceb-2027']);
});

test('le parent peut retirer l’épreuve', () => {
  assert.deepEqual(epreuvesAVenir([ceb], { niveau: 'Primaire 6', epreuvesRetirees: ['ceb-2027'] }, avant), []);
});

test('contrôle d’une discipline : son jour s’il est connu, sinon le premier jour de l’épreuve', () => {
  assert.equal(controleDiscipline(ceb, 'Mathématiques'), '2027-06-22');
  assert.equal(controleDiscipline(ceb, 'Français'), '2027-06-21');
  assert.equal(controleDiscipline(ceb, 'Arts'), null);
});

test('Bilans d’épreuve : une Leçon par discipline, tant qu’elle n’existe pas', () => {
  const lecons = [{ bilan: { categorie: 'Français', epreuve: 'ceb-2027' } }, { bilan: { categorie: 'Mathématiques' } }];
  assert.deepEqual(bilansEpreuveAProposer(ceb, lecons).map((d) => d.categorie), ['Mathématiques']);
});

test('règle de réussite en clair', () => {
  assert.equal(reussiteEnClair(ceb), 'Pour réussir : au moins 50 % dans chaque discipline et 60 % de moyenne.');
});

test('le fichier du dépôt : CEB 2027, quatre disciplines, jours et source', async () => {
  const [e] = (await lireEpreuves(path.resolve('epreuves'))).filter((x) => x.id === 'ceb-2027');
  assert.deepEqual(e.jours, ['2027-06-21', '2027-06-22', '2027-06-24', '2027-06-25']);
  assert.equal(e.disciplines.length, 4);
  assert.deepEqual(e.reussite, { parDiscipline: 50, moyenne: 60 });
  assert.match(e.source.url, /^https?:/);
});

// Le Bilan d'une discipline cherche ses attendus sous la Catégorie de la discipline : sans liste à ce nom, il retombe
// sur le bulletin seul (`repli`). « Histoire » au lieu de « FHGES » privait ainsi le Bilan CEB d'histoire-géo d'attendus.
test('les fichiers du dépôt : chaque discipline d’épreuve a une liste d’attendus pour son niveau', async () => {
  const listes = await lireAttendus(path.resolve('attendus'));
  for (const e of await lireEpreuves(path.resolve('epreuves'))) {
    for (const d of e.disciplines) {
      assert.equal(attendusDuBilan(listes, e.niveau, d.categorie).repli, false, `${e.id}, ${d.nom} : aucune liste d'attendus « ${d.categorie} » en ${e.niveau}`);
    }
  }
});

test('préparation par discipline pour la Vue parent : date, Maîtrise et Questions dues de sa Leçon Bilan', () => {
  const lecons = [{ id: 'l1', titre: 'Bilan CEB de Mathématiques', bilan: { categorie: 'Mathématiques', epreuve: 'ceb-2027' }, maitrise: { palier: 'a consolider', pourcentage: 40 },
    questions: [{ prochaineRevision: '2027-05-01T00:00:00Z' }, { prochaineRevision: '2027-07-01T00:00:00Z' }] }];
  const [p] = preparationEpreuves([ceb], lecons, avant);
  assert.equal(p.joursAvant, 20);
  assert.equal(p.reussite, 'Pour réussir : au moins 50 % dans chaque discipline et 60 % de moyenne.');
  assert.deepEqual(p.disciplines.map((d) => [d.nom, d.date, d.lecon ?? null, d.questionsDues ?? null]),
    [['Français', '2027-06-21', null, null], ['Mathématiques', '2027-06-22', 'l1', 1]]);
});
