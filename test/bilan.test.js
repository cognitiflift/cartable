// Bilan (#245) : choix des attendus par Niveau de scolarité, attendus ratés devenus Objectifs, Bilans à proposer.
// Listes fictives, sauf le dernier test qui lit les vraies listes du dépôt (attendus/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { niveauxDuBilan, attendusDuBilan, attendusRates, objectifsDuBilan, bilansAProposer, lireAttendus, consignesBilan, consigneSuiteBilan } from '../lib/bilan.js';

const src = { id: 'ref', titre: 'Référentiel', url: 'https://example.org/ref.pdf' };
const listes = {
  'Primaire 6': { Mathématiques: { sources: [src], attendus: [{ texte: 'Diviser un décimal par un naturel', source: { id: 'ref', page: 95 } }] } },
  'Secondaire 1': { Mathématiques: { sources: [src], attendus: [{ texte: 'Calculer avec des nombres relatifs', source: { id: 'ref', page: 110 } }, { texte: 'Résoudre une équation du premier degré', source: { id: 'ref', page: 112 } }] } },
};

test('niveaux du Bilan : le niveau d’avant (prérequis) puis le sien ; la S1 commence par la fin du primaire', () => {
  assert.deepEqual(niveauxDuBilan('Secondaire 1'), ['Primaire 6', 'Secondaire 1']);
  assert.deepEqual(niveauxDuBilan('Primaire 4'), ['Primaire 3', 'Primaire 4']);
  assert.deepEqual(niveauxDuBilan('Primaire 1'), ['Primaire 1']);
  assert.deepEqual(niveauxDuBilan('Autre'), []);
});

test('attendus d’un Élève de S1 : prérequis de 6e primaire d’abord, puis ceux de S1, chacun avec sa source', () => {
  const { attendus, repli } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  assert.equal(repli, false);
  assert.deepEqual(attendus.map((a) => [a.niveau, a.prerequis, a.texte]), [
    ['Primaire 6', true, 'Diviser un décimal par un naturel'],
    ['Secondaire 1', false, 'Calculer avec des nombres relatifs'],
    ['Secondaire 1', false, 'Résoudre une équation du premier degré'],
  ]);
  assert.deepEqual(attendus[0].source, { id: 'ref', page: 95, titre: 'Référentiel', url: 'https://example.org/ref.pdf' });
});

test('niveau sans liste : repli sur le relevé du bulletin seul', () => {
  assert.equal(attendusDuBilan(listes, 'Secondaire 2', 'Mathématiques').repli, true);
  assert.equal(attendusDuBilan(listes, 'Secondaire 1', 'FHGES').repli, true);
  assert.deepEqual(attendusDuBilan(listes, 'Secondaire 2', 'Mathématiques').attendus.map((a) => a.texte), ['Calculer avec des nombres relatifs', 'Résoudre une équation du premier degré']);
});

test('attendus ratés : ceux dont la question (id a<n>) est fausse ; un attendu non interrogé n’est pas raté', () => {
  const questions = [
    { id: 'a1', juste: true }, { id: 'a2', juste: false }, { id: 'a2-b', juste: true }, { id: 'x', juste: false }, { id: 'a3', juste: false, bonus: true },
  ];
  assert.deepEqual(attendusRates(3, questions), [2]);
});

test('Objectifs du Bilan : les textes des attendus ratés, dans l’ordre', () => {
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  assert.deepEqual(objectifsDuBilan(attendus, [3, 1]), ['Diviser un décimal par un naturel', 'Résoudre une équation du premier degré']);
});

test('Bilans à proposer : une Matière à soutenir sans Leçon Bilan', () => {
  const lecons = [{ bilan: { categorie: 'Français' } }, { mode: 'libre' }];
  assert.deepEqual(bilansAProposer(['Français', 'Mathématiques'], lecons), ['Mathématiques']);
});

test('consignes du Bilan : liste numérotée, ids a<n>, et repli sur le bulletin dit au prof', () => {
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  const c = consignesBilan({ categorie: 'Mathématiques', niveau: 'Secondaire 1', attendus, repli: false, matiere: { competences: [{ intitule: 'Fractions', appreciation: 'Non acquis' }] } });
  assert.match(c, /1\. Diviser un décimal par un naturel/);
  assert.match(c, /"a1"/);
  assert.match(c, /Fractions : Non acquis/);
  assert.match(consignesBilan({ categorie: 'FHGES', niveau: 'Secondaire 1', attendus: [], repli: true, matiere: null }), /bulletin/);
});

test('suite du Bilan : après le quiz, le prof reçoit les attendus ratés comme Objectifs à écrire', () => {
  const { attendus } = attendusDuBilan(listes, 'Secondaire 1', 'Mathématiques');
  const c = consigneSuiteBilan({ bilan: { attendus, rates: [2] }, objectifs: [] });
  assert.match(c, /"objectifs": \["Calculer avec des nombres relatifs"\]/);
  assert.match(c, /exemple résolu/);
  assert.equal(consigneSuiteBilan({ bilan: { attendus, rates: [2] }, objectifs: [{ texte: 'x' }] }), null);
  assert.equal(consigneSuiteBilan({ bilan: { attendus }, objectifs: [] }), null);
  assert.match(consigneSuiteBilan({ bilan: { attendus, rates: [] }, objectifs: [] }), /aucun attendu raté/i);
});

test('listes du dépôt : 6e primaire et S1 remplies, chaque attendu avec une source connue', async () => {
  const vraies = await lireAttendus(path.resolve('attendus'));
  for (const niveau of ['Primaire 6', 'Secondaire 1']) {
    for (const categorie of ['Français', 'Mathématiques']) {
      const liste = vraies[niveau]?.[categorie];
      assert.ok(liste?.attendus.length >= 5, `${niveau} ${categorie}`);
      const ids = new Set(liste.sources.map((s) => s.id));
      for (const a of liste.attendus) assert.ok(ids.has(a.source.id) && a.source.page, a.texte);
    }
  }
});
